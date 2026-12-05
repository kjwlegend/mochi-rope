import { BIOME_THEMES, BiomeTheme } from '../../maps/BiomeTheme';
import { WaterfallDef } from '../../maps/SandboxMap';

interface WaterColumn {
  offset: number;
  vel: number;
}

interface WaterBubble {
  x: number;
  y: number;
  vy: number;
  r: number;
  wobblePhase: number;
  alpha: number;
}

interface SplashCrown {
  x: number;
  y: number;
  strength: number;
  life: number;
  maxLife: number;
}

/**
 * 1D Spring-Column Interactive Water Simulation + Subsurface Caustics, Bubbles & Splash Crowns.
 * Reacts physically to hero dives, grenades, falling debris, and continuously plunging waterfalls!
 */
export class WaterSystem {
  readonly width: number;
  readonly height: number;
  readonly waterLevel: number;
  readonly spacing = 14;
  private columns: WaterColumn[] = [];
  private leftDeltas: Float32Array;
  private rightDeltas: Float32Array;
  private bubbles: WaterBubble[] = [];
  private crowns: SplashCrown[] = [];
  private waterfallSprayTimer = 0;

  constructor(width: number, height: number, waterLevel: number) {
    this.width = width;
    this.height = height;
    this.waterLevel = waterLevel;

    const count = Math.ceil(width / this.spacing) + 3;
    for (let i = 0; i < count; i++) {
      this.columns.push({ offset: 0, vel: 0 });
    }
    this.leftDeltas = new Float32Array(count);
    this.rightDeltas = new Float32Array(count);

    // Seed gentle ambient underwater bubbles
    for (let i = 0; i < 42; i++) {
      this.bubbles.push({
        x: Math.random() * width,
        y: waterLevel + 8 + Math.random() * (height - waterLevel + 20),
        vy: -(16 + Math.random() * 26),
        r: 1.4 + Math.random() * 3.0,
        wobblePhase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.4,
      });
    }
  }

  /**
   * Dents the interactive water surface and spawns a sculpted liquid splash crown!
   */
  splash(x: number, impactSpeed: number, spreadCols = 3, withCrown = true): void {
    const center = Math.round(x / this.spacing);
    const clampedSpeed = Math.max(80, Math.min(720, impactSpeed));
    const impulse = clampedSpeed * 0.62;

    for (let i = -spreadCols; i <= spreadCols; i++) {
      const idx = center + i;
      if (idx < 0 || idx >= this.columns.length) continue;
      const falloff = Math.cos((i / (spreadCols + 1)) * (Math.PI * 0.5));
      this.columns[idx].vel += impulse * falloff;
    }

    if (withCrown && clampedSpeed > 110) {
      this.crowns.push({
        x,
        y: this.waterLevel,
        strength: Math.min(1.5, clampedSpeed / 300),
        life: 0.34,
        maxLife: 0.34,
      });
    }

    // Spawn rising underwater bubbles right under the entry spot
    const bCount = Math.min(12, Math.max(3, Math.floor(clampedSpeed / 48)));
    for (let i = 0; i < bCount; i++) {
      this.bubbles.push({
        x: x + (Math.random() - 0.5) * 26,
        y: this.waterLevel + 10 + Math.random() * 36,
        vy: -(34 + Math.random() * 52),
        r: 1.8 + Math.random() * 3.8,
        wobblePhase: Math.random() * Math.PI * 2,
        alpha: 0.65 + Math.random() * 0.3,
      });
    }
  }

  spawnSubmergedBubble(x: number, y: number): void {
    this.bubbles.push({
      x: x + (Math.random() - 0.5) * 10,
      y,
      vy: -(48 + Math.random() * 44),
      r: 1.8 + Math.random() * 3.4,
      wobblePhase: Math.random() * Math.PI * 2,
      alpha: 0.78,
    });
  }

  getSurfaceY(x: number, timeSec: number): number {
    const fIdx = Math.max(0, Math.min(this.columns.length - 1.001, x / this.spacing));
    const i0 = Math.floor(fIdx);
    const frac = fIdx - i0;
    const springOffset =
      this.columns[i0].offset * (1 - frac) + this.columns[i0 + 1].offset * frac;
    const ambientWave =
      Math.sin(x * 0.022 - timeSec * 2.8) * 3.2 +
      Math.cos(x * 0.011 + timeSec * 1.45) * 1.9;
    return this.waterLevel + springOffset + ambientWave;
  }

