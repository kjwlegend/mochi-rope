import { Vec2 } from '../engine/math/Vec2';

export interface PredictedKinematics {
  pos: Vec2;
  vel: Vec2;
}

export interface SequencedInputEntry<TInput> {
  seq: number;
  dt: number;
  input: TInput;
  predictedPos: Vec2;
  predictedVel: Vec2;
}

export interface ReconciliationResult {
  corrected: boolean;
  errorPx: number;
  replayedFrames: number;
  finalPos: Vec2;
  finalVel: Vec2;
}

const DEFAULT_MAX_HISTORY = 128;
const DEFAULT_ERROR_THRESHOLD_PX = 1.5;
const SNAP_THRESHOLD_PX = 220;

/**
 * Client-Side Prediction & Server Reconciliation Buffer (Battle Mode Core):
 * - Keeps local movement & rope physics 0ms responsive while awaiting authoritative server ticks
 * - On authoritative correction (e.g. enemy blast knockback / rope sever / terrain collapse),
 *   snaps to authoritative state at `ackSeq`, replays all unacknowledged local inputs, and
 *   absorbs the delta into a smooth exponential-decay visual offset (zero jarring teleports).
 */
export class PredictionBuffer<TInput> {
  private entries: SequencedInputEntry<TInput>[] = [];
  private nextSeq = 1;
  private readonly maxHistory: number;
  private readonly errorThresholdPx: number;

  visualOffset: Vec2 = { x: 0, y: 0 };

  constructor(opts?: { maxHistory?: number; errorThresholdPx?: number }) {
    this.maxHistory = opts?.maxHistory ?? DEFAULT_MAX_HISTORY;
    this.errorThresholdPx = opts?.errorThresholdPx ?? DEFAULT_ERROR_THRESHOLD_PX;
  }

  /**
   * Allocates the next monotonic input sequence number and records the predicted post-step pose.
   */
  record(dt: number, input: TInput, postStep: PredictedKinematics): number {
    const seq = this.nextSeq++;
    this.entries.push({
      seq,
      dt,
      input,
      predictedPos: { x: postStep.pos.x, y: postStep.pos.y },
      predictedVel: { x: postStep.vel.x, y: postStep.vel.y },
    });
    if (this.entries.length > this.maxHistory) {
      this.entries.splice(0, this.entries.length - this.maxHistory);
    }
    return seq;
  }

  get pendingCount(): number {
    return this.entries.length;
  }

  /**
   * Reconciles local predicted history against an authoritative server snapshot for `ackSeq`.
   */
  reconcile(
    ackSeq: number,
    authoritative: PredictedKinematics,
    currentLive: PredictedKinematics,
    replayStep: (state: PredictedKinematics, input: TInput, dt: number) => void
  ): ReconciliationResult {
    const idx = this.entries.findIndex((e) => e.seq === ackSeq);

    if (idx === -1) {
      // Drop any older entries below ackSeq
      while (this.entries.length > 0 && this.entries[0].seq <= ackSeq) {
        this.entries.shift();
      }
      return {
        corrected: false,
        errorPx: 0,
        replayedFrames: 0,
        finalPos: { x: currentLive.pos.x, y: currentLive.pos.y },
        finalVel: { x: currentLive.vel.x, y: currentLive.vel.y },
      };
    }

    const acked = this.entries[idx];
    const errPx = Math.hypot(
      authoritative.pos.x - acked.predictedPos.x,
      authoritative.pos.y - acked.predictedPos.y
    );

    // Discard confirmed history up through ackSeq
    this.entries.splice(0, idx + 1);

    if (errPx < this.errorThresholdPx) {
      return {
        corrected: false,
        errorPx: errPx,
        replayedFrames: 0,
        finalPos: { x: currentLive.pos.x, y: currentLive.pos.y },
        finalVel: { x: currentLive.vel.x, y: currentLive.vel.y },
      };
    }

    // Rewind to authoritative pose and deterministically replay all unacknowledged inputs
    const state: PredictedKinematics = {
      pos: { x: authoritative.pos.x, y: authoritative.pos.y },
      vel: { x: authoritative.vel.x, y: authoritative.vel.y },
    };

    for (const pending of this.entries) {
      replayStep(state, pending.input, pending.dt);
      pending.predictedPos.x = state.pos.x;
      pending.predictedPos.y = state.pos.y;
      pending.predictedVel.x = state.vel.x;
      pending.predictedVel.y = state.vel.y;
    }

    // Absorb correction delta into visual offset for silky blending (except crisp respawn teleports)
    const oldVisualX = currentLive.pos.x + this.visualOffset.x;
    const oldVisualY = currentLive.pos.y + this.visualOffset.y;
    const visualJump = Math.hypot(oldVisualX - state.pos.x, oldVisualY - state.pos.y);

    if (visualJump <= SNAP_THRESHOLD_PX) {
      this.visualOffset.x = oldVisualX - state.pos.x;
      this.visualOffset.y = oldVisualY - state.pos.y;
    } else {
      this.visualOffset.x = 0;
      this.visualOffset.y = 0;
    }

    return {
      corrected: true,
      errorPx: errPx,
      replayedFrames: this.entries.length,
      finalPos: { x: state.pos.x, y: state.pos.y },
      finalVel: { x: state.vel.x, y: state.vel.y },
    };
  }

  /**
   * Smoothly decays visual reconciliation error each render frame.
   */
  stepVisualOffset(dtSec: number): void {
    const dt = Math.max(0, Math.min(0.1, dtSec));
    if (this.visualOffset.x === 0 && this.visualOffset.y === 0) return;
    const decay = Math.exp(-dt * 16);
    this.visualOffset.x *= decay;
    this.visualOffset.y *= decay;
    if (Math.abs(this.visualOffset.x) < 0.05) this.visualOffset.x = 0;
    if (Math.abs(this.visualOffset.y) < 0.05) this.visualOffset.y = 0;
  }

  reset(): void {
    this.entries = [];
    this.visualOffset.x = 0;
    this.visualOffset.y = 0;
  }
}
