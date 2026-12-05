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
 * 08 · 翠瀑双道 (Twin Falls Split) — Tier: 容易 · Biome: emerald
 * Signature: Split upper/lower waterfall routes — safe breezy lower valley with springboards,
 * or exhilarating high-speed upper canopy arch packed with boost rings & bonus stars!
 */
export function buildTrackE02TwinFalls(headless = false): CourseData {
  const W = 2950;
  const H = 1260;
  const WATER = 1180;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 405],
      [420, 355],
      [980, 320],
      [1520, 340],
      [2060, 325],
      [2520, 370],
      [2895, 415],
    ],
    42
  );

  // Start cliff (y = 625, ceiling at x=300 ~370 -> ~240px clean hook!)
  buildStartCliff(t, 625, 215, 145, 160);

  // Split 1: Horizontal central stone bridge dividing Upper Canopy (y ~ 340..610) & Lower Falls (y ~ 695..950)
  t.fillCapsule(610, 650, 1085, 650, 42, TerrainMat.Dirt);
  buildFloatingCrag(t, 845, 895, 210, 68, 165); // Lower safety deck with bounce pad

  // CP 1 Reunification Island
  buildFloatingCrag(t, 1345, 690, 200, 88, 165);

  // Split 2: Twin stacked rock islands creating high/mid/low weaving choices!
  t.fillCapsule(1685, 625, 2175, 645, 44, TerrainMat.Dirt);
  buildFloatingCrag(t, 1930, 890, 210, 68, 165);

  // CP 2 Eastern Terrace
  buildFloatingCrag(t, 2395, 680, 185, 84, 160);

  buildFinishCliff(t, 635, 235, 150, 170);

  t.bakeVisuals('emerald');

  return {
    id: 'track_e02_twin_falls',
    name: '08 · 翠瀑双道',
    description: '上下双层瀑布分叉赛道：下路弹垫求稳、上路穹顶风环竞速，自由选择冲线节奏',
    biome: 'emerald',
    medals: { gold: 16, silver: 24, bronze: 38 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 610 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 汇流岩台', pos: { x: 1345, y: 675 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 东瀑石桥', pos: { x: 2395, y: 665 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2775, y: 620 },
    finishRadius: 48,
    signs: [
      { x: 465, y: 550, title: '翠瀑双道分叉', hint: '上路吃环冲金牌，下路借弹垫稳步穿越！' },
      { x: 1585, y: 540, title: '二段双拱', hint: '保持高空惯性贴顶飞跃，直落终点台' },
    ],
    waterfalls: [
      { x: 845, topY: 682, width: 42 },
      { x: 1930, topY: 672, width: 44 },
      { x: 2565, topY: 382, width: 34 },
    ],
    lanterns: [
      { x: 98, y: 624, hanging: false },
      { x: 1280, y: 689, hanging: false },
      { x: 1930, y: 342, hanging: true, chainLen: 26 },
      { x: 2340, y: 679, hanging: false },
      { x: 2710, y: 634, hanging: false },
    ],
    beams: [
      { x: 645, topY: 350, bottomY: 610, width: 16 },
      { x: 2145, topY: 345, bottomY: 605, width: 16 },
    ],
    arrows: [
      { x: 235, y: 625, angleDeg: -22 },
      { x: 1410, y: 690, angleDeg: -18 },
      { x: 2450, y: 680, angleDeg: -18 },
    ],
    stars: [
      { id: 1, x: 845, y: 490 },
      { id: 2, x: 1930, y: 475 },
      { id: 3, x: 1930, y: 785 },
    ],
    pads: [
      { x: 845, y: 890, nx: 0.38, ny: -0.92, power: 610 },
      { x: 1930, y: 885, nx: 0.38, ny: -0.92, power: 610 },
    ],
    rings: [
      { x: 845, y: 515, dx: 0.98, dy: -0.18, boost: 265 },
      { x: 1930, y: 505, dx: 0.98, dy: -0.18, boost: 270 },
    ],
  };
}

/**
 * 09 · 冰阶天梯 (Glacier Stairway) — Tier: 容易 · Biome: glacier
 * Signature: Diagonal ascending snow-cavern staircase climbing smoothly from deep ice cave
 * up to the sunlit aurora glacier summit — gentle upward 45° chaining!
 */
