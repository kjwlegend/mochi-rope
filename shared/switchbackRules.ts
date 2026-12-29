import type { OfficialCourseRule } from './courseRules.ts';

// Clear times are in seconds. Floors leave room for speed-run physics and,
// on destructible maps, the shorter line through the blast gates.
export const SWITCHBACK_RULES = {
  // Intermediate
  track_47_millrace: { minTimeSec: 2.2, medals: { gold: 16, silver: 24, bronze: 35 }, totalStars: 3 },
  track_48_refraction: { minTimeSec: 2.3, medals: { gold: 18, silver: 27, bronze: 40 }, totalStars: 3 },
  track_49_bobsleigh: { minTimeSec: 3.0, medals: { gold: 20, silver: 30, bronze: 44 }, totalStars: 3 },
  track_50_backdraft: { minTimeSec: 2.2, medals: { gold: 18, silver: 27, bronze: 40 }, totalStars: 3 },
  track_51_paperfan: { minTimeSec: 2.3, medals: { gold: 19, silver: 28, bronze: 42 }, totalStars: 3 },
  track_52_undertow: { minTimeSec: 3.0, medals: { gold: 22, silver: 33, bronze: 48 }, totalStars: 3 },
  track_53_sundial: { minTimeSec: 2.3, medals: { gold: 18, silver: 27, bronze: 40 }, totalStars: 3 },
  track_54_bamboo_vault: { minTimeSec: 2.7, medals: { gold: 21, silver: 31, bronze: 46 }, totalStars: 3 },
  track_55_flyover: { minTimeSec: 3.2, medals: { gold: 20, silver: 30, bronze: 44 }, totalStars: 3 },
  track_56_blowhole: { minTimeSec: 3.2, medals: { gold: 20, silver: 30, bronze: 44 }, totalStars: 3 },
  track_57_oxbow: { minTimeSec: 3.6, medals: { gold: 22, silver: 33, bronze: 48 }, totalStars: 3 },
  track_58_chime: { minTimeSec: 3.8, medals: { gold: 22, silver: 33, bronze: 48 }, totalStars: 3 },

  // Advanced
  track_59_hourglass: { minTimeSec: 4.4, medals: { gold: 26, silver: 38, bronze: 57 }, totalStars: 3 },
  track_60_crevasse: { minTimeSec: 4.6, medals: { gold: 28, silver: 41, bronze: 62 }, totalStars: 3 },
  track_61_forge: { minTimeSec: 2.8, medals: { gold: 34, silver: 50, bronze: 75 }, totalStars: 3 },
  track_62_lanterns: { minTimeSec: 4.3, medals: { gold: 26, silver: 38, bronze: 57 }, totalStars: 3 },
  track_63_siphon: { minTimeSec: 5.2, medals: { gold: 29, silver: 43, bronze: 64 }, totalStars: 3 },
  track_64_scarab: { minTimeSec: 2.9, medals: { gold: 25, silver: 37, bronze: 55 }, totalStars: 3 },
  track_65_pinball: { minTimeSec: 5.1, medals: { gold: 31, silver: 46, bronze: 68 }, totalStars: 3 },
  track_66_manta: { minTimeSec: 3.5, medals: { gold: 28, silver: 41, bronze: 62 }, totalStars: 3 },
  track_67_canopy: { minTimeSec: 4.5, medals: { gold: 27, silver: 40, bronze: 59 }, totalStars: 3 },
  track_68_bamboo_lock: { minTimeSec: 3.0, medals: { gold: 28, silver: 41, bronze: 62 }, totalStars: 3 },
  track_69_kaleidoscope: { minTimeSec: 4.1, medals: { gold: 26, silver: 38, bronze: 57 }, totalStars: 3 },
  track_70_switchyard: { minTimeSec: 2.9, medals: { gold: 31, silver: 46, bronze: 68 }, totalStars: 3 },
  track_71_maelstrom: { minTimeSec: 4.5, medals: { gold: 30, silver: 44, bronze: 66 }, totalStars: 3 },
  track_72_redline: { minTimeSec: 5.9, medals: { gold: 34, silver: 50, bronze: 75 }, totalStars: 3 },

  // Inferno
  track_73_needles: { minTimeSec: 5.7, medals: { gold: 34, silver: 50, bronze: 75 }, totalStars: 3 },
  track_74_furnace: { minTimeSec: 3.1, medals: { gold: 41, silver: 61, bronze: 90 }, totalStars: 3 },
  track_75_avalanche: { minTimeSec: 7.1, medals: { gold: 43, silver: 64, bronze: 95 }, totalStars: 3 },
  track_76_ladder: { minTimeSec: 7.2, medals: { gold: 45, silver: 67, bronze: 99 }, totalStars: 3 },
  track_77_jaws: { minTimeSec: 6.8, medals: { gold: 42, silver: 62, bronze: 92 }, totalStars: 3 },
  track_78_catacomb: { minTimeSec: 3.1, medals: { gold: 40, silver: 59, bronze: 88 }, totalStars: 3 },
  track_79_waterfall: { minTimeSec: 6.8, medals: { gold: 43, silver: 64, bronze: 95 }, totalStars: 3 },
  track_80_caustic: { minTimeSec: 7.5, medals: { gold: 43, silver: 64, bronze: 95 }, totalStars: 3 },
  track_81_overload: { minTimeSec: 3.2, medals: { gold: 44, silver: 65, bronze: 97 }, totalStars: 3 },
  track_82_eclipse: { minTimeSec: 4.2, medals: { gold: 36, silver: 53, bronze: 79 }, totalStars: 3 },
  track_83_serac: { minTimeSec: 7.3, medals: { gold: 45, silver: 67, bronze: 99 }, totalStars: 3 },
  track_84_origami: { minTimeSec: 6.1, medals: { gold: 40, silver: 59, bronze: 88 }, totalStars: 3 },
  track_85_caldera: { minTimeSec: 3.2, medals: { gold: 53, silver: 78, bronze: 117 }, totalStars: 3 },
  track_86_midnight: { minTimeSec: 8.8, medals: { gold: 52, silver: 77, bronze: 114 }, totalStars: 3 },
} satisfies Record<string, OfficialCourseRule>;

export type SwitchbackId = keyof typeof SWITCHBACK_RULES;
