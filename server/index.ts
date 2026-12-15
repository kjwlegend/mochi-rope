import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { LeaderboardStore } from './leaderboardStore.ts';
import type { SubmitRunInput } from './leaderboardStore.ts';
import { SlidingWindowRateLimiter, extractClientIp } from './rateLimiter.ts';
import { RoomManager } from './roomManager.ts';
import { attachWsServer } from './wsServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const MAX_BODY_BYTES = 1_250_000; // ~1.25MB cap (plenty for 30Hz ghost replay)

export const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.webmanifest',
  '.svg',
  '.txt',
]);

export interface MochiServerOptions {
  dataDir?: string;
  distDir?: string;
  trustProxy?: boolean;
  submitRateLimit?: { max: number; windowMs: number };
  profileRateLimit?: { max: number; windowMs: number };
  readRateLimit?: { max: number; windowMs: number };
}

export interface MochiServerInstance {
  server: http.Server;
  store: LeaderboardStore;
  roomManager: RoomManager;
  closeAll: () => void;
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown,
  extraHeaders?: Record<string, string>
): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve((text ? JSON.parse(text) : {}) as T);
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });

    req.on('error', reject);
  });
}

function computeStaticCacheControl(reqPath: string, ext: string): string {
  if (reqPath.startsWith('/assets/')) {
    return 'public, max-age=31536000, immutable';
  }
  if (ext === '.html' || ext === '.webmanifest') {
    return 'no-cache';
  }
  if (ext === '.svg' || ext === '.png' || ext === '.ico' || ext === '.webp' || ext === '.woff2') {
    return 'public, max-age=86400';
  }
  return 'public, max-age=3600';
}

function tryServeStatic(
  req: http.IncomingMessage,
  reqPath: string,
  distDir: string,
  res: http.ServerResponse
): boolean {
  if (!fs.existsSync(distDir)) return false;
  const clean = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(distDir, `.${clean}`);
  if (!resolved.startsWith(distDir + path.sep)) return false;
  const stat = fs.statSync(resolved, { throwIfNoEntry: false });
  if (!stat?.isFile()) return false;

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = computeStaticCacheControl(clean, ext);
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const canCompress = COMPRESSIBLE_EXTS.has(ext);

  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  };

  if (canCompress) headers['Vary'] = 'Accept-Encoding';
  const encoding = canCompress && ['br', 'gzip'].find((value) => acceptEncoding.includes(value));
  if (encoding) headers['Content-Encoding'] = encoding;
  else headers['Content-Length'] = String(stat.size);

  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  // When a player switches maps mid-download, stop reading the previous score.
  const file = fs.createReadStream(resolved);
  file.on('error', () => res.destroy());
  res.on('close', () => file.destroy());
  if (encoding === 'br') file.pipe(zlib.createBrotliCompress()).pipe(res);
  else if (encoding === 'gzip') file.pipe(zlib.createGzip()).pipe(res);
  else file.pipe(res);
  return true;
}

