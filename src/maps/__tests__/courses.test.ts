import { describe, expect, it } from 'vitest';
import { OFFICIAL_COURSE_RULES } from '../../../shared/courseRules';
import { PHYSICS_PRESETS, cloneConfig } from '../../engine/physics/PhysicsConfig';
import { PixelTerrain } from '../../engine/physics/PixelTerrain';
import { WormBody, WormInputState } from '../../engine/physics/WormBody';
import {
  COURSE_CATALOG,
  OFFICIAL_DIFFICULTY_TIERS,
  getCoursesByDifficulty,
  getLinkedCourse,
  getNextOfficialCourse,
} from '../OfficialCourses';
import { findAutoStartAndFinish, snapToNearestAir } from '../PngMapLoader';

const EMPTY_INPUT: WormInputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  firePressed: false,
  forwardJumpPressed: false,
  highJumpPressed: false,
  backflipPressed: false,
};

/**
 * Coarse 16px-grid flood-fill verifying a 20px-diameter hero can physically navigate
 * through open air from `start` to `target` without any accidental blocked passages.
 */
function hasAirPath(
  terrain: PixelTerrain,
  start: { x: number; y: number },
  target: { x: number; y: number }
): boolean {
  const CELL = 16;
  const cols = Math.ceil(terrain.width / CELL);
  const rows = Math.ceil(terrain.waterLevel / CELL);

  const toIdx = (cx: number, cy: number) => cy * cols + cx;
  const isCellPassable = (cx: number, cy: number) => {
    if (cx < 0 || cx >= cols || cy < 0 || cy >= rows) return false;
    const wx = cx * CELL + CELL * 0.5;
    const wy = cy * CELL + CELL * 0.5;
    if (wy >= terrain.waterLevel - 10) return false;
    return !terrain.collideCircle(wx, wy, 9).hit;
  };

  const sx = Math.floor(start.x / CELL);
  const sy = Math.floor(start.y / CELL);
  const tx = Math.floor(target.x / CELL);
  const ty = Math.floor(target.y / CELL);

  const visited = new Uint8Array(cols * rows);
  const queue: number[] = [];

  // Seed around start cell (in case spawn is right near floor)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = sx + dx;
      const cy = sy + dy;
      if (isCellPassable(cx, cy)) {
        const idx = toIdx(cx, cy);
        if (!visited[idx]) {
          visited[idx] = 1;
          queue.push(idx);
        }
      }
    }
  }

  let head = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (head < queue.length) {
    const cur = queue[head++];
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    if (Math.abs(cx - tx) <= 2 && Math.abs(cy - ty) <= 2) {
      return true;
    }
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const nIdx = toIdx(nx, ny);
      if (visited[nIdx]) continue;
      if (isCellPassable(nx, ny)) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }

  return false;
}

