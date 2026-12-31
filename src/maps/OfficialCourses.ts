import { PixelTerrain, TerrainMat } from '../engine/physics/PixelTerrain';
import { BiomeId } from './BiomeTheme';
import { buildCavernShell } from './CourseBuilderUtils';
import { CourseData, buildSandboxCourse } from './SandboxMap';
import { skyMeta } from './skyways/build';
import { EXPEDITION_TIERS, SKY_ROUTES } from './skyways/routes';
import { courseMeta } from './switchbacks/layout';
import { SWITCHBACK_ROUTES } from './switchbacks/routes';
import {
  buildTrackS02MeadowHops,
  buildTrackS03CrystalGlide,
  buildTrackS04SnowBridges,
  buildTrackS05SakuraBreeze,
  buildTrackS06EmberGate,
} from './tiers/SimpleCourses';
import {
  buildTrackE02TwinFalls,
  buildTrackE03IceSteps,
  buildTrackE04SakuraPillars,
  buildTrackE05LavaVault,
  buildTrackE06AstralArc,
} from './tiers/EasyCourses';
import {
  buildTrackM03EmeraldUturn,
  buildTrackM04CrystalTeeth,
  buildTrackM05SakuraTower,
  buildTrackM06VoidRift,
} from './tiers/MediumCourses';
import {
  buildTrackA02GlacierPendulum,
  buildTrackA03CrystalSpiral,
  buildTrackA04EmeraldExpress,
  buildTrackA05VolcanoCitadel,
  buildTrackA06AbyssStepping,
} from './tiers/AdvancedCourses';
import {
  buildTrackH02GlacierSpire,
  buildTrackH03MagmaGauntlet,
  buildTrackH04CrystalNeedle,
  buildTrackH05SakuraLabyrinth,
  buildTrackH06VoidOmega,
} from './tiers/HellCourses';
import {
  buildTrackX01ThornfangLabyrinth,
  buildTrackX02NinefoldFrost,
  buildTrackX03PrismLabyrinth,
  buildTrackX04CrucibleCinders,
  buildTrackX05NetherSakura,
  buildTrackX06VoidPantheon,
} from './tiers/TrueHellCourses';
import {
  buildTrackE10CoralLagoon,
  buildTrackS07AmberDunes,
  buildTrackS08BambooMist,
  buildTrackS09NeonAlley,
} from './tiers/NewBiomeEasyCourses';
import {
  buildTrackH07BambooCliff,
  buildTrackH08AtlantisAbyss,
  buildTrackH09SunPyramid,
  buildTrackX07SandstormTomb,
  buildTrackX08NeonMatrix,
  buildTrackX09AbyssalReef,
} from './tiers/NewBiomeHardCourses';

export type OfficialDifficultyTier = '简单' | '容易' | '中级' | '高级' | '地狱';
export type DifficultyTag = '训练' | OfficialDifficultyTier | '自定义';

export const OFFICIAL_DIFFICULTY_TIERS: readonly OfficialDifficultyTier[] = [
  '简单',
  '容易',
  '中级',
  '高级',
  '地狱',
] as const;

export interface CourseMeta {
  id: string;
  order: number;
  code: string;
  name: string;
  biome: BiomeId;
  difficulty: DifficultyTag;
  description: string;
  allowGrenades: boolean;
  medals: { gold: number; silver: number; bronze: number };
  skyPreview?: { field: NonNullable<CourseData['sky']>; width: number; height: number };
  build: (headless?: boolean) => CourseData;
}

/**
 * 01 · 绿野拱廊 (Green Valley) — Biome: emerald (翠绿溪谷)
 */
export function buildTrack01GreenValley(headless = false): CourseData {
  const W = 2600;
  const H = 1150;
  const WATER = 1070;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 90, 55);
  // Solid upper cavern rock mass cleanly above the sculpted arch ceiling (zero trapped air pockets!)
  t.fillRect(55, 85, W - 110, 345, TerrainMat.Dirt);
  t.fillRect(55, 430, W - 110, 640, TerrainMat.Air);

  // Sculpted natural undulating ceiling arches seamlessly fused into upper rock mass
  t.fillCapsule(60, 445, 340, 412, 38, TerrainMat.Dirt);
  t.fillCapsule(340, 412, 620, 428, 38, TerrainMat.Dirt);
  t.fillCapsule(620, 428, 920, 458, 42, TerrainMat.Dirt);
  t.fillCapsule(920, 458, 1280, 418, 42, TerrainMat.Dirt);
  t.fillCapsule(1280, 418, 1620, 460, 42, TerrainMat.Dirt);
  t.fillCapsule(1620, 460, 2000, 422, 42, TerrainMat.Dirt);
  t.fillCapsule(2000, 422, 2545, 452, 42, TerrainMat.Dirt);
  // Extra upper backing right behind the deeper arch dips so zero pinholes can ever form
  t.fillRect(55, 395, W - 110, 42, TerrainMat.Dirt);

  // Sculpted organic Start crag cliff (flat walkable grass top y=685 + tapered natural rock underside!)
  t.fillRect(55, 685, 215, 118, TerrainMat.Dirt);
  t.fillCircle(268, 745, 58, TerrainMat.Dirt);
  t.fillCapsule(60, 815, 235, 800, 56, TerrainMat.Dirt);
  t.fillCapsule(65, 855, 185, 865, 42, TerrainMat.Dirt);
  t.fillCircle(120, 902, 34, TerrainMat.Dirt);
  t.fillCapsule(490, 795, 650, 775, 42, TerrainMat.Dirt);

  // Sculpted floating crag CP 1 (flat top y=735 + natural tapering crag keel!)
  t.fillRect(880, 735, 195, 82, TerrainMat.Dirt);
  t.fillCircle(885, 785, 46, TerrainMat.Dirt);
  t.fillCircle(1070, 785, 46, TerrainMat.Dirt);
  t.fillCapsule(915, 825, 1035, 822, 46, TerrainMat.Dirt);
  t.fillCircle(972, 866, 36, TerrainMat.Dirt);
  t.fillCircle(980, 898, 22, TerrainMat.Dirt);

  t.fillCircle(1380, 655, 48, TerrainMat.Dirt);
  t.fillCircle(1372, 694, 24, TerrainMat.Dirt);

  // Sculpted floating crag CP 2 (flat top y=725 + natural tapering crag keel!)
  t.fillRect(1660, 725, 195, 86, TerrainMat.Dirt);
  t.fillCircle(1665, 775, 46, TerrainMat.Dirt);
  t.fillCircle(1850, 775, 46, TerrainMat.Dirt);
  t.fillCapsule(1698, 820, 1815, 816, 46, TerrainMat.Dirt);
  t.fillCircle(1755, 864, 36, TerrainMat.Dirt);
  t.fillCircle(1748, 896, 22, TerrainMat.Dirt);

  t.fillCapsule(2075, 815, 2205, 780, 42, TerrainMat.Dirt);

  // Sculpted Finish Cliff Island (flat top y=685 + rich tapered stone underside!)
  t.fillRect(2315, 685, 230, 125, TerrainMat.Dirt);
  t.fillCircle(2320, 740, 54, TerrainMat.Dirt);
  t.fillCapsule(2355, 822, 2525, 835, 56, TerrainMat.Dirt);
  t.fillCircle(2445, 882, 42, TerrainMat.Dirt);

  t.bakeVisuals('emerald');

  return {
    id: 'track_01_valley',
    name: '01 · 绿野拱廊',
    description: '翠绿溪谷穹顶洞窟：宽阔连贯的阳光青草拱廊，最适合熟悉连发摆荡与收绳甩鞭',
    biome: 'emerald',
    medals: { gold: 13, silver: 20, bronze: 32 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 670 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 溪谷石台', pos: { x: 975, y: 720 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 悬岩出口', pos: { x: 1755, y: 710 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2430, y: 670 },
    finishRadius: 46,
    signs: [
      { x: 420, y: 605, title: '绿野拱廊 · 入门冲刺', hint: '原地 Space 挂顶 · 最低点按 ↑ 收绳甩飞！' },
      { x: 1380, y: 550, title: '悬岩绕飞', hint: '下方直穿求稳，或甩绳绕顶高速飞跃' },
    ],
    waterfalls: [
      { x: 760, topY: 448, width: 36 },
      { x: 1540, topY: 462, width: 42 },
      { x: 2145, topY: 446, width: 34 },
    ],
    lanterns: [
      { x: 95, y: 684, hanging: false },
      { x: 920, y: 734, hanging: false },
      { x: 1380, y: 446, hanging: true, chainLen: 30 },
      { x: 1700, y: 724, hanging: false },
      { x: 2365, y: 684, hanging: false },
    ],
    beams: [],
    arrows: [
      { x: 235, y: 685, angleDeg: -22 },
      { x: 1035, y: 735, angleDeg: -14 },
      { x: 1815, y: 725, angleDeg: -18 },
    ],
    stars: [
      { id: 1, x: 575, y: 545 },
      { id: 2, x: 1380, y: 555 },
      { id: 3, x: 2145, y: 540 },
    ],
    pads: [
      { x: 570, y: 744, nx: 0.25, ny: -0.97, power: 540 },
      { x: 2140, y: 755, nx: 0.32, ny: -0.95, power: 560 },
    ],
    rings: [
      { x: 745, y: 615, dx: 0.96, dy: -0.28, boost: 250 },
      { x: 1965, y: 590, dx: 0.94, dy: -0.34, boost: 260 },
    ],
  };
}

