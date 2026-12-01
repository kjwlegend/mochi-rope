import { describe, expect, it } from 'vitest';
import {
  PKT_P2P_PING,
  PKT_P2P_PONG,
  decodeP2PPing,
  decodePlayerStateBinary,
  decodeWorldBatchBinary,
  encodeP2PPing,
  encodePlayerStateBinary,
  encodeWorldBatchBinary,
} from '../../../shared/netCodec';
import type { BinaryPlayerState } from '../../../shared/netCodec';
import { P2PTransport } from '../P2PTransport';
import type { DataChannelLike, PeerLinkLike, RtcSignalPayload } from '../P2PTransport';
import { PredictionBuffer } from '../PredictionBuffer';
import { RemoteRacerInterpolator } from '../RemoteInterpolator';

/** Minimal deterministic in-memory WebRTC PeerConnection pair for unit testing P2P UDP mesh */
class MockDataChannel implements DataChannelLike {
  readyState = 'connecting';
  binaryType: BinaryType = 'arraybuffer';
  bufferedAmount = 0;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  peer: MockDataChannel | null = null;
  lastInit?: RTCDataChannelInit;

  constructor(readonly label: string, init?: RTCDataChannelInit) {
    this.lastInit = init;
  }

  openPair(): void {
    this.readyState = 'open';
    this.onopen?.();
    if (this.peer) {
      this.peer.readyState = 'open';
      this.peer.onopen?.();
    }
  }

  send(data: ArrayBuffer | ArrayBufferView): void {
    if (this.readyState !== 'open') throw new Error('channel not open');
    const copy =
      data instanceof ArrayBuffer
        ? data.slice(0)
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer;
    this.peer?.onmessage?.({ data: copy });
  }

  close(): void {
    if (this.readyState === 'closed') return;
    this.readyState = 'closed';
    this.onclose?.();
    if (this.peer && this.peer.readyState !== 'closed') {
      this.peer.readyState = 'closed';
      this.peer.onclose?.();
    }
  }
}

class MockPeerLink implements PeerLinkLike {
  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  connectionState = 'new';
  iceConnectionState = 'new';
  onicecandidate: ((ev: { candidate: RTCIceCandidate | RTCIceCandidateInit | null }) => void) | null = null;
  ondatachannel: ((ev: { channel: DataChannelLike }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  addedCandidates: RTCIceCandidateInit[] = [];
  createdChannels: MockDataChannel[] = [];
  remotePeer: MockPeerLink | null = null;

  createDataChannel(label: string, init?: RTCDataChannelInit): DataChannelLike {
    const ch = new MockDataChannel(label, init);
    this.createdChannels.push(ch);
    return ch;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'offer', sdp: 'v=0 mock-offer' };
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'answer', sdp: 'v=0 mock-answer' };
  }

  async setLocalDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    this.localDescription = desc;
    // Emit a mock local ICE candidate right away
    this.onicecandidate?.({ candidate: { candidate: 'candidate:host 1 udp 127.0.0.1 50000 typ host' } });
  }

  async setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    this.remoteDescription = desc;
    // When answer finishes on initiator, establish linked MockDataChannel on responder!
    if (desc.type === 'answer' && this.remotePeer && this.createdChannels.length > 0) {
      const localDc = this.createdChannels[0];
      const remoteDc = new MockDataChannel(localDc.label, localDc.lastInit);
      localDc.peer = remoteDc;
      remoteDc.peer = localDc;
      this.remotePeer.ondatachannel?.({ channel: remoteDc });
      localDc.openPair();
    }
  }

  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.remoteDescription) throw new Error('remoteDescription not set');
    this.addedCandidates.push(candidate);
  }

  close(): void {
    this.connectionState = 'closed';
    this.iceConnectionState = 'closed';
    for (const ch of this.createdChannels) {
      ch.close();
    }
  }
}

