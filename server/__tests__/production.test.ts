import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { createMochiServer, type MochiServerInstance } from '../index.ts';

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop()!;
    await fn();
  }
});

async function startTestServer(opts: {
  submitMax?: number;
  withFakeDist?: boolean;
} = {}): Promise<{ baseUrl: string; dataDir: string; distDir: string; instance: MochiServerInstance }> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-prod-test-'));
  const dataDir = path.join(root, 'data');
  const distDir = path.join(root, 'dist');
  if (opts.withFakeDist) {
    fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(distDir, 'music'), { recursive: true });
    fs.writeFileSync(path.join(distDir, 'music', 'neon.mp3'), Buffer.from('ID3testmusic'));
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>MOCHI</body></html>');
    fs.writeFileSync(
      path.join(distDir, 'manifest.webmanifest'),
      JSON.stringify({ name: 'MOCHI ROPE', display: 'fullscreen' })
    );
    fs.writeFileSync(
      path.join(distDir, 'assets', 'app-abc123.js'),
      'console.log("mochi rope bundle");'.repeat(40)
    );
  }

  const instance = createMochiServer({
    dataDir,
    distDir,
    trustProxy: true,
    submitRateLimit: { max: opts.submitMax ?? 15, windowMs: 60_000 },
  });

  await new Promise<void>((resolve) => instance.server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = instance.server.address() as AddressInfo;

  cleanups.push(async () => {
    instance.closeAll();
    await new Promise<void>((resolve) => instance.server.close(() => resolve()));
    fs.rmSync(root, { recursive: true, force: true });
  });

  return { baseUrl: `http://127.0.0.1:${port}`, dataDir, distDir, instance };
}

function rawGet(
  urlStr: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = http.get(urlStr, { headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () =>
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks),
        })
      );
    });
    req.on('error', reject);
  });
}

describe('Production Server Hardening (MIME, Compression, Anti-Cheat, Rate Limit)', () => {
  it('reports the exact MP3 size and type for HEAD and serves the original encoded bytes on GET', async () => {
    const { baseUrl } = await startTestServer({ withFakeDist: true });
    const url = baseUrl + '/music/neon.mp3?v=rush2';
    for (const method of ['HEAD', 'GET']) {
      const res = await fetch(url, { method, headers: { 'Accept-Encoding': 'br, gzip' } });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-length')).toBe('12');
      expect(res.headers.get('content-type')).toBe('audio/mpeg');
      expect(res.headers.get('content-encoding')).toBeNull();
      expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
      expect(await res.text()).toBe(method === 'HEAD' ? '' : 'ID3testmusic');
    }
    expect((await fetch(baseUrl + '/music/not-present.mp3', { method: 'HEAD' })).status).toBe(404);
  });

  it('serves .webmanifest MIME, immutable asset cache headers, and Brotli/Gzip compression', async () => {
    const { baseUrl } = await startTestServer({ withFakeDist: true });

    const manifestRes = await rawGet(`${baseUrl}/manifest.webmanifest`);
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers['content-type']).toContain('application/manifest+json');
    expect(manifestRes.headers['cache-control']).toBe('no-cache');
    expect(manifestRes.headers['x-content-type-options']).toBe('nosniff');

    const brAssetRes = await rawGet(`${baseUrl}/assets/app-abc123.js`, {
      'Accept-Encoding': 'br, gzip',
    });
    expect(brAssetRes.status).toBe(200);
    expect(brAssetRes.headers['content-encoding']).toBe('br');
    expect(brAssetRes.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const decompressedBr = zlib.brotliDecompressSync(brAssetRes.body).toString('utf8');
    expect(decompressedBr).toContain('mochi rope bundle');

    const gzipAssetRes = await rawGet(`${baseUrl}/assets/app-abc123.js`, {
      'Accept-Encoding': 'gzip',
    });
    expect(gzipAssetRes.status).toBe(200);
    expect(gzipAssetRes.headers['content-encoding']).toBe('gzip');
    const decompressedGz = zlib.gunzipSync(gzipAssetRes.body).toString('utf8');
    expect(decompressedGz).toContain('mochi rope bundle');
  });

  it('rejects implausible spoofed times (422) and authoritatively recomputes official medal & rank', async () => {
    const { baseUrl } = await startTestServer();

    // 1. Impossible 1.8s time on Stage 01 (floor = 4.0s) must be rejected with 422
    const spoofRes = await fetch(`${baseUrl}/api/leaderboard/track_01_valley/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'p_cheater',
        nickname: 'SpeedHack',
        timeSec: 1.8,
        medal: 'gold',
        rank: 'S',
        stars: 3,
        totalStars: 3,
        falls: 0,
      }),
    });
    expect(spoofRes.status).toBe(422);

    // 2. Legit slow 45.0s run claiming forged gold + S rank must be authoritatively downgraded to none + C
    const forgedBadgeRes = await fetch(`${baseUrl}/api/leaderboard/track_01_valley/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'p_forger',
        nickname: 'SlowForger',
        timeSec: 45.0,
        medal: 'gold',
        rank: 'S',
        stars: 3,
        totalStars: 3,
        falls: 2,
      }),
    });
    expect(forgedBadgeRes.status).toBe(200);
    const data = (await forgedBadgeRes.json()) as {
      accepted: boolean;
      entry: { medal: string; rank: string; timeSec: number };
    };
    expect(data.accepted).toBe(true);
    expect(data.entry.timeSec).toBe(45);
    expect(data.entry.medal).toBe('none');
    expect(data.entry.rank).toBe('C');
  });

  it('enforces sliding-window IP rate limits (429 + Retry-After) while keeping /api/health exempt', async () => {
    const { baseUrl } = await startTestServer({ submitMax: 2 });

    const submitBody = JSON.stringify({
      playerId: 'p_burst',
      nickname: 'BurstTest',
      timeSec: 14.5,
      medal: 'silver',
      rank: 'A',
      stars: 2,
      totalStars: 3,
      falls: 0,
    });

    const r1 = await fetch(`${baseUrl}/api/leaderboard/track_01_valley/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.42' },
      body: submitBody,
    });
    const r2 = await fetch(`${baseUrl}/api/leaderboard/track_01_valley/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.42' },
      body: submitBody,
    });
    const r3 = await fetch(`${baseUrl}/api/leaderboard/track_01_valley/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.42' },
      body: submitBody,
    });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(Number(r3.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);

    // Different client IP behind proxy is unaffected
    const otherIp = await fetch(`${baseUrl}/api/leaderboard/track_01_valley/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.9' },
      body: submitBody,
    });
    expect(otherIp.status).toBe(200);

    // Health probe remains 200
    const health = await fetch(`${baseUrl}/api/health`);
    expect(health.status).toBe(200);
  });
});
