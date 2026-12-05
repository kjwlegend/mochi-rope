import { PixelTerrain, TerrainMat } from '../../engine/physics/PixelTerrain';
import {
  buildCavernShell,
  buildFinishCliff,
  buildFloatingCrag,
  buildGrappleIsland,
  buildPerch,
  carveTunnelSpine,
} from '../CourseBuilderUtils';
import { CourseData } from '../SandboxMap';

/**
 * =========================================================================
 * TRUE HARDCORE "地狱" (HELL) TIER — 6 BRUTAL COMPLEX-TERRAIN GAUNTLETS (31..36)
 * Engineered for Worms Armageddon Rope Race veterans:
 *  - ZERO crutch bounce pads & ZERO free boost-ring elevators
 *  - Tight 126..138px sawtooth corridors & 115..135px opposing steel needle gates
 *  - Deep vertically-overlapping L-hook & T-hook 180° forced-wrap labyrinths
 *  - Narrow 220..230px 5-to-6-baffle steel-tooth vertical slalom chimneys
 *  - Compact 84..105px micro-perch checkpoints over open abyssal drops
 *  - Tiny 26..30px floating steel-core void shards interleaved with steel blades
 * =========================================================================
 */

/**
 * 31 · 翠棘绞廊 (Thornfang Labyrinth) — Tier: 地狱 · Biome: emerald
 * 3850 x 1680:
 *  1) 134px sawtooth low tunnel studded with 6 steel fangs + twin water drop pits
 *  2) Triple vertically-overlapping L/T-hook forced 180° wrap labyrinth over open abyss
 *  3) Narrow 225px 6-baffle steel-tooth vertical climb chimney (1000px ascent)
 *  4) Open-sky canopy chasm with 4 tiny 28px void shards & 2 mid-air vertical steel razor gates!
 */
