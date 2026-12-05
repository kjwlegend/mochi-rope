import { PixelTerrain, TerrainMat } from '../../engine/physics/PixelTerrain';
import {
  buildCavernShell,
  buildFinishCliff,
  buildFloatingCrag,
  buildGrappleIsland,
  buildPerch,
  buildStartCliff,
  carveTunnelSpine,
} from '../CourseBuilderUtils';
import { CourseData } from '../SandboxMap';

/**
 * 26 · 极寒绝壁 (Frozen Chimneys) — Tier: 地狱 · Biome: glacier
 * Signature: Relentless Triple-Chimney Ice Spire (2950 x 1780)!
 * Three narrow 255px steel-baffled vertical glacier chimneys joined by razor-thin ice bridges
 * and steep steel-jaw plunges over freezing abysses.
 */
export function buildTrackH02GlacierSpire(headless = false): CourseData {
  const W = 2950;
  const H = 1780;
  const WATER = 1695;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  t.fillRect(55, 88, W - 110, 1525, TerrainMat.Dirt);

  // Start pocket at bottom-left (y = 1490, ceiling ~1310 -> 180px instant 45° hook!)
  t.fillRect(65, 1315, 250, 175, TerrainMat.Air);
  t.fillRect(55, 1490, 210, 165, TerrainMat.Dirt);
  t.fillRect(265, 1490, 260, 290, TerrainMat.Air);

  // CHIMNEY 1: Narrow Z-baffled ascent (x: 280..540, y: 245..1510 — 260px wide!)
  t.fillRect(280, 245, 260, 1280, TerrainMat.Air);
  t.fillRect(268, 1185, 96, 30, TerrainMat.Steel);
  t.fillRect(450, 945, 102, 30, TerrainMat.Steel);
  t.fillRect(268, 695, 96, 30, TerrainMat.Steel);
  t.fillRect(450, 445, 102, 30, TerrainMat.Steel);

  // Razor High Ice Bridge 1 -> Steep Plunge Chute (x: 420..1240)
  carveTunnelSpine(t, [
    [415, 315, 100],
    [685, 295, 80],
    [935, 345, 78],
    [1105, 595, 80],
    [1145, 965, 84],
    [1185, 1345, 96],
  ]);
  // Steel jaw along plunge 1
  t.fillRect(1025, 695, 38, 125, TerrainMat.Steel);
  t.fillRect(1185, 895, 38, 125, TerrainMat.Steel);

  // CP 1: Summit of Chimney 1
  buildPerch(t, 565, 395, 125, 62, 138);

  // Open abyss under Chimney 2 base
  t.fillRect(1145, 1425, 480, 355, TerrainMat.Air);

  // CP 2: Base of Chimney 2
  buildPerch(t, 1085, 1435, 130, 66, 145);

  // CHIMNEY 2: Narrow Z-baffled ascent (x: 1270..1530, y: 245..1470 — 260px wide!)
  t.fillRect(1270, 245, 260, 1245, TerrainMat.Air);
  t.fillCapsule(1185, 1345, 1400, 1345, 96, TerrainMat.Air);
  t.fillRect(1438, 1135, 102, 30, TerrainMat.Steel);
  t.fillRect(1258, 885, 96, 30, TerrainMat.Steel);
  t.fillRect(1438, 635, 102, 30, TerrainMat.Steel);
  t.fillRect(1258, 395, 96, 30, TerrainMat.Steel);

  // Razor High Ice Bridge 2 -> Steep Plunge 2 -> Chimney 3 Base
  carveTunnelSpine(t, [
    [1405, 305, 100],
    [1695, 285, 80],
    [1945, 355, 78],
    [2065, 685, 82],
    [2095, 1145, 88],
    [2155, 1355, 98],
  ]);

  // CP 3: Base of Chimney 3
  buildPerch(t, 2035, 1445, 130, 66, 145);
  t.fillRect(2125, 1435, 420, 345, TerrainMat.Air);

  // CHIMNEY 3: Final Razor Sprint Ascent (x: 2235..2490, y: 240..1460 — 255px wide!)
  t.fillRect(2235, 240, 255, 1240, TerrainMat.Air);
  t.fillCapsule(2155, 1355, 2365, 1355, 96, TerrainMat.Air);
  t.fillRect(2222, 1105, 98, 30, TerrainMat.Steel);
  t.fillRect(2402, 835, 98, 30, TerrainMat.Steel);
  t.fillRect(2222, 565, 98, 30, TerrainMat.Steel);
  t.fillRect(2402, 355, 94, 28, TerrainMat.Steel);

  // Summit Finish Glacier Crown (x: 2565..2895, y = 395)
  carveTunnelSpine(t, [
    [2365, 295, 105],
    [2695, 305, 118],
  ]);
  buildPerch(t, 2590, 395, 295, 165, 165);

  t.bakeVisuals('glacier');

  return {
    id: 'track_h02_glacier_spire',
    name: '26 · 极寒绝壁',
    description: '三连极窄交错钢齿冰井 + 剃刀高空冰桥 + 钢牙垂直俯冲，攀井极限体能考验！',
    biome: 'glacier',
    medals: { gold: 29, silver: 42, bronze: 62 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 108, y: 1475 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 一号冰巅', pos: { x: 628, y: 380 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 二号井底', pos: { x: 1150, y: 1420 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 三号井底', pos: { x: 2100, y: 1430 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2760, y: 380 },
    finishRadius: 48,
    signs: [
      { x: 410, y: 1320, title: '① 一号锯齿冰井', hint: '极窄 260px Z 字钢板井，精准借壁反弹急速拉升！' },
      { x: 1400, y: 1020, title: '② 二号冰渊井', hint: '反手交替 45° 接绳穿越四层钢齿' },
      { x: 2362, y: 720, title: '③ 终极绝壁井', hint: '最后四道钢障，登顶即封神！' },
    ],
    waterfalls: [
      { x: 410, topY: 245, width: 38 },
      { x: 1400, topY: 245, width: 38 },
      { x: 2362, topY: 242, width: 38 },
    ],
    lanterns: [
      { x: 92, y: 1489, hanging: false },
      { x: 590, y: 394, hanging: false },
      { x: 1112, y: 1434, hanging: false },
      { x: 1400, y: 252, hanging: true, chainLen: 26 },
      { x: 2062, y: 1444, hanging: false },
      { x: 2665, y: 394, hanging: false },
    ],
    beams: [
      { x: 315, topY: 255, bottomY: 1510, width: 15 },
      { x: 505, topY: 255, bottomY: 1510, width: 15 },
      { x: 1305, topY: 255, bottomY: 1475, width: 15 },
      { x: 1495, topY: 255, bottomY: 1475, width: 15 },
      { x: 2268, topY: 250, bottomY: 1465, width: 15 },
      { x: 2456, topY: 250, bottomY: 1465, width: 15 },
    ],
    arrows: [
      { x: 225, y: 1490, angleDeg: -62 },
      { x: 660, y: 395, angleDeg: 0 },
      { x: 1185, y: 1435, angleDeg: -56 },
      { x: 2135, y: 1445, angleDeg: -58 },
    ],
    stars: [
      { id: 1, x: 410, y: 815 },
      { id: 2, x: 1400, y: 765 },
      { id: 3, x: 2362, y: 695 },
    ],
    pads: [],
    rings: [
      { x: 410, y: 1065, dx: 0, dy: -1, boost: 270 },
      { x: 1400, y: 1005, dx: 0, dy: -1, boost: 275 },
      { x: 2362, y: 970, dx: 0, dy: -1, boost: 280 },
    ],
  };
}

/**
 * 27 · 熔核死廊 (Inferno Corridor) — Tier: 地狱 · Biome: volcano
 * Signature: Hardcore lava speed-blast marathon (3650 x 1540)!
 * Razor narrow volcanic tube -> twin steel-jaw fragile blast bunkers -> magma-pit steel C-hook wrap ->
 * volcanic exhaust shaft escape -> final open-magma floating steel-anvil leap!
 */
export function buildTrackH03MagmaGauntlet(headless = false): CourseData {
  const W = 3650;
  const H = 1540;
  const WATER = 1455;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  t.fillRect(55, 88, W - 110, 1310, TerrainMat.Dirt);

  // Open molten magma underneath Sections 2 & 4
  t.fillRect(1080, 1085, 1340, 455, TerrainMat.Air);
  t.fillRect(2840, 720, 720, 820, TerrainMat.Air);

  // SECTION 1: Razor Volcanic Tube (x: 145..1060, radius 76..80px)
  carveTunnelSpine(t, [
    [145, 920, 92],
    [350, 895, 78],
    [560, 775, 76],
    [785, 935, 76],
    [1015, 855, 86],
  ]);
  t.fillRect(730, 990, 115, 550, TerrainMat.Air); // Magma trap under dip!
  buildPerch(t, 55, 995, 165, 185, 145);

  // SECTION 2: Steel-Jaw Blast Bunker + Magma C-Hook Vault (x: 1060..2260)
  t.fillRect(1060, 560, 1215, 540, TerrainMat.Air);
  for (let x = 1070; x <= 2265; x += 48) {
    t.fillCircle(x, 560 + Math.sin(x * 0.015) * 14, 28, TerrainMat.Dirt);
  }

  // CP 1 Compact Perch
  buildPerch(t, 1030, 945, 125, 68, 140);

  // Twin-layer blast steel bunker (x: 1295..1690) — middle fragile shortcut + tight upper wrap pass!
  t.fillRect(1295, 735, 395, 26, TerrainMat.Steel);
  t.fillRect(1295, 955, 395, 26, TerrainMat.Steel);
  t.fillRect(1405, 761, 38, 194, TerrainMat.Fragile);
  t.fillRect(1560, 761, 38, 194, TerrainMat.Fragile);
  // Hanging steel jaw directly above bunker so upper bypass is razor-tight!
  t.fillRect(1475, 555, 42, 115, TerrainMat.Steel);

  // Interlocking Magma Steel C-Hook Baffle (x: 1855..2060)
  t.fillRect(1865, 555, 60, 325, TerrainMat.Dirt);
  t.fillRect(1830, 845, 125, 34, TerrainMat.Steel);
  t.fillCircle(2065, 795, 34, TerrainMat.Dirt);

  // SECTION 3: Volcanic Steel Exhaust Shaft (x: 2275..2545, y: 235..1065 — 270px wide!)
  t.fillRect(2275, 235, 270, 845, TerrainMat.Air);
  t.fillCapsule(2195, 925, 2395, 925, 98, TerrainMat.Air);
  t.fillRect(2262, 755, 105, 30, TerrainMat.Steel);
  t.fillRect(2448, 565, 108, 30, TerrainMat.Steel);
  t.fillRect(2262, 375, 105, 30, TerrainMat.Steel);

  // CP 2 Exhaust Shaft Base (sculpted AFTER shaft entry carve so footing stays rock-solid!)
  buildPerch(t, 2115, 965, 125, 68, 140);

  // CP 3 Summit Rim
  carveTunnelSpine(t, [
    [2410, 295, 106],
    [2755, 315, 108],
  ]);
  buildPerch(t, 2615, 405, 125, 62, 145);

  // SECTION 4: Open-Magma Anvil Dive + Final Fragile Blast Gate -> Finish!
  t.fillRect(2840, 150, 755, 1390, TerrainMat.Air);
  buildGrappleIsland(t, 2985, 535, 38, true);
  buildGrappleIsland(t, 3210, 445, 38, true);
  // Optional fragile blast curtain guarding direct line into finish (open below & above!)
  t.fillRect(3345, 560, 34, 155, TerrainMat.Fragile);
  t.fillRect(3310, 715, 104, 24, TerrainMat.Steel);

  buildFinishCliff(t, 760, 185, 165, 165);

  t.bakeVisuals('volcano');

  return {
    id: 'track_h03_magma_gauntlet',
    name: '27 · 熔核死廊',
    description: '高危爆破地狱马拉松：剃刀熔岩管、钢牙双爆堡、岩浆 C 型钢钩、火山排气井与虚空钢砧冲刺！',
    biome: 'volcano',
    medals: { gold: 30, silver: 44, bronze: 64 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 135, y: 980 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 熔堡西口', pos: { x: 1092, y: 930 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 排井底座', pos: { x: 2178, y: 950 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 熔核峰沿', pos: { x: 2678, y: 390 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3500, y: 745 },
    finishRadius: 48,
    signs: [
      { x: 430, y: 880, title: '① 剃刀熔岩管', hint: '极窄低顶，谨防中段岩浆陷阱！' },
      { x: 1495, y: 695, title: '② 钢牙双爆堡', hint: '中层按 G 极速连爆，或顶缝极限绕钢牙！' },
      { x: 2410, y: 655, title: '③ 排气钢齿井 ↑', hint: '四段高速交错壁弹冲出火山口' },
      { x: 3110, y: 355, title: '④ 熔海孤砧', hint: '双钢砧盲甩，炸门或飞越直落终点！' },
    ],
    waterfalls: [
      { x: 1215, topY: 565, width: 32 },
      { x: 2410, topY: 235, width: 40 },
      { x: 3210, topY: 480, width: 30 },
    ],
    lanterns: [
      { x: 88, y: 994, hanging: false },
      { x: 1060, y: 944, hanging: false },
      { x: 1495, y: 761, hanging: true, chainLen: 20 },
      { x: 2145, y: 964, hanging: false },
      { x: 2410, y: 242, hanging: true, chainLen: 26 },
      { x: 2645, y: 404, hanging: false },
      { x: 3440, y: 759, hanging: false },
    ],
    beams: [
      { x: 1310, topY: 761, bottomY: 955, width: 15 },
      { x: 1675, topY: 761, bottomY: 955, width: 15 },
      { x: 2305, topY: 245, bottomY: 1070, width: 15 },
      { x: 2515, topY: 245, bottomY: 1070, width: 15 },
    ],
    arrows: [
      { x: 195, y: 995, angleDeg: -14 },
      { x: 1125, y: 945, angleDeg: -10 },
      { x: 2210, y: 965, angleDeg: -60 },
      { x: 2710, y: 405, angleDeg: 22 },
    ],
    stars: [
      { id: 1, x: 785, y: 925 },
      { id: 2, x: 1495, y: 860 },
      { id: 3, x: 3210, y: 340 },
    ],
    pads: [],
    rings: [
      { x: 1892, y: 945, dx: 0.91, dy: -0.41, boost: 275 },
      { x: 2410, y: 665, dx: 0, dy: -1, boost: 280 },
      { x: 3095, y: 585, dx: 0.95, dy: -0.31, boost: 280 },
    ],
  };
}

/**
 * 28 · 幽晶针眼 (Needle Matrix) — Tier: 地狱 · Biome: crystal
 * Signature: Precision slalom through tight opposing steel-rimmed crystal jaws,
 * micro-anchor floating shards over a bottomless bioluminescent pit, and twin 180° wrap hooks!
 */
export function buildTrackH04CrystalNeedle(headless = false): CourseData {
  const W = 3600;
  const H = 1460;
  const WATER = 1380;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  // Roof covers Start, Section 1 (Needle Matrix) & Section 3 (Twin C-Hook); open crystal dome over Section 2!
  t.fillRect(55, 86, 1340, 320, TerrainMat.Dirt);
  t.fillCapsule(60, 412, 1390, 405, 36, TerrainMat.Dirt);

  t.fillRect(2360, 86, 1185, 320, TerrainMat.Dirt);
  t.fillCapsule(2365, 405, 3545, 412, 36, TerrainMat.Dirt);

  // Start perch (y = 635, ceiling ~410 -> ~225px instant 45° hook!)
  buildStartCliff(t, 635, 180, 155, 165);

  // SECTION 1: Opposing Steel-Jaw Needle Gates (x: 440..1240)
  // Gate 1 (open window y: 585..735 -> 150px!)
  t.fillRect(495, 405, 46, 180, TerrainMat.Steel);
  t.fillRect(495, 745, 46, 635, TerrainMat.Steel);

  // Gate 2 (shifted HIGH! open window y: 455..605 -> 150px!)
  t.fillRect(775, 405, 46, 50, TerrainMat.Steel);
  t.fillRect(775, 615, 46, 765, TerrainMat.Steel);

  // Gate 3 (shifted LOW! open window y: 690..845 -> 155px!)
  t.fillRect(1055, 405, 46, 285, TerrainMat.Steel);
  t.fillRect(1055, 855, 46, 525, TerrainMat.Steel);

  // CP 1 Matrix Exit Spur
  buildFloatingCrag(t, 1345, 735, 135, 76, 165);

  // SECTION 2: Open-Vault Crystal Micro-Shard Chain (x: 1480..2360 — 4 compact 34px steel-core shards!)
  buildGrappleIsland(t, 1585, 545, 34, true);
  buildGrappleIsland(t, 1825, 435, 34, true);
  buildGrappleIsland(t, 2065, 575, 34, true);
  buildGrappleIsland(t, 2285, 465, 34, true);

  // CP 2 Twin-Wrap Entry Perch
  buildFloatingCrag(t, 2445, 725, 135, 76, 165);

  // SECTION 3: Twin 180° C-Hook Crystal Maze (x: 2560..3360)
  t.fillRect(2675, 405, 58, 330, TerrainMat.Dirt);
  t.fillRect(2640, 705, 118, 34, TerrainMat.Steel); // C-Hook 1 (dive below y=740 & wrap up!)

  t.fillRect(2885, 650, 58, 730, TerrainMat.Dirt);
  t.fillRect(2875, 632, 78, 28, TerrainMat.Steel); // Mid rising spire (wrap OVER!)

  t.fillRect(3105, 405, 58, 345, TerrainMat.Dirt);
  t.fillRect(3095, 720, 118, 34, TerrainMat.Steel); // C-Hook 2 (dive below y=755 & whip to finish!)

  // Finish Sanctuary
  buildFinishCliff(t, 645, 195, 160, 170);

  t.bakeVisuals('crystal');

  return {
    id: 'track_h04_crystal_needle',
    name: '28 · 幽晶针眼',
    description: '高精度的晶针矩阵地狱试炼：三道高低错位钢牙针眼、无顶微晶碎岛连抓与双 C 钢钩迷宫！',
    biome: 'crystal',
    medals: { gold: 28, silver: 41, bronze: 60 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 135, y: 620 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 针眼出口', pos: { x: 1345, y: 720 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 碎晶东岸', pos: { x: 2445, y: 710 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3455, y: 630 },
    finishRadius: 48,
    signs: [
      { x: 390, y: 545, title: '① 三重钢牙针眼', hint: '中 → 高 → 低三道 150px 窄窗，精准控绳穿梭！' },
      { x: 1825, y: 335, title: '② 微晶碎岛链', hint: '极小钢芯晶岛！失手直坠深渊' },
      { x: 2895, y: 530, title: '③ 双 C 钢钩阵', hint: '贴钢沿 180° 缠绕猛甩冲向终点！' },
    ],
    waterfalls: [
      { x: 645, topY: 415, width: 32 },
      { x: 1825, topY: 468, width: 28 },
      { x: 2915, topY: 415, width: 32 },
    ],
    lanterns: [
      { x: 88, y: 634, hanging: false },
      { x: 1300, y: 734, hanging: false },
      { x: 2400, y: 724, hanging: false },
      { x: 2915, y: 418, hanging: true, chainLen: 26 },
      { x: 3395, y: 644, hanging: false },
    ],
    beams: [],
    arrows: [
      { x: 205, y: 635, angleDeg: 0 },
      { x: 1390, y: 735, angleDeg: -28 },
      { x: 2490, y: 725, angleDeg: 20 },
    ],
    stars: [
      { id: 1, x: 798, y: 525 },
      { id: 2, x: 1825, y: 335 },
      { id: 3, x: 3150, y: 845 },
    ],
    pads: [],
    rings: [
      { x: 518, y: 665, dx: 0.94, dy: -0.34, boost: 265 },
      { x: 1078, y: 775, dx: 0.94, dy: -0.34, boost: 270 },
      { x: 2700, y: 830, dx: 0.91, dy: -0.41, boost: 280 },
    ],
  };
}

/**
 * 29 · 血樱回旋 (Crimson Labyrinth) — Tier: 地狱 · Biome: sakura
 * Signature: Monumental 3-Tier Switchback Fortress (3450 x 1720)!
 *  1) Razor top sprint RIGHT (y~285) -> East needle plunge
 *  2) Mid underbelly C-hook wrap maze LEFT (facing -1, y~850) -> West drop
 *  3) Narrow Z-tooth steel climb shaft UP on far west? Even cooler:
 *     West drop -> Lower Abyssal Sprint RIGHT over sakura floating islands & steel teeth to finish!
 */
export function buildTrackH05SakuraLabyrinth(headless = false): CourseData {
  const W = 3450;
  const H = 1720;
  const WATER = 1635;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1495, TerrainMat.Dirt);

  // TIER 1 (Top — Razor Wave Sprint RIGHT: x = 145 -> 3120, y ~ 290, radius 76..84)
  carveTunnelSpine(t, [
    [145, 300, 90],
    [475, 255, 76],
    [825, 345, 76],
    [1185, 250, 76],
    [1545, 345, 76],
    [1905, 255, 76],
    [2265, 345, 76],
    [2625, 260, 78],
    [2975, 325, 88],
    [3135, 385, 98],
  ]);
  // East Needle Plunge Chute (x ~ 3135, y = 385 -> 825)
  carveTunnelSpine(t, [
    [3135, 385, 98],
    [3155, 610, 96],
    [3115, 835, 102],
  ]);
  t.fillRect(3050, 520, 36, 110, TerrainMat.Steel); // Needle jaw on east plunge

  // TIER 2 (Middle — Interlocking C-Hook Wrap Maze GOING LEFT: x = 3115 -> 315, y ~ 700..1040)
  t.fillRect(320, 625, 2815, 380, TerrainMat.Air);
  for (let x = 340; x <= 3120; x += 50) {
    t.fillCircle(x, 625 + Math.sin(x * 0.014) * 12, 26, TerrainMat.Dirt);
  }
  // Staggered C-hook & rising steel-edged teeth along the LEFT-bound maze!
  t.fillRect(2675, 620, 56, 225, TerrainMat.Dirt);
  t.fillRect(2645, 820, 108, 30, TerrainMat.Steel); // Hanging steel hook 1

  t.fillRect(2315, 795, 58, 225, TerrainMat.Dirt);
  t.fillRect(2305, 778, 78, 26, TerrainMat.Steel); // Rising steel tooth 1

  t.fillRect(1935, 620, 56, 235, TerrainMat.Dirt);
  t.fillRect(1905, 830, 108, 30, TerrainMat.Steel); // Hanging steel hook 2

  t.fillRect(1545, 785, 58, 235, TerrainMat.Dirt);
  t.fillRect(1535, 768, 78, 26, TerrainMat.Steel); // Rising steel tooth 2

  t.fillRect(1145, 620, 56, 230, TerrainMat.Dirt);
  t.fillRect(1115, 825, 108, 30, TerrainMat.Steel); // Hanging steel hook 3

  t.fillRect(745, 790, 58, 230, TerrainMat.Dirt);
  t.fillRect(735, 772, 78, 26, TerrainMat.Steel); // Rising steel tooth 3

  // West Plunge Chute (x ~ 335, y = 835 -> 1335)
  carveTunnelSpine(t, [
    [335, 835, 102],
    [315, 1085, 100],
    [355, 1335, 104],
  ]);

  // TIER 3 (Bottom — Open-Abyss Sakura Floating-Island Sprint GOING RIGHT: x = 355 -> 3395, y ~ 1150..1635!)
  t.fillRect(355, 1140, 3040, 580, TerrainMat.Air);
  for (let x = 365; x <= 1450; x += 48) {
    t.fillCircle(x, 1145 + Math.sin(x * 0.015) * 12, 26, TerrainMat.Dirt);
  }
  // Open-ceiling abyss over the second half of Tier 3? Wait: Tier 2 floor sits above y~1020,
  // so Tier 3 has a vaulted ceiling at y~1145 on the left, then climbs slightly higher (y~1100) with steel pillars & floating islands!
  t.fillRect(1450, 1085, 1945, 635, TerrainMat.Air);

  // Staggered floating obsidian-sakura grapple islands & rising steel blades along Tier 3!
  t.fillRect(745, 1140, 54, 215, TerrainMat.Dirt);
  t.fillRect(735, 1335, 74, 26, TerrainMat.Steel);
  t.fillRect(1085, 1340, 54, 380, TerrainMat.Dirt);
  t.fillRect(1075, 1322, 74, 26, TerrainMat.Steel);

  buildGrappleIsland(t, 1525, 1315, 38, true);
  buildGrappleIsland(t, 1815, 1245, 38, true);
  buildGrappleIsland(t, 2105, 1330, 38, true);
  buildGrappleIsland(t, 2395, 1245, 38, true);
  buildGrappleIsland(t, 2685, 1320, 38, true);
  buildGrappleIsland(t, 2965, 1265, 36, true);

  // Start perch (Tier 1 left, y = 370, ceiling ~210 -> 160px instant hook!)
  buildPerch(t, 55, 370, 165, 95, 135);
  // CP 1: Tier 2 East entry (facing LEFT: -1)
  buildPerch(t, 3015, 925, 155, 78, 150);
  // CP 2: Tier 3 West entry (facing RIGHT: +1)
  buildPerch(t, 245, 1415, 165, 85, 150);
  // CP 3: Tier 3 Mid Island Refuge before the 6-island gauntlet
  buildFloatingCrag(t, 1295, 1415, 130, 68, 150);
  // Finish Shrine (Tier 3 right!)
  buildFinishCliff(t, 1385, 220, 155, 175);

  t.bakeVisuals('sakura');

  return {
    id: 'track_h05_sakura_labyrinth',
    name: '29 · 血樱回旋',
    description: '三层巨型回旋血樱要塞：顶廊剃刀右冲 → 中层左向三连 C 钩迷宫 → 底层深渊六连浮岩盲甩！',
    biome: 'sakura',
    medals: { gold: 31, silver: 45, bronze: 66 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 135, y: 355 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 东降回廊', pos: { x: 3092, y: 910 }, radius: 44, facing: -1 },
      { id: 2, label: 'CP 2 · 西井底层', pos: { x: 325, y: 1400 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 血海孤台', pos: { x: 1295, y: 1400 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3300, y: 1370 },
    finishRadius: 48,
    signs: [
      { x: 465, y: 295, title: '① 顶层剃刀樱廊 →', hint: '152px 极窄起伏，一路狂飙至东端俯冲井！' },
      { x: 2875, y: 785, title: '← ② 反向三连 C 钩', hint: '向左穿梭三组钢钩与升齿，考验反手缠绕！' },
      { x: 1525, y: 1215, title: '③ 血海六连浮岩 →', hint: '六座钢芯浮岩跨越深渊，冲向血樱终殿！' },
    ],
    waterfalls: [
      { x: 3155, topY: 300, width: 36 },
      { x: 315, topY: 745, width: 36 },
      { x: 2105, topY: 1365, width: 32 },
    ],
    lanterns: [
      { x: 88, y: 369, hanging: false },
      { x: 1545, y: 270, hanging: true, chainLen: 18 },
      { x: 3135, y: 924, hanging: false },
      { x: 1965, y: 635, hanging: true, chainLen: 22 },
      { x: 280, y: 1414, hanging: false },
      { x: 1255, y: 1414, hanging: false },
      { x: 3235, y: 1384, hanging: false },
    ],
    beams: [
      { x: 1185, topY: 175, bottomY: 325, width: 15 },
      { x: 2265, topY: 270, bottomY: 420, width: 15 },
    ],
    arrows: [
      { x: 195, y: 370, angleDeg: -12 },
      { x: 3055, y: 925, angleDeg: -162 },
      { x: 375, y: 1415, angleDeg: 14 },
      { x: 1340, y: 1415, angleDeg: -22 },
    ],
    stars: [
      { id: 1, x: 1545, y: 345 },
      { id: 2, x: 1960, y: 920 },
      { id: 3, x: 2395, y: 1145 },
    ],
    pads: [],
    rings: [
      { x: 1905, y: 265, dx: 0.96, dy: 0.28, boost: 270 },
      { x: 1574, y: 700, dx: -0.95, dy: 0.31, boost: 275 },
      { x: 2105, y: 1445, dx: 0.95, dy: -0.31, boost: 285 },
    ],
  };
}

/**
 * 30 · 虚空终焉 (Omega Astral) — Tier: 地狱 · Biome: abyss
 * Signature: The Ultimate 4000 x 1720 Grand Boss Finale uniting EVERY Mochi Rope skill!
 *  1) Razor undulating opening sprint
 *  2) Double C-hook steel wrap + optional blastable obsidian shortcut chamber
 *  3) Tall 880px Z-tooth steel vertical climb shaft
 *  4) Needle-eye steel-jaw summit plunge
 *  5) 5-Island Open-Void Astral Slingshot Chasm to the Omega Finish Altar!
 */
export function buildTrackH06VoidOmega(headless = false): CourseData {
  const W = 4000;
  const H = 1720;
  const WATER = 1635;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  t.fillRect(55, 88, W - 110, 1480, TerrainMat.Dirt);

  // Open astral abyss below Sections 2, 3 & 5!
  t.fillRect(960, 1140, 1360, 580, TerrainMat.Air);
  t.fillRect(2675, 145, 1270, 1575, TerrainMat.Air);

  // SECTION 1: Razor Wave Opening (x: 140..980, radius 74..78px)
  carveTunnelSpine(t, [
    [145, 1020, 90],
    [335, 985, 76],
    [525, 855, 74],
    [725, 1015, 74],
    [935, 925, 86],
  ]);
  t.fillRect(675, 1065, 105, 655, TerrainMat.Air); // Astral drop pit under dip
  buildPerch(t, 55, 1095, 160, 200, 145);

  // SECTION 2: Dual C-Hook Steel Wrap + Fragile Obsidian Shortcut Chamber (x: 960..1920)
  t.fillRect(960, 620, 975, 535, TerrainMat.Air);
  for (let x = 975; x <= 1925; x += 48) {
    t.fillCircle(x, 620 + Math.sin(x * 0.015) * 14, 28, TerrainMat.Dirt);
  }
  buildPerch(t, 955, 1015, 120, 68, 140); // CP 1

  // C-Hook Steel Baffle 1
  t.fillRect(1215, 615, 58, 320, TerrainMat.Dirt);
  t.fillRect(1180, 905, 118, 34, TerrainMat.Steel);

  // Mid Blastable Obsidian Bunker (middle fragile wall shortcut + tight upper steel wrap!)
  t.fillRect(1425, 785, 220, 26, TerrainMat.Steel);
  t.fillRect(1425, 1005, 220, 26, TerrainMat.Steel);
  t.fillRect(1515, 811, 40, 194, TerrainMat.Fragile);
  t.fillRect(1515, 615, 40, 95, TerrainMat.Steel); // Tight upper steel fang!

  // C-Hook Steel Baffle 2
  t.fillRect(1745, 615, 56, 300, TerrainMat.Dirt);
  t.fillRect(1740, 885, 106, 32, TerrainMat.Steel);

  // SECTION 3: Tall Z-Tooth Steel Slalom Shaft (x: 1990..2260, y: 215..1140 — 270px wide!)
  t.fillRect(1990, 215, 270, 940, TerrainMat.Air);
  t.fillCapsule(1915, 975, 2125, 975, 100, TerrainMat.Air);
  t.fillRect(1978, 865, 110, 32, TerrainMat.Steel);
  t.fillRect(2152, 685, 120, 32, TerrainMat.Steel);
  t.fillRect(1978, 505, 110, 32, TerrainMat.Steel);
  t.fillRect(2152, 335, 116, 30, TerrainMat.Steel);

  // CP 2 Shaft Base (sculpted AFTER shaft entry carve so footing stays rock-solid!)
  buildPerch(t, 1845, 1035, 120, 68, 140);

  // SECTION 4: Needle-Eye Summit Plunge -> Open Void Launch (x: 2130..2720)
  carveTunnelSpine(t, [
    [2125, 265, 104],
    [2445, 285, 104],
    [2695, 525, 88],
  ]);
  t.fillRect(2535, 280, 38, 110, TerrainMat.Steel);
  t.fillRect(2505, 520, 38, 115, TerrainMat.Steel);
  buildPerch(t, 2325, 380, 120, 58, 140); // CP 3

  // SECTION 5: 5-Island Open-Void Astral Slingshot Chasm (x: 2750..3820 — 1070px of pure starry void!)
  buildGrappleIsland(t, 2845, 585, 38, true);
  buildGrappleIsland(t, 3065, 465, 36, true);
  buildGrappleIsland(t, 3285, 595, 36, true);
  buildGrappleIsland(t, 3500, 475, 36, true);
  buildGrappleIsland(t, 3705, 595, 36, true);

  // Omega Finish Altar
  buildFinishCliff(t, 825, 165, 185, 170);

  t.bakeVisuals('abyss');

  return {
    id: 'track_h06_void_omega',
    name: '30 · 虚空终焉',
    description: '终极 4000px 星渊大考！剃刀开局、双 C 钢钩与爆破堡、四层钢齿深井、针眼俯冲与五连虚空孤岛盲甩！',
    biome: 'abyss',
    medals: { gold: 35, silver: 50, bronze: 74 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 130, y: 1080 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 星渊西台', pos: { x: 1015, y: 1000 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 终井之底', pos: { x: 1905, y: 1020 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 虚空跳巅', pos: { x: 2385, y: 365 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3862, y: 810 },
    finishRadius: 48,
    signs: [
      { x: 420, y: 970, title: '① 剃刀序曲', hint: '终极试炼开启！稳住高频连发跨过暗坑' },
      { x: 1535, y: 745, title: '② 钢钩爆破殿', hint: '下穿钢钩 → 炸穿黑曜砖堡或极限贴顶绕过！' },
      { x: 2125, y: 765, title: '③ 终焉钢齿井 ↑', hint: '880px 垂直 Z 字攀井，步步惊心' },
      { x: 3285, y: 355, title: '④ 五连虚空星岛', hint: '千米无顶星海！五连浮岩盲甩冲向终焉圣坛！' },
    ],
    waterfalls: [
      { x: 1105, topY: 625, width: 32 },
      { x: 2125, topY: 215, width: 40 },
      { x: 3285, topY: 628, width: 28 },
    ],
    lanterns: [
      { x: 85, y: 1094, hanging: false },
      { x: 982, y: 1014, hanging: false },
      { x: 1535, y: 811, hanging: true, chainLen: 20 },
      { x: 1875, y: 1034, hanging: false },
      { x: 2125, y: 222, hanging: true, chainLen: 26 },
      { x: 2355, y: 379, hanging: false },
      { x: 3808, y: 824, hanging: false },
    ],
    beams: [
      { x: 2022, topY: 225, bottomY: 1150, width: 15 },
      { x: 2228, topY: 225, bottomY: 1150, width: 15 },
    ],
    arrows: [
      { x: 188, y: 1095, angleDeg: -14 },
      { x: 1048, y: 1015, angleDeg: 18 },
      { x: 1938, y: 1035, angleDeg: -62 },
      { x: 2418, y: 380, angleDeg: 28 },
    ],
    stars: [
      { id: 1, x: 725, y: 1005 },
      { id: 2, x: 1595, y: 905 },
      { id: 3, x: 3285, y: 475 },
    ],
    pads: [],
    rings: [
      { x: 1242, y: 995, dx: 0.92, dy: -0.39, boost: 275 },
      { x: 2125, y: 595, dx: 0, dy: -1, boost: 280 },
      { x: 3285, y: 715, dx: 0.94, dy: -0.34, boost: 290 },
    ],
  };
}