describe('Shared Binary NetCodec', () => {
  it('round-trips single player state including shooting tip and multi-corner rope anchors', () => {
    const attached: BinaryPlayerState = {
      slot: 3,
      ct: 987654,
      x: 4215.4,
      y: -120.5,
      vx: 742,
      vy: -388,
      facing: -1,
      isRolling: true,
      spinAngle: 14.32,
      checkpointId: 4,
      progress: 0.785,
      ropeState: 2,
      points: [4100.2, 200.8, 4160.5, 255.1],
    };

    const bin = encodePlayerStateBinary(attached);
    expect(bin.byteLength).toBe(1 + 23 + 2 * 8); // 40 bytes vs ~200B JSON!

    const dec = decodePlayerStateBinary(bin);
    expect(dec).not.toBeNull();
    expect(dec!.slot).toBe(3);
    expect(dec!.ct).toBe(987654);
    expect(dec!.x).toBeCloseTo(4215.4, 1);
    expect(dec!.y).toBeCloseTo(-120.5, 1);
    expect(dec!.vx).toBe(742);
    expect(dec!.vy).toBe(-388);
    expect(dec!.facing).toBe(-1);
    expect(dec!.isRolling).toBe(true);
    expect(dec!.spinAngle).toBeCloseTo(14.32, 2);
    expect(dec!.checkpointId).toBe(4);
    expect(dec!.progress).toBeCloseTo(0.785, 2);
    expect(dec!.ropeState).toBe(2);
    expect(dec!.points).toEqual([4100.2, 200.8, 4160.5, 255.1]);

    // Shooting rope tip (ropeState = 1)
    const shooting: BinaryPlayerState = {
      ...attached,
      ropeState: 1,
      points: [4350.0, 140.5],
    };
    const decShoot = decodePlayerStateBinary(encodePlayerStateBinary(shooting))!;
    expect(decShoot.ropeState).toBe(1);
    expect(decShoot.points).toEqual([4350.0, 140.5]);
  });

  it('packs an 8-player batched world tick under 260 bytes and round-trips P2P pings', () => {
    const states: BinaryPlayerState[] = Array.from({ length: 7 }, (_, i) => ({
      slot: i + 1,
      ct: 5000 + i * 10,
      x: 300 + i * 150,
      y: 400 + i * 20,
      vx: 220,
      vy: -60,
      facing: i % 2 === 0 ? 1 : -1,
      isRolling: false,
      spinAngle: 0,
      checkpointId: i,
      progress: i / 10,
      ropeState: i % 2 === 0 ? 2 : 0,
      points: i % 2 === 0 ? [320 + i * 150, 280] : [],
    }));

    const batchBin = encodeWorldBatchBinary(420, states);
    expect(batchBin.byteLength).toBeLessThan(260);
    const decoded = decodeWorldBatchBinary(batchBin)!;
    expect(decoded.serverTick).toBe(420);
    expect(decoded.states.length).toBe(7);
    expect(decoded.states[6].slot).toBe(7);

    const ping = encodeP2PPing(PKT_P2P_PING, 2, 12345.67);
    expect(ping.byteLength).toBe(10);
    const decPing = decodeP2PPing(ping)!;
    expect(decPing.opcode).toBe(PKT_P2P_PING);
    expect(decPing.slot).toBe(2);
    expect(decPing.sentMs).toBeCloseTo(12345.67, 2);

    const pong = decodeP2PPing(encodeP2PPing(PKT_P2P_PONG, 2, 12345.67))!;
    expect(pong.opcode).toBe(PKT_P2P_PONG);
  });
});

