import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type MedalTier = 'gold' | 'silver' | 'bronze' | 'none';
export type MasteryRank = 'S' | 'A' | 'B' | 'C';

export interface GhostFrame {
  t: number;
  x: number;
  y: number;
  f: -1 | 1;
  r: 0 | 1;
  a: number;
  p?: number[];
}

export interface LeaderboardEntry {
  id: string;
  courseId: string;
  playerId: string;
  nickname: string;
  colorHex: string;
  timeSec: number;
  medal: MedalTier;
  rank: MasteryRank;
  stars: number;
  totalStars: number;
  falls: number;
  splits: Record<number, number>;
  hasGhost: boolean;
  updatedAt: number;
}

export interface SubmitRunInput {
  courseId: string;
  playerId: string;
  nickname: string;
  colorHex?: string;
  timeSec: number;
  medal: MedalTier;
  rank: MasteryRank;
  stars: number;
  totalStars: number;
  falls: number;
  splits?: Record<number, number>;
  ghostFrames?: GhostFrame[];
}

export interface SubmitRunResult {
  accepted: boolean;
  isNewBest: boolean;
  rank: number;
  totalPlayers: number;
  entry: LeaderboardEntry;
}

export interface CourseBoardResult {
  courseId: string;
  entries: LeaderboardEntry[];
  myRank: number | null;
  myEntry: LeaderboardEntry | null;
  totalPlayers: number;
}

const MAX_ENTRIES_PER_COURSE = 100;
const MAX_GHOST_FRAMES = 4500;
const VALID_MEDALS = new Set<MedalTier>(['gold', 'silver', 'bronze', 'none']);
const VALID_RANKS = new Set<MasteryRank>(['S', 'A', 'B', 'C']);
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

interface OfficialCourseRule {
  minTimeSec: number;
  medals: { gold: number; silver: number; bronze: number };
  totalStars: number;
}

/**
 * Authoritative server-side anti-cheat floors & medal thresholds per official course:
 * - Blocks impossible script-spoofed times (e.g. 0.5s runs) while leaving generous room for WR TAS runs
 * - Recomputes official Medal & Mastery Rank on the server so forged S-Rank / Gold payloads cannot pollute boards
 */
const OFFICIAL_COURSE_RULES: Record<string, OfficialCourseRule> = {
  track_01_valley: { minTimeSec: 4.0, medals: { gold: 13, silver: 20, bronze: 32 }, totalStars: 3 },
  track_02_serpent: { minTimeSec: 5.0, medals: { gold: 16, silver: 24, bronze: 38 }, totalStars: 3 },
  track_03_shaft: { minTimeSec: 5.5, medals: { gold: 18, silver: 28, bronze: 44 }, totalStars: 3 },
  track_04_blast: { minTimeSec: 5.0, medals: { gold: 17, silver: 26, bronze: 40 }, totalStars: 3 },
  track_05_grand: { minTimeSec: 8.0, medals: { gold: 24, silver: 35, bronze: 52 }, totalStars: 3 },
  track_06_abyss: { minTimeSec: 10.0, medals: { gold: 32, silver: 46, bronze: 68 }, totalStars: 3 },
  sandbox: { minTimeSec: 3.5, medals: { gold: 24, silver: 36, bronze: 54 }, totalStars: 3 },
};

function computeOfficialMedal(
  timeSec: number,
  medals: { gold: number; silver: number; bronze: number }
): MedalTier {
  if (timeSec <= medals.gold) return 'gold';
  if (timeSec <= medals.silver) return 'silver';
  if (timeSec <= medals.bronze) return 'bronze';
  return 'none';
}

function computeOfficialRank(
  medal: MedalTier,
  stars: number,
  totalStars: number,
  falls: number
): MasteryRank {
  const allStars = totalStars > 0 && stars >= totalStars;
  if (medal === 'gold' && (allStars || falls === 0)) return 'S';
  if (medal === 'gold' || (medal === 'silver' && (stars >= Math.max(1, totalStars - 1) || falls === 0))) {
    return 'A';
  }
  if (medal === 'silver' || medal === 'bronze') return 'B';
  return 'C';
}

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '无名团子';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '无名团子';
  return Array.from(cleaned).slice(0, 16).join('');
}

