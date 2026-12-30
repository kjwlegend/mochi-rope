import { describe, expect, it } from 'vitest';
import { Camera } from '../../render/Camera';
import { detectTouchDevice, mapJoystickAxes } from '../TouchControls';

describe('Mobile TouchControls & Responsive Camera', () => {
  it('keeps center deadzone neutral both on and off rope', () => {
    expect(mapJoystickAxes(0, 0, false)).toEqual({
      left: false,
      right: false,
      up: false,
      down: false,
    });
    expect(mapJoystickAxes(0.15, -0.18, true)).toEqual({
      left: false,
      right: false,
      up: false,
      down: false,
    });
  });

  it('enables diagonal simultaneous swing + reel-in while attached to rope', () => {
    const diagUpLeft = mapJoystickAxes(-0.7, -0.7, true);
    expect(diagUpLeft).toEqual({
      left: true,
      right: false,
      up: true,
      down: false,
    });

    const diagDownRight = mapJoystickAxes(0.65, 0.5, true);
    expect(diagDownRight).toEqual({
      left: false,
      right: true,
      up: false,
      down: true,
    });
  });

  it('prevents slight upward thumb drift from tilting aim while walking off-rope, yet allows deliberate aiming', () => {
    // Walking right with slight unintentional upward tilt (-0.38) should NOT trigger aimUp
    const casualWalk = mapJoystickAxes(0.92, -0.38, false);
    expect(casualWalk).toEqual({
      left: false,
      right: true,
      up: false,
      down: false,
    });

    // Deliberate upward thumb push aims up cleanly
    const aimUp = mapJoystickAxes(0.12, -0.82, false);
    expect(aimUp).toEqual({
      left: false,
      right: false,
      up: true,
      down: false,
    });
  });

  it('respects ?touch=1 / ?mobile=1 / ?touch=0 URL query overrides', () => {
    expect(detectTouchDevice('?touch=1')).toBe(true);
    expect(detectTouchDevice('?mobile=1')).toBe(true);
    expect(detectTouchDevice('?touch=0')).toBe(false);
    expect(detectTouchDevice('?mobile=false')).toBe(false);
  });

  it('auto-scales camera zoom for mobile landscape and portrait while leaving desktop 1280x800 untouched', () => {
    expect(Camera.computeViewportScale(1280, 800)).toBe(1.0);
    const iphoneLandscape = Camera.computeViewportScale(844, 390);
    expect(iphoneLandscape).toBeGreaterThanOrEqual(0.56);
    expect(iphoneLandscape).toBeLessThan(0.68);
    const iphonePortrait = Camera.computeViewportScale(402, 874);
    expect(iphonePortrait).toBeGreaterThanOrEqual(0.5);
    expect(iphonePortrait).toBeLessThan(0.62);
  });

  it('keeps reverse starts and low landings clear of the touch controls', () => {
    const camera = new Camera();
    for (const [width, height, left, right, bottom] of [
      [568, 320, 0, 0, 0], [844, 390, 47, 47, 21], [320, 568, 0, 0, 0], [390, 844, 0, 0, 34],
    ]) {
      const safe = { top: 0, left, right, bottom };
      const center = { x: 700, y: 600 };
      camera.snapTo(center, width, height);
      camera.keepClearOfControls(center, width, height, safe);
      expect([camera.x, camera.y]).toEqual([center.x, center.y]);
      const edge = { x: 1500, y: 1650 };
      camera.keepClearOfControls(edge, width, height, safe);
      const x = width / 2 + (edge.x - camera.x) * camera.zoom;
      const y = height / 2 + (edge.y - camera.y) * camera.zoom;
      if (width > height) expect(x).toBeLessThan(width - 214 - right);
      else expect(y).toBeLessThan(height - 206 - bottom);
      const settled = [camera.x, camera.y];
      camera.keepClearOfControls(edge, width, height, safe);
      expect([camera.x, camera.y]).toEqual(settled);
    }
  });
});
