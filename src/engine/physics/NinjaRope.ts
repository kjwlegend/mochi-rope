import { Vec2, clone, dist, dot, normalize, sub } from '../math/Vec2';
import { PhysicsConfig } from './PhysicsConfig';
import { PixelTerrain, TerrainMat } from './PixelTerrain';
import { RopeAnchor, computeWrappedLength, updateRopeWrapping } from './RopeWrapper';

export type RopeState = 'idle' | 'shooting' | 'attached' | 'retracting';

export interface RopeEvents {
  onShoot?: () => void;
  onAttach?: (pos: Vec2, mat: TerrainMat) => void;
  onDetach?: () => void;
  onMiss?: () => void;
  onReelTick?: (reelingIn: boolean) => void;
}

/**
 * Worms Armageddon-faithful Ninja Rope simulation:
 * - Fast projectile extension anchored to the moving worm
 * - Multi-pivot pixel-corner wrapping & unwrapping
 * - Rigid inextensible pendulum constraint (zero bungee stretch)
 * - Active rotational swinging + figure-skater reel-in whip acceleration
 */
export class NinjaRope {
  state: RopeState = 'idle';
  anchors: RopeAnchor[] = [];
  totalLength = 0;
  isTaut = false;

  // Shooting / retracting projectile state
  shootDir: Vec2 = { x: 0.707, y: -0.707 };
  shotLength = 0;
  tipPos: Vec2 = { x: 0, y: 0 };
  private prevTipPos: Vec2 = { x: 0, y: 0 };

  // Tracks active inward reel pull velocity so releasing Space while holding Up
  // launches the worm cleanly toward the anchor (classic WA vertical reel-boost!)
  private reelLaunchVel: Vec2 = { x: 0, y: 0 };
  private reelLaunchGrace = 0;

  // Visual string-pluck vibration timer (0..0.28s) triggered right on hook attach
  pluckTimer = 0;
  private reelTickAccum = 0;

  reset(): void {
    this.state = 'idle';
    this.anchors = [];
    this.totalLength = 0;
    this.isTaut = false;
    this.shotLength = 0;
    this.reelLaunchVel = { x: 0, y: 0 };
    this.reelLaunchGrace = 0;
    this.pluckTimer = 0;
    this.reelTickAccum = 0;
  }

  /**
   * Returns any recent inward reel-in velocity vector to carry over upon Space release.
   */
  consumeReelLaunchVel(): Vec2 {
    if (this.reelLaunchGrace > 0) {
      const v = clone(this.reelLaunchVel);
      this.reelLaunchGrace = 0;
      this.reelLaunchVel = { x: 0, y: 0 };
      return v;
    }
    return { x: 0, y: 0 };
  }

  get activePivot(): Vec2 | null {
    if (this.anchors.length === 0) return null;
    return this.anchors[this.anchors.length - 1].pos;
  }

  get wrappedLength(): number {
    return computeWrappedLength(this.anchors);
  }

  get activeLength(): number {
    return Math.max(12, this.totalLength - this.wrappedLength);
  }

  get bendCount(): number {
    return Math.max(0, this.anchors.length - 1);
  }

  shoot(wormPos: Vec2, dir: Vec2, events?: RopeEvents): void {
    this.state = 'shooting';
    this.anchors = [];
    this.isTaut = false;
    this.shootDir = normalize(dir);
    this.shotLength = 6;
    this.tipPos = {
      x: wormPos.x + this.shootDir.x * this.shotLength,
      y: wormPos.y + this.shootDir.y * this.shotLength,
    };
    this.prevTipPos = clone(this.tipPos);
    events?.onShoot?.();
  }

  detach(events?: RopeEvents): void {
    if (this.state === 'idle') return;
    const wasAttached = this.state === 'attached';
    this.state = 'idle';
    this.anchors = [];
    this.isTaut = false;
    this.shotLength = 0;
    if (wasAttached) {
      events?.onDetach?.();
    }
  }

