/**
 * Headless Server-Authoritative Combat & Lag Compensation Core (Battle Mode Foundation):
 * - Zero DOM dependencies (runs directly on Node.js alongside RoomManager)
 * - Compatible with `PixelTerrain` structurally via `CombatTerrainLike`
 * - Valve Source / Overwatch style server-side position rewind (Lag Compensation) capped at 220ms
 * - Favor-the-Defender shield/invulnerability check
 * - Deterministic terrain-occluded explosive damage & knockback resolver
 */

export interface CombatVec2 {
  x: number;
  y: number;
}

export interface CombatRaycastHit {
  hit: boolean;
  x: number;
  y: number;
  t: number;
}

export interface CombatTerrainLike {
  raycast(x0: number, y0: number, x1: number, y1: number): CombatRaycastHit;
}

export interface PoseHistorySample {
  serverTimeMs: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  invulnerable?: boolean;
}

export interface HitscanValidationInput {
  shooterId: string;
  origin: CombatVec2;
  /** Normalized or non-zero aim direction vector */
  dir: CombatVec2;
  maxRange: number;
  /** Server-clock timestamp of the interpolated world view the shooter aimed at */
  clientViewTimeMs: number;
  serverNowMs: number;
  terrain?: CombatTerrainLike | null;
  /** Anti-cheat cap on maximum rewind window (default 220ms) */
  maxRewindMs?: number;
  /** Optional extra hitbox forgiveness in px (default 2px) */
  hitboxPaddingPx?: number;
}

export interface HitscanValidationResult {
  hit: boolean;
  victimId?: string;
  blockedByDefense?: boolean;
  hitPos: CombatVec2;
  distance: number;
  rewindMs: number;
}

export interface BlastTargetInput {
  playerId: string;
  x: number;
  y: number;
  invulnerable?: boolean;
}

export interface BlastHitOutcome {
  playerId: string;
  damage: number;
  dvx: number;
  dvy: number;
  distance: number;
  occluded: boolean;
}

export interface CombatantStats {
  playerId: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  kills: number;
  deaths: number;
  invulnerableUntilMs: number;
  respawnAtMs: number | null;
}

const HISTORY_RETENTION_MS = 550;
const DEFAULT_MAX_REWIND_MS = 220;
const MAX_SAMPLES_PER_PLAYER = 64;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Ray-circle closest intersection distance along unit ray `(ox, oy) + t * (dx, dy)` for `t in [0, maxDist]`.
 * Returns `null` if no intersection.
 */
function intersectRayCircle(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  radius: number,
  maxDist: number
): number | null {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;

  // Origin already inside circle
  if (c <= 0) return 0;

  const disc = b * b - 4 * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) * 0.5;
  if (t >= 0 && t <= maxDist) return t;
  return null;
}

/**
 * Maintains per-player authoritative pose history (last ~550ms) and performs
 * anti-cheat bounded server-side rewind for hitscan / fast-projectile combat.
 */
export class LagCompensator {
  private history = new Map<string, PoseHistorySample[]>();

  recordPose(
    playerId: string,
    serverTimeMs: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius = 10,
    invulnerable = false
  ): void {
    let list = this.history.get(playerId);
    if (!list) {
      list = [];
      this.history.set(playerId, list);
    }

    const last = list.length > 0 ? list[list.length - 1] : null;
    if (last && serverTimeMs < last.serverTimeMs) {
      return;
    }
    const sample: PoseHistorySample = {
      serverTimeMs,
      x,
      y,
      vx,
      vy,
      radius,
      invulnerable,
    };
    if (last && serverTimeMs === last.serverTimeMs) {
      list[list.length - 1] = sample;
    } else {
      list.push(sample);
    }

    const cutoff = serverTimeMs - HISTORY_RETENTION_MS;
    while (list.length > 2 && list[0].serverTimeMs < cutoff) {
      list.shift();
    }
    if (list.length > MAX_SAMPLES_PER_PLAYER) {
      list.splice(0, list.length - MAX_SAMPLES_PER_PLAYER);
    }
  }

  removePlayer(playerId: string): void {
    this.history.delete(playerId);
  }

  clear(): void {
    this.history.clear();
  }

