import {
  BGM_TITLE_I18N,
  BGM_VOL_I18N,
  BIOME_I18N,
  CHECKPOINT_I18N,
  COURSE_I18N,
  DICTIONARIES,
  DIFFICULTY_I18N,
  HEADBAND_COLOR_I18N,
  I18nKey,
  KEY_ACTION_I18N,
  LOCALE_LIST,
  LocaleId,
  LocaleMeta,
} from './translations';

export { LOCALE_LIST };
export type { I18nKey, LocaleId, LocaleMeta };

const LOCALE_STORAGE_KEY = 'mochi_rope_locale_v1';

function detectInitialLocale(): LocaleId {
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY) as LocaleId | null;
      if (saved && saved in DICTIONARIES) return saved;
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    const lang = navigator.language.toLowerCase();
    if (lang.startsWith('zh')) return 'zh-CN';
    if (lang.startsWith('ja')) return 'ja';
    if (lang.startsWith('es')) return 'es';
    if (lang.startsWith('en')) return 'en';
  }
  return 'zh-CN';
}

let currentLocale: LocaleId = detectInitialLocale();
const listeners = new Set<(locale: LocaleId) => void>();

export function getLocale(): LocaleId {
  return currentLocale;
}

export function getLocaleMeta(id: LocaleId = currentLocale): LocaleMeta {
  return LOCALE_LIST.find((l) => l.id === id) ?? LOCALE_LIST[0];
}

export function setLocale(next: LocaleId): void {
  if (!(next in DICTIONARIES)) return;
  if (currentLocale === next) return;
  currentLocale = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }
  for (const fn of listeners) fn(next);
}

export function cycleLocale(): LocaleMeta {
  const idx = LOCALE_LIST.findIndex((l) => l.id === currentLocale);
  const next = LOCALE_LIST[(idx + 1) % LOCALE_LIST.length];
  setLocale(next.id);
  return next;
}

export function onLocaleChange(fn: (locale: LocaleId) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Translates a strongly-typed UI string key with optional `{var}` interpolation.
 */
export function t(key: I18nKey, params?: Record<string, string | number>): string {
  const dict = DICTIONARIES[currentLocale] ?? DICTIONARIES['zh-CN'];
  let str = dict[key] ?? DICTIONARIES['zh-CN'][key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function tCourseName(courseId: string, fallback: string): string {
  return COURSE_I18N[currentLocale]?.[courseId]?.name ?? fallback;
}

export function tCourseDisplayTitle(courseId: string, code: string | null, fallback: string): string {
  const localized = COURSE_I18N[currentLocale]?.[courseId]?.name;
  if (!localized) return fallback;
  return code ? `${code} · ${localized}` : localized;
}

export function tCourseDesc(courseId: string, fallback: string): string {
  return COURSE_I18N[currentLocale]?.[courseId]?.desc ?? fallback;
}

export function tBiomeLabel(biomeId: string, fallback = biomeId): string {
  return BIOME_I18N[currentLocale]?.[biomeId] ?? fallback;
}

export function tDifficulty(tag: string): string {
  return DIFFICULTY_I18N[currentLocale]?.[tag] ?? tag;
}

export function tBgmTitle(trackId: string, fallback = trackId): string {
  return BGM_TITLE_I18N[currentLocale]?.[trackId] ?? fallback;
}

export function tBgmVolLabel(presetIndex: number, fallback: string): string {
  return BGM_VOL_I18N[currentLocale]?.[presetIndex] ?? fallback;
}

export function tKeyAction(actionId: string, fallback: string): string {
  return KEY_ACTION_I18N[currentLocale]?.[actionId] ?? fallback;
}

export function tHeadbandColor(hex: string, fallback: string): string {
  return HEADBAND_COLOR_I18N[currentLocale]?.[hex.toUpperCase()] ?? fallback;
}

export function tCheckpointLabel(courseId: string, cpId: number, fallback: string): string {
  return CHECKPOINT_I18N[currentLocale]?.[`${courseId}:${cpId}`] ?? fallback;
}

/**
 * Applies translations to all static DOM elements marked with
 * `data-i18n`, `data-i18n-placeholder`, and `data-i18n-title`.
 */
export function applyStaticI18n(root: ParentNode = document): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = currentLocale;
    document.title = t('docTitle');
  }

  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as I18nKey | undefined;
    if (key) el.textContent = t(key);
  });

  root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder as I18nKey | undefined;
    if (key) el.placeholder = t(key);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle as I18nKey | undefined;
    if (key) el.title = t(key);
  });
}
