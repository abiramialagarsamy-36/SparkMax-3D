import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createPlayerACState,
  getACStatus,
  type PlayerAntiCheatState,
  validateCooldownAction,
  validateMovePacket,
  validateShotPacket,
} from './src/game/antiCheat.ts';
import {
  type AntiCheatEvent,
  getMapById,
  getModeById,
  type MapId,
  type ModeId,
  type SkinId,
  type SwordSkinId,
  type WeaponFinishId,
  type WeaponId,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface ClientSession {
  id: string;
  name: string;
  skin: SkinId;
  finish: WeaponFinishId;
  swordSkin: SwordSkinId;
  weaponId: WeaponId;
  ws: WebSocket;
  roomId: string | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  alive: boolean;
  ac: PlayerAntiCheatState;
}

interface Room {
  id: string;
  mapId: MapId;
  modeId: ModeId;
  createdAt: number;
  started: boolean;
  members: Map<string, ClientSession>;
}

const clients = new Map<string, ClientSession>();
const rooms = new Map<string, Room>();
const globalViolations: AntiCheatEvent[] = [];

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(room: Room, payload: Record<string, unknown>, excludeId?: string) {
  const data = JSON.stringify(payload);
  for (const member of room.members.values()) {
    if (excludeId && member.id === excludeId) continue;
    if (member.ws.readyState === WebSocket.OPEN) {
      member.ws.send(data);
    }
  }
}

function pushViolation(event: AntiCheatEvent) {
  globalViolations.unshift(event);
  if (globalViolations.length > 40) globalViolations.length = 40;
}

function findOrCreateRoom(mapId: MapId, modeId: ModeId): Room {
  for (const room of rooms.values()) {
    if (room.mapId === mapId && room.modeId === modeId && room.members.size < 16) {
      return room;
    }
  }
  const id = `RM-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const room: Room = {
    id,
    mapId,
    modeId,
    createdAt: Date.now(),
    started: true,
    members: new Map(),
  };
  rooms.set(id, room);
  return room;
}

function buildSecurityPayload(session: ClientSession) {
  return {
    type: 'ac:update',
    status: getACStatus(session.ac),
    trustScore: session.ac.trustScore,
    packetsValidated: session.ac.packetsValidated,
    packetsRejected: session.ac.packetsRejected,
    violations: session.ac.violations.slice(0, 12),
  };
}

function removeFromRoom(session: ClientSession) {
  if (!session.roomId) return;
  const room = rooms.get(session.roomId);
  if (room) {
    room.members.delete(session.id);
    broadcastToRoom(room, { type: 'room:player_left', id: session.id });
    if (room.members.size === 0) {
      rooms.delete(room.id);
    }
  }
  session.roomId = null;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      online: clients.size,
      activeRooms: rooms.size,
      antiCheatEnforced: true,
    });
  });

  app.get('/api/matchmaking/status', (_req, res) => {
    res.json({
      onlinePlayers: Math.max(1, clients.size),
      activeRooms: rooms.size,
      recentViolations: globalViolations.slice(0, 10),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const id = `p_${Math.random().toString(36).slice(2, 10)}`;
    const session: ClientSession = {
      id,
      name: `Operator-${id.slice(2, 5).toUpperCase()}`,
      skin: 'vanguard_obsidian',
      finish: 'carbon',
      swordSkin: 'crimson_katana',
      weaponId: 'm4_apex',
      ws,
      roomId: null,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      hp: 100,
      alive: true,
      ac: createPlayerACState(id, `Operator-${id.slice(2, 5).toUpperCase()}`),
    };
    clients.set(id, session);

    sendJson(ws, {
      type: 'welcome',
      id,
      online: clients.size,
      security: buildSecurityPayload(session),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const now = Date.now();
      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: msg.ts, online: clients.size });
        return;
      }

      if (type === 'profile:update') {
        const cleanName = String(msg.name || session.name).trim().slice(0, 18) || session.name;
        session.name = cleanName;
        session.ac.playerName = cleanName;
        if (typeof msg.skin === 'string') session.skin = msg.skin as SkinId;
        if (typeof msg.finish === 'string') session.finish = msg.finish as WeaponFinishId;
        if (typeof msg.swordSkin === 'string') session.swordSkin = msg.swordSkin as SwordSkinId;
        return;
      }

      if (type === 'queue:join') {
        removeFromRoom(session);
        const mapId = (String(msg.mapId || 'suncoast') as MapId);
        const modeId = (String(msg.modeId || 'classic_br') as ModeId);
        const cleanName = String(msg.name || session.name).trim().slice(0, 18) || session.name;
        session.name = cleanName;
        session.ac.playerName = cleanName;
        if (typeof msg.skin === 'string') session.skin = msg.skin as SkinId;
        if (typeof msg.finish === 'string') session.finish = msg.finish as WeaponFinishId;
        if (typeof msg.swordSkin === 'string') session.swordSkin = msg.swordSkin as SwordSkinId;

        const room = findOrCreateRoom(mapId, modeId);
        session.roomId = room.id;
        session.hp = 100;
        session.alive = true;
        session.x = Number(msg.x) || 0;
        session.y = Number(msg.y) || 0;
        session.z = Number(msg.z) || 0;

        // Reset anti-cheat position anchor for fresh match drop
        session.ac.lastX = session.x;
        session.ac.lastY = session.y;
        session.ac.lastZ = session.z;
        session.ac.lastMoveTs = now;
        session.ac.lastSeq = -1;
        session.ac.lastShotTs = 0;

        room.members.set(session.id, session);

        const peers = Array.from(room.members.values())
          .filter((m) => m.id !== session.id)
          .map((m) => ({
            id: m.id,
            name: m.name,
            skin: m.skin,
            finish: m.finish,
            swordSkin: m.swordSkin,
            weaponId: m.weaponId,
            x: m.x,
            y: m.y,
            z: m.z,
            yaw: m.yaw,
            hp: m.hp,
            alive: m.alive,
          }));

        sendJson(ws, {
          type: 'room:joined',
          roomId: room.id,
          mapId: room.mapId,
          modeId: room.modeId,
          humanCount: room.members.size,
          peers,
          security: buildSecurityPayload(session),
        });

        broadcastToRoom(
          room,
          {
            type: 'room:player_joined',
            player: {
              id: session.id,
              name: session.name,
              skin: session.skin,
              finish: session.finish,
              swordSkin: session.swordSkin,
              weaponId: session.weaponId,
              x: session.x,
              y: session.y,
              z: session.z,
              yaw: session.yaw,
              hp: session.hp,
              alive: session.alive,
            },
          },
          session.id,
        );
        return;
      }

      if (type === 'queue:leave') {
        removeFromRoom(session);
        return;
      }

      if (type === 'player:move') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        const mapDef = getMapById(room?.mapId ?? 'suncoast');
        const modeDef = getModeById(room?.modeId ?? 'classic_br');
        const res = validateMovePacket(session.ac, {
          x: Number(msg.x),
          y: Number(msg.y),
          z: Number(msg.z),
          ts: now,
          seq: Number(msg.seq) || 0,
          arenaRadius: mapDef.arenaRadius,
          dashAllowed: Boolean(msg.sprinting),
          gravityMult: modeDef.gravityMult,
        });

        if (!res.allowed) {
          if (res.event) pushViolation(res.event);
          sendJson(ws, {
            type: 'ac:correction',
            x: res.correctedX ?? session.x,
            y: res.correctedY ?? session.y,
            z: res.correctedZ ?? session.z,
            event: res.event,
            trustScore: res.trustScore,
            status: res.status,
          });
          sendJson(ws, buildSecurityPayload(session));
          return;
        }

        session.x = res.correctedX ?? session.x;
        session.y = res.correctedY ?? session.y;
        session.z = res.correctedZ ?? session.z;
        session.yaw = Number(msg.yaw) || 0;
        session.hp = Math.max(0, Math.min(100, Number(msg.hp) || session.hp));
        session.alive = Boolean(msg.alive ?? true);
        if (typeof msg.weaponId === 'string') {
          session.weaponId = msg.weaponId as WeaponId;
        }

        if (room) {
          broadcastToRoom(
            room,
            {
              type: 'player:state',
              id: session.id,
              name: session.name,
              skin: session.skin,
              finish: session.finish,
              swordSkin: session.swordSkin,
              weaponId: session.weaponId,
              x: session.x,
              y: session.y,
              z: session.z,
              yaw: session.yaw,
              hp: session.hp,
              alive: session.alive,
            },
            session.id,
          );
        }
        return;
      }

      if (type === 'player:shoot') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        const modeDef = getModeById(room?.modeId ?? 'classic_br');
        const weaponId = String(msg.weaponId || 'm4_apex') as WeaponId;
        const res = validateShotPacket(session.ac, {
          weaponId,
          ts: now,
          seq: Number(msg.seq) || 0,
          distanceToTarget: typeof msg.dist === 'number' ? msg.dist : undefined,
          claimedDamage: typeof msg.dmg === 'number' ? msg.dmg : undefined,
          headshot: Boolean(msg.headshot),
          damageMult: modeDef.damageMult,
        });

        if (!res.allowed) {
          if (res.event) pushViolation(res.event);
          sendJson(ws, buildSecurityPayload(session));
          return;
        }

        if (room) {
          broadcastToRoom(
            room,
            {
              type: 'player:shot_fx',
              id: session.id,
              weaponId,
              ox: Number(msg.ox) || session.x,
              oy: Number(msg.oy) || session.y + 1.4,
              oz: Number(msg.oz) || session.z,
              tx: Number(msg.tx) || session.x,
              ty: Number(msg.ty) || session.y + 1.4,
              tz: Number(msg.tz) || session.z,
            },
            session.id,
          );
        }
        return;
      }

      if (type === 'player:gloo') {
        const res = validateCooldownAction(session.ac, 'gloo', now);
        if (!res.allowed) {
          if (res.event) pushViolation(res.event);
          sendJson(ws, buildSecurityPayload(session));
          return;
        }
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (room) {
          broadcastToRoom(
            room,
            {
              type: 'player:gloo_fx',
              id: session.id,
              x: Number(msg.x) || 0,
              z: Number(msg.z) || 0,
              yaw: Number(msg.yaw) || 0,
            },
            session.id,
          );
        }
        return;
      }

      if (type === 'player:slash') {
        const res = validateShotPacket(session.ac, {
          weaponId: 'katana_blade',
          ts: now,
          seq: Number(msg.seq) || 0,
        });
        if (!res.allowed) {
          if (res.event) pushViolation(res.event);
          sendJson(ws, buildSecurityPayload(session));
          return;
        }
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (room) {
          broadcastToRoom(
            room,
            {
              type: 'player:slash_fx',
              id: session.id,
              x: Number(msg.x) || session.x,
              y: Number(msg.y) || session.y + 1.2,
              z: Number(msg.z) || session.z,
              yaw: Number(msg.yaw) || session.yaw,
              swordSkin: String(msg.swordSkin || session.swordSkin),
            },
            session.id,
          );
        }
        return;
      }

      if (type === 'player:grenade') {
        const res = validateCooldownAction(session.ac, 'grenade', now);
        if (!res.allowed) {
          if (res.event) pushViolation(res.event);
          sendJson(ws, buildSecurityPayload(session));
          return;
        }
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (room) {
          broadcastToRoom(
            room,
            {
              type: 'player:grenade_fx',
              id: session.id,
              x: Number(msg.x) || 0,
              y: Number(msg.y) || 1.2,
              z: Number(msg.z) || 0,
              vx: Number(msg.vx) || 0,
              vy: Number(msg.vy) || 0,
              vz: Number(msg.vz) || 0,
            },
            session.id,
          );
        }
        return;
      }

      // Live Anti-Cheat self-test probe so users can verify server rejection
      if (type === 'ac:probe') {
        const kind = String(msg.kind || 'speed');
        if (kind === 'reset') {
          session.ac.trustScore = 100;
          session.ac.violations = [];
          session.ac.packetsRejected = 0;
          session.ac.kicked = false;
          session.ac.tempBlockedUntil = 0;
          sendJson(ws, buildSecurityPayload(session));
          return;
        }
        if (kind === 'speed') {
          const probeRes = validateMovePacket(session.ac, {
            x: session.ac.lastX + 14.5,
            y: session.ac.lastY,
            z: session.ac.lastZ,
            ts: session.ac.lastMoveTs + 90,
            seq: session.ac.lastSeq + 1,
            arenaRadius: 88,
          });
          if (probeRes.event) pushViolation(probeRes.event);
          sendJson(ws, buildSecurityPayload(session));
          return;
        }
        if (kind === 'rapid_fire') {
          validateShotPacket(session.ac, { weaponId: 'awm_zenith', ts: now, seq: 9901, distanceToTarget: 40 });
          const probeRes = validateShotPacket(session.ac, {
            weaponId: 'awm_zenith',
            ts: now + 60,
            seq: 9902,
            distanceToTarget: 40,
          });
          if (probeRes.event) pushViolation(probeRes.event);
          sendJson(ws, buildSecurityPayload(session));
          return;
        }
        if (kind === 'damage_tamper') {
          const probeRes = validateShotPacket(session.ac, {
            weaponId: 'm4_apex',
            ts: now + 5000,
            seq: 9903,
            distanceToTarget: 20,
            claimedDamage: 950,
            headshot: false,
          });
          if (probeRes.event) pushViolation(probeRes.event);
          sendJson(ws, buildSecurityPayload(session));
          return;
        }
      }
    });

    ws.on('close', () => {
      removeFromRoom(session);
      clients.delete(id);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RUSH MODE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