  /**
   * Samples a player's interpolated historical pose at `targetServerTimeMs`.
   */
  samplePoseAt(playerId: string, targetServerTimeMs: number): PoseHistorySample | null {
    const list = this.history.get(playerId);
    if (!list || list.length === 0) return null;

    if (targetServerTimeMs <= list[0].serverTimeMs) {
      return { ...list[0] };
    }
    const last = list[list.length - 1];
    if (targetServerTimeMs >= last.serverTimeMs) {
      return { ...last };
    }

    // Binary search for bracketing pair [s0, s1]
    let lo = 0;
    let hi = list.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].serverTimeMs <= targetServerTimeMs) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const s0 = list[lo];
    const s1 = list[hi];
    const span = s1.serverTimeMs - s0.serverTimeMs;
    const u = span > 0.001 ? clamp((targetServerTimeMs - s0.serverTimeMs) / span, 0, 1) : 1;

    // Avoid smearing hitboxes across a respawn teleport
    if (Math.hypot(s1.x - s0.x, s1.y - s0.y) > 220) {
      return u < 0.5 ? { ...s0 } : { ...s1 };
    }

    return {
      serverTimeMs: targetServerTimeMs,
      x: s0.x + (s1.x - s0.x) * u,
      y: s0.y + (s1.y - s0.y) * u,
      vx: s0.vx + (s1.vx - s0.vx) * u,
      vy: s0.vy + (s1.vy - s0.vy) * u,
      radius: s0.radius,
      // Favor-the-Defender: if defender activated shield/invuln at either endpoint, respect it
      invulnerable: Boolean(s0.invulnerable || s1.invulnerable),
    };
  }

  /**
   * Validates a fast shot / hitscan weapon by rewinding candidate victims to `clientViewTimeMs`
   * (clamped to `maxRewindMs`), while enforcing line-of-sight against authoritative terrain.
   */
  validateHitscanShot(input: HitscanValidationInput): HitscanValidationResult {
    const dirLen = Math.hypot(input.dir.x, input.dir.y);
    const maxRange = Math.max(1, input.maxRange);
    if (dirLen < 1e-6) {
      return {
        hit: false,
        hitPos: { x: input.origin.x, y: input.origin.y },
        distance: 0,
        rewindMs: 0,
      };
    }

    const dx = input.dir.x / dirLen;
    const dy = input.dir.y / dirLen;
    const maxRewind = Math.max(0, input.maxRewindMs ?? DEFAULT_MAX_REWIND_MS);
    const clampedViewMs = clamp(
      input.clientViewTimeMs,
      input.serverNowMs - maxRewind,
      input.serverNowMs
    );
    const rewindMs = Math.max(0, Math.round(input.serverNowMs - clampedViewMs));

    let effectiveRange = maxRange;
    let endX = input.origin.x + dx * maxRange;
    let endY = input.origin.y + dy * maxRange;

    if (input.terrain) {
      const wall = input.terrain.raycast(input.origin.x, input.origin.y, endX, endY);
      if (wall.hit) {
        effectiveRange = Math.hypot(wall.x - input.origin.x, wall.y - input.origin.y);
        endX = wall.x;
        endY = wall.y;
      }
    }

    const pad = Math.max(0, input.hitboxPaddingPx ?? 2);
    let bestDist = effectiveRange;
    let bestVictimId: string | undefined;
    let bestBlocked = false;

    for (const pid of this.history.keys()) {
      if (pid === input.shooterId) continue;
      const rewound = this.samplePoseAt(pid, clampedViewMs);
      if (!rewound) continue;

      const hitDist = intersectRayCircle(
        input.origin.x,
        input.origin.y,
        dx,
        dy,
        rewound.x,
        rewound.y,
        rewound.radius + pad,
        bestDist
      );
      if (hitDist !== null && hitDist <= bestDist) {
        // Favor-the-Defender: also check current live invulnerability state
        const live = this.samplePoseAt(pid, input.serverNowMs);
        const defended = Boolean(rewound.invulnerable || live?.invulnerable);
        bestDist = hitDist;
        bestVictimId = pid;
        bestBlocked = defended;
      }
    }

    if (bestVictimId) {
      return {
        hit: !bestBlocked,
        victimId: bestVictimId,
        blockedByDefense: bestBlocked,
        hitPos: {
          x: Math.round((input.origin.x + dx * bestDist) * 10) / 10,
          y: Math.round((input.origin.y + dy * bestDist) * 10) / 10,
        },
        distance: Math.round(bestDist * 10) / 10,
        rewindMs,
      };
    }

    return {
      hit: false,
      hitPos: { x: Math.round(endX * 10) / 10, y: Math.round(endY * 10) / 10 },
      distance: Math.round(effectiveRange * 10) / 10,
      rewindMs,
    };
  }
}

/**
 * Deterministic authoritative blast damage + knockback resolver with terrain-cover mitigation.
 */