export function sanitizeColorHex(raw: unknown): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw)) {
    return raw.toUpperCase();
  }
  return '#E11D48';
}

function sanitizeGhostFrames(raw: unknown): GhostFrame[] {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const cap = Math.min(raw.length, MAX_GHOST_FRAMES);
  const out: GhostFrame[] = [];
  let prevT = -0.001;
  for (let i = 0; i < cap; i++) {
    const f = raw[i];
    if (!f || typeof f !== 'object') continue;
    const t = Number((f as GhostFrame).t);
    const x = Number((f as GhostFrame).x);
    const y = Number((f as GhostFrame).y);
    const a = Number((f as GhostFrame).a);
    if (
      !Number.isFinite(t) ||
      t < 0 ||
      t < prevT ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(a)
    ) {
      continue;
    }
    prevT = t;
    const facing: -1 | 1 = (f as GhostFrame).f === -1 ? -1 : 1;
    const rolling: 0 | 1 = (f as GhostFrame).r === 1 ? 1 : 0;
    const frame: GhostFrame = {
      t: Math.round(t * 1000) / 1000,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      f: facing,
      r: rolling,
      a: Math.round(a * 100) / 100,
    };
    const p = (f as GhostFrame).p;
    if (Array.isArray(p) && p.length >= 2 && p.length <= 24) {
      const cleanP: number[] = [];
      let ok = true;
      for (const n of p) {
        const num = Number(n);
        if (!Number.isFinite(num)) {
          ok = false;
          break;
        }
        cleanP.push(Math.round(num * 10) / 10);
      }
      if (ok) frame.p = cleanP;
    }
    out.push(frame);
  }
  return out.length >= 2 ? out : [];
}

function compareEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (a.timeSec !== b.timeSec) return a.timeSec - b.timeSec;
  if (a.stars !== b.stars) return b.stars - a.stars;
  if (a.falls !== b.falls) return a.falls - b.falls;
  return a.updatedAt - b.updatedAt;
}

function isBetterRun(
  incomingTimeSec: number,
  incomingStars: number,
  incomingFalls: number,
  existing: LeaderboardEntry
): boolean {
  if (incomingTimeSec < existing.timeSec - 0.0005) return true;
  if (Math.abs(incomingTimeSec - existing.timeSec) <= 0.0005) {
    if (incomingStars > existing.stars) return true;
    if (incomingStars === existing.stars && incomingFalls < existing.falls) return true;
  }
  return false;
}

/**
 * Atomic file-backed Leaderboard + On-Demand Ghost Replay Store.
 * Keeps board JSON lightweight (<2KB per course) while storing 30Hz ghost blobs
 * individually so challenging any rival downloads only that player's replay!
 */
