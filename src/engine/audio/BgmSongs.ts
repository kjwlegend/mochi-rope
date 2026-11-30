import { BiomeId } from '../../maps/BiomeTheme';

export type BgmTrackId = 'sunny' | 'candy' | 'frost' | 'sakura' | 'dash' | 'starlight';
export type BgmMode = 'auto' | BgmTrackId;

export type SynthVoice =
  | 'cuteLead'
  | 'bellCelesta'
  | 'glockenspiel'
  | 'marimba'
  | 'flute'
  | 'kotoPluck'
  | 'pizzicato'
  | 'chipBrass'
  | 'brightPad'
  | 'bouncyBass';

export type DrumHit = 'K' | 'S' | 'H' | 'O' | 'T' | 'W' | 'C' | 'B' | null;
// K = bubbly pop kick, S = crisp rim/snare, H = closed hi-hat, O = open bright hat,
// T = sparkling triangle ting, W = cute woodblock pop, C = bright handclap, B = sleigh bell jingle!

export interface NoteEvent {
  midi: number;     // MIDI note number (60 = C4)
  dur: number;      // duration in 16th-note steps
  vel?: number;     // 0.1..1.2 (default 1.0)
}

export interface ChordEvent {
  notes: number[];  // MIDI chord tones
  dur: number;      // duration in 16th-note steps
  vel?: number;
}

export interface BgmSong {
  id: BgmTrackId;
  title: string;
  subtitle: string;
  bpm: number;
  steps: number; // 128 steps = 8 bars of 16th notes
  scalePitchClasses: number[]; // Allowed pitch classes (0..11) for harmonic verification
  voices: {
    lead: SynthVoice;
    harmony: SynthVoice;
    counter: SynthVoice;
    arp: SynthVoice;
    chords: SynthVoice;
    pad: SynthVoice;
    bass: SynthVoice;
  };
  volumes: {
    lead: number;
    harmony: number;
    counter: number;
    arp: number;
    chords: number;
    pad: number;
    bass: number;
    drums: number;
  };
  // 8 simultaneous musical tracks!
  lead: Record<number, NoteEvent>;
  harmony: Record<number, NoteEvent>;
  counter: Record<number, NoteEvent>;
  arp: Record<number, NoteEvent>;
  chords: Record<number, ChordEvent>;
  pad: Record<number, ChordEvent>;
  bass: Record<number, NoteEvent>;
  drums: Record<number, DrumHit[]>;
}

/** Standard MIDI note number to Hz (A4 = 69 = 440Hz). */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const N = {
  C2: 36, D2: 38, Eb2: 39, E2: 40, F2: 41, Fs2: 42, G2: 43, Gs2: 44, A2: 45, Bb2: 46, B2: 47,
  C3: 48, Cs3: 49, D3: 50, Eb3: 51, E3: 52, F3: 53, Fs3: 54, G3: 55, Gs3: 56, A3: 57, Bb3: 58, B3: 59,
  C4: 60, Cs4: 61, D4: 62, Eb4: 63, E4: 64, F4: 65, Fs4: 66, G4: 67, Gs4: 68, A4: 69, Bb4: 70, B4: 71,
  C5: 72, Cs5: 73, D5: 74, Eb5: 75, E5: 76, F5: 77, Fs5: 78, G5: 79, Gs5: 80, A5: 81, Bb5: 82, B5: 83,
  C6: 84, Cs6: 85, D6: 86, Eb6: 87, E6: 88, F6: 89, Fs6: 90, G6: 91, Gs6: 92, A6: 93, Bb6: 94,
} as const;

interface BarSpec {
  arpC: number[];
  stabC: number[];
  padC?: number[];
  r: number;
  f: number;
  o: number;
  walkEnd?: number; // optional passing tone at step 14 (strictly inside scale!)
}

function populateBackingTracks(
  prog: BarSpec[],
  arpPat: number[],
  chordHits: number[],
  chordDur: number,
  bassStyle: 'bounce' | 'walk' | 'drive',
  counterStyle: 'sparkle' | 'pizz' | 'bell'
): {
  counter: Record<number, NoteEvent>;
  arp: Record<number, NoteEvent>;
  chords: Record<number, ChordEvent>;
  pad: Record<number, ChordEvent>;
  bass: Record<number, NoteEvent>;
} {
  const counter: Record<number, NoteEvent> = {};
  const arp: Record<number, NoteEvent> = {};
  const chords: Record<number, ChordEvent> = {};
  const pad: Record<number, ChordEvent> = {};
  const bass: Record<number, NoteEvent> = {};

  prog.forEach((bar, i) => {
    const b = i * 16;

    // Track 4: Sparkling 16th-Note Broken-Chord Arpeggio
    for (let step = 0; step < 16; step++) {
      const idx = arpPat[step % arpPat.length];
      if (idx < 0) continue;
      const m = bar.arpC[idx % bar.arpC.length];
      arp[b + step] = { midi: m, dur: 1.4, vel: step % 4 === 0 ? 0.66 : 0.52 };
    }

    // Track 5: Upbeat Bouncy Off-Beat Chord Plucks
    for (const h of chordHits) {
      chords[b + h] = { notes: bar.stabC, dur: chordDur, vel: 0.72 };
    }

    // Track 6: Warm Bright Sustained Harmonic Cushion Pad (full bar!)
    pad[b] = { notes: bar.padC ?? bar.stabC, dur: 15.2, vel: 0.7 };

    // Track 3: Playful Cheeky Call-and-Response Counter-Riff (fills bar pockets & turnarounds!)
    const hi0 = bar.arpC[0] + 12;
    const hi1 = bar.arpC[1] + 12;
    const hi2 = bar.arpC[2] + 12;
    const hi3 = bar.arpC[bar.arpC.length - 1] + (bar.arpC[bar.arpC.length - 1] <= 76 ? 12 : 0);
    if (counterStyle === 'sparkle') {
      if (i % 2 === 0) {
        counter[b + 5] = { midi: hi2, dur: 1.2, vel: 0.72 };
        counter[b + 7] = { midi: hi1, dur: 1.2, vel: 0.78 };
        counter[b + 13] = { midi: hi0, dur: 1.2, vel: 0.75 };
        counter[b + 15] = { midi: hi2, dur: 1.5, vel: 0.85 };
      } else {
        counter[b + 3] = { midi: hi1, dur: 1.2, vel: 0.74 };
        counter[b + 11] = { midi: hi0, dur: 1.2, vel: 0.76 };
        counter[b + 13] = { midi: hi1, dur: 1.2, vel: 0.8 };
        counter[b + 14] = { midi: hi2, dur: 1.2, vel: 0.85 };
        counter[b + 15] = { midi: hi3, dur: 1.5, vel: 0.92 };
      }
    } else if (counterStyle === 'pizz') {
      counter[b + 2] = { midi: bar.arpC[2], dur: 1.2, vel: 0.8 };
      counter[b + 6] = { midi: bar.arpC[1], dur: 1.2, vel: 0.78 };
      counter[b + 10] = { midi: bar.arpC[3 % bar.arpC.length], dur: 1.2, vel: 0.84 };
      counter[b + 14] = { midi: bar.arpC[0] + 12, dur: 1.4, vel: 0.88 };
      if (i === 3 || i === 7) {
        counter[b + 12] = { midi: bar.arpC[1] + 12, dur: 1.0, vel: 0.85 };
        counter[b + 13] = { midi: bar.arpC[2] + 12, dur: 1.0, vel: 0.9 };
      }
    } else {
      // Twinkling high fairy bell echo + sparkling Bar 4/8 turnaround chime!
      counter[b + 4] = { midi: hi2, dur: 1.8, vel: 0.72 };
      counter[b + 12] = { midi: hi3, dur: 2.0, vel: 0.8 };
      if (i === 3 || i === 7) {
        counter[b + 12] = { midi: hi0, dur: 1.1, vel: 0.76 };
        counter[b + 13] = { midi: hi1, dur: 1.1, vel: 0.8 };
        counter[b + 14] = { midi: hi2, dur: 1.1, vel: 0.86 };
        counter[b + 15] = { midi: hi3, dur: 1.5, vel: 0.92 };
      } else if (i % 2 === 1) {
        counter[b + 14] = { midi: hi2, dur: 1.4, vel: 0.82 };
        counter[b + 15] = { midi: hi1, dur: 1.4, vel: 0.76 };
      }
    }

    // Track 7: Bouncy Plump Bassline (100% diatonic!)
    if (bassStyle === 'bounce') {
      bass[b + 0] = { midi: bar.r, dur: 2.0, vel: 1.0 };
      bass[b + 3] = { midi: bar.o, dur: 1.4, vel: 0.78 };
      bass[b + 6] = { midi: bar.f, dur: 2.0, vel: 0.9 };
      bass[b + 8] = { midi: bar.r, dur: 2.0, vel: 0.96 };
      bass[b + 10] = { midi: bar.o, dur: 1.5, vel: 0.82 };
      bass[b + 12] = { midi: bar.f, dur: 2.0, vel: 0.88 };
      bass[b + 14] = { midi: bar.walkEnd ?? bar.o, dur: 1.5, vel: 0.78 };
    } else if (bassStyle === 'walk') {
      bass[b + 0] = { midi: bar.r, dur: 2.6, vel: 0.98 };
      bass[b + 4] = { midi: bar.f, dur: 2.2, vel: 0.86 };
      bass[b + 8] = { midi: bar.o, dur: 2.2, vel: 0.9 };
      bass[b + 12] = { midi: bar.f, dur: 2.2, vel: 0.84 };
      bass[b + 14] = { midi: bar.walkEnd ?? bar.o, dur: 1.5, vel: 0.76 };
    } else {
      for (let step = 0; step < 16; step += 2) {
        const m = step % 4 === 0 ? bar.r : step === 14 ? (bar.walkEnd ?? bar.f) : bar.o;
        bass[b + step] = { midi: m, dur: 1.5, vel: step % 4 === 0 ? 1.0 : 0.84 };
      }
    }
  });

  return { counter, arp, chords, pad, bass };
}

