import { Vec2, clone, dot } from '../engine/math/Vec2';
import { PhysicsConfig } from '../engine/physics/PhysicsConfig';
import { PixelTerrain } from '../engine/physics/PixelTerrain';

export interface GrenadeEvents {
  onBounce?: (pos: Vec2, speed: number) => void;
  onFuseTick?: (secLeft: number) => void;
  onExplode?: (pos: Vec2, radius: number, destroyedPixels: number) => void;
  onSplash?: (pos: Vec2) => void;
}

/**
 * Classic Worms grenade (usable via G from ground, mid-air, or while swinging AFR!).
 * Bounces off pixel terrain, counts down fuse, carves craters, and applies shockwave impulse.
 */
export class Grenade {
  readonly id: string;
  readonly isRemote: boolean;
  pos: Vec2;
  vel: Vec2;
  readonly radius = 5.5;
  readonly blastRadius = 50;
  fuse: number;
  angle = 0;
  spin = 10;
  alive = true;

  constructor(
    pos: Vec2,
    vel: Vec2,
    fuseSeconds = 2.0,
    options?: { id?: string; isRemote?: boolean }
  ) {
    this.id = options?.id ?? `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    this.isRemote = Boolean(options?.isRemote);
    this.pos = clone(pos);
    this.vel = clone(vel);
    this.fuse = fuseSeconds;
    this.spin = (vel.x >= 0 ? 1 : -1) * Math.max(6, Math.min(20, Math.hypot(vel.x, vel.y) * 0.04));
  }

  step(dt: number, terrain: PixelTerrain, cfg: PhysicsConfig, events?: GrenadeEvents): void {
    if (!this.alive) return;

    const prevWhole = Math.ceil(this.fuse);
    this.fuse -= dt;
    const nextWhole = Math.ceil(Math.max(0, this.fuse));
    if (nextWhole < prevWhole && nextWhole >= 1) {
      events?.onFuseTick?.(nextWhole);
    }
    this.vel.y += cfg.gravity * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.angle += this.spin * dt;

    // Pixel collision bounce
    for (let i = 0; i < 3; i++) {
      const col = terrain.collideCircle(this.pos.x, this.pos.y, this.radius);
      if (!col.hit) break;
      this.pos.x += col.normal.x * (col.penetration + 0.3);
      this.pos.y += col.normal.y * (col.penetration + 0.3);
      const vn = dot(this.vel, col.normal);
      if (vn < 0) {
        const impact = -vn;
        const bounce = 0.56;
        this.vel.x -= (1 + bounce) * vn * col.normal.x;
        this.vel.y -= (1 + bounce) * vn * col.normal.y;
        this.vel.x *= 0.88;
        this.vel.y *= 0.88;
        this.spin = this.vel.x * 0.06;
        if (impact > 45) {
          events?.onBounce?.(clone(this.pos), impact);
        }
      }
    }

    if (this.pos.y >= terrain.waterLevel) {
      this.alive = false;
      events?.onSplash?.(clone(this.pos));
      return;
    }

    if (this.fuse <= 0) {
      this.alive = false;
      if (!this.isRemote) {
        const destroyed = terrain.carveCircle(this.pos.x, this.pos.y, this.blastRadius);
        events?.onExplode?.(clone(this.pos), this.blastRadius, destroyed);
      }
    }
  }
}
