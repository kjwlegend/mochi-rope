import { PixelTerrain, TerrainMat } from '../../engine/physics/PixelTerrain';
import type { BiomeId } from '../BiomeTheme';
import type { CourseData } from '../SandboxMap';
import type { CourseMeta } from '../OfficialCourses';
import type { SwitchbackId } from '../../../shared/switchbackRules';
import { SWITCHBACK_RULES } from '../../../shared/switchbackRules';
import { LANDMARKS, ROUTE_TEXT, type Landmark } from '../../i18n/switchbackText';
import { buildCourseLine } from './progress';

// Coordinates are in world pixels. The ordered line also defines the order of
// flags, stars, directions at respawn and the slope of each departure sign.
type Point = [x: number, y: number, radius: number, stop?: Landmark | 'star'];
type Block = [x: number, y: number, width: number, height: number];
export interface Route {
  id: SwitchbackId;
  biome: BiomeId;
  water: number;
  line: Point[];
  paths?: [number, number, number][][];
  gaps?: [left: number, right: number][];
  // A tooth sits normal to a lane. The offset is signed, positive on the
  // right-hand wall as seen by someone travelling down that segment.
  teeth?: [segment: number, percent: number, offset: number, halfWidth: number][];
  steel?: Block[];
  gates?: Block[];
  islands?: [x: number, y: number, radius: number][];
  pads?: [x: number, y: number, surface: 'floor' | 'left' | 'right', angle: number, power?: number][];
  rings?: [x: number, y: number, angle: number, impulse?: number][];
}

const radians = Math.PI / 180;

// Sweep disks down each bend, tapering between the two local radii. At our
// narrowest passage the 8 px step introduces < 0.2 px of scalloping. Scanline
// spans avoid visiting the entire bounding box of every diagonal in JS.
function cut(t: PixelTerrain, path: Point[]): void {
  const { mask, width, waterLevel } = t;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay, ar] = path[i - 1];
    const [bx, by, br] = path[i];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const f = j / steps;
      const cx = ax + (bx - ax) * f;
      const cy = ay + (by - ay) * f;
      const r = ar + (br - ar) * f;
      const bottom = Math.min(waterLevel, Math.floor(cy + r));
      for (let y = Math.max(32, Math.ceil(cy - r)); y <= bottom; y++) {
        const dx = Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
        const offset = y * width;
        mask.fill(TerrainMat.Air, offset + Math.max(38, Math.ceil(cx - dx)),
          offset + Math.min(width - 38, Math.floor(cx + dx) + 1));
      }
    }
  }
}

