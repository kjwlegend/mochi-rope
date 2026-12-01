import { Vec2 } from '../engine/math/Vec2';
import type { WireRopeState } from '../../shared/netCodec';

export interface RemoteSnapshot {
  /** Monotonic sender timestamp in ms (from sender's performance.now(), or server ts fallback) */
  senderTimeMs: number;
  /** Local performance.now() timestamp when packet was received */
  recvTimeMs: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  isRolling: boolean;
  spinAngle: number;
  anchors: Vec2[];
  /** Wire rope state: 0=idle, 1=shooting, 2=attached, 3=retracting */
  ropeState?: WireRopeState;
  /** Flying kunai tip position while ropeState is shooting (1) or retracting (3) */
  ropeTip?: Vec2 | null;
  checkpointId: number;
  progress: number;
}

export interface InterpolatedRemotePose {
  playerId: string;
  pos: Vec2;
  targetPos: Vec2;
  vel: Vec2;
  facing: -1 | 1;
  isRolling: boolean;
  spinAngle: number;
  anchors: Vec2[];
  ropeState: WireRopeState;
  ropeTip: Vec2 | null;
  checkpointId: number;
  progress: number;
  lastUpdateMs: number;
  /** Current adaptive interpolation buffer depth in ms (for diagnostics) */
  bufferDelayMs: number;
  /** Smoothed RFC 3550 interarrival transit jitter in ms (for diagnostics) */
  jitterMs: number;
}

const MAX_SNAPSHOTS = 32;
const MIN_DELAY_MS = 65;
const MAX_DELAY_MS = 260;
const INITIAL_DELAY_MS = 90;
const TELEPORT_DIST_PX = 220;
const MAX_HERMITE_SPAN_SEC = 0.22;
const MAX_EXTRAP_SEC = 0.18;
const EXTRAP_DAMPING = 4.0;
const EXTRAP_GRAVITY = 550;
const CLOCK_RESET_THRESHOLD_MS = 1200;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Adaptive Snapshot Interpolation Buffer + Cubic Hermite Spline for a single remote racer.
 *
 * Designed for cross-region WAN & mobile TCP/WebSocket connections (where RTT jitter
 * and TCP head-of-line bursts are common):
 * - Measures true network transit jitter via RFC 3550 `|(dRecv - dSender)|`
 * - Dynamically scales render buffer delay between 65ms (LAN) and 260ms (jittery WAN/mobile)
 * - Uses Cubic Hermite spline interpolation with position + velocity so curved ninja-rope
 *   swings and gravity parabolas stay sub-pixel smooth instead of flying off on tangents
 * - Synchronizes rope anchors & rolling spin angles to the exact interpolated timeline
 * - Falls back to smoothly damped short extrapolation only if a severe TCP stall empties
 *   the buffer, then decays any recovery offset smoothly instead of teleport-snapping
 */
export class RemoteRacerInterpolator {
  private snapshots: RemoteSnapshot[] = [];
  private hasClock = false;
  private clockOffsetMs = 0; // baseline (recvTimeMs - senderTimeMs)
  private renderTimeMs = 0; // current playback cursor in sender-clock space
  private sendIntervalMs = 33.3;
  private jitterMs = 8;
  private targetDelayMs = INITIAL_DELAY_MS;
  private currentDelayMs = INITIAL_DELAY_MS;

  private wasExtrapolating = false;
  private visualErrorX = 0;
  private visualErrorY = 0;

  readonly state: InterpolatedRemotePose;

