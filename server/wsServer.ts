import crypto from 'node:crypto';
import type http from 'node:http';
import type { Duplex } from 'node:stream';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_PAYLOAD = 262_144; // 256 KB safety cap

export interface WsConnection {
  readonly id: string;
  readonly isOpen: boolean;
  sendJson: (payload: unknown) => void;
  sendBinary: (payload: Uint8Array | Buffer) => void;
  close: (code?: number) => void;
}

export interface WsServerHandlers {
  onConnect: (conn: WsConnection) => void;
  onMessage: (conn: WsConnection, text: string) => void;
  onBinary?: (conn: WsConnection, data: Buffer) => void;
  onClose: (conn: WsConnection) => void;
}

function encodeWsFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

/**
 * Zero-dependency RFC 6455 WebSocket upgrade server for Node.js http.Server.
 * Supports masked client frames, fragmented messages, multi-frame TCP chunks,
 * Ping/Pong keepalives, and clean close handshakes.
 */
export function attachWsServer(
  server: http.Server,
  wsPath: string,
  handlers: WsServerHandlers
): { closeAll: () => void; activeCount: () => number } {
  const activeEntries = new Set<{
    socket: Duplex;
    alive: boolean;
    terminate: () => void;
  }>();

  const heartbeat = setInterval(() => {
    const pingFrame = encodeWsFrame(0x9, Buffer.alloc(0));
    for (const entry of [...activeEntries]) {
      if (entry.socket.destroyed || !entry.socket.writable) {
        entry.terminate();
        continue;
      }
      if (!entry.alive) {
        // Missed previous Ping/Pong cycle (half-open mobile/proxy drop) -> clean disconnect
        entry.terminate();
        continue;
      }
      entry.alive = false;
      try {
        entry.socket.write(pingFrame);
      } catch {
        entry.terminate();
      }
    }
  }, 20_000);
  heartbeat.unref();

  server.on('upgrade', (req, socket: Duplex, head: Buffer) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    if (reqUrl.pathname !== wsPath) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string' || !key) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    // Disable Nagle's algorithm so small real-time state frames flush immediately without 40ms stalls
    const tcpSocket = socket as Duplex & {
      setNoDelay?: (noDelay?: boolean) => unknown;
      setKeepAlive?: (enable?: boolean, initialDelay?: number) => unknown;
    };
    tcpSocket.setNoDelay?.(true);
    tcpSocket.setKeepAlive?.(true, 15_000);

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n')
    );

    const connId = `ws_${crypto.randomBytes(6).toString('hex')}`;
    let open = true;
    let closedNotified = false;
    let rxBuf = Buffer.alloc(0);
    let fragChunks: Buffer[] = [];
    let fragOpcode = 0;

    const notifyClose = () => {
      if (closedNotified) return;
      closedNotified = true;
      open = false;
      activeEntries.delete(socketEntry);
      handlers.onClose(conn);
    };

    const socketEntry = {
      socket,
      alive: true,
      terminate() {
        socket.destroy();
        notifyClose();
      },
    };
    activeEntries.add(socketEntry);

    const conn: WsConnection = {
      id: connId,
      get isOpen() {
        return open && !socket.destroyed && socket.writable;
      },
      sendJson(payload: unknown) {
        if (!open || socket.destroyed || !socket.writable) return;
        try {
          const data = Buffer.from(JSON.stringify(payload), 'utf8');
          socket.write(encodeWsFrame(0x1, data));
        } catch {
          socket.destroy();
          notifyClose();
        }
      },
      sendBinary(payload: Uint8Array | Buffer) {
        if (!open || socket.destroyed || !socket.writable) return;
        try {
          const buf = Buffer.isBuffer(payload)
            ? payload
            : Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength);
          socket.write(encodeWsFrame(0x2, buf));
        } catch {
          socket.destroy();
          notifyClose();
        }
      },
      close(code = 1000) {
        if (!open) return;
        open = false;
        try {
          const buf = Buffer.alloc(2);
          buf.writeUInt16BE(code, 0);
          socket.write(encodeWsFrame(0x8, buf));
        } catch {
          // ignore
        }
        socket.end();
        notifyClose();
      },
    };

    const processBuffer = () => {
      while (rxBuf.length >= 2) {
        const b0 = rxBuf[0];
        const b1 = rxBuf[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (rxBuf.length < 4) return;
          payloadLen = rxBuf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (rxBuf.length < 10) return;
          const bigLen = rxBuf.readBigUInt64BE(2);
          if (bigLen > BigInt(MAX_FRAME_PAYLOAD)) {
            conn.close(1009);
            return;
          }
          payloadLen = Number(bigLen);
          offset = 10;
        }

        if (payloadLen > MAX_FRAME_PAYLOAD) {
          conn.close(1009);
          return;
        }

        const maskLen = masked ? 4 : 0;
        const totalLen = offset + maskLen + payloadLen;
        if (rxBuf.length < totalLen) return;

        let payload = Buffer.alloc(payloadLen);
        if (masked) {
          const maskKey = rxBuf.subarray(offset, offset + 4);
          const raw = rxBuf.subarray(offset + 4, totalLen);
          for (let i = 0; i < payloadLen; i++) {
            payload[i] = raw[i] ^ maskKey[i & 3];
          }
        } else {
          rxBuf.copy(payload, 0, offset, totalLen);
        }

        rxBuf = rxBuf.subarray(totalLen);

        if (opcode === 0x8) {
          // Close frame
          conn.close(1000);
          return;
        }
        if (opcode === 0x9) {
          // Ping -> Pong
          if (open && !socket.destroyed && socket.writable) {
            socket.write(encodeWsFrame(0xa, payload));
          }
          continue;
        }
        if (opcode === 0xa) {
          // Pong confirms connection is alive
          socketEntry.alive = true;
          continue;
        }

        if (opcode === 0x1 || opcode === 0x2) {
          if (fin) {
            if (opcode === 0x1) {
              handlers.onMessage(conn, payload.toString('utf8'));
            } else if (opcode === 0x2) {
              handlers.onBinary?.(conn, payload);
            }
          } else {
            fragOpcode = opcode;
            fragChunks = [payload];
          }
        } else if (opcode === 0x0 && fragOpcode !== 0) {
          fragChunks.push(payload);
          const totalFrag = fragChunks.reduce((acc, c) => acc + c.length, 0);
          if (totalFrag > MAX_FRAME_PAYLOAD) {
            conn.close(1009);
            return;
          }
          if (fin) {
            const full = Buffer.concat(fragChunks);
            const doneOp = fragOpcode;
            fragChunks = [];
            fragOpcode = 0;
            if (doneOp === 0x1) {
              handlers.onMessage(conn, full.toString('utf8'));
            } else if (doneOp === 0x2) {
              handlers.onBinary?.(conn, full);
            }
          }
        }
      }
    };

    socket.on('data', (chunk: Buffer) => {
      if (!open) return;
      socketEntry.alive = true;
      rxBuf = rxBuf.length > 0 ? Buffer.concat([rxBuf, chunk]) : chunk;
      processBuffer();
    });

    socket.on('close', notifyClose);
    socket.on('end', () => {
      // A suspended tab or a proxy can end TCP without a WebSocket close
      // frame. Upgraded HTTP sockets may otherwise stay writable forever
      // after the room and heartbeat have stopped tracking this player.
      if (!socket.writableEnded) socket.end();
      notifyClose();
    });
    socket.on('error', () => {
      socket.destroy();
      notifyClose();
    });

    handlers.onConnect(conn);

    if (head && head.length > 0) {
      rxBuf = Buffer.from(head);
      processBuffer();
    }
  });

  return {
    closeAll() {
      clearInterval(heartbeat);
      for (const entry of [...activeEntries]) {
        entry.socket.destroy();
      }
      activeEntries.clear();
    },
    activeCount() {
      return activeEntries.size;
    },
  };
}
