import { storageKeys } from '../../platform/storageKeys';
export type KeyActionId =
  | 'moveLeft'
  | 'moveRight'
  | 'aimUp'
  | 'aimDown'
  | 'fireRope'
  | 'forwardJump'
  | 'highJump'
  | 'throwGrenade'
  | 'reset'
  | 'checkpoint'
  | 'toggleGhost'
  | 'toggleCourses'
  | 'toggleLeaderboard'
  | 'toggleRooms'
  | 'cycleBgm'
  | 'toggleMusic'
  | 'toggleMute';

export interface KeyBindingSlot {
  primary: string; // KeyboardEvent.code (e.g. 'Space', 'ArrowLeft', 'KeyG')
  alt?: string;    // Optional secondary code (e.g. 'KeyA' for moveLeft)
}

export type KeyBindingMap = Record<KeyActionId, KeyBindingSlot>;

export interface KeyActionMeta {
  id: KeyActionId;
  label: string;
  group: 'core' | 'race';
  hint?: string;
}

export const KEY_ACTIONS: KeyActionMeta[] = [
  { id: 'moveLeft', label: '向左移动 / 摆荡', group: 'core' },
  { id: 'moveRight', label: '向右移动 / 摆荡', group: 'core' },
  { id: 'aimUp', label: '向上瞄准 / 收绳', group: 'core' },
  { id: 'aimDown', label: '向下瞄准 / 放绳', group: 'core' },
  { id: 'fireRope', label: '发射 / 松开飞索', group: 'core' },
  { id: 'forwardJump', label: '向前跳（双击后空翻）', group: 'core' },
  { id: 'highJump', label: '高跳（双击后空翻）', group: 'core' },
  { id: 'throwGrenade', label: '投掷手雷爆破', group: 'core' },
  { id: 'reset', label: '快速重开 / 房主发车', group: 'race' },
  { id: 'checkpoint', label: '返回最近检查点', group: 'race' },
  { id: 'toggleGhost', label: '开关幽灵同屏', group: 'race' },
  { id: 'toggleCourses', label: '打开赛道大厅', group: 'race' },
  { id: 'toggleLeaderboard', label: '打开赛道排行榜', group: 'race' },
  { id: 'toggleRooms', label: '打开实时联机房间', group: 'race' },
  { id: 'cycleBgm', label: '切换 BGM 曲目', group: 'race' },
  { id: 'toggleMusic', label: '开关背景音乐', group: 'race' },
  { id: 'toggleMute', label: '全局静音切换', group: 'race' },
];

export type KeyPresetId = 'classic' | 'wasd';

export type RopeControlMode = 'toggle' | 'hold';

export const DEFAULT_KEY_BINDINGS: KeyBindingMap = {
  moveLeft: { primary: 'ArrowLeft', alt: 'KeyA' },
  moveRight: { primary: 'ArrowRight', alt: 'KeyD' },
  aimUp: { primary: 'ArrowUp', alt: 'KeyW' },
  aimDown: { primary: 'ArrowDown', alt: 'KeyS' },
  fireRope: { primary: 'Space' },
  forwardJump: { primary: 'Enter' },
  highJump: { primary: 'Backspace' },
  throwGrenade: { primary: 'KeyG' },
  reset: { primary: 'KeyR' },
  checkpoint: { primary: 'KeyC' },
  toggleGhost: { primary: 'Tab' },
  toggleCourses: { primary: 'KeyL' },
  toggleLeaderboard: { primary: 'KeyK' },
  toggleRooms: { primary: 'KeyP' },
  cycleBgm: { primary: 'KeyN' },
  toggleMusic: { primary: 'KeyB' },
  toggleMute: { primary: 'KeyM' },
};

