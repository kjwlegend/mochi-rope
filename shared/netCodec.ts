/**
 * Compact Zero-Dependency Binary Network Codec shared by:
 * - Browser Client (WebRTC P2P Unreliable UDP DataChannel + Binary WebSocket)
 * - Node.js Authoritative Room Server (30Hz Fixed-Tick Batched World Snapshots)
 *
 * Frame opcodes (1st byte):
 * - 0x01 PKT_PLAYER_STATE : Single player state (~24B + 8B * anchors)
 * - 0x02 PKT_WORLD_BATCH  : Server fixed-tick batched snapshot for N players
 * - 0x03 PKT_P2P_PING     : Direct P2P UDP RTT probe (10B)
 * - 0x04 PKT_P2P_PONG     : Direct P2P UDP RTT reply (10B)
 */

export const PKT_PLAYER_STATE = 0x01;
export const PKT_WORLD_BATCH = 0x02;
export const PKT_P2P_PING = 0x03;
export const PKT_P2P_PONG = 0x04;

/** Compact wire representation of NinjaRope state */
export type WireRopeState = 0 | 1 | 2 | 3; // 0=idle, 1=shooting, 2=attached, 3=retracting

export interface BinaryPlayerState {
  /** Compact room player slot index (0..254) assigned by server */
  slot: number;
  /** Sender monotonic timestamp in ms (Uint32 mod 2^32) */
  ct: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  isRolling: boolean;
  spinAngle: number;
  checkpointId: number;
  progress: number; // 0..1
  ropeState: WireRopeState;
  /**
   * Flattened [x0, y0, x1, y1, ...] (max 12 points = 24 numbers).
   * - ropeState === 2 (attached): wrapped rope anchors from root to active pivot
   * - ropeState === 1 | 3 (shooting/retracting): single point [tipX, tipY]
   */
  points: number[];
}

export interface BinaryWorldBatch {
  serverTick: number;
  states: BinaryPlayerState[];
}

const MAX_POINTS = 12; // 12 (x,y) pairs
const STATE_FIXED_BYTES = 23; // payload bytes per player excluding outer opcode

function clampInt16(v: number): number {
  const n = Math.round(v);
  return n < -32768 ? -32768 : n > 32767 ? 32767 : n;
}

