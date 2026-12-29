import { dist, type Vec2 } from '../../engine/math/Vec2';

interface Sample extends Vec2 {
  fraction: number;
}

export interface CourseLine {
  flags: number[];
  project(pos: Vec2, previous?: number): number;
}

// Distance along the main path places the rail markers. Both ends of a
// shortcut share the main path's fractions, even if the shortcut is shorter.
export function buildCourseLine(points: Vec2[], flags: number[], branches: Vec2[][]): CourseLine {
  function measure(path: Vec2[], start: number, end: number): Sample[] {
    let length = 0;
    const distances = path.map((p, i) => {
      if (i > 0) length += dist(path[i - 1], p);
      return length;
    });
    return path.map(({ x, y }, i) => ({
      x, y, fraction: start + (end - start) * distances[i] / length,
    }));
  }
  const main = measure(points, 0, 1);
  const paths = [main];
  function project(pos: Vec2, previous?: number): number {
    let best = Infinity, result = 0;
    for (const path of paths) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const px = pos.x - a.x, py = pos.y - a.y;
        const projection = (px * dx + py * dy) / (dx * dx + dy * dy);
        const t = Math.min(1, Math.max(0, projection));
        const fraction = a.fraction + t * (b.fraction - a.fraction);
        // At a crossing the two projections may be equally close. Prefer the
        // previous lane there, without preventing a real reversal or shortcut.
        const bias = previous === undefined ? 0
          : Math.min(170, Math.max(0, Math.abs(fraction - previous) - 0.015) * 1800);
        const cost = (px - dx * t) ** 2 + (py - dy * t) ** 2 + bias ** 2;
        if (cost < best) {
          best = cost;
          result = fraction;
        }
      }
    }
    return result;
  }
  const detours = branches.map(b => measure(b, project(b[0]), project(b[b.length - 1])));
  paths.push(...detours);
  return { flags: flags.map(i => main[i].fraction), project };
}
