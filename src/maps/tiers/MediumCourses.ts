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
 * 15 · 翠峡U弯 (Emerald Switchback) — Tier: 中级 · Biome: emerald
 * Signature: Classic Worms Armageddon 2-Story U-Turn Switchback!
 * Race RIGHT across the upper mossy gallery -> dive down the east waterfall shaft ->
 * reverse LEFT across the lower emerald cavern back beneath START to the finish!
 */
export function buildTrackM03EmeraldUturn(headless = false): CourseData {
  const W = 2550;
  const H = 1520;
  const WATER = 1435;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  t.fillRect(55, 88, W - 110, 1280, TerrainMat.Dirt);

  // Upper gallery (going RIGHT: x = 160 -> 2230, y ~ 365)
  carveTunnelSpine(t, [
    [165, 365, 118],
    [520, 345, 110],
    [900, 405, 108],
    [1280, 335, 110],
    [1660, 395, 108],
    [2040, 355, 114],
    [2245, 425, 122],
  ]);

  // Eastern waterfall drop shaft (x ~ 2245, y = 425 -> 1015)
  carveTunnelSpine(t, [
    [2245, 425, 122],
    [2265, 725, 128],
    [2215, 1020, 126],
  ]);

  // Lower return gallery (going LEFT: x = 2215 -> 185, y ~ 1030)
  carveTunnelSpine(t, [
    [2215, 1020, 126],
    [1860, 1065, 114],
    [1495, 965, 110],
    [1135, 1070, 112],
    [775, 975, 112],
    [435, 1045, 116],
    [195, 1025, 126],
  ]);

  // Dramatic open water pits underneath the lower gallery (at x=1420..1860 and x=620..1040)
  t.fillRect(1425, 1125, 420, 395, TerrainMat.Air);
  t.fillRect(625, 1135, 410, 385, TerrainMat.Air);

  // Hanging wrap boulder in upper hall & lower hall for crisp flow
  t.fillCircle(1280, 355, 34, TerrainMat.Dirt);
  t.fillCircle(1495, 990, 36, TerrainMat.Dirt);

  // Start perch (upper-left, y = 455, ceiling ~245 -> 210px clean hook!)
  buildPerch(t, 60, 455, 200, 120, 155);
  // CP 1: East turn-around ledge (facing LEFT: -1!)
  buildPerch(t, 2115, 1120, 225, 115, 170);
  // CP 2: Mid-lower return perch (facing LEFT: -1!)
  buildPerch(t, 1055, 1155, 180, 95, 165);
  // Finish platform (bottom-left beneath START!)
  buildPerch(t, 60, 1125, 240, 150, 175);

  t.bakeVisuals('emerald');

  return {
    id: 'track_m03_emerald_uturn',
    name: '16 · 翠峡U弯',
    description: '经典双层 U 型折返赛道：上层向右急冲、东井俯冲急转，下层反向左荡回到起点正下方冲线！',
    biome: 'emerald',
    medals: { gold: 20, silver: 30, bronze: 46 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 440 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 东井折返台', pos: { x: 2225, y: 1105 }, radius: 46, facing: -1 },
      { id: 2, label: 'CP 2 · 下廊苔台', pos: { x: 1145, y: 1140 }, radius: 44, facing: -1 },
    ],
    finishPos: { x: 175, y: 1110 },
    finishRadius: 48,
    signs: [
      { x: 480, y: 365, title: '上层极速廊 →', hint: '一路向右冲至东端瀑布井！' },
      { x: 2075, y: 970, title: '← 180° 折返冲刺', hint: '换向左瞄准，贴顶反向荡回左下角终点！' },
    ],
    waterfalls: [
      { x: 2265, topY: 335, width: 42 },
      { x: 1635, topY: 945, width: 34 },
      { x: 830, topY: 945, width: 36 },
    ],
    lanterns: [
      { x: 96, y: 454, hanging: false },
      { x: 1280, y: 242, hanging: true, chainLen: 24 },
      { x: 2295, y: 1119, hanging: false },
      { x: 1100, y: 1154, hanging: false },
      { x: 105, y: 1124, hanging: false },
    ],
    beams: [
      { x: 900, topY: 295, bottomY: 505, width: 18 },
      { x: 2155, topY: 460, bottomY: 995, width: 18 },
      { x: 775, topY: 870, bottomY: 1110, width: 18 },
    ],
    arrows: [
      { x: 225, y: 455, angleDeg: -14 },
      { x: 2180, y: 1120, angleDeg: -162 },
      { x: 1095, y: 1155, angleDeg: -164 },
    ],
    stars: [
      { id: 1, x: 900, y: 395 },
      { id: 2, x: 2265, y: 745 },
      { id: 3, x: 830, y: 985 },
    ],
    pads: [
      { x: 2160, y: 1115, nx: -0.52, ny: -0.85, power: 580 },
    ],
    rings: [
      { x: 1660, y: 395, dx: 0.96, dy: -0.26, boost: 260 },
      { x: 1860, y: 1055, dx: -0.96, dy: -0.26, boost: 265 },
      { x: 775, y: 970, dx: -0.97, dy: 0.22, boost: 265 },
    ],
  };
}

