import { type AntiCheatEvent, WEAPON_CATALOG, type WeaponId } from './types.ts';

export interface PlayerAntiCheatState {
  playerId: string;
  playerName: string;
  lastX: number;
  lastY: number;
  lastZ: number;
  lastMoveTs: number;
  lastShotTs: number;
  lastGlooTs: number;
  lastGrenadeTs: number;
  lastSeq: number;
  packetWindowStartTs: number;
  packetWindowCount: number;
  trustScore: number;
  violations: AntiCheatEvent[];
  packetsValidated: number;
  packetsRejected: number;
  tempBlockedUntil: number;
  kicked: boolean;
}

export interface MoveCheckInput {
  x: number;
  y: number;
  z: number;
  ts: number;
  seq: number;
  arenaRadius: number;
  dashAllowed?: boolean;
  gravityMult?: number;
}

export interface ShotCheckInput {
  weaponId: WeaponId;
  ts: number;
  seq: number;
  distanceToTarget?: number;
  claimedDamage?: number;
  headshot?: boolean;
  damageMult?: number;
}

export interface CheckResult {
  allowed: boolean;
  correctedX?: number;
  correctedY?: number;
  correctedZ?: number;
  event?: AntiCheatEvent;
  trustScore: number;
  status: 'CLEAN' | 'WARNED' | 'RESTRICTED' | 'KICKED';
}

export const MAX_RUN_SPEED = 11.8;
export const MAX_DASH_SPEED = 19.5;
export const TELEPORT_THRESHOLD = 12.5;
export const MAX_PACKETS_PER_SEC = 75;
export const GLOO_MIN_COOLDOWN_MS = 450;
export const GRENADE_MIN_COOLDOWN_MS = 900;

export function createPlayerACState(
  playerId: string,
  playerName: string,
  startX = 0,
  startY = 0,
  startZ = 0,
  nowTs = Date.now(),
): PlayerAntiCheatState {
  return {
    playerId,
    playerName,
    lastX: startX,
    lastY: startY,
    lastZ: startZ,
    lastMoveTs: nowTs,
    lastShotTs: 0,
    lastGlooTs: 0,
    lastGrenadeTs: 0,
    lastSeq: -1,
    packetWindowStartTs: nowTs,
    packetWindowCount: 0,
    trustScore: 100,
    violations: [],
    packetsValidated: 0,
    packetsRejected: 0,
    tempBlockedUntil: 0,
    kicked: false,
  };
}

export function getACStatus(state: PlayerAntiCheatState): 'CLEAN' | 'WARNED' | 'RESTRICTED' | 'KICKED' {
  if (state.kicked || state.trustScore <= 15) return 'KICKED';
  if (state.trustScore <= 50) return 'RESTRICTED';
  if (state.trustScore < 90 || state.violations.length > 0) return 'WARNED';
  return 'CLEAN';
}

