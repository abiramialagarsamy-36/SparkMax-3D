import * as THREE from 'three';
import {
  getSkinById,
  getSwordSkinById,
  getWeaponFinishById,
  RARITY_COLOR,
  Rarity,
  SkinId,
  SwordSkinId,
  WeaponFinishId,
  WeaponId,
} from './types';

export interface OperatorRig {
  group: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  cape?: THREE.Mesh;
  auraRing?: THREE.Mesh;
  weaponMount: THREE.Group;
  muzzlePoint: THREE.Object3D;
  bodyMeshes: THREE.Mesh[];
}

export function buildSwordMesh(swordSkinId: SwordSkinId): THREE.Group {
  const sw = getSwordSkinById(swordSkinId);
  const group = new THREE.Group();

  const hiltMat = new THREE.MeshStandardMaterial({
    color: sw.hiltHex,
    roughness: 0.65,
    metalness: 0.25,
  });
  const guardMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.88,
    roughness: 0.22,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: sw.bladeHex,
    metalness: 0.86,
    roughness: 0.18,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: sw.edgeHex,
    emissive: sw.edgeHex,
    emissiveIntensity: 1.25,
    metalness: 0.9,
    roughness: 0.1,
  });

  // Handle grip
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 8), hiltMat);
  hilt.rotation.x = Math.PI / 2;
  hilt.position.set(0, 0, 0.14);
  group.add(hilt);

  // Pommel cap
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.06, 8), guardMat);
  pommel.rotation.x = Math.PI / 2;
  pommel.position.set(0, 0, 0.32);
  group.add(pommel);

  // Tsuba hand guard
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), guardMat);
  tsuba.rotation.x = Math.PI / 2;
  tsuba.position.set(0, 0, -0.02);
  group.add(tsuba);

  // Main curved steel blade spine
  const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 1.18), bladeMat);
  bladeCore.position.set(0, 0.015, -0.62);
  bladeCore.rotation.x = 0.03;
  group.add(bladeCore);

  // Glowing plasma/ember razor edge
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.035, 1.22), edgeMat);
  edge.position.set(0, -0.032, -0.63);
  edge.rotation.x = 0.03;
  group.add(edge);

  // Tapered katana tip
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), edgeMat);
  tip.rotation.x = -Math.PI / 2;
  tip.scale.set(0.32, 1, 1);
  tip.position.set(0, -0.005, -1.3);
  group.add(tip);

  return group;
}

export function buildWeaponMesh(
  weaponId: WeaponId,
  finishId: WeaponFinishId,
  swordSkinId: SwordSkinId = 'crimson_katana',
): THREE.Group {
  if (weaponId === 'katana_blade') {
    return buildSwordMesh(swordSkinId);
  }
  const finish = getWeaponFinishById(finishId);
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: finish.bodyHex,
    metalness: finish.metalness,
    roughness: finish.roughness,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#1b1f26',
    metalness: 0.4,
    roughness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: finish.accentHex,
    emissive: finish.accentHex,
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.2,
  });

  const receiverLen =
    weaponId === 'awm_zenith'
      ? 0.84
      : weaponId === 'm1887_nova' || weaponId === 'm1014_blaze'
        ? 0.64
        : weaponId === 'mp40_fury' || weaponId === 'mp5_ghost'
          ? 0.44
          : weaponId === 'gl_titan'
            ? 0.56
            : weaponId === 'ak47_inferno'
              ? 0.66
              : 0.6;
  const receiverH = weaponId === 'gl_titan' ? 0.17 : 0.12;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, receiverH, receiverLen), bodyMat);
  receiver.position.set(0, 0.02, -receiverLen * 0.3);
  group.add(receiver);

  // Stock
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.26), darkMat);
  stock.position.set(0, -0.01, 0.12);
  group.add(stock);

  // Barrel
  const barrelLen =
    weaponId === 'awm_zenith'
      ? 0.78
      : weaponId === 'gl_titan'
        ? 0.34
        : weaponId === 'mp40_fury' || weaponId === 'mp5_ghost'
          ? 0.27
          : weaponId === 'ak47_inferno' || weaponId === 'groza_storm'
            ? 0.46
            : 0.42;
  const barrelRad = weaponId === 'gl_titan' ? 0.068 : 0.022;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelRad, barrelRad, barrelLen, 8),
    darkMat,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.035, -receiverLen * 0.78 - barrelLen * 0.42);
  group.add(barrel);

  // Magazine / Drum
  const mag =
    weaponId === 'gl_titan'
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10), accentMat)
      : new THREE.Mesh(
          new THREE.BoxGeometry(
            0.055,
            weaponId === 'ak47_inferno' ? 0.26 : 0.22,
            weaponId === 'mp40_fury' || weaponId === 'mp5_ghost' ? 0.07 : 0.09,
          ),
          accentMat,
        );
  if (weaponId === 'gl_titan') {
    mag.rotation.x = Math.PI / 2;
    mag.position.set(0, 0.02, -0.18);
  } else {
    mag.position.set(0, -0.11, -0.22);
    mag.rotation.x = weaponId === 'ak47_inferno' ? -0.32 : -0.16;
  }
  group.add(mag);

  // Optic / Scope
  if (weaponId === 'awm_zenith') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.36, 10), darkMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.13, -0.26);
    group.add(scope);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10), accentMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.13, -0.45);
    group.add(lens);
  } else {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.18), accentMat);
    rail.position.set(0, 0.1, -0.16);
    group.add(rail);
  }

  // Grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.07), darkMat);
  grip.position.set(0, -0.09, -0.02);
  grip.rotation.x = 0.25;
  group.add(grip);

  return group;
}

