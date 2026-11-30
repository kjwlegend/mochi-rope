import { GhostFrame } from './GhostSystem';
import { MasteryRank, MedalTier } from './RaceStorage';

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

export interface CourseBoardResponse {
  courseId: string;
  entries: LeaderboardEntry[];
  myRank: number | null;
  myEntry: LeaderboardEntry | null;
  totalPlayers: number;
}

export interface SubmitRunPayload {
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
  ghostFrames: GhostFrame[];
}

export interface SubmitRunResponse {
  accepted: boolean;
  isNewBest: boolean;
  rank: number;
  totalPlayers: number;
  entry: LeaderboardEntry;
}

export interface RivalGhostChallenge {
  entry: LeaderboardEntry;
  rankNumber: number;
  frames: GhostFrame[];
}

const REQUEST_TIMEOUT_MS = 4500;

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) msg = err.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Lightweight client for the built-in Node.js Leaderboard & Ghost Replay API.
 * Fails gracefully into offline mode so single-player speedrunning is never disrupted.
 */
export class LeaderboardClient {
  online = true;

  async checkHealth(): Promise<boolean> {
    try {
      const data = await fetchJson<{ ok?: boolean }>('/api/health');
      this.online = Boolean(data.ok);
      return this.online;
    } catch {
      this.online = false;
      return false;
    }
  }

  async getBoard(courseId: string, playerId?: string, limit = 50): Promise<CourseBoardResponse | null> {
    try {
      const qs = new URLSearchParams({ limit: String(limit) });
      if (playerId) qs.set('playerId', playerId);
      const data = await fetchJson<CourseBoardResponse>(
        `/api/leaderboard/${encodeURIComponent(courseId)}?${qs.toString()}`
      );
      this.online = true;
      return data;
    } catch {
      this.online = false;
      return null;
    }
  }

  async fetchGhost(
    courseId: string,
    entryId: string
  ): Promise<{ entry: LeaderboardEntry; frames: GhostFrame[] } | null> {
    try {
      const data = await fetchJson<{ entry: LeaderboardEntry; frames: GhostFrame[] }>(
        `/api/leaderboard/${encodeURIComponent(courseId)}/ghost/${encodeURIComponent(entryId)}`
      );
      this.online = true;
      return data;
    } catch {
      return null;
    }
  }

  async submitRun(courseId: string, payload: SubmitRunPayload): Promise<SubmitRunResponse | null> {
    try {
      const data = await fetchJson<SubmitRunResponse>(
        `/api/leaderboard/${encodeURIComponent(courseId)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      this.online = true;
      return data;
    } catch {
      this.online = false;
      return null;
    }
  }

  async syncProfile(playerId: string, nickname: string, colorHex: string): Promise<boolean> {
    try {
      await fetchJson<{ ok: boolean }>('/api/profile/sync', {
        method: 'POST',
        body: JSON.stringify({ playerId, nickname, colorHex }),
      });
      this.online = true;
      return true;
    } catch {
      return false;
    }
  }
}
