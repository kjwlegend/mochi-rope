import { Vec2 } from '../engine/math/Vec2';

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finished';

export interface RoomCraterEvent {
  id: string;
  ownerId: string;
  nickname?: string;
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
  progress: number;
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

export interface RemoteRacerState {
  playerId: string;
  pos: Vec2;
  targetPos: Vec2;
  vel: Vec2;
  facing: -1 | 1;
  isRolling: boolean;
  spinAngle: number;
  anchors: Vec2[];
  checkpointId: number;
  progress: number;
  lastUpdateMs: number;
}

export interface RemoteGrenadeThrowEvent {
  id: string;
  ownerId: string;
  nickname: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuseSec: number;
}

export interface RoomClientCallbacks {
  onConnectionChanged: (connected: boolean) => void;
  onRoomList: (rooms: PublicRoomSummary[]) => void;
  onRoomState: (room: RoomSnapshot) => void;
  onLeftRoom: () => void;
  onCountdown: (raceStartLocalMs: number, courseId: string, allowGrenades: boolean, room: RoomSnapshot) => void;
  onRaceGo: (room: RoomSnapshot) => void;
  onRemoteGrenadeThrow: (ev: RemoteGrenadeThrowEvent) => void;
  onTerrainCrater: (ev: RoomCraterEvent) => void;
  onPlayerFinished: (ev: {
    playerId: string;
    nickname: string;
    colorHex: string;
    place: number;
    timeSec: number;
  }) => void;
  onPlayerLeft: (nickname: string) => void;
  onError: (message: string) => void;
}

export interface LocalPlayerStatePacket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  f: -1 | 1;
  r: 0 | 1;
  a: number;
  cp: number;
  prog: number;
  p?: number[];
}

/**
 * Real-Time Multiplayer WebSocket Client:
 * - Connects seamlessly via `/ws` (Vite dev proxy -> Node 3456, or same-origin in production)
 * - Maintains smooth dead-reckoning + exponential interpolation for all live remote racers
 * - Tracks server-to-client clock offset so 3-2-1-GO countdowns fire in crisp lockstep
 */
export class RoomClient {
  private ws: WebSocket | null = null;
  private connectPromise: Promise<boolean> | null = null;
  private pendingQueue: unknown[] = [];
  private heartbeatTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private intentionalDisconnect = false;
  private lastJoinCredentials: {
    code: string;
    playerId: string;
    nickname: string;
    colorHex: string;
  } | null = null;

  connected = false;
  room: RoomSnapshot | null = null;
  sessionPlayerId = '';
  serverOffsetMs = 0; // serverTime - localTime
  remoteRacers = new Map<string, RemoteRacerState>();

  private lastStateSentMs = 0;

  constructor(private readonly callbacks: RoomClientCallbacks) {}

  get inRoom(): boolean {
    return this.room !== null;
  }

