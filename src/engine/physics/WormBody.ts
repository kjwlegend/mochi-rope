import { Vec2, clone, dot } from '../math/Vec2';
import type { RopeControlMode } from '../input/KeyBindings';
import { PhysicsConfig } from './PhysicsConfig';
import { NinjaRope, RopeEvents } from './NinjaRope';
import { PixelTerrain } from './PixelTerrain';

export type WormLocomotionState = 'ground' | 'air' | 'rope' | 'rope_roll';

export interface WormInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  firePressed: boolean;         // Space press edge-trigger
  fireHeld?: boolean;           // Space currently held down (used in 'hold' rope control mode)
  ropeMode?: RopeControlMode;   // 'toggle' (default) | 'hold'
  forwardJumpPressed: boolean;  // Enter single-tap
  highJumpPressed: boolean;     // Backspace single-tap
  backflipPressed: boolean;     // Enter or Backspace double-tap
}

export interface WormEvents extends RopeEvents {
  onJump?: (kind: 'forward' | 'high' | 'backflip') => void;
  onWallBounce?: (pos: Vec2, normal: Vec2, impactSpeed: number) => void;
  onLand?: (pos: Vec2, impactSpeed: number) => void;
  onWaterSplash?: (pos: Vec2, impactVy: number) => void;
}

export interface HeadbandNode {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface AfterimageGhost {
  x: number;
  y: number;
  spinAngle: number;
  isRolling: boolean;
  facing: -1 | 1;
  alpha: number;
}

/**
 * Mochi Jelly Ninja physical body with authentic rigid-rope kinematics:
 * - Compact circle collider (r = 10px) for snag-free cave navigation
 * - Pixel slope walking + Enter/Backspace Jump & Backflip
 * - High on-rope wall-bounce kick vs calm grounded off-rope landing
 * - Squishy harmonic jelly wobble, blinking/wincing expressions, twin ninja scarf tails,
 *   and luminous high-speed afterimage ghosts
 */
export class WormBody {
  readonly radius = 10;

  pos: Vec2;
  vel: Vec2 = { x: 0, y: 0 };
  facing: -1 | 1 = 1;
  /** Elevation angle in degrees: -12 (slightly down) to 90 (straight up). */
  aimElevDeg = 45;
  locomotion: WormLocomotionState = 'air';

  // Visual animation state (jelly squish, wobble, expressions)
  spinAngle = 0;        // Used in rope_roll & backflip
  spinSpeed = 0;
  walkPhase = 0;
  squash = 0;           // 0..1 bounce squash timer
  lastBounceNormal: Vec2 = { x: 0, y: -1 };
  isBackflipping = false;

  // Damped harmonic jelly jiggle oscillator (purely visual — keeps physics 100% locked)
  wobbleAmp = 0;
  wobblePhase = 0;
  wobbleAngle = 0;

  // Cute facial expression timers
  blinkTimer = 3.2;
  isBlinking = false;
  winceTimer = 0;
  isSplashed = false;

  /** Grace window allowing a 2nd Enter/Backspace tap right after liftoff to convert into Backflip. */
  private jumpConvertTimer = 0;
  /** Prevents Up/Down held during rope reeling from hijacking the next 45° mid-air rope shot! */
  private aimHeldLockUntilRelease = false;

  // Twin Verlet ninja scarf ribbon tails (primary + shorter secondary tail)
  readonly headband: HeadbandNode[] = [];
  readonly headband2: HeadbandNode[] = [];

  // High-speed motion afterimages
  readonly afterimages: AfterimageGhost[] = [];
  private afterimageTimer = 0;

  readonly rope = new NinjaRope();

  constructor(spawn: Vec2) {
    this.pos = clone(spawn);
    this.initHeadband(spawn);
  }