  constructor(playerId: string, initial: RemoteSnapshot) {
    const initRopeState: WireRopeState =
      initial.ropeState ?? (initial.anchors.length > 0 ? 2 : 0);
    this.state = {
      playerId,
      pos: { x: initial.x, y: initial.y },
      targetPos: { x: initial.x, y: initial.y },
      vel: { x: initial.vx, y: initial.vy },
      facing: initial.facing,
      isRolling: initial.isRolling,
      spinAngle: initial.spinAngle,
      anchors: initial.anchors,
      ropeState: initRopeState,
      ropeTip: initial.ropeTip ? { x: initial.ropeTip.x, y: initial.ropeTip.y } : null,
      checkpointId: initial.checkpointId,
      progress: initial.progress,
      lastUpdateMs: initial.recvTimeMs,
      bufferDelayMs: this.currentDelayMs,
      jitterMs: this.jitterMs,
    };
    this.pushSnapshot(initial);
  }

  pushSnapshot(snap: RemoteSnapshot): void {
    this.state.targetPos.x = snap.x;
    this.state.targetPos.y = snap.y;
    this.state.checkpointId = Math.max(this.state.checkpointId, snap.checkpointId);
    this.state.progress = snap.progress;
    this.state.lastUpdateMs = snap.recvTimeMs;

    const sampleOffset = snap.recvTimeMs - snap.senderTimeMs;

    if (!this.hasClock || this.snapshots.length === 0) {
      this.hasClock = true;
      this.clockOffsetMs = sampleOffset;
      this.currentDelayMs = clamp(this.targetDelayMs, MIN_DELAY_MS, MAX_DELAY_MS);
      this.renderTimeMs = snap.senderTimeMs - this.currentDelayMs;
      this.snapshots = [snap];
      this.wasExtrapolating = false;
      this.visualErrorX = 0;
      this.visualErrorY = 0;
      this.applyDirectPose(snap);
      return;
    }

    const last = this.snapshots[this.snapshots.length - 1];
    const dSender = snap.senderTimeMs - last.senderTimeMs;

    // Sender clock went backwards significantly (reconnect / reload) -> reset cleanly
    if (dSender < -CLOCK_RESET_THRESHOLD_MS) {
      this.clockOffsetMs = sampleOffset;
      this.renderTimeMs = snap.senderTimeMs - this.currentDelayMs;
      this.snapshots = [snap];
      this.wasExtrapolating = false;
      this.visualErrorX = 0;
      this.visualErrorY = 0;
      this.applyDirectPose(snap);
      return;
    }

    // Ignore minor out-of-order stale frame
    if (dSender < 0) {
      return;
    }

    // Duplicate timestamp (e.g. forced flush within same ms): replace tip cleanly
    if (dSender === 0) {
      this.snapshots[this.snapshots.length - 1] = snap;
      return;
    }

    // Major clock offset discontinuity (tab suspended/resumed) -> resync baseline
    const offsetDiff = sampleOffset - this.clockOffsetMs;
    if (Math.abs(offsetDiff) > CLOCK_RESET_THRESHOLD_MS) {
      this.clockOffsetMs = sampleOffset;
      this.renderTimeMs = snap.senderTimeMs - this.currentDelayMs;
      this.snapshots = [snap];
      this.wasExtrapolating = false;
      this.visualErrorX = 0;
      this.visualErrorY = 0;
      this.applyDirectPose(snap);
      return;
    }

    // Track observed sender cadence (handles 30Hz PC as well as 15-20Hz throttled mobile)
    if (dSender >= 10 && dSender <= 180) {
      this.sendIntervalMs = this.sendIntervalMs * 0.85 + dSender * 0.15;
    }

    // RFC 3550 interarrival transit jitter: immune to sender framerate changes & clock offset
    if (dSender < 500) {
      const dRecv = snap.recvTimeMs - last.recvTimeMs;
      const transitJitter = Math.min(350, Math.abs(dRecv - dSender));
      if (transitJitter > this.jitterMs) {
        // React rapidly to jitter spikes so the buffer widens before stalling
        this.jitterMs = this.jitterMs * 0.65 + transitJitter * 0.35;
      } else {
        // Decay slowly once the connection calms down
        this.jitterMs = this.jitterMs * 0.96 + transitJitter * 0.04;
      }
    }

    // Fast-down / slow-up minimum-latency baseline tracking for clockOffsetMs
    if (offsetDiff < 0) {
      this.clockOffsetMs += offsetDiff * 0.35;
    } else {
      this.clockOffsetMs += Math.min(3, offsetDiff * 0.015);
    }

    // Adaptive buffer target: absorbs ~1.6x send interval + ~2.4x transit jitter
    this.targetDelayMs = clamp(
      this.sendIntervalMs * 1.6 + this.jitterMs * 2.4,
      MIN_DELAY_MS,
      MAX_DELAY_MS
    );

    this.snapshots.push(snap);
    if (this.snapshots.length > MAX_SNAPSHOTS) {
      this.snapshots.splice(0, this.snapshots.length - MAX_SNAPSHOTS);
    }

    this.state.jitterMs = this.jitterMs;
  }