export const KEY_PRESETS: Record<KeyPresetId, KeyBindingMap> = {
  classic: DEFAULT_KEY_BINDINGS,
  wasd: {
    moveLeft: { primary: 'KeyA', alt: 'ArrowLeft' },
    moveRight: { primary: 'KeyD', alt: 'ArrowRight' },
    aimUp: { primary: 'KeyW', alt: 'ArrowUp' },
    aimDown: { primary: 'KeyS', alt: 'ArrowDown' },
    fireRope: { primary: 'Space' },
    forwardJump: { primary: 'KeyJ', alt: 'Enter' },
    highJump: { primary: 'KeyU', alt: 'Backspace' },
    throwGrenade: { primary: 'KeyE', alt: 'KeyG' },
    reset: { primary: 'KeyR' },
    checkpoint: { primary: 'KeyC' },
    toggleGhost: { primary: 'Tab' },
    toggleCourses: { primary: 'KeyL' },
    toggleLeaderboard: { primary: 'KeyK' },
    toggleRooms: { primary: 'KeyP' },
    cycleBgm: { primary: 'KeyN' },
    toggleMusic: { primary: 'KeyB' },
    toggleMute: { primary: 'KeyM' },
  },
};

const STORAGE_KEY = storageKeys.bindings;
const ROPE_MODE_STORAGE_KEY = storageKeys.ropeMode;

const RESERVED_CODES = new Set(['Escape', 'F1', 'F5', 'F11', 'F12']);

function cloneBindings(src: KeyBindingMap): KeyBindingMap {
  const out = {} as KeyBindingMap;
  for (const meta of KEY_ACTIONS) {
    const slot = src[meta.id];
    out[meta.id] = slot.alt ? { primary: slot.primary, alt: slot.alt } : { primary: slot.primary };
  }
  return out;
}

/**
 * Formats a DOM KeyboardEvent.code into a crisp short keycap glyph (e.g. 'KeyG' -> 'G', 'ArrowLeft' -> '←').
 */
export function formatKeyCode(code: string): string {
  switch (code) {
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'Space':
      return 'SPACE';
    case 'Enter':
    case 'NumpadEnter':
      return 'ENTER';
    case 'Backspace':
      return 'BKSP';
    case 'Tab':
      return 'TAB';
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'SHIFT';
    case 'ControlLeft':
    case 'ControlRight':
      return 'CTRL';
    case 'AltLeft':
    case 'AltRight':
      return 'ALT';
    case 'Minus':
      return '-';
    case 'Equal':
      return '=';
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '/';
    case 'Backquote':
      return '`';
  }
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad')) {
    return `NUM ${code.slice(6)}`;
  }
  return code.toUpperCase();
}

export function isBindableKeyCode(code: string): boolean {
  if (!code || RESERVED_CODES.has(code)) return false;
  if (code === 'MetaLeft' || code === 'MetaRight' || code === 'OSLeft' || code === 'OSRight') {
    return false;
  }
  return true;
}

/**
 * Persistent player-customizable keyboard bindings with conflict resolution,
 * 1-click Classic / WASD presets, and live change notifications.
 */
export class KeyBindings {
  private map: KeyBindingMap;
  private ropeControlMode: RopeControlMode;
  private listeners = new Set<() => void>();

  constructor() {
    this.map = this.load();
    this.ropeControlMode = this.loadRopeControlMode();
  }

  private loadRopeControlMode(): RopeControlMode {
    if (typeof localStorage === 'undefined') return 'toggle';
    try {
      const raw = localStorage.getItem(ROPE_MODE_STORAGE_KEY);
      if (raw === 'hold' || raw === 'toggle') return raw;
    } catch {
      // Ignore storage errors
    }
    return 'toggle';
  }

