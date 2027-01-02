import { describe, expect, it } from 'vitest';
import { WormBody } from '../../engine/physics/WormBody';
import { GhostPlayer, GhostRecorder } from '../GhostSystem';
import { InteractiveWorld } from '../InteractiveWorld';
import {
  RaceStorage,
  evaluateMasteryRank,
  evaluateMedal,
  formatDelta,
  formatRaceTime,
  formatFinishTime,
  raceDeltaMs,
} from '../RaceStorage';

describe('GhostRecorder & GhostPlayer', () => {
  it('records 30Hz frames with rope anchors and interpolates playback smoothly', () => {
    const worm = new WormBody({ x: 100, y: 200 });
    const rec = new GhostRecorder();

    // Frame 0: standing at (100, 200)
    rec.capture(0, worm, true);

    // Frame 1 at t = 0.1s: swinging on a 2-anchor wrapped rope at (160, 170)
    worm.pos = { x: 160, y: 170 };
    worm.rope.state = 'attached';
    worm.rope.anchors = [
      { pos: { x: 130, y: 80 }, winding: 0 },
      { pos: { x: 145, y: 110 }, winding: 1 },
    ];
    rec.capture(0.1, worm);

    // Frame 2 at t = 0.2s: detached rolling at (220, 150)
    worm.pos = { x: 220, y: 150 };
    worm.rope.reset();
    worm.locomotion = 'rope_roll';
    worm.spinAngle = 3.2;
    rec.capture(0.2, worm, true);

    const frames = rec.getFrames();
    expect(frames.length).toBe(3);
    expect(frames[1].p).toEqual([130, 80, 145, 110]);

    const player = new GhostPlayer();
    player.load(frames);
    expect(player.hasGhost()).toBe(true);

    // Halfway between t=0 and t=0.1 -> interpolated midpoint (130, 185)
    const mid01 = player.sampleAt(0.05)!;
    expect(mid01.pos.x).toBeCloseTo(130, 1);
    expect(mid01.pos.y).toBeCloseTo(185, 1);
    expect(mid01.finished).toBe(false);

    // At t=0.12 -> retains recorded 2-anchor wrapped rope from frame 1
    const mid12 = player.sampleAt(0.12)!;
    expect(mid12.anchors.length).toBe(2);
    expect(mid12.anchors[0]).toEqual({ x: 130, y: 80 });
    expect(mid12.anchors[1]).toEqual({ x: 145, y: 110 });

    // Past end -> clamps cleanly and marks finished
    const end = player.sampleAt(0.5)!;
    expect(end.pos.x).toBeCloseTo(220, 1);
    expect(end.finished).toBe(true);
  });

  it('does not smear ghost position across instant checkpoint respawn teleports', () => {
    const player = new GhostPlayer();
    player.load([
      { t: 1.0, x: 500, y: 1165, f: 1, r: 0, a: 0 },
      { t: 1.033, x: 165, y: 735, f: 1, r: 0, a: 0 },
    ]);

    const s = player.sampleAt(1.016)!;
    // Should snap to frame 0 or frame 1 rather than interpolating halfway at x=332
    expect(Math.abs(s.pos.x - 332.5)).toBeGreaterThan(100);
  });
});

