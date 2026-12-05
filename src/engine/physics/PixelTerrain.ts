import { Vec2 } from '../math/Vec2';
import { BIOME_THEMES, BiomeId, BiomeTheme } from '../../maps/BiomeTheme';

export const enum TerrainMat {
  Air = 0,
  Dirt = 1,
  Steel = 2,
  Fragile = 3,
}

export interface RaycastHit {
  hit: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  t: number; // 0..1 along segment
  mat: TerrainMat;
}

export type TerrainDecorKind =
  | 'grass'
  | 'flower'
  | 'vine'
  | 'crystal'
  | 'mushroom'
  | 'bush'
  | 'icicle'
  | 'fern'
  | 'root';

export interface TerrainDecor {
  kind: TerrainDecorKind;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  size: number;
  phase: number;
  color: string;
  secondaryColor?: string;
}

/**
 * High-craft 2D destructible pixel-mask terrain:
 * - O(1) collision mask + exact Amanatides & Woo DDA raycasting
 * - 2-pass Distance-to-Air volumetric shading (AO, grass overhang, strata, cool cave under-bounce)
 * - Live decorative flora/vines/crystals that automatically detach when terrain is blasted
 * - Multi-ring carbonized explosion craters syncing collision mask and visual canvas pixel-for-pixel
 */
export class PixelTerrain {
  readonly width: number;
  readonly height: number;
  readonly waterLevel: number;
  readonly mask: Uint8Array;
  visualCanvas: HTMLCanvasElement | null = null;
  private visualCtx: CanvasRenderingContext2D | null = null;
  readonly decor: TerrainDecor[] = [];

  constructor(width: number, height: number, waterLevel: number, headless = false) {
    this.width = width;
    this.height = height;
    this.waterLevel = waterLevel;
    this.mask = new Uint8Array(width * height);

    if (!headless && typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      this.visualCanvas = canvas;
      this.visualCtx = canvas.getContext('2d', { willReadFrequently: true });
    }
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  getMat(x: number, y: number): TerrainMat {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return TerrainMat.Air;
    }
    return this.mask[iy * this.width + ix] as TerrainMat;
  }