  private initHeadband(origin: Vec2): void {
    this.headband.length = 0;
    this.headband2.length = 0;
    for (let i = 0; i < 6; i++) {
      this.headband.push({
        x: origin.x - i * 4.2 * this.facing,
        y: origin.y - 4.5,
        px: origin.x - i * 4.2 * this.facing,
        py: origin.y - 4.5,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.headband2.push({
        x: origin.x - i * 3.6 * this.facing,
        y: origin.y - 3.2,
        px: origin.x - i * 3.6 * this.facing,
        py: origin.y - 3.2,
      });
    }
  }

  triggerJellyWobble(amp: number, angleRad: number): void {
    if (amp > this.wobbleAmp * 0.7) {
      this.wobbleAmp = Math.min(0.52, amp);
      this.wobbleAngle = angleRad;
      this.wobblePhase = 0;
    }
  }

  respawn(spawn: Vec2, facing: -1 | 1 = 1): void {
    this.pos = clone(spawn);
    this.vel = { x: 0, y: 0 };
    this.facing = facing;
    this.aimElevDeg = 45;
    this.locomotion = 'air';
    this.spinAngle = 0;
    this.spinSpeed = 0;
    this.squash = 0;
    this.wobbleAmp = 0.25;
    this.wobblePhase = 0;
    this.wobbleAngle = -Math.PI / 2;
    this.winceTimer = 0;
    this.isSplashed = false;
    this.isBackflipping = false;
    this.afterimages.length = 0;
    this.rope.reset();
    this.initHeadband(spawn);
  }

  getAimDir(): Vec2 {
    const rad = (this.aimElevDeg * Math.PI) / 180;
    return {
      x: Math.cos(rad) * this.facing,
      y: -Math.sin(rad),
    };
  }

  private releaseAttachedRope(
    input: WormInputState,
    cfg: PhysicsConfig,
    events: WormEvents | undefined,
    retractVisual: boolean
  ): void {
    // Carry over active inward reel-in momentum so Up + release launches cleanly upward!
    const reelBoost = this.rope.consumeReelLaunchVel();
    if (retractVisual) {
      this.rope.forceRetract(this.pos, cfg, events);
    } else {
      this.rope.detach(events);
    }
    this.locomotion = 'rope_roll';
    this.vel.x += reelBoost.x;
    this.vel.y += reelBoost.y;
    if (cfg.detachUpBoost > 0) {
      this.vel.y -= cfg.detachUpBoost;
    }
    // Set rolling spin direction based on horizontal momentum
    const speed = Math.hypot(this.vel.x, this.vel.y);
    const dirSign = Math.abs(this.vel.x) > 15 ? Math.sign(this.vel.x) : this.facing;
    this.spinSpeed = dirSign * Math.max(8, Math.min(24, speed * 0.032));
    if (cfg.midAirAimMode === 'snap45') {
      this.aimElevDeg = 45;
      // If player was holding Up/Down while reeling, require a fresh press to shift away from 45°!
      if (input.up || input.down) {
        this.aimHeldLockUntilRelease = true;
      }
    }
  }

  step(
    dt: number,
    input: WormInputState,
    terrain: PixelTerrain,
    cfg: PhysicsConfig,
    events?: WormEvents
  ): void {
    const prevPos = clone(this.pos);
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const ropeMode: RopeControlMode = input.ropeMode ?? 'toggle';

    // 1. Handle Rope Key (Default Toggle Mode vs Hold-to-Rope Mode)
    if (ropeMode === 'hold') {
      const fireHeld = input.fireHeld ?? false;
      if (input.firePressed && fireHeld) {
        if (this.rope.state === 'idle' || this.rope.state === 'retracting') {
          if (moveDir !== 0) {
            this.facing = moveDir > 0 ? 1 : -1;
          }
          this.rope.shoot(this.pos, this.getAimDir(), events);
        }
      } else if (!fireHeld) {
        if (this.rope.state === 'attached') {
          this.releaseAttachedRope(input, cfg, events, true);
        } else if (this.rope.state === 'shooting') {
          this.rope.forceRetract(this.pos, cfg, events);
        }
      }
    } else if (input.firePressed) {
      if (this.rope.state === 'attached') {
        this.releaseAttachedRope(input, cfg, events, false);
      } else if (this.rope.state === 'idle' || this.rope.state === 'retracting') {
        // Allow facing override right on the firing frame
        if (moveDir !== 0) {
          this.facing = moveDir > 0 ? 1 : -1;
        }
        this.rope.shoot(this.pos, this.getAimDir(), events);
      } else if (this.rope.state === 'shooting') {
        // Pressing Space mid-flight cancels an errant shot quickly
        this.rope.detach(events);
      }
    }

    // 2. Update facing & manual aiming when not attached
    if (this.rope.state !== 'attached') {
      if (moveDir !== 0) {
        this.facing = moveDir > 0 ? 1 : -1;
      }
      if (!input.up && !input.down) {
        this.aimHeldLockUntilRelease = false;
      }
      const aimInput = (input.up ? 1 : 0) - (input.down ? 1 : 0);
      if (aimInput !== 0 && !this.aimHeldLockUntilRelease) {
        this.aimElevDeg = Math.max(-12, Math.min(90, this.aimElevDeg + aimInput * cfg.aimSpeedDeg * dt));
      }
    } else if (moveDir !== 0) {
      // Face the direction you're swinging / pumping
      this.facing = moveDir > 0 ? 1 : -1;
    }

    // 3. Locomotion update
    if (this.jumpConvertTimer > 0) {
      this.jumpConvertTimer = Math.max(0, this.jumpConvertTimer - dt);
    }

    if (this.rope.state === 'attached') {
      this.locomotion = 'rope';
      this.isBackflipping = false;
      this.jumpConvertTimer = 0;
      this.spinAngle = 0;

      // Gravity + integrate position
      this.vel.y += cfg.gravity * dt;
      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;

      // Rope wrap + swing pump + reel + inextensible constraint
      this.rope.stepAttached(dt, prevPos, this.pos, this.vel, input, terrain, cfg, events);
    } else if (this.locomotion === 'ground') {
      this.stepGround(dt, moveDir, input, terrain, cfg, events);
    } else {
      // Allow seamless double-tap Enter/Backspace conversion into Backflip right after takeoff
      if (input.backflipPressed && this.locomotion === 'air' && this.jumpConvertTimer > 0) {
        this.jumpConvertTimer = 0;
        this.isBackflipping = true;
        this.vel.x = -this.facing * cfg.backflipVx;
        this.vel.y = cfg.backflipVy;
        this.spinAngle = 0;
        this.spinSpeed = -this.facing * 15;
        events?.onJump?.('backflip');
      }

      // Airborne ('air' or 'rope_roll')
      this.vel.y += cfg.gravity * dt;
      if (moveDir !== 0) {
        this.vel.x += moveDir * cfg.airControlAccel * dt;
      }
      // Subtle airborne drag so horizontal inertia feels grounded & readable like original WA
      if (cfg.velocityDamping > 0) {
        const airDamp = Math.exp(-cfg.velocityDamping * 0.62 * dt);
        this.vel.x *= airDamp;
        if (this.vel.y < 0) {
          this.vel.y *= airDamp;
        }
      }
      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;

      if (this.locomotion === 'rope_roll' || this.isBackflipping) {
        this.spinAngle += this.spinSpeed * dt;
      }
    }

    // 4. Clamp terminal velocity for anti-tunneling safety
    const curSpeed = Math.hypot(this.vel.x, this.vel.y);
    if (curSpeed > cfg.maxSpeed) {
      const s = cfg.maxSpeed / curSpeed;
      this.vel.x *= s;
      this.vel.y *= s;
    }

    // 5. Terrain collision resolution (pixel circle collision + smooth wall bounce)
    if (this.locomotion !== 'ground') {
      this.resolveTerrainCollision(terrain, cfg, events);
    }

    // 6. Advance rope projectile if shooting or retracting
    if (this.rope.state === 'shooting' || this.rope.state === 'retracting') {
      const justAttached = this.rope.updateProjectile(dt, this.pos, terrain, cfg, events);
      if (justAttached) {
        this.locomotion = 'rope';
        this.isBackflipping = false;
        this.triggerJellyWobble(0.18, Math.atan2(this.rope.shootDir.y, this.rope.shootDir.x));
      }
    }

    // 7. Re-validate rope tautness after terrain push-out so rope never looks stretched
    if (this.rope.state === 'attached' && this.rope.activePivot) {
      const pivot = this.rope.activePivot;
      const activeLen = this.rope.activeLength;
      const d = Math.hypot(this.pos.x - pivot.x, this.pos.y - pivot.y);
      if (d > activeLen + 0.5) {
        // Only pull back if target point is not inside solid terrain
        const rx = (this.pos.x - pivot.x) / d;
        const ry = (this.pos.y - pivot.y) / d;
        const candX = pivot.x + rx * activeLen;
        const candY = pivot.y + ry * activeLen;
        if (!terrain.collideCircle(candX, candY, this.radius - 0.5).hit) {
          this.pos.x = candX;
          this.pos.y = candY;
        }
      }
    }

    // 8. Visual timers, jelly harmonic wobble, expressions, afterimages & ninja scarf
    if (this.squash > 0) {
      this.squash = Math.max(0, this.squash - dt * 6);
    }
    if (this.wobbleAmp > 0.005) {
      this.wobblePhase += dt * 36;
      this.wobbleAmp *= Math.exp(-8.5 * dt);
    } else {
      this.wobbleAmp = 0;
    }
    if (this.winceTimer > 0) {
      this.winceTimer = Math.max(0, this.winceTimer - dt);
    }
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      if (this.isBlinking) {
        this.isBlinking = false;
        this.blinkTimer = 2.6 + Math.random() * 2.4;
      } else {
        this.isBlinking = true;
        this.blinkTimer = 0.11;
      }
    }

    // Update luminous motion afterimages at high speeds or during backflips
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= dt * 4.6;
      if (this.afterimages[i].alpha <= 0) {
        this.afterimages.splice(i, 1);
      }
    }
    const spdNow = Math.hypot(this.vel.x, this.vel.y);
    if (spdNow > 315 || this.isBackflipping) {
      this.afterimageTimer += dt;
      if (this.afterimageTimer >= 0.026) {
        this.afterimageTimer = 0;
        this.afterimages.push({
          x: this.pos.x,
          y: this.pos.y,
          spinAngle: this.spinAngle,
          isRolling: this.locomotion === 'rope_roll' || this.isBackflipping,
          facing: this.facing,
          alpha: Math.min(0.45, 0.18 + (spdNow - 280) / 900),
        });
        if (this.afterimages.length > 7) {
          this.afterimages.shift();
        }
      }
    }

    this.updateHeadband(dt);

    // 9. Water splash check
    if (this.pos.y >= terrain.waterLevel) {
      const impactVy = Math.max(90, Math.abs(this.vel.y) + Math.abs(this.vel.x) * 0.25);
      this.rope.reset();
      this.isSplashed = true;
      // Plunge into water with smooth initial drag + squishy water-slap wobble
      this.vel.x *= 0.42;
      this.vel.y = Math.max(110, Math.min(340, this.vel.y * 0.55));
      this.triggerJellyWobble(0.36, -Math.PI / 2);
      events?.onWaterSplash?.(clone(this.pos), impactVy);
    }
  }

