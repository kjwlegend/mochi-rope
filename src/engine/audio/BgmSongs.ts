import { BiomeId } from '../../maps/BiomeTheme';

export type BgmTrackId = 'flowpiano' | 'candy' | 'frost' | 'sakura' | 'dash' | 'starlight';
export type BgmMode = 'auto' | BgmTrackId;

export type SynthVoice =
  | 'grandPiano'
  | 'pianoArp'
  | 'glassHarp'
  | 'mistFlute'
  | 'etherealKoto'
  | 'soloViolin'
  | 'celestialHarp'
  | 'harpArp'
  | 'silkStrings'
  | 'deepBass'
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

export type DrumHit = 'K' | 'S' | 'H' | 'O' | 'T' | 'W' | 'C' | 'B' | 'X' | null;
// K = soft heartbeat kick, S = airy rim/snare, H = misty closed hi-hat, O = open shimmer hat,
// T = crystal triangle ting, W = woodblock, C = handclap, B = sleigh bell, X = ethereal crash!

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
  steps: number; // 256 steps = 16 bars of 16th notes
  swing?: number; // 16th-note swing ratio (0 for straight liquid flow)
  flowShimmerVoice?: SynthVoice; // Optional FLOW-state octave shimmer voice
  etherealSpace?: boolean; // Lush airy stereo hall shimmer tail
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
  C2: 36, Db2: 37, Cs2: 37, D2: 38, Eb2: 39, E2: 40, F2: 41, Fs2: 42, Gb2: 42, G2: 43, Gs2: 44, Ab2: 44, A2: 45, Bb2: 46, B2: 47,
  C3: 48, Db3: 49, Cs3: 49, D3: 50, Eb3: 51, E3: 52, F3: 53, Fs3: 54, Gb3: 54, G3: 55, Gs3: 56, Ab3: 56, A3: 57, Bb3: 58, B3: 59,
  C4: 60, Db4: 61, Cs4: 61, D4: 62, Eb4: 63, E4: 64, F4: 65, Fs4: 66, Gb4: 66, G4: 67, Gs4: 68, Ab4: 68, A4: 69, Bb4: 70, B4: 71,
  C5: 72, Db5: 73, Cs5: 73, D5: 74, Eb5: 75, E5: 76, F5: 77, Fs5: 78, Gb5: 78, G5: 79, Gs5: 80, Ab5: 80, A5: 81, Bb5: 82, B5: 83,
  C6: 84, Db6: 85, Cs6: 85, D6: 86, Eb6: 87, E6: 88, F6: 89, Fs6: 90, Gb6: 90, G6: 91, Gs6: 92, Ab6: 92, A6: 93, Bb6: 94, B6: 95,
} as const;

interface EtherealBarSpec {
  arp6: [number, number, number, number, number, number]; // wide open 1.5-octave liquid ripples
  comp: number[]; // open fifth/ninth chord wash (strictly zero minor-2nd clusters)
  pad: number[];  // airy misty minor string halo
  r: number;      // lament bass root
  f: number;      // fifth/inner anchor
  pass: number;   // gentle scale-wise bass passing resolution at step 14
}

interface EtherealBackingStyle {
  waveA: number[]; // -1 creates intentional breathing negative space!
  waveB: number[];
  arpDur?: number;
  chordSteps?: number[];
  chordDur?: number;
  bassStyle?: 'lament' | 'syncopated' | 'pedalOstinato' | 'floating' | 'zen';
  counterStyle: 'raindrop' | 'crystalDrop' | 'glacierEcho' | 'sakuraMa' | 'emberPluck' | 'starSpiral';
  pulseStyle: 'halftime' | 'crystalClock' | 'nordicMist' | 'templeZen' | 'emberDrive' | 'astralFloat';
  openCrash?: boolean; // Whether Bar 0 opens with a crash cymbal
}

/**
 * Generates deeply distinct 16-bar ethereal melancholic backing textures
 * with per-track arpeggio geometry, breathing rests, bass feel, and drum entries.
 */
function buildEtherealBacking(
  prog: EtherealBarSpec[],
  style: EtherealBackingStyle
): {
  counter: Record<number, NoteEvent>;
  arp: Record<number, NoteEvent>;
  chords: Record<number, ChordEvent>;
  pad: Record<number, ChordEvent>;
  bass: Record<number, NoteEvent>;
  drums: Record<number, DrumHit[]>;
} {
  const counter: Record<number, NoteEvent> = {};
  const arp: Record<number, NoteEvent> = {};
  const chords: Record<number, ChordEvent> = {};
  const pad: Record<number, ChordEvent> = {};
  const bass: Record<number, NoteEvent> = {};
  const drums: Record<number, DrumHit[]> = {};

  const addDrum = (step: number, hit: DrumHit) => {
    if (!hit) return;
    if (!drums[step]) drums[step] = [];
    drums[step].push(hit);
  };

  const arpDur = style.arpDur ?? 2.35;
  const chordSteps = style.chordSteps ?? [0, 8];
  const chordDur = style.chordDur ?? 7.0;
  const bassStyle = style.bassStyle ?? 'lament';

  prog.forEach((bar, i) => {
    const b = i * 16;
    const isB = i >= 8;
    const wave = i % 2 === 0 ? style.waveA : style.waveB;

    // Track 4: Flowing 16th-note ripples (each track uses its own directional geometry & breathing rests!)
    for (let s = 0; s < 16; s++) {
      const idx = wave[s % wave.length];
      if (idx < 0) continue; // intentional airy breathing rest
      const m = bar.arp6[idx % bar.arp6.length];
      const swell =
        s === 0 ? 0.78 : s === 8 ? 0.7 : s % 4 === 0 ? 0.62 : s % 2 === 0 ? 0.54 : 0.46;
      arp[b + s] = {
        midi: m,
        dur: arpDur,
        vel: isB ? swell * 1.06 : swell,
      };
    }

    // Track 3: Biome-specific ethereal counter-layer
    const dropA = bar.arp6[3] + 12;
    const dropB = bar.arp6[4] + 12;
    const dropC = bar.arp6[5] + 12;
    if (style.counterStyle === 'raindrop') {
      if (i % 4 === 3) {
        counter[b + 8] = { midi: dropC, dur: 2.4, vel: 0.58 };
        counter[b + 11] = { midi: dropB, dur: 2.4, vel: 0.54 };
        counter[b + 14] = { midi: dropA, dur: 2.6, vel: 0.5 };
      } else if (isB) {
        counter[b + 4] = { midi: dropC, dur: 2.6, vel: 0.6 };
        counter[b + 12] = { midi: dropB, dur: 2.6, vel: 0.56 };
      } else {
        counter[b + 10] = { midi: dropB, dur: 2.6, vel: 0.52 };
        if (i % 2 === 1) counter[b + 14] = { midi: dropA, dur: 2.6, vel: 0.48 };
      }
    } else if (style.counterStyle === 'crystalDrop') {
      // Polyrhythmic 3-step stalactite water-droplets (3, 6, 12)
      counter[b + 3] = { midi: dropC, dur: 2.2, vel: 0.54 };
      counter[b + 9] = { midi: dropA, dur: 2.4, vel: 0.5 };
      if (isB || i % 2 === 1) counter[b + 15] = { midi: dropB, dur: 2.4, vel: 0.58 };
    } else if (style.counterStyle === 'glacierEcho') {
      // Distant sparse icy shimmer answering flute phrases on beats 3 & 4
      if (i % 2 === 0) {
        counter[b + 10] = { midi: dropC, dur: 4.0, vel: 0.56 };
      } else {
        counter[b + 6] = { midi: dropB, dur: 3.6, vel: 0.52 };
        counter[b + 14] = { midi: dropA, dur: 3.2, vel: 0.54 };
      }
    } else if (style.counterStyle === 'sakuraMa') {
      // Zen ma (間) fragile high bell chimes at phrase edges
      if (i % 4 === 0 || i % 4 === 2) {
        counter[b + 12] = { midi: dropC, dur: 3.4, vel: 0.52 };
      } else {
        counter[b + 4] = { midi: dropB, dur: 3.0, vel: 0.48 };
        counter[b + 14] = { midi: dropA, dur: 3.2, vel: 0.54 };
      }
    } else if (style.counterStyle === 'emberPluck') {
      // Mid-register syncopated koto ember sparks under the solo violin
      counter[b + 3] = { midi: bar.arp6[4], dur: 2.0, vel: 0.64 };
      counter[b + 6] = { midi: bar.arp6[3], dur: 1.8, vel: 0.56 };
      counter[b + 11] = { midi: bar.arp6[5], dur: 2.2, vel: isB ? 0.7 : 0.6 };
      if (i % 4 === 3) {
        counter[b + 14] = { midi: bar.arp6[4], dur: 2.0, vel: 0.66 };
      }
    } else {
      // starSpiral: weightless high cosmic harmonics
      counter[b + 4] = { midi: dropB, dur: 3.6, vel: 0.5 };
      counter[b + 10] = { midi: dropC, dur: 3.8, vel: isB ? 0.6 : 0.52 };
    }

    // Track 5: Chord washes (customized placement per track)
    for (const s of chordSteps) {
      chords[b + s] = {
        notes: bar.comp,
        dur: chordDur,
        vel: s === 0 ? (isB ? 0.76 : 0.66) : (isB ? 0.64 : 0.54),
      };
    }

    // Track 6: Misty ethereal string halo pad
    pad[b] = {
      notes: bar.pad,
      dur: 15.8,
      vel: isB ? 0.9 : 0.66,
    };

    // Track 7: Distinct bass phrasing per track
    if (bassStyle === 'lament') {
      bass[b + 0] = { midi: bar.r, dur: 7.4, vel: 0.96 };
      bass[b + 8] = { midi: bar.f, dur: 5.4, vel: 0.8 };
      bass[b + 14] = { midi: bar.pass, dur: 2.2, vel: 0.74 };
    } else if (bassStyle === 'syncopated') {
      // 3+3+2 Dorian submerged pulse (steps 0, 6, 12)
      bass[b + 0] = { midi: bar.r, dur: 5.4, vel: 0.94 };
      bass[b + 6] = { midi: bar.f, dur: 5.2, vel: 0.82 };
      bass[b + 12] = { midi: bar.pass, dur: 3.6, vel: 0.78 };
    } else if (bassStyle === 'pedalOstinato') {
      // Dark smoldering driving pulse for Volcano Solo Violin
      bass[b + 0] = { midi: bar.r, dur: 3.2, vel: 1.02 };
      bass[b + 3] = { midi: bar.r, dur: 2.4, vel: 0.82 };
      bass[b + 6] = { midi: bar.f, dur: 2.4, vel: 0.88 };
      bass[b + 8] = { midi: bar.r, dur: 3.2, vel: 0.96 };
      bass[b + 11] = { midi: bar.f, dur: 2.4, vel: 0.84 };
      bass[b + 14] = { midi: bar.pass, dur: 2.0, vel: 0.84 };
    } else if (bassStyle === 'zen') {
      // Deep unhurried temple drone anchor (0, 10)
      bass[b + 0] = { midi: bar.r, dur: 9.2, vel: 0.96 };
      bass[b + 10] = { midi: bar.f, dur: 4.2, vel: 0.76 };
      if (i % 2 === 1) bass[b + 14] = { midi: bar.pass, dur: 2.2, vel: 0.72 };
    } else {
      // floating: weightless long whole-bar breath (0, 12)
      bass[b + 0] = { midi: bar.r, dur: 11.2, vel: 0.92 };
      bass[b + 12] = { midi: bar.pass, dur: 3.8, vel: 0.74 };
    }

    // Track 8: Completely distinct atmospheric percussion identities & entry timings!
    if ((style.openCrash && i === 0) || i === 8) addDrum(b + 0, 'X');

    if (style.pulseStyle === 'halftime') {
      addDrum(b + 0, 'K');
      addDrum(b + 0, 'T');
      addDrum(b + 4, 'H');
      addDrum(b + 8, 'S');
      addDrum(b + 10, isB ? 'K' : 'H');
      addDrum(b + 12, 'H');
      if (isB) addDrum(b + 14, 'O');
    } else if (style.pulseStyle === 'crystalClock') {
      // Bars 0–3: pure crystalline water-clock droplets (NO kick/snare at opening!)
      if (i < 4) {
        addDrum(b + 0, 'T');
        addDrum(b + 6, 'H');
        addDrum(b + 12, 'T');
      } else {
        // Bars 4–15: hypnotic 3+3+2 submerged beat enters smoothly!
        addDrum(b + 0, 'K');
        addDrum(b + 3, 'H');
        addDrum(b + 6, 'K');
        addDrum(b + 8, 'S');
        addDrum(b + 12, 'T');
        if (isB) addDrum(b + 14, 'O');
      }
    } else if (style.pulseStyle === 'nordicMist') {
      // Vast airy glacier pulse: sparse soft beats on 0 & 10, misty brush
      if (i >= 2) addDrum(b + 0, 'K');
      addDrum(b + 4, 'H');
      if (i >= 2) addDrum(b + 8, 'S');
      addDrum(b + 12, 'H');
      if (i % 2 === 1) addDrum(b + 14, 'O');
      if (isB) addDrum(b + 6, 'K');
    } else if (style.pulseStyle === 'templeZen') {
      // Sparse Japanese temple woodblock ('W') + deep spaced taiko-like kick ('K')
      addDrum(b + 0, 'K');
      addDrum(b + 6, 'W');
      if (i % 2 === 1) addDrum(b + 10, 'K');
      addDrum(b + 12, 'W');
      if (isB) addDrum(b + 8, 'S');
      if (i % 4 === 3) addDrum(b + 14, 'T');
    } else if (style.pulseStyle === 'emberDrive') {
      // Brooding dark syncopated magma heartbeat (immediate low drive!)
      addDrum(b + 0, 'K');
      addDrum(b + 3, 'H');
      addDrum(b + 6, 'K');
      addDrum(b + 8, 'S');
      addDrum(b + 10, 'H');
      addDrum(b + 11, 'K');
      addDrum(b + 14, isB ? 'O' : 'H');
    } else {
      // astralFloat: Bars 0–1 completely kickless weightless starlight, pulse blooms at Bar 2!
      if (i < 2) {
        addDrum(b + 0, 'T');
        addDrum(b + 8, 'T');
      } else {
        addDrum(b + 0, 'K');
        addDrum(b + 6, 'H');
        addDrum(b + 8, 'S');
        addDrum(b + 12, 'T');
        if (isB) addDrum(b + 14, 'O');
      }
    }
  });

  return { counter, arp, chords, pad, bass, drums };
}