  get isHost(): boolean {
    return this.room !== null && this.room.hostPlayerId === this.sessionPlayerId;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    // Application-level 25s ping keeps Cloudflare/Nginx proxies alive AND keeps clock offset synced
    this.heartbeatTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendRaw({ type: 'ping', clientMs: Date.now() });
      }
    }, 25_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private cancelReconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
  }

  private scheduleReconnect(): void {
    if (this.intentionalDisconnect || !this.lastJoinCredentials) return;
    if (this.reconnectTimer !== null || this.reconnectAttempts >= 5) return;
    const delays = [1000, 2000, 4000, 8000, 12000];
    const delayMs = delays[Math.min(this.reconnectAttempts, delays.length - 1)];
    this.reconnectAttempts++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionalDisconnect || !this.lastJoinCredentials) return;
      const creds = this.lastJoinCredentials;
      void this.connect().then((ok) => {
        if (ok && this.lastJoinCredentials && !this.inRoom) {
          this.sendRaw({
            type: 'join_room',
            code: creds.code,
            playerId: creds.playerId,
            nickname: creds.nickname,
            colorHex: creds.colorHex,
          });
        } else if (!ok) {
          this.scheduleReconnect();
        }
      });
    }, delayMs);
  }

  connect(): Promise<boolean> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }
    if (this.connectPromise) return this.connectPromise;
    this.intentionalDisconnect = false;

    this.connectPromise = new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.connectPromise = null;
        resolve(ok);
      };

      try {
        const ws = new WebSocket(this.getWsUrl());
        this.ws = ws;

        const timeout = window.setTimeout(() => {
          if (!settled) {
            try {
              ws.close();
            } catch {
              // ignore
            }
            this.connected = false;
            this.callbacks.onConnectionChanged(false);
            done(false);
          }
        }, 4000);

        ws.addEventListener('open', () => {
          window.clearTimeout(timeout);
          this.connected = true;
          this.cancelReconnect();
          this.startHeartbeat();
          this.callbacks.onConnectionChanged(true);
          this.sendRaw({ type: 'ping', clientMs: Date.now() });
          while (this.pendingQueue.length > 0) {
            this.sendRaw(this.pendingQueue.shift());
          }
          done(true);
        });

        ws.addEventListener('message', (ev) => {
          if (typeof ev.data === 'string') {
            this.handleMessage(ev.data);
          }
        });

        ws.addEventListener('close', () => {
          window.clearTimeout(timeout);
          this.stopHeartbeat();
          const wasInRoom = this.room !== null;
          if (this.room && this.lastJoinCredentials) {
            this.lastJoinCredentials = {
              ...this.lastJoinCredentials,
              code: this.room.code,
            };
          }
          this.ws = null;
          this.connected = false;
          this.room = null;
          this.remoteRacers.clear();
          this.callbacks.onConnectionChanged(false);
          if (wasInRoom) {
            this.callbacks.onLeftRoom();
          }
          if (!this.intentionalDisconnect && this.lastJoinCredentials) {
            this.scheduleReconnect();
          }
          done(false);
        });

        ws.addEventListener('error', () => {
          window.clearTimeout(timeout);
          this.connected = false;
          this.callbacks.onConnectionChanged(false);
          done(false);
        });
      } catch {
        this.connected = false;
        this.callbacks.onConnectionChanged(false);
        done(false);
      }
    });

    return this.connectPromise;
  }

  private sendRaw(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private async sendEnsureConnected(payload: unknown): Promise<boolean> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw(payload);
      return true;
    }
    this.pendingQueue.push(payload);
    const ok = await this.connect();
    if (!ok) {
      this.pendingQueue.length = 0;
    }
    return ok;
  }

  requestRoomList(): Promise<boolean> {
    return this.sendEnsureConnected({ type: 'list_rooms' });
  }

  createRoom(opts: {
    playerId: string;
    nickname: string;
    colorHex: string;
    courseId: string;
    allowGrenades?: boolean;
  }): Promise<boolean> {
    this.sessionPlayerId = opts.playerId;
    this.intentionalDisconnect = false;
    this.lastJoinCredentials = {
      code: '',
      playerId: opts.playerId,
      nickname: opts.nickname,
      colorHex: opts.colorHex,
    };
    return this.sendEnsureConnected({
      type: 'create_room',
      ...opts,
    });
  }

  joinRoom(opts: {
    code: string;
    playerId: string;
    nickname: string;
    colorHex: string;
  }): Promise<boolean> {
    const cleanCode = opts.code.trim().toUpperCase();
    this.sessionPlayerId = opts.playerId;
    this.intentionalDisconnect = false;
    this.lastJoinCredentials = {
      code: cleanCode,
      playerId: opts.playerId,
      nickname: opts.nickname,
      colorHex: opts.colorHex,
    };
    return this.sendEnsureConnected({
      type: 'join_room',
      code: cleanCode,
      playerId: opts.playerId,
      nickname: opts.nickname,
      colorHex: opts.colorHex,
    });
  }

  leaveRoom(): void {
    this.intentionalDisconnect = true;
    this.lastJoinCredentials = null;
    this.cancelReconnect();
    this.room = null;
    this.remoteRacers.clear();
    this.sendRaw({ type: 'leave_room' });
    this.callbacks.onLeftRoom();
  }

  setReady(ready: boolean): void {
    this.sendRaw({ type: 'set_ready', ready });
  }

  updateSettings(courseId: string, allowGrenades: boolean): void {
    this.sendRaw({ type: 'update_settings', courseId, allowGrenades });
  }

  updateProfile(nickname: string, colorHex: string): void {
    if (this.lastJoinCredentials) {
      this.lastJoinCredentials = {
        ...this.lastJoinCredentials,
        nickname,
        colorHex,
      };
    }
    if (!this.inRoom) return;
    this.sendRaw({ type: 'update_profile', nickname, colorHex });
  }

  startRace(): void {
    this.sendRaw({ type: 'start_race' });
  }

  returnLobby(): void {
    this.sendRaw({ type: 'return_lobby' });
  }

  /**
   * Streams compact local racer state at 25Hz (every 40ms) during active multiplayer rooms.
   */
  sendPlayerState(state: LocalPlayerStatePacket, force = false): void {
    if (!this.inRoom || !this.connected) return;
    const now = performance.now();
    if (!force && now - this.lastStateSentMs < 40) return;
    this.lastStateSentMs = now;
    this.sendRaw({ type: 'player_state', ...state });
  }

  sendGrenadeThrow(id: string, x: number, y: number, vx: number, vy: number, fuseSec: number): void {
    if (!this.inRoom || !this.connected) return;
    this.sendRaw({ type: 'grenade_throw', id, x, y, vx, vy, fuseSec });
  }

  sendGrenadeExplode(id: string, x: number, y: number, radius: number): void {
    if (!this.inRoom || !this.connected) return;
    this.sendRaw({ type: 'grenade_explode', id, x, y, radius });
  }

  sendPlayerFinish(timeSec: number, stars: number, falls: number): void {
    if (!this.inRoom || !this.connected) return;
    this.sendRaw({ type: 'player_finish', timeSec, stars, falls });
  }

  /**
   * Smoothly interpolates & gently dead-reckons all live remote racers at 60/120fps.
   */
  stepRemoteInterpolation(dt: number): void {
    const now = performance.now();
    const blend = Math.min(1, dt * 18);
    for (const r of this.remoteRacers.values()) {
      const ageSec = Math.min(0.09, Math.max(0, (now - r.lastUpdateMs) / 1000));
      const predX = r.targetPos.x + r.vel.x * ageSec;
      const predY = r.targetPos.y + r.vel.y * ageSec;
      const jump = Math.hypot(predX - r.pos.x, predY - r.pos.y);
      if (jump > 220) {
        r.pos.x = predX;
        r.pos.y = predY;
      } else {
        r.pos.x += (predX - r.pos.x) * blend;
        r.pos.y += (predY - r.pos.y) * blend;
      }
      if (r.isRolling) {
        r.spinAngle += dt * 12;
      }
    }
  }

  resetRemotePositions(spawn: Vec2): void {
    for (const r of this.remoteRacers.values()) {
      r.pos.x = spawn.x;
      r.pos.y = spawn.y;
      r.targetPos.x = spawn.x;
      r.targetPos.y = spawn.y;
      r.vel.x = 0;
      r.vel.y = 0;
      r.anchors = [];
      r.checkpointId = 0;
      r.progress = 0;
    }
  }

  private pruneDisconnectedRacers(room: RoomSnapshot): void {
    const liveIds = new Set(room.players.map((p) => p.playerId));
    for (const id of this.remoteRacers.keys()) {
      if (!liveIds.has(id) || id === this.sessionPlayerId) {
        this.remoteRacers.delete(id);
      }
    }
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';
    if (typeof msg.serverNowMs === 'number') {
      const sampleOffset = msg.serverNowMs - Date.now();
      this.serverOffsetMs =
        this.serverOffsetMs === 0
          ? sampleOffset
          : this.serverOffsetMs * 0.7 + sampleOffset * 0.3;
    }

    switch (type) {
      case 'pong':
        return;

      case 'room_list':
        if (Array.isArray(msg.rooms)) {
          this.callbacks.onRoomList(msg.rooms as PublicRoomSummary[]);
        }
        return;

      case 'joined_room':
        if (typeof msg.assignedPlayerId === 'string' && msg.assignedPlayerId) {
          this.sessionPlayerId = msg.assignedPlayerId;
        }
        return;

      case 'left_room':
        this.room = null;
        this.remoteRacers.clear();
        this.callbacks.onLeftRoom();
        return;

      case 'room_state':
        if (msg.room) {
          const snap = msg.room as RoomSnapshot;
          this.room = snap;
          if (this.lastJoinCredentials) {
            this.lastJoinCredentials = {
              ...this.lastJoinCredentials,
              code: snap.code,
            };
          }
          this.pruneDisconnectedRacers(snap);
          this.callbacks.onRoomState(snap);
        }
        return;

      case 'race_countdown':
        if (msg.room) {
          const snap = msg.room as RoomSnapshot;
          this.room = snap;
          this.pruneDisconnectedRacers(snap);
          const raceStartServerMs = Number(msg.raceStartAtMs) || Date.now() + 3000;
          const raceStartLocalMs = raceStartServerMs - this.serverOffsetMs;
          this.callbacks.onCountdown(
            raceStartLocalMs,
            String(msg.courseId || snap.courseId),
            Boolean(msg.allowGrenades),
            snap
          );
        }
        return;

      case 'race_go':
        if (msg.room) {
          const snap = msg.room as RoomSnapshot;
          this.room = snap;
          this.callbacks.onRaceGo(snap);
        }
        return;

      case 'remote_state': {
        const pid = String(msg.playerId || '');
        if (!pid || pid === this.sessionPlayerId) return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;

        const anchors: Vec2[] = [];
        if (Array.isArray(msg.p)) {
          for (let i = 0; i + 1 < msg.p.length; i += 2) {
            anchors.push({ x: Number(msg.p[i]), y: Number(msg.p[i + 1]) });
          }
        }

        const existing = this.remoteRacers.get(pid);
        const now = performance.now();
        if (existing) {
          existing.targetPos.x = x;
          existing.targetPos.y = y;
          existing.vel.x = Number(msg.vx) || 0;
          existing.vel.y = Number(msg.vy) || 0;
          existing.facing = msg.f === -1 ? -1 : 1;
          existing.isRolling = msg.r === 1;
          existing.spinAngle = Number(msg.a) || 0;
          existing.anchors = anchors;
          existing.checkpointId = Number(msg.cp) || 0;
          existing.progress = Number(msg.prog) || 0;
          existing.lastUpdateMs = now;
        } else {
          this.remoteRacers.set(pid, {
            playerId: pid,
            pos: { x, y },
            targetPos: { x, y },
            vel: { x: Number(msg.vx) || 0, y: Number(msg.vy) || 0 },
            facing: msg.f === -1 ? -1 : 1,
            isRolling: msg.r === 1,
            spinAngle: Number(msg.a) || 0,
            anchors,
            checkpointId: Number(msg.cp) || 0,
            progress: Number(msg.prog) || 0,
            lastUpdateMs: now,
          });
        }

        // Keep live room snapshot checkpoint/progress fresh for real-time HUD ladder
        if (this.room) {
          const pl = this.room.players.find((p) => p.playerId === pid);
          if (pl) {
            pl.checkpointId = Math.max(pl.checkpointId, Number(msg.cp) || 0);
            pl.progress = Math.max(0, Math.min(1, Number(msg.prog) || 0));
          }
        }
        return;
      }

      case 'remote_grenade_throw':
        this.callbacks.onRemoteGrenadeThrow({
          id: String(msg.id || ''),
          ownerId: String(msg.ownerId || ''),
          nickname: String(msg.nickname || '对手'),
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          vx: Number(msg.vx) || 0,
          vy: Number(msg.vy) || 0,
          fuseSec: Number(msg.fuseSec) || 2.0,
        });
        return;

      case 'terrain_crater':
        this.callbacks.onTerrainCrater({
          id: String(msg.id || ''),
          ownerId: String(msg.ownerId || ''),
          nickname: typeof msg.nickname === 'string' ? msg.nickname : undefined,
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          radius: Number(msg.radius) || 50,
        });
        return;

      case 'player_finished':
        this.callbacks.onPlayerFinished({
          playerId: String(msg.playerId || ''),
          nickname: String(msg.nickname || '选手'),
          colorHex: String(msg.colorHex || '#FFE066'),
          place: Number(msg.place) || 1,
          timeSec: Number(msg.timeSec) || 0,
        });
        return;

      case 'player_left':
        this.callbacks.onPlayerLeft(String(msg.nickname || '一名选手'));
        return;

      case 'room_error':
        this.callbacks.onError(String(msg.message || '房间操作失败'));
        return;
    }
  }
}