  step(dtSec: number, nowMs: number): void {
    const dt = clamp(dtSec, 0, 0.1);
    if (this.snapshots.length === 0 || !this.hasClock) return;

    // Smoothly ramp interpolation delay so playback speed never jumps abruptly
    const delayDiff = this.targetDelayMs - this.currentDelayMs;
    if (delayDiff > 0) {
      this.currentDelayMs += Math.min(delayDiff, dt * 120);
    } else if (delayDiff < 0) {
      this.currentDelayMs += Math.max(delayDiff, -dt * 30);
    }
    this.state.bufferDelayMs = this.currentDelayMs;
    this.state.jitterMs = this.jitterMs;

    // Advance render timeline monotonically, gently nudging toward ideal buffer depth
    const idealRenderTimeMs = nowMs - this.clockOffsetMs - this.currentDelayMs;
    this.renderTimeMs += dt * 1000;
    const driftMs = idealRenderTimeMs - this.renderTimeMs;

    if (Math.abs(driftMs) > 450) {
      this.renderTimeMs = idealRenderTimeMs;
      this.visualErrorX = 0;
      this.visualErrorY = 0;
    } else {
      // Bound time-warp to +/-20% so playback never reverses or looks speed-hacked
      const maxCorr = dt * 200;
      const corr = clamp(driftMs * dt * 3.5, -maxCorr, maxCorr);
      this.renderTimeMs += corr;
    }

    const first = this.snapshots[0];
    const last = this.snapshots[this.snapshots.length - 1];

    let evalX = this.state.pos.x;
    let evalY = this.state.pos.y;
    let isExtrapolating = false;
    let teleported = false;

    if (this.renderTimeMs <= first.senderTimeMs) {
      // Initial buffer warm-up: hold cleanly on earliest snapshot
      evalX = first.x;
      evalY = first.y;
      this.state.vel.x = first.vx;
      this.state.vel.y = first.vy;
      this.state.facing = first.facing;
      this.state.isRolling = first.isRolling;
      this.state.spinAngle = first.spinAngle;
      this.state.anchors = first.anchors;
      this.state.ropeState = first.ropeState ?? (first.anchors.length > 0 ? 2 : 0);
      this.state.ropeTip = first.ropeTip ? { x: first.ropeTip.x, y: first.ropeTip.y } : null;
    } else if (this.renderTimeMs <= last.senderTimeMs) {
      // Normal buffered interpolation: locate bracketing pair [s0, s1]
      let idx = 0;
      while (
        idx < this.snapshots.length - 2 &&
        this.snapshots[idx + 1].senderTimeMs <= this.renderTimeMs
      ) {
        idx++;
      }

      // Prune snapshots well behind the playback cursor
      if (idx > 1) {
        this.snapshots.splice(0, idx - 1);
        idx = 1;
      }

      const s0 = this.snapshots[idx];
      const s1 = this.snapshots[idx + 1];
      const spanMs = s1.senderTimeMs - s0.senderTimeMs;
      const u = spanMs > 0.001 ? clamp((this.renderTimeMs - s0.senderTimeMs) / spanMs, 0, 1) : 1;
      const dist = Math.hypot(s1.x - s0.x, s1.y - s0.y);

      if (dist > TELEPORT_DIST_PX) {
        // Crisp respawn/checkpoint teleport without smearing across terrain
        const pick = u < 0.5 ? s0 : s1;
        evalX = pick.x;
        evalY = pick.y;
        this.state.vel.x = pick.vx;
        this.state.vel.y = pick.vy;
        this.state.facing = pick.facing;
        this.state.isRolling = pick.isRolling;
        this.state.spinAngle = pick.spinAngle;
        this.state.anchors = pick.anchors;
        this.state.ropeState = pick.ropeState ?? (pick.anchors.length > 0 ? 2 : 0);
        this.state.ropeTip = pick.ropeTip ? { x: pick.ropeTip.x, y: pick.ropeTip.y } : null;
        teleported = true;
      } else {
        const spanSec = spanMs / 1000;
        const linX = s0.x + (s1.x - s0.x) * u;
        const linY = s0.y + (s1.y - s0.y) * u;

        if (spanSec <= MAX_HERMITE_SPAN_SEC) {
          // Cubic Hermite Spline: exact on constant-acceleration parabolas & crisp on rope arcs
          const u2 = u * u;
          const u3 = u2 * u;
          const h00 = 2 * u3 - 3 * u2 + 1;
          const h10 = u3 - 2 * u2 + u;
          const h01 = -2 * u3 + 3 * u2;
          const h11 = u3 - u2;

          let hx = h00 * s0.x + h10 * (s0.vx * spanSec) + h01 * s1.x + h11 * (s1.vx * spanSec);
          let hy = h00 * s0.y + h10 * (s0.vy * spanSec) + h01 * s1.y + h11 * (s1.vy * spanSec);

          // Guard against spline overshoot on violent wall impacts
          const devX = hx - linX;
          const devY = hy - linY;
          const dev = Math.hypot(devX, devY);
          const maxDev = Math.min(72, Math.max(20, dist * 0.65 + 20));
          if (dev > maxDev) {
            const scale = maxDev / dev;
            hx = linX + devX * scale;
            hy = linY + devY * scale;
          }

          evalX = hx;
          evalY = hy;
        } else {
          evalX = linX;
          evalY = linY;
        }

        this.state.vel.x = s0.vx + (s1.vx - s0.vx) * u;
        this.state.vel.y = s0.vy + (s1.vy - s0.vy) * u;
        this.state.facing = u < 0.5 ? s0.facing : s1.facing;
        this.state.isRolling = u < 0.5 ? s0.isRolling : s1.isRolling;
        if (s0.isRolling && s1.isRolling) {
          this.state.spinAngle = s0.spinAngle + (s1.spinAngle - s0.spinAngle) * u;
        } else {
          this.state.spinAngle = u < 0.5 ? s0.spinAngle : s1.spinAngle;
        }
        const rs0: WireRopeState = s0.ropeState ?? (s0.anchors.length > 0 ? 2 : 0);
        const rs1: WireRopeState = s1.ropeState ?? (s1.anchors.length > 0 ? 2 : 0);
        this.state.ropeState = u < 0.5 ? rs0 : rs1;
        this.state.anchors = u < 0.5 ? s0.anchors : s1.anchors;
        if (s0.ropeTip && s1.ropeTip && (this.state.ropeState === 1 || this.state.ropeState === 3)) {
          this.state.ropeTip = {
            x: s0.ropeTip.x + (s1.ropeTip.x - s0.ropeTip.x) * u,
            y: s0.ropeTip.y + (s1.ropeTip.y - s0.ropeTip.y) * u,
          };
        } else {
          const tipPick = u < 0.5 ? s0.ropeTip : s1.ropeTip;
          this.state.ropeTip = tipPick ? { x: tipPick.x, y: tipPick.y } : null;
        }
      }
    } else {
      // Buffer starved during severe TCP stall: smoothly damped short coasting extrapolation
      isExtrapolating = true;
      const overSec = (this.renderTimeMs - last.senderTimeMs) / 1000;
      const extrapSec = Math.min(MAX_EXTRAP_SEC, Math.max(0, overSec));
      const effT = (1 - Math.exp(-EXTRAP_DAMPING * extrapSec)) / EXTRAP_DAMPING;

      evalX = last.x + last.vx * effT;
      evalY = last.y + last.vy * effT;
      if (last.anchors.length === 0 && (Math.abs(last.vx) > 5 || Math.abs(last.vy) > 5)) {
        evalY += 0.5 * EXTRAP_GRAVITY * effT * effT;
      }

      this.state.vel.x = last.vx * Math.exp(-EXTRAP_DAMPING * extrapSec);
      this.state.vel.y = last.vy * Math.exp(-EXTRAP_DAMPING * extrapSec);
      this.state.facing = last.facing;
      this.state.isRolling = last.isRolling;
      this.state.spinAngle = last.isRolling ? last.spinAngle + 12 * effT : last.spinAngle;
      this.state.anchors = last.anchors;
      this.state.ropeState = last.ropeState ?? (last.anchors.length > 0 ? 2 : 0);
      this.state.ropeTip = last.ropeTip ? { x: last.ropeTip.x, y: last.ropeTip.y } : null;

      // Keep only the latest 2 snapshots while starved
      if (this.snapshots.length > 2) {
        this.snapshots.splice(0, this.snapshots.length - 2);
      }
    }

    if (teleported) {
      this.visualErrorX = 0;
      this.visualErrorY = 0;
    } else if (this.wasExtrapolating && !isExtrapolating) {
      // Absorb mismatch smoothly when recovering from a TCP stall back into buffered playback
      const errX = this.state.pos.x - evalX;
      const errY = this.state.pos.y - evalY;
      if (Math.hypot(errX, errY) <= TELEPORT_DIST_PX) {
        this.visualErrorX = errX;
        this.visualErrorY = errY;
      } else {
        this.visualErrorX = 0;
        this.visualErrorY = 0;
      }
    }

    this.wasExtrapolating = isExtrapolating;

    if (this.visualErrorX !== 0 || this.visualErrorY !== 0) {
      const decay = Math.exp(-dt * 14);
      this.visualErrorX *= decay;
      this.visualErrorY *= decay;
      if (Math.abs(this.visualErrorX) < 0.05) this.visualErrorX = 0;
      if (Math.abs(this.visualErrorY) < 0.05) this.visualErrorY = 0;
    }

    this.state.pos.x = evalX + this.visualErrorX;
    this.state.pos.y = evalY + this.visualErrorY;
  }

