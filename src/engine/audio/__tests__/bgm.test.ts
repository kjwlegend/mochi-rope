import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIOME_THEMES, type BiomeId } from '../../../maps/BiomeTheme';
import { BGM_PLAYLIST, BGM_SONGS, type BgmTrackId, getBiomeDefaultTrack } from '../BgmSongs';
import { BgmSequencer } from '../BgmSequencer';
import { SoundEngine } from '../SoundEngine';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Scene soundtrack', () => {
  it('gives each biome a named score and matching tempo metadata', () => {
    const biomes = Object.keys(BIOME_THEMES) as BiomeId[];
    expect(biomes.map(getBiomeDefaultTrack).sort()).toEqual([...BGM_PLAYLIST].sort());
    expect(new Set(BGM_PLAYLIST).size).toBe(10);
    for (const id of BGM_PLAYLIST) {
      const song = BGM_SONGS[id];
      expect(song.id).toBe(id);
      expect(Number.isInteger(song.beats) && song.beats > 0).toBe(true);
      expect(song.bpm).toBeGreaterThan(0);
      expect(song.title.length).toBeGreaterThan(0);
      expect(song.subtitle).toContain(`${song.bpm} BPM`);
    }
  });

  it('ignores an inherited property in an obsolete or malformed preference', () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ bgmMode: 'constructor' }) });
    const sound = new SoundEngine();
    expect(sound.getBgmMode()).toBe('auto');
    expect(sound.getActiveSong('abyss')).toBe(BGM_SONGS.starlight);
  });

  it('keeps saved song IDs, volume presets and the course-change reset', () => {
    const sound = new SoundEngine();
    expect(sound.getBgmVolumePreset().value).toBe(0.24);
    expect(sound.getBgmMode()).toBe('auto');
    for (const id of BGM_PLAYLIST) expect(sound.cycleBgmMode().mode).toBe(id);
    expect(sound.cycleBgmMode().mode).toBe('auto');
    sound.setBgmMode('candy', 'emerald');
    expect(sound.getActiveTrackId('emerald')).toBe('candy');
    expect(sound.onCourseChanged('glacier').id).toBe('frost');
    expect(sound.getBgmMode()).toBe('auto');
    expect(sound.onCourseChanged('reef').id).toBe('reef');
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({ musicEnabled: false, bgmMode: 'dash', bgmVolIdx: 2 }),
    });
    const restored = new SoundEngine();
    expect(restored.getBgmMode()).toBe('dash');
    expect(restored.getBgmVolumePreset().value).toBe(0.76);
    expect(restored.musicEnabled).toBe(false);
  });
});

function parameter() {
  return { value: 0, setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() };
}

function node() {
  return { connect: (to: unknown) => to, disconnect: vi.fn() };
}

function source() {
  return { ...node(), loop: false, loopStart: 0, loopEnd: 0, start: vi.fn(), stop: vi.fn() };
}

function fixture() {
  const sources: ReturnType<typeof source>[] = [];
  const gains: ReturnType<typeof parameter>[] = [];
  const frequency = parameter();
  const ctx = {
    currentTime: 0,
    state: 'running',
    createGain: () => {
      const gain = parameter();
      gains.push(gain);
      return { ...node(), gain };
    },
    createBiquadFilter: () => ({ ...node(), frequency, Q: parameter() }),
    createBufferSource: () => {
      const next = source();
      sources.push(next);
      return next;
    },
    decodeAudioData: vi.fn<() => Promise<AudioBuffer>>(),
  };
  const request = vi.fn<typeof fetch>().mockImplementation(async () => new Response('encoded'));
  vi.stubGlobal('fetch', request);
  const bgm = new BgmSequencer();
  bgm.attach(ctx as unknown as AudioContext, node() as unknown as AudioNode);
  return { bgm, ctx, sources, gains, frequency, request };
}

// A virtual decoded MP3 with guard material at both ends. No real audio
// downloads or browser audio hardware are needed by the regression suite.
function bufferFor(id: BgmTrackId, rate = 48000, padding = 0) {
  const { beats, bpm } = BGM_SONGS[id];
  const duration = beats * 60 / bpm + 1 + padding;
  const data = new Float32Array(Math.ceil(rate * duration));
  data.fill(0.25, 0, rate * 0.55);
  return {
    duration, sampleRate: rate, numberOfChannels: 1,
    getChannelData: () => data,
  } as unknown as AudioBuffer;
}