  isSolid(x: number, y: number): boolean {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return false;
    }
    return this.mask[iy * this.width + ix] !== TerrainMat.Air;
  }

  setPixel(ix: number, iy: number, mat: TerrainMat): void {
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    this.mask[iy * this.width + ix] = mat;
  }

  fillRect(x: number, y: number, w: number, h: number, mat: TerrainMat): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      const row = py * this.width;
      for (let px = x0; px < x1; px++) {
        this.mask[row + px] = mat;
      }
    }
  }

  fillCircle(cx: number, cy: number, radius: number, mat: TerrainMat): void {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius));
    for (let py = y0; py <= y1; py++) {
      const dy = py + 0.5 - cy;
      const dy2 = dy * dy;
      const row = py * this.width;
      for (let px = x0; px <= x1; px++) {
        const dx = px + 0.5 - cx;
        if (dx * dx + dy2 <= r2) {
          this.mask[row + px] = mat;
        }
      }
    }
  }

  fillCapsule(x0: number, y0: number, x1: number, y1: number, radius: number, mat: TerrainMat): void {
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - radius));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x0, x1) + radius));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - radius));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y0, y1) + radius));
    const abx = x1 - x0;
    const aby = y1 - y0;
    const abLenSq = abx * abx + aby * aby;
    const r2 = radius * radius;

    for (let py = minY; py <= maxY; py++) {
      const cy = py + 0.5;
      const row = py * this.width;
      for (let px = minX; px <= maxX; px++) {
        const cx = px + 0.5;
        let t = 0;
        if (abLenSq > 1e-6) {
          t = ((cx - x0) * abx + (cy - y0) * aby) / abLenSq;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
        }
        const dx = cx - (x0 + abx * t);
        const dy = cy - (y0 + aby * t);
        if (dx * dx + dy * dy <= r2) {
          this.mask[row + px] = mat;
        }
      }
    }
  }

  fillPolygon(points: Vec2[], mat: TerrainMat): void {
    if (points.length < 3) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const x0 = Math.max(0, Math.floor(minX));
    const x1 = Math.min(this.width - 1, Math.ceil(maxX));
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.height - 1, Math.ceil(maxY));

    for (let py = y0; py <= y1; py++) {
      const cy = py + 0.5;
      const row = py * this.width;
      for (let px = x0; px <= x1; px++) {
        const cx = px + 0.5;
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const xi = points[i].x, yi = points[i].y;
          const xj = points[j].x, yj = points[j].y;
          const intersect =
            yi > cy !== yj > cy &&
            cx < ((xj - xi) * (cy - yi)) / (yj - yi + 1e-12) + xi;
          if (intersect) inside = !inside;
        }
        if (inside) {
          this.mask[row + px] = mat;
        }
      }
    }
  }

  /**
   * Exact 2D grid traversal (Amanatides & Woo DDA).
   */
  raycast(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    ignoreStartDist = 0,
    ignoreEndDist = 0
  ): RaycastHit {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const totalLen = Math.hypot(dx, dy);
    if (totalLen < 1e-6) {
      return { hit: false, x: x1, y: y1, px: Math.floor(x1), py: Math.floor(y1), t: 1, mat: TerrainMat.Air };
    }

    const startT = Math.min(1, ignoreStartDist / totalLen);
    const endT = Math.max(startT, 1 - ignoreEndDist / totalLen);
    if (endT <= startT + 1e-6) {
      return { hit: false, x: x1, y: y1, px: Math.floor(x1), py: Math.floor(y1), t: 1, mat: TerrainMat.Air };
    }

    const sx = x0 + dx * startT;
    const sy = y0 + dy * startT;
    const ex = x0 + dx * endT;
    const ey = y0 + dy * endT;

    const segDx = ex - sx;
    const segDy = ey - sy;

    let ix = Math.floor(sx);
    let iy = Math.floor(sy);
    const endIx = Math.floor(ex);
    const endIy = Math.floor(ey);

    const stepX = segDx > 0 ? 1 : segDx < 0 ? -1 : 0;
    const stepY = segDy > 0 ? 1 : segDy < 0 ? -1 : 0;

    const tDeltaX = stepX !== 0 ? Math.abs(1 / segDx) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(1 / segDy) : Infinity;

    let tMaxX =
      stepX > 0
        ? (ix + 1 - sx) * tDeltaX
        : stepX < 0
          ? (sx - ix) * tDeltaX
          : Infinity;
    let tMaxY =
      stepY > 0
        ? (iy + 1 - sy) * tDeltaY
        : stepY < 0
          ? (sy - iy) * tDeltaY
          : Infinity;

    let localT = 0;
    const maxSteps = Math.abs(endIx - ix) + Math.abs(endIy - iy) + 2;

    for (let step = 0; step <= maxSteps; step++) {
      if (ix >= 0 && ix < this.width && iy >= 0 && iy < this.height) {
        const mat = this.mask[iy * this.width + ix] as TerrainMat;
        if (mat !== TerrainMat.Air) {
          const hitT = startT + (endT - startT) * Math.min(1, localT);
          return {
            hit: true,
            x: x0 + dx * hitT,
            y: y0 + dy * hitT,
            px: ix,
            py: iy,
            t: hitT,
            mat,
          };
        }
      }

      if (ix === endIx && iy === endIy) break;

      if (tMaxX < tMaxY) {
        localT = tMaxX;
        tMaxX += tDeltaX;
        ix += stepX;
      } else {
        localT = tMaxY;
        tMaxY += tDeltaY;
        iy += stepY;
      }
      if (localT > 1.0001) break;
    }

    return { hit: false, x: x1, y: y1, px: endIx, py: endIy, t: 1, mat: TerrainMat.Air };
  }

  hasLineOfSight(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    ignoreStartDist = 2.5,
    ignoreEndDist = 1.5
  ): boolean {
    return !this.raycast(x0, y0, x1, y1, ignoreStartDist, ignoreEndDist).hit;
  }

  computeSurfaceNormal(cx: number, cy: number, radius = 5): Vec2 {
    const ix0 = Math.max(0, Math.floor(cx - radius));
    const ix1 = Math.min(this.width - 1, Math.ceil(cx + radius));
    const iy0 = Math.max(0, Math.floor(cy - radius));
    const iy1 = Math.min(this.height - 1, Math.ceil(cy + radius));
    const r2 = radius * radius;

    let nx = 0;
    let ny = 0;

    for (let py = iy0; py <= iy1; py++) {
      const dy = cy - (py + 0.5);
      const dy2 = dy * dy;
      const row = py * this.width;
      for (let px = ix0; px <= ix1; px++) {
        if (this.mask[row + px] !== TerrainMat.Air) {
          const dx = cx - (px + 0.5);
          const d2 = dx * dx + dy2;
          if (d2 <= r2 && d2 > 1e-6) {
            const w = 1 - Math.sqrt(d2) / (radius + 0.5);
            nx += dx * w;
            ny += dy * w;
          }
        }
      }
    }

    const l = Math.hypot(nx, ny);
    if (l < 1e-6) {
      return { x: 0, y: -1 };
    }
    return { x: nx / l, y: ny / l };
  }

  collideCircle(cx: number, cy: number, radius: number): {
    hit: boolean;
    normal: Vec2;
    penetration: number;
    contactPoint: Vec2;
    solidCount: number;
  } {
    const ix0 = Math.max(0, Math.floor(cx - radius));
    const ix1 = Math.min(this.width - 1, Math.ceil(cx + radius));
    const iy0 = Math.max(0, Math.floor(cy - radius));
    const iy1 = Math.min(this.height - 1, Math.ceil(cy + radius));
    const r2 = radius * radius;

    let solidCount = 0;
    let sumDx = 0;
    let sumDy = 0;
    let sumCx = 0;
    let sumCy = 0;
    let maxPen = 0;

    for (let py = iy0; py <= iy1; py++) {
      const dy = cy - (py + 0.5);
      const dy2 = dy * dy;
      const row = py * this.width;
      for (let px = ix0; px <= ix1; px++) {
        if (this.mask[row + px] !== TerrainMat.Air) {
          const dx = cx - (px + 0.5);
          const d2 = dx * dx + dy2;
          if (d2 < r2) {
            solidCount++;
            sumCx += px + 0.5;
            sumCy += py + 0.5;
            const d = Math.sqrt(d2);
            const pen = radius - d;
            if (pen > maxPen) maxPen = pen;
            if (d > 1e-5) {
              const w = pen / radius;
              sumDx += (dx / d) * w;
              sumDy += (dy / d) * w;
            }
          }
        }
      }
    }

    if (solidCount === 0) {
      return {
        hit: false,
        normal: { x: 0, y: -1 },
        penetration: 0,
        contactPoint: { x: cx, y: cy },
        solidCount: 0,
      };
    }

    const contactX = sumCx / solidCount;
    const contactY = sumCy / solidCount;
    let n = this.computeSurfaceNormal(contactX, contactY, 5);
    const localLen = Math.hypot(sumDx, sumDy);
    if (localLen > 1e-5) {
      const lx = sumDx / localLen;
      const ly = sumDy / localLen;
      const bx = n.x * 0.65 + lx * 0.35;
      const by = n.y * 0.65 + ly * 0.35;
      const bl = Math.hypot(bx, by);
      if (bl > 1e-5) {
        n = { x: bx / bl, y: by / bl };
      } else {
        n = { x: lx, y: ly };
      }
    }

    return {
      hit: true,
      normal: n,
      penetration: maxPen,
      contactPoint: { x: contactX, y: contactY },
      solidCount,
    };
  }

  /**
   * Destructible explosion carving with multi-ring carbonized crater rim + flora detachment.
   */
  carveCircle(cx: number, cy: number, radius: number): number {
    const scorchR = radius + 9.5;
    const x0 = Math.max(0, Math.floor(cx - scorchR - 2));
    const y0 = Math.max(0, Math.floor(cy - scorchR - 2));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + scorchR + 2));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + scorchR + 2));

    const r2 = radius * radius;
    const scorchR2 = scorchR * scorchR;
    let destroyed = 0;

    const boxW = x1 - x0 + 1;
    const boxH = y1 - y0 + 1;
    let imgData: ImageData | null = null;
    if (this.visualCtx && boxW > 0 && boxH > 0) {
      imgData = this.visualCtx.getImageData(x0, y0, boxW, boxH);
    }

    for (let py = y0; py <= y1; py++) {
      const dy = py + 0.5 - cy;
      const dy2 = dy * dy;
      const row = py * this.width;
      const imgRow = (py - y0) * boxW;
      for (let px = x0; px <= x1; px++) {
        const mat = this.mask[row + px] as TerrainMat;
        if (mat === TerrainMat.Air) continue;
        const dx = px + 0.5 - cx;
        const d2 = dx * dx + dy2;

        // Organic rough rock blast edge
        const edgeJitter =
          Math.sin(px * 0.27 + py * 0.19) * 1.9 +
          (((px * 37 ^ py * 17) & 7) - 3.5) * 0.35;
        const effR = radius + edgeJitter;
        const effectiveR2 = effR * effR;

        if (d2 <= effectiveR2 && mat !== TerrainMat.Steel) {
          this.mask[row + px] = TerrainMat.Air;
          destroyed++;
          if (imgData) {
            const idx = (imgRow + (px - x0)) * 4;
            imgData.data[idx + 3] = 0;
          }
        } else if (d2 <= scorchR2 && imgData && mat !== TerrainMat.Steel) {
          const distFromRim = Math.sqrt(d2) - effR;
          const idx = (imgRow + (px - x0)) * 4;
          if (distFromRim < 2.2) {
            // Crisp dark ink outline around the newly carved crater edge
            imgData.data[idx] = Math.round(imgData.data[idx] * 0.22);
            imgData.data[idx + 1] = Math.round(imgData.data[idx + 1] * 0.2);
            imgData.data[idx + 2] = Math.round(imgData.data[idx + 2] * 0.22);
          } else {
            // Warm charred soot gradient fading back into rock
            const t = Math.max(0, Math.min(1, (distFromRim - 2.2) / 7.5));
            const factor = 0.38 + t * 0.62;
            imgData.data[idx] = Math.round(imgData.data[idx] * factor + (1 - t) * 18);
            imgData.data[idx + 1] = Math.round(imgData.data[idx + 1] * factor + (1 - t) * 7);
            imgData.data[idx + 2] = Math.round(imgData.data[idx + 2] * factor);
          }
        } else if (d2 <= r2 && imgData && mat === TerrainMat.Steel) {
          const idx = (imgRow + (px - x0)) * 4;
          imgData.data[idx] = Math.round(imgData.data[idx] * 0.88);
          imgData.data[idx + 1] = Math.round(imgData.data[idx + 1] * 0.88);
          imgData.data[idx + 2] = Math.round(imgData.data[idx + 2] * 0.88);
        }
      }
    }

    if (this.visualCtx && imgData) {
      this.visualCtx.putImageData(imgData, x0, y0);
    }

    // Prune any surface flora / vines / crystals whose anchor pixel got destroyed!
    if (destroyed > 0 && this.decor.length > 0) {
      for (let i = this.decor.length - 1; i >= 0; i--) {
        const d = this.decor[i];
        if (!this.isSolid(d.anchorX, d.anchorY)) {
          this.decor.splice(i, 1);
        }
      }
    }

    return destroyed;
  }

  /**
   * Populates collision mask from an RGBA pixel buffer (alpha >= 128 => solid destructible terrain)
   * and optionally copies the original artwork directly onto visualCanvas.
   */
  loadFromRgba(
    rgba: Uint8ClampedArray,
    sourceCanvas?: HTMLCanvasElement | null,
    alphaThreshold = 128
  ): number {
    this.decor.length = 0;
    let solidCount = 0;
    const total = this.width * this.height;
    for (let i = 0; i < total; i++) {
      const a = rgba[i * 4 + 3];
      if (a >= alphaThreshold) {
        this.mask[i] = TerrainMat.Dirt;
        solidCount++;
      } else {
        this.mask[i] = TerrainMat.Air;
      }
    }
    if (this.visualCtx && sourceCanvas) {
      this.visualCtx.clearRect(0, 0, this.width, this.height);
      this.visualCtx.drawImage(sourceCanvas, 0, 0, this.width, this.height);
    }
    return solidCount;
  }

  /**
   * Bakes high-craft hand-painted retro-cartoon pixel terrain tailored to any BiomeTheme!
   */
  bakeVisuals(biomeOrId: BiomeId | BiomeTheme = 'emerald'): void {
    const theme: BiomeTheme =
      typeof biomeOrId === 'string' ? BIOME_THEMES[biomeOrId] : biomeOrId;
    this.decor.length = 0;
    if (!this.visualCtx) return;

    const w = this.width;
    const h = this.height;
    const mask = this.mask;

    // 1. Fast 2-pass Chamfer Distance-to-Air field (clamped to 0..36)
    const MAX_DIST = 36;
    const distField = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      distField[i] = mask[i] === TerrainMat.Air ? 0 : MAX_DIST;
    }

    for (let y = 1; y < h; y++) {
      const row = y * w;
      const upRow = row - w;
      for (let x = 1; x < w; x++) {
        const idx = row + x;
        let d = distField[idx];
        if (d === 0) continue;
        const dUp = distField[upRow + x] + 1;
        const dLeft = distField[idx - 1] + 1;
        const dDiag = distField[upRow + x - 1] + 1;
        if (dUp < d) d = dUp;
        if (dLeft < d) d = dLeft;
        if (dDiag < d) d = dDiag;
        distField[idx] = d;
      }
    }

    for (let y = h - 2; y >= 0; y--) {
      const row = y * w;
      const dnRow = row + w;
      for (let x = w - 2; x >= 0; x--) {
        const idx = row + x;
        let d = distField[idx];
        if (d === 0) continue;
        const dDn = distField[dnRow + x] + 1;
        const dRight = distField[idx + 1] + 1;
        const dDiag = distField[dnRow + x + 1] + 1;
        if (dDn < d) d = dDn;
        if (dRight < d) d = dRight;
        if (dDiag < d) d = dDiag;
        distField[idx] = d;
      }
    }

    // 2. Smooth tileable 128x128 value noise grid
    const NSIZE = 128;
    const NMASK = NSIZE - 1;
    const noiseGrid = new Float32Array(NSIZE * NSIZE);
    for (let gy = 0; gy < NSIZE; gy++) {
      for (let gx = 0; gx < NSIZE; gx++) {
        let n = Math.imul(gx, 374761393) + Math.imul(gy, 668265263);
        n = (n ^ (n >>> 13)) * 1274126177;
        noiseGrid[gy * NSIZE + gx] = ((n ^ (n >>> 16)) >>> 0) / 4294967295;
      }
    }

    const smoothNoise = (fx: number, fy: number): number => {
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const ux = tx * tx * (3 - 2 * tx);
      const uy = ty * ty * (3 - 2 * ty);
      const x0 = ix & NMASK;
      const x1 = (ix + 1) & NMASK;
      const y0 = (iy & NMASK) * NSIZE;
      const y1 = ((iy + 1) & NMASK) * NSIZE;
      const a = noiseGrid[y0 + x0];
      const b = noiseGrid[y0 + x1];
      const c = noiseGrid[y1 + x0];
      const d = noiseGrid[y1 + x1];
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };

    const img = this.visualCtx.createImageData(w, h);
    const data = img.data;
    const isSnow = theme.topCapKind === 'snow';
    const isVolcano = theme.topCapKind === 'ember_crust';
    const isAbyss = theme.topCapKind === 'rune_crust';
    const isNeon = theme.topCapKind === 'cyber_grid';
    const isCoral = theme.topCapKind === 'coral';
    const isDesert = theme.topCapKind === 'sandstone';

    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const idxPix = row + x;
        const mat = mask[idxPix] as TerrainMat;
        if (mat === TerrainMat.Air) continue;

        const idx = idxPix * 4;
        const dAir = distField[idxPix];

        let airAbove = 99;
        const maxTopProbe = isSnow ? 15 : 12;
        for (let d = 1; d <= maxTopProbe; d++) {
          if (y - d < 0 || mask[(y - d) * w + x] === TerrainMat.Air) {
            airAbove = d;
            break;
          }
        }
        let airBelow = 99;
        for (let d = 1; d <= 9; d++) {
          if (y + d >= h || mask[(y + d) * w + x] === TerrainMat.Air) {
            airBelow = d;
            break;
          }
        }

        if (mat === TerrainMat.Dirt) {
          const nLarge = smoothNoise(x * 0.035, y * 0.035);
          const nMed = smoothNoise(x * 0.11, y * 0.11);
          const nFine = smoothNoise(x * 0.28, y * 0.28);

          // Biome-specific Top Surface Cap (Grass / Neon Moss / Snow / Basalt / Rune / Sandstone / Cyber / Coral)
          const baseCap = isSnow ? 11 : isCoral ? 10 : isVolcano || isNeon ? 6 : 8;
          const capThickness = baseCap + Math.round(Math.sin(x * 0.13) * 2.2 + (nMed - 0.5) * 3.5);
          if (airAbove <= capThickness) {
            let r: number, g: number, b: number;
            if (airAbove === 1 || dAir === 1) {
              r = theme.capOutline.r;
              g = theme.capOutline.g;
              b = theme.capOutline.b;
            } else if (airAbove <= (isSnow ? 5 : 3)) {
              r = theme.capHighlight.r + (nMed - 0.5) * 24;
              g = theme.capHighlight.g + (nLarge - 0.5) * 22;
              b = theme.capHighlight.b + (nFine - 0.5) * 18;
            } else if (airAbove <= capThickness - 2) {
              r = theme.capMid.r + (nLarge - 0.5) * 20;
              g = theme.capMid.g + (nMed - 0.5) * 22;
              b = theme.capMid.b + (nFine - 0.5) * 16;
            } else {
              r = theme.capShadow.r + (nMed - 0.5) * 14;
              g = theme.capShadow.g + (nLarge - 0.5) * 14;
              b = theme.capShadow.b + (nFine - 0.5) * 12;
            }
            data[idx] = Math.max(0, Math.min(255, Math.round(r)));
            data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
            data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
            data[idx + 3] = 255;
            continue;
          }

          // Layered painterly rock strata + chiseled geological facets
          const warp = (nLarge - 0.5) * 28 + (nMed - 0.5) * 10;
          const strata = Math.sin((y + x * 0.14 + warp) * 0.115) * 0.5 + 0.5;
          // Chiseled angled rock blocks (subtle architectural/stone feel!)
          const facetA = smoothNoise((x + y * 0.45) * 0.055, (y - x * 0.2) * 0.055);
          const facetStep = Math.floor(facetA * 4.2) / 4.2 - 0.5;
          const pebble = smoothNoise(x * 0.22 + 13.7, y * 0.22 + 7.1);

          let r =
            theme.rockBase.r +
            strata * theme.rockStrataDelta.r +
            facetStep * 26 +
            (nLarge - 0.5) * 18 +
            (nFine - 0.5) * 10;
          let g =
            theme.rockBase.g +
            strata * theme.rockStrataDelta.g +
            facetStep * 22 +
            (nLarge - 0.5) * 15 +
            (nFine - 0.5) * 8;
          let b =
            theme.rockBase.b +
            strata * theme.rockStrataDelta.b +
            facetStep * 22 +
            (nLarge - 0.5) * 15 +
            (nFine - 0.5) * 9;

          if (pebble > 0.76 && dAir > 3) {
            r += 24;
            g += 20;
            b += 19;
          } else if (pebble < 0.20 && dAir > 4) {
            r *= 0.76;
            g *= 0.76;
            b *= 0.78;
          }

          // Subtle darker rock fissure seams for hand-crafted stone relief
          if (dAir > 4 && Math.abs(nMed - 0.5) < 0.022 && nLarge > 0.42) {
            r *= 0.72;
            g *= 0.72;
            b *= 0.75;
          }

          // Glowing magma/rune cracks inside volcanic & abyssal stone, or crisp cyber circuit traces in neon stone!
          if ((isVolcano || isAbyss) && dAir > 4) {
            const vein = Math.abs(Math.sin(x * 0.045 + Math.cos(y * 0.04) * 3.1));
            if (vein < 0.045 && nLarge > 0.45) {
              r = theme.mineralRgb.r;
              g = theme.mineralRgb.g;
              b = theme.mineralRgb.b;
            }
          } else if (isNeon && dAir > 4) {
            const gx = ((x % 36) + 36) % 36;
            const gy = ((y % 36) + 36) % 36;
            if ((gx === 0 || gy === 0) && nLarge > 0.48) {
              r = theme.mineralRgb.r * 0.72;
              g = theme.mineralRgb.g * 0.78;
              b = theme.mineralRgb.b * 0.92;
            }
          } else if (isDesert && dAir > 6 && nLarge > 0.68 && Math.abs((y % 18) - 9) <= 0.6) {
            // Subtle warm golden sandstone sedimentary accent bands
            r += 22;
            g += 14;
            b += 4;
          }

          // Buried glowing mineral flecks deep inside rock
          if (dAir > 9 && nFine > 0.88 && pebble > 0.72) {
            r = theme.mineralRgb.r;
            g = theme.mineralRgb.g;
            b = theme.mineralRgb.b;
          }

          // Soft cast shadow directly beneath top cap
          if (airAbove <= capThickness + 4) {
            const shadowT = (airAbove - capThickness) / 4;
            const sh = 0.62 + shadowT * 0.38;
            r *= sh;
            g *= sh;
            b *= sh;
          }

          // Volumetric Distance-to-Air Ambient Occlusion WITH Cool-Indigo Shadow Temperature Shift!
          // (Warm sunlit edges -> cool deep slate-indigo rock core: the #1 secret of Ori / Rayman art!)
          const depthT = Math.min(1, Math.max(0, (dAir - 4) / (MAX_DIST - 4)));
          const ao = 1 - depthT * 0.58;
          const coolShift = depthT * 0.34;
          r = r * ao * (1 - coolShift * 0.55);
          g = g * ao * (1 - coolShift * 0.25);
          b = b * ao + coolShift * (isVolcano ? 8 : 26);

          // Biome ambient bounce-light on undersides (makes hookable ceilings read clearly!)
          if (airBelow <= 10 && dAir > 1) {
            const underT = 1 - (airBelow - 1) / 9;
            const blend = isVolcano || isAbyss || isNeon ? 0.50 : 0.40;
            r = r * (1 - underT * blend) + theme.underBounceRgb.r * underT * blend;
            g = g * (1 - underT * blend) + theme.underBounceRgb.g * underT * blend;
            b = b * (1 - underT * blend) + theme.underBounceRgb.b * underT * blend;
          }

          // Crisp sculpted ink outline + warm inner sunlit bevel highlight
          if (dAir === 1) {
            r = theme.rockOutline.r;
            g = theme.rockOutline.g;
            b = theme.rockOutline.b;
          } else if (dAir === 2) {
            r *= 0.72;
            g *= 0.70;
            b *= 0.75;
          } else if (dAir === 3 && airBelow > 5) {
            r += 22;
            g += 18;
            b += 14;
          }

          data[idx] = Math.max(0, Math.min(255, Math.round(r)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
          data[idx + 3] = 255;
        } else if (mat === TerrainMat.Steel) {
          const gx = ((x % 26) + 26) % 26;
          const gy = ((y % 26) + 26) % 26;
          const nMetal = smoothNoise(x * 0.2, y * 0.05);

          if (dAir === 1) {
            data[idx] = 20;
            data[idx + 1] = 26;
            data[idx + 2] = 36;
            data[idx + 3] = 255;
            continue;
          }

          if (dAir <= 5) {
            const stripe = (((x + y) >> 3) & 1) === 0;
            data[idx] = stripe ? (isAbyss ? 242 : isNeon ? 48 : 236) : 42;
            data[idx + 1] = stripe ? (isAbyss ? 68 : isNeon ? 236 : 186) : 44;
            data[idx + 2] = stripe ? (isAbyss ? 124 : isNeon ? 255 : 42) : 54;
            data[idx + 3] = 255;
            continue;
          }

          let base = 112 + (nMetal - 0.5) * 18;
          if (gx === 0 || gy === 0) base -= 32;
          else if (gx === 1 || gy === 1) base += 28;
          const isRivet =
            Math.hypot(gx - 5, gy - 5) < 2.2 ||
            Math.hypot(gx - 21, gy - 5) < 2.2 ||
            Math.hypot(gx - 5, gy - 21) < 2.2 ||
            Math.hypot(gx - 21, gy - 21) < 2.2;
          if (isRivet) base += 42;

          data[idx] = Math.max(0, Math.min(255, Math.round(base * 0.88)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(base * 1.0)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round(base * 1.18)));
          data[idx + 3] = 255;
        } else if (mat === TerrainMat.Fragile) {
          if (dAir === 1) {
            data[idx] = 52;
            data[idx + 1] = 24;
            data[idx + 2] = 16;
            data[idx + 3] = 255;
            continue;
          }

          const brickRow = Math.floor(y / 14);
          const bx = ((x + (brickRow % 2) * 14) % 28 + 28) % 28;
          const by = ((y % 14) + 14) % 14;
          const isMortar = bx <= 1 || by <= 1;
          const n = smoothNoise(x * 0.16, y * 0.16);
          const crack = Math.abs(Math.sin(x * 0.15 + Math.cos(y * 0.12) * 2.2));

          let r: number, g: number, b: number;
          if (crack < 0.08 && dAir > 3) {
            r = 255;
            g = 186;
            b = 76;
          } else if (isMortar) {
            r = 86;
            g = 48;
            b = 34;
          } else {
            const topBevel = by === 2 ? 22 : by === 13 ? -22 : 0;
            r = 208 + (n - 0.5) * 30 + topBevel;
            g = 114 + (n - 0.5) * 22 + topBevel * 0.7;
            b = 58 + (n - 0.5) * 16 + topBevel * 0.4;
          }

          data[idx] = Math.max(0, Math.min(255, Math.round(r)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
          data[idx + 3] = 255;
        }
      }
    }

    this.visualCtx.putImageData(img, 0, 0);
    this.populateDecor(theme);
  }

  private populateDecor(theme: BiomeTheme): void {
    const w = this.width;
    const mask = this.mask;

    let seed = 133791 + theme.id.charCodeAt(0) * 997;
    const rand = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    const isGlacier = theme.id === 'glacier';
    const isCrystal = theme.id === 'crystal';
    const isVolcano = theme.id === 'volcano';
    const isAbyss = theme.id === 'abyss';
    const isNeon = theme.id === 'neon';
    const isDesert = theme.id === 'desert';
    const isReef = theme.id === 'reef';

    for (let x = 68; x < w - 68; x += 10) {
      for (let y = 95; y < this.waterLevel - 20; y++) {
        const cur = mask[y * w + x] as TerrainMat;
        const above = mask[(y - 1) * w + x] as TerrainMat;

        // Top surface flora (lush multi-layered carpet of grass, ferns, flowers, bushes, crystals!)
        if (cur === TerrainMat.Dirt && above === TerrainMat.Air) {
          if (y > 22 && mask[(y - 18) * w + x] === TerrainMat.Air) {
            const roll = rand();
            if ((isCrystal || isNeon) && roll < 0.24) {
              this.decor.push({
                kind: 'crystal',
                x,
                y: y + 1,
                anchorX: x,
                anchorY: y + 2,
                size: -(9 + rand() * 8),
                phase: rand() * Math.PI * 2,
                color: theme.floraCrystalColors[Math.floor(rand() * theme.floraCrystalColors.length)],
              });
            } else if ((isVolcano || isAbyss || isReef) && roll < 0.20) {
              this.decor.push({
                kind: 'crystal',
                x,
                y: y + 1,
                anchorX: x,
                anchorY: y + 2,
                size: -(7 + rand() * 7),
                phase: rand() * Math.PI * 2,
                color: theme.floraCrystalColors[Math.floor(rand() * theme.floraCrystalColors.length)],
              });
            } else if (!isGlacier && !isVolcano && !isNeon && roll < (isDesert ? 0.30 : 0.48)) {
              this.decor.push({
                kind: 'grass',
                x: x + (rand() - 0.5) * 5,
                y,
                anchorX: x,
                anchorY: y + 1,
                size: 7 + rand() * 8,
                phase: rand() * Math.PI * 2,
                color: theme.floraGrassColors[0],
                secondaryColor: theme.floraGrassColors[1],
              });
            } else if (!isGlacier && !isVolcano && !isNeon && !isDesert && roll < 0.60) {
              this.decor.push({
                kind: 'fern',
                x: x + (rand() - 0.5) * 4,
                y: y + 1,
                anchorX: x,
                anchorY: y + 2,
                size: 10 + rand() * 7,
                phase: rand() * Math.PI * 2,
                color: theme.floraGrassColors[1],
                secondaryColor: theme.floraBushColors[0],
              });
            } else if (!isVolcano && !isNeon && roll < (isDesert ? 0.42 : 0.70)) {
              this.decor.push({
                kind: 'flower',
                x: x + (rand() - 0.5) * 5,
                y,
                anchorX: x,
                anchorY: y + 1,
                size: 8 + rand() * 5,
                phase: rand() * Math.PI * 2,
                color: theme.floraFlowerColors[Math.floor(rand() * theme.floraFlowerColors.length)],
                secondaryColor: theme.floraGrassColors[1],
              });
            } else if (!isGlacier && !isNeon && !isDesert && roll < 0.76) {
              this.decor.push({
                kind: 'mushroom',
                x: x + (rand() - 0.5) * 4,
                y,
                anchorX: x,
                anchorY: y + 1,
                size: 6 + rand() * 4.5,
                phase: rand() * Math.PI * 2,
                color: rand() > 0.45 ? theme.floraMushroomColors[0] : theme.floraMushroomColors[1],
                secondaryColor: '#fff1d6',
              });
            } else if (
              !isNeon &&
              !isDesert &&
              roll < 0.84 &&
              x > 120 &&
              mask[y * w + (x + 12)] === TerrainMat.Dirt &&
              mask[y * w + (x - 12)] === TerrainMat.Dirt
            ) {
              this.decor.push({
                kind: 'bush',
                x,
                y,
                anchorX: x,
                anchorY: y + 1,
                size: 10 + rand() * 7,
                phase: rand() * Math.PI * 2,
                color: rand() > 0.5 ? theme.floraBushColors[0] : theme.floraBushColors[1],
                secondaryColor: theme.floraBushColors[2],
              });
            }
          }
          y += 14;
          continue;
        }

        // Cave ceiling & floating-crag underside decorations (vines / roots / icicles / hanging crystals)
        if (cur === TerrainMat.Air && above === TerrainMat.Dirt) {
          if (y + 36 < this.waterLevel && mask[(y + 34) * w + x] === TerrainMat.Air) {
            const roll = rand();
            if (isGlacier) {
              if (roll < 0.28) {
                this.decor.push({
                  kind: 'icicle',
                  x,
                  y: y - 1,
                  anchorX: x,
                  anchorY: y - 2,
                  size: 12 + rand() * 18,
                  phase: rand() * Math.PI * 2,
                  color: '#bdf2ff',
                });
              }
            } else if (isCrystal || isAbyss || isNeon) {
              if (roll < 0.20) {
                this.decor.push({
                  kind: 'crystal',
                  x,
                  y: y - 1,
                  anchorX: x,
                  anchorY: y - 2,
                  size: 9 + rand() * 10,
                  phase: rand() * Math.PI * 2,
                  color: theme.floraCrystalColors[Math.floor(rand() * theme.floraCrystalColors.length)],
                });
              } else if (roll < 0.28) {
                this.decor.push({
                  kind: 'root',
                  x,
                  y: y - 1,
                  anchorX: x,
                  anchorY: y - 2,
                  size: 16 + rand() * 24,
                  phase: rand() * Math.PI * 2,
                  color: isNeon ? '#1e2948' : isAbyss ? '#2c1738' : '#2e2b54',
                });
              }
            } else if (isVolcano || isDesert) {
              if (roll < 0.14) {
                this.decor.push({
                  kind: 'crystal',
                  x,
                  y: y - 1,
                  anchorX: x,
                  anchorY: y - 2,
                  size: 8 + rand() * 8,
                  phase: rand() * Math.PI * 2,
                  color: theme.floraCrystalColors[Math.floor(rand() * theme.floraCrystalColors.length)],
                });
              }
            } else {
              if (roll < 0.14) {
                this.decor.push({
                  kind: 'vine',
                  x,
                  y: y - 1,
                  anchorX: x,
                  anchorY: y - 2,
                  size: 20 + rand() * 38,
                  phase: rand() * Math.PI * 2,
                  color: rand() > 0.5 ? theme.floraVineColors[0] : theme.floraVineColors[1],
                });
              } else if (roll < 0.22) {
                // Organic gnarled tree roots hanging under floating islands & dirt arches!
                this.decor.push({
                  kind: 'root',
                  x,
                  y: y - 1,
                  anchorX: x,
                  anchorY: y - 2,
                  size: 15 + rand() * 26,
                  phase: rand() * Math.PI * 2,
                  color: '#4e3524',
                  secondaryColor: '#75533a',
                });
              } else if (roll < 0.25) {
                this.decor.push({
                  kind: 'crystal',
                  x,
                  y: y - 1,
                  anchorX: x,
                  anchorY: y - 2,
                  size: 7 + rand() * 6,
                  phase: rand() * Math.PI * 2,
                  color: theme.floraCrystalColors[Math.floor(rand() * theme.floraCrystalColors.length)],
                });
              }
            }
          }
          y += 18;
        }
      }
    }
  }
}