describe('P2PTransport (WebRTC Unreliable UDP Mesh + Fallback)', () => {
  it('establishes unreliable UDP DataChannel via signaling, exchanges binary states, measures RTT, and falls back on close', async () => {
    const linkA = new MockPeerLink();
    const linkB = new MockPeerLink();
    linkA.remotePeer = linkB;
    linkB.remotePeer = linkA;

    let clockMs = 1000;
    const signalsToB: RtcSignalPayload[] = [];
    const signalsToA: RtcSignalPayload[] = [];
    const rxOnB: Uint8Array[] = [];
    const openHistoryA: string[][] = [];

    const transportA = new P2PTransport(
      {
        onSignal: (_target, sig) => signalsToB.push(sig),
        onBinaryPacket: () => {},
        onOpenPeersChanged: (ids) => openHistoryA.push(ids),
      },
      { peerFactory: () => linkA, nowFn: () => clockMs }
    );

    const transportB = new P2PTransport(
      {
        onSignal: (_target, sig) => signalsToA.push(sig),
        onBinaryPacket: (_from, payload) => rxOnB.push(payload),
        onOpenPeersChanged: () => {},
      },
      { peerFactory: () => linkB, nowFn: () => clockMs + 14 }
    );

    // Deterministic initiator: 'p_alpha' < 'p_beta'
    transportA.syncPeers('p_alpha', 0, ['p_beta']);
    transportB.syncPeers('p_beta', 1, ['p_alpha']);

    // Wait a microtask for offer creation
    await Promise.resolve();
    await Promise.resolve();

    expect(linkA.createdChannels[0].lastInit).toEqual({ ordered: false, maxRetransmits: 0 });
    expect(signalsToB.some((s) => s.kind === 'offer')).toBe(true);

    // Deliver ICE before offer on B to test early ICE candidate queuing!
    const iceSig = signalsToB.find((s) => s.kind === 'ice')!;
    const offerSig = signalsToB.find((s) => s.kind === 'offer')!;
    await transportB.handleSignal('p_alpha', iceSig);
    await transportB.handleSignal('p_alpha', offerSig);
    expect(linkB.addedCandidates.length).toBe(1);

    // Deliver B's answer + ICE back to A
    for (const sig of signalsToA) {
      clockMs += 9;
      await transportA.handleSignal('p_beta', sig);
    }

    expect(transportA.isPeerOpen('p_beta')).toBe(true);
    expect(transportB.isPeerOpen('p_alpha')).toBe(true);
    expect(openHistoryA[openHistoryA.length - 1]).toEqual(['p_beta']);

    // Direct binary state broadcast over P2P UDP
    const pkt = encodePlayerStateBinary({
      slot: 0,
      ct: 555,
      x: 612.5,
      y: 340.0,
      vx: 310,
      vy: -40,
      facing: 1,
      isRolling: false,
      spinAngle: 0,
      checkpointId: 1,
      progress: 0.3,
      ropeState: 1,
      points: [720, 210],
    });
    expect(transportA.broadcastBinary(pkt)).toBe(1);
    expect(rxOnB.length).toBe(1);
    const decodedOnB = decodePlayerStateBinary(rxOnB[0])!;
    expect(decodedOnB.x).toBe(612.5);
    expect(decodedOnB.ropeState).toBe(1);
    expect(decodedOnB.points).toEqual([720, 210]);

    // Simulate DataChannel disconnect -> notifies caller so WS relay fallback kicks in immediately!
    linkA.createdChannels[0].close();
    expect(transportA.isPeerOpen('p_beta')).toBe(false);
    expect(openHistoryA[openHistoryA.length - 1]).toEqual([]);

    transportA.closeAll();
    transportB.closeAll();
  });

  it('uses domestic-only STUN on initial attempt and demotes hairpinned P2P slower than WS relay', async () => {
    const seenIceConfigs: RTCConfiguration[] = [];
    const linkA = new MockPeerLink();
    const linkB = new MockPeerLink();
    linkA.remotePeer = linkB;
    linkB.remotePeer = linkA;

    let clockMs = 1000;
    let relayRttMs: number | null = 300;
    const signalsToB: RtcSignalPayload[] = [];
    const signalsToA: RtcSignalPayload[] = [];
    const openChangesA: string[][] = [];

    // MockDataChannel with controllable simulated pong delay to test RTT-aware demotion!
    let simulatedPongDelayMs = 680;
    const transportA = new P2PTransport(
      {
        onSignal: (_t, sig) => signalsToB.push(sig),
        onBinaryPacket: () => {},
        onOpenPeersChanged: (ids) => openChangesA.push(ids),
      },
      {
        peerFactory: (cfg) => {
          seenIceConfigs.push(cfg);
          return linkA;
        },
        nowFn: () => clockMs,
        getRelayRttMs: () => relayRttMs,
      }
    );
    const transportB = new P2PTransport(
      {
        onSignal: (_t, sig) => signalsToA.push(sig),
        onBinaryPacket: () => {},
        onOpenPeersChanged: () => {},
      },
      {
        peerFactory: () => linkB,
        nowFn: () => clockMs,
      }
    );

    transportA.syncPeers('p_a', 0, ['p_b']);
    transportB.syncPeers('p_b', 1, ['p_a']);
    await Promise.resolve();
    await Promise.resolve();

    // Primary attempt must ONLY use domestic STUN (zero Google/Cloudflare split-tunnel poisoning!)
    const primaryUrls = (seenIceConfigs[0]?.iceServers ?? []).flatMap((s) =>
      Array.isArray(s.urls) ? s.urls : [s.urls]
    );
    expect(primaryUrls.every((u) => !u.includes('google') && !u.includes('cloudflare'))).toBe(true);

    for (const sig of signalsToB) await transportB.handleSignal('p_a', sig);
    for (const sig of signalsToA) await transportA.handleSignal('p_b', sig);
    expect(transportA.isPeerOpen('p_b')).toBe(true);

    // Simulate a hairpinned 680ms P2P pong arriving while WS relay is 300ms -> must demote to WS!
    const dcA = linkA.createdChannels[0];
    const pingSentAt = clockMs;
    clockMs += simulatedPongDelayMs;
    dcA.onmessage?.({ data: encodeP2PPing(PKT_P2P_PONG, 1, pingSentAt).buffer });

    expect(transportA.isPeerOpen('p_b')).toBe(false);
    expect(transportA.getOpenPeerIds()).toEqual([]);
    expect(openChangesA[openChangesA.length - 1]).toEqual([]);

    // Simulate network recovering to direct 20ms P2P RTT -> auto-promotes back to P2P UDP!
    for (let i = 0; i < 6; i++) {
      const t0 = clockMs;
      clockMs += 20;
      dcA.onmessage?.({ data: encodeP2PPing(PKT_P2P_PONG, 1, t0).buffer });
    }
    expect(transportA.isPeerOpen('p_b')).toBe(true);
    expect(transportA.getOpenPeerIds()).toEqual(['p_b']);

    // If WS relay suddenly improves to 10ms (below smoothed P2P RTT ~70ms), reevaluateRouting() cleanly demotes slower P2P
    relayRttMs = 10;
    transportA.reevaluateRouting();
    expect(transportA.getOpenPeerIds()).toEqual([]);

    transportA.closeAll();
    transportB.closeAll();
  });

  it('smoothly interpolates flying ropeTip during shooting state in RemoteRacerInterpolator', () => {
    const interp = new RemoteRacerInterpolator('p_shoot', {
      senderTimeMs: 0,
      recvTimeMs: 40,
      x: 100,
      y: 200,
      vx: 0,
      vy: 0,
      facing: 1,
      isRolling: false,
      spinAngle: 0,
      anchors: [],
      ropeState: 1,
      ropeTip: { x: 140, y: 160 },
      checkpointId: 0,
      progress: 0.1,
    });
    interp.pushSnapshot({
      senderTimeMs: 40,
      recvTimeMs: 80,
      x: 100,
      y: 200,
      vx: 0,
      vy: 0,
      facing: 1,
      isRolling: false,
      spinAngle: 0,
      anchors: [],
      ropeState: 1,
      ropeTip: { x: 220, y: 80 },
      checkpointId: 0,
      progress: 0.1,
    });

    // Step display forward by 110ms (past the 90ms warm-up buffer to midpoint t ~ 20ms)
    for (let f = 1; f <= 6; f++) {
      const tNow = 40 + f * (110 / 6);
      interp.step(110 / 6000, tNow);
    }
    expect(interp.state.ropeState).toBe(1);
    expect(interp.state.ropeTip).not.toBeNull();
    expect(interp.state.ropeTip!.x).toBeGreaterThan(150);
    expect(interp.state.ropeTip!.x).toBeLessThan(210);
  });
});

