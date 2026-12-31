/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { EmberfallEngine } from './game/engine';
import { MultiplayerClient } from './game/multiplayer';
import { soundEngine } from './game/audio';
import {
  DamagePopup,
  GamePhase,
  getMapById,
  HudSnapshot,
  KillFeedItem,
  MapId,
  MatchResult,
  MinimapActor,
  ModeId,
  SecuritySnapshot,
  SkinId,
  SwordSkinId,
  WeaponFinishId,
  WeaponId,
  ZoneState,
} from './game/types';
import { createInitialZone } from './game/rules';
import { LobbyOverlay } from './components/LobbyOverlay';
import { PlayingHUD } from './components/PlayingHUD';
import { GameOverModal, PauseModal } from './components/StatusModal';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  shield: 65,
  maxShield: 100,
  ep: 80,
  maxEp: 100,
  aliveCount: 16,
  totalCount: 16,
  kills: 0,
  damageDealt: 0,
  activeSlot: 0,
  weapons: [
    { id: 'm4_apex', ammo: 30, magSize: 30, reloading: false, reloadProgress: 1 },
    { id: 'mp40_fury', ammo: 28, magSize: 28, reloading: false, reloadProgress: 1 },
    { id: 'katana_blade', ammo: 1, magSize: 1, reloading: false, reloadProgress: 1 },
  ],
  glooCount: 3,
  grenadeCount: 2,
  medkitCount: 2,
  zonePhase: 1,
  zoneTimerSec: 18,
  zoneShrinking: false,
  outsideZone: false,
  zoneRadius: 88,
  pingMs: 18,
  playerCountOnline: 1,
  inMultiplayerRoom: false,
  roomId: null,
  hitMarkerType: 'none',
  hitMarkerSeq: 0,
  hurtSeq: 0,
  killBanner: null,
  pickupPrompt: null,
  sprinting: false,
  scoped: false,
  survivalSec: 0,
};

