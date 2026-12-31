import type { Vec2 } from '../engine/math/Vec2';
import type { WormBody } from '../engine/physics/WormBody';

interface Mechanism extends Vec2 {
  radius: number;
  /** Signed seconds per cycle, phase in turns at the race start. */
  period: number;
  phase: number;
}

/** Solid only to the racer. The rope can shoot through the rails and bumpers. */
export type Mover = Mechanism & (
  | { kind: 'rail'; dx: number; dy: number; halfX: number; halfY: number }
  | { kind: 'bob'; length: number; swing: number }
  | { kind: 'orbit'; rx: number; ry: number }
  | { kind: 'weave'; rx: number; ry: number; vertical: boolean }
  | { kind: 'rotor'; length: number }
);

export interface Wind extends Vec2 {
  w: number;
  h: number;
  ax: number;
  ay: number;
}

/** A finite current. Positive sweep is clockwise in screen space. */
export interface WindBend extends Vec2 {
  radius: number;
  halfWidth: number;
  start: number;
  sweep: number;
  thrust: number;
}

export interface SkyField {
  pins: (Vec2 & { radius: number })[];
  movers: Mover[];
  winds: Wind[];
  bends?: WindBend[];
}

const tau = Math.PI * 2;

/** A capsule with center (x,y), half-axis (hx,hy), and center/angular velocities.
 * No accumulated phases. The same race time gives the same pose for late joiners.
 */
export function moverPose(m: Mover, seconds: number) {
  const rate = tau / m.period;
  const angle = tau * m.phase + seconds * rate;
  const sn = Math.sin(angle), cs = Math.cos(angle);
  let { x, y } = m;
  let vx = 0, vy = 0, hx = 0, hy = 0, spin = 0;
  switch (m.kind) {
    case 'rail':
      x += m.dx * sn;
      y += m.dy * sn;
      vx = m.dx * rate * cs;
      vy = m.dy * rate * cs;
      hx = m.halfX;
      hy = m.halfY;
      break;
    case 'bob': {
      const arc = m.swing * sn;
      const speed = m.length * m.swing * rate * cs;
      x += m.length * Math.sin(arc);
      y += m.length * Math.cos(arc);
      vx = speed * Math.cos(arc);
      vy = -speed * Math.sin(arc);
      break;
    }
    case 'orbit':
      x += m.rx * cs;
      y += m.ry * sn;
      vx = -m.rx * rate * sn;
      vy = m.ry * rate * cs;
      break;
    case 'weave': {
      // Cross the centre twice per lap, with a different velocity each time.
      const sx = m.vertical ? 2 : 1, sy = m.vertical ? 1 : 2;
      x += m.rx * Math.sin(angle * sx);
      y += m.ry * Math.sin(angle * sy);
      vx = m.rx * rate * sx * Math.cos(angle * sx);
      vy = m.ry * rate * sy * Math.cos(angle * sy);
      break;
    }
    case 'rotor':
      hx = m.length * cs;
      hy = m.length * sn;
      spin = rate;
      break;
  }
  return { x, y, vx, vy, hx, hy, spin, radius: m.radius };
}

export type MoverPose = ReturnType<typeof moverPose>;

export function contactPoint(p: Vec2, pose: MoverPose) {
  const { x, y, hx, hy } = pose;
  const l2 = hx * hx + hy * hy;
  const t = l2 ? Math.max(-1, Math.min(1, ((p.x - x) * hx + (p.y - y) * hy) / l2)) : 0;
  return { x: x + hx * t, y: y + hy * t };
}

export function windWeight(p: Vec2, w: Wind): number {
  const edge = Math.min(p.x - w.x, w.x + w.w - p.x, p.y - w.y, w.y + w.h - p.y);
  return Math.min(1, Math.max(0, edge / 36));
}

