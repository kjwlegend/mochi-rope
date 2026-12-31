import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PKT_WORLD_BATCH,
  decodeWorldBatchBinary,
  encodePlayerStateBinary,
} from '../../shared/netCodec';
import { attachWsServer } from '../wsServer';
import { RoomManager } from '../roomManager';

interface TestClient {
  ws: WebSocket;
  queue: Record<string, unknown>[];
  binQueue: Uint8Array[];
  nextMsg: (predicate?: (m: Record<string, unknown>) => boolean, timeoutMs?: number) => Promise<Record<string, unknown>>;
  nextBinary: (timeoutMs?: number) => Promise<Uint8Array>;
  send: (payload: unknown) => void;
  sendBin: (payload: Uint8Array) => void;
  close: () => void;
}

const cleanupFns: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanupFns.length > 0) {
    const fn = cleanupFns.pop()!;
    await fn();
  }
});

async function startTestRoomServer() {
  const manager = new RoomManager();
  const server = http.createServer((_req, res) => {
    res.writeHead(200);
    res.end('ok');
  });
  const ws = attachWsServer(server, '/ws', {
    onConnect: () => {},
    onMessage: (conn, text) => manager.handleMessage(conn, text),
    onBinary: (conn, data) => manager.handleBinaryMessage(conn, data),
    onClose: (conn) => manager.handleDisconnect(conn),
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;

  cleanupFns.push(async () => {
    manager.dispose();
    ws.closeAll();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  return { port, manager, server };
}

function connectClient(port: number): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    ws.binaryType = 'arraybuffer';
    const queue: Record<string, unknown>[] = [];
    const binQueue: Uint8Array[] = [];
    const waiters: Array<{
      predicate?: (m: Record<string, unknown>) => boolean;
      resolve: (m: Record<string, unknown>) => void;
    }> = [];
    const binWaiters: Array<(b: Uint8Array) => void> = [];

    ws.addEventListener('message', (ev) => {
      if (ev.data instanceof ArrayBuffer) {
        const bytes = new Uint8Array(ev.data);
        const w = binWaiters.shift();
        if (w) {
          w(bytes);
        } else {
          binQueue.push(bytes);
        }
        return;
      }
      const parsed = JSON.parse(String(ev.data)) as Record<string, unknown>;
      for (let i = 0; i < waiters.length; i++) {
        const w = waiters[i];
        if (!w.predicate || w.predicate(parsed)) {
          waiters.splice(i, 1);
          w.resolve(parsed);
          return;
        }
      }
      queue.push(parsed);
    });

    ws.addEventListener('open', () => {
      const client: TestClient = {
        ws,
        queue,
        binQueue,
        send: (payload) => ws.send(JSON.stringify(payload)),
        sendBin: (payload) => ws.send(payload),
        close: () => ws.close(),
        nextBinary: (timeoutMs = 3000) => {
          if (binQueue.length > 0) {
            return Promise.resolve(binQueue.shift()!);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error('Timed out waiting for binary frame')), timeoutMs);
            binWaiters.push((b) => {
              clearTimeout(timer);
              res(b);
            });
          });
        },
        nextMsg: (predicate, timeoutMs = 3000) => {
          const idx = queue.findIndex((m) => !predicate || predicate(m));
          if (idx >= 0) {
            return Promise.resolve(queue.splice(idx, 1)[0]);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              rej(new Error('Timed out waiting for WebSocket message'));
            }, timeoutMs);
            waiters.push({
              predicate,
              resolve: (m) => {
                clearTimeout(timer);
                res(m);
              },
            });
          });
        },
      };
      cleanupFns.push(async () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      });
      resolve(client);
    });

    ws.addEventListener('error', (err) => reject(err));
  });
}

