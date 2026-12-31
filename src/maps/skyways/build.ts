import { SKY_RULES } from '../../../shared/skyRules';
import { PixelTerrain, TerrainMat } from '../../engine/physics/PixelTerrain';
import type { SkyField } from '../../game/SkyMechanics';
import { SKY_TEXT } from '../../i18n/skyText';
import { LANDMARKS } from '../../i18n/switchbackText';
import type { CourseMeta, OfficialDifficultyTier } from '../OfficialCourses';
import type { CourseData } from '../SandboxMap';
import { buildCourseLine } from '../switchbacks/progress';
import { shelf, type SkyRoute } from './geometry';

const rad = Math.PI / 180;
const codeOf = (r: SkyRoute) => r.id.split('_')[1];

function buildSkyway(r: SkyRoute, sky: SkyField, height: number, headless: boolean): CourseData {
  const { id, biome, width, water, line } = r;
  const terrain = new PixelTerrain(width, height, water, headless);
  // Start with empty sky. Only the two side walls and the drawn islands hold a rope.
  terrain.fillRect(0, 0, 22, water, TerrainMat.Dirt);
  terrain.fillRect(width - 22, 0, 22, water, TerrainMat.Dirt);
  for (const draw of r.rock) draw(terrain);
  for (const gate of r.gates ?? []) terrain.fillRect(...gate, TerrainMat.Fragile);
  // Rooms may enable grenades on any course. Keep a thin outer boundary
  // behind the breakable rock so a blast cannot open a path off the map.
  terrain.fillRect(0, 0, 8, water, TerrainMat.Steel);
  terrain.fillRect(width - 8, 0, 8, water, TerrainMat.Steel);

  const stars: NonNullable<CourseData['stars']> = [];
  const checkpoints: CourseData['checkpoints'] = [];
  const arrows: CourseData['arrows'] = [];
  const lanterns: CourseData['lanterns'] = [];
  const flags: number[] = [];
  function landing(i: number, half: number) {
    const [x, y] = line[i];
    const [nextX, nextY] = line[i + 1] ?? [x + 1, y];
    const facing = nextX < x ? -1 : 1;
    const floor = y + 12;
    terrain.fillRect(x - half, floor - 98, 2 * half, 98, TerrainMat.Air);
    shelf(x, floor, half, half * 0.65)(terrain);
    terrain.fillRect(x - half + 10, floor + 12, 2 * half - 20, 9, TerrainMat.Steel);
    lanterns.push({ x: x - facing * (half - 13), y: floor });
    if (i < line.length - 1) {
      arrows.push({ x: x + facing * (half - 18), y: floor, angleDeg: Math.atan2(nextY - y, nextX - x) / rad });
    }
    return { pos: { x, y }, facing } as const;
  }
  const start = landing(0, 100);
  const finish = landing(line.length - 1, 92);
  line.forEach(([x, y, marker], i) => {
    if (!marker) return;
    if (marker === 'star') {
      stars.push({ id: stars.length + 1, x, y });
    } else {
      const n = checkpoints.length + 1;
      checkpoints.push({ id: n, label: `CP ${n} · ${LANDMARKS[marker]['zh-CN']}`,
        ...landing(i, 71), radius: 46 });
      flags.push(i);
    }
  });

  for (const p of sky.pins) terrain.fillCircle(p.x, p.y, p.radius, TerrainMat.Steel);
  const pads = (r.pads ?? []).map(([x, y, face, a, power = 660]) => {
    const dx = face === 'left' ? -1 : face === 'right' ? 1 : 0;
    const dy = face === 'floor' ? 1 : 0;
    const hit = terrain.raycast(x, y, x + dx * 240, y + dy * 240);
    if (!hit.hit) throw new Error(`${id}: no surface at ${x}, ${y}`);
    return { x: hit.px - 5 * dx, y: hit.py - 5 * dy, nx: Math.cos(a * rad),
      ny: Math.sin(a * rad), power, radius: 25 };
  });
  const rings = (r.rings ?? []).map(([x, y, a, boost = 280]) => ({
    x, y, dx: Math.cos(a * rad), dy: Math.sin(a * rad), boost, radius: 33,
  }));
  const [title, description] = SKY_TEXT[id]['zh-CN'];
  terrain.bakeVisuals(biome);
  return {
    id, biome, name: `${codeOf(r)} · ${title}`, description, terrain, spawn: start.pos,
    spawnFacing: start.facing, finishPos: finish.pos, finishRadius: 49, checkpoints,
    medals: { ...SKY_RULES[id].medals }, allowGrenades: !!r.gates?.length,
    sky, raceLine: buildCourseLine(line.map(([x, y]) => ({ x, y })), flags, []),
    stars, rings, pads, arrows, lanterns, waterfalls: [], beams: [], signs: [],
  };
}

export function skyMeta(route: SkyRoute, difficulty: OfficialDifficultyTier): CourseMeta {
  const { id, biome } = route;
  const code = codeOf(route), order = Number(code);
  const [name, description] = SKY_TEXT[id]['zh-CN'];
  const height = route.water + 96;
  const field = {
    pins: route.pins.map(([x, y, radius = 33]) => ({ x, y, radius })),
    movers: route.movers ?? [],
    winds: route.winds ?? [],
    bends: route.bends,
  };
  return {
    id, code, order, name, description, biome,
    difficulty,
    medals: { ...SKY_RULES[id].medals }, allowGrenades: !!route.gates?.length,
    skyPreview: { field, width: route.width, height },
    build: (headless = false) => buildSkyway(route, field, height, headless),
  };
}
