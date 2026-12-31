import * as THREE from 'three';
import { getMapById, LootNode, MapId, ModeDef, RectCollider, WeaponId } from './types';
import {
  buildExplosiveBarrelMesh,
  buildPalmTreeMesh,
  buildPineTreeMesh,
  buildVehicleMesh,
} from './models';
import {
  createBuildingFacadeTexture,
  createCorrugatedTexture,
  createGroundTexture,
  createRoadTexture,
} from './textures';

export interface BarrelActor {
  id: string;
  mesh: THREE.Group;
  x: number;
  z: number;
  hp: number;
  active: boolean;
  respawnAt: number;
}

export interface BuiltArena {
  group: THREE.Group;
  colliders: RectCollider[];
  lootNodes: LootNode[];
  barrels: BarrelActor[];
  spawnPoints: { x: number; z: number; yaw: number }[];
  ambientGroup: THREE.Group;
  radarDish?: THREE.Object3D;
}

function addBuilding(
  parent: THREE.Group,
  colliders: RectCollider[],
  id: string,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  facadeTex: THREE.CanvasTexture,
  roofHex: number,
  trimHex: number,
  castShadow: boolean,
) {
  const bGroup = new THREE.Group();
  bGroup.position.set(x, 0, z);

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ map: facadeTex, color: 0xffffff, roughness: 0.82, metalness: 0.08 }),
  );
  wall.position.y = h / 2;
  wall.castShadow = castShadow;
  wall.receiveShadow = true;
  bGroup.add(wall);

  // Overhanging roof slab + parapet for composite architectural silhouette
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.8, 0.5, d + 0.8),
    new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.72, metalness: 0.18 }),
  );
  roof.position.y = h + 0.25;
  roof.castShadow = castShadow;
  bGroup.add(roof);

  const acUnit = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.9, 1.4),
    new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.5, metalness: 0.55 }),
  );
  acUnit.position.set(w * 0.22, h + 0.92, d * 0.15);
  bGroup.add(acUnit);

  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.08, 3.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 }),
  );
  antenna.position.set(-w * 0.25, h + 2.0, -d * 0.2);
  bGroup.add(antenna);

  parent.add(bGroup);
  colliders.push({ id, x, z, w, d, h: h + 0.5, kind: 'building' });
}

function addContainer(
  parent: THREE.Group,
  colliders: RectCollider[],
  id: string,
  x: number,
  z: number,
  yaw: number,
  texPair: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  castShadow: boolean,
) {
  const cGroup = new THREE.Group();
  cGroup.position.set(x, 0, z);
  cGroup.rotation.y = yaw;

  const isRotated = Math.abs(Math.sin(yaw)) > 0.5;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.9, 7.6),
    new THREE.MeshStandardMaterial({
      map: texPair.map,
      bumpMap: texPair.bumpMap,
      bumpScale: 0.08,
      color: 0xffffff,
      metalness: 0.62,
      roughness: 0.44,
    }),
  );
  body.position.y = 1.45;
  body.castShadow = castShadow;
  body.receiveShadow = true;
  cGroup.add(body);

  // Corner frame castings
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.32 });
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.16, 7.72), frameMat);
  topTrim.position.y = 2.86;
  cGroup.add(topTrim);

  parent.add(cGroup);
  colliders.push({
    id,
    x,
    z,
    w: isRotated ? 7.6 : 3.2,
    d: isRotated ? 3.2 : 7.6,
    h: 2.95,
    kind: 'container',
  });
}

function addWatchtowerLandmark(
  parent: THREE.Group,
  colliders: RectCollider[],
  x: number,
  z: number,
  accentHex: number,
  castShadow: boolean,
): THREE.Object3D {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const legMat = new THREE.MeshStandardMaterial({ color: 0x3f4752, metalness: 0.65, roughness: 0.45 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.82, metalness: 0.1 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  // Base bunker pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.2, 9.6), concreteMat);
  pad.position.y = 0.6;
  pad.receiveShadow = true;
  g.add(pad);

  // 4 steel support pillars
  [
    [-3.1, -3.1],
    [3.1, -3.1],
    [-3.1, 3.1],
    [3.1, 3.1],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 13, 0.9), legMat);
    leg.position.set(lx, 7.2, lz);
    leg.castShadow = castShadow;
    g.add(leg);
  });

  // Core shaft
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.8, 12.5, 3.8), concreteMat);
  shaft.position.y = 7.0;
  shaft.castShadow = castShadow;
  g.add(shaft);

  // Observation deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.2, 9.2), legMat);
  deck.position.y = 13.8;
  deck.castShadow = castShadow;
  g.add(deck);

  const beaconBand = new THREE.Mesh(new THREE.BoxGeometry(9.35, 0.45, 9.35), glowMat);
  beaconBand.position.y = 14.5;
  g.add(beaconBand);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.1, 5.6), concreteMat);
  cabin.position.y = 16.0;
  g.add(cabin);

  // Rotating radar dish assembly
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 19.2, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3.0, 8), legMat);
  dishPivot.add(mast);

  const dish = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 0.4, 1.1, 14, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xe5e7eb,
      metalness: 0.72,
      roughness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  dish.position.set(0, 1.4, 1.2);
  dish.rotation.x = Math.PI * 0.42;
  dishPivot.add(dish);

  const tipLight = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), glowMat);
  tipLight.position.set(0, 2.2, 0);
  dishPivot.add(tipLight);

  g.add(dishPivot);
  parent.add(g);

  colliders.push({ id: 'landmark_tower', x, z, w: 7.4, d: 7.4, h: 18, kind: 'tower' });
  return dishPivot;
}