  /**
   * Simulates realistic viscous underwater plunging while submerged after a water splash.
   */
  stepSubmerged(dt: number): void {
    const drag = Math.exp(-5.4 * dt);
    this.vel.x *= drag;
    this.vel.y = this.vel.y * drag + 85 * dt; // Gentle underwater sinking
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;

    if (this.wobbleAmp > 0.005) {
      this.wobblePhase += dt * 26;
      this.wobbleAmp *= Math.exp(-6.5 * dt);
    } else {
      this.wobbleAmp = 0;
    }

    // Scarf floats gently upward underwater!
    this.stepRibbonUnderwater(this.headband, this.pos.x - this.facing * 5.2, this.pos.y - 4.5, 4.3, dt);
    this.stepRibbonUnderwater(this.headband2, this.pos.x - this.facing * 5.6, this.pos.y - 2.6, 3.6, dt);

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= dt * 6;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }
  }

  private stepRibbonUnderwater(
    nodes: HeadbandNode[],
    anchorX: number,
    anchorY: number,
    segLen: number,
    dt: number
  ): void {
    if (nodes.length === 0) return;
    nodes[0].x = anchorX;
    nodes[0].y = anchorY;
    nodes[0].px = anchorX;
    nodes[0].py = anchorY;

    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = (n.x - n.px) * 0.78;
      const vy = (n.y - n.py) * 0.78;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + Math.sin(this.wobblePhase * 0.3 + i) * 14 * dt;
      n.y += vy - 180 * dt * dt * 16; // Buoyant upward drift underwater
    }

