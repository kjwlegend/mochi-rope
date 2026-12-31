import { afterEach, describe, expect, it, vi } from 'vitest';
import { storageKeys } from '../storageKeys';
import { online } from '../online';
import { LeaderboardClient } from '../../game/LeaderboardClient';
import { RoomClient } from '../../game/RoomClient';
import type { RoomClientCallbacks } from '../../game/RoomClient';

describe('Web online services', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps old Web saves accessible without migration', () => {
    expect(storageKeys).toEqual({
      profile: 'mochi_rope_profile_v1', records: 'mochi_rope_records_v1',
      lastCourse: 'mochi_rope_last_course_v1', bindings: 'mochi_rope_keybindings_v1',
      ropeMode: 'mochi_rope_control_mode_v1', touch: 'mochi_rope_touch_v1',
      audio: 'mochi_rope_audio_v2', locale: 'mochi_rope_locale_v1',
    });
  });

  it('keeps the Web room and leaderboard clients', () => {
    const events = {} as RoomClientCallbacks;
    expect(online.rooms(events)).toBeInstanceOf(RoomClient);
    expect(online.leaderboards()).toBeInstanceOf(LeaderboardClient);
  });

  it('preserves four-character room invitations and the current Web path', () => {
    vi.stubGlobal('window', { location: { origin: 'https://play.example', pathname: '/rope/' } });
    expect(online.readRoomInvite('?stage=88&room=%20aBc4%20')).toBe('ABC4');
    expect(online.roomLink('ABC4')).toBe('https://play.example/rope/?room=ABC4');
    for (const search of ['', '?room=', '?room=ABC', '?room=ABCD2', '?room=A/B3', '?lobby=1234']) {
      expect(online.readRoomInvite(search)).toBeNull();
    }
  });
});
