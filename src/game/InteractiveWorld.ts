import { Vec2 } from '../engine/math/Vec2';
import { WormBody } from '../engine/physics/WormBody';
import { stepSky, type SkyField } from './SkyMechanics';

export interface StarDef {
  id: number;
  x: number;
  y: number;
}

export interface BouncePadDef {
  x: number;
  y: number;
  nx: number;       // unit bounce direction X
  ny: number;       // unit bounce direction Y (e.g. 0, -1 for upward pad)
  power?: number;   // launch speed px/s (default 540)
  radius?: number;  // trigger radius (default 22)
}

export interface BoostRingDef {
  x: number;
  y: number;
  dx: number;       // boost unit direction X
  dy: number;       // boost unit direction Y
  boost?: number;   // speed impulse px/s (default 240)
  radius?: number;  // ring radius (default 34)
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface InteractiveEvents {
  onStarCollect?: (pos: Vec2, count: number, total: number) => void;
  onBouncePad?: (pos: Vec2, normal: Vec2, power: number) => void;
  onBoostRing?: (pos: Vec2, dir: Vec2) => void;
  onMoverHit?: (pos: Vec2, normal: Vec2, speed: number) => void;
}

interface LiveStar extends StarDef {
  collected: boolean;
  collectAnim: number;
}

interface LiveBouncePad extends BouncePadDef {
  power: number;
  radius: number;
  cooldown: number;
  compressAnim: number; // 0..1 squash bounce animation
}

interface LiveBoostRing extends BoostRingDef {
  boost: number;
  radius: number;
  cooldown: number;
  pulseAnim: number;    // 0..1 activation burst animation
}

/**
 * Manages interactive in-world gameplay elements:
 * - Collectible Stars (3 per course along daring risk/reward aerial lines)
 * - Biome-styled Bouncy Mushroom / Crystal Pads
 * - Glowing Wind Boost Rings
 * - Crisp world-space floating trick & score popups
 */
export class InteractiveWorld {
  readonly stars: LiveStar[] = [];
  readonly pads: LiveBouncePad[] = [];
  readonly rings: LiveBoostRing[] = [];
  readonly popups: FloatingPopup[] = [];

  private sky?: SkyField;
  private lastImpact = -Infinity;
  raceTime = 0;

  load(stars: StarDef[], pads: BouncePadDef[], rings: BoostRingDef[], sky?: SkyField): void {
    this.sky = sky;
    this.lastImpact = -Infinity;
    this.raceTime = 0;
    this.stars.length = 0;
    this.pads.length = 0;
    this.rings.length = 0;
    this.popups.length = 0;

    for (const s of stars) {
      this.stars.push({ ...s, collected: false, collectAnim: 0 });
    }
    for (const p of pads) {
      const l = Math.hypot(p.nx, p.ny) || 1;
      this.pads.push({
        ...p,
        nx: p.nx / l,
        ny: p.ny / l,
        power: p.power ?? 540,
        radius: p.radius ?? 22,
        cooldown: 0,
        compressAnim: 0,
      });
    }
    for (const r of rings) {
      const l = Math.hypot(r.dx, r.dy) || 1;
      this.rings.push({
        ...r,
        dx: r.dx / l,
        dy: r.dy / l,
        boost: r.boost ?? 240,
        radius: r.radius ?? 34,
        cooldown: 0,
        pulseAnim: 0,
      });
    }
  }

  get collectedStarsCount(): number {
    let n = 0;
    for (const s of this.stars) if (s.collected) n++;
    return n;
  }

  get totalStarsCount(): number {
    return this.stars.length;
  }

  spawnPopup(x: number, y: number, text: string, color = '#ffe066', scale = 1.0): void {
    // Avoid spamming overlapping popups on the exact same spot
    if (this.popups.length > 10) {
      this.popups.shift();
    }
    this.popups.push({
      x,
      y,
      vy: -52,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
      scale,
    });
  }