// ============================================================================
// 1. 「流光飞索」 (Ethereal Felt Piano — D Natural Minor · 124 BPM · Emerald)
// Signature Lead: Felt Grand Piano (`grandPiano`) — Descending Lament Bass
// ============================================================================
function composeFlowPianoSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Section A: Bars 1–4 (Dm(add9) -> Dm/C -> Bb(add9) -> Am7)
    0: { midi: N.E5, dur: 4.5, vel: 0.94 },
    6: { midi: N.F5, dur: 3.5, vel: 0.98 },
    10: { midi: N.E5, dur: 2.5, vel: 0.86 },
    13: { midi: N.D5, dur: 3.5, vel: 0.84 },

    18: { midi: N.A5, dur: 4.5, vel: 1.0 },
    24: { midi: N.G5, dur: 2.5, vel: 0.9 },
    27: { midi: N.F5, dur: 2.5, vel: 0.88 },
    30: { midi: N.E5, dur: 2.5, vel: 0.84 },

    32: { midi: N.F5, dur: 3.5, vel: 0.92 },
    36: { midi: N.C6, dur: 4.5, vel: 1.02 },
    42: { midi: N.Bb5, dur: 2.5, vel: 0.92 },
    45: { midi: N.A5, dur: 3.0, vel: 0.88 },

    48: { midi: N.E5, dur: 5.5, vel: 0.88 },
    56: { midi: N.G5, dur: 3.5, vel: 0.86 },
    60: { midi: N.A5, dur: 2.5, vel: 0.9 },
    63: { midi: N.G5, dur: 2.0, vel: 0.82 },

    // Section A': Bars 5–8 (Gm9 -> Dm/F -> Em7b5 -> Am7)
    64: { midi: N.A5, dur: 4.0, vel: 0.98 },
    68: { midi: N.Bb5, dur: 4.5, vel: 1.04 },
    74: { midi: N.A5, dur: 2.5, vel: 0.9 },
    77: { midi: N.G5, dur: 3.0, vel: 0.86 },

    80: { midi: N.F5, dur: 3.5, vel: 0.9 },
    84: { midi: N.A5, dur: 4.0, vel: 0.98 },
    90: { midi: N.E5, dur: 3.5, vel: 0.88 },
    94: { midi: N.D5, dur: 2.5, vel: 0.84 },

    96: { midi: N.G5, dur: 3.0, vel: 0.94 },
    100: { midi: N.Bb5, dur: 3.5, vel: 1.0 },
    104: { midi: N.D6, dur: 4.5, vel: 1.06 },
    110: { midi: N.C6, dur: 2.5, vel: 0.92 },

    112: { midi: N.A5, dur: 4.5, vel: 0.96 },
    118: { midi: N.G5, dur: 2.5, vel: 0.88 },
    121: { midi: N.E5, dur: 3.0, vel: 0.84 },
    125: { midi: N.A5, dur: 3.0, vel: 0.92 },

    // Section B: Bars 9–12 (Bbmaj7 -> Gm9 -> Dm9 -> Am7/C)
    128: { midi: N.D6, dur: 5.0, vel: 1.06 },
    134: { midi: N.C6, dur: 2.5, vel: 0.96 },
    137: { midi: N.A5, dur: 3.5, vel: 0.94 },
    142: { midi: N.F5, dur: 2.5, vel: 0.86 },

    144: { midi: N.Bb5, dur: 4.5, vel: 1.04 },
    150: { midi: N.A5, dur: 2.5, vel: 0.94 },
    153: { midi: N.G5, dur: 2.5, vel: 0.9 },
    156: { midi: N.D6, dur: 2.5, vel: 0.98 },
    159: { midi: N.C6, dur: 2.0, vel: 0.92 },

    160: { midi: N.F6, dur: 4.5, vel: 1.08 },
    165: { midi: N.E6, dur: 2.5, vel: 1.0 },
    168: { midi: N.D6, dur: 3.5, vel: 0.98 },
    172: { midi: N.C6, dur: 2.5, vel: 0.92 },
    175: { midi: N.A5, dur: 2.0, vel: 0.88 },

    176: { midi: N.E6, dur: 5.0, vel: 1.04 },
    182: { midi: N.D6, dur: 2.5, vel: 0.94 },
    185: { midi: N.C6, dur: 3.5, vel: 0.92 },
    190: { midi: N.A5, dur: 2.5, vel: 0.86 },

    // Section B': Bars 13–16 (Gm9 -> Em7b5 -> Bbmaj7 -> Am7)
    192: { midi: N.Bb5, dur: 3.5, vel: 1.0 },
    196: { midi: N.D6, dur: 4.0, vel: 1.06 },
    201: { midi: N.C6, dur: 2.5, vel: 0.94 },
    204: { midi: N.Bb5, dur: 2.5, vel: 0.92 },
    207: { midi: N.A5, dur: 2.0, vel: 0.88 },

    208: { midi: N.G5, dur: 3.5, vel: 0.96 },
    212: { midi: N.Bb5, dur: 3.5, vel: 1.0 },
    216: { midi: N.E6, dur: 4.5, vel: 1.06 },
    222: { midi: N.D6, dur: 2.5, vel: 0.94 },

    224: { midi: N.C6, dur: 4.0, vel: 1.0 },
    229: { midi: N.Bb5, dur: 3.0, vel: 0.94 },
    233: { midi: N.A5, dur: 3.5, vel: 0.92 },
    237: { midi: N.F5, dur: 3.0, vel: 0.86 },

    240: { midi: N.A5, dur: 3.5, vel: 0.92 },
    244: { midi: N.G5, dur: 2.5, vel: 0.88 },
    247: { midi: N.E5, dur: 3.0, vel: 0.86 },
    250: { midi: N.D5, dur: 2.5, vel: 0.82 },
    253: { midi: N.C5, dur: 2.5, vel: 0.78 },
    255: { midi: N.D5, dur: 2.0, vel: 0.82 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.A4, dur: 4.5, vel: 0.66 },
    6: { midi: N.D5, dur: 3.5, vel: 0.68 },
    13: { midi: N.A4, dur: 3.5, vel: 0.62 },
    18: { midi: N.F5, dur: 4.5, vel: 0.7 },
    24: { midi: N.D5, dur: 3.0, vel: 0.64 },
    32: { midi: N.D5, dur: 3.5, vel: 0.66 },
    36: { midi: N.F5, dur: 4.5, vel: 0.72 },
    45: { midi: N.F5, dur: 3.0, vel: 0.64 },
    48: { midi: N.C5, dur: 5.5, vel: 0.64 },
    56: { midi: N.E5, dur: 3.5, vel: 0.64 },

    64: { midi: N.D5, dur: 4.0, vel: 0.68 },
    68: { midi: N.G5, dur: 4.5, vel: 0.72 },
    77: { midi: N.D5, dur: 3.0, vel: 0.62 },
    80: { midi: N.D5, dur: 3.5, vel: 0.64 },
    84: { midi: N.F5, dur: 4.0, vel: 0.68 },
    96: { midi: N.E5, dur: 3.0, vel: 0.66 },
    100: { midi: N.G5, dur: 3.5, vel: 0.7 },
    104: { midi: N.Bb5, dur: 4.5, vel: 0.74 },
    112: { midi: N.E5, dur: 4.5, vel: 0.68 },
    121: { midi: N.C5, dur: 3.0, vel: 0.62 },

    128: { midi: N.A5, dur: 5.0, vel: 0.74 },
    137: { midi: N.F5, dur: 3.5, vel: 0.68 },
    144: { midi: N.G5, dur: 4.5, vel: 0.72 },
    156: { midi: N.Bb5, dur: 3.0, vel: 0.7 },
    160: { midi: N.A5, dur: 4.5, vel: 0.76 },
    168: { midi: N.A5, dur: 3.5, vel: 0.72 },
    176: { midi: N.C6, dur: 5.0, vel: 0.74 },
    185: { midi: N.G5, dur: 3.5, vel: 0.68 },

    192: { midi: N.G5, dur: 3.5, vel: 0.7 },
    196: { midi: N.Bb5, dur: 4.0, vel: 0.74 },
    208: { midi: N.E5, dur: 3.5, vel: 0.68 },
    212: { midi: N.G5, dur: 3.5, vel: 0.7 },
    216: { midi: N.Bb5, dur: 4.5, vel: 0.74 },
    224: { midi: N.F5, dur: 4.0, vel: 0.7 },
    233: { midi: N.F5, dur: 3.5, vel: 0.66 },
    240: { midi: N.E5, dur: 3.5, vel: 0.66 },
    247: { midi: N.C5, dur: 3.0, vel: 0.62 },
  };

  const DmAdd9: EtherealBarSpec = {
    arp6: [N.D4, N.A4, N.D5, N.E5, N.F5, N.A5],
    comp: [N.D4, N.A4, N.E5],
    pad: [N.D4, N.F4, N.A4, N.E5],
    r: N.D2, f: N.A2, pass: N.D3,
  };
  const DmOverC: EtherealBarSpec = {
    arp6: [N.C4, N.A4, N.D5, N.F5, N.A5, N.D5],
    comp: [N.C4, N.A4, N.F5],
    pad: [N.C4, N.F4, N.A4, N.D5],
    r: N.C3, f: N.A2, pass: N.C3,
  };
  const BbAdd9: EtherealBarSpec = {
    arp6: [N.Bb3, N.F4, N.Bb4, N.C5, N.D5, N.F5],
    comp: [N.Bb3, N.F4, N.C5],
    pad: [N.Bb3, N.D4, N.F4, N.C5],
    r: N.Bb2, f: N.F3, pass: N.A2,
  };
  const Am7: EtherealBarSpec = {
    arp6: [N.A3, N.E4, N.A4, N.C5, N.E5, N.G5],
    comp: [N.A3, N.E4, N.C5],
    pad: [N.A3, N.C4, N.E4, N.G4],
    r: N.A2, f: N.E3, pass: N.G2,
  };
  const Gm9: EtherealBarSpec = {
    arp6: [N.G3, N.D4, N.G4, N.A4, N.Bb4, N.D5],
    comp: [N.G3, N.D4, N.A4],
    pad: [N.G3, N.Bb3, N.D4, N.A4],
    r: N.G2, f: N.D3, pass: N.F2,
  };
  const DmOverF: EtherealBarSpec = {
    arp6: [N.F3, N.D4, N.A4, N.D5, N.E5, N.A5],
    comp: [N.F3, N.D4, N.A4],
    pad: [N.F3, N.A3, N.D4, N.E4],
    r: N.F2, f: N.D3, pass: N.F2,
  };
  const Em7b5: EtherealBarSpec = {
    arp6: [N.E4, N.Bb4, N.D5, N.G5, N.Bb5, N.D5],
    comp: [N.E4, N.Bb4, N.D5],
    pad: [N.E4, N.G4, N.Bb4, N.D5],
    r: N.E2, f: N.Bb2, pass: N.G2,
  };
  const AmOverC: EtherealBarSpec = {
    arp6: [N.C4, N.G4, N.A4, N.C5, N.E5, N.G5],
    comp: [N.C4, N.G4, N.E5],
    pad: [N.C4, N.E4, N.G4, N.A4],
    r: N.C3, f: N.G2, pass: N.A2,
  };

  const backing = buildEtherealBacking(
    [
      DmAdd9, DmOverC, BbAdd9, { ...Am7, pass: N.G2 },
      Gm9, DmOverF, Em7b5, { ...Am7, pass: N.A2 },
      { ...BbAdd9, pass: N.A2 }, Gm9, { ...DmAdd9, pass: N.C3 }, AmOverC,
      { ...Gm9, pass: N.F2 }, { ...Em7b5, pass: N.A2 }, { ...BbAdd9, pass: N.A2 }, { ...Am7, pass: N.E2 },
    ],
    {
      waveA: [0, 1, 2, 3, 4, 5, 3, 2, 1, 2, 3, 4, 5, 4, 2, 1],
      waveB: [0, 1, 2, 4, 3, 5, 4, 2, 0, 2, 3, 4, 5, 3, 2, 1],
      counterStyle: 'raindrop',
      pulseStyle: 'halftime',
      openCrash: true,
    }
  );

  return {
    id: 'flowpiano',
    title: '流光飞索',
    subtitle: 'Ethereal Felt Piano · D Minor 124 BPM',
    bpm: 124,
    steps: 256,
    swing: 0,
    etherealSpace: true,
    flowShimmerVoice: 'pianoArp',
    scalePitchClasses: [2, 4, 5, 7, 9, 10, 0], // D Natural Minor
    voices: {
      lead: 'grandPiano',
      harmony: 'grandPiano',
      counter: 'bellCelesta',
      arp: 'pianoArp',
      chords: 'grandPiano',
      pad: 'silkStrings',
      bass: 'deepBass',
    },
    volumes: {
      lead: 0.145,
      harmony: 0.082,
      counter: 0.048,
      arp: 0.092,
      chords: 0.068,
      pad: 0.072,
      bass: 0.118,
      drums: 0.054,
    },
    lead,
    harmony,
    ...backing,
  };
}

