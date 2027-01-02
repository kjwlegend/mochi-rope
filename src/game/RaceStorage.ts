import { storageKeys } from '../platform/storageKeys';
import type { GhostFrame } from './GhostSystem';
import { evaluateMasteryRank, evaluateMedal } from '../../shared/raceScoring';
import type { CourseMedals, MasteryRank, MedalTier } from '../../shared/raceScoring';

export { evaluateMasteryRank, evaluateMedal };
export type { CourseMedals, MasteryRank, MedalTier };

export interface CourseRecord {
  courseId: string;
  bestTimeSec: number | null;
  bestSplits: Record<number, number>; // checkpointId -> seconds
  bestMedal: MedalTier;
  bestStars: number;
  bestRank: MasteryRank | null;
  perfectRun: boolean; // finished with 0 falls!
  attempts: number;
  completions: number;
  ghostFrames: GhostFrame[];
}

export function rankOrder(rank: MasteryRank | null): number {
  switch (rank) {
    case 'S':
      return 4;
    case 'A':
      return 3;
    case 'B':
      return 2;
    case 'C':
      return 1;
    default:
      return 0;
  }
}

const STORAGE_KEY = storageKeys.records;

export function medalRank(tier: MedalTier): number {
  switch (tier) {
    case 'gold':
      return 3;
    case 'silver':
      return 2;
    case 'bronze':
      return 1;
    default:
      return 0;
  }
}

export function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const totalHundredths = Math.floor(safe * 100 + 1e-6);
  const mins = Math.floor(totalHundredths / 6000);
  const whole = Math.floor((totalHundredths % 6000) / 100);
  const hundredths = totalHundredths % 100;
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

/** Presentation uses the precision shared by saved ghosts, splits and room times.
 * The live clock continues to truncate to hundredths. */
export function formatFinishTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const minutes = String(Math.floor(ms / 60000)).padStart(2, '0');
  const seconds = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  return `${minutes}:${seconds}.${String(ms % 1000).padStart(3, '0')}`;
}

export function raceDeltaMs(current: number, reference: number): number {
  return Math.round(current * 1000) - Math.round(reference * 1000);
}

export function formatDelta(deltaSec: number): string {
  const ms = Math.round(deltaSec * 1000);
  if (ms === 0) return '0.00s';
  const digits = Math.abs(ms) < 10 ? 3 : 2;
  return `${ms < 0 ? '-' : '+'}${(Math.abs(ms) / 1000).toFixed(digits)}s`;
}

export function createEmptyRecord(courseId: string): CourseRecord {
  return {
    courseId,
    bestTimeSec: null,
    bestSplits: {},
    bestMedal: 'none',
    bestStars: 0,
    bestRank: null,
    perfectRun: false,
    attempts: 0,
    completions: 0,
    ghostFrames: [],
  };
}

export class RaceStorage {
  private cache: Record<string, CourseRecord> = {};

  constructor() {
    this.loadAll();
  }

  private loadAll(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, CourseRecord>;
        if (parsed && typeof parsed === 'object') {
          this.cache = parsed;
        }
      }
    } catch {
      this.cache = {};
    }
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cache));
    } catch {
      // If quota exceeded, strip oldest ghost from other courses and retry cleanly
      try {
        const slim: Record<string, CourseRecord> = {};
        for (const [k, rec] of Object.entries(this.cache)) {
          slim[k] = { ...rec, ghostFrames: rec.ghostFrames.slice(0, 1800) };
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
      } catch {
        // Ignore storage errors in private browsing / quota full
      }
    }
  }

  getRecord(courseId: string): CourseRecord {
    const existing = this.cache[courseId];
    if (!existing) return createEmptyRecord(courseId);
    return {
      ...createEmptyRecord(courseId),
      ...existing,
      bestSplits: { ...existing.bestSplits },
      ghostFrames: existing.ghostFrames ? [...existing.ghostFrames] : [],
    };
  }

  incrementAttempt(courseId: string): void {
    const rec = this.getRecord(courseId);
    rec.attempts++;
    this.cache[courseId] = rec;
    this.persist();
  }

  saveCompletion(
    courseId: string,
    finishTimeSec: number,
    splits: Record<number, number>,
    medals: CourseMedals,
    ghostFrames: GhostFrame[],
    starsCollected = 0,
    totalStars = 0,
    falls = 0
  ): {
    record: CourseRecord;
    medalEarned: MedalTier;
    rankEarned: MasteryRank;
    isNewPb: boolean;
    prevBestSec: number | null;
    prevSplits: Record<number, number>;
  } {
    const prev = this.getRecord(courseId);
    const prevBestSec = prev.bestTimeSec;
    const prevSplits = { ...prev.bestSplits };
    const medalEarned = evaluateMedal(finishTimeSec, medals);
    const rankEarned = evaluateMasteryRank(medalEarned, starsCollected, totalStars, falls);
    const isNewPb = prevBestSec === null || finishTimeSec < prevBestSec;

    prev.completions++;
    if (medalRank(medalEarned) > medalRank(prev.bestMedal)) {
      prev.bestMedal = medalEarned;
    }
    if (starsCollected > prev.bestStars) {
      prev.bestStars = starsCollected;
    }
    if (rankOrder(rankEarned) > rankOrder(prev.bestRank)) {
      prev.bestRank = rankEarned;
    }
    if (falls === 0) {
      prev.perfectRun = true;
    }

    if (isNewPb) {
      prev.bestTimeSec = Math.round(finishTimeSec * 1000) / 1000;
      prev.bestSplits = { ...splits };
      prev.ghostFrames = ghostFrames;
    }

    this.cache[courseId] = prev;
    this.persist();

    return {
      record: this.getRecord(courseId),
      medalEarned,
      rankEarned,
      isNewPb,
      prevBestSec,
      prevSplits,
    };
  }
}
