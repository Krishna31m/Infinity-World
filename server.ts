import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

type WorldId = 'aurelia' | 'obsidian' | 'astral' | 'kinetic' | 'horizon';
type SandboxPropType = 'sphere' | 'crate' | 'monolith' | 'barrel';

interface ServerPlayer {
  id: string;
  callsign: string;
  suitHex: string;
  ready: boolean;
  isHost: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  pingAt?: number;
  socket: WebSocket;
}

interface ChatMessage {
  id: string;
  sender: string;
  color: string;
  text: string;
  ts: number;
}

interface ServerRoom {
  code: string;
  name: string;
  worldId: WorldId;
  levelId: string;
  status: 'lobby' | 'playing';
  hostId: string;
  maxPlayers: number;
  players: Map<string, ServerPlayer>;
  collectedIds: Set<string>;
  messages: ChatMessage[];
  createdAt: number;
}

const VALID_WORLDS = new Set<string>(['aurelia', 'obsidian', 'astral', 'kinetic', 'horizon']);
const VALID_PROPS = new Set<string>(['sphere', 'crate', 'monolith', 'barrel']);
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `INF${Math.floor(Math.random() * 900 + 100)}`;
}

function generateId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function sanitizeString(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeColor(value: unknown): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim();
  }
  return '#F59E0B';
}

function sanitizeNum(value: unknown, fallback: number, min = -2000, max = 2000): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function serializeRoom(room: ServerRoom) {
  return {
    code: room.code,
    name: room.name,
    worldId: room.worldId,
    levelId: room.levelId,
    status: room.status,
    hostId: room.hostId,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      callsign: p.callsign,
      suitHex: p.suitHex,
      ready: p.ready,
      isHost: p.id === room.hostId,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      speed: p.speed,
      pingAt: p.pingAt,
    })),
    collectedIds: Array.from(room.collectedIds),
    messages: room.messages.slice(-30),
  };
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room: ServerRoom, payload: Record<string, unknown>, excludeId?: string) {
  const raw = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (excludeId && player.id === excludeId) continue;
    if (player.socket.readyState === WebSocket.OPEN) {
      player.socket.send(raw);
    }
  }
}

function removePlayerFromRoom(playerId: string, roomCode: string | null) {
  if (!roomCode) return;
  const room = rooms.get(roomCode);
  if (!room) return;
  const removed = room.players.get(playerId);
  if (!removed) return;

  room.players.delete(playerId);

  if (room.players.size === 0) {
    rooms.delete(roomCode);
    return;
  }

  if (room.hostId === playerId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
    }
  }

  broadcast(room, {
    type: 'room:state',
    room: serializeRoom(room),
  });
}