// ============================================================================
// 2. 「晶雨回响」 (Crystal Glass Harp — F Dorian · 118 BPM · Crystal)
// Signature: Descending stalactite 3+3+2 droplets, F Dorian (D natural!) luminescence,
// drumless crystalline opening for Bars 1–4, off-beat hollow-5th glass motif!
// ============================================================================
function composeCandySong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Section A (Bars 1–4): Fm9 -> Bb9 (Dorian IV!) -> Abmaj7 -> Gm7
    // Opens on off-beat step 4 with a descending hollow fifth -> luminous Dorian D6!
    4: { midi: N.C6, dur: 3.5, vel: 0.94 },
    8: { midi: N.F5, dur: 4.5, vel: 0.88 },
    14: { midi: N.G5, dur: 2.5, vel: 0.9 },

    16: { midi: N.D6, dur: 5.5, vel: 1.04 }, // Signature F Dorian natural 6th!
    22: { midi: N.C6, dur: 2.5, vel: 0.94 },
    26: { midi: N.Bb5, dur: 3.5, vel: 0.9 },
    30: { midi: N.G5, dur: 2.5, vel: 0.84 },

    32: { midi: N.Eb6, dur: 4.5, vel: 1.02 },
    38: { midi: N.C6, dur: 3.0, vel: 0.94 },
    42: { midi: N.G5, dur: 4.0, vel: 0.88 },

    48: { midi: N.D6, dur: 4.0, vel: 0.98 },
    54: { midi: N.Bb5, dur: 3.5, vel: 0.92 },
    59: { midi: N.G5, dur: 4.0, vel: 0.86 },

    // Section A' (Bars 5–8): Fm9 -> Bb9 -> Ebmaj7 -> Cm7 (submerged 3+3+2 kick blooms here!)
    64: { midi: N.Ab5, dur: 3.0, vel: 0.94 },
    68: { midi: N.C6, dur: 3.0, vel: 0.98 },
    72: { midi: N.F6, dur: 5.0, vel: 1.06 },
    78: { midi: N.Eb6, dur: 2.5, vel: 0.94 },

    80: { midi: N.D6, dur: 6.0, vel: 1.04 },
    88: { midi: N.F6, dur: 3.0, vel: 1.02 },
    92: { midi: N.D6, dur: 3.5, vel: 0.94 },

    96: { midi: N.Bb5, dur: 3.5, vel: 0.94 },
    100: { midi: N.Eb6, dur: 4.5, vel: 1.02 },
    106: { midi: N.D6, dur: 2.5, vel: 0.94 },
    110: { midi: N.Bb5, dur: 2.5, vel: 0.88 },

    112: { midi: N.C6, dur: 5.0, vel: 0.98 },
    118: { midi: N.G5, dur: 3.5, vel: 0.88 },
    124: { midi: N.Bb5, dur: 3.5, vel: 0.92 },

    // Section B (Bars 9–12): Ebmaj7 -> Bb/D -> Fm9 -> Cm7 — Floating cavern aurora
    128: { midi: N.G6, dur: 4.5, vel: 1.08 },
    134: { midi: N.F6, dur: 2.5, vel: 0.98 },
    138: { midi: N.Eb6, dur: 4.0, vel: 0.98 },
    143: { midi: N.D6, dur: 2.0, vel: 0.92 },

    144: { midi: N.F6, dur: 5.5, vel: 1.06 },
    151: { midi: N.D6, dur: 3.5, vel: 0.96 },
    156: { midi: N.Bb5, dur: 3.5, vel: 0.9 },

    160: { midi: N.C6, dur: 3.0, vel: 0.96 },
    164: { midi: N.Eb6, dur: 3.0, vel: 1.0 },
    168: { midi: N.Ab6, dur: 5.0, vel: 1.08 },
    174: { midi: N.G6, dur: 2.5, vel: 0.98 },

    176: { midi: N.Eb6, dur: 4.5, vel: 1.0 },
    182: { midi: N.C6, dur: 3.5, vel: 0.94 },
    188: { midi: N.G5, dur: 4.0, vel: 0.88 },

    // Section B' (Bars 13–16): Abmaj7 -> Bb9 -> Gm7 -> Cm7
    192: { midi: N.Eb6, dur: 3.5, vel: 1.0 },
    196: { midi: N.G6, dur: 4.5, vel: 1.06 },
    202: { midi: N.F6, dur: 2.5, vel: 0.96 },
    206: { midi: N.Eb6, dur: 2.5, vel: 0.92 },

    208: { midi: N.D6, dur: 5.0, vel: 1.04 },
    214: { midi: N.C6, dur: 3.0, vel: 0.94 },
    218: { midi: N.F6, dur: 4.5, vel: 1.04 },

    224: { midi: N.D6, dur: 4.0, vel: 0.98 },
    230: { midi: N.Bb5, dur: 3.5, vel: 0.92 },
    235: { midi: N.G5, dur: 4.0, vel: 0.88 },

    240: { midi: N.C6, dur: 4.5, vel: 0.94 },
    246: { midi: N.Bb5, dur: 3.0, vel: 0.88 },
    250: { midi: N.G5, dur: 4.5, vel: 0.84 },
  };

  const harmony: Record<number, NoteEvent> = {
    4: { midi: N.Ab5, dur: 3.5, vel: 0.64 },
    16: { midi: N.Bb5, dur: 5.5, vel: 0.7 },
    26: { midi: N.F5, dur: 3.5, vel: 0.62 },
    32: { midi: N.C6, dur: 4.5, vel: 0.7 },
    48: { midi: N.Bb5, dur: 4.0, vel: 0.66 },
    54: { midi: N.G5, dur: 3.5, vel: 0.62 },

    64: { midi: N.F5, dur: 3.0, vel: 0.64 },
    72: { midi: N.C6, dur: 5.0, vel: 0.72 },
    80: { midi: N.Bb5, dur: 6.0, vel: 0.72 },
    88: { midi: N.Bb5, dur: 3.0, vel: 0.68 },
    96: { midi: N.G5, dur: 3.5, vel: 0.64 },
    100: { midi: N.Bb5, dur: 4.5, vel: 0.7 },
    112: { midi: N.G5, dur: 5.0, vel: 0.68 },

    128: { midi: N.Eb6, dur: 4.5, vel: 0.74 },
    138: { midi: N.Bb5, dur: 4.0, vel: 0.68 },
    144: { midi: N.Bb5, dur: 5.5, vel: 0.72 },
    151: { midi: N.Bb5, dur: 3.5, vel: 0.66 },
    160: { midi: N.Ab5, dur: 3.0, vel: 0.66 },
    168: { midi: N.Eb6, dur: 5.0, vel: 0.76 },
    176: { midi: N.C6, dur: 4.5, vel: 0.7 },
    182: { midi: N.G5, dur: 3.5, vel: 0.64 },

    192: { midi: N.C6, dur: 3.5, vel: 0.7 },
    196: { midi: N.Eb6, dur: 4.5, vel: 0.74 },
    208: { midi: N.Bb5, dur: 5.0, vel: 0.72 },
    218: { midi: N.D6, dur: 4.5, vel: 0.72 },
    224: { midi: N.Bb5, dur: 4.0, vel: 0.68 },
    230: { midi: N.G5, dur: 3.5, vel: 0.64 },
    240: { midi: N.G5, dur: 4.5, vel: 0.64 },
  };

  // F Dorian: F(5) G(7) Ab(8) Bb(10) C(0) D(2) Eb(3)
  const Fm9: EtherealBarSpec = {
    arp6: [N.F4, N.C5, N.Eb5, N.G5, N.Ab5, N.C6],
    comp: [N.F4, N.C5, N.G5],
    pad: [N.F4, N.Ab4, N.C5, N.Eb5],
    r: N.F2, f: N.C3, pass: N.G2,
  };
  const Bb9: EtherealBarSpec = {
    arp6: [N.Bb3, N.F4, N.C5, N.D5, N.F5, N.C6],
    comp: [N.Bb3, N.F4, N.D5],
    pad: [N.Bb3, N.D4, N.F4, N.C5],
    r: N.Bb2, f: N.F3, pass: N.Ab2,
  };
  const AbMaj7: EtherealBarSpec = {
    arp6: [N.Ab3, N.Eb4, N.G4, N.C5, N.Eb5, N.G5],
    comp: [N.Ab3, N.Eb4, N.C5],
    pad: [N.Ab3, N.C4, N.Eb4, N.G4],
    r: N.Ab2, f: N.Eb3, pass: N.G2,
  };
  const Gm7: EtherealBarSpec = {
    arp6: [N.G3, N.D4, N.F4, N.Bb4, N.D5, N.F5],
    comp: [N.G3, N.D4, N.Bb4],
    pad: [N.G3, N.Bb3, N.D4, N.F4],
    r: N.G2, f: N.D3, pass: N.F2,
  };
  const EbMaj7: EtherealBarSpec = {
    arp6: [N.Eb4, N.Bb4, N.D5, N.G5, N.Bb5, N.D5],
    comp: [N.Eb4, N.Bb4, N.G5],
    pad: [N.Eb4, N.G4, N.Bb4, N.D5],
    r: N.Eb2, f: N.Bb2, pass: N.D3,
  };
  const Cm7: EtherealBarSpec = {
    arp6: [N.C4, N.G4, N.Bb4, N.Eb5, N.G5, N.Bb5],
    comp: [N.C4, N.G4, N.Eb5],
    pad: [N.C4, N.Eb4, N.G4, N.Bb4],
    r: N.C3, f: N.G2, pass: N.Eb2,
  };
  const BbOverD: EtherealBarSpec = {
    arp6: [N.D4, N.Bb4, N.F5, N.Bb5, N.C6, N.F5],
    comp: [N.D4, N.Bb4, N.F5],
    pad: [N.D4, N.F4, N.Bb4, N.C5],
    r: N.D2, f: N.Bb2, pass: N.Eb2,
  };

  const backing = buildEtherealBacking(
    [
      // Distinct F Dorian modal cycle: i -> IV -> bIII -> ii
      Fm9, Bb9, AbMaj7, Gm7,
      Fm9, { ...Bb9, pass: N.F2 }, EbMaj7, Cm7,
      // Section B: bVII -> IV/3 -> i -> v -> bIII -> IV -> ii -> v
      EbMaj7, BbOverD, { ...Fm9, pass: N.Eb2 }, { ...Cm7, pass: N.G2 },
      AbMaj7, { ...Bb9, pass: N.Ab2 }, Gm7, { ...Cm7, pass: N.Eb2 },
    ],
    {
      // DESCENDING stalactite 3+3+2 crystalline droplets (top-down, totally unlike Track 01!)
      waveA: [5, 4, 2, 5, 3, 1, 4, 2, -1, 5, 4, 2, 3, 1, 0, -1],
      waveB: [5, 3, 2, 4, 2, 0, 5, 3, 1, 4, 3, 2, 1, -1, 2, 0],
      arpDur: 2.6,
      chordSteps: [0, 6, 12], // 3+3+2 submerged pulse
      chordDur: 4.5,
      bassStyle: 'syncopated',
      counterStyle: 'crystalDrop',
      pulseStyle: 'crystalClock',
      openCrash: false,
    }
  );

  return {
    id: 'candy',
    title: '晶雨回响',
    subtitle: 'Crystal Glass Harp · F Dorian 118 BPM',
    bpm: 118,
    steps: 256,
    swing: 0,
    etherealSpace: true,
    flowShimmerVoice: 'glassHarp',
    scalePitchClasses: [5, 7, 8, 10, 0, 2, 3], // F Dorian (F G Ab Bb C D Eb)
    voices: {
      lead: 'glassHarp',
      harmony: 'bellCelesta',
      counter: 'pianoArp',
      arp: 'harpArp',
      chords: 'grandPiano',
      pad: 'silkStrings',
      bass: 'deepBass',
    },
    volumes: {
      lead: 0.145,
      harmony: 0.072,
      counter: 0.056,
      arp: 0.094,
      chords: 0.06,
      pad: 0.074,
      bass: 0.116,
      drums: 0.048,
    },
    lead,
    harmony,
    ...backing,
  };
}

