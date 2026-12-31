import {
  MapId,
  ModeId,
  RemotePlayerState,
  SecuritySnapshot,
  SkinId,
  SwordSkinId,
  WeaponFinishId,
  WeaponId,
} from './types';

export interface MultiplayerCallbacks {
  onWelcome?: (id: string, online: number) => void;
  onRoomJoined?: (roomId: string, humanCount: number, peers: RemotePlayerState[]) => void;
  onPeerUpdate?: (peer: RemotePlayerState) => void;
  onPeerLeft?: (id: string) => void;
  onPeerShot?: (fx: {
    id: string;
    weaponId: WeaponId;
    ox: number;
    oy: number;
    oz: number;
    tx: number;
    ty: number;
    tz: number;
  }) => void;
  onPeerGloo?: (fx: { id: string; x: number; z: number; yaw: number }) => void;
  onPeerSlash?: (fx: {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    swordSkin: SwordSkinId;
  }) => void;
  onPeerGrenade?: (fx: {
    id: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
  }) => void;
  onCorrection?: (x: number, y: number, z: number) => void;
  onSecurityUpdate?: (snap: SecuritySnapshot) => void;
  onPing?: (pingMs: number, online: number) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerCallbacks;
  private seq = 1;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private closedByUser = false;
  public connected = false;
  public playerId = 'local';
  public onlineCount = 1;
  public pingMs = 18;
  public roomId: string | null = null;

  constructor(callbacks: MultiplayerCallbacks) {
    this.cb = callbacks;
  }

  public connect() {
    this.closedByUser = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.sendPing();
        if (this.pingTimer) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => this.sendPing(), 4000);
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'welcome') {
          this.playerId = String(msg.id || 'local');
          this.onlineCount = Number(msg.online) || 1;
          this.cb.onWelcome?.(this.playerId, this.onlineCount);
          if (msg.security) this.cb.onSecurityUpdate?.(msg.security as SecuritySnapshot);
        } else if (type === 'pong') {
          const sent = Number(msg.ts) || Date.now();
          this.pingMs = Math.max(4, Math.min(999, Date.now() - sent));
          this.onlineCount = Number(msg.online) || this.onlineCount;
          this.cb.onPing?.(this.pingMs, this.onlineCount);
        } else if (type === 'room:joined') {
          this.roomId = String(msg.roomId || '');
          this.cb.onRoomJoined?.(
            this.roomId,
            Number(msg.humanCount) || 1,
            (msg.peers as RemotePlayerState[]) || [],
          );
          if (msg.security) this.cb.onSecurityUpdate?.(msg.security as SecuritySnapshot);
        } else if (type === 'room:player_joined' && msg.player) {
          this.cb.onPeerUpdate?.(msg.player as RemotePlayerState);
        } else if (type === 'player:state') {
          this.cb.onPeerUpdate?.(msg as unknown as RemotePlayerState);
        } else if (type === 'room:player_left') {
          this.cb.onPeerLeft?.(String(msg.id || ''));
        } else if (type === 'player:shot_fx') {
          this.cb.onPeerShot?.({
            id: String(msg.id || ''),
            weaponId: String(msg.weaponId || 'm4_apex') as WeaponId,
            ox: Number(msg.ox) || 0,
            oy: Number(msg.oy) || 1.4,
            oz: Number(msg.oz) || 0,
            tx: Number(msg.tx) || 0,
            ty: Number(msg.ty) || 1.4,
            tz: Number(msg.tz) || 0,
          });
        } else if (type === 'player:gloo_fx') {
          this.cb.onPeerGloo?.({
            id: String(msg.id || ''),
            x: Number(msg.x) || 0,
            z: Number(msg.z) || 0,
            yaw: Number(msg.yaw) || 0,
          });
        } else if (type === 'player:slash_fx') {
          this.cb.onPeerSlash?.({
            id: String(msg.id || ''),
            x: Number(msg.x) || 0,
            y: Number(msg.y) || 1.2,
            z: Number(msg.z) || 0,
            yaw: Number(msg.yaw) || 0,
            swordSkin: String(msg.swordSkin || 'crimson_katana') as SwordSkinId,
          });
        } else if (type === 'player:grenade_fx') {
          this.cb.onPeerGrenade?.({
            id: String(msg.id || ''),
            x: Number(msg.x) || 0,
            y: Number(msg.y) || 1.2,
            z: Number(msg.z) || 0,
            vx: Number(msg.vx) || 0,
            vy: Number(msg.vy) || 0,
            vz: Number(msg.vz) || 0,
          });
        } else if (type === 'ac:correction') {
          this.cb.onCorrection?.(Number(msg.x) || 0, Number(msg.y) || 0, Number(msg.z) || 0);
        } else if (type === 'ac:update') {
          this.cb.onSecurityUpdate?.({
            status: (msg.status as SecuritySnapshot['status']) || 'CLEAN',
            trustScore: Number(msg.trustScore ?? 100),
            packetsValidated: Number(msg.packetsValidated ?? 0),
            packetsRejected: Number(msg.packetsRejected ?? 0),
            violations: (msg.violations as SecuritySnapshot['violations']) || [],
          });
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.ws = null;
        if (this.pingTimer) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (!this.closedByUser) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 3000);
        }
      };

      ws.onerror = () => {
        // Handled cleanly in onclose
      };
    } catch {
      this.connected = false;
    }
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private sendPing() {
    this.send({ type: 'ping', ts: Date.now() });
  }

  public updateProfile(name: string, skin: SkinId, finish: WeaponFinishId, swordSkin: SwordSkinId) {
    this.send({ type: 'profile:update', name, skin, finish, swordSkin });
  }

  public joinRoom(payload: {
    mapId: MapId;
    modeId: ModeId;
    name: string;
    skin: SkinId;
    finish: WeaponFinishId;
    swordSkin: SwordSkinId;
    x: number;
    y: number;
    z: number;
  }) {
    this.seq = 1;
    this.send({ type: 'queue:join', ...payload });
  }

  public leaveRoom() {
    this.roomId = null;
    this.send({ type: 'queue:leave' });
  }

  public sendMove(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    hp: number;
    alive: boolean;
    sprinting: boolean;
    weaponId: WeaponId;
  }) {
    this.send({ type: 'player:move', seq: this.seq++, ...payload });
  }

  public sendShot(payload: {
    weaponId: WeaponId;
    ox: number;
    oy: number;
    oz: number;
    tx: number;
    ty: number;
    tz: number;
    dist?: number;
    dmg?: number;
    headshot?: boolean;
  }) {
    this.send({ type: 'player:shoot', seq: this.seq++, ...payload });
  }

  public sendSlash(x: number, y: number, z: number, yaw: number, swordSkin: SwordSkinId) {
    this.send({ type: 'player:slash', seq: this.seq++, x, y, z, yaw, swordSkin });
  }

  public sendGloo(x: number, z: number, yaw: number) {
    this.send({ type: 'player:gloo', x, z, yaw });
  }

  public sendGrenade(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    this.send({ type: 'player:grenade', x, y, z, vx, vy, vz });
  }

  public sendSecurityProbe(kind: 'speed' | 'rapid_fire' | 'damage_tamper' | 'reset') {
    this.send({ type: 'ac:probe', kind });
  }

  public dispose() {
    this.closedByUser = true;
    if (this.pingTimer) window.clearInterval(this.pingTimer);
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }
}
