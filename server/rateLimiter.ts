import type http from 'node:http';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Lightweight zero-dependency sliding-window rate limiter for public HTTP APIs.
 * Automatically prunes stale IP buckets to keep memory bounded under global traffic.
 */
export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, number[]>();
  private opsSincePrune = 0;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const prev = this.buckets.get(key);
    const active = prev ? prev.filter((ts) => ts > cutoff) : [];

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - nowMs);
      this.buckets.set(key, active);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    active.push(nowMs);
    this.buckets.set(key, active);

    this.opsSincePrune++;
    if (this.opsSincePrune >= 256) {
      this.opsSincePrune = 0;
      this.prune(cutoff);
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSec: 0,
    };
  }

  private prune(cutoff: number): void {
    for (const [k, list] of this.buckets.entries()) {
      const kept = list.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        this.buckets.delete(k);
      } else {
        this.buckets.set(k, kept);
      }
    }
  }
}

/**
 * Resolves the caller's IP safely, honoring Cloudflare/Nginx proxy headers when `trustProxy` is enabled.
 */
export function extractClientIp(req: http.IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) {
      return cfIp.trim();
    }
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const first = xff.split(',')[0]?.trim();
      if (first) return first;
    }
  }
  return req.socket.remoteAddress || 'unknown';
}