// ============================================================================
// 3. 「霜林孤笛」 (Frost Mist Flute — G Natural Minor · 122 BPM · Glacier)
// Signature: Starts on vast submediant Ebmaj7 (VI -> VII -> i!), sparse drifting-snow
// pendulum piano with breathing rests, low-to-high soaring breathy flute call!
// ============================================================================
function composeFrostSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Section A (Bars 1–4): Ebmaj7 -> Fadd9 -> Gm9 -> Gm9 (opens wide & vast on VI!)
    // Breathy low-to-high ascending call starting at step 2
    2: { midi: N.G4, dur: 2.5, vel: 0.84 },
    5: { midi: N.D5, dur: 3.5, vel: 0.94 },
    9: { midi: N.G5, dur: 6.5, vel: 1.02 },

    18: { midi: N.A5, dur: 4.5, vel: 1.02 },
    24: { midi: N.G5, dur: 3.0, vel: 0.94 },
    28: { midi: N.F5, dur: 4.0, vel: 0.9 },

    32: { midi: N.D5, dur: 6.0, vel: 0.92 },
    40: { midi: N.Bb5, dur: 5.5, vel: 1.04 },
    46: { midi: N.A5, dur: 2.5, vel: 0.94 },

    48: { midi: N.G5, dur: 7.5, vel: 0.96 },
    58: { midi: N.F5, dur: 3.0, vel: 0.88 },
    62: { midi: N.D5, dur: 2.5, vel: 0.84 },

    // Section A' (Bars 5–8): Cm9 -> Dm7 -> Ebmaj7 -> Fadd9
    64: { midi: N.Eb5, dur: 3.5, vel: 0.9 },
    68: { midi: N.G5, dur: 3.5, vel: 0.96 },
    72: { midi: N.D6, dur: 6.0, vel: 1.06 },

    80: { midi: N.C6, dur: 4.5, vel: 1.0 },
    86: { midi: N.A5, dur: 4.5, vel: 0.96 },
    92: { midi: N.F5, dur: 3.5, vel: 0.88 },

    96: { midi: N.G5, dur: 3.5, vel: 0.94 },
    100: { midi: N.Bb5, dur: 4.5, vel: 1.02 },
    106: { midi: N.D6, dur: 5.0, vel: 1.04 },

    112: { midi: N.C6, dur: 6.0, vel: 1.02 },
    120: { midi: N.A5, dur: 4.0, vel: 0.94 },
    125: { midi: N.Bb5, dur: 3.0, vel: 0.96 },

    // Section B (Bars 9–12): Gm9 -> Fadd9 -> Ebmaj7 -> Bb/D — Aurora summit
    128: { midi: N.D6, dur: 5.0, vel: 1.06 },
    134: { midi: N.F6, dur: 3.5, vel: 1.08 },
    138: { midi: N.D6, dur: 4.5, vel: 1.0 },

    144: { midi: N.C6, dur: 4.5, vel: 1.02 },
    150: { midi: N.A5, dur: 3.5, vel: 0.94 },
    154: { midi: N.C6, dur: 5.0, vel: 1.0 },

    160: { midi: N.Bb5, dur: 3.5, vel: 0.98 },
    164: { midi: N.G6, dur: 5.5, vel: 1.08 },
    171: { midi: N.F6, dur: 3.5, vel: 1.0 },

    176: { midi: N.D6, dur: 6.5, vel: 1.04 },
    184: { midi: N.C6, dur: 3.5, vel: 0.94 },
    188: { midi: N.Bb5, dur: 3.5, vel: 0.92 },

    // Section B' (Bars 13–16): Cm9 -> Gm/Bb -> Am7b5 -> Dm7
    192: { midi: N.G5, dur: 3.0, vel: 0.94 },
    196: { midi: N.Eb6, dur: 5.5, vel: 1.06 },
    203: { midi: N.D6, dur: 3.5, vel: 0.98 },

    208: { midi: N.Bb5, dur: 4.5, vel: 0.98 },
    214: { midi: N.D6, dur: 4.5, vel: 1.02 },
    220: { midi: N.A5, dur: 3.5, vel: 0.92 },

    224: { midi: N.C6, dur: 4.5, vel: 1.0 },
    230: { midi: N.Eb6, dur: 5.0, vel: 1.04 },
    236: { midi: N.C6, dur: 3.5, vel: 0.94 },

    240: { midi: N.A5, dur: 6.0, vel: 0.96 },
    248: { midi: N.F5, dur: 4.0, vel: 0.88 },
    253: { midi: N.D5, dur: 3.0, vel: 0.84 },
  };

  const harmony: Record<number, NoteEvent> = {
    5: { midi: N.Bb4, dur: 3.5, vel: 0.62 },
    9: { midi: N.D5, dur: 6.5, vel: 0.68 },
    18: { midi: N.F5, dur: 4.5, vel: 0.68 },
    28: { midi: N.C5, dur: 4.0, vel: 0.62 },
    32: { midi: N.Bb4, dur: 6.0, vel: 0.64 },
    40: { midi: N.G5, dur: 5.5, vel: 0.7 },
    48: { midi: N.D5, dur: 7.5, vel: 0.66 },

    64: { midi: N.C5, dur: 3.5, vel: 0.62 },
    72: { midi: N.G5, dur: 6.0, vel: 0.72 },
    80: { midi: N.F5, dur: 4.5, vel: 0.68 },
    86: { midi: N.F5, dur: 4.5, vel: 0.66 },
    96: { midi: N.Eb5, dur: 3.5, vel: 0.64 },
    106: { midi: N.G5, dur: 5.0, vel: 0.7 },
    112: { midi: N.A5, dur: 6.0, vel: 0.7 },

    128: { midi: N.Bb5, dur: 5.0, vel: 0.74 },
    134: { midi: N.Bb5, dur: 3.5, vel: 0.72 },
    144: { midi: N.A5, dur: 4.5, vel: 0.7 },
    154: { midi: N.A5, dur: 5.0, vel: 0.7 },
    160: { midi: N.G5, dur: 3.5, vel: 0.68 },
    164: { midi: N.Bb5, dur: 5.5, vel: 0.74 },
    176: { midi: N.Bb5, dur: 6.5, vel: 0.72 },

    192: { midi: N.Eb5, dur: 3.0, vel: 0.64 },
    196: { midi: N.G5, dur: 5.5, vel: 0.72 },
    208: { midi: N.G5, dur: 4.5, vel: 0.68 },
    214: { midi: N.G5, dur: 4.5, vel: 0.7 },
    224: { midi: N.G5, dur: 4.5, vel: 0.68 },
    230: { midi: N.C6, dur: 5.0, vel: 0.72 },
    240: { midi: N.F5, dur: 6.0, vel: 0.66 },
  };

  // G Natural Minor: G(7) A(9) Bb(10) C(0) D(2) Eb(3) F(5)
  const EbMaj7: EtherealBarSpec = {
    arp6: [N.Eb4, N.Bb4, N.D5, N.F5, N.G5, N.Bb5],
    comp: [N.Eb4, N.Bb4, N.G5],
    pad: [N.Eb4, N.G4, N.Bb4, N.D5],
    r: N.Eb2, f: N.Bb2, pass: N.F2,
  };
  const FAdd9: EtherealBarSpec = {
    arp6: [N.F3, N.C4, N.F4, N.G4, N.A4, N.C5],
    comp: [N.F3, N.C4, N.G4],
    pad: [N.F3, N.A3, N.C4, N.G4],
    r: N.F2, f: N.C3, pass: N.G2,
  };
  const Gm9: EtherealBarSpec = {
    arp6: [N.G3, N.D4, N.G4, N.A4, N.Bb4, N.D5],
    comp: [N.G3, N.D4, N.A4],
    pad: [N.G3, N.Bb3, N.D4, N.A4],
    r: N.G2, f: N.D3, pass: N.F2,
  };
  const Cm9: EtherealBarSpec = {
    arp6: [N.C4, N.G4, N.C5, N.D5, N.Eb5, N.G5],
    comp: [N.C4, N.G4, N.D5],
    pad: [N.C4, N.Eb4, N.G4, N.D5],
    r: N.C3, f: N.G2, pass: N.D3,
  };
  const Dm7: EtherealBarSpec = {
    arp6: [N.D4, N.A4, N.C5, N.F5, N.A5, N.C6],
    comp: [N.D4, N.A4, N.F5],
    pad: [N.D4, N.F4, N.A4, N.C5],
    r: N.D2, f: N.A2, pass: N.Eb2,
  };
  const BbOverD: EtherealBarSpec = {
    arp6: [N.D4, N.Bb4, N.F5, N.Bb5, N.C6, N.F5],
    comp: [N.D4, N.Bb4, N.F5],
    pad: [N.D4, N.F4, N.Bb4, N.C5],
    r: N.D2, f: N.Bb2, pass: N.C3,
  };
  const GmOverBb: EtherealBarSpec = {
    arp6: [N.Bb3, N.G4, N.D5, N.G5, N.A5, N.D5],
    comp: [N.Bb3, N.G4, N.D5],
    pad: [N.Bb3, N.D4, N.G4, N.A4],
    r: N.Bb2, f: N.G3, pass: N.A2,
  };
  const Am7b5: EtherealBarSpec = {
    arp6: [N.A3, N.Eb4, N.G4, N.C5, N.Eb5, N.G5],
    comp: [N.A3, N.Eb4, N.G4],
    pad: [N.A3, N.C4, N.Eb4, N.G4],
    r: N.A2, f: N.Eb3, pass: N.C3,
  };

  const backing = buildEtherealBacking(
    [
      // Distinct Nordic Epic-Melancholic cycle starting on VI (Ebmaj7 -> F -> Gm -> Gm!)
      EbMaj7, FAdd9, { ...Gm9, pass: N.G2 }, { ...Gm9, pass: N.D3 },
      Cm9, Dm7, EbMaj7, { ...FAdd9, pass: N.F2 },
      // Section B: i -> VII -> VI -> III/3 -> iv -> i/3 -> iiø7 -> v
      Gm9, { ...FAdd9, pass: N.Eb2 }, { ...EbMaj7, pass: N.D3 }, BbOverD,
      { ...Cm9, pass: N.Bb2 }, GmOverBb, Am7b5, { ...Dm7, pass: N.Eb2 },
    ],
    {
      // Drifting-snow pendulum piano with airy breathing gaps on steps 7 & 15!
      waveA: [0, 3, 1, 4, 2, 5, 3, -1, 0, 4, 2, 5, 3, 1, 2, -1],
      waveB: [0, 2, 4, 1, 3, 5, 4, -1, 1, 3, 5, 2, 4, 3, 1, -1],
      arpDur: 2.8,
      chordSteps: [0], // Single vast sustained chord wash per bar!
      chordDur: 13.5,
      bassStyle: 'floating',
      counterStyle: 'glacierEcho',
      pulseStyle: 'nordicMist',
      openCrash: false,
    }
  );

  return {
    id: 'frost',
    title: '霜林孤笛',
    subtitle: 'Frost Mist Flute · G Minor 122 BPM',
    bpm: 122,
    steps: 256,
    swing: 0,
    etherealSpace: true,
    flowShimmerVoice: 'glassHarp',
    scalePitchClasses: [7, 9, 10, 0, 2, 3, 5], // G Natural Minor
    voices: {
      lead: 'mistFlute',
      harmony: 'silkStrings',
      counter: 'glassHarp',
      arp: 'pianoArp',
      chords: 'grandPiano',
      pad: 'silkStrings',
      bass: 'deepBass',
    },
    volumes: {
      lead: 0.145,
      harmony: 0.068,
      counter: 0.054,
      arp: 0.088,
      chords: 0.064,
      pad: 0.076,
      bass: 0.118,
      drums: 0.048,
    },
    lead,
    harmony,
    ...backing,
  };
}