export class LeaderboardStore {
  private readonly dataDir: string;
  private readonly boardPath: string;
  private readonly ghostsDir: string;
  private boards: Record<string, LeaderboardEntry[]> = {};

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.boardPath = path.join(dataDir, 'leaderboard.json');
    this.ghostsDir = path.join(dataDir, 'ghosts');
    fs.mkdirSync(this.ghostsDir, { recursive: true });
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.boardPath)) {
        this.boards = {};
        return;
      }
      const raw = fs.readFileSync(this.boardPath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, LeaderboardEntry[]>;
      if (parsed && typeof parsed === 'object') {
        this.boards = parsed;
      }
    } catch {
      this.boards = {};
    }
  }

  private persistBoards(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmpPath = `${this.boardPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.boards, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.boardPath);
  }

  private ghostFilePath(courseId: string, entryId: string): string {
    return path.join(this.ghostsDir, courseId, `${entryId}.json`);
  }

  private writeGhost(courseId: string, entryId: string, frames: GhostFrame[]): void {
    const dir = path.join(this.ghostsDir, courseId);
    fs.mkdirSync(dir, { recursive: true });
    const target = this.ghostFilePath(courseId, entryId);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(frames), 'utf8');
    fs.renameSync(tmp, target);
  }

  private removeGhost(courseId: string, entryId: string): void {
    try {
      const target = this.ghostFilePath(courseId, entryId);
      if (fs.existsSync(target)) fs.unlinkSync(target);
    } catch {
      // Ignore cleanup errors
    }
  }

  getBoard(courseId: string, limit = 50, playerId?: string): CourseBoardResult {
    if (!SAFE_ID_RE.test(courseId)) {
      return { courseId, entries: [], myRank: null, myEntry: null, totalPlayers: 0 };
    }
    const list = this.boards[courseId] ?? [];
    const safeLimit = Math.max(1, Math.min(MAX_ENTRIES_PER_COURSE, Math.floor(limit)));
    let myRank: number | null = null;
    let myEntry: LeaderboardEntry | null = null;
    if (playerId) {
      const idx = list.findIndex((e) => e.playerId === playerId);
      if (idx >= 0) {
        myRank = idx + 1;
        myEntry = list[idx];
      }
    }
    return {
      courseId,
      entries: list.slice(0, safeLimit),
      myRank,
      myEntry,
      totalPlayers: list.length,
    };
  }

  getGhost(courseId: string, entryId: string): { entry: LeaderboardEntry; frames: GhostFrame[] } | null {
    if (!SAFE_ID_RE.test(courseId) || !SAFE_ID_RE.test(entryId)) return null;
    const list = this.boards[courseId] ?? [];
    const entry = list.find((e) => e.id === entryId);
    if (!entry || !entry.hasGhost) return null;
    const file = this.ghostFilePath(courseId, entryId);
    if (!fs.existsSync(file)) return null;
    try {
      const raw = fs.readFileSync(file, 'utf8');
      const frames = JSON.parse(raw) as GhostFrame[];
      if (!Array.isArray(frames) || frames.length < 2) return null;
      return { entry, frames };
    } catch {
      return null;
    }
  }

  submitRun(input: SubmitRunInput): SubmitRunResult {
    if (!SAFE_ID_RE.test(input.courseId)) {
      throw new Error('Invalid courseId');
    }
    if (!SAFE_ID_RE.test(input.playerId)) {
      throw new Error('Invalid playerId');
    }
    const timeSec = Math.round(Number(input.timeSec) * 1000) / 1000;
    const rule = OFFICIAL_COURSE_RULES[input.courseId];
    const minTimeSec = rule ? rule.minTimeSec : 3.0;
    if (!Number.isFinite(timeSec) || timeSec < minTimeSec || timeSec > 3600) {
      throw new Error('Implausible race time');
    }

    const nickname = sanitizeNickname(input.nickname);
    const colorHex = sanitizeColorHex(input.colorHex);
    const totalStars = rule
      ? rule.totalStars
      : Math.max(0, Math.min(10, Math.floor(Number(input.totalStars) || 0)));
    const stars = Math.max(0, Math.min(totalStars || 10, Math.floor(Number(input.stars) || 0)));
    const falls = Math.max(0, Math.min(999, Math.floor(Number(input.falls) || 0)));
    // Recompute authoritative medal & rank on the server for official stages
    const medal: MedalTier = rule
      ? computeOfficialMedal(timeSec, rule.medals)
      : VALID_MEDALS.has(input.medal)
        ? input.medal
        : 'none';
    const rank: MasteryRank = rule
      ? computeOfficialRank(medal, stars, totalStars, falls)
      : VALID_RANKS.has(input.rank)
        ? input.rank
        : 'C';

    const cleanSplits: Record<number, number> = {};
    if (input.splits && typeof input.splits === 'object') {
      const sortedPairs = Object.entries(input.splits)
        .map(([k, v]) => [Number(k), Number(v)] as const)
        .sort((a, b) => a[0] - b[0]);
      let prevSplit = 0;
      for (const [id, sec] of sortedPairs) {
        if (
          Number.isInteger(id) &&
          id > 0 &&
          id <= 32 &&
          Number.isFinite(sec) &&
          sec >= prevSplit &&
          sec <= timeSec + 0.1
        ) {
          const rounded = Math.round(sec * 1000) / 1000;
          cleanSplits[id] = rounded;
          prevSplit = rounded;
        }
      }
    }

    const frames = sanitizeGhostFrames(input.ghostFrames);
    const list = this.boards[input.courseId] ? [...this.boards[input.courseId]] : [];
    const existingIdx = list.findIndex((e) => e.playerId === input.playerId);
    const now = Date.now();

    let isNewBest = false;
    let activeEntry: LeaderboardEntry;

    if (existingIdx >= 0) {
      const existing = list[existingIdx];
      const faster = isBetterRun(timeSec, stars, falls, existing);
      if (faster) {
        isNewBest = true;
        const hasGhost = frames.length >= 2;
        if (hasGhost) {
          this.writeGhost(input.courseId, existing.id, frames);
        } else if (existing.hasGhost) {
          this.removeGhost(input.courseId, existing.id);
        }
        activeEntry = {
          ...existing,
          nickname,
          colorHex,
          timeSec,
          medal,
          rank,
          stars,
          totalStars,
          falls,
          splits: cleanSplits,
          hasGhost,
          updatedAt: now,
        };
        list[existingIdx] = activeEntry;
      } else {
        // Keep best time, but sync latest nickname/color (and attach ghost if missing previously)
        let hasGhost = existing.hasGhost;
        if (!hasGhost && frames.length >= 2) {
          this.writeGhost(input.courseId, existing.id, frames);
          hasGhost = true;
        }
        activeEntry = {
          ...existing,
          nickname,
          colorHex,
          hasGhost,
        };
        list[existingIdx] = activeEntry;
      }
    } else {
      isNewBest = true;
      const entryId = `e_${crypto.randomBytes(6).toString('hex')}`;
      const hasGhost = frames.length >= 2;
      if (hasGhost) {
        this.writeGhost(input.courseId, entryId, frames);
      }
      activeEntry = {
        id: entryId,
        courseId: input.courseId,
        playerId: input.playerId,
        nickname,
        colorHex,
        timeSec,
        medal,
        rank,
        stars,
        totalStars,
        falls,
        splits: cleanSplits,
        hasGhost,
        updatedAt: now,
      };
      list.push(activeEntry);
    }

    list.sort(compareEntries);

    // Prune beyond top MAX_ENTRIES_PER_COURSE
    if (list.length > MAX_ENTRIES_PER_COURSE) {
      const dropped = list.splice(MAX_ENTRIES_PER_COURSE);
      for (const d of dropped) {
        if (d.hasGhost) this.removeGhost(input.courseId, d.id);
      }
    }

    this.boards[input.courseId] = list;
    this.persistBoards();

    const finalIdx = list.findIndex((e) => e.playerId === input.playerId);
    return {
      accepted: finalIdx >= 0,
      isNewBest,
      rank: finalIdx >= 0 ? finalIdx + 1 : list.length + 1,
      totalPlayers: list.length,
      entry: activeEntry,
    };
  }

  syncProfile(playerId: string, rawNickname: string, rawColorHex?: string): number {
    if (!SAFE_ID_RE.test(playerId)) return 0;
    const nickname = sanitizeNickname(rawNickname);
    const colorHex = rawColorHex ? sanitizeColorHex(rawColorHex) : null;
    let updatedCount = 0;

    for (const list of Object.values(this.boards)) {
      for (const entry of list) {
        if (entry.playerId === playerId) {
          entry.nickname = nickname;
          if (colorHex) entry.colorHex = colorHex;
          updatedCount++;
        }
      }
    }

    if (updatedCount > 0) {
      this.persistBoards();
    }
    return updatedCount;
  }
}
