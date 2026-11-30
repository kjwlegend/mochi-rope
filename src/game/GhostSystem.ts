import { Vec2 } from '../engine/math/Vec2';
import { WormBody } from '../engine/physics/WormBody';

export interface GhostFrame {
  t: number;        // seconds
  x: number;
  y: number;
  f: -1 | 1;        // facing
  r: 0 | 1;         // rolling / backflip
  a: number;        // spinAngle
  p?: number[];     // flattened rope anchors [x0, y0, x1, y1, ...] when attached
}

export interface GhostSample {
  pos: Vec2;
  facing: -1 | 1;
  isRolling: boolean;
  spinAngle: number;
  anchors: Vec2[];
  finished: boolean;
}

const RECORD_INTERVAL_SEC = 1 / 30; // 30Hz compact ghost sampling
const MAX_GHOST_FRAMES = 4500;      // Up to 2.5 minutes per course

function r1(v: number): number {
  return Math.round(v * 10) / 10;
}

function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

function r3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Records compact 30Hz snapshots of a live run so a new Personal Best
 * can immediately spawn a smooth Ghost competitor on the next attempt.
 */
export class GhostRecorder {
  private frames: GhostFrame[] = [];
  private nextSampleTime = 0;

  reset(): void {
    this.frames = [];
    this.nextSampleTime = 0;
  }

  capture(raceTimeSec: number, worm: WormBody, force = false): void {
    if (this.frames.length >= MAX_GHOST_FRAMES) return;
    if (!force && raceTimeSec < this.nextSampleTime) return;

    const frame: GhostFrame = {
      t: r3(raceTimeSec),
      x: r1(worm.pos.x),
      y: r1(worm.pos.y),
      f: worm.facing,
      r: worm.locomotion === 'rope_roll' || worm.isBackflipping ? 1 : 0,
      a: r2(worm.spinAngle),
    };

    if (worm.rope.state === 'attached' && worm.rope.anchors.length > 0) {
      const flat: number[] = [];
      for (const anc of worm.rope.anchors) {
        flat.push(r1(anc.pos.x), r1(anc.pos.y));
      }
      frame.p = flat;
    }

    this.frames.push(frame);
    this.nextSampleTime = raceTimeSec + RECORD_INTERVAL_SEC;
  }

  getFrames(): GhostFrame[] {
    return this.frames;
  }
}

/**
 * Smoothly interpolates recorded 30Hz ghost frames at any playback timestamp.
 */
export class GhostPlayer {
  private frames: GhostFrame[] = [];
  private cursor = 0;

  load(frames: GhostFrame[] | null | undefined): void {
    this.frames = frames && frames.length > 0 ? frames : [];
    this.cursor = 0;
  }

  hasGhost(): boolean {
    return this.frames.length >= 2;
  }

  resetCursor(): void {
    this.cursor = 0;
  }

  sampleAt(timeSec: number): GhostSample | null {
    const n = this.frames.length;
    if (n === 0) return null;

    if (timeSec <= this.frames[0].t) {
      return this.frameToSample(this.frames[0], false);
    }
    if (timeSec >= this.frames[n - 1].t) {
      return this.frameToSample(this.frames[n - 1], true);
    }

    // Advance or rewind cached cursor cleanly
    if (this.cursor >= n - 1 || this.frames[this.cursor].t > timeSec) {
      this.cursor = 0;
    }
    while (this.cursor < n - 2 && this.frames[this.cursor + 1].t <= timeSec) {
      this.cursor++;
    }

    const f0 = this.frames[this.cursor];
    const f1 = this.frames[this.cursor + 1];
    const span = f1.t - f0.t;
    const alpha = span > 1e-5 ? Math.max(0, Math.min(1, (timeSec - f0.t) / span)) : 0;

    // Avoid smearing across instant respawn teleports (> 140px jump in 1/30s)
    const jumpDist = Math.hypot(f1.x - f0.x, f1.y - f0.y);
    if (jumpDist > 140) {
      return this.frameToSample(alpha < 0.5 ? f0 : f1, false);
    }

    return {
      pos: {
        x: f0.x + (f1.x - f0.x) * alpha,
        y: f0.y + (f1.y - f0.y) * alpha,
      },
      facing: f0.f,
      isRolling: f0.r === 1,
      spinAngle: f0.a + (f1.a - f0.a) * alpha,
      anchors: this.unpackAnchors(f0.p),
      finished: false,
    };
  }

  private frameToSample(f: GhostFrame, finished: boolean): GhostSample {
    return {
      pos: { x: f.x, y: f.y },
      facing: f.f,
      isRolling: f.r === 1,
      spinAngle: f.a,
      anchors: this.unpackAnchors(f.p),
      finished,
    };
  }

  private unpackAnchors(flat?: number[]): Vec2[] {
    if (!flat || flat.length < 2) return [];
    const out: Vec2[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) {
      out.push({ x: flat[i], y: flat[i + 1] });
    }
    return out;
  }
}