function buildDrums(
  style: 'pop' | 'musicbox' | 'sleigh' | 'festival' | 'arcade'
): Record<number, DrumHit[]> {
  const drums: Record<number, DrumHit[]> = {};
  const add = (step: number, hit: DrumHit) => {
    if (!hit) return;
    if (!drums[step]) drums[step] = [];
    drums[step].push(hit);
  };

  for (let bar = 0; bar < 8; bar++) {
    const b = bar * 16;
    const isFill = bar === 3 || bar === 7;

    if (style === 'pop') {
      add(b + 0, 'K');
      add(b + 0, bar % 2 === 0 ? 'T' : 'H');
      add(b + 2, 'H');
      add(b + 4, 'S');
      add(b + 4, 'H');
      add(b + 6, 'K');
      add(b + 6, 'H');
      add(b + 8, 'H');
      add(b + 10, 'K');
      add(b + 10, 'O');
      add(b + 12, 'S');
      add(b + 12, 'H');
      add(b + 14, 'H');
      if (bar % 2 === 1) add(b + 14, 'W');
      if (isFill) {
        add(b + 11, 'W');
        add(b + 13, 'W');
        add(b + 14, 'S');
        add(b + 15, 'T');
      }
    } else if (style === 'musicbox') {
      add(b + 0, 'K');
      add(b + 0, 'T');
      add(b + 4, 'W');
      add(b + 6, 'H');
      add(b + 8, 'K');
      add(b + 10, 'H');
      add(b + 12, 'W');
      add(b + 14, 'H');
      if (isFill) {
        add(b + 12, 'T');
        add(b + 14, 'T');
        add(b + 15, 'W');
      }
    } else if (style === 'sleigh') {
      // Sparkling festive winter sleigh-bell bounce!
      add(b + 0, 'K');
      add(b + 0, 'T');
      add(b + 2, 'B');
      add(b + 4, 'S');
      add(b + 6, 'B');
      add(b + 8, 'K');
      add(b + 10, 'B');
      add(b + 12, 'S');
      add(b + 12, 'C');
      add(b + 14, 'B');
      if (isFill) {
        add(b + 11, 'W');
        add(b + 13, 'B');
        add(b + 14, 'S');
        add(b + 15, 'T');
      }
    } else if (style === 'festival') {
      add(b + 0, 'K');
      add(b + 0, 'T');
      add(b + 2, 'W');
      add(b + 3, 'K');
      add(b + 4, 'S');
      add(b + 6, 'K');
      add(b + 6, 'H');
      add(b + 8, 'K');
      add(b + 8, 'W');
      add(b + 10, 'O');
      add(b + 12, 'S');
      add(b + 12, 'C');
      add(b + 14, 'W');
      if (isFill) {
        add(b + 11, 'K');
        add(b + 13, 'S');
        add(b + 14, 'S');
        add(b + 15, 'T');
      }
    } else {
      add(b + 0, 'K');
      add(b + 0, 'H');
      add(b + 2, 'H');
      add(b + 4, 'S');
      add(b + 4, 'C');
      add(b + 6, 'O');
      add(b + 8, 'K');
      add(b + 8, 'H');
      add(b + 10, 'K');
      add(b + 10, 'H');
      add(b + 12, 'S');
      add(b + 12, 'C');
      add(b + 14, 'H');
      add(b + 15, 'H');
      if (isFill) {
        add(b + 10, 'W');
        add(b + 13, 'S');
        add(b + 14, 'S');
        add(b + 15, 'C');
      }
    }
  }
  return drums;
}