  step(dt: number, worm: WormBody, maxSpeed: number, events?: InteractiveEvents,
    raceTime = this.raceTime + dt): void {
    if (this.sky) {
      this.raceTime = raceTime;
      stepSky(this.sky, worm, dt, raceTime, maxSpeed, (pos, normal, speed) => {
        // A taut rope can hold a player against a moving bar for several ticks.
        // Resolve every contact, but play a single hit until they separate.
        if (raceTime - this.lastImpact > 0.09) {
          worm.triggerJellyWobble(Math.min(0.62, speed / 890), Math.atan2(normal.y, normal.x));
          events?.onMoverHit?.(pos, normal, speed);
        }
        this.lastImpact = raceTime;
      });
    }
    // 1. Stars collection
    for (const s of this.stars) {
      if (s.collected) {
        if (s.collectAnim > 0) s.collectAnim = Math.max(0, s.collectAnim - dt * 3.5);
        continue;
      }
      const d = Math.hypot(worm.pos.x - s.x, worm.pos.y - s.y);
      if (d <= worm.radius + 17) {
        s.collected = true;
        s.collectAnim = 1;
        const count = this.collectedStarsCount;
        this.spawnPopup(s.x, s.y - 14, `★ ${count}/${this.stars.length}`, '#ffe566', 1.15);
        events?.onStarCollect?.({ x: s.x, y: s.y }, count, this.stars.length);
      }
    }

    // 2. Bouncy Pads (juicy elastic launch along pad normal!)
    for (const p of this.pads) {
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
      if (p.compressAnim > 0) p.compressAnim = Math.max(0, p.compressAnim - dt * 4.5);

      if (p.cooldown <= 0 && !worm.isSplashed) {
        const d = Math.hypot(worm.pos.x - p.x, worm.pos.y - p.y);
        if (d <= worm.radius + p.radius) {
          p.cooldown = 0.24;
          p.compressAnim = 1;

          // Preserve tangential velocity while kicking strongly along pad normal!
          const vn = worm.vel.x * p.nx + worm.vel.y * p.ny;
          const vtx = worm.vel.x - vn * p.nx;
          const vty = worm.vel.y - vn * p.ny;
          const outSpeed = Math.max(p.power, Math.abs(vn) * 0.95 + 160);

          worm.vel.x = vtx * 0.85 + p.nx * outSpeed;
          worm.vel.y = vty * 0.85 + p.ny * outSpeed;
          if (worm.locomotion === 'ground') {
            worm.locomotion = 'rope_roll';
            worm.spinSpeed = (worm.vel.x >= 0 ? 1 : -1) * 14;
          }
          worm.triggerJellyWobble(0.48, Math.atan2(p.ny, p.nx));
          this.spawnPopup(p.x, p.y - 18, 'BOING!', '#7effb2', 1.0);
          events?.onBouncePad?.({ x: p.x, y: p.y }, { x: p.nx, y: p.ny }, outSpeed);
        }
      }
    }

    // 3. Wind Boost Rings (directional velocity surge!)
    for (const r of this.rings) {
      if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - dt);
      if (r.pulseAnim > 0) r.pulseAnim = Math.max(0, r.pulseAnim - dt * 3.0);

      if (r.cooldown <= 0 && !worm.isSplashed) {
        const d = Math.hypot(worm.pos.x - r.x, worm.pos.y - r.y);
        if (d <= r.radius + 4) {
          r.cooldown = 0.45;
          r.pulseAnim = 1;

          worm.vel.x += r.dx * r.boost;
          worm.vel.y += r.dy * r.boost;
          // Ensure a minimum crisp forward exit speed along the ring vector
          const along = worm.vel.x * r.dx + worm.vel.y * r.dy;
          if (along < 440) {
            const add = 440 - along;
            worm.vel.x += r.dx * add;
            worm.vel.y += r.dy * add;
          }
          const spd = Math.hypot(worm.vel.x, worm.vel.y);
          const cap = maxSpeed * 1.15;
          if (spd > cap) {
            worm.vel.x = (worm.vel.x / spd) * cap;
            worm.vel.y = (worm.vel.y / spd) * cap;
          }
          worm.triggerJellyWobble(0.32, Math.atan2(r.dy, r.dx));
          this.spawnPopup(r.x, r.y - 24, 'BOOST!', '#64f4ff', 1.12);
          events?.onBoostRing?.({ x: r.x, y: r.y }, { x: r.dx, y: r.dy });
        }
      }
    }

    // 4. Update floating popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.exp(-3.2 * dt);
    }
  }
}
