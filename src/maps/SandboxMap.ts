import { Vec2 } from '../engine/math/Vec2';
import { PixelTerrain, TerrainMat } from '../engine/physics/PixelTerrain';
import { BoostRingDef, BouncePadDef, StarDef } from '../game/InteractiveWorld';
import { CourseMedals } from '../game/RaceStorage';
import { BiomeId } from './BiomeTheme';
import type { CourseLine } from './switchbacks/progress';
import type { SkyField } from '../game/SkyMechanics';

export interface CheckpointDef {
  id: number;
  label: string;
  pos: Vec2;       // Center of checkpoint flag / respawn spot
  radius: number;  // Trigger radius
  facing: -1 | 1;
}

export interface ZoneSign {
  x: number;
  y: number;
  title: string;
  hint: string;
}

export interface WaterfallDef {
  x: number;
  topY: number;
  width: number;
}

export interface LanternDef {
  x: number;
  y: number;
  hanging?: boolean; // true = hangs by chain from ceiling; false = sits on wooden post
  chainLen?: number;
  color?: string;
}

export interface TimberBeamDef {
  x: number;
  topY: number;
  bottomY: number;
  width: number;
}

export interface ArrowPostDef {
  x: number;
  y: number;
  angleDeg: number; // 0 = right, -45 = up-right, -90 = straight up
}

export interface CourseData {
  id: string;
  name: string;
  description: string;
  biome: BiomeId;
  medals: CourseMedals;
  allowGrenades: boolean;
  terrain: PixelTerrain;
  spawn: Vec2;
  spawnFacing: -1 | 1;
  checkpoints: CheckpointDef[];
  raceLine?: CourseLine;
  sky?: SkyField;
  finishPos: Vec2;
  finishRadius: number;
  signs: ZoneSign[];
  waterfalls: WaterfallDef[];
  lanterns: LanternDef[];
  beams: TimberBeamDef[];
  arrows: ArrowPostDef[];
  stars?: StarDef[];
  pads?: BouncePadDef[];
  rings?: BoostRingDef[];
}

/**
 * Phase 1 Physics Sandbox Course (2800 x 1250):
 * A continuous classic Worms Armageddon-style testing playground covering:
 *  1) Start Arch Dome (instant 45° hook from START, basic swing pumping & reel-in whip)
 *  2) Corner Wrapping & Stalactite Pillar (pixel wrap / unwrap test)
 *  3) Classic WA Low-Ceiling Narrow Tunnel (rapid 45° re-roping & wall bounce)
 *  4) Vertical Sky Shaft (alternating left/right 45° rope climb over water)
 *  5) Destructible Fragile Shortcut Wall + Indestructible Steel Girder + Finish Flag
 */
