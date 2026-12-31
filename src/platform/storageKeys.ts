// The Web build must keep every historical key. Desktop development gets
// its own namespace even when a preview reuses the same browser and origin.
declare const __MOCHI_STORAGE_PREFIX__: string | undefined;
const prefix = typeof __MOCHI_STORAGE_PREFIX__ === 'string' ? __MOCHI_STORAGE_PREFIX__ : '';

export const storageKeys = {
  profile: prefix + 'mochi_rope_profile_v1',
  records: prefix + 'mochi_rope_records_v1',
  lastCourse: prefix + 'mochi_rope_last_course_v1',
  bindings: prefix + 'mochi_rope_keybindings_v1',
  ropeMode: prefix + 'mochi_rope_control_mode_v1',
  touch: prefix + 'mochi_rope_touch_v1',
  audio: prefix + 'mochi_rope_audio_v2',
  locale: prefix + 'mochi_rope_locale_v1',
} as const;