describe('RaceStorage, Medals & Formatting', () => {
  it('evaluates gold/silver/bronze medals and formats race time & deltas', () => {
    const medals = { gold: 24, silver: 36, bronze: 54 };
    expect(evaluateMedal(21.45, medals)).toBe('gold');
    expect(evaluateMedal(24.0, medals)).toBe('gold');
    expect(evaluateMedal(31.2, medals)).toBe('silver');
    expect(evaluateMedal(48.9, medals)).toBe('bronze');
    expect(evaluateMedal(61.5, medals)).toBe('none');

    expect(formatRaceTime(65.432)).toBe('01:05.43');
    expect(formatDelta(-0.426)).toBe('-0.43s');
    expect(formatDelta(1.2)).toBe('+1.20s');
  });

  it('compares saved milliseconds independently, without signed zeros on tied splits', () => {
    expect(formatRaceTime(59.9999)).toBe('00:59.99');
    expect(formatFinishTime(59.9999)).toBe('01:00.000');
    expect(formatFinishTime(28.2583333333)).toBe('00:28.258');
    expect(raceDeltaMs(4.0916667, 4.092)).toBe(0);
    expect(raceDeltaMs(6.3583333, 6.358)).toBe(0);
    expect(raceDeltaMs(10.849999, 10.850)).toBe(0);
    expect(raceDeltaMs(28.2583333, 33.05)).toBe(-4792);
    expect(raceDeltaMs(2.00051, 2.00049)).toBe(1);
    expect(formatDelta(-0.0002)).toBe('0.00s');
    expect(formatDelta(-0.001)).toBe('-0.001s');
    expect(formatDelta(0.007)).toBe('+0.007s');
  });

  it('tracks PB improvements and preserves PB ghost on slower runs', () => {
    const storage = new RaceStorage();
    const medals = { gold: 24, silver: 36, bronze: 54 };

    const g1 = [
      { t: 0, x: 10, y: 10, f: 1 as const, r: 0 as const, a: 0 },
      { t: 32, x: 900, y: 10, f: 1 as const, r: 0 as const, a: 0 },
    ];
    const r1 = storage.saveCompletion('test_course', 32.5, { 1: 12.0, 2: 24.0 }, medals, g1);
    expect(r1.isNewPb).toBe(true);
    expect(r1.medalEarned).toBe('silver');
    expect(r1.record.bestTimeSec).toBe(32.5);
    expect(r1.record.ghostFrames.length).toBe(2);

    // Slower run must NOT overwrite PB or PB ghost
    const gSlow = [{ t: 0, x: 0, y: 0, f: 1 as const, r: 0 as const, a: 0 }];
    const r2 = storage.saveCompletion('test_course', 41.0, { 1: 15.0, 2: 30.0 }, medals, gSlow);
    expect(r2.isNewPb).toBe(false);
    expect(r2.prevBestSec).toBe(32.5);
    expect(r2.record.bestTimeSec).toBe(32.5);
    expect(r2.record.ghostFrames.length).toBe(2);
    expect(r2.record.completions).toBe(2);

    // Faster Gold run overwrites PB, splits, medal & ghost!
    const gFast = [
      { t: 0, x: 10, y: 10, f: 1 as const, r: 0 as const, a: 0 },
      { t: 10, x: 450, y: 10, f: 1 as const, r: 0 as const, a: 0 },
      { t: 22.1, x: 900, y: 10, f: 1 as const, r: 0 as const, a: 0 },
    ];
    const r3 = storage.saveCompletion('test_course', 22.1, { 1: 8.5, 2: 16.2 }, medals, gFast);
    expect(r3.isNewPb).toBe(true);
    expect(r3.medalEarned).toBe('gold');
    expect(r3.prevBestSec).toBe(32.5);
    expect(r3.record.bestMedal).toBe('gold');
    expect(r3.record.bestSplits[1]).toBe(8.5);
    expect(r3.record.ghostFrames.length).toBe(3);
  });

  it('evaluates S/A/B/C mastery ranks and stores bestStars & perfectRun', () => {
    expect(evaluateMasteryRank('gold', 3, 3, 2)).toBe('S');
    expect(evaluateMasteryRank('gold', 1, 3, 0)).toBe('S');
    expect(evaluateMasteryRank('gold', 1, 3, 2)).toBe('A');
    expect(evaluateMasteryRank('silver', 3, 3, 1)).toBe('A');
    expect(evaluateMasteryRank('silver', 1, 3, 1)).toBe('B');
    expect(evaluateMasteryRank('bronze', 0, 3, 3)).toBe('B');
    expect(evaluateMasteryRank('none', 3, 3, 0)).toBe('C');

    const storage = new RaceStorage();
    const medals = { gold: 15, silver: 22, bronze: 35 };
    const r = storage.saveCompletion('rank_test', 14.2, {}, medals, [], 3, 3, 0);
    expect(r.rankEarned).toBe('S');
    expect(r.record.bestRank).toBe('S');
    expect(r.record.bestStars).toBe(3);
    expect(r.record.perfectRun).toBe(true);
  });
});

describe('InteractiveWorld (Stars, Bounce Pads, Boost Rings)', () => {
  it('collects stars, launches off bounce pads, and surges through boost rings', () => {
    const world = new InteractiveWorld();
    world.load(
      [
        { id: 1, x: 100, y: 100 },
        { id: 2, x: 400, y: 100 },
      ],
      [{ x: 200, y: 100, nx: 0, ny: -1, power: 550 }],
      [{ x: 300, y: 100, dx: 1, dy: 0, boost: 260 }]
    );

    const worm = new WormBody({ x: 100, y: 100 });
    let starsHit = 0;
    let padHits = 0;
    let ringHits = 0;

    world.step(1 / 120, worm, 780, {
      onStarCollect: () => { starsHit++; },
      onBouncePad: () => { padHits++; },
      onBoostRing: () => { ringHits++; },
    });
    expect(starsHit).toBe(1);
    expect(world.collectedStarsCount).toBe(1);
    expect(world.popups.length).toBeGreaterThan(0);

    // Move onto bounce pad -> launches strongly upward
    worm.pos = { x: 200, y: 100 };
    worm.vel = { x: 40, y: 120 };
    world.step(1 / 120, worm, 780, {
      onBouncePad: () => { padHits++; },
    });
    expect(padHits).toBe(1);
    expect(worm.vel.y).toBeLessThanOrEqual(-540);

    // Move through horizontal boost ring -> surges strongly rightward
    worm.pos = { x: 300, y: 100 };
    worm.vel = { x: 50, y: 0 };
    world.step(1 / 120, worm, 780, {
      onBoostRing: () => { ringHits++; },
    });
    expect(ringHits).toBe(1);
    expect(worm.vel.x).toBeGreaterThanOrEqual(440);
  });
});
