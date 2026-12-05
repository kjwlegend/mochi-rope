import { describe, expect, it } from 'vitest';
import { BiomeId } from '../../../maps/BiomeTheme';
import {
  BGM_PLAYLIST,
  BGM_SONGS,
  BgmSong,
  getBiomeDefaultTrack,
  midiToFreq,
} from '../BgmSongs';
import { SoundEngine } from '../SoundEngine';

describe('8-Track Bright Cute MIDI BGM Library', () => {
  it('converts MIDI notes accurately (A4 = 440Hz, octave doubling)', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 4);
    expect(midiToFreq(81)).toBeCloseTo(880, 4);
    expect(midiToFreq(57)).toBeCloseTo(220, 4);
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
  });

  it('maps all 6 original biomes to 6 distinct bright MIDI tracks and all 10 biomes to valid tracks', () => {
    const coreBiomes: BiomeId[] = ['emerald', 'crystal', 'glacier', 'sakura', 'volcano', 'abyss'];
    const coreTracks = coreBiomes.map((b) => getBiomeDefaultTrack(b));
    expect(new Set(coreTracks).size).toBe(6);

    const allBiomes: BiomeId[] = [
      ...coreBiomes,
      'desert',
      'bamboo',
      'neon',
      'reef',
    ];
    for (const b of allBiomes) {
      const id = getBiomeDefaultTrack(b);
      expect(BGM_SONGS[id]).toBeDefined();
      expect(BGM_PLAYLIST).toContain(id);
    }
  });

  it('ensures every song has 8 active tracks, 256 steps (16 bars), and flowing ethereal minor tempo', () => {
    for (const id of BGM_PLAYLIST) {
      const song: BgmSong = BGM_SONGS[id];
      expect(song.steps, `${id} steps`).toBe(256);
      expect(song.bpm, `${id} bpm`).toBeGreaterThanOrEqual(118);
      expect(song.bpm, `${id} bpm`).toBeLessThanOrEqual(136);
      expect(song.etherealSpace, `${id} etherealSpace`).toBe(true);
      expect(song.swing, `${id} swing`).toBe(0);

      // All 8 simultaneous musical tracks must be meaningfully populated
      expect(Object.keys(song.lead).length, `${id} lead`).toBeGreaterThanOrEqual(36);
      expect(Object.keys(song.harmony).length, `${id} harmony`).toBeGreaterThanOrEqual(24);
      expect(Object.keys(song.counter).length, `${id} counter`).toBeGreaterThanOrEqual(16);
      expect(Object.keys(song.arp).length, `${id} arp`).toBeGreaterThanOrEqual(64);
      expect(Object.keys(song.chords).length, `${id} chords`).toBeGreaterThanOrEqual(16);
      expect(Object.keys(song.pad).length, `${id} pad`).toBeGreaterThanOrEqual(8);
      expect(Object.keys(song.bass).length, `${id} bass`).toBeGreaterThanOrEqual(24);
      expect(Object.keys(song.drums).length, `${id} drums`).toBeGreaterThanOrEqual(48);
    }

    // All 6 tracks must feature 6 distinct signature lead voices
    const leads = BGM_PLAYLIST.map((id) => BGM_SONGS[id].voices.lead);
    expect(new Set(leads).size).toBe(6);
  });

  it('strictly audits scale-locked diatonic harmony across all 7 pitched tracks of all songs', () => {
    const violations: string[] = [];

    for (const id of BGM_PLAYLIST) {
      const song = BGM_SONGS[id];
      const allowed = new Set(song.scalePitchClasses);

      const checkNote = (track: string, step: string, midi: number) => {
        const pc = ((midi % 12) + 12) % 12;
        if (!allowed.has(pc)) {
          violations.push(`${id}.${track}[${step}] midi=${midi} (pc=${pc}) not in [${song.scalePitchClasses.join(',')}]`);
        }
      };

      for (const [step, ev] of Object.entries(song.lead)) checkNote('lead', step, ev.midi);
      for (const [step, ev] of Object.entries(song.harmony)) checkNote('harmony', step, ev.midi);
      for (const [step, ev] of Object.entries(song.counter)) checkNote('counter', step, ev.midi);
      for (const [step, ev] of Object.entries(song.arp)) checkNote('arp', step, ev.midi);
      for (const [step, ev] of Object.entries(song.bass)) checkNote('bass', step, ev.midi);
      for (const [step, ev] of Object.entries(song.chords)) {
        for (const m of ev.notes) checkNote('chords', step, m);
      }
      for (const [step, ev] of Object.entries(song.pad)) {
        for (const m of ev.notes) checkNote('pad', step, m);
      }
    }

    expect(violations).toEqual([]);
  });

  it('maintains clean register separation so lead stays bright on top and bass stays warm below', () => {
    const issues: string[] = [];

    for (const id of BGM_PLAYLIST) {
      const song = BGM_SONGS[id];

      // Lead must sit above harmony whenever both trigger on the same step
      for (const [stepStr, leadEv] of Object.entries(song.lead)) {
        const step = Number(stepStr);
        const harmEv = song.harmony[step];
        if (harmEv && harmEv.midi >= leadEv.midi) {
          issues.push(`${id} step ${step}: harmony(${harmEv.midi}) >= lead(${leadEv.midi})`);
        }
        if (leadEv.midi < 66) {
          issues.push(`${id} step ${step}: lead too low (${leadEv.midi})`);
        }
      }

      // Bass stays cleanly in warm low octave
      for (const [stepStr, bassEv] of Object.entries(song.bass)) {
        if (bassEv.midi > 62 || bassEv.midi < 36) {
          issues.push(`${id} step ${stepStr}: bass out of range (${bassEv.midi})`);
        }
      }

      // Chords and pad voicings avoid harsh minor-second clusters
      for (const [stepStr, chordEv] of Object.entries(song.chords)) {
        const sorted = [...chordEv.notes].sort((a, b) => a - b);
        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i] - sorted[i - 1] < 2) {
            issues.push(`${id} chords[${stepStr}] minor-2nd clash: ${sorted.join(',')}`);
          }
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('defaults SoundEngine BGM volume to 24% and auto-switches track on stage change', () => {
    const sound = new SoundEngine();
    expect(sound.getBgmVolumePreset().value).toBeCloseTo(0.24, 4);
    expect(sound.getBgmMode()).toBe('auto');

    // Manually pin a song via N-key cycling on emerald stage
    sound.setBgmMode('candy', 'emerald');
    expect(sound.getBgmMode()).toBe('candy');
    expect(sound.getActiveTrackId('emerald')).toBe('candy');

    // Switching to another stage automatically returns to 'auto' and switches BGM
    const frostSong = sound.onCourseChanged('glacier');
    expect(sound.getBgmMode()).toBe('auto');
    expect(frostSong.id).toBe('frost');
    expect(sound.getActiveTrackId('glacier')).toBe('frost');

    const sakuraSong = sound.onCourseChanged('sakura');
    expect(sakuraSong.id).toBe('sakura');
    expect(sound.getActiveTrackId('sakura')).toBe('sakura');
  });
});
