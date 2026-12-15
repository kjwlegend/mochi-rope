import { WormInputState } from '../physics/WormBody';
import { KeyBindings } from './KeyBindings';

export interface GameHotkeys {
  /** Give the active dialog first refusal, before gameplay captures Tab/Enter. */
  onDialogKeyDown?: (event: KeyboardEvent) => boolean;
  onThrowGrenade?: () => void;
  onReset?: () => void;
  onCheckpoint?: () => void;
  onToggleMute?: () => void;
  onToggleMusic?: () => void;
  onCycleBgm?: () => void;
  onTogglePanel?: () => void;
  onToggleDebug?: () => void;
  onToggleHelp?: () => void;
  onToggleGhost?: () => void;
  onToggleCourses?: () => void;
  onToggleLeaderboard?: () => void;
  onToggleRooms?: () => void;
  onEscape?: () => void;
  /** Called on ArrowUp/ArrowDown/W/S; return true if consumed by an active menu. */
  onMenuNav?: (dir: -1 | 1) => boolean;
  /** Called on Space/Enter; return true to consume the key (e.g. Title Screen or Finish action). */
  onStartPress?: () => boolean;
}

const DOUBLE_TAP_MS = 230;

/**
 * Authentic Worms Armageddon pure-keyboard input handler with:
 * - Fully customizable player keybindings (`KeyBindings`)
 * - Zero-latency single-tap jump + seamless double-tap Backflip detection
 * - Buffered edge triggers so Rope/Jump are never dropped between render and 120Hz physics
 * - Safe focus & key-capture handling so rebinding or typing nicknames never triggers gameplay
 */
export class KeyboardInput {
  private held = new Set<string>();
  private fireQueued = false;
  private forwardJumpQueued = false;
  private highJumpQueued = false;
  private backflipQueued = false;

  private lastForwardJumpMs = -9999;
  private lastHighJumpMs = -9999;
  private hotkeys: GameHotkeys = {};
  private bindings: KeyBindings;
  capturePaused = false;

  constructor(hotkeys: GameHotkeys = {}, bindings: KeyBindings = new KeyBindings()) {
    this.hotkeys = hotkeys;
    this.bindings = bindings;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private isEditingUiElement(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // Pause all game hotkeys while the Keybindings Modal is capturing a new key press
    if (this.capturePaused || e.defaultPrevented || this.hotkeys.onDialogKeyDown?.(e)) {
      return;
    }

    const code = e.code;

    // Allow typing freely in text inputs (Space/Enter stay inside input); sliders blur on Space/Escape
    if (this.isEditingUiElement(e.target)) {
      const isTextInput =
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLInputElement &&
          (e.target.type === 'text' || e.target.type === 'search' || e.target.type === ''));
      if (isTextInput) {
        if (code === 'Escape') {
          e.preventDefault();
          (e.target as HTMLElement).blur();
        }
        return;
      }
      if (code === 'Space' || code === 'Escape') {
        (e.target as HTMLElement).blur();
      } else {
        return;
      }
    }

    if (this.bindings.getAllPreventDefaultCodes().has(code)) {
      e.preventDefault();
    }

    // Ignore OS key auto-repeat for edge-triggered actions
    if (e.repeat) {
      this.held.add(code);
      return;
    }

    this.held.add(code);
    const now = performance.now();

    // 1. Always keep Escape reserved for Pause / closing modals
    if (code === 'Escape') {
      e.preventDefault();
      this.hotkeys.onEscape?.();
      return;
    }

    // 2. Menu navigation (ArrowUp/Down or custom aimUp/aimDown) & menu confirm (Enter/Space)
    if (code === 'ArrowUp' || this.bindings.matches('aimUp', code)) {
      if (this.hotkeys.onMenuNav?.(-1)) return;
    }
    if (code === 'ArrowDown' || this.bindings.matches('aimDown', code)) {
      if (this.hotkeys.onMenuNav?.(1)) return;
    }
    if (code === 'Space' || code === 'Enter') {
      if (this.hotkeys.onStartPress?.()) return;
    }

    // 3. Customizable core physics triggers
    if (this.bindings.matches('fireRope', code)) {
      this.fireQueued = true;
      return;
    }
    if (this.bindings.matches('forwardJump', code)) {
      if (now - this.lastForwardJumpMs <= DOUBLE_TAP_MS) {
        this.backflipQueued = true;
        this.lastForwardJumpMs = -9999;
      } else {
        this.forwardJumpQueued = true;
        this.lastForwardJumpMs = now;
      }
      return;
    }
    if (this.bindings.matches('highJump', code)) {
      if (now - this.lastHighJumpMs <= DOUBLE_TAP_MS) {
        this.backflipQueued = true;
        this.lastHighJumpMs = -9999;
      } else {
        this.highJumpQueued = true;
        this.lastHighJumpMs = now;
      }
      return;
    }

    // 4. Customizable race & utility hotkeys
    if (this.bindings.matches('throwGrenade', code)) {
      this.hotkeys.onThrowGrenade?.();
    } else if (this.bindings.matches('reset', code)) {
      this.hotkeys.onReset?.();
    } else if (this.bindings.matches('checkpoint', code)) {
      this.hotkeys.onCheckpoint?.();
    } else if (this.bindings.matches('toggleMute', code)) {
      this.hotkeys.onToggleMute?.();
    } else if (this.bindings.matches('toggleMusic', code)) {
      this.hotkeys.onToggleMusic?.();
    } else if (this.bindings.matches('cycleBgm', code)) {
      this.hotkeys.onCycleBgm?.();
    } else if (this.bindings.matches('toggleGhost', code)) {
      this.hotkeys.onToggleGhost?.();
    } else if (this.bindings.matches('toggleCourses', code)) {
      this.hotkeys.onToggleCourses?.();
    } else if (this.bindings.matches('toggleLeaderboard', code)) {
      this.hotkeys.onToggleLeaderboard?.();
    } else if (this.bindings.matches('toggleRooms', code)) {
      this.hotkeys.onToggleRooms?.();
    } else if (code === 'KeyT') {
      this.hotkeys.onTogglePanel?.();
    } else if (code === 'KeyV') {
      this.hotkeys.onToggleDebug?.();
    } else if (code === 'KeyH') {
      this.hotkeys.onToggleHelp?.();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private onBlur = (): void => {
    this.held.clear();
  };

  clearQueued(): void {
    this.fireQueued = false;
    this.forwardJumpQueued = false;
    this.highJumpQueued = false;
    this.backflipQueued = false;
  }

  /**
   * Consumes buffered edge triggers for one physics substep.
   */
  pollPhysicsInput(): WormInputState {
    const state: WormInputState = {
      left: this.bindings.isHeld('moveLeft', this.held),
      right: this.bindings.isHeld('moveRight', this.held),
      up: this.bindings.isHeld('aimUp', this.held),
      down: this.bindings.isHeld('aimDown', this.held),
      firePressed: this.fireQueued,
      fireHeld: this.bindings.isHeld('fireRope', this.held),
      ropeMode: this.bindings.getRopeControlMode(),
      forwardJumpPressed: this.forwardJumpQueued,
      highJumpPressed: this.highJumpQueued,
      backflipPressed: this.backflipQueued,
    };
    this.fireQueued = false;
    this.forwardJumpQueued = false;
    this.highJumpQueued = false;
    this.backflipQueued = false;
    return state;
  }
}