export function buildOperatorMesh(
  skinId: SkinId,
  finishId: WeaponFinishId,
  weaponId: WeaponId,
  shadowTex: THREE.CanvasTexture,
  castShadow = true,
  swordSkinId: SwordSkinId = 'crimson_katana',
): OperatorRig {
  const skin = getSkinById(skinId);
  const group = new THREE.Group();
  const bodyMeshes: THREE.Mesh[] = [];

  const primaryMat = new THREE.MeshStandardMaterial({
    color: skin.primary,
    metalness: skin.metalness,
    roughness: skin.roughness,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: skin.secondary,
    metalness: 0.25,
    roughness: 0.78,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accent,
    metalness: 0.82,
    roughness: 0.22,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: skin.visor,
    emissive: skin.visor,
    emissiveIntensity: 0.9,
    metalness: 0.9,
    roughness: 0.12,
  });

  // Contact shadow disc grounded flush on y = 0.02
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 16),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  group.add(contactShadow);

  // Free Fire MAX-style glowing ground aura ring for high-tier skins
  let auraRing: THREE.Mesh | undefined;
  if (skin.auraColor) {
    auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 28),
      new THREE.MeshBasicMaterial({
        color: skin.auraColor,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.04;
    group.add(auraRing);
  }

  // Legs (pivoted near hips for walk cycle)
  const legGeo = new THREE.BoxGeometry(0.24, 0.76, 0.25);
  const leftLeg = new THREE.Mesh(legGeo, secondaryMat);
  leftLeg.position.set(-0.17, 0.42, 0);
  leftLeg.castShadow = castShadow;
  group.add(leftLeg);
  bodyMeshes.push(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, secondaryMat);
  rightLeg.position.set(0.17, 0.42, 0);
  rightLeg.castShadow = castShadow;
  group.add(rightLeg);
  bodyMeshes.push(rightLeg);

  // Boot guards
  const bootGeo = new THREE.BoxGeometry(0.27, 0.16, 0.34);
  const leftBoot = new THREE.Mesh(bootGeo, primaryMat);
  leftBoot.position.set(0, -0.32, -0.04);
  leftLeg.add(leftBoot);
  const rightBoot = new THREE.Mesh(bootGeo, primaryMat);
  rightBoot.position.set(0, -0.32, -0.04);
  rightLeg.add(rightBoot);

  // Pelvis / Belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.34), accentMat);
  belt.position.set(0, 0.84, 0);
  belt.castShadow = castShadow;
  group.add(belt);
  bodyMeshes.push(belt);

  // Torso armored vest
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.38), primaryMat);
  torso.position.set(0, 1.2, 0);
  torso.castShadow = castShadow;
  group.add(torso);
  bodyMeshes.push(torso);

  // Chest plate emblem
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.12), accentMat);
  chestPlate.position.set(0, 1.28, -0.2);
  group.add(chestPlate);
  bodyMeshes.push(chestPlate);

  // Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.44, 0.2), secondaryMat);
  pack.position.set(0, 1.24, 0.26);
  pack.castShadow = castShadow;
  group.add(pack);
  const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.04), visorMat);
  packStrip.position.set(0, 1.24, 0.37);
  group.add(packStrip);

  // Shoulder pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.28, 0.22, 0.32);
  const leftPauldron = new THREE.Mesh(pauldronGeo, accentMat);
  leftPauldron.position.set(-0.4, 1.44, 0);
  leftPauldron.rotation.z = 0.28;
  leftPauldron.castShadow = castShadow;
  group.add(leftPauldron);
  bodyMeshes.push(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, accentMat);
  rightPauldron.position.set(0.4, 1.44, 0);
  rightPauldron.rotation.z = -0.28;
  rightPauldron.castShadow = castShadow;
  group.add(rightPauldron);
  bodyMeshes.push(rightPauldron);

  // Cape for high-tier skins
  let cape: THREE.Mesh | undefined;
  if (skin.capeColor) {
    cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.85, 0.04),
      new THREE.MeshStandardMaterial({
        color: skin.capeColor,
        roughness: 0.88,
        metalness: 0.1,
      }),
    );
    cape.position.set(0, 1.02, 0.32);
    cape.rotation.x = 0.14;
    cape.castShadow = castShadow;
    group.add(cape);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.4, 1.38, 0);
  const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), secondaryMat);
  lArmMesh.position.set(0, -0.2, -0.14);
  lArmMesh.rotation.x = 0.85;
  lArmMesh.castShadow = castShadow;
  leftArm.add(lArmMesh);
  group.add(leftArm);
  bodyMeshes.push(lArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.4, 1.38, 0);
  const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), primaryMat);
  rArmMesh.position.set(0, -0.16, -0.2);
  rArmMesh.rotation.x = 1.25;
  rArmMesh.castShadow = castShadow;
  rightArm.add(rArmMesh);
  group.add(rightArm);
  bodyMeshes.push(rArmMesh);

  // Weapon mount on right arm
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.08, -0.18, -0.36);
  const weaponMesh = buildWeaponMesh(weaponId, finishId, swordSkinId);
  weaponMount.add(weaponMesh);
  rightArm.add(weaponMount);

  // Holstered katana on back when holding a firearm (so sword skin is always visible!)
  if (weaponId !== 'katana_blade') {
    const backSword = buildSwordMesh(swordSkinId);
    backSword.position.set(0.18, 1.48, 0.39);
    backSword.rotation.set(0.28, Math.PI / 2, 0.65);
    backSword.scale.setScalar(0.88);
    group.add(backSword);
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.04, -1.05);
  weaponMount.add(muzzlePoint);

  // Head + Helmet + Visor + Crest
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.38, 0.42), primaryMat);
  helmet.castShadow = castShadow;
  head.add(helmet);
  bodyMeshes.push(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.08), visorMat);
  visor.position.set(0, 0.02, -0.21);
  head.add(visor);

  if (skin.crestStyle === 'fin') {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.44), accentMat);
    fin.position.set(0, 0.22, 0.04);
    head.add(fin);
  } else if (skin.crestStyle === 'horns') {
    const hornGeo = new THREE.ConeGeometry(0.05, 0.28, 6);
    const lHorn = new THREE.Mesh(hornGeo, accentMat);
    lHorn.position.set(-0.18, 0.25, -0.05);
    lHorn.rotation.z = 0.45;
    lHorn.rotation.x = -0.3;
    head.add(lHorn);
    const rHorn = new THREE.Mesh(hornGeo, accentMat);
    rHorn.position.set(0.18, 0.25, -0.05);
    rHorn.rotation.z = -0.45;
    rHorn.rotation.x = -0.3;
    head.add(rHorn);
  } else if (skin.crestStyle === 'halo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 20), visorMat);
    halo.rotation.x = Math.PI / 2 - 0.18;
    halo.position.set(0, 0.28, 0.04);
    head.add(halo);
  } else if (skin.crestStyle === 'wings') {
    const wingGeo = new THREE.BoxGeometry(0.34, 0.12, 0.05);
    const lWing = new THREE.Mesh(wingGeo, accentMat);
    lWing.position.set(-0.34, 0.14, 0.1);
    lWing.rotation.z = 0.45;
    lWing.rotation.y = 0.35;
    head.add(lWing);
    const rWing = new THREE.Mesh(wingGeo, accentMat);
    rWing.position.set(0.34, 0.14, 0.1);
    rWing.rotation.z = -0.45;
    rWing.rotation.y = -0.35;
    head.add(rWing);
  } else if (skin.crestStyle === 'hood') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.48), primaryMat);
    hood.position.set(0, 0.04, 0.06);
    head.add(hood);
  }

  group.add(head);

  return {
    group,
    head,
    leftLeg,
    rightLeg,
    rightArm,
    leftArm,
    cape,
    auraRing,
    weaponMount,
    muzzlePoint,
    bodyMeshes,
  };
}

