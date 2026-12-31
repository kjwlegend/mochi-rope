import { storageKeys } from '../platform/storageKeys';
export interface HeadbandColorPreset {
  hex: string;
  darkHex: string;
  name: string;
}

export const HEADBAND_COLORS: HeadbandColorPreset[] = [
  { hex: '#E11D48', darkHex: '#9F1239', name: '绯红' },
  { hex: '#F59E0B', darkHex: '#B45309', name: '琥珀金' },
  { hex: '#06B6D4', darkHex: '#0E7490', name: '薄荷青' },
  { hex: '#EC4899', darkHex: '#9D174D', name: '樱花粉' },
  { hex: '#8B5CF6', darkHex: '#5B21B6', name: '星耀紫' },
  { hex: '#10B981', darkHex: '#047857', name: '翡翠绿' },
];

const EXTRA_ROOM_HEADBAND_COLORS: HeadbandColorPreset[] = [
  { hex: '#3B82F6', darkHex: '#1D4ED8', name: '天穹蓝' },
  { hex: '#F97316', darkHex: '#C2410C', name: '落日橙' },
];

export const ALL_HEADBAND_COLORS: HeadbandColorPreset[] = [
  ...HEADBAND_COLORS,
  ...EXTRA_ROOM_HEADBAND_COLORS,
];

export interface PlayerProfileData {
  playerId: string;
  nickname: string;
  colorHex: string;
  hasCustomNickname: boolean;
  onboarded: boolean;
}

const PROFILE_STORAGE_KEY = storageKeys.profile;

function generatePlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `p_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return `p_${rand.slice(0, 16)}`;
}

function generateDefaultNickname(): string {
  const num = Math.floor(100 + Math.random() * 900);
  return `飞索团子#${num}`;
}

export function cleanNicknameInput(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, 16).join('');
}

export function getHeadbandColorPreset(hex: string): HeadbandColorPreset {
  const upper = hex.toUpperCase();
  return (
    HEADBAND_COLORS.find((c) => c.hex === upper) ??
    EXTRA_ROOM_HEADBAND_COLORS.find((c) => c.hex === upper) ??
    HEADBAND_COLORS[0]
  );
}

/**
 * Zero-login persistent player identity:
 * Auto-creates a local browser UUID + editable nickname & Ninja Headband color.
 * Shared by Leaderboard submissions, Rival Ghost challenges, and future Real-Time Rooms!
 */
export class PlayerProfile {
  private data: PlayerProfileData;

  constructor() {
    this.data = this.load();
  }

  private load(): PlayerProfileData {
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PlayerProfileData>;
          if (parsed && typeof parsed.playerId === 'string' && parsed.playerId.length >= 4) {
            const preset = getHeadbandColorPreset(parsed.colorHex || HEADBAND_COLORS[0].hex);
            return {
              playerId: parsed.playerId,
              nickname: cleanNicknameInput(parsed.nickname || '') || generateDefaultNickname(),
              colorHex: preset.hex,
              hasCustomNickname: Boolean(parsed.hasCustomNickname),
              onboarded: Boolean(parsed.onboarded),
            };
          }
        }
      } catch {
        // Ignore corrupt storage
      }
    }

    const fresh: PlayerProfileData = {
      playerId: generatePlayerId(),
      nickname: generateDefaultNickname(),
      colorHex: HEADBAND_COLORS[0].hex,
      hasCustomNickname: false,
      onboarded: false,
    };
    this.save(fresh);
    return fresh;
  }

  private save(next: PlayerProfileData): void {
    this.data = next;
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore private mode / quota errors
    }
  }

  get playerId(): string {
    return this.data.playerId;
  }

  get nickname(): string {
    return this.data.nickname;
  }

  get colorHex(): string {
    return this.data.colorHex;
  }

  get colorDarkHex(): string {
    return getHeadbandColorPreset(this.data.colorHex).darkHex;
  }

  get hasCustomNickname(): boolean {
    return this.data.hasCustomNickname;
  }

  get hasCompletedOnboarding(): boolean {
    return this.data.onboarded;
  }

  markOnboarded(): void {
    if (!this.data.onboarded) {
      this.save({
        ...this.data,
        onboarded: true,
      });
    }
  }

  get snapshot(): PlayerProfileData {
    return { ...this.data };
  }

  setNickname(raw: string): { changed: boolean; nickname: string } {
    const clean = cleanNicknameInput(raw);
    if (!clean) {
      return { changed: false, nickname: this.data.nickname };
    }
    const changed = clean !== this.data.nickname || !this.data.hasCustomNickname;
    this.save({
      ...this.data,
      nickname: clean,
      hasCustomNickname: true,
    });
    return { changed, nickname: clean };
  }

  setColorHex(hex: string): string {
    const preset = getHeadbandColorPreset(hex);
    if (preset.hex !== this.data.colorHex) {
      this.save({
        ...this.data,
        colorHex: preset.hex,
      });
    }
    return preset.hex;
  }
}
