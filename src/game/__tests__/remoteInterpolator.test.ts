import { describe, expect, it } from 'vitest';
import { RemoteRacerInterpolator } from '../RemoteInterpolator';
import type { RemoteSnapshot } from '../RemoteInterpolator';

function makeSnap(partial: Partial<RemoteSnapshot> & { senderTimeMs: number; recvTimeMs: number }): RemoteSnapshot {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    isRolling: false,
    spinAngle: 0,
    anchors: [],
    checkpointId: 0,
    progress: 0,
    ...partial,
  };
}

describe('RemoteRacerInterpolator (Adaptive Jitter Buffer + Cubic Hermite)', () => {
  it('reproduces curved parabolic flight with sub-pixel accuracy using Cubic Hermite splines', () => {
    // True trajectory: x(t) = 100 + 480*t, y(t) = 300 - 320*t + 0.5*600*t^2
    const g = 600;
    const xAt = (tSec: number) => 100 + 480 * tSec;
    const yAt = (tSec: number) => 300 - 320 * tSec + 0.5 * g * tSec * tSec;
    const vxAt = () => 480;
    const vyAt = (tSec: number) => -320 + g * tSec;

    const baseLatencyMs = 45;
    const interp = new RemoteRacerInterpolator(
      'p_curve',
      makeSnap({
        senderTimeMs: 0,
        recvTimeMs: baseLatencyMs,
        x: xAt(0),
        y: yAt(0),
        vx: vxAt(),
        vy: vyAt(0),
      })
    );

    // Stream 30Hz snapshots for 1 second, stepping display at 60Hz
    let nextSendMs = 33.333;
    let maxCurveError = 0;

    for (let frame = 1; frame <= 60; frame++) {
      const localNowMs = baseLatencyMs + frame * (1000 / 60);
      while (nextSendMs + baseLatencyMs <= localNowMs) {
        const tSec = nextSendMs / 1000;
        interp.pushSnapshot(
          makeSnap({
            senderTimeMs: nextSendMs,
            recvTimeMs: nextSendMs + baseLatencyMs,
            x: xAt(tSec),
            y: yAt(tSec),
            vx: vxAt(),
            vy: vyAt(tSec),
          })
        );
        nextSendMs += 33.333;
      }

      interp.step(1 / 60, localNowMs);

      // Once warmed up (> 150ms), compare against the analytical parabola at the exact same x
      if (frame >= 15) {
        const tFromX = (interp.state.pos.x - 100) / 480;
        const expectedY = yAt(tFromX);
        const errY = Math.abs(interp.state.pos.y - expectedY);
        if (errY > maxCurveError) maxCurveError = errY;
      }
    }

    // Cubic Hermite is exact for quadratic parabolas (error well below 1px)
    expect(maxCurveError).toBeLessThan(1.0);
  });

  it('absorbs WAN jitter and TCP head-of-line packet bursts without violent jumps or freezes', () => {
    const speedX = 420; // px/s -> 7.0 px per 60Hz frame
    const baseLatencyMs = 60;

    // Deterministic WAN jitter schedule (simulating HK server + mobile TCP stalls & bursts)
    // Packets stall up to +110ms, then burst in back-to-back within 1-2ms
    const extraDelaysMs = [
      0, 8, 15, 95, 65, 34, 4, 10, 120, 88, 56, 24, 5, 12, 85, 53, 22, 6, 4, 10,
      90, 58, 26, 4, 8, 15, 70, 38, 10, 5, 4, 6, 8, 5, 4, 6, 8, 5, 4, 6,
      110, 78, 46, 15, 5, 6, 4, 8, 10, 6, 4, 5, 6, 4, 5, 6, 4, 5, 6, 4,
    ];

    const scheduledPackets: RemoteSnapshot[] = [];
    let lastRecv = 0;
    for (let i = 0; i < extraDelaysMs.length; i++) {
      const ct = i * 33.333;
      // Enforce TCP ordering (a stalled packet delays all subsequent frames in flight)
      const rawRecv = ct + baseLatencyMs + extraDelaysMs[i];
      const recv = Math.max(lastRecv + 1, rawRecv);
      lastRecv = recv;
      scheduledPackets.push(
        makeSnap({
          senderTimeMs: ct,
          recvTimeMs: recv,
          x: (speedX * ct) / 1000,
          y: 250,
          vx: speedX,
          vy: 0,
        })
      );
    }

    const interp = new RemoteRacerInterpolator('p_wan', scheduledPackets[0]);
    let pktIdx = 1;
    let prevX = interp.state.pos.x;
    let maxFrameStep = 0;
    let backwardFrames = 0;

    // Step 60Hz display for 1.8 seconds
    for (let frame = 1; frame <= 108; frame++) {
      const localNowMs = scheduledPackets[0].recvTimeMs + frame * (1000 / 60);
      while (pktIdx < scheduledPackets.length && scheduledPackets[pktIdx].recvTimeMs <= localNowMs) {
        interp.pushSnapshot(scheduledPackets[pktIdx]);
        pktIdx++;
      }

      interp.step(1 / 60, localNowMs);

      if (frame >= 20) {
        const dx = interp.state.pos.x - prevX;
        if (dx < -0.5) backwardFrames++;
        if (Math.abs(dx) > maxFrameStep) maxFrameStep = Math.abs(dx);
      }
      prevX = interp.state.pos.x;
    }

    // Jitter estimator should widen adaptive delay above LAN baseline (65ms)
    expect(interp.state.jitterMs).toBeGreaterThan(15);
    expect(interp.state.bufferDelayMs).toBeGreaterThan(95);
    // Motion must remain strictly forward and free of teleport spikes (ideal step = 7px/frame)
    expect(backwardFrames).toBe(0);
    expect(maxFrameStep).toBeLessThan(22);
  });

  it('recovers smoothly without teleporting after a severe 280ms TCP stall', () => {
    const speedX = 360; // 6px per 60Hz frame
    const interp = new RemoteRacerInterpolator(
      'p_stall',
      makeSnap({ senderTimeMs: 0, recvTimeMs: 50, x: 0, y: 100, vx: speedX, vy: 0 })
    );

    // Feed normal packets up to t=200ms
    for (let i = 1; i <= 6; i++) {
      const ct = i * 33.333;
      interp.pushSnapshot(
        makeSnap({
          senderTimeMs: ct,
          recvTimeMs: ct + 50,
          x: (speedX * ct) / 1000,
          y: 100,
          vx: speedX,
          vy: 0,
        })
      );
    }

    // Advance display during a 280ms total silence (buffer drains -> damped extrapolation)
    let localNowMs = 50;
    let prevX = 0;
    let maxStepDuringRecovery = 0;
    for (let f = 1; f <= 30; f++) {
      localNowMs += 1000 / 60;
      interp.step(1 / 60, localNowMs);
      prevX = interp.state.pos.x;
    }

    // Stall resolves: burst of 8 delayed snapshots arrives at localNowMs
    for (let i = 7; i <= 16; i++) {
      const ct = i * 33.333;
      interp.pushSnapshot(
        makeSnap({
          senderTimeMs: ct,
          recvTimeMs: localNowMs + (i - 7) * 0.5,
          x: (speedX * ct) / 1000,
          y: 100,
          vx: speedX,
          vy: 0,
        })
      );
    }

    // Step 20 frames through recovery and confirm zero instant teleport jump
    for (let f = 1; f <= 20; f++) {
      localNowMs += 1000 / 60;
      interp.step(1 / 60, localNowMs);
      const stepDist = Math.abs(interp.state.pos.x - prevX);
      if (stepDist > maxStepDuringRecovery) maxStepDuringRecovery = stepDist;
      prevX = interp.state.pos.x;
    }

    expect(maxStepDuringRecovery).toBeLessThan(26);
  });

  it('snaps cleanly on respawn teleports (>220px) and synchronizes rope anchors to playback time', () => {
    const interp = new RemoteRacerInterpolator(
      'p_tp',
      makeSnap({
        senderTimeMs: 0,
        recvTimeMs: 40,
        x: 900,
        y: 600,
        vx: 0,
        vy: 0,
        anchors: [{ x: 920, y: 480 }],
      })
    );

    interp.pushSnapshot(
      makeSnap({
        senderTimeMs: 33,
        recvTimeMs: 73,
        x: 120,
        y: 220,
        vx: 0,
        vy: 0,
        anchors: [],
      })
    );
    interp.pushSnapshot(
      makeSnap({
        senderTimeMs: 66,
        recvTimeMs: 106,
        x: 120,
        y: 220,
        vx: 0,
        vy: 0,
        anchors: [],
      })
    );

    // At early playback (before midpoint of [0, 33]), still at pre-respawn position with old rope
    interp.step(1 / 60, 40 + 90 + 5);
    expect(interp.state.pos.x).toBe(900);
    expect(interp.state.anchors.length).toBe(1);

    // Advance past midpoint -> crisp snap to respawn without smearing halfway at x~500
    for (let f = 0; f < 5; f++) {
      interp.step(1 / 60, 40 + 90 + 25 + f * 16.7);
    }
    expect(interp.state.pos.x).toBe(120);
    expect(interp.state.pos.y).toBe(220);
    expect(interp.state.anchors.length).toBe(0);
  });
});
