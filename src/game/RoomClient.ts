import { Vec2 } from '../engine/math/Vec2';
import {
  PKT_PLAYER_STATE,
  PKT_WORLD_BATCH,
  decodePlayerStateBinary,
  decodeWorldBatchBinary,
  encodePlayerStateBinary,
} from '../../shared/netCodec';
import type { BinaryPlayerState, WireRopeState } from '../../shared/netCodec';
import { P2PTransport } from './P2PTransport';
import { RemoteRacerInterpolator } from './RemoteInterpolator';
import type { InterpolatedRemotePose, RemoteSnapshot } from './RemoteInterpolator';

const ROOM_REQUEST_TIMEOUT_MS = 12_000;

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finished';

export interface RoomCraterEvent {
  id: string;
  seq?: number;
  ownerId: string;
  nickname?: string;
  x: number;
  y: number;
  radius: number;
}

export interface RoomPlayerSnapshot {
  playerId: string;
  netSlot?: number;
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

export type RemoteRacerState = InterpolatedRemotePose;

export interface RemoteGrenadeThrowEvent {
  id: string;
  ownerId: string;
  nickname: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuseSec: number;
  fireServerMs?: number;
}

export type RoomNudgeKind = 'ready_up' | 'start_now';

export interface RoomNudgeEvent {
  kind: RoomNudgeKind;
  fromPlayerId: string;
  fromNickname: string;
  fromColorHex: string;
  targetPlayerId: string;
  targetNickname: string;
  sentAtMs: number;
}

export interface RoomNetworkStats {
  connected: boolean;
  wsRttMs: number | null;
  p2pRttMs: number | null;
  p2pOpenCount: number;
  remotePeerCount: number;
  transport: 'p2p' | 'hybrid' | 'ws';
  avgJitterMs: number;
  avgBufferDelayMs: number;
}

export interface RoomClientCallbacks {
  onConnectionChanged: (connected: boolean) => void;
  onEntryPending?: (pending: boolean) => void;
  onReadyPendingChange?: () => void;
  onRoomList: (rooms: PublicRoomSummary[]) => void;
  onRoomState: (room: RoomSnapshot, entering: boolean) => void;
  onLeftRoom: () => void;
  onCountdown: (raceStartLocalMs: number, courseId: string, allowGrenades: boolean, room: RoomSnapshot) => void;
  onRaceGo: (room: RoomSnapshot) => void;
  onRemoteGrenadeThrow: (ev: RemoteGrenadeThrowEvent) => void;
  onTerrainCrater: (ev: RoomCraterEvent) => void;
  onRoomNudge?: (ev: RoomNudgeEvent) => void;
  onPlayerFinished: (ev: {
    playerId: string;
    nickname: string;
    colorHex: string;
    place: number;
    timeSec: number;
  }) => void;
  onPlayerLeft: (nickname: string) => void;
  onError: (message: string, code?: string) => void;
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
  rs?: WireRopeState;
  p?: number[];
  /** Monotonic sender timestamp in ms (auto-filled by RoomClient if omitted) */
  ct?: number;
}

/**
 * Real-Time Multiplayer Client (Dual-Transport: WebRTC P2P Unreliable UDP + Binary WebSocket):
 * - Automatically establishes direct WebRTC UDP DataChannels (`ordered: false, maxRetransmits: 0`)
 *   to room peers via HK WebSocket signaling, slashing Mainland-to-Mainland RTT from ~300ms to ~15-40ms
 * - Seamlessly falls back to 30Hz batched Binary WebSocket snapshots for symmetric-NAT peers
 * - Runs NTP-style min-RTT/2 clock sync + Adaptive Jitter Buffer + Cubic Hermite spline interpolation
 */
export class RoomClient {
  private ws: WebSocket | null = null;
  private connectPromise: Promise<boolean> | null = null;
  private pendingEntry: object | null = null;
  private entryTimer: number | null = null;
  private pendingReady: { value: boolean; timer: number } | null = null;
  private heartbeatTimer: number | null = null;
  private burstTimers: number[] = [];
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
  serverOffsetMs = 0; // serverTime - localTime (RTT/2 compensated)
  wsRttMs: number | null = null;
  remoteRacers = new Map<string, RemoteRacerState>();
  private remoteInterpolators = new Map<string, RemoteRacerInterpolator>();
  private slotToPlayerId = new Map<number, string>();
  private localNetSlot = 0;
  private clockSamples: Array<{ rttMs: number; offsetMs: number }> = [];
  private p2p: P2PTransport;
  private fallbackRules = {
    requireAllStars: false,
    requireAllCheckpoints: false,
  };