  reset(spawn: Vec2): void {
    this.snapshots = [];
    this.hasClock = false;
    this.wasExtrapolating = false;
    this.visualErrorX = 0;
    this.visualErrorY = 0;
    // Keep learned jitterMs & targetDelayMs so subsequent races start pre-tuned to this network!
    this.state.pos.x = spawn.x;
    this.state.pos.y = spawn.y;
    this.state.targetPos.x = spawn.x;
    this.state.targetPos.y = spawn.y;
    this.state.vel.x = 0;
    this.state.vel.y = 0;
    this.state.anchors = [];
    this.state.ropeState = 0;
    this.state.ropeTip = null;
    this.state.checkpointId = 0;
    this.state.progress = 0;
  }

  private applyDirectPose(snap: RemoteSnapshot): void {
    this.state.pos.x = snap.x;
    this.state.pos.y = snap.y;
    this.state.vel.x = snap.vx;
    this.state.vel.y = snap.vy;
    this.state.facing = snap.facing;
    this.state.isRolling = snap.isRolling;
    this.state.spinAngle = snap.spinAngle;
    this.state.anchors = snap.anchors;
    this.state.ropeState = snap.ropeState ?? (snap.anchors.length > 0 ? 2 : 0);
    this.state.ropeTip = snap.ropeTip ? { x: snap.ropeTip.x, y: snap.ropeTip.y } : null;
  }
}