describe('Official Courses & Sandbox Geometry Verification', () => {
  const cfg = cloneConfig(PHYSICS_PRESETS.waClassic);

  it('keeps the 206 stages in order, with one sandbox and identical server rules', () => {
    const ids = new Set<string>();
    for (const meta of COURSE_CATALOG) {
      expect(ids.has(meta.id), `duplicate course id ${meta.id}`).toBe(false);
      ids.add(meta.id);
      const rule = OFFICIAL_COURSE_RULES[meta.id];
      expect(rule, `missing server rule for ${meta.id}`).toBeDefined();
      expect(rule.medals).toEqual(meta.medals);
    }
    expect([...ids].sort()).toEqual(Object.keys(OFFICIAL_COURSE_RULES).sort());
    expect(OFFICIAL_DIFFICULTY_TIERS.map(tier => getCoursesByDifficulty(tier).length))
      .toEqual([25, 26, 49, 53, 53]);
    expect(COURSE_CATALOG.filter(m => !m.order).map(m => m.id)).toEqual(['sandbox']);
    const official = COURSE_CATALOG.filter(m => m.order);
    for (const [index, meta] of official.entries()) {
      expect(meta.order).toBe(index + 1);
      expect(meta.code).toBe(String(index + 1).padStart(2, '0'));
      expect(getNextOfficialCourse(meta.id)).toBe(official[index + 1] ?? null);
    }
  });

  it('rejects out-of-range and malformed stage links', () => {
    for (const bad of ['087', '0126', '0206', '207', '120.5', '123abc']) {
      expect(getLinkedCourse('?stage=' + bad)).toBeUndefined();
    }
  });

  for (const meta of COURSE_CATALOG) {
    it(`[${meta.code} ${meta.name}] spawns safely, hooks from START, and has open air path to all CPs & FINISH`, () => {
      const course = meta.build(true);
      const t = course.terrain;

      // 1. Spawn must settle cleanly onto solid ground without falling into water
      const worm = new WormBody(course.spawn);
      worm.facing = course.spawnFacing;
      for (let i = 0; i < 30; i++) {
        worm.step(1 / 120, EMPTY_INPUT, t, cfg);
      }
      expect(worm.locomotion).toBe('ground');
      expect(worm.isSplashed).toBe(false);

      // 2. Pressing Space right from START (default 45° aim) must attach cleanly to terrain!
      worm.step(1 / 120, { ...EMPTY_INPUT, firePressed: true }, t, cfg);
      for (let i = 0; i < 45; i++) {
        worm.step(1 / 120, EMPTY_INPUT, t, cfg);
        if (worm.rope.state === 'attached') break;
      }
      expect(worm.rope.state).toBe('attached');

      // 3. Every checkpoint & finish has safe air clearance + ground beneath + BFS open air connectivity!
      for (const cp of course.checkpoints) {
        expect(t.collideCircle(cp.pos.x, cp.pos.y, 9).hit).toBe(false);
        const groundRay = t.raycast(cp.pos.x, cp.pos.y, cp.pos.x, cp.pos.y + 40);
        expect(groundRay.hit).toBe(true);
        expect(hasAirPath(t, course.spawn, cp.pos)).toBe(true);
      }

      expect(t.collideCircle(course.finishPos.x, course.finishPos.y, 9).hit).toBe(false);
      const finGround = t.raycast(
        course.finishPos.x,
        course.finishPos.y,
        course.finishPos.x,
        course.finishPos.y + 40
      );
      expect(finGround.hit).toBe(true);
      expect(hasAirPath(t, course.spawn, course.finishPos)).toBe(true);

      // 4. Every star and wind boost ring sits cleanly in open air above water!
      expect((course.stars ?? []).length).toBe(3);
      for (const s of course.stars ?? []) {
        expect(s.x).toBeGreaterThan(55);
        expect(s.x).toBeLessThan(t.width - 55);
        expect(s.y).toBeGreaterThan(90);
        expect(s.y).toBeLessThan(t.waterLevel - 20);
        expect(t.collideCircle(s.x, s.y, 10).hit).toBe(false);
      }
      for (const r of course.rings ?? []) {
        expect(r.x).toBeGreaterThan(55);
        expect(r.x).toBeLessThan(t.width - 55);
        expect(r.y).toBeGreaterThan(90);
        expect(r.y).toBeLessThan(t.waterLevel - 20);
        expect(t.collideCircle(r.x, r.y, 14).hit).toBe(false);
      }
    });
  }
});

describe('Custom Transparent PNG Map Helpers', () => {
  it('loads RGBA alpha mask, auto-detects left/right ledges, and snaps clicked markers to air', () => {
    const w = 400;
    const h = 220;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const fillSolidRect = (x0: number, y0: number, rw: number, rh: number) => {
      for (let y = y0; y < y0 + rh; y++) {
        for (let x = x0; x < x0 + rw; x++) {
          const i = (y * w + x) * 4;
          rgba[i] = 120;
          rgba[i + 1] = 180;
          rgba[i + 2] = 90;
          rgba[i + 3] = 255;
        }
      }
    };
    // Ceiling + left ledge + right ledge
    fillSolidRect(0, 0, 400, 24);
    fillSolidRect(20, 140, 90, 40);
    fillSolidRect(290, 130, 90, 40);

    const t = new PixelTerrain(w, h, 200, true);
    const solids = t.loadFromRgba(rgba, null);
    expect(solids).toBeGreaterThan(10000);

    const auto = findAutoStartAndFinish(t);
    expect(auto.spawn.x).toBeLessThan(120);
    expect(auto.finishPos.x).toBeGreaterThan(280);
    expect(t.collideCircle(auto.spawn.x, auto.spawn.y, 10).hit).toBe(false);
    expect(t.collideCircle(auto.finishPos.x, auto.finishPos.y, 10).hit).toBe(false);

    // Clicking inside the left solid platform must snap cleanly into nearby air
    const snapped = snapToNearestAir(t, { x: 60, y: 155 });
    expect(t.collideCircle(snapped.x, snapped.y, 10).hit).toBe(false);
  });
});
