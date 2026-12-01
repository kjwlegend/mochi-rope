import {
  PKT_P2P_PING,
  PKT_P2P_PONG,
  decodeP2PPing,
  encodeP2PPing,
} from '../../shared/netCodec';

export type RtcSignalPayload =
  | { kind: 'offer'; sdp: RTCSessionDescriptionInit }
  | { kind: 'answer'; sdp: RTCSessionDescriptionInit }
  | { kind: 'ice'; candidate: RTCIceCandidateInit };

export interface PeerLinkLike {
  localDescription: RTCSessionDescriptionInit | null;
  remoteDescription: RTCSessionDescriptionInit | null;
  connectionState: string;
  iceConnectionState: string;
  onicecandidate: ((ev: { candidate: RTCIceCandidate | RTCIceCandidateInit | null }) => void) | null;
  ondatachannel: ((ev: { channel: DataChannelLike }) => void) | null;
  onconnectionstatechange: (() => void) | null;
  oniceconnectionstatechange: (() => void) | null;
  createDataChannel(label: string, init?: RTCDataChannelInit): DataChannelLike;
  createOffer(): Promise<RTCSessionDescriptionInit>;
  createAnswer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(desc: RTCSessionDescriptionInit): Promise<void>;
  setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void>;
  addIceCandidate(candidate: RTCIceCandidateInit): Promise<void>;
  close(): void;
}

export interface DataChannelLike {
  label: string;
  readyState: string;
  binaryType: BinaryType;
  bufferedAmount: number;
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  send(data: ArrayBuffer | ArrayBufferView): void;
  close(): void;
}

export interface P2PTransportCallbacks {
  onSignal: (targetPlayerId: string, signal: RtcSignalPayload) => void;
  onBinaryPacket: (fromPlayerId: string, payload: Uint8Array) => void;
  onOpenPeersChanged: (openPeerIds: string[]) => void;
}

export interface P2PTransportOptions {
  iceServers?: RTCIceServer[];
  peerFactory?: (config: RTCConfiguration) => PeerLinkLike;
  nowFn?: () => number;
}

interface PeerEntry {
  peerId: string;
  pc: PeerLinkLike;
  dc: DataChannelLike | null;
  isInitiator: boolean;
  isOpen: boolean;
  remoteDescSet: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  rttMs: number | null;
  lastRxMs: number;
  retryCount: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.miwifi.com:3478' },
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

const MAX_P2P_BUFFERED_BYTES = 2048;
const P2P_PING_INTERVAL_MS = 2000;
const P2P_STALE_TIMEOUT_MS = 7500;
const MAX_RETRY_ATTEMPTS = 2;

/**
 * Full-mesh WebRTC Unreliable UDP DataChannel transport (`ordered: false, maxRetransmits: 0`):
 * - Punches directly peer-to-peer (1-3ms on LAN, 15-40ms Mainland-to-Mainland) bypassing cross-border TCP relay
 * - Zero TCP head-of-line blocking: dropped position frames are skipped, next 30Hz frame arrives cleanly
 * - Measures direct P2P RTT via 10-byte binary ping/pong probes and detects silent NAT drops
 * - Seamlessly yields back to WebSocket relay whenever a peer cannot punch through symmetric NAT
 */
export class P2PTransport {
  private peers = new Map<string, PeerEntry>();
  private localPlayerId = '';
  private localNetSlot = 0;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private readonly iceServers: RTCIceServer[];
  private readonly peerFactory: ((config: RTCConfiguration) => PeerLinkLike) | null;
  private readonly nowFn: () => number;
  private lastReportedOpenKey = '';

  constructor(
    private readonly callbacks: P2PTransportCallbacks,
    options: P2PTransportOptions = {}
  ) {
    this.iceServers = options.iceServers ?? DEFAULT_ICE_SERVERS;
    this.nowFn = options.nowFn ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.peerFactory =
      options.peerFactory ??
      (typeof RTCPeerConnection !== 'undefined'
        ? (cfg) => new RTCPeerConnection(cfg) as unknown as PeerLinkLike
        : null);
  }

  get supported(): boolean {
    return this.peerFactory !== null;
  }

  setLocalIdentity(playerId: string, netSlot: number): void {
    this.localPlayerId = playerId;
    this.localNetSlot = netSlot;
  }

  /**
   * Reconciles active peer connections against the authoritative room roster.
   */
  syncPeers(localPlayerId: string, localNetSlot: number, remotePlayerIds: string[]): void {
    this.localPlayerId = localPlayerId;
    this.localNetSlot = localNetSlot;
    if (!this.peerFactory || !localPlayerId) return;

    const targetSet = new Set(remotePlayerIds.filter((id) => id && id !== localPlayerId));

    // Tear down peers that left the room
    for (const [peerId] of this.peers) {
      if (!targetSet.has(peerId)) {
        this.closePeer(peerId);
      }
    }

    // Create peer connections for newcomers
    for (const peerId of targetSet) {
      if (!this.peers.has(peerId)) {
        this.createPeer(peerId, 0);
      }
    }

    if (this.peers.size > 0) {
      this.startPingLoop();
    } else {
      this.stopPingLoop();
    }
    this.emitOpenPeersIfChanged();
  }