describe('Real-Time Multiplayer WebSocket Rooms & Shared Terrain Destruction', () => {
  it('releases upgraded sockets when the browser disconnects without a close frame', async () => {
    const { port, server } = await startTestRoomServer();
    const upgraded = once(server, 'upgrade');
    const request = http.request({
      host: '127.0.0.1', port, path: '/ws',
      headers: {
        Connection: 'Upgrade', Upgrade: 'websocket',
        'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
        'Sec-WebSocket-Version': '13',
      },
    });
    const connected = once(request, 'upgrade');
    request.end();
    const [, peer] = await connected;
    const [, socket] = await upgraded;
    try {
      const closed = once(socket, 'close', { signal: AbortSignal.timeout(1500) });
      peer.resume();
      peer.end();
      await closed;
      expect(socket.destroyed).toBe(true);
    } finally {
      peer.destroy();
      socket.destroy();
    }
  });

  it('supports room create, public list, 2-player join, state relay, shared craters, finish podium & host migration', async () => {
    const { port } = await startTestRoomServer();
    const [host, guest] = await Promise.all([connectClient(port), connectClient(port)]);

    // 1. Host creates room
    host.send({
      type: 'create_room',
      playerId: 'p_host',
      nickname: '绯红房主',
      colorHex: '#E11D48',
      courseId: 'track_01_valley',
      allowGrenades: true,
    });
    const hostCreated = await host.nextMsg((m) => m.type === 'room_state');
    const createdRoom = hostCreated.room as { code: string; allowGrenades: boolean; players: unknown[] };
    expect(createdRoom.code).toMatch(/^[2-9A-Z]{4}$/);
    expect(createdRoom.allowGrenades).toBe(true);
    expect(createdRoom.players.length).toBe(1);

    // 2. Guest lists public rooms and joins (even testing duplicate playerId disambiguation!)
    guest.send({ type: 'list_rooms' });
    const listMsg = await guest.nextMsg((m) => m.type === 'room_list');
    const rooms = listMsg.rooms as Array<{ code: string; playerCount: number }>;
    expect(rooms.length).toBe(1);
    expect(rooms[0].code).toBe(createdRoom.code);

    guest.send({
      type: 'join_room',
      code: createdRoom.code,
      playerId: 'p_host', // intentionally same as host to test same-browser 2-tab safety!
      nickname: '薄荷挑战者',
      colorHex: '#E11D48', // intentionally same color as host to test auto distinct headband assignment!
    });
    const joined = await guest.nextMsg((m) => m.type === 'joined_room');
    expect(joined.assignedPlayerId).not.toBe('p_host');
    const guestJoinedState = await guest.nextMsg((m) => m.type === 'room_state');
    const joinedPlayers = (guestJoinedState.room as { players: Array<{ colorHex: string }> }).players;
    expect(joinedPlayers.length).toBe(2);
    expect(new Set(joinedPlayers.map((p) => p.colorHex)).size).toBe(2);

    // 3. Host updates course settings
    host.send({ type: 'update_settings', courseId: 'track_04_blast', allowGrenades: true });
    const updatedState = await guest.nextMsg(
      (m) => m.type === 'room_state' && (m.room as { courseId: string }).courseId === 'track_04_blast'
    );
    expect((updatedState.room as { courseId: string }).courseId).toBe('track_04_blast');

    // 3.1 Authoritative all-ready check: Host CANNOT start while Guest is unready!
    host.send({ type: 'start_race' });
    const blockedErr = await host.nextMsg((m) => m.type === 'room_error');
    expect(blockedErr.code).toBe('players_not_ready');

    // 3.2 Host nudges unready Guest ("快准备！") -> broadcast to room
    host.send({ type: 'room_nudge', kind: 'ready_up', targetPlayerId: joined.assignedPlayerId });
    const readyNudgeOnGuest = await guest.nextMsg((m) => m.type === 'room_nudge');
    expect(readyNudgeOnGuest.kind).toBe('ready_up');
    expect(readyNudgeOnGuest.fromPlayerId).toBe('p_host');
    expect(readyNudgeOnGuest.targetPlayerId).toBe(joined.assignedPlayerId);

    // 3.3 Guest marks Ready and nudges Host ("快发车！") -> broadcast to room
    guest.send({ type: 'set_ready', ready: true });
    await host.nextMsg((m) => m.type === 'room_state');
    guest.send({ type: 'room_nudge', kind: 'start_now' });
    const startNudgeOnHost = await host.nextMsg(
      (m) => m.type === 'room_nudge' && m.kind === 'start_now'
    );
    expect(startNudgeOnHost.fromPlayerId).toBe(joined.assignedPlayerId);
    expect(startNudgeOnHost.targetPlayerId).toBe('p_host');

    // 3.4 Now that all guests are Ready -> Host successfully launches countdown!
    host.send({ type: 'start_race' });
    const cdHost = await host.nextMsg((m) => m.type === 'race_countdown');
    const cdGuest = await guest.nextMsg((m) => m.type === 'race_countdown');
    expect(cdHost.courseId).toBe('track_04_blast');
    expect(cdGuest.allowGrenades).toBe(true);

    // 4. Live state relay (position + braided rope anchors + sender monotonic clock)
    host.send({
      type: 'player_state',
      x: 412.5,
      y: 530.2,
      vx: 260,
      vy: -80,
      f: 1,
      r: 1,
      a: 2.4,
      cp: 1,
      prog: 0.42,
      p: [460, 410],
      ct: 12345,
    });
    const relayed = await guest.nextMsg((m) => m.type === 'remote_state');
    expect(relayed.playerId).toBe('p_host');
    expect(relayed.x).toBe(412.5);
    expect(relayed.p).toEqual([460, 410]);
    expect(relayed.ct).toBe(12345);

    // 5. Shared Grenade throw + Shared Terrain Crater broadcast!
    host.send({ type: 'grenade_throw', id: 'g_boom1', x: 420, y: 525, vx: 180, vy: -90, fuseSec: 2.0 });
    const gThrow = await guest.nextMsg((m) => m.type === 'remote_grenade_throw');
    expect(gThrow.id).toBe('g_boom1');

    host.send({ type: 'grenade_explode', id: 'g_boom1', x: 510, y: 540, radius: 50 });
    const crater = await guest.nextMsg((m) => m.type === 'terrain_crater');
    expect(crater.id).toBe('g_boom1');
    expect(crater.x).toBe(510);
    expect(crater.radius).toBe(50);

    // 6. Authoritative finish placements (#1 then #2)
    await host.nextMsg((m) => m.type === 'race_go', 5000);
    guest.send({ type: 'player_finish', timeSec: 13.42, stars: 3, falls: 0 });
    const fin1 = await host.nextMsg((m) => m.type === 'player_finished');
    expect(fin1.place).toBe(1);
    expect(fin1.nickname).toBe('薄荷挑战者');

    host.send({ type: 'player_finish', timeSec: 14.1, stars: 2, falls: 1 });
    const fin2 = await guest.nextMsg(
      (m) => m.type === 'player_finished' && m.playerId === 'p_host'
    );
    expect(fin2.place).toBe(2);

    // 7. Host disconnects -> Guest automatically becomes new Host!
    host.close();
    const migrated = await guest.nextMsg(
      (m) => m.type === 'room_state' && (m.room as { hostPlayerId: string }).hostPlayerId === joined.assignedPlayerId
    );
    expect((migrated.room as { players: unknown[] }).players.length).toBe(1);
  }, 9000); // Includes the real race countdown, as in the rematch test below.

  it('keeps warmups out of standings, preserves places on departure and resets a rematch', async () => {
    const { port } = await startTestRoomServer();
    const [host, guest, late] = await Promise.all([connectClient(port), connectClient(port), connectClient(port)]);
    host.send({ type: 'create_room', playerId: 'host_1' });
    const created = await host.nextMsg(m => m.type === 'room_state');
    const { code } = created.room as { code: string };
    const finish = { type: 'player_finish', timeSec: 14.5, stars: 1, falls: 0 };
    const join = { type: 'join_room', code, playerId: 'late_guest' };
    host.send(finish);
    host.send({ type: 'ping' });
    await host.nextMsg(m => m.type === 'pong');
    expect(host.queue.some(m => m.type === 'player_finished')).toBe(false);
    host.send({ type: 'start_race' });
    const countdown = await host.nextMsg(m => m.type === 'race_countdown');
    guest.send({ ...join, playerId: 'first_guest' });
    const during = await guest.nextMsg(m => m.type === 'room_state');
    expect(during.room).toMatchObject({
      phase: 'countdown', raceStartAtMs: countdown.raceStartAtMs,
      players: [{ finished: false }, { ready: true }],
    });
    guest.send(finish);
    await guest.nextMsg(m => m.type === 'race_go', 5000);
    expect(guest.queue.some(m => m.type === 'player_finished')).toBe(false);
    late.send(join);
    const active = await late.nextMsg(m => m.type === 'room_state');
    expect(active.room).toMatchObject({
      phase: 'racing', raceStartAtMs: countdown.raceStartAtMs,
      players: [{ ready: true }, { ready: true }, { ready: true }],
    });
    guest.send({ ...finish, raceStartAtMs: 1 });
    guest.send({ type: 'ping' });
    await guest.nextMsg(m => m.type === 'pong');
    expect(guest.queue.some(m => m.type === 'player_finished')).toBe(false);
    guest.send({ ...finish, raceStartAtMs: countdown.raceStartAtMs });
    expect((await host.nextMsg(m => m.type === 'player_finished')).place).toBe(1);
    guest.close();
    await host.nextMsg(m => m.type === 'player_left');
    late.send(finish);
    expect((await host.nextMsg(m => m.type === 'player_finished')).place).toBe(2);
    late.send(join);
    const repeated = await late.nextMsg(m => m.type === 'room_state' &&
      (m.room as { players: {place: number}[] }).players[1]?.place === 2);
    expect(repeated.room).toMatchObject({ players: [{}, { place: 2, finished: true }] });
    host.send(finish);
    expect((await host.nextMsg(m => m.type === 'player_finished')).place).toBe(3);
    host.send({ type: 'update_settings', requireAllCheckpoints: true });
    const lobby = await late.nextMsg(m => m.type === 'room_state' && (m.room as {phase: string}).phase === 'lobby');
    expect(lobby.room).toMatchObject({
      requireAllCheckpoints: true, raceStartAtMs: null, countdownStartAtMs: null,
      players: [{ finished: false, place: null }, { finished: false, place: null }],
    });
    host.send({ type: 'start_race' });
    await late.nextMsg(m => m.type === 'race_countdown');
  }, 9000);

  it('supports 30Hz batched binary world snapshots, WebRTC room signaling, and P2P relay suppression', async () => {
    const { port, manager } = await startTestRoomServer();
    const a = await connectClient(port);
    const b = await connectClient(port);

    a.send({
      type: 'create_room',
      playerId: 'p_alpha',
      nickname: 'Alpha',
      colorHex: '#E11D48',
      courseId: 'track_01_valley',
      binary: true,
    });
    const roomA = (await a.nextMsg((m) => m.type === 'room_state')).room as {
      code: string;
      players: Array<{ playerId: string; netSlot: number }>;
    };

    b.send({
      type: 'join_room',
      code: roomA.code,
      playerId: 'p_beta',
      nickname: 'Beta',
      colorHex: '#06B6D4',
      binary: true,
    });
    await b.nextMsg((m) => m.type === 'joined_room');
    const joinedState = (await b.nextMsg((m) => m.type === 'room_state')).room as {
      players: Array<{ playerId: string; netSlot: number }>;
    };
    const alphaSlot = joinedState.players.find((p) => p.playerId === 'p_alpha')!.netSlot;

    // 1. WebRTC signaling strictly relayed inside room
    a.send({
      type: 'rtc_signal',
      targetPlayerId: 'p_beta',
      signal: { kind: 'offer', sdp: { type: 'offer', sdp: 'v=0 test' } },
    });
    const sigOnB = await b.nextMsg((m) => m.type === 'rtc_signal');
    expect(sigOnB.fromPlayerId).toBe('p_alpha');

    // 2. Binary state upload from A -> batched binary world tick delivered to B with authoritative slot
    a.sendBin(
      encodePlayerStateBinary({
        slot: 99, // intentionally spoofed; server must overwrite with authoritative alphaSlot!
        ct: 4321,
        x: 512.5,
        y: 260.0,
        vx: 300,
        vy: -50,
        facing: 1,
        isRolling: true,
        spinAngle: 1.5,
        checkpointId: 2,
        progress: 0.55,
        ropeState: 1,
        points: [600, 180],
      })
    );

    const batchBuf = await b.nextBinary(1500);
    expect(batchBuf[0]).toBe(PKT_WORLD_BATCH);
    const batch = decodeWorldBatchBinary(batchBuf)!;
    expect(batch.states.length).toBe(1);
    expect(batch.states[0].slot).toBe(alphaSlot);
    expect(batch.states[0].x).toBe(512.5);
    expect(batch.states[0].ropeState).toBe(1);

    // LagCompensator inside room automatically recorded Alpha's pose
    const lag = manager.getLagCompensator(roomA.code)!;
    expect(lag.samplePoseAt('p_alpha', Date.now())?.x).toBe(512.5);

    // 3. Grenade throw preserves fireServerMs & crater assigns monotonic seq
    a.send({
      type: 'grenade_throw',
      id: 'g_sync',
      x: 500,
      y: 250,
      vx: 200,
      vy: -100,
      fuseSec: 2.0,
      fireServerMs: Date.now() - 40,
    });
    const gMsg = await b.nextMsg((m) => m.type === 'remote_grenade_throw');
    expect(typeof gMsg.fireServerMs).toBe('number');

    a.send({ type: 'grenade_explode', id: 'g_sync', x: 520, y: 270, radius: 48 });
    const cMsg = await b.nextMsg((m) => m.type === 'terrain_crater');
    expect(cMsg.seq).toBe(1);

    // 4. Mutual P2P confirmation suppresses redundant WS relay; dropping P2P restores WS relay immediately!
    a.send({ type: 'p2p_peers', peerIds: ['p_beta'] });
    b.send({ type: 'p2p_peers', peerIds: ['p_alpha'] });
    await new Promise((r) => setTimeout(r, 40));
    b.binQueue.length = 0;

    a.sendBin(
      encodePlayerStateBinary({
        slot: alphaSlot,
        ct: 5000,
        x: 700,
        y: 260,
        vx: 100,
        vy: 0,
        facing: 1,
        isRolling: false,
        spinAngle: 0,
        checkpointId: 2,
        progress: 0.6,
        ropeState: 0,
        points: [],
      })
    );
    await new Promise((r) => setTimeout(r, 85));
    expect(b.binQueue.length).toBe(0); // Suppressed while mutual P2P UDP link is open!

    // Peer B drops P2P -> next binary update immediately relays via WS again
    b.send({ type: 'p2p_peers', peerIds: [] });
    await new Promise((r) => setTimeout(r, 25));
    a.sendBin(
      encodePlayerStateBinary({
        slot: alphaSlot,
        ct: 5100,
        x: 740,
        y: 260,
        vx: 100,
        vy: 0,
        facing: 1,
        isRolling: false,
        spinAngle: 0,
        checkpointId: 2,
        progress: 0.65,
        ropeState: 0,
        points: [],
      })
    );
    const fallbackBuf = await b.nextBinary(1000);
    const fallbackBatch = decodeWorldBatchBinary(fallbackBuf)!;
    expect(fallbackBatch.states[0].x).toBe(740);
  });
});
