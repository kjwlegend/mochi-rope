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
});