// ============================================================================
// 1. 「晴空大冒险」 (Sunny Mochi Adventure — C Major · 132 BPM · Emerald)
// ============================================================================
function composeSunnySong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    0: { midi: N.G5, dur: 2, vel: 1.0 },
    2: { midi: N.E5, dur: 1.5, vel: 0.9 },
    4: { midi: N.C5, dur: 2, vel: 0.95 },
    6: { midi: N.D5, dur: 1.5, vel: 0.88 },
    8: { midi: N.E5, dur: 2, vel: 1.0 },
    10: { midi: N.G5, dur: 2, vel: 1.05 },
    12: { midi: N.A5, dur: 2, vel: 1.05 },
    14: { midi: N.G5, dur: 2, vel: 0.92 },

    16: { midi: N.E5, dur: 3, vel: 0.98 },
    20: { midi: N.C5, dur: 1.5, vel: 0.9 },
    22: { midi: N.D5, dur: 1.5, vel: 0.92 },
    24: { midi: N.E5, dur: 2, vel: 1.0 },
    26: { midi: N.G5, dur: 2, vel: 1.0 },
    28: { midi: N.E5, dur: 2, vel: 0.92 },
    30: { midi: N.C5, dur: 2, vel: 0.88 },

    32: { midi: N.A5, dur: 2, vel: 1.05 },
    34: { midi: N.G5, dur: 1.5, vel: 0.92 },
    36: { midi: N.F5, dur: 2, vel: 0.96 },
    38: { midi: N.E5, dur: 1.5, vel: 0.9 },
    40: { midi: N.F5, dur: 2, vel: 1.0 },
    42: { midi: N.A5, dur: 2, vel: 1.06 },
    44: { midi: N.C6, dur: 3, vel: 1.1 },

    48: { midi: N.B5, dur: 2, vel: 1.02 },
    50: { midi: N.A5, dur: 2, vel: 0.95 },
    52: { midi: N.G5, dur: 3, vel: 1.0 },
    56: { midi: N.D5, dur: 1.5, vel: 0.85 },
    58: { midi: N.E5, dur: 1.5, vel: 0.9 },
    60: { midi: N.F5, dur: 1.5, vel: 0.95 },
    62: { midi: N.G5, dur: 2, vel: 1.0 },

    64: { midi: N.B5, dur: 2, vel: 1.04 },
    66: { midi: N.G5, dur: 1.5, vel: 0.92 },
    68: { midi: N.E5, dur: 2, vel: 0.95 },
    70: { midi: N.G5, dur: 1.5, vel: 0.95 },
    72: { midi: N.B5, dur: 2, vel: 1.05 },
    74: { midi: N.D6, dur: 2, vel: 1.1 },
    76: { midi: N.B5, dur: 2, vel: 1.0 },
    78: { midi: N.G5, dur: 2, vel: 0.92 },

    80: { midi: N.C6, dur: 3, vel: 1.1 },
    84: { midi: N.A5, dur: 1.5, vel: 0.95 },
    86: { midi: N.G5, dur: 1.5, vel: 0.92 },
    88: { midi: N.A5, dur: 2, vel: 1.02 },
    90: { midi: N.C6, dur: 2, vel: 1.08 },
    92: { midi: N.E6, dur: 3, vel: 1.12 },

    96: { midi: N.D6, dur: 2, vel: 1.05 },
    98: { midi: N.C6, dur: 1.5, vel: 0.98 },
    100: { midi: N.A5, dur: 2, vel: 0.96 },
    102: { midi: N.F5, dur: 1.5, vel: 0.9 },
    104: { midi: N.A5, dur: 2, vel: 1.0 },
    106: { midi: N.C6, dur: 2, vel: 1.04 },
    108: { midi: N.A5, dur: 2, vel: 0.96 },
    110: { midi: N.F5, dur: 2, vel: 0.92 },

    112: { midi: N.G5, dur: 3, vel: 1.02 },
    116: { midi: N.A5, dur: 2, vel: 1.0 },
    118: { midi: N.B5, dur: 2, vel: 1.05 },
    120: { midi: N.D6, dur: 3, vel: 1.1 },
    124: { midi: N.B5, dur: 2, vel: 0.95 },
    126: { midi: N.A5, dur: 2, vel: 0.92 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.E5, dur: 2, vel: 0.72 },
    4: { midi: N.G4, dur: 2, vel: 0.68 },
    8: { midi: N.C5, dur: 2, vel: 0.75 },
    12: { midi: N.E5, dur: 2, vel: 0.76 },
    16: { midi: N.C5, dur: 3, vel: 0.72 },
    24: { midi: N.C5, dur: 2, vel: 0.72 },
    26: { midi: N.E5, dur: 2, vel: 0.76 },
    28: { midi: N.C5, dur: 2, vel: 0.7 },
    32: { midi: N.F5, dur: 2, vel: 0.76 },
    36: { midi: N.C5, dur: 2, vel: 0.7 },
    40: { midi: N.C5, dur: 2, vel: 0.74 },
    42: { midi: N.F5, dur: 2, vel: 0.78 },
    44: { midi: N.A5, dur: 3, vel: 0.82 },
    48: { midi: N.G5, dur: 2, vel: 0.78 },
    50: { midi: N.F5, dur: 2, vel: 0.74 },
    52: { midi: N.D5, dur: 3, vel: 0.74 },
    64: { midi: N.G5, dur: 2, vel: 0.78 },
    68: { midi: N.B4, dur: 2, vel: 0.7 },
    72: { midi: N.G5, dur: 2, vel: 0.8 },
    74: { midi: N.B5, dur: 2, vel: 0.84 },
    80: { midi: N.A5, dur: 3, vel: 0.82 },
    88: { midi: N.E5, dur: 2, vel: 0.76 },
    90: { midi: N.A5, dur: 2, vel: 0.82 },
    92: { midi: N.C6, dur: 3, vel: 0.88 },
    96: { midi: N.A5, dur: 2, vel: 0.8 },
    100: { midi: N.F5, dur: 2, vel: 0.75 },
    104: { midi: N.F5, dur: 2, vel: 0.76 },
    106: { midi: N.A5, dur: 2, vel: 0.8 },
    112: { midi: N.D5, dur: 3, vel: 0.76 },
    116: { midi: N.F5, dur: 2, vel: 0.78 },
    118: { midi: N.G5, dur: 2, vel: 0.82 },
    120: { midi: N.B5, dur: 3, vel: 0.86 },
  };

  const prog: BarSpec[] = [
    { arpC: [N.C5, N.E5, N.G5, N.B5], stabC: [N.C4, N.E4, N.G4, N.B4], r: N.C3, f: N.G3, o: N.C4 },
    { arpC: [N.A4, N.C5, N.E5, N.G5], stabC: [N.A3, N.C4, N.E4, N.G4], r: N.A2, f: N.E3, o: N.A3 },
    { arpC: [N.F4, N.A4, N.C5, N.E5], stabC: [N.F4, N.A4, N.C5], r: N.F2, f: N.C3, o: N.F3 },
    { arpC: [N.G4, N.B4, N.D5, N.F5], stabC: [N.G4, N.B4, N.D5], r: N.G2, f: N.D3, o: N.G3 },
    { arpC: [N.E5, N.G5, N.B5, N.D6], stabC: [N.E4, N.G4, N.B4], r: N.E2, f: N.B2, o: N.E3 },
    { arpC: [N.A4, N.C5, N.E5, N.G5], stabC: [N.A3, N.C4, N.E4, N.G4], r: N.A2, f: N.E3, o: N.A3 },
    { arpC: [N.D5, N.F5, N.A5, N.C6], stabC: [N.D4, N.F4, N.A4], r: N.D3, f: N.A3, o: N.D4 },
    { arpC: [N.G4, N.B4, N.D5, N.G5], stabC: [N.G4, N.B4, N.D5, N.F5], r: N.G2, f: N.D3, o: N.G3 },
  ];

  const backing = populateBackingTracks(
    prog,
    [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2],
    [2, 6, 10, 14],
    1.5,
    'bounce',
    'sparkle'
  );

  return {
    id: 'sunny',
    title: '晴空大冒险',
    subtitle: 'Sunny Mochi · C Major 132 BPM',
    bpm: 132,
    steps: 128,
    scalePitchClasses: [0, 2, 4, 5, 7, 9, 11],
    voices: {
      lead: 'cuteLead',
      harmony: 'flute',
      counter: 'glockenspiel',
      arp: 'bellCelesta',
      chords: 'marimba',
      pad: 'brightPad',
      bass: 'bouncyBass',
    },
    volumes: {
      lead: 0.135,
      harmony: 0.08,
      counter: 0.068,
      arp: 0.062,
      chords: 0.082,
      pad: 0.048,
      bass: 0.132,
      drums: 0.118,
    },
    lead,
    harmony,
    ...backing,
    drums: buildDrums('pop'),
  };
}