function recordViolation(
  state: PlayerAntiCheatState,
  code: AntiCheatEvent['code'],
  severity: AntiCheatEvent['severity'],
  action: AntiCheatEvent['action'],
  penalty: number,
  detail: string,
  ts: number,
): AntiCheatEvent {
  state.trustScore = Math.max(0, state.trustScore - penalty);
  state.packetsRejected += 1;
  if (state.trustScore <= 15) {
    state.kicked = true;
  } else if (state.trustScore <= 45) {
    state.tempBlockedUntil = Math.max(state.tempBlockedUntil, ts + 2500);
  }
  const event: AntiCheatEvent = {
    id: `ac_${ts}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: ts,
    playerId: state.playerId,
    playerName: state.playerName,
    code,
    severity,
    action: state.kicked ? 'KICKED' : action,
    detail,
    trustScore: state.trustScore,
  };
  state.violations = [event, ...state.violations].slice(0, 20);
  return event;
}

function checkRateLimit(state: PlayerAntiCheatState, ts: number): AntiCheatEvent | null {
  if (ts - state.packetWindowStartTs >= 1000) {
    state.packetWindowStartTs = ts;
    state.packetWindowCount = 0;
  }
  state.packetWindowCount += 1;
  if (state.packetWindowCount > MAX_PACKETS_PER_SEC) {
    return recordViolation(
      state,
      'RATE_LIMIT',
      'medium',
      'DROPPED',
      6,
      `Exceeded ${MAX_PACKETS_PER_SEC} packets/s (${state.packetWindowCount}/s)`,
      ts,
    );
  }
  return null;
}

export function validateMovePacket(state: PlayerAntiCheatState, input: MoveCheckInput): CheckResult {
  if (state.kicked) {
    return {
      allowed: false,
      correctedX: state.lastX,
      correctedY: state.lastY,
      correctedZ: state.lastZ,
      trustScore: state.trustScore,
      status: 'KICKED',
    };
  }

  const rateErr = checkRateLimit(state, input.ts);
  if (rateErr) {
    return {
      allowed: false,
      correctedX: state.lastX,
      correctedY: state.lastY,
      correctedZ: state.lastZ,
      event: rateErr,
      trustScore: state.trustScore,
      status: getACStatus(state),
    };
  }

  // Reject replayed or out-of-order packets
  if (input.seq <= state.lastSeq) {
    const event = recordViolation(
      state,
      'PACKET_REPLAY',
      'medium',
      'DROPPED',
      5,
      `Replayed sequence #${input.seq} (last #${state.lastSeq})`,
      input.ts,
    );
    return {
      allowed: false,
      correctedX: state.lastX,
      correctedY: state.lastY,
      correctedZ: state.lastZ,
      event,
      trustScore: state.trustScore,
      status: getACStatus(state),
    };
  }

  if (!Number.isFinite(input.x) || !Number.isFinite(input.y) || !Number.isFinite(input.z)) {
    const event = recordViolation(
      state,
      'TELEPORT_DETECTED',
      'high',
      'RUBBERBANDED',
      15,
      'Non-finite coordinate payload rejected',
      input.ts,
    );
    return {
      allowed: false,
      correctedX: state.lastX,
      correctedY: state.lastY,
      correctedZ: state.lastZ,
      event,
      trustScore: state.trustScore,
      status: getACStatus(state),
    };
  }

  // Clamp outside arena perimeter
  const radial = Math.hypot(input.x, input.z);
  const safeX = radial > input.arenaRadius ? (input.x / radial) * input.arenaRadius : input.x;
  const safeZ = radial > input.arenaRadius ? (input.z / radial) * input.arenaRadius : input.z;

  const dx = safeX - state.lastX;
  const dz = safeZ - state.lastZ;
  const horizDist = Math.hypot(dx, dz);
  const dtSec = Math.max(0.016, Math.min(2.0, (input.ts - state.lastMoveTs) / 1000));

  const maxAllowedSpeed = (input.dashAllowed ? MAX_DASH_SPEED : MAX_RUN_SPEED) * 1.38; // jitter grace
  const impliedSpeed = horizDist / dtSec;

  if (horizDist > TELEPORT_THRESHOLD && dtSec < 0.6) {
    const event = recordViolation(
      state,
      'TELEPORT_DETECTED',
      'critical',
      'RUBBERBANDED',
      22,
      `Teleport jump of ${horizDist.toFixed(1)}m in ${(dtSec * 1000).toFixed(0)}ms blocked`,
      input.ts,
    );
    state.lastSeq = input.seq;
    return {
      allowed: false,
      correctedX: state.lastX,
      correctedY: state.lastY,
      correctedZ: state.lastZ,
      event,
      trustScore: state.trustScore,
      status: getACStatus(state),
    };
  }

  if (impliedSpeed > maxAllowedSpeed && horizDist > 2.2) {
    const event = recordViolation(
      state,
      'SPEED_HACK',
      'high',
      'RUBBERBANDED',
      14,
      `Speed ${impliedSpeed.toFixed(1)} m/s exceeds ceiling ${maxAllowedSpeed.toFixed(1)} m/s`,
      input.ts,
    );
    // Clamp step to maximum legal distance
    const maxStep = maxAllowedSpeed * dtSec * 0.85;
    const ratio = maxStep / Math.max(horizDist, 0.001);
    const clampedX = state.lastX + dx * ratio;
    const clampedZ = state.lastZ + dz * ratio;
    state.lastX = clampedX;
    state.lastZ = clampedZ;
    state.lastMoveTs = input.ts;
    state.lastSeq = input.seq;
    return {
      allowed: false,
      correctedX: clampedX,
      correctedY: state.lastY,
      correctedZ: clampedZ,
      event,
      trustScore: state.trustScore,
      status: getACStatus(state),
    };
  }

  const maxY = input.gravityMult && input.gravityMult < 0.8 ? 19 : 14;
  if (input.y < -4 || input.y > maxY) {
    const clampedY = Math.max(0, Math.min(maxY, input.y));
    const event = recordViolation(
      state,
      'TELEPORT_DETECTED',
      'medium',
      'RUBBERBANDED',
      10,
      `Altitude ${input.y.toFixed(1)}m outside envelope`,
      input.ts,
    );
    state.lastX = safeX;
    state.lastY = clampedY;
    state.lastZ = safeZ;
    state.lastMoveTs = input.ts;
    state.lastSeq = input.seq;
    return {
      allowed: false,
      correctedX: safeX,
      correctedY: clampedY,
      correctedZ: safeZ,
      event,
      trustScore: state.trustScore,
      status: getACStatus(state),
    };
  }

  state.lastX = safeX;
  state.lastY = input.y;
  state.lastZ = safeZ;
  state.lastMoveTs = input.ts;
  state.lastSeq = input.seq;
  state.packetsValidated += 1;

  // Gradual trust recovery on clean sustained play
  if (state.packetsValidated % 60 === 0 && state.trustScore < 100 && !state.kicked) {
    state.trustScore = Math.min(100, state.trustScore + 1);
  }

  return {
    allowed: true,
    correctedX: safeX,
    correctedY: input.y,
    correctedZ: safeZ,
    trustScore: state.trustScore,
    status: getACStatus(state),
  };
}