  private persistRopeControlMode(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(ROPE_MODE_STORAGE_KEY, this.ropeControlMode);
    } catch {
      // Ignore quota / private browsing errors
    }
  }

  private load(): KeyBindingMap {
    const base = cloneBindings(DEFAULT_KEY_BINDINGS);
    if (typeof localStorage === 'undefined') return base;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<KeyBindingMap>;
      if (!parsed || typeof parsed !== 'object') return base;
      for (const meta of KEY_ACTIONS) {
        const entry = parsed[meta.id];
        if (entry && typeof entry.primary === 'string' && isBindableKeyCode(entry.primary)) {
          base[meta.id] =
            typeof entry.alt === 'string' &&
            isBindableKeyCode(entry.alt) &&
            entry.alt !== entry.primary
              ? { primary: entry.primary, alt: entry.alt }
              : { primary: entry.primary };
        }
      }
    } catch {
      // Ignore corrupt localStorage
    }
    return base;
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.map));
    } catch {
      // Ignore quota / private browsing errors
    }
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get(action: KeyActionId): KeyBindingSlot {
    return this.map[action];
  }

  getPrimaryLabel(action: KeyActionId): string {
    return formatKeyCode(this.map[action].primary);
  }

  getDisplayLabel(action: KeyActionId): string {
    const slot = this.map[action];
    return slot.alt
      ? `${formatKeyCode(slot.primary)} / ${formatKeyCode(slot.alt)}`
      : formatKeyCode(slot.primary);
  }

  matches(action: KeyActionId, code: string): boolean {
    const slot = this.map[action];
    return slot.primary === code || slot.alt === code;
  }

  isHeld(action: KeyActionId, heldCodes: ReadonlySet<string>): boolean {
    const slot = this.map[action];
    return heldCodes.has(slot.primary) || (slot.alt !== undefined && heldCodes.has(slot.alt));
  }

  getAllPreventDefaultCodes(): Set<string> {
    const codes = new Set<string>([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'Backspace',
      'Enter',
      'Tab',
    ]);
    for (const meta of KEY_ACTIONS) {
      const slot = this.map[meta.id];
      if (
        slot.primary.startsWith('Arrow') ||
        slot.primary === 'Space' ||
        slot.primary === 'Tab' ||
        slot.primary === 'Backspace' ||
        slot.primary === 'Enter'
      ) {
        codes.add(slot.primary);
      }
    }
    return codes;
  }

  /**
   * Rebinds `action`'s primary key to `newCode`.
   * If another action was using `newCode`, automatically swaps their primary keys (or clears duplicate alt)
   * so two actions never collide on the same key!
   */
  setPrimary(action: KeyActionId, newCode: string): { ok: boolean; swappedWith?: KeyActionMeta } {
    if (!isBindableKeyCode(newCode)) return { ok: false };

    const prevPrimary = this.map[action].primary;
    let swappedWith: KeyActionMeta | undefined;

    for (const meta of KEY_ACTIONS) {
      if (meta.id === action) continue;
      const other = this.map[meta.id];
      if (other.primary === newCode) {
        // Swap primary keys cleanly!
        other.primary = prevPrimary;
        if (other.alt === prevPrimary) {
          delete other.alt;
        }
        swappedWith = meta;
      } else if (other.alt === newCode) {
        delete other.alt;
      }
    }

    const cur = this.map[action];
    cur.primary = newCode;
    if (cur.alt === newCode) {
      delete cur.alt;
    }

    this.persist();
    this.notify();
    return { ok: true, swappedWith };
  }

  getRopeControlMode(): RopeControlMode {
    return this.ropeControlMode;
  }

  setRopeControlMode(mode: RopeControlMode): void {
    if (this.ropeControlMode === mode) return;
    this.ropeControlMode = mode;
    this.persistRopeControlMode();
    this.notify();
  }

  toggleRopeControlMode(): RopeControlMode {
    const next: RopeControlMode = this.ropeControlMode === 'toggle' ? 'hold' : 'toggle';
    this.setRopeControlMode(next);
    return next;
  }

  applyPreset(preset: KeyPresetId): void {
    this.map = cloneBindings(KEY_PRESETS[preset]);
    this.persist();
    this.notify();
  }

  resetDefaults(): void {
    this.map = cloneBindings(KEY_PRESETS.classic);
    this.ropeControlMode = 'toggle';
    this.persist();
    this.persistRopeControlMode();
    this.notify();
  }

  detectActivePreset(): KeyPresetId | null {
    for (const presetId of ['classic', 'wasd'] as KeyPresetId[]) {
      const target = KEY_PRESETS[presetId];
      let exact = true;
      for (const meta of KEY_ACTIONS) {
        const a = this.map[meta.id];
        const b = target[meta.id];
        if (a.primary !== b.primary || (a.alt ?? '') !== (b.alt ?? '')) {
          exact = false;
          break;
        }
      }
      if (exact) return presetId;
    }
    return null;
  }
}
