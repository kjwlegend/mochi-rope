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
 * 07 · 琥珀沙廊 (Amber Dunes) — Tier: 简单 · Biome: desert
 * Sweeping golden sandstone temple arches spanning a shimmering turquoise desert oasis,
 * with generous sandstone terraces, oasis springboards & warm tailwind boost rings.
 */
export function buildTrackS07AmberDunes(headless = false): CourseData {
  const W = 2800;
  const H = 1200;
  const WATER = 1120;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 440],
      [420, 390],
      [840, 445],
      [1360, 380],
      [1880, 445],
      [2340, 390],
      [2745, 435],
    ],
    42
  );

  buildStartCliff(t, 655, 220, 145, 160);

  // Carved sandstone oasis temple islands & obelisk pillars
  buildFloatingCrag(t, 565, 760, 195, 78, 160);
  buildFloatingCrag(t, 995, 680, 210, 88, 160); // CP 1
  // Central floating golden sun-stone arch anchor
  t.fillCircle(1400, 565, 42, TerrainMat.Dirt);
  buildFloatingCrag(t, 1400, 825, 210, 74, 165);
  buildFloatingCrag(t, 1835, 680, 210, 88, 160); // CP 2
  buildFloatingCrag(t, 2245, 755, 195, 78, 160);

  buildFinishCliff(t, 650, 240, 150, 165);

  t.bakeVisuals('desert');

  return {
    id: 'track_s07_amber_dunes',
    name: '07 · 琥珀沙廊',
    description: '炽金落日砂岩神殿拱廊：碧蓝绿洲弹跳台与流沙顺风环相连，轻松飞跃琥珀穹顶！',
    biome: 'desert',
    medals: { gold: 14, silver: 21, bronze: 34 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 165, y: 640 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 绿洲西殿', pos: { x: 995, y: 665 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 琥珀东殿', pos: { x: 1835, y: 665 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2630, y: 635 },
    finishRadius: 48,
    signs: [
      { x: 465, y: 615, title: '琥珀沙殿 · 绿洲启程', hint: '踩上砂岩弹台顺势出绳，借热风环掠过绿洲！' },
      { x: 1400, y: 695, title: '太阳石中庭', hint: '穿下层走稳，或绕太阳石上方抢星冲刺' },
    ],
    waterfalls: [
      { x: 785, topY: 432, width: 34 },
      { x: 2045, topY: 425, width: 34 },
    ],
    lanterns: [
      { x: 100, y: 654, hanging: false },
      { x: 930, y: 679, hanging: false },
      { x: 1400, y: 392, hanging: true, chainLen: 26 },
      { x: 1770, y: 679, hanging: false },
      { x: 2565, y: 649, hanging: false },
    ],
    beams: [
      { x: 960, topY: 430, bottomY: 680, width: 16 },
      { x: 1870, topY: 430, bottomY: 680, width: 16 },
    ],
    arrows: [
      { x: 240, y: 655, angleDeg: -16 },
      { x: 1060, y: 680, angleDeg: -14 },
      { x: 1900, y: 680, angleDeg: -16 },
    ],
    stars: [
      { id: 1, x: 785, y: 545 },
      { id: 2, x: 1400, y: 475 },
      { id: 3, x: 2045, y: 545 },
    ],
    pads: [
      { x: 565, y: 755, nx: 0.35, ny: -0.94, power: 575 },
      { x: 1400, y: 820, nx: 0.38, ny: -0.92, power: 590 },
      { x: 2245, y: 750, nx: 0.36, ny: -0.93, power: 580 },
    ],
    rings: [
      { x: 785, y: 595, dx: 0.96, dy: -0.26, boost: 255 },
      { x: 1625, y: 605, dx: 0.96, dy: -0.26, boost: 260 },
      { x: 2045, y: 595, dx: 0.96, dy: -0.26, boost: 255 },
    ],
  };
}

