import { PixelTerrain, TerrainMat } from '../../engine/physics/PixelTerrain';
import {
  buildCavernShell,
  buildFinishCliff,
  buildFloatingCrag,
  buildPerch,
  buildStartCliff,
  buildWavyCeiling,
  carveTunnelSpine,
} from '../CourseBuilderUtils';
import { CourseData } from '../SandboxMap';

/**
 * 02 · 晨露跳台 (Dewdrop Bounces) — Tier: 简单 · Biome: emerald
 * Signature: Rhythm springboard meadow — wide sunlit arches with stepped grassy bounce-pad
 * terraces & tailwind boost rings so beginners feel instant soaring flow!
 */
export function buildTrackS02MeadowHops(headless = false): CourseData {
  const W = 2650;
  const H = 1160;
  const WATER = 1080;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 445],
      [420, 405],
      [820, 435],
      [1240, 392],
      [1680, 430],
      [2120, 398],
      [2595, 442],
    ],
    40
  );

  // Start terrace (y = 700, ceiling at x=300 is ~415 -> deltaY ~285 -> let's place start at y=650 so deltaY~220!)
  buildStartCliff(t, 650, 215, 130, 150);

  // Stepping bounce-pad terraces across the sunlit valley
  buildFloatingCrag(t, 520, 745, 195, 76, 150);
  buildFloatingCrag(t, 920, 685, 215, 84, 155); // CP 1
  buildFloatingCrag(t, 1340, 760, 210, 80, 155);
  buildFloatingCrag(t, 1755, 675, 215, 84, 155); // CP 2
  buildFloatingCrag(t, 2140, 750, 190, 74, 150);

  buildFinishCliff(t, 650, 235, 135, 165);

  t.bakeVisuals('emerald');

  return {
    id: 'track_s02_meadow_hops',
    name: '02 · 晨露跳台',
    description: '阶梯青草弹跳台与顺风加速环相连，落地即弹、起跳即荡，轻松感受高速节奏！',
    biome: 'emerald',
    medals: { gold: 13, silver: 20, bronze: 32 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 165, y: 635 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 露珠草台', pos: { x: 920, y: 670 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 晨风高坡', pos: { x: 1755, y: 660 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2475, y: 635 },
    finishRadius: 48,
    signs: [
      { x: 460, y: 615, title: '晨露弹跳台', hint: '踩上青草弹垫顺势出绳，借风环一路腾空！' },
      { x: 1340, y: 625, title: '连环加速', hint: '高飞抓顶收绳，吃满三颗空中星晶' },
    ],
    waterfalls: [
      { x: 715, topY: 425, width: 34 },
      { x: 1545, topY: 416, width: 38 },
      { x: 2295, topY: 420, width: 32 },
    ],
    lanterns: [
      { x: 100, y: 649, hanging: false },
      { x: 855, y: 684, hanging: false },
      { x: 1340, y: 405, hanging: true, chainLen: 26 },
      { x: 1690, y: 674, hanging: false },
      { x: 2410, y: 649, hanging: false },
    ],
    beams: [],
    arrows: [
      { x: 235, y: 650, angleDeg: -16 },
      { x: 985, y: 685, angleDeg: -14 },
      { x: 1825, y: 675, angleDeg: -18 },
    ],
    stars: [
      { id: 1, x: 715, y: 555 },
      { id: 2, x: 1340, y: 540 },
      { id: 3, x: 2140, y: 550 },
    ],
    pads: [
      { x: 520, y: 740, nx: 0.34, ny: -0.94, power: 580 },
      { x: 1340, y: 755, nx: 0.36, ny: -0.93, power: 590 },
      { x: 2140, y: 745, nx: 0.38, ny: -0.92, power: 585 },
    ],
    rings: [
      { x: 720, y: 600, dx: 0.96, dy: -0.26, boost: 250 },
      { x: 1550, y: 585, dx: 0.96, dy: -0.28, boost: 260 },
      { x: 2285, y: 580, dx: 0.95, dy: -0.31, boost: 250 },
    ],
  };
}