    for (let iter = 0; iter < 3; iter++) {
      nodes[0].x = anchorX;
      nodes[0].y = anchorY;
      for (let i = 1; i < nodes.length; i++) {
        const prev = nodes[i - 1];
        const curr = nodes[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const d = Math.hypot(dx, dy);
        if (d > 1e-4) {
          const diff = (d - segLen) / d;
          curr.x -= dx * diff;
          curr.y -= dy * diff;
        }
      }
    }
  }

  private stepGround(
    dt: number,
    moveDir: number,
    input: WormInputState,
    terrain: PixelTerrain,
    cfg: PhysicsConfig,
    events?: WormEvents
  ): void {
    // Check jumps first (backflip > high jump > forward jump)
    if (input.backflipPressed) {
      this.locomotion = 'air';
      this.isBackflipping = true;
      this.vel.x = -this.facing * cfg.backflipVx;
      this.vel.y = cfg.backflipVy;
      this.spinAngle = 0;
      this.spinSpeed = -this.facing * 15;
      this.pos.y -= 2;
      this.triggerJellyWobble(0.32, Math.PI / 2);
      events?.onJump?.('backflip');
      return;
    }

    if (input.highJumpPressed) {
      this.locomotion = 'air';
      this.isBackflipping = false;
      this.jumpConvertTimer = 0.22;
      this.vel.x = this.facing * cfg.highJumpVx;
      this.vel.y = cfg.highJumpVy;
      this.pos.y -= 2;
      this.triggerJellyWobble(0.28, Math.PI / 2);
      events?.onJump?.('high');
      return;
    }

    if (input.forwardJumpPressed) {
      this.locomotion = 'air';
      this.isBackflipping = false;
      this.jumpConvertTimer = 0.22;
      this.vel.x = this.facing * cfg.forwardJumpVx;
      this.vel.y = cfg.forwardJumpVy;
      this.pos.y -= 2;
      this.triggerJellyWobble(0.24, Math.PI / 2);
      events?.onJump?.('forward');
      return;
    }

    // Ground walking with pixel slope climbing
    this.vel.y = 0;
    if (moveDir !== 0) {
      this.walkPhase += dt * 13;
      const stepDx = moveDir * cfg.walkSpeed * dt;
      const nextX = this.pos.x + stepDx;

      // Try stepping up slopes up to 7px
      let moved = false;
      for (let lift = 0; lift <= 7; lift++) {
        const testY = this.pos.y - lift;
        if (!terrain.collideCircle(nextX, testY, this.radius).hit) {
          this.pos.x = nextX;
          this.pos.y = testY;
          this.vel.x = moveDir * cfg.walkSpeed;
          moved = true;
          break;
        }
      }
      if (!moved) {
        this.vel.x = 0;
      }
    } else {
      this.vel.x *= 0.6;
      if (Math.abs(this.vel.x) < 2) this.vel.x = 0;
    }

    // Snap down onto gentle downward slopes (up to 7px), otherwise step off ledge into air
    let grounded = false;
    for (let drop = 1; drop <= 7; drop++) {
      if (terrain.collideCircle(this.pos.x, this.pos.y + drop, this.radius).hit) {
        this.pos.y += drop - 1;
        grounded = true;
        break;
      }
    }

    if (!grounded) {
      this.locomotion = 'air';
      this.isBackflipping = false;
    }
  }