/**
 * 08 · 竹海云径 (Misty Bamboo) — Tier: 简单 · Biome: bamboo
 * Ethereal Guilin ink-wash misty mountain cavern with tiered karst stepping crags,
 * hanging emerald arches & breezy mountain wind rings!
 */
export function buildTrackS08BambooMist(headless = false): CourseData {
  const W = 2850;
  const H = 1240;
  const WATER = 1160;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 455],
      [480, 410],
      [960, 385],
      [1440, 425],
      [1920, 375],
      [2380, 405],
      [2795, 445],
    ],
    42
  );

  // Ascending-then-gliding misty karst ledges
  buildStartCliff(t, 680, 215, 145, 160);
  buildFloatingCrag(t, 560, 745, 195, 82, 160);
  buildFloatingCrag(t, 985, 650, 205, 88, 160); // CP 1
  buildFloatingCrag(t, 1445, 765, 205, 82, 165);
  buildFloatingCrag(t, 1905, 645, 205, 88, 160); // CP 2
  buildFloatingCrag(t, 2325, 735, 190, 80, 160);
  buildFinishCliff(t, 655, 240, 150, 165);

  t.bakeVisuals('bamboo');

  return {
    id: 'track_s08_bamboo_mist',
    name: '08 · 竹海云径',
    description: '水墨云雾缭绕的青竹山径：错落有致的翡翠岩台与山风加速环，畅快荡游云海竹林！',
    biome: 'bamboo',
    medals: { gold: 14, silver: 22, bronze: 35 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 665 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 听竹石亭', pos: { x: 985, y: 635 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 云涧高台', pos: { x: 1905, y: 630 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2675, y: 640 },
    finishRadius: 48,
    signs: [
      { x: 455, y: 625, title: '竹海云径', hint: '贴着青竹云拱连发摆荡，借山泉风环直上云亭！' },
      { x: 1445, y: 635, title: '清泉幽谷', hint: '放长绳低掠泉面，踩垫冲上高台' },
    ],
    waterfalls: [
      { x: 775, topY: 405, width: 34 },
      { x: 1445, topY: 432, width: 38 },
      { x: 2125, topY: 396, width: 34 },
    ],
    lanterns: [
      { x: 98, y: 679, hanging: false },
      { x: 920, y: 649, hanging: false },
      { x: 1445, y: 440, hanging: true, chainLen: 26 },
      { x: 1840, y: 644, hanging: false },
      { x: 2610, y: 654, hanging: false },
    ],
    beams: [
      { x: 950, topY: 392, bottomY: 650, width: 16 },
      { x: 1940, topY: 382, bottomY: 645, width: 16 },
    ],
    arrows: [
      { x: 235, y: 680, angleDeg: -18 },
      { x: 1050, y: 650, angleDeg: 10 },
      { x: 1970, y: 645, angleDeg: -12 },
    ],
    stars: [
      { id: 1, x: 775, y: 540 },
      { id: 2, x: 1445, y: 580 },
      { id: 3, x: 2125, y: 525 },
    ],
    pads: [
      { x: 560, y: 740, nx: 0.36, ny: -0.93, power: 580 },
      { x: 1445, y: 760, nx: 0.38, ny: -0.92, power: 590 },
      { x: 2325, y: 730, nx: 0.36, ny: -0.93, power: 575 },
    ],
    rings: [
      { x: 775, y: 595, dx: 0.95, dy: -0.31, boost: 255 },
      { x: 1685, y: 605, dx: 0.94, dy: -0.34, boost: 260 },
      { x: 2125, y: 585, dx: 0.96, dy: -0.26, boost: 255 },
    ],
  };
}

/**
 * 09 · 霓虹雨巷 (Neon Alley) — Tier: 简单 · Biome: neon
 * Electric midnight cyberpunk sky-rooftops connected by sleek neon-cyan steel skybridges,
 * glowing holographic boost rings & forgiving rain-slick launch decks!
 */
