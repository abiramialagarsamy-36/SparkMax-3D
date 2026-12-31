import { RectCollider, WEAPON_CATALOG, WeaponId, ZoneState } from './types';

export interface CirclePos {
  x: number;
  z: number;
}

export function createInitialZone(arenaRadius: number): ZoneState {
  return {
    phase: 1,
    centerX: 0,
    centerZ: 0,
    radius: arenaRadius * 1.02,
    targetCenterX: 0,
    targetCenterZ: 0,
    targetRadius: arenaRadius * 0.58,
    shrinking: false,
    timerSec: 18,
    damagePerSec: 3,
  };
}

export function advanceZone(
  zone: ZoneState,
  dt: number,
  speedMult = 1.0,
  nextOffsetSeed = 0.5,
): ZoneState {
  const effectiveDt = dt * speedMult;
  let timerSec = zone.timerSec - effectiveDt;
  let shrinking = zone.shrinking;
  let phase = zone.phase;
  let radius = zone.radius;
  let centerX = zone.centerX;
  let centerZ = zone.centerZ;
  let targetRadius = zone.targetRadius;
  let targetCenterX = zone.targetCenterX;
  let targetCenterZ = zone.targetCenterZ;
  let damagePerSec = zone.damagePerSec;

  if (!shrinking) {
    if (timerSec <= 0) {
      shrinking = true;
      timerSec = Math.max(12, 22 - phase * 2.5);
    }
  } else {
    const shrinkRate = (Math.max(0, radius - targetRadius) / Math.max(0.25, timerSec)) * effectiveDt;
    radius = Math.max(targetRadius, radius - shrinkRate);
    const lerpT = Math.min(1, effectiveDt / Math.max(0.25, timerSec));
    centerX += (targetCenterX - centerX) * lerpT;
    centerZ += (targetCenterZ - centerZ) * lerpT;

    if (timerSec <= 0 || radius <= targetRadius + 0.05) {
      radius = targetRadius;
      centerX = targetCenterX;
      centerZ = targetCenterZ;
      shrinking = false;
      phase = Math.min(5, phase + 1);
      damagePerSec = Math.round(3 * Math.pow(1.65, phase - 1));
      const nextRadius = phase >= 5 ? 6 : Math.max(8, targetRadius * 0.56);
      const maxShift = Math.max(0, targetRadius - nextRadius) * 0.45;
      const angle = (nextOffsetSeed * Math.PI * 2 + phase * 1.9) % (Math.PI * 2);
      targetCenterX = centerX + Math.cos(angle) * maxShift;
      targetCenterZ = centerZ + Math.sin(angle) * maxShift;
      targetRadius = nextRadius;
      timerSec = Math.max(8, 16 - phase * 2);
    }
  }

  return {
    phase,
    centerX,
    centerZ,
    radius,
    targetCenterX,
    targetCenterZ,
    targetRadius,
    shrinking,
    timerSec: Math.max(0, timerSec),
    damagePerSec,
  };
}

export function isOutsideZone(x: number, z: number, zone: ZoneState): boolean {
  return Math.hypot(x - zone.centerX, z - zone.centerZ) > zone.radius;
}

export function calculateWeaponDamage(
  weaponId: WeaponId,
  distance: number,
  headshot: boolean,
  modeDamageMult = 1.0,
  headshotInstantKill = false,
): number {
  const w = WEAPON_CATALOG[weaponId];
  if (!w) return 0;
  if (distance > w.range) return 0;
  if (headshot && headshotInstantKill) return 999;

  const falloffStart = w.range * 0.45;
  let falloff = 1.0;
  if (distance > falloffStart) {
    const t = Math.min(1, (distance - falloffStart) / (w.range - falloffStart));
    falloff = 1.0 - t * 0.4;
  }
  const raw = w.damage * falloff * (headshot ? w.headshotMult : 1.0) * modeDamageMult;
  return Math.max(1, Math.round(raw));
}

export function applyShieldAndHpDamage(
  hp: number,
  shield: number,
  incomingDamage: number,
): { hp: number; shield: number; absorbed: number } {
  const dmg = Math.max(0, Math.round(incomingDamage));
  if (dmg === 0) return { hp, shield, absorbed: 0 };
  const shieldAbsorb = Math.min(shield, Math.round(dmg * 0.55));
  const newShield = Math.max(0, shield - shieldAbsorb);
  const hpLoss = dmg - shieldAbsorb;
  const newHp = Math.max(0, hp - hpLoss);
  return { hp: newHp, shield: newShield, absorbed: shieldAbsorb };
}

export function resolveCircleRectCollision(
  pos: CirclePos,
  radius: number,
  rect: RectCollider,
  actorY = 0,
): { x: number; z: number; collided: boolean } {
  const baseY = rect.y ?? 0;
  if (actorY >= baseY + rect.h - 0.15) {
    return { x: pos.x, z: pos.z, collided: false };
  }
  const halfW = rect.w * 0.5;
  const halfD = rect.d * 0.5;
  const closestX = Math.max(rect.x - halfW, Math.min(pos.x, rect.x + halfW));
  const closestZ = Math.max(rect.z - halfD, Math.min(pos.z, rect.z + halfD));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x: pos.x, z: pos.z, collided: false };
  }

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    return {
      x: pos.x + (dx / dist) * overlap,
      z: pos.z + (dz / dist) * overlap,
      collided: true,
    };
  }

  // Inside rect center: push out via nearest face
  const penLeft = Math.abs(pos.x - (rect.x - halfW));
  const penRight = Math.abs(rect.x + halfW - pos.x);
  const penBack = Math.abs(pos.z - (rect.z - halfD));
  const penFront = Math.abs(rect.z + halfD - pos.z);
  const minPen = Math.min(penLeft, penRight, penBack, penFront);
  if (minPen === penLeft) return { x: rect.x - halfW - radius, z: pos.z, collided: true };
  if (minPen === penRight) return { x: rect.x + halfW + radius, z: pos.z, collided: true };
  if (minPen === penBack) return { x: pos.x, z: rect.z - halfD - radius, collided: true };
  return { x: pos.x, z: rect.z + halfD + radius, collided: true };
}

export function resolveArenaBounds(pos: CirclePos, arenaRadius: number): CirclePos {
  const dist = Math.hypot(pos.x, pos.z);
  if (dist <= arenaRadius) return pos;
  const scale = arenaRadius / dist;
  return { x: pos.x * scale, z: pos.z * scale };
}

export function rayHitsAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  rect: RectCollider,
): number | null {
  const baseY = rect.y ?? 0;
  const minX = rect.x - rect.w * 0.5;
  const maxX = rect.x + rect.w * 0.5;
  const minY = baseY;
  const maxY = baseY + rect.h;
  const minZ = rect.z - rect.d * 0.5;
  const maxZ = rect.z + rect.d * 0.5;

  let tmin = 0;
  let tmax = maxDist;

  const checkAxis = (o: number, d: number, lo: number, hi: number): boolean => {
    if (Math.abs(d) < 1e-6) {
      return o >= lo && o <= hi;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax;
  };

  if (!checkAxis(ox, dx, minX, maxX)) return null;
  if (!checkAxis(oy, dy, minY, maxY)) return null;
  if (!checkAxis(oz, dz, minZ, maxZ)) return null;

  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

export function checkPlacementRank(aliveOthers: number, playerAlive: boolean): number {
  if (playerAlive && aliveOthers === 0) return 1;
  return aliveOthers + (playerAlive ? 1 : 1);
}