  /**
   * Forcefully cancels an active shot or unhooks an attached rope and zips it back toward the mochi.
   * Used by Hold-to-Rope mode on key release so releasing Space always retracts the rope — even if
   * already hooked on a wall — while still allowing 0ms re-fire during visual retraction.
   */
  forceRetract(wormPos: Vec2, cfg: PhysicsConfig, events?: RopeEvents): void {
    if (this.state === 'idle' || this.state === 'retracting') return;
    if (this.state === 'shooting') {
      if (this.shotLength <= 6) {
        this.state = 'idle';
        this.shotLength = 0;
      } else {
        this.state = 'retracting';
      }
      return;
    }
    if (this.state === 'attached') {
      const pivot = this.activePivot;
      this.anchors = [];
      this.isTaut = false;
      events?.onDetach?.();
      if (pivot) {
        const dx = pivot.x - wormPos.x;
        const dy = pivot.y - wormPos.y;
        const d = Math.hypot(dx, dy);
        if (d > 8) {
          this.shootDir = { x: dx / d, y: dy / d };
          this.shotLength = Math.min(cfg.maxRopeLength, d);
          this.tipPos = clone(pivot);
          this.prevTipPos = clone(pivot);
          this.state = 'retracting';
          return;
        }
      }
      this.state = 'idle';
      this.shotLength = 0;
    }
  }