  private lastStateSentMs = 0;
  private lastWsStateSentMs = 0;
  private lastNudgeSentMs = 0;

  constructor(private readonly callbacks: RoomClientCallbacks) {
    this.p2p = new P2PTransport(
      {
        onSignal: (targetPlayerId, signal) => {
          if (!this.inRoom || !this.connected) return;
          this.sendRaw({ type: 'rtc_signal', targetPlayerId, signal });
        },
        onBinaryPacket: (fromPlayerId, payload) => {
          if (payload.byteLength >= 2 && payload[0] === PKT_PLAYER_STATE) {
            const decoded = decodePlayerStateBinary(payload);
            if (decoded) {
              this.ingestBinaryPlayerState(fromPlayerId, decoded, performance.now());
            }
          }
        },
        onOpenPeersChanged: (peerIds) => {
          if (this.inRoom && this.connected) {
            this.sendRaw({ type: 'p2p_peers', peerIds });
          }
        },
      },
      {
        getRelayRttMs: () => this.wsRttMs,
      }
    );
  }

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
    // Initial 3-probe burst quickly locks NTP min-RTT clock offset within 1.5s
    const sendPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendRaw({ type: 'ping', clientMs: Date.now() });
      }
    };
    sendPing();
    this.burstTimers.push(window.setTimeout(sendPing, 600));
    this.burstTimers.push(window.setTimeout(sendPing, 1400));

    // 5s periodic probe keeps proxies alive AND keeps live RTT/clock offset crisp during matches
    this.heartbeatTimer = window.setInterval(sendPing, 5_000);
  }

  private stopHeartbeat(): void {
    for (const id of this.burstTimers) {
      window.clearTimeout(id);
    }
    this.burstTimers = [];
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
    if (this.intentionalDisconnect || !this.lastJoinCredentials?.code) return;
    if (this.reconnectTimer !== null || this.reconnectAttempts >= 5) return;
    const delays = [1000, 2000, 4000, 8000, 12000];
    const delayMs = delays[Math.min(this.reconnectAttempts, delays.length - 1)];
    this.reconnectAttempts++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionalDisconnect || !this.lastJoinCredentials) return;
      const creds = this.lastJoinCredentials;
      void this.connect().then((ok) => {
        if (ok && this.lastJoinCredentials === creds && !this.inRoom) {
          this.sendRaw({
            type: 'join_room',
            code: creds.code,
            playerId: creds.playerId,
            nickname: creds.nickname,
            colorHex: creds.colorHex,
            binary: true,
          });
        } else if (!ok) {
          this.scheduleReconnect();
        }
      });
    }, delayMs);
  }

  get connecting(): boolean {
    return this.ws?.readyState === WebSocket.CONNECTING;
  }

  get entering(): boolean {
    return this.pendingEntry !== null;
  }

  private setEntry(entry: object | null): void {
    if (this.pendingEntry === entry) return;
    if (this.entryTimer !== null) {
      window.clearTimeout(this.entryTimer);
      this.entryTimer = null;
    }
    this.pendingEntry = entry;
    this.callbacks.onEntryPending?.(this.entering);
  }

  cancelPendingEntry(): void {
    if (!this.entering || this.inRoom) return;
    const sent = this.entryTimer !== null;
    this.setEntry(null);
    this.lastJoinCredentials = null;
    // The server may already have assigned a seat. Close only the socket
    // that sent the request so a late response cannot open a hidden room.
    if (sent) {
      const ws = this.ws;
      this.resetConnection();
      ws?.close();
      this.callbacks.onConnectionChanged(false);
    }
  }

  private resetConnection(): void {
    this.stopHeartbeat();
    this.clearPendingReady();
    this.ws = null;
    this.connectPromise = null;
    this.connected = false;
    this.wsRttMs = null;
    this.clockSamples = [];
  }

  connect(): Promise<boolean> {
    if (this.ws?.readyState === WebSocket.OPEN) return Promise.resolve(true);
    if (this.connectPromise) return this.connectPromise;
    this.intentionalDisconnect = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.getWsUrl());
    } catch {
      this.callbacks.onConnectionChanged(false);
      return Promise.resolve(false);
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.connectPromise = new Promise<boolean>((resolve) => {
      // Audio downloads can compete with the first handshake on a mobile
      // connection. Keep one attempt shared by the room list and Join/Create.
      const timeout = window.setTimeout(() => {
        if (this.ws !== ws || this.connected) return;
        this.resetConnection();
        ws.close();
        this.callbacks.onConnectionChanged(false);
        resolve(false);
      }, ROOM_REQUEST_TIMEOUT_MS);

      ws.addEventListener('open', () => {
        if (this.ws !== ws) return;
        window.clearTimeout(timeout);
        this.connectPromise = null;
        this.connected = true;
        this.cancelReconnect();
        this.startHeartbeat();
        this.callbacks.onConnectionChanged(true);
        resolve(true);
      });

      ws.addEventListener('message', (ev) => {
        if (this.ws !== ws) return;
        if (typeof ev.data === 'string') {
          this.handleMessage(ev.data);
        } else if (ev.data instanceof ArrayBuffer) {
          this.handleBinaryMessage(new Uint8Array(ev.data));
        }
      });

      // Browsers dispatch close after a failed handshake as well. A late
      // close from an expired attempt must not tear down a newer connection.
      ws.addEventListener('close', () => {
        if (this.ws !== ws) return;
        window.clearTimeout(timeout);
        const wasInRoom = this.room !== null;
        const waitingForRoom = this.entryTimer !== null;
        if (this.room && this.lastJoinCredentials) {
          this.lastJoinCredentials = { ...this.lastJoinCredentials, code: this.room.code };
        }
        this.resetConnection();
        this.room = null;
        this.p2p.closeAll();
        this.clearRemoteRacers();
        if (this.entering && !wasInRoom) this.setEntry(null);
        this.callbacks.onConnectionChanged(false);
        if (wasInRoom) {
          this.callbacks.onLeftRoom();
          this.scheduleReconnect();
        } else if (waitingForRoom) {
          this.lastJoinCredentials = null;
          this.callbacks.onError('Connection lost', 'room_connect_failed');
        }
        resolve(false);
      });
    });
    this.callbacks.onConnectionChanged(false);
    return this.connectPromise;
  }

  private sendRaw(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private async sendEnsureConnected(payload: object, entry = false): Promise<boolean> {
    if (entry) this.setEntry(payload);
    const connected = this.ws?.readyState === WebSocket.OPEN || await this.connect();
    if (!connected) {
      if (entry && this.pendingEntry === payload) this.setEntry(null);
      return false;
    }
    // Closing the lobby during the handshake cancels the queued action.
    if (entry && this.pendingEntry !== payload) return true;
    if (entry) {
      // A stalled network after a successful handshake must not disable
      // Join/Create indefinitely. The response or cancellation clears this.
      this.entryTimer = window.setTimeout(() => {
        if (this.pendingEntry !== payload) return;
        this.cancelPendingEntry();
        this.callbacks.onError('Room request timed out', 'room_connect_failed');
      }, ROOM_REQUEST_TIMEOUT_MS);
    }
    this.sendRaw(payload);
    return true;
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
    requireAllStars?: boolean;
    requireAllCheckpoints?: boolean;
  }): Promise<boolean> {
    if (this.entering) return Promise.resolve(true);
    this.cancelReconnect();
    this.sessionPlayerId = opts.playerId;
    this.intentionalDisconnect = false;
    this.fallbackRules = {
      requireAllStars: Boolean(opts.requireAllStars),
      requireAllCheckpoints: Boolean(opts.requireAllCheckpoints),
    };
    this.lastJoinCredentials = {
      code: '',
      playerId: opts.playerId,
      nickname: opts.nickname,
      colorHex: opts.colorHex,
    };
    return this.sendEnsureConnected({
      type: 'create_room',
      binary: true,
      ...opts,
    }, true);
  }

  joinRoom(opts: {
    code: string;
    playerId: string;
    nickname: string;
    colorHex: string;
  }): Promise<boolean> {
    if (this.entering) return Promise.resolve(true);
    this.cancelReconnect();
    const cleanCode = opts.code.trim().toUpperCase();
    this.sessionPlayerId = opts.playerId;
    this.intentionalDisconnect = false;
    this.fallbackRules = {
      requireAllStars: false,
      requireAllCheckpoints: false,
    };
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
      binary: true,
    }, true);
  }

  leaveRoom(): void {
    this.setEntry(null);
    this.clearPendingReady();
    this.intentionalDisconnect = true;
    this.lastJoinCredentials = null;
    this.cancelReconnect();
    this.room = null;
    this.fallbackRules = {
      requireAllStars: false,
      requireAllCheckpoints: false,
    };
    this.p2p.closeAll();
    this.slotToPlayerId.clear();
    this.clearRemoteRacers();
    this.sendRaw({ type: 'leave_room' });
    this.callbacks.onLeftRoom();
  }

  get readyPending(): boolean {
    return this.pendingReady !== null;
  }

  private clearPendingReady(): void {
    if (!this.pendingReady) return;
    window.clearTimeout(this.pendingReady.timer);
    this.pendingReady = null;
  }

  setReady(ready: boolean): void {
    if (!this.connected || !this.room || this.isHost || this.readyPending) return;
    if (this.room.phase !== 'lobby' && this.room.phase !== 'finished') return;
    const me = this.room.players.find(p => p.playerId === this.sessionPlayerId);
    if (!me || me.ready === ready) return;
    // The host can see our change before its echo reaches this device.
    // Don't infer a second toggle from an outdated view of our own seat.
    const timer = window.setTimeout(() => {
      this.clearPendingReady();
      this.callbacks.onReadyPendingChange?.();
      this.callbacks.onError('Ready state not confirmed', 'room_ready_timeout');
    }, ROOM_REQUEST_TIMEOUT_MS);
    this.pendingReady = { value: ready, timer };
    this.sendRaw({ type: 'set_ready', ready });
    this.callbacks.onReadyPendingChange?.();
  }

  updateSettings(
    courseId: string,
    allowGrenades: boolean,
    requireAllStars?: boolean,
    requireAllCheckpoints?: boolean
  ): void {
    const nextStars = requireAllStars ?? Boolean(this.room?.requireAllStars);
    const nextCp = requireAllCheckpoints ?? Boolean(this.room?.requireAllCheckpoints);
    this.fallbackRules = {
      requireAllStars: nextStars,
      requireAllCheckpoints: nextCp,
    };
    this.sendRaw({
      type: 'update_settings',
      courseId,
      allowGrenades,
      requireAllStars: nextStars,
      requireAllCheckpoints: nextCp,
    });
  }

  private normalizeRoomSnapshot(raw: RoomSnapshot): RoomSnapshot {
    if (this.pendingReady) {
      // A broadcast about another player may still contain our old ready flag.
      const me = raw.players.find(p => p.playerId === this.sessionPlayerId);
      if (raw.code !== this.room?.code || !me || me.isHost || me.ready === this.pendingReady.value ||
          raw.phase === 'countdown' || raw.phase === 'racing') {
        this.clearPendingReady();
      }
    }
    const hasServerStars = typeof raw.requireAllStars === 'boolean';
    const hasServerCp = typeof raw.requireAllCheckpoints === 'boolean';
    const requireAllStars = hasServerStars
      ? raw.requireAllStars
      : this.fallbackRules.requireAllStars;
    const requireAllCheckpoints = hasServerCp
      ? raw.requireAllCheckpoints
      : this.fallbackRules.requireAllCheckpoints;

    if (hasServerStars) this.fallbackRules.requireAllStars = raw.requireAllStars;
    if (hasServerCp) this.fallbackRules.requireAllCheckpoints = raw.requireAllCheckpoints;

    return {
      ...raw,
      requireAllStars,
      requireAllCheckpoints,
    };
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

  getUnreadyPlayers(): RoomPlayerSnapshot[] {
    if (!this.room) return [];
    return this.room.players.filter((p) => !p.isHost && !p.ready);
  }

  areAllPlayersReady(): boolean {
    if (!this.room || this.room.players.length === 0) return false;
    return this.getUnreadyPlayers().length === 0;
  }

  startRace(): void {
    this.sendRaw({ type: 'start_race' });
  }

  returnLobby(): void {
    this.sendRaw({ type: 'return_lobby' });
  }

  /**
   * Sends a zero-chat quick nudge emote:
   * - Host -> unready guest: 'ready_up' ("快准备！")
   * - Guest -> host: 'start_now' ("快发车！")
   * Returns false if still inside the 2s anti-spam cooldown.
   */
  sendNudge(kind: RoomNudgeKind, targetPlayerId?: string): boolean {
    if (!this.inRoom || !this.connected) return false;
    const now = Date.now();
    if (now - this.lastNudgeSentMs < 2000) return false;
    this.lastNudgeSentMs = now;
    this.sendRaw({
      type: 'room_nudge',
      kind,
      ...(targetPlayerId ? { targetPlayerId } : {}),
    });
    return true;
  }

  /**
   * Streams compact binary local racer state at ~30Hz:
   * - Sends directly over WebRTC Unreliable UDP DataChannels to all P2P-connected peers (~24-40B)
   * - Streams over Binary WebSocket only for peers still on server relay (or 2Hz ladder heartbeat when all peers are P2P)
   */
  sendPlayerState(state: LocalPlayerStatePacket, force = false): boolean {
    if (!this.inRoom || !this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    const now = performance.now();
    const minIntervalMs = force ? 12 : 29;
    if (now - this.lastStateSentMs < minIntervalMs) return false;

    const points = state.p ?? [];
    const ropeState: WireRopeState =
      state.rs ?? (points.length >= 2 ? 2 : 0);

    const binaryPacket = encodePlayerStateBinary({
      slot: this.localNetSlot,
      ct: state.ct ?? Math.round(now),
      x: state.x,
      y: state.y,
      vx: state.vx,
      vy: state.vy,
      facing: state.f,
      isRolling: state.r === 1,
      spinAngle: state.a,
      checkpointId: state.cp,
      progress: state.prog,
      ropeState,
      points,
    });

    this.lastStateSentMs = now;

    // 1. Direct P2P Unreliable UDP fast-path (bypasses cross-border HK relay completely!)
    const p2pSent = this.p2p.broadcastBinary(binaryPacket);
    const remotePeerCount = Math.max(0, (this.room?.players.length ?? 1) - 1);
    const allPeersDirect = remotePeerCount > 0 && p2pSent >= remotePeerCount;

    // 2. Binary WebSocket path: full 30Hz if any peer needs relay, or 2Hz server standings heartbeat when all P2P
    const shouldSendWs = !allPeersDirect || force || now - this.lastWsStateSentMs >= 500;
    if (shouldSendWs && (force || this.ws.bufferedAmount <= 2048)) {
      this.lastWsStateSentMs = now;
      try {
        this.ws.send(binaryPacket);
      } catch {
        // ignore transient send error
      }
    }

    return true;
  }

  sendGrenadeThrow(id: string, x: number, y: number, vx: number, vy: number, fuseSec: number): void {
    if (!this.inRoom || !this.connected) return;
    const fireServerMs = Math.round(Date.now() + this.serverOffsetMs);
    this.sendRaw({ type: 'grenade_throw', id, x, y, vx, vy, fuseSec, fireServerMs });
  }

  sendGrenadeExplode(id: string, x: number, y: number, radius: number): void {
    if (!this.inRoom || !this.connected) return;
    this.sendRaw({ type: 'grenade_explode', id, x, y, radius });
  }

  sendPlayerFinish(timeSec: number, stars: number, falls: number): void {
    if (this.room?.phase !== 'racing' || !this.connected) return;
    this.sendRaw({ type: 'player_finish', timeSec, stars, falls, raceStartAtMs: this.room.raceStartAtMs });
  }

  getNetworkStats(): RoomNetworkStats {
    const remotePeerCount = Math.max(0, (this.room?.players.length ?? 1) - 1);
    const p2pOpenCount = this.p2p.getOpenPeerIds().length;
    const p2pRttMs = this.p2p.getAverageRttMs();
    const transport: RoomNetworkStats['transport'] =
      remotePeerCount > 0 && p2pOpenCount >= remotePeerCount
        ? 'p2p'
        : p2pOpenCount > 0
          ? 'hybrid'
          : 'ws';

    let jitterSum = 0;
    let bufSum = 0;
    let interpCount = 0;
    for (const r of this.remoteRacers.values()) {
      jitterSum += r.jitterMs;
      bufSum += r.bufferDelayMs;
      interpCount++;
    }

    return {
      connected: this.connected,
      wsRttMs: this.wsRttMs !== null ? Math.round(this.wsRttMs) : null,
      p2pRttMs,
      p2pOpenCount,
      remotePeerCount,
      transport,
      avgJitterMs: interpCount > 0 ? Math.round(jitterSum / interpCount) : 0,
      avgBufferDelayMs: interpCount > 0 ? Math.round(bufSum / interpCount) : 0,
    };
  }

  /**
   * Advances adaptive snapshot interpolation (Cubic Hermite + Jitter Buffer) for all live
   * remote racers once per visual render frame so motion is butter-smooth at any display Hz.
   */
  stepRemoteInterpolation(dt: number, nowMs = performance.now()): void {
    for (const interp of this.remoteInterpolators.values()) {
      interp.step(dt, nowMs);
    }
  }

  resetRemotePositions(spawn: Vec2): void {
    for (const interp of this.remoteInterpolators.values()) {
      interp.reset(spawn);
    }
  }

  private clearRemoteRacers(): void {
    this.remoteRacers.clear();
    this.remoteInterpolators.clear();
  }

  private pruneDisconnectedRacers(room: RoomSnapshot): void {
    const liveIds = new Set(room.players.map((p) => p.playerId));
    for (const id of this.remoteRacers.keys()) {
      if (!liveIds.has(id) || id === this.sessionPlayerId) {
        this.remoteRacers.delete(id);
        this.remoteInterpolators.delete(id);
      }
    }
  }

  private syncRoomRosterAndP2P(room: RoomSnapshot): void {
    this.slotToPlayerId.clear();
    const remoteIds: string[] = [];
    for (let i = 0; i < room.players.length; i++) {
      const p = room.players[i];
      const slot = typeof p.netSlot === 'number' ? p.netSlot : i;
      this.slotToPlayerId.set(slot, p.playerId);
      if (p.playerId === this.sessionPlayerId) {
        this.localNetSlot = slot;
      } else {
        remoteIds.push(p.playerId);
      }
    }
    this.p2p.syncPeers(this.sessionPlayerId, this.localNetSlot, remoteIds);
  }

  private handleBinaryMessage(bytes: Uint8Array): void {
    if (bytes.byteLength < 2) return;
    const now = performance.now();
    const opcode = bytes[0];
    if (opcode === PKT_WORLD_BATCH) {
      const batch = decodeWorldBatchBinary(bytes);
      if (!batch) return;
      for (const st of batch.states) {
        const pid = this.slotToPlayerId.get(st.slot);
        if (!pid || pid === this.sessionPlayerId) continue;
        this.ingestBinaryPlayerState(pid, st, now);
      }
    } else if (opcode === PKT_PLAYER_STATE) {
      const st = decodePlayerStateBinary(bytes);
      if (!st) return;
      const pid = this.slotToPlayerId.get(st.slot);
      if (!pid || pid === this.sessionPlayerId) return;
      this.ingestBinaryPlayerState(pid, st, now);
    }
  }

  private ingestBinaryPlayerState(pid: string, st: BinaryPlayerState, recvMs: number): void {
    if (!pid || pid === this.sessionPlayerId) return;

    const anchors: Vec2[] = [];
    let ropeTip: Vec2 | null = null;
    if (st.ropeState === 2 && st.points.length >= 2) {
      for (let i = 0; i + 1 < st.points.length; i += 2) {
        anchors.push({ x: st.points[i], y: st.points[i + 1] });
      }
    } else if ((st.ropeState === 1 || st.ropeState === 3) && st.points.length >= 2) {
      ropeTip = { x: st.points[0], y: st.points[1] };
    }

    const snapshot: RemoteSnapshot = {
      senderTimeMs: st.ct,
      recvTimeMs: recvMs,
      x: st.x,
      y: st.y,
      vx: st.vx,
      vy: st.vy,
      facing: st.facing,
      isRolling: st.isRolling,
      spinAngle: st.spinAngle,
      anchors,
      ropeState: st.ropeState,
      ropeTip,
      checkpointId: st.checkpointId,
      progress: st.progress,
    };

    const existingInterp = this.remoteInterpolators.get(pid);
    if (existingInterp) {
      existingInterp.pushSnapshot(snapshot);
    } else {
      const interp = new RemoteRacerInterpolator(pid, snapshot);
      this.remoteInterpolators.set(pid, interp);
      this.remoteRacers.set(pid, interp.state);
    }

    if (this.room) {
      const pl = this.room.players.find((p) => p.playerId === pid);
      if (pl) {
        pl.checkpointId = Math.max(pl.checkpointId, st.checkpointId);
        pl.progress = Math.max(0, Math.min(1, st.progress));
      }
    }
  }

  private recordPongSample(serverNowMs: number, clientSentMs: number): void {
    const now = Date.now();
    const rttMs = Math.max(1, now - clientSentMs);
    if (rttMs > 5000) return;

    const offsetMs = serverNowMs - (now - rttMs * 0.5);
    this.clockSamples.push({ rttMs, offsetMs });
    if (this.clockSamples.length > 5) {
      this.clockSamples.shift();
    }

    // NTP-style min-RTT filter picks the least-congested sample for unbiased clock offset
    let best = this.clockSamples[0];
    for (let i = 1; i < this.clockSamples.length; i++) {
      if (this.clockSamples[i].rttMs < best.rttMs) {
        best = this.clockSamples[i];
      }
    }
    this.serverOffsetMs = best.offsetMs;
    this.wsRttMs = this.wsRttMs === null ? rttMs : this.wsRttMs * 0.65 + rttMs * 0.35;
    this.p2p.reevaluateRouting();
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';
    if (type === 'pong') {
      if (typeof msg.serverNowMs === 'number' && typeof msg.clientMs === 'number') {
        this.recordPongSample(msg.serverNowMs, msg.clientMs);
      }
      return;
    }

    if (typeof msg.serverNowMs === 'number' && this.clockSamples.length === 0) {
      // Initial rough offset before first RTT/2 pong arrives
      const roughOffset = msg.serverNowMs - Date.now();
      this.serverOffsetMs =
        this.serverOffsetMs === 0 ? roughOffset : this.serverOffsetMs * 0.7 + roughOffset * 0.3;
    }

    switch (type) {
      case 'room_list':
        if (Array.isArray(msg.rooms)) {
          this.callbacks.onRoomList(msg.rooms as PublicRoomSummary[]);
        }
        return;

      case 'joined_room':
        if (typeof msg.assignedPlayerId === 'string' && msg.assignedPlayerId) {
          this.sessionPlayerId = msg.assignedPlayerId;
        }
        if (typeof msg.netSlot === 'number') {
          this.localNetSlot = msg.netSlot;
          this.p2p.setLocalIdentity(this.sessionPlayerId, this.localNetSlot);
        }
        return;

      case 'left_room':
        this.clearPendingReady();
        this.room = null;
        this.p2p.closeAll();
        this.slotToPlayerId.clear();
        this.clearRemoteRacers();
        this.callbacks.onLeftRoom();
        return;

      case 'rtc_signal':
        if (typeof msg.fromPlayerId === 'string' && msg.signal) {
          void this.p2p.handleSignal(msg.fromPlayerId, msg.signal);
        }
        return;

      case 'room_state':
        if (msg.room) {
          this.setEntry(null);
          const snap = this.normalizeRoomSnapshot(msg.room as RoomSnapshot);
          const entering = this.room?.code !== snap.code;
          this.room = snap;
          if (this.lastJoinCredentials) {
            this.lastJoinCredentials = {
              ...this.lastJoinCredentials,
              code: snap.code,
            };
          }
          this.pruneDisconnectedRacers(snap);
          this.syncRoomRosterAndP2P(snap);
          this.callbacks.onRoomState(snap, entering);
        }
        return;

      case 'race_countdown':
        if (msg.room) {
          const snap = this.normalizeRoomSnapshot(msg.room as RoomSnapshot);
          this.room = snap;
          this.pruneDisconnectedRacers(snap);
          this.syncRoomRosterAndP2P(snap);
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
          const snap = this.normalizeRoomSnapshot(msg.room as RoomSnapshot);
          this.room = snap;
          this.syncRoomRosterAndP2P(snap);
          this.callbacks.onRaceGo(snap);
        }
        return;

      case 'remote_state': {
        const pid = String(msg.playerId || '');
        if (!pid || pid === this.sessionPlayerId) return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;

        const rawPoints: number[] = [];
        if (Array.isArray(msg.p)) {
          for (let i = 0; i + 1 < msg.p.length; i += 2) {
            const ax = Number(msg.p[i]);
            const ay = Number(msg.p[i + 1]);
            if (Number.isFinite(ax) && Number.isFinite(ay)) {
              rawPoints.push(ax, ay);
            }
          }
        }
        const rawRs = Number(msg.rs);
        const ropeState: WireRopeState =
          rawRs === 1 || rawRs === 2 || rawRs === 3
            ? rawRs
            : rawPoints.length >= 2
              ? 2
              : 0;
        const anchors: Vec2[] = [];
        let ropeTip: Vec2 | null = null;
        if (ropeState === 2) {
          for (let i = 0; i + 1 < rawPoints.length; i += 2) {
            anchors.push({ x: rawPoints[i], y: rawPoints[i + 1] });
          }
        } else if ((ropeState === 1 || ropeState === 3) && rawPoints.length >= 2) {
          ropeTip = { x: rawPoints[0], y: rawPoints[1] };
        }

        const now = performance.now();
        const rawCt = Number(msg.ct);
        const rawTs = Number(msg.ts);
        const senderTimeMs =
          Number.isFinite(rawCt) && rawCt >= 0
            ? rawCt
            : Number.isFinite(rawTs) && rawTs > 0
              ? rawTs
              : now;

        const snapshot: RemoteSnapshot = {
          senderTimeMs,
          recvTimeMs: now,
          x,
          y,
          vx: Number.isFinite(Number(msg.vx)) ? Number(msg.vx) : 0,
          vy: Number.isFinite(Number(msg.vy)) ? Number(msg.vy) : 0,
          facing: msg.f === -1 ? -1 : 1,
          isRolling: msg.r === 1,
          spinAngle: Number.isFinite(Number(msg.a)) ? Number(msg.a) : 0,
          anchors,
          ropeState,
          ropeTip,
          checkpointId: Number(msg.cp) || 0,
          progress: Number(msg.prog) || 0,
        };

        const existingInterp = this.remoteInterpolators.get(pid);
        if (existingInterp) {
          existingInterp.pushSnapshot(snapshot);
        } else {
          const interp = new RemoteRacerInterpolator(pid, snapshot);
          this.remoteInterpolators.set(pid, interp);
          this.remoteRacers.set(pid, interp.state);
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
          fireServerMs: typeof msg.fireServerMs === 'number' ? msg.fireServerMs : undefined,
        });
        return;

      case 'terrain_crater':
        this.callbacks.onTerrainCrater({
          id: String(msg.id || ''),
          seq: typeof msg.seq === 'number' ? msg.seq : undefined,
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

      case 'room_nudge': {
        const kind = msg.kind === 'ready_up' ? 'ready_up' : msg.kind === 'start_now' ? 'start_now' : null;
        if (!kind) return;
        this.callbacks.onRoomNudge?.({
          kind,
          fromPlayerId: String(msg.fromPlayerId || ''),
          fromNickname: String(msg.fromNickname || '团子'),
          fromColorHex: String(msg.fromColorHex || '#FFE066'),
          targetPlayerId: String(msg.targetPlayerId || ''),
          targetNickname: String(msg.targetNickname || '团子'),
          sentAtMs: Number(msg.sentAtMs) || Date.now(),
        });
        return;
      }

      case 'player_left':
        this.callbacks.onPlayerLeft(String(msg.nickname || '一名选手'));
        return;

      case 'room_error':
        this.setEntry(null);
        if (!this.room) {
          this.lastJoinCredentials = null;
          this.cancelReconnect();
        }
        this.callbacks.onError(String(msg.message || '房间操作失败'), String(msg.code || ''));
        return;
    }
  }
}
