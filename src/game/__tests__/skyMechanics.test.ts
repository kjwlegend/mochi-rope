import { describe, expect, it, vi } from 'vitest';
import { WormBody } from '../../engine/physics/WormBody';
import { bend, bob, orbit, rail, rotor, weave, wind } from '../../maps/skyways/geometry';
import { InteractiveWorld } from '../InteractiveWorld';
import { bendWeight, contactPoint, moverPose, stepSky, windWeight, type Mover, type SkyField } from '../SkyMechanics';

const dt = 1 / 120;
const field = (...movers: Mover[]): SkyField => ({ movers, winds: [], pins: [] });

describe('Skyway motion', () => {
  const mechanisms = [
    rail(350, 427, 123, -88, 3.2, 0.12, 35, 50, -33),
    bob(350, 110, 327, 41, 4.25, 0.34, 37),
    orbit(350, 427, 139, 217, -4, 0.5, 42),
    rotor(350, 427, 148, -2.72, 0.01, 24),
    weave(350, 427, 119, 201, 4.7, 0.19, 28),
    weave(350, 427, 119, 201, -3.8, 0.32, 28, true),
  ];
  for (const m of mechanisms) {
    const label = m.kind === 'weave' && m.vertical ? 'vertical weave' : m.kind;
    it(`derives the same ${label} pose and contact speed from absolute race time`, () => {
      const time = 5.317;
      const p = moverPose(m, time);
      const next = moverPose(m, time + Math.abs(m.period));
      const a = moverPose(m, time - 0.00001);
      const b = moverPose(m, time + 0.00001);
      for (const k of ['x', 'y', 'hx', 'hy', 'vx', 'vy', 'spin'] as const) expect(next[k]).toBeCloseTo(p[k], 7);
      expect((b.x + b.hx - a.x - a.hx) / 0.00002).toBeCloseTo(p.vx - p.spin * p.hy, 4);
      expect((b.y + b.hy - a.y - a.hy) / 0.00002).toBeCloseTo(p.vy + p.spin * p.hx, 4);
    });
  }

  it('passes the crossing of a figure eight twice, travelling in different directions', () => {
    const m = weave(180, 280, 110, 150, 4, 0, 23);
    const a = moverPose(m, 0), b = moverPose(m, 2);
    expect(a.x).toBeCloseTo(b.x);
    expect(a.y).toBeCloseTo(b.y);
    expect(a.vx).toBeCloseTo(-b.vx);
    expect(a.vy).toBeCloseTo(b.vy);
  });

  it('feathers both ends and rims of a curved current across the angle wrap', () => {
    for (const direction of [1, -1]) {
      const jet = bend(500, 500, 200, 64, 180 - 60 * direction, 180 + 60 * direction);
      const at = (a: number) => ({ x: 500 + 200 * Math.cos(a), y: 500 + 200 * Math.sin(a) });
      expect(bendWeight(at(jet.start), jet)).toBeCloseTo(0);
      expect(bendWeight(at(jet.start + direction * 24 / 200), jet)).toBeCloseTo(0.5);
      expect(bendWeight(at(jet.start + jet.sweep), jet)).toBeCloseTo(0);
      expect(bendWeight(at(0), jet)).toBe(0);
      for (const x of [236, 364]) expect(bendWeight({ x, y: 500 }, jet)).toBe(0);
      for (const x of [252, 348]) expect(bendWeight({ x, y: 500 }, jet)).toBe(0.5);
      expect(bendWeight(at(Math.PI), jet)).toBe(1);
    }
  });

  it('steers in the signed direction, banks inwards and respects the speed cap', () => {
    for (const direction of [-1, 1]) {
      const jet = bend(500, 500, 200, 64, -60 * direction, 60 * direction, 800);
      const w = new WormBody({ x: 700, y: 500 });
      const sky = { ...field(), bends: [jet] };
      w.vel.y = direction * 300;
      stepSky(sky, w, dt, 0, 780);
      expect(w.vel.x).toBeCloseTo(-450 * dt);
      expect(w.vel.y).toBeCloseTo(direction * 300 + (direction * 800 - 490) * dt);
      w.vel.y = direction * 897;
      stepSky(sky, w, dt, 0, 780);
      expect(Math.hypot(w.vel.x, w.vel.y)).toBeCloseTo(780 * 1.15);
      w.isSplashed = true;
      const before = { ...w.vel };
      stepSky(sky, w, dt, 0, 780);
      expect(w.vel).toEqual(before);
    }
  });

  it('bounces from the side and tip of a bar, retaining tangential velocity', () => {
    const bar = rail(200, 200, 0, 90, 4, 0, 25, 70);
    const p = moverPose(bar, 0);
    expect(contactPoint({ x: 320, y: 220 }, p)).toEqual({ x: 270, y: 200 });
    const w = new WormBody({ x: 230, y: 233 });
    w.vel.x = 74;
    w.vel.y = -84;
    stepSky(field(bar), w, dt, 0, 780);
    expect(w.pos.y).toBeCloseTo(235.1);
    expect(w.vel.x).toBe(74);
    expect(w.vel.y).toBeCloseTo(p.vy + 0.91 * (p.vy + 84));
    const end = new WormBody({ x: 304, y: 200 });
    end.vel.x = -340;
    stepSky(field(bar), end, dt, 0, 780);
    expect(end.pos.x).toBeGreaterThan(305);
    expect(end.vel.x).toBeCloseTo(309.4);
  });

  it('resolves centerline hits and caps the speed of a fast spinning tip', () => {
    const m = rotor(100, 250, 191, 2.3, 0, 24);
    const w = new WormBody({ x: 291, y: 250 });
    w.vel.y = -650;
    stepSky(field(m), w, dt, 0, 780);
    expect(w.pos.y).toBeGreaterThan(284);
    expect(w.vel.y).toBeCloseTo(780 * 1.15);
    const still = new WormBody({ x: 100, y: 250 });
    stepSky(field(rail(100, 250, 0, 0, 4, 0, 22)), still, dt, 0, 780);
    expect(still.pos.y).toBeCloseTo(217.9);
    expect(still.vel.y).toBe(0);
  });

  it('uses the room time after a suspended frame and silences sustained contact', () => {
    const m = rail(100, 300, 293, 0, 4, 0, 30);
    const g = new InteractiveWorld(), w = new WormBody({ x: 100, y: 300 });
    const onMoverHit = vi.fn();
    g.load([], [], [], field(m));
    for (const t of [41, 41 + dt, 41 + 2 * dt, 45]) {
      w.pos.x = 428;
      w.vel.x = -421;
      g.step(dt, w, 780, { onMoverHit }, t);
      expect(g.raceTime).toBe(t);
      expect(w.pos.x).toBeGreaterThan(432);
      expect(w.vel.x).toBeGreaterThan(0);
    }
    expect(onMoverHit).toHaveBeenCalledTimes(2);
    g.load([], [], []);
    expect(g.raceTime).toBe(0);
    w.pos.x = 428;
    g.step(dt, w, 780, { onMoverHit }, 45);
    expect(w.pos.x).toBe(428);
    expect(onMoverHit).toHaveBeenCalledTimes(2);
  });

  it('feathers wind at both edges and leaves a submerged racer alone', () => {
    const jet = wind(30, 40, 130, 300, 120, -1200);
    const sky = { ...field(), winds: [jet] };
    const w = new WormBody({ x: 88, y: 205 });
    expect(windWeight({ x: 30, y: 140 }, jet)).toBe(0);
    expect(windWeight({ x: 142, y: 140 }, jet)).toBe(0.5);
    stepSky(sky, w, dt, 0, 780);
    expect(w.vel).toEqual({ x: 1, y: -10 });
    w.isSplashed = true;
    stepSky(sky, w, dt, 0, 780);
    expect(w.vel).toEqual({ x: 1, y: -10 });
  });
});