export function buildGlooWallMesh(hexTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: hexTex,
    color: 0xffffff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.86,
    metalness: 0.35,
    roughness: 0.2,
    side: THREE.DoubleSide,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.8,
    roughness: 0.25,
  });

  // Slightly curved tactical wall segments
  const center = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 0.35), mat);
  center.position.y = 1.35;
  group.add(center);

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.45, 0.32), mat);
  leftWing.position.set(-2.2, 1.225, 0.38);
  leftWing.rotation.y = 0.48;
  group.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.45, 0.32), mat);
  rightWing.position.set(2.2, 1.225, 0.38);
  rightWing.rotation.y = -0.48;
  group.add(rightWing);

  // Top glowing rim bar & side posts
  const rim = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.14, 0.42), frameMat);
  rim.position.y = 2.72;
  group.add(rim);

  const lPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.45), frameMat);
  lPost.position.set(-1.6, 1.4, 0);
  group.add(lPost);
  const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.45), frameMat);
  rPost.position.set(1.6, 1.4, 0);
  group.add(rPost);

  return group;
}

export function buildLootCrateMesh(
  kind: 'weapon' | 'medkit' | 'armor' | 'gloo' | 'grenade',
  rarity: Rarity,
): THREE.Group {
  const group = new THREE.Group();
  const beamHex = RARITY_COLOR[rarity];
  const baseHex =
    kind === 'medkit'
      ? 0x10b981
      : kind === 'armor'
        ? 0x3b82f6
        : kind === 'gloo'
          ? 0x06b6d4
          : kind === 'grenade'
            ? 0xf97316
            : beamHex;

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.56, 0.68),
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.45,
      roughness: 0.55,
    }),
  );
  box.position.y = 0.28;
  group.add(box);

  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.12, 0.74),
    new THREE.MeshStandardMaterial({
      color: baseHex,
      emissive: baseHex,
      emissiveIntensity: 0.55,
      metalness: 0.6,
      roughness: 0.3,
    }),
  );
  lid.position.y = 0.6;
  group.add(lid);

  // Vertical rarity light beam
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.34, 6.2, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: baseHex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.position.y = 3.1;
  group.add(beam);

  return group;
}