/**
 * 16 · 晶簇齿廊 (Crystal Fangs) — Tier: 中级 · Biome: crystal
 * Signature: Interlocking upper crystal stalactites & lower rising stalagmites over a glowing
 * chasm — forces rhythmic wave-pendulum arcs and snappy wrap releases!
 */
export function buildTrackM04CrystalTeeth(headless = false): CourseData {
  const W = 3150;
  const H = 1280;
  const WATER = 1200;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 410],
      [640, 380],
      [1280, 395],
      [1920, 380],
      [2560, 395],
      [3095, 415],
    ],
    42
  );

  buildStartCliff(t, 635, 200, 150, 160);

  // Wave 1 interlocking fangs (x = 460..1100)
  t.fillRect(525, 385, 64, 265, TerrainMat.Dirt);
  t.fillCircle(557, 650, 32, TerrainMat.Dirt); // Hanging tooth 1 (go under y~760!)

  t.fillRect(770, 685, 66, 520, TerrainMat.Dirt);
  t.fillCircle(803, 685, 33, TerrainMat.Dirt); // Rising fang 1 (go over y~555!)

  t.fillRect(1015, 385, 64, 280, TerrainMat.Dirt);
  t.fillCircle(1047, 665, 32, TerrainMat.Dirt); // Hanging tooth 2

  // CP 1 Crystal Sanctuary
  buildFloatingCrag(t, 1345, 705, 185, 86, 165);

  // Wave 2 interlocking fangs with steel rims (x = 1560..2300)
  t.fillRect(1620, 675, 66, 530, TerrainMat.Dirt);
  t.fillRect(1612, 660, 82, 26, TerrainMat.Steel); // Steel-capped rising fang 2!

  t.fillRect(1870, 380, 66, 285, TerrainMat.Dirt);
  t.fillRect(1862, 645, 82, 26, TerrainMat.Steel); // Steel-capped hanging tooth 3!

  t.fillRect(2125, 665, 68, 540, TerrainMat.Dirt);
  t.fillCircle(2159, 665, 34, TerrainMat.Dirt); // Rising fang 3

  // CP 2 Amethyst Perch
  buildFloatingCrag(t, 2435, 695, 180, 86, 165);

  // Final twin crystal tooth gate before Finish
  t.fillRect(2675, 390, 62, 255, TerrainMat.Dirt);
  t.fillCircle(2706, 645, 31, TerrainMat.Dirt);

  buildFinishCliff(t, 640, 230, 155, 170);

  t.bakeVisuals('crystal');

  return {
    id: 'track_m04_crystal_teeth',
    name: '15 · 晶簇齿廊',
    description: '上下交错的巨型晶锥与钢边倒刺阵：掌握波浪起落节奏，在锯齿间划出极速正弦弧！',
    biome: 'crystal',
    medals: { gold: 19, silver: 29, bronze: 45 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 155, y: 620 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 晶齿中台', pos: { x: 1345, y: 690 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 钢刺东台', pos: { x: 2435, y: 680 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2985, y: 625 },
    finishRadius: 48,
    signs: [
      { x: 420, y: 580, title: '晶簇锯齿波浪', hint: '下穿悬锥 → 甩过升柱，切忌松绳过晚撞墙！' },
      { x: 1745, y: 555, title: '钢边晶齿', hint: '借钢边脆弹提速，贴角绕出极限速度！' },
    ],
    waterfalls: [
      { x: 685, topY: 392, width: 32 },
      { x: 1755, topY: 390, width: 34 },
      { x: 2585, topY: 400, width: 32 },
    ],
    lanterns: [
      { x: 96, y: 634, hanging: false },
      { x: 1290, y: 704, hanging: false },
      { x: 1755, y: 396, hanging: true, chainLen: 26 },
      { x: 2380, y: 694, hanging: false },
      { x: 2925, y: 639, hanging: false },
    ],
    beams: [
      { x: 1185, topY: 400, bottomY: 980, width: 16 },
      { x: 2295, topY: 400, bottomY: 980, width: 16 },
    ],
    arrows: [
      { x: 225, y: 635, angleDeg: 18 },
      { x: 1405, y: 705, angleDeg: -26 },
      { x: 2495, y: 695, angleDeg: 16 },
    ],
    stars: [
      { id: 1, x: 803, y: 555 },
      { id: 2, x: 1903, y: 775 },
      { id: 3, x: 2706, y: 765 },
    ],
    pads: [
      { x: 803, y: 648, nx: 0.42, ny: -0.91, power: 550 },
      { x: 2159, y: 628, nx: 0.42, ny: -0.91, power: 560 },
    ],
    rings: [
      { x: 557, y: 775, dx: 0.92, dy: -0.38, boost: 265 },
      { x: 1653, y: 555, dx: 0.92, dy: 0.38, boost: 260 },
      { x: 1903, y: 785, dx: 0.92, dy: -0.38, boost: 270 },
    ],
  };
}

