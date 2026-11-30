import { describe, expect, it } from 'vitest';
import { KeyBindings, formatKeyCode, isBindableKeyCode } from '../KeyBindings';

describe('Customizable Keyboard Bindings', () => {
  it('initializes with classic defaults and formats keycap glyphs cleanly', () => {
    const kb = new KeyBindings();
    kb.resetDefaults();

    expect(kb.detectActivePreset()).toBe('classic');
    expect(kb.matches('moveLeft', 'ArrowLeft')).toBe(true);
    expect(kb.matches('moveLeft', 'KeyA')).toBe(true);
    expect(kb.matches('fireRope', 'Space')).toBe(true);
    expect(kb.matches('throwGrenade', 'KeyG')).toBe(true);

    expect(formatKeyCode('ArrowLeft')).toBe('←');
    expect(formatKeyCode('Space')).toBe('SPACE');
    expect(formatKeyCode('KeyG')).toBe('G');
    expect(formatKeyCode('Backspace')).toBe('BKSP');
  });

  it('rebinds keys cleanly, swaps conflicting primary bindings, and blocks reserved keys', () => {
    const kb = new KeyBindings();
    kb.resetDefaults();

    // Reserved keys cannot be bound
    expect(isBindableKeyCode('Escape')).toBe(false);
    expect(isBindableKeyCode('F5')).toBe(false);
    expect(kb.setPrimary('throwGrenade', 'Escape').ok).toBe(false);

    // Non-conflicting rebind
    const r1 = kb.setPrimary('throwGrenade', 'KeyE');
    expect(r1.ok).toBe(true);
    expect(r1.swappedWith).toBeUndefined();
    expect(kb.getPrimaryLabel('throwGrenade')).toBe('E');
    expect(kb.detectActivePreset()).toBeNull();

    // Conflicting rebind with 'reset' ('KeyR') swaps both primaries cleanly!
    const r2 = kb.setPrimary('throwGrenade', 'KeyR');
    expect(r2.ok).toBe(true);
    expect(r2.swappedWith?.id).toBe('reset');
    expect(kb.get('throwGrenade').primary).toBe('KeyR');
    expect(kb.get('reset').primary).toBe('KeyE');
  });

  it('switches cleanly between Classic and Left-Hand WASD presets', () => {
    const kb = new KeyBindings();
    kb.applyPreset('wasd');
    expect(kb.detectActivePreset()).toBe('wasd');
    expect(kb.get('moveLeft').primary).toBe('KeyA');
    expect(kb.get('forwardJump').primary).toBe('KeyJ');
    expect(kb.get('throwGrenade').primary).toBe('KeyE');

    kb.applyPreset('classic');
    expect(kb.detectActivePreset()).toBe('classic');
    expect(kb.get('moveLeft').primary).toBe('ArrowLeft');
    expect(kb.get('throwGrenade').primary).toBe('KeyG');
  });
});