export function buildTrackE03IceSteps(headless = false): CourseData {
  const W = 2850;
  const H = 1520;
  const WATER = 1440;
  const t = new PixelTerrain(W, H, WATER, headless);

  t.fillRect(0, 0, W, H - 80, TerrainMat.Dirt);

  // Sweeping diagonal ascending staircase tunnel (radius 118..134px — roomy & super readable!)
  carveTunnelSpine(t, [
    [180, 1180, 132],
    [450, 1135, 124],
    [740, 1020, 122],
    [1045, 915, 124],
    [1345, 815, 126],
    [1645, 695, 124],
    [1945, 575, 124],
    [2245, 455, 126],
    [2535, 415, 132],
    [2675, 415, 132],
  ]);

  // Dramatic icy chasms beneath steps 2 and 4
  t.fillRect(540, 1140, 320, 380, TerrainMat.Air);
  t.fillRect(1425, 860, 360, 660, TerrainMat.Air);

  // Start perch (y = 1245, ceiling ~1035 -> 210px clean 45° hook!)
  buildPerch(t, 60, 1245, 210, 140, 165);
  // Step 1 ledge
  buildPerch(t, 920, 1005, 195, 110, 160); // CP 1
  // Step 2 high ice ledge
  buildPerch(t, 1805, 675, 195, 110, 160); // CP 2
  // Summit finish hall
  buildPerch(t, 2500, 505, 295, 165, 175);

  // Decorative high-bounce steel accent ledges along upper walls
  t.fillRect(675, 880, 72, 24, TerrainMat.Steel);
  t.fillRect(1570, 560, 72, 24, TerrainMat.Steel);

  t.bakeVisuals('glacier');

  return {
    id: 'track_e03_ice_steps',
    name: '09 · 冰阶天梯',
    description: '斜向盘升的极地冰阶长廊：循序渐进练习连续 45° 上攀、弹垫起跳与收绳爬升',
    biome: 'glacier',
    medals: { gold: 17, silver: 25, bronze: 39 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 145, y: 1230 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 冰阶一庭', pos: { x: 1018, y: 990 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 霜云高阶', pos: { x: 1902, y: 660 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2665, y: 490 },
    finishRadius: 48,
    signs: [
      { x: 455, y: 1120, title: '斜攀天梯', hint: '斜上 45° 连续挂顶收绳，轻松登上高阶！' },
      { x: 1445, y: 790, title: '风环助升', hint: '顺风环斜冲，一鼓作气直达极光峰顶' },
    ],
    waterfalls: [
      { x: 700, topY: 912, width: 34 },
      { x: 1610, topY: 590, width: 38 },
    ],
    lanterns: [
      { x: 98, y: 1244, hanging: false },
      { x: 960, y: 1004, hanging: false },
      { x: 1345, y: 695, hanging: true, chainLen: 26 },
      { x: 1845, y: 674, hanging: false },
      { x: 2575, y: 504, hanging: false },
    ],
    beams: [
      { x: 1190, topY: 740, bottomY: 965, width: 18 },
      { x: 2110, topY: 385, bottomY: 605, width: 18 },
    ],
    arrows: [
      { x: 235, y: 1245, angleDeg: -26 },
      { x: 1075, y: 1005, angleDeg: -28 },
      { x: 1965, y: 675, angleDeg: -24 },
    ],
    stars: [
      { id: 1, x: 740, y: 995 },
      { id: 2, x: 1585, y: 695 },
      { id: 3, x: 2265, y: 435 },
    ],
    pads: [
      { x: 435, y: 1218, nx: 0.45, ny: -0.89, power: 580 },
      { x: 1065, y: 1000, nx: 0.45, ny: -0.89, power: 585 },
    ],
    rings: [
      { x: 735, y: 1015, dx: 0.91, dy: -0.41, boost: 260 },
      { x: 1635, y: 700, dx: 0.91, dy: -0.41, boost: 270 },
      { x: 2225, y: 465, dx: 0.95, dy: -0.31, boost: 255 },
    ],
  };
}

/**
 * 10 · 樱柱回廊 (Sakura Pillars) — Tier: 容易 · Biome: sakura
 * Signature: Spacious twilight temple corridor with 4 cleanly spaced wrap pillars
 * designed to teach crisp, joyous 90°-180° rope corner wrapping without tight-tunnel stress!
 */
export function buildTrackE04SakuraPillars(headless = false): CourseData {
  const W = 3000;
  const H = 1240;
  const WATER = 1160;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 415],
      [600, 390],
      [1200, 405],
      [1800, 390],
      [2400, 405],
      [2945, 420],
    ],
    40
  );

  buildStartCliff(t, 645, 210, 145, 160);

  // Pillar 1: Hanging upper cherry-shrine stone block (go under & wrap up, or skim below!)
  t.fillRect(590, 400, 74, 240, TerrainMat.Dirt);
  t.fillCircle(627, 642, 37, TerrainMat.Dirt);

  // Pillar 2: Mid floating circular shrine pillar
  t.fillCircle(945, 650, 46, TerrainMat.Dirt);

  // CP 1 Temple Ledge
  buildFloatingCrag(t, 1300, 705, 195, 86, 160);

  // Pillar 3: Rising stalagmite pillar from below (swing over & wrap!)
  t.fillRect(1660, 685, 74, 475, TerrainMat.Dirt);
  t.fillCircle(1697, 685, 37, TerrainMat.Dirt);

  // Pillar 4: Hanging upper stone block paired with mid-air floating orb
  t.fillRect(1975, 400, 76, 225, TerrainMat.Dirt);
  t.fillCircle(2013, 628, 38, TerrainMat.Dirt);

  // CP 2 Lantern Perch
  buildFloatingCrag(t, 2325, 700, 190, 86, 160);

  // Final celebratory twin-pillar arch before finish
  t.fillCircle(2565, 595, 36, TerrainMat.Dirt);

  buildFinishCliff(t, 645, 235, 150, 165);

  t.bakeVisuals('sakura');

  return {
    id: 'track_e04_sakura_pillars',
    name: '10 · 樱柱回廊',
    description: '宽敞古刹石柱回廊：悬垂石墩、浮岩与升柱错落排布，畅快体验绳索绕角甩飞！',
    biome: 'sakura',
    medals: { gold: 17, silver: 26, bronze: 40 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 630 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 樱柱中庭', pos: { x: 1300, y: 690 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 灯廊尽头', pos: { x: 2325, y: 685 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2825, y: 630 },
    finishRadius: 48,
    signs: [
      { x: 470, y: 585, title: '樱柱绕角教学', hint: '让绳索贴上石柱棱角自动缠绕，借离心力猛甩出去！' },
      { x: 1845, y: 560, title: '高低交替柱阵', hint: '翻过升柱 → 穿下悬柱，一套连招丝滑不断速' },
    ],
    waterfalls: [
      { x: 785, topY: 402, width: 34 },
      { x: 2170, topY: 404, width: 36 },
    ],
    lanterns: [
      { x: 98, y: 644, hanging: false },
      { x: 1240, y: 704, hanging: false },
      { x: 1697, y: 406, hanging: true, chainLen: 26 },
      { x: 2265, y: 699, hanging: false },
      { x: 2765, y: 644, hanging: false },
    ],
    beams: [
      { x: 1120, topY: 400, bottomY: 960, width: 16 },
      { x: 2450, topY: 405, bottomY: 960, width: 16 },
    ],
    arrows: [
      { x: 235, y: 645, angleDeg: 14 },
      { x: 1365, y: 705, angleDeg: -22 },
      { x: 2385, y: 700, angleDeg: -16 },
    ],
    stars: [
      { id: 1, x: 945, y: 530 },
      { id: 2, x: 1697, y: 575 },
      { id: 3, x: 2565, y: 720 },
    ],
    pads: [
      { x: 1697, y: 645, nx: 0.42, ny: -0.91, power: 560 },
    ],
    rings: [
      { x: 630, y: 760, dx: 0.94, dy: -0.34, boost: 255 },
      { x: 2015, y: 745, dx: 0.95, dy: -0.31, boost: 265 },
    ],
  };
}

