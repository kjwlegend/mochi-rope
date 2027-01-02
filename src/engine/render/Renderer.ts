import { Vec2 } from '../math/Vec2';
import type { WireRopeState } from '../../../shared/netCodec';
import { TerrainDecor } from '../physics/PixelTerrain';
import { HeadbandNode, WormBody } from '../physics/WormBody';
import { GhostSample } from '../../game/GhostSystem';
import { Grenade } from '../../game/Grenade';
import { InteractiveWorld } from '../../game/InteractiveWorld';
import { t } from '../../i18n/i18n';
import { BIOME_THEMES, BiomeTheme } from '../../maps/BiomeTheme';
import { CourseData } from '../../maps/SandboxMap';
import { Camera } from './Camera';
import { ParticleSystem } from './Particles';
import { drawSkyBodies, drawSkyMap, drawSkyTracks } from './SkywayArt';
import { WaterSystem } from './WaterSystem';

export interface GhostRenderItem {
  sample: GhostSample;
  label: string;
  accentHex: string;
  isRival: boolean;
  isChampion?: boolean;
}

export interface MochiSpeechBubble {
  text: string;
  accentHex: string;
  alpha: number;
  popScale: number;
}

export interface RemoteRacerRenderItem {
  pos: Vec2;
  facing: -1 | 1;
  isRolling: boolean;
  spinAngle: number;
  anchors: Vec2[];
  ropeState?: WireRopeState;
  ropeTip?: Vec2 | null;
  nickname: string;
  colorHex: string;
  place: number | null;
  finished: boolean;
  speechBubble?: MochiSpeechBubble | null;
  nudgedPulse?: number; // 0..1 glow pulse when poked by Host/Guest
}

export interface RenderState {
  course: CourseData;
  worm: WormBody;
  ghosts: GhostRenderItem[];
  remoteRacers?: RemoteRacerRenderItem[];
  heroHeadbandHex?: string;
  heroHeadbandDarkHex?: string;
  heroSpeechBubble?: MochiSpeechBubble | null;
  interactive: InteractiveWorld;
  grenades: Grenade[];
  particles: ParticleSystem;
  water: WaterSystem;
  camera: Camera;
  timeSec: number;
  activeCheckpointId: number;
  visitedCheckpointIds?: ReadonlySet<number>;
  finished: boolean;
  timerRunning?: boolean;
  showDebug: boolean;
  showMinimap: boolean;
  compactMobile?: boolean;
  safeInsets?: { top: number; right: number };
  ropePrompt?: string;
  maxRopeLength: number;
  multiplayerRoomCode?: string | null;
  multiplayerMapBadge?: string | null;
  allowGrenades?: boolean;
  finishLockLabel?: string | null;
}

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  hue: string;
}

interface TrailSample {
  x: number;
  y: number;
  speed: number;
  t: number;
}