export function createMochiServer(options: MochiServerOptions = {}): MochiServerInstance {
  const dataDir = options.dataDir
    ? path.resolve(options.dataDir)
    : process.env.DATA_DIR
      ? path.resolve(process.env.DATA_DIR)
      : path.join(__dirname, 'data');
  const distDir = options.distDir ? path.resolve(options.distDir) : path.join(ROOT_DIR, 'dist');
  const trustProxy =
    options.trustProxy ??
    (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true');

  const store = new LeaderboardStore(dataDir);
  const roomManager = new RoomManager();

  const submitLimiter = new SlidingWindowRateLimiter(
    options.submitRateLimit?.max ?? 15,
    options.submitRateLimit?.windowMs ?? 60_000
  );
  const profileLimiter = new SlidingWindowRateLimiter(
    options.profileRateLimit?.max ?? 20,
    options.profileRateLimit?.windowMs ?? 60_000
  );
  const readLimiter = new SlidingWindowRateLimiter(
    options.readRateLimit?.max ?? 120,
    options.readRateLimit?.windowMs ?? 60_000
  );

  let wsHandle: { closeAll: () => void; activeCount: () => number } | null = null;

  const enforceRateLimit = (
    limiter: SlidingWindowRateLimiter,
    ip: string,
    res: http.ServerResponse
  ): boolean => {
    const verdict = limiter.check(ip);
    if (!verdict.allowed) {
      sendJson(
        res,
        429,
        { error: 'Too many requests, please slow down', retryAfterSec: verdict.retryAfterSec },
        { 'Retry-After': String(verdict.retryAfterSec) }
      );
      return false;
    }
    return true;
  };

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = url.pathname;
    const clientIp = extractClientIp(req, trustProxy);

    try {
      // 1. Health check (always exempt from rate limits for cloud load balancers)
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          mode: 'online',
          version: 3,
          realtimeRooms: true,
          wsConnections: wsHandle?.activeCount() ?? 0,
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/rooms') {
        if (!enforceRateLimit(readLimiter, clientIp, res)) return;
        sendJson(res, 200, { rooms: roomManager.listPublicRooms() });
        return;
      }

      // 2. Profile nickname/color sync across existing leaderboard entries
      if (req.method === 'POST' && pathname === '/api/profile/sync') {
        if (!enforceRateLimit(profileLimiter, clientIp, res)) return;
        const body = await readJsonBody<{
          playerId?: string;
          nickname?: string;
          colorHex?: string;
        }>(req);
        if (!body.playerId || !body.nickname) {
          sendJson(res, 400, { error: 'playerId and nickname required' });
          return;
        }
        const updated = store.syncProfile(body.playerId, body.nickname, body.colorHex);
        sendJson(res, 200, { ok: true, updated });
        return;
      }

      // 3. GET /api/leaderboard/:courseId/ghost/:entryId
      const ghostMatch = pathname.match(/^\/api\/leaderboard\/([^/]+)\/ghost\/([^/]+)$/);
      if (req.method === 'GET' && ghostMatch) {
        if (!enforceRateLimit(readLimiter, clientIp, res)) return;
        const courseId = decodeURIComponent(ghostMatch[1]);
        const entryId = decodeURIComponent(ghostMatch[2]);
        const data = store.getGhost(courseId, entryId);
        if (!data) {
          sendJson(res, 404, { error: 'Ghost replay not found' });
          return;
        }
        sendJson(res, 200, data);
        return;
      }

      // 4. POST /api/leaderboard/:courseId/submit
      const submitMatch = pathname.match(/^\/api\/leaderboard\/([^/]+)\/submit$/);
      if (req.method === 'POST' && submitMatch) {
        if (!enforceRateLimit(submitLimiter, clientIp, res)) return;
        const courseId = decodeURIComponent(submitMatch[1]);
        const body = await readJsonBody<Omit<SubmitRunInput, 'courseId'>>(req);
        const result = store.submitRun({ ...body, courseId });
        sendJson(res, 200, result);
        return;
      }

      // 5. GET /api/leaderboard/:courseId
      const boardMatch = pathname.match(/^\/api\/leaderboard\/([^/]+)$/);
      if (req.method === 'GET' && boardMatch) {
        if (!enforceRateLimit(readLimiter, clientIp, res)) return;
        const courseId = decodeURIComponent(boardMatch[1]);
        const limit = Number(url.searchParams.get('limit') || 50);
        const playerId = url.searchParams.get('playerId') || undefined;
        const result = store.getBoard(courseId, limit, playerId);
        sendJson(res, 200, result);
        return;
      }

      // Production static SPA + compressed assets (when running `npm run start`)
      if ((req.method === 'GET' || req.method === 'HEAD') && tryServeStatic(req, pathname, distDir, res)) {
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      const status =
        message === 'Payload too large'
          ? 413
          : message === 'Implausible race time'
            ? 422
            : 400;
      sendJson(res, status, { error: message });
    }
  });

  // Attach zero-dependency WebSocket server for Real-Time Multiplayer Rooms + Binary Snapshots + WebRTC Signaling!
  wsHandle = attachWsServer(server, '/ws', {
    onConnect: () => {
      // Ready for create_room / join_room / list_rooms messages
    },
    onMessage: (conn, text) => {
      roomManager.handleMessage(conn, text);
    },
    onBinary: (conn, data) => {
      roomManager.handleBinaryMessage(conn, data);
    },
    onClose: (conn) => {
      roomManager.handleDisconnect(conn);
    },
  });

  return {
    server,
    store,
    roomManager,
    closeAll() {
      roomManager.dispose();
      wsHandle?.closeAll();
    },
  };
}

const isMainEntry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === __filename;

if (isMainEntry) {
  const PORT = Number(process.env.PORT || 3456);
  const HOST = process.env.HOST || '127.0.0.1';
  const instance = createMochiServer();

  instance.server.listen(PORT, HOST, () => {
    console.log(
      `[mochi-rope-server] Leaderboard + Realtime Rooms (WS /ws) listening on http://${HOST}:${PORT}`
    );
  });

  const shutdown = () => {
    instance.closeAll();
    instance.server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
