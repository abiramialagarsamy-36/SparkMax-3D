import React, { useState } from 'react';
import {
  Crosshair,
  Map as MapIcon,
  Play,
  Shield,
  Shirt,
  Sword,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  getMapById,
  getModeById,
  getSkinById,
  getSwordSkinById,
  GUN_LIST,
  MAP_CATALOG,
  MapId,
  MODE_CATALOG,
  ModeId,
  SecuritySnapshot,
  SKIN_CATALOG,
  SkinId,
  SWORD_SKIN_CATALOG,
  SwordSkinId,
  WEAPON_CATALOG,
  WEAPON_FINISH_CATALOG,
  WeaponFinishId,
  WeaponId,
} from '../game/types';
import { TitleEmblem } from './TitleEmblem';

type LobbyDrawer = 'none' | 'loadout' | 'modes' | 'security';
type VaultTab = 'skins' | 'guns' | 'swords';

interface LobbyOverlayProps {
  callsign: string;
  onCallsignChange: (val: string) => void;
  skinId: SkinId;
  onSelectSkin: (id: SkinId) => void;
  finishId: WeaponFinishId;
  onSelectFinish: (id: WeaponFinishId) => void;
  swordSkinId: SwordSkinId;
  onSelectSwordSkin: (id: SwordSkinId) => void;
  primaryGun: WeaponId;
  onSelectPrimaryGun: (id: WeaponId) => void;
  secondaryGun: WeaponId;
  onSelectSecondaryGun: (id: WeaponId) => void;
  mapId: MapId;
  onSelectMap: (id: MapId) => void;
  modeId: ModeId;
  onSelectMode: (id: ModeId) => void;
  onStartPlay: () => void;
  isMatchmaking: boolean;
  matchmakingElapsed: number;
  matchmakingPlayers: number;
  onCancelMatchmaking: () => void;
  security: SecuritySnapshot;
  onlineCount: number;
  pingMs: number;
  muted: boolean;
  onToggleMute: () => void;
  onSecurityProbe: (kind: 'speed' | 'rapid_fire' | 'damage_tamper' | 'reset') => void;
}

