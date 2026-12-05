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
 * NEW-BIOME HIGH-SKILL (高级 · 35..37) & TRUE-HELL (地狱 · 44..46) SHOWCASES
 * =========================================================================
 */

/**
 * 35 · 绝竹云崖 (Bamboo Precipice) — Tier: 高级 · Biome: bamboo
 * 3550 x 1680: Steep misty karst mountain switchback + hanging pagoda steel blades +
 * narrow 255px bamboo-gorge chimney + open misty-peak floating island sprint!
 */
export function buildTrackH07BambooCliff(headless = false): CourseData {
  const W = 3550;
  const H = 1680;
  const WATER = 1595;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1455, TerrainMat.Dirt);

  // Open misty valley abyss under Section 2 (Pagoda Blades) & Section 4 (Floating Mist Peaks)
  t.fillRect(1020, 1120, 1340, 560, TerrainMat.Air);
  t.fillRect(2625, 145, 870, 1535, TerrainMat.Air);

  // SECTION 1: Tight 152px Karst S-Wave Tunnel (x: 135..1040)
  carveTunnelSpine(t, [
    [135, 975, 88],
    [340, 935, 76],
    [550, 815, 76],
    [770, 965, 76],
    [995, 875, 86],
  ]);
  t.fillRect(715, 1020, 110, 660, TerrainMat.Air);
  buildPerch(t, 55, 1045, 160, 185, 145);

  // SECTION 2: Hanging Pagoda Steel-Blade Gorge (x: 1020..2160)
  t.fillRect(1020, 585, 1155, 555, TerrainMat.Air);
  for (let x = 1035; x <= 2165; x += 48) {
    t.fillCircle(x, 585 + Math.sin(x * 0.015) * 14, 26, TerrainMat.Dirt);
  }
  buildPerch(t, 1005, 975, 120, 66, 145); // CP 1

  t.fillRect(1285, 580, 56, 325, TerrainMat.Dirt);
  t.fillRect(1255, 885, 116, 30, TerrainMat.Steel); // Hanging pagoda blade 1

  t.fillRect(1525, 785, 58, 380, TerrainMat.Dirt);
  t.fillRect(1515, 768, 78, 28, TerrainMat.Steel); // Rising karst pillar

  t.fillRect(1775, 580, 56, 330, TerrainMat.Dirt);
  t.fillRect(1745, 890, 116, 30, TerrainMat.Steel); // Hanging pagoda blade 2

  // SECTION 3: 255px 4-Baffle Bamboo Gorge Chimney (x: 2175..2430, y: 225..1125)
  t.fillRect(2175, 225, 255, 915, TerrainMat.Air);
  t.fillCapsule(2085, 965, 2295, 965, 98, TerrainMat.Air);
  t.fillRect(2165, 855, 105, 28, TerrainMat.Steel);
  t.fillRect(2330, 665, 108, 28, TerrainMat.Steel);
  t.fillRect(2165, 475, 105, 28, TerrainMat.Steel);
  t.fillRect(2330, 315, 104, 26, TerrainMat.Steel);

  buildPerch(t, 2025, 1025, 120, 66, 145); // CP 2 (after entry capsule!)

  // SECTION 4: Summit Mist Dive -> 3 Open-Sky Floating Karst Peaks -> Finish Pavilion!
  carveTunnelSpine(t, [
    [2300, 280, 100],
    [2585, 305, 96],
    [2735, 485, 88],
  ]);
  buildPerch(t, 2485, 390, 115, 58, 140); // CP 3

  buildGrappleIsland(t, 2845, 565, 36, true);
  buildGrappleIsland(t, 3065, 465, 36, true);
  buildGrappleIsland(t, 3275, 585, 36, true);

  buildFinishCliff(t, 795, 165, 185, 170);

  t.bakeVisuals('bamboo');

  return {
    id: 'track_h07_bamboo_cliff',
    name: '35 · 绝竹云崖',
    description: '水墨绝壁高级长途试炼：152px 喀斯特波浪洞、双悬飞檐钢刃、四齿云井与云海浮峰盲甩！',
    biome: 'bamboo',
    medals: { gold: 29, silver: 42, bronze: 62 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 128, y: 1030 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 竹刃西台', pos: { x: 1065, y: 960 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 云井之底', pos: { x: 2085, y: 1010 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 翠崖跳巅', pos: { x: 2542, y: 375 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3405, y: 780 },
    finishRadius: 48,
    signs: [
      { x: 425, y: 925, title: '① 喀斯特波浪洞', hint: '贴顶快节奏连发，跨过中段深潭！' },
      { x: 1545, y: 690, title: '② 飞檐钢刃峡', hint: '下穿钢刃 → 甩翻石峰 → 再绕钢刃！' },
      { x: 2302, y: 685, title: '③ 竹涧四齿井 ↑', hint: '借钢板壁弹稳健拉升至山巅云海' },
      { x: 3065, y: 365, title: '④ 云海三孤峰', hint: '三连钢芯浮峰飞跃万丈云渊！' },
    ],
    waterfalls: [
      { x: 1165, topY: 590, width: 32 },
      { x: 2302, topY: 225, width: 38 },
      { x: 3065, topY: 500, width: 28 },
    ],
    lanterns: [
      { x: 86, y: 1044, hanging: false },
      { x: 1035, y: 974, hanging: false },
      { x: 1555, y: 595, hanging: true, chainLen: 24 },
      { x: 2055, y: 1024, hanging: false },
      { x: 2515, y: 389, hanging: false },
      { x: 3355, y: 794, hanging: false },
    ],
    beams: [
      { x: 2205, topY: 235, bottomY: 1125, width: 15 },
      { x: 2400, topY: 235, bottomY: 1125, width: 15 },
    ],
    arrows: [
      { x: 185, y: 1045, angleDeg: -16 },
      { x: 1098, y: 975, angleDeg: 18 },
      { x: 2115, y: 1025, angleDeg: -62 },
      { x: 2575, y: 390, angleDeg: 28 },
    ],
    stars: [
      { id: 1, x: 770, y: 955 },
      { id: 2, x: 1555, y: 695 },
      { id: 3, x: 3065, y: 365 },
    ],
    pads: [],
    rings: [
      { x: 2302, y: 575, dx: 0, dy: -1, boost: 265 },
    ],
  };
}

/**
 * 36 · 深海遗城 (Atlantis Trench) — Tier: 高级 · Biome: reef
 * 3600 x 1540: Sunken Atlantean colonnade needle gates (150px windows!),
 * deep coral wrap arches & open-ocean floating marble column leaps!
 */
export function buildTrackH08AtlantisAbyss(headless = false): CourseData {
  const W = 3600;
  const H = 1540;
  const WATER = 1455;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  // Vaulted reef roof over West Colonnade & East Sanctuary; open sunlit deep ocean in the center!
  t.fillRect(55, 86, 1345, 335, TerrainMat.Dirt);
  t.fillCapsule(60, 425, 1395, 415, 36, TerrainMat.Dirt);

  t.fillRect(2365, 86, 1180, 335, TerrainMat.Dirt);
  t.fillCapsule(2370, 415, 3545, 425, 36, TerrainMat.Dirt);

  buildPerch(t, 55, 650, 175, 160, 165);

  // SECTION 1: Sunken Colonnade Triple 152px Reef-Steel Needle Gates (x: 475..1125)
  // Gate 1 (open window y: 605..760)
  t.fillRect(495, 415, 46, 190, TerrainMat.Steel);
  t.fillRect(495, 765, 46, 690, TerrainMat.Steel);
  // Gate 2 (HIGH! open window y: 475..630)
  t.fillRect(775, 415, 46, 60, TerrainMat.Steel);
  t.fillRect(775, 635, 46, 820, TerrainMat.Steel);
  // Gate 3 (LOW! open window y: 715..870)
  t.fillRect(1055, 415, 46, 300, TerrainMat.Steel);
  t.fillRect(1055, 875, 46, 580, TerrainMat.Steel);

  buildFloatingCrag(t, 1345, 755, 135, 76, 165); // CP 1

  // SECTION 2: Open-Ocean Sunlit Column Capitals (4 floating 35px steel-core islands!)
  buildGrappleIsland(t, 1585, 565, 35, true);
  buildGrappleIsland(t, 1825, 455, 35, true);
  buildGrappleIsland(t, 2065, 595, 35, true);
  buildGrappleIsland(t, 2285, 485, 35, true);

  buildFloatingCrag(t, 2455, 745, 135, 76, 165); // CP 2

  // SECTION 3: Sunken Reef Twin 180° C-Hook Temple Vault
  t.fillRect(2675, 415, 56, 330, TerrainMat.Dirt);
  t.fillRect(2645, 715, 114, 32, TerrainMat.Steel);

  t.fillRect(2895, 665, 56, 790, TerrainMat.Dirt);
  t.fillRect(2885, 648, 76, 28, TerrainMat.Steel);

  t.fillRect(3115, 415, 56, 345, TerrainMat.Dirt);
  t.fillRect(3105, 730, 114, 32, TerrainMat.Steel);

  buildFinishCliff(t, 665, 190, 165, 170);

  t.bakeVisuals('reef');

  return {
    id: 'track_h08_atlantis_abyss',
    name: '36 · 深海遗城',
    description: '亚特兰蒂斯沉没神殿遗迹：三重错位钢柱针眼、开阔深海浮柱连抓与双 C 珊瑚绕角厅！',
    biome: 'reef',
    medals: { gold: 30, silver: 43, bronze: 64 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 132, y: 635 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 石柱西台', pos: { x: 1345, y: 740 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 遗殿东岸', pos: { x: 2455, y: 730 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3455, y: 650 },
    finishRadius: 48,
    signs: [
      { x: 390, y: 555, title: '① 沉没石柱针眼', hint: '中 → 高 → 低三道 155px 遗迹窄窗！' },
      { x: 1825, y: 355, title: '② 阳光深海浮礁', hint: '开阔洋面无拱顶，连抓四座浮柱跨海！' },
      { x: 2910, y: 545, title: '③ 珊瑚双 C 绕殿', hint: '贴钢沿 180° 缠绕冲向深海圣坛！' },
    ],
    waterfalls: [
      { x: 645, topY: 425, width: 32 },
      { x: 1825, topY: 488, width: 28 },
      { x: 2925, topY: 425, width: 32 },
    ],
    lanterns: [
      { x: 88, y: 649, hanging: false },
      { x: 1300, y: 754, hanging: false },
      { x: 2410, y: 744, hanging: false },
      { x: 2925, y: 428, hanging: true, chainLen: 26 },
      { x: 3395, y: 664, hanging: false },
    ],
    beams: [],
    arrows: [
      { x: 200, y: 650, angleDeg: 0 },
      { x: 1390, y: 755, angleDeg: -26 },
      { x: 2500, y: 745, angleDeg: 20 },
    ],
    stars: [
      { id: 1, x: 798, y: 545 },
      { id: 2, x: 1825, y: 355 },
      { id: 3, x: 3155, y: 855 },
    ],
    pads: [],
    rings: [
      { x: 518, y: 685, dx: 0.94, dy: -0.34, boost: 260 },
      { x: 2705, y: 845, dx: 0.91, dy: -0.41, boost: 270 },
    ],
  };
}

/**
 * 37 · 金字塔秘陵 (Sun Pyramid) — Tier: 高级 · Biome: desert (allowGrenades: true!)
 * 3650 x 1620: Stepped sandstone pyramid interior combining tight tomb corridors,
 * blastable treasure seals, deep C-hook sarcophagus vault & tall obelisk ascent!
 */
export function buildTrackH09SunPyramid(headless = false): CourseData {
  const W = 3650;
  const H = 1620;
  const WATER = 1535;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 88, 55);
  t.fillRect(55, 88, W - 110, 1385, TerrainMat.Dirt);

  t.fillRect(1060, 1140, 1340, 480, TerrainMat.Air);
  t.fillRect(2840, 145, 755, 1475, TerrainMat.Air);

  // SECTION 1: Narrow Tomb Wave Corridor (x: 135..1040)
  carveTunnelSpine(t, [
    [135, 965, 90],
    [345, 935, 76],
    [555, 815, 76],
    [780, 975, 76],
    [1010, 895, 86],
  ]);
  t.fillRect(725, 1025, 110, 595, TerrainMat.Air);
  buildPerch(t, 55, 1040, 160, 190, 145);

  // SECTION 2: Sunken Treasure Vault + Blastable Seals + Sarcophagus C-Hook (x: 1045..2240)
  t.fillRect(1045, 585, 1210, 570, TerrainMat.Air);
  for (let x = 1060; x <= 2245; x += 48) {
    t.fillCircle(x, 585 + Math.sin(x * 0.015) * 14, 26, TerrainMat.Dirt);
  }
  buildPerch(t, 1020, 990, 120, 68, 145); // CP 1

  // Blastable Sandstone Seal Bunker (middle 2 fragile walls + upper tight steel tooth!)
  t.fillRect(1285, 765, 385, 26, TerrainMat.Steel);
  t.fillRect(1285, 985, 385, 26, TerrainMat.Steel);
  t.fillRect(1395, 791, 38, 194, TerrainMat.Fragile);
  t.fillRect(1545, 791, 38, 194, TerrainMat.Fragile);
  t.fillRect(1465, 580, 42, 112, TerrainMat.Steel);

  // Deep Sarcophagus Steel C-Hook
  t.fillRect(1845, 580, 58, 325, TerrainMat.Dirt);
  t.fillRect(1815, 875, 120, 32, TerrainMat.Steel);
  t.fillCircle(2045, 825, 34, TerrainMat.Dirt);

  // SECTION 3: 265px Obelisk Exhaust Shaft (x: 2255..2520, y: 235..1125)
  t.fillRect(2255, 235, 265, 905, TerrainMat.Air);
  t.fillCapsule(2175, 975, 2380, 975, 98, TerrainMat.Air);
  t.fillRect(2242, 795, 104, 28, TerrainMat.Steel);
  t.fillRect(2425, 605, 106, 28, TerrainMat.Steel);
  t.fillRect(2242, 415, 104, 28, TerrainMat.Steel);

  buildPerch(t, 2095, 1015, 120, 68, 145); // CP 2 (after entry capsule!)

  // SECTION 4: Summit Sand-Leap across 3 Sunlit Floating Obelisk Shards -> Finish!
  carveTunnelSpine(t, [
    [2390, 295, 102],
    [2735, 315, 102],
  ]);
  buildPerch(t, 2595, 405, 120, 62, 145); // CP 3

  buildGrappleIsland(t, 2965, 545, 38, true);
  buildGrappleIsland(t, 3195, 455, 38, true);
  // Final optional fragile sandstone seal right before finish
  t.fillRect(3340, 575, 34, 145, TerrainMat.Fragile);
  t.fillRect(3305, 720, 104, 24, TerrainMat.Steel);

  buildFinishCliff(t, 785, 180, 175, 170);

  t.bakeVisuals('desert');

  return {
    id: 'track_h09_sun_pyramid',
    name: '37 · 金字塔秘陵',
    description: '沉没太阳金字塔密室：窄道法老廊、双壁爆破秘库、石棺 C 型钢钩、方尖碑井与沙海孤岩！',
    biome: 'desert',
    medals: { gold: 31, silver: 45, bronze: 66 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 130, y: 1025 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 秘库西门', pos: { x: 1080, y: 975 }, radius: 44, facing: 1 },
      { id: 2, label: 'CP 2 · 碑井底台', pos: { x: 2155, y: 1000 }, radius: 44, facing: 1 },
      { id: 3, label: 'CP 3 · 塔巅跳台', pos: { x: 2655, y: 390 }, radius: 44, facing: 1 },
    ],
    finishPos: { x: 3500, y: 770 },
    finishRadius: 48,
    signs: [
      { x: 420, y: 915, title: '① 秘陵窄廊', hint: '低顶高速连发，小心中段流沙绿洲陷坑！' },
      { x: 1475, y: 720, title: '② 爆破宝库', hint: '按 G 炸穿双道砂岩封印直冲，或顶缝绕钢牙' },
      { x: 2388, y: 695, title: '③ 方尖碑钢井 ↑', hint: '三层钢板借力拉升冲出金字塔顶！' },
      { x: 3095, y: 365, title: '④ 太阳孤岩', hint: '双钢芯浮岩盲甩，炸穿终门或凌空飞越！' },
    ],
    waterfalls: [
      { x: 1195, topY: 590, width: 32 },
      { x: 2388, topY: 235, width: 38 },
      { x: 3195, topY: 490, width: 30 },
    ],
    lanterns: [
      { x: 86, y: 1039, hanging: false },
      { x: 1050, y: 989, hanging: false },
      { x: 1485, y: 791, hanging: true, chainLen: 20 },
      { x: 2125, y: 1014, hanging: false },
      { x: 2625, y: 404, hanging: false },
      { x: 3440, y: 784, hanging: false },
    ],
    beams: [
      { x: 1300, topY: 791, bottomY: 985, width: 15 },
      { x: 1655, topY: 791, bottomY: 985, width: 15 },
      { x: 2285, topY: 245, bottomY: 1125, width: 15 },
      { x: 2490, topY: 245, bottomY: 1125, width: 15 },
    ],
    arrows: [
      { x: 185, y: 1040, angleDeg: -16 },
      { x: 1110, y: 990, angleDeg: -12 },
      { x: 2185, y: 1015, angleDeg: -60 },
      { x: 2685, y: 405, angleDeg: 24 },
    ],
    stars: [
      { id: 1, x: 780, y: 965 },
      { id: 2, x: 1485, y: 890 },
      { id: 3, x: 3195, y: 350 },
    ],
    pads: [],
    rings: [
      { x: 2388, y: 695, dx: 0, dy: -1, boost: 270 },
    ],
  };
}

/**
 * 44 · 沙暴死殿 (Sandstorm Tomb) — Tier: 地狱 · Biome: desert (allowGrenades: true!)
 * 3950 x 1760 — TRUE HELL SUNKEN PHARAOH GAUNTLET (ZERO crutches!):
 *  1) 132px steel-tooth sandstone trench + oasis pit
 *  2) Double 3-wall blastable tomb bunkers separated by a deep overlapping steel T-hook
 *  3) Narrow 220px 6-baffle sandstone obelisk chimney (1050px climb!)
 *  4) Open-desert 5-shard (27px) crossing pierced by 2 floating steel sun-gates!
 */
export function buildTrackX07SandstormTomb(headless = false): CourseData {
  const W = 3950;
  const H = 1760;
  const WATER = 1675;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1525, TerrainMat.Dirt);

  t.fillRect(980, 1180, 1520, 580, TerrainMat.Air);
  t.fillRect(2675, 145, 1220, 1615, TerrainMat.Air);

  // SECTION 1: 132px Steel-Tooth Sandstone Trench (x: 125..995)
  carveTunnelSpine(t, [
    [125, 1025, 84],
    [335, 985, 67],
    [545, 875, 67],
    [765, 1025, 67],
    [975, 945, 82],
  ]);
  t.fillRect(320, 908, 28, 38, TerrainMat.Steel);
  t.fillRect(530, 922, 28, 42, TerrainMat.Steel);
  t.fillRect(715, 1070, 105, 690, TerrainMat.Air);
  buildPerch(t, 55, 1095, 145, 195, 138);

  // SECTION 2: Double 3-Wall Blastable Pharaoh Bunkers + Deep Overlapping T-Hook (x: 980..2240)
  t.fillRect(980, 575, 1275, 620, TerrainMat.Air);
  for (let x = 995; x <= 2245; x += 48) {
    t.fillCircle(x, 575 + Math.sin(x * 0.015) * 12, 26, TerrainMat.Dirt);
  }
  buildPerch(t, 970, 1035, 92, 62, 138); // CP 1 micro-perch

  // Tomb Bunker A (3 fragile walls + razor upper steel tooth)
  t.fillRect(1185, 795, 360, 26, TerrainMat.Steel);
  t.fillRect(1185, 1005, 360, 26, TerrainMat.Steel);
  t.fillRect(1245, 821, 34, 184, TerrainMat.Fragile);
  t.fillRect(1345, 821, 34, 184, TerrainMat.Fragile);
  t.fillRect(1445, 821, 34, 184, TerrainMat.Fragile);
  t.fillRect(1345, 570, 38, 108, TerrainMat.Steel);

  // Deep Steel T-Hook between bunkers
  t.fillRect(1685, 570, 48, 375, TerrainMat.Dirt);
  t.fillRect(1645, 925, 126, 34, TerrainMat.Steel);

  // Tomb Bunker B (3 fragile walls + steel jaw overhead)
  t.fillRect(1865, 785, 300, 26, TerrainMat.Steel);
  t.fillRect(1865, 995, 300, 26, TerrainMat.Steel);
  t.fillRect(1920, 811, 34, 184, TerrainMat.Fragile);
  t.fillRect(2000, 811, 34, 184, TerrainMat.Fragile);
  t.fillRect(2080, 811, 34, 184, TerrainMat.Fragile);
  t.fillRect(2000, 570, 38, 102, TerrainMat.Steel);

  // SECTION 3: Narrow 220px 6-Baffle Obelisk Chimney (x: 2275..2495, y: 215..1215)
  t.fillRect(2275, 215, 220, 1015, TerrainMat.Air);
  t.fillCapsule(2185, 1025, 2385, 1025, 92, TerrainMat.Air);
  t.fillRect(2265, 955, 96, 26, TerrainMat.Steel);
  t.fillRect(2405, 805, 98, 26, TerrainMat.Steel);
  t.fillRect(2265, 655, 96, 26, TerrainMat.Steel);
  t.fillRect(2405, 505, 98, 26, TerrainMat.Steel);
  t.fillRect(2265, 365, 96, 26, TerrainMat.Steel);
  t.fillRect(2408, 245, 92, 24, TerrainMat.Steel);

  buildPerch(t, 2155, 1095, 94, 62, 138); // CP 2 (after entry capsule!)

  // SECTION 4: Summit Launch -> 5 Tiny 27px Sandstone Shards + 2 Floating Steel Sun-Gates!
  carveTunnelSpine(t, [
    [2385, 270, 90],
    [2625, 290, 86],
    [2755, 470, 82],
  ]);
  buildPerch(t, 2545, 375, 92, 54, 132); // CP 3

  buildGrappleIsland(t, 2865, 575, 27, true);
  // Floating Steel Sun-Gate 1 (open slot y: 500..645!)
  t.fillRect(2985, 285, 32, 215, TerrainMat.Steel);
  t.fillRect(2985, 650, 32, 315, TerrainMat.Steel);

  buildGrappleIsland(t, 3115, 505, 27, true);
  buildGrappleIsland(t, 3335, 615, 27, true);

  // Floating Steel Sun-Gate 2 (open slot y: 545..690!)
  t.fillRect(3455, 320, 32, 225, TerrainMat.Steel);
  t.fillRect(3455, 695, 32, 310, TerrainMat.Steel);

  buildGrappleIsland(t, 3585, 535, 27, true);
  buildGrappleIsland(t, 3755, 625, 27, true);

  buildFinishCliff(t, 845, 116, 195, 165);

  t.bakeVisuals('desert');

  return {
    id: 'track_x07_sandstorm_tomb',
    name: '44 · 沙暴死殿',
    description: '琥珀沙殿真·地狱死陵！132px 钢刺沙廊、六壁爆破法老堡、六齿 220px 方尖碑井与双钢太阳闸！',
    biome: 'desert',
    medals: { gold: 40, silver: 57, bronze: 84 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 118, y: 1080 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 死陵西口', pos: { x: 1016, y: 1020 }, radius: 42, facing: 1 },
      { id: 2, label: 'CP 2 · 碑井底台', pos: { x: 2202, y: 1080 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 沙崖跳巅', pos: { x: 2591, y: 360 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3837, y: 830 },
    finishRadius: 46,
    signs: [
      { x: 400, y: 945, title: '① 沙暴钢刺廊', hint: '极窄 132px 通道，零失误越过绿洲深坑！' },
      { x: 1365, y: 740, title: '② 六壁法老堡', hint: '中层按 G 凌空连爆，或顶缝 125px 极限绕行！' },
      { x: 2385, y: 715, title: '③ 220px 六齿碑井 ↑', hint: '六层交错钢板直攀沙暴之巅！' },
      { x: 3225, y: 420, title: '④ 五微岩双太阳闸', hint: '27px 浮岩间穿刺两道浮空钢闸直取终殿！' },
    ],
    waterfalls: [
      { x: 1120, topY: 580, width: 30 },
      { x: 2385, topY: 215, width: 34 },
      { x: 3335, topY: 645, width: 26 },
    ],
    lanterns: [
      { x: 82, y: 1094, hanging: false },
      { x: 995, y: 1034, hanging: false },
      { x: 1705, y: 580, hanging: true, chainLen: 22 },
      { x: 2180, y: 1094, hanging: false },
      { x: 2570, y: 374, hanging: false },
      { x: 3805, y: 844, hanging: false },
    ],
    beams: [
      { x: 1200, topY: 821, bottomY: 1005, width: 14 },
      { x: 1530, topY: 821, bottomY: 1005, width: 14 },
      { x: 2295, topY: 225, bottomY: 1210, width: 14 },
      { x: 2475, topY: 225, bottomY: 1210, width: 14 },
    ],
    arrows: [
      { x: 170, y: 1095, angleDeg: -16 },
      { x: 1045, y: 1035, angleDeg: -12 },
      { x: 2230, y: 1095, angleDeg: -66 },
      { x: 2618, y: 375, angleDeg: 32 },
    ],
    stars: [
      { id: 1, x: 765, y: 1015 },
      { id: 2, x: 1412, y: 912 },
      { id: 3, x: 3335, y: 515 },
    ],
    pads: [],
    rings: [],
  };
}

/**
 * 45 · 霓虹矩阵 (Neon Matrix) — Tier: 地狱 · Biome: neon (allowGrenades: true!)
 * 4050 x 1780 — TRUE HELL CYBERPUNK SKYSCRAPER DEATH-RUN!
 *  1) 130px server air-duct RIGHT with 5 laser-steel teeth
 *  2) East elevator drop -> Reverse-LEFT 4-hook neon firewall maze -> West drop
 *  3) Lower blastable cyber-vault (3 fragile server walls + tight steel bypass) -> 220px 6-baffle elevator shaft UP
 *  4) Open midnight skyline: 5 tiny 26px holo-nodes interleaved with 2 floating steel firewall gates!
 */
export function buildTrackX08NeonMatrix(headless = false): CourseData {
  const W = 4050;
  const H = 1780;
  const WATER = 1695;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1550, TerrainMat.Dirt);

  // Open midnight neon skyline over Eastern Void (x: 2775..3995)
  t.fillRect(2775, 145, 1220, 1635, TerrainMat.Air);

  // 1) UPPER SERVER AIR-DUCT RIGHT (x: 125 -> 1755, y ~ 285, radius 66px!)
  carveTunnelSpine(t, [
    [125, 295, 82],
    [425, 255, 66],
    [745, 340, 66],
    [1065, 255, 66],
    [1385, 335, 66],
    [1705, 295, 82],
  ]);
  t.fillRect(410, 178, 26, 36, TerrainMat.Steel);
  t.fillRect(730, 368, 26, 40, TerrainMat.Steel);
  t.fillRect(1050, 178, 26, 36, TerrainMat.Steel);
  t.fillRect(1370, 362, 26, 40, TerrainMat.Steel);
  buildPerch(t, 55, 365, 140, 105, 130);

  // 2) CENTER-EAST STEEL DROP SHAFT (x: 1635..1835, y: 295..955)
  t.fillRect(1635, 295, 200, 675, TerrainMat.Air);
  t.fillRect(1625, 485, 80, 26, TerrainMat.Steel);
  t.fillRect(1760, 665, 84, 26, TerrainMat.Steel);

  // 3) MIDDLE REVERSE-LEFT 4-HOOK NEON FIREWALL MAZE (x: 265..1835, y: 635..1075!)
  t.fillRect(265, 635, 1570, 435, TerrainMat.Air);
  for (let x = 285; x <= 1625; x += 48) {
    t.fillCircle(x, 635 + Math.sin(x * 0.015) * 12, 24, TerrainMat.Dirt);
  }
  t.fillRect(1405, 630, 46, 255, TerrainMat.Dirt);
  t.fillRect(1375, 865, 106, 32, TerrainMat.Steel);
  t.fillRect(1165, 815, 48, 275, TerrainMat.Dirt);
  t.fillRect(1155, 798, 68, 28, TerrainMat.Steel);
  t.fillRect(915, 630, 46, 265, TerrainMat.Dirt);
  t.fillRect(885, 875, 106, 32, TerrainMat.Steel);
  t.fillRect(665, 810, 48, 280, TerrainMat.Dirt);
  t.fillRect(655, 792, 68, 28, TerrainMat.Steel);

  buildPerch(t, 1705, 975, 94, 56, 136); // CP 1 facing LEFT (-1)

  // 4) FAR-WEST DROP SHAFT (x: 240..440, y: 865..1510)
  t.fillRect(240, 865, 200, 650, TerrainMat.Air);
  t.fillRect(230, 1115, 80, 26, TerrainMat.Steel);

  // 5) LOWER CYBER-VAULT HALL GOING RIGHT (x: 345..2385, y: 1210..1625!)
  t.fillRect(345, 1215, 2045, 415, TerrainMat.Air);
  for (let x = 365; x <= 2235; x += 48) {
    t.fillCircle(x, 1215 + Math.sin(x * 0.015) * 12, 24, TerrainMat.Dirt);
  }
  // Open cyber-pool pit beneath the vault!
  t.fillRect(720, 1590, 1420, 190, TerrainMat.Air);

  // Blastable Cyber-Vault (3 fragile server walls + razor upper steel bypass!)
  t.fillRect(865, 1385, 380, 26, TerrainMat.Steel);
  t.fillRect(865, 1565, 380, 26, TerrainMat.Steel);
  t.fillRect(935, 1411, 34, 154, TerrainMat.Fragile);
  t.fillRect(1040, 1411, 34, 154, TerrainMat.Fragile);
  t.fillRect(1145, 1411, 34, 154, TerrainMat.Fragile);
  t.fillRect(1040, 1210, 38, 76, TerrainMat.Steel);

  // Interlocking Steel Firewall Hook before Elevator Shaft
  t.fillRect(1565, 1210, 48, 280, TerrainMat.Dirt);
  t.fillRect(1530, 1475, 118, 32, TerrainMat.Steel);
  t.fillRect(1845, 1415, 50, 290, TerrainMat.Dirt);
  t.fillRect(1835, 1398, 70, 28, TerrainMat.Steel);

  buildPerch(t, 265, 1520, 94, 60, 136); // CP 2 facing RIGHT (+1)

  // 6) NARROW 220px 6-BAFFLE CYBER ELEVATOR SHAFT UP (x: 2255..2475, y: 215..1545!)
  t.fillRect(2255, 215, 220, 1345, TerrainMat.Air);
  t.fillRect(2245, 1295, 96, 26, TerrainMat.Steel);
  t.fillRect(2385, 1105, 98, 26, TerrainMat.Steel);
  t.fillRect(2245, 915, 96, 26, TerrainMat.Steel);
  t.fillRect(2385, 725, 98, 26, TerrainMat.Steel);
  t.fillRect(2245, 535, 96, 26, TerrainMat.Steel);
  t.fillRect(2385, 345, 98, 26, TerrainMat.Steel);

  // Summit Exit -> Open Midnight Skyline!
  carveTunnelSpine(t, [
    [2365, 275, 90],
    [2675, 295, 86],
    [2845, 465, 82],
  ]);
  buildPerch(t, 2575, 375, 92, 54, 132); // CP 3 on skyscraper roof!

  // 7) OPEN MIDNIGHT SKYLINE: 5 Tiny 26px Holo-Nodes + 2 Floating Steel Firewall Gates!
  buildGrappleIsland(t, 2955, 575, 26, true);
  // Firewall Gate 1 (slot y: 500..645!)
  t.fillRect(3075, 275, 32, 225, TerrainMat.Steel);
  t.fillRect(3075, 650, 32, 320, TerrainMat.Steel);

  buildGrappleIsland(t, 3205, 505, 26, true);
  buildGrappleIsland(t, 3425, 615, 26, true);

  // Firewall Gate 2 (slot y: 535..680!)
  t.fillRect(3545, 310, 32, 225, TerrainMat.Steel);
  t.fillRect(3545, 685, 32, 310, TerrainMat.Steel);

  buildGrappleIsland(t, 3675, 525, 26, true);
  buildGrappleIsland(t, 3855, 615, 26, true);

  buildFinishCliff(t, 845, 114, 195, 165);

  t.bakeVisuals('neon');

  return {
    id: 'track_x08_neon_matrix',
    name: '45 · 霓虹矩阵',
    description: '赛博雨城真·地狱矩阵！130px 机房管道、逆向防火墙迷宫、爆破数据堡、六齿电梯井与浮空双防火墙！',
    biome: 'neon',
    medals: { gold: 42, silver: 60, bronze: 88 },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 115, y: 350 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 防火墙东口', pos: { x: 1752, y: 960 }, radius: 42, facing: -1 },
      { id: 2, label: 'CP 2 · 数据层西口', pos: { x: 312, y: 1505 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 摩天楼顶沿', pos: { x: 2621, y: 360 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3938, y: 830 },
    finishRadius: 46,
    signs: [
      { x: 420, y: 265, title: '① 130px 机房风道 →', hint: '紧贴霓虹电路顶疾驰，切入中央降井！' },
      { x: 1505, y: 765, title: '← ② 逆向防火墙阵', hint: '向左反手连绕四道霓虹钢钩与阻障柱！' },
      { x: 1045, y: 1340, title: '③ 爆破核心堡 →', hint: '按 G 炸穿三壁数据墙，或顶缝极限绕过！' },
      { x: 3325, y: 420, title: '④ 五微节点双火墙', hint: '26px 全息微岛穿刺两道浮空钢闸冲线！' },
    ],
    waterfalls: [
      { x: 1735, topY: 295, width: 32 },
      { x: 340, topY: 865, width: 30 },
      { x: 2365, topY: 215, width: 34 },
    ],
    lanterns: [
      { x: 80, y: 364, hanging: false, color: '#38f2ff' },
      { x: 1775, y: 974, hanging: false, color: '#f472b6' },
      { x: 1055, y: 645, hanging: true, chainLen: 20, color: '#38f2ff' },
      { x: 290, y: 1519, hanging: false, color: '#38f2ff' },
      { x: 2595, y: 374, hanging: false, color: '#f472b6' },
      { x: 3908, y: 844, hanging: false, color: '#38f2ff' },
    ],
    beams: [
      { x: 2278, topY: 225, bottomY: 1540, width: 14 },
      { x: 2452, topY: 225, bottomY: 1540, width: 14 },
    ],
    arrows: [
      { x: 168, y: 365, angleDeg: -14 },
      { x: 1725, y: 975, angleDeg: -162 },
      { x: 340, y: 1520, angleDeg: -12 },
      { x: 2648, y: 375, angleDeg: 28 },
    ],
    stars: [
      { id: 1, x: 1065, y: 260 },
      { id: 2, x: 1095, y: 1488 },
      { id: 3, x: 3425, y: 515 },
    ],
    pads: [],
    rings: [],
  };
}

/**
 * 46 · 海渊死礁 (Abyssal Reef) — Tier: 地狱 · Biome: reef
 * 3950 x 1760 — TRUE HELL DEEP-SEA ATLANTEAN TRENCH (ZERO crutches!):
 *  1) 130px jagged coral-tooth tunnel + deep ocean drop pit
 *  2) Triple vertically-overlapping 175px coral-steel T-hooks
 *  3) Narrow 220px 6-baffle sunken temple chimney (1100px climb!)
 *  4) Open-ocean 5-shard (27px) Atlantean capitals interleaved with 2 submerged vertical steel pillars!
 */
export function buildTrackX09AbyssalReef(headless = false): CourseData {
  const W = 3950;
  const H = 1760;
  const WATER = 1675;
  const t = new PixelTerrain(W, H, WATER, headless);

  buildCavernShell(t, 86, 55);
  t.fillRect(55, 86, W - 110, 1525, TerrainMat.Dirt);

  t.fillRect(1020, 1200, 1520, 560, TerrainMat.Air);
  t.fillRect(2725, 145, 1170, 1615, TerrainMat.Air);

  // SECTION 1: 130px Jagged Coral-Tooth Tunnel (x: 125..1040)
  carveTunnelSpine(t, [
    [125, 1045, 82],
    [325, 1005, 66],
    [525, 895, 66],
    [725, 1035, 66],
    [925, 915, 66],
    [1045, 965, 80],
  ]);
  t.fillRect(310, 928, 28, 38, TerrainMat.Steel);
  t.fillRect(510, 942, 28, 42, TerrainMat.Steel);
  t.fillRect(710, 958, 28, 36, TerrainMat.Steel);
  t.fillRect(910, 838, 28, 38, TerrainMat.Steel);
  t.fillRect(675, 1085, 105, 675, TerrainMat.Air);
  buildPerch(t, 55, 1115, 145, 195, 136);

  // SECTION 2: Triple Vertically-Overlapping 175px Coral-Steel T-Hook Reef Maze (x: 1030..2265)
  t.fillRect(1030, 585, 1250, 625, TerrainMat.Air);
  for (let x = 1045; x <= 2270; x += 48) {
    t.fillCircle(x, 585 + Math.sin(x * 0.015) * 12, 26, TerrainMat.Dirt);
  }
  buildPerch(t, 1020, 1045, 92, 62, 138); // CP 1 micro-perch

  t.fillRect(1265, 580, 48, 385, TerrainMat.Dirt);
  t.fillRect(1225, 945, 126, 34, TerrainMat.Steel); // T-Hook 1 (y=980!)

  t.fillRect(1465, 805, 50, 455, TerrainMat.Dirt);
  t.fillRect(1455, 788, 70, 28, TerrainMat.Steel); // Rising Reef Spire 1 (192px vertical overlap!)

  t.fillRect(1665, 580, 48, 395, TerrainMat.Dirt);
  t.fillRect(1625, 955, 126, 34, TerrainMat.Steel); // T-Hook 2

  t.fillRect(1865, 795, 50, 465, TerrainMat.Dirt);
  t.fillRect(1855, 778, 70, 28, TerrainMat.Steel); // Rising Reef Spire 2

  t.fillRect(2055, 580, 48, 365, TerrainMat.Dirt);
  t.fillRect(2025, 925, 112, 34, TerrainMat.Steel); // T-Hook 3

  // SECTION 3: Narrow 220px 6-Baffle Sunken Ruin Chimney (x: 2295..2515, y: 215..1245)
  t.fillRect(2295, 215, 220, 1045, TerrainMat.Air);
  t.fillCapsule(2195, 1035, 2405, 1035, 92, TerrainMat.Air);
  t.fillRect(2285, 975, 96, 26, TerrainMat.Steel);
  t.fillRect(2425, 825, 98, 26, TerrainMat.Steel);
  t.fillRect(2285, 675, 96, 26, TerrainMat.Steel);
  t.fillRect(2425, 525, 98, 26, TerrainMat.Steel);
  t.fillRect(2285, 375, 96, 26, TerrainMat.Steel);
  t.fillRect(2428, 245, 92, 24, TerrainMat.Steel);

  buildPerch(t, 2165, 1105, 94, 62, 138); // CP 2 (after entry capsule!)

  // SECTION 4: Deep-Ocean 5-Shard Capitals + 2 Submerged Steel Razor Gates!
  carveTunnelSpine(t, [
    [2405, 270, 90],
    [2665, 290, 86],
    [2805, 470, 82],
  ]);
  buildPerch(t, 2585, 375, 92, 54, 132); // CP 3

  buildGrappleIsland(t, 2915, 575, 27, true);
  // Submerged Steel Gate 1 (slot y: 505..650!)
  t.fillRect(3035, 290, 32, 215, TerrainMat.Steel);
  t.fillRect(3035, 655, 32, 315, TerrainMat.Steel);

  buildGrappleIsland(t, 3165, 505, 27, true);
  buildGrappleIsland(t, 3385, 615, 27, true);

  // Submerged Steel Gate 2 (slot y: 540..685!)
  t.fillRect(3505, 315, 32, 225, TerrainMat.Steel);
  t.fillRect(3505, 690, 32, 310, TerrainMat.Steel);

  buildGrappleIsland(t, 3635, 535, 27, true);
  buildGrappleIsland(t, 3785, 625, 27, true);

  buildFinishCliff(t, 845, 114, 195, 165);

  t.bakeVisuals('reef');

  return {
    id: 'track_x09_abyssal_reef',
    name: '46 · 海渊死礁',
    description: '珊瑚深海真·地狱海沟！130px 礁刺通道、192px 极深重叠珊瑚 T 钩、六齿沉井与双水下钢闸！',
    biome: 'reef',
    medals: { gold: 41, silver: 58, bronze: 86 },
    allowGrenades: false,
    terrain: t,
    spawn: { x: 118, y: 1100 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 死礁西口', pos: { x: 1066, y: 1030 }, radius: 42, facing: 1 },
      { id: 2, label: 'CP 2 · 沉井之底', pos: { x: 2212, y: 1090 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 渊崖起跳台', pos: { x: 2631, y: 360 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 3838, y: 830 },
    finishRadius: 46,
    signs: [
      { x: 400, y: 965, title: '① 130px 礁刺海沟', hint: '紧控绳长躲避四重钢礁刺，跨越海底深坑！' },
      { x: 1565, y: 715, title: '② 极深重叠珊瑚钩', hint: '192px 垂直交错死角，连续深潜 180° 缠绕甩升！' },
      { x: 2405, y: 715, title: '③ 220px 六齿沉井 ↑', hint: '六层交错水下钢板极限爬升！' },
      { x: 3275, y: 420, title: '④ 海渊双钢闸', hint: '五座 27px 遗迹微柱穿刺两道海底钢闸！' },
    ],
    waterfalls: [
      { x: 1170, topY: 590, width: 30 },
      { x: 2405, topY: 215, width: 34 },
      { x: 3385, topY: 645, width: 26 },
    ],
    lanterns: [
      { x: 82, y: 1114, hanging: false },
      { x: 1045, y: 1044, hanging: false },
      { x: 1565, y: 595, hanging: true, chainLen: 22 },
      { x: 2190, y: 1104, hanging: false },
      { x: 2610, y: 374, hanging: false },
      { x: 3808, y: 844, hanging: false },
    ],
    beams: [
      { x: 2318, topY: 225, bottomY: 1240, width: 14 },
      { x: 2492, topY: 225, bottomY: 1240, width: 14 },
    ],
    arrows: [
      { x: 170, y: 1115, angleDeg: -16 },
      { x: 1095, y: 1045, angleDeg: 22 },
      { x: 2240, y: 1105, angleDeg: -66 },
      { x: 2658, y: 375, angleDeg: 32 },
    ],
    stars: [
      { id: 1, x: 725, y: 1025 },
      { id: 2, x: 1685, y: 1045 },
      { id: 3, x: 3385, y: 515 },
    ],
    pads: [],
    rings: [],
  };
}