function clampByte(v: number): number {
  const n = Math.round(v);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function clampUint16(v: number): number {
  const n = Math.round(v);
  return n < 0 ? 0 : n > 65535 ? 65535 : n;
}

function writePlayerStateAt(view: DataView, offset: number, st: BinaryPlayerState): number {
  const pairCount = Math.min(MAX_POINTS, Math.floor((st.points?.length ?? 0) / 2));
  const flags =
    (st.facing === -1 ? 1 : 0) |
    (st.isRolling ? 2 : 0) |
    ((st.ropeState & 0x3) << 2) |
    ((pairCount & 0xf) << 4);

  view.setUint8(offset, flags);
  view.setUint8(offset + 1, clampByte(st.slot));
  view.setUint8(offset + 2, clampByte(st.checkpointId));
  view.setUint32(offset + 3, (Math.round(st.ct) >>> 0), true);
  view.setFloat32(offset + 7, st.x, true);
  view.setFloat32(offset + 11, st.y, true);
  view.setInt16(offset + 15, clampInt16(st.vx), true);
  view.setInt16(offset + 17, clampInt16(st.vy), true);
  view.setInt16(offset + 19, clampInt16(st.spinAngle * 100), true);
  view.setUint16(offset + 21, clampUint16(Math.max(0, Math.min(1, st.progress)) * 65535), true);

  let cursor = offset + STATE_FIXED_BYTES;
  for (let i = 0; i < pairCount; i++) {
    view.setFloat32(cursor, st.points[i * 2], true);
    view.setFloat32(cursor + 4, st.points[i * 2 + 1], true);
    cursor += 8;
  }
  return cursor;
}

function readPlayerStateAt(
  view: DataView,
  offset: number,
  byteLength: number
): { state: BinaryPlayerState; nextOffset: number } | null {
  if (offset + STATE_FIXED_BYTES > byteLength) return null;

  const flags = view.getUint8(offset);
  const slot = view.getUint8(offset + 1);
  const checkpointId = view.getUint8(offset + 2);
  const ct = view.getUint32(offset + 3, true);
  const x = view.getFloat32(offset + 7, true);
  const y = view.getFloat32(offset + 11, true);
  const vx = view.getInt16(offset + 15, true);
  const vy = view.getInt16(offset + 17, true);
  const spinAngle = view.getInt16(offset + 19, true) / 100;
  const progress = view.getUint16(offset + 21, true) / 65535;

  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  const facing: -1 | 1 = (flags & 1) !== 0 ? -1 : 1;
  const isRolling = (flags & 2) !== 0;
  const ropeState = ((flags >> 2) & 0x3) as WireRopeState;
  const pairCount = Math.min(MAX_POINTS, (flags >> 4) & 0xf);

  let cursor = offset + STATE_FIXED_BYTES;
  if (cursor + pairCount * 8 > byteLength) return null;

  const points: number[] = [];
  for (let i = 0; i < pairCount; i++) {
    const px = view.getFloat32(cursor, true);
    const py = view.getFloat32(cursor + 4, true);
    cursor += 8;
    if (Number.isFinite(px) && Number.isFinite(py)) {
      points.push(Math.round(px * 10) / 10, Math.round(py * 10) / 10);
    }
  }

  return {
    state: {
      slot,
      ct,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      vx,
      vy,
      facing,
      isRolling,
      spinAngle,
      checkpointId,
      progress: Math.round(progress * 1000) / 1000,
      ropeState,
      points,
    },
    nextOffset: cursor,
  };
}

export function encodePlayerStateBinary(st: BinaryPlayerState): Uint8Array {
  const pairCount = Math.min(MAX_POINTS, Math.floor((st.points?.length ?? 0) / 2));
  const out = new Uint8Array(1 + STATE_FIXED_BYTES + pairCount * 8);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  view.setUint8(0, PKT_PLAYER_STATE);
  writePlayerStateAt(view, 1, st);
  return out;
}

export function decodePlayerStateBinary(buf: Uint8Array): BinaryPlayerState | null {
  if (buf.byteLength < 1 + STATE_FIXED_BYTES || buf[0] !== PKT_PLAYER_STATE) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const res = readPlayerStateAt(view, 1, buf.byteLength);
  return res ? res.state : null;
}

export function encodeWorldBatchBinary(serverTick: number, states: BinaryPlayerState[]): Uint8Array {
  const count = Math.min(255, states.length);
  let totalBytes = 6; // [opcode(1), count(1), serverTick(4)]
  for (let i = 0; i < count; i++) {
    const pairCount = Math.min(MAX_POINTS, Math.floor((states[i].points?.length ?? 0) / 2));
    totalBytes += STATE_FIXED_BYTES + pairCount * 8;
  }

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  view.setUint8(0, PKT_WORLD_BATCH);
  view.setUint8(1, count);
  view.setUint32(2, serverTick >>> 0, true);

  let cursor = 6;
  for (let i = 0; i < count; i++) {
    cursor = writePlayerStateAt(view, cursor, states[i]);
  }
  return out;
}

export function decodeWorldBatchBinary(buf: Uint8Array): BinaryWorldBatch | null {
  if (buf.byteLength < 6 || buf[0] !== PKT_WORLD_BATCH) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = view.getUint8(1);
  const serverTick = view.getUint32(2, true);

  const states: BinaryPlayerState[] = [];
  let cursor = 6;
  for (let i = 0; i < count; i++) {
    const res = readPlayerStateAt(view, cursor, buf.byteLength);
    if (!res) break;
    states.push(res.state);
    cursor = res.nextOffset;
  }

  return { serverTick, states };
}

export function encodeP2PPing(opcode: typeof PKT_P2P_PING | typeof PKT_P2P_PONG, slot: number, sentMs: number): Uint8Array {
  const out = new Uint8Array(10);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  view.setUint8(0, opcode);
  view.setUint8(1, clampByte(slot));
  view.setFloat64(2, sentMs, true);
  return out;
}

export function decodeP2PPing(buf: Uint8Array): { opcode: number; slot: number; sentMs: number } | null {
  if (buf.byteLength !== 10) return null;
  const opcode = buf[0];
  if (opcode !== PKT_P2P_PING && opcode !== PKT_P2P_PONG) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return {
    opcode,
    slot: view.getUint8(1),
    sentMs: view.getFloat64(2, true),
  };
}