  /**
   * Checks whether the rock/brick pixel holding the root grappling hook was destroyed
   * (e.g. by another player's shared grenade blast in multiplayer!) and snaps free.
   */
  detachIfAnchorDestroyed(terrain: PixelTerrain, events?: RopeEvents): boolean {
    if (this.state !== 'attached' || this.anchors.length === 0) return false;
    const root = this.anchors[0].pos;
    const cx = Math.round(root.x);
    const cy = Math.round(root.y);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (terrain.isSolid(cx + dx, cy + dy)) {
          return false;
        }
      }
    }
    this.detach(events);
    return true;
  }

  /**
   * Advances rope projectile when shooting or retracting.
   * Returns true on the exact substep the hook attaches to terrain.
   */
  updateProjectile(
    dt: number,
    wormPos: Vec2,
    terrain: PixelTerrain,
    cfg: PhysicsConfig,
    events?: RopeEvents
  ): boolean {
    if (this.state === 'shooting') {
      this.prevTipPos = clone(this.tipPos);
      this.shotLength += cfg.ropeShootSpeed * dt;
      const clampedLen = Math.min(this.shotLength, cfg.maxRopeLength);
      this.tipPos = {
        x: wormPos.x + this.shootDir.x * clampedLen,
        y: wormPos.y + this.shootDir.y * clampedLen,
      };

      // Cast from worm to new tip so fast worm movement never misses a wall along the rope
      const ray = terrain.raycast(wormPos.x, wormPos.y, this.tipPos.x, this.tipPos.y, 4, 0);
      if (ray.hit) {
        // Place anchor slightly back on the air surface of the hit pixel
        const anchorPos: Vec2 = {
          x: ray.x - this.shootDir.x * 0.9,
          y: ray.y - this.shootDir.y * 0.9,
        };
        this.state = 'attached';
        this.anchors = [{ pos: anchorPos, winding: 0 }];
        const d = dist(anchorPos, wormPos);
        this.totalLength = Math.max(cfg.minRopeLength, Math.min(cfg.maxRopeLength, d));
        this.tipPos = clone(anchorPos);
        this.isTaut = true;
        this.pluckTimer = 0.28;
        this.reelTickAccum = 0;
        events?.onAttach?.(anchorPos, ray.mat);
        return true;
      }

      // Also test swept tip segment against thin obstacles when moving sideways rapidly
      const tipSweep = terrain.raycast(
        this.prevTipPos.x,
        this.prevTipPos.y,
        this.tipPos.x,
        this.tipPos.y,
        0,
        0
      );
      if (tipSweep.hit) {
        const dFromWorm = dist(wormPos, { x: tipSweep.x, y: tipSweep.y });
        if (dFromWorm <= cfg.maxRopeLength) {
          const fromWorm = normalize(sub({ x: tipSweep.x, y: tipSweep.y }, wormPos));
          const anchorPos: Vec2 = {
            x: tipSweep.x - fromWorm.x * 0.9,
            y: tipSweep.y - fromWorm.y * 0.9,
          };
          this.state = 'attached';
          this.anchors = [{ pos: anchorPos, winding: 0 }];
          this.totalLength = Math.max(cfg.minRopeLength, Math.min(cfg.maxRopeLength, dFromWorm));
          this.tipPos = clone(anchorPos);
          this.isTaut = true;
          this.pluckTimer = 0.28;
          this.reelTickAccum = 0;
          events?.onAttach?.(anchorPos, tipSweep.mat);
          return true;
        }
      }

      if (this.shotLength >= cfg.maxRopeLength) {
        this.state = 'retracting';
        this.shotLength = cfg.maxRopeLength;
        events?.onMiss?.();
      }
    } else if (this.state === 'retracting') {
      this.shotLength -= cfg.ropeRetractSpeed * dt;
      if (this.shotLength <= 6) {
        this.state = 'idle';
        this.shotLength = 0;
      } else {
        this.tipPos = {
          x: wormPos.x + this.shootDir.x * this.shotLength,
          y: wormPos.y + this.shootDir.y * this.shotLength,
        };
      }
    }
    return false;
  }

  /**
   * Applies active swinging torque, reeling in/out, wrapping updates, and rigid inextensible constraint.
   * Modifies wormPos and wormVel in-place.
   */
  stepAttached(
    dt: number,
    prevWormPos: Vec2,
    wormPos: Vec2,
    wormVel: Vec2,
    input: { left: boolean; right: boolean; up: boolean; down: boolean },
    terrain: PixelTerrain,
    cfg: PhysicsConfig,
    events?: RopeEvents
  ): void {
    if (this.state !== 'attached' || this.anchors.length === 0) return;

    // 1. Update wrapping / unwrapping around pixel corners
    const supported = updateRopeWrapping(terrain, this.anchors, prevWormPos, wormPos);
    if (!supported) {
      this.detach(events);
      return;
    }

    const pivot = this.anchors[this.anchors.length - 1].pos;
    const wrappedLen = this.wrappedLength;
    const prevActiveLen = Math.max(cfg.minRopeLength, this.totalLength - wrappedLen);

    const toWorm = sub(wormPos, pivot);
    const curDist = Math.hypot(toWorm.x, toWorm.y);

    if (this.pluckTimer > 0) {
      this.pluckTimer = Math.max(0, this.pluckTimer - dt);
    }

    // 2. Reel in / Reel out (Up / Down)
    let reelingIn = false;
    const oldTotal = this.totalLength;
    if (input.up) {
      reelingIn = true;
      // If rope is currently slack, take up slack faster so Up feels snappy immediately
      const effectiveReelSpeed = curDist < prevActiveLen - 4 ? cfg.reelInSpeed * 2.2 : cfg.reelInSpeed;
      const minTotal = wrappedLen + cfg.minRopeLength;
      this.totalLength = Math.max(minTotal, this.totalLength - effectiveReelSpeed * dt);
    } else if (input.down) {
      this.totalLength = Math.min(cfg.maxRopeLength, this.totalLength + cfg.reelOutSpeed * dt);
    }

    const reeledDelta = Math.abs(this.totalLength - oldTotal);
    if (reeledDelta > 0.001) {
      this.reelTickAccum += reeledDelta;
      if (this.reelTickAccum >= 24) {
        this.reelTickAccum -= 24;
        events?.onReelTick?.(reelingIn);
      }
    }

    const newActiveLen = Math.max(cfg.minRopeLength, this.totalLength - wrappedLen);

    // 3. Authentic Worms Armageddon weighted pendulum pumping (Left / Right)
    // Below anchor: crisp pendulum pumping + stronger counter-braking when reversing direction
    // so momentum feels obedient instead of icy/slippery!
    const swingDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (swingDir !== 0) {
      if (curDist > 2 && curDist >= newActiveLen - 16) {
        const rx = toWorm.x / curDist;
        const ry = toWorm.y / curDist;
        if (ry > -0.25) {
          const weight = Math.max(0.45, Math.min(1.0, (ry + 0.55) / 1.15));
          const tx = ry * swingDir;
          const ty = -rx * swingDir;
          // Give extra responsiveness when actively braking/reversing against current swing velocity
          const alongCurrent = wormVel.x * tx + wormVel.y * ty;
          const brakeMult = alongCurrent < -20 ? 1.45 : 1.0;
          const fx = tx * 0.72 + swingDir * 0.28;
          const fy = ty * 0.72;
          wormVel.x += fx * cfg.swingAccel * weight * brakeMult * dt;
          wormVel.y += fy * cfg.swingAccel * weight * brakeMult * dt;
        } else {
          // Above the pivot: intuitive horizontal push
          wormVel.x += swingDir * cfg.swingAccel * 0.52 * dt;
        }
      } else {
        // Rope is slack: gentle horizontal mid-air control
        wormVel.x += swingDir * cfg.airControlAccel * dt;
      }
    }

    // Subtle WA swing damping so momentum stays crisp & controllable instead of runaway inertia
    if (cfg.velocityDamping > 0) {
      const damp = Math.exp(-cfg.velocityDamping * dt);
      wormVel.x *= damp;
      wormVel.y *= damp;
    }

    // 4. Enforce rigid inextensible pendulum constraint (ZERO bungee stretch!)
    this.enforceConstraint(dt, wormPos, wormVel, pivot, prevActiveLen, newActiveLen, reelingIn, cfg);
  }

  /**
   * Re-enforces rope length constraint (also called cleanly after wall bounce if needed).
   */
  enforceConstraint(
    dt: number,
    wormPos: Vec2,
    wormVel: Vec2,
    pivot: Vec2,
    prevActiveLen: number,
    newActiveLen: number,
    reelingIn: boolean,
    cfg: PhysicsConfig
  ): void {
    const dx = wormPos.x - pivot.x;
    const dy = wormPos.y - pivot.y;
    const d = Math.hypot(dx, dy);

    if (this.reelLaunchGrace > 0) {
      this.reelLaunchGrace = Math.max(0, this.reelLaunchGrace - dt);
    }

    if (d > newActiveLen && d > 1e-5) {
      this.isTaut = true;
      const rx = dx / d;
      const ry = dy / d;
      // CCW unit tangent
      const tx = ry;
      const ty = -rx;

      // Rigid position projection onto circle of radius newActiveLen
      wormPos.x = pivot.x + rx * newActiveLen;
      wormPos.y = pivot.y + ry * newActiveLen;

      let vRad = dot(wormVel, { x: rx, y: ry });
      let vTan = dot(wormVel, { x: tx, y: ty });

      // Cancel outward radial velocity (inextensible rope)
      if (vRad > 0) {
        vRad = 0;
      }

      // Figure-skater / WA whip boost + record inward pull momentum for release launch!
      if (reelingIn && newActiveLen < prevActiveLen) {
        const deltaL = prevActiveLen - newActiveLen;
        const whipScale = 1 + cfg.reelWhipBoost * (deltaL / Math.max(newActiveLen, 34));
        vTan *= whipScale;

        const pullSpeed = Math.min(cfg.reelInSpeed * 1.05, deltaL / Math.max(dt, 1e-4));
        this.reelLaunchVel = {
          x: -rx * pullSpeed * 0.58,
          y: -ry * pullSpeed * 0.58,
        };
        this.reelLaunchGrace = 0.085;
      }

      wormVel.x = rx * vRad + tx * vTan;
      wormVel.y = ry * vRad + ty * vTan;
    } else {
      this.isTaut = false;
    }
  }
}