// ============================================================================
// 4. 「残樱古筝」 (Twilight Koto — E Phrygian / Miyako-bushi · 120 BPM · Sakura)
// Signature: Pure E Phrygian (E F♮ G A B C D — authentic Japanese In-Sen flat-2nd!),
// i -> bII (Em -> Fmaj7) poignant temple harmony, sparse woodblock & Zen negative space!
// ============================================================================
function composeSakuraSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Section A (Bars 1–4): Em -> Fmaj7 (bII!) -> Dm9 -> Em
    // Authentic Miyako-bushi rapid pluck flourish into haunting F5 -> E5 flat-2nd sigh!
    0: { midi: N.B5, dur: 2.0, vel: 1.0 },
    2: { midi: N.C6, dur: 2.0, vel: 1.02 },
    4: { midi: N.B5, dur: 4.5, vel: 0.96 },
    10: { midi: N.F5, dur: 2.5, vel: 0.92 }, // Haunting Phrygian flat-2nd!
    13: { midi: N.E5, dur: 3.5, vel: 0.88 },

    16: { midi: N.F5, dur: 3.5, vel: 0.94 },
    20: { midi: N.A5, dur: 3.5, vel: 0.98 },
    24: { midi: N.C6, dur: 5.0, vel: 1.04 },
    30: { midi: N.B5, dur: 2.5, vel: 0.94 },

    32: { midi: N.A5, dur: 4.5, vel: 0.98 },
    38: { midi: N.F5, dur: 3.0, vel: 0.92 },
    42: { midi: N.D5, dur: 3.5, vel: 0.88 },
    46: { midi: N.E5, dur: 2.5, vel: 0.88 },

    48: { midi: N.B5, dur: 6.5, vel: 1.0 },
    56: { midi: N.G5, dur: 3.0, vel: 0.9 },
    60: { midi: N.F5, dur: 2.5, vel: 0.9 },
    63: { midi: N.E5, dur: 2.0, vel: 0.86 },

    // Section A' (Bars 5–8): Cmaj7 -> Fmaj7 -> G6 -> Em
    64: { midi: N.E6, dur: 4.0, vel: 1.06 },
    69: { midi: N.C6, dur: 2.5, vel: 0.98 },
    72: { midi: N.B5, dur: 4.5, vel: 0.98 },
    78: { midi: N.G5, dur: 2.5, vel: 0.9 },

    80: { midi: N.A5, dur: 3.5, vel: 0.96 },
    84: { midi: N.C6, dur: 3.5, vel: 1.02 },
    88: { midi: N.F6, dur: 5.0, vel: 1.08 },
    94: { midi: N.E6, dur: 2.5, vel: 0.98 },

    96: { midi: N.D6, dur: 4.5, vel: 1.02 },
    102: { midi: N.B5, dur: 3.5, vel: 0.96 },
    106: { midi: N.A5, dur: 4.0, vel: 0.94 },

    112: { midi: N.G5, dur: 3.5, vel: 0.94 },
    116: { midi: N.F5, dur: 3.5, vel: 0.94 },
    120: { midi: N.E5, dur: 6.5, vel: 0.92 },

    // Section B (Bars 9–12): Am9 -> Fmaj7 -> Cmaj7 -> Dm9 — Falling sakura gale
    128: { midi: N.C6, dur: 3.0, vel: 1.02 },
    131: { midi: N.E6, dur: 3.0, vel: 1.06 },
    134: { midi: N.F6, dur: 4.5, vel: 1.1 },
    140: { midi: N.E6, dur: 4.0, vel: 1.0 },

    144: { midi: N.C6, dur: 4.0, vel: 1.0 },
    149: { midi: N.A5, dur: 3.0, vel: 0.94 },
    153: { midi: N.F6, dur: 4.5, vel: 1.08 },
    158: { midi: N.E6, dur: 2.5, vel: 0.98 },

    160: { midi: N.G6, dur: 5.0, vel: 1.08 },
    166: { midi: N.E6, dur: 3.0, vel: 1.0 },
    170: { midi: N.C6, dur: 4.0, vel: 0.96 },

    176: { midi: N.F6, dur: 4.5, vel: 1.06 },
    182: { midi: N.D6, dur: 3.0, vel: 0.98 },
    186: { midi: N.A5, dur: 4.5, vel: 0.94 },

    // Section B' (Bars 13–16): Fmaj7 -> Em -> Dm9 -> Fmaj7/E -> resolving to Em!
    192: { midi: N.E6, dur: 3.5, vel: 1.04 },
    196: { midi: N.C6, dur: 3.5, vel: 0.98 },
    200: { midi: N.A5, dur: 4.5, vel: 0.96 },
    206: { midi: N.C6, dur: 2.5, vel: 0.94 },

    208: { midi: N.B5, dur: 5.0, vel: 1.02 },
    214: { midi: N.G5, dur: 3.5, vel: 0.94 },
    218: { midi: N.B5, dur: 4.5, vel: 0.98 },

    224: { midi: N.A5, dur: 4.0, vel: 0.98 },
    229: { midi: N.F5, dur: 3.0, vel: 0.92 },
    233: { midi: N.E5, dur: 3.5, vel: 0.9 },
    237: { midi: N.F5, dur: 3.0, vel: 0.92 },

    240: { midi: N.A5, dur: 3.5, vel: 0.96 },
    244: { midi: N.F5, dur: 3.5, vel: 0.92 },
    248: { midi: N.E5, dur: 5.0, vel: 0.9 },
    254: { midi: N.F5, dur: 2.0, vel: 0.88 },
  };

  const harmony: Record<number, NoteEvent> = {
    0: { midi: N.E5, dur: 4.0, vel: 0.66 },
    4: { midi: N.G5, dur: 4.5, vel: 0.68 },
    16: { midi: N.C5, dur: 3.5, vel: 0.64 },
    24: { midi: N.F5, dur: 5.0, vel: 0.7 },
    32: { midi: N.F5, dur: 4.5, vel: 0.68 },
    48: { midi: N.E5, dur: 6.5, vel: 0.68 },

    64: { midi: N.G5, dur: 4.0, vel: 0.7 },
    72: { midi: N.E5, dur: 4.5, vel: 0.68 },
    80: { midi: N.F5, dur: 3.5, vel: 0.66 },
    88: { midi: N.A5, dur: 5.0, vel: 0.72 },
    96: { midi: N.G5, dur: 4.5, vel: 0.7 },
    102: { midi: N.G5, dur: 3.5, vel: 0.66 },
    112: { midi: N.E5, dur: 3.5, vel: 0.64 },

    128: { midi: N.A5, dur: 3.0, vel: 0.7 },
    134: { midi: N.C6, dur: 4.5, vel: 0.74 },
    144: { midi: N.A5, dur: 4.0, vel: 0.7 },
    153: { midi: N.A5, dur: 4.5, vel: 0.74 },
    160: { midi: N.C6, dur: 5.0, vel: 0.74 },
    170: { midi: N.G5, dur: 4.0, vel: 0.68 },
    176: { midi: N.A5, dur: 4.5, vel: 0.72 },
    186: { midi: N.F5, dur: 4.5, vel: 0.66 },

    192: { midi: N.A5, dur: 3.5, vel: 0.7 },
    200: { midi: N.F5, dur: 4.5, vel: 0.66 },
    208: { midi: N.E5, dur: 5.0, vel: 0.68 },
    218: { midi: N.G5, dur: 4.5, vel: 0.68 },
    224: { midi: N.F5, dur: 4.0, vel: 0.68 },
    240: { midi: N.F5, dur: 3.5, vel: 0.66 },
    248: { midi: N.B4, dur: 5.0, vel: 0.62 },
  };

  // E Phrygian: E(4) F(5) G(7) A(9) B(11) C(0) D(2) — authentic Japanese Miyako-bushi color!
  const EmSus: EtherealBarSpec = {
    arp6: [N.E4, N.B4, N.E5, N.F5, N.B5, N.E5], // Miyako-bushi open 5th + flat-2nd!
    comp: [N.E4, N.B4, N.G5],
    pad: [N.E4, N.G4, N.B4, N.E5],
    r: N.E2, f: N.B2, pass: N.F2,
  };
  const FMaj7: EtherealBarSpec = {
    arp6: [N.F3, N.C4, N.A4, N.C5, N.E5, N.A5],
    comp: [N.F3, N.C4, N.A4],
    pad: [N.F3, N.A3, N.C4, N.E4],
    r: N.F2, f: N.C3, pass: N.E2,
  };
  const Dm9: EtherealBarSpec = {
    arp6: [N.D4, N.A4, N.D5, N.E5, N.F5, N.A5],
    comp: [N.D4, N.A4, N.F5],
    pad: [N.D4, N.F4, N.A4, N.E5],
    r: N.D2, f: N.A2, pass: N.E2,
  };
  const CMaj7: EtherealBarSpec = {
    arp6: [N.C4, N.G4, N.B4, N.E5, N.G5, N.B5],
    comp: [N.C4, N.G4, N.E5],
    pad: [N.C4, N.E4, N.G4, N.B4],
    r: N.C3, f: N.G2, pass: N.D3,
  };
  const G6: EtherealBarSpec = {
    arp6: [N.G3, N.D4, N.E4, N.G4, N.B4, N.D5],
    comp: [N.G3, N.D4, N.B4],
    pad: [N.G3, N.B3, N.D4, N.E4],
    r: N.G2, f: N.D3, pass: N.F2,
  };
  const Am9: EtherealBarSpec = {
    arp6: [N.A3, N.E4, N.A4, N.B4, N.C5, N.E5],
    comp: [N.A3, N.E4, N.C5],
    pad: [N.A3, N.C4, N.E4, N.B4],
    r: N.A2, f: N.E3, pass: N.G2,
  };

  const backing = buildEtherealBacking(
    [
      // Distinct E Phrygian progression: i -> bII -> bVII -> i | bVI -> bII -> bIII -> i
      EmSus, { ...FMaj7, pass: N.D2 }, Dm9, { ...EmSus, pass: N.D2 },
      { ...CMaj7, pass: N.E2 }, FMaj7, G6, { ...EmSus, pass: N.G2 },
      // Section B: iv -> bII -> bVI -> bVII | bII -> i -> bVII -> bII(cadence back to Em!)
      Am9, { ...FMaj7, pass: N.D2 }, { ...CMaj7, pass: N.D3 }, { ...Dm9, pass: N.F2 },
      FMaj7, { ...EmSus, pass: N.D2 }, Dm9, { ...FMaj7, pass: N.F2 },
    ],
    {
      // Zen ma (間) sakura-petal ripples with graceful pauses on beats 3 & 4
      waveA: [0, 1, 2, 4, 3, 2, 1, -1, 0, 2, 4, 5, 4, 2, -1, 1],
      waveB: [0, 2, 3, 4, 2, 1, -1, 0, 1, 3, 4, 5, 3, 2, -1, -1],
      arpDur: 2.7,
      chordSteps: [0, 10], // Asymmetrical Eastern phrasing!
      chordDur: 6.2,
      bassStyle: 'zen',
      counterStyle: 'sakuraMa',
      pulseStyle: 'templeZen',
      openCrash: false,
    }
  );

  return {
    id: 'sakura',
    title: '残樱古筝',
    subtitle: 'Twilight Koto · E Phrygian 120 BPM',
    bpm: 120,
    steps: 256,
    swing: 0,
    etherealSpace: true,
    flowShimmerVoice: 'harpArp',
    scalePitchClasses: [4, 5, 7, 9, 11, 0, 2], // E Phrygian (E F G A B C D)
    voices: {
      lead: 'etherealKoto',
      harmony: 'mistFlute',
      counter: 'bellCelesta',
      arp: 'harpArp',
      chords: 'grandPiano',
      pad: 'silkStrings',
      bass: 'deepBass',
    },
    volumes: {
      lead: 0.145,
      harmony: 0.072,
      counter: 0.048,
      arp: 0.09,
      chords: 0.062,
      pad: 0.07,
      bass: 0.118,
      drums: 0.052,
    },
    lead,
    harmony,
    ...backing,
  };
}

