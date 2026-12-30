/**
 * Shared authoritative course rules (medal thresholds & server-side anti-cheat floors)
 * used by both the frontend catalog and the Node leaderboard/room server.
 */

import { SKY_RULES } from './skyRules.ts';
import { SWITCHBACK_RULES } from './switchbackRules.ts';

export interface OfficialCourseRule {
  minTimeSec: number;
  medals: { gold: number; silver: number; bronze: number };
  totalStars: number;
}

export const OFFICIAL_COURSE_RULES: Record<string, OfficialCourseRule> = {
  // Tier 1 · 简单 (Simple)
  track_01_valley: { minTimeSec: 4.0, medals: { gold: 13, silver: 20, bronze: 32 }, totalStars: 3 },
  track_s02_meadow_hops: { minTimeSec: 4.0, medals: { gold: 13, silver: 20, bronze: 32 }, totalStars: 3 },
  track_s03_crystal_glide: { minTimeSec: 4.2, medals: { gold: 14, silver: 21, bronze: 33 }, totalStars: 3 },
  track_s04_snow_bridges: { minTimeSec: 4.2, medals: { gold: 14, silver: 22, bronze: 34 }, totalStars: 3 },
  track_s05_sakura_breeze: { minTimeSec: 4.5, medals: { gold: 15, silver: 22, bronze: 35 }, totalStars: 3 },
  track_s06_ember_gate: { minTimeSec: 4.5, medals: { gold: 15, silver: 23, bronze: 36 }, totalStars: 3 },
  track_s07_amber_dunes: { minTimeSec: 4.2, medals: { gold: 14, silver: 21, bronze: 34 }, totalStars: 3 },
  track_s08_bamboo_mist: { minTimeSec: 4.2, medals: { gold: 14, silver: 22, bronze: 35 }, totalStars: 3 },
  track_s09_neon_alley: { minTimeSec: 4.5, medals: { gold: 15, silver: 22, bronze: 35 }, totalStars: 3 },

  // Tier 2 · 容易 (Easy)
  track_02_serpent: { minTimeSec: 5.0, medals: { gold: 16, silver: 24, bronze: 38 }, totalStars: 3 },
  track_e02_twin_falls: { minTimeSec: 5.0, medals: { gold: 16, silver: 24, bronze: 38 }, totalStars: 3 },
  track_e03_ice_steps: { minTimeSec: 5.2, medals: { gold: 17, silver: 25, bronze: 39 }, totalStars: 3 },
  track_e04_sakura_pillars: { minTimeSec: 5.2, medals: { gold: 17, silver: 26, bronze: 40 }, totalStars: 3 },
  track_e05_lava_vault: { minTimeSec: 5.4, medals: { gold: 18, silver: 27, bronze: 42 }, totalStars: 3 },
  track_e06_astral_arc: { minTimeSec: 5.5, medals: { gold: 18, silver: 27, bronze: 42 }, totalStars: 3 },
  track_e10_coral_lagoon: { minTimeSec: 5.2, medals: { gold: 17, silver: 26, bronze: 40 }, totalStars: 3 },

  // Tier 3 · 中级 (Medium)
  track_03_shaft: { minTimeSec: 5.5, medals: { gold: 18, silver: 28, bronze: 44 }, totalStars: 3 },
  track_04_blast: { minTimeSec: 5.0, medals: { gold: 17, silver: 26, bronze: 40 }, totalStars: 3 },
  track_m03_emerald_uturn: { minTimeSec: 6.0, medals: { gold: 20, silver: 30, bronze: 46 }, totalStars: 3 },
  track_m04_crystal_teeth: { minTimeSec: 5.8, medals: { gold: 19, silver: 29, bronze: 45 }, totalStars: 3 },
  track_m05_sakura_tower: { minTimeSec: 6.0, medals: { gold: 20, silver: 30, bronze: 46 }, totalStars: 3 },
  track_m06_void_rift: { minTimeSec: 6.2, medals: { gold: 21, silver: 31, bronze: 48 }, totalStars: 3 },

  // Tier 4 · 高级 (Advanced)
  track_05_grand: { minTimeSec: 8.0, medals: { gold: 24, silver: 35, bronze: 52 }, totalStars: 3 },
  track_a02_glacier_pendulum: { minTimeSec: 7.2, medals: { gold: 23, silver: 34, bronze: 50 }, totalStars: 3 },
  track_a03_crystal_spiral: { minTimeSec: 7.8, medals: { gold: 25, silver: 36, bronze: 54 }, totalStars: 3 },
  track_a04_emerald_express: { minTimeSec: 7.0, medals: { gold: 22, silver: 33, bronze: 49 }, totalStars: 3 },
  track_a05_volcano_citadel: { minTimeSec: 7.5, medals: { gold: 24, silver: 35, bronze: 52 }, totalStars: 3 },
  track_a06_abyss_stepping: { minTimeSec: 7.8, medals: { gold: 25, silver: 37, bronze: 55 }, totalStars: 3 },

  // Tier 4 · 高级 (Hard — demoted former Hell)
  track_06_abyss: { minTimeSec: 10.0, medals: { gold: 32, silver: 46, bronze: 68 }, totalStars: 3 },
  track_h02_glacier_spire: { minTimeSec: 9.0, medals: { gold: 29, silver: 42, bronze: 62 }, totalStars: 3 },
  track_h03_magma_gauntlet: { minTimeSec: 9.2, medals: { gold: 30, silver: 44, bronze: 64 }, totalStars: 3 },
  track_h04_crystal_needle: { minTimeSec: 8.8, medals: { gold: 28, silver: 41, bronze: 60 }, totalStars: 3 },
  track_h05_sakura_labyrinth: { minTimeSec: 9.5, medals: { gold: 31, silver: 45, bronze: 66 }, totalStars: 3 },
  track_h06_void_omega: { minTimeSec: 10.5, medals: { gold: 35, silver: 50, bronze: 74 }, totalStars: 3 },
  track_h07_bamboo_cliff: { minTimeSec: 9.0, medals: { gold: 29, silver: 42, bronze: 62 }, totalStars: 3 },
  track_h08_atlantis_abyss: { minTimeSec: 9.2, medals: { gold: 30, silver: 43, bronze: 64 }, totalStars: 3 },
  track_h09_sun_pyramid: { minTimeSec: 9.5, medals: { gold: 31, silver: 45, bronze: 66 }, totalStars: 3 },

  // Tier 5 · 地狱 (True Hell — 38..46)
  track_x01_thornfang: { minTimeSec: 11.5, medals: { gold: 36, silver: 52, bronze: 76 }, totalStars: 3 },
  track_x02_ninefold_frost: { minTimeSec: 12.0, medals: { gold: 38, silver: 54, bronze: 78 }, totalStars: 3 },
  track_x03_prism_labyrinth: { minTimeSec: 12.5, medals: { gold: 40, silver: 56, bronze: 82 }, totalStars: 3 },
  track_x04_crucible_cinders: { minTimeSec: 12.0, medals: { gold: 39, silver: 56, bronze: 82 }, totalStars: 3 },
  track_x05_nether_sakura: { minTimeSec: 13.0, medals: { gold: 42, silver: 60, bronze: 88 }, totalStars: 3 },
  track_x06_void_pantheon: { minTimeSec: 14.0, medals: { gold: 46, silver: 66, bronze: 96 }, totalStars: 3 },
  track_x07_sandstorm_tomb: { minTimeSec: 12.5, medals: { gold: 40, silver: 57, bronze: 84 }, totalStars: 3 },
  track_x08_neon_matrix: { minTimeSec: 13.0, medals: { gold: 42, silver: 60, bronze: 88 }, totalStars: 3 },
  track_x09_abyssal_reef: { minTimeSec: 12.8, medals: { gold: 41, silver: 58, bronze: 86 }, totalStars: 3 },

  ...SWITCHBACK_RULES,
  ...SKY_RULES,

  // Training Sandbox
  sandbox: { minTimeSec: 3.5, medals: { gold: 24, silver: 36, bronze: 54 }, totalStars: 3 },
};
