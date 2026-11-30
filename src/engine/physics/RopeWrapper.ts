import { Vec2, cross, dist, normalize, sub } from '../math/Vec2';
import { PixelTerrain } from './PixelTerrain';

export interface RopeAnchor {
  pos: Vec2;
  /**
   * Bend winding direction at this anchor in screen coordinates (+Y down):
   *  0 = root hook anchor
   * +1 = clockwise bend
   * -1 = counter-clockwise bend
   */
  winding: -1 | 0 | 1;
}

const MIN_ANCHOR_SPACING = 4.5;
const MAX_WRAPS_PER_STEP = 5;
const MAX_ANCHORS = 48;

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Checks whether there is at least one solid pixel near a point (used to detect
 * if terrain under a hook or bend point was destroyed by an explosion).
 */
export function hasSolidSupport(terrain: PixelTerrain, pos: Vec2, radius = 4): boolean {
  const x0 = Math.floor(pos.x - radius);
  const x1 = Math.ceil(pos.x + radius);
  const y0 = Math.floor(pos.y - radius);
  const y1 = Math.ceil(pos.y + radius);
  const r2 = radius * radius;
  for (let py = y0; py <= y1; py++) {
    const dy = py + 0.5 - pos.y;
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - pos.x;
      if (dx * dx + dy * dy <= r2 && terrain.isSolid(px, py)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Updates rope bend anchors (wrapping & unwrapping) against 2D pixel terrain.
 * Returns true if the root anchor is still supported, false if root terrain was destroyed.
 */
export function updateRopeWrapping(
  terrain: PixelTerrain,
  anchors: RopeAnchor[],
  prevWormPos: Vec2,
  wormPos: Vec2
): boolean {
  if (anchors.length === 0) return false;

  // 1. Validate root anchor still has terrain support (for destructible terrain)
  if (!hasSolidSupport(terrain, anchors[0].pos, 4.5)) {
    return false;
  }

  // Remove any intermediate wrap points whose corner terrain was blown away
  for (let i = anchors.length - 1; i >= 1; i--) {
    if (!hasSolidSupport(terrain, anchors[i].pos, 4.5)) {
      anchors.splice(i, 1);
    }
  }

  // 2. Unwrap any tail bend points where the worm has swung back across the tangent line
  let unwrapGuard = 0;
  while (anchors.length >= 2 && unwrapGuard++ < 16) {
    const prevAnchor = anchors[anchors.length - 2].pos;
    const currAnchor = anchors[anchors.length - 1];
    if (currAnchor.winding === 0) break;

    const u = sub(currAnchor.pos, prevAnchor);
    const v = sub(wormPos, currAnchor.pos);
    const uLen = Math.hypot(u.x, u.y);
    const vLen = Math.hypot(v.x, v.y);
    if (uLen < 1e-4 || vLen < 2.5) break;

    // Normalized sine of bend angle: positive when still bent in currAnchor.winding
    const sinBend = (cross(u, v) / (uLen * vLen)) * currAnchor.winding;
    if (sinBend <= -0.003) {
      anchors.pop();
    } else {
      break;
    }
  }

  // 3. Wrap new bend corners if the active segment (lastAnchor -> wormPos) intersects terrain
  for (let iter = 0; iter < MAX_WRAPS_PER_STEP; iter++) {
    if (anchors.length >= MAX_ANCHORS) break;

    const A = anchors[anchors.length - 1].pos;
    const segLen = dist(A, wormPos);
    if (segLen < MIN_ANCHOR_SPACING + 2) break;

    const hit = terrain.raycast(A.x, A.y, wormPos.x, wormPos.y, 2.5, 2.0);
    if (!hit.hit) break;

    const corner = findWrapCorner(terrain, A, prevWormPos, wormPos, hit);
    if (!corner) break;

    // Avoid duplicate / degenerate wrap point
    if (dist(A, corner.pos) < MIN_ANCHOR_SPACING) break;
    if (dist(wormPos, corner.pos) < 2.0) break;

    // Sanity check: the bend from A -> corner -> wormPos must match corner.winding
    const bendCross = cross(sub(corner.pos, A), sub(wormPos, corner.pos));
    if (bendCross * corner.winding <= 0) break;

    anchors.push(corner);
  }

  return true;
}

/**
 * Finds the convex-hull corner pixel inside the swept angular wedge (A, prevWormPos, wormPos)
 * that first catches the rope segment as it swings into solid terrain.
 */
function findWrapCorner(
  terrain: PixelTerrain,
  A: Vec2,
  prevWormPos: Vec2,
  wormPos: Vec2,
  rayHit: { x: number; y: number }
): RopeAnchor | null {
  const dPrev = sub(prevWormPos, A);
  const dCurr = sub(wormPos, A);
  const sc = cross(dPrev, dCurr);

  let sweepSign: -1 | 1;
  if (Math.abs(sc) > 1e-3) {
    sweepSign = sc > 0 ? 1 : -1;
  } else {
    // Fallback when moving nearly radially: infer side from local terrain normal at ray hit
    const n = terrain.computeSurfaceNormal(rayHit.x, rayHit.y, 5);
    const sideCross = cross(dCurr, n);
    sweepSign = sideCross < 0 ? 1 : -1;
  }

  const angCurr = Math.atan2(dCurr.y, dCurr.x);
  const rawPrevAng = Math.atan2(dPrev.y, dPrev.x);
  let deltaAng = wrapAngle(angCurr - rawPrevAng) * sweepSign;

  // Ensure a healthy search window even on tiny radial steps
  if (deltaAng < 0.025) {
    deltaAng = 0.08;
  } else if (deltaAng > 0.7) {
    deltaAng = 0.7;
  }
  const angStart = angCurr - deltaAng * sweepSign;
  const maxR = dist(A, wormPos) - 2.0;

  // Scan the swept wedge (angStart -> angCurr) from r = 3.5..maxR to find the
  // solid pixel with the MINIMUM angle from angStart (breaking near-ties by MAX radius).
  let bestAng = Infinity;
  let bestR2 = -1;
  let bestPx = -1;
  let bestPy = -1;

  // Slightly extend scan backward by 0.03 rad in case prevWormPos grazed the corner
  const startOffset = -0.03;
  const totalSweep = deltaAng - startOffset;

  for (let r = 3.5; r <= maxR; r += 1.0) {
    const arcLen = Math.max(1, Math.ceil(r * totalSweep * 1.25));
    const stepAng = (totalSweep / arcLen) * sweepSign;
    let theta = angStart + startOffset * sweepSign;

    for (let k = 0; k <= arcLen; k++, theta += stepAng) {
      const sx = A.x + Math.cos(theta) * r;
      const sy = A.y + Math.sin(theta) * r;
      const px = Math.floor(sx);
      const py = Math.floor(sy);

      if (!terrain.isSolid(px, py)) continue;

      const vx = px + 0.5 - A.x;
      const vy = py + 0.5 - A.y;
      const r2 = vx * vx + vy * vy;
      if (r2 < MIN_ANCHOR_SPACING * MIN_ANCHOR_SPACING || r2 > maxR * maxR) continue;

      const pixAng = wrapAngle(Math.atan2(vy, vx) - angStart) * sweepSign;

      // Strictly smaller angle wins; near-tie favors farther corner (outer vertex of flat edge)
      if (pixAng < bestAng - 0.004 || (Math.abs(pixAng - bestAng) <= 0.004 && r2 > bestR2)) {
        bestAng = pixAng;
        bestR2 = r2;
        bestPx = px;
        bestPy = py;
      }

      // Along a fixed radius r, pixels further along the sweep only have larger angle
      break;
    }
  }

  if (bestPx < 0) {
    return null;
  }

  // Offset the corner outward into air so the anchor rests cleanly on the corner vertex
  const cornerCenter = { x: bestPx + 0.5, y: bestPy + 0.5 };
  const dirC = normalize(sub(cornerCenter, A));
  // Perpendicular toward open/air side (opposite to sweepSign)
  const outPerp = { x: dirC.y * sweepSign, y: -dirC.x * sweepSign };
  const surfNorm = terrain.computeSurfaceNormal(cornerCenter.x, cornerCenter.y, 4);
  const pushDir = normalize({
    x: outPerp.x * 0.6 + surfNorm.x * 0.4,
    y: outPerp.y * 0.6 + surfNorm.y * 0.4,
  });

  let finalPos = {
    x: cornerCenter.x + pushDir.x * 1.5,
    y: cornerCenter.y + pushDir.y * 1.5,
  };

  // Step slightly further if still sitting on a solid pixel
  for (let tries = 0; tries < 6 && terrain.isSolid(finalPos.x, finalPos.y); tries++) {
    finalPos = {
      x: finalPos.x + pushDir.x * 0.6,
      y: finalPos.y + pushDir.y * 0.6,
    };
  }

  // Fallback along pure outPerp if blended normal pointed into a tight crevice
  if (terrain.isSolid(finalPos.x, finalPos.y)) {
    finalPos = {
      x: cornerCenter.x + outPerp.x * 2.0,
      y: cornerCenter.y + outPerp.y * 2.0,
    };
  }

  return {
    pos: finalPos,
    winding: sweepSign,
  };
}

/**
 * Computes total wrapped length across all fixed segments P[0]->P[1]->...->P[k].
 */
export function computeWrappedLength(anchors: RopeAnchor[]): number {
  let sum = 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    sum += dist(anchors[i].pos, anchors[i + 1].pos);
  }
  return sum;
}
