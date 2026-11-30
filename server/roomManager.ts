import crypto from 'node:crypto';
import { sanitizeColorHex, sanitizeNickname } from './leaderboardStore.ts';
import type { WsConnection } from './wsServer.ts';

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finished';

export interface RoomCraterEvent {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  radius: number;
}

export interface RoomPlayerSnapshot {
  playerId: string;
  nickname: string;
  colorHex: string;
  ready: boolean;
  isHost: boolean;
  checkpointId: number;
  progress: number; // 0..1 progress along track
  finished: boolean;
  finishTimeSec: number | null;
  place: number | null;
  stars: number;
  falls: number;
}

export interface RoomSnapshot {
  code: string;
  courseId: string;
  allowGrenades: boolean;
  phase: RoomPhase;
  hostPlayerId: string;
  maxPlayers: number;
  countdownStartAtMs: number | null;
  raceStartAtMs: number | null;
  players: RoomPlayerSnapshot[];
  craters: RoomCraterEvent[];
}

export interface PublicRoomSummary {
  code: string;
  courseId: string;
  allowGrenades: boolean;
  phase: RoomPhase;
  playerCount: number;
  maxPlayers: number;
  hostNickname: string;
}

interface InternalPlayer {
  conn: WsConnection;
  playerId: string;
  nickname: string;
  colorHex: string;
  ready: boolean;
  checkpointId: number;
  progress: number;
  finished: boolean;
  finishTimeSec: number | null;
  place: number | null;
  stars: number;
  falls: number;
}

interface InternalRoom {
  code: string;
  courseId: string;
  allowGrenades: boolean;
  phase: RoomPhase;
  hostPlayerId: string;
  maxPlayers: number;
  countdownStartAtMs: number | null;
  raceStartAtMs: number | null;
  players: Map<string, InternalPlayer>; // keyed by conn.id
  craters: RoomCraterEvent[];
  countdownTimer: ReturnType<typeof setTimeout> | null;
  finishTimeoutTimer: ReturnType<typeof setTimeout> | null;
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_PLAYERS_PER_ROOM = 8;
const MAX_CRATERS_PER_RACE = 180;
const COUNTDOWN_MS = 3200;
const SAFE_COURSE_RE = /^[a-zA-Z0-9_-]{1,48}$/;

// 8 high-contrast Ninja Headband colors so every Mochi in a room (up to 8 players) is instantly distinct!
const ROOM_HEADBAND_PALETTE = [
  '#E11D48', // Crimson
  '#06B6D4', // Cyan
  '#F59E0B', // Amber Gold
  '#8B5CF6', // Violet
  '#10B981', // Emerald
  '#EC4899', // Sakura Pink
  '#3B82F6', // Sky Blue
  '#F97316', // Sunset Orange
];

function pickDistinctRoomColor(
  room: InternalRoom,
  preferredHex: string,
  exceptConnId?: string
): string {
  const used = new Set<string>();
  for (const [cid, p] of room.players.entries()) {
    if (exceptConnId && cid === exceptConnId) continue;
    used.add(p.colorHex.toUpperCase());
  }
  const pref = preferredHex.toUpperCase();
  if (!used.has(pref)) return pref;
  for (const hex of ROOM_HEADBAND_PALETTE) {
    if (!used.has(hex)) return hex;
  }
  return ROOM_HEADBAND_PALETTE[room.players.size % ROOM_HEADBAND_PALETTE.length];
}

function makeRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
}

/**
 * Authoritative Real-Time Multiplayer Room Coordinator:
 * - Room codes, public room list, Host controls (course + shared-grenade toggle)
 * - Synchronized 3-2-1-GO countdown across all connected clients
 * - Low-latency 25Hz player state relay (positions, velocity, rolling, braided rope anchors)
 * - Shared Grenade throws & Shared Terrain Crater broadcast (classic chaotic Worms fun!)
 * - Authoritative finish placement & live standings
 */