  async handleSignal(fromPlayerId: string, rawSignal: unknown): Promise<void> {
    if (!this.peerFactory || !this.localPlayerId || !fromPlayerId || fromPlayerId === this.localPlayerId) {
      return;
    }
    if (!rawSignal || typeof rawSignal !== 'object') return;
    const sig = rawSignal as Partial<RtcSignalPayload>;

    let entry = this.peers.get(fromPlayerId);
    if (!entry) {
      entry = this.createPeer(fromPlayerId, 0, false);
      if (!entry) return;
    }

    try {
      if (sig.kind === 'offer' && sig.sdp) {
        // Handle offer glare safely: if both somehow initiated, lexicographically larger ID yields
        if (entry.pc.localDescription && !entry.remoteDescSet && this.localPlayerId < fromPlayerId) {
          return;
        }
        await entry.pc.setRemoteDescription(sig.sdp);
        entry.remoteDescSet = true;
        await this.flushPendingCandidates(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        this.callbacks.onSignal(fromPlayerId, { kind: 'answer', sdp: answer });
      } else if (sig.kind === 'answer' && sig.sdp) {
        if (!entry.remoteDescSet) {
          await entry.pc.setRemoteDescription(sig.sdp);
          entry.remoteDescSet = true;
          await this.flushPendingCandidates(entry);
        }
      } else if (sig.kind === 'ice' && sig.candidate) {
        if (entry.remoteDescSet) {
          await entry.pc.addIceCandidate(sig.candidate);
        } else {
          entry.pendingCandidates.push(sig.candidate);
        }
      }
    } catch {
      // Signaling race or unsupported ICE candidate: safe to ignore, WS fallback remains active
    }
  }

  /**
   * Broadcasts a compact binary packet directly over all open unreliable UDP DataChannels.
   * Returns the number of peers that received the packet directly over P2P UDP.
   */
  broadcastBinary(payload: Uint8Array): number {
    let sentCount = 0;
    for (const entry of this.peers.values()) {
      if (!entry.isOpen || !entry.dc || entry.dc.readyState !== 'open') continue;
      if (entry.dc.bufferedAmount > MAX_P2P_BUFFERED_BYTES) continue;
      try {
        entry.dc.send(payload);
        sentCount++;
      } catch {
        this.markPeerClosed(entry);
      }
    }
    return sentCount;
  }

  getOpenPeerIds(): string[] {
    const out: string[] = [];
    for (const entry of this.peers.values()) {
      if (entry.isOpen && entry.dc && entry.dc.readyState === 'open') {
        out.push(entry.peerId);
      }
    }
    out.sort();
    return out;
  }

  getPeerCount(): number {
    return this.peers.size;
  }

  getAverageRttMs(): number | null {
    let sum = 0;
    let count = 0;
    for (const entry of this.peers.values()) {
      if (entry.isOpen && entry.rttMs !== null) {
        sum += entry.rttMs;
        count++;
      }
    }
    return count > 0 ? Math.round(sum / count) : null;
  }

  isPeerOpen(peerId: string): boolean {
    const entry = this.peers.get(peerId);
    return Boolean(entry && entry.isOpen && entry.dc && entry.dc.readyState === 'open');
  }

  closeAll(): void {
    this.stopPingLoop();
    for (const peerId of [...this.peers.keys()]) {
      this.closePeer(peerId);
    }
    this.emitOpenPeersIfChanged();
  }

  private createPeer(peerId: string, retryCount: number, allowOffer = true): PeerEntry | undefined {
    if (!this.peerFactory) return undefined;
    const isInitiator = this.localPlayerId < peerId;
    let pc: PeerLinkLike;
    try {
      pc = this.peerFactory({ iceServers: this.iceServers });
    } catch {
      return undefined;
    }

    const entry: PeerEntry = {
      peerId,
      pc,
      dc: null,
      isInitiator,
      isOpen: false,
      remoteDescSet: false,
      pendingCandidates: [],
      rttMs: null,
      lastRxMs: this.nowFn(),
      retryCount,
      retryTimer: null,
    };
    this.peers.set(peerId, entry);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      const cand: RTCIceCandidateInit =
        typeof (ev.candidate as RTCIceCandidate).toJSON === 'function'
          ? (ev.candidate as RTCIceCandidate).toJSON()
          : (ev.candidate as RTCIceCandidateInit);
      this.callbacks.onSignal(peerId, { kind: 'ice', candidate: cand });
    };

    pc.ondatachannel = (ev) => {
      this.attachDataChannel(entry, ev.channel);
    };

    const handleStateChange = () => {
      const st = pc.connectionState || pc.iceConnectionState;
      if (st === 'failed' || st === 'closed') {
        this.markPeerClosed(entry);
        this.scheduleRetry(entry);
      } else if (st === 'disconnected') {
        this.markPeerClosed(entry);
      }
    };
    pc.onconnectionstatechange = handleStateChange;
    pc.oniceconnectionstatechange = handleStateChange;

    if (isInitiator && allowOffer) {
      const dc = pc.createDataChannel('mochi-udp', {
        ordered: false,
        maxRetransmits: 0,
      });
      this.attachDataChannel(entry, dc);
      void pc
        .createOffer()
        .then(async (offer) => {
          if (this.peers.get(peerId) !== entry) return;
          await pc.setLocalDescription(offer);
          this.callbacks.onSignal(peerId, { kind: 'offer', sdp: offer });
        })
        .catch(() => {
          this.scheduleRetry(entry);
        });
    }

    return entry;
  }