/**
 * 02 · 晶窟蛇道 (Crystal Serpent) — Biome: crystal (幽光晶窟)
 */
export function buildTrack02SerpentCave(headless = false): CourseData {
  const W = 2950;
  const H = 1260;
  const WATER = 1180;
  const t = new PixelTerrain(W, H, WATER, headless);

  t.fillRect(0, 0, W, H - 90, TerrainMat.Dirt);
  t.fillRect(620, 920, 420, 340, TerrainMat.Air);
  t.fillRect(1840, 880, 460, 380, TerrainMat.Air);

  const spine: Array<[number, number, number]> = [
    [175, 510, 122],
    [340, 500, 108],
    [540, 425, 102],
    [760, 470, 104],
    [940, 625, 108],
    [1140, 690, 110],
    [1360, 640, 100],
    [1570, 500, 100],
    [1780, 565, 104],
    [1980, 695, 114],
    [2200, 645, 112],
    [2420, 490, 102],
    [2640, 575, 112],
    [2775, 620, 126],
  ];

  for (let i = 0; i < spine.length - 1; i++) {
    const [x0, y0, r0] = spine[i];
    const [x1, y1, r1] = spine[i + 1];
    t.fillCapsule(x0, y0, x1, y1, (r0 + r1) * 0.5, TerrainMat.Air);
  }
  for (const [x, y, r] of spine) {
    t.fillCircle(x, y, r, TerrainMat.Air);
  }

  t.fillRect(65, 595, 200, 120, TerrainMat.Dirt);
  t.fillRect(615, 340, 88, 74, TerrainMat.Dirt);
  t.fillRect(1065, 765, 160, 130, TerrainMat.Dirt);
  t.fillRect(1500, 385, 92, 70, TerrainMat.Dirt);
  t.fillCircle(2015, 610, 42, TerrainMat.Dirt);
  t.fillRect(2125, 725, 155, 120, TerrainMat.Dirt);
  t.fillRect(2675, 695, 220, 160, TerrainMat.Dirt);

  t.fillRect(75, 455, 185, 138, TerrainMat.Air);
  t.fillRect(1070, 645, 150, 118, TerrainMat.Air);
  t.fillRect(2130, 595, 145, 128, TerrainMat.Air);
  t.fillRect(2680, 550, 210, 143, TerrainMat.Air);

  t.fillRect(1885, 750, 230, 430, TerrainMat.Air);
  t.fillRect(735, 665, 225, 515, TerrainMat.Air);

  t.bakeVisuals('crystal');

  return {
    id: 'track_02_serpent',
    name: '07 · 晶窟蛇道',
    description: '幽光晶窟 S 型窄道：荧光青苔、发光晶簇与暗河裂谷，考验贴顶滑行与像素绕角',
    biome: 'crystal',
    medals: { gold: 16, silver: 24, bronze: 38 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 155, y: 580 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 晶苔深弯', pos: { x: 1145, y: 750 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 紫晶裂谷', pos: { x: 2200, y: 710 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2790, y: 680 },
    finishRadius: 46,
    signs: [
      { x: 430, y: 475, title: '幽光晶窟 · S 型蛇道', hint: '借挂绳弹墙保持惯性，丝滑绕过上方晶角！' },
      { x: 1995, y: 500, title: '暗河悬柱', hint: '绕过悬浮晶柱飞跃荧光暗河' },
    ],
    waterfalls: [
      { x: 845, topY: 432, width: 34 },
      { x: 2015, topY: 642, width: 40 },
    ],
    lanterns: [
      { x: 96, y: 594, hanging: false },
      { x: 540, y: 325, hanging: true, chainLen: 26 },
      { x: 1090, y: 764, hanging: false },
      { x: 1570, y: 400, hanging: true, chainLen: 24 },
      { x: 2152, y: 724, hanging: false },
      { x: 2715, y: 694, hanging: false },
    ],
    beams: [
      { x: 350, topY: 385, bottomY: 625, width: 20 },
      { x: 1365, topY: 525, bottomY: 755, width: 20 },
      { x: 2435, topY: 385, bottomY: 625, width: 20 },
    ],
    arrows: [
      { x: 235, y: 595, angleDeg: -16 },
      { x: 1198, y: 765, angleDeg: -24 },
      { x: 2255, y: 725, angleDeg: -28 },
    ],
    stars: [
      { id: 1, x: 540, y: 405 },
      { id: 2, x: 1620, y: 500 },
      { id: 3, x: 2420, y: 465 },
    ],
    pads: [
      { x: 1360, y: 726, nx: 0.55, ny: -0.84, power: 540 },
    ],
    rings: [
      { x: 845, y: 550, dx: 0.78, dy: 0.62, boost: 230 },
      { x: 2015, y: 725, dx: 0.92, dy: -0.38, boost: 260 },
    ],
  };
}

/**
 * 03 · 霜峰竖井 (Glacier Shaft) — Biome: glacier (冰川雪窟)
 */
export function buildTrack03SkyShaft(headless = false): CourseData {
  const W = 2250;
  const H = 1620;
  const WATER = 1535;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 95, 55);
  t.fillRect(55, 95, W - 110, 1280, TerrainMat.Dirt);

  t.fillRect(65, 1145, 290, 195, TerrainMat.Air);
  t.fillRect(55, 1340, 250, 140, TerrainMat.Dirt);
  t.fillRect(305, 1340, 270, 280, TerrainMat.Air);

  // Vertical Shaft 1
  t.fillRect(310, 250, 285, 1140, TerrainMat.Air);
  t.fillCircle(310, 1020, 24, TerrainMat.Dirt);
  t.fillCircle(595, 860, 24, TerrainMat.Dirt);
  t.fillCircle(310, 680, 24, TerrainMat.Dirt);
  t.fillCircle(595, 510, 24, TerrainMat.Dirt);
  t.fillRect(286, 300, 24, 180, TerrainMat.Steel);

  // High Glacier Bridge
  t.fillCapsule(455, 315, 720, 325, 125, TerrainMat.Air);
  t.fillCapsule(720, 325, 1380, 345, 132, TerrainMat.Air);
  t.fillRect(605, 445, 185, 65, TerrainMat.Dirt);
  t.fillRect(605, 290, 185, 152, TerrainMat.Air);

  t.fillCircle(975, 360, 42, TerrainMat.Dirt);
  t.fillRect(1145, 195, 54, 120, TerrainMat.Dirt);

  // Swooping Chute down to Shaft 2
  t.fillCapsule(1365, 365, 1480, 1060, 118, TerrainMat.Air);
  t.fillRect(1375, 1140, 470, 480, TerrainMat.Air);

  t.fillRect(1285, 1140, 175, 75, TerrainMat.Dirt);
  t.fillRect(1285, 975, 175, 163, TerrainMat.Air);

  // Vertical Shaft 2
  t.fillRect(1525, 235, 290, 960, TerrainMat.Air);
  t.fillCapsule(1440, 1050, 1660, 1040, 110, TerrainMat.Air);
  t.fillRect(1505, 780, 22, 130, TerrainMat.Steel);
  t.fillRect(1812, 560, 22, 130, TerrainMat.Steel);
  t.fillRect(1505, 360, 22, 130, TerrainMat.Steel);

  // Summit Finish Hall
  t.fillCapsule(1685, 290, 2060, 310, 125, TerrainMat.Air);
  t.fillRect(1855, 410, 335, 180, TerrainMat.Dirt);
  t.fillRect(1860, 225, 325, 183, TerrainMat.Air);

  t.bakeVisuals('glacier');

  return {
    id: 'track_03_shaft',
    name: '13 · 霜峰竖井',
    description: '冰川雪窟双竖井：极光光束、飘雪与倒挂冰凌，左右 45° 交替连攀冰壁冲向雪峰',
    biome: 'glacier',
    medals: { gold: 18, silver: 28, bronze: 44 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 112, y: 1325 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 霜壁井巅', pos: { x: 695, y: 430 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 冰渊井底', pos: { x: 1375, y: 1125 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2050, y: 395 },
    finishRadius: 48,
    signs: [
      { x: 455, y: 1120, title: '霜峰一号井', hint: '←+Space / →+Space 交替 45° 接绳并利用蹬墙弹升！' },
      { x: 1015, y: 245, title: '极光冰桥', hint: '绕过悬浮冰岩，右侧俯冲进入二号井' },
      { x: 1670, y: 740, title: '二号钢壁冰井', hint: '钢板弹力干脆利落，冲上雪巅终点！' },
    ],
    waterfalls: [
      { x: 452, topY: 242, width: 42 },
      { x: 1670, topY: 228, width: 44 },
    ],
    lanterns: [
      { x: 105, y: 1339, hanging: false },
      { x: 452, y: 252, hanging: true, chainLen: 36 },
      { x: 642, y: 444, hanging: false },
      { x: 1320, y: 1139, hanging: false },
      { x: 1670, y: 242, hanging: true, chainLen: 34 },
      { x: 1925, y: 409, hanging: false },
      { x: 2135, y: 409, hanging: false },
    ],
    beams: [
      { x: 358, topY: 255, bottomY: 1380, width: 18 },
      { x: 548, topY: 255, bottomY: 1380, width: 18 },
      { x: 1575, topY: 245, bottomY: 1200, width: 18 },
      { x: 1765, topY: 245, bottomY: 1200, width: 18 },
    ],
    arrows: [
      { x: 265, y: 1340, angleDeg: -52 },
      { x: 750, y: 445, angleDeg: 0 },
      { x: 1425, y: 1140, angleDeg: -48 },
    ],
    stars: [
      { id: 1, x: 452, y: 695 },
      { id: 2, x: 975, y: 270 },
      { id: 3, x: 1670, y: 550 },
    ],
    pads: [
      { x: 255, y: 1334, nx: 0.48, ny: -0.88, power: 580 },
      { x: 1435, y: 1134, nx: 0.45, ny: -0.89, power: 580 },
    ],
    rings: [
      { x: 452, y: 920, dx: 0, dy: -1, boost: 270 },
      { x: 1670, y: 840, dx: 0, dy: -1, boost: 280 },
    ],
  };
}

/**
 * 04 · 熔岩工坊 (Volcano Foundry / Blast Run) — Biome: volcano (熔岩工坊)
 */
export function buildTrack04BlastRun(headless = false): CourseData {
  const W = 3000;
  const H = 1280;
  const WATER = 1195;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 90, 55);
  t.fillRect(55, 90, W - 110, 305, TerrainMat.Dirt);
  t.fillRect(55, 395, W - 110, 800, TerrainMat.Air);

  t.fillCapsule(60, 415, 760, 395, 36, TerrainMat.Dirt);
  t.fillCapsule(760, 395, 1680, 410, 36, TerrainMat.Dirt);
  t.fillCapsule(1680, 410, 2945, 395, 36, TerrainMat.Dirt);

  t.fillRect(55, 695, 220, 185, TerrainMat.Dirt);

  // Obstacle 1
  t.fillRect(580, 720, 260, 32, TerrainMat.Steel);
  t.fillRect(700, 415, 44, 305, TerrainMat.Fragile);
  t.fillCapsule(550, 965, 880, 955, 42, TerrainMat.Dirt);

  // CP 1
  t.fillRect(1020, 725, 195, 130, TerrainMat.Dirt);

  // Obstacle 2
  t.fillRect(1460, 560, 330, 28, TerrainMat.Steel);
  t.fillRect(1460, 790, 330, 28, TerrainMat.Steel);
  t.fillRect(1560, 588, 42, 202, TerrainMat.Fragile);
  t.fillRect(1710, 588, 42, 202, TerrainMat.Fragile);
  t.fillCapsule(1360, 425, 1900, 425, 125, TerrainMat.Air);

  // CP 2
  t.fillRect(1940, 720, 190, 130, TerrainMat.Dirt);

  // Obstacle 3
  t.fillRect(2310, 745, 220, 30, TerrainMat.Steel);
  t.fillRect(2395, 410, 46, 335, TerrainMat.Fragile);
  t.fillCapsule(2280, 975, 2560, 955, 40, TerrainMat.Dirt);

  // Finish
  t.fillRect(2645, 685, 300, 195, TerrainMat.Dirt);

  t.bakeVisuals('volcano');

  return {
    id: 'track_04_blast',
    name: '14 · 熔岩工坊',
    description: '炙热熔岩工坊 + 可破坏捷径墙！越过翻涌岩浆池，按 G 绳上炸穿火药砖墙冲金牌',
    biome: 'volcano',
    medals: { gold: 17, silver: 26, bronze: 40 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 165, y: 680 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 熔炉台', pos: { x: 1115, y: 710 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 钢堡出口', pos: { x: 2035, y: 705 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2795, y: 670 },
    finishRadius: 48,
    signs: [
      { x: 520, y: 540, title: '熔岩爆破墙 ①', hint: '按 G 炸开橙色火药砖墙直穿，或从下方钢梁绕行' },
      { x: 1625, y: 475, title: '双层钢堡捷径 ②', hint: '上方纯绳翻越，或中层连炸两道砖墙极速穿透！' },
      { x: 2310, y: 530, title: '终极熔炉门 ③', hint: '炸穿最后砖墙直接冲线！' },
    ],
    waterfalls: [
      { x: 925, topY: 410, width: 34 },
      { x: 2215, topY: 412, width: 38 },
    ],
    lanterns: [
      { x: 95, y: 694, hanging: false },
      { x: 1060, y: 724, hanging: false },
      { x: 1630, y: 588, hanging: true, chainLen: 24 },
      { x: 1980, y: 719, hanging: false },
      { x: 2715, y: 684, hanging: false },
    ],
    beams: [
      { x: 1475, topY: 588, bottomY: 790, width: 18 },
      { x: 1775, topY: 588, bottomY: 790, width: 18 },
    ],
    arrows: [
      { x: 245, y: 695, angleDeg: -18 },
      { x: 1175, y: 725, angleDeg: -14 },
      { x: 2095, y: 720, angleDeg: -16 },
    ],
    stars: [
      { id: 1, x: 720, y: 840 },
      { id: 2, x: 1655, y: 690 },
      { id: 3, x: 2560, y: 540 },
    ],
    pads: [
      { x: 715, y: 912, nx: 0.35, ny: -0.94, power: 580 },
      { x: 2420, y: 918, nx: 0.42, ny: -0.91, power: 600 },
    ],
    rings: [
      { x: 1625, y: 455, dx: 0.98, dy: 0.16, boost: 260 },
      { x: 2210, y: 590, dx: 0.96, dy: -0.26, boost: 250 },
    ],
  };
}

/**
 * 05 · 绯樱古窟 (Sakura Grand RR — Upgraded Master Difficulty!) — Biome: sakura (绯樱古窟)
 */
export function buildTrack05GrandRR(headless = false): CourseData {
  const W = 3450;
  const H = 1540;
  const WATER = 1455;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 92, 55);
  t.fillRect(55, 92, W - 110, 1290, TerrainMat.Dirt);

  t.fillRect(340, 1080, 920, 460, TerrainMat.Air);
  t.fillRect(2160, 1040, 780, 500, TerrainMat.Air);

  // 1) Opening dual-pillar wrap gallery (upgraded difficulty!)
  t.fillCapsule(160, 905, 520, 865, 128, TerrainMat.Air);
  t.fillCapsule(520, 865, 920, 885, 138, TerrainMat.Air);
  t.fillRect(55, 995, 220, 220, TerrainMat.Dirt);
  t.fillRect(65, 825, 205, 168, TerrainMat.Air);

  // Twin staggered wrap pillars + sharp overhead rock tooth
  t.fillCircle(455, 895, 38, TerrainMat.Dirt);
  t.fillCircle(650, 835, 44, TerrainMat.Dirt);
  t.fillRect(765, 705, 72, 92, TerrainMat.Dirt);

  // 2) Tighter rapid low-ceiling S-tunnel (radius 88..94px -> sharper speedrun demands!)
  const tunnel: Array<[number, number, number]> = [
    [1100, 885, 98],
    [1340, 820, 90],
    [1595, 965, 90],
    [1850, 835, 92],
    [2095, 920, 106],
  ];
  for (let i = 0; i < tunnel.length - 1; i++) {
    t.fillCapsule(tunnel[i][0], tunnel[i][1], tunnel[i + 1][0], tunnel[i + 1][1], 92, TerrainMat.Air);
  }
  for (const [x, y, r] of tunnel) t.fillCircle(x, y, r, TerrainMat.Air);

  // CP 1 (more compact landing ledge!)
  t.fillRect(940, 970, 155, 140, TerrainMat.Dirt);
  t.fillRect(940, 815, 155, 153, TerrainMat.Air);

  // 3) Steel-baffled Grand Vertical Shaft climbing y=1020 -> y=250 (narrower 255px!)
  t.fillRect(2210, 235, 260, 880, TerrainMat.Air);
  t.fillCapsule(2120, 920, 2340, 920, 108, TerrainMat.Air);
  t.fillRect(2192, 720, 32, 110, TerrainMat.Steel);
  t.fillRect(2454, 515, 32, 110, TerrainMat.Steel);
  t.fillRect(2192, 330, 32, 95, TerrainMat.Steel);

  // CP 2
  t.fillRect(2025, 1020, 150, 120, TerrainMat.Dirt);
  t.fillRect(2025, 865, 150, 153, TerrainMat.Air);

  // 4) High-Speed Slingshot Plunge + Blast Wall Shortcut to Finish
  t.fillCapsule(2350, 295, 2680, 310, 122, TerrainMat.Air);
  t.fillCapsule(2680, 330, 3040, 560, 134, TerrainMat.Air);
  t.fillCapsule(3040, 560, 3260, 735, 142, TerrainMat.Air);
  t.fillRect(2840, 415, 42, 215, TerrainMat.Fragile);
  t.fillRect(2760, 630, 170, 28, TerrainMat.Steel);
  t.fillCapsule(2720, 745, 3060, 755, 112, TerrainMat.Air);

  // CP 3 summit landing
  t.fillRect(2525, 415, 155, 65, TerrainMat.Dirt);
  t.fillRect(2525, 240, 155, 173, TerrainMat.Air);

  // Finish Platform
  t.fillRect(3135, 845, 260, 230, TerrainMat.Dirt);
  t.fillRect(3135, 640, 255, 203, TerrainMat.Air);

  t.bakeVisuals('sakura');

  return {
    id: 'track_05_grand',
    name: '19 · 绯樱古窟',
    description: '黄昏樱花飘落的强化大师长图：双柱绕角、窄幅急弯隧道、交错钢壁竖井与峰顶俯冲',
    biome: 'sakura',
    medals: { gold: 24, silver: 35, bronze: 52 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 160, y: 980 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 樱廊入口', pos: { x: 1015, y: 955 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 古井之底', pos: { x: 2095, y: 1005 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 绯红峰顶', pos: { x: 2600, y: 400 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3265, y: 830 },
    finishRadius: 50,
    signs: [
      { x: 430, y: 785, title: '绯樱古窟 · 大师试炼', hint: '穿过双悬石柱，进入强化急弯隧道！' },
      { x: 1595, y: 940, title: '急弯窄洞', hint: '控制好弧度，贴顶连发不减速' },
      { x: 2340, y: 585, title: '交错钢壁井', hint: '左右借钢块弹射拉升' },
      { x: 2945, y: 390, title: '樱峰俯冲', hint: '按 G 炸砖墙直线空降，或从钢梁下甩飞冲线！' },
    ],
    waterfalls: [
      { x: 445, topY: 715, width: 38 },
      { x: 2340, topY: 228, width: 44 },
    ],
    lanterns: [
      { x: 96, y: 994, hanging: false },
      { x: 965, y: 969, hanging: false },
      { x: 1595, y: 865, hanging: true, chainLen: 22 },
      { x: 2048, y: 1019, hanging: false },
      { x: 2340, y: 240, hanging: true, chainLen: 34 },
      { x: 2552, y: 414, hanging: false },
      { x: 3180, y: 844, hanging: false },
      { x: 3345, y: 844, hanging: false },
    ],
    beams: [
      { x: 1340, topY: 725, bottomY: 925, width: 20 },
      { x: 1850, topY: 740, bottomY: 945, width: 20 },
      { x: 2255, topY: 245, bottomY: 1100, width: 18 },
      { x: 2425, topY: 245, bottomY: 1100, width: 18 },
    ],
    arrows: [
      { x: 240, y: 995, angleDeg: -22 },
      { x: 1068, y: 970, angleDeg: -12 },
      { x: 2148, y: 1020, angleDeg: -58 },
      { x: 2655, y: 415, angleDeg: 24 },
    ],
    stars: [
      { id: 1, x: 555, y: 780 },
      { id: 2, x: 1595, y: 970 },
      { id: 3, x: 3000, y: 505 },
    ],
    pads: [
      { x: 2150, y: 1014, nx: 0.45, ny: -0.89, power: 580 },
    ],
    rings: [
      { x: 2340, y: 690, dx: 0, dy: -1, boost: 280 },
      { x: 2910, y: 745, dx: 0.96, dy: -0.26, boost: 260 },
    ],
  };
}

/**
 * 06 · 炼狱之渊 (Abyssal Gauntlet) — Biome: abyss (暗夜炼狱) — TRUE HARDCORE PRO ROPE RACE!
 * 3850 x 1660 marathon engineered specifically for Worms Armageddon Rope Race veterans:
 *  1) Razor 148px undulating speed corridor with ceiling stalactite teeth
 *  2) Double 180° C-hook Wrap-Loop Maze over open abyssal plasma
 *  3) Zig-Zag Steel-Tooth Vertical Slalom Shaft (840px climb)
 *  4) Needle-Eye Steel-Jaw Dive -> Open Abyss 3-Floating-Island Slingshot Chasm!
 */
export function buildTrack06AbyssalGauntlet(headless = false): CourseData {
  const W = 3850;
  const H = 1660;
  const WATER = 1575;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 90, 55);
  t.fillRect(55, 90, W - 110, 1410, TerrainMat.Dirt);

  // Wide open abyssal drop below Section 2 (Wrap Maze), Section 3 (Zig-Zag Shaft), and Section 4 (Chasm!)
  t.fillRect(1180, 1080, 1520, 580, TerrainMat.Air);
  t.fillRect(2980, 720, 720, 940, TerrainMat.Air);

  // --- SECTION 1: Razor Wave Chute (x: 140..1120) — tight ~150px undulating speed corridor! ---
  const razor: Array<[number, number, number]> = [
    [145, 965, 92],  // Start pocket (ceiling ~y=860 -> instant 45° hook at ~260px!)
    [320, 945, 78],
    [495, 815, 76],  // Sharp rise
    [680, 975, 76],  // Deep dip
    [875, 825, 76],  // Sharp rise 2
    [1070, 915, 86], // Opening out onto CP 1
  ];
  for (let i = 0; i < razor.length - 1; i++) {
    t.fillCapsule(razor[i][0], razor[i][1], razor[i + 1][0], razor[i + 1][1], 76, TerrainMat.Air);
  }
  for (const [x, y, r] of razor) t.fillCircle(x, y, r, TerrainMat.Air);

  // Flat Start Perch (y = 1040)
  t.fillRect(55, 1040, 165, 210, TerrainMat.Dirt);
  t.fillRect(65, 890, 150, 148, TerrainMat.Air);
  // Subtle water pit right underneath the deep dip at x=680 if you drop too low!
  t.fillRect(625, 1020, 110, 560, TerrainMat.Air);

  // --- SECTION 2: Double C-Hook Wrap-Loop Maze over Open Abyss (x: 1120..2160) ---
  // Carve big cavernous vault (y: 620..1120) then drop interlocking wrap baffles!
  t.fillRect(1120, 620, 1060, 520, TerrainMat.Air);
  // Smooth curved ceiling along top of Section 2 so ceiling swings stay crisp
  for (let x = 1140; x <= 2160; x += 48) {
    t.fillCircle(x, 620 + Math.sin(x * 0.015) * 14, 28, TerrainMat.Dirt);
  }

  // Interlocking C-Hook Baffle #1 (hanging down from ceiling to y = 925 -> must dive under & wrap up!)
  t.fillRect(1425, 610, 66, 315, TerrainMat.Dirt);
  t.fillRect(1385, 875, 106, 52, TerrainMat.Dirt); // L-shaped hook corner!

  // Mid Rising Stalagmite Pillar (rising from y = 1130 up to y = 865 between baffles!)
  t.fillRect(1635, 865, 68, 300, TerrainMat.Dirt);
  t.fillCircle(1669, 868, 34, TerrainMat.Dirt);

  // Interlocking C-Hook Baffle #2 (hanging down to y = 900 with steel rim!)
  t.fillRect(1845, 610, 66, 290, TerrainMat.Dirt);
  t.fillRect(1845, 860, 112, 42, TerrainMat.Steel); // Steel hook edge for rapid wall-kick wrap!

  // Compact CP 1 Spire Perch (115px wide at x: 1090..1205, y = 970)
  t.fillRect(1090, 970, 115, 70, TerrainMat.Dirt);
  t.fillRect(1090, 835, 115, 133, TerrainMat.Air);

  // --- SECTION 3: Zig-Zag Steel-Tooth Vertical Slalom Shaft (x: 2170..2640, y: 1060 -> 215) ---
  t.fillRect(2190, 215, 295, 920, TerrainMat.Air);
  t.fillCapsule(2120, 930, 2330, 930, 105, TerrainMat.Air);

  // 4 staggered jutting steel-capped baffles creating a true Z-slalom climb!
  t.fillRect(2180, 815, 125, 36, TerrainMat.Steel); // Left baffle 1 (leaves 180px on right)
  t.fillRect(2360, 635, 135, 36, TerrainMat.Steel); // Right baffle 2 (leaves 170px on left)
  t.fillRect(2180, 455, 125, 36, TerrainMat.Steel); // Left baffle 3 (leaves 180px on right)
  t.fillRect(2365, 290, 120, 32, TerrainMat.Steel); // Right baffle 4 near summit!

  // Compact CP 2 Ledge at base of Zig-Zag Shaft (x: 2055..2175, y = 995)
  t.fillRect(2055, 995, 120, 65, TerrainMat.Dirt);
  t.fillRect(2055, 860, 120, 133, TerrainMat.Air);

  // --- SECTION 4: Needle-Eye Steel-Jaw Dive -> Open Abyssal Floating-Island Slingshot Chasm! ---
  // Summit gallery & steep angled dive chute threading tight steel jaws!
  t.fillCapsule(2335, 255, 2675, 275, 112, TerrainMat.Air);
  t.fillCapsule(2675, 305, 3040, 620, 92, TerrainMat.Air);
  // Opposing Steel Jaws ("Needle Eye") along the dive (gap ~138px!)
  t.fillRect(2815, 295, 42, 115, TerrainMat.Steel);
  t.fillRect(2770, 545, 46, 125, TerrainMat.Steel);

  // Massive Wide-Open Abyssal Chasm (x: 2980..3795, y: 120..1575) — high distant vault, NO low ceiling!
  t.fillRect(2985, 155, 810, 1420, TerrainMat.Air);

  // 3 Compact Mid-Air Floating Obsidian Islands to chain-hook & slingshot across the open abyss!
  t.fillCircle(3145, 595, 42, TerrainMat.Dirt);
  t.fillRect(3115, 575, 60, 34, TerrainMat.Steel);

  t.fillCircle(3355, 490, 40, TerrainMat.Dirt);
  t.fillRect(3330, 472, 50, 30, TerrainMat.Steel);

  t.fillCircle(3545, 605, 40, TerrainMat.Dirt);

  // Compact CP 3 Summit Sanctuary (x: 2545..2665, y = 375)
  t.fillRect(2545, 375, 120, 58, TerrainMat.Dirt);
  t.fillRect(2545, 225, 120, 148, TerrainMat.Air);

  // Abyssal Summit Finish Platform (x: 3635..3795, y = 805)
  t.fillRect(3635, 805, 160, 180, TerrainMat.Dirt);
  t.fillRect(3635, 645, 155, 158, TerrainMat.Air);

  t.bakeVisuals('abyss');

  return {
    id: 'track_06_abyss',
    name: '25 · 炼狱之渊',
    description: '专为百战天虫老炮打造的硬核地狱图：150px 剃刀窄浪、双 C 绕角迷宫、Z 字钢齿井与无顶深渊孤岛盲甩！',
    biome: 'abyss',
    medals: { gold: 32, silver: 46, bronze: 68 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 135, y: 1025 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 迷宫悬台', pos: { x: 1148, y: 955 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 锯齿井底', pos: { x: 2115, y: 980 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 针眼峰顶', pos: { x: 2605, y: 360 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3715, y: 790 },
    finishRadius: 48,
    signs: [
      { x: 430, y: 925, title: '① 剃刀波浪窄道', hint: '极窄高起伏！精准控绳长与 45° 连发' },
      { x: 1665, y: 715, title: '② 双 C 绕角迷宫', hint: '俯冲穿下沿 → 180° 贴角缠绕甩上石柱！' },
      { x: 2335, y: 725, title: '③ Z 字钢齿深井', hint: '交错钢板强行变向，考验壁弹与极速反手接绳' },
      { x: 3355, y: 365, title: '④ 虚空孤岛盲甩', hint: '无拱顶深渊！借三座悬浮孤岛甩荡冲向终点！' },
    ],
    waterfalls: [
      { x: 1295, topY: 625, width: 34 },
      { x: 2335, topY: 210, width: 42 },
      { x: 3355, topY: 515, width: 30 },
    ],
    lanterns: [
      { x: 85, y: 1039, hanging: false },
      { x: 1112, y: 969, hanging: false },
      { x: 1669, y: 630, hanging: true, chainLen: 28 },
      { x: 2078, y: 994, hanging: false },
      { x: 2335, y: 222, hanging: true, chainLen: 30 },
      { x: 2568, y: 374, hanging: false },
      { x: 3662, y: 804, hanging: false },
      { x: 3768, y: 804, hanging: false },
    ],
    beams: [
      { x: 2228, topY: 225, bottomY: 1120, width: 16 },
      { x: 2448, topY: 225, bottomY: 1120, width: 16 },
    ],
    arrows: [
      { x: 195, y: 1040, angleDeg: -15 },
      { x: 1185, y: 970, angleDeg: 18 },
      { x: 2152, y: 995, angleDeg: -65 },
      { x: 2642, y: 375, angleDeg: 30 },
    ],
    stars: [
      { id: 1, x: 680, y: 975 },
      { id: 2, x: 1669, y: 745 },
      { id: 3, x: 3355, y: 375 },
    ],
    pads: [
      { x: 1669, y: 828, nx: 0.35, ny: -0.94, power: 560 },
    ],
    rings: [
      { x: 2335, y: 545, dx: -0.45, dy: -0.89, boost: 260 },
      { x: 2965, y: 525, dx: 0.92, dy: 0.38, boost: 280 },
    ],
  };
}

const SWITCHBACK_COURSES = SWITCHBACK_ROUTES.map(courseMeta);
export const SKY_COURSES = SKY_ROUTES.map(route => {
  const order = Number(route.id.split('_')[1]);
  return skyMeta(route, order < 99 ? '中级' : order < 113 ? '高级' : '地狱');
});
export const NEW_COURSES = EXPEDITION_TIERS.flatMap(([tier, routes]) =>
  routes.map(route => skyMeta(route, tier)));

export const COURSE_CATALOG: CourseMeta[] = [
  // ======================== TIER 1 · 简单 (Simple · 01..09) ========================
  {
    id: 'track_01_valley',
    order: 1,
    code: '01',
    name: '绿野拱廊',
    biome: 'emerald',
    difficulty: '简单',
    description: '翠绿溪谷阳光拱廊，宽阔流畅，最适合热身连发与甩鞭',
    allowGrenades: false,
    medals: { gold: 13, silver: 20, bronze: 32 },
    build: buildTrack01GreenValley,
  },
  {
    id: 'track_s02_meadow_hops',
    order: 2,
    code: '02',
    name: '晨露跳台',
    biome: 'emerald',
    difficulty: '简单',
    description: '阶梯青草弹跳台与顺风加速环相连，落地即弹、轻松感受高速节奏',
    allowGrenades: false,
    medals: { gold: 13, silver: 20, bronze: 32 },
    build: buildTrackS02MeadowHops,
  },
  {
    id: 'track_s03_crystal_glide',
    order: 3,
    code: '03',
    name: '晶露滑廊',
    biome: 'crystal',
    difficulty: '简单',
    description: '宽阔流线型荧光晶碗：顺坡俯冲借重力起速，一气呵成滑荡冲上东岸',
    allowGrenades: false,
    medals: { gold: 14, silver: 21, bronze: 33 },
    build: buildTrackS03CrystalGlide,
  },
  {
    id: 'track_s04_snow_bridges',
    order: 4,
    code: '04',
    name: '雪铃拱桥',
    biome: 'glacier',
    difficulty: '简单',
    description: '极光映照的三连雪桥穹顶：宽大雪墩落脚点与清脆冰拱，畅快练节奏',
    allowGrenades: false,
    medals: { gold: 14, silver: 22, bronze: 34 },
    build: buildTrackS04SnowBridges,
  },
  {
    id: 'track_s05_sakura_breeze',
    order: 5,
    code: '05',
    name: '花雨轻廊',
    biome: 'sakura',
    difficulty: '简单',
    description: '晚霞樱花飘落的轻松浮岛回廊：上下双路任选，借樱风加速环惬意飞驰',
    allowGrenades: false,
    medals: { gold: 15, silver: 22, bronze: 35 },
    build: buildTrackS05SakuraBreeze,
  },
  {
    id: 'track_s06_ember_gate',
    order: 6,
    code: '06',
    name: '萤火初爆',
    biome: 'volcano',
    difficulty: '简单',
    description: '轻松入门手雷爆破赛道：按 G 炸穿火药墙直飞，也可从下方弹台稳过',
    allowGrenades: true,
    medals: { gold: 15, silver: 23, bronze: 36 },
    build: buildTrackS06EmberGate,
  },
  {
    id: 'track_s07_amber_dunes',
    order: 7,
    code: '07',
    name: '琥珀沙廊',
    biome: 'desert',
    difficulty: '简单',
    description: '炽金落日砂岩神殿拱廊：碧蓝绿洲弹跳台与流沙顺风环相连，轻松飞跃琥珀穹顶',
    allowGrenades: false,
    medals: { gold: 14, silver: 21, bronze: 34 },
    build: buildTrackS07AmberDunes,
  },
  {
    id: 'track_s08_bamboo_mist',
    order: 8,
    code: '08',
    name: '竹海云径',
    biome: 'bamboo',
    difficulty: '简单',
    description: '水墨云雾缭绕的青竹山径：错落有致的翡翠岩台与山风加速环，畅快荡游云海竹林',
    allowGrenades: false,
    medals: { gold: 14, silver: 22, bronze: 35 },
    build: buildTrackS08BambooMist,
  },
  {
    id: 'track_s09_neon_alley',
    order: 9,
    code: '09',
    name: '霓虹雨巷',
    biome: 'neon',
    difficulty: '简单',
    description: '暗夜赛博都市天际线：霓虹钢梁、雨夜全息风环与霓虹楼顶跑酷，体验电光疾驰',
    allowGrenades: false,
    medals: { gold: 15, silver: 22, bronze: 35 },
    build: buildTrackS09NeonAlley,
  },

  // ======================== TIER 2 · 容易 (Easy · 10..19) ========================
  {
    id: 'track_02_serpent',
    order: 10,
    code: '10',
    name: '晶窟蛇道',
    biome: 'crystal',
    difficulty: '容易',
    description: '幽光晶窟 S 型窄道：荧光青苔、发光晶簇与暗河悬柱绕角',
    allowGrenades: false,
    medals: { gold: 16, silver: 24, bronze: 38 },
    build: buildTrack02SerpentCave,
  },
  {
    id: 'track_e02_twin_falls',
    order: 11,
    code: '11',
    name: '翠瀑双道',
    biome: 'emerald',
    difficulty: '容易',
    description: '上下双层瀑布分叉赛道：下路弹垫求稳、上路穹顶风环竞速',
    allowGrenades: false,
    medals: { gold: 16, silver: 24, bronze: 38 },
    build: buildTrackE02TwinFalls,
  },
  {
    id: 'track_e03_ice_steps',
    order: 12,
    code: '12',
    name: '冰阶天梯',
    biome: 'glacier',
    difficulty: '容易',
    description: '斜向盘升的极地冰阶长廊：循序渐进练习连续 45° 上攀与收绳爬升',
    allowGrenades: false,
    medals: { gold: 17, silver: 25, bronze: 39 },
    build: buildTrackE03IceSteps,
  },
  {
    id: 'track_e04_sakura_pillars',
    order: 13,
    code: '13',
    name: '樱柱回廊',
    biome: 'sakura',
    difficulty: '容易',
    description: '宽敞古刹石柱回廊：悬垂石墩、浮岩与升柱错落排布，畅快绕角甩飞',
    allowGrenades: false,
    medals: { gold: 17, silver: 26, bronze: 40 },
    build: buildTrackE04SakuraPillars,
  },
  {
    id: 'track_e05_lava_vault',
    order: 14,
    code: '14',
    name: '熔炉跳炉',
    biome: 'volcano',
    difficulty: '容易',
    description: '三座巨型熔岩锻造大厅：按 G 连爆火药闸门直冲，或借钢拱弹台飞越',
    allowGrenades: true,
    medals: { gold: 18, silver: 27, bronze: 42 },
    build: buildTrackE05LavaVault,
  },
  {
    id: 'track_e06_astral_arc',
    order: 15,
    code: '15',
    name: '星河折返',
    biome: 'abyss',
    difficulty: '容易',
    description: '初探暗夜星渊的星穹大厅：高悬浮岛与钢芯星岩串联华丽空中接力弧线',
    allowGrenades: false,
    medals: { gold: 18, silver: 27, bronze: 42 },
    build: buildTrackE06AstralArc,
  },
  {
    id: 'track_03_shaft',
    order: 16,
    code: '16',
    name: '霜峰竖井',
    biome: 'glacier',
    difficulty: '容易',
    description: '冰川雪窟双竖井：极光、飘雪、倒挂冰凌与高弹钢壁攀升',
    allowGrenades: false,
    medals: { gold: 18, silver: 28, bronze: 44 },
    build: buildTrack03SkyShaft,
  },
  {
    id: 'track_04_blast',
    order: 17,
    code: '17',
    name: '熔岩工坊',
    biome: 'volcano',
    difficulty: '容易',
    description: '炙热熔岩工坊与翻涌岩浆，按 G 炸穿砖墙抄近道冲金牌',
    allowGrenades: true,
    medals: { gold: 17, silver: 26, bronze: 40 },
    build: buildTrack04BlastRun,
  },
  {
    id: 'track_m04_crystal_teeth',
    order: 18,
    code: '18',
    name: '晶簇齿廊',
    biome: 'crystal',
    difficulty: '容易',
    description: '上下交错的巨型晶锥与钢边倒刺阵：在锯齿间划出极速波浪正弦弧',
    allowGrenades: false,
    medals: { gold: 19, silver: 29, bronze: 45 },
    build: buildTrackM04CrystalTeeth,
  },
  {
    id: 'track_e10_coral_lagoon',
    order: 19,
    code: '19',
    name: '珊瑚浅湾',
    biome: 'reef',
    difficulty: '容易',
    description: '阳光穿透波纹的珊瑚浅湾：穿过海藻拱廊与浮礁溶洞，伴着珍珠气泡优雅绕礁',
    allowGrenades: false,
    medals: { gold: 17, silver: 26, bronze: 40 },
    build: buildTrackE10CoralLagoon,
  },

  // ======================== TIER 3 · 中级 (Medium · 20..28) ========================
  {
    id: 'track_m03_emerald_uturn',
    order: 20,
    code: '20',
    name: '翠峡U弯',
    biome: 'emerald',
    difficulty: '中级',
    description: '经典双层 U 型折返赛道：上层右冲、东井急转、下层反向左荡冲线',
    allowGrenades: false,
    medals: { gold: 20, silver: 30, bronze: 46 },
    build: buildTrackM03EmeraldUturn,
  },
  {
    id: 'track_m05_sakura_tower',
    order: 21,
    code: '21',
    name: '樱风弹跳塔',
    biome: 'sakura',
    difficulty: '中级',
    description: '三阶阶梯式樱花古塔竖井：钢壁弹升、弹垫起飞与风环直冲云端樱阁',
    allowGrenades: false,
    medals: { gold: 20, silver: 30, bronze: 46 },
    build: buildTrackM05SakuraTower,
  },
  {
    id: 'track_m06_void_rift',
    order: 22,
    code: '22',
    name: '暗星裂隙',
    biome: 'abyss',
    difficulty: '中级',
    description: '高空星裂浮岛 + 可爆破钢堡门楼：穿梭星空孤岛并按 G 炸门抢捷径',
    allowGrenades: true,
    medals: { gold: 21, silver: 31, bronze: 48 },
    build: buildTrackM06VoidRift,
  },
  {
    id: 'track_05_grand',
    order: 23,
    code: '23',
    name: '绯樱古窟',
    biome: 'sakura',
    difficulty: '中级',
    description: '绯红黄昏樱花飞舞的长图试炼：双柱绕角、急弯窄洞、交错钢井与峰顶俯冲',
    allowGrenades: true,
    medals: { gold: 24, silver: 35, bronze: 52 },
    build: buildTrack05GrandRR,
  },
  {
    id: 'track_a02_glacier_pendulum',
    order: 24,
    code: '24',
    name: '霜刃钟摆',
    biome: 'glacier',
    difficulty: '中级',
    description: '极寒裂谷钢刃钟摆试炼：大弧度深潜掠过倒挂冰刃，凌空急甩翻越钢冰塔',
    allowGrenades: false,
    medals: { gold: 23, silver: 34, bronze: 50 },
    build: buildTrackA02GlacierPendulum,
  },
  {
    id: 'track_a03_crystal_spiral',
    order: 25,
    code: '25',
    name: '晶宫螺旋',
    biome: 'crystal',
    difficulty: '中级',
    description: '三层折返幽光晶矿：顶廊右冲 → 东降 → 中廊反向左甩 → 西降 → 底层冲线',
    allowGrenades: false,
    medals: { gold: 25, silver: 36, bronze: 54 },
    build: buildTrackA03CrystalSpiral,
  },
  {
    id: 'track_a04_emerald_express',
    order: 26,
    code: '26',
    name: '翠影速道',
    biome: 'emerald',
    difficulty: '中级',
    description: '长达 3550px 的低顶流线极速隧道：为高频连发甩鞭而生的纯速通直道',
    allowGrenades: false,
    medals: { gold: 22, silver: 33, bronze: 49 },
    build: buildTrackA04EmeraldExpress,
  },
  {
    id: 'track_a05_volcano_citadel',
    order: 27,
    code: '27',
    name: '焦核钢堡',
    biome: 'volcano',
    difficulty: '中级',
    description: '多层钢梁黑曜要塞：连续三道火药堡垒、交错钢板逃生井与堡顶爆破冲刺',
    allowGrenades: true,
    medals: { gold: 24, silver: 35, bronze: 52 },
    build: buildTrackA05VolcanoCitadel,
  },
  {
    id: 'track_a06_abyss_stepping',
    order: 28,
    code: '28',
    name: '暗渊孤桥',
    biome: 'abyss',
    difficulty: '中级',
    description: '断裂星穹古桥：两大段无顶虚空孤岛接力与中央双钢刃神殿门盲甩考验',
    allowGrenades: false,
    medals: { gold: 25, silver: 37, bronze: 55 },
    build: buildTrackA06AbyssStepping,
  },

  // ======================== TIER 4 · 高级 (Hard · 29..37) ========================
  {
    id: 'track_06_abyss',
    order: 29,
    code: '29',
    name: '炼狱之渊',
    biome: 'abyss',
    difficulty: '高级',
    description: '硬核高级试炼！剃刀窄浪道、双 C 绕角迷宫、Z 字钢齿井与无顶虚空孤岛盲甩',
    allowGrenades: false,
    medals: { gold: 32, silver: 46, bronze: 68 },
    build: buildTrack06AbyssalGauntlet,
  },
  {
    id: 'track_h02_glacier_spire',
    order: 30,
    code: '30',
    name: '极寒绝壁',
    biome: 'glacier',
    difficulty: '高级',
    description: '三连极窄交错钢齿冰井 + 剃刀高空冰桥 + 钢牙垂直俯冲，攀井极限试炼',
    allowGrenades: false,
    medals: { gold: 29, silver: 42, bronze: 62 },
    build: buildTrackH02GlacierSpire,
  },
  {
    id: 'track_h03_magma_gauntlet',
    order: 31,
    code: '31',
    name: '熔核死廊',
    biome: 'volcano',
    difficulty: '高级',
    description: '高危爆破马拉松：剃刀熔岩管、钢牙双爆堡、岩浆钢钩、排气井与孤砧飞跃',
    allowGrenades: true,
    medals: { gold: 30, silver: 44, bronze: 64 },
    build: buildTrackH03MagmaGauntlet,
  },
  {
    id: 'track_h04_crystal_needle',
    order: 32,
    code: '32',
    name: '幽晶针眼',
    biome: 'crystal',
    difficulty: '高级',
    description: '高精度晶针矩阵试炼：三重错位钢牙针眼、微晶碎岛连抓与双 C 钢钩迷宫',
    allowGrenades: false,
    medals: { gold: 28, silver: 41, bronze: 60 },
    build: buildTrackH04CrystalNeedle,
  },
  {
    id: 'track_h05_sakura_labyrinth',
    order: 33,
    code: '33',
    name: '血樱回旋',
    biome: 'sakura',
    difficulty: '高级',
    description: '三层巨型回旋血樱要塞：顶廊剃刀右冲 → 中层左向三连 C 钩 → 底层六连浮岩盲甩',
    allowGrenades: false,
    medals: { gold: 31, silver: 45, bronze: 66 },
    build: buildTrackH05SakuraLabyrinth,
  },
  {
    id: 'track_h06_void_omega',
    order: 34,
    code: '34',
    name: '虚空终焉',
    biome: 'abyss',
    difficulty: '高级',
    description: '4000px 星渊长途大考！剃刀开局、双 C 爆破殿、四层钢齿深井与五连虚空孤岛盲甩',
    allowGrenades: true,
    medals: { gold: 35, silver: 50, bronze: 74 },
    build: buildTrackH06VoidOmega,
  },
  {
    id: 'track_h07_bamboo_cliff',
    order: 35,
    code: '35',
    name: '绝竹云崖',
    biome: 'bamboo',
    difficulty: '高级',
    description: '水墨绝壁高级长途试炼：152px 喀斯特波浪洞、双悬飞檐钢刃、四齿云井与云海浮峰盲甩',
    allowGrenades: false,
    medals: { gold: 29, silver: 42, bronze: 62 },
    build: buildTrackH07BambooCliff,
  },
  {
    id: 'track_h08_atlantis_abyss',
    order: 36,
    code: '36',
    name: '深海遗城',
    biome: 'reef',
    difficulty: '高级',
    description: '亚特兰蒂斯沉没神殿遗迹：三重错位钢柱针眼、开阔深海浮柱连抓与双 C 珊瑚绕角厅',
    allowGrenades: false,
    medals: { gold: 30, silver: 43, bronze: 64 },
    build: buildTrackH08AtlantisAbyss,
  },
  {
    id: 'track_h09_sun_pyramid',
    order: 37,
    code: '37',
    name: '金字塔秘陵',
    biome: 'desert',
    difficulty: '高级',
    description: '沉没太阳金字塔密室：窄道法老廊、双壁爆破秘库、石棺 C 型钢钩、方尖碑井与沙海孤岩',
    allowGrenades: true,
    medals: { gold: 31, silver: 45, bronze: 66 },
    build: buildTrackH09SunPyramid,
  },

  // ======================== TIER 5 · 地狱 (True Hell · 38..46) ========================
  {
    id: 'track_x01_thornfang',
    order: 38,
    code: '38',
    name: '翠棘绞廊',
    biome: 'emerald',
    difficulty: '地狱',
    description: '真·地狱开篇！134px 钢刺窄洞、三重深度重叠 T 钩绕角阵、六层 225px 钢齿井与浮空剃刀闸',
    allowGrenades: false,
    medals: { gold: 36, silver: 52, bronze: 76 },
    build: buildTrackX01ThornfangLabyrinth,
  },
  {
    id: 'track_x02_ninefold_frost',
    order: 39,
    code: '39',
    name: '冰渊九重',
    biome: 'glacier',
    difficulty: '地狱',
    description: '九重极寒钢刃地牢：130px 冰刺道、双 220px 极窄钢齿井、锯齿俯冲筒与三重重叠冰刃',
    allowGrenades: false,
    medals: { gold: 38, silver: 54, bronze: 78 },
    build: buildTrackX02NinefoldFrost,
  },
  {
    id: 'track_x03_prism_labyrinth',
    order: 40,
    code: '40',
    name: '晶核迷宫',
    biome: 'crystal',
    difficulty: '地狱',
    description: '五向折返幽晶死阵！顶廊右冲 → 锯齿降筒 → 中层左向钢钩迷宫 → 底层右穿 → 六齿窄井 → 虚空钢闸',
    allowGrenades: false,
    medals: { gold: 40, silver: 56, bronze: 82 },
    build: buildTrackX03PrismLabyrinth,
  },
  {
    id: 'track_x04_crucible_cinders',
    order: 41,
    code: '41',
    name: '炎狱炼炉',
    biome: 'volcano',
    difficulty: '地狱',
    description: '高爆炼狱死城！钢牙熔沟、六壁双钢堡、深悬 C 钢钩、五齿排气井与双帘熔海五微砧',
    allowGrenades: true,
    medals: { gold: 39, silver: 56, bronze: 82 },
    build: buildTrackX04CrucibleCinders,
  },
  {
    id: 'track_x05_nether_sakura',
    order: 42,
    code: '42',
    name: '冥樱死阵',
    biome: 'sakura',
    difficulty: '地狱',
    description: '3950px 四段冥樱要塞：全幅钢刺顶廊 → 五连左向重叠钢钩 → 湖面三连针眼 → 八连微岩盲甩',
    allowGrenades: false,
    medals: { gold: 42, silver: 60, bronze: 88 },
    build: buildTrackX05NetherSakura,
  },
  {
    id: 'track_x06_void_pantheon',
    order: 43,
    code: '43',
    name: '终焉神殿',
    biome: 'abyss',
    difficulty: '地狱',
    description: '4200px 终极星渊神殿！128px 极窄钢牙、双 T 钩黑曜堡、六层绝壁井、双刃俯冲与五微岛双钢闸',
    allowGrenades: true,
    medals: { gold: 46, silver: 66, bronze: 96 },
    build: buildTrackX06VoidPantheon,
  },
  {
    id: 'track_x07_sandstorm_tomb',
    order: 44,
    code: '44',
    name: '沙暴死殿',
    biome: 'desert',
    difficulty: '地狱',
    description: '琥珀沙殿真·地狱死陵！132px 钢刺沙廊、六壁爆破法老堡、六齿 220px 方尖碑井与双钢太阳闸',
    allowGrenades: true,
    medals: { gold: 40, silver: 57, bronze: 84 },
    build: buildTrackX07SandstormTomb,
  },
  {
    id: 'track_x08_neon_matrix',
    order: 45,
    code: '45',
    name: '霓虹矩阵',
    biome: 'neon',
    difficulty: '地狱',
    description: '赛博雨城真·地狱矩阵！130px 机房管道、逆向防火墙迷宫、爆破数据堡、六齿电梯井与浮空双防火墙',
    allowGrenades: true,
    medals: { gold: 42, silver: 60, bronze: 88 },
    build: buildTrackX08NeonMatrix,
  },
  {
    id: 'track_x09_abyssal_reef',
    order: 46,
    code: '46',
    name: '海渊死礁',
    biome: 'reef',
    difficulty: '地狱',
    description: '珊瑚深海真·地狱海沟！130px 礁刺通道、192px 极深重叠珊瑚 T 钩、六齿沉井与双水下钢闸',
    allowGrenades: false,
    medals: { gold: 41, silver: 58, bronze: 86 },
    build: buildTrackX09AbyssalReef,
  },

  ...SWITCHBACK_COURSES,
  ...SKY_COURSES,
  ...NEW_COURSES,

  // ======================== TRAINING SANDBOX (00) ========================
  {
    id: 'sandbox',
    order: 0,
    code: '00',
    name: '物理手感沙盒',
    biome: 'emerald',
    difficulty: '训练',
    description: '自由练习场：集成大弧顶、绕角柱、窄洞、竖井与爆破墙，随时调参试荡',
    allowGrenades: true,
    medals: { gold: 24, silver: 36, bronze: 54 },
    build: buildSandboxCourse,
  },
];

export function getCourseMetaById(id: string): CourseMeta | undefined {
  return COURSE_CATALOG.find((c) => c.id === id);
}

export function getLinkedCourse(search: string): CourseMeta | undefined {
  const params = new URLSearchParams(search);
  if (params.has('room')) return;
  const stage = params.get('stage');
  if (!stage || !/^(?:\d{1,2}|[1-9]\d{2})$/.test(stage)) return;
  return COURSE_CATALOG.find(m => m.order > 0 && m.order === Number(stage));
}

export function getCoursesByDifficulty(tier: OfficialDifficultyTier): CourseMeta[] {
  return COURSE_CATALOG.filter((c) => c.order > 0 && c.difficulty === tier).sort(
    (a, b) => a.order - b.order
  );
}

export function getNextOfficialCourse(currentId: string): CourseMeta | null {
  const official = COURSE_CATALOG.filter((c) => c.order > 0).sort((a, b) => a.order - b.order);
  const idx = official.findIndex((c) => c.id === currentId);
  if (idx === -1) return official[0] ?? null;
  return official[idx + 1] ?? null;
}