// ============================================================================
// 2. 「糖果八音盒」 (Candy Crystal Music-Box — F Major · 128 BPM · Crystal)
// ============================================================================
function composeCandySong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    0: { midi: N.C6, dur: 2, vel: 1.0 },
    2: { midi: N.A5, dur: 2, vel: 0.92 },
    4: { midi: N.F5, dur: 2, vel: 0.94 },
    6: { midi: N.G5, dur: 2, vel: 0.9 },
    8: { midi: N.A5, dur: 2, vel: 1.0 },
    10: { midi: N.C6, dur: 2, vel: 1.05 },
    12: { midi: N.D6, dur: 2, vel: 1.05 },
    14: { midi: N.C6, dur: 2, vel: 0.95 },

    16: { midi: N.A5, dur: 3, vel: 0.98 },
    20: { midi: N.F5, dur: 2, vel: 0.9 },
    22: { midi: N.G5, dur: 2, vel: 0.92 },
    24: { midi: N.A5, dur: 2, vel: 1.0 },
    26: { midi: N.Bb5, dur: 2, vel: 1.0 },
    28: { midi: N.A5, dur: 2, vel: 0.94 },
    30: { midi: N.G5, dur: 2, vel: 0.88 },

    32: { midi: N.F5, dur: 2, vel: 0.96 },
    34: { midi: N.A5, dur: 2, vel: 1.0 },
    36: { midi: N.Bb5, dur: 2, vel: 1.02 },
    38: { midi: N.D6, dur: 2, vel: 1.08 },
    40: { midi: N.C6, dur: 2, vel: 1.04 },
    42: { midi: N.Bb5, dur: 2, vel: 0.98 },
    44: { midi: N.A5, dur: 3, vel: 1.0 },

    48: { midi: N.G5, dur: 2, vel: 0.95 },
    50: { midi: N.A5, dur: 2, vel: 0.98 },
    52: { midi: N.Bb5, dur: 2, vel: 1.0 },
    54: { midi: N.C6, dur: 2, vel: 1.05 },
    56: { midi: N.E6, dur: 3, vel: 1.1 },
    60: { midi: N.D6, dur: 2, vel: 1.0 },
    62: { midi: N.C6, dur: 2, vel: 0.96 },

    64: { midi: N.E6, dur: 2, vel: 1.06 },
    66: { midi: N.C6, dur: 2, vel: 0.98 },
    68: { midi: N.A5, dur: 2, vel: 0.96 },
    70: { midi: N.C6, dur: 2, vel: 0.98 },
    72: { midi: N.E6, dur: 2, vel: 1.08 },
    74: { midi: N.F6, dur: 2, vel: 1.12 },
    76: { midi: N.E6, dur: 2, vel: 1.04 },
    78: { midi: N.C6, dur: 2, vel: 0.96 },

    80: { midi: N.D6, dur: 3, vel: 1.06 },
    84: { midi: N.A5, dur: 2, vel: 0.94 },
    86: { midi: N.C6, dur: 2, vel: 0.98 },
    88: { midi: N.D6, dur: 2, vel: 1.04 },
    90: { midi: N.F6, dur: 2, vel: 1.1 },
    92: { midi: N.D6, dur: 3, vel: 1.02 },

    96: { midi: N.Bb5, dur: 2, vel: 0.98 },
    98: { midi: N.C6, dur: 2, vel: 1.0 },
    100: { midi: N.D6, dur: 2, vel: 1.04 },
    102: { midi: N.F6, dur: 2, vel: 1.1 },
    104: { midi: N.D6, dur: 2, vel: 1.02 },
    106: { midi: N.C6, dur: 2, vel: 0.98 },
    108: { midi: N.Bb5, dur: 2, vel: 0.94 },
    110: { midi: N.A5, dur: 2, vel: 0.92 },

    112: { midi: N.G5, dur: 2, vel: 0.96 },
    114: { midi: N.C6, dur: 2, vel: 1.02 },
    116: { midi: N.E6, dur: 2, vel: 1.08 },
    118: { midi: N.G6, dur: 3, vel: 1.12 },
    122: { midi: N.E6, dur: 2, vel: 1.0 },
    124: { midi: N.D6, dur: 2, vel: 0.96 },
    126: { midi: N.C6, dur: 2, vel: 0.94 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.A5, dur: 2, vel: 0.72 },
    4: { midi: N.C5, dur: 2, vel: 0.68 },
    8: { midi: N.F5, dur: 2, vel: 0.74 },
    12: { midi: N.A5, dur: 2, vel: 0.76 },
    16: { midi: N.F5, dur: 3, vel: 0.72 },
    24: { midi: N.F5, dur: 2, vel: 0.72 },
    28: { midi: N.F5, dur: 2, vel: 0.7 },
    32: { midi: N.D5, dur: 2, vel: 0.72 },
    36: { midi: N.F5, dur: 2, vel: 0.76 },
    40: { midi: N.A5, dur: 2, vel: 0.78 },
    44: { midi: N.F5, dur: 3, vel: 0.75 },
    48: { midi: N.E5, dur: 2, vel: 0.72 },
    52: { midi: N.G5, dur: 2, vel: 0.76 },
    56: { midi: N.C6, dur: 3, vel: 0.82 },
    64: { midi: N.C6, dur: 2, vel: 0.8 },
    68: { midi: N.E5, dur: 2, vel: 0.72 },
    72: { midi: N.C6, dur: 2, vel: 0.82 },
    74: { midi: N.D6, dur: 2, vel: 0.84 },
    80: { midi: N.A5, dur: 3, vel: 0.78 },
    88: { midi: N.A5, dur: 2, vel: 0.78 },
    90: { midi: N.D6, dur: 2, vel: 0.84 },
    96: { midi: N.G5, dur: 2, vel: 0.76 },
    100: { midi: N.Bb5, dur: 2, vel: 0.8 },
    104: { midi: N.Bb5, dur: 2, vel: 0.78 },
    112: { midi: N.E5, dur: 2, vel: 0.74 },
    116: { midi: N.C6, dur: 2, vel: 0.82 },
    118: { midi: N.E6, dur: 3, vel: 0.86 },
  };

  const prog: BarSpec[] = [
    { arpC: [N.F4, N.A4, N.C5, N.E5], stabC: [N.F4, N.A4, N.C5], r: N.F2, f: N.C3, o: N.F3, walkEnd: N.E3 },
    { arpC: [N.D4, N.F4, N.A4, N.C5], stabC: [N.D4, N.F4, N.A4], r: N.D3, f: N.A3, o: N.D4, walkEnd: N.C4 },
    { arpC: [N.Bb4, N.D5, N.F5, N.A5], stabC: [N.Bb3, N.D4, N.F4], r: N.Bb2, f: N.F3, o: N.Bb3, walkEnd: N.A3 },
    { arpC: [N.C5, N.E5, N.G5, N.Bb5], stabC: [N.C4, N.E4, N.G4], r: N.C3, f: N.G3, o: N.C4, walkEnd: N.G3 },
    { arpC: [N.A4, N.C5, N.E5, N.G5], stabC: [N.A3, N.C4, N.E4], r: N.A2, f: N.E3, o: N.A3, walkEnd: N.G3 },
    { arpC: [N.D5, N.F5, N.A5, N.C6], stabC: [N.D4, N.F4, N.A4], r: N.D3, f: N.A3, o: N.D4, walkEnd: N.C4 },
    { arpC: [N.G4, N.Bb4, N.D5, N.F5], stabC: [N.G4, N.Bb4, N.D5], r: N.G2, f: N.D3, o: N.G3, walkEnd: N.A3 },
    { arpC: [N.C5, N.E5, N.G5, N.C6], stabC: [N.C4, N.E4, N.G4, N.Bb4], r: N.C3, f: N.G3, o: N.C4, walkEnd: N.G3 },
  ];

  const backing = populateBackingTracks(
    prog,
    [0, 2, 1, 3, 2, 0, 3, 1, 0, 1, 2, 3, 2, 1, 3, 2],
    [0, 6, 12],
    2.0,
    'walk',
    'bell'
  );

  return {
    id: 'candy',
    title: '糖果八音盒',
    subtitle: 'Crystal Music-Box · F Major 128 BPM',
    bpm: 128,
    steps: 128,
    scalePitchClasses: [5, 7, 9, 10, 0, 2, 4],
    voices: {
      lead: 'bellCelesta',
      harmony: 'flute',
      counter: 'glockenspiel',
      arp: 'marimba',
      chords: 'pizzicato',
      pad: 'brightPad',
      bass: 'bouncyBass',
    },
    volumes: {
      lead: 0.132,
      harmony: 0.084,
      counter: 0.07,
      arp: 0.07,
      chords: 0.075,
      pad: 0.052,
      bass: 0.128,
      drums: 0.102,
    },
    lead,
    harmony,
    ...backing,
    drums: buildDrums('musicbox'),
  };
}