  private attachDataChannel(entry: PeerEntry, dc: DataChannelLike): void {
    entry.dc = dc;
    dc.binaryType = 'arraybuffer';

    const onOpen = () => {
      if (this.peers.get(entry.peerId) !== entry) return;
      entry.isOpen = true;
      entry.lastRxMs = this.nowFn();
      this.emitOpenPeersIfChanged();
      // Immediately probe direct P2P RTT on channel open
      this.sendP2PPing(entry);
    };

    dc.onopen = onOpen;
    dc.onclose = () => {
      this.markPeerClosed(entry);
    };
    dc.onerror = () => {
      this.markPeerClosed(entry);
    };
    dc.onmessage = (ev) => {
      if (this.peers.get(entry.peerId) !== entry) return;
      entry.lastRxMs = this.nowFn();
      const bytes = this.normalizeBinary(ev.data);
      if (!bytes || bytes.byteLength === 0) return;

      const opcode = bytes[0];
      if (opcode === PKT_P2P_PING || opcode === PKT_P2P_PONG) {
        const probe = decodeP2PPing(bytes);
        if (!probe) return;
        if (probe.opcode === PKT_P2P_PING) {
          if (entry.dc && entry.dc.readyState === 'open') {
            try {
              entry.dc.send(encodeP2PPing(PKT_P2P_PONG, this.localNetSlot, probe.sentMs));
            } catch {
              // ignore
            }
          }
        } else {
          const sampleRtt = Math.max(0.5, this.nowFn() - probe.sentMs);
          if (sampleRtt < 2000) {
            entry.rttMs =
              entry.rttMs === null ? sampleRtt : entry.rttMs * 0.65 + sampleRtt * 0.35;
          }
        }
        return;
      }

      this.callbacks.onBinaryPacket(entry.peerId, bytes);
    };

    if (dc.readyState === 'open') {
      onOpen();
    }
  }

  private normalizeBinary(data: unknown): Uint8Array | null {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    return null;
  }

  private async flushPendingCandidates(entry: PeerEntry): Promise<void> {
    while (entry.pendingCandidates.length > 0) {
      const cand = entry.pendingCandidates.shift()!;
      try {
        await entry.pc.addIceCandidate(cand);
      } catch {
        // ignore invalid candidate
      }
    }
  }

  private markPeerClosed(entry: PeerEntry): void {
    if (!entry.isOpen) return;
    entry.isOpen = false;
    entry.rttMs = null;
    this.emitOpenPeersIfChanged();
  }

  private scheduleRetry(entry: PeerEntry): void {
    if (this.peers.get(entry.peerId) !== entry) return;
    if (!entry.isInitiator || entry.retryCount >= MAX_RETRY_ATTEMPTS) return;
    if (entry.retryTimer !== null) return;

    const nextRetry = entry.retryCount + 1;
    const delayMs = nextRetry === 1 ? 2500 : 6000;
    const peerId = entry.peerId;
    entry.retryTimer = setTimeout(() => {
      if (this.peers.get(peerId) !== entry) return;
      this.closePeer(peerId);
      this.createPeer(peerId, nextRetry, true);
    }, delayMs);
  }

  private closePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    if (entry.retryTimer !== null) {
      clearTimeout(entry.retryTimer);
      entry.retryTimer = null;
    }
    this.peers.delete(peerId);
    entry.isOpen = false;
    try {
      entry.dc?.close();
    } catch {
      // ignore
    }
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
  }

  private sendP2PPing(entry: PeerEntry): void {
    if (!entry.isOpen || !entry.dc || entry.dc.readyState !== 'open') return;
    try {
      entry.dc.send(encodeP2PPing(PKT_P2P_PING, this.localNetSlot, this.nowFn()));
    } catch {
      this.markPeerClosed(entry);
    }
  }

  private startPingLoop(): void {
    if (this.pingTimer !== null) return;
    this.pingTimer = setInterval(() => {
      const now = this.nowFn();
      for (const entry of this.peers.values()) {
        if (!entry.isOpen) continue;
        if (now - entry.lastRxMs > P2P_STALE_TIMEOUT_MS) {
          this.markPeerClosed(entry);
          this.scheduleRetry(entry);
          continue;
        }
        this.sendP2PPing(entry);
      }
    }, P2P_PING_INTERVAL_MS);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private emitOpenPeersIfChanged(): void {
    const ids = this.getOpenPeerIds();
    const key = ids.join(',');
    if (key === this.lastReportedOpenKey) return;
    this.lastReportedOpenKey = key;
    this.callbacks.onOpenPeersChanged(ids);
  }
}
