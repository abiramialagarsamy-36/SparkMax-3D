import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceZone,
  applyShieldAndHpDamage,
  calculateWeaponDamage,
  createInitialZone,
  isOutsideZone,
  rayHitsAABB,
  resolveArenaBounds,
  resolveCircleRectCollision,
} from './rules';

test('safe zone shrinks when timer reaches zero and progresses phases', () => {
  let zone = createInitialZone(80);
  const startRadius = zone.radius;
  assert.equal(zone.shrinking, false);

  zone = advanceZone(zone, 20, 1.0, 0.25);
  assert.equal(zone.shrinking, true);

  zone = advanceZone(zone, 4, 1.0, 0.25);
  assert.ok(zone.radius < startRadius);
  assert.equal(isOutsideZone(zone.radius + 5, 0, zone), true);
  assert.equal(isOutsideZone(zone.centerX, zone.centerZ, zone), false);
});

test('weapon damage accounts for distance falloff, headshots, and instant-kill event rule', () => {
  const closeBody = calculateWeaponDamage('m4_apex', 10, false, 1.0);
  const farBody = calculateWeaponDamage('m4_apex', 85, false, 1.0);
  const head = calculateWeaponDamage('m4_apex', 10, true, 1.0);
  assert.ok(head > closeBody);
  assert.ok(closeBody > farBody);
  assert.equal(calculateWeaponDamage('m1887_nova', 70, false, 1.0), 0);
  assert.equal(calculateWeaponDamage('awm_zenith', 80, true, 1.4, true), 999);
});

test('shield absorbs fraction of incoming damage without dropping HP below zero', () => {
  const res = applyShieldAndHpDamage(100, 100, 40);
  assert.equal(res.shield, 78);
  assert.equal(res.hp, 82);
  const lethal = applyShieldAndHpDamage(10, 0, 500);
  assert.equal(lethal.hp, 0);
});

test('circle-rect collision pushes actor out cleanly and skips when actor is above roof', () => {
  const wall = { id: 'w1', x: 0, z: 0, w: 4, d: 2, h: 3 };
  const hit = resolveCircleRectCollision({ x: 0, z: 1.2 }, 0.6, wall, 0);
  assert.equal(hit.collided, true);
  assert.ok(hit.z >= 1.59);

  const above = resolveCircleRectCollision({ x: 0, z: 0.4 }, 0.6, wall, 3.2);
  assert.equal(above.collided, false);
});

test('arena bounds clamp players inside perimeter circle', () => {
  const clamped = resolveArenaBounds({ x: 100, z: 0 }, 80);
  assert.equal(Math.round(clamped.x), 80);
  assert.equal(Math.round(clamped.z), 0);
});

test('ray-AABB accurately detects obstacle occlusion and misses open sky rays', () => {
  const box = { id: 'b1', x: 0, z: -10, w: 4, d: 4, h: 4 };
  const tHit = rayHitsAABB(0, 1.5, 0, 0, 0, -1, 50, box);
  assert.ok(tHit !== null && Math.abs(tHit - 8) < 0.05);

  const tMiss = rayHitsAABB(0, 1.5, 0, 1, 0, 0, 50, box);
  assert.equal(tMiss, null);
});