export function buildExplosiveBarrelMesh(): THREE.Group {
  const group = new THREE.Group();
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 1.25, 12),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.45, roughness: 0.48 }),
  );
  drum.position.y = 0.625;
  group.add(drum);

  const bandMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.3, roughness: 0.55 });
  const midBand = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.18, 12), bandMat);
  midBand.position.y = 0.62;
  group.add(midBand);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.47, 0.47, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.7, roughness: 0.4 }),
  );
  cap.position.y = 1.25;
  group.add(cap);
  return group;
}

export function buildVehicleMesh(colorHex: string): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.45, roughness: 0.42 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.55, roughness: 0.68 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    metalness: 0.9,
    roughness: 0.1,
    transparent: true,
    opacity: 0.75,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 4.4), bodyMat);
  chassis.position.y = 0.82;
  group.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.82, 2.2), darkMat);
  cabin.position.set(0, 1.56, 0.25);
  group.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.62, 0.12), glassMat);
  windshield.position.set(0, 1.55, -0.88);
  windshield.rotation.x = 0.22;
  group.add(windshield);

  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.38, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-1.18, 0.48, -1.45],
    [1.18, 0.48, -1.45],
    [-1.18, 0.48, 1.45],
    [1.18, 0.48, 1.45],
  ].forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(wheelGeo, darkMat);
    wheel.position.set(wx, wy, wz);
    group.add(wheel);
  });

  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const lHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headlightMat);
  lHead.position.set(-0.76, 0.95, -2.22);
  group.add(lHead);
  const rHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headlightMat);
  rHead.position.set(0.76, 0.95, -2.22);
  group.add(rHead);

  return group;
}

export function buildPalmTreeMesh(): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.92, metalness: 0.05 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7d3a, roughness: 0.78, metalness: 0.05 });

  const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 3.2, 7), trunkMat);
  seg1.position.set(0, 1.6, 0);
  seg1.rotation.z = 0.08;
  group.add(seg1);

  const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 3.2, 7), trunkMat);
  seg2.position.set(-0.24, 4.6, 0.1);
  seg2.rotation.z = 0.12;
  group.add(seg2);

  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI * 2 * i) / 6;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 3.2), leafMat);
    frond.position.set(-0.42 + Math.sin(ang) * 1.35, 6.0, 0.18 + Math.cos(ang) * 1.35);
    frond.rotation.y = ang;
    frond.rotation.x = 0.36;
    group.add(frond);
  }
  return group;
}

export function buildPineTreeMesh(): THREE.Group {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.36, 2.8, 7),
    new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.95 }),
  );
  trunk.position.y = 1.4;
  group.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x234f38, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xdde7ec, roughness: 0.72 });

  [
    { y: 3.1, r: 2.3, h: 2.8 },
    { y: 4.9, r: 1.75, h: 2.4 },
    { y: 6.5, r: 1.15, h: 2.0 },
  ].forEach((tier, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 8), leafMat);
    cone.position.y = tier.y;
    group.add(cone);
    if (i > 0) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(tier.r * 0.62, tier.h * 0.45, 8), snowMat);
      cap.position.y = tier.y + tier.h * 0.32;
      group.add(cap);
    }
  });
  return group;
}
