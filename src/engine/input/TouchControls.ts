import { storageKeys } from '../../platform/storageKeys';
import { t } from '../../i18n/i18n';
import { WormInputState } from '../physics/WormBody';
import type { RopeControlMode } from './KeyBindings';

export type TouchJoyMode = 'floating' | 'fixed';

export interface TouchControlCallbacks {
  onThrowGrenade?: () => void;
  onReset?: () => void;
  onCheckpoint?: () => void;
  onFirstTouch?: () => void;
}

export interface JoystickAxesResult {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export const TOUCH_OPACITY_PRESETS = [0.58, 0.78, 0.94] as const;

const TOUCH_PREFS_STORAGE_KEY = storageKeys.touch;
const DOUBLE_TAP_MS = 240;
const JOY_MAX_RADIUS = 46;

/**
 * Pure asymmetric joystick axis mapper:
 * - While swinging on rope (`onRope === true`), horizontal swing & diagonal reel-in/out engage smoothly
 *   so pulling diagonally up-left gives instant swing + reel-in speed burst!
 * - Off rope (`onRope === false`), vertical aim elevation has a firmer anti-misfire deadzone
 *   so casual horizontal thumb steering never accidentally tilts the 45° rope aim angle.
 */
export function mapJoystickAxes(
  nx: number,
  ny: number,
  onRope: boolean
): JoystickAxesResult {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);

  if (onRope) {
    return {
      left: nx <= -0.22,
      right: nx >= 0.22,
      up: ny <= -0.34,
      down: ny >= 0.34,
    };
  }

  // Off-rope: keep walking/facing snappy, protect aim angle from slight vertical thumb drift
  const verticalAllowed = ay >= 0.44 && (ay >= ax * 0.65 || ay >= 0.62);
  return {
    left: nx <= -0.26,
    right: nx >= 0.26,
    up: verticalAllowed && ny < 0,
    down: verticalAllowed && ny > 0,
  };
}

/**
 * Detects whether the current viewport should activate Mobile Touch Mode:
 * - `?touch=1` or `?mobile=1` forces mobile touch UI on desktop for instant QA & preview
 * - `?touch=0` forces desktop keyboard UI
 * - Otherwise auto-activates on touch-primary devices (phones & compact tablets)
 */
export function detectTouchDevice(
  search = typeof window !== 'undefined' ? window.location.search : ''
): boolean {
  const params = new URLSearchParams(search);
  const override = params.get('touch') ?? params.get('mobile');
  if (override === '1' || override === 'true') return true;
  if (override === '0' || override === 'false') return false;

  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const maxPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0;
  const minEdge = Math.min(window.innerWidth, window.innerHeight);
  return (coarse || maxPoints > 0) && minEdge <= 1024;
}

/**
 * Multi-touch Virtual Joystick + Ergonomic 3+1 Action Arc controller.
 * Produces the exact same `WormInputState` contract as `KeyboardInput` so
 * mobile and desktop players share 100% identical 120Hz physics fairness!
 */
export class TouchControls {
  private root: HTMLElement | null;
  private joyZone: HTMLElement | null;
  private joyBase: HTMLElement | null;
  private joyKnob: HTMLElement | null;
  private joyHint: HTMLElement | null;
  private btnRope: HTMLButtonElement | null;
  private elRopeLabel: HTMLElement | null;
  private btnJump: HTMLButtonElement | null;
  private btnBomb: HTMLButtonElement | null;
  private btnRetry: HTMLButtonElement | null;
  private showedLaunchCue = false;
  private btnCp: HTMLButtonElement | null;

  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyNormX = 0;
  private joyNormY = 0;

  private fireQueued = false;
  private ropeHeld = false;
  private ropePointerId: number | null = null;
  private forwardJumpQueued = false;
  private backflipQueued = false;
  private lastJumpTapMs = -9999;

  private onRope = false;
  private grenadesAllowed = false;
  private ropeMode: RopeControlMode = 'toggle';
  private active = false;

  joyMode: TouchJoyMode = 'floating';
  private opacityIdx = 1; // default 0.78

