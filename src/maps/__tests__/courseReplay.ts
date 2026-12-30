import { expect } from 'vitest';
import { dist } from '../../engine/math/Vec2';
import { PHYSICS_PRESETS } from '../../engine/physics/PhysicsConfig';
import { TerrainMat } from '../../engine/physics/PixelTerrain';
import { WormBody, type WormInputState } from '../../engine/physics/WormBody';
import { Grenade } from '../../game/Grenade';
import { InteractiveWorld } from '../../game/InteractiveWorld';
import type { CourseData } from '../SandboxMap';

export const dt = 1 / 120;
export const config = PHYSICS_PRESETS.waClassic;

// Input-only replays. Each token is a tick count followed by held controls.
// Right is the default, X neutral, L left, U/D up/down. F fires the rope,
// J/H/B trigger a forward jump, high jump or backflip on the first tick.
export function controls(keys: string, press = false): WormInputState {
  return {
    left: keys.includes('L'),
    right: !keys.includes('L') && !keys.includes('X'),
    up: keys.includes('U'),
    down: keys.includes('D'),
    firePressed: press && keys.includes('F'),
    forwardJumpPressed: press && keys.includes('J'),
    highJumpPressed: press && keys.includes('H'),
    backflipPressed: press && keys.includes('B'),
  };
}

export function replay(c: CourseData, sequence: string) {
  const world = new InteractiveWorld();
  world.load(c.stars!, c.pads!, c.rings!, c.sky);
  const worm = new WormBody(c.spawn);
  worm.facing = c.spawnFacing;
  const reached = new Set<number>();
  let ticks = 0;
  let started = false;
  for (const token of sequence.split(' ')) {
    const match = /^(\d+)([LXUDFJHB]*)$/.exec(token);
    if (!match) throw new Error(`Bad input ${token}`);
    const [, length, keys] = match;
    for (let i = 0; i < Number(length); i++) {
      const input = controls(keys, i === 0);
      started ||= input.left || input.right || input.firePressed || input.forwardJumpPressed ||
        input.highJumpPressed || input.backflipPressed;
      if (started) ticks++;
      worm.step(dt, input, c.terrain, config);
      world.step(dt, worm, config.maxSpeed, undefined, ticks / 120);
      if (worm.isSplashed) throw new Error(`Splash at tick ${ticks}`);
      for (const cp of c.checkpoints) {
        if (dist(worm.pos, cp.pos) <= cp.radius) reached.add(cp.id);
      }
      if (dist(worm.pos, c.finishPos) <= c.finishRadius) return { worm, world, reached, ticks };
    }
  }
  throw new Error(`Did not finish ${c.id} after ${ticks} ticks`);
}

export function expectGateOpens({ terrain, spawn, id }: CourseData, [x, y, w, h]: [number, number, number, number]) {
  const { radius } = new WormBody(spawn);
  const through = (d: number) => w < h ? { x: x + d, y: y + h / 2 } : { x: x + w / 2, y: y + d };
  const center = through(Math.min(w, h) / 2);
  expect(terrain.getMat(center.x, center.y)).toBe(TerrainMat.Fragile);
  const bomb = new Grenade(through(-6), { x: 0, y: 0 }, dt);
  expect(terrain.collideCircle(bomb.pos.x, bomb.pos.y, bomb.radius).hit).toBe(false);
  bomb.step(dt, terrain, config);
  for (let d = -radius; d <= Math.min(w, h) + radius; d++) {
    const p = through(d);
    expect(terrain.collideCircle(p.x, p.y, radius).hit, id).toBe(false);
  }
}