async function start() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 20)
      .map((room) => {
        const host = room.players.get(room.hostId);
        return {
          code: room.code,
          name: room.name,
          worldId: room.worldId,
          levelId: room.levelId,
          playerCount: room.players.size,
          maxPlayers: room.maxPlayers,
          status: room.status,
          hostName: host?.callsign ?? 'Host',
        };
      });
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    const clientId = generateId('plr');
    let currentRoomCode: string | null = null;

    sendJson(socket, { type: 'connected', clientId });

    socket.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        sendJson(socket, { type: 'error', message: 'Invalid JSON message.' });
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create') {
        removePlayerFromRoom(clientId, currentRoomCode);
        currentRoomCode = null;

        const code = generateRoomCode();
        const callsign = sanitizeString(msg.callsign, 'Explorer', 20);
        const suitHex = sanitizeColor(msg.suitHex);
        const worldIdRaw = String(msg.worldId || 'horizon');
        const worldId: WorldId = VALID_WORLDS.has(worldIdRaw) ? (worldIdRaw as WorldId) : 'horizon';
        const levelId = sanitizeString(msg.levelId, `${worldId}-1`, 32);
        const roomName = sanitizeString(msg.name, `${callsign}'s Expedition`, 36);

        const host: ServerPlayer = {
          id: clientId,
          callsign,
          suitHex,
          ready: true,
          isHost: true,
          x: 0,
          y: 0,
          z: 8,
          yaw: 0,
          speed: 0,
          socket,
        };

        const room: ServerRoom = {
          code,
          name: roomName,
          worldId,
          levelId,
          status: 'lobby',
          hostId: clientId,
          maxPlayers: 8,
          players: new Map([[clientId, host]]),
          collectedIds: new Set(),
          messages: [
            {
              id: generateId('msg'),
              sender: 'Room',
              color: '#94A3B8',
              text: `${callsign} created room ${code}. Share the code to invite friends.`,
              ts: Date.now(),
            },
          ],
          createdAt: Date.now(),
        };

        rooms.set(code, room);
        currentRoomCode = code;
        sendJson(socket, { type: 'room:joined', clientId, room: serializeRoom(room) });
        return;
      }

      if (type === 'room:join') {
        const requestedCode = sanitizeString(msg.code, '', 10).toUpperCase();
        const room = rooms.get(requestedCode);
        if (!room) {
          sendJson(socket, { type: 'error', message: `Room ${requestedCode || 'code'} not found.` });
          return;
        }
        if (room.players.size >= room.maxPlayers && !room.players.has(clientId)) {
          sendJson(socket, { type: 'error', message: 'This room is full.' });
          return;
        }

        if (currentRoomCode && currentRoomCode !== requestedCode) {
          removePlayerFromRoom(clientId, currentRoomCode);
        }

        const callsign = sanitizeString(msg.callsign, 'Explorer', 20);
        const suitHex = sanitizeColor(msg.suitHex);
        const spawnAngle = room.players.size * 1.1;

        if (!room.players.has(clientId)) {
          room.players.set(clientId, {
            id: clientId,
            callsign,
            suitHex,
            ready: false,
            isHost: room.hostId === clientId,
            x: Math.cos(spawnAngle) * 4,
            y: 0,
            z: 8 + Math.sin(spawnAngle) * 3,
            yaw: 0,
            speed: 0,
            socket,
          });
          room.messages.push({
            id: generateId('msg'),
            sender: 'Room',
            color: '#94A3B8',
            text: `${callsign} joined the expedition.`,
            ts: Date.now(),
          });
        } else {
          const existing = room.players.get(clientId)!;
          existing.callsign = callsign;
          existing.suitHex = suitHex;
        }

        currentRoomCode = requestedCode;
        const snapshot = serializeRoom(room);
        sendJson(socket, { type: 'room:joined', clientId, room: snapshot });
        broadcast(room, { type: 'room:state', room: snapshot }, clientId);
        return;
      }

      if (type === 'room:leave') {
        removePlayerFromRoom(clientId, currentRoomCode);
        currentRoomCode = null;
        sendJson(socket, { type: 'room:left' });
        return;
      }

      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) {
        currentRoomCode = null;
        return;
      }
      const player = room.players.get(clientId);
      if (!player) return;

      if (type === 'room:ready') {
        player.ready = Boolean(msg.ready);
        broadcast(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:config' && room.hostId === clientId) {
        const worldIdRaw = String(msg.worldId || room.worldId);
        if (VALID_WORLDS.has(worldIdRaw)) {
          room.worldId = worldIdRaw as WorldId;
        }
        room.levelId = sanitizeString(msg.levelId, `${room.worldId}-1`, 32);
        room.collectedIds.clear();
        broadcast(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:start' && room.hostId === clientId) {
        room.status = 'playing';
        room.collectedIds.clear();
        broadcast(room, { type: 'room:started', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:chat') {
        const text = sanitizeString(msg.text, '', 180);
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: generateId('msg'),
          sender: player.callsign,
          color: player.suitHex,
          text,
          ts: Date.now(),
        };
        room.messages.push(chatMsg);
        if (room.messages.length > 40) room.messages.shift();
        broadcast(room, { type: 'room:chat', message: chatMsg });
        return;
      }

      if (type === 'player:move') {
        player.x = sanitizeNum(msg.x, player.x);
        player.y = sanitizeNum(msg.y, player.y, -100, 300);
        player.z = sanitizeNum(msg.z, player.z);
        player.yaw = sanitizeNum(msg.yaw, player.yaw, -100, 100);
        player.speed = sanitizeNum(msg.speed, 0, 0, 100);

        broadcast(
          room,
          {
            type: 'player:moved',
            id: clientId,
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            speed: player.speed,
          },
          clientId,
        );
        return;
      }

      if (type === 'player:ping') {
        player.pingAt = Date.now();
        broadcast(room, {
          type: 'player:pinged',
          id: clientId,
          callsign: player.callsign,
          x: player.x,
          y: player.y,
          z: player.z,
          color: player.suitHex,
        });
        return;
      }

      if (type === 'relic:collect') {
        const relicId = sanitizeString(msg.relicId, '', 64);
        if (!relicId || room.collectedIds.has(relicId)) return;
        room.collectedIds.add(relicId);
        broadcast(room, {
          type: 'relic:collected',
          relicId,
          by: player.callsign,
          total: room.collectedIds.size,
        });
        return;
      }

      if (type === 'sandbox:spawn') {
        const propRaw = String(msg.propType || 'sphere');
        const propType: SandboxPropType = VALID_PROPS.has(propRaw)
          ? (propRaw as SandboxPropType)
          : 'sphere';
        broadcast(
          room,
          {
            type: 'sandbox:spawned',
            propType,
            x: sanitizeNum(msg.x, 0),
            y: sanitizeNum(msg.y, 4, -20, 100),
            z: sanitizeNum(msg.z, 0),
            vx: sanitizeNum(msg.vx, 0, -50, 50),
            vy: sanitizeNum(msg.vy, 0, -50, 50),
            vz: sanitizeNum(msg.vz, 0, -50, 50),
          },
          clientId,
        );
        return;
      }

      if (type === 'sandbox:pulse') {
        broadcast(
          room,
          {
            type: 'sandbox:pulsed',
            x: sanitizeNum(msg.x, player.x),
            y: sanitizeNum(msg.y, player.y, -20, 100),
            z: sanitizeNum(msg.z, player.z),
          },
          clientId,
        );
        return;
      }
    });

    socket.on('close', () => {
      removePlayerFromRoom(clientId, currentRoomCode);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.join(distDir, 'src/assets')));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Infinity World server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
