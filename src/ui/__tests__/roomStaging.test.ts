import { describe, expect, it } from 'vitest';
import type { RoomPlayerSnapshot, RoomSnapshot } from '../../game/RoomClient';
import { canConfirmStage, changesSince, readiness, settingsMatch } from '../roomStaging';

const player = (id: string, ready: boolean): RoomPlayerSnapshot => ({
  playerId: id, nickname: id, ready, isHost: id === 'a', colorHex: '#ee6677',
  progress: 0, checkpointId: 0, finished: false, place: null, finishTimeSec: null, stars: 0, falls: 0,
});
const room: RoomSnapshot = {
  code: 'ABCD', courseId: 'one', hostPlayerId: 'a', phase: 'lobby',
  allowGrenades: true, requireAllStars: false, requireAllCheckpoints: false, maxPlayers: 8,
  players: [player('a', false), player('b', true), player('c', false)],
  countdownStartAtMs: null, raceStartAtMs: null, craters: [],
};

describe('staging a room race', () => {
  it('ignores stale confirmations and preserves live rules from a valid selection', () => {
    const updated = { ...room, requireAllStars: true };
    expect(canConfirmStage(room, updated, 'a')).toBe(true);
    expect(canConfirmStage(room, { ...room, phase: 'finished' }, 'a')).toBe(true);
    expect(canConfirmStage(room, room, 'b')).toBe(false);
    for (const live of [null, { ...room, hostPlayerId: 'b' }, { ...room, courseId: 'two' },
      { ...room, code: 'ZZZZ' }, { ...room, phase: 'countdown' as const }, { ...room, phase: 'racing' as const }]) {
      expect(canConfirmStage(room, live, 'a')).toBe(false);
    }
  });

  it('distinguishes an updated rule from an unrelated readiness acknowledgement', () => {
    const updated = { ...room, players: room.players.map(p => ({ ...p, ready: true })) };
    const changed = { ...updated, courseId: 'two', requireAllCheckpoints: true };
    expect(settingsMatch(room, updated)).toBe(true);
    expect(settingsMatch(updated, changed)).toBe(false);
    expect(changesSince(updated, changed)).toEqual(['courseId', 'requireAllCheckpoints']);
    expect(changesSince(room, { ...changed, code: 'ZZZZ' })).toEqual([]);
    expect(changesSince(room, updated)).toEqual([]);
    expect(readiness(changed, 'b')).toMatchObject({ all: true, ready: 3, readySelf: true });
  });

  it('keeps the exact unready list, and re-evaluates roles on host migration', () => {
    expect(readiness(room, 'b')).toMatchObject({ host: false, ready: 2, readySelf: true, waiting: [room.players[2]] });
    const promoted = { ...room, hostPlayerId: 'c', players: room.players.slice(1) };
    expect(changesSince(room, promoted)).toEqual(['hostPlayerId']);
    expect(readiness(promoted, 'c')).toMatchObject({ host: true, ready: 2, readySelf: true, all: true, waiting: [] });
  });
});
