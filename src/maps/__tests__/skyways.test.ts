import { describe, expect, it } from 'vitest';
import { OFFICIAL_COURSE_RULES } from '../../../shared/courseRules';
import { dist } from '../../engine/math/Vec2';
import { TerrainMat } from '../../engine/physics/PixelTerrain';
import { WormBody } from '../../engine/physics/WormBody';
import { contactPoint, moverPose, windWeight } from '../../game/SkyMechanics';
import { COURSE_I18N, CHECKPOINT_I18N } from '../../i18n/courseTranslations';
import { getLinkedCourse, getNextOfficialCourse, NEW_COURSES } from '../OfficialCourses';
import { SKY_ROUTES } from '../skyways/routes';
import { config, controls, dt, expectGateOpens, replay } from './courseReplay';
import full from './skywayInputs.json';
import fast from './skywaySprintInputs.json';

const runs: Record<string, string> = full;
const sprints: Record<string, string> = fast;

describe('Skyways', () => {
  it('extends the sequence with forty maps, all localized and linkable', () => {
    expect(NEW_COURSES).toHaveLength(40);
    expect(NEW_COURSES.map(m => m.code)).toEqual(Object.keys(runs));
    expect(Object.keys(sprints)).toEqual(Object.keys(runs));
    for (const [i, meta] of NEW_COURSES.entries()) {
      expect(meta.order).toBe(i + 87);
      expect(meta.difficulty).toBe(i < 12 ? '中级' : i < 26 ? '高级' : '地狱');
      expect(getLinkedCourse(`?stage=${meta.code}`)).toBe(meta);
      expect(getNextOfficialCourse(getLinkedCourse(`?stage=${meta.order - 1}`)!.id)).toBe(meta);
      expect(getLinkedCourse(`?stage=${meta.code}&room=TEST`)).toBeUndefined();
      expect(NEW_COURSES.filter(m => m.biome === meta.biome)).toHaveLength(4);
      const splits = SKY_ROUTES[i].line.filter(p => p[2] && p[2] !== 'star').length;
      for (const loc of ['zh-CN', 'en', 'ja', 'es'] as const) {
        const { name, desc } = COURSE_I18N[loc][meta.id];
        expect(name.trim()).not.toBe('');
        expect(desc.length).toBeGreaterThan(name.length);
        for (let n = 1; n <= splits; n++) {
          expect(CHECKPOINT_I18N[loc][`${meta.id}:${n}`]).toContain(`CP ${n} · `);
        }
      }
    }
    expect(getNextOfficialCourse(NEW_COURSES[39].id)).toBeNull();
    for (const bad of ['087', '0126', '127', '120.5', '123abc']) {
      expect(getLinkedCourse('?stage=' + bad)).toBeUndefined();
    }
  });

  it('includes reverse starts, tall climbs, open air and all four kinds of moving obstacles', () => {
    const routes = SKY_ROUTES;
    expect(routes.filter(r => r.line[1][0] < r.line[0][0]).length).toBeGreaterThan(12);
    expect(routes.filter(r => r.water > r.width).length).toBeGreaterThan(7);
    expect(routes.some(r => !r.movers?.length && !r.winds?.length)).toBe(true);
    expect(routes.filter(r => r.movers?.length).length).toBeGreaterThan(30);
    expect(new Set(routes.flatMap(r => r.movers?.map(m => m.kind) ?? [])))
      .toEqual(new Set(['bob', 'rotor', 'rail', 'orbit']));
  });

  for (const [i, meta] of NEW_COURSES.entries()) {
    it(`${meta.code} · ${meta.name} supports three stars, all splits in order, and a quicker finish`, () => {
      const c = meta.build(true);
      const t = c.terrain;
      const line = c.raceLine!;
      const sky = c.sky!;
      const rule = OFFICIAL_COURSE_RULES[c.id];
      expect(c.medals).toEqual(rule.medals);
      expect(rule.totalStars).toBe(3);
      expect(c.stars).toHaveLength(3);
      expect(c.checkpoints).toHaveLength(i < 12 ? 2 : i === 39 ? 4 : 3);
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
      for (const { pos, facing } of starts) {
        expect(sky.winds.every(w => !windWeight(pos, w))).toBe(true);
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
      expect(c.allowGrenades).toBe(Boolean(SKY_ROUTES[i].gates?.length));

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
        }
        expect(gap, m.kind).toBeGreaterThanOrEqual(0);
      }

      // In rooms explosives can be enabled even on a stage without gates.
      for (const gate of SKY_ROUTES[i].gates ?? []) expectGateOpens(c, gate);
      for (const x of [4, t.width - 4]) {
        t.carveCircle(x, c.spawn.y, 50);
        expect(t.getMat(x, c.spawn.y)).toBe(TerrainMat.Steel);
      }
    });
  }
});