/**
 * 11 · 熔炉跳炉 (Magma Vaults) — Tier: 容易 · Biome: volcano
 * Signature: Three grand glowing foundry chambers linked by steel archways & optional fragile
 * gunpowder doors over bubbling magma, with generous safety decks and bounce launches!
 */
export function buildTrackE05LavaVault(headless = false): CourseData {
  const W = 3050;
  const H = 1280;
  const WATER = 1195;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 415],
      [520, 375],
      [1020, 425],
      [1540, 365],
      [2060, 425],
      [2560, 375],
      [2995, 420],
    ],
    42
  );

  buildStartCliff(t, 650, 215, 150, 165);

  // Chamber 1 divider: Steel arch + blastable upper window + wide lower arch
  t.fillRect(685, 650, 230, 28, TerrainMat.Steel);
  t.fillRect(775, 405, 42, 245, TerrainMat.Fragile);
  buildFloatingCrag(t, 795, 895, 220, 72, 165);

  // CP 1 Foundry Balcony
  buildFloatingCrag(t, 1185, 690, 200, 88, 165);

  // Chamber 2: Central steel forge anvil with twin fragile blast shutters & clean top sky bypass!
  t.fillRect(1560, 575, 310, 26, TerrainMat.Steel);
  t.fillRect(1560, 805, 310, 26, TerrainMat.Steel);
  t.fillRect(1695, 601, 44, 204, TerrainMat.Fragile);
  // Carve big bright vault cleanly above y=575 so rope-only players sail right over effortlessly!
  t.fillCapsule(1460, 445, 1970, 445, 105, TerrainMat.Air);

  // CP 2 East Forge Balcony
  buildFloatingCrag(t, 2095, 690, 200, 88, 165);

  // Chamber 3 divider: Final blast shutter with open lower springboard catapult
  t.fillRect(2415, 665, 200, 28, TerrainMat.Steel);
  t.fillRect(2495, 400, 44, 265, TerrainMat.Fragile);
  buildFloatingCrag(t, 2515, 900, 210, 72, 165);

  buildFinishCliff(t, 650, 245, 155, 170);

  t.bakeVisuals('volcano');

  return {
    id: 'track_e05_lava_vault',
    name: '11 · 熔炉跳炉',
    description: '三座巨型熔岩锻造大厅：既可全程按 G 连爆火药闸门直冲，也能借钢拱弹台稳健飞越',
    biome: 'volcano',
    medals: { gold: 18, silver: 27, bronze: 42 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 160, y: 635 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 一号熔台', pos: { x: 1185, y: 675 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 锻砧东台', pos: { x: 2095, y: 675 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2875, y: 635 },
    finishRadius: 48,
    signs: [
      { x: 565, y: 540, title: '一号火药闸门', hint: '按 G 炸穿直飞，或落下方弹台高跳越过！' },
      { x: 1715, y: 475, title: '双层钢砧大厅', hint: '上方顺风环速穿，或炸开中层砖门抢星' },
    ],
    waterfalls: [
      { x: 1005, topY: 422, width: 34 },
      { x: 2295, topY: 418, width: 36 },
    ],
    lanterns: [
      { x: 98, y: 649, hanging: false },
      { x: 1125, y: 689, hanging: false },
      { x: 1715, y: 601, hanging: true, chainLen: 22 },
      { x: 2035, y: 689, hanging: false },
      { x: 2810, y: 649, hanging: false },
    ],
    beams: [
      { x: 1575, topY: 601, bottomY: 805, width: 16 },
      { x: 1855, topY: 601, bottomY: 805, width: 16 },
    ],
    arrows: [
      { x: 235, y: 650, angleDeg: -16 },
      { x: 1250, y: 690, angleDeg: -20 },
      { x: 2160, y: 690, angleDeg: -14 },
    ],
    stars: [
      { id: 1, x: 795, y: 785 },
      { id: 2, x: 1765, y: 705 },
      { id: 3, x: 2515, y: 790 },
    ],
    pads: [
      { x: 795, y: 890, nx: 0.36, ny: -0.93, power: 605 },
      { x: 2515, y: 895, nx: 0.36, ny: -0.93, power: 615 },
    ],
    rings: [
      { x: 1715, y: 465, dx: 0.98, dy: 0.14, boost: 265 },
      { x: 2310, y: 565, dx: 0.96, dy: -0.26, boost: 260 },
    ],
  };
}

