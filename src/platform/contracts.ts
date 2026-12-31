import type { LeaderboardClient } from '../game/LeaderboardClient';
import type { RoomClient, RoomClientCallbacks } from '../game/RoomClient';

// Only the public surface is shared. Neither browser implementation belongs
// in a desktop bundle just because game code uses its snapshot types.
type Service<T> = Pick<T, keyof T> & { unavailableReason?(): string };
export type Rooms = Service<RoomClient>;
export type Leaderboards = Service<LeaderboardClient>;

export interface OnlinePlatform {
  rooms(events: RoomClientCallbacks): Rooms;
  leaderboards(): Leaderboards;
  readRoomInvite(search: string): string | null;
  roomLink(code: string): string | null;
}
