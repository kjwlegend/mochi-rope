import { describe, expect, it } from 'vitest';
import { OFFICIAL_COURSE_RULES } from '../../../shared/courseRules';
import { dist } from '../../engine/math/Vec2';
import { TerrainMat } from '../../engine/physics/PixelTerrain';
import { WormBody } from '../../engine/physics/WormBody';
import { bendWeight, contactPoint, moverPose, windWeight } from '../../game/SkyMechanics';
import { COURSE_I18N, CHECKPOINT_I18N } from '../../i18n/courseTranslations';
import {
  getLinkedCourse, getNextOfficialCourse, NEW_COURSES, OFFICIAL_DIFFICULTY_TIERS, SKY_COURSES,
} from '../OfficialCourses';
import { EXPEDITION_ROUTES, SKY_ROUTES } from '../skyways/routes';
import { config, controls, dt, expectGateOpens, replay } from './courseReplay';
import original from './skywayInputs.json';
import originalFast from './skywaySprintInputs.json';
import expedition from './expeditionInputs.json';
import expeditionFast from './expeditionSprintInputs.json';
import beginner from './expeditionBeginnerInputs.json';

describe('Skyway variety', () => {
  it('includes reverse starts, tall climbs, open air and all four kinds of moving obstacles', () => {
    const routes = SKY_ROUTES;
    expect(routes.filter(r => r.line[1][0] < r.line[0][0]).length).toBeGreaterThan(12);
    expect(routes.filter(r => r.water > r.width).length).toBeGreaterThan(7);
    expect(routes.some(r => !r.movers?.length && !r.winds?.length)).toBe(true);
    expect(routes.filter(r => r.movers?.length).length).toBeGreaterThan(30);
    expect(new Set(routes.flatMap(r => r.movers?.map(m => m.kind) ?? [])))
      .toEqual(new Set(['bob', 'rotor', 'rail', 'orbit']));
  });

  it('introduces the new trajectories without replacing earlier track types', () => {
    const movers = EXPEDITION_ROUTES.flatMap(r => r.movers ?? []);
    expect(new Set(movers.map(m => m.kind))).toEqual(new Set(['bob', 'rotor', 'rail', 'orbit', 'weave']));
    expect(new Set(movers.flatMap(m => m.kind === 'weave' ? [m.vertical] : []))).toEqual(new Set([true, false]));
    const turns = EXPEDITION_ROUTES.flatMap(r => r.bends ?? []);
    expect(new Set(turns.map(b => Math.sign(b.sweep)))).toEqual(new Set([-1, 1]));
    for (const bend of turns) {
      expect(bend.radius).toBeGreaterThan(bend.halfWidth);
      expect(Math.abs(bend.sweep)).toBeLessThan(2 * Math.PI);
    }
  });

  it('offers a dry floor and forgiving controls on all sixteen introductory tracks', () => {
    expect(Object.keys(beginner)).toEqual(NEW_COURSES.slice(0, 16).map(m => m.code));
    for (const [code, [basic, assisted]] of Object.entries(beginner)) {
      const c = getLinkedCourse('?stage=' + code)!.build(true);
      const t = c.terrain;
      for (let x = 0; x < t.width; x++) {
        if (!t.isSolid(x, t.waterLevel - 1)) throw new Error('Gap in stage ' + code + ' at ' + x);
      }
      // Just steer and fire, with no jumps, rope-length control, or aiming.
      expect(basic).toMatch(/^14X [0-9 LF]+$/);
      replay(c, basic);
      // With jumps and reeling, one input decision per 350ms suffices.
      expect(assisted).toMatch(/^14X [0-9 LFJU]+$/);
      let elapsed = 0, held = '';
      for (const token of assisted.split(' ').slice(1)) {
        const keys = token.replace(/^\d+/, '');
        if (keys !== held) expect(elapsed % 42).toBe(0);
        held = keys.replace(/[FJ]/g, '');
        elapsed += parseInt(token, 10);
      }
      expect(replay(c, assisted).ticks * dt).toBeLessThan(8);
    }
  });
});

const packs = [
  {
    name: 'Skyways', start: 87, count: 40, courses: SKY_COURSES, routes: SKY_ROUTES,
    full: original, fast: originalFast,
    tiers: [...Array(12).fill('中级'), ...Array(14).fill('高级'), ...Array(14).fill('地狱')],
    checkpointCount: [...Array(12).fill(2), ...Array(27).fill(3), 4],
  },
  {
    name: 'Expedition', start: 127, count: 80, courses: NEW_COURSES, routes: EXPEDITION_ROUTES,
    full: expedition, fast: expeditionFast,
    tiers: OFFICIAL_DIFFICULTY_TIERS.flatMap(tier => Array(16).fill(tier)),
    checkpointCount: [
      ...Array(16).fill(1), ...Array(32).fill(2), ...Array(16).fill(3), ...Array(15).fill(4), 5,
    ],
  },
];