export function LobbyOverlay({
  callsign,
  onCallsignChange,
  skinId,
  onSelectSkin,
  finishId,
  onSelectFinish,
  swordSkinId,
  onSelectSwordSkin,
  primaryGun,
  onSelectPrimaryGun,
  secondaryGun,
  onSelectSecondaryGun,
  mapId,
  onSelectMap,
  modeId,
  onSelectMode,
  onStartPlay,
  isMatchmaking,
  matchmakingElapsed,
  matchmakingPlayers,
  onCancelMatchmaking,
  security,
  onlineCount,
  pingMs,
  muted,
  onToggleMute,
  onSecurityProbe,
}: LobbyOverlayProps) {
  const [drawer, setDrawer] = useState<LobbyDrawer>('none');
  const [vaultTab, setVaultTab] = useState<VaultTab>('skins');
  const [gunSlotEdit, setGunSlotEdit] = useState<'primary' | 'secondary'>('primary');
  const activeMap = getMapById(mapId);
  const activeMode = getModeById(modeId);
  const activeSkin = getSkinById(skinId);
  const activeSword = getSwordSkinById(swordSkinId);

  const toggleDrawer = (target: LobbyDrawer) => {
    setDrawer((prev) => (prev === target ? 'none' : target));
  };

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-5 sm:p-8">
      {/* Subtle left contrast scrim keeping the right-side 3D operator crystal clear */}
      <div
        className="fixed inset-0 pointer-events-none -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,13,18,0.82) 0%, rgba(9,13,18,0.42) 40%, rgba(9,13,18,0.08) 72%, rgba(9,13,18,0.34) 100%)',
        }}
      />

      {/* Top row: Title Emblem & Mute button */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto space-y-3">
          <TitleEmblem />
          <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-300 hud-text-shadow">
            <span>{activeMap.name}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{activeMode.name}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-mono-num text-amber-300">{onlineCount} Online</span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto w-10 h-10 flex items-center justify-center rounded-md border border-white/15 bg-[#0c1118]/85 text-slate-200 hover:bg-[#17202c] hover:text-amber-300 transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Middle slide-out panel (only visible when user opens Vault / Maps & Events / Security) */}
      {drawer !== 'none' && !isMatchmaking && (
        <aside
          aria-label="Lobby Panel"
          className="pointer-events-auto my-auto max-w-[560px] w-full max-h-[70vh] flex flex-col rounded-lg border border-white/15 bg-[#0b0f16]/95 shadow-2xl p-5"
          style={{ animation: 'slidePanelIn 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        >
          <div className="shrink-0 flex items-center justify-between border-b border-white/10 pb-3 mb-4">
            <h2 className="font-display text-lg font-bold tracking-wide text-white">
              {drawer === 'loadout'
                ? 'Free Vault · Skins, Guns & Katana'
                : drawer === 'modes'
                  ? 'Battle Royale Maps & Event Modes'
                  : 'FairPlay Anti-Cheat Protection'}
            </h2>
            <button
              type="button"
              onClick={() => setDrawer('none')}
              aria-label="Close panel"
              className="w-8 h-8 flex items-center justify-center rounded border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          {drawer === 'loadout' && (
            <div className="space-y-4">
              {/* Callsign input */}
              <div className="flex items-center gap-3">
                <label
                  htmlFor="callsign-input"
                  className="text-xs font-medium text-slate-400 shrink-0"
                >
                  Callsign
                </label>
                <input
                  id="callsign-input"
                  type="text"
                  maxLength={16}
                  value={callsign}
                  onChange={(e) => onCallsignChange(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-sm bg-[#141b26] border border-white/15 rounded-md text-white focus:outline-none focus:border-amber-400"
                  placeholder="Enter callsign"
                />
              </div>

              {/* Segmented Vault Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-md bg-[#121822] border border-white/10 sticky top-0 z-10">
                <button
                  type="button"
                  onClick={() => setVaultTab('skins')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    vaultTab === 'skins'
                      ? 'bg-amber-500 text-[#0b0f16]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Shirt className="w-3.5 h-3.5" />
                  <span>Skins ({SKIN_CATALOG.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVaultTab('guns')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    vaultTab === 'guns'
                      ? 'bg-amber-500 text-[#0b0f16]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Guns ({GUN_LIST.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVaultTab('swords')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    vaultTab === 'swords'
                      ? 'bg-amber-500 text-[#0b0f16]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Sword className="w-3.5 h-3.5" />
                  <span>Swords ({SWORD_SKIN_CATALOG.length})</span>
                </button>
              </div>

              {vaultTab === 'skins' && (
                <div>
                  <div className="text-xs font-medium text-slate-400 mb-2">
                    All Unlocked · <span className="text-amber-300">{activeSkin.name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {SKIN_CATALOG.map((skin) => {
                      const selected = skin.id === skinId;
                      return (
                        <button
                          key={skin.id}
                          type="button"
                          onClick={() => onSelectSkin(skin.id)}
                          className={`text-left p-2.5 rounded-md border transition-colors cursor-pointer ${
                            selected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-white/10 bg-[#121822] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="text-sm font-semibold text-white truncate">
                              {skin.name}
                            </span>
                            <span
                              className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20"
                              style={{ backgroundColor: skin.accent }}
                              aria-hidden="true"
                            />
                          </div>
                          <div className="text-[11px] text-emerald-300/90 mb-1.5">{skin.tier}</div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-1.5 w-6 rounded-xs"
                              style={{ backgroundColor: skin.primary }}
                            />
                            <span
                              className="h-1.5 w-6 rounded-xs"
                              style={{ backgroundColor: skin.secondary }}
                            />
                            <span
                              className="h-1.5 w-6 rounded-xs"
                              style={{ backgroundColor: skin.visor }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {vaultTab === 'guns' && (
                <div className="space-y-4">
                  {/* Slot selector */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGunSlotEdit('primary')}
                      className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                        gunSlotEdit === 'primary'
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-[#121822] hover:border-white/25'
                      }`}
                    >
                      <div className="text-[10px] text-slate-400">Primary Slot [1]</div>
                      <div className="text-sm font-semibold text-white truncate">
                        {WEAPON_CATALOG[primaryGun].name}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGunSlotEdit('secondary')}
                      className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                        gunSlotEdit === 'secondary'
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-[#121822] hover:border-white/25'
                      }`}
                    >
                      <div className="text-[10px] text-slate-400">Secondary Slot [2]</div>
                      <div className="text-sm font-semibold text-white truncate">
                        {WEAPON_CATALOG[secondaryGun].name}
                      </div>
                    </button>
                  </div>

                  {/* Gun catalog */}
                  <div className="grid grid-cols-2 gap-2">
                    {GUN_LIST.map((gun) => {
                      const activeGunId = gunSlotEdit === 'primary' ? primaryGun : secondaryGun;
                      const selected = gun.id === activeGunId;
                      return (
                        <button
                          key={gun.id}
                          type="button"
                          onClick={() =>
                            gunSlotEdit === 'primary'
                              ? onSelectPrimaryGun(gun.id)
                              : onSelectSecondaryGun(gun.id)
                          }
                          className={`text-left p-2.5 rounded-md border transition-colors cursor-pointer ${
                            selected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-white/10 bg-[#121822] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white truncate">
                              {gun.name}
                            </span>
                            <span className="text-[10px] text-emerald-300 font-medium shrink-0">
                              Free
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                            {gun.category} · DMG {gun.damage} · Mag {gun.magSize}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Weapon Finishes */}
                  <div>
                    <div className="text-xs font-medium text-slate-400 mb-2">
                      Gun Finish · All Free
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {WEAPON_FINISH_CATALOG.map((fin) => {
                        const selected = fin.id === finishId;
                        return (
                          <button
                            key={fin.id}
                            type="button"
                            onClick={() => onSelectFinish(fin.id)}
                            className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                              selected
                                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                                : 'border-white/10 bg-[#121822] text-slate-200 hover:border-white/25'
                            }`}
                          >
                            <span className="truncate">{fin.name}</span>
                            <span
                              className="w-4 h-2.5 rounded-xs border border-white/20 shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${fin.bodyHex} 50%, ${fin.accentHex} 50%)`,
                              }}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {vaultTab === 'swords' && (
                <div>
                  <div className="text-xs font-medium text-slate-400 mb-2">
                    Katana Blade VFX · <span className="text-amber-300">{activeSword.name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {SWORD_SKIN_CATALOG.map((sw) => {
                      const selected = sw.id === swordSkinId;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => onSelectSwordSkin(sw.id)}
                          className={`text-left p-3 rounded-md border transition-colors cursor-pointer ${
                            selected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-white/10 bg-[#121822] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-sm font-semibold text-white truncate">
                              {sw.name}
                            </span>
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                              style={{
                                backgroundColor: sw.edgeHex,
                                boxShadow: `0 0 8px ${sw.edgeHex}`,
                              }}
                              aria-hidden="true"
                            />
                          </div>
                          <div className="text-[11px] text-emerald-300/90 mb-1">{sw.tier}</div>
                          <div className="text-[11px] text-slate-400 leading-tight">
                            {sw.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {drawer === 'modes' && (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-medium text-slate-400 mb-2">Select Battle Royale Map</div>
                <div className="grid grid-cols-1 gap-2.5">
                  {MAP_CATALOG.map((m) => {
                    const selected = m.id === mapId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectMap(m.id)}
                        className={`group relative overflow-hidden rounded-md border text-left transition-colors cursor-pointer ${
                          selected ? 'border-amber-400' : 'border-white/12 hover:border-white/30'
                        }`}
                      >
                        <div className="relative h-24 w-full bg-[#131924]">
                          <img
                            src={m.image}
                            alt={m.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-r from-[#090d14]/96 via-[#090d14]/72 to-[#090d14]/15" />
                          <div className="absolute inset-0 p-3 flex flex-col justify-end">
                            <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
                              <span>{m.biome}</span>
                              {selected && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Selected</span>
                                </>
                              )}
                            </div>
                            <div className="font-display text-base font-bold text-white leading-tight">
                              {m.name}
                            </div>
                            <div className="text-[11px] text-slate-300 line-clamp-1">{m.summary}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-400 mb-2">Modes & Limited Events</div>
                <div className="grid grid-cols-2 gap-2.5">
                  {MODE_CATALOG.map((mode) => {
                    const selected = mode.id === modeId;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onSelectMode(mode.id)}
                        className={`relative overflow-hidden rounded-md border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-amber-400 bg-amber-500/12'
                            : 'border-white/12 bg-[#121822] hover:border-white/30'
                        }`}
                      >
                        {mode.image ? (
                          <div className="h-16 w-full relative bg-[#10151f]">
                            <img
                              src={mode.image}
                              alt={mode.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-80"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f16] to-transparent" />
                          </div>
                        ) : (
                          <div className="h-16 w-full bg-gradient-to-br from-[#1d2736] to-[#0f141d] flex items-center justify-center">
                            {mode.isEvent ? (
                              <Zap className="w-6 h-6 text-amber-400" />
                            ) : (
                              <Crosshair className="w-6 h-6 text-sky-400" />
                            )}
                          </div>
                        )}
                        <div className="p-2.5">
                          <div className="text-[10px] font-medium text-amber-300">{mode.tag}</div>
                          <div className="font-display text-sm font-bold text-white leading-snug">
                            {mode.name}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-tight mt-0.5 line-clamp-2">
                            {mode.summary}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {drawer === 'security' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-md bg-[#121822] border border-white/10">
                  <div className="text-[11px] text-slate-400">Trust Score</div>
                  <div
                    className={`font-mono-num text-2xl font-semibold ${
                      security.trustScore >= 85
                        ? 'text-emerald-400'
                        : security.trustScore >= 50
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {security.trustScore}
                  </div>
                </div>
                <div className="p-3 rounded-md bg-[#121822] border border-white/10">
                  <div className="text-[11px] text-slate-400">Validated</div>
                  <div className="font-mono-num text-2xl font-semibold text-white">
                    {security.packetsValidated}
                  </div>
                </div>
                <div className="p-3 rounded-md bg-[#121822] border border-white/10">
                  <div className="text-[11px] text-slate-400">Blocked</div>
                  <div className="font-mono-num text-2xl font-semibold text-rose-400">
                    {security.packetsRejected}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-300 leading-relaxed">
                Server validates movement speed, teleport bounds, weapon fire rate, max hit range,
                packet sequence replay, and gloo/grenade cooldowns in real time. Status:{' '}
                <span className="font-semibold text-white">{security.status}</span> · Latency:{' '}
                <span className="font-mono-num text-amber-300">{pingMs}ms</span>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-400 mb-2">
                  Test Server Anti-Cheat Detection
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSecurityProbe('speed')}
                    className="px-3 py-2 text-xs font-medium rounded-md border border-white/15 bg-[#161e2b] text-slate-100 hover:border-amber-400 cursor-pointer"
                  >
                    Send Speed Hack Packet
                  </button>
                  <button
                    type="button"
                    onClick={() => onSecurityProbe('rapid_fire')}
                    className="px-3 py-2 text-xs font-medium rounded-md border border-white/15 bg-[#161e2b] text-slate-100 hover:border-amber-400 cursor-pointer"
                  >
                    Send Rapid-Fire Packet
                  </button>
                  <button
                    type="button"
                    onClick={() => onSecurityProbe('damage_tamper')}
                    className="px-3 py-2 text-xs font-medium rounded-md border border-white/15 bg-[#161e2b] text-slate-100 hover:border-amber-400 cursor-pointer"
                  >
                    Send Damage Tamper
                  </button>
                  <button
                    type="button"
                    onClick={() => onSecurityProbe('reset')}
                    className="px-3 py-2 text-xs font-medium rounded-md border border-white/15 bg-[#121822] text-slate-300 hover:text-white cursor-pointer"
                  >
                    Reset Test Score
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {security.violations.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center border border-dashed border-white/10 rounded-md">
                    Zero violations recorded this session.
                  </div>
                ) : (
                  security.violations.map((v) => (
                    <div
                      key={v.id}
                      className="p-2.5 rounded-md bg-rose-950/35 border border-rose-500/25 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-rose-300 font-semibold">
                        <span>{v.code}</span>
                        <span>{v.action}</span>
                      </div>
                      <div className="text-slate-300 text-[11px] mt-0.5">{v.detail}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
          </div>
        </aside>
      )}

      {/* Matchmaking Overlay */}
      {isMatchmaking && (
        <div
          role="dialog"
          aria-label="Matchmaking Queue"
          className="pointer-events-auto my-auto max-w-md w-full rounded-lg border border-amber-400/50 bg-[#0b0f16]/95 p-6 shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-amber-300 font-medium">{activeMode.name}</div>
              <h2 className="font-display text-2xl font-bold text-white">Finding Match</h2>
            </div>
            <div className="font-mono-num text-xl font-semibold text-amber-300">
              {matchmakingElapsed.toFixed(1)}s
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${Math.min(100, (matchmakingPlayers / 16) * 100)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>
              Arena: <strong className="text-white">{activeMap.name}</strong>
            </span>
            <span className="font-mono-num">
              Lobby {matchmakingPlayers}/16
            </span>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-400">
              Anti-cheat verified · {pingMs}ms ping
            </span>
            <button
              type="button"
              onClick={onCancelMatchmaking}
              className="px-4 py-1.5 rounded-md border border-white/15 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Bottom Row: Primary Play CTA + Compact Drawer Triggers + Borderless Control Hint */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartPlay();
            }}
            disabled={isMatchmaking}
            className="flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-[#0c1016] font-display text-lg font-bold tracking-wider shadow-lg transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{isMatchmaking ? 'MATCHING...' : 'PLAY NOW'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('loadout')}
            className={`flex items-center gap-2 px-4 py-3.5 rounded-md border text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              drawer === 'loadout'
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-[#0c1118]/88 text-slate-100 hover:border-white/35'
            }`}
          >
            <Shirt className="w-4 h-4" />
            <span>Free Vault</span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('modes')}
            className={`flex items-center gap-2 px-4 py-3.5 rounded-md border text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              drawer === 'modes'
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-[#0c1118]/88 text-slate-100 hover:border-white/35'
            }`}
          >
            <MapIcon className="w-4 h-4" />
            <span>Maps & Events</span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('security')}
            className={`flex items-center gap-2 px-4 py-3.5 rounded-md border text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              drawer === 'security'
                ? 'border-emerald-400 bg-emerald-500/18 text-emerald-200'
                : 'border-white/15 bg-[#0c1118]/88 text-slate-100 hover:border-white/35'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Anti-Cheat</span>
          </button>
        </div>

        <div className="text-xs text-white/95 font-medium hud-text-shadow whitespace-nowrap overflow-hidden text-ellipsis">
          WASD Move · Fire · 3 Katana / V Slash · G Gloo · Q Frag · R Reload
        </div>
      </div>
    </div>
  );
}
