import { PixelTerrain, TerrainMat } from '../engine/physics/PixelTerrain';

/**
 * Shared sculptural terrain primitives used across all 30 official stages.
 * Every helper ensures natural rock silhouettes, solid footing, and zero accidental pinholes.
 */

export function buildCavernShell(
  t: PixelTerrain,
  roofThickness = 88,
  sideThickness = 55
): void {
  t.fillRect(0, 0, t.width, roofThickness, TerrainMat.Dirt);
  t.fillRect(0, 0, sideThickness, t.height, TerrainMat.Dirt);
  t.fillRect(t.width - sideThickness, 0, sideThickness, t.height, TerrainMat.Dirt);
  for (let x = sideThickness; x < t.width - sideThickness; x += 34) {
    const wave = Math.sin(x * 0.011) * 18 + Math.cos(x * 0.025) * 10;
    t.fillCircle(x, roofThickness + wave, 28, TerrainMat.Dirt);
  }
}

/**
 * Carves a smooth, continuous variable-radius tunnel along an ordered list of `[x, y, radius]` spine points.
 */
export function carveTunnelSpine(
  t: PixelTerrain,
  spine: ReadonlyArray<readonly [number, number, number]>
): void {
  for (let i = 0; i < spine.length - 1; i++) {
    const [x0, y0, r0] = spine[i];
    const [x1, y1, r1] = spine[i + 1];
    t.fillCapsule(x0, y0, x1, y1, (r0 + r1) * 0.5, TerrainMat.Air);
  }
  for (const [x, y, r] of spine) {
    t.fillCircle(x, y, r, TerrainMat.Air);
  }
}

/**
 * Builds an undulating natural rock ceiling attached seamlessly to the top cavern mass
 * (zero trapped air pinholes behind arches!).
 */
export function buildWavyCeiling(
  t: PixelTerrain,
  points: ReadonlyArray<readonly [number, number]>,
  thickness = 40
): void {
  if (points.length < 2) return;
  let minY = Infinity;
  for (const [, y] of points) {
    if (y < minY) minY = y;
  }
  // Solid backing rock above the highest arch peak
  const backingHeight = Math.max(0, Math.floor(minY) - 60);
  if (backingHeight > 0) {
    t.fillRect(55, 70, t.width - 110, backingHeight, TerrainMat.Dirt);
  }
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    t.fillCapsule(x0, y0, x1, y1, thickness, TerrainMat.Dirt);
    // Fill vertical solid rock directly above this segment so no pockets exist
    const segMinX = Math.min(x0, x1);
    const segMaxX = Math.max(x0, x1);
    const segTopY = Math.min(y0, y1);
    t.fillRect(segMinX, 70, Math.max(4, segMaxX - segMinX), Math.max(4, segTopY - 70), TerrainMat.Dirt);
  }
}

/**
 * Sculpts a flat walkable landing platform with a tapered organic rock underside and clean air clearance above.
 */
export function buildPerch(
  t: PixelTerrain,
  x: number,
  topY: number,
  width: number,
  depth = 86,
  clearAbove = 148
): void {
  const cx = x + width * 0.5;
  t.fillRect(x, topY, width, depth, TerrainMat.Dirt);
  // Organic rounded bottom keel
  const r = Math.min(44, Math.max(24, Math.floor(width * 0.24)));
  t.fillCircle(x + r * 0.55, topY + depth * 0.62, r * 0.85, TerrainMat.Dirt);
  t.fillCircle(x + width - r * 0.55, topY + depth * 0.62, r * 0.85, TerrainMat.Dirt);
  t.fillCapsule(
    x + width * 0.22,
    topY + depth * 0.96,
    x + width * 0.78,
    topY + depth * 0.94,
    Math.max(18, r * 0.78),
    TerrainMat.Dirt
  );
  t.fillCircle(cx, topY + depth + r * 0.45, Math.max(16, r * 0.62), TerrainMat.Dirt);
  // Clean open air straight above the flat top
  if (clearAbove > 0) {
    t.fillRect(x + 2, topY - clearAbove, Math.max(4, width - 4), clearAbove - 2, TerrainMat.Air);
  }
}

/**
 * Sculpts a floating mid-air rocky crag island with a flat top surface (ideal for checkpoints / mid-air perches).
 */
export function buildFloatingCrag(
  t: PixelTerrain,
  cx: number,
  topY: number,
  width: number,
  bodyH = 74,
  clearAbove = 135
): void {
  buildPerch(t, Math.round(cx - width * 0.5), topY, width, bodyH, clearAbove);
}

/**
 * Sculpts a compact floating grapple island (for open-void swinging) with optional indestructible steel core.
 */
export function buildGrappleIsland(
  t: PixelTerrain,
  cx: number,
  cy: number,
  radius: number,
  withSteelCore = false
): void {
  t.fillCircle(cx, cy, radius, TerrainMat.Dirt);
  t.fillCircle(cx - radius * 0.28, cy + radius * 0.55, radius * 0.46, TerrainMat.Dirt);
  t.fillCircle(cx + radius * 0.25, cy + radius * 0.5, radius * 0.42, TerrainMat.Dirt);
  if (withSteelCore) {
    const sw = Math.round(radius * 1.35);
    const sh = Math.round(radius * 0.72);
    t.fillRect(Math.round(cx - sw * 0.5), Math.round(cy - sh * 0.45), sw, sh, TerrainMat.Steel);
  }
}

/**
 * Builds a guaranteed walkable start ledge attached to the left outer wall (`x = 55`)
 * with clean overhead air clearance and reachable ceiling anchor.
 */
export function buildStartCliff(
  t: PixelTerrain,
  topY: number,
  width = 200,
  depth = 130,
  clearAbove = 155
): void {
  t.fillRect(55, topY, width, depth, TerrainMat.Dirt);
  t.fillCircle(55 + width - 6, topY + depth * 0.48, Math.min(54, depth * 0.46), TerrainMat.Dirt);
  t.fillCapsule(60, topY + depth * 0.92, 55 + width * 0.78, topY + depth * 0.86, 42, TerrainMat.Dirt);
  t.fillCircle(55 + width * 0.35, topY + depth + 36, 30, TerrainMat.Dirt);
  if (clearAbove > 0) {
    t.fillRect(62, topY - clearAbove, width - 8, clearAbove - 2, TerrainMat.Air);
  }
}

/**
 * Builds a guaranteed walkable finish cliff attached to the right outer wall (`t.width - 55`).
 */
export function buildFinishCliff(
  t: PixelTerrain,
  topY: number,
  width = 230,
  depth = 140,
  clearAbove = 165
): void {
  const x = t.width - 55 - width;
  t.fillRect(x, topY, width, depth, TerrainMat.Dirt);
  t.fillCircle(x + 8, topY + depth * 0.46, Math.min(54, depth * 0.46), TerrainMat.Dirt);
  t.fillCapsule(x + width * 0.22, topY + depth * 0.9, t.width - 62, topY + depth * 0.95, 44, TerrainMat.Dirt);
  t.fillCircle(x + width * 0.55, topY + depth + 38, 32, TerrainMat.Dirt);
  if (clearAbove > 0) {
    t.fillRect(x + 4, topY - clearAbove, width - 10, clearAbove - 2, TerrainMat.Air);
  }
}
