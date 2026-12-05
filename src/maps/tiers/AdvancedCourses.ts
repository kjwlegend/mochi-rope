import { PixelTerrain, TerrainMat } from '../../engine/physics/PixelTerrain';
import {
  buildCavernShell,
  buildFinishCliff,
  buildFloatingCrag,
  buildGrappleIsland,
  buildPerch,
  buildStartCliff,
  buildWavyCeiling,
  carveTunnelSpine,
} from '../CourseBuilderUtils';
import { CourseData } from '../SandboxMap';

/**
 * 20 · 霜刃钟摆 (Frost Pendulum) — Tier: 高级 · Biome: glacier
 * Signature: Deep frozen chasm punctuated by hanging steel-edged ice blades and arched
 * ceiling anchor pockets — demands long-rope pendulum arcs, crisp release angles & wrap control!
 */
export function buildTrackA02GlacierPendulum(headless = false): CourseData {
  const W = 3400;
  const H = 1420;
  const WATER = 1335;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  // High scalloped ceiling vaults forming dramatic pendulum pockets
  buildWavyCeiling(
    t,
    [
      [60, 445],
      [420, 395],
      [820, 355],
      [1240, 395],
      [1680, 340],
      [2120, 395],
      [2560, 345],
      [2980, 395],
      [3345, 440],
    ],
    42
  );

  // Start perch (y = 670, ceiling ~420 -> ~235px clean hook!)
  buildStartCliff(t, 670, 190, 155, 165);

  // Section 1: Twin deep-hanging steel ice blades (dive deep under blade -> whip high up!)
  t.fillRect(545, 395, 58, 355, TerrainMat.Dirt);
  t.fillRect(535, 725, 78, 30, TerrainMat.Steel); // Blade 1 bottom at y=755 (deep swing y~875!)

  t.fillRect(915, 365, 58, 395, TerrainMat.Dirt);
  t.fillRect(905, 735, 78, 30, TerrainMat.Steel); // Blade 2 bottom at y=765

  // Floating mid-pocket ice crystal block between blades for speedrun high-hook tech!
  t.fillCircle(745, 575, 32, TerrainMat.Dirt);

  // CP 1 Compact Ice Spur
  buildFloatingCrag(t, 1270, 745, 150, 78, 165);

  // Section 2: Pendulum Slalom Box — alternating deep hanging blade & tall rising steel ice spire
  t.fillRect(1560, 685, 62, 650, TerrainMat.Dirt);
  t.fillRect(1552, 665, 78, 28, TerrainMat.Steel); // Rising ice spire (y=665 -> swing OVER!)

  t.fillRect(1845, 355, 60, 425, TerrainMat.Dirt);
  t.fillRect(1835, 755, 80, 30, TerrainMat.Steel); // Deep hanging blade 3 (y=785 -> dive UNDER!)

  t.fillRect(2120, 650, 62, 685, TerrainMat.Dirt);
  t.fillRect(2112, 632, 78, 28, TerrainMat.Steel); // Rising ice spire 2 (swing OVER!)

  // CP 2 Narrow Frost Ledge
  buildFloatingCrag(t, 2385, 725, 145, 76, 165);

  // Section 3: Final double-blade pendulum canyon with mid-air floating steel anchor!
  t.fillRect(2645, 360, 58, 385, TerrainMat.Dirt);
  t.fillRect(2635, 720, 78, 28, TerrainMat.Steel);
  buildGrappleIsland(t, 2895, 585, 38, true);
  t.fillRect(3025, 715, 54, 620, TerrainMat.Dirt);
  t.fillRect(3018, 695, 68, 26, TerrainMat.Steel);

  buildFinishCliff(t, 665, 200, 155, 170);

  t.bakeVisuals('glacier');

  return {
    id: 'track_a02_glacier_pendulum',
    name: '20 · 霜刃钟摆',
    description: '深邃极寒裂谷中的钢刃钟摆试炼：大弧度深潜掠过倒挂冰刃，凌空急甩翻越高耸钢冰塔！',
    biome: 'glacier',
    medals: { gold: 23, silver: 34, bronze: 50 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 145, y: 655 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 霜刃西台', pos: { x: 1270, y: 730 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 冰塔东台', pos: { x: 2385, y: 710 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3255, y: 650 },
    finishRadius: 48,
    signs: [
      { x: 430, y: 620, title: '长绳钟摆深潜', hint: '适当放绳从冰刃下沿荡过，借助高速惯性直接甩上高空！' },
      { x: 1715, y: 545, title: '刃塔交替区', hint: '翻钢塔 → 潜深刃 → 再翻钢塔，一气呵成不落地' },
    ],
    waterfalls: [
      { x: 745, topY: 605, width: 32 },
      { x: 1715, topY: 365, width: 36 },
      { x: 2895, topY: 615, width: 30 },
    ],
    lanterns: [
      { x: 92, y: 669, hanging: false },
      { x: 1225, y: 744, hanging: false },
      { x: 1715, y: 358, hanging: true, chainLen: 28 },
      { x: 2340, y: 724, hanging: false },
      { x: 3195, y: 664, hanging: false },
    ],
    beams: [
      { x: 1105, topY: 390, bottomY: 1080, width: 16 },
      { x: 2245, topY: 390, bottomY: 1080, width: 16 },
    ],
    arrows: [
      { x: 215, y: 670, angleDeg: 24 },
      { x: 1315, y: 745, angleDeg: -34 },
      { x: 2430, y: 725, angleDeg: 22 },
    ],
    stars: [
      { id: 1, x: 745, y: 845 },
      { id: 2, x: 1875, y: 905 },
      { id: 3, x: 2895, y: 460 },
    ],
    pads: [
      { x: 1591, y: 660, nx: 0.44, ny: -0.9, power: 540 },
    ],
    rings: [
      { x: 574, y: 895, dx: 0.92, dy: -0.39, boost: 270 },
      { x: 1875, y: 925, dx: 0.91, dy: -0.41, boost: 280 },
      { x: 2674, y: 865, dx: 0.92, dy: -0.39, boost: 275 },
    ],
  };
}

/**
 * 21 · 晶宫螺旋 (Crystal Zigzag) — Tier: 高级 · Biome: crystal
 * Signature: Iconic 3-Deck Switchback Crystal Cavern (2850 x 1680)!
 * Deck 1 (Top): Race RIGHT -> East drop chute ->
 * Deck 2 (Mid): Race LEFT through narrow staggered pillars -> West drop chute ->
 * Deck 3 (Bottom): Sprint RIGHT over glowing crystal abyss to the final vaulted shrine!
 */
export function buildTrackA03CrystalSpiral(headless = false): CourseData {
  const W = 2850;
  const H = 1680;
  const WATER = 1595;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1460, TerrainMat.Dirt);

  // DECK 1 (Top — going RIGHT: x = 160 -> 2545, y ~ 300, radius 92..100)
  carveTunnelSpine(t, [
    [165, 315, 102],
    [540, 275, 92],
    [940, 345, 92],
    [1340, 270, 92],
    [1740, 340, 92],
    [2140, 280, 94],
    [2535, 325, 106],
  ]);

  // East Chute Down (x ~ 2545, y = 325 -> 775)
  carveTunnelSpine(t, [
    [2535, 325, 106],
    [2555, 555, 108],
    [2515, 785, 110],
  ]);

  // DECK 2 (Middle — going LEFT: x = 2515 -> 300, y ~ 780, radius 90..98)
  carveTunnelSpine(t, [
    [2515, 785, 110],
    [2115, 740, 92],
    [1715, 825, 92],
    [1315, 735, 92],
    [915, 820, 92],
    [535, 755, 96],
    [315, 805, 108],
  ]);

  // West Chute Down (x ~ 315, y = 805 -> 1255)
  carveTunnelSpine(t, [
    [315, 805, 108],
    [295, 1035, 110],
    [335, 1255, 112],
  ]);

  // DECK 3 (Bottom — going RIGHT over open glowing abyss: x = 335 -> 2665, y ~ 1255)
  carveTunnelSpine(t, [
    [335, 1255, 112],
    [735, 1215, 102],
    [1145, 1300, 102],
    [1565, 1210, 102],
    [1985, 1295, 104],
    [2375, 1235, 106],
    [2645, 1245, 118],
  ]);

  // Abyssal crystal pools beneath Deck 3
  t.fillRect(885, 1345, 520, 335, TerrainMat.Air);
  t.fillRect(1755, 1345, 540, 335, TerrainMat.Air);

  // Subtle steel bounce strips inside the two hairpin turns
  t.fillRect(2645, 455, 24, 150, TerrainMat.Steel);
  t.fillRect(180, 935, 24, 150, TerrainMat.Steel);

  // Start perch (Deck 1 left, y = 395, ceiling ~210 -> 185px instant hook!)
  buildPerch(t, 60, 395, 185, 105, 145);
  // CP 1: Deck 2 East entry (facing LEFT: -1)
  buildPerch(t, 2425, 870, 185, 95, 155);
  // CP 2: Deck 3 West entry (facing RIGHT: +1)
  buildPerch(t, 225, 1345, 185, 100, 155);
  // Finish shrine (Deck 3 right!)
  buildPerch(t, 2535, 1335, 255, 150, 165);

  t.bakeVisuals('crystal');

  return {
    id: 'track_a03_crystal_spiral',
    name: '21 · 晶宫螺旋',
    description: '三层折返式幽光晶矿：顶廊右冲 → 东井急降 → 中廊反向左甩 → 西井俯冲 → 底层极速冲线！',
    biome: 'crystal',
    medals: { gold: 25, silver: 36, bronze: 54 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 150, y: 380 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 东转折台', pos: { x: 2515, y: 855 }, radius: 44, facing: -1 },
      { id: 2, label: 'CP 2 · 西降底层', pos: { x: 315, y: 1330 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2675, y: 1320 },
    finishRadius: 48,
    signs: [
      { x: 465, y: 310, title: '一层晶道 →', hint: '低顶窄廊保持顺滑贴顶连发！' },
      { x: 2345, y: 760, title: '← 二层反向急弯', hint: '落台后迅速向左甩绳穿越中层！' },
      { x: 515, y: 1245, title: '三层暗河冲刺 →', hint: '避开底部暗河，直冲东端终点！' },
    ],
    waterfalls: [
      { x: 2555, topY: 235, width: 36 },
      { x: 295, topY: 715, width: 36 },
      { x: 1145, topY: 1190, width: 32 },
    ],
    lanterns: [
      { x: 92, y: 394, hanging: false },
      { x: 1340, y: 185, hanging: true, chainLen: 20 },
      { x: 2575, y: 869, hanging: false },
      { x: 1315, y: 650, hanging: true, chainLen: 20 },
      { x: 260, y: 1344, hanging: false },
      { x: 2600, y: 1334, hanging: false },
    ],
    beams: [
      { x: 940, topY: 250, bottomY: 435, width: 16 },
      { x: 1715, topY: 730, bottomY: 915, width: 16 },
      { x: 1565, topY: 1110, bottomY: 1315, width: 16 },
    ],
    arrows: [
      { x: 215, y: 395, angleDeg: -14 },
      { x: 2465, y: 870, angleDeg: -165 },
      { x: 375, y: 1345, angleDeg: -15 },
    ],
    stars: [
      { id: 1, x: 1340, y: 275 },
      { id: 2, x: 1315, y: 740 },
      { id: 3, x: 1565, y: 1210 },
    ],
    pads: [
      { x: 2475, y: 865, nx: -0.5, ny: -0.87, power: 550 },
      { x: 365, y: 1340, nx: 0.5, ny: -0.87, power: 560 },
    ],
    rings: [
      { x: 1740, y: 335, dx: 0.96, dy: -0.26, boost: 260 },
      { x: 915, y: 815, dx: -0.96, dy: -0.26, boost: 265 },
      { x: 1985, y: 1285, dx: 0.96, dy: -0.26, boost: 270 },
    ],
  };
}

/**
 * 22 · 翠影速道 (Canopy Express) — Tier: 高级 · Biome: emerald
 * Signature: Pure aerodynamic speedrun motorway (3550 x 1260)!
 * Sleek, tight 174px-clearance wave tube built for sustained 650+ px/s chained 45° re-roping,
 * punctuated by precision wrap beams, drop-ins, and high-speed boost rings!
 */
export function buildTrackA04EmeraldExpress(headless = false): CourseData {
  const W = 3550;
  const H = 1260;
  const WATER = 1180;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1080, TerrainMat.Dirt);

  // Continuous sleek high-speed tunnel (radius 86..96px -> ~172..192px tight speed tube!)
  carveTunnelSpine(t, [
    [155, 620, 104],
    [420, 585, 88],
    [710, 480, 86],
    [1010, 610, 88],
    [1300, 535, 92],
    [1610, 455, 86],
    [1920, 665, 88],
    [2230, 535, 90],
    [2520, 635, 92],
    [2810, 485, 86],
    [3100, 605, 90],
    [3375, 595, 108],
  ]);

  // Open emerald water hazards underneath the deep dips so losing rhythm costs you!
  t.fillRect(945, 685, 155, 575, TerrainMat.Air);
  t.fillRect(1845, 735, 175, 525, TerrainMat.Air);
  t.fillRect(2980, 685, 185, 575, TerrainMat.Air);

  // Precision steel ceiling bumpers & micro wrap stones
  t.fillRect(675, 380, 72, 22, TerrainMat.Steel);
  t.fillRect(1575, 355, 72, 22, TerrainMat.Steel);
  t.fillRect(2775, 385, 72, 22, TerrainMat.Steel);

  // Start perch (y = 700, ceiling ~515 -> 185px crisp instant hook!)
  buildPerch(t, 60, 700, 180, 130, 155);
  // CP 1 compact inline speed platform
  buildPerch(t, 1225, 615, 150, 95, 145);
  // CP 2 compact inline speed platform
  buildPerch(t, 2445, 715, 150, 95, 145);
  // Finish hall
  buildPerch(t, 3260, 685, 235, 150, 165);

  t.bakeVisuals('emerald');

  return {
    id: 'track_a04_emerald_express',
    name: '22 · 翠影速道',
    description: '长达 3550px 的低顶流线极速隧道：为连发甩鞭而生的纯速通赛道，一路贴顶狂飙破音障！',
    biome: 'emerald',
    medals: { gold: 22, silver: 33, bronze: 49 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 145, y: 685 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 翠影一号弯', pos: { x: 1300, y: 600 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 极速二号弯', pos: { x: 2520, y: 700 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3390, y: 670 },
    finishRadius: 48,
    signs: [
      { x: 420, y: 580, title: '流线极速管', hint: '短绳高频连发 + 最低点收绳，全程不停顿冲刺！' },
      { x: 1755, y: 530, title: '高速俯冲谷', hint: '掠过深谷水坑，借风环直接弹上高坡' },
    ],
    waterfalls: [
      { x: 1010, topY: 525, width: 32 },
      { x: 1920, topY: 575, width: 34 },
      { x: 3060, topY: 515, width: 32 },
    ],
    lanterns: [
      { x: 92, y: 699, hanging: false },
      { x: 1255, y: 614, hanging: false },
      { x: 1920, y: 582, hanging: true, chainLen: 20 },
      { x: 2475, y: 714, hanging: false },
      { x: 3325, y: 684, hanging: false },
    ],
    beams: [
      { x: 710, topY: 398, bottomY: 565, width: 16 },
      { x: 1610, topY: 374, bottomY: 540, width: 16 },
      { x: 2810, topY: 404, bottomY: 570, width: 16 },
    ],
    arrows: [
      { x: 210, y: 700, angleDeg: -14 },
      { x: 1345, y: 615, angleDeg: -16 },
      { x: 2565, y: 715, angleDeg: -22 },
    ],
    stars: [
      { id: 1, x: 710, y: 470 },
      { id: 2, x: 1920, y: 660 },
      { id: 3, x: 2810, y: 480 },
    ],
    pads: [],
    rings: [
      { x: 710, y: 485, dx: 0.96, dy: 0.28, boost: 270 },
      { x: 1610, y: 465, dx: 0.94, dy: 0.34, boost: 275 },
      { x: 2230, y: 535, dx: 0.97, dy: 0.24, boost: 275 },
      { x: 2810, y: 495, dx: 0.95, dy: 0.31, boost: 280 },
    ],
  };
}

/**
 * 23 · 焦核钢堡 (Obsidian Citadel) — Tier: 高级 · Biome: volcano
 * Signature: Layered obsidian-and-steel magma bunker combining stacked fragile gunpowder chambers,
 * tight steel-beam routes, and a vertical steel escape chimney up to the citadel roof!
 */
export function buildTrackA05VolcanoCitadel(headless = false): CourseData {
  const W = 3300;
  const H = 1540;
  const WATER = 1455;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  t.fillRect(55, 88, W - 110, 1295, TerrainMat.Dirt);

  // Open molten magma below Bunker 1 & Bunker 2
  t.fillRect(420, 1080, 1780, 460, TerrainMat.Air);

  // Section 1: Approach & Double-Decker Steel Bunker (x: 150..1350)
  t.fillRect(65, 765, 290, 215, TerrainMat.Air);
  t.fillRect(55, 980, 200, 180, TerrainMat.Dirt);
  t.fillRect(350, 585, 1890, 520, TerrainMat.Air);
  // Sloped entrance arch from start pocket ceiling (y=755) smoothly up to citadel vault (y=585)
  t.fillCapsule(255, 765, 420, 745, 120, TerrainMat.Air);
  t.fillCapsule(55, 740, 390, 625, 36, TerrainMat.Dirt);
  t.fillRect(55, 560, 335, 180, TerrainMat.Dirt);
  t.fillRect(65, 775, 200, 203, TerrainMat.Air);
  // Smooth fiery vault ceiling over the citadel chamber
  for (let x = 385; x <= 2220; x += 48) {
    t.fillCircle(x, 585 + Math.sin(x * 0.014) * 14, 28, TerrainMat.Dirt);
  }

  // Bunker 1 (x: 560..970): Steel roof + middle floor + fragile shortcut cores!
  t.fillRect(560, 740, 410, 26, TerrainMat.Steel);
  t.fillRect(560, 960, 410, 26, TerrainMat.Steel);
  t.fillRect(685, 766, 40, 194, TerrainMat.Fragile);
  t.fillRect(835, 766, 40, 194, TerrainMat.Fragile);
  // Hanging steel baffle above Bunker 1 so pure-rope top route requires tight wrap!
  t.fillRect(745, 580, 44, 110, TerrainMat.Steel);

  // CP 1 Compact Steel-Base Citadel Ledge
  buildFloatingCrag(t, 1185, 920, 165, 82, 165);

  // Bunker 2 (x: 1450..1920): 3-wall blast gauntlet with open overhead arch!
  t.fillRect(1450, 750, 470, 26, TerrainMat.Steel);
  t.fillRect(1450, 975, 470, 26, TerrainMat.Steel);
  t.fillRect(1545, 776, 38, 199, TerrainMat.Fragile);
  t.fillRect(1675, 776, 38, 199, TerrainMat.Fragile);
  t.fillRect(1805, 776, 38, 199, TerrainMat.Fragile);
  // Mid overhanging obsidian chunk above Bunker 2 (still ~150px clear passage!)
  t.fillCircle(1685, 625, 36, TerrainMat.Dirt);

  // CP 2 Chimney Base Perch
  buildFloatingCrag(t, 2115, 955, 160, 82, 165);

  // Section 3: Staggered Steel Escape Chimney (x: 2235..2510, y: 245..1040 — 275px wide!)
  t.fillRect(2235, 245, 275, 815, TerrainMat.Air);
  t.fillRect(2222, 745, 96, 30, TerrainMat.Steel);
  t.fillRect(2410, 545, 108, 30, TerrainMat.Steel);
  t.fillRect(2222, 365, 96, 30, TerrainMat.Steel);

  // Summit Citadel Bridge -> Final Blast Gate -> Finish!
  carveTunnelSpine(t, [
    [2375, 305, 114],
    [2755, 325, 116],
    [3115, 345, 124],
  ]);
  // Final optional fragile vault door on summit bridge (clean upper bypass above y=315!)
  t.fillRect(2770, 315, 40, 125, TerrainMat.Fragile);
  t.fillRect(2720, 425, 140, 24, TerrainMat.Steel);

  buildPerch(t, 2975, 445, 270, 165, 175);

  t.bakeVisuals('volcano');

  return {
    id: 'track_a05_volcano_citadel',
    name: '23 · 焦核钢堡',
    description: '多层钢梁黑曜要塞：连续三道火药堡垒、交错钢板逃生竖井与堡顶爆破冲刺！',
    biome: 'volcano',
    medals: { gold: 24, silver: 35, bronze: 52 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 145, y: 965 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 钢堡中庭', pos: { x: 1185, y: 905 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 熔井入口', pos: { x: 2115, y: 940 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3125, y: 430 },
    finishRadius: 48,
    signs: [
      { x: 455, y: 810, title: '双层焦核堡 ①', hint: '按 G 连炸中层火药墙直穿，或从上层窄缝绕行！' },
      { x: 1685, y: 695, title: '三连爆破堡 ②', hint: '精准扔雷炸穿三壁可省 4 秒以上！' },
      { x: 2372, y: 645, title: '钢齿逃生井 ↑', hint: '左右借钢板弹升冲出火山堡顶！' },
    ],
    waterfalls: [
      { x: 1320, topY: 590, width: 34 },
      { x: 2372, topY: 245, width: 40 },
    ],
    lanterns: [
      { x: 92, y: 979, hanging: false },
      { x: 1130, y: 919, hanging: false },
      { x: 1685, y: 776, hanging: true, chainLen: 22 },
      { x: 2065, y: 954, hanging: false },
      { x: 2372, y: 252, hanging: true, chainLen: 28 },
      { x: 3045, y: 444, hanging: false },
    ],
    beams: [
      { x: 575, topY: 766, bottomY: 960, width: 16 },
      { x: 955, topY: 766, bottomY: 960, width: 16 },
      { x: 2265, topY: 255, bottomY: 1050, width: 16 },
      { x: 2475, topY: 255, bottomY: 1050, width: 16 },
    ],
    arrows: [
      { x: 215, y: 980, angleDeg: -16 },
      { x: 1235, y: 920, angleDeg: -14 },
      { x: 2165, y: 955, angleDeg: -58 },
    ],
    stars: [
      { id: 1, x: 765, y: 865 },
      { id: 2, x: 1745, y: 875 },
      { id: 3, x: 2372, y: 455 },
    ],
    pads: [
      { x: 2165, y: 950, nx: 0.44, ny: -0.9, power: 585 },
    ],
    rings: [
      { x: 765, y: 705, dx: 0.98, dy: 0.14, boost: 265 },
      { x: 2372, y: 655, dx: 0, dy: -1, boost: 280 },
      { x: 2645, y: 290, dx: 0.98, dy: 0.14, boost: 265 },
    ],
  };
}

/**
 * 24 · 暗渊孤桥 (Broken Viaduct) — Tier: 高级 · Biome: abyss
 * Signature: Shattered starlit viaduct spanning two vast open-sky floating-island chasms
 * separated by a narrow twin-baffle steel temple gate — pure aerial grapple chain mastery!
 */
export function buildTrackA06AbyssStepping(headless = false): CourseData {
  const W = 3500;
  const H = 1380;
  const WATER = 1300;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  // Start alcove ceiling (guarantees instant 45° hook from START!) + central temple roof + finish roof;
  // huge open starry void over BOTH floating-island chasms!
  t.fillRect(55, 86, 360, 325, TerrainMat.Dirt);
  t.fillCapsule(60, 420, 410, 385, 36, TerrainMat.Dirt);

  t.fillRect(1425, 86, 610, 315, TerrainMat.Dirt);
  t.fillCapsule(1430, 405, 2030, 405, 38, TerrainMat.Dirt);

  t.fillRect(3105, 86, 340, 325, TerrainMat.Dirt);
  t.fillCapsule(3110, 385, 3445, 420, 36, TerrainMat.Dirt);

  buildStartCliff(t, 645, 190, 150, 165);

  // Chasm 1: 4 staggered compact floating obsidian-steel grapple islands (~240..255px apart!)
  buildGrappleIsland(t, 505, 555, 40, true);
  buildGrappleIsland(t, 745, 465, 38, true);
  buildGrappleIsland(t, 995, 575, 40, false);
  buildGrappleIsland(t, 1235, 485, 38, true);

  // CP 1 Broken Pier Sanctuary
  buildFloatingCrag(t, 1485, 705, 155, 82, 165);

  // Central Star Temple Gate: Twin interlocking steel-rimmed C-wrap baffles!
  t.fillRect(1685, 405, 56, 285, TerrainMat.Dirt);
  t.fillRect(1660, 665, 96, 28, TerrainMat.Steel);
  t.fillRect(1895, 650, 58, 650, TerrainMat.Dirt);
  t.fillRect(1885, 632, 78, 28, TerrainMat.Steel);

  // CP 2 East Pier Launchpad
  buildFloatingCrag(t, 2145, 700, 150, 82, 165);

  // Chasm 2: 4 ascending-then-diving floating obsidian islands over open astral sea!
  buildGrappleIsland(t, 2385, 545, 38, true);
  buildGrappleIsland(t, 2625, 445, 38, true);
  buildGrappleIsland(t, 2865, 545, 38, true);
  buildGrappleIsland(t, 3075, 495, 36, false);

  buildFinishCliff(t, 665, 205, 155, 170);

  t.bakeVisuals('abyss');

  return {
    id: 'track_a06_abyss_stepping',
    name: '24 · 暗渊孤桥',
    description: '断裂的星穹古桥：两大段无顶虚空孤岛接力与中央双钢刃神殿门，考验纯正空中盲甩！',
    biome: 'abyss',
    medals: { gold: 25, silver: 37, bronze: 55 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 145, y: 630 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 断桥西墩', pos: { x: 1485, y: 690 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 断桥东墩', pos: { x: 2145, y: 685 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3345, y: 650 },
    finishRadius: 48,
    signs: [
      { x: 435, y: 530, title: '虚空断桥一区', hint: '无拱顶星海！连续挂住四座浮岩稳稳飞跃' },
      { x: 1790, y: 545, title: '钢刃神殿门', hint: '下穿钢勾 → 甩翻钢柱，直抵东岸桥墩！' },
      { x: 2625, y: 345, title: '虚空断桥二区', hint: '高空四连浮岩荡出极限弧线冲线！' },
    ],
    waterfalls: [
      { x: 995, topY: 610, width: 30 },
      { x: 2625, topY: 480, width: 30 },
    ],
    lanterns: [
      { x: 92, y: 644, hanging: false },
      { x: 1438, y: 704, hanging: false },
      { x: 1795, y: 418, hanging: true, chainLen: 26 },
      { x: 2098, y: 699, hanging: false },
      { x: 3285, y: 664, hanging: false },
    ],
    beams: [],
    arrows: [
      { x: 215, y: 645, angleDeg: -26 },
      { x: 1535, y: 705, angleDeg: 18 },
      { x: 2195, y: 700, angleDeg: -28 },
    ],
    stars: [
      { id: 1, x: 745, y: 355 },
      { id: 2, x: 1715, y: 795 },
      { id: 3, x: 2625, y: 335 },
    ],
    pads: [],
    rings: [
      { x: 875, y: 615, dx: 0.96, dy: -0.26, boost: 270 },
      { x: 1715, y: 825, dx: 0.91, dy: -0.41, boost: 280 },
      { x: 2745, y: 595, dx: 0.96, dy: -0.26, boost: 280 },
    ],
  };
}
