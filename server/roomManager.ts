import crypto from 'node:crypto';
import {
  PKT_PLAYER_STATE,
  decodePlayerStateBinary,
  encodeWorldBatchBinary,
} from '../shared/netCodec.ts';
import type { BinaryPlayerState, WireRopeState } from '../shared/netCodec.ts';
import { sanitizeColorHex, sanitizeNickname } from './leaderboardStore.ts';
import { LagCompensator } from './combatAuthority.ts';
import type { WsConnection } from './wsServer.ts';

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finished';

export interface RoomCraterEvent {
  id: string;
  seq?: number;
  ownerId: string;
  x: number;
  y: number;
  radius: number;
}

export interface RoomPlayerSnapshot {
  playerId: string;
  netSlot: number;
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
  requireAllStars: boolean;
  requireAllCheckpoints: boolean;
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
  requireAllStars: boolean;
  requireAllCheckpoints: boolean;
  phase: RoomPhase;
  playerCount: number;
  maxPlayers: number;
  hostNickname: string;
}

interface InternalPlayer {
  conn: WsConnection;
  playerId: string;
  netSlot: number;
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
  binaryCapable: boolean;
  p2pPeerIds: Set<string>;
  latestState: BinaryPlayerState | null;
  stateDirty: boolean;
  lastNudgeAtMs: number;
}

interface InternalRoom {
  code: string;
  courseId: string;
  allowGrenades: boolean;
  requireAllStars: boolean;
  requireAllCheckpoints: boolean;
  phase: RoomPhase;
  hostPlayerId: string;
  maxPlayers: number;
  countdownStartAtMs: number | null;
  raceStartAtMs: number | null;
  players: Map<string, InternalPlayer>; // keyed by conn.id
  craters: RoomCraterEvent[];
  craterSeq: number;
  nextNetSlot: number;
  nextPlace: number;
  serverTick: number;
  lagCompensator: LagCompensator;
  tickTimer: ReturnType<typeof setInterval> | null;
  countdownTimer: ReturnType<typeof setTimeout> | null;
  finishTimeoutTimer: ReturnType<typeof setTimeout> | null;
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_PLAYERS_PER_ROOM = 8;
const MAX_CRATERS_PER_RACE = 180;
const COUNTDOWN_MS = 3200;
const ROOM_BROADCAST_TICK_MS = 33; // 30Hz fixed-tick batched binary snapshots
const MAX_RTC_SIGNAL_BYTES = 16_384;
const NUDGE_COOLDOWN_MS = 2000;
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
 * - Low-latency 30Hz player state relay (positions, velocity, rolling, braided rope anchors, sender clock)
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
        requireAllStars: room.requireAllStars,
        requireAllCheckpoints: room.requireAllCheckpoints,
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
        netSlot: p.netSlot,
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
      requireAllStars: room.requireAllStars,
      requireAllCheckpoints: room.requireAllCheckpoints,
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

  private stopRoomTick(room: InternalRoom): void {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
  }

  private ensureRoomTick(room: InternalRoom): void {
    if (room.tickTimer) return;
    room.tickTimer = setInterval(() => {
      this.flushRoomStateTick(room);
    }, ROOM_BROADCAST_TICK_MS);
    room.tickTimer.unref?.();
  }

  /**
   * 30Hz Fixed-Tick Batched World Snapshot Broadcast:
   * - Packs all dirty player states into ONE compact binary frame per binary-capable recipient
   * - Automatically suppresses server WS relay between peer pairs with a mutually confirmed P2P UDP link
   */
  private flushRoomStateTick(room: InternalRoom): void {
    if (room.players.size <= 1) return;

    const dirtyPlayers: InternalPlayer[] = [];
    for (const p of room.players.values()) {
      if (p.stateDirty && p.latestState) {
        dirtyPlayers.push(p);
      }
    }
    if (dirtyPlayers.length === 0) return;

    room.serverTick = (room.serverTick + 1) >>> 0;
    const nowMs = Date.now();

    for (const target of room.players.values()) {
      if (!target.conn.isOpen) continue;

      const batch: BinaryPlayerState[] = [];
      for (const src of dirtyPlayers) {
        if (src.conn.id === target.conn.id || !src.latestState) continue;
        // Skip WS relay only when BOTH peers confirm an open direct WebRTC UDP DataChannel
        if (src.p2pPeerIds.has(target.playerId) && target.p2pPeerIds.has(src.playerId)) {
          continue;
        }
        batch.push(src.latestState);
      }
      if (batch.length === 0) continue;

      if (target.binaryCapable) {
        target.conn.sendBinary(encodeWorldBatchBinary(room.serverTick, batch));
      } else {
        for (const st of batch) {
          const srcPlayer = this.findPlayerBySlot(room, st.slot);
          if (!srcPlayer) continue;
          target.conn.sendJson({
            type: 'remote_state',
            playerId: srcPlayer.playerId,
            x: st.x,
            y: st.y,
            vx: st.vx,
            vy: st.vy,
            f: st.facing,
            r: st.isRolling ? 1 : 0,
            a: st.spinAngle,
            cp: st.checkpointId,
            prog: st.progress,
            rs: st.ropeState,
            p: st.points.length >= 2 ? st.points : undefined,
            ct: st.ct,
            ts: nowMs,
          });
        }
      }
    }

    for (const src of dirtyPlayers) {
      src.stateDirty = false;
    }
  }