// ============================================================================
// 3. 「雪顶铃铛舞」 (Snowbell Sleigh Dance — G Major · 138 BPM · Glacier)
// Sparkling winter wonderland glockenspiel + flute + sleigh bell bounce!
// ============================================================================
function composeFrostSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Bar 1 (Gmaj7): twinkling dancing winter bells!
    0: { midi: N.D6, dur: 2, vel: 1.02 },
    2: { midi: N.B5, dur: 1.5, vel: 0.94 },
    4: { midi: N.G5, dur: 2, vel: 0.96 },
    6: { midi: N.A5, dur: 1.5, vel: 0.92 },
    8: { midi: N.B5, dur: 2, vel: 1.0 },
    10: { midi: N.D6, dur: 2, vel: 1.06 },
    12: { midi: N.E6, dur: 2, vel: 1.08 },
    14: { midi: N.D6, dur: 2, vel: 0.96 },
    // Bar 2 (Em7): frosty joyful pirouette!
    16: { midi: N.B5, dur: 3, vel: 1.0 },
    20: { midi: N.G5, dur: 1.5, vel: 0.92 },
    22: { midi: N.A5, dur: 1.5, vel: 0.94 },
    24: { midi: N.B5, dur: 2, vel: 1.0 },
    26: { midi: N.E6, dur: 2, vel: 1.06 },
    28: { midi: N.D6, dur: 2, vel: 1.0 },
    30: { midi: N.B5, dur: 2, vel: 0.94 },
    // Bar 3 (Cmaj7): warm sparkling cocoa cheer!
    32: { midi: N.C6, dur: 2, vel: 1.02 },
    34: { midi: N.D6, dur: 1.5, vel: 0.98 },
    36: { midi: N.E6, dur: 2, vel: 1.08 },
    38: { midi: N.G6, dur: 2, vel: 1.12 },
    40: { midi: N.E6, dur: 2, vel: 1.04 },
    42: { midi: N.D6, dur: 2, vel: 1.0 },
    44: { midi: N.C6, dur: 3, vel: 1.0 },
    // Bar 4 (D7): jingling turnaround cascade!
    48: { midi: N.A5, dur: 2, vel: 0.96 },
    50: { midi: N.B5, dur: 2, vel: 1.0 },
    52: { midi: N.C6, dur: 2, vel: 1.02 },
    54: { midi: N.D6, dur: 2, vel: 1.06 },
    56: { midi: N.Fs6, dur: 3, vel: 1.12 },
    60: { midi: N.E6, dur: 2, vel: 1.02 },
    62: { midi: N.D6, dur: 2, vel: 0.98 },

    // Bar 5 (Bm7 — soaring aurora snowflake chorus!)
    64: { midi: N.Fs6, dur: 2, vel: 1.1 },
    66: { midi: N.D6, dur: 1.5, vel: 1.0 },
    68: { midi: N.B5, dur: 2, vel: 0.98 },
    70: { midi: N.D6, dur: 1.5, vel: 1.0 },
    72: { midi: N.Fs6, dur: 2, vel: 1.12 },
    74: { midi: N.G6, dur: 2, vel: 1.15 },
    76: { midi: N.Fs6, dur: 2, vel: 1.06 },
    78: { midi: N.D6, dur: 2, vel: 0.98 },
    // Bar 6 (Em7): bright ice-skate twirl!
    80: { midi: N.E6, dur: 3, vel: 1.08 },
    84: { midi: N.B5, dur: 1.5, vel: 0.96 },
    86: { midi: N.D6, dur: 1.5, vel: 1.0 },
    88: { midi: N.E6, dur: 2, vel: 1.06 },
    90: { midi: N.G6, dur: 2, vel: 1.14 },
    92: { midi: N.E6, dur: 3, vel: 1.06 },
    // Bar 7 (Am7 -> Cmaj7): sunny alpine glide!
    96: { midi: N.C6, dur: 2, vel: 1.0 },
    98: { midi: N.D6, dur: 2, vel: 1.02 },
    100: { midi: N.E6, dur: 2, vel: 1.08 },
    102: { midi: N.G6, dur: 2, vel: 1.14 },
    104: { midi: N.E6, dur: 2, vel: 1.06 },
    106: { midi: N.D6, dur: 2, vel: 1.0 },
    108: { midi: N.C6, dur: 2, vel: 0.98 },
    110: { midi: N.B5, dur: 2, vel: 0.94 },
    // Bar 8 (D7 -> sleigh-bell summit chime!)
    112: { midi: N.A5, dur: 2, vel: 0.98 },
    114: { midi: N.D6, dur: 2, vel: 1.04 },
    116: { midi: N.Fs6, dur: 2, vel: 1.1 },
    118: { midi: N.A6, dur: 3, vel: 1.15 },
    122: { midi: N.Fs6, dur: 2, vel: 1.04 },
    124: { midi: N.E6, dur: 2, vel: 1.0 },
    126: { midi: N.D6, dur: 2, vel: 0.96 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.B5, dur: 2, vel: 0.74 },
    4: { midi: N.D5, dur: 2, vel: 0.7 },
    8: { midi: N.G5, dur: 2, vel: 0.76 },
    12: { midi: N.B5, dur: 2, vel: 0.78 },
    16: { midi: N.G5, dur: 3, vel: 0.74 },
    24: { midi: N.G5, dur: 2, vel: 0.74 },
    26: { midi: N.B5, dur: 2, vel: 0.78 },
    28: { midi: N.A5, dur: 2, vel: 0.74 },
    32: { midi: N.G5, dur: 2, vel: 0.76 },
    36: { midi: N.C6, dur: 2, vel: 0.82 },
    38: { midi: N.E6, dur: 2, vel: 0.85 },
    44: { midi: N.G5, dur: 2, vel: 0.78 },
    48: { midi: N.Fs5, dur: 2, vel: 0.74 },
    52: { midi: N.A5, dur: 2, vel: 0.78 },
    56: { midi: N.D6, dur: 3, vel: 0.84 },
    60: { midi: N.C6, dur: 2, vel: 0.8 },
    64: { midi: N.D6, dur: 2, vel: 0.82 },
    68: { midi: N.G5, dur: 2, vel: 0.75 },
    72: { midi: N.D6, dur: 2, vel: 0.84 },
    74: { midi: N.E6, dur: 2, vel: 0.86 },
    80: { midi: N.B5, dur: 3, vel: 0.8 },
    88: { midi: N.B5, dur: 2, vel: 0.8 },
    90: { midi: N.E6, dur: 2, vel: 0.86 },
    96: { midi: N.A5, dur: 2, vel: 0.76 },
    100: { midi: N.C6, dur: 2, vel: 0.82 },
    104: { midi: N.C6, dur: 2, vel: 0.8 },
    112: { midi: N.Fs5, dur: 2, vel: 0.74 },
    116: { midi: N.D6, dur: 2, vel: 0.84 },
    118: { midi: N.Fs6, dur: 3, vel: 0.88 },
    122: { midi: N.D6, dur: 2, vel: 0.8 },
    124: { midi: N.C6, dur: 2, vel: 0.78 },
    126: { midi: N.B5, dur: 2, vel: 0.76 },
  };

  const prog: BarSpec[] = [
    { arpC: [N.G4, N.B4, N.D5, N.Fs5], stabC: [N.G4, N.B4, N.D5], r: N.G2, f: N.D3, o: N.G3 },
    { arpC: [N.E5, N.G5, N.B5, N.D6], stabC: [N.E4, N.G4, N.B4], r: N.E2, f: N.B2, o: N.E3 },
    { arpC: [N.C5, N.E5, N.G5, N.B5], stabC: [N.C4, N.E4, N.G4], r: N.C3, f: N.G3, o: N.C4 },
    { arpC: [N.D5, N.Fs5, N.A5, N.C6], stabC: [N.D4, N.Fs4, N.A4], r: N.D3, f: N.A3, o: N.D4 },
    { arpC: [N.B4, N.D5, N.Fs5, N.A5], stabC: [N.B3, N.D4, N.Fs4], r: N.B2, f: N.Fs3, o: N.B3 },
    { arpC: [N.E5, N.G5, N.B5, N.D6], stabC: [N.E4, N.G4, N.B4], r: N.E2, f: N.B2, o: N.E3 },
    { arpC: [N.A4, N.C5, N.E5, N.G5], stabC: [N.A3, N.C4, N.E4], r: N.A2, f: N.E3, o: N.A3 },
    { arpC: [N.D5, N.Fs5, N.A5, N.D6], stabC: [N.D4, N.Fs4, N.A4, N.C5], r: N.D3, f: N.A3, o: N.D4 },
  ];

  const backing = populateBackingTracks(
    prog,
    [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 3, 1, 2, 3, 1, 0],
    [2, 6, 10, 14],
    1.5,
    'bounce',
    'pizz'
  );

  return {
    id: 'frost',
    title: '雪顶铃铛舞',
    subtitle: 'Snowbell Dance · G Major 138 BPM',
    bpm: 138,
    steps: 128,
    scalePitchClasses: [7, 9, 11, 0, 2, 4, 6],
    voices: {
      lead: 'glockenspiel',
      harmony: 'flute',
      counter: 'pizzicato',
      arp: 'bellCelesta',
      chords: 'marimba',
      pad: 'brightPad',
      bass: 'bouncyBass',
    },
    volumes: {
      lead: 0.132,
      harmony: 0.084,
      counter: 0.072,
      arp: 0.062,
      chords: 0.078,
      pad: 0.05,
      bass: 0.132,
      drums: 0.118,
    },
    lead,
    harmony,
    ...backing,
    drums: buildDrums('sleigh'),
  };
}