  private resolveTerrainCollision(
    terrain: PixelTerrain,
    cfg: PhysicsConfig,
    events?: WormEvents
  ): void {
    let bounced = false;
    let bestImpactSpeed = 0;
    let bounceNormal: Vec2 = { x: 0, y: -1 };
    let bouncePoint: Vec2 = clone(this.pos);

    for (let iter = 0; iter < 4; iter++) {
      const col = terrain.collideCircle(this.pos.x, this.pos.y, this.radius);
      if (!col.hit) break;

      // Push worm cleanly out along smooth surface normal
      const pushDist = col.penetration + 0.35;
      this.pos.x += col.normal.x * pushDist;
      this.pos.y += col.normal.y * pushDist;

      const vn = dot(this.vel, col.normal);
      if (vn < 0) {
        const impact = -vn;
        if (impact > bestImpactSpeed) {
          bestImpactSpeed = impact;
          bounceNormal = col.normal;
          bouncePoint = col.contactPoint;
        }

        const isFloor = col.normal.y < -0.58;
        const isWall = Math.abs(col.normal.x) > 0.45;

        if (this.locomotion === 'rope') {
          // Authentic Worms Armageddon ON-ROPE bounce:
          // Extra-snappy elastic wall-kick so slamming into walls flings the hero strongly UPWARD!
          const restitution = isWall
            ? cfg.wallBounceRope
            : isFloor
              ? cfg.wallBounceRope * 0.78
              : cfg.wallBounceRope * 0.90;
          const vtx = this.vel.x - vn * col.normal.x;
          const vty = this.vel.y - vn * col.normal.y;
          // Preserve 100% tangential velocity along walls/ceilings so upward momentum never dies!
          const newVn = impact < 24 ? 0 : -restitution * vn;
          this.vel.x = vtx + newVn * col.normal.x;
          this.vel.y = vty + newVn * col.normal.y;

          // Strong WA wall-kick upward lift when slamming into a vertical wall on rope
          if (isWall && impact > 55 && this.rope.activePivot && this.pos.y > this.rope.activePivot.y - 16) {
            this.vel.y -= Math.min(120, impact * 0.25);
          }

          bounced = impact >= 32;
        } else if (this.locomotion === 'rope_roll') {
          // OFF-ROPE after releasing: grounded & controlled (NO rubber superball bouncing!)
          if (isFloor && impact < 220) {
            this.vel.x *= 0.52;
            this.vel.y = 0;
            this.locomotion = 'ground';
            this.spinAngle = 0;
            this.spinSpeed = 0;
            this.isBackflipping = false;
            if (impact > 40) {
              this.triggerJellyWobble(Math.min(0.36, impact / 480), -Math.PI / 2);
            }
            events?.onLand?.(col.contactPoint, impact);
          } else {
            const restitution = isFloor ? 0.22 : 0.34;
            const vtx = this.vel.x - vn * col.normal.x;
            const vty = this.vel.y - vn * col.normal.y;
            const tanKeep = isFloor ? 0.72 : 0.88;
            const newVn = impact < 45 ? 0 : -restitution * vn;
            this.vel.x = vtx * tanKeep + newVn * col.normal.x;
            this.vel.y = vty * tanKeep + newVn * col.normal.y;
            const dirSign = Math.abs(this.vel.x) > 10 ? Math.sign(this.vel.x) : -Math.sign(this.spinSpeed || 1);
            this.spinSpeed = dirSign * Math.max(7, Math.min(18, Math.hypot(this.vel.x, this.vel.y) * 0.03));
            bounced = impact >= 55;
          }
        } else {
          // Normal 'air' state (after jumping/walking off ledge): crisp, firm landing
          if (isFloor && impact < 290) {
            this.vel.y = 0;
            this.vel.x *= 0.42;
            this.locomotion = 'ground';
            this.isBackflipping = false;
            this.spinAngle = 0;
            this.spinSpeed = 0;
            events?.onLand?.(col.contactPoint, impact);
          } else {
            const e = isFloor ? 0.16 : 0.24;
            this.vel.x -= (1 + e) * vn * col.normal.x;
            this.vel.y -= (1 + e) * vn * col.normal.y;
            if (impact > 95) bounced = true;
          }
        }
      }
    }

    if (bounced && bestImpactSpeed > 55) {
      this.squash = Math.min(1, bestImpactSpeed / 300);
      this.lastBounceNormal = bounceNormal;
      this.triggerJellyWobble(
        Math.min(0.5, 0.18 + bestImpactSpeed / 650),
        Math.atan2(bounceNormal.y, bounceNormal.x)
      );
      if (bestImpactSpeed > 150) {
        this.winceTimer = 0.19;
      }
      events?.onWallBounce?.(bouncePoint, bounceNormal, bestImpactSpeed);
    }
  }