// ============================================================================
// 5. 「烬火孤提」 (Ember Solo Violin — C Natural Minor · 132 BPM · Volcano)
// Signature: Brooding 4-bar C-pedal piano ostinato tension; Bar 1 pure rhythmic pulse,
// dramatic solo violin enters on Bar 2 with tragic rising minor-6th outcry (G5 -> Eb6)!
// ============================================================================
function composeDashSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Bar 1 (Cm pedal): Pure brooding piano ostinato + magma heartbeat — violin enters Bar 2!
    // (Single quiet low violin swell at step 12 picking up into Bar 2's tragic leap!)
    12: { midi: N.G5, dur: 4.0, vel: 0.86 },

    // Bar 2 (Ab/C pedal): Dramatic rising minor-6th outcry!
    16: { midi: N.Eb6, dur: 5.5, vel: 1.1 },
    22: { midi: N.D6, dur: 2.5, vel: 1.0 },
    25: { midi: N.C6, dur: 3.5, vel: 0.98 },
    29: { midi: N.Bb5, dur: 3.0, vel: 0.92 },

    // Bar 3 (Fm/C pedal): Deep passionate longing over relentless C pedal
    32: { midi: N.Ab5, dur: 5.0, vel: 1.04 },
    38: { midi: N.G5, dur: 2.5, vel: 0.94 },
    41: { midi: N.F5, dur: 3.5, vel: 0.92 },
    45: { midi: N.Ab5, dur: 3.0, vel: 0.96 },

    // Bar 4 (Gm/C pedal): Suspended tragic plateau
    48: { midi: N.G5, dur: 7.5, vel: 1.0 },
    58: { midi: N.Bb5, dur: 3.0, vel: 0.96 },
    61: { midi: N.C6, dur: 3.0, vel: 1.0 },

    // Section A' (Bars 5–8): Abmaj7 -> Fm9 -> Dm7b5 -> Gm7 (pedal finally breaks open!)
    64: { midi: N.Eb6, dur: 4.0, vel: 1.08 },
    69: { midi: N.C6, dur: 3.0, vel: 0.98 },
    73: { midi: N.Bb5, dur: 4.0, vel: 0.98 },
    78: { midi: N.Ab5, dur: 2.5, vel: 0.92 },

    80: { midi: N.F5, dur: 3.0, vel: 0.92 },
    84: { midi: N.Ab5, dur: 3.0, vel: 0.98 },
    88: { midi: N.C6, dur: 5.0, vel: 1.06 },
    94: { midi: N.Bb5, dur: 2.5, vel: 0.96 },

    96: { midi: N.D6, dur: 5.5, vel: 1.08 },
    102: { midi: N.C6, dur: 2.5, vel: 0.98 },
    105: { midi: N.Ab5, dur: 4.5, vel: 0.98 },

    112: { midi: N.G5, dur: 5.0, vel: 1.0 },
    118: { midi: N.D6, dur: 3.5, vel: 1.04 },
    122: { midi: N.Bb5, dur: 3.5, vel: 0.96 },
    126: { midi: N.G5, dur: 2.5, vel: 0.92 },

    // Section B (Bars 9–12): Fm9 -> Cm/Eb -> Dm7b5 -> Cm — Fateful bowing climax
    128: { midi: N.F6, dur: 5.5, vel: 1.12 },
    134: { midi: N.Eb6, dur: 2.5, vel: 1.02 },
    137: { midi: N.C6, dur: 4.5, vel: 1.0 },
    142: { midi: N.Ab5, dur: 2.5, vel: 0.94 },

    144: { midi: N.G5, dur: 3.0, vel: 0.96 },
    148: { midi: N.C6, dur: 3.0, vel: 1.02 },
    152: { midi: N.G6, dur: 5.5, vel: 1.14 },
    158: { midi: N.F6, dur: 2.5, vel: 1.04 },

    160: { midi: N.F6, dur: 4.0, vel: 1.08 },
    165: { midi: N.D6, dur: 3.5, vel: 1.02 },
    169: { midi: N.C6, dur: 4.0, vel: 1.0 },
    174: { midi: N.Ab5, dur: 2.5, vel: 0.94 },

    176: { midi: N.G5, dur: 6.5, vel: 1.02 },
    184: { midi: N.Eb6, dur: 4.5, vel: 1.06 },
    190: { midi: N.D6, dur: 2.5, vel: 0.98 },

    // Section B' (Bars 13–16): Abmaj7 -> Bb(add9) -> Fm9 -> Gm7
    192: { midi: N.C6, dur: 4.5, vel: 1.04 },
    198: { midi: N.Eb6, dur: 3.5, vel: 1.06 },
    202: { midi: N.G6, dur: 5.0, vel: 1.1 },

    208: { midi: N.F6, dur: 5.0, vel: 1.08 },
    214: { midi: N.D6, dur: 3.5, vel: 1.0 },
    218: { midi: N.Bb5, dur: 4.5, vel: 0.96 },

    224: { midi: N.Ab5, dur: 4.0, vel: 1.0 },
    229: { midi: N.C6, dur: 4.0, vel: 1.04 },
    234: { midi: N.F6, dur: 4.5, vel: 1.06 },
    239: { midi: N.Eb6, dur: 2.0, vel: 0.98 },

    240: { midi: N.D6, dur: 5.0, vel: 1.04 },
    246: { midi: N.Bb5, dur: 3.5, vel: 0.96 },
    250: { midi: N.G5, dur: 5.0, vel: 0.94 },
  };

  const harmony: Record<number, NoteEvent> = {
    12: { midi: N.Eb5, dur: 4.0, vel: 0.62 },
    16: { midi: N.Ab5, dur: 5.5, vel: 0.74 },
    25: { midi: N.Ab5, dur: 3.5, vel: 0.68 },
    32: { midi: N.F5, dur: 5.0, vel: 0.7 },
    41: { midi: N.C5, dur: 3.5, vel: 0.64 },
    48: { midi: N.D5, dur: 7.5, vel: 0.66 },

    64: { midi: N.C6, dur: 4.0, vel: 0.72 },
    73: { midi: N.G5, dur: 4.0, vel: 0.68 },
    88: { midi: N.Ab5, dur: 5.0, vel: 0.72 },
    96: { midi: N.Ab5, dur: 5.5, vel: 0.74 },
    105: { midi: N.F5, dur: 4.5, vel: 0.68 },
    112: { midi: N.D5, dur: 5.0, vel: 0.66 },
    118: { midi: N.G5, dur: 3.5, vel: 0.7 },

    128: { midi: N.C6, dur: 5.5, vel: 0.76 },
    137: { midi: N.Ab5, dur: 4.5, vel: 0.7 },
    152: { midi: N.Eb6, dur: 5.5, vel: 0.78 },
    160: { midi: N.Ab5, dur: 4.0, vel: 0.74 },
    169: { midi: N.Ab5, dur: 4.0, vel: 0.7 },
    176: { midi: N.Eb5, dur: 6.5, vel: 0.68 },
    184: { midi: N.C6, dur: 4.5, vel: 0.74 },

    192: { midi: N.Ab5, dur: 4.5, vel: 0.72 },
    202: { midi: N.Eb6, dur: 5.0, vel: 0.76 },
    208: { midi: N.D6, dur: 5.0, vel: 0.74 },
    218: { midi: N.F5, dur: 4.5, vel: 0.68 },
    224: { midi: N.F5, dur: 4.0, vel: 0.68 },
    234: { midi: N.C6, dur: 4.5, vel: 0.74 },
    240: { midi: N.Bb5, dur: 5.0, vel: 0.72 },
    250: { midi: N.D5, dur: 5.0, vel: 0.66 },
  };

  // C Natural Minor: C(0) D(2) Eb(3) F(5) G(7) Ab(8) Bb(10)
  const CmPedal: EtherealBarSpec = {
    arp6: [N.C4, N.G4, N.C5, N.D5, N.Eb5, N.G5],
    comp: [N.C4, N.G4, N.Eb5],
    pad: [N.C4, N.Eb4, N.G4, N.D5],
    r: N.C2, f: N.G2, pass: N.C2,
  };
  const AbOverC: EtherealBarSpec = {
    arp6: [N.C4, N.Ab4, N.C5, N.Eb5, N.G5, N.Ab5],
    comp: [N.C4, N.Ab4, N.Eb5],
    pad: [N.C4, N.Eb4, N.Ab4, N.Bb4],
    r: N.C2, f: N.Ab2, pass: N.C2,
  };
  const FmOverC: EtherealBarSpec = {
    arp6: [N.C4, N.F4, N.Ab4, N.C5, N.F5, N.G5],
    comp: [N.C4, N.F4, N.Ab4],
    pad: [N.C4, N.F4, N.Ab4, N.G5],
    r: N.C2, f: N.F2, pass: N.C2,
  };
  const GmOverC: EtherealBarSpec = {
    arp6: [N.C4, N.G4, N.Bb4, N.D5, N.G5, N.Bb5],
    comp: [N.C4, N.G4, N.D5],
    pad: [N.C4, N.G4, N.Bb4, N.D5],
    r: N.C2, f: N.G2, pass: N.Bb2,
  };
  const AbMaj7: EtherealBarSpec = {
    arp6: [N.Ab3, N.Eb4, N.Ab4, N.Bb4, N.C5, N.Eb5],
    comp: [N.Ab3, N.Eb4, N.C5],
    pad: [N.Ab3, N.C4, N.Eb4, N.G4],
    r: N.Ab2, f: N.Eb3, pass: N.G2,
  };
  const Fm9: EtherealBarSpec = {
    arp6: [N.F3, N.C4, N.F4, N.G4, N.Ab4, N.C5],
    comp: [N.F3, N.C4, N.G4],
    pad: [N.F3, N.Ab3, N.C4, N.G4],
    r: N.F2, f: N.C3, pass: N.Eb2,
  };
  const Dm7b5: EtherealBarSpec = {
    arp6: [N.D4, N.Ab4, N.C5, N.F5, N.Ab5, N.C5],
    comp: [N.D4, N.Ab4, N.C5],
    pad: [N.D4, N.F4, N.Ab4, N.C5],
    r: N.D2, f: N.Ab2, pass: N.F2,
  };
  const Gm7: EtherealBarSpec = {
    arp6: [N.G3, N.D4, N.G4, N.Bb4, N.D5, N.F5],
    comp: [N.G3, N.D4, N.Bb4],
    pad: [N.G3, N.Bb3, N.D4, N.F4],
    r: N.G2, f: N.D3, pass: N.F2,
  };
  const CmOverEb: EtherealBarSpec = {
    arp6: [N.Eb4, N.G4, N.C5, N.D5, N.Eb5, N.G5],
    comp: [N.Eb4, N.G4, N.C5],
    pad: [N.Eb4, N.G4, N.C5, N.D5],
    r: N.Eb2, f: N.C3, pass: N.D2,
  };
  const BbAdd9: EtherealBarSpec = {
    arp6: [N.Bb3, N.F4, N.Bb4, N.C5, N.D5, N.F5],
    comp: [N.Bb3, N.F4, N.C5],
    pad: [N.Bb3, N.D4, N.F4, N.C5],
    r: N.Bb2, f: N.F3, pass: N.G2,
  };

  const backing = buildEtherealBacking(
    [
      // 4-bar brooding C-pedal buildup -> breaking into dark dramatic minor!
      CmPedal, AbOverC, FmOverC, GmOverC,
      AbMaj7, Fm9, Dm7b5, { ...Gm7, pass: N.F2 },
      // Section B: iv -> i/3 -> iiø7 -> i | VI -> VII -> iv -> v
      Fm9, CmOverEb, Dm7b5, { ...CmPedal, pass: N.Bb2 },
      { ...AbMaj7, pass: N.Bb2 }, BbAdd9, Fm9, { ...Gm7, pass: N.D2 },
    ],
    {
      // Tight baroque-tinted pedal-tone pulsing ostinato (alternating anchor vs moving voice!)
      waveA: [0, 2, 1, 2, 0, 3, 1, 3, 0, 4, 1, 4, 0, 3, 2, 1],
      waveB: [0, 2, 1, 3, 0, 4, 1, 4, 0, 5, 2, 4, 0, 3, 2, 1],
      arpDur: 1.9,
      chordSteps: [0, 6, 11], // Syncopated dark push
      chordDur: 4.2,
      bassStyle: 'pedalOstinato',
      counterStyle: 'emberPluck',
      pulseStyle: 'emberDrive',
      openCrash: false,
    }
  );

  return {
    id: 'dash',
    title: '烬火孤提',
    subtitle: 'Ember Solo Violin · C Minor 132 BPM',
    bpm: 132,
    steps: 256,
    swing: 0,
    etherealSpace: true,
    flowShimmerVoice: 'pianoArp',
    scalePitchClasses: [0, 2, 3, 5, 7, 8, 10], // C Natural Minor
    voices: {
      lead: 'soloViolin',
      harmony: 'silkStrings',
      counter: 'etherealKoto',
      arp: 'pianoArp',
      chords: 'grandPiano',
      pad: 'silkStrings',
      bass: 'deepBass',
    },
    volumes: {
      lead: 0.148,
      harmony: 0.068,
      counter: 0.062,
      arp: 0.09,
      chords: 0.064,
      pad: 0.072,
      bass: 0.126,
      drums: 0.064,
    },
    lead,
    harmony,
    ...backing,
  };
}