// ============================================================================
// 4. 「绯樱风车祭」 (Sakura Pinwheel Festival — D Major · 136 BPM · Sakura)
// ============================================================================
function composeSakuraSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    0: { midi: N.A5, dur: 2, vel: 1.02 },
    2: { midi: N.B5, dur: 1.5, vel: 0.96 },
    4: { midi: N.D6, dur: 2, vel: 1.08 },
    6: { midi: N.B5, dur: 1.5, vel: 0.94 },
    8: { midi: N.A5, dur: 2, vel: 1.0 },
    10: { midi: N.Fs5, dur: 2, vel: 0.95 },
    12: { midi: N.E5, dur: 2, vel: 0.92 },
    14: { midi: N.Fs5, dur: 2, vel: 0.96 },

    16: { midi: N.D5, dur: 2, vel: 0.95 },
    18: { midi: N.E5, dur: 2, vel: 0.95 },
    20: { midi: N.Fs5, dur: 2, vel: 1.0 },
    22: { midi: N.A5, dur: 2, vel: 1.02 },
    24: { midi: N.B5, dur: 3, vel: 1.06 },
    28: { midi: N.A5, dur: 2, vel: 0.96 },
    30: { midi: N.Fs5, dur: 2, vel: 0.92 },

    32: { midi: N.B5, dur: 2, vel: 1.05 },
    34: { midi: N.D6, dur: 2, vel: 1.08 },
    36: { midi: N.E6, dur: 2, vel: 1.12 },
    38: { midi: N.D6, dur: 2, vel: 1.04 },
    40: { midi: N.B5, dur: 2, vel: 1.0 },
    42: { midi: N.A5, dur: 2, vel: 0.98 },
    44: { midi: N.G5, dur: 3, vel: 0.96 },

    48: { midi: N.A5, dur: 2, vel: 1.0 },
    50: { midi: N.B5, dur: 2, vel: 1.02 },
    52: { midi: N.Cs6, dur: 2, vel: 1.06 },
    54: { midi: N.E6, dur: 2, vel: 1.1 },
    56: { midi: N.D6, dur: 2, vel: 1.04 },
    58: { midi: N.Cs6, dur: 2, vel: 1.0 },
    60: { midi: N.A5, dur: 3, vel: 0.98 },

    64: { midi: N.D6, dur: 3, vel: 1.08 },
    68: { midi: N.E6, dur: 2, vel: 1.1 },
    70: { midi: N.Fs6, dur: 2, vel: 1.14 },
    72: { midi: N.E6, dur: 2, vel: 1.06 },
    74: { midi: N.D6, dur: 2, vel: 1.04 },
    76: { midi: N.B5, dur: 3, vel: 1.0 },

    80: { midi: N.A5, dur: 2, vel: 1.0 },
    82: { midi: N.B5, dur: 2, vel: 1.02 },
    84: { midi: N.D6, dur: 2, vel: 1.08 },
    86: { midi: N.Fs6, dur: 2, vel: 1.12 },
    88: { midi: N.E6, dur: 2, vel: 1.06 },
    90: { midi: N.D6, dur: 2, vel: 1.04 },
    92: { midi: N.B5, dur: 3, vel: 1.0 },

    96: { midi: N.G5, dur: 2, vel: 0.96 },
    98: { midi: N.A5, dur: 2, vel: 0.98 },
    100: { midi: N.B5, dur: 2, vel: 1.04 },
    102: { midi: N.D6, dur: 2, vel: 1.08 },
    104: { midi: N.E6, dur: 2, vel: 1.1 },
    106: { midi: N.D6, dur: 2, vel: 1.04 },
    108: { midi: N.B5, dur: 2, vel: 1.0 },
    110: { midi: N.A5, dur: 2, vel: 0.96 },

    112: { midi: N.A5, dur: 2, vel: 1.02 },
    114: { midi: N.Cs6, dur: 2, vel: 1.06 },
    116: { midi: N.E6, dur: 2, vel: 1.1 },
    118: { midi: N.D6, dur: 2, vel: 1.05 },
    120: { midi: N.Cs6, dur: 2, vel: 1.02 },
    122: { midi: N.B5, dur: 2, vel: 0.98 },
    124: { midi: N.A5, dur: 3, vel: 1.0 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.Fs5, dur: 2, vel: 0.74 },
    4: { midi: N.A5, dur: 2, vel: 0.78 },
    8: { midi: N.Fs5, dur: 2, vel: 0.72 },
    12: { midi: N.D5, dur: 2, vel: 0.7 },
    16: { midi: N.B4, dur: 2, vel: 0.68 },
    20: { midi: N.D5, dur: 2, vel: 0.74 },
    24: { midi: N.Fs5, dur: 3, vel: 0.78 },
    32: { midi: N.G5, dur: 2, vel: 0.76 },
    36: { midi: N.B5, dur: 2, vel: 0.82 },
    40: { midi: N.G5, dur: 2, vel: 0.74 },
    48: { midi: N.E5, dur: 2, vel: 0.72 },
    52: { midi: N.A5, dur: 2, vel: 0.78 },
    56: { midi: N.B5, dur: 2, vel: 0.78 },
    64: { midi: N.B5, dur: 3, vel: 0.82 },
    70: { midi: N.D6, dur: 2, vel: 0.86 },
    76: { midi: N.G5, dur: 3, vel: 0.78 },
    80: { midi: N.Fs5, dur: 2, vel: 0.74 },
    86: { midi: N.D6, dur: 2, vel: 0.85 },
    96: { midi: N.E5, dur: 2, vel: 0.72 },
    100: { midi: N.G5, dur: 2, vel: 0.78 },
    104: { midi: N.B5, dur: 2, vel: 0.82 },
    112: { midi: N.E5, dur: 2, vel: 0.74 },
    116: { midi: N.Cs6, dur: 2, vel: 0.82 },
    124: { midi: N.Fs5, dur: 3, vel: 0.76 },
  };

  const prog: BarSpec[] = [
    { arpC: [N.D5, N.Fs5, N.A5, N.Cs6], stabC: [N.D4, N.Fs4, N.A4], r: N.D3, f: N.A3, o: N.D4 },
    { arpC: [N.B4, N.D5, N.Fs5, N.A5], stabC: [N.B3, N.D4, N.Fs4], r: N.B2, f: N.Fs3, o: N.B3 },
    { arpC: [N.G4, N.B4, N.D5, N.Fs5], stabC: [N.G4, N.B4, N.D5], r: N.G2, f: N.D3, o: N.G3 },
    { arpC: [N.A4, N.Cs5, N.E5, N.G5], stabC: [N.A4, N.Cs5, N.E5], r: N.A2, f: N.E3, o: N.A3 },
    { arpC: [N.G4, N.B4, N.D5, N.Fs5], stabC: [N.G4, N.B4, N.D5], r: N.G2, f: N.D3, o: N.G3 },
    { arpC: [N.Fs4, N.A4, N.Cs5, N.E5], stabC: [N.Fs4, N.A4, N.Cs5], r: N.Fs2, f: N.Cs3, o: N.Fs3 },
    { arpC: [N.E5, N.G5, N.B5, N.D6], stabC: [N.E4, N.G4, N.B4], r: N.E2, f: N.B2, o: N.E3 },
    { arpC: [N.A4, N.Cs5, N.E5, N.A5], stabC: [N.A4, N.Cs5, N.E5], r: N.A2, f: N.E3, o: N.A3 },
  ];

  const backing = populateBackingTracks(
    prog,
    [0, 1, 2, 3, 2, 1, 0, 2, 1, 3, 2, 1, 0, 2, 3, 2],
    [2, 6, 10, 14],
    1.4,
    'bounce',
    'bell'
  );

  return {
    id: 'sakura',
    title: '绯樱风车祭',
    subtitle: 'Sakura Festival · D Major 136 BPM',
    bpm: 136,
    steps: 128,
    scalePitchClasses: [2, 4, 6, 7, 9, 11, 1],
    voices: {
      lead: 'flute',
      harmony: 'bellCelesta',
      counter: 'glockenspiel',
      arp: 'kotoPluck',
      chords: 'kotoPluck',
      pad: 'brightPad',
      bass: 'bouncyBass',
    },
    volumes: {
      lead: 0.138,
      harmony: 0.082,
      counter: 0.068,
      arp: 0.075,
      chords: 0.08,
      pad: 0.048,
      bass: 0.132,
      drums: 0.12,
    },
    lead,
    harmony,
    ...backing,
    drums: buildDrums('festival'),
  };
}