export function resolveAuthoritativeBlast(opts: {
  center: CombatVec2;
  radius: number;
  maxDamage: number;
  maxKnockback: number;
  targets: BlastTargetInput[];
  terrain?: CombatTerrainLike | null;
  reachMultiplier?: number;
  coverMitigation?: number;
}): BlastHitOutcome[] {
  const blastReach = Math.max(1, opts.radius * (opts.reachMultiplier ?? 2.4));
  const coverScale = clamp(opts.coverMitigation ?? 0.35, 0, 1);
  const outcomes: BlastHitOutcome[] = [];

  for (const target of opts.targets) {
    if (target.invulnerable) continue;
    const dx = target.x - opts.center.x;
    const dy = target.y - opts.center.y;
    const d = Math.hypot(dx, dy);
    if (d >= blastReach) continue;

    let occluded = false;
    if (opts.terrain && d > 8) {
      const los = opts.terrain.raycast(opts.center.x, opts.center.y, target.x, target.y);
      if (los.hit && los.t < 0.92) {
        occluded = true;
      }
    }

    const falloff = 1 - d / blastReach;
    const mult = occluded ? coverScale : 1;
    const damage = Math.round(opts.maxDamage * falloff * mult);
    const knock = opts.maxKnockback * falloff * mult;

    const nx = d > 1 ? dx / d : 0;
    const ny = d > 1 ? dy / d : -1;

    outcomes.push({
      playerId: target.playerId,
      damage,
      dvx: Math.round(nx * knock),
      dvy: Math.round(ny * knock - 75 * falloff * mult),
      distance: Math.round(d * 10) / 10,
      occluded,
    });
  }

  return outcomes;
}

/**
 * Authoritative Battle Mode HP / Shield / Kill / Respawn state coordinator.
 */
export class BattleAuthorityState {
  private combatants = new Map<string, CombatantStats>();
  readonly defaultMaxHp: number;
  readonly respawnDelayMs: number;
  readonly spawnShieldMs: number;

  constructor(opts?: { maxHp?: number; respawnDelayMs?: number; spawnShieldMs?: number }) {
    this.defaultMaxHp = opts?.maxHp ?? 100;
    this.respawnDelayMs = opts?.respawnDelayMs ?? 2500;
    this.spawnShieldMs = opts?.spawnShieldMs ?? 1200;
  }

  registerPlayer(playerId: string, nowMs: number): CombatantStats {
    const existing = this.combatants.get(playerId);
    if (existing) return existing;
    const stats: CombatantStats = {
      playerId,
      hp: this.defaultMaxHp,
      maxHp: this.defaultMaxHp,
      alive: true,
      kills: 0,
      deaths: 0,
      invulnerableUntilMs: nowMs + this.spawnShieldMs,
      respawnAtMs: null,
    };
    this.combatants.set(playerId, stats);
    return stats;
  }

  removePlayer(playerId: string): void {
    this.combatants.delete(playerId);
  }

  isInvulnerable(playerId: string, nowMs: number): boolean {
    const c = this.combatants.get(playerId);
    return Boolean(c && c.alive && nowMs < c.invulnerableUntilMs);
  }

  applyDamage(
    victimId: string,
    attackerId: string | null,
    amount: number,
    nowMs: number
  ): { appliedDamage: number; killed: boolean; remainingHp: number } {
    const victim = this.combatants.get(victimId);
    if (!victim || !victim.alive || amount <= 0) {
      return { appliedDamage: 0, killed: false, remainingHp: victim?.hp ?? 0 };
    }
    if (nowMs < victim.invulnerableUntilMs) {
      return { appliedDamage: 0, killed: false, remainingHp: victim.hp };
    }

    const dmg = Math.min(victim.hp, Math.round(amount));
    victim.hp -= dmg;
    if (victim.hp <= 0) {
      victim.hp = 0;
      victim.alive = false;
      victim.deaths++;
      victim.respawnAtMs = nowMs + this.respawnDelayMs;
      if (attackerId && attackerId !== victimId) {
        const attacker = this.combatants.get(attackerId);
        if (attacker) attacker.kills++;
      }
      return { appliedDamage: dmg, killed: true, remainingHp: 0 };
    }

    return { appliedDamage: dmg, killed: false, remainingHp: victim.hp };
  }

  tickRespawns(nowMs: number): string[] {
    const respawned: string[] = [];
    for (const c of this.combatants.values()) {
      if (!c.alive && c.respawnAtMs !== null && nowMs >= c.respawnAtMs) {
        c.alive = true;
        c.hp = c.maxHp;
        c.respawnAtMs = null;
        c.invulnerableUntilMs = nowMs + this.spawnShieldMs;
        respawned.push(c.playerId);
      }
    }
    return respawned;
  }

  getStats(playerId: string): CombatantStats | undefined {
    return this.combatants.get(playerId);
  }

  getAllStats(): CombatantStats[] {
    return [...this.combatants.values()].map((c) => ({ ...c }));
  }
}
