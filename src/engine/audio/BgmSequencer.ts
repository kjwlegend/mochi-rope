import { BGM_SONGS, type BgmSong, type BgmTrackId } from './BgmSongs';

export type BgmSceneState = 'title' | 'play' | 'pause' | 'flow';

const SCENES = {
  title: { level: 0.72, cutoff: 9200 },
  play:  { level: 0.94, cutoff: 16500 },
  pause: { level: 0.42, cutoff: 760 },
  flow:  { level: 1.05, cutoff: 16500 },
};

const MASTER_RATE = 48000;
const GUARD_SECONDS = 0.5;

interface Playing {
  id: BgmTrackId;
  source: AudioBufferSourceNode;
  fade: GainNode;
}

/**
 * The masters wrap half a second of music around BOTH ends of the score.
 * Some MP3 decoders leave encoder priming and padding in the result. Measure
 * the period from the score, never from the MP3 file length. A residual shift
 * in the downbeat is harmless since the guards contain the same music.
 */
function prepareLoop(buffer: AudioBuffer, song: BgmSong) {
  const rate = buffer.sampleRate;
  const period = Math.round(song.beats * 60 * MASTER_RATE / song.bpm) / MASTER_RATE;
  const extra = buffer.duration - period - 2 * GUARD_SECONDS;
  if (Math.abs(extra) > 0.1) throw new Error('Unexpected music duration');
  const priming = extra >= 0.02 ? 1105 / MASTER_RATE : 0;
  const start = Math.round((GUARD_SECONDS + priming) * rate);
  const end = start + Math.round(period * rate);

  // Blend two encodings of the same phrase, not its last and first notes.
  // This removes small differences from MP3 quantization and resampling
  // without moving the downbeat or shortening the music.
  const overlap = Math.round(0.015 * rate);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const pcm = buffer.getChannelData(ch);
    for (let i = 0; i < overlap; i++) {
      const tail = end - overlap + i;
      pcm[tail] += (pcm[start - overlap + i] - pcm[tail]) * ((i + 1) / overlap);
      // When (end / rate) * rate rounds a fraction above end, WebKit and
      // Chromium may read the first post-roll sample before wrapping. Make
      // that read bit-identical to the loop head, then return to the guard.
      const head = end + i;
      pcm[head] = pcm[start + i] + (pcm[head] - pcm[start + i]) * (i / overlap);
    }
  }
  return { loopStart: start / rate, loopEnd: end / rate };
}

/** One active score, one pending load. SFX bypass every node on this bus. */
export class BgmSequencer {
  private ctx: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private bus: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private playing: Playing | null = null;
  private loading: AbortController | null = null;
  private retryAt = 0;
  private retryDelay = 3;
  private selected: BgmTrackId = 'flowpiano';
  private scene: BgmSceneState = 'title';
  private volume = 0.24;
  private enabled = true;
  private muted = false;
  private duckUntil = 0;

  attach(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx === ctx) return;
    this.cancelLoad();
    this.fadeOut();
    this.bus?.disconnect();
    this.ctx = ctx;
    this.duckUntil = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = SCENES[this.scene].cutoff;
    this.filter.Q.value = 0.6;
    this.bus = ctx.createGain();
    this.bus.gain.value = this.level;
    this.duckGain = ctx.createGain();
    this.filter.connect(this.duckGain).connect(this.bus).connect(destination);
  }

  setSong(id: BgmTrackId): void {
    if (id === this.selected) return;
    this.cancelLoad();
    this.selected = id;
    if (!this.level) this.fadeOut();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncMix();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMix();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.syncMix();
  }

  setScene(scene: BgmSceneState): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.syncMix();
  }

  private get level(): number {
    return this.muted || !this.enabled ? 0 : this.volume * SCENES[this.scene].level;
  }

  private syncMix(): void {
    if (!this.level) this.cancelLoad();
    if (!this.ctx || !this.bus || !this.filter) return;
    const now = this.ctx.currentTime;
    this.bus.gain.setTargetAtTime(this.level, now, this.level ? 0.08 : 0.015);
    this.filter.frequency.setTargetAtTime(SCENES[this.scene].cutoff, now, 0.1);
  }

  // Independent of mute/scene/volume automation, even if changed mid-duck.
  duck(durationSec = 1.65): void {
    if (!this.ctx || !this.duckGain || !this.level) return;
    const now = this.ctx.currentTime;
    this.duckUntil = Math.max(this.duckUntil, now + durationSec);
    const gain = this.duckGain.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.22, now, 0.05);
    gain.setTargetAtTime(1, this.duckUntil, 0.22);
  }

  /** Called by the game loop. Playback timing itself lives on the audio thread. */
  tick(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.level ||
        this.playing?.id === this.selected || this.loading || this.ctx.currentTime < this.retryAt) return;
    this.loading = new AbortController();
    void this.load(this.ctx, this.selected, this.loading);
  }

  private cancelLoad(): void {
    this.loading?.abort();
    this.loading = null;
    this.retryAt = 0;
    this.retryDelay = 3;
  }

  private async load(ctx: AudioContext, id: BgmTrackId, request: AbortController): Promise<void> {
    // Allow a full 2.6 MB score to finish even over a slow mobile link.
    const timeout = setTimeout(() => request.abort(), 60000);
    try {
      const url = `${import.meta.env.BASE_URL}music/${id}.mp3?v=rush2`;
      const response = await fetch(url, {
        signal: request.signal,
        // A cached 200 response can still be truncated or from an old score.
        // Only bypass it after a failure, then refill the browser cache.
        cache: this.retryAt ? 'reload' : 'default',
      });
      if (!response.ok) throw new Error(`Music request failed (${response.status})`);
      const data = await response.arrayBuffer();
      if (request !== this.loading) return;
      const buffer = await ctx.decodeAudioData(data);
      // Decoding is not abortable. Never start a track superseded by another
      // selection (including A -> B -> A) or a mute during decode.
      if (request !== this.loading || !this.filter) return;
      const { loopStart, loopEnd } = prepareLoop(buffer, BGM_SONGS[id]);
      const source = ctx.createBufferSource();
      const fade = ctx.createGain();
      const now = ctx.currentTime;
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = loopStart;
      source.loopEnd = loopEnd;
      fade.gain.value = 0;
      source.connect(fade).connect(this.filter);
      source.start(now, loopStart);
      fade.gain.setTargetAtTime(1, now, this.playing ? 0.095 : 0.012);
      this.fadeOut();
      this.playing = { id, source, fade };
      this.retryAt = 0;
      this.retryDelay = 3;
    } catch {
      // Keep the previous music and all SFX alive if an asset is unavailable.
      if (request !== this.loading) return;
      this.retryAt = ctx.currentTime + this.retryDelay;
      this.retryDelay = Math.min(this.retryDelay * 2, 60);
    } finally {
      clearTimeout(timeout);
      if (request === this.loading) this.loading = null;
    }
  }

  private fadeOut(): void {
    if (!this.playing || !this.ctx) return;
    const { source, fade } = this.playing;
    this.playing = null;
    const now = this.ctx.currentTime;
    fade.gain.setTargetAtTime(0, now, 0.095);
    source.onended = () => {
      source.disconnect();
      fade.disconnect();
    };
    source.stop(now + 0.65);
  }
}
