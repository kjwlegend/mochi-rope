import { describe, expect, it } from 'vitest';
import { NinjaRope } from '../../engine/physics/NinjaRope';
import { raceMask, racePercent, remainingFlags } from '../raceReadouts';

describe('top HUD clearance', () => {
  const camera = { x: 900, y: 1000, zoom: 0.5 };
  const shake = { x: 1, y: -2 };
  const pos = { x: 900, y: 1000 };

  it('uses the actual bite and last bend, including the canvas shake, without punching out the rest of the HUD', () => {
    const rope = new NinjaRope();
    rope.state = 'attached';
    rope.anchors.push({ pos: { x: 834, y: 732 }, winding: 0 });
    const mask = () => raceMask({ pos, rope }, camera, shake, 568, 320, 0);
    expect(mask()).toContain('252px 24px');
    expect(mask().match(/circle/g)).toHaveLength(1);
    rope.anchors.push({ pos: { x: 470, y: 740 }, winding: 1 });
    expect(mask()).toContain('70px 28px');
    expect(mask().match(/circle/g)).toHaveLength(2);
    rope.reset();
    expect(mask()).toBe('');
  });

  it('keeps the projectile and player visible near a safe inset, ignoring distant offscreen points', () => {
    const rope = new NinjaRope();
    rope.state = 'shooting';
    rope.tipPos = { x: 900, y: 970 };
    const mask = () => raceMask({ pos, rope }, camera, shake, 568, 320, 44);
    expect(mask().match(/circle/g)).toHaveLength(2);
    rope.tipPos.x = -4000;
    expect(mask().match(/circle/g)).toHaveLength(1);
    expect(raceMask({ pos, rope }, camera, shake, 568, 320, 0)).toBe('');
  });
});

describe('room progress', () => {
  it('identifies gaps when several checkpoints were skipped or reached out of order', () => {
    const flags = [1, 2, 3, 4, 5].map(id => ({ id }));
    expect(remainingFlags(flags, new Set())).toBe('1–5');
    expect(remainingFlags(flags, new Set([5, 2]))).toBe('1,3–4');
    expect(remainingFlags(flags, new Set([1, 2, 4, 5]))).toBe('3');
    expect(remainingFlags(flags, new Set([1, 2, 3, 4, 5]))).toBe('');
  });

  it('reserves 100% for a finished run', () => {
    expect(racePercent()).toBe(0);
    expect(racePercent({ progress: .277, finished: false })).toBe(28);
    expect(racePercent({ progress: .999, finished: false })).toBe(99);
    expect(racePercent({ progress: 1, finished: false })).toBe(99);
    expect(racePercent({ progress: .92, finished: true })).toBe(100);
  });
});