export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private connToRoomCode = new Map<string, string>();
  private connToPlayerId = new Map<string, string>();

  listPublicRooms(): PublicRoomSummary[] {
    const out: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      let hostName = '房主';
      for (const p of room.players.values()) {
        if (p.playerId === room.hostPlayerId) {
          hostName = p.nickname;
          break;
        }
      }
      out.push({
        code: room.code,
        courseId: room.courseId,
        allowGrenades: room.allowGrenades,
        phase: room.phase,
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
        hostNickname: hostName,
      });
    }
    return out;
  }

  private toSnapshot(room: InternalRoom): RoomSnapshot {
    const players: RoomPlayerSnapshot[] = [];
    for (const p of room.players.values()) {
      players.push({
        playerId: p.playerId,
        nickname: p.nickname,
        colorHex: p.colorHex,
        ready: p.ready,
        isHost: p.playerId === room.hostPlayerId,
        checkpointId: p.checkpointId,
        progress: p.progress,
        finished: p.finished,
        finishTimeSec: p.finishTimeSec,
        place: p.place,
        stars: p.stars,
        falls: p.falls,
      });
    }
    return {
      code: room.code,
      courseId: room.courseId,
      allowGrenades: room.allowGrenades,
      phase: room.phase,
      hostPlayerId: room.hostPlayerId,
      maxPlayers: room.maxPlayers,
      countdownStartAtMs: room.countdownStartAtMs,
      raceStartAtMs: room.raceStartAtMs,
      players,
      craters: room.craters,
    };
  }

  private broadcast(room: InternalRoom, payload: unknown, exceptConnId?: string): void {
    for (const p of room.players.values()) {
      if (exceptConnId && p.conn.id === exceptConnId) continue;
      p.conn.sendJson(payload);
    }
  }

  private broadcastRoomState(room: InternalRoom): void {
    this.broadcast(room, {
      type: 'room_state',
      serverNowMs: Date.now(),
      room: this.toSnapshot(room),
    });
  }

  private clearTimers(room: InternalRoom): void {
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.countdownTimer = null;
    }
    if (room.finishTimeoutTimer) {
      clearTimeout(room.finishTimeoutTimer);
      room.finishTimeoutTimer = null;
    }
  }

  handleDisconnect(conn: WsConnection): void {
    this.leaveCurrentRoom(conn);
  }

  private leaveCurrentRoom(conn: WsConnection): void {
    const code = this.connToRoomCode.get(conn.id);
    this.connToRoomCode.delete(conn.id);
    this.connToPlayerId.delete(conn.id);
    if (!code) return;

    const room = this.rooms.get(code);
    if (!room) return;
    const leaving = room.players.get(conn.id);
    room.players.delete(conn.id);

    if (room.players.size === 0) {
      this.clearTimers(room);
      this.rooms.delete(code);
      return;
    }

    // Reassign host cleanly if host left
    if (leaving && leaving.playerId === room.hostPlayerId) {
      const nextHost = room.players.values().next().value as InternalPlayer | undefined;
      if (nextHost) {
        room.hostPlayerId = nextHost.playerId;
      }
    }

    if (leaving) {
      this.broadcast(room, {
        type: 'player_left',
        playerId: leaving.playerId,
        nickname: leaving.nickname,
      });
    }

    // If everyone remaining has already finished during a race, conclude smoothly
    if (room.phase === 'racing') {
      this.checkRaceCompletion(room);
    }

    this.broadcastRoomState(room);
  }

  handleMessage(conn: WsConnection, rawText: string): void {
    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object') return;
      msg = parsed as Record<string, unknown>;
    } catch {
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';
    switch (type) {
      case 'ping':
        conn.sendJson({ type: 'pong', serverNowMs: Date.now(), clientMs: msg.clientMs });
        return;

      case 'list_rooms':
        conn.sendJson({ type: 'room_list', rooms: this.listPublicRooms() });
        return;

      case 'create_room':
        this.onCreateRoom(conn, msg);
        return;

      case 'join_room':
        this.onJoinRoom(conn, msg);
        return;

      case 'leave_room':
        this.leaveCurrentRoom(conn);
        conn.sendJson({ type: 'left_room' });
        return;

      case 'update_profile':
        this.onUpdateProfile(conn, msg);
        return;

      case 'set_ready':
        this.onSetReady(conn, msg);
        return;

      case 'update_settings':
        this.onUpdateSettings(conn, msg);
        return;

      case 'start_race':
        this.onStartRace(conn);
        return;

      case 'return_lobby':
        this.onReturnLobby(conn);
        return;

      case 'player_state':
        this.onPlayerState(conn, msg);
        return;

      case 'grenade_throw':
        this.onGrenadeThrow(conn, msg);
        return;

      case 'grenade_explode':
        this.onGrenadeExplode(conn, msg);
        return;

      case 'player_finish':
        this.onPlayerFinish(conn, msg);
        return;
    }
  }

  private getRoomForConn(conn: WsConnection): { room: InternalRoom; player: InternalPlayer } | null {
    const code = this.connToRoomCode.get(conn.id);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const player = room.players.get(conn.id);
    if (!player) return null;
    return { room, player };
  }

  private onCreateRoom(conn: WsConnection, msg: Record<string, unknown>): void {
    this.leaveCurrentRoom(conn);

    const playerId =
      typeof msg.playerId === 'string' && msg.playerId.length >= 4
        ? msg.playerId.slice(0, 48)
        : `p_${crypto.randomBytes(6).toString('hex')}`;
    const nickname = sanitizeNickname(msg.nickname);
    const colorHex = sanitizeColorHex(msg.colorHex);
    const courseId =
      typeof msg.courseId === 'string' && SAFE_COURSE_RE.test(msg.courseId)
        ? msg.courseId
        : 'track_01_valley';
    const allowGrenades = msg.allowGrenades !== false; // Default ON for chaotic shared-terrain fun!

    const code = makeRoomCode(new Set(this.rooms.keys()));
    const room: InternalRoom = {
      code,
      courseId,
      allowGrenades,
      phase: 'lobby',
      hostPlayerId: playerId,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      countdownStartAtMs: null,
      raceStartAtMs: null,
      players: new Map(),
      craters: [],
      countdownTimer: null,
      finishTimeoutTimer: null,
    };

    room.players.set(conn.id, {
      conn,
      playerId,
      nickname,
      colorHex,
      ready: true,
      checkpointId: 0,
      progress: 0,
      finished: false,
      finishTimeSec: null,
      place: null,
      stars: 0,
      falls: 0,
    });

    this.rooms.set(code, room);
    this.connToRoomCode.set(conn.id, code);
    this.connToPlayerId.set(conn.id, playerId);

    this.broadcastRoomState(room);
  }

  private onJoinRoom(conn: WsConnection, msg: Record<string, unknown>): void {
    const rawCode = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
    const room = this.rooms.get(rawCode);
    if (!room) {
      conn.sendJson({ type: 'room_error', message: `未找到房间 ${rawCode || '(空)'}` });
      return;
    }

    // If this conn is already in another room, leave that first
    if (this.connToRoomCode.get(conn.id) !== rawCode) {
      this.leaveCurrentRoom(conn);
    }

    if (room.players.size >= room.maxPlayers && !room.players.has(conn.id)) {
      conn.sendJson({ type: 'room_error', message: `房间 ${rawCode} 已满（${room.maxPlayers}/${room.maxPlayers}）` });
      return;
    }

    const rawPlayerId =
      typeof msg.playerId === 'string' && msg.playerId.length >= 4
        ? msg.playerId.slice(0, 48)
        : `p_${crypto.randomBytes(6).toString('hex')}`;
    // Prevent duplicate playerId collision if user opens 2 tabs on same browser!
    let playerId = rawPlayerId;
    for (const [cid, existing] of room.players.entries()) {
      if (cid !== conn.id && existing.playerId === playerId) {
        playerId = `${rawPlayerId}_${conn.id.slice(-4)}`;
        break;
      }
    }

    const nickname = sanitizeNickname(msg.nickname);
    const preferredColor = sanitizeColorHex(msg.colorHex);
    const colorHex = pickDistinctRoomColor(room, preferredColor, conn.id);

    room.players.set(conn.id, {
      conn,
      playerId,
      nickname,
      colorHex,
      ready: false,
      checkpointId: 0,
      progress: 0,
      finished: false,
      finishTimeSec: null,
      place: null,
      stars: 0,
      falls: 0,
    });

    this.connToRoomCode.set(conn.id, room.code);
    this.connToPlayerId.set(conn.id, playerId);

    // Notify newcomer of their assigned session playerId (important for 2-tab same-browser testing!)
    conn.sendJson({ type: 'joined_room', code: room.code, assignedPlayerId: playerId });
    this.broadcastRoomState(room);
  }

  private onUpdateProfile(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    if (typeof msg.nickname === 'string') {
      found.player.nickname = sanitizeNickname(msg.nickname);
    }
    if (typeof msg.colorHex === 'string') {
      const preferred = sanitizeColorHex(msg.colorHex);
      found.player.colorHex = pickDistinctRoomColor(found.room, preferred, conn.id);
    }
    this.broadcastRoomState(found.room);
  }

  private onSetReady(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found || found.room.phase !== 'lobby') return;
    found.player.ready = Boolean(msg.ready);
    this.broadcastRoomState(found.room);
  }

  private onUpdateSettings(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    if (found.player.playerId !== found.room.hostPlayerId) return;
    if (found.room.phase === 'countdown' || found.room.phase === 'racing') return;

    if (typeof msg.courseId === 'string' && SAFE_COURSE_RE.test(msg.courseId)) {
      found.room.courseId = msg.courseId;
    }
    if (typeof msg.allowGrenades === 'boolean') {
      found.room.allowGrenades = msg.allowGrenades;
    }
    found.room.phase = 'lobby';
    found.room.craters = [];
    this.broadcastRoomState(found.room);
  }

  private onStartRace(conn: WsConnection): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    const { room, player } = found;
    if (player.playerId !== room.hostPlayerId) return;
    if (room.phase === 'countdown') return;

    this.clearTimers(room);

    const now = Date.now();
    room.phase = 'countdown';
    room.countdownStartAtMs = now;
    room.raceStartAtMs = now + COUNTDOWN_MS;
    room.craters = [];

    for (const p of room.players.values()) {
      p.checkpointId = 0;
      p.progress = 0;
      p.finished = false;
      p.finishTimeSec = null;
      p.place = null;
      p.stars = 0;
      p.falls = 0;
    }

    this.broadcast(room, {
      type: 'race_countdown',
      serverNowMs: now,
      raceStartAtMs: room.raceStartAtMs,
      courseId: room.courseId,
      allowGrenades: room.allowGrenades,
      room: this.toSnapshot(room),
    });

    room.countdownTimer = setTimeout(() => {
      room.countdownTimer = null;
      if (!this.rooms.has(room.code) || room.phase !== 'countdown') return;
      room.phase = 'racing';
      this.broadcast(room, {
        type: 'race_go',
        serverNowMs: Date.now(),
        room: this.toSnapshot(room),
      });
    }, COUNTDOWN_MS);
  }

  private onReturnLobby(conn: WsConnection): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    if (found.player.playerId !== found.room.hostPlayerId) return;
    this.clearTimers(found.room);
    found.room.phase = 'lobby';
    found.room.countdownStartAtMs = null;
    found.room.raceStartAtMs = null;
    found.room.craters = [];
    this.broadcastRoomState(found.room);
  }

  private onPlayerState(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    const { room, player } = found;

    const x = Number(msg.x);
    const y = Number(msg.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const vx = Number.isFinite(Number(msg.vx)) ? Number(msg.vx) : 0;
    const vy = Number.isFinite(Number(msg.vy)) ? Number(msg.vy) : 0;
    const f = msg.f === -1 ? -1 : 1;
    const r = msg.r === 1 ? 1 : 0;
    const a = Number.isFinite(Number(msg.a)) ? Number(msg.a) : 0;
    const cp = Math.max(0, Math.min(32, Math.floor(Number(msg.cp) || 0)));
    const prog = Math.max(0, Math.min(1, Number(msg.prog) || 0));

    player.checkpointId = Math.max(player.checkpointId, cp);
    player.progress = prog;

    let anchors: number[] | undefined;
    if (Array.isArray(msg.p) && msg.p.length >= 2 && msg.p.length <= 24) {
      anchors = msg.p.map((n) => Math.round(Number(n) * 10) / 10);
    }

    this.broadcast(
      room,
      {
        type: 'remote_state',
        playerId: player.playerId,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        vx: Math.round(vx),
        vy: Math.round(vy),
        f,
        r,
        a: Math.round(a * 100) / 100,
        cp: player.checkpointId,
        prog: Math.round(prog * 1000) / 1000,
        p: anchors,
        ts: Date.now(),
      },
      conn.id
    );
  }

  private onGrenadeThrow(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found || !found.room.allowGrenades) return;
    const x = Number(msg.x);
    const y = Number(msg.y);
    const vx = Number(msg.vx);
    const vy = Number(msg.vy);
    const fuseSec = Math.max(0.4, Math.min(5, Number(msg.fuseSec) || 2.0));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(vx) || !Number.isFinite(vy)) {
      return;
    }

    this.broadcast(
      found.room,
      {
        type: 'remote_grenade_throw',
        ownerId: found.player.playerId,
        nickname: found.player.nickname,
        id: typeof msg.id === 'string' ? msg.id.slice(0, 32) : `g_${Date.now()}`,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        vx: Math.round(vx),
        vy: Math.round(vy),
        fuseSec,
      },
      conn.id
    );
  }

  private onGrenadeExplode(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found || !found.room.allowGrenades) return;
    const x = Number(msg.x);
    const y = Number(msg.y);
    const radius = Math.max(12, Math.min(96, Number(msg.radius) || 44));
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const crater: RoomCraterEvent = {
      id: typeof msg.id === 'string' ? msg.id.slice(0, 32) : `c_${Date.now()}`,
      ownerId: found.player.playerId,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      radius: Math.round(radius),
    };

    if (found.room.craters.length < MAX_CRATERS_PER_RACE) {
      found.room.craters.push(crater);
    }

    // Broadcast shared terrain destruction to all other players in the room!
    this.broadcast(
      found.room,
      {
        type: 'terrain_crater',
        ...crater,
        nickname: found.player.nickname,
      },
      conn.id
    );
  }

  private onPlayerFinish(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    const { room, player } = found;
    if (player.finished) return;

    const timeSec = Math.round(Math.max(0.5, Number(msg.timeSec) || 0) * 1000) / 1000;
    const stars = Math.max(0, Math.min(10, Math.floor(Number(msg.stars) || 0)));
    const falls = Math.max(0, Math.min(999, Math.floor(Number(msg.falls) || 0)));

    let finishedCount = 0;
    for (const p of room.players.values()) {
      if (p.finished) finishedCount++;
    }

    player.finished = true;
    player.finishTimeSec = timeSec;
    player.place = finishedCount + 1;
    player.progress = 1;
    player.stars = stars;
    player.falls = falls;

    this.broadcast(room, {
      type: 'player_finished',
      playerId: player.playerId,
      nickname: player.nickname,
      colorHex: player.colorHex,
      place: player.place,
      timeSec,
      stars,
      falls,
    });

    this.checkRaceCompletion(room);
    this.broadcastRoomState(room);
  }

  private checkRaceCompletion(room: InternalRoom): void {
    if (room.phase !== 'racing') return;
    let total = 0;
    let done = 0;
    for (const p of room.players.values()) {
      total++;
      if (p.finished) done++;
    }
    if (total > 0 && done >= total) {
      this.clearTimers(room);
      room.phase = 'finished';
      return;
    }
    // Start a 25s grace timer once the 1st player crosses the finish line
    if (done >= 1 && !room.finishTimeoutTimer) {
      room.finishTimeoutTimer = setTimeout(() => {
        room.finishTimeoutTimer = null;
        if (!this.rooms.has(room.code) || room.phase !== 'racing') return;
        room.phase = 'finished';
        this.broadcastRoomState(room);
      }, 25_000);
    }
  }
}