export function bendWeight(p: Vec2, b: WindBend): number {
  const dx = p.x - b.x, dy = p.y - b.y;
  const depth = b.halfWidth - Math.abs(Math.hypot(dx, dy) - b.radius);
  if (depth <= 0) return 0;
  const angle = (Math.atan2(dy, dx) - b.start) * Math.sign(b.sweep);
  const along = ((angle % tau) + tau) % tau;
  const edge = Math.min(along, Math.abs(b.sweep) - along) * b.radius;
  return Math.max(0, Math.min(1, depth / 32, edge / 48));
}

type Impact = (pos: Vec2, normal: Vec2, speed: number) => void;

/** Applied after the static pixel step. Designers leave a whole body of air
 * around the swept volume so a hit can always eject the racer without crushing.
 */
export function stepSky(field: SkyField, worm: WormBody, dt: number, seconds: number,
  maxSpeed: number, onImpact?: Impact): void {
  if (worm.isSplashed) return;
  const { pos, vel, radius } = worm;
  // Open sky has no hookable ceiling. Confine a high launch to the camera bounds.
  if (pos.y < radius) {
    pos.y = radius;
    if (vel.y < 0) vel.y *= -0.55;
  }
  let changed = false;
  for (const wind of field.winds) {
    const weight = windWeight(pos, wind);
    if (!weight) continue;
    vel.x += wind.ax * weight * dt;
    vel.y += wind.ay * weight * dt;
    changed = true;
  }

  for (const b of field.bends ?? []) {
    const weight = bendWeight(pos, b);
    if (!weight) continue;
    const dx = pos.x - b.x, dy = pos.y - b.y;
    const r = Math.hypot(dx, dy);
    if (!r) continue;
    const nx = dx / r, ny = dy / r;
    const along = ny * vel.x - nx * vel.y;
    // A banked turn supplies centripetal force and partial lift. Players can
    // still pull across the inside or swing out of the current at any time.
    const bank = Math.min(2150, along * along / r) + (r - b.radius) * 4;
    const thrust = b.thrust * Math.sign(b.sweep);
    vel.x += (-ny * thrust - nx * bank) * weight * dt;
    vel.y += (nx * thrust - ny * bank - 490) * weight * dt;
    changed = true;
  }
  for (const m of field.movers) {
    const pose = moverPose(m, seconds);
    const reach = radius + m.radius;
    if (Math.abs(pos.x - pose.x) > Math.abs(pose.hx) + reach ||
        Math.abs(pos.y - pose.y) > Math.abs(pose.hy) + reach) continue;
    const p = contactPoint(pos, pose);
    const dx = pos.x - p.x, dy = pos.y - p.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= reach) continue;

    // The outer tip of a rotating sweep travels faster than its hub.
    const rx = vel.x - (pose.vx - pose.spin * (p.y - pose.y));
    const ry = vel.y - (pose.vy + pose.spin * (p.x - pose.x));
    let nx = dx, ny = dy;
    if (distance < 1e-7) {
      // Exact centerline contact is possible after a suspended tab resumes.
      nx = -pose.hy;
      ny = pose.hx;
      if (nx === 0 && ny === 0) {
        nx = -rx;
        ny = -ry;
        if (nx === 0 && ny === 0) ny = -1;
      }
      if (nx * rx + ny * ry > 0) { nx = -nx; ny = -ny; }
    }
    const scale = 1 / Math.hypot(nx, ny);
    nx *= scale;
    ny *= scale;
    pos.x = p.x + nx * (reach + 0.1);
    pos.y = p.y + ny * (reach + 0.1);
    const approach = -(nx * rx + ny * ry);
    if (approach <= 0) continue;
    const impulse = approach + Math.max(125, 0.91 * approach);
    vel.x += impulse * nx;
    vel.y += impulse * ny;
    changed = true;
    if (approach > 75) {
      onImpact?.({ x: p.x + m.radius * nx, y: p.y + m.radius * ny }, { x: nx, y: ny }, approach);
    }
  }
  if (changed) {
    const speed = Math.hypot(vel.x, vel.y);
    const limit = maxSpeed * 1.15;
    if (speed > limit) {
      vel.x *= limit / speed;
      vel.y *= limit / speed;
    }
  }
}