export class Renderer {
  // HUD projection must use the same random camera shake as the canvas.
  frameShake: Vec2 = { x: 0, y: 0 };
  private readonly reduceMotion = typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
  private minimapCanvas: HTMLCanvasElement;
  private minimapCourseRef: CourseData | null = null;
  private minimapDirty = true;
  private motes: AmbientMote[] = [];
  private heroTrail: TrailSample[] = [];
  private lastTrailCourseId = '';

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.width = 236;
    this.minimapCanvas.height = 104;
    this.initAmbientMotes();
  }

  private initAmbientMotes(): void {
    let seed = 424299;
    const rand = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };
    const colors = ['rgba(180, 255, 224, 0.55)', 'rgba(255, 240, 180, 0.5)', 'rgba(130, 224, 255, 0.45)'];
    for (let i = 0; i < 85; i++) {
      this.motes.push({
        x: rand() * 3800,
        y: 80 + rand() * 1550,
        r: 1.4 + rand() * 2.6,
        speed: 14 + rand() * 30,
        phase: rand() * Math.PI * 2,
        hue: colors[i % colors.length],
      });
    }
  }

  markTerrainDirty(): void {
    this.minimapDirty = true;
  }

  render(state: RenderState): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewW = this.canvas.clientWidth;
    const viewH = this.canvas.clientHeight;
    const targetW = Math.max(1, Math.floor(viewW * dpr));
    const targetH = Math.max(1, Math.floor(viewH * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const theme = BIOME_THEMES[state.course.biome] ?? BIOME_THEMES.emerald;

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Atmospheric biome backdrop + volumetric light beams
    this.drawBackdrop(ctx, viewW, viewH, state.camera, state.timeSec, theme);

    // 2. World-space camera transform
    const shake = state.camera.getShakeOffset();
    this.frameShake = shake;
    ctx.save();
    ctx.translate(viewW / 2 + shake.x, viewH / 2 + shake.y);
    ctx.scale(state.camera.zoom, state.camera.zoom);
    ctx.translate(-state.camera.x, -state.camera.y);

    // Visible world bounds for lightweight culling of flora & motes
    const halfW = viewW / (2 * state.camera.zoom) + 90;
    const halfH = viewH / (2 * state.camera.zoom) + 90;
    const minVisX = state.camera.x - halfW;
    const maxVisX = state.camera.x + halfW;
    const minVisY = state.camera.y - halfH;
    const maxVisY = state.camera.y + halfH;

    // 3. Biome weather particles (fireflies / spores / snowfall / rising embers / sakura petals!)
    this.drawAmbientWeather(ctx, state.course, minVisX, maxVisX, minVisY, maxVisY, state.timeSec, theme);

    // 4. Background cave architecture: waterfalls/lavafalls, recessed beams & mid-ground mist
    this.drawMidgroundAtmosphere(ctx, state.course, state.camera, minVisX, maxVisX, state.timeSec, theme);
    this.drawWaterfalls(ctx, state.course, state.water, minVisX, maxVisX, state.timeSec, theme);
    this.drawTimberBeams(ctx, state.course, minVisX, maxVisX, theme);
    const sky = state.course.sky;
    const view = { left: minVisX, top: minVisY, right: maxVisX, bottom: maxVisY };
    if (sky) drawSkyTracks(ctx, sky, view, state.interactive.raceTime, state.timeSec);

    // 5. Match the launch prompt to the live binding or touch button.
    if (state.ropePrompt && state.showMinimap && !state.timerRunning && !state.finished && state.activeCheckpointId === 0) {
      this.drawDiegeticStartPrompt(ctx, state.worm, state.timeSec, state.ropePrompt);
    }

    // 6. High-craft destructible pixel terrain canvas
    if (state.course.terrain.visualCanvas) {
      ctx.drawImage(state.course.terrain.visualCanvas, 0, 0);
    }

    // 7. Swaying living cave flora (grass, flowers, mushrooms, bushes, vines, crystals, icicles)
    this.drawTerrainDecor(ctx, state.course.terrain.decor, minVisX, maxVisX, minVisY, maxVisY, state.timeSec);
    if (sky) drawSkyBodies(ctx, sky, view, state.interactive.raceTime, theme.accentHex);

    // 8. Cozy wooden directional arrow posts & flickering cavern lanterns
    this.drawArrowPosts(ctx, state.course, minVisX, maxVisX);
    this.drawLanterns(ctx, state.course, minVisX, maxVisX, state.timeSec, theme);

    // 9. Carved Start Portal, Waystone Checkpoints & Brazier Finish Arch
    this.drawRaceMarkers(ctx, state, theme);

    // 9.5 Interactive Gameplay Props (Bounce Pads, Wind Boost Rings & Spinning Stars!)
    this.drawInteractiveProps(ctx, state.interactive, minVisX, maxVisX, state.timeSec, theme);

    // 10. Back liquid wave layer & muted background waterfall/lavafall plunge mist
    state.water.renderBackLayer(ctx, minVisX, maxVisX, state.timeSec, theme);
    this.drawWaterfallPlungeMist(ctx, state.course, state.water, minVisX, maxVisX, state.timeSec, theme);

    // 10.5 PB & Leaderboard Rival Ghost competitors + ghost ropes (drawn behind live hero!)
    for (const ghostItem of state.ghosts) {
      this.drawGhostCompetitor(ctx, ghostItem, state.worm.pos, state.timeSec);
    }

    // 10.75 Live Real-Time Multiplayer Racers (solid adorable Mochi Ninjas with colored ropes & nameplates!)
    if (state.remoteRacers && state.remoteRacers.length > 0) {
      for (const racer of state.remoteRacers) {
        this.drawRemoteRacer(ctx, racer, state.worm.pos, state.timeSec);
      }
    }

    // 11. Ninja rope (with plucked-string vibration & kunai claw)
    this.drawRope(ctx, state.worm, state.timeSec, state.showDebug, state.camera.zoom);

    // 12. Aiming crosshair + subtle angle arc when ready to fire (hidden on title screen)
    if (
      state.showMinimap &&
      (state.worm.rope.state === 'idle' || state.worm.rope.state === 'retracting')
    ) {
      this.drawCrosshair(ctx, state.worm, state.timeSec, state.maxRopeLength);
    }

    // 13. Grenades
    for (const g of state.grenades) {
      this.drawGrenade(ctx, g, state.timeSec);
    }

    // 13.5 Dynamic Kinetic Flight Ribbon Trail (Ori / Celeste speed aura!)
    this.updateAndDrawHeroTrail(ctx, state.course.id, state.worm, state.timeSec);

    // 14. Mochi Jelly Ninja Hero (afterimages + twin scarves + reactive ninja feet + translucent Q-elastic body!)
    this.drawMochiHero(
      ctx,
      state.worm,
      state.timeSec,
      state.heroHeadbandHex ?? '#f2294b',
      state.heroHeadbandDarkHex ?? '#6e0e1e'
    );
    if (state.heroSpeechBubble) {
      this.drawMochiSpeechBubble(
        ctx,
        state.worm.pos.x,
        state.worm.pos.y - 24,
        state.heroSpeechBubble
      );
    }

    // 15. Front interactive spring-wave liquid layer (water / lava / glacier / astral)
    state.water.renderFrontLayer(ctx, minVisX, maxVisX, state.timeSec, theme);

    // 16. Interactive particles, TRUE additive bloom lighting pass & floating trick popups!
    state.particles.render(ctx);
    this.drawAdditiveBloomPass(ctx, state, minVisX, maxVisX, theme);
    this.drawFloatingPopups(ctx, state.interactive);

    // 17. Optional physics debug overlay (V)
    if (state.showDebug) {
      this.drawDebugOverlay(ctx, state.worm);
    }

    ctx.restore();

    // 18. Dynamic screen-edge anime speed lines when flying > 510 px/s!
    const heroSpeed = Math.hypot(state.worm.vel.x, state.worm.vel.y);
    if (heroSpeed > 510 && !state.worm.isSplashed && !this.reduceMotion?.matches) {
      this.drawSpeedLines(ctx, viewW, viewH, heroSpeed, state.timeSec, theme);
    }

    // 18.5 Subtle foreground out-of-focus silhouette framing (Ori / Hollow Knight depth!)
    this.drawForegroundAtmosphere(ctx, viewW, viewH, state.camera, state.timeSec, theme);

    // 19. Cinematic edge vignette framing
    this.drawVignette(ctx, viewW, viewH, theme);

    // 20. Screen-space minimap (hidden on title screen for clean scenic framing)
    if (state.showMinimap) {
      this.drawMinimap(ctx, viewW, viewH, state, theme);
    }

    ctx.restore();
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cam: Camera,
    time: number,
    theme: BiomeTheme
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, theme.skyStops[0]);
    grad.addColorStop(0.38, theme.skyStops[1]);
    grad.addColorStop(0.75, theme.skyStops[2]);
    grad.addColorStop(1, theme.skyStops[3]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Biome Celestial Wonders (twinkling sky stars, twilight sakura moon, abyssal eclipse, skylight glow!)
    this.drawBiomeCelestials(ctx, w, h, cam, time, theme);

    // Far parallax cavern vault stalactites
    ctx.fillStyle = theme.stalactiteColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= w + 50; x += 48) {
      const wx = x + cam.x * 0.1;
      const stal = 48 + Math.sin(wx * 0.008) * 28 + Math.abs(Math.sin(wx * 0.023)) * 34;
      ctx.lineTo(x, stal);
    }
    ctx.lineTo(w, 0);
    ctx.closePath();
    ctx.fill();

    // Soft atmospheric horizon mist ribbons (painterly gradient instead of flat ovals)
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const bandY = h * (0.32 + i * 0.16) - cam.y * 0.03;
      const bandGrad = ctx.createLinearGradient(0, bandY - 55, 0, bandY + 55);
      bandGrad.addColorStop(0, 'rgba(255,255,255,0)');
      bandGrad.addColorStop(0.5, theme.mistCloudColor);
      bandGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(0, bandY - 55, w, 110);
    }
    ctx.restore();

    // Mid-distance layered ridges (far parallax depth)
    ctx.fillStyle = theme.ridgeFarColor;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 50; x += 50) {
      const wx = x + cam.x * 0.14;
      const ridgeY = h * 0.56 + Math.sin(wx * 0.0042) * 74 + Math.cos(wx * 0.01) * 28;
      ctx.lineTo(x, ridgeY);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Biome-specific distant architectural silhouettes & landmarks (0.19x parallax!)
    ctx.save();
    ctx.globalAlpha = 0.7;
    this.drawBiomeParallaxLandmarks(ctx, w, h, cam, time, theme);
    ctx.restore();

    // Near parallax ridge silhouette
    ctx.fillStyle = theme.ridgeNearColor;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 45; x += 45) {
      const wx = x + cam.x * 0.26 + 310;
      const ridgeY = h * 0.72 + Math.sin(wx * 0.0055) * 58 + Math.cos(wx * 0.014) * 26;
      ctx.lineTo(x, ridgeY);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Volumetric biome light beams (God Rays / Northern Aurora / Sunset / Volcanic Glow)
    const [gr, gg, gb] = theme.godRayColor;
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const baseX =
        ((((i * 380 - cam.x * 0.2 + 90) % (w + 540)) + (w + 540)) % (w + 540)) - 220;
      const pulse = theme.godRayAlpha * 1.15 + Math.sin(time * 0.65 + i * 1.6) * 0.018;
      const beamW = 68 + (i % 3) * 44;
      const rayGrad = ctx.createLinearGradient(baseX, 0, baseX + 200, h * 0.94);
      rayGrad.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${pulse * 1.55})`);
      rayGrad.addColorStop(0.5, `rgba(${gr}, ${gg}, ${gb}, ${pulse * 0.95})`);
      rayGrad.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(baseX, 0);
      ctx.lineTo(baseX + beamW, 0);
      ctx.lineTo(baseX + beamW + 255, h);
      ctx.lineTo(baseX + 190, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Distant biome-signature architectural ruins / monoliths / crystal spires / torii gates
   * drawn at subtle atmospheric parallax (never competes with foreground terrain!).
   */
  private drawBiomeParallaxLandmarks(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cam: Camera,
    time: number,
    theme: BiomeTheme
  ): void {
    ctx.save();
    const span = w + 520;
    const parallax = cam.x * 0.19;
    const baseY = h * 0.75;

    if (theme.id === 'emerald') {
      // Painterly ancient weathered aqueduct arches extending cleanly down into valley mist
      for (let i = 0; i < 5; i++) {
        const ax = ((((i * 390 - parallax) % span) + span) % span) - 180;
        const archH = 225 + (i % 2) * 55;
        const topY = baseY - archH;
        const archGrad = ctx.createLinearGradient(0, topY, 0, h);
        archGrad.addColorStop(0, 'rgba(13, 32, 54, 0.56)');
        archGrad.addColorStop(0.68, 'rgba(11, 26, 46, 0.44)');
        archGrad.addColorStop(1, 'rgba(9, 22, 40, 0.08)');
        ctx.fillStyle = archGrad;

        // Tapered weathered stone piers running all the way down into mist
        ctx.beginPath();
        ctx.moveTo(ax - 62, topY + 12);
        ctx.lineTo(ax - 44, topY + 12);
        ctx.lineTo(ax - 42, h);
        ctx.lineTo(ax - 66, h);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(ax + 44, topY + 12);
        ctx.lineTo(ax + 62, topY + 12);
        ctx.lineTo(ax + 66, h);
        ctx.lineTo(ax + 42, h);
        ctx.closePath();
        ctx.fill();

        // Sculpted semi-circular stone arch bridge spanning between piers (broken on alternating ruins!)
        ctx.beginPath();
        ctx.moveTo(ax - 68, topY);
        if (i % 2 === 0) {
          ctx.lineTo(ax + 68, topY);
        } else {
          // Weathered stepped ruin top edge
          ctx.lineTo(ax - 12, topY);
          ctx.lineTo(ax - 4, topY + 10);
          ctx.lineTo(ax + 18, topY + 7);
          ctx.lineTo(ax + 26, topY - 3);
          ctx.lineTo(ax + 68, topY);
        }
        ctx.lineTo(ax + 64, topY + 46);
        ctx.lineTo(ax + 44, topY + 46);
        ctx.arc(ax, topY + 46, 44, 0, Math.PI, true);
        ctx.lineTo(ax - 64, topY + 46);
        ctx.closePath();
        ctx.fill();

        // Subtle cool sunlit top rim edge
        ctx.fillStyle = 'rgba(138, 228, 202, 0.11)';
        ctx.fillRect(ax - 66, topY, i % 2 === 0 ? 132 : 52, 2);
      }
    } else if (theme.id === 'crystal') {
      // Towering glowing distant crystal spire clusters
      for (let i = 0; i < 6; i++) {
        const cx = ((((i * 310 - parallax) % span) + span) % span) - 140;
        const ch = 160 + (i % 3) * 65;
        const cw = 26 + (i % 2) * 14;
        const g = ctx.createLinearGradient(cx, baseY - ch, cx, baseY);
        g.addColorStop(0, 'rgba(94, 234, 212, 0.24)');
        g.addColorStop(0.55, 'rgba(56, 48, 120, 0.42)');
        g.addColorStop(1, 'rgba(14, 14, 38, 0.72)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx, baseY - ch);
        ctx.lineTo(cx + cw * 0.7, baseY - ch * 0.72);
        ctx.lineTo(cx + cw, baseY + 40);
        ctx.lineTo(cx - cw, baseY + 40);
        ctx.lineTo(cx - cw * 0.65, baseY - ch * 0.76);
        ctx.closePath();
        ctx.fill();
      }
    } else if (theme.id === 'glacier') {
      // Shimmering vertical Aurora Borealis ribbon curtains in high glacier sky!
      for (let i = 0; i < 3; i++) {
        const ax = ((((i * 460 - cam.x * 0.08) % (w + 460)) + (w + 460)) % (w + 460)) - 120;
        const aGrad = ctx.createLinearGradient(ax, 30, ax + 140, h * 0.52);
        aGrad.addColorStop(0, 'rgba(94, 242, 214, 0)');
        aGrad.addColorStop(0.45, `rgba(94, 242, 214, ${0.11 + Math.sin(time * 0.9 + i) * 0.04})`);
        aGrad.addColorStop(0.75, 'rgba(120, 180, 255, 0.06)');
        aGrad.addColorStop(1, 'rgba(120, 180, 255, 0)');
        ctx.fillStyle = aGrad;
        ctx.beginPath();
        ctx.moveTo(ax, 25);
        ctx.bezierCurveTo(ax + 85, h * 0.18, ax - 35, h * 0.34, ax + 110, h * 0.54);
        ctx.lineTo(ax + 240, h * 0.54);
        ctx.bezierCurveTo(ax + 95, h * 0.34, ax + 215, h * 0.18, ax + 130, 25);
        ctx.closePath();
        ctx.fill();
      }
    } else if (theme.id === 'volcano') {
      // Colossal ancient furnace pillars & hanging foundry chains
      ctx.fillStyle = 'rgba(26, 10, 8, 0.62)';
      for (let i = 0; i < 5; i++) {
        const fx = ((((i * 380 - parallax) % span) + span) % span) - 160;
        ctx.fillRect(fx - 26, 0, 52, h);
        // Glowing distant furnace slit
        const pulse = 0.25 + 0.12 * Math.sin(time * 2.4 + i * 1.9);
        ctx.fillStyle = `rgba(255, 118, 42, ${pulse})`;
        ctx.fillRect(fx - 6, baseY - 190, 12, 85);
        ctx.fillStyle = 'rgba(26, 10, 8, 0.62)';
      }
    } else if (theme.id === 'sakura') {
      // Distant silhouetted mountain Torii gates against twilight sky
      ctx.fillStyle = 'rgba(34, 15, 34, 0.58)';
      for (let i = 0; i < 4; i++) {
        const tx = ((((i * 440 - parallax) % span) + span) % span) - 160;
        const ty = baseY - 170 - (i % 2) * 35;
        ctx.fillRect(tx - 42, ty + 16, 11, 210);
        ctx.fillRect(tx + 31, ty + 16, 11, 210);
        // Sweeping top kasagi beam
        ctx.beginPath();
        ctx.moveTo(tx - 64, ty + 6);
        ctx.quadraticCurveTo(tx, ty + 17, tx + 64, ty + 6);
        ctx.lineTo(tx + 58, ty + 20);
        ctx.quadraticCurveTo(tx, ty + 27, tx - 58, ty + 20);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(tx - 50, ty + 34, 100, 8);
      }
    } else if (theme.id === 'abyss') {
      // Floating fractured obsidian monoliths with faint magenta sigil rings
      for (let i = 0; i < 5; i++) {
        const ox = ((((i * 390 - parallax) % span) + span) % span) - 160;
        const oy = h * 0.44 + Math.sin(time * 0.7 + i * 2.1) * 14 + (i % 2) * 45;
        ctx.fillStyle = 'rgba(12, 6, 24, 0.68)';
        ctx.beginPath();
        ctx.moveTo(ox, oy - 95);
        ctx.lineTo(ox + 22, oy - 35);
        ctx.lineTo(ox + 15, oy + 95);
        ctx.lineTo(ox - 16, oy + 85);
        ctx.lineTo(ox - 24, oy - 28);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(244, 63, 130, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(ox, oy - 12, 46, 14, -0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (theme.id === 'desert') {
      // Towering distant golden-amber pyramids & carved temple obelisks
      for (let i = 0; i < 4; i++) {
        const px = ((((i * 440 - parallax) % span) + span) % span) - 180;
        const pH = 200 + (i % 2) * 70;
        const pW = pH * 1.18;
        const pyTop = baseY - pH + 35;
        // Shadowed left pyramid face
        ctx.fillStyle = 'rgba(58, 22, 16, 0.56)';
        ctx.beginPath();
        ctx.moveTo(px, pyTop);
        ctx.lineTo(px - pW * 0.62, h);
        ctx.lineTo(px + pW * 0.08, h);
        ctx.closePath();
        ctx.fill();
        // Sun-kissed amber right pyramid face
        const sunFace = ctx.createLinearGradient(px, pyTop, px + pW * 0.5, baseY + 80);
        sunFace.addColorStop(0, 'rgba(218, 124, 48, 0.34)');
        sunFace.addColorStop(0.7, 'rgba(104, 42, 22, 0.44)');
        sunFace.addColorStop(1, 'rgba(58, 22, 16, 0.14)');
        ctx.fillStyle = sunFace;
        ctx.beginPath();
        ctx.moveTo(px, pyTop);
        ctx.lineTo(px + pW * 0.6, h);
        ctx.lineTo(px + pW * 0.08, h);
        ctx.closePath();
        ctx.fill();

        // Companion carved sandstone obelisk with faint turquoise temple band
        const ox = px + pW * 0.42;
        const oTop = baseY - 195 + (i % 2) * 28;
        ctx.fillStyle = 'rgba(48, 18, 14, 0.62)';
        ctx.beginPath();
        ctx.moveTo(ox, oTop - 22);
        ctx.lineTo(ox + 13, oTop);
        ctx.lineTo(ox + 18, h);
        ctx.lineTo(ox - 18, h);
        ctx.lineTo(ox - 13, oTop);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(72, 234, 222, 0.22)';
        ctx.fillRect(ox - 9, oTop + 34, 18, 4);
        ctx.fillRect(ox - 7, oTop + 44, 14, 3);
      }
    } else if (theme.id === 'bamboo') {
      // Misty Guilin layered bamboo stalks & tiered ink-wash mountain pavilions (飞檐亭阁)
      for (let i = 0; i < 8; i++) {
        const bx = ((((i * 220 - parallax * 0.92) % span) + span) % span) - 120;
        const sway = Math.sin(time * 0.75 + i * 1.4) * 7;
        const bw = 7 + (i % 3) * 3;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(16, 46, 42, 0.46)' : 'rgba(24, 68, 60, 0.34)';
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.5, h);
        ctx.quadraticCurveTo(bx + sway * 0.5 - bw * 0.4, h * 0.48, bx + sway - bw * 0.3, 18);
        ctx.lineTo(bx + sway + bw * 0.3, 18);
        ctx.quadraticCurveTo(bx + sway * 0.5 + bw * 0.4, h * 0.48, bx + bw * 0.5, h);
        ctx.closePath();
        ctx.fill();

        // Crisp bamboo segment nodes + delicate ink-wash leaf fans
        ctx.fillStyle = 'rgba(162, 242, 206, 0.14)';
        for (let seg = 1; seg <= 5; seg++) {
          const sy = h - seg * 112;
          if (sy < 30) break;
          const sx = bx + sway * (1 - sy / h);
          ctx.fillRect(sx - bw * 0.65, sy, bw * 1.3, 2);
        }
      }
      // Distant silhouetted tiered mountain pavilions emerging from mist
      ctx.fillStyle = 'rgba(12, 34, 34, 0.54)';
      for (let i = 0; i < 3; i++) {
        const px = ((((i * 560 + 180 - parallax * 0.85) % span) + span) % span) - 180;
        const py = baseY - 155 - (i % 2) * 38;
        ctx.fillRect(px - 22, py + 30, 44, 150);
        // Upper & lower sweeping upturned pagoda eaves
        for (let tier = 0; tier < 2; tier++) {
          const ty = py + tier * 36;
          const ew = 44 + tier * 18;
          ctx.beginPath();
          ctx.moveTo(px - ew, ty + 16);
          ctx.quadraticCurveTo(px, ty - 8, px + ew, ty + 16);
          ctx.lineTo(px + ew * 0.72, ty + 24);
          ctx.lineTo(px - ew * 0.72, ty + 24);
          ctx.closePath();
          ctx.fill();
        }
        // Subtle warm paper-lantern window gleam inside pavilion
        ctx.fillStyle = 'rgba(255, 228, 138, 0.26)';
        ctx.fillRect(px - 6, py + 62, 12, 16);
        ctx.fillStyle = 'rgba(12, 34, 34, 0.54)';
      }
    } else if (theme.id === 'neon') {
      // Towering distant cyberpunk skyscrapers with glowing window grids & vertical neon sign strips
      for (let i = 0; i < 7; i++) {
        const sx = ((((i * 255 - parallax) % span) + span) % span) - 140;
        const sw = 72 + (i % 3) * 28;
        const sh = 240 + ((i * 53) % 150);
        const topY = baseY - sh + 90;
        ctx.fillStyle = 'rgba(10, 12, 34, 0.78)';
        ctx.fillRect(sx - sw * 0.5, topY, sw, h - topY);

        // Glowing top cyber edge + rooftop antenna beacon
        const isCyan = i % 2 === 0;
        ctx.fillStyle = isCyan ? 'rgba(56, 238, 255, 0.34)' : 'rgba(244, 114, 182, 0.34)';
        ctx.fillRect(sx - sw * 0.5, topY, sw, 2.5);
        ctx.fillStyle = 'rgba(16, 20, 48, 0.8)';
        ctx.fillRect(sx - 2, topY - 38, 4, 38);
        const blink = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * 3.4 + i * 1.7));
        ctx.fillStyle = `rgba(251, 113, 133, ${blink})`;
        ctx.beginPath();
        ctx.arc(sx, topY - 40, 3, 0, Math.PI * 2);
        ctx.fill();

        // Lit skyscraper window grids
        for (let wy = topY + 14; wy < baseY + 50; wy += 16) {
          for (let wx = sx - sw * 0.38; wx < sx + sw * 0.34; wx += 14) {
            if ((((Math.floor(wx) * 13) ^ (Math.floor(wy) * 7) ^ i) & 3) === 0) {
              ctx.fillStyle =
                ((wy + i) & 1) === 0
                  ? 'rgba(56, 232, 255, 0.24)'
                  : 'rgba(244, 114, 182, 0.22)';
              ctx.fillRect(wx, wy, 7, 5);
            }
          }
        }

        // Vertical holographic neon billboard strip on alternating towers
        if (i % 2 === 1) {
          const pulse = 0.28 + 0.14 * Math.sin(time * 2.8 + i);
          ctx.fillStyle = `rgba(56, 242, 255, ${pulse})`;
          ctx.fillRect(sx + sw * 0.5 - 8, topY + 26, 5, 76);
        }
      }
    } else if (theme.id === 'reef') {
      // Sunken Atlantean fluted marble columns, broken underwater arches & swaying silhouette giant kelp
      for (let i = 0; i < 5; i++) {
        const rx = ((((i * 370 - parallax) % span) + span) % span) - 160;
        const colH = 210 + (i % 3) * 48;
        const topY = baseY - colH + 45;
        const colGrad = ctx.createLinearGradient(0, topY, 0, h);
        colGrad.addColorStop(0, 'rgba(18, 78, 108, 0.52)');
        colGrad.addColorStop(0.65, 'rgba(10, 48, 76, 0.44)');
        colGrad.addColorStop(1, 'rgba(6, 28, 52, 0.14)');
        ctx.fillStyle = colGrad;

        // Twin fluted Atlantean pillars + broken pediment beam
        ctx.fillRect(rx - 44, topY + 14, 18, h - topY);
        ctx.fillRect(rx + 26, topY + 14, 18, h - topY);
        ctx.fillRect(rx - 50, topY + 8, 30, 8);
        ctx.fillRect(rx + 20, topY + 8, 30, 8);
        if (i % 2 === 0) {
          ctx.fillRect(rx - 56, topY - 4, 112, 13);
          ctx.fillStyle = 'rgba(134, 248, 242, 0.16)';
          ctx.fillRect(rx - 54, topY - 4, 108, 2.5);
        }

        // Swaying giant underwater kelp frond silhouette beside ruin
        const kx = rx + 76;
        const sway = Math.sin(time * 1.15 + i * 1.6) * 18;
        ctx.strokeStyle = 'rgba(16, 108, 118, 0.38)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(kx, h);
        ctx.quadraticCurveTo(kx + sway, h * 0.62, kx - sway * 0.6, topY + 35);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Biome sky celestial focal art: subtle twinkling cavern stars, sakura crescent moon,
   * abyssal crimson eclipse ring, or warm emerald sunlit cavern skylight!
   */
  private drawBiomeCelestials(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cam: Camera,
    time: number,
    theme: BiomeTheme
  ): void {
    ctx.save();
    // Subtle twinkling stars in high skies for crystal / glacier / sakura / abyss / neon
    if (theme.id !== 'volcano' && theme.id !== 'desert' && theme.id !== 'reef' && theme.id !== 'bamboo') {
      const starCount = theme.id === 'emerald' ? 18 : 34;
      for (let i = 0; i < starCount; i++) {
        const sx = ((((i * 197.3 - cam.x * 0.03) % w) + w) % w);
        const sy = 26 + ((i * 79.1) % (h * 0.48));
        const tw = 0.22 + 0.35 * (0.5 + 0.5 * Math.sin(time * (1.8 + (i % 4) * 0.6) + i * 2.1));
        ctx.fillStyle = `rgba(235, 246, 255, ${tw})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 5 === 0 ? 1.6 : 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (theme.id === 'sakura') {
      // Painterly luminous twilight crescent moon positioned to gleam right through cavern arches!
      const mx = w * 0.74 - cam.x * 0.018;
      const my = h * 0.34;
      const halo = ctx.createRadialGradient(mx, my, 14, mx, my, 125);
      halo.addColorStop(0, 'rgba(255, 210, 224, 0.28)');
      halo.addColorStop(0.5, 'rgba(255, 160, 190, 0.08)');
      halo.addColorStop(1, 'rgba(255, 160, 190, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 125, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 240, 228, 0.86)';
      ctx.beginPath();
      ctx.arc(mx, my, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.skyStops[1];
      ctx.beginPath();
      ctx.arc(mx + 12, my - 7, 29, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.id === 'abyss') {
      // Colossal brooding crimson solar eclipse in the abyssal sky!
      const ex = w * 0.72 - cam.x * 0.02;
      const ey = h * 0.25;
      const corona = ctx.createRadialGradient(ex, ey, 34, ex, ey, 140);
      corona.addColorStop(0, 'rgba(255, 64, 120, 0.42)');
      corona.addColorStop(0.42, 'rgba(180, 24, 96, 0.14)');
      corona.addColorStop(1, 'rgba(180, 24, 96, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(ex, ey, 140, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090412';
      ctx.beginPath();
      ctx.arc(ex, ey, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 118, 164, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (theme.id === 'emerald') {
      // Soft glowing sunlit upper-right cavern opening bloom
      const sx = w * 0.72;
      const sy = h * 0.16;
      const sun = ctx.createRadialGradient(sx, sy, 12, sx, sy, 260);
      sun.addColorStop(0, 'rgba(198, 252, 232, 0.14)');
      sun.addColorStop(0.5, 'rgba(120, 215, 200, 0.05)');
      sun.addColorStop(1, 'rgba(120, 215, 200, 0)');
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(sx, sy, 260, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.id === 'volcano') {
      // Rising fiery caldera horizon glow along bottom of background sky
      const vGlow = ctx.createLinearGradient(0, h * 0.55, 0, h);
      vGlow.addColorStop(0, 'rgba(255, 92, 24, 0)');
      vGlow.addColorStop(1, 'rgba(255, 86, 20, 0.24)');
      ctx.fillStyle = vGlow;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
    } else if (theme.id === 'desert') {
      // Blazing golden desert sun & warm dust-haze halo + sunset horizon glow
      const sx = w * 0.72 - cam.x * 0.015;
      const sy = h * 0.30;
      const halo = ctx.createRadialGradient(sx, sy, 18, sx, sy, 205);
      halo.addColorStop(0, 'rgba(255, 240, 172, 0.52)');
      halo.addColorStop(0.32, 'rgba(255, 178, 72, 0.24)');
      halo.addColorStop(0.7, 'rgba(220, 108, 42, 0.08)');
      halo.addColorStop(1, 'rgba(220, 108, 42, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, 205, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 246, 198, 0.90)';
      ctx.beginPath();
      ctx.arc(sx, sy, 42, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.id === 'bamboo') {
      // Pale ink-wash jade mountain moon softly veiled by drifting cloud ribbons
      const mx = w * 0.68 - cam.x * 0.014;
      const my = h * 0.26;
      const halo = ctx.createRadialGradient(mx, my, 16, mx, my, 155);
      halo.addColorStop(0, 'rgba(224, 255, 240, 0.34)');
      halo.addColorStop(0.55, 'rgba(144, 224, 196, 0.11)');
      halo.addColorStop(1, 'rgba(144, 224, 196, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 155, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(242, 255, 248, 0.82)';
      ctx.beginPath();
      ctx.arc(mx, my, 34, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.id === 'neon') {
      // Sweeping twin cyber searchlights & magenta-cyan midnight skyline horizon glow
      const hGlow = ctx.createLinearGradient(0, h * 0.52, 0, h);
      hGlow.addColorStop(0, 'rgba(244, 114, 182, 0)');
      hGlow.addColorStop(0.7, 'rgba(139, 92, 246, 0.14)');
      hGlow.addColorStop(1, 'rgba(56, 232, 255, 0.22)');
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, h * 0.52, w, h * 0.48);

      for (let i = 0; i < 2; i++) {
        const baseX = w * (i === 0 ? 0.28 : 0.76);
        const angle = Math.sin(time * (0.42 + i * 0.18) + i * 2.2) * 0.36;
        const tipX = baseX + Math.sin(angle) * h * 1.1;
        const beamGrad = ctx.createLinearGradient(baseX, h, tipX, 0);
        beamGrad.addColorStop(0, i === 0 ? 'rgba(56, 238, 255, 0.14)' : 'rgba(244, 114, 182, 0.13)');
        beamGrad.addColorStop(1, 'rgba(56, 238, 255, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(baseX - 18, h);
        ctx.lineTo(baseX + 18, h);
        ctx.lineTo(tipX + 75, 0);
        ctx.lineTo(tipX - 75, 0);
        ctx.closePath();
        ctx.fill();
      }
    } else if (theme.id === 'reef') {
      // Rippling sunlit ocean-surface caustic shimmer canopy along the top of the deep sea!
      const surf = ctx.createLinearGradient(0, 0, 0, h * 0.36);
      surf.addColorStop(0, 'rgba(164, 255, 248, 0.34)');
      surf.addColorStop(0.45, 'rgba(64, 222, 232, 0.12)');
      surf.addColorStop(1, 'rgba(16, 132, 164, 0)');
      ctx.fillStyle = surf;
      ctx.fillRect(0, 0, w, h * 0.36);

      ctx.strokeStyle = 'rgba(198, 255, 252, 0.24)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const wy = 24 + Math.sin(x * 0.022 + time * 1.8) * 7 + Math.cos(x * 0.048 - time * 1.3) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Mid-ground atmospheric depth layer drawn behind foreground terrain:
   * - Soft distant hanging vine/chain silhouettes
   * - Warm twinkling distant ruin fireflies
   * - Rising luminous mist bank hovering smoothly over water/lava surface
   */
  private drawMidgroundAtmosphere(
    ctx: CanvasRenderingContext2D,
    course: CourseData,
    cam: Camera,
    minX: number,
    maxX: number,
    time: number,
    theme: BiomeTheme
  ): void {
    const waterY = course.terrain.waterLevel;
    const [gr, gg, gb] = theme.fallGlowRgb;
    ctx.save();

    // 1. Rising luminous shoreline mist hovering right above water/lava surface
    const mistH = 128;
    const mistGrad = ctx.createLinearGradient(0, waterY - mistH, 0, waterY + 18);
    mistGrad.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0)`);
    mistGrad.addColorStop(0.65, `rgba(${gr}, ${gg}, ${gb}, ${theme.liquidKind === 'lava' ? 0.16 : 0.11})`);
    mistGrad.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, ${theme.liquidKind === 'lava' ? 0.28 : 0.18})`);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(minX - 60, waterY - mistH, maxX - minX + 120, mistH + 18);

    // Soft drifting low mist clouds rolling along waterline
    for (let i = 0; i < 10; i++) {
      const mx = ((i * 340 + time * 11) % (course.terrain.width + 400)) - 200;
      if (mx + 200 < minX || mx - 200 > maxX) continue;
      const my = waterY - 26 - (i % 3) * 18 + Math.sin(time * 0.7 + i) * 6;
      const rx = 140 + (i % 3) * 45;
      const ry = 32 + (i % 2) * 12;
      const puff = ctx.createRadialGradient(mx, my, 4, mx, my, rx);
      puff.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0.10)`);
      puff.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Distant softly glowing sanctuary firefly orbs hovering in mid-background air
    const [lr, lg, lb] = theme.godRayColor;
    for (let i = 0; i < 12; i++) {
      const fx = ((i * 310 + 140 + cam.x * 0.22) % course.terrain.width);
      if (fx < minX - 40 || fx > maxX + 40) continue;
      const fy = 260 + ((i * 173) % Math.max(200, waterY - 360)) + Math.sin(time * 0.9 + i * 2.1) * 16;
      const pulse = 0.25 + 0.25 * Math.sin(time * 2.4 + i * 1.7);
      const orb = ctx.createRadialGradient(fx, fy, 1, fx, fy, 18);
      orb.addColorStop(0, `rgba(${lr}, ${lg}, ${lb}, ${pulse * 0.95})`);
      orb.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, 0)`);
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(fx, fy, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * TRUE ADDITIVE ('lighter') BLOOM PASS — the secret behind Ori & Hollow Knight luminous magic!
   * Spills realistic atmospheric light across rock edges around lanterns, stars, boost rings,
   * checkpoints, finish braziers, and casts a subtle warm hero aura in dark caverns.
   */
  private drawAdditiveBloomPass(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    minX: number,
    maxX: number,
    theme: BiomeTheme
  ): void {
    const { course, worm, interactive, timeSec, activeCheckpointId } = state;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const drawBloom = (x: number, y: number, r: number, rgb: string, alpha: number) => {
      if (x + r < minX || x - r > maxX) return;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      g.addColorStop(0.45, `rgba(${rgb}, ${alpha * 0.36})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    // 1. Subtle warm hero ambient cavern light (stronger when flying fast!)
    const spd = Math.hypot(worm.vel.x, worm.vel.y);
    const heroBloomAlpha = spd > 420 ? 0.22 : 0.11;
    const heroBloomRgb = spd > 460 ? '255, 206, 108' : '255, 198, 178';
    drawBloom(worm.pos.x, worm.pos.y, spd > 420 ? 78 : 54, heroBloomRgb, heroBloomAlpha);

    // 2. Flickering cavern lanterns spilling warm golden bloom onto terrain!
    for (const l of course.lanterns) {
      const flick = 0.9 + Math.sin(timeSec * 8 + l.x * 0.1) * 0.1;
      const ly = l.hanging ? l.y + (l.chainLen ?? 32) : l.y - 23;
      const lx = l.hanging ? l.x + Math.sin(timeSec * 1.6 + l.x * 0.04) * 3 : l.x + 8;
      drawBloom(lx, ly, 86 * flick, l.color ? '110, 235, 255' : '255, 180, 72', 0.24 * flick);
    }

    // 3. Collectible Golden Star Crystals (radiant solar bloom!)
    for (const s of interactive.stars) {
      if (s.collected) continue;
      const bob = Math.sin(timeSec * 3.8 + s.id * 1.9) * 4.5;
      const pulse = 0.88 + 0.12 * Math.sin(timeSec * 5 + s.id);
      drawBloom(s.x, s.y + bob, 48 * pulse, '255, 224, 96', 0.30 * pulse);
    }

    // 4. Wind Boost Rings (luminous arcane cyan energy bloom!)
    for (const r of interactive.rings) {
      const surge = r.pulseAnim > 0.05 ? 1.45 : 1.0;
      drawBloom(r.x, r.y, r.radius * 1.85 * surge, r.pulseAnim > 0.05 ? '255, 240, 140' : '64, 224, 255', 0.22 * surge);
    }

    // 5. Activated Waystone Checkpoints & Finish Sanctum Braziers
    for (const cp of course.checkpoints) {
      const reached = state.visitedCheckpointIds
        ? state.visitedCheckpointIds.has(cp.id)
        : activeCheckpointId >= cp.id;
      if (reached) {
        drawBloom(cp.pos.x, cp.pos.y - 54, 62, '78, 236, 255', 0.24);
      }
    }
    const fFlick = 0.92 + Math.sin(timeSec * 12) * 0.08;
    drawBloom(course.finishPos.x, course.finishPos.y - 46, 108 * fFlick, '255, 198, 72', 0.26);

    // 6. Subtle lava/astral/neon floor bounce bloom along waterline for dark glowing biomes
    if (theme.liquidKind === 'lava' || theme.liquidKind === 'astral' || theme.liquidKind === 'neon_pool') {
      const [fr, fg, fb] = theme.fallGlowRgb;
      const waterY = course.terrain.waterLevel;
      const g = ctx.createLinearGradient(0, waterY - 85, 0, waterY + 12);
      g.addColorStop(0, `rgba(${fr}, ${fg}, ${fb}, 0)`);
      g.addColorStop(1, `rgba(${fr}, ${fg}, ${fb}, 0.14)`);
      ctx.fillStyle = g;
      ctx.fillRect(minX, waterY - 85, maxX - minX, 97);
    }

    ctx.restore();
  }

  private drawAmbientWeather(
    ctx: CanvasRenderingContext2D,
    course: CourseData,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    time: number,
    theme: BiomeTheme
  ): void {
    const worldW = course.terrain.width;
    const worldH = course.terrain.waterLevel;
    const colors = theme.weatherColors;
    // A canvas globalAlpha assignment replaces the previous value. Apply the
    // layer opacity at each draw and never leave a negative flicker value.
    const opacity = this.reduceMotion?.matches ? 0.28 : 0.68;

    ctx.save();
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      let x = m.x % worldW;
      let y = m.y % worldH;

      if (theme.weatherKind === 'snow') {
        x = (x + Math.sin(time * 0.9 + m.phase) * 32 - time * 10 + worldW * 4) % worldW;
        y = (y + time * (m.speed * 1.5)) % worldH;
      } else if (theme.weatherKind === 'ember' || theme.weatherKind === 'void') {
        x = (x + Math.sin(time * 1.6 + m.phase) * 28 + worldW * 4) % worldW;
        y = ((y - time * (m.speed * 1.8)) % worldH + worldH) % worldH;
      } else if (theme.weatherKind === 'bubble') {
        x = (x + Math.sin(time * 1.3 + m.phase) * 20 + worldW * 4) % worldW;
        y = ((y - time * (m.speed * 1.45)) % worldH + worldH) % worldH;
      } else if (theme.weatherKind === 'petal' || theme.weatherKind === 'leaf') {
        x = (x + time * 28 + Math.sin(time * 1.4 + m.phase) * 24) % worldW;
        y = (y + time * (m.speed * 1.25)) % worldH;
      } else if (theme.weatherKind === 'sand') {
        x = (x + time * (m.speed * 3.8)) % worldW;
        y = (y + time * (m.speed * 0.55) + Math.sin(time * 1.8 + m.phase) * 14) % worldH;
      } else if (theme.weatherKind === 'rain') {
        x = ((x - time * (m.speed * 2.2)) % worldW + worldW) % worldW;
        y = (y + time * (m.speed * 7.5)) % worldH;
      } else {
        // Firefly / bioluminescent spore gentle float
        x = x + Math.sin(time * 0.45 + m.phase) * 26;
        y = y + Math.cos(time * 0.35 + m.phase * 1.3) * 18;
      }

      if (x < minX || x > maxX || y < minY || y > maxY) continue;

      const color = colors[i % colors.length];
      ctx.fillStyle = color;

      if (theme.weatherKind === 'petal') {
        // Spinning fluttering cherry blossom petal!
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 2.2 + m.phase);
        ctx.globalAlpha = opacity * 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.r * 1.7, m.r * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (theme.weatherKind === 'leaf') {
        // Slender spinning celadon bamboo leaf blade!
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 1.7 + m.phase);
        ctx.globalAlpha = opacity * 0.84;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.r * 2.5, m.r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (theme.weatherKind === 'rain') {
        // Crisp diagonal electric cyberpunk neon rain streak!
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = opacity * 0.68;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4.5, y + 15 + m.r * 3.5);
        ctx.stroke();
      } else if (theme.weatherKind === 'sand') {
        // Shimmering desert sand-spark wind streak
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.globalAlpha = opacity * (0.52 + 0.35 * Math.sin(time * 4 + m.phase));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 7 + m.r * 2.2, y + 1.4);
        ctx.stroke();
      } else if (theme.weatherKind === 'bubble') {
        // Rising translucent iridescent pearl ocean bubble!
        const br = Math.max(1.8, m.r * 1.25);
        ctx.globalAlpha = opacity * 0.68;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(x, y, br, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.beginPath();
        ctx.arc(x - br * 0.32, y - br * 0.32, Math.max(0.6, br * 0.28), 0, Math.PI * 2);
        ctx.fill();
      } else if (theme.weatherKind === 'ember' || theme.weatherKind === 'void') {
        const twinkle = 0.55 + 0.45 * Math.sin(time * 5 + m.phase);
        ctx.globalAlpha = opacity * Math.max(0, twinkle);
        ctx.beginPath();
        ctx.arc(x, y, m.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const twinkle = theme.weatherKind === 'snow' ? 0.82 : 0.45 + 0.55 * Math.sin(time * 2.1 + m.phase);
        ctx.globalAlpha = opacity * Math.max(0, twinkle);
        ctx.beginPath();
        ctx.arc(x, y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawTerrainDecor(
    ctx: CanvasRenderingContext2D,
    decor: TerrainDecor[],
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    time: number
  ): void {
    ctx.save();
    for (const d of decor) {
      if (d.x < minX || d.x > maxX || d.y < minY || d.y > maxY) continue;
      const sway = Math.sin(time * 2.3 + d.phase) * 2.6;

      if (d.kind === 'grass') {
        // Lush 4-blade tapered painterly grass tuft (shadow blade + vibrant mid blades + sunlit tip!)
        const s = d.size;
        ctx.lineCap = 'round';
        // Back shadow blades
        ctx.strokeStyle = d.secondaryColor || '#267838';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(d.x - 4, d.y + 1.5);
        ctx.quadraticCurveTo(d.x - 6 + sway * 0.5, d.y - s * 0.55, d.x - 7.5 + sway, d.y - s * 0.82);
        ctx.moveTo(d.x + 3.5, d.y + 1.5);
        ctx.quadraticCurveTo(d.x + 5.5 + sway * 0.5, d.y - s * 0.5, d.x + 7 + sway * 0.9, d.y - s * 0.78);
        ctx.stroke();

        // Foreground bright sunlit blades
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(d.x - 1.5, d.y + 1);
        ctx.quadraticCurveTo(d.x - 2.5 + sway * 0.6, d.y - s * 0.65, d.x - 3.5 + sway * 1.05, d.y - s * 1.08);
        ctx.moveTo(d.x + 1.2, d.y + 1);
        ctx.quadraticCurveTo(d.x + 2 + sway * 0.55, d.y - s * 0.58, d.x + 3.2 + sway * 0.95, d.y - s * 0.94);
        ctx.stroke();
      } else if (d.kind === 'fern') {
        // Lush arched botanical forest fern / mossy overhang cluster
        const s = d.size;
        const fSway = sway * 0.75;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          const tipX = d.x + side * (s * 0.95) + fSway;
          const tipY = d.y - s * 0.68;
          ctx.strokeStyle = side < 0 ? d.secondaryColor || d.color : d.color;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y + 1);
          ctx.quadraticCurveTo(d.x + side * s * 0.45, d.y - s * 0.85, tipX, tipY);
          ctx.stroke();

          // Tiny frond leaflets along each arching fern stem
          ctx.fillStyle = d.color;
          for (let k = 1; k <= 3; k++) {
            const t = k / 3.6;
            const lx = d.x + side * s * 0.9 * t + fSway * t;
            const ly = d.y - s * 0.72 * Math.sin(t * Math.PI * 0.68);
            ctx.beginPath();
            ctx.ellipse(lx, ly, 3.1 - k * 0.4, 1.5, side * -0.45, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (d.kind === 'root') {
        // Organic gnarled tapering tree roots dangling from floating crag undersides!
        const rSway = Math.sin(time * 1.1 + d.phase) * 1.8;
        const len = d.size;
        const midX = d.x + Math.sin(d.phase) * 6 + rSway * 0.4;
        const midY = d.y + len * 0.52;
        const endX = d.x + Math.cos(d.phase) * 9 + rSway;
        const endY = d.y + len;

        ctx.strokeStyle = d.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - 1);
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.stroke();

        // Secondary delicate forked root tendril
        ctx.strokeStyle = d.secondaryColor || d.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.quadraticCurveTo(
          midX + (d.phase % 2 > 1 ? 7 : -7),
          midY + len * 0.25,
          midX + (d.phase % 2 > 1 ? 10 : -10) + rSway,
          midY + len * 0.44
        );
        ctx.stroke();
      } else if (d.kind === 'flower') {
        const tipX = d.x + sway * 0.85;
        const tipY = d.y - d.size;
        ctx.strokeStyle = d.secondaryColor || '#56c746';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y + 1);
        ctx.quadraticCurveTo(d.x + sway * 0.4, d.y - d.size * 0.5, tipX, tipY);
        ctx.stroke();

        // Tiny bright wildflower blossom
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(tipX - 2, tipY, 1.8, 0, Math.PI * 2);
        ctx.arc(tipX + 2, tipY, 1.8, 0, Math.PI * 2);
        ctx.arc(tipX, tipY - 2, 1.8, 0, Math.PI * 2);
        ctx.arc(tipX, tipY + 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.arc(tipX, tipY, 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'vine') {
        const vSway = Math.sin(time * 1.6 + d.phase) * 4.5;
        const endX = d.x + vSway;
        const endY = d.y + d.size;
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.quadraticCurveTo(d.x + vSway * 0.45, d.y + d.size * 0.5, endX, endY);
        ctx.stroke();

        // Tiny vine leaves along hanging stem
        ctx.fillStyle = '#6fe376';
        const steps = Math.max(2, Math.floor(d.size / 11));
        for (let i = 1; i <= steps; i++) {
          const t = i / (steps + 0.5);
          const lx = d.x + vSway * t * t;
          const ly = d.y + d.size * t;
          const side = i % 2 === 0 ? 1 : -1;
          ctx.beginPath();
          ctx.ellipse(lx + side * 3, ly, 3.2, 1.6, side * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (d.kind === 'crystal') {
        // Supports both ceiling crystals (size > 0) and upright glowing floor clusters (size < 0)!
        const absS = Math.abs(d.size);
        const dirY = d.size >= 0 ? 1 : -1;
        const glowPulse = 0.24 + 0.12 * Math.sin(time * 3 + d.phase);
        const gx = d.x;
        const gy = d.y + dirY * absS * 0.45;
        const gr = absS * 1.9;
        // Soft radial bioluminescent halo (zero hard circle polka-dot edges!)
        const cGrad = ctx.createRadialGradient(gx, gy, 1, gx, gy, gr);
        cGrad.addColorStop(0, d.color);
        cGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = glowPulse;
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.92;
        ctx.fillStyle = d.color;
        // Main faceted shard + smaller side shard
        ctx.beginPath();
        ctx.moveTo(d.x - 3.4, d.y);
        ctx.lineTo(d.x + 0.8, d.y + dirY * absS);
        ctx.lineTo(d.x + 4.2, d.y);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(d.x - 5.5, d.y);
        ctx.lineTo(d.x - 4.2, d.y + dirY * absS * 0.65);
        ctx.lineTo(d.x - 1.5, d.y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.beginPath();
        ctx.moveTo(d.x - 1, d.y);
        ctx.lineTo(d.x + 0.5, d.y + dirY * absS * 0.78);
        ctx.lineTo(d.x + 1.8, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (d.kind === 'icicle') {
        // Translucent shimmering alpine icicle hanging from frozen ceiling
        const s = d.size;
        ctx.fillStyle = 'rgba(182, 240, 255, 0.82)';
        ctx.strokeStyle = 'rgba(72, 146, 186, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(d.x - 3.6, d.y);
        ctx.lineTo(d.x, d.y + s);
        ctx.lineTo(d.x + 3.6, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(d.x - 1.4, d.y);
        ctx.lineTo(d.x - 0.2, d.y + s * 0.78);
        ctx.lineTo(d.x + 0.8, d.y);
        ctx.closePath();
        ctx.fill();
      } else if (d.kind === 'mushroom') {
        const s = d.size;
        // Creamy stem
        ctx.fillStyle = d.secondaryColor || '#fff0d6';
        ctx.strokeStyle = '#331c1a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(d.x - s * 0.22, d.y - s * 0.72, s * 0.44, s * 0.82, 1.5);
        ctx.fill();
        ctx.stroke();

        // Cute dome cap
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y - s * 0.55, s * 0.56, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Tiny white mushroom spots
        ctx.fillStyle = 'rgba(255, 252, 240, 0.9)';
        ctx.beginPath();
        ctx.arc(d.x - s * 0.2, d.y - s * 0.78, s * 0.12, 0, Math.PI * 2);
        ctx.arc(d.x + s * 0.18, d.y - s * 0.72, s * 0.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'bush') {
        const s = d.size;
        const bSway = Math.sin(time * 1.9 + d.phase) * 0.8;
        // Soft ground contact shadow under bush
        ctx.fillStyle = 'rgba(8, 22, 16, 0.35)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y + 1, s * 0.95, s * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();

        // Rich shaded foliage puffs
        ctx.fillStyle = d.color;
        ctx.strokeStyle = '#122e1b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(d.x - s * 0.56 + bSway, d.y - s * 0.26, s * 0.46, 0, Math.PI * 2);
        ctx.arc(d.x + s * 0.56 + bSway, d.y - s * 0.24, s * 0.44, 0, Math.PI * 2);
        ctx.arc(d.x + bSway, d.y - s * 0.50, s * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Sunlit warm top leaf puff highlight + tiny bright berry/blossom accents
        ctx.fillStyle = d.secondaryColor || '#7ae868';
        ctx.beginPath();
        ctx.arc(d.x - s * 0.14 + bSway, d.y - s * 0.64, s * 0.30, 0, Math.PI * 2);
        ctx.arc(d.x + s * 0.32 + bSway, d.y - s * 0.44, s * 0.18, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff0a8';
        ctx.beginPath();
        ctx.arc(d.x - s * 0.35 + bSway, d.y - s * 0.36, 1.4, 0, Math.PI * 2);
        ctx.arc(d.x + s * 0.25 + bSway, d.y - s * 0.54, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawWaterfalls(
    ctx: CanvasRenderingContext2D,
    course: CourseData,
    water: WaterSystem,
    minX: number,
    maxX: number,
    time: number,
    theme: BiomeTheme
  ): void {
    const waterY = course.terrain.waterLevel;
    const [gr, gg, gb] = theme.fallGlowRgb;
    ctx.save();
    // Recessed background atmosphere: keep waterfalls/lavafalls clearly behind foreground terrain & hero
    ctx.globalAlpha = theme.liquidKind === 'lava' ? 0.54 : 0.45;

    for (const wf of course.waterfalls) {
      if (wf.x + wf.width * 2.5 < minX || wf.x - wf.width * 2.5 > maxX) continue;
      const fallH = waterY - wf.topY + 12;
      if (fallH <= 24) continue;

      const hw = wf.width * 0.5;

      // 1. Subtle recessed shadowed cave spout behind waterfall mouth
      ctx.fillStyle = 'rgba(7, 14, 24, 0.55)';
      ctx.beginPath();
      ctx.ellipse(wf.x, wf.topY + 3, hw * 1.18, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Soft biome bounce glow surrounding the falling column
      const colGlow = ctx.createLinearGradient(wf.x - hw * 2.2, 0, wf.x + hw * 2.2, 0);
      colGlow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0)`);
      colGlow.addColorStop(0.5, `rgba(${gr}, ${gg}, ${gb}, 0.12)`);
      colGlow.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
      ctx.fillStyle = colGlow;
      ctx.fillRect(wf.x - hw * 2.2, wf.topY, hw * 4.4, fallH);

      const steps = Math.max(8, Math.ceil(fallH / 22));
      const leftPts: Vec2[] = [];
      const rightPts: Vec2[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = wf.topY + t * fallH;
        const taper = 0.84 + t * 0.30;
        const rippleL =
          Math.sin(y * 0.032 - time * 8.2 + wf.x * 0.07) * (2.6 + t * 2.0) +
          Math.cos(y * 0.071 - time * 12.4) * 1.1;
        const rippleR =
          Math.sin(y * 0.035 - time * 7.8 + wf.x * 0.07 + 2.1) * (2.6 + t * 2.0) +
          Math.cos(y * 0.068 - time * 11.9) * 1.1;
        leftPts.push({ x: wf.x - hw * taper + rippleL, y });
        rightPts.push({ x: wf.x + hw * taper + rippleR, y });
      }

      const traceColumnPath = () => {
        ctx.beginPath();
        ctx.moveTo(leftPts[0].x, leftPts[0].y);
        for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
        for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
        ctx.closePath();
      };

      // 3. Cylindrical 3D-shaded translucent column
      ctx.save();
      traceColumnPath();
      const cylGrad = ctx.createLinearGradient(wf.x - hw * 1.15, 0, wf.x + hw * 1.15, 0);
      cylGrad.addColorStop(0, theme.fallEdgeColor);
      cylGrad.addColorStop(0.24, theme.fallMidColor);
      cylGrad.addColorStop(0.5, theme.fallCoreColor);
      cylGrad.addColorStop(0.76, theme.fallMidColor);
      cylGrad.addColorStop(1, theme.fallEdgeColor);
      ctx.fillStyle = cylGrad;
      ctx.fill();

      ctx.clip();

      // 4. Layered scrolling sinuous liquid curtains
      const speedMult = theme.liquidKind === 'lava' ? 0.68 : 1.0;
      const curtainSpecs = [
        { speed: 175 * speedMult, count: 3, width: wf.width * 0.24, color: theme.fallCoreColor, len: 92 },
        { speed: 265 * speedMult, count: 4, width: wf.width * 0.14, color: theme.fallFoamColor, len: 68 },
        { speed: 350 * speedMult, count: 5, width: wf.width * 0.08, color: theme.liquidFoamTop, len: 46 },
      ];

      for (let layer = 0; layer < curtainSpecs.length; layer++) {
        const sp = curtainSpecs[layer];
        const spacingY = sp.len * 1.85;
        const numRows = Math.ceil(fallH / spacingY) + 2;

        for (let col = 0; col < sp.count; col++) {
          const laneFrac = (col + 0.5) / sp.count - 0.5;
          const baseLaneX = wf.x + laneFrac * wf.width * 0.88;
          const phaseOffset = (col * 47.3 + layer * 89.1) % spacingY;

          for (let r = -1; r < numRows; r++) {
            const scrollY = ((time * sp.speed + phaseOffset) % spacingY) + r * spacingY;
            const y0 = wf.topY + scrollY - sp.len;
            const y1 = y0 + sp.len;
            if (y1 < wf.topY - 10 || y0 > waterY + 20) continue;

            const sway = Math.sin(y0 * 0.03 + col * 1.7 + layer) * 3.5;
            const ribGrad = ctx.createLinearGradient(0, y0, 0, y1);
            ribGrad.addColorStop(0, 'rgba(255,255,255,0)');
            ribGrad.addColorStop(0.28, sp.color);
            ribGrad.addColorStop(0.72, sp.color);
            ribGrad.addColorStop(1, 'rgba(255,255,255,0)');

            ctx.fillStyle = ribGrad;
            ctx.beginPath();
            ctx.ellipse(baseLaneX + sway, (y0 + y1) * 0.5, sp.width * 0.5, sp.len * 0.5, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 5. Tumbling foam / magma clusters
      const foamBands = 7;
      for (let i = 0; i < foamBands; i++) {
        const scroll = ((time * (210 * speedMult + (i % 3) * 35) + i * 97) % (fallH + 40));
        const fy = wf.topY + scroll - 20;
        const prog = Math.max(0, Math.min(1, (fy - wf.topY) / fallH));
        const fx = wf.x + Math.sin(i * 2.3 + prog * 4) * hw * 0.55;
        const fr = (4 + (i % 3) * 2.4) * (0.75 + prog * 0.65);
        ctx.fillStyle = theme.fallFoamColor;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.ellipse(fx, fy, fr * 1.15, fr * 1.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = theme.liquidKind === 'lava' ? 0.54 : 0.45;
      ctx.restore();

      // 6. Outer liquid rim sheen
      ctx.strokeStyle = theme.fallFoamColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(leftPts[0].x, leftPts[0].y);
      for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
      ctx.moveTo(rightPts[0].x, rightPts[0].y);
      for (let i = 1; i < rightPts.length; i++) ctx.lineTo(rightPts[i].x, rightPts[i].y);
      ctx.stroke();

      // 7. Tumbling crest lip at spout
      for (let k = -2; k <= 2; k++) {
        const puffX = wf.x + k * (hw * 0.38);
        const bob = Math.sin(time * 9 + k * 1.9 + wf.x) * 1.8;
        const r = 6.5 - Math.abs(k) * 0.9;
        ctx.fillStyle = theme.fallFoamColor;
        ctx.beginPath();
        ctx.ellipse(puffX, wf.topY + 4 + bob, r * 1.15, r * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const surfY = water.getSurfaceY(wf.x, time);
      const baseGlow = ctx.createRadialGradient(wf.x, surfY, 4, wf.x, surfY, wf.width * 1.9);
      baseGlow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0.42)`);
      baseGlow.addColorStop(0.55, `rgba(${gr}, ${gg}, ${gb}, 0.14)`);
      baseGlow.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
      ctx.fillStyle = baseGlow;
      ctx.beginPath();
      ctx.arc(wf.x, surfY, wf.width * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWaterfallPlungeMist(
    ctx: CanvasRenderingContext2D,
    course: CourseData,
    water: WaterSystem,
    minX: number,
    maxX: number,
    time: number,
    theme: BiomeTheme
  ): void {
    const [gr, gg, gb] = theme.fallGlowRgb;
    ctx.save();
    ctx.globalAlpha = 0.46;
    for (const wf of course.waterfalls) {
      if (wf.x + wf.width * 2.5 < minX || wf.x - wf.width * 2.5 > maxX) continue;
      const surfY = water.getSurfaceY(wf.x, time);
      const hw = wf.width * 0.55;

      for (let i = -2; i <= 2; i++) {
        const phase = time * 4.4 + i * 1.55 + wf.x * 0.03;
        const mx = wf.x + i * (hw * 0.62) + Math.sin(phase * 0.7) * 4;
        const my = surfY - 8 - (2 - Math.abs(i)) * 4 + Math.cos(phase) * 3;
        const mr = (18 - Math.abs(i) * 2.5) + Math.sin(phase * 1.2) * 3;
        const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
        mg.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0.50)`);
        mg.addColorStop(0.55, `rgba(${gr}, ${gg}, ${gb}, 0.18)`);
        mg.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = -3; i <= 3; i++) {
        const px = wf.x + i * (hw * 0.42);
        const py = water.getSurfaceY(px, time) - 1;
        const pulse = Math.sin(time * 10 + i * 2.1 + wf.x) * 2.2;
        const rx = 9 - Math.abs(i) * 1.2 + pulse * 0.4;
        const ry = 5 - Math.abs(i) * 0.6 + pulse * 0.25;
        ctx.fillStyle = theme.fallFoamColor;
        ctx.beginPath();
        ctx.ellipse(px, py, Math.max(3, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawTimberBeams(
    ctx: CanvasRenderingContext2D,
    course: CourseData,
    minX: number,
    maxX: number,
    theme: BiomeTheme
  ): void {
    ctx.save();
    ctx.globalAlpha = 0.56;
    for (const b of course.beams) {
      if (b.x + 60 < minX || b.x - 60 > maxX) continue;
      const hw = b.width / 2;

      ctx.fillStyle = theme.beamTint;
      ctx.fillRect(b.x - hw, b.topY, b.width, b.bottomY - b.topY);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(b.x - hw * 0.35, b.topY);
      ctx.lineTo(b.x - hw * 0.35, b.bottomY);
      ctx.moveTo(b.x + hw * 0.3, b.topY);
      ctx.lineTo(b.x + hw * 0.3, b.bottomY);
      ctx.stroke();

      ctx.strokeStyle = theme.beamTint;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(b.x - hw, b.topY + 46);
      ctx.lineTo(b.x - hw - 32, b.topY + 12);
      ctx.moveTo(b.x + hw, b.topY + 46);
      ctx.lineTo(b.x + hw + 32, b.topY + 12);
      ctx.stroke();

      ctx.fillStyle = 'rgba(20, 26, 40, 0.68)';
      ctx.fillRect(b.x - hw - 1.5, b.topY + 38, b.width + 3, 6);
      ctx.fillRect(b.x - hw - 1.5, b.bottomY - 34, b.width + 3, 6);
    }
    ctx.restore();
  }

  private drawArrowPosts(
    ctx: CanvasRenderingContext2D,
    course: CourseData,
    minX: number,
    maxX: number
  ): void {
    ctx.save();
    for (const a of course.arrows) {
      if (a.x + 40 < minX || a.x - 40 > maxX) continue;
      // Wooden post planted in turf
      ctx.fillStyle = '#6e472b';
      ctx.strokeStyle = '#26170e';
      ctx.lineWidth = 1.6;
      ctx.fillRect(a.x - 2.5, a.y - 26, 5, 28);
      ctx.strokeRect(a.x - 2.5, a.y - 26, 5, 28);

      // Painted directional arrow board
      ctx.save();
      ctx.translate(a.x, a.y - 20);
      ctx.rotate((a.angleDeg * Math.PI) / 180);
      ctx.fillStyle = '#c4864b';
      ctx.strokeStyle = '#2d1a0e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(6, -6);
      ctx.lineTo(15, 0);
      ctx.lineTo(6, 6);
      ctx.lineTo(-12, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright painted chevron on board
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -2.5);
      ctx.lineTo(2, 0);
      ctx.lineTo(-4, 2.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawLanterns(
    ctx: CanvasRenderingContext2D,
    course: CourseData,
    minX: number,
    maxX: number,
    time: number,
    theme: BiomeTheme
  ): void {
    ctx.save();
    for (const l of course.lanterns) {
      if (l.x + 120 < minX || l.x - 120 > maxX) continue;
      const flicker = 0.88 + Math.sin(time * 7.5 + l.x * 0.1) * 0.08 + Math.sin(time * 17 + l.y) * 0.04;
      const glowColor = l.color || theme.lanternDefaultColor;

      let lampX = l.x;
      let lampY = l.y - 22;

      if (l.hanging) {
        const chainLen = l.chainLen ?? 32;
        const sway = Math.sin(time * 1.6 + l.x * 0.04) * 3;
        lampX = l.x + sway;
        lampY = l.y + chainLen;

        // Iron hanging chain
        ctx.strokeStyle = '#263244';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(lampX, lampY - 7);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Cozy wooden lantern post
        ctx.strokeStyle = '#2a1a10';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(l.x, l.y + 2);
        ctx.lineTo(l.x, l.y - 30);
        ctx.lineTo(l.x + 8, l.y - 30);
        ctx.stroke();

        ctx.strokeStyle = '#754b2d';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        lampX = l.x + 8;
        lampY = l.y - 23;
      }

      // Warm radial glow halo illuminating nearby cavern rock!
      const haloR = 76 * flicker;
      const glow = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, haloR);
      glow.addColorStop(0, l.color ? 'rgba(130, 245, 255, 0.34)' : 'rgba(255, 206, 102, 0.36)');
      glow.addColorStop(0.45, l.color ? 'rgba(90, 210, 255, 0.12)' : 'rgba(255, 146, 56, 0.12)');
      glow.addColorStop(1, 'rgba(255, 146, 56, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lampX, lampY, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Iron lantern cage & glowing core
      ctx.fillStyle = '#242f40';
      ctx.fillRect(lampX - 4.5, lampY - 7, 9, 2.5);
      ctx.fillRect(lampX - 4, lampY + 5, 8, 2.2);

      ctx.fillStyle = glowColor;
      ctx.strokeStyle = '#242f40';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(lampX - 3.6, lampY - 4.8, 7.2, 10, 2);
      ctx.fill();
      ctx.stroke();

      // White-hot candle core
      ctx.fillStyle = '#fffef0';
      ctx.beginPath();
      ctx.arc(lampX, lampY, 1.8 * flicker, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDiegeticStartPrompt(ctx: CanvasRenderingContext2D, worm: WormBody, timeSec: number, prompt: string): void {
    const bob = Math.sin(timeSec * 3.8) * 3;
    const px = worm.pos.x + 28 * worm.facing;
    const py = worm.pos.y - 44 + bob;
    const pulse = 0.68 + 0.28 * Math.sin(timeSec * 4.2);

    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 10;

    // Subtle engraved key outline (no boxy background!)
    ctx.strokeStyle = 'rgba(255, 240, 178, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const half = Math.max(14, Math.ceil(ctx.measureText(prompt).width / 2) + 7);
    ctx.moveTo(px - half, py - 9);
    ctx.lineTo(px + half, py - 9);
    ctx.lineTo(px + half + 3, py);
    ctx.lineTo(px + half, py + 9);
    ctx.lineTo(px - half, py + 9);
    ctx.lineTo(px - half - 3, py);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#fff5cc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prompt, px, py + 0.5);
    ctx.restore();
  }

  private drawRaceMarkers(ctx: CanvasRenderingContext2D, state: RenderState, theme: BiomeTheme): void {
    const { course, timeSec, activeCheckpointId, finished } = state;

    // 1. Crafted Departure Torii Gate
    this.drawStartArch(ctx, course.spawn.x, course.spawn.y + 10, timeSec, theme);

    // 2. Ornate Waystone Checkpoint Shrines
    for (const cp of course.checkpoints) {
      const active = state.visitedCheckpointIds
        ? state.visitedCheckpointIds.has(cp.id)
        : activeCheckpointId >= cp.id;
      this.drawWaystoneCheckpoint(ctx, cp.pos.x, cp.pos.y + 10, `CP ${cp.id}`, timeSec, active, theme.accentHex);
    }

    // 3. Grand Dual-Brazier Victory Sanctum Gate
    this.drawFinishPortal(
      ctx,
      course.finishPos.x,
      course.finishPos.y + 10,
      course.finishRadius,
      timeSec,
      finished,
      state.finishLockLabel ?? null
    );
  }

  private drawStartArch(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    timeSec: number,
    theme: BiomeTheme
  ): void {
    ctx.save();
    const gx = x - 34;

    // Soft warm base glow on turf
    const glow = ctx.createRadialGradient(gx, groundY - 38, 4, gx, groundY - 38, 56);
    glow.addColorStop(0, 'rgba(255, 210, 110, 0.22)');
    glow.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, groundY - 38, 56, 0, Math.PI * 2);
    ctx.fill();

    // Stone pedestal bases
    ctx.fillStyle = '#2d3748';
    ctx.strokeStyle = '#101622';
    ctx.lineWidth = 1.8;
    ctx.fillRect(gx - 22, groundY - 8, 12, 10);
    ctx.strokeRect(gx - 22, groundY - 8, 12, 10);
    ctx.fillRect(gx + 10, groundY - 8, 12, 10);
    ctx.strokeRect(gx + 10, groundY - 8, 12, 10);

    // Twin lacquered vermilion-cedar Torii pillars
    const pillarGrad = ctx.createLinearGradient(gx - 20, 0, gx - 10, 0);
    pillarGrad.addColorStop(0, '#7c2529');
    pillarGrad.addColorStop(0.5, '#b8373b');
    pillarGrad.addColorStop(1, '#58171c');
    ctx.fillStyle = pillarGrad;
    ctx.fillRect(gx - 19, groundY - 64, 7, 57);
    ctx.strokeRect(gx - 19, groundY - 64, 7, 57);
    ctx.fillRect(gx + 12, groundY - 64, 7, 57);
    ctx.strokeRect(gx + 12, groundY - 64, 7, 57);

    // Lower crossbeam (nuki) with gold endcaps
    ctx.fillStyle = '#992b30';
    ctx.fillRect(gx - 25, groundY - 54, 50, 6);
    ctx.strokeRect(gx - 25, groundY - 54, 50, 6);

    // Sweeping curved top Torii beam (kasagi) with dark slate cap
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(gx - 34, groundY - 69);
    ctx.quadraticCurveTo(gx, groundY - 62, gx + 34, groundY - 69);
    ctx.lineTo(gx + 30, groundY - 61);
    ctx.quadraticCurveTo(gx, groundY - 56, gx - 30, groundY - 61);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central carved wooden tablet with glowing accent rune
    ctx.fillStyle = '#182230';
    ctx.fillRect(gx - 6, groundY - 60, 12, 14);
    ctx.strokeRect(gx - 6, groundY - 60, 12, 14);
    ctx.fillStyle = theme.accentHex;
    ctx.beginPath();
    ctx.arc(gx, groundY - 53, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Gently waving crimson-gold woven silk departure tassel
    const sway = Math.sin(timeSec * 3.8) * 3.2;
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.moveTo(gx - 12, groundY - 48);
    ctx.quadraticCurveTo(gx, groundY - 43 + sway * 0.4, gx + 12, groundY - 48);
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Waving departure pennant on right post
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#0d361c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx + 19, groundY - 52);
    ctx.quadraticCurveTo(gx + 31, groundY - 51 + sway * 0.4, gx + 41 + sway * 0.6, groundY - 47 + sway * 0.5);
    ctx.lineTo(gx + 34 + sway * 0.5, groundY - 42 + sway * 0.4);
    ctx.lineTo(gx + 40 + sway * 0.6, groundY - 37 + sway * 0.5);
    ctx.quadraticCurveTo(gx + 29, groundY - 39 + sway * 0.3, gx + 19, groundY - 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawWaystoneCheckpoint(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    label: string,
    timeSec: number,
    active: boolean,
    accentHex: string
  ): void {
    ctx.save();

    // Activated translucent spirit beam & rising energy ring
    if (active) {
      const beam = ctx.createLinearGradient(x, groundY - 125, x, groundY);
      beam.addColorStop(0, 'rgba(78, 227, 255, 0)');
      beam.addColorStop(0.55, 'rgba(78, 227, 255, 0.2)');
      beam.addColorStop(1, 'rgba(78, 227, 255, 0.04)');
      ctx.fillStyle = beam;
      ctx.fillRect(x - 16, groundY - 125, 32, 125);
    }

    // Stepped ancient carved stone pedestal
    ctx.fillStyle = active ? '#485d78' : '#354152';
    ctx.strokeStyle = '#0f1722';
    ctx.lineWidth = 1.8;
    ctx.fillRect(x - 15, groundY - 6, 30, 8);
    ctx.strokeRect(x - 15, groundY - 6, 30, 8);

    // Sculpted hexagonal obelisk spire
    const obGrad = ctx.createLinearGradient(x - 9, 0, x + 9, 0);
    obGrad.addColorStop(0, active ? '#637d9c' : '#4a596e');
    obGrad.addColorStop(0.55, active ? '#445873' : '#333f50');
    obGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = obGrad;
    ctx.beginPath();
    ctx.moveTo(x - 10, groundY - 6);
    ctx.lineTo(x - 7, groundY - 44);
    ctx.lineTo(x, groundY - 54);
    ctx.lineTo(x + 7, groundY - 44);
    ctx.lineTo(x + 10, groundY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing carved vertical rune channel
    ctx.fillStyle = active ? '#7ef8ff' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(x - 1.6, groundY - 38, 3.2, 22);
    if (active) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(x - 4.5, groundY - 29, 9, 2.2);
    }

    // Levitating faceted diamond crystal core + tilted orbiting energy ring!
    const bob = Math.sin(timeSec * 4.4 + x * 0.03) * 3.4;
    const orbY = groundY - 66 + bob;

    if (active) {
      const halo = ctx.createRadialGradient(x, orbY, 2, x, orbY, 28);
      halo.addColorStop(0, 'rgba(110, 245, 255, 0.62)');
      halo.addColorStop(0.55, 'rgba(78, 227, 255, 0.2)');
      halo.addColorStop(1, 'rgba(78, 227, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, orbY, 28, 0, Math.PI * 2);
      ctx.fill();

      // Tilted luminous orbital ring
      ctx.strokeStyle = 'rgba(180, 252, 255, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(x, orbY, 13, 4.5, Math.sin(timeSec * 2) * 0.25 - 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = active ? '#72f8ff' : '#859ab5';
    ctx.strokeStyle = '#0e1b2a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, orbY - 9.5);
    ctx.lineTo(x + 6.5, orbY);
    ctx.lineTo(x, orbY + 9.5);
    ctx.lineTo(x - 6.5, orbY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner white specular facet on crystal
    ctx.fillStyle = active ? '#ffffff' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(x, orbY - 7.5);
    ctx.lineTo(x + 2.8, orbY - 1);
    ctx.lineTo(x, orbY + 1);
    ctx.lineTo(x - 3.2, orbY - 1);
    ctx.closePath();
    ctx.fill();

    // Subtle engraved label above crystal
    ctx.fillStyle = active ? '#e6fcff' : 'rgba(182, 204, 232, 0.65)';
    ctx.font = '800 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, groundY - 82);
    ctx.restore();
  }

  private drawFinishPortal(
    ctx: CanvasRenderingContext2D,
    fx: number,
    fy: number,
    radius: number,
    timeSec: number,
    finished: boolean,
    lockLabel: string | null = null
  ): void {
    ctx.save();

    // Grand golden radiance behind Victory Sanctum
    const aura = ctx.createRadialGradient(fx, fy - 42, 8, fx, fy - 42, 92);
    aura.addColorStop(0, finished ? 'rgba(255, 228, 108, 0.52)' : 'rgba(255, 214, 76, 0.26)');
    aura.addColorStop(0.55, 'rgba(255, 178, 60, 0.1)');
    aura.addColorStop(1, 'rgba(255, 214, 76, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(fx, fy - 42, 92, 0, Math.PI * 2);
    ctx.fill();

    // Shimmering vertical golden light curtain inside the sanctum
    const curtain = ctx.createLinearGradient(fx, fy - 72, fx, fy);
    curtain.addColorStop(0, 'rgba(255, 232, 128, 0.04)');
    curtain.addColorStop(0.5, finished ? 'rgba(255, 232, 128, 0.34)' : 'rgba(255, 224, 112, 0.16)');
    curtain.addColorStop(1, 'rgba(255, 200, 80, 0.04)');
    ctx.fillStyle = curtain;
    ctx.fillRect(fx - 32, fy - 72, 64, 72);

    // Twin ornate victory stone-and-gold pillars + roaring braziers
    for (const side of [-1, 1]) {
      const px = fx + side * 38;
      ctx.fillStyle = '#364152';
      ctx.strokeStyle = '#101722';
      ctx.lineWidth = 2;
      ctx.fillRect(px - 8, fy - 8, 16, 10);
      ctx.strokeRect(px - 8, fy - 8, 16, 10);

      const pGrad = ctx.createLinearGradient(px - 6, 0, px + 6, 0);
      pGrad.addColorStop(0, '#64748b');
      pGrad.addColorStop(0.5, '#475569');
      pGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = pGrad;
      ctx.fillRect(px - 6, fy - 74, 12, 67);
      ctx.strokeRect(px - 6, fy - 74, 12, 67);

      // Gold ring collars on pillars
      ctx.fillStyle = '#e5a93c';
      ctx.fillRect(px - 7.5, fy - 62, 15, 4);
      ctx.fillRect(px - 7.5, fy - 24, 15, 4);

      // Sculpted golden brazier chalice
      ctx.fillStyle = '#d99a32';
      ctx.beginPath();
      ctx.moveTo(px - 10, fy - 78);
      ctx.lineTo(px + 10, fy - 78);
      ctx.lineTo(px + 6, fy - 70);
      ctx.lineTo(px - 6, fy - 70);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Layered lively flame + white-hot core
      const flick = Math.sin(timeSec * 16 + side * 2.1) * 3.2;
      const sway = Math.cos(timeSec * 12 + side) * 2;
      ctx.fillStyle = '#ff6b1a';
      ctx.beginPath();
      ctx.moveTo(px - 7, fy - 78);
      ctx.quadraticCurveTo(px + sway, fy - 100 + flick, px + 7, fy - 78);
      ctx.fill();

      ctx.fillStyle = '#ffe866';
      ctx.beginPath();
      ctx.moveTo(px - 4, fy - 78);
      ctx.quadraticCurveTo(px + sway * 0.6, fy - 91 + flick * 0.65, px + 4, fy - 78);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, fy - 81, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sweeping gilded Victory Torii Arch Roof
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0c121e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx - 52, fy - 75);
    ctx.quadraticCurveTo(fx, fy - 66, fx + 52, fy - 75);
    ctx.lineTo(fx + 46, fy - 65);
    ctx.quadraticCurveTo(fx, fy - 58, fx - 46, fy - 65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold filigree trim along arch lip
    ctx.strokeStyle = '#ffd859';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fx - 46, fy - 66);
    ctx.quadraticCurveTo(fx, fy - 59, fx + 46, fy - 66);
    ctx.stroke();

    // Checkered racing tapestry suspended below arch
    const wave = Math.sin(timeSec * 5.8) * 2.4;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#141e2e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(fx - 30, fy - 58);
    ctx.quadraticCurveTo(fx, fy - 61 + wave, fx + 30, fy - 58);
    ctx.lineTo(fx + 30, fy - 42);
    ctx.quadraticCurveTo(fx, fy - 45 + wave, fx - 30, fy - 42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#141e2e';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        if ((r + c) % 2 === 0) {
          ctx.fillRect(fx - 29 + c * 9.6, fy - 57 + r * 7.2 + wave * 0.35, 9.0, 6.8);
        }
      }
    }

    // Subtle pulsing goal ring (or sealed mystic barrier when room rules require stars/checkpoints)
    if (lockLabel && !finished) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5.2);
      ctx.strokeStyle = `rgba(255, 118, 88, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(fx, fy - 24, radius * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Floating dark-obsidian lock objective pill above Torii roof
      ctx.font = '900 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const padX = 10;
      const pillW = Math.max(76, ctx.measureText(lockLabel).width + padX * 2 + 12);
      const pillH = 20;
      const py = fy - 108;
      ctx.fillStyle = 'rgba(10, 16, 30, 0.88)';
      ctx.strokeStyle = 'rgba(255, 152, 92, 0.82)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(fx - pillW / 2, py - pillH / 2, pillW, pillH, 4);
      ctx.fill();
      ctx.stroke();

      // Tiny vector padlock glyph inside pill
      const lx = fx - pillW / 2 + 9;
      ctx.strokeStyle = '#ffae70';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(lx - 3, py - 1, 6, 5);
      ctx.beginPath();
      ctx.arc(lx, py - 1.5, 2.2, Math.PI, 0);
      ctx.stroke();

      ctx.fillStyle = '#ffe8b8';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(lockLabel, lx + 7, py + 0.5);
    } else {
      ctx.strokeStyle = finished ? 'rgba(255, 228, 108, 0.92)' : 'rgba(255, 214, 86, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(fx, fy - 24, radius * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  /**
   * Renders interactive world gameplay props:
   * - Spinning Collectible Golden Stars
   * - Biome-Styled Elastic Bounce Pads
   * - Hovering Energy Wind Boost Rings
   */
  private drawInteractiveProps(
    ctx: CanvasRenderingContext2D,
    world: InteractiveWorld,
    minX: number,
    maxX: number,
    time: number,
    theme: BiomeTheme
  ): void {
    ctx.save();

    // 1. Wind Boost Rings
    for (const r of world.rings) {
      if (r.x + 70 < minX || r.x - 70 > maxX) continue;
      const ang = Math.atan2(r.dy, r.dx);
      const pulse = 1 + r.pulseAnim * 0.35 + Math.sin(time * 5 + r.x) * 0.04;

      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(ang);

      // Soft radial arcane wind aura
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, r.radius * 1.65);
      glow.addColorStop(0, r.pulseAnim > 0.1 ? 'rgba(255, 240, 140, 0.55)' : 'rgba(78, 227, 255, 0.30)');
      glow.addColorStop(0.55, 'rgba(78, 227, 255, 0.1)');
      glow.addColorStop(1, 'rgba(78, 227, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r.radius * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // The opening in the hoop always points along the boost vector.
      ctx.strokeStyle = 'rgba(130, 245, 255, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.ellipse(-4, 0, r.radius * 0.44 * pulse, r.radius * 1.15 * pulse, 0, 0.51, Math.PI * 2 - 0.51);
      ctx.stroke();
      ctx.setLineDash([]);

      // Primary foreshortened energy hoop
      ctx.strokeStyle = r.pulseAnim > 0.1 ? '#fff29c' : '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r.radius * 0.36 * pulse, r.radius * pulse, 0, 0.48, Math.PI * 2 - 0.48);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Animated directional chevron blades gliding through core
      for (let i = -1; i <= 1; i++) {
        const shift = this.reduceMotion?.matches ? i * 7
          : ((time * 42 + (i + 1) * 10) % 30) - 15;
        const chevAlpha = 1 - Math.abs(shift) / 14;
        ctx.strokeStyle = `rgba(255, 248, 190, ${Math.max(0.15, chevAlpha)})`;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(shift - 5.5, -9.5);
        ctx.lineTo(shift + 5.5, 0);
        ctx.lineTo(shift - 5.5, 9.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Biome-Styled Bouncy Trampoline Pads (Lush Bioluminescent Mushroom / Rune Spring Pad)
    for (const p of world.pads) {
      if (p.x + 50 < minX || p.x - 50 > maxX) continue;
      const rot = Math.atan2(p.ny, p.nx) + Math.PI / 2;
      const spring = p.compressAnim > 0 ? Math.sin(p.compressAnim * Math.PI * 3) * p.compressAnim * 0.32 : 0;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rot);
      ctx.scale(1 + spring, 1 - spring);

      const isTech =
        theme.id === 'volcano' ||
        theme.id === 'abyss' ||
        theme.id === 'crystal' ||
        theme.id === 'neon';

      // Soft bioluminescent aura around pad
      const padAura = ctx.createRadialGradient(0, -6, 2, 0, -6, p.radius * 1.45);
      padAura.addColorStop(0, isTech ? 'rgba(100, 235, 255, 0.28)' : 'rgba(255, 130, 165, 0.26)');
      padAura.addColorStop(1, 'rgba(255, 130, 165, 0)');
      ctx.fillStyle = padAura;
      ctx.beginPath();
      ctx.arc(0, -6, p.radius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Base stem / mount with subtle shading
      const stemGrad = ctx.createLinearGradient(-8, 0, 8, 0);
      if (isTech) {
        stemGrad.addColorStop(0, '#5a6d8a');
        stemGrad.addColorStop(0.5, '#3b4a62');
        stemGrad.addColorStop(1, '#1e2838');
      } else {
        stemGrad.addColorStop(0, '#fff4de');
        stemGrad.addColorStop(0.55, '#ebd6b5');
        stemGrad.addColorStop(1, '#bfa27d');
      }
      ctx.fillStyle = stemGrad;
      ctx.strokeStyle = '#18131f';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(-7.5, -2, 15, 14, 4);
      ctx.fill();
      ctx.stroke();

      // Underside fluted gills / spring rim
      ctx.fillStyle = isTech ? '#1e293b' : '#d8b48a';
      ctx.beginPath();
      ctx.ellipse(0, -2.5, p.radius * 0.88, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Elastic sculpted glowing bounce cap!
      const capGrad = ctx.createRadialGradient(-4, -10, 2, 0, -3, p.radius * 1.05);
      if (theme.id === 'volcano') {
        capGrad.addColorStop(0, '#fff4a3');
        capGrad.addColorStop(0.55, '#ff9436');
        capGrad.addColorStop(1, '#c23a12');
      } else if (theme.id === 'abyss') {
        capGrad.addColorStop(0, '#ffc2e2');
        capGrad.addColorStop(0.55, '#ec4899');
        capGrad.addColorStop(1, '#831843');
      } else if (theme.id === 'neon') {
        capGrad.addColorStop(0, '#d8ffff');
        capGrad.addColorStop(0.55, '#06b6d4');
        capGrad.addColorStop(1, '#6d28d9');
      } else if (theme.id === 'desert') {
        capGrad.addColorStop(0, '#fef3c7');
        capGrad.addColorStop(0.55, '#f59e0b');
        capGrad.addColorStop(1, '#b45309');
      } else if (theme.id === 'bamboo') {
        capGrad.addColorStop(0, '#d1fae5');
        capGrad.addColorStop(0.55, '#34d399');
        capGrad.addColorStop(1, '#047857');
      } else if (theme.id === 'reef') {
        capGrad.addColorStop(0, '#ffe4e6');
        capGrad.addColorStop(0.55, '#fb7185');
        capGrad.addColorStop(1, '#be123c');
      } else if (theme.id === 'crystal' || theme.id === 'glacier') {
        capGrad.addColorStop(0, '#e0ffff');
        capGrad.addColorStop(0.55, '#22d3ee');
        capGrad.addColorStop(1, '#0e7490');
      } else {
        capGrad.addColorStop(0, '#ffb4c6');
        capGrad.addColorStop(0.55, '#f43f5e');
        capGrad.addColorStop(1, '#9f1239');
      }
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.ellipse(0, -3, p.radius * 0.98, 11.2, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp specular bounce spots / luminous rune marks
      ctx.fillStyle = 'rgba(255, 255, 245, 0.88)';
      ctx.beginPath();
      ctx.ellipse(-9, -7.2, 3.2, 2.0, -0.35, 0, Math.PI * 2);
      ctx.ellipse(0, -10.2, 3.8, 2.2, 0, 0, Math.PI * 2);
      ctx.ellipse(9, -7.2, 3.2, 2.0, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Collectible Spinning Golden Stars (★)
    for (const s of world.stars) {
      if (s.x + 40 < minX || s.x - 40 > maxX) continue;
      if (s.collected && s.collectAnim <= 0) continue;

      const bob = Math.sin(time * 3.8 + s.id * 1.9) * 4.5;
      const sx = s.x;
      const sy = s.y + bob;
      const spin = Math.cos(time * 2.8 + s.id);

      ctx.save();
      ctx.translate(sx, sy);
      if (s.collected) {
        const sc = 1 + (1 - s.collectAnim) * 1.1;
        ctx.globalAlpha = s.collectAnim;
        ctx.scale(sc, sc);
      }

      // Golden warm aura + orbiting star sparkles
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
      aura.addColorStop(0, 'rgba(255, 236, 128, 0.65)');
      aura.addColorStop(0.5, 'rgba(255, 200, 64, 0.22)');
      aura.addColorStop(1, 'rgba(255, 210, 64, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();

      // Crisp 4-point cross-flare gleam behind spinning crystal
      const flare = 0.45 + 0.35 * Math.sin(time * 6 + s.id * 2.1);
      ctx.strokeStyle = `rgba(255, 250, 210, ${flare})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(18, 0);
      ctx.moveTo(0, -18);
      ctx.lineTo(0, 18);
      ctx.stroke();

      // Orbiting tiny stardust motes
      for (let k = 0; k < 2; k++) {
        const oa = time * 3.2 + s.id * 2 + k * Math.PI;
        ctx.fillStyle = '#fff9d0';
        ctx.beginPath();
        ctx.arc(Math.cos(oa) * 16, Math.sin(oa) * 9, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3D-like faceted star crystal spin
      ctx.scale(Math.max(0.28, Math.abs(spin)), 1);

      const starGrad = ctx.createLinearGradient(-10, -13, 10, 13);
      starGrad.addColorStop(0, '#fffef0');
      starGrad.addColorStop(0.32, '#ffe55c');
      starGrad.addColorStop(0.75, '#f59e0b');
      starGrad.addColorStop(1, '#b45309');

      ctx.fillStyle = starGrad;
      ctx.strokeStyle = '#5c3104';
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 13.5 : 5.6;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Faceted bright upper gem highlight
      ctx.fillStyle = 'rgba(255, 255, 240, 0.86)';
      ctx.beginPath();
      ctx.moveTo(0, -11.5);
      ctx.lineTo(3.2, -3.5);
      ctx.lineTo(0, 0.5);
      ctx.lineTo(-3.2, -3.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  private drawFloatingPopups(ctx: CanvasRenderingContext2D, world: InteractiveWorld): void {
    if (world.popups.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    for (const p of world.popups) {
      const t = p.life / p.maxLife;
      const alpha = t < 0.25 ? t / 0.25 : 1;
      const popScale = p.scale * (t > 0.82 ? 1 + (t - 0.82) * 1.4 : 1);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(p.x, p.y);
      ctx.scale(popScale, popScale);
      ctx.font = '900 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.strokeStyle = 'rgba(10, 16, 28, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSpeedLines(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    speed: number,
    timeSec: number,
    theme: BiomeTheme
  ): void {
    const intensity = Math.min(1, (speed - 510) / 280);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.05;
    const innerR = Math.min(w, h) * (0.46 - intensity * 0.06);

    ctx.save();
    ctx.strokeStyle = theme.liquidFoamTop;
    ctx.lineCap = 'round';
    const count = 22;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.sin(timeSec * 12 + i * 3.1) * 0.04;
      const pulse = ((timeSec * 8 + i * 0.37) % 1);
      ctx.globalAlpha = intensity * 0.22 * (1 - Math.abs(pulse - 0.5) * 1.6);
      ctx.lineWidth = 1.2 + (i % 3) * 0.6;
      const r0 = innerR + pulse * 48;
      const r1 = outerR;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Renders the holographic PB Ghost Mochi Hero & recorded rope trajectory.
   * Gently reduces opacity when very close to the player so it never obscures vision.
   */
  private drawGhostCompetitor(
    ctx: CanvasRenderingContext2D,
    item: GhostRenderItem,
    heroPos: Vec2,
    timeSec: number
  ): void {
    const ghost = item.sample;
    const isRival = item.isRival;
    const prox = Math.hypot(ghost.pos.x - heroPos.x, ghost.pos.y - heroPos.y);
    const proximityFade = prox < 34 ? 0.35 + (prox / 34) * 0.65 : 1.0;

    ctx.save();
    ctx.globalAlpha = (isRival ? 0.78 : 0.66) * proximityFade;

    // 1. Ethereal ghost rope through recorded wrap anchors
    if (ghost.anchors.length > 0) {
      ctx.strokeStyle = isRival ? 'rgba(255, 224, 102, 0.68)' : 'rgba(92, 236, 255, 0.55)';
      ctx.lineWidth = isRival ? 2.6 : 2.3;
      ctx.lineCap = 'round';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(ghost.anchors[0].x, ghost.anchors[0].y);
      for (let i = 1; i < ghost.anchors.length; i++) {
        ctx.lineTo(ghost.anchors[i].x, ghost.anchors[i].y);
      }
      ctx.lineTo(ghost.pos.x, ghost.pos.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tiny glowing diamond marker at ghost's hook spot
      const root = ghost.anchors[0];
      ctx.fillStyle = isRival ? '#ffe57f' : '#9ef6ff';
      ctx.beginPath();
      ctx.moveTo(root.x, root.y - 4);
      ctx.lineTo(root.x + 4, root.y);
      ctx.lineTo(root.x, root.y + 4);
      ctx.lineTo(root.x - 4, root.y);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Holographic Ghost Mochi body
    ctx.translate(ghost.pos.x, ghost.pos.y);
    const shimmer = 0.88 + Math.sin(timeSec * 8 + (isRival ? 1.8 : 0)) * 0.12;

    // Soft outer aura (gold for Leaderboard Rival, cyan for PB)
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, isRival ? 21 : 18);
    if (isRival) {
      aura.addColorStop(0, `rgba(255, 224, 110, ${0.42 * shimmer})`);
      aura.addColorStop(1, 'rgba(255, 188, 66, 0)');
    } else {
      aura.addColorStop(0, `rgba(116, 244, 255, ${0.34 * shimmer})`);
      aura.addColorStop(1, 'rgba(78, 227, 255, 0)');
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, isRival ? 21 : 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (ghost.isRolling) {
      ctx.rotate(ghost.spinAngle);
    } else {
      ctx.scale(ghost.facing, 1);
    }

    const bodyGrad = ctx.createRadialGradient(-3, -4, 1, 0, 0, 11);
    if (isRival) {
      bodyGrad.addColorStop(0, 'rgba(255, 251, 232, 0.92)');
      bodyGrad.addColorStop(0.55, 'rgba(255, 214, 112, 0.58)');
      bodyGrad.addColorStop(1, 'rgba(245, 158, 11, 0.3)');
    } else {
      bodyGrad.addColorStop(0, 'rgba(232, 254, 255, 0.88)');
      bodyGrad.addColorStop(0.55, 'rgba(104, 232, 255, 0.52)');
      bodyGrad.addColorStop(1, 'rgba(42, 182, 238, 0.28)');
    }
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = isRival ? 'rgba(255, 236, 156, 0.92)' : 'rgba(165, 248, 255, 0.85)';
    ctx.lineWidth = isRival ? 1.8 : 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ghost headband in rival's real headband color!
    ctx.strokeStyle = isRival ? item.accentHex : 'rgba(255, 186, 214, 0.72)';
    ctx.lineWidth = isRival ? 2.8 : 2.4;
    ctx.beginPath();
    if (ghost.isRolling) {
      ctx.arc(0, 0, 7.2, -0.7, 0.85);
    } else {
      ctx.moveTo(-8, -4.2);
      ctx.lineTo(8, -4.2);
    }
    ctx.stroke();

    if (!ghost.isRolling) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.beginPath();
      ctx.arc(1.2, 0.6, 1.35, 0, Math.PI * 2);
      ctx.arc(5.4, 0.6, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Tiny gleaming gold crown for #1 Leaderboard Champion Ghost!
    if (item.isChampion && !ghost.isRolling) {
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.85)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-4.8, -10.4);
      ctx.lineTo(-5.6, -15.2);
      ctx.lineTo(-2.1, -12.6);
      ctx.lineTo(0, -16.4);
      ctx.lineTo(2.1, -12.6);
      ctx.lineTo(5.6, -15.2);
      ctx.lineTo(4.8, -10.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Floating crisp nameplate above ghost
    if (prox >= 20) {
      const text = ghost.finished ? `${item.label} · ${t('hudFinishedTag')}` : item.label;
      const labelY = item.isChampion && !ghost.isRolling ? -21 : -15;
      ctx.font = isRival
        ? '800 10px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
        : '800 9.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      if (isRival) {
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(8, 14, 26, 0.72)';
        ctx.beginPath();
        ctx.roundRect(-tw * 0.5 - 6, labelY - 10, tw + 12, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#fff0a6';
        ctx.fillText(text, 0, labelY);
      } else {
        ctx.fillStyle = '#a8f6ff';
        ctx.fillText(text, 0, labelY);
      }
    }

    ctx.restore();
  }

  /**
   * Renders a live real-time multiplayer opponent with crisp solid-body silhouette,
   * player headband color, live anchored rope, floating rank/nickname badge, and proximity softening.
   */
  private drawRemoteRacer(
    ctx: CanvasRenderingContext2D,
    racer: RemoteRacerRenderItem,
    heroPos: Vec2,
    timeSec: number
  ): void {
    const prox = Math.hypot(racer.pos.x - heroPos.x, racer.pos.y - heroPos.y);
    const proximityFade = prox < 28 ? 0.55 + (prox / 28) * 0.45 : 1.0;

    ctx.save();
    ctx.globalAlpha = 0.94 * proximityFade;

    // 1. Live solid braided multiplayer rope tinted with player's headband color
    if (racer.anchors.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(14, 18, 28, 0.72)';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(racer.anchors[0].x, racer.anchors[0].y);
      for (let i = 1; i < racer.anchors.length; i++) {
        ctx.lineTo(racer.anchors[i].x, racer.anchors[i].y);
      }
      ctx.lineTo(racer.pos.x, racer.pos.y);
      ctx.stroke();

      ctx.strokeStyle = racer.colorHex;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Anchor pin spark
      const root = racer.anchors[0];
      ctx.fillStyle = '#fff4c2';
      ctx.strokeStyle = racer.colorHex;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(root.x, root.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if ((racer.ropeState === 1 || racer.ropeState === 3) && racer.ropeTip) {
      // Mid-flight kunai rope extension / retraction so opponents' shots are telegraphed early!
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(14, 18, 28, 0.65)';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(racer.pos.x, racer.pos.y);
      ctx.lineTo(racer.ropeTip.x, racer.ropeTip.y);
      ctx.stroke();

      ctx.strokeStyle = racer.colorHex;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      const dx = racer.ropeTip.x - racer.pos.x;
      const dy = racer.ropeTip.y - racer.pos.y;
      const ang = Math.atan2(dy, dx);
      ctx.translate(racer.ropeTip.x, racer.ropeTip.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#fff4c2';
      ctx.strokeStyle = racer.colorHex;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(5.5, 0);
      ctx.lineTo(-3.2, -3.0);
      ctx.lineTo(-1.4, 0);
      ctx.lineTo(-3.2, 3.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Live Mochi Ninja opponent body
    ctx.translate(racer.pos.x, racer.pos.y);

    // Subtle colored ground/air aura ring so teammates/rivals pop clearly against dark caverns
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 17);
    halo.addColorStop(0, `${racer.colorHex}55`);
    halo.addColorStop(1, `${racer.colorHex}00`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (racer.isRolling) {
      ctx.rotate(racer.spinAngle);
    } else {
      ctx.scale(racer.facing, 1);
    }

    const bodyGrad = ctx.createRadialGradient(-3, -4, 1, 0, 0, 11);
    bodyGrad.addColorStop(0, '#fffdf7');
    bodyGrad.addColorStop(0.55, '#ffe3c4');
    bodyGrad.addColorStop(1, '#f2a493');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#24121d';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 10.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Opponent Ninja Headband in their real chosen color
    if (racer.isRolling) {
      ctx.strokeStyle = racer.colorHex;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 7.6, -0.8, 0.95);
      ctx.stroke();
    } else {
      // Fluttering mini tail behind head
      const flutter = Math.sin(timeSec * 14 + racer.pos.x * 0.04) * 2.2;
      ctx.strokeStyle = racer.colorHex;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, -4.4);
      ctx.quadraticCurveTo(-14, -5.2 + flutter * 0.6, -18.5, -2.5 + flutter);
      ctx.stroke();

      ctx.fillStyle = racer.colorHex;
      ctx.strokeStyle = '#240c14';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-9.6, -5.8, 19.2, 3.6, 1.6);
      ctx.fill();
      ctx.stroke();

      // Cute focused eyes
      ctx.fillStyle = '#221420';
      ctx.beginPath();
      ctx.arc(1.2, 0.6, 1.5, 0, Math.PI * 2);
      ctx.arc(5.4, 0.6, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(1.7, 0.1, 0.55, 0, Math.PI * 2);
      ctx.arc(5.9, 0.1, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating crisp multiplayer nameplate
    const prefix = racer.place ? `#${racer.place} ` : '';
    const suffix = racer.finished ? ` ${t('hudFinishedTag')}` : '';
    const label = `${prefix}${racer.nickname}${suffix}`;
    ctx.font = '800 10.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(7, 13, 25, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-tw * 0.5 - 7, -26, tw + 14, 15, 4);
    ctx.fill();
    ctx.strokeStyle = racer.colorHex;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 0, -15);

    // Subtle attention pulse ring when poked by Host ("快准备！") or Guest ("快发车！")
    if (racer.nudgedPulse && racer.nudgedPulse > 0.02) {
      ctx.save();
      ctx.strokeStyle = '#ffe066';
      ctx.globalAlpha = racer.nudgedPulse * 0.9;
      ctx.lineWidth = 2.4;
      const ringR = 14 + (1 - racer.nudgedPulse) * 14;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (racer.speechBubble) {
      this.drawMochiSpeechBubble(ctx, 0, -34, racer.speechBubble);
    }

    ctx.restore();
  }

  private drawMochiSpeechBubble(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    anchorY: number,
    bubble: MochiSpeechBubble
  ): void {
    if (bubble.alpha <= 0.02 || !bubble.text) return;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    const s = Math.max(0.5, Math.min(1.25, bubble.popScale));
    ctx.scale(s, s);
    ctx.globalAlpha = Math.max(0, Math.min(1, bubble.alpha));

    ctx.font = '900 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(bubble.text).width;
    const padX = 9;
    const boxW = textW + padX * 2;
    const boxH = 22;
    const topY = -boxH - 6;

    // Soft drop shadow + crisp cream-white comic bubble with colored rim
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#fffdf4';
    ctx.strokeStyle = bubble.accentHex || '#f59e0b';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.roundRect(-boxW * 0.5, topY, boxW, boxH, 9);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Pointer tail
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.moveTo(-4.5, topY + boxH - 1);
    ctx.lineTo(0, topY + boxH + 5.5);
    ctx.lineTo(4.5, topY + boxH - 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4.5, topY + boxH);
    ctx.lineTo(0, topY + boxH + 5.5);
    ctx.lineTo(4.5, topY + boxH);
    ctx.stroke();

    ctx.fillStyle = '#1b1424';
    ctx.fillText(bubble.text, 0, topY + boxH * 0.5 + 0.5);
    ctx.restore();
  }

  private drawRope(
    ctx: CanvasRenderingContext2D,
    worm: WormBody,
    timeSec: number,
    showDebug: boolean,
    zoom: number
  ): void {
    const rope = worm.rope;
    if (rope.state === 'idle') return;

    ctx.save();

    if (rope.state === 'shooting' || rope.state === 'retracting') {
      this.drawBraidedSegment(ctx, worm.pos, rope.tipPos, 0, 0);
      this.drawKunaiClaw(ctx, rope.tipPos, rope.shootDir, false, zoom);
      ctx.restore();
      return;
    }

    if (rope.state === 'attached' && rope.anchors.length > 0) {
      // Wrapped rigid segments
      for (let i = 0; i < rope.anchors.length - 1; i++) {
        this.drawBraidedSegment(ctx, rope.anchors[i].pos, rope.anchors[i + 1].pos, 0, 0);
      }

      // Active segment with slack sag OR initial plucked-string vibration!
      const activePivot = rope.anchors[rope.anchors.length - 1].pos;
      const curDist = Math.hypot(worm.pos.x - activePivot.x, worm.pos.y - activePivot.y);
      const slackAmount = rope.isTaut
        ? 0
        : Math.min(28, Math.max(0, (rope.activeLength - curDist) * 0.35));
      const pluckAmp =
        rope.pluckTimer > 0 && rope.isTaut && !this.reduceMotion?.matches
          ? Math.sin(timeSec * 72) * (rope.pluckTimer / 0.28) * 6.5
          : 0;

      const heroSpd = Math.hypot(worm.vel.x, worm.vel.y);
      this.drawBraidedSegment(ctx, activePivot, worm.pos, slackAmount, pluckAmp, rope.isTaut ? heroSpd : 0);

      // Grappling claw at root anchor + subtle bite glow
      const rootDir =
        rope.anchors.length > 1
          ? { x: rope.anchors[0].pos.x - rope.anchors[1].pos.x, y: rope.anchors[0].pos.y - rope.anchors[1].pos.y }
          : { x: rope.anchors[0].pos.x - worm.pos.x, y: rope.anchors[0].pos.y - worm.pos.y };
      const rLen = Math.hypot(rootDir.x, rootDir.y) || 1;
      this.drawKunaiClaw(ctx, rope.anchors[0].pos, { x: rootDir.x / rLen, y: rootDir.y / rLen }, true, zoom);

      // The last bend (not necessarily the claw) is the load-bearing point.
      // Give it a constant screen-space rim with a break facing the player.
      if (!showDebug) {
        const angle = Math.atan2(worm.pos.y - activePivot.y, worm.pos.x - activePivot.x);
        const radius = Math.max(8, 6 / zoom);
        ctx.beginPath();
        ctx.arc(activePivot.x, activePivot.y, radius, angle + 0.52, angle + Math.PI * 2 - 0.52);
        ctx.strokeStyle = '#312418';
        ctx.lineWidth = 3 / zoom;
        ctx.stroke();
        ctx.strokeStyle = '#ffe27c';
        ctx.lineWidth = 1.5 / zoom;
        ctx.stroke();
      }

      // Luminous concentric corner-wrap tension rune ring at every wrapped pivot!
      for (let i = 1; i < rope.anchors.length; i++) {
        const p = rope.anchors[i].pos;
        ctx.strokeStyle = showDebug ? '#38bdf8' : 'rgba(110, 244, 255, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, showDebug ? 6.5 : 5.2 + Math.sin(timeSec * 10 + i) * 0.8, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = showDebug ? '#38bdf8' : '#fff4b8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, showDebug ? 3.5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawBraidedSegment(
    ctx: CanvasRenderingContext2D,
    a: Vec2,
    b: Vec2,
    sag: number,
    pluckAmp: number,
    tensionSpeed = 0
  ): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const px = (-dy / len) * pluckAmp;
    const py = (dx / len) * pluckAmp;

    const ctrlX = (a.x + b.x) * 0.5 + px;
    const ctrlY = (a.y + b.y) * 0.5 + sag + py;
    const curved = sag > 1.5 || Math.abs(pluckAmp) > 0.3;

    const traceSeg = () => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (curved) ctx.quadraticCurveTo(ctrlX, ctrlY, b.x, b.y);
      else ctx.lineTo(b.x, b.y);
    };

    ctx.lineCap = 'round';
    // Subtle luminous high-tension swing glow when whipping fast (>340 px/s)
    if (tensionSpeed > 340) {
      const tAlpha = Math.min(0.45, ((tensionSpeed - 340) / 360) * 0.45);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = tensionSpeed > 470 ? `rgba(255, 224, 110, ${tAlpha})` : `rgba(110, 235, 255, ${tAlpha})`;
      ctx.lineWidth = 7.5;
      traceSeg();
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = '#1e120a';
    ctx.lineWidth = 4.6;
    traceSeg();
    ctx.stroke();

    ctx.strokeStyle = tensionSpeed > 0 ? '#ffbf3c' : '#d9a45e';
    ctx.lineWidth = tensionSpeed > 0 ? 3.1 : 2.6;
    ctx.stroke();

    ctx.strokeStyle = '#fff0c8';
    ctx.lineWidth = 1.45;
    if (tensionSpeed === 0) ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawKunaiClaw(ctx: CanvasRenderingContext2D, pos: Vec2, dir: Vec2, anchored: boolean, zoom: number): void {
    const ang = Math.atan2(dir.y, dir.x);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ang);

    const scale = Math.max(1, 0.77 / zoom);
    ctx.scale(scale, scale);

    // Ring pommel + sculpted beveled steel 3-prong ninja kunai claw
    ctx.strokeStyle = '#121b2c';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6.5, 0);
    ctx.moveTo(3.5, 0);
    ctx.lineTo(-4.5, -6.5);
    ctx.moveTo(3.5, 0);
    ctx.lineTo(-4.5, 6.5);
    ctx.stroke();

    ctx.strokeStyle = anchored ? '#fff4c5' : '#ffdc6d';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Golden hilt collar + bright razor tip glint
    ctx.fillStyle = '#f5c249';
    ctx.fillRect(-6.5, -2, 3, 4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(4.8, 0, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCrosshair(
    ctx: CanvasRenderingContext2D,
    worm: WormBody,
    timeSec: number,
    maxRopeLength: number
  ): void {
    const dir = worm.getAimDir();
    const distCross = 46;
    const cx = worm.pos.x + dir.x * distCross;
    const cy = worm.pos.y + dir.y * distCross;

    ctx.save();

    // Subtle elevation arc gauge when on the ground (0°..90° with crisp 45° tick!)
    if (worm.locomotion === 'ground') {
      const arcR = 32;
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (worm.facing > 0) {
        ctx.arc(worm.pos.x, worm.pos.y, arcR, -Math.PI / 2, 0.21);
      } else {
        ctx.arc(worm.pos.x, worm.pos.y, arcR, Math.PI - 0.21, Math.PI * 1.5);
      }
      ctx.stroke();

      // 45° reference tick
      const tickX = worm.pos.x + worm.facing * Math.SQRT1_2 * arcR;
      const tickY = worm.pos.y - Math.SQRT1_2 * arcR;
      ctx.fillStyle = 'rgba(255, 224, 128, 0.55)';
      ctx.beginPath();
      ctx.arc(tickX, tickY, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dotted sightline fading outward
    const sightLen = Math.min(110, maxRopeLength);
    const lineGrad = ctx.createLinearGradient(
      worm.pos.x + dir.x * 16,
      worm.pos.y + dir.y * 16,
      worm.pos.x + dir.x * sightLen,
      worm.pos.y + dir.y * sightLen
    );
    lineGrad.addColorStop(0, 'rgba(255, 232, 156, 0.42)');
    lineGrad.addColorStop(1, 'rgba(255, 232, 156, 0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(worm.pos.x + dir.x * 16, worm.pos.y + dir.y * 16);
    ctx.lineTo(worm.pos.x + dir.x * sightLen, worm.pos.y + dir.y * sightLen);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp pulsing ninja reticle
    const pulse = 1 + Math.sin(timeSec * 9) * 0.1;
    const r = 6.8 * pulse;
    ctx.strokeStyle = '#ff4b5c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fff099';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - r - 3, cy);
    ctx.lineTo(cx - 2.5, cy);
    ctx.moveTo(cx + 2.5, cy);
    ctx.lineTo(cx + r + 3, cy);
    ctx.moveTo(cx, cy - r - 3);
    ctx.lineTo(cx, cy - 2.5);
    ctx.moveTo(cx, cy + 2.5);
    ctx.lineTo(cx, cy + r + 3);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Dynamic Kinetic Flight Ribbon Trail (Ori / Celeste style):
   * Paints a smooth tapered luminous silk ribbon behind the Mochi Ninja that evolves
   * with velocity: pearlescent peach -> electric cyan (>340) -> blazing solar gold (>460 FLOW!).
   */
  private updateAndDrawHeroTrail(
    ctx: CanvasRenderingContext2D,
    courseId: string,
    worm: WormBody,
    timeSec: number
  ): void {
    if (courseId !== this.lastTrailCourseId || worm.isSplashed) {
      this.heroTrail.length = 0;
      this.lastTrailCourseId = courseId;
    }

    const speed = Math.hypot(worm.vel.x, worm.vel.y);
    const prev = this.heroTrail[this.heroTrail.length - 1];
    if (prev && Math.hypot(worm.pos.x - prev.x, worm.pos.y - prev.y) > 130) {
      this.heroTrail.length = 0; // Guard against checkpoint respawn teleport smears!
    }

    if (!worm.isSplashed && speed > 135) {
      if (!prev || Math.hypot(worm.pos.x - prev.x, worm.pos.y - prev.y) >= 4.5) {
        this.heroTrail.push({ x: worm.pos.x, y: worm.pos.y, speed, t: timeSec });
      }
    }

    // Expire samples older than 0.28s or beyond 22 points
    const maxAge = 0.28;
    while (
      this.heroTrail.length > 22 ||
      (this.heroTrail.length > 0 && timeSec - this.heroTrail[0].t > maxAge)
    ) {
      this.heroTrail.shift();
    }

    if (this.heroTrail.length < 3) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const n = this.heroTrail.length;
    for (let i = 1; i < n; i++) {
      const a = this.heroTrail[i - 1];
      const b = this.heroTrail[i];
      const frac = i / (n - 1); // 0 at tail -> 1 at hero
      const ageFade = Math.max(0, 1 - (timeSec - b.t) / maxAge);
      const spdFactor = Math.min(1, Math.max(0, (b.speed - 140) / 360));
      const alpha = frac * ageFade * (0.14 + spdFactor * 0.42);
      if (alpha < 0.015) continue;

      const rgb =
        b.speed >= 460
          ? '255, 214, 96'
          : b.speed >= 330
            ? '86, 232, 255'
            : '255, 190, 178';

      // Soft outer glowing ribbon
      ctx.strokeStyle = `rgba(${rgb}, ${alpha * 0.62})`;
      ctx.lineWidth = (2.5 + frac * 11.5) * (0.65 + spdFactor * 0.45);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Crisp incandescent core thread when flying fast!
      if (b.speed >= 320) {
        ctx.strokeStyle = `rgba(255, 252, 240, ${alpha * 0.8})`;
        ctx.lineWidth = Math.max(1.0, frac * 3.2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Renders our original hero: 弹力团子 / 果冻忍者 (Mochi Jelly Ninja)!
   * Features:
   * - Luminous high-speed motion afterimages
   * - Twin Verlet crimson silk ninja scarf tails
   * - Translucent pearlescent-peach mochi jelly body with inner floating core & glossy specular highlight
   * - Harmonic spring squish-wobble + velocity stretch + expressive eyes (blink / wince / focus / panic)
   */
  private drawMochiHero(
    ctx: CanvasRenderingContext2D,
    worm: WormBody,
    timeSec: number,
    headbandHex = '#f2294b',
    headbandDarkHex = '#6e0e1e'
  ): void {
    ctx.save();

    // 1. High-speed luminous motion afterimages
    for (const ghost of worm.afterimages) {
      ctx.save();
      ctx.globalAlpha = ghost.alpha * 0.55;
      ctx.translate(ghost.x, ghost.y);
      ctx.fillStyle = '#ffe5c8';
      ctx.beginPath();
      ctx.arc(0, 0, worm.radius * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = headbandHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, worm.radius * 0.72, ghost.spinAngle, ghost.spinAngle + 1.5);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Twin silk ninja scarf tails in player's chosen headband color (drawn behind body)
    this.drawScarfRibbon(ctx, worm.headband2, 3.6, headbandDarkHex, headbandDarkHex);
    this.drawScarfRibbon(ctx, worm.headband, 4.8, headbandDarkHex, headbandHex);

    ctx.translate(worm.pos.x, worm.pos.y);

    const speed = Math.hypot(worm.vel.x, worm.vel.y);
    const isRolling = worm.locomotion === 'rope_roll' || worm.isBackflipping;

    // 3. Apply organic Q-elastic jelly deformation:
    //    (a) harmonic impact wobble along wobbleAngle
    //    (b) subtle aerodynamic stretch at high speed
    if (worm.wobbleAmp > 0.005) {
      const wave = Math.cos(worm.wobblePhase) * worm.wobbleAmp;
      ctx.rotate(worm.wobbleAngle);
      ctx.scale(1 - wave * 0.55, 1 + wave * 0.55);
      ctx.rotate(-worm.wobbleAngle);
    } else if (speed > 260 && !isRolling) {
      const velAng = Math.atan2(worm.vel.y, worm.vel.x);
      const stretch = Math.min(0.18, (speed - 260) / 2400);
      ctx.rotate(velAng);
      ctx.scale(1 + stretch, 1 - stretch * 0.65);
      ctx.rotate(-velAng);
    }

    if (isRolling) {
      // Blazing aerodynamic spin-blur ring around spinning Mochi-Shuriken orb!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = speed > 440 ? 'rgba(255, 224, 112, 0.55)' : 'rgba(130, 240, 255, 0.36)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, worm.radius + 3.2, worm.spinAngle, worm.spinAngle + Math.PI * 1.3);
      ctx.stroke();
      ctx.restore();

      // Sleek gleaming spinning Mochi-Shuriken orb!
      ctx.rotate(worm.spinAngle);

      const orbGrad = ctx.createRadialGradient(-3.5, -3.5, 1.5, 0, 0, worm.radius + 1);
      orbGrad.addColorStop(0, '#fffdf7');
      orbGrad.addColorStop(0.5, '#ffe1be');
      orbGrad.addColorStop(0.88, '#ffad96');
      orbGrad.addColorStop(1, '#f08c84');

      ctx.fillStyle = orbGrad;
      ctx.strokeStyle = '#2d1522';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, worm.radius + 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ninja band wrapping around spinning orb
      ctx.strokeStyle = headbandHex;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, worm.radius - 2.2, -0.8, 0.95);
      ctx.stroke();

      // Gleaming speed-swirl specular arc
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, worm.radius - 3.6, Math.PI * 0.85, Math.PI * 1.45);
      ctx.stroke();

      // Focused spinning glint eye
      ctx.fillStyle = '#221420';
      ctx.beginPath();
      ctx.ellipse(3.6, -1.8, 1.7, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4.2, -2.5, 0.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Standing / Walking / Swinging Mochi Jelly Ninja!
      let tilt = 0;
      if (worm.locomotion === 'rope') {
        tilt = Math.max(-0.5, Math.min(0.5, worm.vel.x * 0.0011));
      } else if (worm.locomotion === 'air') {
        tilt = Math.max(-0.32, Math.min(0.32, worm.vel.x * 0.0008));
      }
      ctx.rotate(tilt);

      // Cute squishy walk hop & idle breathing pulse
      const isWalking = worm.locomotion === 'ground' && Math.abs(worm.vel.x) > 5;
      const walkBounce = isWalking ? Math.abs(Math.sin(worm.walkPhase)) : 0;
      const breathe = isWalking ? walkBounce * 0.09 : Math.sin(timeSec * 3.8) * 0.045;
      const hopY = isWalking ? -walkBounce * 2.2 : 0;

      ctx.translate(0, hopY);
      ctx.scale(worm.facing * (1 - breathe * 0.65), 1 + breathe);

      // Soft contact shadow right underneath when standing on ground
      if (worm.locomotion === 'ground') {
        ctx.fillStyle = 'rgba(12, 22, 34, 0.36)';
        ctx.beginPath();
        ctx.ellipse(0, worm.radius - 0.5 - hopY * 0.5, 10 - walkBounce * 2, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Adorable reactive crimson-tabi ninja paws (patter on ground, swing playfully in mid-air!)
      const footSwing = isWalking
        ? Math.sin(worm.walkPhase) * 4.2
        : worm.locomotion === 'rope'
          ? Math.max(-3.5, Math.min(3.5, -worm.vel.x * worm.facing * 0.008))
          : Math.sin(timeSec * 8) * 1.4;
      const footLiftL = isWalking ? Math.max(0, Math.cos(worm.walkPhase)) * 2.5 : 0;
      const footLiftR = isWalking ? Math.max(0, -Math.cos(worm.walkPhase)) * 2.5 : 0;

      ctx.fillStyle = '#7a1628';
      ctx.strokeStyle = '#240c14';
      ctx.lineWidth = 1.4;
      // Back foot
      ctx.beginPath();
      ctx.ellipse(-3.8 - footSwing * 0.6, 9.8 - footLiftL, 3.1, 2.0, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Front foot
      ctx.beginPath();
      ctx.ellipse(3.6 + footSwing * 0.6, 9.8 - footLiftR, 3.2, 2.0, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Translucent Pearlescent-Sakura Mochi Jelly Dome Silhouette
      const bodyGrad = ctx.createRadialGradient(-3.2, -5.0, 1.5, 0, 1, 13.5);
      bodyGrad.addColorStop(0, '#ffffff');
      bodyGrad.addColorStop(0.32, '#fff1db');
      bodyGrad.addColorStop(0.74, '#ffcfb3');
      bodyGrad.addColorStop(0.95, '#ff9f9b');
      bodyGrad.addColorStop(1, '#f4868f');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#2d1522';
      ctx.lineWidth = 2.2;

      // Plump mochi dumpling path (slightly cozy wide base when grounded, round teardrop in air)
      const baseFlat = worm.locomotion === 'ground' ? 1.5 : 0;
      ctx.beginPath();
      ctx.moveTo(-10.2 - baseFlat * 0.5, 4.2);
      ctx.bezierCurveTo(-11.2, -5.2, -6.2, -10.8, 0, -10.8);
      ctx.bezierCurveTo(6.5, -10.8, 11.2, -5.2, 10.2 + baseFlat * 0.5, 4.2);
      ctx.bezierCurveTo(9.8, 9.6, 5.2, 10.2, 0, 10.2);
      ctx.bezierCurveTo(-5.2, 10.2, -9.8, 9.6, -10.2 - baseFlat * 0.5, 4.2);
      ctx.closePath();
      ctx.fill();

      // Inner floating translucent jelly core (shifts gently with inertia!)
      const coreShiftX = Math.max(-2.2, Math.min(2.2, (-worm.vel.x * worm.facing) * 0.004));
      const coreShiftY = Math.max(-2.2, Math.min(2.2, -worm.vel.y * 0.004));
      ctx.fillStyle = 'rgba(255, 115, 148, 0.24)';
      ctx.beginPath();
      ctx.ellipse(coreShiftX, 2.2 + coreShiftY, 5.8, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glowing inner bottom rim light (gives true translucent jelly depth!)
      ctx.strokeStyle = 'rgba(255, 252, 240, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 1.5, 7.6, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();

      // Re-stroke crisp dark ink outline cleanly on top
      ctx.strokeStyle = '#2d1522';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-10.2 - baseFlat * 0.5, 4.2);
      ctx.bezierCurveTo(-11.2, -5.2, -6.2, -10.8, 0, -10.8);
      ctx.bezierCurveTo(6.5, -10.8, 11.2, -5.2, 10.2 + baseFlat * 0.5, 4.2);
      ctx.bezierCurveTo(9.8, 9.6, 5.2, 10.2, 0, 10.2);
      ctx.bezierCurveTo(-5.2, 10.2, -9.8, 9.6, -10.2 - baseFlat * 0.5, 4.2);
      ctx.closePath();
      ctx.stroke();

      // Glossy top-left jelly specular highlight drop
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-3.6, -7.1, 3.0, 1.45, -0.45, 0, Math.PI * 2);
      ctx.fill();

      // Ninja Headband across forehead + rear tie knot + gleaming crest plate!
      ctx.fillStyle = headbandDarkHex;
      ctx.strokeStyle = '#1f0c14';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(-10.2, -4.1, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = headbandHex;
      ctx.strokeStyle = '#240c14';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-9.8, -5.9, 19.6, 3.8, 1.8);
      ctx.fill();
      ctx.stroke();

      // Metallic ninja forehead plate with diagonal specular sheen
      ctx.fillStyle = '#e2edf8';
      ctx.strokeStyle = '#3a4a63';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.roundRect(1.6, -5.6, 5.4, 3.2, 1.0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2.4, -5.0, 2.2, 1.1);

      // Cute rosy sakura mochi cheeks
      ctx.fillStyle = 'rgba(255, 102, 134, 0.42)';
      ctx.beginPath();
      ctx.ellipse(-1.4, 3.3, 2.2, 1.3, 0, 0, Math.PI * 2);
      ctx.ellipse(6.8, 3.3, 2.0, 1.25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Expressive Mochi Eyes!
      this.drawMochiEyes(ctx, worm);
    }

    ctx.restore();
  }

  private drawMochiEyes(ctx: CanvasRenderingContext2D, worm: WormBody): void {
    const leftEyeX = 0.6;
    const rightEyeX = 5.4;
    const eyeY = 0.6;

    if (worm.isSplashed) {
      // Panicked O_O eyes on water splash!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#24121d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, 2.6, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#181018';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, 0.9, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, 0.85, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (worm.winceTimer > 0) {
      // Adorable > < squeezed eyes right after a hard wall-kick!
      ctx.strokeStyle = '#26121e';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 1.6, eyeY - 1.6);
      ctx.lineTo(leftEyeX + 1.1, eyeY);
      ctx.lineTo(leftEyeX - 1.6, eyeY + 1.6);
      ctx.moveTo(rightEyeX + 1.6, eyeY - 1.6);
      ctx.lineTo(rightEyeX - 1.0, eyeY);
      ctx.lineTo(rightEyeX + 1.6, eyeY + 1.6);
      ctx.stroke();
      return;
    }

    if (worm.isBlinking && worm.locomotion === 'ground') {
      // Soft happy blink
      ctx.strokeStyle = '#26121e';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 1.6, eyeY + 0.3);
      ctx.quadraticCurveTo(leftEyeX, eyeY - 1.0, leftEyeX + 1.6, eyeY + 0.3);
      ctx.moveTo(rightEyeX - 1.5, eyeY + 0.3);
      ctx.quadraticCurveTo(rightEyeX, eyeY - 1.0, rightEyeX + 1.5, eyeY + 0.3);
      ctx.stroke();
      return;
    }

    // Track gaze subtly toward velocity (on rope) or aim angle (on ground/air)
    let lookX = 0.5;
    let lookY = -0.2;
    if (worm.locomotion === 'rope') {
      const sp = Math.hypot(worm.vel.x, worm.vel.y);
      if (sp > 20) {
        lookX = ((worm.vel.x * worm.facing) / sp) * 0.9;
        lookY = (worm.vel.y / sp) * 0.9;
      }
    } else {
      const rad = (worm.aimElevDeg * Math.PI) / 180;
      lookX = Math.cos(rad) * 0.85;
      lookY = -Math.sin(rad) * 0.85;
    }

    // Glossy anime/cartoon mochi eyes with sparkling white catchlights
    ctx.fillStyle = '#22121d';
    ctx.beginPath();
    ctx.ellipse(leftEyeX + lookX * 0.5, eyeY + lookY * 0.5, 1.85, 2.45, 0, 0, Math.PI * 2);
    ctx.ellipse(rightEyeX + lookX * 0.5, eyeY + lookY * 0.5, 1.65, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp bright catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(leftEyeX + lookX * 0.75 + 0.5, eyeY + lookY * 0.75 - 0.8, 0.85, 0, Math.PI * 2);
    ctx.arc(rightEyeX + lookX * 0.75 + 0.45, eyeY + lookY * 0.75 - 0.8, 0.78, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawScarfRibbon(
    ctx: CanvasRenderingContext2D,
    nodes: HeadbandNode[],
    width: number,
    outlineColor: string,
    fillColor: string
  ): void {
    if (nodes.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = width + 2.1;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 1; i < nodes.length; i++) {
      ctx.lineTo(nodes[i].x, nodes[i].y);
    }
    ctx.stroke();

    ctx.strokeStyle = fillColor;
    ctx.lineWidth = width;
    ctx.stroke();

    // Fine silk sheen highlight along upper edge of scarf tail
    ctx.strokeStyle = 'rgba(255, 220, 225, 0.42)';
    ctx.lineWidth = Math.max(0.9, width * 0.28);
    ctx.stroke();
  }

  private drawGrenade(ctx: CanvasRenderingContext2D, g: Grenade, timeSec: number): void {
    ctx.save();
    ctx.translate(g.pos.x, g.pos.y);

    // Subtle fuse danger glow when < 0.8s left
    if (g.fuse < 0.8) {
      const pulse = 0.22 + 0.18 * Math.sin(timeSec * 36);
      ctx.fillStyle = `rgba(255, 92, 56, ${pulse})`;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.rotate(g.angle);
    ctx.fillStyle = '#4c6e3b';
    ctx.strokeStyle = '#192614';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 1, 5.8, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Highlight stripe on grenade body
    ctx.fillStyle = 'rgba(182, 232, 140, 0.4)';
    ctx.beginPath();
    ctx.ellipse(-2, 0.5, 1.6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#dce5f0';
    ctx.fillRect(-2.5, -7.2, 5, 2.8);

    const flicker = 2.4 + Math.sin(timeSec * 42) * 1.2;
    ctx.fillStyle = '#fff06b';
    ctx.beginPath();
    ctx.arc(3.5, -7.8, flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const secLeft = Math.ceil(Math.max(0.01, g.fuse));
    ctx.fillStyle = secLeft <= 1 ? '#ff5252' : '#ffe46b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2;
    ctx.font = '900 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.strokeText(String(secLeft), 0, -14);
    ctx.fillText(String(secLeft), 0, -14);

    ctx.restore();
  }

  /**
   * Subtle foreground silhouetted framing foliage / floating out-of-focus bokeh
   * gliding at 1.15x camera parallax along extreme outer screen edges (cinematic Ori depth!).
   */
  private drawForegroundAtmosphere(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cam: Camera,
    time: number,
    theme: BiomeTheme
  ): void {
    ctx.save();
    const [gr, gg, gb] = theme.godRayColor;

    // 4 soft drifting out-of-focus foreground bokeh dust spheres
    for (let i = 0; i < 4; i++) {
      const span = w + 320;
      const bx = ((((i * 390 - cam.x * 1.15 + time * 14) % span) + span) % span) - 160;
      const by = (i % 2 === 0 ? 64 : h - 68) + Math.sin(time * 0.9 + i * 2.3) * 18;
      const br = 22 + (i % 2) * 14;
      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
      bg.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0.12)`);
      bg.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle dark corner framing leaves/stalactites in top-left & top-right corners (outer 6% only)
    ctx.fillStyle = 'rgba(4, 9, 18, 0.36)';
    const sway = Math.sin(time * 1.4) * 5;
    // Left top corner silhouette vine cluster
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(95, 0);
    ctx.quadraticCurveTo(46 + sway * 0.4, 34, 14 + sway, 98);
    ctx.lineTo(0, 115);
    ctx.closePath();
    ctx.fill();
    // Right top corner silhouette
    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w - 95, 0);
    ctx.quadraticCurveTo(w - 46 - sway * 0.4, 34, w - 14 - sway, 92);
    ctx.lineTo(w, 110);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, theme: BiomeTheme): void {
    // Soft top atmospheric shadow wash so borderless HUD typography pops crisply over bright skies!
    const topWash = ctx.createLinearGradient(0, 0, 0, 96);
    topWash.addColorStop(0, 'rgba(5, 10, 20, 0.56)');
    topWash.addColorStop(0.55, 'rgba(5, 10, 20, 0.18)');
    topWash.addColorStop(1, 'rgba(5, 10, 20, 0)');
    ctx.fillStyle = topWash;
    ctx.fillRect(0, 0, w, 96);

    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.34,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.74
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(
      1,
      theme.id === 'abyss' || theme.id === 'volcano' || theme.id === 'neon'
        ? 'rgba(6, 5, 14, 0.46)'
        : 'rgba(5, 10, 22, 0.38)'
    );
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  private drawDebugOverlay(ctx: CanvasRenderingContext2D, worm: WormBody): void {
    ctx.save();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(worm.pos.x, worm.pos.y, worm.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(worm.pos.x, worm.pos.y);
    ctx.lineTo(worm.pos.x + worm.vel.x * 0.16, worm.pos.y + worm.vel.y * 0.16);
    ctx.stroke();

    if (worm.rope.state === 'attached' && worm.rope.activePivot) {
      const p = worm.rope.activePivot;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, worm.rope.activeLength, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillStyle = '#38bdf8';
      worm.rope.anchors.forEach((a, idx) => {
        ctx.fillText(idx === 0 ? 'ROOT' : `W${idx}(${a.winding > 0 ? 'CW' : 'CCW'})`, a.pos.x + 7, a.pos.y - 6);
      });
    }
    ctx.restore();
  }

  private drawMinimap(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    state: RenderState,
    theme: BiomeTheme
  ): void {
    const { course, worm } = state;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;

    if (this.minimapDirty || this.minimapCourseRef !== course) {
      const mctx = this.minimapCanvas.getContext('2d');
      if (mctx && course.terrain.visualCanvas) {
        mctx.clearRect(0, 0, mw, mh);
        mctx.drawImage(course.terrain.visualCanvas, 0, 0, mw, mh);
        mctx.save();
        // Small, stacked passages need a distinct silhouette in the darker biomes.
        if (course.raceLine) {
          mctx.globalCompositeOperation = 'source-atop';
          mctx.fillStyle = 'rgba(130, 177, 204, 0.38)';
          mctx.fillRect(0, 0, mw, mh);
        }
        mctx.globalCompositeOperation = 'destination-over';
        mctx.fillStyle = course.raceLine ? '#050d19' : theme.skyStops[0];
        mctx.fillRect(0, 0, mw, mh);
        mctx.restore();
        const waterY = (course.terrain.waterLevel / course.terrain.height) * mh;
        mctx.fillStyle = theme.liquidStops[0];
        mctx.fillRect(0, waterY, mw, mh - waterY);
      }
      this.minimapCourseRef = course;
      this.minimapDirty = false;
    }

    const compact = Boolean(state.compactMobile);
    const portrait = compact && viewH > viewW;
    const isMp = Boolean(state.multiplayerRoomCode);
    const scale = portrait ? 0.5 : compact ? 0.62 : 1;
    const aspect = course.terrain.width / course.terrain.height;
    const mapWidth = course.sky ? Math.min(mw, Math.max(88, mh * aspect * 1.08)) : mw;
    const drawW = Math.round(mapWidth * scale);
    const drawH = Math.round(mh * scale);
    const headerH = compact ? 0 : isMp ? 20 : 0;
    const x = viewW - drawW - (portrait ? 12 : compact ? 14 : 20) - (state.safeInsets?.right ?? 0);
    const y = (compact ? (portrait ? 104 : 50) : 79 + headerH) + (state.safeInsets?.top ?? 0);
    const sx = drawW / course.terrain.width;
    const sy = drawH / course.terrain.height;

    ctx.save();
    // Let the rope and the next anchor show through when the compact map
    // covers the player or the current line of fire. Never move the HUD.
    let opacity = 1;
    if (course.raceLine || worm.rope.state !== 'idle') {
      const px = viewW / 2 + (worm.pos.x - state.camera.x) * state.camera.zoom;
      const py = viewH / 2 + (worm.pos.y - state.camera.y) * state.camera.zoom;
      const aim = worm.getAimDir();
      const reach = Math.min(190, state.maxRopeLength * state.camera.zoom);
      for (let i = 0; i <= 6; i++) {
        const ax = px + aim.x * reach * i / 6;
        const ay = py + aim.y * reach * i / 6;
        const gap = Math.hypot(Math.max(x - ax, ax - x - drawW, 0), Math.max(y - ay, ay - y - drawH, 0));
        opacity = Math.min(opacity, (i === 0 ? 0.12 : 0.34) + gap / 58);
      }
      const tip = worm.rope.state === 'attached' ? worm.rope.activePivot
        : worm.rope.state !== 'idle' ? worm.rope.tipPos : null;
      if (tip) {
        const tx = viewW / 2 + (tip.x - state.camera.x) * state.camera.zoom + this.frameShake.x;
        const ty = viewH / 2 + (tip.y - state.camera.y) * state.camera.zoom + this.frameShake.y;
        const gap = Math.hypot(Math.max(x - tx, tx - x - drawW, 0), Math.max(y - headerH - ty, ty - y - drawH, 0));
        opacity = Math.min(opacity, 0.06 + gap / 36);
      }
      ctx.globalAlpha = opacity;
    }
    // Subtle dark drop backdrop + crisp framed tactical casing
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = compact ? 10 : 18;
    ctx.fillStyle = 'rgba(5, 11, 22, 0.84)';
    ctx.fillRect(x - 1, y - headerH - 1, drawW + 2, drawH + headerH + 2);
    ctx.shadowBlur = 0;

    // Multiplayer Tactical Header Strip above Minimap (Desktop)
    if (headerH > 0) {
      const hdrGrad = ctx.createLinearGradient(x, y - headerH, x + drawW, y - headerH);
      hdrGrad.addColorStop(0, 'rgba(10, 22, 42, 0.96)');
      hdrGrad.addColorStop(1, 'rgba(7, 15, 30, 0.92)');
      ctx.fillStyle = hdrGrad;
      ctx.fillRect(x, y - headerH, drawW, headerH);

      // Subtle divider under header
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + drawW, y);
      ctx.stroke();

      // Pulsing emerald live dot
      const pulse = 0.65 + 0.35 * Math.sin(state.timeSec * 5.2);
      ctx.fillStyle = `rgba(70, 240, 146, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x + 9, y - headerH / 2, 3, 0, Math.PI * 2);
      ctx.fill();

      // Label: LIVE MAP · ROOM XXXX
      ctx.font = '800 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(232, 244, 255, 0.92)';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const badgeText = state.multiplayerMapBadge ?? 'LIVE MAP';
      const roomText = drawW < 190 ? state.multiplayerRoomCode! : `${badgeText} · ${state.multiplayerRoomCode}`;
      ctx.fillText(roomText, x + 17, y - headerH / 2 + 0.5, drawW - (drawW < 148 ? 23 : 88));

      // Rule indicator chip on right of minimap header
      const blastsOn = Boolean(state.allowGrenades);
      ctx.textAlign = 'right';
      ctx.font = '900 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = blastsOn ? '#ffb074' : '#7dd3fc';
      if (drawW >= 148) ctx.fillText(blastsOn ? 'BLAST ON' : 'PURE ROPE', x + drawW - 8, y - headerH / 2 + 0.5);
      ctx.textAlign = 'left';
    }

    ctx.globalAlpha = (compact ? 0.82 : 0.92) * opacity;
    ctx.drawImage(this.minimapCanvas, x, y, drawW, drawH);
    ctx.globalAlpha = opacity;
    if (course.sky) drawSkyMap(ctx, course.sky, state.interactive.raceTime, x, y, sx, sy);

    // Live Camera Viewport Frame inside minimap so players instantly see map scale & context
    const camHalfW = viewW / (2 * Math.max(0.3, state.camera.zoom));
    const camHalfH = viewH / (2 * Math.max(0.3, state.camera.zoom));
    const vx = Math.max(0, (state.camera.x - camHalfW) * sx);
    const vy = Math.max(0, (state.camera.y - camHalfH) * sy);
    const vw = Math.min(drawW - vx, camHalfW * 2 * sx);
    const vh = Math.min(drawH - vy, camHalfH * 2 * sy);
    if (vw > 4 && vh > 4) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.fillRect(x + vx, y + vy, vw, vh);
      ctx.strokeStyle = 'rgba(255, 240, 178, 0.42)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + vx + 0.5, y + vy + 0.5, Math.max(1, vw - 1), Math.max(1, vh - 1));
    }

    // Subtle hairline border + engraved tactical corner L-brackets
    ctx.strokeStyle = isMp ? 'rgba(70, 240, 146, 0.24)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 0.5, y - headerH - 0.5, drawW + 1, drawH + headerH + 1);

    ctx.strokeStyle = isMp ? 'rgba(70, 240, 146, 0.78)' : 'rgba(255, 228, 142, 0.65)';
    ctx.lineWidth = compact ? 1.3 : 1.7;
    const bl = compact ? 8 : 11;
    const topY = y - headerH;
    ctx.beginPath();
    // TL
    ctx.moveTo(x - 2, topY + bl);
    ctx.lineTo(x - 2, topY - 2);
    ctx.lineTo(x + bl, topY - 2);
    // TR
    ctx.moveTo(x + drawW - bl, topY - 2);
    ctx.lineTo(x + drawW + 2, topY - 2);
    ctx.lineTo(x + drawW + 2, topY + bl);
    // BL
    ctx.moveTo(x - 2, y + drawH - bl);
    ctx.lineTo(x - 2, y + drawH + 2);
    ctx.lineTo(x + bl, y + drawH + 2);
    // BR
    ctx.moveTo(x + drawW - bl, y + drawH + 2);
    ctx.lineTo(x + drawW + 2, y + drawH + 2);
    ctx.lineTo(x + drawW + 2, y + drawH - bl);
    ctx.stroke();

    // Start beacon (emerald)
    const startX = x + course.spawn.x * sx;
    const startY = y + course.spawn.y * sy;
    ctx.fillStyle = '#46f092';
    ctx.beginPath();
    ctx.arc(startX, startY, 2.5, 0, Math.PI * 2);
    ctx.fill();

    if (course.raceLine) {
      ctx.fillStyle = '#ffe775';
      for (const star of state.interactive.stars) {
        if (!star.collected) ctx.fillRect(x + star.x * sx - 1, y + star.y * sy - 1, 2, 2);
      }
    }

    // Checkpoint diamond nodes
    for (const cp of course.checkpoints) {
      const cpx = x + cp.pos.x * sx;
      const cpy = y + cp.pos.y * sy;
      const reached = state.visitedCheckpointIds
        ? state.visitedCheckpointIds.has(cp.id)
        : state.activeCheckpointId >= cp.id;
      ctx.fillStyle = reached ? '#4ee3ff' : 'rgba(186, 210, 236, 0.78)';
      ctx.beginPath();
      ctx.moveTo(cpx, cpy - 3.2);
      ctx.lineTo(cpx + 3.2, cpy);
      ctx.lineTo(cpx, cpy + 3.2);
      ctx.lineTo(cpx - 3.2, cpy);
      ctx.closePath();
      ctx.fill();
    }

    // Glowing gold Finish diamond beacon
    const finX = x + course.finishPos.x * sx;
    const finY = y + course.finishPos.y * sy;
    ctx.fillStyle = 'rgba(255, 224, 102, 0.28)';
    ctx.beginPath();
    ctx.arc(finX, finY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.moveTo(finX, finY - 4);
    ctx.lineTo(finX + 4, finY);
    ctx.lineTo(finX, finY + 4);
    ctx.lineTo(finX - 4, finY);
    ctx.closePath();
    ctx.fill();

    // PB & Leaderboard Rival Ghost dots on minimap
    for (const g of state.ghosts) {
      const gx = x + g.sample.pos.x * sx;
      const gy = y + g.sample.pos.y * sy;
      ctx.fillStyle = g.isRival ? '#ffe066' : '#4ee3ff';
      const sz = g.isRival ? 4.1 : 3.4;
      ctx.beginPath();
      ctx.moveTo(gx, gy - sz);
      ctx.lineTo(gx + sz, gy);
      ctx.lineTo(gx, gy + sz);
      ctx.lineTo(gx - sz, gy);
      ctx.closePath();
      ctx.fill();
      if (g.isRival) {
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Live multiplayer opponent beacons on minimap (with #1 leader gold ring!)
    if (state.remoteRacers) {
      for (const r of state.remoteRacers) {
        const rx = x + r.pos.x * sx;
        const ry = y + r.pos.y * sy;
        ctx.fillStyle = `${r.colorHex}44`;
        ctx.beginPath();
        ctx.arc(rx, ry, 6.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = r.colorHex;
        ctx.strokeStyle = r.place === 1 ? '#ffe066' : '#081120';
        ctx.lineWidth = r.place === 1 ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.arc(rx, ry, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Glowing pulsing Mochi Hero beacon on minimap (matches player's room headband color!)
    const hx = x + worm.pos.x * sx;
    const hy = y + worm.pos.y * sy;
    const heroPulseR = 6.5 + Math.sin(state.timeSec * 6.5) * 1.5;
    ctx.fillStyle = `${state.heroHeadbandHex ?? '#ff9f9b'}48`;
    ctx.beginPath();
    ctx.arc(hx, hy, heroPulseR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = state.heroHeadbandHex ?? '#ff9f9b';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(hx, hy, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
