import { Vec2 } from '../engine/math/Vec2';
import { PixelTerrain } from '../engine/physics/PixelTerrain';
import { CheckpointDef, CourseData } from './SandboxMap';

export interface CustomPngBlueprint {
  id: string;
  name: string;
  width: number;
  height: number;
  waterLevel: number;
  rgba: Uint8ClampedArray;
  sourceCanvas: HTMLCanvasElement;
  spawn: Vec2;
  finishPos: Vec2;
  checkpoints: Vec2[];
  allowGrenades: boolean;
}

const MAX_PNG_W = 3800;
const MAX_PNG_H = 2200;

function hashString(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Finds safe air-above-solid landing ledges near the left and right edges of a pixel mask.
 */
export function findAutoStartAndFinish(
  terrain: PixelTerrain
): { spawn: Vec2; finishPos: Vec2 } {
  const w = terrain.width;
  const h = terrain.waterLevel - 24;

  const findLedgeInBand = (xStart: number, xEnd: number, stepX: number): Vec2 | null => {
    for (let x = xStart; stepX > 0 ? x < xEnd : x > xEnd; x += stepX) {
      if (x < 24 || x >= w - 24) continue;
      for (let y = 44; y < h; y += 2) {
        if (!terrain.isSolid(x, y)) continue;
        // Must have solid ground under feet & open air above (at least 34px tall, 24px wide)
        let headroomOk = true;
        for (let dy = 2; dy <= 34; dy += 4) {
          if (
            terrain.isSolid(x, y - dy) ||
            terrain.isSolid(x - 10, y - dy) ||
            terrain.isSolid(x + 10, y - dy)
          ) {
            headroomOk = false;
            break;
          }
        }
        if (headroomOk) {
          return { x, y: y - 15 };
        }
      }
    }
    return null;
  };

  const leftLedge = findLedgeInBand(36, Math.floor(w * 0.45), 10);
  const rightLedge = findLedgeInBand(w - 36, Math.floor(w * 0.55), -10);

  return {
    spawn: leftLedge ?? { x: Math.round(w * 0.12), y: Math.round(h * 0.45) },
    finishPos: rightLedge ?? { x: Math.round(w * 0.88), y: Math.round(h * 0.45) },
  };
}

/**
 * Nudges a user-clicked marker point to nearby open air if clicked right on a solid pixel.
 */
export function snapToNearestAir(terrain: PixelTerrain, pt: Vec2): Vec2 {
  if (!terrain.collideCircle(pt.x, pt.y, 11).hit) {
    return { x: Math.round(pt.x), y: Math.round(pt.y) };
  }
  for (let r = 4; r <= 96; r += 4) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const cx = pt.x + Math.cos(ang) * r;
      const cy = pt.y + Math.sin(ang) * r;
      if (cx > 16 && cx < terrain.width - 16 && cy > 16 && cy < terrain.waterLevel - 16) {
        if (!terrain.collideCircle(cx, cy, 11).hit) {
          return { x: Math.round(cx), y: Math.round(cy) };
        }
      }
    }
  }
  return { x: Math.round(pt.x), y: Math.round(pt.y) };
}

/**
 * Decodes an uploaded/dropped PNG image file into a reusable CustomPngBlueprint.
 */
export async function loadPngBlueprintFromFile(file: File): Promise<CustomPngBlueprint> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法读取该图片文件，请确认它是有效的 PNG 图片'));
      el.src = url;
    });

    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width < 120 || height < 120) {
      throw new Error('图片尺寸过小（需至少 120×120 像素）');
    }

    // Scale proportionally only if exceeding safe max canvas bounds
    const scale = Math.min(1, MAX_PNG_W / width, MAX_PNG_H / height);
    width = Math.max(120, Math.round(width * scale));
    height = Math.max(120, Math.round(height * scale));

    // Add bottom padding for the turquoise water pool
    const waterPad = 68;
    const totalH = height + waterPad;
    const waterLevel = height + 8;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('无法初始化 2D 画布');

    ctx.clearRect(0, 0, width, totalH);
    ctx.drawImage(img, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, totalH);

    // Quick sanity check that image has transparent air AND solid terrain!
    const tempTerrain = new PixelTerrain(width, totalH, waterLevel, true);
    const solidCount = tempTerrain.loadFromRgba(imgData.data, null);
    const totalPixels = width * height;
    if (solidCount < 100) {
      throw new Error('这张图片几乎全透明，没有检测到可抓钩的实心像素地形！');
    }
    if (solidCount > totalPixels * 0.97) {
      throw new Error('这张图片几乎没有透明背景区域（Rope Race 地图需使用透明 PNG 表示空气通道）！');
    }

    const { spawn, finishPos } = findAutoStartAndFinish(tempTerrain);
    const cleanName = file.name.replace(/\.[^.]+$/, '') || '自定义地图';
    const id = `custom_${hashString(`${cleanName}_${width}x${height}_${solidCount}`)}`;

    return {
      id,
      name: cleanName,
      width,
      height: totalH,
      waterLevel,
      rgba: new Uint8ClampedArray(imgData.data),
      sourceCanvas: canvas,
      spawn,
      finishPos,
      checkpoints: [],
      allowGrenades: true,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Instantiates a fresh destructible CourseData from a CustomPngBlueprint (used on load & R reset).
 */
export function buildCourseFromPngBlueprint(bp: CustomPngBlueprint, headless = false): CourseData {
  const t = new PixelTerrain(bp.width, bp.height, bp.waterLevel, headless);
  t.loadFromRgba(bp.rgba, headless ? null : bp.sourceCanvas);

  const cps: CheckpointDef[] = bp.checkpoints.map((pos, idx) => ({
    id: idx + 1,
    label: `CP ${idx + 1}`,
    pos: { x: pos.x, y: pos.y },
    radius: 44,
    facing: bp.finishPos.x >= pos.x ? 1 : -1,
  }));

  // Estimate reasonable default medal times based on course span
  const span = Math.hypot(bp.finishPos.x - bp.spawn.x, bp.finishPos.y - bp.spawn.y);
  const gold = Math.max(12, Math.round(span / 115));
  const silver = Math.round(gold * 1.55);
  const bronze = Math.round(gold * 2.35);

  return {
    id: bp.id,
    name: `自定义 · ${bp.name}`,
    description: `自定义透明 PNG 地图 (${bp.width}×${bp.height})`,
    biome: 'emerald',
    medals: { gold, silver, bronze },
    allowGrenades: bp.allowGrenades,
    terrain: t,
    spawn: { x: bp.spawn.x, y: bp.spawn.y },
    spawnFacing: bp.finishPos.x >= bp.spawn.x ? 1 : -1,
    checkpoints: cps,
    finishPos: { x: bp.finishPos.x, y: bp.finishPos.y },
    finishRadius: 48,
    signs: [],
    waterfalls: [],
    lanterns: [],
    beams: [],
    arrows: [],
  };
}