const INITIAL_SECURITY: SecuritySnapshot = {
  status: 'CLEAN',
  trustScore: 100,
  packetsValidated: 0,
  packetsRejected: 0,
  violations: [],
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EmberfallEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const phaseRef = useRef<GamePhase>('title');
  const queueTimerRef = useRef<number | null>(null);

  const [phase, setPhaseState] = useState<GamePhase>('title');
  const [callsign, setCallsign] = useState(
    () => localStorage.getItem('emberfall_callsign') || 'Vanguard',
  );
  const [skinId, setSkinId] = useState<SkinId>(
    () => (localStorage.getItem('emberfall_skin') as SkinId) || 'vanguard_obsidian',
  );
  const [finishId, setFinishId] = useState<WeaponFinishId>(
    () => (localStorage.getItem('emberfall_finish') as WeaponFinishId) || 'carbon',
  );
  const [swordSkinId, setSwordSkinId] = useState<SwordSkinId>(
    () => (localStorage.getItem('rushmode_sword') as SwordSkinId) || 'crimson_katana',
  );
  const [primaryGun, setPrimaryGun] = useState<WeaponId>(
    () => (localStorage.getItem('rushmode_primary') as WeaponId) || 'm4_apex',
  );
  const [secondaryGun, setSecondaryGun] = useState<WeaponId>(
    () => (localStorage.getItem('rushmode_secondary') as WeaponId) || 'mp40_fury',
  );
  const [mapId, setMapId] = useState<MapId>('suncoast');
  const [modeId, setModeId] = useState<ModeId>('classic_br');
  const [muted, setMuted] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [damagePopups, setDamagePopups] = useState<DamagePopup[]>([]);
  const [minimapActors, setMinimapActors] = useState<MinimapActor[]>([]);
  const [zone, setZone] = useState<ZoneState>(() => createInitialZone(88));
  const [arenaRadius, setArenaRadius] = useState(88);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);

  const [security, setSecurity] = useState<SecuritySnapshot>(INITIAL_SECURITY);
  const [onlineCount, setOnlineCount] = useState(1);
  const [pingMs, setPingMs] = useState(18);
  const [matchmakingElapsed, setMatchmakingElapsed] = useState(0);
  const [matchmakingPlayers, setMatchmakingPlayers] = useState(4);

  const setPhase = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    setPhaseState(next);
    document.body.dataset.state = next === 'matchmaking' ? 'title' : next;
    engineRef.current?.setPhase(next);
  }, []);

  const beginMatchImmediately = useCallback(() => {
    if (queueTimerRef.current) {
      window.clearInterval(queueTimerRef.current);
      queueTimerRef.current = null;
    }
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMapAndMode(mapId, modeId);
    engine.setLoadout(primaryGun, secondaryGun);
    engine.setCustomization(skinId, finishId, swordSkinId, callsign);
    engine.startMatch(true);
    setMatchResult(null);
    setDamagePopups([]);
    setPhase('playing');

    const sp = engine.getSpawnPosition();
    mpRef.current?.joinRoom({
      mapId,
      modeId,
      name: callsign,
      skin: skinId,
      finish: finishId,
      swordSkin: swordSkinId,
      x: sp.x,
      y: sp.y,
      z: sp.z,
    });
  }, [mapId, modeId, skinId, finishId, swordSkinId, primaryGun, secondaryGun, callsign, setPhase]);

  const handleStartQueue = useCallback(() => {
    if (phaseRef.current === 'matchmaking') return;
    soundEngine.unlock();
    setMatchmakingElapsed(0);
    setMatchmakingPlayers(Math.max(4, Math.min(14, onlineCount + 5)));
    setPhase('matchmaking');

    const started = performance.now();
    if (queueTimerRef.current) window.clearInterval(queueTimerRef.current);
    queueTimerRef.current = window.setInterval(() => {
      const elapsed = (performance.now() - started) / 1000;
      setMatchmakingElapsed(elapsed);
      setMatchmakingPlayers(Math.min(16, Math.floor(4 + elapsed * 7.5)));
      if (elapsed >= 1.65) {
        if (queueTimerRef.current) {
          window.clearInterval(queueTimerRef.current);
          queueTimerRef.current = null;
        }
        beginMatchImmediately();
      }
    }, 100);
  }, [onlineCount, beginMatchImmediately, setPhase]);

  const handleCancelQueue = useCallback(() => {
    if (queueTimerRef.current) {
      window.clearInterval(queueTimerRef.current);
      queueTimerRef.current = null;
    }
    setPhase('title');
  }, [setPhase]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current === 'playing') {
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      setPhase('playing');
    }
  }, [setPhase]);

  const handleReturnLobby = useCallback(() => {
    mpRef.current?.leaveRoom();
    setMatchResult(null);
    setPhase('title');
  }, [setPhase]);

  // Mount WebGL Engine & Multiplayer Client ONCE
  useEffect(() => {
    if (!mountRef.current) return;

    const mp = new MultiplayerClient({
      onWelcome: (_id, online) => {
        setOnlineCount(online);
        engineRef.current?.setNetworkMeta({ onlineCount: online });
      },
      onRoomJoined: (roomId, _humanCount, peers) => {
        engineRef.current?.setNetworkMeta({ roomId, inRoom: true });
        peers.forEach((p) => engineRef.current?.upsertPeer(p));
      },
      onPeerUpdate: (peer) => {
        engineRef.current?.upsertPeer(peer);
      },
      onPeerLeft: (id) => {
        engineRef.current?.removePeer(id);
      },
      onPeerShot: (fx) => {
        engineRef.current?.spawnRemoteShotFx(fx.ox, fx.oy, fx.oz, fx.tx, fx.ty, fx.tz, fx.weaponId);
      },
      onPeerGloo: (fx) => {
        engineRef.current?.spawnRemoteGloo(fx.x, fx.z, fx.yaw);
      },
      onPeerGrenade: (fx) => {
        engineRef.current?.spawnRemoteGrenade(fx.x, fx.y, fx.z, fx.vx, fx.vy, fx.vz, fx.id);
      },
      onPeerSlash: (fx) => {
        engineRef.current?.spawnRemoteSlash(fx.x, fx.y, fx.z, fx.yaw, fx.swordSkin);
      },
      onCorrection: (x, y, z) => {
        engineRef.current?.applyServerCorrection(x, y, z);
      },
      onSecurityUpdate: (snap) => {
        setSecurity(snap);
      },
      onPing: (ms, online) => {
        setPingMs(ms);
        setOnlineCount(online);
        engineRef.current?.setNetworkMeta({ pingMs: ms, onlineCount: online });
      },
    });
    mp.connect();
    mpRef.current = mp;

    const engine = new EmberfallEngine(mountRef.current, {
      onHudUpdate: (snap) => setHud(snap),
      onKillFeed: (items) => setKillFeed(items),
      onDamagePopup: (popup) => {
        setDamagePopups((prev) => [...prev.slice(-7), popup]);
        window.setTimeout(() => {
          setDamagePopups((prev) => prev.filter((item) => item.id !== popup.id));
        }, 720);
      },
      onGameOver: (result) => {
        setMatchResult({ ...result, trustScore: security.trustScore });
        setPhase('gameover');
      },
      onMinimap: (actors, z, radius) => {
        setMinimapActors(actors);
        setZone(z);
        setArenaRadius(radius);
      },
      onSendMove: (payload) => mp.sendMove(payload),
      onSendShot: (payload) => mp.sendShot(payload),
      onSendGloo: (x, z, yaw) => mp.sendGloo(x, z, yaw),
      onSendGrenade: (x, y, z, vx, vy, vz) => mp.sendGrenade(x, y, z, vx, vy, vz),
      onSendSlash: (x, y, z, yaw, sw) => mp.sendSlash(x, y, z, yaw, sw),
    });
    engineRef.current = engine;
    document.body.dataset.state = 'title';

    // Support ?autostart=1 to jump straight into active play with saved loadout
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.setLoadout(primaryGun, secondaryGun);
      engine.setCustomization(skinId, finishId, swordSkinId, callsign);
      engine.startMatch();
      setPhase('playing');
    }

    return () => {
      if (queueTimerRef.current) window.clearInterval(queueTimerRef.current);
      engine.dispose();
      engineRef.current = null;
      mp.dispose();
      mpRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync customization changes live into 3D showcase
  useEffect(() => {
    engineRef.current?.setCustomization(skinId, finishId, swordSkinId, callsign);
    mpRef.current?.updateProfile(callsign, skinId, finishId, swordSkinId);
    localStorage.setItem('emberfall_skin', skinId);
    localStorage.setItem('emberfall_finish', finishId);
    localStorage.setItem('rushmode_sword', swordSkinId);
    localStorage.setItem('emberfall_callsign', callsign);
  }, [skinId, finishId, swordSkinId, callsign]);

  useEffect(() => {
    engineRef.current?.setLoadout(primaryGun, secondaryGun);
    localStorage.setItem('rushmode_primary', primaryGun);
    localStorage.setItem('rushmode_secondary', secondaryGun);
  }, [primaryGun, secondaryGun]);

  // Sync map & event mode selection live into 3D showcase backdrop
  useEffect(() => {
    engineRef.current?.setMapAndMode(mapId, modeId);
    setArenaRadius(getMapById(mapId).arenaRadius);
  }, [mapId, modeId]);

  // Global keyboard shortcuts (Enter/Space to start on title, Esc/P to pause, M mute)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (typing) return;

      if (phaseRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        beginMatchImmediately();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          e.preventDefault();
          handlePause();
        }
      } else if (e.code === 'KeyM') {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [beginMatchImmediately, handlePause, handleToggleMute]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b0f14]">
      {/* Isolated WebGL canvas mount — never re-rendered by HUD state changes */}
      <div
        ref={mountRef}
        data-testid="game-canvas"
        className="fixed inset-0 w-full h-full"
      />

      {(phase === 'title' || phase === 'matchmaking') && (
        <LobbyOverlay
          callsign={callsign}
          onCallsignChange={setCallsign}
          skinId={skinId}
          onSelectSkin={setSkinId}
          finishId={finishId}
          onSelectFinish={setFinishId}
          swordSkinId={swordSkinId}
          onSelectSwordSkin={setSwordSkinId}
          primaryGun={primaryGun}
          onSelectPrimaryGun={setPrimaryGun}
          secondaryGun={secondaryGun}
          onSelectSecondaryGun={setSecondaryGun}
          mapId={mapId}
          onSelectMap={setMapId}
          modeId={modeId}
          onSelectMode={setModeId}
          onStartPlay={handleStartQueue}
          isMatchmaking={phase === 'matchmaking'}
          matchmakingElapsed={matchmakingElapsed}
          matchmakingPlayers={matchmakingPlayers}
          onCancelMatchmaking={handleCancelQueue}
          security={security}
          onlineCount={onlineCount}
          pingMs={pingMs}
          muted={muted}
          onToggleMute={handleToggleMute}
          onSecurityProbe={(kind) => mpRef.current?.sendSecurityProbe(kind)}
        />
      )}

      {phase === 'playing' && (
        <PlayingHUD
          hud={hud}
          killFeed={killFeed}
          damagePopups={damagePopups}
          minimapActors={minimapActors}
          zone={zone}
          arenaRadius={arenaRadius}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={beginMatchImmediately}
          onMobileMove={(mx, my, firing) => engineRef.current?.setMobileControls(mx, my, firing)}
          onMobileAction={(action) => engineRef.current?.triggerMobileAction(action)}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          onResume={() => setPhase('playing')}
          onRestart={beginMatchImmediately}
          onReturnLobby={handleReturnLobby}
        />
      )}

      {phase === 'gameover' && matchResult && (
        <GameOverModal
          result={matchResult}
          onPlayAgain={beginMatchImmediately}
          onReturnLobby={handleReturnLobby}
        />
      )}
    </main>
  );
}
