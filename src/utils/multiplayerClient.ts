import type { ChatMessage, RoomState, RoomSummary, SandboxPropType, WorldId } from '../types';

export interface MultiplayerHandlers {
  onConnected?: (clientId: string) => void;
  onConnectionChange?: (status: 'connecting' | 'connected' | 'disconnected') => void;
  onRoomJoined?: (room: RoomState, clientId: string) => void;
  onRoomState?: (room: RoomState) => void;
  onRoomStarted?: (room: RoomState) => void;
  onRoomLeft?: () => void;
  onChat?: (message: ChatMessage) => void;
  onPlayerMoved?: (data: {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
  }) => void;
  onPlayerPinged?: (data: {
    id: string;
    callsign: string;
    x: number;
    y: number;
    z: number;
    color: string;
  }) => void;
  onRelicCollected?: (data: { relicId: string; by: string; total: number }) => void;
  onSandboxSpawned?: (data: {
    propType: SandboxPropType;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
  }) => void;
  onSandboxPulsed?: (data: { x: number; y: number; z: number }) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private handlers: MultiplayerHandlers = {};
  private gameHandlers: Partial<MultiplayerHandlers> = {};
  private reconnectTimer: number | null = null;
  private intentionalClose = false;
  public clientId: string | null = null;
  public status: 'connecting' | 'connected' | 'disconnected' = 'disconnected';

  public setHandlers(handlers: MultiplayerHandlers) {
    this.handlers = handlers;
  }

  public setGameHandlers(handlers: Partial<MultiplayerHandlers>) {
    this.gameHandlers = handlers;
  }

  public connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionalClose = false;
    this.status = 'connecting';
    this.handlers.onConnectionChange?.('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.status = 'connected';
      this.handlers.onConnectionChange?.('connected');
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      const type = String(msg.type || '');
      switch (type) {
        case 'connected':
          this.clientId = String(msg.clientId || '');
          this.handlers.onConnected?.(this.clientId);
          break;
        case 'room:joined':
          this.clientId = String(msg.clientId || this.clientId || '');
          this.handlers.onRoomJoined?.(msg.room as RoomState, this.clientId);
          break;
        case 'room:state':
          this.handlers.onRoomState?.(msg.room as RoomState);
          break;
        case 'room:started':
          this.handlers.onRoomStarted?.(msg.room as RoomState);
          break;
        case 'room:left':
          this.handlers.onRoomLeft?.();
          break;
        case 'room:chat':
          this.handlers.onChat?.(msg.message as ChatMessage);
          break;
        case 'player:moved': {
          const payload = {
            id: String(msg.id),
            x: Number(msg.x),
            y: Number(msg.y),
            z: Number(msg.z),
            yaw: Number(msg.yaw),
            speed: Number(msg.speed),
          };
          this.handlers.onPlayerMoved?.(payload);
          this.gameHandlers.onPlayerMoved?.(payload);
          break;
        }
        case 'player:pinged': {
          const payload = {
            id: String(msg.id),
            callsign: String(msg.callsign),
            x: Number(msg.x),
            y: Number(msg.y),
            z: Number(msg.z),
            color: String(msg.color),
          };
          this.handlers.onPlayerPinged?.(payload);
          this.gameHandlers.onPlayerPinged?.(payload);
          break;
        }
        case 'relic:collected': {
          const payload = {
            relicId: String(msg.relicId),
            by: String(msg.by),
            total: Number(msg.total),
          };
          this.handlers.onRelicCollected?.(payload);
          this.gameHandlers.onRelicCollected?.(payload);
          break;
        }
        case 'sandbox:spawned': {
          const payload = {
            propType: msg.propType as SandboxPropType,
            x: Number(msg.x),
            y: Number(msg.y),
            z: Number(msg.z),
            vx: Number(msg.vx),
            vy: Number(msg.vy),
            vz: Number(msg.vz),
          };
          this.handlers.onSandboxSpawned?.(payload);
          this.gameHandlers.onSandboxSpawned?.(payload);
          break;
        }
        case 'sandbox:pulsed': {
          const payload = {
            x: Number(msg.x),
            y: Number(msg.y),
            z: Number(msg.z),
          };
          this.handlers.onSandboxPulsed?.(payload);
          this.gameHandlers.onSandboxPulsed?.(payload);
          break;
        }
        case 'error':
          this.handlers.onError?.(String(msg.message || 'Multiplayer error'));
          break;
      }
    };

    ws.onclose = () => {
      this.ws = null;
      this.status = 'disconnected';
      this.handlers.onConnectionChange?.('disconnected');
      if (!this.intentionalClose && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 2500);
      }
    };

    ws.onerror = () => {
      // handled by onclose
    };
  }

  public disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public createRoom(params: {
    name: string;
    worldId: WorldId;
    levelId: string;
    callsign: string;
    suitHex: string;
  }) {
    this.connect();
    this.send({ type: 'room:create', ...params });
  }

  public joinRoom(params: { code: string; callsign: string; suitHex: string }) {
    this.connect();
    this.send({ type: 'room:join', ...params });
  }

  public leaveRoom() {
    this.send({ type: 'room:leave' });
  }

  public setReady(ready: boolean) {
    this.send({ type: 'room:ready', ready });
  }

  public configureRoom(worldId: WorldId, levelId: string) {
    this.send({ type: 'room:config', worldId, levelId });
  }

  public startRoom() {
    this.send({ type: 'room:start' });
  }

  public sendChat(text: string) {
    this.send({ type: 'room:chat', text });
  }

  public sendMove(x: number, y: number, z: number, yaw: number, speed: number) {
    this.send({ type: 'player:move', x, y, z, yaw, speed });
  }

  public sendPing() {
    this.send({ type: 'player:ping' });
  }

  public collectRelic(relicId: string) {
    this.send({ type: 'relic:collect', relicId });
  }

  public spawnSandbox(
    propType: SandboxPropType,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
  ) {
    this.send({ type: 'sandbox:spawn', propType, x, y, z, vx, vy, vz });
  }

  public pulseSandbox(x: number, y: number, z: number) {
    this.send({ type: 'sandbox:pulse', x, y, z });
  }
}

export async function fetchOpenRooms(): Promise<RoomSummary[]> {
  try {
    const res = await fetch('/api/rooms');
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: RoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export const mpClient = new MultiplayerClient();