// ============================================================================
// 5. 「团子冲刺狂想」 (Mochi Dash Rhapsody — A Major · 146 BPM · Volcano)
// ============================================================================
function composeDashSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    0: { midi: N.E5, dur: 1.5, vel: 1.05 },
    2: { midi: N.A5, dur: 2, vel: 1.08 },
    4: { midi: N.Cs6, dur: 2, vel: 1.1 },
    6: { midi: N.B5, dur: 1.5, vel: 0.98 },
    8: { midi: N.A5, dur: 2, vel: 1.02 },
    10: { midi: N.Cs6, dur: 2, vel: 1.08 },
    12: { midi: N.E6, dur: 3, vel: 1.14 },

    16: { midi: N.D6, dur: 2, vel: 1.06 },
    18: { midi: N.Cs6, dur: 1.5, vel: 1.0 },
    20: { midi: N.B5, dur: 2, vel: 1.0 },
    22: { midi: N.A5, dur: 1.5, vel: 0.96 },
    24: { midi: N.B5, dur: 2, vel: 1.02 },
    26: { midi: N.Cs6, dur: 2, vel: 1.06 },
    28: { midi: N.A5, dur: 3, vel: 1.0 },

    32: { midi: N.Fs5, dur: 1.5, vel: 0.96 },
    34: { midi: N.A5, dur: 2, vel: 1.04 },
    36: { midi: N.D6, dur: 2, vel: 1.1 },
    38: { midi: N.Cs6, dur: 1.5, vel: 1.02 },
    40: { midi: N.B5, dur: 2, vel: 1.0 },
    42: { midi: N.A5, dur: 2, vel: 0.98 },
    44: { midi: N.Fs5, dur: 3, vel: 0.96 },

    48: { midi: N.Gs5, dur: 2, vel: 1.0 },
    50: { midi: N.A5, dur: 2, vel: 1.04 },
    52: { midi: N.B5, dur: 2, vel: 1.08 },
    54: { midi: N.Cs6, dur: 2, vel: 1.1 },
    56: { midi: N.E6, dur: 2, vel: 1.14 },
    58: { midi: N.D6, dur: 2, vel: 1.06 },
    60: { midi: N.B5, dur: 3, vel: 1.02 },

    64: { midi: N.Cs6, dur: 2, vel: 1.08 },
    66: { midi: N.E6, dur: 2, vel: 1.12 },
    68: { midi: N.Fs6, dur: 3, vel: 1.16 },
    72: { midi: N.E6, dur: 2, vel: 1.08 },
    74: { midi: N.Cs6, dur: 2, vel: 1.04 },
    76: { midi: N.A5, dur: 3, vel: 1.0 },

    80: { midi: N.D6, dur: 2, vel: 1.08 },
    82: { midi: N.E6, dur: 2, vel: 1.12 },
    84: { midi: N.Fs6, dur: 2, vel: 1.15 },
    86: { midi: N.A6, dur: 2, vel: 1.18 },
    88: { midi: N.Fs6, dur: 2, vel: 1.1 },
    90: { midi: N.E6, dur: 2, vel: 1.06 },
    92: { midi: N.D6, dur: 3, vel: 1.04 },

    96: { midi: N.B5, dur: 2, vel: 1.02 },
    98: { midi: N.Cs6, dur: 2, vel: 1.06 },
    100: { midi: N.D6, dur: 2, vel: 1.08 },
    102: { midi: N.E6, dur: 2, vel: 1.12 },
    104: { midi: N.Fs6, dur: 2, vel: 1.15 },
    106: { midi: N.E6, dur: 2, vel: 1.08 },
    108: { midi: N.D6, dur: 2, vel: 1.04 },
    110: { midi: N.Cs6, dur: 2, vel: 1.0 },

    112: { midi: N.B5, dur: 2, vel: 1.05 },
    114: { midi: N.Cs6, dur: 2, vel: 1.08 },
    116: { midi: N.E6, dur: 2, vel: 1.14 },
    118: { midi: N.Fs6, dur: 2, vel: 1.16 },
    120: { midi: N.Gs6, dur: 3, vel: 1.18 },
    124: { midi: N.E6, dur: 2, vel: 1.08 },
    126: { midi: N.B5, dur: 2, vel: 1.02 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.Cs5, dur: 1.5, vel: 0.75 },
    2: { midi: N.E5, dur: 2, vel: 0.78 },
    4: { midi: N.A5, dur: 2, vel: 0.82 },
    8: { midi: N.E5, dur: 2, vel: 0.76 },
    12: { midi: N.Cs6, dur: 3, vel: 0.85 },
    16: { midi: N.B5, dur: 2, vel: 0.78 },
    20: { midi: N.Gs5, dur: 2, vel: 0.75 },
    24: { midi: N.Gs5, dur: 2, vel: 0.76 },
    28: { midi: N.Fs5, dur: 3, vel: 0.76 },
    32: { midi: N.D5, dur: 1.5, vel: 0.72 },
    36: { midi: N.A5, dur: 2, vel: 0.82 },
    40: { midi: N.Fs5, dur: 2, vel: 0.76 },
    48: { midi: N.E5, dur: 2, vel: 0.74 },
    52: { midi: N.Gs5, dur: 2, vel: 0.8 },
    56: { midi: N.B5, dur: 2, vel: 0.84 },
    64: { midi: N.A5, dur: 2, vel: 0.8 },
    68: { midi: N.Cs6, dur: 3, vel: 0.86 },
    76: { midi: N.Fs5, dur: 3, vel: 0.76 },
    80: { midi: N.A5, dur: 2, vel: 0.8 },
    86: { midi: N.Fs6, dur: 2, vel: 0.88 },
    96: { midi: N.Fs5, dur: 2, vel: 0.76 },
    100: { midi: N.B5, dur: 2, vel: 0.82 },
    104: { midi: N.D6, dur: 2, vel: 0.86 },
    112: { midi: N.Gs5, dur: 2, vel: 0.8 },
    116: { midi: N.B5, dur: 2, vel: 0.84 },
    120: { midi: N.E6, dur: 3, vel: 0.9 },
  };

  const prog: BarSpec[] = [
    { arpC: [N.A4, N.Cs5, N.E5, N.A5], stabC: [N.A4, N.Cs5, N.E5], r: N.A2, f: N.E3, o: N.A3 },
    { arpC: [N.E5, N.Gs5, N.B5, N.E6], stabC: [N.E4, N.Gs4, N.B4], r: N.Gs2, f: N.E3, o: N.Gs3 },
    { arpC: [N.D5, N.Fs5, N.A5, N.Cs6], stabC: [N.D4, N.Fs4, N.A4], r: N.D3, f: N.A3, o: N.D4 },
    { arpC: [N.E5, N.Gs5, N.B5, N.D6], stabC: [N.E4, N.Gs4, N.B4], r: N.E2, f: N.B2, o: N.E3 },
    { arpC: [N.Fs4, N.A4, N.Cs5, N.E5], stabC: [N.Fs4, N.A4, N.Cs5], r: N.Fs2, f: N.Cs3, o: N.Fs3 },
    { arpC: [N.D5, N.Fs5, N.A5, N.D6], stabC: [N.D4, N.Fs4, N.A4], r: N.D3, f: N.A3, o: N.D4 },
    { arpC: [N.B4, N.D5, N.Fs5, N.A5], stabC: [N.B3, N.D4, N.Fs4], r: N.B2, f: N.Fs3, o: N.B3 },
    { arpC: [N.E5, N.Gs5, N.B5, N.E6], stabC: [N.E4, N.Gs4, N.B4, N.D5], r: N.E2, f: N.B2, o: N.E3 },
  ];

  const backing = populateBackingTracks(
    prog,
    [0, 1, 2, 3, 0, 2, 1, 3, 0, 1, 2, 3, 2, 3, 1, 2],
    [0, 4, 8, 12, 14],
    1.3,
    'drive',
    'sparkle'
  );

  return {
    id: 'dash',
    title: '团子冲刺狂想',
    subtitle: 'Mochi Dash · A Major 146 BPM',
    bpm: 146,
    steps: 128,
    scalePitchClasses: [9, 11, 1, 2, 4, 6, 8],
    voices: {
      lead: 'chipBrass',
      harmony: 'cuteLead',
      counter: 'glockenspiel',
      arp: 'bellCelesta',
      chords: 'marimba',
      pad: 'brightPad',
      bass: 'bouncyBass',
    },
    volumes: {
      lead: 0.128,
      harmony: 0.078,
      counter: 0.068,
      arp: 0.065,
      chords: 0.078,
      pad: 0.048,
      bass: 0.138,
      drums: 0.124,
    },
    lead,
    harmony,
    ...backing,
    drums: buildDrums('arcade'),
  };
}