  constructor(private readonly callbacks: TouchControlCallbacks = {}) {
    this.root = document.getElementById('touch-controls');
    this.joyZone = document.getElementById('touch-joy-zone');
    this.joyBase = document.getElementById('touch-joy-base');
    this.joyKnob = document.getElementById('touch-joy-knob');
    this.joyHint = document.getElementById('touch-joy-hint');
    this.btnRope = document.getElementById('touch-btn-rope') as HTMLButtonElement | null;
    this.elRopeLabel = document.getElementById('touch-btn-rope-label');
    this.btnJump = document.getElementById('touch-btn-jump') as HTMLButtonElement | null;
    this.btnBomb = document.getElementById('touch-btn-bomb') as HTMLButtonElement | null;
    this.btnRetry = document.getElementById('touch-btn-retry') as HTMLButtonElement | null;
    this.btnCp = document.getElementById('touch-btn-cp') as HTMLButtonElement | null;

    this.loadPrefs();
    this.applyPrefsToDom();
    this.bindEvents();
  }

  get opacity(): number {
    return TOUCH_OPACITY_PRESETS[this.opacityIdx];
  }

  get opacityPercent(): number {
    return Math.round(this.opacity * 100);
  }

  private loadPrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(TOUCH_PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{ joyMode: TouchJoyMode; opacityIdx: number }>;
      if (parsed.joyMode === 'floating' || parsed.joyMode === 'fixed') {
        this.joyMode = parsed.joyMode;
      }
      if (
        typeof parsed.opacityIdx === 'number' &&
        parsed.opacityIdx >= 0 &&
        parsed.opacityIdx < TOUCH_OPACITY_PRESETS.length
      ) {
        this.opacityIdx = Math.floor(parsed.opacityIdx);
      }
    } catch {
      // ignore storage errors
    }
  }

  private savePrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(
        TOUCH_PREFS_STORAGE_KEY,
        JSON.stringify({ joyMode: this.joyMode, opacityIdx: this.opacityIdx })
      );
    } catch {
      // ignore storage errors
    }
  }

  private applyPrefsToDom(): void {
    if (this.root) {
      this.root.style.setProperty('--touch-opacity', String(this.opacity));
      this.root.classList.toggle('joy-fixed', this.joyMode === 'fixed');
    }
    this.resetJoystickVisual();
  }

  toggleJoyMode(): TouchJoyMode {
    this.joyMode = this.joyMode === 'floating' ? 'fixed' : 'floating';
    this.savePrefs();
    this.applyPrefsToDom();
    return this.joyMode;
  }

  cycleOpacity(): number {
    this.opacityIdx = (this.opacityIdx + 1) % TOUCH_OPACITY_PRESETS.length;
    this.savePrefs();
    this.applyPrefsToDom();
    return this.opacityPercent;
  }

  private vibrate(ms: number): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // ignore unsupported browsers
    }
  }

  private bindEvents(): void {
    // 1. Left Virtual Joystick (independent pointerId capture for rock-solid multi-touch!)
    if (this.joyZone) {
      this.joyZone.addEventListener('pointerdown', (e) => {
        if (!this.active || this.joyPointerId !== null) return;
        e.preventDefault();
        this.callbacks.onFirstTouch?.();
        this.joyPointerId = e.pointerId;
        try {
          this.joyZone?.setPointerCapture(e.pointerId);
        } catch {
          // synthetic test events may not have active pointer capture
        }

        const zoneRect = this.joyZone!.getBoundingClientRect();
        if (this.joyMode === 'floating' && this.joyBase) {
          // Anchor base at thumb touchdown, clamped nicely inside left touch zone
          const pad = 64;
          const cx = Math.max(pad, Math.min(zoneRect.width - pad, e.clientX - zoneRect.left));
          const cy = Math.max(pad, Math.min(zoneRect.height - pad, e.clientY - zoneRect.top));
          this.joyOriginX = zoneRect.left + cx;
          this.joyOriginY = zoneRect.top + cy;
          this.joyBase.style.left = `${cx}px`;
          this.joyBase.style.top = `${cy}px`;
          this.joyBase.style.bottom = 'auto';
        } else if (this.joyBase) {
          const baseRect = this.joyBase.getBoundingClientRect();
          this.joyOriginX = baseRect.left + baseRect.width * 0.5;
          this.joyOriginY = baseRect.top + baseRect.height * 0.5;
        }

        this.joyBase?.classList.add('is-active');
        this.updateJoyFromPoint(e.clientX, e.clientY);
      });

      this.joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        this.updateJoyFromPoint(e.clientX, e.clientY);
      });

      const endJoy = (e: PointerEvent) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        this.releaseJoystick();
      };
      this.joyZone.addEventListener('pointerup', endJoy);
      this.joyZone.addEventListener('pointercancel', endJoy);
      this.joyZone.addEventListener('lostpointercapture', endJoy);
    }

    // 2. Right Primary Action Button: ROPE (Tap-to-Toggle OR Hold-to-Swing with pointer capture)
    if (this.btnRope) {
      this.btnRope.addEventListener('pointerdown', (e) => {
        if (!this.active) return;
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onFirstTouch?.();
        this.ropePointerId = e.pointerId;
        this.ropeHeld = true;
        this.fireQueued = true;
        this.btnRope?.classList.add('pressed');
        try {
          this.btnRope?.setPointerCapture(e.pointerId);
        } catch {
          // synthetic test events may not have active pointer capture
        }
        this.vibrate(10);
      });
      const releaseRope = (e: PointerEvent) => {
        if (this.ropePointerId !== null && e.pointerId !== this.ropePointerId) return;
        this.ropePointerId = null;
        this.ropeHeld = false;
        this.btnRope?.classList.remove('pressed');
      };
      this.btnRope.addEventListener('pointerup', releaseRope);
      this.btnRope.addEventListener('pointercancel', releaseRope);
      this.btnRope.addEventListener('lostpointercapture', releaseRope);
    }

    // 3. Right Secondary Action Button: JUMP (Single-tap Jump · Double-tap Backflip!)
    this.bindActionBtn(this.btnJump, () => {
      const now = performance.now();
      if (now - this.lastJumpTapMs <= DOUBLE_TAP_MS) {
        this.backflipQueued = true;
        this.lastJumpTapMs = -9999;
        this.vibrate(18);
        this.btnJump?.classList.remove('backflip-flash');
        void this.btnJump?.offsetWidth;
        this.btnJump?.classList.add('backflip-flash');
      } else {
        this.forwardJumpQueued = true;
        this.lastJumpTapMs = now;
        this.vibrate(8);
      }
    });

    // 4. Right Conditional Action Button: GRENADE BOMB
    this.bindActionBtn(this.btnBomb, () => {
      this.vibrate(16);
      this.callbacks.onThrowGrenade?.();
    });

    // 5. Compact Quick Utility Buttons: RETRY & CHECKPOINT
    this.bindActionBtn(this.btnRetry, () => {
      this.vibrate(10);
      this.callbacks.onReset?.();
    });

    this.bindActionBtn(this.btnCp, () => {
      this.vibrate(8);
      this.callbacks.onCheckpoint?.();
    });

    // Always clear held touch inputs on window blur / visibility change
    window.addEventListener('blur', () => this.clearAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clearAll();
    });
  }

  private bindActionBtn(btn: HTMLButtonElement | null, onPress: () => void): void {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onFirstTouch?.();
      btn.classList.add('pressed');
      onPress();
    });
    const release = () => btn.classList.remove('pressed');
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
  }

  private updateJoyFromPoint(clientX: number, clientY: number): void {
    const dx = clientX - this.joyOriginX;
    const dy = clientY - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_MAX_RADIUS, dist);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    this.joyNormX = kx / JOY_MAX_RADIUS;
    this.joyNormY = ky / JOY_MAX_RADIUS;

    if (this.joyKnob) {
      this.joyKnob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
    }
    this.syncJoyDirectionClasses();
  }

  private syncJoyDirectionClasses(): void {
    if (!this.joyBase) return;
    const axes = mapJoystickAxes(this.joyNormX, this.joyNormY, this.onRope);
    this.joyBase.classList.toggle('dir-left', axes.left);
    this.joyBase.classList.toggle('dir-right', axes.right);
    this.joyBase.classList.toggle('dir-up', axes.up);
    this.joyBase.classList.toggle('dir-down', axes.down);
  }

  private releaseJoystick(): void {
    this.joyPointerId = null;
    this.joyNormX = 0;
    this.joyNormY = 0;
    this.resetJoystickVisual();
  }

  private resetJoystickVisual(): void {
    if (!this.joyBase) return;
    this.joyBase.classList.remove('is-active', 'dir-left', 'dir-right', 'dir-up', 'dir-down');
    this.joyBase.style.left = '';
    this.joyBase.style.top = '';
    this.joyBase.style.bottom = '';
    if (this.joyKnob) {
      this.joyKnob.style.transform = 'translate3d(0, 0, 0)';
    }
  }

  setActive(visible: boolean): void {
    if (this.active === visible) return;
    this.active = visible;
    if (!visible) {
      this.clearAll();
    }
    if (this.root) {
      this.root.classList.toggle('hidden', !visible);
      this.root.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }
    if (visible && !this.showedLaunchCue) {
      this.showedLaunchCue = true;
      this.pulse(this.btnRope);
    }
  }

  hintRetry(): void {
    if (this.active) this.pulse(this.btnRetry);
  }

  private pulse(button: HTMLButtonElement | null): void {
    if (!button || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    button.classList.add('launch-cue');
    window.setTimeout(() => button.classList.remove('launch-cue'), 1050);
  }

  /**
   * Synchronizes dynamic context labels/states:
   * - ROPE button morphs into glowing DROP button while swinging
   * - Joystick hint updates between Swing/Reel vs Move/Aim
   * - BOMB button hides cleanly on Pure Rope stages so right-hand screen stays uncluttered
   */
  syncContext(
    onRope: boolean,
    grenadesAllowed: boolean,
    forceLabels = false,
    ropeMode: RopeControlMode = this.ropeMode
  ): void {
    const ropeChanged = onRope !== this.onRope;
    const bombChanged = grenadesAllowed !== this.grenadesAllowed;
    const modeChanged = ropeMode !== this.ropeMode;
    this.onRope = onRope;
    this.grenadesAllowed = grenadesAllowed;
    this.ropeMode = ropeMode;

    if (ropeChanged || modeChanged || forceLabels) {
      this.btnRope?.classList.toggle('rope-attached', onRope);
      if (this.elRopeLabel) {
        if (ropeMode === 'hold') {
          this.elRopeLabel.textContent = onRope ? t('touchBtnHoldRelease') : t('touchBtnHoldRope');
        } else {
          this.elRopeLabel.textContent = onRope ? t('touchBtnRelease') : t('touchBtnRope');
        }
      }
      if (this.joyHint) {
        this.joyHint.textContent = onRope ? t('touchJoySwingHint') : t('touchJoyAimHint');
      }
      if (this.joyPointerId !== null) {
        this.syncJoyDirectionClasses();
      }
    }

    if (bombChanged || forceLabels) {
      this.btnBomb?.classList.toggle('hidden', !grenadesAllowed);
    }
  }

  clearAll(): void {
    this.releaseJoystick();
    this.fireQueued = false;
    this.ropeHeld = false;
    this.ropePointerId = null;
    this.forwardJumpQueued = false;
    this.backflipQueued = false;
    this.btnRope?.classList.remove('pressed');
    this.btnJump?.classList.remove('pressed');
    this.btnBomb?.classList.remove('pressed');
    this.btnRetry?.classList.remove('pressed');
    this.btnCp?.classList.remove('pressed');
  }

  pollPhysicsInput(): WormInputState {
    const axes =
      this.active && this.joyPointerId !== null
        ? mapJoystickAxes(this.joyNormX, this.joyNormY, this.onRope)
        : { left: false, right: false, up: false, down: false };

    const state: WormInputState = {
      left: axes.left,
      right: axes.right,
      up: axes.up,
      down: axes.down,
      firePressed: this.fireQueued,
      fireHeld: this.ropeHeld,
      forwardJumpPressed: this.forwardJumpQueued,
      highJumpPressed: false,
      backflipPressed: this.backflipQueued,
    };
    this.fireQueued = false;
    this.forwardJumpQueued = false;
    this.backflipQueued = false;
    return state;
  }
}