describe('Web Audio music playback', () => {
  it('loads only one selected track after unlock and suppresses requests while off or muted', async () => {
    const { ctx, bgm, request, sources } = fixture();
    ctx.state = 'suspended';
    bgm.tick();
    ctx.state = 'running';
    bgm.setEnabled(false);
    bgm.tick();
    bgm.setSong('bamboo');
    bgm.setMuted(true);
    bgm.setEnabled(true);
    bgm.tick();
    expect(request).not.toHaveBeenCalled();
    ctx.decodeAudioData.mockResolvedValueOnce(bufferFor('bamboo'));
    bgm.setMuted(false);
    for (let i = 0; i < 60; i++) bgm.tick();
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    bgm.tick();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe('/music/bamboo.mp3?v=rush2');
    expect(request.mock.calls[0][1]?.cache).toBe('default');
    expect(sources[0].loop).toBe(true);
    expect(sources[0].loopStart).toBe(0.5);
    expect(sources[0].loopEnd - sources[0].loopStart).toBeCloseTo(224 * 60 / 156, 4);
    expect(sources[0].start).toHaveBeenCalledWith(0, 0.5);
  });

  it('keeps the score period on a resampled MP3 with priming and blends identical guard samples', async () => {
    const { ctx, bgm, sources } = fixture();
    const rate = 44100;
    const decoded = bufferFor('flowpiano', rate, 0.048);
    ctx.decodeAudioData.mockResolvedValueOnce(decoded);
    bgm.tick();
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    const { loopStart, loopEnd } = sources[0];
    expect(loopStart).toBeCloseTo(0.5 + 1105 / 48000, 4);
    expect(loopEnd - loopStart).toBeCloseTo(Math.round(4_006_957 * rate / 48000) / rate, 6);
    const end = Math.round(loopEnd * rate);
    const pcm = decoded.getChannelData(0);
    expect(pcm[end - 1]).toBe(0.25);
    expect(pcm[end]).toBe(pcm[Math.round(loopStart * rate)]);
    expect(pcm[end + Math.round(0.015 * rate)]).toBe(0);
  });

  it('ignores an obsolete decode even if the user returns to the same ID', async () => {
    const { ctx, bgm, request, sources } = fixture();
    let finish!: (buffer: AudioBuffer) => void;
    ctx.decodeAudioData.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    bgm.tick();
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledOnce());
    bgm.setSong('neon');
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    bgm.setSong('flowpiano');
    ctx.decodeAudioData.mockResolvedValueOnce(bufferFor('flowpiano'));
    bgm.tick();
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    finish(bufferFor('flowpiano'));
    await Promise.resolve();
    expect(sources).toHaveLength(1);
    expect(sources[0].stop).not.toHaveBeenCalled();
  });

  it('cancels pending music when disabled and refuses accidental partial files', async () => {
    const { ctx, bgm, request, sources } = fixture();
    bgm.tick();
    bgm.setEnabled(false);
    await Promise.resolve();
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(ctx.decodeAudioData).not.toHaveBeenCalled();
    bgm.setEnabled(true);
    ctx.decodeAudioData.mockResolvedValueOnce(bufferFor('flowpiano', 48000, -1));
    bgm.tick();
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledOnce());
    expect(sources).toHaveLength(0);
    ctx.decodeAudioData.mockResolvedValueOnce(bufferFor('reef'));
    bgm.setSong('reef');
    bgm.tick();
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    expect(sources[0].loopEnd).toBeCloseTo(0.5 + 192 * 60 / 130, 4);
  });

  it('keeps the previous score on failure, backs off, then crossfades on success', async () => {
    const { ctx, bgm, request, sources, gains } = fixture();
    ctx.decodeAudioData.mockResolvedValueOnce(bufferFor('flowpiano'));
    bgm.tick();
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    bgm.setSong('dash');
    request.mockResolvedValueOnce(new Response('', { status: 404 }));
    bgm.tick();
    await Promise.resolve();
    ctx.currentTime = 2;
    bgm.tick();
    expect(request).toHaveBeenCalledTimes(2);
    expect(sources[0].stop).not.toHaveBeenCalled();
    ctx.currentTime = 3;
    ctx.decodeAudioData.mockResolvedValueOnce(bufferFor('dash'));
    bgm.tick();
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(request.mock.calls[2][1]?.cache).toBe('reload');
    expect(sources[0].stop).toHaveBeenCalledWith(3.65);
    expect(gains[2].setTargetAtTime).toHaveBeenLastCalledWith(0, 3, 0.095);
    expect(gains[3].setTargetAtTime).toHaveBeenLastCalledWith(1, 3, 0.095);
  });

  it('applies scene, volume and finish ducking independently without restarting music', () => {
    const { bgm, ctx, gains, frequency } = fixture();
    const [bus, duck] = gains;
    expect(bus.value).toBeCloseTo(0.24 * 0.72);
    bgm.setScene('flow');
    expect(bus.setTargetAtTime).toHaveBeenLastCalledWith(0.24 * 1.05, 0, 0.08);
    bgm.duck(2);
    ctx.currentTime = 0.25;
    bgm.duck(1);
    bgm.setScene('pause');
    bgm.setVolume(0.48);
    expect(frequency.setTargetAtTime).toHaveBeenLastCalledWith(760, 0.25, 0.1);
    expect(bus.setTargetAtTime).toHaveBeenLastCalledWith(0.48 * 0.42, 0.25, 0.08);
    bgm.setMuted(true);
    expect(bus.setTargetAtTime).toHaveBeenLastCalledWith(0, 0.25, 0.015);
    expect(duck.setTargetAtTime).toHaveBeenCalledWith(0.22, 0, 0.05);
    expect(duck.setTargetAtTime).toHaveBeenLastCalledWith(1, 2, 0.22);
  });
});