/**
 * 12 · 星河折返 (Astral Arc) — Tier: 容易 · Biome: abyss
 * Signature: Accessible, breathtaking first journey into the Starry Abyss biome!
 * Sweeping grand starlight vault with glowing floating obsidian islands spaced comfortably
 * for joyous chain-hooking under the crimson astral eclipse.
 */
export function buildTrackE06AstralArc(headless = false): CourseData {
  const W = 2950;
  const H = 1280;
  const WATER = 1200;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  // High starlit cathedral dome on left & right, opening into a dramatic starlight skylight in the middle!
  buildWavyCeiling(
    t,
    [
      [60, 425],
      [420, 385],
      [820, 345],
      [1120, 260],
      [1475, 225],
      [1830, 260],
      [2130, 345],
      [2530, 385],
      [2895, 425],
    ],
    40
  );

  buildStartCliff(t, 645, 215, 145, 165);

  // Stepping starlight islands & mid-air grapple anchors (comfortably spaced ~230..255px apart!)
  buildGrappleIsland(t, 560, 575, 46, false);
  buildFloatingCrag(t, 825, 760, 185, 78, 160);
  buildFloatingCrag(t, 1175, 685, 195, 86, 165); // CP 1

  // Grand central astral skylight: 3 generous floating grapple islands arching across the starry sky!
  buildGrappleIsland(t, 1435, 535, 48, true);
  buildGrappleIsland(t, 1675, 490, 48, true);
  buildGrappleIsland(t, 1915, 555, 48, false);
  // Forgiving lower safety island right beneath the skylight
  buildFloatingCrag(t, 1675, 875, 220, 74, 175);

  buildFloatingCrag(t, 2205, 695, 195, 86, 165); // CP 2
  buildGrappleIsland(t, 2495, 575, 44, false);

  buildFinishCliff(t, 645, 240, 150, 170);

  t.bakeVisuals('abyss');

  return {
    id: 'track_e06_astral_arc',
    name: '12 · 星河折返',
    description: '初探暗夜星渊的星穹大厅：高悬浮岛与钢芯星岩串联起华丽弧线，体验空中接力荡！',
    biome: 'abyss',
    medals: { gold: 18, silver: 27, bronze: 42 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 630 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 星穹西台', pos: { x: 1175, y: 670 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 星穹东台', pos: { x: 2205, y: 680 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2775, y: 630 },
    finishRadius: 48,
    signs: [
      { x: 460, y: 550, title: '星渊浮岛初体验', hint: '抓钩挂住浮岩或钢芯星石，荡出大圆弧飞向对岸！' },
      { x: 1675, y: 745, title: '星河天窗', hint: '串联三座悬浮星石高空飞驰，失手也有底岛弹垫兜底' },
    ],
    waterfalls: [
      { x: 1435, topY: 575, width: 32 },
      { x: 1915, topY: 595, width: 32 },
    ],
    lanterns: [
      { x: 98, y: 644, hanging: false },
      { x: 1115, y: 684, hanging: false },
      { x: 1675, y: 245, hanging: true, chainLen: 32 },
      { x: 2145, y: 694, hanging: false },
      { x: 2715, y: 644, hanging: false },
    ],
    beams: [],
    arrows: [
      { x: 235, y: 645, angleDeg: -22 },
      { x: 1240, y: 685, angleDeg: -28 },
      { x: 2265, y: 695, angleDeg: -20 },
    ],
    stars: [
      { id: 1, x: 560, y: 465 },
      { id: 2, x: 1675, y: 380 },
      { id: 3, x: 2495, y: 465 },
    ],
    pads: [
      { x: 825, y: 755, nx: 0.36, ny: -0.93, power: 580 },
      { x: 1675, y: 870, nx: 0.42, ny: -0.91, power: 625 },
    ],
    rings: [
      { x: 995, y: 620, dx: 0.96, dy: -0.26, boost: 250 },
      { x: 1675, y: 635, dx: 0.98, dy: -0.18, boost: 275 },
    ],
  };
}