/**
 * 03 · 晶露滑廊 (Crystal Glide) — Tier: 简单 · Biome: crystal
 * Signature: Wide swooping bioluminescent gravity bowl — start high on the west crystal rim,
 * dive smoothly through a vast glowing cavern trough, and ride pendulum momentum up to the east ridge!
 */
export function buildTrackS03CrystalGlide(headless = false): CourseData {
  const W = 2750;
  const H = 1240;
  const WATER = 1160;
  const t = new PixelTerrain(W, H, WATER, headless);

  t.fillRect(0, 0, W, H - 80, TerrainMat.Dirt);

  // Vast smooth descending-then-ascending crystal gallery (radius 138..152px — super roomy!)
  carveTunnelSpine(t, [
    [175, 430, 142],
    [430, 470, 142],
    [740, 565, 146],
    [1060, 675, 150],
    [1385, 745, 154],
    [1720, 710, 150],
    [2045, 615, 146],
    [2340, 535, 144],
    [2565, 515, 146],
  ]);

  // Open water reflections under the mid trough (still plenty of ceiling to swing smoothly!)
  t.fillRect(1140, 860, 490, 380, TerrainMat.Air);

  // Start perch (y = 530, ceiling ~290 -> 240px clean hook!)
  buildPerch(t, 60, 530, 215, 140, 165);
  // CP 1 upper crystal shelf on the descent
  buildPerch(t, 845, 720, 195, 120, 165);
  // Friendly center floating stepping rock above the crystal pool
  buildFloatingCrag(t, 1385, 845, 165, 62, 160);
  // CP 2 ascending crystal balcony
  buildPerch(t, 1805, 745, 195, 125, 165);
  // Finish balcony
  buildPerch(t, 2455, 605, 240, 160, 175);

  t.bakeVisuals('crystal');

  return {
    id: 'track_s03_crystal_glide',
    name: '03 · 晶露滑廊',
    description: '宽阔流线型荧光晶碗：从西崖顺势俯冲借重力起速，一气呵成滑荡冲上东岸晶台',
    biome: 'crystal',
    medals: { gold: 14, silver: 21, bronze: 33 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 515 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 晶坡中站', pos: { x: 942, y: 705 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 升流晶台', pos: { x: 1902, y: 730 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2575, y: 590 },
    finishRadius: 48,
    signs: [
      { x: 460, y: 495, title: '荧光晶碗 · 顺坡起速', hint: '放长绳顺坡下荡，最低点收绳即可大幅提速！' },
      { x: 1385, y: 705, title: '晶泉碗底', hint: '借加速环冲刺攀升东岸高台' },
    ],
    waterfalls: [
      { x: 1265, topY: 585, width: 34 },
      { x: 1515, topY: 592, width: 34 },
    ],
    lanterns: [
      { x: 98, y: 529, hanging: false },
      { x: 885, y: 719, hanging: false },
      { x: 1385, y: 592, hanging: true, chainLen: 26 },
      { x: 1845, y: 744, hanging: false },
      { x: 2510, y: 604, hanging: false },
    ],
    beams: [
      { x: 640, topY: 420, bottomY: 660, width: 18 },
      { x: 2165, topY: 470, bottomY: 710, width: 18 },
    ],
    arrows: [
      { x: 240, y: 530, angleDeg: 14 },
      { x: 1005, y: 720, angleDeg: 10 },
      { x: 1965, y: 745, angleDeg: -22 },
    ],
    stars: [
      { id: 1, x: 615, y: 520 },
      { id: 2, x: 1385, y: 680 },
      { id: 3, x: 2210, y: 550 },
    ],
    pads: [
      { x: 1385, y: 840, nx: 0.42, ny: -0.91, power: 580 },
    ],
    rings: [
      { x: 1180, y: 690, dx: 0.97, dy: 0.24, boost: 240 },
      { x: 1620, y: 715, dx: 0.94, dy: -0.34, boost: 265 },
      { x: 2180, y: 585, dx: 0.94, dy: -0.34, boost: 255 },
    ],
  };
}

/**
 * 04 · 雪铃拱桥 (Snowbell Bridges) — Tier: 简单 · Biome: glacier
 * Signature: Three bright frosted viaduct arches over icy water with sturdy snow bridge piers
 * and high aurora vaults — clean, rhythmic arc-to-arc swinging!
 */
export function buildTrackS04SnowBridges(headless = false): CourseData {
  const W = 2800;
  const H = 1180;
  const WATER = 1100;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  // Three sweeping snow-capped viaduct arch domes overhead
  buildWavyCeiling(
    t,
    [
      [60, 440],
      [350, 380],
      [680, 455],
      [1040, 375],
      [1400, 460],
      [1760, 375],
      [2120, 455],
      [2460, 385],
      [2745, 435],
    ],
    42
  );

  // Start snow ledge (y = 655)
  buildStartCliff(t, 655, 220, 140, 155);

  // Bridge Pier 1 (flat snow deck + solid icy pillar down to water)
  t.fillRect(610, 745, 165, 360, TerrainMat.Dirt);
  t.fillRect(595, 745, 195, 42, TerrainMat.Dirt);
  t.fillRect(600, 580, 185, 163, TerrainMat.Air);

  // CP 1 Snow Bridge Deck
  buildFloatingCrag(t, 1085, 690, 215, 86, 160);

  // Central ornamental hanging ice bell (high enough to pass cleanly under or whip around!)
  t.fillCircle(1460, 520, 38, TerrainMat.Dirt);

  // CP 2 Snow Bridge Deck
  buildFloatingCrag(t, 1835, 690, 215, 86, 160);

  // Bridge Pier 3
  t.fillRect(2165, 745, 165, 360, TerrainMat.Dirt);
  t.fillRect(2150, 745, 195, 42, TerrainMat.Dirt);
  t.fillRect(2155, 580, 185, 163, TerrainMat.Air);

  // Finish snow sanctuary
  buildFinishCliff(t, 655, 240, 145, 165);

  t.bakeVisuals('glacier');

  return {
    id: 'track_s04_snow_bridges',
    name: '04 · 雪铃拱桥',
    description: '极光映照的三连雪桥穹顶：宽大雪墩落脚点与清脆冰拱，非常适合练习节奏连荡',
    biome: 'glacier',
    medals: { gold: 14, silver: 22, bronze: 34 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 165, y: 640 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 西桥雪台', pos: { x: 1085, y: 675 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 东桥雪台', pos: { x: 1835, y: 675 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2630, y: 640 },
    finishRadius: 48,
    signs: [
      { x: 420, y: 585, title: '雪铃三连拱', hint: '每座拱顶都很宽敞，尽情甩绳越过冰河！' },
      { x: 1460, y: 640, title: '冰铃中庭', hint: '从冰铃下方穿风环直飞，或绕顶取星' },
    ],
    waterfalls: [
      { x: 465, topY: 412, width: 34 },
      { x: 1460, topY: 552, width: 36 },
      { x: 2425, topY: 410, width: 34 },
    ],
    lanterns: [
      { x: 102, y: 654, hanging: false },
      { x: 692, y: 744, hanging: false },
      { x: 1025, y: 689, hanging: false },
      { x: 1775, y: 689, hanging: false },
      { x: 2248, y: 744, hanging: false },
      { x: 2565, y: 654, hanging: false },
    ],
    beams: [
      { x: 625, topY: 445, bottomY: 745, width: 16 },
      { x: 2310, topY: 445, bottomY: 745, width: 16 },
    ],
    arrows: [
      { x: 240, y: 655, angleDeg: -18 },
      { x: 1150, y: 690, angleDeg: -12 },
      { x: 1900, y: 690, angleDeg: -18 },
    ],
    stars: [
      { id: 1, x: 465, y: 545 },
      { id: 2, x: 1460, y: 645 },
      { id: 3, x: 2425, y: 545 },
    ],
    pads: [
      { x: 692, y: 740, nx: 0.34, ny: -0.94, power: 560 },
      { x: 2248, y: 740, nx: 0.36, ny: -0.93, power: 575 },
    ],
    rings: [
      { x: 880, y: 585, dx: 0.96, dy: -0.25, boost: 245 },
      { x: 1460, y: 685, dx: 0.98, dy: -0.18, boost: 260 },
      { x: 2045, y: 585, dx: 0.96, dy: -0.26, boost: 250 },
    ],
  };
}

/**
 * 05 · 花雨轻廊 (Petal Breeze) — Tier: 简单 · Biome: sakura
 * Signature: Peaceful cherry-blossom twilight pavilion with floating blossom islands,
 * wide sky-courtyard ceiling, and breezy double tailwind rings.
 */
export function buildTrackS05SakuraBreeze(headless = false): CourseData {
  const W = 2850;
  const H = 1200;
  const WATER = 1120;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 450],
      [480, 420],
      [920, 395],
      [1425, 435],
      [1930, 390],
      [2380, 425],
      [2795, 448],
    ],
    42
  );

  buildStartCliff(t, 665, 220, 140, 160);

  // Floating sakura garden islands (generous horizontal widths & safety stepping deck!)
  buildFloatingCrag(t, 565, 765, 190, 74, 155);
  buildFloatingCrag(t, 985, 675, 210, 86, 160); // CP 1
  // Ornamental hanging cherry-blossom lantern rock (high & centered, gentle wrap intro!)
  t.fillCircle(1425, 555, 36, TerrainMat.Dirt);
  buildFloatingCrag(t, 1425, 815, 200, 72, 160);
  buildFloatingCrag(t, 1875, 675, 210, 86, 160); // CP 2
  buildFloatingCrag(t, 2295, 760, 190, 74, 155);

  buildFinishCliff(t, 660, 240, 145, 165);

  t.bakeVisuals('sakura');

  return {
    id: 'track_s05_sakura_breeze',
    name: '05 · 花雨轻廊',
    description: '晚霞樱花飘落的轻松浮岛回廊：上下双路任选，借樱风加速环惬意飞驰',
    biome: 'sakura',
    medals: { gold: 15, silver: 22, bronze: 35 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 165, y: 650 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 落樱浮台', pos: { x: 985, y: 660 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 绯亭石阶', pos: { x: 1875, y: 660 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2675, y: 645 },
    finishRadius: 48,
    signs: [
      { x: 465, y: 625, title: '绯樱花雨廊', hint: '浮岛宽大好落脚，顺着灯笼方向流畅连发！' },
      { x: 1425, y: 690, title: '花影石灯', hint: '穿下层走稳，或绕石灯上方收星冲刺' },
    ],
    waterfalls: [
      { x: 775, topY: 412, width: 34 },
      { x: 2095, topY: 408, width: 34 },
    ],
    lanterns: [
      { x: 100, y: 664, hanging: false },
      { x: 920, y: 674, hanging: false },
      { x: 1425, y: 445, hanging: true, chainLen: 26 },
      { x: 1810, y: 674, hanging: false },
      { x: 2610, y: 659, hanging: false },
    ],
    beams: [
      { x: 940, topY: 405, bottomY: 675, width: 16 },
      { x: 1920, topY: 400, bottomY: 675, width: 16 },
    ],
    arrows: [
      { x: 240, y: 665, angleDeg: -16 },
      { x: 1050, y: 675, angleDeg: -12 },
      { x: 1940, y: 675, angleDeg: -16 },
    ],
    stars: [
      { id: 1, x: 775, y: 550 },
      { id: 2, x: 1425, y: 665 },
      { id: 3, x: 2095, y: 545 },
    ],
    pads: [
      { x: 565, y: 760, nx: 0.34, ny: -0.94, power: 565 },
      { x: 1425, y: 810, nx: 0.38, ny: -0.92, power: 585 },
      { x: 2295, y: 755, nx: 0.35, ny: -0.94, power: 575 },
    ],
    rings: [
      { x: 775, y: 600, dx: 0.96, dy: -0.26, boost: 250 },
      { x: 1650, y: 615, dx: 0.96, dy: -0.28, boost: 255 },
      { x: 2095, y: 595, dx: 0.96, dy: -0.26, boost: 255 },
    ],
  };
}