  private findPlayerBySlot(room: InternalRoom, slot: number): InternalPlayer | undefined {
    for (const p of room.players.values()) {
      if (p.netSlot === slot) return p;
    }
    return undefined;
  }

  private allocateNetSlot(room: InternalRoom): number {
    const used = new Set<number>();
    for (const p of room.players.values()) {
      used.add(p.netSlot);
    }
    for (let i = 0; i < 254; i++) {
      const cand = (room.nextNetSlot + i) % 254;
      if (!used.has(cand)) {
        room.nextNetSlot = (cand + 1) % 254;
        return cand;
      }
    }
    return 254;
  }

  getLagCompensator(roomCode: string): LagCompensator | null {
    return this.rooms.get(roomCode.trim().toUpperCase())?.lagCompensator ?? null;
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearTimers(room);
      this.stopRoomTick(room);
    }
    this.rooms.clear();
    this.connToRoomCode.clear();
    this.connToPlayerId.clear();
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
      this.stopRoomTick(room);
      this.rooms.delete(code);
      return;
    }

    if (leaving) {
      room.lagCompensator.removePlayer(leaving.playerId);
      for (const remaining of room.players.values()) {
        remaining.p2pPeerIds.delete(leaving.playerId);
      }
    }

    // Reassign host cleanly if host left (new host is automatically ready)
    if (leaving && leaving.playerId === room.hostPlayerId) {
      const nextHost = room.players.values().next().value as InternalPlayer | undefined;
      if (nextHost) {
        room.hostPlayerId = nextHost.playerId;
        nextHost.ready = true;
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

      case 'room_nudge':
        this.onRoomNudge(conn, msg);
        return;

      case 'player_state':
        this.onPlayerState(conn, msg);
        return;

      case 'net_caps':
        this.onNetCaps(conn, msg);
        return;

      case 'rtc_signal':
        this.onRtcSignal(conn, msg);
        return;

      case 'p2p_peers':
        this.onP2PPeers(conn, msg);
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

  handleBinaryMessage(conn: WsConnection, data: Buffer): void {
    if (data.byteLength < 2) return;
    if (data[0] !== PKT_PLAYER_STATE) return;

    const found = this.getRoomForConn(conn);
    if (!found) return;
    const { room, player } = found;

    const decoded = decodePlayerStateBinary(data);
    if (!decoded) return;

    // Enforce authoritative player slot so no client can spoof another player's state
    decoded.slot = player.netSlot;
    player.binaryCapable = true;
    player.checkpointId = Math.max(player.checkpointId, Math.min(32, decoded.checkpointId));
    player.progress = Math.max(0, Math.min(1, decoded.progress));
    decoded.checkpointId = player.checkpointId;
    decoded.progress = player.progress;
    player.latestState = decoded;
    player.stateDirty = true;
    room.lagCompensator.recordPose(
      player.playerId,
      Date.now(),
      decoded.x,
      decoded.y,
      decoded.vx,
      decoded.vy
    );
    this.ensureRoomTick(room);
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
    const requireAllStars = Boolean(msg.requireAllStars);
    const requireAllCheckpoints = Boolean(msg.requireAllCheckpoints);

    const code = makeRoomCode(new Set(this.rooms.keys()));
    const room: InternalRoom = {
      code,
      courseId,
      allowGrenades,
      requireAllStars,
      requireAllCheckpoints,
      phase: 'lobby',
      hostPlayerId: playerId,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      countdownStartAtMs: null,
      raceStartAtMs: null,
      players: new Map(),
      craters: [],
      craterSeq: 0,
      nextNetSlot: 1,
      nextPlace: 1,
      serverTick: 0,
      lagCompensator: new LagCompensator(),
      tickTimer: null,
      countdownTimer: null,
      finishTimeoutTimer: null,
    };

    room.players.set(conn.id, {
      conn,
      playerId,
      netSlot: 0,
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
      binaryCapable: Boolean(msg.binary),
      p2pPeerIds: new Set(),
      latestState: null,
      stateDirty: false,
      lastNudgeAtMs: 0,
    });

    this.rooms.set(code, room);
    this.connToRoomCode.set(conn.id, code);
    this.connToPlayerId.set(conn.id, playerId);
    this.ensureRoomTick(room);

    this.broadcastRoomState(room);
  }

  private onJoinRoom(conn: WsConnection, msg: Record<string, unknown>): void {
    const rawCode = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
    const room = this.rooms.get(rawCode);
    if (!room) {
      conn.sendJson({ type: 'room_error', code: 'room_not_found', message: `未找到房间 ${rawCode || '(空)'}` });
      return;
    }

    // A repeated tap on Join must not reset a running or finished player.
    if (room.players.has(conn.id)) {
      this.broadcastRoomState(room);
      return;
    }
    if (room.players.size >= room.maxPlayers) {
      conn.sendJson({ type: 'room_error', code: 'room_full', message: `房间 ${rawCode} 已满（${room.maxPlayers}/${room.maxPlayers}）` });
      return;
    }
    this.leaveCurrentRoom(conn);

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

    const netSlot = room.players.get(conn.id)?.netSlot ?? this.allocateNetSlot(room);
    room.players.set(conn.id, {
      conn,
      playerId,
      netSlot,
      nickname,
      colorHex,
      // A mid-race arrival enters the active heat immediately. They have no
      // access to the ready toggle until the race finishes.
      ready: room.phase === 'countdown' || room.phase === 'racing',
      checkpointId: 0,
      progress: 0,
      finished: false,
      finishTimeSec: null,
      place: null,
      stars: 0,
      falls: 0,
      binaryCapable: Boolean(msg.binary),
      p2pPeerIds: new Set(),
      latestState: null,
      stateDirty: false,
      lastNudgeAtMs: 0,
    });

    this.connToRoomCode.set(conn.id, room.code);
    this.connToPlayerId.set(conn.id, playerId);
    this.ensureRoomTick(room);

    // Notify newcomer of their assigned session playerId & compact netSlot
    conn.sendJson({
      type: 'joined_room',
      code: room.code,
      assignedPlayerId: playerId,
      netSlot,
    });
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
    if (!found || (found.room.phase !== 'lobby' && found.room.phase !== 'finished')) return;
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
    if (typeof msg.requireAllStars === 'boolean') {
      found.room.requireAllStars = msg.requireAllStars;
    }
    if (typeof msg.requireAllCheckpoints === 'boolean') {
      found.room.requireAllCheckpoints = msg.requireAllCheckpoints;
    }
    this.resetRound(found.room);
    found.room.phase = 'lobby';
    this.broadcastRoomState(found.room);
  }

  private resetRound(room: InternalRoom): void {
    this.clearTimers(room);
    room.countdownStartAtMs = null;
    room.raceStartAtMs = null;
    room.craters = [];
    room.craterSeq = 0;
    room.nextPlace = 1;
    room.lagCompensator.clear();
    for (const p of room.players.values()) {
      p.checkpointId = 0;
      p.progress = 0;
      p.finished = false;
      p.finishTimeSec = null;
      p.place = null;
      p.stars = 0;
      p.falls = 0;
      p.latestState = null;
      p.stateDirty = false;
    }
  }

  private onStartRace(conn: WsConnection): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    const { room, player } = found;
    if (player.playerId !== room.hostPlayerId) return;
    if (room.phase === 'countdown') return;

    // Enforce authoritative readiness: every non-host member must be Ready before starting!
    const unreadyNames: string[] = [];
    for (const p of room.players.values()) {
      if (p.playerId !== room.hostPlayerId && !p.ready) {
        unreadyNames.push(p.nickname);
      }
    }
    if (unreadyNames.length > 0) {
      conn.sendJson({
        type: 'room_error',
        code: 'players_not_ready',
        unreadyNames,
        message: `还有 ${unreadyNames.length} 名团子未准备（${unreadyNames.slice(0, 3).join('、')}），请先等待全员准备就绪`,
      });
      return;
    }

    this.resetRound(room);
    const now = Date.now();
    room.phase = 'countdown';
    room.countdownStartAtMs = now;
    room.raceStartAtMs = now + COUNTDOWN_MS;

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
    this.resetRound(found.room);
    found.room.phase = 'lobby';
    for (const p of found.room.players.values()) {
      p.ready = p.playerId === found.room.hostPlayerId;
    }
    this.broadcastRoomState(found.room);
  }

  private onRoomNudge(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    const { room, player } = found;
    if (room.phase !== 'lobby' && room.phase !== 'finished') return;

    const kind = msg.kind === 'ready_up' ? 'ready_up' : msg.kind === 'start_now' ? 'start_now' : null;
    if (!kind) return;

    const now = Date.now();
    if (now - player.lastNudgeAtMs < NUDGE_COOLDOWN_MS) return;

    if (kind === 'ready_up') {
      // Only Host can poke a non-host member to "快准备！"
      if (player.playerId !== room.hostPlayerId) return;
      const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
      let target: InternalPlayer | undefined;
      for (const p of room.players.values()) {
        if (p.playerId === targetId && p.playerId !== room.hostPlayerId) {
          target = p;
          break;
        }
      }
      if (!target) return;

      player.lastNudgeAtMs = now;
      this.broadcast(room, {
        type: 'room_nudge',
        kind: 'ready_up',
        fromPlayerId: player.playerId,
        fromNickname: player.nickname,
        fromColorHex: player.colorHex,
        targetPlayerId: target.playerId,
        targetNickname: target.nickname,
        sentAtMs: now,
      });
      return;
    }

    // Only non-host members can urge Host to "快发车！"
    if (player.playerId === room.hostPlayerId) return;
    let host: InternalPlayer | undefined;
    for (const p of room.players.values()) {
      if (p.playerId === room.hostPlayerId) {
        host = p;
        break;
      }
    }
    if (!host) return;

    player.lastNudgeAtMs = now;
    this.broadcast(room, {
      type: 'room_nudge',
      kind: 'start_now',
      fromPlayerId: player.playerId,
      fromNickname: player.nickname,
      fromColorHex: player.colorHex,
      targetPlayerId: host.playerId,
      targetNickname: host.nickname,
      sentAtMs: now,
    });
  }

  private onNetCaps(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    if (typeof msg.binary === 'boolean') {
      found.player.binaryCapable = msg.binary;
    }
  }

  private onP2PPeers(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    const validIds = new Set<string>();
    for (const p of found.room.players.values()) {
      if (p.playerId !== found.player.playerId) {
        validIds.add(p.playerId);
      }
    }
    const nextSet = new Set<string>();
    if (Array.isArray(msg.peerIds)) {
      for (const rawId of msg.peerIds) {
        if (typeof rawId === 'string' && validIds.has(rawId)) {
          nextSet.add(rawId);
        }
      }
    }
    found.player.p2pPeerIds = nextSet;
  }

  private onRtcSignal(conn: WsConnection, msg: Record<string, unknown>): void {
    const found = this.getRoomForConn(conn);
    if (!found) return;
    const targetPlayerId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
    if (!targetPlayerId || targetPlayerId === found.player.playerId) return;
    if (!msg.signal || typeof msg.signal !== 'object') return;

    // Guard against oversized SDP/ICE signaling payloads
    const serialized = JSON.stringify(msg.signal);
    if (serialized.length > MAX_RTC_SIGNAL_BYTES) return;

    for (const p of found.room.players.values()) {
      if (p.playerId === targetPlayerId && p.conn.isOpen) {
        p.conn.sendJson({
          type: 'rtc_signal',
          fromPlayerId: found.player.playerId,
          signal: msg.signal,
        });
        return;
      }
    }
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
    const f: -1 | 1 = msg.f === -1 ? -1 : 1;
    const r = msg.r === 1 ? 1 : 0;
    const a = Number.isFinite(Number(msg.a)) ? Number(msg.a) : 0;
    const cp = Math.max(0, Math.min(32, Math.floor(Number(msg.cp) || 0)));
    const prog = Math.max(0, Math.min(1, Number(msg.prog) || 0));
    const rawCt = Number(msg.ct);
    const ct = Number.isFinite(rawCt) && rawCt >= 0 ? Math.round(rawCt) : undefined;

    player.checkpointId = Math.max(player.checkpointId, cp);
    player.progress = prog;

    let anchors: number[] | undefined;
    if (Array.isArray(msg.p) && msg.p.length >= 2 && msg.p.length <= 24 && msg.p.length % 2 === 0) {
      const parsed: number[] = [];
      let allValid = true;
      for (let i = 0; i < msg.p.length; i++) {
        const v = Number(msg.p[i]);
        if (!Number.isFinite(v)) {
          allValid = false;
          break;
        }
        parsed.push(Math.round(v * 10) / 10);
      }
      if (allValid) {
        anchors = parsed;
      }
    }

    const rawRs = Number(msg.rs);
    const ropeState: WireRopeState =
      rawRs === 1 || rawRs === 2 || rawRs === 3
        ? rawRs
        : anchors && anchors.length >= 2
          ? 2
          : 0;

    const rx = Math.round(x * 10) / 10;
    const ry = Math.round(y * 10) / 10;
    const rvx = Math.round(vx);
    const rvy = Math.round(vy);
    const ra = Math.round(a * 100) / 100;
    const rprog = Math.round(prog * 1000) / 1000;
    const nowMs = Date.now();

    player.latestState = {
      slot: player.netSlot,
      ct: ct ?? (nowMs >>> 0),
      x: rx,
      y: ry,
      vx: rvx,
      vy: rvy,
      facing: f,
      isRolling: r === 1,
      spinAngle: ra,
      checkpointId: player.checkpointId,
      progress: rprog,
      ropeState,
      points: anchors ?? [],
    };
    player.stateDirty = true;
    room.lagCompensator.recordPose(player.playerId, nowMs, rx, ry, rvx, rvy);

    // Legacy JSON recipients receive immediate remote_state (skipping confirmed P2P pairs);
    // Binary-capable recipients get batched 30Hz PKT_WORLD_BATCH frames on the room tick.
    let hasBinaryPeer = false;
    for (const target of room.players.values()) {
      if (target.conn.id === conn.id || !target.conn.isOpen) continue;
      if (player.p2pPeerIds.has(target.playerId) && target.p2pPeerIds.has(player.playerId)) {
        continue;
      }
      if (target.binaryCapable) {
        hasBinaryPeer = true;
      } else {
        target.conn.sendJson({
          type: 'remote_state',
          playerId: player.playerId,
          x: rx,
          y: ry,
          vx: rvx,
          vy: rvy,
          f,
          r,
          a: ra,
          cp: player.checkpointId,
          prog: rprog,
          rs: ropeState,
          p: anchors,
          ...(ct !== undefined ? { ct } : {}),
          ts: nowMs,
        });
      }
    }
    if (!hasBinaryPeer) {
      player.stateDirty = false;
    }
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

    const nowMs = Date.now();
    const rawFireMs = Number(msg.fireServerMs);
    const fireServerMs = Number.isFinite(rawFireMs)
      ? Math.max(nowMs - 400, Math.min(nowMs + 50, Math.round(rawFireMs)))
      : nowMs;

    this.broadcast(
      found.room,
      {
        type: 'remote_grenade_throw',
        ownerId: found.player.playerId,
        nickname: found.player.nickname,
        id: typeof msg.id === 'string' ? msg.id.slice(0, 32) : `g_${nowMs}`,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        vx: Math.round(vx),
        vy: Math.round(vy),
        fuseSec,
        fireServerMs,
        serverNowMs: nowMs,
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

    found.room.craterSeq++;
    const crater: RoomCraterEvent = {
      id: typeof msg.id === 'string' ? msg.id.slice(0, 32) : `c_${Date.now()}`,
      seq: found.room.craterSeq,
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
    if (player.finished || room.phase !== 'racing') return;
    // Older clients omit the start time. Reject delayed results from a previous heat.
    if (msg.raceStartAtMs !== undefined && msg.raceStartAtMs !== room.raceStartAtMs) return;

    const timeSec = Math.round(Math.max(0.5, Number(msg.timeSec) || 0) * 1000) / 1000;
    const stars = Math.max(0, Math.min(10, Math.floor(Number(msg.stars) || 0)));
    const falls = Math.max(0, Math.min(999, Math.floor(Number(msg.falls) || 0)));

    player.finished = true;
    player.finishTimeSec = timeSec;
    player.place = room.nextPlace++;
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
