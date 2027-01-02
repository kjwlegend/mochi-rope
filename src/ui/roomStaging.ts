import type { RoomSnapshot } from '../game/RoomClient';

export const rules = ['allowGrenades', 'requireAllStars', 'requireAllCheckpoints'] as const;
export type RoomRule = typeof rules[number];
export type RoomSettings = Pick<RoomSnapshot, 'courseId' | RoomRule>;
type StageState = Pick<RoomSnapshot, 'code' | 'hostPlayerId' | 'phase'> & RoomSettings;

export function staging(room: Pick<RoomSnapshot, 'phase'>): boolean {
  return room.phase === 'lobby' || room.phase === 'finished';
}

export function settingsMatch(a: RoomSettings, b: RoomSettings): boolean {
  return a.courseId === b.courseId && rules.every(k => a[k] === b[k]);
}

/** A delayed selection belongs to the host, room and stage that opened it. */
export function canConfirmStage(opened: StageState, live: RoomSnapshot | null, playerId: string): live is RoomSnapshot {
  return !!live && staging(live) && live.code === opened.code && live.hostPlayerId === playerId &&
    opened.hostPlayerId === playerId && live.courseId === opened.courseId;
}

export function changesSince(before: StageState | undefined, room: StageState) {
  if (!before || before.code !== room.code) return [];
  return (['hostPlayerId', 'courseId', ...rules] as const).filter(key => room[key] !== before[key]);
}

/** Only the server can confirm readiness. A promoted host counts immediately. */
export function readiness(room: Pick<RoomSnapshot, 'players' | 'hostPlayerId'>, me: string) {
  const waiting = room.players.filter(p => p.playerId !== room.hostPlayerId && !p.ready);
  const total = room.players.length;
  const ready = total - waiting.length;
  const host = room.hostPlayerId === me;
  const self = room.players.find(p => p.playerId === me);
  return { host, waiting, ready, total, all: total > 0 && !waiting.length, self, readySelf: host || !!self?.ready };
}