/**
 * 06 · 萤火初爆 (Ember Gate) — Tier: 简单 · Biome: volcano
 * Signature: Friendly introduction to grenade blast shortcuts! Wide warm foundry hall
 * with 2 orange fragile gunpowder gates that ALWAYS have an easy open lower swing bypass.
 */
export function buildTrackS06EmberGate(headless = false): CourseData {
  const W = 2800;
  const H = 1220;
  const WATER = 1140;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 435],
      [620, 415],
      [1400, 425],
      [2180, 412],
      [2745, 435],
    ],
    40
  );

  buildStartCliff(t, 665, 220, 145, 160);

  // Blast Gate 1: Fragile orange wall on upper direct shortcut + wide open lower bounce route!
  t.fillRect(665, 665, 220, 28, TerrainMat.Steel);
  t.fillRect(755, 420, 42, 245, TerrainMat.Fragile);
  buildFloatingCrag(t, 775, 865, 230, 68, 165);

  // CP 1 Forge Deck
  buildFloatingCrag(t, 1280, 690, 220, 90, 165);

  // Blast Gate 2: Fragile orange wall on upper direct shortcut + easy open lower arch!
  t.fillRect(1785, 675, 225, 28, TerrainMat.Steel);
  t.fillRect(1875, 420, 42, 255, TerrainMat.Fragile);
  buildFloatingCrag(t, 1895, 875, 235, 68, 165);

  // CP 2 Exit Deck
  buildFloatingCrag(t, 2245, 700, 185, 86, 160);

  buildFinishCliff(t, 665, 245, 150, 165);

  t.bakeVisuals('volcano');

  return {
    id: 'track_s06_ember_gate',
    name: '06 · 萤火初爆',
    description: '轻松入门手雷爆破赛道：两道火药砖墙可按 G 炸穿直飞，亦可从下方弹台稳健绕过',
    biome: 'volcano',
    medals: { gold: 15, silver: 23, bronze: 36 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 165, y: 650 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 暖炉中台', pos: { x: 1280, y: 675 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 炉门外台', pos: { x: 2245, y: 685 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2630, y: 650 },
    finishRadius: 48,
    signs: [
      { x: 560, y: 545, title: '初试爆破 · 按 G 扔雷', hint: '炸穿橙色火药墙直穿捷径，或走下方弹台稳过！' },
      { x: 1680, y: 545, title: '二号火药门', hint: '空中甩雷炸开砖墙，直接冲刺终点！' },
    ],
    waterfalls: [
      { x: 1030, topY: 425, width: 34 },
      { x: 2095, topY: 422, width: 34 },
    ],
    lanterns: [
      { x: 102, y: 664, hanging: false },
      { x: 1215, y: 689, hanging: false },
      { x: 1545, y: 428, hanging: true, chainLen: 26 },
      { x: 2195, y: 699, hanging: false },
      { x: 2565, y: 664, hanging: false },
    ],
    beams: [],
    arrows: [
      { x: 240, y: 665, angleDeg: -16 },
      { x: 1350, y: 690, angleDeg: -14 },
      { x: 2305, y: 700, angleDeg: -16 },
    ],
    stars: [
      { id: 1, x: 775, y: 770 },
      { id: 2, x: 1545, y: 560 },
      { id: 3, x: 1895, y: 775 },
    ],
    pads: [
      { x: 775, y: 860, nx: 0.36, ny: -0.93, power: 585 },
      { x: 1895, y: 870, nx: 0.36, ny: -0.93, power: 590 },
    ],
    rings: [
      { x: 1045, y: 575, dx: 0.96, dy: -0.26, boost: 250 },
      { x: 2095, y: 580, dx: 0.96, dy: -0.26, boost: 255 },
    ],
  };
}
