import { LeaderboardClient } from '../game/LeaderboardClient';
import { RoomClient } from '../game/RoomClient';
import type { OnlinePlatform } from './contracts';

// Web entry point. The steam worktree supplies its own implementation.
export const online: OnlinePlatform = {
  rooms: events => new RoomClient(events),
  leaderboards: () => new LeaderboardClient(),
  readRoomInvite(search) {
    const code = new URLSearchParams(search).get('room')?.trim().toUpperCase();
    return code && /^[A-Z0-9]{4}$/.test(code) ? code : null;
  },
  roomLink: code => `${window.location.origin}${window.location.pathname}?room=${code}`,
};
