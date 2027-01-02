import { Vec2 } from '../math/Vec2';
import { PixelTerrain, TerrainMat } from '../physics/PixelTerrain';
import { BIOME_THEMES, BiomeTheme } from '../../maps/BiomeTheme';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  shape: 'circle' | 'shard' | 'spark';
  rot: number;
  vrot: number;
  bounceTerrain?: boolean;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  readonly items: Particle[] = [];
  readonly rings: ShockwaveRing[] = [];

  clear(): void {
    this.items.length = 0;
    this.rings.length = 0;
  }

  spawnRing(x: number, y: number, maxRadius: number, color: string, lineWidth = 3, duration = 0.28): void {
    this.rings.push({
      x,
      y,
      radius: 4,
      maxRadius,
      color,
      lineWidth,
      life: duration,
      maxLife: duration,
    });
  }

  spawnStarBurst(pos: Vec2, color = '#ffe866', accent = '#ffffff'): void {
    this.spawnRing(pos.x, pos.y, 44, color, 3.2, 0.3);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 85 + Math.random() * 195;
      this.items.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        size: 2.2 + Math.random() * 2.4,
        color: i % 3 === 0 ? accent : color,
        life: 0.32 + Math.random() * 0.25,
        maxLife: 0.58,
        gravity: 120,
        drag: 0.93,
        shape: i % 2 === 0 ? 'spark' : 'circle',
        rot: ang,
        vrot: (Math.random() - 0.5) * 10,
      });
    }
  }

  spawnHookSparks(pos: Vec2, mat: TerrainMat): void {
    const isSteel = mat === TerrainMat.Steel;
    const isFragile = mat === TerrainMat.Fragile;
    const count = isSteel ? 16 : 11;

    this.spawnRing(
      pos.x,
      pos.y,
      isSteel ? 28 : 18,
      isSteel ? '#fff3a1' : isFragile ? '#ffb469' : '#c6f68d',
      isSteel ? 2.8 : 2.0,
      0.2
    );

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * (isSteel ? 260 : 165);
      this.items.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: isSteel ? 2.4 + Math.random() * 2.0 : 2 + Math.random() * 2.2,
        color: isSteel
          ? Math.random() > 0.35 ? '#fff280' : '#ffffff'
          : isFragile
            ? Math.random() > 0.5 ? '#e07a3d' : '#ffcf7d'
            : Math.random() > 0.5 ? '#c7975f' : '#85d95b',
        life: 0.22 + Math.random() * 0.22,
        maxLife: 0.44,
        gravity: isSteel ? 280 : 420,
        drag: 0.94,
        shape: isSteel ? 'spark' : 'shard',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 18,
        bounceTerrain: !isSteel,
      });
    }
  }

  spawnWallBounce(pos: Vec2, normal: Vec2, speed: number, onRope: boolean, outgoing?: Vec2): void {
    const count = Math.min(12, Math.max(3, Math.floor(speed / 42)));
    const scale = outgoing ? 0.55 / (Math.hypot(outgoing.x, outgoing.y) || 1) : 0;
    const baseAng = Math.atan2(normal.y + (outgoing?.y ?? 0) * scale, normal.x + (outgoing?.x ?? 0) * scale);

    if (onRope && speed > 160) {
      this.spawnRing(
        pos.x,
        pos.y,
        Math.min(36, 14 + speed * 0.05),
        'rgba(255, 224, 150, 0.9)',
        2.5,
        0.22
      );
    }

    for (let i = 0; i < count; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.65;
      const spd = 50 + Math.random() * Math.min(250, speed * 0.55);
      const isJellyDroplet = i < 2 && onRope;
      const spark = speed > 240 && i % 3 === 2;
      this.items.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: isJellyDroplet ? 2.8 + Math.random() * 1.8 : 2.0 + Math.random() * 2.6,
        color: spark ? '#ffda75' : isJellyDroplet
          ? '#ffdfc8'
          : Math.random() > 0.35 ? '#e8d7bc' : '#95e066',
        life: 0.24 + Math.random() * 0.24,
        maxLife: 0.48,
        gravity: 340,
        drag: 0.93,
        shape: spark ? 'spark' : isJellyDroplet ? 'circle' : 'shard',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        bounceTerrain: !isJellyDroplet && !spark,
      });
    }
  }

  spawnExplosion(pos: Vec2, radius: number): void {
    // Crisp white-gold shockwave blast rings
    this.spawnRing(pos.x, pos.y, radius * 1.9, '#fff2b2', 5.5, 0.3);
    this.spawnRing(pos.x, pos.y, radius * 1.3, '#ff7733', 3.5, 0.22);

    // Fireball & billowing smoke
    for (let i = 0; i < 42; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 50 + Math.random() * (radius * 7.8);
      const hot = i < 22;
      this.items.push({
        x: pos.x + (Math.random() - 0.5) * 12,
        y: pos.y + (Math.random() - 0.5) * 12,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (hot ? 45 : 85),
        size: hot ? 4.5 + Math.random() * 6 : 7 + Math.random() * 9,
        color: hot
          ? Math.random() > 0.45 ? '#ffe76b' : '#ff6429'
          : Math.random() > 0.5 ? '#594842' : '#2f2930',
        life: hot ? 0.26 + Math.random() * 0.24 : 0.48 + Math.random() * 0.45,
        maxLife: hot ? 0.5 : 0.93,
        gravity: hot ? 160 : -65,
        drag: hot ? 0.9 : 0.92,
        shape: 'circle',
        rot: 0,
        vrot: 0,
      });
    }

    // Physically bouncing rock/brick chunks!
    for (let i = 0; i < 22; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 130 + Math.random() * 360;
      this.items.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 105,
        size: 3 + Math.random() * 4.2,
        color: Math.random() > 0.5 ? '#966444' : '#c87c4a',
        life: 0.75 + Math.random() * 0.55,
        maxLife: 1.3,
        gravity: 580,
        drag: 0.985,
        shape: 'shard',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 20,
        bounceTerrain: true,
      });
    }
  }

  spawnWaterSplash(pos: Vec2, impactSpeed = 280, theme: BiomeTheme = BIOME_THEMES.emerald): void {
    const scale = Math.max(0.6, Math.min(1.45, impactSpeed / 260));
    this.spawnRing(pos.x, pos.y, 44 * scale, theme.liquidRingColor, 3.2, 0.36);

    const count = Math.round(28 * scale);
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.14 - Math.random() * Math.PI * 0.72;
      const spd = (110 + Math.random() * 290) * scale;
      this.items.push({
        x: pos.x + (Math.random() - 0.5) * 20,
        y: pos.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 4.4,
        color: Math.random() > 0.38 ? theme.liquidSplashPrimary : theme.liquidSplashSecondary,
        life: 0.45 + Math.random() * 0.42,
        maxLife: 0.87,
        gravity: 560,
        drag: 0.98,
        shape: 'circle',
        rot: 0,
        vrot: 0,
      });
    }

    for (let i = 0; i < 8; i++) {
      this.items.push({
        x: pos.x + (Math.random() - 0.5) * 32,
        y: pos.y - 4,
        vx: (Math.random() - 0.5) * 70,
        vy: -(25 + Math.random() * 45),
        size: 8 + Math.random() * 9,
        color: theme.liquidSubGlow,
        life: 0.42 + Math.random() * 0.28,
        maxLife: 0.7,
        gravity: -25,
        drag: 0.92,
        shape: 'circle',
        rot: 0,
        vrot: 0,
      });
    }
  }

  /**
   * Spawns subtle atmospheric spray mist at the plunge base of a background waterfall/lavafall.
   */
  spawnWaterfallMist(x: number, waterY: number, width: number, theme: BiomeTheme = BIOME_THEMES.emerald): void {
    const side = Math.random() > 0.5 ? 1 : -1;
    const [r, g, b] = theme.fallGlowRgb;
    this.items.push({
      x: x + (Math.random() - 0.5) * width * 1.1,
      y: waterY - 2,
      vx: side * (14 + Math.random() * 26),
      vy: -(14 + Math.random() * 24),
      size: 5 + Math.random() * 6.5,
      color: `rgba(${r}, ${g}, ${b}, 0.22)`,
      life: 0.42 + Math.random() * 0.3,
      maxLife: 0.72,
      gravity: -12,
      drag: 0.94,
      shape: 'circle',
      rot: 0,
      vrot: 0,
    });
    if (Math.random() < 0.3) {
      this.items.push({
        x: x + (Math.random() - 0.5) * width * 0.85,
        y: waterY - 4,
        vx: side * (18 + Math.random() * 48),
        vy: -(55 + Math.random() * 85),
        size: 1.4 + Math.random() * 1.6,
        color: theme.liquidSplashPrimary,
        life: 0.3 + Math.random() * 0.22,
        maxLife: 0.52,
        gravity: 440,
        drag: 0.98,
        shape: 'circle',
        rot: 0,
        vrot: 0,
      });
    }
  }

  /**
   * Celebratory multi-color confetti & golden sparks on crossing the Finish Flag / new PB!
   */
  spawnConfetti(pos: Vec2, intense = false): void {
    this.spawnRing(pos.x, pos.y - 14, intense ? 95 : 68, '#ffe46b', 4, 0.45);
    const palette = ['#ffe066', '#ff5864', '#4ee3ff', '#6de354', '#ff9ecd', '#ffffff'];
    const count = intense ? 56 : 34;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
      const spd = 120 + Math.random() * (intense ? 340 : 250);
      this.items.push({
        x: pos.x + (Math.random() - 0.5) * 24,
        y: pos.y - 16 + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 3.4 + Math.random() * 3.4,
        color: palette[i % palette.length],
        life: 0.95 + Math.random() * 0.8,
        maxLife: 1.75,
        gravity: 260,
        drag: 0.96,
        shape: 'shard',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 18,
      });
    }
  }

  spawnSpeedTrail(pos: Vec2, vel: Vec2): void {
    this.items.push({
      x: pos.x + (Math.random() - 0.5) * 12,
      y: pos.y + (Math.random() - 0.5) * 12,
      vx: -vel.x * 0.08,
      vy: -vel.y * 0.08,
      size: 2.0 + Math.random() * 1.8,
      color: 'rgba(255, 245, 224, 0.8)',
      life: 0.18,
      maxLife: 0.18,
      gravity: 0,
      drag: 0.9,
      shape: 'spark',
      rot: Math.atan2(vel.y, vel.x),
      vrot: 0,
    });
  }

  update(dt: number, terrain?: PixelTerrain): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;

      if (p.bounceTerrain && terrain && terrain.isSolid(nx, ny)) {
        // Simple crisp bounce off terrain pixels for debris chunks
        const hitX = terrain.isSolid(nx, p.y);
        const hitY = terrain.isSolid(p.x, ny);
        if (hitX) p.vx *= -0.45;
        if (hitY) {
          p.vy *= -0.42;
          p.vx *= 0.78;
        }
        if (!hitX && !hitY) {
          p.vx *= -0.45;
          p.vy *= -0.45;
        }
        p.vrot *= 0.7;
      } else {
        p.x = nx;
        p.y = ny;
      }
      p.rot += p.vrot * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      // Fast ease-out ring expansion
      r.radius = 4 + (r.maxRadius - 4) * (1 - Math.pow(1 - prog, 2.6));
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Render shockwave rings first
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.lineWidth * alpha);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.items) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'shard') {
        const s = p.size * (0.6 + 0.4 * alpha);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-s * 0.65, -s * 0.45, s * 1.3, s * 0.9);
        ctx.restore();
      } else {
        // Stretched velocity spark streak
        const ang = Math.atan2(p.vy, p.vx);
        const len = Math.max(p.size * 1.6, Math.min(14, Math.hypot(p.vx, p.vy) * 0.045));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillRect(-len * 0.6, -p.size * 0.35, len, p.size * 0.7);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}
