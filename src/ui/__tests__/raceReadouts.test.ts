import { describe, expect, it } from 'vitest';
import { NinjaRope } from '../../engine/physics/NinjaRope';
import { raceMask } from '../raceReadouts';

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