/**
 * 17 · 樱风弹跳塔 (Pagoda Ascent) — Tier: 中级 · Biome: sakura
 * Signature: Tall vertical multi-tier pagoda cavern (2350 x 1700)!
 * Climb 3 offset twilight shafts using alternating 45° wall-hooks, springboard kickers & wind rings
 * all the way from the bottom shrine pool up to the glowing cherry-blossom summit!
 */
export function buildTrackM05SakuraTower(headless = false): CourseData {
  const W = 2350;
  const H = 1700;
  const WATER = 1615;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  t.fillRect(55, 88, W - 110, 1460, TerrainMat.Dirt);

  // Start chamber at bottom-left (y = 1410, ceiling ~1210 -> 200px clean hook!)
  t.fillRect(65, 1215, 290, 200, TerrainMat.Air);
  t.fillRect(55, 1410, 240, 160, TerrainMat.Dirt);
  t.fillRect(295, 1410, 285, 290, TerrainMat.Air);

  // Pagoda Tier 1 Shaft (x: 310..615, y: 825..1440 — 305px wide)
  t.fillRect(310, 825, 305, 635, TerrainMat.Air);
  t.fillRect(292, 1125, 24, 120, TerrainMat.Steel);
  t.fillRect(609, 965, 24, 120, TerrainMat.Steel);

  // Tier 1 -> Tier 2 Horizontal Gallery (y ~ 905, x: 460 -> 1120)
  carveTunnelSpine(t, [
    [465, 905, 118],
    [820, 880, 112],
    [1145, 915, 118],
  ]);
  buildPerch(t, 635, 995, 185, 95, 165); // CP 1

  // Pagoda Tier 2 Shaft (x: 1020..1320, y: 470..990 — 300px wide)
  t.fillRect(1020, 470, 300, 540, TerrainMat.Air);
  t.fillRect(1002, 745, 24, 110, TerrainMat.Steel);
  t.fillRect(1314, 595, 24, 110, TerrainMat.Steel);

  // Tier 2 -> Tier 3 Horizontal Gallery (y ~ 555, x: 1170 -> 1785)
  carveTunnelSpine(t, [
    [1175, 555, 118],
    [1515, 530, 112],
    [1795, 555, 116],
  ]);
  buildPerch(t, 1345, 645, 185, 95, 165); // CP 2

  // Pagoda Tier 3 Summit Shaft (x: 1680..1965, y: 215..635 — 285px wide)
  t.fillRect(1680, 215, 285, 445, TerrainMat.Air);
  t.fillRect(1664, 395, 24, 100, TerrainMat.Steel);

  // Summit Finish Balcony (x: 1945..2295, y = 395)
  carveTunnelSpine(t, [
    [1820, 295, 118],
    [2115, 305, 124],
  ]);
  buildPerch(t, 1965, 395, 325, 175, 175);

  t.bakeVisuals('sakura');

  return {
    id: 'track_m05_sakura_tower',
    name: '17 · 樱风弹跳塔',
    description: '三阶阶梯式樱花古塔竖井：逐级借钢壁弹升、弹跳垫起飞与上升风环直冲云端樱阁！',
    biome: 'sakura',
    medals: { gold: 20, silver: 30, bronze: 46 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 155, y: 1395 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 樱塔一重', pos: { x: 728, y: 980 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 樱塔二重', pos: { x: 1438, y: 630 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2145, y: 380 },
    finishRadius: 48,
    signs: [
      { x: 462, y: 1255, title: '樱塔一阶井 ↑', hint: '踩上弹垫直冲风环，左右 45° 交替接绳攀升！' },
      { x: 1170, y: 785, title: '樱塔二阶井 ↑', hint: '借钢板壁弹快速上翻至二楼横廊' },
      { x: 1822, y: 425, title: '顶层冲锋 ↑', hint: '最后一段冲刺，跃上樱花云阁终点！' },
    ],
    waterfalls: [
      { x: 462, topY: 825, width: 38 },
      { x: 1170, topY: 472, width: 38 },
      { x: 1822, topY: 220, width: 36 },
    ],
    lanterns: [
      { x: 96, y: 1409, hanging: false },
      { x: 462, y: 832, hanging: true, chainLen: 30 },
      { x: 672, y: 994, hanging: false },
      { x: 1170, y: 478, hanging: true, chainLen: 28 },
      { x: 1382, y: 644, hanging: false },
      { x: 1822, y: 224, hanging: true, chainLen: 28 },
      { x: 2045, y: 394, hanging: false },
      { x: 2235, y: 394, hanging: false },
    ],
    beams: [
      { x: 355, topY: 835, bottomY: 1445, width: 16 },
      { x: 568, topY: 835, bottomY: 1445, width: 16 },
      { x: 1062, topY: 480, bottomY: 995, width: 16 },
      { x: 1278, topY: 480, bottomY: 995, width: 16 },
      { x: 1720, topY: 225, bottomY: 640, width: 16 },
      { x: 1924, topY: 225, bottomY: 640, width: 16 },
    ],
    arrows: [
      { x: 245, y: 1410, angleDeg: -56 },
      { x: 785, y: 995, angleDeg: -22 },
      { x: 1495, y: 645, angleDeg: -24 },
    ],
    stars: [
      { id: 1, x: 462, y: 1035 },
      { id: 2, x: 1170, y: 665 },
      { id: 3, x: 1822, y: 340 },
    ],
    pads: [
      { x: 245, y: 1405, nx: 0.48, ny: -0.88, power: 600 },
      { x: 965, y: 985, nx: 0.45, ny: -0.89, power: 585 },
      { x: 1625, y: 635, nx: 0.45, ny: -0.89, power: 585 },
    ],
    rings: [
      { x: 462, y: 1185, dx: 0, dy: -1, boost: 285 },
      { x: 1170, y: 785, dx: 0, dy: -1, boost: 285 },
      { x: 1822, y: 455, dx: 0, dy: -1, boost: 280 },
    ],
  };
}

/**
 * 18 · 暗星裂隙 (Astral Rift) — Tier: 中级 · Biome: abyss
 * Signature: Starlit chasm combining floating obsidian islands, steel-capped arches & optional
 * blastable fragile shortcut barriers — high-tempo grenade + open-void hybrid!
 */
export function buildTrackM06VoidRift(headless = false): CourseData {
  const W = 3250;
  const H = 1320;
  const WATER = 1240;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  // Vaulted west & east roofs framing two dramatic starry rift skylights!
  buildWavyCeiling(
    t,
    [
      [60, 415],
      [420, 385],
      [780, 230],
      [1140, 210],
      [1520, 370],
      [1900, 370],
      [2260, 210],
      [2620, 230],
      [2920, 385],
      [3195, 415],
    ],
    40
  );

  buildStartCliff(t, 640, 200, 150, 165);

  // Rift 1: Floating obsidian grapple islands + hanging fragile blast curtain on fast direct line
  buildGrappleIsland(t, 520, 560, 44, true);
  buildGrappleIsland(t, 760, 480, 44, false);
  // Optional fragile shortcut barrier between two steel caps (easy open pass above & below!)
  t.fillRect(925, 470, 36, 175, TerrainMat.Fragile);
  t.fillRect(880, 645, 130, 26, TerrainMat.Steel);
  buildGrappleIsland(t, 1085, 535, 44, true);

  // CP 1 Rift Bastion
  buildFloatingCrag(t, 1405, 695, 190, 90, 165);

  // Central Obsidian Steel Gatehouse (middle fragile tunnel + clean top sky pass!)
  t.fillRect(1660, 525, 290, 26, TerrainMat.Steel);
  t.fillRect(1660, 765, 290, 26, TerrainMat.Steel);
  t.fillRect(1785, 551, 42, 214, TerrainMat.Fragile);
  t.fillCapsule(1570, 410, 2040, 410, 95, TerrainMat.Air);

  // CP 2 Rift East Bastion
  buildFloatingCrag(t, 2115, 690, 185, 88, 165);

  // Rift 2: Three soaring floating starlight islands across open astral sea!
  buildGrappleIsland(t, 2365, 540, 44, true);
  buildGrappleIsland(t, 2610, 485, 44, true);
  buildGrappleIsland(t, 2845, 565, 44, false);

  buildFinishCliff(t, 650, 230, 155, 170);

  t.bakeVisuals('abyss');

  return {
    id: 'track_m06_void_rift',
    name: '18 · 暗星裂隙',
    description: '高空星裂浮岛 + 可爆破钢堡门楼：自由穿梭开放星空孤岛，按 G 炸穿黑曜砖门抢捷径！',
    biome: 'abyss',
    medals: { gold: 21, silver: 31, bronze: 48 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 155, y: 625 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 裂隙中堡', pos: { x: 1405, y: 680 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 东星跳台', pos: { x: 2115, y: 675 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3085, y: 635 },
    finishRadius: 48,
    signs: [
      { x: 445, y: 540, title: '星裂浮岛群', hint: '连抓浮岛钢芯提速，亦可扔雷炸穿中段火药幕！' },
      { x: 1805, y: 455, title: '黑曜双层闸', hint: '上方滑过或中层按 G 炸开火药墙直穿' },
      { x: 2610, y: 390, title: '终末星桥', hint: '三连浮岛盲甩冲向终点圣坛！' },
    ],
    waterfalls: [
      { x: 1085, topY: 575, width: 32 },
      { x: 2610, topY: 525, width: 34 },
    ],
    lanterns: [
      { x: 96, y: 639, hanging: false },
      { x: 1345, y: 694, hanging: false },
      { x: 1805, y: 551, hanging: true, chainLen: 22 },
      { x: 2055, y: 689, hanging: false },
      { x: 3020, y: 649, hanging: false },
    ],
    beams: [
      { x: 1675, topY: 551, bottomY: 765, width: 16 },
      { x: 1935, topY: 551, bottomY: 765, width: 16 },
    ],
    arrows: [
      { x: 225, y: 640, angleDeg: -24 },
      { x: 1465, y: 695, angleDeg: -16 },
      { x: 2175, y: 690, angleDeg: -26 },
    ],
    stars: [
      { id: 1, x: 760, y: 370 },
      { id: 2, x: 1855, y: 660 },
      { id: 3, x: 2610, y: 365 },
    ],
    pads: [
      { x: 1455, y: 690, nx: 0.44, ny: -0.9, power: 565 },
      { x: 2165, y: 685, nx: 0.45, ny: -0.89, power: 585 },
    ],
    rings: [
      { x: 945, y: 740, dx: 0.96, dy: -0.26, boost: 265 },
      { x: 1805, y: 425, dx: 0.98, dy: 0.16, boost: 265 },
      { x: 2610, y: 625, dx: 0.96, dy: -0.24, boost: 275 },
    ],
  };
}
