import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPlayerACState,
  validateCooldownAction,
  validateMovePacket,
  validateShotPacket,
} from './antiCheat';

test('anti-cheat accepts legal walking movement and increments validated count', () => {
  const st = createPlayerACState('p1', 'Ghost', 0, 0, 0, 1000);
  const res = validateMovePacket(st, {
    x: 0.9,
    y: 0,
    z: 0.4,
    ts: 1120,
    seq: 1,
    arenaRadius: 88,
  });
  assert.equal(res.allowed, true);
  assert.equal(res.status, 'CLEAN');
  assert.equal(st.packetsValidated, 1);
  assert.equal(st.trustScore, 100);
});

test('anti-cheat detects and rubberbands speed hack', () => {
  const st = createPlayerACState('p1', 'Runner', 0, 0, 0, 1000);
  const res = validateMovePacket(st, {
    x: 9.5,
    y: 0,
    z: 0,
    ts: 1100,
    seq: 2,
    arenaRadius: 88,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.event?.code, 'SPEED_HACK');
  assert.equal(res.event?.action, 'RUBBERBANDED');
  assert.ok((res.correctedX ?? 99) < 3.0);
  assert.ok(st.trustScore < 100);
});

test('anti-cheat blocks instant teleport jumps', () => {
  const st = createPlayerACState('p1', 'Blinker', 0, 0, 0, 1000);
  const res = validateMovePacket(st, {
    x: 35,
    y: 0,
    z: 20,
    ts: 1100,
    seq: 1,
    arenaRadius: 88,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.event?.code, 'TELEPORT_DETECTED');
  assert.equal(res.correctedX, 0);
  assert.equal(res.correctedZ, 0);
});

test('anti-cheat rejects replayed packet sequences', () => {
  const st = createPlayerACState('p1', 'Replay', 0, 0, 0, 1000);
  validateMovePacket(st, { x: 0.4, y: 0, z: 0, ts: 1100, seq: 5, arenaRadius: 88 });
  const res = validateMovePacket(st, { x: 0.8, y: 0, z: 0, ts: 1200, seq: 4, arenaRadius: 88 });
  assert.equal(res.allowed, false);
  assert.equal(res.event?.code, 'PACKET_REPLAY');
});

test('anti-cheat blocks rapid-fire and range-exceeded shots', () => {
  const st = createPlayerACState('p1', 'Macro', 0, 0, 0, 1000);
  const first = validateShotPacket(st, { weaponId: 'awm_zenith', ts: 2000, seq: 1, distanceToTarget: 55 });
  assert.equal(first.allowed, true);

  const rapid = validateShotPacket(st, { weaponId: 'awm_zenith', ts: 2150, seq: 2, distanceToTarget: 55 });
  assert.equal(rapid.allowed, false);
  assert.equal(rapid.event?.code, 'RAPID_FIRE');

  const far = validateShotPacket(st, { weaponId: 'm1887_nova', ts: 4000, seq: 3, distanceToTarget: 95 });
  assert.equal(far.allowed, false);
  assert.equal(far.event?.code, 'RANGE_EXCEEDED');

  const katanaClose = validateShotPacket(st, { weaponId: 'katana_blade', ts: 5000, seq: 4, distanceToTarget: 3.5 });
  assert.equal(katanaClose.allowed, true);
  const katanaFar = validateShotPacket(st, { weaponId: 'katana_blade', ts: 6000, seq: 5, distanceToTarget: 25 });
  assert.equal(katanaFar.allowed, false);
  assert.equal(katanaFar.event?.code, 'RANGE_EXCEEDED');
});

test('anti-cheat kicks repeat offenders after trust collapses', () => {
  const st = createPlayerACState('p1', 'Cheater', 0, 0, 0, 1000);
  for (let i = 1; i <= 5; i++) {
    validateMovePacket(st, { x: 40 * i, y: 0, z: 0, ts: 1000 + i * 100, seq: i, arenaRadius: 1000 });
  }
  assert.equal(st.kicked, true);
  assert.equal(st.violations[0].action, 'KICKED');
});

test('anti-cheat enforces gloo wall cooldown', () => {
  const st = createPlayerACState('p1', 'WallSpam', 0, 0, 0, 1000);
  assert.equal(validateCooldownAction(st, 'gloo', 2000).allowed, true);
  const spam = validateCooldownAction(st, 'gloo', 2120);
  assert.equal(spam.allowed, false);
  assert.equal(spam.event?.code, 'COOLDOWN_BYPASS');
});