describe.each(packs)('$name', ({ start, count, courses, routes, full, fast, tiers, checkpointCount }) => {
  const runs: Record<string, string> = full;
  const sprints: Record<string, string> = fast;

  it('keeps every course in order, localized and linkable', () => {
    expect(courses).toHaveLength(count);
    expect(courses.map(m => m.code)).toEqual(Object.keys(runs));
    expect(Object.keys(sprints)).toEqual(Object.keys(runs));
    for (const [i, meta] of courses.entries()) {
      expect(meta.order).toBe(start + i);
      expect(meta.difficulty).toBe(tiers[i]);
      expect(routes[i].id).toBe(meta.id);
      expect(getLinkedCourse(`?stage=${meta.code}`)).toBe(meta);
      expect(getNextOfficialCourse(getLinkedCourse(`?stage=${meta.order - 1}`)!.id)).toBe(meta);
      expect(getLinkedCourse(`?stage=${meta.code}&room=TEST`)).toBeUndefined();
      expect(courses.filter(m => m.biome === meta.biome)).toHaveLength(count / 10);
      const splits = routes[i].line.filter(p => p[2] && p[2] !== 'star').length;
      for (const loc of ['zh-CN', 'en', 'ja', 'es'] as const) {
        const { name, desc } = COURSE_I18N[loc][meta.id];
        expect(name.trim()).not.toBe('');
        expect(desc.length).toBeGreaterThan(name.length);
        for (let n = 1; n <= splits; n++) {
          expect(CHECKPOINT_I18N[loc][`${meta.id}:${n}`]).toContain(`CP ${n} · `);
        }
      }
    }
  });

  for (const [i, meta] of courses.entries()) {
    it(`${meta.code} · ${meta.name} supports three stars, all splits in order, and a quicker finish`, () => {
      const c = meta.build(true);
      const t = c.terrain;
      const line = c.raceLine!;
      const sky = c.sky!;
      const rule = OFFICIAL_COURSE_RULES[c.id];
      expect(c.medals).toEqual(rule.medals);
      expect(rule.totalStars).toBe(3);
      expect(c.stars).toHaveLength(3);
      expect(c.checkpoints).toHaveLength(checkpointCount[i]);
      expect(line.project(c.spawn)).toBe(0);
      expect(line.project(c.finishPos)).toBeCloseTo(1);
      c.checkpoints.forEach((cp, j) => expect(line.project(cp.pos)).toBeCloseTo(line.flags[j], 8));
      const all = replay(c, runs[meta.code]);
      const sprint = replay(c, sprints[meta.code]);
      expect([...all.reached]).toEqual(c.checkpoints.map(cp => cp.id));
      expect(all.world.collectedStarsCount).toBe(3);
      expect(sprint.ticks).toBeLessThan(all.ticks);
      expect(sprint.ticks * dt).toBeGreaterThanOrEqual(rule.minTimeSec);
      expect(all.ticks * dt).toBeLessThanOrEqual(rule.medals.gold);
      expect(rule.medals.silver).toBeGreaterThan(rule.medals.gold);
      expect(rule.medals.bronze).toBeGreaterThan(rule.medals.silver);

      const starts = [{ pos: c.spawn, facing: c.spawnFacing }, ...c.checkpoints];
      const worm = new WormBody(c.spawn);
      for (const pos of [...starts.map(p => p.pos), c.finishPos]) {
        expect(sky.winds.every(w => !windWeight(pos, w))).toBe(true);
        expect(sky.bends?.some(b => bendWeight(pos, b) > 0)).toBeFalsy();
      }
      for (const { pos, facing } of starts) {
        worm.respawn(pos, facing);
        for (let k = 0; k < 30; k++) worm.step(dt, controls('X'), t, config);
        expect(worm.locomotion).toBe('ground');
        worm.step(dt, controls('XF', true), t, config);
        for (let k = 0; k < 45 && worm.rope.state !== 'attached'; k++) worm.step(dt, controls('X'), t, config);
        expect(worm.rope.state).toBe('attached');
      }
      for (const pin of sky.pins) expect(t.getMat(pin.x, pin.y)).toBe(TerrainMat.Steel);
      for (const ring of all.world.rings) expect(t.collideCircle(ring.x, ring.y, ring.radius).hit).toBe(false);
      for (const pad of all.world.pads) expect(t.isSolid(pad.x, pad.y)).toBe(false);
      expect(c.allowGrenades).toBe(Boolean(routes[i].gates?.length));

      // Sample an entire cycle, not just the pose at the starting gun.
      const targets = [
        ...[...starts.map(p => p.pos), c.finishPos].map(p => ({ p, margin: 48 })),
        ...c.stars!.map(p => ({ p, margin: 33 })),
        ...all.world.rings.map(p => ({ p, margin: p.radius })),
        ...all.world.pads.map(p => ({ p, margin: p.radius })),
      ];
      for (const m of sky.movers) {
        let gap = Infinity;
        for (let k = 0; k < 256; k++) {
          const pose = moverPose(m, k * Math.abs(m.period) / 256);
          const h = Math.abs(pose.hy) + pose.radius;
          gap = Math.min(gap, pose.y - h - 20, t.waterLevel - pose.y - h - 20);
          for (const { p, margin } of targets) {
            gap = Math.min(gap, dist(p, contactPoint(p, pose)) - pose.radius - margin);
          }
          // Leave room for a body between the moving bar and the rock,
          // including along the shaft of long bars and at both tips.
          if (k % 8 === 0) {
            const steps = Math.ceil(Math.hypot(pose.hx, pose.hy) / 15);
            for (let j = -steps; j <= steps; j += 2) {
              const offset = steps ? j / steps : 0;
              const x = pose.x + pose.hx * offset, y = pose.y + pose.hy * offset;
              if (t.collideCircle(x, y, pose.radius + 2 * worm.radius).hit) {
                throw new Error(`${c.id} · ${m.kind} too close to terrain at ${k}/256`);
              }
            }
          }
        }
        expect(gap, m.kind).toBeGreaterThanOrEqual(0);
      }

      // In rooms explosives can be enabled even on a stage without gates.
      for (const gate of routes[i].gates ?? []) expectGateOpens(c, gate);
      for (const x of [4, t.width - 4]) {
        t.carveCircle(x, c.spawn.y, 50);
        expect(t.getMat(x, c.spawn.y)).toBe(TerrainMat.Steel);
      }
    });
  }
});
