import { TerrainMat } from '../engine/physics/PixelTerrain';
import { BIOME_THEMES } from './BiomeTheme';
import { CourseMeta } from './OfficialCourses';

const thumbnailCache = new Map<string, string>();

/**
 * Generates a crisp miniature panoramic terrain preview directly from a course's
 * real headless PixelTerrain mask & biome palette (<4ms per course, cached forever).
 */
export function generateCourseThumbnail(meta: CourseMeta): string {
  const tw = 320;
  const th = 112;
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const theme = BIOME_THEMES[meta.biome];
  const course = meta.build(true);
  const t = course.terrain;

  // 1. Biome atmospheric sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, th);
  sky.addColorStop(0, theme.skyStops[0]);
  sky.addColorStop(0.5, theme.skyStops[1]);
  sky.addColorStop(1, theme.skyStops[3]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, tw, th);

  // Subtle diagonal volumetric god-ray across thumbnail
  const [gr, gg, gb] = theme.godRayColor;
  const ray = ctx.createLinearGradient(tw * 0.25, 0, tw * 0.65, th);
  ray.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0.22)`);
  ray.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
  ctx.fillStyle = ray;
  ctx.beginPath();
  ctx.moveTo(tw * 0.22, 0);
  ctx.lineTo(tw * 0.45, 0);
  ctx.lineTo(tw * 0.72, th);
  ctx.lineTo(tw * 0.48, th);
  ctx.closePath();
  ctx.fill();

  // 2. Sample real terrain pixels into crisp ImageData overlay
  const img = ctx.getImageData(0, 0, tw, th);
  const data = img.data;
  const mask = t.mask;
  const w = t.width;
  const h = t.height;
  const sx = w / tw;
  const sy = h / th;

  for (let py = 0; py < th; py++) {
    const wy = Math.min(h - 1, Math.floor(py * sy));
    const rowW = wy * w;
    for (let px = 0; px < tw; px++) {
      const wx = Math.min(w - 1, Math.floor(px * sx));
      const mat = mask[rowW + wx] as TerrainMat;
      if (mat === TerrainMat.Air) continue;

      const idx = (py * tw + px) * 4;
      if (mat === TerrainMat.Steel) {
        data[idx] = 148;
        data[idx + 1] = 166;
        data[idx + 2] = 190;
        data[idx + 3] = 255;
      } else if (mat === TerrainMat.Fragile) {
        data[idx] = 232;
        data[idx + 1] = 128;
        data[idx + 2] = 62;
        data[idx + 3] = 255;
      } else {
        const aboveY = Math.max(0, wy - Math.ceil(sy * 1.4));
        const isTop = mask[aboveY * w + wx] === TerrainMat.Air;
        if (isTop) {
          data[idx] = theme.capHighlight.r;
          data[idx + 1] = theme.capHighlight.g;
          data[idx + 2] = theme.capHighlight.b;
        } else {
          const depthDark = 0.72 + ((px ^ py) & 3) * 0.03;
          data[idx] = Math.round(theme.rockBase.r * depthDark);
          data[idx + 1] = Math.round(theme.rockBase.g * depthDark);
          data[idx + 2] = Math.round(theme.rockBase.b * depthDark);
        }
        data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // 3. Liquid pool strip along bottom
  const waterY = (t.waterLevel / h) * th;
  const liq = ctx.createLinearGradient(0, waterY, 0, th);
  liq.addColorStop(0, theme.liquidFoamTop);
  liq.addColorStop(0.25, theme.liquidStops[0]);
  liq.addColorStop(1, theme.liquidStops[2]);
  ctx.fillStyle = liq;
  ctx.fillRect(0, waterY, tw, th - waterY);

  // 4. Tiny glowing star & start/finish beacons on panorama
  for (const s of course.stars ?? []) {
    ctx.fillStyle = '#ffe566';
    ctx.beginPath();
    ctx.arc((s.x / w) * tw, (s.y / h) * th, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc((course.spawn.x / w) * tw, (course.spawn.y / h) * th, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc((course.finishPos.x / w) * tw, (course.finishPos.y / h) * th, 3.2, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export function getCourseThumbnail(meta: CourseMeta): string {
  let url = thumbnailCache.get(meta.id);
  if (!url) {
    url = generateCourseThumbnail(meta);
    thumbnailCache.set(meta.id, url);
  }
  return url;
}
