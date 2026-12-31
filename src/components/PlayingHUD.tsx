import React, { useEffect, useRef } from 'react';
import {
  Crosshair,
  Flame,
  Heart,
  Pause,
  RotateCcw,
  Shield,
  Sword,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DamagePopup,
  HudSnapshot,
  KillFeedItem,
  MinimapActor,
  WEAPON_CATALOG,
  ZoneState,
} from '../game/types';

interface PlayingHUDProps {
  hud: HudSnapshot;
  killFeed: KillFeedItem[];
  damagePopups: DamagePopup[];
  minimapActors: MinimapActor[];
  zone: ZoneState;
  arenaRadius: number;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onMobileMove: (mx: number, my: number, firing: boolean) => void;
  onMobileAction: (action: 'jump' | 'gloo' | 'grenade' | 'reload' | 'medkit' | 'swap' | 'slash') => void;
}

export function PlayingHUD({
  hud,
  killFeed,
  damagePopups,
  minimapActors,
  zone,
  arenaRadius,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onMobileMove,
  onMobileAction,
}: PlayingHUDProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const ghostHpRef = useRef<number>(hud.hp);

  useEffect(() => {
    const t = window.setTimeout(() => {
      ghostHpRef.current = hud.hp;
    }, 320);
    return () => window.clearTimeout(t);
  }, [hud.hp]);

  // Draw live minimap geometry, plasma storm ring, and actors
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const half = size / 2;
    const scale = (half - 6) / Math.max(10, arenaRadius);

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(11, 16, 23, 0.88)';
    ctx.fillRect(0, 0, size, size);

    // Subtle range rings
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, half * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    // Target next safe zone (white dashed)
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(
      half + zone.targetCenterX * scale,
      half + zone.targetCenterZ * scale,
      Math.max(2, zone.targetRadius * scale),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.setLineDash([]);

    // Active plasma storm ring
    ctx.strokeStyle = '#ff6b1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(
      half + zone.centerX * scale,
      half + zone.centerZ * scale,
      Math.max(2, zone.radius * scale),
      0,
      Math.PI * 2,
    );
    ctx.stroke();

    // Actors
    for (const a of minimapActors) {
      const mx = half + a.x * scale;
      const mz = half + a.z * scale;
      if (a.isPlayer) {
        ctx.save();
        ctx.translate(mx, mz);
        ctx.rotate(-a.yaw);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 4.5);
        ctx.lineTo(0, 2);
        ctx.lineTo(-4.5, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (a.isHuman) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(mx, mz, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(mx, mz, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [minimapActors, zone, arenaRadius]);

  const lowHp = hud.hp <= 30;
  const activeWeapon = hud.weapons[hud.activeSlot];

  return (
    <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden">
      {/* Low-HP & Storm peripheral vignette */}
      {(lowHp || hud.outsideZone) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: hud.outsideZone
              ? 'inset 0 0 90px rgba(255, 107, 26, 0.55)'
              : 'inset 0 0 95px rgba(220, 38, 38, 0.55)',
          }}
        />
      )}

      {/* Brief hurt flash */}
      {hud.hurtSeq > 0 && (
        <div
          key={`hurt_${hud.hurtSeq}`}
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 70px rgba(239, 68, 68, 0.6)',
            animation: 'damageFlash 260ms ease-out forwards',
          }}
        />
      )}

      {/* Sniper scope vignette when ADS with AWM */}
      {hud.scoped && activeWeapon?.id === 'awm_zenith' && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle, transparent 28%, rgba(5,8,12,0.92) 48%)',
            }}
          />
          <div className="fixed left-1/2 top-0 bottom-0 w-px bg-sky-300/60" />
          <div className="fixed top-1/2 left-0 right-0 h-px bg-sky-300/60" />
        </div>
      )}

      {/* Exact (0,0) Center Crosshair & Hitmarker */}
      <div
        className="fixed pointer-events-none"
        style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
      >
        <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
          <line x1="17" y1="5" x2="17" y2="12" stroke="rgba(255,255,255,0.92)" strokeWidth="2" />
          <line x1="17" y1="22" x2="17" y2="29" stroke="rgba(255,255,255,0.92)" strokeWidth="2" />
          <line x1="5" y1="17" x2="12" y2="17" stroke="rgba(255,255,255,0.92)" strokeWidth="2" />
          <line x1="22" y1="17" x2="29" y2="17" stroke="rgba(255,255,255,0.92)" strokeWidth="2" />
          <circle cx="17" cy="17" r="1.8" fill="#fbbf24" />
        </svg>
      </div>

      {hud.hitMarkerSeq > 0 && hud.hitMarkerType !== 'none' && (
        <div
          key={`hm_${hud.hitMarkerSeq}`}
          className="fixed pointer-events-none"
          style={{
            left: '50%',
            top: '50%',
            animation: 'hitMarkerPop 220ms ease-out forwards',
          }}
        >
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <line
              x1="6"
              y1="6"
              x2="11"
              y2="11"
              stroke={hud.hitMarkerType === 'kill' || hud.hitMarkerType === 'head' ? '#fbbf24' : '#ffffff'}
              strokeWidth="2.5"
            />
            <line
              x1="22"
              y1="6"
              x2="17"
              y2="11"
              stroke={hud.hitMarkerType === 'kill' || hud.hitMarkerType === 'head' ? '#fbbf24' : '#ffffff'}
              strokeWidth="2.5"
            />
            <line
              x1="6"
              y1="22"
              x2="11"
              y2="17"
              stroke={hud.hitMarkerType === 'kill' || hud.hitMarkerType === 'head' ? '#fbbf24' : '#ffffff'}
              strokeWidth="2.5"
            />
            <line
              x1="22"
              y1="22"
              x2="17"
              y2="17"
              stroke={hud.hitMarkerType === 'kill' || hud.hitMarkerType === 'head' ? '#fbbf24' : '#ffffff'}
              strokeWidth="2.5"
            />
          </svg>
        </div>
      )}

      {/* Floating damage popups */}
      {damagePopups.map((p) => (
        <div
          key={p.id}
          className={`fixed pointer-events-none font-display font-bold hud-stroke ${
            p.headshot ? 'text-amber-300 text-2xl' : 'text-white text-lg'
          }`}
          style={{
            left: p.x,
            top: p.y,
            animation: 'floatUp 680ms ease-out forwards',
          }}
        >
          {p.amount}
        </div>
      ))}

      {/* Elimination banner */}
      {hud.killBanner && (
        <div
          className="fixed left-1/2 top-24 -translate-x-1/2 px-5 py-1.5 rounded bg-[#0c1118]/90 border border-amber-400/70 font-display text-sm font-bold tracking-wider text-amber-300 shadow-lg"
        >
          {hud.killBanner}
        </div>
      )}

      {/* Pickup prompt near center-bottom */}
      {hud.pickupPrompt && (
        <div className="fixed left-1/2 bottom-28 -translate-x-1/2 px-3.5 py-1 rounded bg-[#0c1118]/90 border border-white/20 text-xs font-semibold text-amber-200">
          {hud.pickupPrompt}
        </div>
      )}

      {/* TOP-LEFT CORNER CLUSTER: Minimap + Storm Ring Timer */}
      <div className="fixed top-4 left-4 flex flex-col gap-1.5">
        <div className="rounded-md overflow-hidden border border-white/20 bg-[#0b1017]/90 shadow-lg w-[124px] h-[124px] sm:w-[138px] sm:h-[138px]">
          <canvas ref={minimapRef} width={138} height={138} className="w-full h-full block" />
        </div>
        <div className="flex items-center justify-between px-2 py-1 rounded bg-[#0b1017]/88 border border-white/12 text-[11px] font-mono-num">
          <span className="flex items-center gap-1 text-orange-300">
            <Flame className="w-3 h-3" />
            <span>P{hud.zonePhase}</span>
          </span>
          <span className={hud.outsideZone ? 'text-rose-400 font-semibold' : 'text-white'}>
            {hud.zoneShrinking ? `Shrink ${hud.zoneTimerSec}s` : `Safe ${hud.zoneTimerSec}s`}
          </span>
        </div>
      </div>

      {/* TOP-RIGHT CORNER CLUSTER: Alive / Kills / Utility buttons + Kill feed */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3 px-3 py-1.5 rounded bg-[#0b1017]/88 border border-white/15">
            <div className="text-right leading-none">
              <div className="text-[10px] text-slate-400 font-semibold">ALIVE</div>
              <div className="font-mono-num text-lg font-bold text-white">{hud.aliveCount}</div>
            </div>
            <div className="w-px h-6 bg-white/15" />
            <div className="text-right leading-none">
              <div className="text-[10px] text-amber-400 font-semibold">KILLS</div>
              <div className="font-mono-num text-lg font-bold text-amber-300">{hud.kills}</div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute [M]' : 'Mute [M]'}
              className="w-9 h-9 flex items-center justify-center rounded bg-[#0b1017]/88 border border-white/15 text-slate-200 hover:border-amber-400 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart [R]"
              className="w-9 h-9 flex items-center justify-center rounded bg-[#0b1017]/88 border border-white/15 text-slate-200 hover:border-amber-400 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause [P]"
              className="w-9 h-9 flex items-center justify-center rounded bg-[#0b1017]/88 border border-white/15 text-slate-200 hover:border-amber-400 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Compact Kill Feed */}
        <div className="flex flex-col items-end gap-1 max-w-[260px]">
          {killFeed.map((item) => (
            <div
              key={item.id}
              className="px-2.5 py-0.5 rounded bg-[#0b1017]/78 border border-white/10 text-[11px] text-slate-200 truncate max-w-full"
            >
              <span className="font-semibold text-amber-300">{item.killer}</span>
              <span className="mx-1.5 text-slate-400">
                {item.headshot ? 'HS' : '·'} {item.weapon}
              </span>
              <span className="text-slate-100">{item.victim}</span>
            </div>
          ))}
        </div>
      </div>

      {/* BOTTOM-LEFT CORNER CLUSTER: Vitality (HP + Armor Shield + EP) & Medkit */}
      <div className="fixed bottom-4 left-4 flex flex-col gap-1.5 w-[228px] sm:w-[258px]">
        <div className="flex items-center justify-between text-[11px] font-mono-num px-1 hud-text-shadow">
          <span className="flex items-center gap-1 text-sky-300">
            <Shield className="w-3.5 h-3.5" />
            <span>ARMOR {hud.shield}</span>
          </span>
          <span className="text-emerald-300">EP {hud.ep}</span>
        </div>

        {/* Armor Bar */}
        <div className="h-1.5 w-full bg-[#0b1017]/88 rounded-xs overflow-hidden border border-white/12">
          <div
            className="h-full bg-sky-400 transition-all duration-150"
            style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }}
          />
        </div>

        {/* HP Bar with trailing damage ghost */}
        <div className="relative h-5 w-full bg-[#0b1017]/92 rounded-xs overflow-hidden border border-white/20">
          <div
            className="absolute inset-y-0 left-0 bg-amber-400/55 transition-all duration-300"
            style={{ width: `${(Math.max(hud.hp, ghostHpRef.current) / hud.maxHp) * 100}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-100 ${
              lowHp ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
          />
          <div className="relative h-full px-2 flex items-center justify-between text-xs font-mono-num font-semibold text-white hud-text-shadow">
            <span className="flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span>HP</span>
            </span>
            <span>
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-300 px-1 hud-text-shadow">
          <span>[H] Medkit ×{hud.medkitCount}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">{hud.pingMs}ms</span>
        </div>
      </div>

      {/* BOTTOM-RIGHT CORNER CLUSTER: Weapons + Gloo Wall + Grenade */}
      <div className="fixed bottom-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onMobileAction('gloo');
            }}
            className="pointer-events-auto px-3 py-1.5 rounded bg-[#0b1017]/90 border border-sky-400/45 text-xs font-semibold text-sky-200 flex items-center gap-1.5 cursor-pointer"
          >
            <span>[G] Gloo</span>
            <span className="font-mono-num text-white">{hud.glooCount}</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onMobileAction('grenade');
            }}
            className="pointer-events-auto px-3 py-1.5 rounded bg-[#0b1017]/90 border border-orange-400/45 text-xs font-semibold text-orange-200 flex items-center gap-1.5 cursor-pointer"
          >
            <span>[Q] Frag</span>
            <span className="font-mono-num text-white">{hud.grenadeCount}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {hud.weapons.map((slot, idx) => {
            const def = WEAPON_CATALOG[slot.id];
            const active = idx === hud.activeSlot;
            const isMelee = Boolean(def.isMelee);
            return (
              <button
                key={`${slot.id}_${idx}`}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (isMelee && active) onMobileAction('slash');
                  else if (!active) onMobileAction('swap');
                }}
                className={`pointer-events-auto ${isMelee ? 'min-w-[112px]' : 'min-w-[126px]'} px-2.5 py-2 rounded border text-left transition-colors cursor-pointer ${
                  active
                    ? isMelee
                      ? 'border-rose-400 bg-[#1a131c]/94'
                      : 'border-amber-400 bg-[#121824]/94'
                    : 'border-white/12 bg-[#0b1017]/78 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span className="truncate">[{idx + 1}] {def.name}</span>
                  {isMelee ? (
                    <Sword className="w-3 h-3 text-rose-400 shrink-0" />
                  ) : (
                    <Crosshair className="w-3 h-3 text-amber-400 shrink-0" />
                  )}
                </div>
                <div className="flex items-baseline justify-between mt-0.5">
                  <span className="text-[10px] text-slate-400 truncate max-w-[68px]">
                    {isMelee ? '[V] Quick' : slot.reloading ? 'Reloading' : def.category}
                  </span>
                  {isMelee ? (
                    <span className="font-display text-sm font-bold text-rose-300 leading-none">
                      SLASH
                    </span>
                  ) : (
                    <span className="font-mono-num text-lg font-bold text-white leading-none">
                      {slot.ammo}
                      <span className="text-xs text-slate-400">/{slot.magSize}</span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact mobile touch action pad (visible only on narrow screens) */}
      <div className="sm:hidden fixed bottom-28 right-4 pointer-events-auto flex flex-col gap-2">
        <button
          type="button"
          onTouchStart={() => onMobileMove(0, 0, true)}
          onTouchEnd={() => onMobileMove(0, 0, false)}
          className="w-14 h-14 rounded-full bg-amber-500/90 border-2 border-amber-200 text-[#0c1016] font-display text-xs font-bold"
        >
          FIRE
        </button>
        <button
          type="button"
          onClick={() => onMobileAction('slash')}
          className="w-14 h-10 rounded-md bg-rose-600/90 border border-rose-300 text-white font-display text-[11px] font-bold"
        >
          SLASH
        </button>
        <button
          type="button"
          onClick={() => onMobileAction('jump')}
          className="w-14 h-10 rounded-md bg-[#0b1017]/88 border border-white/25 text-white text-xs font-semibold"
        >
          JUMP
        </button>
      </div>
    </div>
  );
}
