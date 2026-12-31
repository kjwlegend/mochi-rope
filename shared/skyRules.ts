import type { OfficialCourseRule } from './courseRules.ts';
import { EXPEDITION_RULES } from './expeditionRules.ts';

// Shared by the browser, room picker and authoritative medal calculation.
export const SKY_RULES = {
  // Intermediate
  track_87_leapfrog: { minTimeSec: 1.8, medals: { gold: 17, silver: 25, bronze: 36 }, totalStars: 3 },
  track_88_last_train: { minTimeSec: 2, medals: { gold: 18, silver: 26, bronze: 38 }, totalStars: 3 },
  track_89_breeze: { minTimeSec: 1.6, medals: { gold: 29, silver: 42, bronze: 61 }, totalStars: 3 },
  track_90_curling: { minTimeSec: 2, medals: { gold: 18, silver: 26, bronze: 38 }, totalStars: 3 },
  track_91_whalefall: { minTimeSec: 1.7, medals: { gold: 17, silver: 25, bronze: 36 }, totalStars: 3 },
  track_92_flower_clock: { minTimeSec: 1.5, medals: { gold: 18, silver: 26, bronze: 38 }, totalStars: 3 },
  track_93_crescent: { minTimeSec: 2.4, medals: { gold: 19, silver: 28, bronze: 40 }, totalStars: 3 },
  track_94_prism: { minTimeSec: 1.9, medals: { gold: 21, silver: 30, bronze: 44 }, totalStars: 3 },
  track_95_bellows: { minTimeSec: 2.2, medals: { gold: 22, silver: 32, bronze: 46 }, totalStars: 3 },
  track_96_stardust: { minTimeSec: 2.4, medals: { gold: 22, silver: 32, bronze: 46 }, totalStars: 3 },
  track_97_treehouse: { minTimeSec: 2.3, medals: { gold: 25, silver: 36, bronze: 53 }, totalStars: 3 },
  track_98_shutters: { minTimeSec: 2.1, medals: { gold: 19, silver: 28, bronze: 40 }, totalStars: 3 },
  // Advanced
  track_99_avalanche: { minTimeSec: 2.7, medals: { gold: 28, silver: 41, bronze: 59 }, totalStars: 3 },
  track_100_century: { minTimeSec: 3.1, medals: { gold: 24, silver: 35, bronze: 50 }, totalStars: 3 },
  track_101_reflections: { minTimeSec: 1.9, medals: { gold: 25, silver: 36, bronze: 53 }, totalStars: 3 },
  track_102_blowpipe: { minTimeSec: 2.7, medals: { gold: 26, silver: 38, bronze: 55 }, totalStars: 3 },
  track_103_inversion: { minTimeSec: 2.7, medals: { gold: 27, silver: 39, bronze: 57 }, totalStars: 3 },
  track_104_pistons: { minTimeSec: 2.4, medals: { gold: 31, silver: 45, bronze: 65 }, totalStars: 3 },
  track_105_kite: { minTimeSec: 2.4, medals: { gold: 31, silver: 45, bronze: 65 }, totalStars: 3 },
  track_106_binary: { minTimeSec: 2.2, medals: { gold: 25, silver: 36, bronze: 53 }, totalStars: 3 },
  track_107_swings: { minTimeSec: 2.8, medals: { gold: 29, silver: 42, bronze: 61 }, totalStars: 3 },
  track_108_dragonfly: { minTimeSec: 1.9, medals: { gold: 33, silver: 48, bronze: 69 }, totalStars: 3 },
  track_109_iceberg: { minTimeSec: 2.7, medals: { gold: 23, silver: 33, bronze: 48 }, totalStars: 3 },
  track_110_interchange: { minTimeSec: 0.6, medals: { gold: 36, silver: 52, bronze: 76 }, totalStars: 3 },
  track_111_keyboard: { minTimeSec: 2.8, medals: { gold: 28, silver: 41, bronze: 59 }, totalStars: 3 },
  track_112_archipelago: { minTimeSec: 3, medals: { gold: 26, silver: 38, bronze: 55 }, totalStars: 3 },
  // Inferno
  track_113_sickle: { minTimeSec: 3.4, medals: { gold: 30, silver: 44, bronze: 63 }, totalStars: 3 },
  track_114_flywheel: { minTimeSec: 3.2, medals: { gold: 32, silver: 46, bronze: 67 }, totalStars: 3 },
  track_115_lens: { minTimeSec: 3.5, medals: { gold: 36, silver: 52, bronze: 76 }, totalStars: 3 },
  track_116_parade: { minTimeSec: 3.3, medals: { gold: 37, silver: 54, bronze: 78 }, totalStars: 3 },
  track_117_bungee: { minTimeSec: 4.4, medals: { gold: 32, silver: 46, bronze: 67 }, totalStars: 3 },
  track_118_drift: { minTimeSec: 3, medals: { gold: 26, silver: 38, bronze: 55 }, totalStars: 3 },
  track_119_goban: { minTimeSec: 2.1, medals: { gold: 32, silver: 46, bronze: 67 }, totalStars: 3 },
  track_120_pinball: { minTimeSec: 2.2, medals: { gold: 52, silver: 75, bronze: 109 }, totalStars: 3 },
  track_121_hexagram: { minTimeSec: 2.5, medals: { gold: 36, silver: 52, bronze: 76 }, totalStars: 3 },
  track_122_jellyfish: { minTimeSec: 3.1, medals: { gold: 43, silver: 62, bronze: 90 }, totalStars: 3 },
  track_123_belfry: { minTimeSec: 2, medals: { gold: 41, silver: 59, bronze: 86 }, totalStars: 3 },
  track_124_scissors: { minTimeSec: 6.4, medals: { gold: 43, silver: 62, bronze: 90 }, totalStars: 3 },
  track_125_ignition: { minTimeSec: 2.2, medals: { gold: 38, silver: 55, bronze: 80 }, totalStars: 3 },
  track_126_gravity: { minTimeSec: 6.5, medals: { gold: 39, silver: 57, bronze: 82 }, totalStars: 3 },
  ...EXPEDITION_RULES,
} satisfies Record<string, OfficialCourseRule>;

export type SkyId = keyof typeof SKY_RULES;