  private updateHeadband(dt: number): void {
    this.stepRibbon(this.headband, this.pos.x - this.facing * 5.2, this.pos.y - 4.5, 4.3, 0.88, 1.0, dt);
    this.stepRibbon(this.headband2, this.pos.x - this.facing * 5.6, this.pos.y - 2.6, 3.6, 0.85, 1.25, dt);
  }

  private stepRibbon(
    nodes: HeadbandNode[],
    anchorX: number,
    anchorY: number,
    segLen: number,
    drag: number,
    flutterScale: number,
    dt: number
  ): void {
    if (nodes.length === 0) return;

    nodes[0].x = anchorX;
    nodes[0].y = anchorY;
    nodes[0].px = anchorX;
    nodes[0].py = anchorY;

    const windX = -this.facing * 32 - this.vel.x * 0.085;
    const windY = 110 * flutterScale - this.vel.y * 0.065;

    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = (n.x - n.px) * drag;
      const vy = (n.y - n.py) * drag;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + windX * dt * dt * 16;
      n.y += vy + windY * dt * dt * 16;
    }

    for (let iter = 0; iter < 3; iter++) {
      nodes[0].x = anchorX;
      nodes[0].y = anchorY;
      for (let i = 1; i < nodes.length; i++) {
        const prev = nodes[i - 1];
        const curr = nodes[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const d = Math.hypot(dx, dy);
        if (d > 1e-4) {
          const diff = (d - segLen) / d;
          curr.x -= dx * diff;
          curr.y -= dy * diff;
        }
      }
    }
  }
}