export function buildSandboxCourse(headless = false): CourseData {
  const W = 2800;
  const H = 1250;
  const WATER = 1165;
  const t = new PixelTerrain(W, H, WATER, headless);

  // 1. Solid rocky outer frame (thick top ceiling + left/right outer walls)
  t.fillRect(0, 0, W, 95, TerrainMat.Dirt);
  t.fillRect(0, 0, 55, H, TerrainMat.Dirt);
  t.fillRect(W - 55, 0, 55, H, TerrainMat.Dirt);

  // --- ZONE 1: Start Hall & Cozy Arch Dome (x: 55..700) ---
  // Thick vaulted upper rock ceiling over Zone 1 so default 45° from START hooks immediately (~270px!)
  t.fillRect(55, 90, 660, 395, TerrainMat.Dirt);
  // Carve a lush smooth dome arch overhead (underside arcs gracefully at y ~ 455..510)
  t.fillCircle(230, 620, 155, TerrainMat.Air);
  t.fillCircle(420, 610, 165, TerrainMat.Air);
  t.fillCircle(575, 620, 155, TerrainMat.Air);
  // Ensure clean head clearance straight above start platform
  t.fillRect(55, 505, 645, 250, TerrainMat.Air);
  // Smooth arch shoulder curves connecting ceiling cleanly
  t.fillCapsule(60, 495, 290, 455, 36, TerrainMat.Dirt);
  t.fillCapsule(290, 455, 560, 470, 36, TerrainMat.Dirt);
  t.fillCapsule(560, 470, 710, 435, 34, TerrainMat.Dirt);

  // Start platform (flat grassy ledge at y = 750)
  t.fillRect(55, 750, 225, 195, TerrainMat.Dirt);
  t.fillCircle(275, 810, 62, TerrainMat.Dirt);

  // Mid-zone small stepping island (easy to swing straight over or bounce off!)
  t.fillCapsule(435, 865, 560, 850, 36, TerrainMat.Dirt);

  // --- ZONE 2: Corner Wrapping & Floating Pillar Zone (x: 680..1240) ---
  // High roof above Zone 2 so you can even loop OVER the floating pillar
  t.fillRect(670, 90, 570, 175, TerrainMat.Dirt);
  for (let x = 700; x < 1220; x += 36) {
    t.fillCircle(x, 265 + Math.sin(x * 0.02) * 16, 28, TerrainMat.Dirt);
  }

  // Sharp overhanging rock shelf jutting down from ceiling (ideal 90° wrap corner at ~860, 475!)
  t.fillRect(685, 250, 115, 225, TerrainMat.Dirt);
  t.fillRect(745, 425, 125, 55, TerrainMat.Dirt);

  // Floating mid-air rock pillar (wrap around it 360°!)
  t.fillCircle(975, 585, 52, TerrainMat.Dirt);
  t.fillRect(938, 548, 74, 68, TerrainMat.Dirt);

  // Lower curved rock ledge + Checkpoint 1 platform
  t.fillCapsule(760, 915, 990, 880, 40, TerrainMat.Dirt);
  t.fillRect(1030, 775, 195, 140, TerrainMat.Dirt);
  t.fillCircle(1038, 822, 48, TerrainMat.Dirt);

  // --- ZONE 3: Classic WA Low-Ceiling Narrow Tunnel (x: 1220..1825) ---
  // Thick upper cave rock forming a ~200px high tunnel ceiling from x=1215..1825
  t.fillRect(1215, 90, 610, 475, TerrainMat.Dirt);
  t.fillCapsule(1215, 575, 1465, 535, 34, TerrainMat.Dirt);
  t.fillCapsule(1465, 535, 1745, 580, 34, TerrainMat.Dirt);
  t.fillCapsule(1745, 580, 1830, 540, 32, TerrainMat.Dirt);

  // Tunnel floor with gentle undulations for wall/floor bouncing
  t.fillCapsule(1215, 825, 1435, 805, 46, TerrainMat.Dirt);
  t.fillCapsule(1435, 805, 1655, 850, 44, TerrainMat.Dirt);
  t.fillCapsule(1655, 850, 1835, 805, 44, TerrainMat.Dirt);

  // Carve smooth 195px+ clearance inside tunnel
  t.fillCapsule(1205, 685, 1455, 665, 88, TerrainMat.Air);
  t.fillCapsule(1455, 665, 1705, 700, 88, TerrainMat.Air);
  t.fillCapsule(1705, 700, 1855, 680, 92, TerrainMat.Air);

  // Checkpoint 2 launch pad right at tunnel exit (clean air headroom above flat y=790 pad)
  t.fillRect(1740, 790, 128, 75, TerrainMat.Dirt);
  t.fillRect(1740, 710, 128, 78, TerrainMat.Air);

  // --- ZONE 4: Vertical Sky Shaft (x: 1850..2190) ---
  // Right wall of shaft (leaves wide top exit open from y=140..375)
  t.fillRect(2145, 375, 115, 650, TerrainMat.Dirt);
  // Subtle rounded grip bumps on shaft walls for alternating 45° hooks
  t.fillCircle(1830, 450, 26, TerrainMat.Dirt);
  t.fillCircle(2145, 565, 26, TerrainMat.Dirt);
  t.fillCircle(1830, 300, 24, TerrainMat.Dirt);
  t.fillCircle(2145, 405, 30, TerrainMat.Dirt);

  // Indestructible steel-reinforced left shaft lip
  t.fillRect(1805, 185, 24, 155, TerrainMat.Steel);

  // Clean wide vertical shaft opening + smooth exit over top of right wall
  t.fillRect(1842, 145, 292, 655, TerrainMat.Air);
  t.fillCircle(1985, 225, 130, TerrainMat.Air);
  t.fillCapsule(2050, 250, 2290, 260, 110, TerrainMat.Air);

  // Checkpoint 3 platform on top of shaft right wall
  t.fillRect(2145, 375, 145, 48, TerrainMat.Dirt);

  // --- ZONE 5: Destructible Fragile Shortcut Wall + Steel Beam + Finish (x: 2260..2745) ---
  // Smooth rocky ceiling over final arena
  for (let x = 2220; x < W - 60; x += 36) {
    t.fillCircle(x, 115 + Math.sin(x * 0.015) * 18, 32, TerrainMat.Dirt);
  }

  // Horizontal indestructible STEEL girder in middle of final drop
  t.fillRect(2260, 565, 170, 34, TerrainMat.Steel);

  // Thick vertical FRAGILE sandstone brick wall blocking direct aerial shortcut!
  t.fillRect(2395, 215, 44, 350, TerrainMat.Fragile);

  // Lower bypass arch rock beneath steel beam
  t.fillCapsule(2230, 885, 2430, 910, 42, TerrainMat.Dirt);

  // Finish platform (bright grassy goal island on far right!)
  t.fillRect(2490, 725, 255, 210, TerrainMat.Dirt);
  t.fillCircle(2495, 780, 56, TerrainMat.Dirt);

  // Bake full retro textures, grass top rim, rivets, and brick cracks
  t.bakeVisuals('emerald');

  return {
    id: 'sandbox',
    name: '物理手感沙盒 · 综合试炼',
    description: '涵盖弧顶摆荡、像素绕角、低顶窄洞、垂直竖井与爆破捷径的综合训练场',
    biome: 'emerald',
    medals: {
      gold: 24,
      silver: 36,
      bronze: 54,
    },
    allowGrenades: true,
    terrain: t,
    spawn: { x: 165, y: 735 },
    spawnFacing: 1,
    checkpoints: [
      { id: 1, label: 'CP 1 · 绕角出口', pos: { x: 1125, y: 760 }, radius: 42, facing: 1 },
      { id: 2, label: 'CP 2 · 竖井底部', pos: { x: 1805, y: 775 }, radius: 42, facing: 1 },
      { id: 3, label: 'CP 3 · 竖井之巅', pos: { x: 2215, y: 360 }, radius: 42, facing: 1 },
    ],
    finishPos: { x: 2610, y: 710 },
    finishRadius: 44,
    signs: [
      {
        x: 410,
        y: 675,
        title: '① 大弧顶摆荡区',
        hint: '原地按 Space 即刻挂顶 · ←→ 蓄力 · ↑ 收绳甩鞭',
      },
      {
        x: 975,
        y: 415,
        title: '② 像素绕拐角测试',
        hint: '贴着石角或中空岩柱摆荡，感受绕角与解开',
      },
      {
        x: 1515,
        y: 680,
        title: '③ 经典窄洞速通',
        hint: '松绳(Space) → 空中连发(Space) · 享受弹墙！',
      },
      {
        x: 1990,
        y: 530,
        title: '④ 垂直竖井爬升',
        hint: '←+Space / →+Space 左右 45° 交替攀爬',
      },
      {
        x: 2495,
        y: 195,
        title: '⑤ 爆破捷径 / 钢梁区',
        hint: '按 G 绳上丢手雷炸开砖墙抄近道，或从钢梁下绕飞',
      },
    ],
    waterfalls: [
      { x: 640, topY: 472, width: 38 },
      { x: 1995, topY: 94, width: 46 },
      { x: 2475, topY: 124, width: 32 },
    ],
    lanterns: [
      { x: 96, y: 749, hanging: false },
      { x: 425, y: 472, hanging: true, chainLen: 36 },
      { x: 830, y: 482, hanging: true, chainLen: 32 },
      { x: 1068, y: 774, hanging: false },
      { x: 1380, y: 562, hanging: true, chainLen: 26 },
      { x: 1630, y: 572, hanging: true, chainLen: 26 },
      { x: 1768, y: 789, hanging: false },
      { x: 2000, y: 215, hanging: true, chainLen: 40, color: '#80f5ff' },
      { x: 2172, y: 374, hanging: false },
      { x: 2548, y: 724, hanging: false },
      { x: 2680, y: 724, hanging: false },
    ],
    beams: [
      { x: 1275, topY: 545, bottomY: 820, width: 22 },
      { x: 1515, topY: 530, bottomY: 830, width: 22 },
      { x: 1740, topY: 550, bottomY: 810, width: 22 },
      { x: 1895, topY: 155, bottomY: 810, width: 20 },
      { x: 2085, topY: 155, bottomY: 810, width: 20 },
    ],
    arrows: [
      { x: 245, y: 750, angleDeg: -22 },
      { x: 1185, y: 775, angleDeg: 0 },
      { x: 1845, y: 790, angleDeg: -82 },
      { x: 2260, y: 375, angleDeg: 14 },
    ],
    stars: [
      { id: 1, x: 975, y: 465 },
      { id: 2, x: 1565, y: 680 },
      { id: 3, x: 2515, y: 460 },
    ],
    pads: [
      { x: 500, y: 816, nx: 0.3, ny: -0.95, power: 540 },
    ],
    rings: [
      { x: 1360, y: 675, dx: 1, dy: 0, boost: 240 },
      { x: 1990, y: 520, dx: 0, dy: -1, boost: 270 },
    ],
  };
}