// ============================================================================
// 6. 「星渊竖琴」 (Astral Celestial Harp — A Natural Minor · 120 BPM · Abyss)
// Signature: Ascending cosmic harmonic drift starting on iv (Dm9 -> Em7 -> Fmaj7 -> Am9!),
// zero-gravity drumless Bars 1–2, shimmering upward 3-note harp glissando opening!
// ============================================================================
function composeStarlightSong(): BgmSong {
  const lead: Record<number, NoteEvent> = {
    // Section A (Bars 1–4): Dm9 -> Em7 -> Fmaj7 -> Am9 (ASCENDING harmonic drift!)
    // Opens immediately with a delicate upward 3-note celestial harp flourish!
    0: { midi: N.A5, dur: 2.5, vel: 0.92 },
    2: { midi: N.E6, dur: 2.5, vel: 0.98 },
    4: { midi: N.F6, dur: 7.5, vel: 1.06 },
    13: { midi: N.E6, dur: 3.0, vel: 0.94 },

    16: { midi: N.B5, dur: 2.5, vel: 0.92 },
    18: { midi: N.D6, dur: 2.5, vel: 0.96 },
    20: { midi: N.G6, dur: 7.0, vel: 1.06 },
    29: { midi: N.E6, dur: 3.0, vel: 0.94 },

    32: { midi: N.C6, dur: 3.0, vel: 0.96 },
    35: { midi: N.G6, dur: 3.5, vel: 1.04 },
    39: { midi: N.A6, dur: 6.5, vel: 1.08 },

    48: { midi: N.E6, dur: 5.5, vel: 1.02 },
    55: { midi: N.C6, dur: 3.5, vel: 0.94 },
    60: { midi: N.B5, dur: 4.0, vel: 0.9 },

    // Section A' (Bars 5–8): G6 -> Fmaj7 -> Dm9 -> Em7
    64: { midi: N.D6, dur: 3.5, vel: 0.98 },
    68: { midi: N.B5, dur: 2.5, vel: 0.92 },
    71: { midi: N.G6, dur: 5.5, vel: 1.06 },
    78: { midi: N.E6, dur: 2.5, vel: 0.96 },

    80: { midi: N.C6, dur: 3.5, vel: 0.96 },
    84: { midi: N.E6, dur: 4.5, vel: 1.02 },
    90: { midi: N.G6, dur: 5.0, vel: 1.06 },

    96: { midi: N.F6, dur: 4.5, vel: 1.04 },
    102: { midi: N.D6, dur: 3.5, vel: 0.96 },
    107: { midi: N.A5, dur: 4.5, vel: 0.9 },

    112: { midi: N.B5, dur: 4.0, vel: 0.94 },
    117: { midi: N.D6, dur: 3.5, vel: 0.98 },
    122: { midi: N.E6, dur: 5.5, vel: 1.02 },

    // Section B (Bars 9–12): Fmaj7 -> G(add9) -> Am9 -> Cmaj7/G — Weightless galactic bloom
    128: { midi: N.A6, dur: 5.0, vel: 1.08 },
    134: { midi: N.G6, dur: 2.5, vel: 1.0 },
    138: { midi: N.E6, dur: 4.5, vel: 0.98 },
    143: { midi: N.C6, dur: 2.0, vel: 0.9 },

    144: { midi: N.D6, dur: 3.0, vel: 0.98 },
    147: { midi: N.G6, dur: 3.0, vel: 1.04 },
    150: { midi: N.B6, dur: 6.5, vel: 1.1 },

    160: { midi: N.A6, dur: 4.5, vel: 1.06 },
    166: { midi: N.E6, dur: 3.5, vel: 0.98 },
    171: { midi: N.C6, dur: 4.5, vel: 0.94 },

    176: { midi: N.G6, dur: 5.0, vel: 1.04 },
    182: { midi: N.E6, dur: 3.5, vel: 0.96 },
    187: { midi: N.D6, dur: 4.5, vel: 0.92 },

    // Section B' (Bars 13–16): Dm9 -> Am/C -> Bm7b5 -> Em7
    192: { midi: N.F6, dur: 4.0, vel: 1.04 },
    197: { midi: N.E6, dur: 2.5, vel: 0.98 },
    200: { midi: N.D6, dur: 4.5, vel: 0.98 },
    206: { midi: N.A5, dur: 2.5, vel: 0.9 },

    208: { midi: N.C6, dur: 3.5, vel: 0.96 },
    212: { midi: N.E6, dur: 4.5, vel: 1.02 },
    218: { midi: N.A6, dur: 5.0, vel: 1.06 },

    224: { midi: N.F6, dur: 4.5, vel: 1.04 },
    230: { midi: N.D6, dur: 3.5, vel: 0.96 },
    235: { midi: N.B5, dur: 4.5, vel: 0.92 },

    240: { midi: N.E6, dur: 4.0, vel: 0.98 },
    245: { midi: N.D6, dur: 3.0, vel: 0.92 },
    249: { midi: N.B5, dur: 4.0, vel: 0.88 },
    254: { midi: N.G5, dur: 2.5, vel: 0.84 },
  };

  const harmony: Record<number, NoteEvent> = {
    4: { midi: N.A5, dur: 7.5, vel: 0.68 },
    20: { midi: N.B5, dur: 7.0, vel: 0.7 },
    39: { midi: N.C6, dur: 6.5, vel: 0.74 },
    48: { midi: N.A5, dur: 5.5, vel: 0.7 },
    55: { midi: N.A5, dur: 3.5, vel: 0.64 },

    64: { midi: N.G5, dur: 3.5, vel: 0.66 },
    71: { midi: N.B5, dur: 5.5, vel: 0.72 },
    80: { midi: N.A5, dur: 3.5, vel: 0.66 },
    90: { midi: N.C6, dur: 5.0, vel: 0.72 },
    96: { midi: N.A5, dur: 4.5, vel: 0.7 },
    112: { midi: N.G5, dur: 4.0, vel: 0.66 },
    122: { midi: N.B5, dur: 5.5, vel: 0.7 },

    128: { midi: N.C6, dur: 5.0, vel: 0.74 },
    138: { midi: N.A5, dur: 4.5, vel: 0.68 },
    150: { midi: N.D6, dur: 6.5, vel: 0.76 },
    160: { midi: N.C6, dur: 4.5, vel: 0.74 },
    171: { midi: N.A5, dur: 4.5, vel: 0.68 },
    176: { midi: N.C6, dur: 5.0, vel: 0.72 },
    187: { midi: N.B5, dur: 4.5, vel: 0.66 },

    192: { midi: N.A5, dur: 4.0, vel: 0.7 },
    200: { midi: N.A5, dur: 4.5, vel: 0.68 },
    208: { midi: N.A5, dur: 3.5, vel: 0.66 },
    218: { midi: N.C6, dur: 5.0, vel: 0.74 },
    224: { midi: N.B5, dur: 4.5, vel: 0.72 },
    235: { midi: N.F5, dur: 4.5, vel: 0.64 },
    240: { midi: N.B5, dur: 4.0, vel: 0.68 },
    249: { midi: N.G5, dur: 4.0, vel: 0.64 },
  };

  // A Natural Minor: A(9) B(11) C(0) D(2) E(4) F(5) G(7)
  const Dm9: EtherealBarSpec = {
    arp6: [N.D4, N.A4, N.D5, N.E5, N.F5, N.A5],
    comp: [N.D4, N.A4, N.E5],
    pad: [N.D4, N.F4, N.A4, N.E5],
    r: N.D2, f: N.A2, pass: N.E2,
  };
  const Em7: EtherealBarSpec = {
    arp6: [N.E4, N.B4, N.E5, N.G5, N.B5, N.D6],
    comp: [N.E4, N.B4, N.G5],
    pad: [N.E4, N.G4, N.B4, N.D5],
    r: N.E2, f: N.B2, pass: N.F2,
  };
  const FMaj7: EtherealBarSpec = {
    arp6: [N.F3, N.C4, N.F4, N.G4, N.A4, N.C5],
    comp: [N.F3, N.C4, N.G4],
    pad: [N.F3, N.A3, N.C4, N.G4],
    r: N.F2, f: N.C3, pass: N.G2,
  };
  const Am9: EtherealBarSpec = {
    arp6: [N.A3, N.E4, N.A4, N.B4, N.C5, N.E5],
    comp: [N.A3, N.E4, N.B4],
    pad: [N.A3, N.C4, N.E4, N.B4],
    r: N.A2, f: N.E3, pass: N.G2,
  };
  const G6: EtherealBarSpec = {
    arp6: [N.G3, N.D4, N.E4, N.G4, N.B4, N.D5],
    comp: [N.G3, N.D4, N.B4],
    pad: [N.G3, N.B3, N.D4, N.E4],
    r: N.G2, f: N.D3, pass: N.F2,
  };
  const GAdd9: EtherealBarSpec = {
    arp6: [N.G3, N.D4, N.G4, N.A4, N.B4, N.D5],
    comp: [N.G3, N.D4, N.A4],
    pad: [N.G3, N.B3, N.D4, N.A4],
    r: N.G2, f: N.D3, pass: N.A2,
  };
  const CMajOverG: EtherealBarSpec = {
    arp6: [N.G3, N.E4, N.G4, N.B4, N.C5, N.E5],
    comp: [N.G3, N.E4, N.C5],
    pad: [N.G3, N.C4, N.E4, N.B4],
    r: N.G2, f: N.E3, pass: N.D2,
  };
  const AmOverC: EtherealBarSpec = {
    arp6: [N.C4, N.A4, N.E5, N.A5, N.B5, N.E5],
    comp: [N.C4, N.A4, N.E5],
    pad: [N.C4, N.E4, N.A4, N.B4],
    r: N.C3, f: N.A2, pass: N.B2,
  };
  const Bm7b5: EtherealBarSpec = {
    arp6: [N.B3, N.F4, N.A4, N.D5, N.F5, N.A5],
    comp: [N.B3, N.F4, N.A4],
    pad: [N.B3, N.D4, N.F4, N.A4],
    r: N.B2, f: N.F3, pass: N.D3,
  };

  const backing = buildEtherealBacking(
    [
      // Distinct ASCENDING cosmic harmonic drift: iv -> v -> VI -> i | VII -> VI -> iv -> v
      Dm9, Em7, FMaj7, Am9,
      G6, { ...FMaj7, pass: N.E2 }, Dm9, { ...Em7, pass: N.F2 },
      // Section B: VI -> VII -> i -> III/5 | iv -> i/3 -> iiø7 -> v
      FMaj7, GAdd9, Am9, CMajOverG,
      { ...Dm9, pass: N.C3 }, AmOverC, Bm7b5, { ...Em7, pass: N.D2 },
    ],
    {
      // Wide-interval weightless star-spiral with dreamy pauses on steps 6 & 14!
      waveA: [0, 4, 2, 5, 1, 4, -1, 3, 5, 2, 4, 1, 3, 5, -1, 2],
      waveB: [0, 3, 5, 2, 4, 1, -1, 2, 5, 3, 4, 0, 2, 5, -1, 3],
      arpDur: 2.9,
      chordSteps: [0, 12], // Long floating cosmic wash + gentle pickup
      chordDur: 9.5,
      bassStyle: 'floating',
      counterStyle: 'starSpiral',
      pulseStyle: 'astralFloat',
      openCrash: false,
    }
  );

  return {
    id: 'starlight',
    title: '星渊竖琴',
    subtitle: 'Astral Celestial Harp · A Minor 120 BPM',
    bpm: 120,
    steps: 256,
    swing: 0,
    etherealSpace: true,
    flowShimmerVoice: 'glassHarp',
    scalePitchClasses: [9, 11, 0, 2, 4, 5, 7], // A Natural Minor
    voices: {
      lead: 'celestialHarp',
      harmony: 'glassHarp',
      counter: 'bellCelesta',
      arp: 'pianoArp',
      chords: 'celestialHarp',
      pad: 'silkStrings',
      bass: 'deepBass',
    },
    volumes: {
      lead: 0.148,
      harmony: 0.072,
      counter: 0.05,
      arp: 0.088,
      chords: 0.066,
      pad: 0.076,
      bass: 0.118,
      drums: 0.046,
    },
    lead,
    harmony,
    ...backing,
  };
}

export const BGM_SONGS: Record<BgmTrackId, BgmSong> = {
  flowpiano: composeFlowPianoSong(),
  candy: composeCandySong(),
  frost: composeFrostSong(),
  sakura: composeSakuraSong(),
  dash: composeDashSong(),
  starlight: composeStarlightSong(),
};

export const BGM_PLAYLIST: BgmTrackId[] = [
  'flowpiano',
  'candy',
  'frost',
  'sakura',
  'dash',
  'starlight',
];

export function getBiomeDefaultTrack(biome: BiomeId): BgmTrackId {
  switch (biome) {
    case 'emerald':
      return 'flowpiano';
    case 'crystal':
    case 'reef':
      return 'candy';
    case 'glacier':
      return 'frost';
    case 'sakura':
    case 'bamboo':
      return 'sakura';
    case 'volcano':
    case 'desert':
      return 'dash';
    case 'abyss':
    case 'neon':
      return 'starlight';
  }
}
