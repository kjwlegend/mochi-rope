import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GhostFrame, LeaderboardStore, sanitizeNickname } from '../leaderboardStore';
import { RaceStorage, evaluateMedal } from '../../src/game/RaceStorage';
import { OFFICIAL_COURSE_RULES } from '../../shared/courseRules';
import { PlayerProfile, cleanNicknameInput } from '../../src/game/PlayerProfile';

const tempDirs: string[] = [];

function createTempDataDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-lb-test-'));
  tempDirs.push(dir);
  return dir;
}

const SAMPLE_GHOST: GhostFrame[] = [
  { t: 0, x: 160, y: 670, f: 1, r: 0, a: 0 },
  { t: 0.5, x: 320, y: 580, f: 1, r: 1, a: 1.4, p: [400, 420] },
  { t: 1.2, x: 640, y: 610, f: 1, r: 0, a: 0 },
];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('LeaderboardStore & Ghost Replay Persistence', () => {
  it('ranks players accurately, keeps personal best only, and persists ghosts across restarts', () => {
    const dir = createTempDataDir();
    const store = new LeaderboardStore(dir);

    const r1 = store.submitRun({
      courseId: 'track_01_valley',
      playerId: 'p_alice',
      nickname: '团子爱丽丝',
      colorHex: '#06B6D4',
      timeSec: 14.52,
      medal: 'silver',
      rank: 'A',
      stars: 3,
      totalStars: 3,
      falls: 0,
      splits: { 1: 5.1, 2: 9.8 },
      ghostFrames: SAMPLE_GHOST,
    });
    expect(r1.accepted).toBe(true);
    expect(r1.isNewBest).toBe(true);
    expect(r1.rank).toBe(1);
    expect(r1.entry.hasGhost).toBe(true);

    const r2 = store.submitRun({
      courseId: 'track_01_valley',
      playerId: 'p_bob',
      nickname: '极速小墨',
      colorHex: '#F59E0B',
      timeSec: 12.18,
      medal: 'gold',
      rank: 'S',
      stars: 3,
      totalStars: 3,
      falls: 0,
      ghostFrames: SAMPLE_GHOST,
    });
    expect(r2.rank).toBe(1);
    expect(r2.totalPlayers).toBe(2);

    // Slower run by Bob must NOT overwrite his 12.18s record, but should still sync new nickname
    const r2Slower = store.submitRun({
      courseId: 'track_01_valley',
      playerId: 'p_bob',
      nickname: '飞索墨王',
      colorHex: '#EC4899',
      timeSec: 15.88,
      medal: 'silver',
      rank: 'B',
      stars: 1,
      totalStars: 3,
      falls: 2,
      ghostFrames: SAMPLE_GHOST,
    });
    expect(r2Slower.isNewBest).toBe(false);
    expect(r2Slower.rank).toBe(1);
    expect(r2Slower.entry.timeSec).toBe(12.18);
    expect(r2Slower.entry.nickname).toBe('飞索墨王');

    // Faster run by Alice overtakes Bob for #1
    const r1Faster = store.submitRun({
      courseId: 'track_01_valley',
      playerId: 'p_alice',
      nickname: '团子爱丽丝',
      colorHex: '#06B6D4',
      timeSec: 11.45,
      medal: 'gold',
      rank: 'S',
      stars: 3,
      totalStars: 3,
      falls: 0,
      ghostFrames: [...SAMPLE_GHOST, { t: 11.45, x: 2430, y: 670, f: 1, r: 0, a: 0 }],
    });
    expect(r1Faster.isNewBest).toBe(true);
    expect(r1Faster.rank).toBe(1);

    // Reload from disk in a brand-new LeaderboardStore instance!
    const reloaded = new LeaderboardStore(dir);
    const board = reloaded.getBoard('track_01_valley', 20, 'p_bob');
    expect(board.totalPlayers).toBe(2);
    expect(board.entries[0].playerId).toBe('p_alice');
    expect(board.entries[0].timeSec).toBe(11.45);
    expect(board.entries[1].playerId).toBe('p_bob');
    expect(board.myRank).toBe(2);

    // On-demand ghost replay retrieval
    const ghostData = reloaded.getGhost('track_01_valley', board.entries[0].id);
    expect(ghostData).not.toBeNull();
    expect(ghostData!.frames.length).toBe(4);
    expect(ghostData!.frames[1].p).toEqual([400, 420]);
  });

  it('syncs nickname & headband color across multiple courses and rejects unsafe inputs', () => {
    const dir = createTempDataDir();
    const store = new LeaderboardStore(dir);

    store.submitRun({
      courseId: 'track_01_valley',
      playerId: 'p_hero',
      nickname: '旧昵称',
      colorHex: '#E11D48',
      timeSec: 13.0,
      medal: 'gold',
      rank: 'A',
      stars: 2,
      totalStars: 3,
      falls: 0,
    });
    store.submitRun({
      courseId: 'track_02_serpent',
      playerId: 'p_hero',
      nickname: '旧昵称',
      colorHex: '#E11D48',
      timeSec: 16.5,
      medal: 'silver',
      rank: 'B',
      stars: 1,
      totalStars: 3,
      falls: 1,
    });

    const updated = store.syncProfile('p_hero', '  团子新王<script>  ', '#8B5CF6');
    expect(updated).toBe(2);
    expect(store.getBoard('track_01_valley').entries[0].nickname).toBe('团子新王script');
    expect(store.getBoard('track_02_serpent').entries[0].colorHex).toBe('#8B5CF6');

    expect(sanitizeNickname('   ')).toBe('无名团子');
    expect(() =>
      store.submitRun({
        courseId: '../evil',
        playerId: 'p_hero',
        nickname: 'test',
        timeSec: 10,
        medal: 'gold',
        rank: 'S',
        stars: 3,
        totalStars: 3,
        falls: 0,
      })
    ).toThrow();
    expect(() =>
      store.submitRun({
        courseId: 'track_01_valley',
        playerId: 'p_hero',
        nickname: 'test',
        timeSec: 0.2,
        medal: 'gold',
        rank: 'S',
        stars: 3,
        totalStars: 3,
        falls: 0,
      })
    ).toThrow();
  });

  it('manages zero-login PlayerProfile nicknames and headband presets cleanly', () => {
    const profile = new PlayerProfile();
    expect(profile.playerId.startsWith('p_')).toBe(true);
    expect(profile.nickname.length).toBeGreaterThan(0);

    const res = profile.setNickname('  Mochi   Ninja  ');
    expect(res.changed).toBe(true);
    expect(res.nickname).toBe('Mochi Ninja');
    expect(profile.hasCustomNickname).toBe(true);
    expect(cleanNicknameInput('一二三四五六七八九十一二三四五六七八').length).toBe(16);

    expect(profile.setColorHex('#06B6D4')).toBe('#06B6D4');
    expect(profile.setColorHex('#INVALID')).toBe('#E11D48');
  });
});