describe('PredictionBuffer (Battle Mode Client-Side Prediction & Reconciliation)', () => {
  it('skips reconciliation when server matches, and replays unacked inputs smoothly on knockback correction', () => {
    interface SimpleInput {
      ax: number;
    }
    const stepSim = (s: { pos: { x: number; y: number }; vel: { x: number; y: number } }, inp: SimpleInput, dt: number) => {
      s.vel.x += inp.ax * dt;
      s.pos.x += s.vel.x * dt;
    };

    const buf = new PredictionBuffer<SimpleInput>({ errorThresholdPx: 1.5 });
    const live = { pos: { x: 0, y: 0 }, vel: { x: 100, y: 0 } };
    const dt = 1 / 60;

    // Predict 6 frames forward locally (seq 1..6)
    for (let i = 0; i < 6; i++) {
      stepSim(live, { ax: 120 }, dt);
      buf.record(dt, { ax: 120 }, live);
    }

    // 1. Server confirms seq=2 accurately -> zero correction
    const exactCheck = { pos: { x: 0, y: 0 }, vel: { x: 100, y: 0 } };
    stepSim(exactCheck, { ax: 120 }, dt);
    stepSim(exactCheck, { ax: 120 }, dt);
    const r1 = buf.reconcile(2, exactCheck, live, stepSim);
    expect(r1.corrected).toBe(false);
    expect(buf.pendingCount).toBe(4); // seq 3..6 remain

    // 2. Server reports enemy explosion knockback at seq=3 (+40px shift, +250 px/s velocity impulse)
    const knockState = {
      pos: { x: exactCheck.pos.x + 40, y: 0 },
      vel: { x: exactCheck.vel.x + 250, y: -120 },
    };
    const r2 = buf.reconcile(3, knockState, live, stepSim);
    expect(r2.corrected).toBe(true);
    expect(r2.replayedFrames).toBe(3); // replayed seq 4, 5, 6!
    expect(r2.finalPos.x).toBeGreaterThan(live.pos.x + 40);
    // Visual offset absorbs the snap so rendering glides smoothly instead of jumping
    expect(Math.abs(buf.visualOffset.x)).toBeGreaterThan(35);

    const beforeDecay = Math.abs(buf.visualOffset.x);
    buf.stepVisualOffset(0.1);
    expect(Math.abs(buf.visualOffset.x)).toBeLessThan(beforeDecay * 0.35);
  });
});
