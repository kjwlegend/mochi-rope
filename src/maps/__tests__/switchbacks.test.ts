import { describe, expect, it } from 'vitest';
import { OFFICIAL_COURSE_RULES } from '../../../shared/courseRules';
import { COURSE_CATALOG, getLinkedCourse } from '../OfficialCourses';
import { config, controls, dt, expectGateOpens, replay } from './courseReplay';
import { SWITCHBACK_ROUTES } from '../switchbacks/routes';
import recordedRuns from './switchbackInputs.json';
import recordedSprints from './switchbackSprintInputs.json';

const inputs: Record<string, string> = recordedRuns;
const sprints: Record<string, string> = recordedSprints;

describe('Switchback courses', () => {
  const stages = COURSE_CATALOG.filter(m => m.order >= 47 && m.order <= 86);

  it('resolves valid stage links without overriding room invitations', () => {
    for (const meta of stages) expect(getLinkedCourse(`?stage=${meta.code}`)).toBe(meta);
    for (const value of ['0', '207', '999', '47.5', '4e1', '-1', '47&room=ABCD']) {
      expect(getLinkedCourse(`?stage=${value}`)).toBeUndefined();
    }
  });

  it('covers forty stages across all ten biomes', () => {
    expect(stages).toHaveLength(40);
    expect(stages.map(m => m.code)).toEqual(Object.keys(inputs));
    expect(Object.keys(sprints)).toEqual(Object.keys(inputs));
    const biomes = new Set(stages.map(m => m.biome));
    expect(biomes.size).toBe(10);
    for (const biome of biomes) expect(stages.filter(m => m.biome === biome)).toHaveLength(4);
    for (const m of stages) {
      expect(m.difficulty).toBe(m.order < 59 ? '中级' : m.order < 73 ? '高级' : '地狱');
    }
  });

  it('opens a body-width passage through each optional gate with a single blast', () => {
    const gated = SWITCHBACK_ROUTES.filter(route => route.gates?.length);
    expect(stages.filter(m => m.allowGrenades).map(m => m.id)).toEqual(gated.map(r => r.id));
    expect(gated).toHaveLength(10);
    let opened = 0;
    for (const route of gated) {
      const course = stages.find(m => m.id === route.id)!.build(true);
      for (const gate of route.gates!) {
        expectGateOpens(course, gate);
        opened++;
      }
    }
    expect(opened).toBe(21);
  });

  for (const meta of stages) {
    it(`${meta.code} · ${meta.name} clears the full route and a faster line without explosions or respawns`, () => {
      const c = meta.build(true);
      const line = c.raceLine!;
      const flags = c.checkpoints.map(cp => line.project(cp.pos));
      expect(line.flags).toEqual(flags);
      expect(line.project(c.spawn)).toBe(0);
      expect(line.project(c.finishPos)).toBeCloseTo(1);
      for (const [i, f] of flags.entries()) {
        expect(f - (flags[i - 1] ?? 0)).toBeGreaterThan(0.05);
        expect(f).toBeLessThan(0.95);
      }
      const t = c.terrain;
      const { worm, world, reached, ticks } = replay(c, inputs[meta.code]);
      expect([...reached]).toEqual(c.checkpoints.map(cp => cp.id));
      expect(world.collectedStarsCount).toBe(3);
      const rule = OFFICIAL_COURSE_RULES[c.id];
      expect(ticks * dt).toBeGreaterThanOrEqual(rule.minTimeSec);
      expect(ticks * dt).toBeLessThanOrEqual(rule.medals.gold);
      // The optional racing line must also be accepted by the server. Count
      // only the inputs before first contact with the finish, as in the game.
      const sprint = replay(c, sprints[meta.code]);
      expect(sprint.ticks).toBeLessThan(ticks);
      expect(sprint.ticks * dt).toBeGreaterThanOrEqual(rule.minTimeSec);
      expect(rule.medals.silver).toBeGreaterThan(rule.medals.gold);
      expect(rule.medals.bronze).toBeGreaterThan(rule.medals.silver);
      for (const ring of world.rings) expect(t.collideCircle(ring.x, ring.y, ring.radius).hit).toBe(false);
      for (const pad of world.pads) expect(t.isSolid(pad.x, pad.y)).toBe(false);

      // Verify the same default cast after falling into the water at any split.
      const idle = controls('X');
      for (const cp of c.checkpoints) {
        worm.respawn(cp.pos, cp.facing);
        for (let i = 0; i < 30; i++) worm.step(dt, idle, t, config);
        expect(worm.locomotion).toBe('ground');
        worm.step(dt, controls('XF', true), t, config);
        for (let i = 0; i < 45 && worm.rope.state !== 'attached'; i++) worm.step(dt, idle, t, config);
        expect(worm.rope.state, cp.label).toBe('attached');
      }
    });
  }
});