export function buildTrackS09NeonAlley(headless = false): CourseData {
  const W = 2850;
  const H = 1220;
  const WATER = 1140;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  buildWavyCeiling(
    t,
    [
      [60, 420],
      [620, 405],
      [1425, 395],
      [2230, 405],
      [2795, 420],
    ],
    38
  );

  // Start rooftop deck
  buildStartCliff(t, 650, 215, 145, 160);

  // Rooftop Deck 1 with sleek cyan steel overhang
  buildFloatingCrag(t, 595, 745, 195, 78, 160);
  t.fillRect(510, 745, 170, 22, TerrainMat.Steel);

  // CP 1 Neon Transit Deck
  buildFloatingCrag(t, 1045, 675, 205, 86, 160);

  // Suspended cyber skybridge node (pass cleanly above OR below!)
  t.fillRect(1375, 625, 180, 26, TerrainMat.Steel);
  buildFloatingCrag(t, 1465, 835, 200, 72, 165);

  // CP 2 Hologram Plaza
  buildFloatingCrag(t, 1895, 675, 205, 86, 160);

  // Rooftop Deck 2
  buildFloatingCrag(t, 2325, 745, 195, 78, 160);
  t.fillRect(2240, 745, 170, 22, TerrainMat.Steel);

  buildFinishCliff(t, 645, 240, 150, 165);

  t.bakeVisuals('neon');

  return {
    id: 'track_s09_neon_alley',
    name: '09 · 霓虹雨巷',
    description: '暗夜赛博都市天际线：霓虹钢梁、雨夜全息风环与霓虹楼顶跑酷，体验电光疾驰！',
    biome: 'neon',
    medals: { gold: 15, silver: 22, bronze: 35 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 160, y: 635 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 霓虹天桥', pos: { x: 1045, y: 660 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 全息广场', pos: { x: 1895, y: 660 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2675, y: 630 },
    finishRadius: 48,
    signs: [
      { x: 465, y: 580, title: '赛博雨城 · 电光启程', hint: '抓稳霓虹电路穹顶，借全息风环飞跃雨夜天际线！' },
      { x: 1465, y: 545, title: '双层磁浮天桥', hint: '上路吃环冲金牌，下路踩弹垫稳过！' },
    ],
    waterfalls: [
      { x: 820, topY: 410, width: 32 },
      { x: 2110, topY: 410, width: 32 },
    ],
    lanterns: [
      { x: 98, y: 649, hanging: false, color: '#38f2ff' },
      { x: 980, y: 674, hanging: false, color: '#f472b6' },
      { x: 1465, y: 405, hanging: true, chainLen: 26, color: '#38f2ff' },
      { x: 1830, y: 674, hanging: false, color: '#38f2ff' },
      { x: 2610, y: 644, hanging: false, color: '#f472b6' },
    ],
    beams: [
      { x: 1388, topY: 405, bottomY: 625, width: 16 },
      { x: 1542, topY: 405, bottomY: 625, width: 16 },
    ],
    arrows: [
      { x: 235, y: 650, angleDeg: -16 },
      { x: 1110, y: 675, angleDeg: -14 },
      { x: 1960, y: 675, angleDeg: -16 },
    ],
    stars: [
      { id: 1, x: 820, y: 540 },
      { id: 2, x: 1465, y: 520 },
      { id: 3, x: 2110, y: 540 },
    ],
    pads: [
      { x: 595, y: 740, nx: 0.36, ny: -0.93, power: 580 },
      { x: 1465, y: 830, nx: 0.38, ny: -0.92, power: 595 },
      { x: 2325, y: 740, nx: 0.36, ny: -0.93, power: 580 },
    ],
    rings: [
      { x: 820, y: 585, dx: 0.96, dy: -0.26, boost: 255 },
      { x: 1465, y: 550, dx: 0.98, dy: -0.14, boost: 265 },
      { x: 2110, y: 585, dx: 0.96, dy: -0.26, boost: 255 },
    ],
  };
}

/**
 * 19 · 珊瑚浅湾 (Coral Lagoon) — Tier: 容易 · Biome: reef
 * Sunlit sunken Atlantean arches & bioluminescent coral caverns with gentle S-curves,
 * floating coral pillars & rising pearl-bubble wind currents!
 */
export function buildTrackE10CoralLagoon(headless = false): CourseData {
  const W = 3050;
  const H = 1280;
  const WATER = 1200;
  const t = new PixelTerrain(W, H, WATER, headless);

  t.fillRect(0, 0, W, H - 80, TerrainMat.Dirt);

  // Flowing underwater coral gallery opening into a bright central Atlantean grotto!
  carveTunnelSpine(t, [
    [165, 535, 128],
    [455, 495, 118],
    [765, 625, 120],
    [1085, 545, 122],
    [1445, 585, 138],
    [1815, 585, 138],
    [2145, 675, 120],
    [2455, 525, 118],
    [2755, 595, 124],
    [2895, 605, 128],
  ]);

  // Open turquoise trench below the central grotto & eastern drop
  t.fillRect(1225, 705, 840, 575, TerrainMat.Air);
  t.fillRect(2165, 765, 420, 515, TerrainMat.Air);

  // Floating coral reef wrap islands inside the bright Atlantean grotto
  buildGrappleIsland(t, 1465, 575, 42, false);
  buildGrappleIsland(t, 1795, 545, 42, false);

  // Start perch (y = 625, ceiling ~405 -> 220px clean hook!)
  buildPerch(t, 60, 625, 200, 135, 160);
  // CP 1 West Coral Shelf
  buildPerch(t, 990, 650, 195, 115, 165);
  // CP 2 East Reef Balcony
  buildPerch(t, 2050, 770, 190, 110, 165);
  // Finish Atlantean Altar
  buildPerch(t, 2755, 695, 240, 160, 175);

  t.bakeVisuals('reef');

  return {
    id: 'track_e10_coral_lagoon',
    name: '19 · 珊瑚浅湾',
    description: '阳光穿透波纹的珊瑚浅湾：穿过海藻拱廊与浮礁溶洞，伴着上浮珍珠气泡优雅绕礁！',
    biome: 'reef',
    medals: { gold: 17, silver: 26, bronze: 40 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 155, y: 610 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 珊瑚西台', pos: { x: 1088, y: 635 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 珍珠东礁', pos: { x: 2145, y: 755 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 2885, y: 680 },
    finishRadius: 48,
    signs: [
      { x: 455, y: 520, title: '珊瑚浅湾', hint: '顺着发光珊瑚拱廊摆荡，进入沉没遗迹溶洞！' },
      { x: 1630, y: 495, title: '浮礁双岛', hint: '绕过悬浮珊瑚礁，借洋流风环直冲对岸' },
    ],
    waterfalls: [
      { x: 765, topY: 505, width: 34 },
      { x: 1630, topY: 455, width: 38 },
      { x: 2455, topY: 412, width: 34 },
    ],
    lanterns: [
      { x: 96, y: 624, hanging: false },
      { x: 1030, y: 649, hanging: false },
      { x: 1630, y: 455, hanging: true, chainLen: 26 },
      { x: 2090, y: 769, hanging: false },
      { x: 2815, y: 694, hanging: false },
    ],
    beams: [
      { x: 455, topY: 385, bottomY: 605, width: 16 },
      { x: 2455, topY: 412, bottomY: 635, width: 16 },
    ],
    arrows: [
      { x: 225, y: 625, angleDeg: -14 },
      { x: 1145, y: 650, angleDeg: -12 },
      { x: 2205, y: 770, angleDeg: -26 },
    ],
    stars: [
      { id: 1, x: 765, y: 625 },
      { id: 2, x: 1630, y: 575 },
      { id: 3, x: 2455, y: 515 },
    ],
    pads: [
      { x: 765, y: 725, nx: 0.45, ny: -0.89, power: 560 },
    ],
    rings: [
      { x: 1630, y: 655, dx: 0.96, dy: -0.26, boost: 265 },
      { x: 2455, y: 545, dx: 0.96, dy: 0.28, boost: 260 },
    ],
  };
}