function buildRoute(route: Route, headless: boolean): CourseData {
  const { id, line, biome, water } = route;
  const [name, description] = ROUTE_TEXT[id]['zh-CN'];
  const [fx] = line[line.length - 1];
  const width = fx + 195;
  const t = new PixelTerrain(width, water + 96, water, headless);
  t.mask.fill(TerrainMat.Dirt, 0, width * water);
  cut(t, line);
  for (const path of route.paths ?? []) cut(t, path);
  const waterfalls: CourseData['waterfalls'] = [];
  for (const [left, right] of route.gaps ?? []) {
    // Open the lowest lane only. This keeps stacked switchbacks separated
    // and prevents slivers of rock from sealing a drop above the water.
    for (let x = left; x < right; x++) {
      let y = water - 1;
      while (y > 0 && t.isSolid(x, y)) y--;
      if (!y) continue;
      for (++y; y < water; y++) t.mask[y * width + x] = TerrainMat.Air;
    }
    const x = left + 21;
    const lip = t.raycast(x, water - 1, x, 0);
    if (lip.hit) waterfalls.push({ x, topY: lip.py, width: Math.min(36, (right - left) / 6) });
  }
  for (const [i, percent, offset, half] of route.teeth ?? []) {
    const [ax, ay, ar] = line[i];
    const [bx, by, br] = line[i + 1];
    const angle = Math.atan2(by - ay, bx - ax);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const f = percent / 100;
    const cx = ax + (bx - ax) * f, cy = ay + (by - ay) * f;
    const base = Math.sign(offset) * (ar + (br - ar) * f + 24);
    const point = (along: number, across: number) =>
      ({ x: cx + along * dx - across * dy, y: cy + along * dy + across * dx });
    t.fillPolygon([point(-half, base), point(-9, offset), point(9, offset), point(half, base)], TerrainMat.Dirt);
    const tip = point(0, offset);
    t.fillCircle(tip.x, tip.y, 12, TerrainMat.Steel);
  }
  for (const [x, y, r] of route.islands ?? []) {
    t.fillCircle(x, y, r, TerrainMat.Dirt);
    t.fillCircle(x, y, r * 0.47, TerrainMat.Steel);
  }
  for (const block of route.steel ?? []) t.fillRect(...block, TerrainMat.Steel);
  for (const block of route.gates ?? []) t.fillRect(...block, TerrainMat.Fragile);

  const arrows: CourseData['arrows'] = [];
  const lanterns: CourseData['lanterns'] = [];
  const checkpoints: CourseData['checkpoints'] = [];
  const flagIndices: number[] = [];
  const stars: NonNullable<CourseData['stars']> = [];
  function ledge(i: number, half: number, height: number) {
    const [x, y] = line[i];
    const floor = y + height;
    // Only clear the landing itself. A tall cliff here could seal a lower lane.
    t.fillRect(x - half, floor - 93, half * 2, 93, TerrainMat.Air);
    t.fillRect(x - half, floor, half * 2, 25, TerrainMat.Dirt);
    t.fillRect(x - half + 8, floor + 15, half * 2 - 16, 16, TerrainMat.Steel);
    if (i === 0 || i === line.length - 1) {
      t.fillRect(x - half + 20, floor + 31, half * 2 - 40, 120, TerrainMat.Dirt);
    }
    const [tx, ty] = line[i + 1] ?? [x + 1, y];
    const facing = tx < x ? -1 : 1;
    lanterns.push({ x: x - facing * (half - 15), y: floor });
    if (i < line.length - 1) {
      arrows.push({ x: x + facing * (half - 20), y: floor, angleDeg: Math.atan2(ty - y, tx - x) / radians });
    }
    return { pos: { x, y: floor - 12 }, facing } as const;
  }
  const start = ledge(0, 105, 62);
  const finish = ledge(line.length - 1, 103, 57);
  line.forEach(([x, y, , stop], i) => {
    if (stop === 'star') {
      stars.push({ id: stars.length + 1, x, y });
    } else if (stop) {
      const n = checkpoints.length + 1;
      const label = `CP ${n} · ${LANDMARKS[stop]['zh-CN']}`;
      checkpoints.push({ id: n, label, ...ledge(i, 80, 34), radius: 46 });
      flagIndices.push(i);
    } else if (i > 1 && i < line.length - 2 && i % 2 === 0) {
      const roof = t.raycast(x, y, x, y - 250);
      if (roof.hit && roof.py < y - 60) lanterns.push({ x, y: roof.py, hanging: true, chainLen: 28 });
    }
  });

  // In uphill chambers a default 45° cast can run parallel to the ceiling.
  // Give a fresh spawn a permanent hook, clear of the next pickup or wind ring.
  for (const { pos, facing } of [start, ...checkpoints]) {
    if (t.raycast(pos.x, pos.y, pos.x + facing * 245, pos.y - 245).hit) continue;
    for (const reach of [145, 206, 103, 235]) {
      const x = pos.x + facing * reach;
      const y = pos.y - reach - 24;
      if (stars.some(s => Math.hypot(s.x - x, s.y - y) < 60)) continue;
      if (route.rings?.some(([rx, ry]) => Math.hypot(rx - x, ry - y) < 77)) continue;
      t.fillCircle(x, y, 26, TerrainMat.Dirt);
      t.fillCircle(x, y, 19, TerrainMat.Steel);
      break;
    }
  }

  const pads = (route.pads ?? []).map(([x, y, surface, angle, power = 620]) => {
    const dx = surface === 'left' ? -1 : surface === 'right' ? 1 : 0;
    const dy = surface === 'floor' ? 1 : 0;
    const hit = t.raycast(x, y, x + dx * 400, y + dy * 400);
    if (!hit.hit) throw new Error(`${id} detached pad at ${x},${y}`);
    return { x: hit.px - dx * 5, y: hit.py - dy * 5,
      nx: Math.cos(angle * radians), ny: Math.sin(angle * radians), power, radius: 25 };
  });
  const rings = (route.rings ?? []).map(([x, y, angle, boost = 275]) => ({
    x, y, dx: Math.cos(angle * radians), dy: Math.sin(angle * radians), boost, radius: 33,
  }));
  t.bakeVisuals(biome);
  const points = line.map(([x, y]) => ({ x, y }));
  points[0] = start.pos;
  points[points.length - 1] = finish.pos;
  flagIndices.forEach((i, j) => { points[i] = checkpoints[j].pos; });
  const branches = (route.paths ?? []).map(path => path.map(([x, y]) => ({ x, y })));
  return {
    id, name: `${id.split('_')[1]} · ${name}`, description, biome,
    medals: { ...SWITCHBACK_RULES[id].medals }, allowGrenades: !!route.gates?.length,
    terrain: t, spawn: start.pos, spawnFacing: start.facing, checkpoints,
    raceLine: buildCourseLine(points, flagIndices, branches),
    finishPos: finish.pos, finishRadius: 49,
    signs: [], waterfalls, lanterns, beams: [], arrows, stars, pads, rings,
  };
}

export function courseMeta(route: Route): CourseMeta {
  const { id, biome } = route;
  const code = id.split('_')[1];
  const order = Number(code);
  const [name, description] = ROUTE_TEXT[id]['zh-CN'];
  return {
    id, order, code, name, biome, description,
    difficulty: order < 59 ? '中级' : order < 73 ? '高级' : '地狱',
    medals: { ...SWITCHBACK_RULES[id].medals }, allowGrenades: !!route.gates?.length,
    build: (headless = false) => buildRoute(route, headless),
  };
}