export function buildArena(
  mapId: MapId,
  modeDef: ModeDef,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): BuiltArena {
  const mapDef = getMapById(mapId);
  const group = new THREE.Group();
  const colliders: RectCollider[] = [];
  const lootNodes: LootNode[] = [];
  const barrels: BarrelActor[] = [];
  const ambientGroup = new THREE.Group();
  group.add(ambientGroup);

  const castShadow = !isSoftwareGl;

  // Extended terrain plane so the world continues naturally into horizon fog
  const groundTex = createGroundTexture(mapId, maxAnisotropy);
  const terrain = new THREE.Mesh(
    new THREE.CircleGeometry(210, 40),
    new THREE.MeshStandardMaterial({
      map: groundTex.map,
      bumpMap: groundTex.bumpMap,
      bumpScale: 0.2,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  group.add(terrain);

  // Road crossroads slightly offset on Y to prevent Z-fighting
  const roadTex = createRoadTexture(maxAnisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    color: 0xffffff,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.5, mapDef.arenaRadius * 1.92), roadMat);
  roadNS.rotation.x = -Math.PI / 2;
  roadNS.position.y = 0.03;
  roadNS.receiveShadow = true;
  group.add(roadNS);

  const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(8.5, mapDef.arenaRadius * 1.92), roadMat);
  roadEW.rotation.x = -Math.PI / 2;
  roadEW.rotation.z = Math.PI / 2;
  roadEW.position.y = 0.04;
  roadEW.receiveShadow = true;
  group.add(roadEW);

  // Natural outer coastal water / canyon rim
  if (mapDef.waterColor) {
    const beach = new THREE.Mesh(
      new THREE.RingGeometry(mapDef.arenaRadius - 6, mapDef.arenaRadius + 14, 48),
      new THREE.MeshStandardMaterial({ color: 0xd8be8c, roughness: 0.92 }),
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.y = 0.02;
    group.add(beach);

    const water = new THREE.Mesh(
      new THREE.RingGeometry(mapDef.arenaRadius + 6, 300, 48),
      new THREE.MeshStandardMaterial({
        color: mapDef.waterColor,
        roughness: 0.22,
        metalness: 0.45,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.15;
    group.add(water);
  }

  // Natural rock / ridge perimeter outcrops around the arena boundary
  const rockMat = new THREE.MeshStandardMaterial({
    color: mapId === 'redrock' ? 0x9b4d2f : mapId === 'ironwood' ? 0x5c6670 : 0x6c757d,
    roughness: 0.88,
    metalness: 0.08,
  });
  const rockGeo = new THREE.DodecahedronGeometry(6.5, 0);
  const rockCount = 28;
  const rockInstances = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2 + (i % 2) * 0.08;
    const dist = mapDef.arenaRadius + 5 + (i % 3) * 4.5;
    dummy.position.set(Math.cos(ang) * dist, 2.2 + (i % 3) * 1.4, Math.sin(ang) * dist);
    dummy.rotation.set(i * 0.3, ang, i * 0.2);
    const sx = 1.1 + (i % 4) * 0.35;
    const sy = mapId === 'redrock' ? 1.8 + (i % 3) * 0.9 : 0.95 + (i % 3) * 0.45;
    dummy.scale.set(sx, sy, 1.0 + (i % 2) * 0.3);
    dummy.updateMatrix();
    rockInstances.setMatrixAt(i, dummy.matrix);
  }
  rockInstances.computeBoundingSphere();
  group.add(rockInstances);

  // Biome-matched facade & container textures
  const facadeA = createBuildingFacadeTexture(
    mapId === 'suncoast' ? '#ded4be' : mapId === 'redrock' ? '#b87654' : '#859099',
    mapId === 'suncoast' ? '#a64d36' : mapId === 'redrock' ? '#613322' : '#3a4652',
    maxAnisotropy,
  );
  const facadeB = createBuildingFacadeTexture(
    mapId === 'suncoast' ? '#b8c4c9' : mapId === 'redrock' ? '#9e6248' : '#63707a',
    mapId === 'suncoast' ? '#2c5d78' : mapId === 'redrock' ? '#4a2b20' : '#2f3740',
    maxAnisotropy,
  );
  const containerBlue = createCorrugatedTexture(mapId === 'redrock' ? '#9a4728' : '#1f5e8a', maxAnisotropy);
  const containerAmber = createCorrugatedTexture(mapId === 'ironwood' ? '#4f5d6b' : '#b85a1c', maxAnisotropy);

  // Central iconic landmark visible straight ahead from spawn!
  const radarDish = addWatchtowerLandmark(
    group,
    colliders,
    0,
    -14,
    mapId === 'ironwood' ? 0x38bdf8 : 0xf59e0b,
    castShadow,
  );

  // Major buildings arranged in clear tactical quadrants with wide lanes
  const roofA = mapId === 'suncoast' ? 0x9c4632 : mapId === 'redrock' ? 0x6b3a28 : 0x36414d;
  const roofB = mapId === 'suncoast' ? 0x455a64 : mapId === 'redrock' ? 0x4e3226 : 0x26323c;
  const buildings = [
    { id: 'b_nw', x: -28, z: -26, w: 12, d: 9, h: 6.5, tex: facadeA, roof: roofA },
    { id: 'b_ne', x: 28, z: -28, w: 11, d: 10, h: 7.2, tex: facadeB, roof: roofB },
    { id: 'b_sw', x: -30, z: 24, w: 13, d: 9, h: 6.2, tex: facadeB, roof: roofB },
    { id: 'b_se', x: 29, z: 26, w: 12, d: 11, h: 6.8, tex: facadeA, roof: roofA },
    { id: 'b_w', x: -50, z: -2, w: 10, d: 14, h: 5.5, tex: facadeA, roof: roofA },
    { id: 'b_e', x: 50, z: 4, w: 11, d: 13, h: 6.0, tex: facadeB, roof: roofB },
    { id: 'b_n', x: 4, z: -52, w: 16, d: 9, h: 7.6, tex: facadeA, roof: roofB },
  ];
  buildings.forEach((b) =>
    addBuilding(group, colliders, b.id, b.x, b.z, b.w, b.d, b.h, b.tex, b.roof, 0x374151, castShadow),
  );

  // Shipping containers & tactical cover
  addContainer(group, colliders, 'c1', -14, -4, 0, containerBlue, castShadow);
  addContainer(group, colliders, 'c2', 14, -6, Math.PI / 2, containerAmber, castShadow);
  addContainer(group, colliders, 'c3', -16, 15, Math.PI / 2, containerAmber, castShadow);
  addContainer(group, colliders, 'c4', 18, 12, 0, containerBlue, castShadow);
  addContainer(group, colliders, 'c5', -34, -44, Math.PI / 2, containerBlue, castShadow);
  addContainer(group, colliders, 'c6', 36, -42, 0, containerAmber, castShadow);
  addContainer(group, colliders, 'c7', -22, 46, 0, containerBlue, castShadow);
  addContainer(group, colliders, 'c8', 22, 48, Math.PI / 2, containerAmber, castShadow);

  // Tactical parked off-road vehicles as landmarks / hard cover
  const vColors = mapId === 'suncoast' ? ['#d97706', '#2563eb'] : mapId === 'redrock' ? ['#78350f', '#b45309'] : ['#475569', '#334155'];
  [
    { x: -10, z: 32, yaw: 0.45, c: vColors[0], id: 'veh1' },
    { x: 38, z: -12, yaw: -0.9, c: vColors[1], id: 'veh2' },
  ].forEach((v) => {
    const mesh = buildVehicleMesh(v.c);
    mesh.position.set(v.x, 0, v.z);
    mesh.rotation.y = v.yaw;
    group.add(mesh);
    colliders.push({ id: v.id, x: v.x, z: v.z, w: 2.8, d: 4.5, h: 2.0, kind: 'wall' });
  });

  // Biome foliage placed in natural perimeter groves & courtyard clusters
  const treeCoords = [
    [-42, -32], [-46, -18], [-44, 18], [-38, 38],
    [42, -30], [45, -18], [46, 22], [40, 38],
    [-16, -42], [18, -44], [-8, 56], [12, 56],
    [-58, -32], [58, -28], [-58, 28], [58, 32],
    [-26, -60], [28, -58], [-64, 4], [64, -4],
  ];
  treeCoords.forEach(([tx, tz], i) => {
    if (mapId === 'redrock') {
      const boulder = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.1 + (i % 3) * 0.5, 0),
        rockMat,
      );
      boulder.position.set(tx, 1.3, tz);
      boulder.rotation.set(i * 0.5, i * 0.8, 0);
      group.add(boulder);
      colliders.push({ id: `rock_${i}`, x: tx, z: tz, w: 3.4, d: 3.4, h: 2.8, kind: 'rock' });
    } else {
      const tree = mapId === 'suncoast' ? buildPalmTreeMesh() : buildPineTreeMesh();
      const s = 0.88 + (i % 4) * 0.1;
      tree.scale.setScalar(s);
      tree.position.set(tx, 0, tz);
      tree.rotation.y = i * 1.1;
      group.add(tree);
      colliders.push({ id: `tree_${i}`, x: tx, z: tz, w: 1.0, d: 1.0, h: 5.5, kind: 'wall' });
    }
  });

  // Explosive fuel barrels near high-action lanes (clear of center spawn/showcase lane)
  const barrelSpots = [
    [-8, -10], [8, -10], [-12, 10], [12, 8],
    [-24, -18], [24, -18], [9, 19], [-22, 28],
    [22, 22], [-38, -2], [38, 6], [4, -36],
  ];
  barrelSpots.forEach(([bx, bz], i) => {
    const mesh = buildExplosiveBarrelMesh();
    mesh.position.set(bx, 0, bz);
    group.add(mesh);
    barrels.push({
      id: `barrel_${i}`,
      mesh,
      x: bx,
      z: bz,
      hp: 30,
      active: true,
      respawnAt: 0,
    });
  });

  // Loot nodes with guaranteed high-tier spawns around center & compounds
  const allowed = modeDef.allowedWeapons;
  const pickWeapon = (idx: number): WeaponId => allowed[idx % allowed.length];
  const lootCoords: Array<{ x: number; z: number; kind: LootNode['kind']; rarity: LootNode['rarity'] }> = [
    { x: -3, z: 12, kind: 'armor', rarity: 'rare' },
    { x: 4, z: 10, kind: 'weapon', rarity: 'epic' },
    { x: 0, z: -4, kind: 'weapon', rarity: 'legendary' },
    { x: -12, z: -14, kind: 'gloo', rarity: 'rare' },
    { x: 12, z: -14, kind: 'medkit', rarity: 'common' },
    { x: -20, z: -20, kind: 'weapon', rarity: 'epic' },
    { x: 20, z: -20, kind: 'weapon', rarity: 'legendary' },
    { x: -24, z: 14, kind: 'grenade', rarity: 'rare' },
    { x: 24, z: 16, kind: 'armor', rarity: 'epic' },
    { x: -42, z: -2, kind: 'weapon', rarity: 'epic' },
    { x: 42, z: 4, kind: 'medkit', rarity: 'rare' },
    { x: 4, z: -42, kind: 'weapon', rarity: 'legendary' },
    { x: -10, z: 40, kind: 'gloo', rarity: 'rare' },
    { x: 12, z: 38, kind: 'weapon', rarity: 'rare' },
  ];
  lootCoords.forEach((l, i) => {
    lootNodes.push({
      id: `loot_${i}`,
      x: l.x,
      y: 0,
      z: l.z,
      kind: l.kind,
      weaponId: l.kind === 'weapon' ? pickWeapon(i) : undefined,
      rarity: l.rarity,
      active: true,
      respawnAt: 0,
    });
  });

  // Safe spawn ring — player spawns at (0, 26) facing north straight at the radar watchtower!
  const spawnPoints: { x: number; z: number; yaw: number }[] = [
    { x: 0, z: 26, yaw: 0 },
  ];
  const totalBots = 15;
  for (let i = 0; i < totalBots; i++) {
    const ang = (i / totalBots) * Math.PI * 2 + 0.25;
    const dist = 34 + (i % 3) * 14;
    const sx = Math.cos(ang) * dist;
    const sz = Math.sin(ang) * dist;
    spawnPoints.push({ x: sx, z: sz, yaw: Math.atan2(-sx, -sz) });
  }

  return { group, colliders, lootNodes, barrels, spawnPoints, ambientGroup, radarDish };
}