  update(dt: number, timeSec: number, waterfalls: WaterfallDef[]): void {
    // 1. Hooke's law spring integration for each water column
    const tension = 165;
    const damping = 3.8;
    const cols = this.columns;
    const n = cols.length;

    // Subtle continuous churn right where waterfalls plunge into the water
    this.waterfallSprayTimer += dt;
    if (this.waterfallSprayTimer >= 0.06) {
      this.waterfallSprayTimer = 0;
      for (const wf of waterfalls) {
        const c = Math.round(wf.x / this.spacing);
        for (let k = -1; k <= 1; k++) {
          const idx = c + k;
          if (idx >= 0 && idx < n) {
            cols[idx].vel += (Math.sin(timeSec * 14 + idx * 1.7) * 24 + 14);
          }
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const col = cols[i];
      const accel = -tension * col.offset - damping * col.vel;
      col.vel += accel * dt;
      col.offset += col.vel * dt;
      if (col.offset > 34) col.offset = 34;
      else if (col.offset < -34) col.offset = -34;
    }

    // 2. Wave propagation between neighbors (3 clean passes)
    const spread = 0.22;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) {
        if (i > 0) {
          this.leftDeltas[i] = spread * (cols[i].offset - cols[i - 1].offset);
          cols[i - 1].vel += this.leftDeltas[i] * 26;
        }
        if (i < n - 1) {
          this.rightDeltas[i] = spread * (cols[i].offset - cols[i + 1].offset);
          cols[i + 1].vel += this.rightDeltas[i] * 26;
        }
      }
      for (let i = 0; i < n; i++) {
        if (i > 0) cols[i - 1].offset += this.leftDeltas[i];
        if (i < n - 1) cols[i + 1].offset += this.rightDeltas[i];
      }
    }

    // 3. Update splash crowns
    for (let i = this.crowns.length - 1; i >= 0; i--) {
      this.crowns[i].life -= dt;
      if (this.crowns[i].life <= 0) {
        this.crowns.splice(i, 1);
      }
    }

    // 4. Update rising bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy * dt;
      b.x += Math.sin(timeSec * 4.5 + b.wobblePhase) * 14 * dt;
      if (b.y <= this.waterLevel + 2) {
        // Keep a baseline of ambient bubbles cycling smoothly; pop transient dive bubbles
        if (i < 42) {
          b.y = this.height + 10 + Math.random() * 25;
          b.x = Math.random() * this.width;
        } else {
          this.bubbles.splice(i, 1);
        }
      }
    }
  }

  /**
   * Renders the back wave silhouette (drawn BEHIND submerged characters/grenades).
   */
  renderBackLayer(
    ctx: CanvasRenderingContext2D,
    minX: number,
    maxX: number,
    timeSec: number,
    theme: BiomeTheme = BIOME_THEMES.emerald
  ): void {
    const startX = Math.max(-160, Math.floor(minX / 24) * 24 - 24);
    const endX = Math.min(this.width + 160, Math.ceil(maxX / 24) * 24 + 24);

    ctx.save();
    ctx.fillStyle = theme.liquidBackColor;
    ctx.beginPath();
    ctx.moveTo(startX, this.height + 240);
    for (let x = startX; x <= endX; x += 24) {
      const y =
        this.waterLevel -
        6 +
        Math.sin(x * 0.017 + timeSec * 2.1) * 4.2 +
        Math.cos(x * 0.031 - timeSec * 1.4) * 1.8;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(endX, this.height + 240);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = theme.liquidBackRim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += 24) {
      const y =
        this.waterLevel -
        6 +
        Math.sin(x * 0.017 + timeSec * 2.1) * 4.2 +
        Math.cos(x * 0.031 - timeSec * 1.4) * 1.8;
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  renderFrontLayer(
    ctx: CanvasRenderingContext2D,
    minX: number,
    maxX: number,
    timeSec: number,
    theme: BiomeTheme = BIOME_THEMES.emerald
  ): void {
    const startCol = Math.max(0, Math.floor(minX / this.spacing) - 2);
    const endCol = Math.min(this.columns.length - 1, Math.ceil(maxX / this.spacing) + 2);

    ctx.save();

    // 1. Sculpted liquid splash crowns erupting above the surface
    for (const c of this.crowns) {
      const prog = 1 - c.life / c.maxLife;
      const alpha = Math.max(0, 1 - prog * prog);
      const rise = Math.sin(prog * Math.PI * 0.85) * 46 * c.strength;
      const spread = (14 + prog * 36) * c.strength;

      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      const crownGrad = ctx.createLinearGradient(c.x, c.y - rise, c.x, c.y + 4);
      crownGrad.addColorStop(0, theme.liquidSplashSecondary);
      crownGrad.addColorStop(0.45, theme.liquidSplashPrimary);
      crownGrad.addColorStop(1, theme.liquidStops[0]);
      ctx.fillStyle = crownGrad;

      ctx.beginPath();
      ctx.moveTo(c.x - spread * 0.75, c.y + 4);
      ctx.quadraticCurveTo(c.x - spread * 0.95, c.y - rise * 0.65, c.x - spread * 1.15, c.y - rise * 0.88);
      ctx.quadraticCurveTo(c.x - spread * 0.45, c.y - rise * 0.62, c.x - spread * 0.2, c.y - rise * 1.05);
      ctx.quadraticCurveTo(c.x, c.y - rise * 0.42, c.x + spread * 0.2, c.y - rise * 1.05);
      ctx.quadraticCurveTo(c.x + spread * 0.45, c.y - rise * 0.62, c.x + spread * 1.15, c.y - rise * 0.88);
      ctx.quadraticCurveTo(c.x + spread * 0.95, c.y - rise * 0.65, c.x + spread * 0.75, c.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Main biome-themed interactive liquid body (spring water / lava / glacial / astral)
    const xStart = startCol * this.spacing;
    const xEnd = endCol * this.spacing;
    const waterGrad = ctx.createLinearGradient(0, this.waterLevel - 10, 0, this.height + 100);
    waterGrad.addColorStop(0, theme.liquidStops[0]);
    waterGrad.addColorStop(0.18, theme.liquidStops[1]);
    waterGrad.addColorStop(0.55, theme.liquidStops[2]);
    waterGrad.addColorStop(1, theme.liquidStops[3]);

    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.moveTo(xStart, this.height + 240);
    for (let i = startCol; i <= endCol; i++) {
      const wx = i * this.spacing;
      const wy = this.getSurfaceY(wx, timeSec);
      if (i === startCol) {
        ctx.lineTo(wx, wy);
      } else {
        const prevX = (i - 1) * this.spacing;
        const prevY = this.getSurfaceY(prevX, timeSec);
        ctx.quadraticCurveTo(prevX, prevY, (prevX + wx) * 0.5, (prevY + wy) * 0.5);
      }
    }
    ctx.lineTo(xEnd, this.getSurfaceY(xEnd, timeSec));
    ctx.lineTo(xEnd, this.height + 240);
    ctx.closePath();
    ctx.fill();

    // 3. Subsurface glow, caustics & bubbles clipped cleanly inside the live wave silhouette
    ctx.save();
    ctx.clip();

    const subGlow = ctx.createLinearGradient(0, this.waterLevel - 6, 0, this.waterLevel + 34);
    subGlow.addColorStop(0, theme.liquidSubGlow);
    subGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = subGlow;
    ctx.fillRect(xStart, this.waterLevel - 20, xEnd - xStart, 60);

    ctx.strokeStyle = theme.liquidCausticColor;
    ctx.lineCap = 'round';
    for (let row = 0; row < 3; row++) {
      ctx.lineWidth = 2.4 - row * 0.5;
      const baseY = this.waterLevel + 16 + row * 22;
      ctx.beginPath();
      for (let x = Math.floor(xStart / 64) * 64; x <= xEnd + 64; x += 64) {
        const waveShift = Math.sin(timeSec * 1.9 + x * 0.025 + row * 1.4) * 10;
        const span = 22 + Math.sin(x * 0.06 - timeSec * 2.4 + row) * 10;
        const yOff = Math.cos(timeSec * 2.1 + x * 0.04 + row) * 3.5;
        ctx.moveTo(x + waveShift, baseY + yOff);
        ctx.quadraticCurveTo(
          x + waveShift + span * 0.5,
          baseY + yOff - 4,
          x + waveShift + span,
          baseY + yOff
        );
      }
      ctx.stroke();
    }

    // Rising bubbles (or glowing magma blisters in lava!)
    for (const b of this.bubbles) {
      if (b.x < xStart || b.x > xEnd) continue;
      ctx.globalAlpha = b.alpha;
      ctx.strokeStyle = theme.liquidFoamTop;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = theme.liquidSplashSecondary;
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, Math.max(0.6, b.r * 0.28), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 4. Layered surface crest foam / incandescent lava rim
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = theme.liquidFoamUnder;
    ctx.lineWidth = 6.5;
    this.traceWavePolyline(ctx, startCol, endCol, timeSec, 1.5);
    ctx.stroke();

    ctx.strokeStyle = theme.liquidFoamTop;
    ctx.lineWidth = 2.6;
    this.traceWavePolyline(ctx, startCol, endCol, timeSec, 0);
    ctx.stroke();

    // 5. Biome-specific living floating surface details riding the live spring waves!
    this.renderFloatingSurfaceProps(ctx, xStart, xEnd, timeSec, theme);

    ctx.restore();
  }

  private renderFloatingSurfaceProps(
    ctx: CanvasRenderingContext2D,
    xStart: number,
    xEnd: number,
    timeSec: number,
    theme: BiomeTheme
  ): void {
    const step = theme.id === 'sakura' || theme.id === 'bamboo' ? 95 : 145;
    const first = Math.floor(xStart / step) * step;

    ctx.save();
    for (let x = first; x <= xEnd + step; x += step) {
      const drift = (x + timeSec * (theme.liquidKind === 'lava' ? 6 : 14)) % Math.max(1, this.width);
      if (drift < xStart - 20 || drift > xEnd + 20) continue;

      const sy = this.getSurfaceY(drift, timeSec);
      const syNext = this.getSurfaceY(drift + 8, timeSec);
      const slopeAng = Math.atan2(syNext - sy, 8);

      ctx.save();
      ctx.translate(drift, sy);
      ctx.rotate(slopeAng * 0.85);

      if (theme.id === 'glacier') {
        // Bobbing crystalline ice floes!
        ctx.fillStyle = 'rgba(220, 248, 255, 0.88)';
        ctx.strokeStyle = 'rgba(92, 178, 214, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-14, 1);
        ctx.lineTo(-9, -4);
        ctx.lineTo(10, -3.5);
        ctx.lineTo(15, 1.5);
        ctx.lineTo(6, 4.5);
        ctx.lineTo(-10, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (theme.id === 'volcano') {
        // Drifting charred basalt magma crust plates with glowing orange underside
        ctx.fillStyle = '#291512';
        ctx.strokeStyle = '#ff9436';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, 1, 13, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (theme.id === 'sakura') {
        // Delicate floating pink cherry blossom petals!
        ctx.fillStyle = 'rgba(255, 198, 224, 0.92)';
        ctx.beginPath();
        ctx.ellipse(-4, -0.5, 4.2, 1.7, 0.2, 0, Math.PI * 2);
        ctx.ellipse(5, 0.5, 3.4, 1.4, -0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (theme.id === 'abyss') {
        // Glowing violet arcane pulse shimmer on dark plasma
        const p = 0.4 + 0.4 * Math.sin(timeSec * 4 + x * 0.05);
        ctx.strokeStyle = `rgba(244, 114, 182, ${p})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 1, 12, 2.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (theme.id === 'neon') {
        // Cyberpunk holographic scanline shimmer on neon rain pool
        const p = 0.45 + 0.42 * Math.sin(timeSec * 5.2 + x * 0.06);
        ctx.strokeStyle =
          Math.floor(x / step) % 2 === 0
            ? `rgba(34, 211, 238, ${p})`
            : `rgba(244, 114, 182, ${p})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-11, 0.5);
        ctx.lineTo(11, 0.5);
        ctx.stroke();
      } else if (theme.id === 'bamboo') {
        // Delicate floating celadon bamboo leaves riding the jade stream
        ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
        ctx.beginPath();
        ctx.ellipse(-4, -0.5, 6.2, 1.5, 0.14, 0, Math.PI * 2);
        ctx.ellipse(5, 0.6, 5.0, 1.3, -0.22, 0, Math.PI * 2);
        ctx.fill();
      } else if (theme.id === 'desert') {
        // Sunlit golden oasis water sparkle & floating sandstone reed glint
        ctx.fillStyle = 'rgba(254, 240, 138, 0.86)';
        ctx.beginPath();
        ctx.ellipse(0, -0.4, 8.2, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (theme.id === 'reef') {
        // Luminous coral-pearl seafoam rings drifting along the reef surface
        ctx.strokeStyle = 'rgba(255, 228, 238, 0.85)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(0, 0.5, 7.5, 2.3, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(251, 113, 133, 0.72)';
        ctx.beginPath();
        ctx.arc(4.5, -0.4, 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Sunlit emerald/crystal shimmering surface sparkle & tiny floating leaf
        ctx.fillStyle = theme.id === 'crystal' ? 'rgba(130, 255, 232, 0.72)' : 'rgba(116, 224, 108, 0.85)';
        ctx.beginPath();
        ctx.ellipse(0, -0.5, 6.5, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
    ctx.restore();
  }

  private traceWavePolyline(
    ctx: CanvasRenderingContext2D,
    startCol: number,
    endCol: number,
    timeSec: number,
    yOffset: number
  ): void {
    ctx.beginPath();
    for (let i = startCol; i <= endCol; i++) {
      const wx = i * this.spacing;
      const wy = this.getSurfaceY(wx, timeSec) + yOffset;
      if (i === startCol) {
        ctx.moveTo(wx, wy);
      } else {
        const prevX = (i - 1) * this.spacing;
        const prevY = this.getSurfaceY(prevX, timeSec) + yOffset;
        ctx.quadraticCurveTo(prevX, prevY, (prevX + wx) * 0.5, (prevY + wy) * 0.5);
      }
    }
    const endX = endCol * this.spacing;
    ctx.lineTo(endX, this.getSurfaceY(endX, timeSec) + yOffset);
  }
}