export function buildTrackX01ThornfangLabyrinth(headless = false): CourseData {
  const W = 3850;
  const H = 1680;
  const WATER = 1595;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1440, TerrainMat.Dirt);

  // Open abyss below Section 2 (Wrap Maze), Section 3 (Chimney), and Section 4 (Void Razor Chasm)
  t.fillRect(1020, 1140, 1520, 540, TerrainMat.Air);
  t.fillRect(2675, 145, 1120, 1535, TerrainMat.Air);

  // SECTION 1: Tight 134px Sawtooth Emerald Tunnel (x: 135..1040)
  carveTunnelSpine(t, [
    [135, 985, 84],
    [325, 945, 68],
    [515, 835, 68],
    [715, 975, 68],
    [915, 855, 68],
    [1045, 915, 80],
  ]);
  // 5 protruding steel thorn-teeth tightening the corridor rhythm + twin abyssal water trap pits!
  t.fillRect(310, 865, 28, 38, TerrainMat.Steel);
  t.fillRect(500, 882, 28, 42, TerrainMat.Steel);
  t.fillRect(700, 895, 28, 36, TerrainMat.Steel);
  t.fillRect(895, 775, 28, 40, TerrainMat.Steel);
  t.fillRect(665, 1020, 105, 660, TerrainMat.Air); // Deep pit beneath dip

  buildPerch(t, 55, 1055, 150, 190, 138);

  // SECTION 2: Triple Vertically-Overlapping L/T-Hook Wrap Labyrinth (x: 1030..2260)
  t.fillRect(1030, 580, 1245, 575, TerrainMat.Air);
  for (let x = 1045; x <= 2265; x += 48) {
    t.fillCircle(x, 580 + Math.sin(x * 0.016) * 12, 26, TerrainMat.Dirt);
  }

  // Micro-perch CP 1 (92px wide!)
  buildPerch(t, 1020, 995, 92, 62, 138);

  // Hook 1: Deep hanging steel-lipped T-hook reaching down to y=945
  t.fillRect(1265, 575, 50, 345, TerrainMat.Dirt);
  t.fillRect(1225, 905, 128, 34, TerrainMat.Steel);

  // Rising Spike 1: Overlapping vertically UP to y=785 (160px vertical overlap with Hook 1!)
  t.fillRect(1465, 785, 52, 410, TerrainMat.Dirt);
  t.fillRect(1455, 768, 72, 28, TerrainMat.Steel);

  // Hook 2: Deep hanging L-hook down to y=955
  t.fillRect(1665, 575, 50, 355, TerrainMat.Dirt);
  t.fillRect(1625, 915, 128, 34, TerrainMat.Steel);

  // Rising Spike 2: Overlapping UP to y=760
  t.fillRect(1865, 760, 52, 435, TerrainMat.Dirt);
  t.fillRect(1855, 742, 72, 28, TerrainMat.Steel);

  // Hook 3: Final deep steel T-hook down to y=935 before Chimney!
  t.fillRect(2045, 575, 48, 335, TerrainMat.Dirt);
  t.fillRect(2015, 895, 112, 34, TerrainMat.Steel);

  // SECTION 3: Narrow 225px 6-Baffle Steel-Tooth Vertical Chimney (x: 2285..2510, y: 215..1165)
  t.fillRect(2285, 215, 225, 960, TerrainMat.Air);
  t.fillCapsule(2185, 985, 2395, 985, 92, TerrainMat.Air);
  // 6 alternating steel baffles protruding 98px into 225px shaft (~127px tight S-gaps!)
  t.fillRect(2275, 925, 96, 26, TerrainMat.Steel);
  t.fillRect(2420, 775, 98, 26, TerrainMat.Steel);
  t.fillRect(2275, 625, 96, 26, TerrainMat.Steel);
  t.fillRect(2420, 485, 98, 26, TerrainMat.Steel);
  t.fillRect(2275, 355, 96, 26, TerrainMat.Steel);
  t.fillRect(2422, 245, 94, 24, TerrainMat.Steel);

  // Micro-perch CP 2 at chimney base (sculpted AFTER entry capsule!)
  buildPerch(t, 2155, 1055, 96, 62, 138);

  // SECTION 4: Steep Steel-Jaw Dive -> Open-Sky Void Shards & Mid-Air Razor Gates!
  carveTunnelSpine(t, [
    [2395, 270, 92],
    [2645, 290, 88],
    [2775, 470, 82],
  ]);
  // Micro-perch CP 3 on summit ledge
  buildPerch(t, 2555, 375, 92, 54, 132);

  // 4 tiny 28px steel-core floating void shards + 2 floating vertical steel razor gates between them!
  buildGrappleIsland(t, 2865, 565, 28, true);
  // Floating Vertical Razor Gate 1 (open slot y: 500..645!)
  t.fillRect(2980, 290, 32, 210, TerrainMat.Steel);
  t.fillRect(2980, 650, 32, 290, TerrainMat.Steel);

  buildGrappleIsland(t, 3115, 490, 28, true);
  buildGrappleIsland(t, 3325, 605, 28, true);

  // Floating Vertical Razor Gate 2 (open slot y: 555..700!)
  t.fillRect(3440, 330, 32, 225, TerrainMat.Steel);
  t.fillRect(3440, 705, 32, 285, TerrainMat.Steel);

  buildGrappleIsland(t, 3565, 535, 28, true);

  // Compact Finish Spire (118px wide!)
  buildFinishCliff(t, 795, 118, 185, 165);

  t.bakeVisuals('emerald');

  return {
    id: 'track_x01_thornfang',
    name: '31 · 翠棘绞廊',
    description: '真·地狱开篇！134px 钢刺窄洞、三重深度重叠 T 钩绕角阵、六层 225px 钢齿窄井与浮空剃刀闸！',
    biome: 'emerald',
    medals: { gold: 36, silver: 52, bronze: 76 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 122, y: 1040 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 棘钩西口', pos: { x: 1066, y: 980 }, radius: 42, facing: 1 },
      { id: 2, label: 'CP 2 · 六齿井底', pos: { x: 2203, y: 1040 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 刃崖起跳点', pos: { x: 2601, y: 360 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3736, y: 780 },
    finishRadius: 46,
    signs: [
      { x: 400, y: 905, title: '① 翠棘钢牙道', hint: '极窄 134px 刺道，严控绳长避免蹭刺坠坑！' },
      { x: 1575, y: 695, title: '② 三重重叠 T 钩阵', hint: '零直线视野！深潜绕角 180° 甩翻钢矛！' },
      { x: 2395, y: 700, title: '③ 225px 六层钢齿井 ↑', hint: '无风环无弹垫，全靠极速反手 45° 接绳！' },
      { x: 3220, y: 420, title: '④ 虚空微岛剃刀闸', hint: '28px 微型浮岩间穿刺双道浮空钢闸！' },
    ],
    waterfalls: [
      { x: 1175, topY: 585, width: 30 },
      { x: 2395, topY: 215, width: 34 },
      { x: 3325, topY: 635, width: 26 },
    ],
    lanterns: [
      { x: 82, y: 1054, hanging: false },
      { x: 1045, y: 994, hanging: false },
      { x: 1575, y: 590, hanging: true, chainLen: 22 },
      { x: 2180, y: 1054, hanging: false },
      { x: 2580, y: 374, hanging: false },
      { x: 3705, y: 794, hanging: false },
    ],
    beams: [
      { x: 2305, topY: 225, bottomY: 1150, width: 14 },
      { x: 2490, topY: 225, bottomY: 1150, width: 14 },
    ],
    arrows: [
      { x: 175, y: 1055, angleDeg: -16 },
      { x: 1095, y: 995, angleDeg: 22 },
      { x: 2232, y: 1055, angleDeg: -66 },
      { x: 2628, y: 375, angleDeg: 32 },
    ],
    stars: [
      { id: 1, x: 715, y: 970 },
      { id: 2, x: 1685, y: 1015 },
      { id: 3, x: 3325, y: 505 },
    ],
    pads: [],
    rings: [],
  };
}

/**
 * 32 · 冰渊九重 (Ninefold Frost Spire) — Tier: 地狱 · Biome: glacier
 * 3650 x 1780:
 *  1) Razor 130px bottom ice-tooth tunnel
 *  2) Narrow 220px 5-baffle Chimney A -> spiked sky bridge -> 185px steel-tooth vertical PLUNGE chute!
 *  3) Four deep overlapping hanging steel ice-blades & tall spires over open glacier abyss
 *  4) Final 220px 6-baffle Summit Spire + dual 130px summit steel jaws!
 */
export function buildTrackX02NinefoldFrost(headless = false): CourseData {
  const W = 3650;
  const H = 1780;
  const WATER = 1695;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1550, TerrainMat.Dirt);

  // Open glacier abyss under Section 3 & Shaft bases
  t.fillRect(1680, 1210, 1460, 570, TerrainMat.Air);

  // SECTION 1: Low Razor Ice-Tooth Corridor (x: 125..920, y ~ 1435)
  carveTunnelSpine(t, [
    [125, 1435, 82],
    [325, 1405, 66],
    [525, 1475, 66],
    [725, 1395, 66],
    [915, 1435, 78],
  ]);
  t.fillRect(310, 1328, 28, 38, TerrainMat.Steel);
  t.fillRect(510, 1502, 28, 42, TerrainMat.Steel);
  t.fillRect(710, 1318, 28, 38, TerrainMat.Steel);
  t.fillRect(475, 1535, 105, 245, TerrainMat.Air); // Freezing pit trap under dip!
  buildPerch(t, 55, 1505, 145, 165, 135);

  // SECTION 2A: Narrow 220px 5-Baffle Chimney A (x: 920..1140, y: 235..1525)
  t.fillRect(920, 235, 220, 1295, TerrainMat.Air);
  t.fillCapsule(840, 1435, 1030, 1435, 86, TerrainMat.Air);
  t.fillRect(910, 1245, 96, 26, TerrainMat.Steel);
  t.fillRect(1050, 1025, 98, 26, TerrainMat.Steel);
  t.fillRect(910, 805, 96, 26, TerrainMat.Steel);
  t.fillRect(1050, 585, 98, 26, TerrainMat.Steel);
  t.fillRect(910, 385, 96, 26, TerrainMat.Steel);

  // Spiked Razor Ice Bridge (x: 1030..1625, y ~ 295)
  carveTunnelSpine(t, [
    [1030, 295, 88],
    [1285, 285, 68],
    [1525, 305, 68],
    [1645, 365, 80],
  ]);
  t.fillRect(1325, 205, 30, 44, TerrainMat.Steel);
  t.fillRect(1485, 335, 30, 44, TerrainMat.Steel);
  buildPerch(t, 1175, 370, 90, 52, 128); // CP 1 micro-perch

  // SECTION 2B: Narrow 205px Steel-Tooth Vertical Plunge Chute (x: 1555..1760, y: 345..1310!)
  t.fillRect(1555, 345, 205, 980, TerrainMat.Air);
  t.fillRect(1545, 555, 82, 26, TerrainMat.Steel);
  t.fillRect(1682, 765, 86, 26, TerrainMat.Steel);
  t.fillRect(1545, 975, 82, 26, TerrainMat.Steel);

  // SECTION 3: Four Overlapping Steel Ice-Blades & Spires Vault (x: 1750..2860)
  t.fillRect(1750, 620, 1140, 610, TerrainMat.Air);
  for (let x = 1765; x <= 2880; x += 48) {
    t.fillCircle(x, 620 + Math.sin(x * 0.015) * 12, 26, TerrainMat.Dirt);
  }

  // Blade 1 (hanging steel edge to y=1005)
  t.fillRect(1975, 615, 48, 365, TerrainMat.Dirt);
  t.fillRect(1945, 965, 108, 34, TerrainMat.Steel);

  // Rising Glacier Spire 1 (up to y=825 — 180px overlap!)
  t.fillRect(2165, 825, 50, 520, TerrainMat.Dirt);
  t.fillRect(2155, 808, 70, 28, TerrainMat.Steel);

  // Blade 2 (hanging down to y=1020)
  t.fillRect(2360, 615, 48, 380, TerrainMat.Dirt);
  t.fillRect(2330, 980, 108, 34, TerrainMat.Steel);

  // Rising Glacier Spire 2 (up to y=810)
  t.fillRect(2555, 810, 50, 535, TerrainMat.Dirt);
  t.fillRect(2545, 792, 70, 28, TerrainMat.Steel);

  // Blade 3 (hanging down to y=990 right before Chimney B!)
  t.fillRect(2725, 615, 46, 350, TerrainMat.Dirt);
  t.fillRect(2700, 950, 98, 32, TerrainMat.Steel);

  // Micro-perch CP 2 at plunge base (sculpted AFTER chute & vault!)
  buildPerch(t, 1695, 1145, 92, 60, 138);

  // SECTION 4: Final 220px 6-Baffle Summit Spire (x: 2895..3115, y: 215..1240)
  t.fillRect(2895, 215, 220, 1040, TerrainMat.Air);
  t.fillCapsule(2805, 1055, 3005, 1055, 92, TerrainMat.Air);
  t.fillRect(3025, 985, 98, 26, TerrainMat.Steel);
  t.fillRect(2885, 825, 96, 26, TerrainMat.Steel);
  t.fillRect(3025, 665, 98, 26, TerrainMat.Steel);
  t.fillRect(2885, 505, 96, 26, TerrainMat.Steel);
  t.fillRect(3025, 365, 98, 26, TerrainMat.Steel);

  // Micro-perch CP 3 at Summit Spire base
  buildPerch(t, 2775, 1125, 94, 60, 138);

  // Summit Dual Steel-Jaw Sprint -> Compact Finish Crown!
  carveTunnelSpine(t, [
    [3005, 280, 88],
    [3285, 285, 74],
    [3495, 295, 90],
  ]);
  t.fillRect(3235, 195, 30, 52, TerrainMat.Steel);
  t.fillRect(3345, 325, 30, 52, TerrainMat.Steel);
  buildPerch(t, 3445, 385, 145, 145, 150);

  t.bakeVisuals('glacier');

  return {
    id: 'track_x02_ninefold_frost',
    name: '32 · 冰渊九重',
    description: '九重极寒钢刃地牢：130px 冰刺道、220px 双极窄钢齿井、锯齿俯冲筒与三重深度重叠冰刃！',
    biome: 'glacier',
    medals: { gold: 38, silver: 54, bronze: 78 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 118, y: 1490 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 霜脊高桥', pos: { x: 1220, y: 355 }, radius: 42, facing: 1 },
      { id: 2, label: 'CP 2 · 刃渊西台', pos: { x: 1741, y: 1130 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 绝顶井底', pos: { x: 2822, y: 1110 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3525, y: 370 },
    finishRadius: 46,
    signs: [
      { x: 380, y: 1405, title: '① 冰牙低廊', hint: '擦冰刺而过，切入 220px 极窄一号冰井！' },
      { x: 1655, y: 660, title: '② 钢齿俯冲筒 ↓', hint: '下行通道也布满钢齿，控绳缓降切勿失控！' },
      { x: 2265, y: 715, title: '③ 冰刃重叠阵', hint: '180px 垂直交错冰刃，连发深潜 180° 绕甩！' },
      { x: 3005, y: 615, title: '④ 绝顶五齿井 ↑', hint: '最后一座 220px 极窄钢井，冲破双钢牙登顶！' },
    ],
    waterfalls: [
      { x: 1030, topY: 235, width: 34 },
      { x: 1658, topY: 345, width: 32 },
      { x: 3005, topY: 215, width: 34 },
    ],
    lanterns: [
      { x: 82, y: 1504, hanging: false },
      { x: 1198, y: 369, hanging: false },
      { x: 1720, y: 1144, hanging: false },
      { x: 2265, y: 630, hanging: true, chainLen: 22 },
      { x: 2800, y: 1124, hanging: false },
      { x: 3485, y: 384, hanging: false },
    ],
    beams: [
      { x: 942, topY: 245, bottomY: 1520, width: 14 },
      { x: 1118, topY: 245, bottomY: 1520, width: 14 },
      { x: 2918, topY: 225, bottomY: 1245, width: 14 },
      { x: 3092, topY: 225, bottomY: 1245, width: 14 },
    ],
    arrows: [
      { x: 172, y: 1505, angleDeg: -10 },
      { x: 1248, y: 370, angleDeg: 0 },
      { x: 1768, y: 1145, angleDeg: 18 },
      { x: 2848, y: 1125, angleDeg: -66 },
    ],
    stars: [
      { id: 1, x: 1030, y: 915 },
      { id: 2, x: 2384, y: 1075 },
      { id: 3, x: 3005, y: 745 },
    ],
    pads: [],
    rings: [],
  };
}

/**
 * 33 · 晶核迷宫 (Prism Core Labyrinth) — Tier: 地狱 · Biome: crystal
 * 3800 x 1760 — 4-DIRECTION MULTI-CHAMBER BOX-COIL CRYSTAL LABYRINTH!
 *  Start bottom-left (x=125, y=1445) ->
 *  1) Razor S-tunnel RIGHT to x=1220 ->
 *  2) Narrow 225px Z-Chimney UP to y=285 ->
 *  3) Upper-Deck Reverse-LEFT Needle Tunnel (facing -1, x=1330 -> 265) ->
 *  4) Far-West Steel-Tooth Drop Shaft (y=285 -> 885) ->
 *  5) Middle-Deck RIGHT 4-Hook Overlapping Crystal Maze (x=330 -> 2660, y~640..1080) ->
 *  6) Eastern Open-Abyss 4-Shard Void Crossing with floating crystal-steel monolith!
 */
export function buildTrackX03PrismLabyrinth(headless = false): CourseData {
  const W = 3800;
  const H = 1760;
  const WATER = 1675;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1520, TerrainMat.Dirt);

  // Open crystal abyss under the eastern void section (x: 2660..3745)
  t.fillRect(2660, 145, 1085, 1615, TerrainMat.Air);

  // SECTION 1: Bottom-Left Razor Crystal S-Tunnel RIGHT (x: 130..1260, y ~ 1425)
  carveTunnelSpine(t, [
    [130, 1435, 84],
    [360, 1385, 68],
    [600, 1485, 68],
    [840, 1380, 68],
    [1080, 1455, 70],
    [1295, 1435, 86],
  ]);
  t.fillRect(345, 1305, 28, 38, TerrainMat.Steel);
  t.fillRect(585, 1510, 28, 42, TerrainMat.Steel);
  t.fillRect(825, 1300, 28, 38, TerrainMat.Steel);
  t.fillRect(545, 1545, 115, 215, TerrainMat.Air);
  buildPerch(t, 55, 1505, 145, 155, 135);

  // SECTION 2: Center-Left 225px Z-Chimney UP (x: 1215..1440, y: 220..1510)
  t.fillRect(1215, 220, 225, 1295, TerrainMat.Air);
  t.fillRect(1205, 1255, 96, 26, TerrainMat.Steel);
  t.fillRect(1350, 1065, 98, 26, TerrainMat.Steel);
  t.fillRect(1205, 875, 96, 26, TerrainMat.Steel);
  t.fillRect(1350, 675, 98, 26, TerrainMat.Steel);
  t.fillRect(1205, 485, 96, 26, TerrainMat.Steel);

  // SECTION 3: Upper-Deck Reverse-LEFT Needle Tunnel (x: 1330 -> 265, y ~ 295)
  carveTunnelSpine(t, [
    [1330, 285, 86],
    [1085, 275, 68],
    [835, 325, 68],
    [585, 265, 68],
    [355, 305, 78],
  ]);
  t.fillRect(1065, 195, 28, 42, TerrainMat.Steel);
  t.fillRect(820, 355, 28, 44, TerrainMat.Steel);
  t.fillRect(570, 185, 28, 42, TerrainMat.Steel);

  // CP 1: Top-of-Chimney Reverse-LEFT launch micro-perch (facing -1!)
  buildPerch(t, 1450, 360, 92, 54, 130);
  // Carve little pocket for CP 1 right beside chimney exit!
  t.fillRect(1425, 220, 130, 140, TerrainMat.Air);
  buildPerch(t, 1445, 360, 96, 56, 130);

  // SECTION 4: Far-West Steel-Tooth Drop Shaft (x: 245..450, y: 285..960)
  t.fillRect(245, 285, 205, 690, TerrainMat.Air);
  t.fillRect(235, 475, 82, 26, TerrainMat.Steel);
  t.fillRect(372, 655, 86, 26, TerrainMat.Steel);

  // SECTION 5: Middle-Deck RIGHT Overlapping 4-Hook Crystal Maze (x: 430..2680, y: 635..1115!)
  // Notice: Shaft 1 (x: 1215..1440) intersects Middle-Deck — we bridge it cleanly with a solid steel ceiling/floor seal
  // wait!! Check topology: Shaft 1 goes from y=220 to y=1510 at x: 1215..1440!
  // If Middle-Deck runs at y=635..1115 across x=430..2680, it crosses Shaft 1 — that's actually AWESOME if
  // we put Middle-Deck starting at x: 430 -> 1140 (sealed left of Shaft 1? NO, then you couldn't pass Shaft 1!).
  // EVEN BETTER: Make Shaft 1 sit on the FAR RIGHT of Section 1? Wait: if Shaft 1 is at x: 1215..1440, crossing through
  // Shaft 1 at y=860 means you swing RIGHT across Shaft 1 through a steel window — OR clean non-intersecting 3-chamber topology:
  // Put Chimney UP on the LEFT-CENTER? No, crossing Shaft 1 via a steel cross-junction is super cool AND check:
  // Wait: if a player goes RIGHT on Middle-Deck into Shaft 1 (x: 1215..1440), they could fall down Shaft 1! That makes it even MORE intense,
  // OR to make sure players cannot skip Section 3 by jumping straight RIGHT from Shaft 1 into Middle-Deck without hitting CP 1:
  // Let's keep topology 100% NON-INTERSECTING so there is ZERO unintended skip!!
  // Look how clean a non-intersecting coil is:
  //   - Upper-Left Start (x: 125, y: 345) -> Section 1 Razor Tunnel RIGHT to x=1550
  //   - Center Drop Shaft DOWN (x: 1550, y: 300 -> 900)
  //   - Middle-Left Reverse-LEFT C-Hook Maze (x: 1550 -> 260, y: 680..1080)
  //   - Far-West Drop Shaft DOWN (x: 260, y: 900 -> 1440)
  //   - Bottom Razor Tunnel RIGHT under the whole maze (x: 260 -> 2120, y~1440) ->
  //   - East-Center 225px 6-Baffle Z-Chimney UP (x: 2140..2365, y: 1480 -> 240) ->
  //   - Open-Abyss Void Crossing RIGHT (x: 2660..3745)!
  // Let's clear & carve this CLEAN, ZERO-SKIP, 5-DIRECTION MASTERPIECE!
  t.fillRect(55, 86, W - 110, 1520, TerrainMat.Dirt);
  t.fillRect(2660, 145, 1085, 1615, TerrainMat.Air);

  // 1) UPPER-LEFT RAZOR TUNNEL (going RIGHT: x = 130 -> 1585, y ~ 295)
  carveTunnelSpine(t, [
    [130, 305, 84],
    [400, 265, 68],
    [680, 345, 68],
    [960, 260, 68],
    [1250, 335, 68],
    [1545, 295, 82],
  ]);
  t.fillRect(385, 185, 28, 38, TerrainMat.Steel);
  t.fillRect(665, 372, 28, 42, TerrainMat.Steel);
  t.fillRect(945, 180, 28, 38, TerrainMat.Steel);
  t.fillRect(1235, 365, 28, 42, TerrainMat.Steel);
  buildPerch(t, 55, 375, 145, 110, 135);

  // 2) CENTER STEEL-TOOTH DROP CHUTE (x: 1475..1675, y: 295..955)
  t.fillRect(1475, 295, 200, 675, TerrainMat.Air);
  t.fillRect(1465, 485, 80, 26, TerrainMat.Steel);
  t.fillRect(1600, 665, 84, 26, TerrainMat.Steel);

  // 3) MIDDLE DECK REVERSE-LEFT OVERLAPPING C-HOOK MAZE (x: 270..1675, y: 635..1075 — going LEFT!)
  t.fillRect(270, 635, 1405, 435, TerrainMat.Air);
  for (let x = 285; x <= 1465; x += 48) {
    t.fillCircle(x, 635 + Math.sin(x * 0.015) * 12, 24, TerrainMat.Dirt);
  }
  // 3 deep overlapping steel hooks + 2 rising crystal spears along the reverse-LEFT hall!
  t.fillRect(1265, 630, 48, 255, TerrainMat.Dirt);
  t.fillRect(1235, 865, 108, 32, TerrainMat.Steel);

  t.fillRect(1055, 815, 50, 275, TerrainMat.Dirt);
  t.fillRect(1045, 798, 70, 28, TerrainMat.Steel);

  t.fillRect(835, 630, 48, 265, TerrainMat.Dirt);
  t.fillRect(805, 875, 108, 32, TerrainMat.Steel);

  t.fillRect(615, 810, 50, 280, TerrainMat.Dirt);
  t.fillRect(605, 792, 70, 28, TerrainMat.Steel);

  // CP 1: Center Drop Base facing LEFT (-1)
  buildPerch(t, 1545, 975, 96, 56, 138);

  // 4) FAR-WEST DROP CHUTE (x: 245..445, y: 865..1495)
  t.fillRect(245, 865, 200, 640, TerrainMat.Air);
  t.fillRect(235, 1115, 80, 26, TerrainMat.Steel);

  // 5) BOTTOM DECK RAZOR TUNNEL (going RIGHT: x = 345 -> 2250, y ~ 1435)
  carveTunnelSpine(t, [
    [345, 1435, 86],
    [665, 1390, 68],
    [985, 1485, 68],
    [1315, 1385, 68],
    [1645, 1480, 68],
    [1975, 1405, 72],
    [2245, 1435, 88],
  ]);
  t.fillRect(935, 1540, 115, 220, TerrainMat.Air);
  t.fillRect(1595, 1535, 115, 225, TerrainMat.Air);
  t.fillRect(650, 1310, 28, 38, TerrainMat.Steel);
  t.fillRect(1300, 1305, 28, 38, TerrainMat.Steel);
  buildPerch(t, 265, 1515, 96, 62, 138); // CP 2 facing RIGHT (+1)

  // 6) EAST-CENTER 225px 6-BAFFLE STEEL CHIMNEY UP (x: 2150..2375, y: 215..1515!)
  t.fillRect(2150, 215, 225, 1305, TerrainMat.Air);
  t.fillRect(2140, 1265, 96, 26, TerrainMat.Steel);
  t.fillRect(2285, 1075, 98, 26, TerrainMat.Steel);
  t.fillRect(2140, 885, 96, 26, TerrainMat.Steel);
  t.fillRect(2285, 695, 98, 26, TerrainMat.Steel);
  t.fillRect(2140, 505, 96, 26, TerrainMat.Steel);
  t.fillRect(2285, 335, 98, 26, TerrainMat.Steel);

  // Summit Exit Tunnel -> Open-Abyss Void Crossing!
  carveTunnelSpine(t, [
    [2265, 275, 90],
    [2565, 295, 86],
    [2735, 455, 82],
  ]);
  buildPerch(t, 2465, 375, 92, 54, 132); // CP 3 on summit void launch!

  // 7) EASTERN OPEN-VOID 4-SHARD CROSSING + FLOATING PRISM RAZOR MONOLITH!
  buildGrappleIsland(t, 2855, 565, 27, true);
  buildGrappleIsland(t, 3095, 465, 27, true);
  // Mid-void floating steel razor gate (open slot y: 495..635!)
  t.fillRect(3220, 265, 32, 230, TerrainMat.Steel);
  t.fillRect(3220, 640, 32, 315, TerrainMat.Steel);

  buildGrappleIsland(t, 3355, 575, 27, true);
  buildGrappleIsland(t, 3555, 495, 27, true);

  buildFinishCliff(t, 765, 118, 195, 165);

  t.bakeVisuals('crystal');

  return {
    id: 'track_x03_prism_labyrinth',
    name: '33 · 晶核迷宫',
    description: '五向折返幽晶死阵！顶廊右冲 → 锯齿降筒 → 中层左向钢钩迷宫 → 底层右穿 → 六齿窄井 → 虚空碎晶闸！',
    biome: 'crystal',
    medals: { gold: 40, silver: 56, bronze: 82 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 118, y: 360 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 中降左转台', pos: { x: 1593, y: 960 }, radius: 42, facing: -1 },
      { id: 2, label: 'CP 2 · 西底折返台', pos: { x: 313, y: 1500 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 晶巅起跳台', pos: { x: 2511, y: 360 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3686, y: 750 },
    finishRadius: 46,
    signs: [
      { x: 420, y: 275, title: '① 顶廊晶刺 →', hint: '极窄顶廊高速向右切入中央俯冲井！' },
      { x: 1385, y: 760, title: '← ② 反向钢钩迷宫', hint: '左向连续绕过钢钩与升矛，跌入西井！' },
      { x: 2262, y: 800, title: '③ 六层 225px 晶井 ↑', hint: '垂直攀升 1300px 直达东崖虚空！' },
      { x: 3180, y: 390, title: '④ 27px 碎晶剃刀门', hint: '四座微型浮晶 + 浮空钢闸，最后一步决定生死！' },
    ],
    waterfalls: [
      { x: 1575, topY: 295, width: 32 },
      { x: 345, topY: 865, width: 30 },
      { x: 2262, topY: 215, width: 34 },
    ],
    lanterns: [
      { x: 82, y: 374, hanging: false },
      { x: 1618, y: 974, hanging: false },
      { x: 945, y: 645, hanging: true, chainLen: 20 },
      { x: 292, y: 1514, hanging: false },
      { x: 2492, y: 374, hanging: false },
      { x: 3655, y: 764, hanging: false },
    ],
    beams: [
      { x: 2172, topY: 225, bottomY: 1505, width: 14 },
      { x: 2352, topY: 225, bottomY: 1505, width: 14 },
    ],
    arrows: [
      { x: 170, y: 375, angleDeg: -14 },
      { x: 1565, y: 975, angleDeg: -162 },
      { x: 342, y: 1515, angleDeg: -12 },
      { x: 2540, y: 375, angleDeg: 28 },
    ],
    stars: [
      { id: 1, x: 960, y: 265 },
      { id: 2, x: 855, y: 965 },
      { id: 3, x: 3095, y: 375 },
    ],
    pads: [],
    rings: [],
  };
}

/**
 * 34 · 炎狱炼炉 (Crucible of Cinders) — Tier: 地狱 · Biome: volcano (allowGrenades: true!)
 * 3900 x 1720:
 *  1) Razor 134px magma trench with steel fangs & lava pit
 *  2) Double-Fortress of Six Walls — stacked 3-wall fragile blast bunkers with tight 125px steel-jaw bypasses
 *     and a deep hanging steel C-hook between them!
 *  3) Narrow 225px 5-baffle steel-and-brick volcanic exhaust chimney
 *  4) Massive 1250px open-lava sea crossed via 5 tiny 28px steel-core anvils + 2 hanging steel lava-curtains!
 */
export function buildTrackX04CrucibleCinders(headless = false): CourseData {
  const W = 3900;
  const H = 1720;
  const WATER = 1635;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1480, TerrainMat.Dirt);

  // Open lava sea beneath Sections 2, 3 & 4
  t.fillRect(980, 1140, 1520, 580, TerrainMat.Air);
  t.fillRect(2625, 145, 1220, 1575, TerrainMat.Air);

  // SECTION 1: Razor 134px Magma Trench (x: 130..995)
  carveTunnelSpine(t, [
    [130, 995, 84],
    [335, 955, 68],
    [545, 845, 68],
    [765, 995, 68],
    [975, 915, 82],
  ]);
  t.fillRect(320, 875, 28, 38, TerrainMat.Steel);
  t.fillRect(530, 892, 28, 42, TerrainMat.Steel);
  t.fillRect(715, 1040, 105, 680, TerrainMat.Air); // Lava pit trap!
  buildPerch(t, 55, 1065, 145, 190, 138);

  // SECTION 2: Fortress of Six Walls + Interlocking Steel C-Hook (x: 980..2220)
  t.fillRect(980, 560, 1255, 600, TerrainMat.Air);
  for (let x = 995; x <= 2225; x += 48) {
    t.fillCircle(x, 560 + Math.sin(x * 0.015) * 12, 26, TerrainMat.Dirt);
  }
  buildPerch(t, 970, 1005, 92, 62, 138); // CP 1 micro-perch

  // Bunker A (x: 1185..1545): 3 fragile blast walls in middle + razor steel-tooth upper passage (~130px!)
  t.fillRect(1185, 765, 360, 26, TerrainMat.Steel);
  t.fillRect(1185, 975, 360, 26, TerrainMat.Steel);
  t.fillRect(1245, 791, 34, 184, TerrainMat.Fragile);
  t.fillRect(1345, 791, 34, 184, TerrainMat.Fragile);
  t.fillRect(1445, 791, 34, 184, TerrainMat.Fragile);
  t.fillRect(1345, 555, 38, 105, TerrainMat.Steel); // Tight upper steel tooth!

  // Deep Interlocking Steel C-Hook between Bunker A & Bunker B
  t.fillRect(1675, 555, 48, 360, TerrainMat.Dirt);
  t.fillRect(1640, 895, 118, 34, TerrainMat.Steel);

  // Bunker B (x: 1845..2145): 3 fragile blast walls + overhanging steel jaw
  t.fillRect(1845, 755, 300, 26, TerrainMat.Steel);
  t.fillRect(1845, 965, 300, 26, TerrainMat.Steel);
  t.fillRect(1900, 781, 34, 184, TerrainMat.Fragile);
  t.fillRect(1980, 781, 34, 184, TerrainMat.Fragile);
  t.fillRect(2060, 781, 34, 184, TerrainMat.Fragile);
  t.fillRect(1980, 555, 38, 98, TerrainMat.Steel);

  // SECTION 3: Narrow 225px 5-Baffle Volcanic Exhaust Chimney (x: 2245..2470, y: 215..1165)
  t.fillRect(2245, 215, 225, 960, TerrainMat.Air);
  t.fillCapsule(2155, 985, 2360, 985, 92, TerrainMat.Air);
  t.fillRect(2235, 885, 96, 26, TerrainMat.Steel);
  t.fillRect(2380, 715, 98, 26, TerrainMat.Steel);
  t.fillRect(2235, 545, 96, 26, TerrainMat.Steel);
  t.fillRect(2380, 385, 98, 26, TerrainMat.Steel);
  t.fillRect(2235, 245, 94, 24, TerrainMat.Steel);

  // Micro-perch CP 2 at Chimney Base (sculpted AFTER entry capsule!)
  buildPerch(t, 2135, 1055, 94, 62, 138);

  // SECTION 4: Steep Steel-Jaw Dive -> 1250px Lava Sea + 5 Tiny 28px Anvils + 2 Hanging Steel Curtains!
  carveTunnelSpine(t, [
    [2360, 270, 90],
    [2585, 290, 86],
    [2705, 470, 82],
  ]);
  buildPerch(t, 2505, 375, 92, 54, 132); // CP 3 summit rim

  buildGrappleIsland(t, 2815, 565, 28, true);
  // Hanging Lava Steel Curtain 1 (must dive low under y=655 & whip up to Anvil 2!)
  t.fillRect(2935, 305, 34, 345, TerrainMat.Steel);
  buildGrappleIsland(t, 3065, 515, 28, true);
  buildGrappleIsland(t, 3275, 615, 28, true);
  // Hanging Lava Steel Curtain 2 (dive under y=685 & whip up!)
  t.fillRect(3395, 325, 34, 355, TerrainMat.Steel);
  buildGrappleIsland(t, 3515, 525, 28, true);
  buildGrappleIsland(t, 3685, 605, 28, true);

  // Compact Finish Forge Altar
  buildFinishCliff(t, 815, 118, 195, 165);

  t.bakeVisuals('volcano');

  return {
    id: 'track_x04_crucible_cinders',
    name: '34 · 炎狱炼炉',
    description: '高爆炼狱死城！钢牙熔沟、六壁双钢堡、深悬 C 钢钩、五齿排气井与双帘熔海五连微砧！',
    biome: 'volcano',
    medals: { gold: 39, silver: 56, bronze: 82 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 118, y: 1050 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 炼堡西口', pos: { x: 1016, y: 990 }, radius: 42, facing: 1 },
      { id: 2, label: 'CP 2 · 熔井底台', pos: { x: 2182, y: 1040 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 熔海崖沿', pos: { x: 2551, y: 360 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3786, y: 800 },
    finishRadius: 46,
    signs: [
      { x: 400, y: 915, title: '① 炎牙熔沟', hint: '极窄管道连跃岩浆深坑，直插六壁钢堡！' },
      { x: 1365, y: 715, title: '② 六壁双钢堡', hint: '中层按 G 悬空连爆六墙，或贴顶钢缝极限绕穿！' },
      { x: 2358, y: 695, title: '③ 225px 排气钢井 ↑', hint: '五层交错钢板急速拉升冲向火山口' },
      { x: 3180, y: 420, title: '④ 双帘熔海五微砧', hint: '五座 28px 钢砧 + 两道悬空铁幕，失手即坠岩浆！' },
    ],
    waterfalls: [
      { x: 1120, topY: 565, width: 30 },
      { x: 2358, topY: 215, width: 34 },
      { x: 3275, topY: 645, width: 26 },
    ],
    lanterns: [
      { x: 82, y: 1064, hanging: false },
      { x: 995, y: 1004, hanging: false },
      { x: 1695, y: 565, hanging: true, chainLen: 22 },
      { x: 2160, y: 1054, hanging: false },
      { x: 2530, y: 374, hanging: false },
      { x: 3755, y: 814, hanging: false },
    ],
    beams: [
      { x: 1200, topY: 791, bottomY: 975, width: 14 },
      { x: 1530, topY: 791, bottomY: 975, width: 14 },
      { x: 2268, topY: 225, bottomY: 1150, width: 14 },
      { x: 2448, topY: 225, bottomY: 1150, width: 14 },
    ],
    arrows: [
      { x: 170, y: 1065, angleDeg: -16 },
      { x: 1045, y: 1005, angleDeg: -12 },
      { x: 2212, y: 1055, angleDeg: -66 },
      { x: 2578, y: 375, angleDeg: 32 },
    ],
    stars: [
      { id: 1, x: 765, y: 985 },
      { id: 2, x: 1412, y: 882 },
      { id: 3, x: 3275, y: 515 },
    ],
    pads: [],
    rings: [],
  };
}

/**
 * 35 · 冥樱死阵 (Nether Sakura Citadel) — Tier: 地狱 · Biome: sakura
 * 3950 x 1780 — 4-STAGE MONUMENTAL TWILIGHT ENDURANCE CITADEL!
 *  1) Full-width Top Razor Roof Sprint RIGHT (x: 125 -> 3620, 134px tube with 7 steel teeth!)
 *  2) East Steel-Tooth Plunge -> Reverse-LEFT 5-Hook Overlapping Temple Maze (3100px of continuous wraps!)
 *  3) West Needle Plunge -> Lower-Left Triple 130px Steel Needle Gates over crimson lake
 *  4) Lower-Right 2100px Open-Abyss 7-Shard Blind Sprint interleaved with 2 rising steel torii spires!
 */
export function buildTrackX05NetherSakura(headless = false): CourseData {
  const W = 3950;
  const H = 1780;
  const WATER = 1695;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1550, TerrainMat.Dirt);

  // SECTION 1: Top Full-Width Razor Sprint RIGHT (x: 125 -> 3660, y ~ 255, radius 67..72px!)
  carveTunnelSpine(t, [
    [125, 265, 82],
    [475, 225, 67],
    [855, 315, 67],
    [1245, 225, 67],
    [1645, 315, 67],
    [2045, 225, 67],
    [2445, 315, 67],
    [2845, 225, 67],
    [3245, 310, 68],
    [3585, 285, 82],
    [3695, 355, 88],
  ]);
  // 6 crisp steel ceiling/floor teeth along the razor sprint!
  t.fillRect(460, 148, 26, 36, TerrainMat.Steel);
  t.fillRect(840, 342, 26, 40, TerrainMat.Steel);
  t.fillRect(1230, 148, 26, 36, TerrainMat.Steel);
  t.fillRect(1630, 342, 26, 40, TerrainMat.Steel);
  t.fillRect(2030, 148, 26, 36, TerrainMat.Steel);
  t.fillRect(2830, 148, 26, 36, TerrainMat.Steel);
  buildPerch(t, 55, 335, 140, 95, 128);

  // East Steel-Tooth Plunge Chute (x: 3590..3790, y: 345..955)
  t.fillRect(3590, 345, 200, 620, TerrainMat.Air);
  t.fillRect(3580, 535, 82, 26, TerrainMat.Steel);
  t.fillRect(3715, 705, 84, 26, TerrainMat.Steel);

  // SECTION 2: Reverse-LEFT 5-Hook Overlapping Temple Maze (x: 265..3785, y: 615..1035!)
  t.fillRect(265, 615, 3520, 415, TerrainMat.Air);
  for (let x = 285; x <= 3580; x += 48) {
    t.fillCircle(x, 615 + Math.sin(x * 0.015) * 12, 24, TerrainMat.Dirt);
  }
  // 5 alternating overlapping hanging steel hooks & rising steel spires across 3000px!
  const leftMazeHooks = [3255, 2655, 2055, 1455, 855];
  for (const hx of leftMazeHooks) {
    t.fillRect(hx, 610, 46, 245, TerrainMat.Dirt);
    t.fillRect(hx - 28, 835, 102, 30, TerrainMat.Steel);
  }
  const leftMazeSpires = [2955, 2355, 1755, 1155];
  for (const sx of leftMazeSpires) {
    t.fillRect(sx, 785, 48, 265, TerrainMat.Dirt);
    t.fillRect(sx - 10, 768, 68, 26, TerrainMat.Steel);
  }
  // CP 1: East Plunge Base facing LEFT (-1)
  buildPerch(t, 3655, 955, 96, 58, 138);

  // West Drop Chute (x: 240..440, y: 865..1485)
  t.fillRect(240, 865, 200, 625, TerrainMat.Air);
  t.fillRect(230, 1115, 82, 26, TerrainMat.Steel);

  // SECTION 3 + 4: Lower Abyss Hall (x: 345..3895, y: 1125..1780 — open crimson lake below!)
  t.fillRect(345, 1135, 3550, 645, TerrainMat.Air);
  for (let x = 365; x <= 1650; x += 48) {
    t.fillCircle(x, 1135 + Math.sin(x * 0.015) * 12, 24, TerrainMat.Dirt);
  }
  // Lower-Left: Triple 130px Steel Needle Gates over the lake (x: 625, 945, 1265)!
  // Gate 1 (slot y: 1255..1395 -> 140px)
  t.fillRect(625, 1135, 38, 120, TerrainMat.Steel);
  t.fillRect(625, 1400, 38, 380, TerrainMat.Steel);
  // Gate 2 (shifted HIGH! slot y: 1185..1325 -> 140px)
  t.fillRect(945, 1135, 38, 50, TerrainMat.Steel);
  t.fillRect(945, 1330, 38, 450, TerrainMat.Steel);
  // Gate 3 (shifted LOW! slot y: 1335..1475 -> 140px)
  t.fillRect(1265, 1135, 38, 200, TerrainMat.Steel);
  t.fillRect(1265, 1480, 38, 300, TerrainMat.Steel);

  // CP 2: West Drop Base facing RIGHT (+1)
  buildPerch(t, 255, 1465, 96, 60, 138);
  // CP 3: Mid Crimson Spur right before the 7-shard lake crossing!
  buildFloatingCrag(t, 1545, 1465, 92, 58, 142);

  // SECTION 4: 7 Tiny 28px Steel-Core Sakura Shards + 2 Rising Steel Torii Spires over 2150px lake!
  buildGrappleIsland(t, 1775, 1335, 28, true);
  buildGrappleIsland(t, 2025, 1255, 28, true);
  buildGrappleIsland(t, 2275, 1355, 28, true);
  // Rising Steel Torii Spire 1 (must whip OVER y=1340!)
  t.fillRect(2415, 1355, 36, 425, TerrainMat.Steel);

  buildGrappleIsland(t, 2555, 1245, 28, true);
  buildGrappleIsland(t, 2815, 1345, 28, true);
  // Rising Steel Torii Spire 2 (must whip OVER y=1330!)
  t.fillRect(2955, 1345, 36, 435, TerrainMat.Steel);

  buildGrappleIsland(t, 3105, 1245, 28, true);
  buildGrappleIsland(t, 3365, 1345, 28, true);
  buildGrappleIsland(t, 3615, 1275, 28, true);

  // Compact Finish Altar (120px wide!)
  buildFinishCliff(t, 1455, 120, 175, 165);

  t.bakeVisuals('sakura');

  return {
    id: 'track_x05_nether_sakura',
    name: '35 · 冥樱死阵',
    description: '超长 3950px 四段冥樱要塞：全幅钢刺顶廊 → 五连左向重叠钢钩 → 湖面三连针眼 → 八连微岩盲甩！',
    biome: 'sakura',
    medals: { gold: 42, silver: 60, bronze: 88 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 115, y: 320 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 东降逆廊', pos: { x: 3703, y: 940 }, radius: 42, facing: -1 },
      { id: 2, label: 'CP 2 · 西降湖台', pos: { x: 303, y: 1450 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 冥湖起点', pos: { x: 1545, y: 1450 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3835, y: 1440 },
    finishRadius: 46,
    signs: [
      { x: 430, y: 245, title: '① 顶廊六刺冲锋 →', hint: '134px 极窄长廊贯穿全图，精准贴顶不碰刺！' },
      { x: 3395, y: 765, title: '← ② 五连反向钢钩阵', hint: '3000px 连续反手左向绕钩，切忌失速！' },
      { x: 785, y: 1265, title: '③ 湖面三重针眼 →', hint: '中 → 高 → 低三道 140px 钢窗！' },
      { x: 2415, y: 1175, title: '④ 八连微岩钢柱海', hint: '翻越双钢柱，八连 28px 微型浮岩冲线！' },
    ],
    waterfalls: [
      { x: 3690, topY: 345, width: 32 },
      { x: 340, topY: 865, width: 30 },
      { x: 2555, topY: 1275, width: 26 },
    ],
    lanterns: [
      { x: 80, y: 334, hanging: false },
      { x: 1645, y: 245, hanging: true, chainLen: 16 },
      { x: 3728, y: 954, hanging: false },
      { x: 2075, y: 625, hanging: true, chainLen: 20 },
      { x: 280, y: 1464, hanging: false },
      { x: 1525, y: 1464, hanging: false },
      { x: 3805, y: 1454, hanging: false },
    ],
    beams: [
      { x: 1245, topY: 160, bottomY: 295, width: 14 },
      { x: 2445, topY: 245, bottomY: 385, width: 14 },
    ],
    arrows: [
      { x: 166, y: 335, angleDeg: -10 },
      { x: 3678, y: 955, angleDeg: -162 },
      { x: 330, y: 1465, angleDeg: -14 },
      { x: 1575, y: 1465, angleDeg: -22 },
    ],
    stars: [
      { id: 1, x: 2045, y: 235 },
      { id: 2, x: 1775, y: 695 },
      { id: 3, x: 2555, y: 1165 },
    ],
    pads: [],
    rings: [],
  };
}

/**
 * 36 · 终焉神殿 (Pantheon of the Void) — Tier: 地狱 · Biome: abyss (allowGrenades: true!)
 * 4200 x 1800 — THE ULTIMATE FINAL BOSS OF MOCHI ROPE!
 *  Stage I   : 128px ultra-tight razor wave corridor with 5 steel fangs + twin void drop pits
 *  Stage II  : Triple overlapping T-hook abyss maze + central fragile obsidian blast bastion
 *  Stage III : 220px 6-baffle steel-tooth chimney climbing 1160px straight up
 *  Stage IV  : Steep triple steel-jaw needle dive onto an 88px micro launch spire
 *  Stage V   : 1150px open-void crossing via 5 tiny 26px steel-core shards + 2 floating steel monolith gates!
 */
export function buildTrackX06VoidPantheon(headless = false): CourseData {
  const W = 4200;
  const H = 1800;
  const WATER = 1715;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1560, TerrainMat.Dirt);

  // Open astral abyss below Stages II, III & V!
  t.fillRect(940, 1210, 1460, 590, TerrainMat.Air);
  t.fillRect(2935, 145, 1210, 1655, TerrainMat.Air);

  // STAGE I: Ultra-Tight 128px Razor Void Teeth (x: 125..975)
  carveTunnelSpine(t, [
    [125, 1085, 82],
    [305, 1045, 65],
    [490, 925, 65],
    [685, 1075, 65],
    [875, 945, 66],
    [975, 995, 78],
  ]);
  t.fillRect(290, 968, 26, 36, TerrainMat.Steel);
  t.fillRect(475, 972, 26, 40, TerrainMat.Steel);
  t.fillRect(670, 998, 26, 36, TerrainMat.Steel);
  t.fillRect(860, 868, 26, 36, TerrainMat.Steel);
  t.fillRect(635, 1120, 105, 680, TerrainMat.Air); // Deep void trap under dip!
  buildPerch(t, 55, 1155, 140, 195, 135);

  // STAGE II: Triple Overlapping T-Hook Abyss Maze + Obsidian Blast Bastion (x: 960..2045)
  t.fillRect(960, 615, 1105, 615, TerrainMat.Air);
  for (let x = 975; x <= 2055; x += 48) {
    t.fillCircle(x, 615 + Math.sin(x * 0.015) * 12, 26, TerrainMat.Dirt);
  }
  buildPerch(t, 955, 1075, 88, 60, 136); // CP 1 micro-perch (88px!)

  // T-Hook 1 (down to y=1005)
  t.fillRect(1175, 610, 48, 370, TerrainMat.Dirt);
  t.fillRect(1140, 965, 118, 34, TerrainMat.Steel);

  // Central Obsidian Steel Blast Bastion (overlapping UP to y=825! Fast mid blast chamber + tight 125px upper steel slot!)
  t.fillRect(1365, 825, 275, 26, TerrainMat.Steel);
  t.fillRect(1365, 1035, 275, 26, TerrainMat.Steel);
  t.fillRect(1430, 851, 34, 184, TerrainMat.Fragile);
  t.fillRect(1545, 851, 34, 184, TerrainMat.Fragile);
  t.fillRect(1485, 610, 38, 102, TerrainMat.Steel); // Razor upper tooth above bastion!

  // T-Hook 2 (down to y=995 right before chimney!)
  t.fillRect(1785, 610, 48, 360, TerrainMat.Dirt);
  t.fillRect(1755, 955, 112, 34, TerrainMat.Steel);

  // STAGE III: Narrow 220px 6-Baffle Abyssal Chimney (x: 2055..2275, y: 210..1365 — 1155px climb!)
  t.fillRect(2055, 210, 220, 1170, TerrainMat.Air);
  t.fillCapsule(1955, 1085, 2165, 1085, 92, TerrainMat.Air);
  t.fillRect(2045, 1055, 96, 26, TerrainMat.Steel);
  t.fillRect(2185, 895, 98, 26, TerrainMat.Steel);
  t.fillRect(2045, 735, 96, 26, TerrainMat.Steel);
  t.fillRect(2185, 575, 98, 26, TerrainMat.Steel);
  t.fillRect(2045, 415, 96, 26, TerrainMat.Steel);
  t.fillRect(2185, 275, 96, 24, TerrainMat.Steel);

  // CP 2: Chimney Base micro-perch (sculpted AFTER entry capsule!)
  buildPerch(t, 1925, 1155, 90, 60, 136);

  // STAGE IV: Triple Steel-Jaw Needle Dive -> Micro Launch Spire (x: 2170..2965)
  carveTunnelSpine(t, [
    [2170, 265, 88],
    [2445, 285, 84],
    [2705, 485, 80],
    [2935, 675, 82],
  ]);
  // Triple opposing steel jaws along the steep dive!
  t.fillRect(2565, 265, 32, 108, TerrainMat.Steel);
  t.fillRect(2545, 495, 32, 115, TerrainMat.Steel);
  t.fillRect(2775, 435, 32, 115, TerrainMat.Steel);
  t.fillRect(2755, 675, 32, 115, TerrainMat.Steel);

  // CP 3: Summit micro-perch before the dive
  buildPerch(t, 2345, 370, 88, 52, 130);

  // STAGE V: 1150px Open-Void Crossing — 5 Tiny 26px Shards + 2 Floating Steel Monolith Gates!
  buildGrappleIsland(t, 3055, 625, 26, true);
  // Floating Steel Monolith Gate 1 (open slot y: 515..655 -> 140px!)
  t.fillRect(3170, 295, 32, 220, TerrainMat.Steel);
  t.fillRect(3170, 660, 32, 310, TerrainMat.Steel);

  buildGrappleIsland(t, 3295, 525, 26, true);
  buildGrappleIsland(t, 3505, 645, 26, true);

  // Floating Steel Monolith Gate 2 (open slot y: 545..685 -> 140px!)
  t.fillRect(3620, 325, 32, 220, TerrainMat.Steel);
  t.fillRect(3620, 690, 32, 310, TerrainMat.Steel);

  buildGrappleIsland(t, 3745, 535, 26, true);
  buildGrappleIsland(t, 3925, 635, 26, true);

  // Optional final fragile obsidian barrier floating right in front of the Pantheon Altar (open above & below!)
  t.fillRect(3995, 760, 30, 125, TerrainMat.Fragile);

  // Final Compact Pantheon Altar (112px wide!)
  buildFinishCliff(t, 885, 112, 205, 165);

  t.bakeVisuals('abyss');

  return {
    id: 'track_x06_void_pantheon',
    name: '36 · 终焉神殿',
    description: '4200px 终极真·地狱神殿！128px 极窄钢牙开局、双 T 钩黑曜爆破堡、六层 220px 绝壁井、双刃俯冲与五微岛浮空双钢闸！',
    biome: 'abyss',
    medals: { gold: 46, silver: 66, bronze: 96 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 112, y: 1140 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 深渊西柱', pos: { x: 999, y: 1060 }, radius: 42, facing: 1 },
      { id: 2, label: 'CP 2 · 终井微台', pos: { x: 1970, y: 1140 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 刃俯崖顶', pos: { x: 2389, y: 355 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 4089, y: 870 },
    finishRadius: 46,
    signs: [
      { x: 380, y: 1005, title: '① 128px 剃刀虚空', hint: '全作最窄极速开局，严防钢牙与暗渊！' },
      { x: 1502, y: 765, title: '② T 钩黑曜堡', hint: '下潜绕钢钩 → 按 G 炸穿双壁或顶缝极限绕过！' },
      { x: 2165, y: 765, title: '③ 六层 220px 终井 ↑', hint: '1155px 垂直攀升，零失误通过六道钢齿！' },
      { x: 3425, y: 420, title: '⑤ 五微岛双钢闸', hint: '26px 极微浮晶穿刺双道浮空钢闸，登临终焉神殿！' },
    ],
    waterfalls: [
      { x: 1090, topY: 620, width: 28 },
      { x: 2165, topY: 210, width: 34 },
      { x: 3505, topY: 675, width: 26 },
    ],
    lanterns: [
      { x: 78, y: 1154, hanging: false },
      { x: 978, y: 1074, hanging: false },
      { x: 1502, y: 851, hanging: true, chainLen: 18 },
      { x: 1950, y: 1154, hanging: false },
      { x: 2368, y: 369, hanging: false },
      { x: 4058, y: 884, hanging: false },
    ],
    beams: [
      { x: 2078, topY: 220, bottomY: 1360, width: 14 },
      { x: 2252, topY: 220, bottomY: 1360, width: 14 },
    ],
    arrows: [
      { x: 162, y: 1155, angleDeg: -14 },
      { x: 1025, y: 1075, angleDeg: 20 },
      { x: 1995, y: 1155, angleDeg: -66 },
      { x: 2415, y: 370, angleDeg: 32 },
    ],
    stars: [
      { id: 1, x: 685, y: 1065 },
      { id: 2, x: 1502, y: 942 },
      { id: 3, x: 3505, y: 545 },
    ],
    pads: [],
    rings: [],
  };
}
