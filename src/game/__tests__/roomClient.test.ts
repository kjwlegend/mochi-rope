import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomClient } from '../RoomClient';

class TestSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static instances: TestSocket[] = [];
  readyState = TestSocket.CONNECTING;
  sent: { type: string; code?: string }[] = [];

  constructor() {
    super();
    TestSocket.instances.push(this);
  }
  open() {
    this.readyState = TestSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }
  send(json: string) {
    this.sent.push(JSON.parse(json));
  }
  receive(message: object) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
  }
  close() {
    this.readyState = 2;
  }
  // A browser can deliver the close event long after a new attempt started.
  end() {
    this.readyState = 3;
    this.dispatchEvent(new Event('close'));
  }
}

const profile = { playerId: 'guest', nickname: '云团', colorHex: '#FF8800' };
const create = { ...profile, courseId: 'course-01' };
const room = { code: 'M222', players: [], phase: 'lobby' };
const seatState = (ready: boolean) => ({
  type: 'room_state',
  room: { ...room, hostPlayerId: 'host', players: [{ playerId: profile.playerId, ready }] },
});

function setup() {
  const callbacks = {
    onConnectionChanged: vi.fn(), onEntryPending: vi.fn(), onRoomList: vi.fn(),
    onRoomState: vi.fn(), onLeftRoom: vi.fn(), onCountdown: vi.fn(), onRaceGo: vi.fn(),
    onRemoteGrenadeThrow: vi.fn(), onTerrainCrater: vi.fn(), onPlayerFinished: vi.fn(),
    onPlayerLeft: vi.fn(), onError: vi.fn(),
  };
  return { client: new RoomClient(callbacks), callbacks };
}

describe('multiplayer entry on slow connections', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestSocket.instances = [];
    vi.stubGlobal('WebSocket', TestSocket);
    vi.stubGlobal('window', {
      location: { protocol: 'http:', host: 'localhost' },
      setTimeout, clearTimeout, setInterval, clearInterval,
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shares the handshake and sends a single create even after a 5.2 s wait and a double tap', async () => {
    const { client, callbacks } = setup();
    const pending = [client.requestRoomList(), client.createRoom(create), client.createRoom(create)];
    await vi.advanceTimersByTimeAsync(5200);
    expect(TestSocket.instances).toHaveLength(1);
    expect(client.connecting && client.entering).toBe(true);
    const [ws] = TestSocket.instances;
    ws.open();
    await Promise.all(pending);
    expect(ws.sent.map(m => m.type)).toEqual(['ping', 'list_rooms', 'create_room']);
    expect(client.entering).toBe(true);
    ws.receive({ type: 'room_state', room });
    expect(callbacks.onEntryPending.mock.calls).toEqual([[true], [false]]);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(client.room?.code).toBe(room.code);
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it('allows retry after timeout and ignores messages and close from the expired socket', async () => {
    const { client, callbacks } = setup();
    const first = client.createRoom(create);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await first).toBe(false);
    expect(client.entering || client.connecting).toBe(false);
    const retry = client.createRoom(create);
    const [old, fresh] = TestSocket.instances;
    fresh.open();
    expect(await retry).toBe(true);
    old.receive({ type: 'room_error', code: 'room_full' });
    old.end();
    expect(client.connected && client.entering).toBe(true);
    expect(callbacks.onError).not.toHaveBeenCalled();
    expect(fresh.sent.filter(m => m.type === 'create_room')).toHaveLength(1);
  });

  it('sends only the new room code when the first join is cancelled before connection', async () => {
    const { client } = setup();
    const first = client.joinRoom({ ...profile, code: 'AAAA' });
    client.cancelPendingEntry();
    const second = client.joinRoom({ ...profile, code: ' m222 ' });
    const [ws] = TestSocket.instances;
    ws.open();
    await Promise.all([first, second]);
    expect(ws.sent.filter(m => m.type === 'join_room').map(m => m.code)).toEqual(['M222']);
    ws.receive({ type: 'room_error', code: 'room_full' });
    expect(client.entering).toBe(false);
    await client.createRoom(create);
    expect(ws.sent.at(-1)?.type).toBe('create_room');
  });

  it('drops a late seat assignment if the user closes the lobby after sending', async () => {
    const { client, callbacks } = setup();
    const request = client.createRoom(create);
    const [ws] = TestSocket.instances;
    ws.open();
    await request;
    client.cancelPendingEntry();
    ws.receive({ type: 'room_state', room });
    ws.end();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(client.inRoom || client.entering).toBe(false);
    expect(callbacks.onRoomState).not.toHaveBeenCalled();
    expect(callbacks.onError).not.toHaveBeenCalled();
    expect(TestSocket.instances).toHaveLength(1);
  });

  it('waits for our own ready change, not another seat update, before allowing an undo', async () => {
    const { client, callbacks } = setup();
    const request = client.joinRoom({ ...profile, code: room.code });
    const [ws] = TestSocket.instances;
    ws.open();
    await request;
    ws.receive(seatState(false));
    client.setReady(true);
    ws.receive(seatState(false));
    expect(client.readyPending).toBe(true);
    client.setReady(true);
    client.setReady(false);
    ws.receive(seatState(true));
    expect(client.readyPending).toBe(false);
    client.setReady(false);
    ws.receive(seatState(false));
    expect(client.readyPending).toBe(false);
    expect(ws.sent.filter(m => m.type === 'set_ready')).toEqual([
      { type: 'set_ready', ready: true }, { type: 'set_ready', ready: false },
    ]);
    await vi.advanceTimersByTimeAsync(13_000);
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it('allows a retry on an unanswered ready request and discards pending state on leave', async () => {
    const { client, callbacks } = setup();
    const request = client.joinRoom({ ...profile, code: room.code });
    const [ws] = TestSocket.instances;
    ws.open();
    await request;
    ws.receive(seatState(false));
    client.setReady(true);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(client.readyPending).toBe(false);
    expect(callbacks.onError).toHaveBeenCalledWith(expect.any(String), 'room_ready_timeout');
    client.setReady(true);
    expect(client.readyPending).toBe(true);
    client.leaveRoom();
    expect(client.readyPending).toBe(false);
    await vi.advanceTimersByTimeAsync(13_000);
    expect(callbacks.onError).toHaveBeenCalledTimes(1);
  });

  it.each(['stalled', 'disconnected'])('unlocks entry after a %s room response', async (failure) => {
    const { client, callbacks } = setup();
    const request = client.joinRoom({ ...profile, code: room.code });
    const [ws] = TestSocket.instances;
    ws.open();
    await request;
    if (failure === 'disconnected') ws.end();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(client.entering || client.connected).toBe(false);
    expect(callbacks.onError).toHaveBeenCalledTimes(1);
    expect(callbacks.onError).toHaveBeenCalledWith(expect.any(String), 'room_connect_failed');
    const retry = client.createRoom(create);
    TestSocket.instances[1].open();
    expect(await retry).toBe(true);
  });
});