// ============================================================================
// 6. 「星海糖果屋」 (Starlight Sugar Arcade — Bb Major · 142 BPM · Abyss)
// Glittering Super Mario Galaxy / Kirby Star Allies cosmic-cute bright arcade!
// ============================================================================
function composeStarlightSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Bar 1 (Bbmaj7): glittering star-hop theme!
    0: { midi: N.F5, dur: 1.5, vel: 1.02 },
    2: { midi: N.Bb5, dur: 2, vel: 1.06 },
    4: { midi: N.D6, dur: 2, vel: 1.1 },
    6: { midi: N.C6, dur: 1.5, vel: 0.98 },
    8: { midi: N.Bb5, dur: 2, vel: 1.02 },
    10: { midi: N.D6, dur: 2, vel: 1.06 },
    12: { midi: N.F6, dur: 3, vel: 1.14 },
    // Bar 2 (Gm7): playful starry bounce!
    16: { midi: N.D6, dur: 2, vel: 1.04 },
    18: { midi: N.C6, dur: 1.5, vel: 0.98 },
    20: { midi: N.Bb5, dur: 2, vel: 0.98 },
    22: { midi: N.G5, dur: 1.5, vel: 0.94 },
    24: { midi: N.Bb5, dur: 2, vel: 1.0 },
    26: { midi: N.D6, dur: 2, vel: 1.06 },
    28: { midi: N.C6, dur: 3, vel: 1.02 },
    // Bar 3 (Ebmaj7): bright stardust soar!
    32: { midi: N.Eb6, dur: 2, vel: 1.08 },
    34: { midi: N.D6, dur: 1.5, vel: 1.0 },
    36: { midi: N.C6, dur: 2, vel: 1.02 },
    38: { midi: N.Bb5, dur: 1.5, vel: 0.96 },
    40: { midi: N.G5, dur: 2, vel: 0.98 },
    42: { midi: N.Bb5, dur: 2, vel: 1.04 },
    44: { midi: N.Eb6, dur: 3, vel: 1.12 },
    // Bar 4 (F7): twinkling cosmic turnaround!
    48: { midi: N.D6, dur: 2, vel: 1.04 },
    50: { midi: N.C6, dur: 2, vel: 1.0 },
    52: { midi: N.A5, dur: 2, vel: 0.98 },
    54: { midi: N.C6, dur: 2, vel: 1.04 },
    56: { midi: N.F6, dur: 3, vel: 1.14 },
    60: { midi: N.Eb6, dur: 2, vel: 1.04 },
    62: { midi: N.C6, dur: 2, vel: 0.98 },

    // Bar 5 (Dm7 — sparkling galactic rainbow chorus!)
    64: { midi: N.F6, dur: 2, vel: 1.12 },
    66: { midi: N.D6, dur: 1.5, vel: 1.02 },
    68: { midi: N.A5, dur: 2, vel: 0.98 },
    70: { midi: N.D6, dur: 1.5, vel: 1.02 },
    72: { midi: N.F6, dur: 2, vel: 1.12 },
    74: { midi: N.G6, dur: 2, vel: 1.16 },
    76: { midi: N.F6, dur: 2, vel: 1.08 },
    78: { midi: N.D6, dur: 2, vel: 1.0 },
    // Bar 6 (Gm7): joyful comet dash!
    80: { midi: N.G6, dur: 3, vel: 1.15 },
    84: { midi: N.F6, dur: 1.5, vel: 1.06 },
    86: { midi: N.D6, dur: 1.5, vel: 1.02 },
    88: { midi: N.F6, dur: 2, vel: 1.08 },
    90: { midi: N.G6, dur: 2, vel: 1.14 },
    92: { midi: N.Bb6, dur: 3, vel: 1.18 },
    // Bar 7 (Cm7 -> Ebmaj7): sweet descending star cascade!
    96: { midi: N.G6, dur: 2, vel: 1.1 },
    98: { midi: N.F6, dur: 2, vel: 1.06 },
    100: { midi: N.Eb6, dur: 2, vel: 1.04 },
    102: { midi: N.D6, dur: 2, vel: 1.02 },
    104: { midi: N.C6, dur: 2, vel: 1.0 },
    106: { midi: N.Eb6, dur: 2, vel: 1.06 },
    108: { midi: N.G6, dur: 2, vel: 1.12 },
    110: { midi: N.Eb6, dur: 2, vel: 1.02 },
    // Bar 8 (F7 -> bright glittering resolution!)
    112: { midi: N.F6, dur: 2, vel: 1.1 },
    114: { midi: N.Eb6, dur: 2, vel: 1.05 },
    116: { midi: N.D6, dur: 2, vel: 1.04 },
    118: { midi: N.C6, dur: 2, vel: 1.02 },
    120: { midi: N.A5, dur: 2, vel: 1.0 },
    122: { midi: N.C6, dur: 2, vel: 1.04 },
    124: { midi: N.F6, dur: 3, vel: 1.14 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.D5, dur: 1.5, vel: 0.74 },
    2: { midi: N.F5, dur: 2, vel: 0.78 },
    4: { midi: N.Bb5, dur: 2, vel: 0.82 },
    8: { midi: N.F5, dur: 2, vel: 0.76 },
    12: { midi: N.D6, dur: 3, vel: 0.86 },
    16: { midi: N.Bb5, dur: 2, vel: 0.78 },
    24: { midi: N.G5, dur: 2, vel: 0.76 },
    28: { midi: N.A5, dur: 3, vel: 0.78 },
    32: { midi: N.Bb5, dur: 2, vel: 0.8 },
    40: { midi: N.Eb5, dur: 2, vel: 0.74 },
    44: { midi: N.Bb5, dur: 3, vel: 0.84 },
    48: { midi: N.A5, dur: 2, vel: 0.76 },
    56: { midi: N.C6, dur: 3, vel: 0.86 },
    64: { midi: N.D6, dur: 2, vel: 0.82 },
    68: { midi: N.F5, dur: 2, vel: 0.76 },
    72: { midi: N.D6, dur: 2, vel: 0.84 },
    74: { midi: N.Eb6, dur: 2, vel: 0.86 },
    80: { midi: N.D6, dur: 3, vel: 0.84 },
    88: { midi: N.D6, dur: 2, vel: 0.82 },
    90: { midi: N.Eb6, dur: 2, vel: 0.85 },
    92: { midi: N.G6, dur: 3, vel: 0.9 },
    96: { midi: N.Eb6, dur: 2, vel: 0.82 },
    100: { midi: N.C6, dur: 2, vel: 0.78 },
    104: { midi: N.G5, dur: 2, vel: 0.78 },
    108: { midi: N.Eb6, dur: 2, vel: 0.84 },
    112: { midi: N.C6, dur: 2, vel: 0.82 },
    116: { midi: N.Bb5, dur: 2, vel: 0.8 },
    120: { midi: N.F5, dur: 2, vel: 0.78 },
    124: { midi: N.C6, dur: 3, vel: 0.86 },
  };

  const prog: BarSpec[] = [
    { arpC: [N.Bb4, N.D5, N.F5, N.A5], stabC: [N.Bb3, N.D4, N.F4], r: N.Bb2, f: N.F3, o: N.Bb3 },
    { arpC: [N.G4, N.Bb4, N.D5, N.F5], stabC: [N.G4, N.Bb4, N.D5], r: N.G2, f: N.D3, o: N.G3 },
    { arpC: [N.Eb5, N.G5, N.Bb5, N.D6], stabC: [N.Eb4, N.G4, N.Bb4], r: N.Eb2, f: N.Bb2, o: N.Eb3 },
    { arpC: [N.F4, N.A4, N.C5, N.Eb5], stabC: [N.F4, N.A4, N.C5], r: N.F2, f: N.C3, o: N.F3 },
    { arpC: [N.D5, N.F5, N.A5, N.C6], stabC: [N.D4, N.F4, N.A4], r: N.D3, f: N.A3, o: N.D4 },
    { arpC: [N.G4, N.Bb4, N.D5, N.F5], stabC: [N.G4, N.Bb4, N.D5], r: N.G2, f: N.D3, o: N.G3 },
    { arpC: [N.C5, N.Eb5, N.G5, N.Bb5], stabC: [N.C4, N.Eb4, N.G4], r: N.C3, f: N.G3, o: N.C4 },
    { arpC: [N.F4, N.A4, N.C5, N.F5], stabC: [N.F4, N.A4, N.C5, N.Eb5], r: N.F2, f: N.C3, o: N.F3 },
  ];

  const backing = populateBackingTracks(
    prog,
    [0, 1, 2, 3, 1, 2, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2],
    [2, 6, 10, 14],
    1.4,
    'drive',
    'sparkle'
  );

  return {
    id: 'starlight',
    title: '星海糖果屋',
    subtitle: 'Starlight Sugar · Bb Major 142 BPM',
    bpm: 142,
    steps: 128,
    scalePitchClasses: [10, 0, 2, 3, 5, 7, 9],
    voices: {
      lead: 'cuteLead',
      harmony: 'chipBrass',
      counter: 'glockenspiel',
      arp: 'bellCelesta',
      chords: 'pizzicato',
      pad: 'brightPad',
      bass: 'bouncyBass',
    },
    volumes: {
      lead: 0.132,
      harmony: 0.075,
      counter: 0.07,
      arp: 0.068,
      chords: 0.074,
      pad: 0.05,
      bass: 0.135,
      drums: 0.12,
    },
    lead,
    harmony,
    ...backing,
    drums: buildDrums('arcade'),
  };
}

export const BGM_SONGS: Record<BgmTrackId, BgmSong> = {
  sunny: composeSunnySong(),
  candy: composeCandySong(),
  frost: composeFrostSong(),
  sakura: composeSakuraSong(),
  dash: composeDashSong(),
  starlight: composeStarlightSong(),
};

export const BGM_PLAYLIST: BgmTrackId[] = [
  'sunny',
  'candy',
  'frost',
  'sakura',
  'dash',
  'starlight',
];

export function getBiomeDefaultTrack(biome: BiomeId): BgmTrackId {
  switch (biome) {
    case 'emerald':
      return 'sunny';
    case 'crystal':
      return 'candy';
    case 'glacier':
      return 'frost';
    case 'sakura':
      return 'sakura';
    case 'volcano':
      return 'dash';
    case 'abyss':
      return 'starlight';
  }
}
