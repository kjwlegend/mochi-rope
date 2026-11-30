import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { attachWsServer } from '../wsServer';
import { RoomManager } from '../roomManager';

interface TestClient {
  ws: WebSocket;
  queue: Record<string, unknown>[];
  nextMsg: (predicate?: (m: Record<string, unknown>) => boolean, timeoutMs?: number) => Promise<Record<string, unknown>>;
  send: (payload: unknown) => void;
  close: () => void;
}

const cleanupFns: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanupFns.length > 0) {
    const fn = cleanupFns.pop()!;
    await fn();
  }
});

async function startTestRoomServer(): Promise<{ port: number; manager: RoomManager }> {
  const manager = new RoomManager();
  const server = http.createServer((_req, res) => {
    res.writeHead(200);
    res.end('ok');
  });
  const ws = attachWsServer(server, '/ws', {
    onConnect: () => {},
    onMessage: (conn, text) => manager.handleMessage(conn, text),
    onClose: (conn) => manager.handleDisconnect(conn),
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;

  cleanupFns.push(async () => {
    ws.closeAll();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  return { port, manager };
}

function connectClient(port: number): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const queue: Record<string, unknown>[] = [];
    const waiters: Array<{
      predicate?: (m: Record<string, unknown>) => boolean;
      resolve: (m: Record<string, unknown>) => void;
    }> = [];

    ws.addEventListener('message', (ev) => {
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
        send: (payload) => ws.send(JSON.stringify(payload)),
        close: () => ws.close(),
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
  it('supports room create, public list, 2-player join, state relay, shared craters, finish podium & host migration', async () => {
    const { port } = await startTestRoomServer();
    const host = await connectClient(port);
    const guest = await connectClient(port);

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

    // 3. Host updates course settings & launches countdown
    host.send({ type: 'update_settings', courseId: 'track_04_blast', allowGrenades: true });
    const updatedState = await guest.nextMsg(
      (m) => m.type === 'room_state' && (m.room as { courseId: string }).courseId === 'track_04_blast'
    );
    expect((updatedState.room as { courseId: string }).courseId).toBe('track_04_blast');

    host.send({ type: 'start_race' });
    const cdHost = await host.nextMsg((m) => m.type === 'race_countdown');
    const cdGuest = await guest.nextMsg((m) => m.type === 'race_countdown');
    expect(cdHost.courseId).toBe('track_04_blast');
    expect(cdGuest.allowGrenades).toBe(true);

    // 4. Live state relay (position + braided rope anchors)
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
    });
    const relayed = await guest.nextMsg((m) => m.type === 'remote_state');
    expect(relayed.playerId).toBe('p_host');
    expect(relayed.x).toBe(412.5);
    expect(relayed.p).toEqual([460, 410]);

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
  });
});