export function validateShotPacket(state: PlayerAntiCheatState, input: ShotCheckInput): CheckResult {
  if (state.kicked || input.ts < state.tempBlockedUntil) {
    return {
      allowed: false,
      trustScore: state.trustScore,
      status: getACStatus(state),
    };
  }

  const weapon = WEAPON_CATALOG[input.weaponId];
  if (!weapon) {
    const event = recordViolation(
      state,
      'INVALID_WEAPON',
      'critical',
      'DROPPED',
      20,
      `Unknown weapon identifier "${String(input.weaponId)}"`,
      input.ts,
    );
    return { allowed: false, event, trustScore: state.trustScore, status: getACStatus(state) };
  }

  const elapsedMs = input.ts - state.lastShotTs;
  const minLegalMs = weapon.fireIntervalMs * 0.72;
  if (state.lastShotTs > 0 && elapsedMs < minLegalMs) {
    const event = recordViolation(
      state,
      'RAPID_FIRE',
      'high',
      'DROPPED',
      12,
      `${weapon.name} fired after ${elapsedMs.toFixed(0)}ms (min ${minLegalMs.toFixed(0)}ms)`,
      input.ts,
    );
    return { allowed: false, event, trustScore: state.trustScore, status: getACStatus(state) };
  }

  if (input.distanceToTarget !== undefined && input.distanceToTarget > weapon.range * 1.15) {
    const event = recordViolation(
      state,
      'RANGE_EXCEEDED',
      'high',
      'DROPPED',
      14,
      `Hit at ${input.distanceToTarget.toFixed(1)}m exceeds ${weapon.name} max ${weapon.range}m`,
      input.ts,
    );
    return { allowed: false, event, trustScore: state.trustScore, status: getACStatus(state) };
  }

  if (input.claimedDamage !== undefined) {
    const modeMult = input.damageMult ?? 1.0;
    const maxSingleShotDamage =
      weapon.damage * weapon.pellets * (input.headshot ? weapon.headshotMult : 1.0) * modeMult * 1.12;
    if (input.claimedDamage > maxSingleShotDamage && input.claimedDamage > 200) {
      const event = recordViolation(
        state,
        'DAMAGE_TAMPER',
        'critical',
        'DROPPED',
        25,
        `Claimed ${input.claimedDamage} dmg exceeds ceiling ${maxSingleShotDamage.toFixed(0)}`,
        input.ts,
      );
      return { allowed: false, event, trustScore: state.trustScore, status: getACStatus(state) };
    }
  }

  state.lastShotTs = input.ts;
  state.packetsValidated += 1;
  return {
    allowed: true,
    trustScore: state.trustScore,
    status: getACStatus(state),
  };
}

export function validateCooldownAction(
  state: PlayerAntiCheatState,
  actionType: 'gloo' | 'grenade',
  ts: number,
): CheckResult {
  const minCooldown = actionType === 'gloo' ? GLOO_MIN_COOLDOWN_MS : GRENADE_MIN_COOLDOWN_MS;
  const lastTs = actionType === 'gloo' ? state.lastGlooTs : state.lastGrenadeTs;
  if (lastTs > 0 && ts - lastTs < minCooldown) {
    const event = recordViolation(
      state,
      'COOLDOWN_BYPASS',
      'medium',
      'DROPPED',
      8,
      `${actionType} deployed ${ts - lastTs}ms after previous (min ${minCooldown}ms)`,
      ts,
    );
    return { allowed: false, event, trustScore: state.trustScore, status: getACStatus(state) };
  }
  if (actionType === 'gloo') state.lastGlooTs = ts;
  else state.lastGrenadeTs = ts;
  state.packetsValidated += 1;
  return { allowed: true, trustScore: state.trustScore, status: getACStatus(state) };
}