describe('Finish, course record and leaderboard scoring', () => {
  const silverRuns = [
    [0, 0, 'A'], [1, 0, 'A'], [2, 0, 'A'], [3, 0, 'A'],
    [0, 1, 'B'], [1, 1, 'B'], [2, 1, 'A'], [3, 1, 'A'],
  ] as const;
  it.each(silverRuns)('14.50s with %i stars and %i falls earns %s in all three places', (stars, falls, expected) => {
    const courseId = 'track_01_valley';
    const timeSec = 14.5;
    const local = new RaceStorage();
    const run = local.saveCompletion(courseId, timeSec, {}, OFFICIAL_COURSE_RULES[courseId].medals, [], stars, 3, falls);
    const store = new LeaderboardStore(createTempDataDir());
    const playerId = 'p_grade';
    // Send an intentionally wrong grade: the server still validates the result.
    store.submitRun({ courseId, timeSec, playerId, nickname: 'Grade', stars, falls, totalStars: 1, rank: 'S', medal: 'gold' });
    const entry = store.getBoard(courseId, 10, playerId).myEntry;
    expect(run.medalEarned).toBe('silver');
    expect(run.rankEarned).toBe(expected);
    expect(local.getRecord(courseId).bestRank).toBe(expected);
    expect(entry).toMatchObject({ medal: 'silver', rank: expected, stars, falls, totalStars: 3 });
  });

  it.each([[13, 'gold'], [20, 'silver'], [32, 'bronze']] as const)(
    'uses leaderboard millisecond precision at the %i second cutoff', (cutoff, expected) => {
      const medals = OFFICIAL_COURSE_RULES.track_01_valley.medals;
      expect(evaluateMedal(cutoff + 1e-9, medals)).toBe(expected);
      expect(evaluateMedal(cutoff + 0.001, medals)).not.toBe(expected);
    }
  );
});
