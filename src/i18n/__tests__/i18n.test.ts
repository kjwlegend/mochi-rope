import { describe, expect, it } from 'vitest';
import indexHtml from '../../../index.html?raw';
import { BGM_PLAYLIST } from '../../engine/audio/BgmSongs';
import { BGM_VOLUME_PRESETS } from '../../engine/audio/SoundEngine';
import { KEY_ACTIONS } from '../../engine/input/KeyBindings';
import { HEADBAND_COLORS } from '../../game/PlayerProfile';
import { BIOME_THEMES } from '../../maps/BiomeTheme';
import { COURSE_CATALOG } from '../../maps/OfficialCourses';
import {
  LOCALE_STORAGE_KEY,
  cycleLocale,
  detectInitialLocale,
  getLocale,
  matchSupportedLocale,
  onLocaleChange,
  resolveBrowserLocale,
  setLocale,
  t,
  tBgmTitle,
  tBgmVolLabel,
  tBiomeLabel,
  tCheckpointLabel,
  tCourseDesc,
  tCourseDisplayTitle,
  tCourseName,
  tDifficulty,
  tHeadbandColor,
  tKeyAction,
} from '../i18n';
import {
  BGM_TITLE_I18N,
  BGM_VOL_I18N,
  BIOME_I18N,
  CHECKPOINT_I18N,
  COURSE_I18N,
  DICTIONARIES,
  DIFFICULTY_I18N,
  HEADBAND_COLOR_I18N,
  KEY_ACTION_I18N,
  LOCALE_LIST,
  LocaleId,
  ZH_CN,
} from '../translations';

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe('i18n 4-language completeness & integrity', () => {
  const locales: LocaleId[] = LOCALE_LIST.map((l) => l.id);
  const baseKeys = Object.keys(ZH_CN) as Array<keyof typeof ZH_CN>;

  it('supports exactly the 4 core languages (zh-CN, en, ja, es)', () => {
    expect(locales).toEqual(['zh-CN', 'en', 'ja', 'es']);
  });

  it('has 100% key parity, non-empty strings, and identical {placeholder} tokens across all 4 locales', () => {
    for (const loc of locales) {
      const dict = DICTIONARIES[loc];
      expect(Object.keys(dict).sort()).toEqual([...baseKeys].sort());
      for (const key of baseKeys) {
        const val = dict[key];
        expect(typeof val, `${loc}.${key}`).toBe('string');
        expect(val.trim().length, `${loc}.${key} must be non-empty`).toBeGreaterThan(0);
        expect(
          extractPlaceholders(val),
          `${loc}.${key} placeholder mismatch with zh-CN`
        ).toEqual(extractPlaceholders(ZH_CN[key]));
      }
    }
  });

  // Build each terrain once, then check its actual checkpoints in all languages.
  it.each(COURSE_CATALOG)('translates $id and its checkpoints', (meta) => {
    const { checkpoints } = meta.build(true);
    for (const loc of locales) {
      const entry = COURSE_I18N[loc][meta.id];
      expect(entry, `missing COURSE_I18N[${loc}][${meta.id}]`).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(0);
      expect(entry.desc.trim().length).toBeGreaterThan(0);
      for (const cp of checkpoints) {
        const cpKey = `${meta.id}:${cp.id}`;
        expect(
          CHECKPOINT_I18N[loc][cpKey]?.trim().length,
          `missing CHECKPOINT_I18N[${loc}][${cpKey}]`
        ).toBeGreaterThan(0);
      }
    }
  });

  it('translates every biome, difficulty, BGM song, volume preset, keybind action & headband color', () => {
    const difficulties = ['训练', '简单', '容易', '中级', '高级', '地狱', '自定义'];
    const allHeadbands = [
      ...HEADBAND_COLORS.map((c) => c.hex),
      '#3B82F6',
      '#F97316',
    ];

    for (const loc of locales) {
      // Biomes
      for (const biomeId of Object.keys(BIOME_THEMES)) {
        expect(BIOME_I18N[loc][biomeId]?.trim().length, `biome ${loc}.${biomeId}`).toBeGreaterThan(0);
      }

      // Difficulties
      for (const diff of difficulties) {
        expect(DIFFICULTY_I18N[loc][diff]?.trim().length, `diff ${loc}.${diff}`).toBeGreaterThan(0);
      }

      // BGM tracks & volume presets
      for (const songId of BGM_PLAYLIST) {
        expect(BGM_TITLE_I18N[loc][songId]?.trim().length, `bgm ${loc}.${songId}`).toBeGreaterThan(0);
      }
      expect(BGM_VOL_I18N[loc].length).toBe(BGM_VOLUME_PRESETS.length);

      // 17 Keybind actions
      for (const action of KEY_ACTIONS) {
        expect(
          KEY_ACTION_I18N[loc][action.id]?.trim().length,
          `keyAction ${loc}.${action.id}`
        ).toBeGreaterThan(0);
      }

      // 8 Headband colors
      for (const hex of allHeadbands) {
        expect(
          HEADBAND_COLOR_I18N[loc][hex.toUpperCase()]?.trim().length,
          `headband ${loc}.${hex}`
        ).toBeGreaterThan(0);
      }
    }
  });

  it('every data-i18n* attribute in index.html references a valid translation key', () => {
    const html = indexHtml;
    const regex = /data-i18n(?:-(?:placeholder|title))?="([^"]+)"/g;
    let match: RegExpExecArray | null;
    let count = 0;
    while ((match = regex.exec(html)) !== null) {
      count++;
      const key = match[1];
      expect(key in ZH_CN, `index.html references unknown i18n key "${key}"`).toBe(true);
    }
    expect(count).toBeGreaterThan(60);
  });

  it('switches locales live, notifies listeners, cycles cleanly, and interpolates parameters', () => {
    setLocale('zh-CN');
    const seen: LocaleId[] = [];
    const unsub = onLocaleChange((loc) => seen.push(loc));

    setLocale('en');
    expect(getLocale()).toBe('en');
    expect(t('brandLogo')).toBe('MOCHI ROPE');
    expect(t('finishRoomClear', { code: '7K3P', name: '01 · Green Archway' })).toBe(
      'ROOM 7K3P MATCH RESULTS · 01 · Green Archway'
    );
    expect(tCourseName('track_01_valley', 'fallback')).toBe('Green Archway');
    expect(tCourseDisplayTitle('track_01_valley', '01', 'fallback')).toBe('01 · Green Archway');
    expect(tCourseDesc('track_01_valley', 'fallback')).toContain('Sunlit');
    expect(tBiomeLabel('sakura')).toBe('Sakura Shrine');
    expect(tDifficulty('简单')).toBe('SIMPLE');
    expect(tDifficulty('容易')).toBe('EASY');
    expect(tDifficulty('中级')).toBe('MEDIUM');
    expect(tDifficulty('高级')).toBe('HARD');
    expect(tDifficulty('地狱')).toBe('HELL');
    expect(tBgmTitle('flowpiano')).toBe('Let Go and Fly');
    expect(tBgmVolLabel(0, 'fallback')).toBe('Default 24%');
    expect(tKeyAction('fireRope', 'fallback')).toBe('Fire / Release Rope');
    expect(tHeadbandColor('#e11d48', 'fallback')).toBe('Crimson');
    expect(tCheckpointLabel('track_01_valley', 1, 'fallback')).toBe('CP 1 · Valley Ledge');

    const jaMeta = cycleLocale();
    expect(jaMeta.id).toBe('ja');
    expect(t('brandLogo')).toBe('もちロープ');

    const esMeta = cycleLocale();
    expect(esMeta.id).toBe('es');
    expect(t('pauseHeading')).toBe('PAUSA');

    const zhMeta = cycleLocale();
    expect(zhMeta.id).toBe('zh-CN');
    expect(t('brandLogo')).toBe('团子飞索');
    expect(seen).toEqual(['en', 'ja', 'es', 'zh-CN']);

    unsub();
  });

  it('auto-detects browser preferred language list and prioritizes persisted user locale on reopen', () => {
    // 1. BCP-47 / POSIX tag matching
    expect(matchSupportedLocale('zh-CN')).toBe('zh-CN');
    expect(matchSupportedLocale('zh_TW')).toBe('zh-CN');
    expect(matchSupportedLocale('ja-JP')).toBe('ja');
    expect(matchSupportedLocale('es-MX')).toBe('es');
    expect(matchSupportedLocale('en-GB')).toBe('en');
    expect(matchSupportedLocale('fr-FR')).toBeNull();

    // 2. Respects browser navigator.languages fallback order
    expect(resolveBrowserLocale(['zh-HK', 'en-US'], 'zh-HK')).toBe('zh-CN');
    expect(resolveBrowserLocale(['fr-FR', 'es-ES', 'en-US'], 'fr-FR')).toBe('es');
    expect(resolveBrowserLocale(['ko-KR', 'ja-JP'], 'ko-KR')).toBe('ja');
    expect(resolveBrowserLocale(['de-DE', 'en-US'], 'de-DE')).toBe('en');
    // Unsupported-only non-Chinese browser defaults to international English
    expect(resolveBrowserLocale(['de-DE', 'fr-FR'], 'de-DE')).toBe('en');
    // No browser info falls back cleanly
    expect(resolveBrowserLocale([], undefined)).toBe('zh-CN');

    // 3. Persisted user selection always overrides browser language on next visit
    expect(
      detectInitialLocale({
        savedLocale: 'ja',
        languages: ['en-US'],
        primaryLanguage: 'en-US',
      })
    ).toBe('ja');

    // Invalid saved value gracefully falls back to browser detection
    expect(
      detectInitialLocale({
        savedLocale: 'invalid-xx',
        languages: ['es-419', 'en-US'],
        primaryLanguage: 'es-419',
      })
    ).toBe('es');

    // 4. setLocale always persists to localStorage even when re-selecting the active locale
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });
    try {
      setLocale('en');
      expect(store.get(LOCALE_STORAGE_KEY)).toBe('en');

      // Simulate storage cleared while currentLocale is already 'en', then user explicitly clicks 'en'
      store.clear();
      setLocale('en');
      expect(store.get(LOCALE_STORAGE_KEY)).toBe('en');
      expect(detectInitialLocale()).toBe('en');

      setLocale('zh-CN');
      expect(store.get(LOCALE_STORAGE_KEY)).toBe('zh-CN');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
