import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BotArchetype,
  DamagePopup,
  GamePhase,
  getMapById,
  getModeById,
  getSwordSkinById,
  HudSnapshot,
  KillFeedItem,
  LootNode,
  MapId,
  MatchResult,
  MinimapActor,
  ModeId,
  RectCollider,
  RemotePlayerState,
  SKIN_CATALOG,
  SkinId,
  SwordSkinId,
  WEAPON_CATALOG,
  WeaponFinishId,
  WeaponId,
  ZoneState,
} from './types';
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
import {
  buildGlooWallMesh,
  buildLootCrateMesh,
  buildOperatorMesh,
  buildWeaponMesh,
  OperatorRig,
} from './models';
import { buildArena, BuiltArena } from './maps';
import {
  createContactShadowTexture,
  createHexShieldTexture,
  createSkyDome,
} from './textures';
import { soundEngine } from './audio';

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onKillFeed: (items: KillFeedItem[]) => void;
  onDamagePopup: (popup: DamagePopup) => void;
  onGameOver: (result: MatchResult) => void;
  onMinimap: (actors: MinimapActor[], zone: ZoneState, arenaRadius: number) => void;
  onSendMove?: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    hp: number;
    alive: boolean;
    sprinting: boolean;
    weaponId: WeaponId;
  }) => void;
  onSendShot?: (payload: {
    weaponId: WeaponId;
    ox: number;
    oy: number;
    oz: number;
    tx: number;
    ty: number;
    tz: number;
    dist?: number;
    dmg?: number;
    headshot?: boolean;
  }) => void;
  onSendGloo?: (x: number, z: number, yaw: number) => void;
  onSendGrenade?: (x: number, y: number, z: number, vx: number, vy: number, vz: number) => void;
  onSendSlash?: (x: number, y: number, z: number, yaw: number, swordSkin: SwordSkinId) => void;
}

interface BotActor {
  id: string;
  name: string;
  archetype: BotArchetype;
  skin: SkinId;
  rig: OperatorRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  koTimer: number;
  weaponId: WeaponId;
  shootCooldown: number;
  strafeDir: number;
  strafeTimer: number;
  hitFlashTimer: number;
  walkPhase: number;
  telegraphTimer: number;
}

interface PeerActor {
  id: string;
  name: string;
  skin: SkinId;
  finish: WeaponFinishId;
  rig: OperatorRig;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  alive: boolean;
  walkPhase: number;
}

interface GlooInstance {
  id: string;
  mesh: THREE.Group;
  collider: RectCollider;
  hp: number;
  scalePop: number;
}

interface GrenadeInstance {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  ownerId: string;
}

interface TracerInstance {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ShockwaveInstance {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SlashArcInstance {
  group: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startYaw: number;
  spinDir: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const PARTICLE_POOL_SIZE = 220;
const BOT_NAMES = [
  'Kairo', 'Vex', 'Sable', 'Nova', 'Draven', 'Lyra', 'Talon', 'Nyx',
  'Maverick', 'Zara', 'Jett', 'Orin', 'Specter', 'Riven', 'Echo',
];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _scale = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class EmberfallEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyDome: THREE.Mesh | null = null;
  private arena: BuiltArena | null = null;
  private stormMesh: THREE.Mesh;
  private stormMat: THREE.ShaderMaterial;
  private ambientPoints: THREE.Points | null = null;

  private shadowTex: THREE.CanvasTexture;
  private hexTex: THREE.CanvasTexture;

  private playerRig: OperatorRig;
  private playerSkin: SkinId = 'vanguard_obsidian';
  private playerFinish: WeaponFinishId = 'carbon';
  private playerSwordSkin: SwordSkinId = 'crimson_katana';
  private selectedPrimaryGun: WeaponId = 'm4_apex';
  private selectedSecondaryGun: WeaponId = 'mp40_fury';
  private playerName = 'Vanguard';
  private mapId: MapId = 'suncoast';
  private modeId: ModeId = 'classic_br';
  private phase: GamePhase = 'title';

  // Player state
  private px = 0;
  private py = 0;
  private pz = 26;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private yaw = 0;
  private pitch = 0.08;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBuffer = 0;
  private walkPhase = 0;

  private hp = 100;
  private maxHp = 100;
  private shield = 65;
  private maxShield = 100;
  private ep = 60;
  private maxEp = 100;
  private kills = 0;
  private headshots = 0;
  private damageDealt = 0;
  private glooDeployed = 0;
  private survivalSec = 0;
  private glooCount = 3;
  private glooRegenAccum = 0;
  private grenadeCount = 2;
  private medkitCount = 2;

  private weaponSlots: { id: WeaponId; ammo: number; reloading: boolean; reloadTimer: number }[] = [
    { id: 'm4_apex', ammo: 30, reloading: false, reloadTimer: 0 },
    { id: 'mp40_fury', ammo: 28, reloading: false, reloadTimer: 0 },
    { id: 'katana_blade', ammo: 1, reloading: false, reloadTimer: 0 },
  ];
  private activeSlot = 0;
  private fireCooldown = 0;
  private slashAnimTimer = 0;
  private slashSwingToggle = 1;
  private recoilKick = 0;
  private scoped = false;

  private zone: ZoneState = createInitialZone(88);
  private bots: BotActor[] = [];
  private peers = new Map<string, PeerActor>();
  private glooWalls: GlooInstance[] = [];
  private grenades: GrenadeInstance[] = [];
  private lootMeshes = new Map<string, THREE.Group>();
  private tracers: TracerInstance[] = [];
  private shockwaves: ShockwaveInstance[] = [];
  private slashArcs: SlashArcInstance[] = [];
  private muzzleLight: THREE.PointLight;
  private muzzleTimer = 0;
  private killFeed: KillFeedItem[] = [];
  private hitMarkerType: 'none' | 'body' | 'head' | 'kill' = 'none';
  private hitMarkerSeq = 0;
  private hurtSeq = 0;
  private killBanner: string | null = null;
  private killBannerTimer = 0;
  private popupSeq = 1;

  // Pooled particle system (Zero GC inside loop)
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Juice
  private trauma = 0;
  private hitstopTimer = 0;
  private titleSpin = 0.25;
  private pointerParallaxX = 0;
  private pointerParallaxY = 0;
  private lastHudPush = 0;
  private lastMoveSend = 0;
  private lastMinimapPush = 0;
  private pingMs = 18;
  private onlineCount = 1;
  private roomId: string | null = null;
  private inMultiplayerRoom = false;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mobileMoveX = 0;
  private mobileMoveY = 0;
  private mobileFire = false;

  // Loop management
  private frameId = 0;
  private lastFrameTs = 0;
  private disposed = false;
  private resizeObs: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.cb = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 360);

    // Studio environment reflection via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-point warm/cool outdoor rig (single shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0x86c5f4, 0x6e5b42, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 2.35);
    this.sunLight.position.set(42, 68, 34);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 175;
    this.sunLight.shadow.camera.left = -68;
    this.sunLight.shadow.camera.right = 68;
    this.sunLight.shadow.camera.top = 68;
    this.sunLight.shadow.camera.bottom = -68;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    this.rimLight.position.set(-40, 26, -42);
    this.scene.add(this.rimLight);

    this.muzzleLight = new THREE.PointLight(0xffb74d, 0, 12, 2);
    this.scene.add(this.muzzleLight);

    // Reusable procedural textures
    this.shadowTex = createContactShadowTexture();
    this.hexTex = createHexShieldTexture();

    // Animated shrinking plasma storm energy curtain (bright fiery base fading cleanly into sky)
    this.stormMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xff6b1a) },
        uOpacity: { value: 0.28 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float verticalFade = pow(1.0 - vUv.y, 2.7);
          float veins = smoothstep(0.55, 0.95, sin(vUv.x * 92.0 + sin(vUv.y * 10.0 - uTime * 2.2) * 1.4) * 0.5 + 0.5);
          float rim = pow(clamp(1.0 - vUv.y * 4.5, 0.0, 1.0), 1.6);
          float pulse = 0.85 + 0.15 * sin(uTime * 3.0 + vUv.x * 16.0);
          float alpha = (verticalFade * 0.55 + veins * verticalFade * 0.4 + rim * 0.5) * uOpacity * pulse;
          gl_FragColor = vec4(uColor * (1.0 + rim * 0.8), clamp(alpha, 0.0, 0.85));
        }
      `,
    });
    this.stormMesh = new THREE.Mesh(new THREE.CylinderGeometry(88, 88, 30, 56, 1, true), this.stormMat);
    this.stormMesh.position.y = 14.8;
    this.scene.add(this.stormMesh);

    // Pooled VFX instanced particles
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _mat.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.scene.add(this.particleMesh);

    // Build player rig
    this.playerRig = buildOperatorMesh(
      this.playerSkin,
      this.playerFinish,
      this.selectedPrimaryGun,
      this.shadowTex,
      !this.isSoftwareGl,
      this.playerSwordSkin,
    );
    this.scene.add(this.playerRig.group);

    // Build initial world and snap camera immediately above ground for crisp Frame 1
    this.rebuildWorld();
    this.playerRig.group.position.set(1.75, 0, 22.8);
    this.playerRig.group.rotation.y = Math.PI - 0.36;
    this.camera.position.set(-0.2, 2.05, 28.0);
    this.camera.lookAt(0.75, 1.35, 21.5);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastFrameTs = performance.now();
    this.loop();
  }

  private rebuildWorld() {
    if (this.arena) {
      this.scene.remove(this.arena.group);
    }
    if (this.skyDome) {
      this.scene.remove(this.skyDome);
    }
    if (this.ambientPoints) {
      this.scene.remove(this.ambientPoints);
      this.ambientPoints = null;
    }

    const mapDef = getMapById(this.mapId);
    const modeDef = getModeById(this.modeId);

    this.scene.background = new THREE.Color(mapDef.fogColor);
    this.scene.fog = new THREE.FogExp2(mapDef.fogColor, mapDef.fogDensity);
    this.hemiLight.color.setHex(mapDef.hemiSky);
    this.hemiLight.groundColor.setHex(mapDef.hemiGround);
    this.hemiLight.intensity = mapDef.hemiIntensity;
    this.sunLight.color.setHex(mapDef.sunColor);
    this.sunLight.intensity = mapDef.sunIntensity;
    this.stormMat.uniforms.uColor.value.setHex(
      modeDef.id === 'firestorm_rush' ? 0xff3b00 : mapDef.stormColor,
    );

    this.skyDome = createSkyDome(mapDef.skyTop, mapDef.skyBottom);
    this.scene.add(this.skyDome);

    this.arena = buildArena(this.mapId, modeDef, this.maxAnisotropy, this.isSoftwareGl);
    this.scene.add(this.arena.group);

    // Ambient floating dust/ember particles for rich atmosphere
    const count = 120;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = 1 + Math.random() * 22;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: modeDef.id === 'firestorm_rush' ? 0xff781f : mapDef.ambientParticleColor,
      size: modeDef.id === 'firestorm_rush' ? 0.55 : 0.35,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(ptsGeo, ptsMat);
    this.scene.add(this.ambientPoints);

    // Rebuild loot meshes
    this.lootMeshes.forEach((m) => this.scene.remove(m));
    this.lootMeshes.clear();
    for (const node of this.arena.lootNodes) {
      const m = buildLootCrateMesh(node.kind, node.rarity);
      m.position.set(node.x, node.y, node.z);
      this.scene.add(m);
      this.lootMeshes.set(node.id, m);
    }

    this.zone = createInitialZone(mapDef.arenaRadius);
    this.stormMesh.scale.set(1, 1, 1);
    this.stormMesh.position.set(0, 14.8, 0);
  }

  private refreshPlayerRig() {
    const activeW =
      this.phase === 'title' || this.phase === 'matchmaking'
        ? this.selectedPrimaryGun
        : (this.weaponSlots[this.activeSlot]?.id ?? this.selectedPrimaryGun);
    const prevPos = this.playerRig.group.position.clone();
    const prevRot = this.playerRig.group.rotation.y;
    this.scene.remove(this.playerRig.group);
    this.playerRig = buildOperatorMesh(
      this.playerSkin,
      this.playerFinish,
      activeW,
      this.shadowTex,
      !this.isSoftwareGl,
      this.playerSwordSkin,
    );
    this.playerRig.group.position.copy(prevPos);
    this.playerRig.group.rotation.y = prevRot;
    this.scene.add(this.playerRig.group);
  }

  public setCustomization(skin: SkinId, finish: WeaponFinishId, swordSkin: SwordSkinId, name: string) {
    const changed =
      skin !== this.playerSkin ||
      finish !== this.playerFinish ||
      swordSkin !== this.playerSwordSkin;
    this.playerSkin = skin;
    this.playerFinish = finish;
    this.playerSwordSkin = swordSkin;
    this.playerName = name.trim() || 'Vanguard';
    if (changed) {
      this.refreshPlayerRig();
    }
  }

  public setLoadout(primaryGun: WeaponId, secondaryGun: WeaponId) {
    const safePrimary = WEAPON_CATALOG[primaryGun] && !WEAPON_CATALOG[primaryGun].isMelee ? primaryGun : 'm4_apex';
    const safeSecondary = WEAPON_CATALOG[secondaryGun] && !WEAPON_CATALOG[secondaryGun].isMelee ? secondaryGun : 'mp40_fury';
    const changed = safePrimary !== this.selectedPrimaryGun || safeSecondary !== this.selectedSecondaryGun;
    this.selectedPrimaryGun = safePrimary;
    this.selectedSecondaryGun = safeSecondary;
    if (changed && (this.phase === 'title' || this.phase === 'matchmaking')) {
      this.weaponSlots[0] = { id: safePrimary, ammo: WEAPON_CATALOG[safePrimary].magSize, reloading: false, reloadTimer: 0 };
      this.weaponSlots[1] = { id: safeSecondary, ammo: WEAPON_CATALOG[safeSecondary].magSize, reloading: false, reloadTimer: 0 };
      this.refreshPlayerRig();
    }
  }

  public setMapAndMode(mapId: MapId, modeId: ModeId) {
    if (mapId === this.mapId && modeId === this.modeId) return;
    this.mapId = mapId;
    this.modeId = modeId;
    this.rebuildWorld();
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    if (phase !== 'playing') {
      this.keys.clear();
      this.mouseDown = false;
      this.rightMouseDown = false;
      this.scoped = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  public setNetworkMeta(meta: { pingMs?: number; onlineCount?: number; roomId?: string | null; inRoom?: boolean }) {
    if (meta.pingMs !== undefined) this.pingMs = meta.pingMs;
    if (meta.onlineCount !== undefined) this.onlineCount = meta.onlineCount;
    if (meta.roomId !== undefined) this.roomId = meta.roomId;
    if (meta.inRoom !== undefined) this.inMultiplayerRoom = meta.inRoom;
  }

  public setMobileControls(mx: number, my: number, firing: boolean) {
    this.mobileMoveX = mx;
    this.mobileMoveY = my;
    this.mobileFire = firing;
  }

  public triggerMobileAction(action: 'jump' | 'gloo' | 'grenade' | 'reload' | 'medkit' | 'swap' | 'slash') {
    if (this.phase !== 'playing') return;
    if (action === 'jump') this.jumpBuffer = 0.14;
    else if (action === 'gloo') this.deployGlooWall();
    else if (action === 'grenade') this.throwGrenade();
    else if (action === 'reload') this.startReload();
    else if (action === 'medkit') this.useMedkit();
    else if (action === 'slash') {
      this.performSwordSlash();
    } else if (action === 'swap') {
      this.activeSlot = (this.activeSlot + 1) % this.weaponSlots.length;
      if (this.weaponSlots[this.activeSlot]?.id === 'katana_blade') this.scoped = false;
      this.refreshPlayerRig();
      this.pushHud(true);
    }
  }

  public applyServerCorrection(x: number, y: number, z: number) {
    this.px = x;
    this.py = Math.max(0, y);
    this.pz = z;
  }

  public upsertPeer(peer: RemotePlayerState) {
    let existing = this.peers.get(peer.id);
    if (!existing) {
      const rig = buildOperatorMesh(
        peer.skin,
        peer.finish,
        peer.weaponId,
        this.shadowTex,
        !this.isSoftwareGl,
        peer.swordSkin ?? 'crimson_katana',
      );
      rig.group.position.set(peer.x, peer.y, peer.z);
      this.scene.add(rig.group);
      existing = {
        id: peer.id,
        name: peer.name,
        skin: peer.skin,
        finish: peer.finish,
        rig,
        targetX: peer.x,
        targetY: peer.y,
        targetZ: peer.z,
        targetYaw: peer.yaw,
        x: peer.x,
        y: peer.y,
        z: peer.z,
        yaw: peer.yaw,
        hp: peer.hp,
        alive: peer.alive,
        walkPhase: 0,
      };
      this.peers.set(peer.id, existing);
    } else {
      existing.targetX = peer.x;
      existing.targetY = peer.y;
      existing.targetZ = peer.z;
      existing.targetYaw = peer.yaw;
      existing.hp = peer.hp;
      existing.alive = peer.alive;
      existing.rig.group.visible = peer.alive;
    }
  }

  public removePeer(id: string) {
    const p = this.peers.get(id);
    if (p) {
      this.scene.remove(p.rig.group);
      this.peers.delete(id);
    }
  }

  public spawnRemoteShotFx(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number, weaponId: WeaponId) {
    const color = WEAPON_CATALOG[weaponId]?.tracerColor ?? 0xffd166;
    this.spawnTracer(ox, oy, oz, tx, ty, tz, color);
    this.spawnBurst(tx, ty, tz, color, 5, 4);
  }

  public spawnRemoteGloo(x: number, z: number, yaw: number) {
    this.createGlooInstance(`rg_${Date.now()}`, x, z, yaw);
  }

  public spawnRemoteGrenade(x: number, y: number, z: number, vx: number, vy: number, vz: number, ownerId: string) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.7 }),
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.grenades.push({ mesh, x, y, z, vx, vy, vz, fuse: 1.55, ownerId });
  }

  public spawnRemoteSlash(x: number, y: number, z: number, yaw: number, swordSkin: SwordSkinId) {
    this.spawnSlashArc(x, y, z, yaw, swordSkin);
    soundEngine.playSwordSlash();
  }

  public startMatch(fromGesture = false) {
    if (fromGesture) soundEngine.unlock();
    const mapDef = getMapById(this.mapId);
    const modeDef = getModeById(this.modeId);
    this.stormMat.uniforms.uOpacity.value = 0.72;

    this.rebuildWorld();
    this.clearDynamicEntities();

    const spawn = this.arena!.spawnPoints[0];
    this.px = spawn.x;
    this.py = 0;
    this.pz = spawn.z;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.yaw = spawn.yaw;
    this.pitch = 0.06;
    this.grounded = true;
    this.hp = 100;
    this.shield = modeDef.id === 'sniper_zero' ? 40 : 75;
    this.ep = 80;
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.glooDeployed = 0;
    this.survivalSec = 0;
    this.glooCount = modeDef.startingGloo;
    this.grenadeCount = modeDef.startingGrenades;
    this.medkitCount = 2;
    this.glooRegenAccum = 0;
    this.killFeed = [];
    this.cb.onKillFeed([]);
    this.killBanner = null;
    this.hitMarkerType = 'none';
    this.scoped = false;
    this.keys.clear();
    this.mouseDown = false;
    this.trauma = 0;

    const pGun: WeaponId =
      modeDef.id === 'sniper_zero'
        ? 'awm_zenith'
        : modeDef.id === 'explosive_mayhem'
          ? 'gl_titan'
          : modeDef.allowedWeapons.includes(this.selectedPrimaryGun)
            ? this.selectedPrimaryGun
            : modeDef.startingWeapon;
    const sGun: WeaponId =
      modeDef.id === 'sniper_zero'
        ? 'awm_zenith'
        : modeDef.allowedWeapons.includes(this.selectedSecondaryGun)
          ? this.selectedSecondaryGun
          : modeDef.secondaryWeapon;

    this.weaponSlots = [
      { id: pGun, ammo: WEAPON_CATALOG[pGun].magSize, reloading: false, reloadTimer: 0 },
      { id: sGun, ammo: WEAPON_CATALOG[sGun].magSize, reloading: false, reloadTimer: 0 },
      { id: 'katana_blade', ammo: 1, reloading: false, reloadTimer: 0 },
    ];
    this.activeSlot = 0;
    this.slashAnimTimer = 0;
    this.refreshPlayerRig();

    // Spawn 15 tactical AI bots with 3 distinct behavior archetypes
    const archetypes: BotArchetype[] = ['rusher', 'marksman', 'flanker'];
    const botSpawns = this.arena!.spawnPoints.slice(1);
    botSpawns.forEach((sp, i) => {
      const skin = SKIN_CATALOG[(i + 1) % SKIN_CATALOG.length].id;
      const arch = archetypes[i % 3];
      const wId = modeDef.allowedWeapons[i % modeDef.allowedWeapons.length];
      const rig = buildOperatorMesh(skin, 'carbon', wId, this.shadowTex, !this.isSoftwareGl);
      rig.group.position.set(sp.x, 0, sp.z);
      rig.group.rotation.y = sp.yaw;
      this.scene.add(rig.group);

      this.bots.push({
        id: `bot_${i}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        archetype: arch,
        skin,
        rig,
        x: sp.x,
        y: 0,
        z: sp.z,
        yaw: sp.yaw,
        hp: 100,
        maxHp: 100,
        alive: true,
        koTimer: 0,
        weaponId: wId,
        shootCooldown: 0.9 + Math.random() * 1.4,
        strafeDir: i % 2 === 0 ? 1 : -1,
        strafeTimer: 1.5 + Math.random() * 2,
        hitFlashTimer: 0,
        walkPhase: 0,
        telegraphTimer: 0,
      });
    });

    this.zone = createInitialZone(mapDef.arenaRadius);
    this.phase = 'playing';
    this.playerRig.group.visible = true;
    this.pushHud(true);
  }

  public getSpawnPosition() {
    return { x: this.px, y: this.py, z: this.pz };
  }

  private clearDynamicEntities() {
    this.bots.forEach((b) => this.scene.remove(b.rig.group));
    this.bots = [];
    this.glooWalls.forEach((g) => this.scene.remove(g.mesh));
    this.glooWalls = [];
    this.grenades.forEach((g) => this.scene.remove(g.mesh));
    this.grenades = [];
    this.tracers.forEach((t) => this.scene.remove(t.mesh));
    this.tracers = [];
    this.shockwaves.forEach((s) => this.scene.remove(s.mesh));
    this.shockwaves = [];
    this.slashArcs.forEach((arc) => {
      this.scene.remove(arc.group);
      arc.outerMat.dispose();
      arc.innerMat.dispose();
    });
    this.slashArcs = [];
  }

  private bindEvents() {
    const onResize = () => {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    this.resizeObs = new ResizeObserver(onResize);
    this.resizeObs.observe(this.container);

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.phase === 'playing') e.preventDefault();
      }
      this.keys.add(e.code);
      if (this.phase !== 'playing') return;

      if (e.code === 'Space') this.jumpBuffer = 0.14;
      if (e.code === 'Digit1') {
        this.activeSlot = 0;
        this.refreshPlayerRig();
        this.pushHud(true);
      }
      if (e.code === 'Digit2') {
        this.activeSlot = 1;
        this.refreshPlayerRig();
        this.pushHud(true);
      }
      if (e.code === 'Digit3') {
        this.activeSlot = 2;
        this.scoped = false;
        this.refreshPlayerRig();
        this.pushHud(true);
      }
      if (e.code === 'KeyV') {
        this.performSwordSlash();
      }
      if (e.code === 'KeyR') this.startReload();
      if (e.code === 'KeyG') this.deployGlooWall();
      if (e.code === 'KeyQ') this.throwGrenade();
      if (e.code === 'KeyH' || e.code === 'KeyF') this.useMedkit();
      if (e.code === 'KeyE') this.tryPickupNearbyLoot();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.pvy > 4) {
        this.pvy *= 0.48; // variable jump cut
      }
    };

    const canvas = this.renderer.domElement;
    const onMouseDown = (e: MouseEvent) => {
      if (this.phase !== 'playing') return;
      soundEngine.unlock();
      if (e.button === 0) {
        this.mouseDown = true;
        this.isDraggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        if (!this.pointerLocked && canvas.requestPointerLock) {
          try {
            canvas.requestPointerLock();
          } catch {
            // PointerLock blocked in sandboxed iframe — drag look stays active
          }
        }
      } else if (e.button === 2) {
        this.rightMouseDown = true;
        this.scoped = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        this.mouseDown = false;
        this.isDraggingLook = false;
      } else if (e.button === 2) {
        this.rightMouseDown = false;
        this.scoped = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      this.pointerParallaxX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      this.pointerParallaxY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;

      if (this.phase !== 'playing') return;
      if (this.pointerLocked) {
        this.yaw -= e.movementX * 0.0028;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -0.45, 0.52);
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.yaw -= dx * 0.005;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -0.45, 0.52);
      }
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    };

    const onBlur = () => {
      this.keys.clear();
      this.mouseDown = false;
      this.rightMouseDown = false;
      this.isDraggingLook = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (this.phase === 'playing') e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onBlur);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('contextmenu', onContextMenu);

    this.unbindEvents = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onBlur);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      this.resizeObs?.disconnect();
    };
  }

  private unbindEvents: () => void = () => {};

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 75);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameTs) / 1000);
    this.lastFrameTs = now;
    const dt = Math.min(rawDt, 0.05);

    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private update(dt: number, nowMs: number) {
    this.stormMat.uniforms.uTime.value += dt;

    if (this.arena?.radarDish) {
      this.arena.radarDish.rotation.y += dt * 0.45;
    }

    if (this.ambientPoints) {
      const posAttr = this.ambientPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const isFire = this.modeId === 'firestorm_rush';
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dt * (isFire ? 2.6 : 0.35);
        if (y > 24) y = 1;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // Always animate visual particles & tracers smoothly
    this.updateParticles(dt);
    this.updateTracersAndShockwaves(dt);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleLight.intensity = this.muzzleTimer > 0 ? 5.5 : 0;
    }

    if (this.phase === 'title' || this.phase === 'matchmaking') {
      this.updateShowcaseCamera(dt);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    // Hitstop pauses sim physics briefly while keeping shake & flashes crisp
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    this.survivalSec += dt;
    if (this.killBannerTimer > 0) {
      this.killBannerTimer -= dt;
      if (this.killBannerTimer <= 0) this.killBanner = null;
    }

    const modeDef = getModeById(this.modeId);
    if (modeDef.glooRegenPerSec > 0 && this.glooCount < 8) {
      this.glooRegenAccum += dt * modeDef.glooRegenPerSec;
      if (this.glooRegenAccum >= 1) {
        this.glooRegenAccum -= 1;
        this.glooCount += 1;
      }
    }

    // EP gradually restores HP when below max
    if (this.ep > 0 && this.hp < this.maxHp) {
      const heal = Math.min(dt * 2.2, this.maxHp - this.hp, this.ep);
      this.hp += heal;
      this.ep -= heal;
    }

    this.updatePlayer(dt, modeDef);
    this.updateZone(dt, modeDef.stormSpeedMult);
    this.updateBots(dt, modeDef);
    this.updatePeers(dt);
    this.updateGrenades(dt, modeDef.damageMult);
    this.updateGlooPop(dt);
    this.updateLootAndBarrels(dt, nowMs);
    this.updateCamera(dt);

    // Send live state delta to server ~12Hz
    if (nowMs - this.lastMoveSend > 85) {
      this.lastMoveSend = nowMs;
      this.cb.onSendMove?.({
        x: this.px,
        y: this.py,
        z: this.pz,
        yaw: this.yaw,
        hp: Math.round(this.hp),
        alive: this.hp > 0,
        sprinting: this.isSprinting(),
        weaponId: this.weaponSlots[this.activeSlot].id,
      });
    }

    // Push throttled HUD snapshot (~10Hz)
    if (nowMs - this.lastHudPush > 95) {
      this.pushHud(false, nowMs);
    }

    // Push minimap data (~8Hz)
    if (nowMs - this.lastMinimapPush > 120) {
      this.lastMinimapPush = nowMs;
      const mapDef = getMapById(this.mapId);
      const actors: MinimapActor[] = [{ x: this.px, z: this.pz, yaw: this.yaw, isPlayer: true }];
      this.bots.forEach((b) => {
        if (b.alive) actors.push({ x: b.x, z: b.z, yaw: b.yaw, isEnemy: true });
      });
      this.peers.forEach((p) => {
        if (p.alive) actors.push({ x: p.x, z: p.z, yaw: p.yaw, isHuman: true });
      });
      this.cb.onMinimap(actors, this.zone, mapDef.arenaRadius);
    }

    // Check victory/defeat
    const aliveBots = this.bots.filter((b) => b.alive).length;
    const alivePeers = Array.from(this.peers.values()).filter((p) => p.alive).length;
    if (this.hp <= 0) {
      this.finishMatch(false, aliveBots + alivePeers + 1);
    } else if (aliveBots === 0 && alivePeers === 0 && this.survivalSec > 2) {
      this.finishMatch(true, 1);
    }
  }

  private isSprinting(): boolean {
    return (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.scoped;
  }

  private updateShowcaseCamera(dt: number) {
    // Keep plasma storm subtle in lobby so the bright sunlit arena & watchtower shine
    this.stormMat.uniforms.uOpacity.value = THREE.MathUtils.damp(
      this.stormMat.uniforms.uOpacity.value,
      0.16,
      4,
      dt,
    );
    this.titleSpin += dt * 0.34;
    // Operator's visor/chest emblem faces -Z, so Math.PI turns them heroically toward the camera!
    const targetRot = Math.PI - 0.36 + Math.sin(this.titleSpin) * 0.28 + this.pointerParallaxX * 0.22;
    this.playerRig.group.position.set(1.75, 0, 22.8);
    this.playerRig.group.rotation.y = targetRot;
    // Gentle breathing idle pose
    this.playerRig.head.position.y = 1.72 + Math.sin(this.titleSpin * 3.5) * 0.018;
    this.playerRig.leftLeg.rotation.x = 0;
    this.playerRig.rightLeg.rotation.x = 0;
    if (this.playerRig.cape) {
      this.playerRig.cape.rotation.x = 0.18 + Math.sin(this.titleSpin * 2.4) * 0.07;
    }
    if (this.playerRig.auraRing) {
      this.playerRig.auraRing.rotation.z += dt * 0.9;
      const pulse = 1 + Math.sin(this.titleSpin * 4.5) * 0.06;
      this.playerRig.auraRing.scale.set(pulse, pulse, 1);
    }

    const camX = -0.2 + this.pointerParallaxX * 0.55;
    const camY = 2.05 + this.pointerParallaxY * 0.18;
    const camZ = 27.8;
    this.camera.position.lerp(_v1.set(camX, camY, camZ), Math.min(1, dt * 5));
    this.camera.lookAt(0.75, 1.35, 21.2);
  }

  private updatePlayer(dt: number, modeDef: ReturnType<typeof getModeById>) {
    // Allow arrow keys to turn camera if no mouse used
    if (this.keys.has('ArrowLeft')) this.yaw += dt * 2.0;
    if (this.keys.has('ArrowRight')) this.yaw -= dt * 2.0;

    let forwardInput = this.mobileMoveY;
    let rightInput = this.mobileMoveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
    if (this.keys.has('KeyD')) rightInput += 1;
    if (this.keys.has('KeyA')) rightInput -= 1;

    const len = Math.hypot(forwardInput, rightInput);
    if (len > 1) {
      forwardInput /= len;
      rightInput /= len;
    }

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const moveSpeed = this.scoped ? 4.8 : this.isSprinting() ? 10.6 : 7.6;

    const wishX = (-sinY * forwardInput + cosY * rightInput) * moveSpeed;
    const wishZ = (-cosY * forwardInput - sinY * rightInput) * moveSpeed;

    const accel = 1 - Math.exp(-13 * dt);
    this.pvx += (wishX - this.pvx) * accel;
    this.pvz += (wishZ - this.pvz) * accel;

    // Coyote time & jump buffer
    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBuffer > 0) {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      if (this.coyoteTimer > 0) {
        this.pvy = 9.4 * modeDef.jumpBoostMult;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBuffer = 0;
      }
    }

    // Gravity
    this.pvy -= 24.5 * modeDef.gravityMult * dt;
    this.py += this.pvy * dt;
    if (this.py <= 0) {
      this.py = 0;
      this.pvy = 0;
      this.grounded = true;
    }

    // Integrate + resolve collisions
    let nx = this.px + this.pvx * dt;
    let nz = this.pz + this.pvz * dt;
    const allColliders = this.getAllColliders();
    for (const c of allColliders) {
      const res = resolveCircleRectCollision({ x: nx, z: nz }, 0.56, c, this.py);
      nx = res.x;
      nz = res.z;
    }
    const clamped = resolveArenaBounds({ x: nx, z: nz }, getMapById(this.mapId).arenaRadius - 1.5);
    this.px = clamped.x;
    this.pz = clamped.z;

    // Animate operator rig based on distance traveled
    const speed = Math.hypot(this.pvx, this.pvz);
    if (speed > 0.3 && this.grounded) {
      this.walkPhase += speed * dt * 1.45;
    } else {
      this.walkPhase = THREE.MathUtils.damp(this.walkPhase, 0, 8, dt);
    }
    this.playerRig.leftLeg.rotation.x = Math.sin(this.walkPhase) * Math.min(0.65, speed * 0.08);
    this.playerRig.rightLeg.rotation.x = -Math.sin(this.walkPhase) * Math.min(0.65, speed * 0.08);
    if (this.playerRig.cape) {
      this.playerRig.cape.rotation.x = 0.14 + Math.min(0.55, speed * 0.05);
    }
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 14, dt);
    if (this.slashAnimTimer > 0) {
      this.slashAnimTimer = Math.max(0, this.slashAnimTimer - dt);
      const t = 1 - this.slashAnimTimer / 0.34;
      this.playerRig.rightArm.rotation.x = -0.75 + Math.sin(t * Math.PI) * 1.65;
      this.playerRig.rightArm.rotation.y = this.slashSwingToggle * (1.25 - t * 2.5);
    } else if (this.weaponSlots[this.activeSlot]?.id === 'katana_blade') {
      this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, -0.35, 10, dt);
      this.playerRig.rightArm.rotation.y = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.y, -0.45, 10, dt);
    } else {
      this.playerRig.rightArm.rotation.x = this.recoilKick * 0.25;
      this.playerRig.rightArm.rotation.y = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.y, 0, 12, dt);
    }
    if (this.playerRig.auraRing) {
      this.playerRig.auraRing.rotation.z += dt * 0.85;
    }
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.yaw;

    // Reloading & firing
    const slot = this.weaponSlots[this.activeSlot];
    if (slot.reloading) {
      slot.reloadTimer -= dt * 1000;
      if (slot.reloadTimer <= 0) {
        slot.reloading = false;
        slot.ammo = WEAPON_CATALOG[slot.id].magSize;
      }
    }

    if (this.fireCooldown > 0) this.fireCooldown -= dt * 1000;
    if ((this.mouseDown || this.mobileFire) && this.fireCooldown <= 0 && !slot.reloading) {
      this.firePlayerWeapon();
    }

    // Auto-pickup ammo/medkit/armor when walking right over loot crates
    if (this.arena) {
      for (const node of this.arena.lootNodes) {
        if (!node.active) continue;
        if (Math.hypot(node.x - this.px, node.z - this.pz) < 1.85) {
          this.consumeLoot(node);
        }
      }
    }
  }

  private getAllColliders(): RectCollider[] {
    const base = this.arena ? this.arena.colliders : [];
    if (this.glooWalls.length === 0) return base;
    return base.concat(this.glooWalls.map((g) => g.collider));
  }

  private firePlayerWeapon() {
    const slot = this.weaponSlots[this.activeSlot];
    const w = WEAPON_CATALOG[slot.id];
    if (w.isMelee) {
      this.performSwordSlash();
      return;
    }
    const modeDef = getModeById(this.modeId);
    if (slot.ammo <= 0) {
      this.startReload();
      return;
    }

    slot.ammo -= 1;
    this.fireCooldown = w.fireIntervalMs;
    this.recoilKick = 1.0;
    this.trauma = Math.min(1, this.trauma + (w.id === 'awm_zenith' ? 0.34 : w.id === 'm1887_nova' ? 0.3 : 0.12));

    soundEngine.playGunshot(w.id, 0.22);

    // Muzzle origin in world space
    this.playerRig.muzzlePoint.getWorldPosition(_v1);
    const ox = _v1.x;
    const oy = _v1.y;
    const oz = _v1.z;

    this.muzzleLight.position.set(ox, oy, oz);
    this.muzzleTimer = 0.055;
    this.spawnBurst(ox, oy, oz, 0xffd166, 5, 6.5);

    const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')).normalize();
    const camOrigin = this.camera.position.clone();

    let bestHitTargetDist = w.range;
    let totalDmgSent = 0;
    let anyHeadshot = false;
    let hitPointForNet = camOrigin.clone().addScaledVector(forward, w.range);

    for (let p = 0; p < w.pellets; p++) {
      const spreadFactor = this.scoped ? w.spread * 0.18 : w.spread;
      const dir = forward.clone();
      dir.x += (Math.random() - 0.5) * spreadFactor;
      dir.y += (Math.random() - 0.5) * spreadFactor;
      dir.z += (Math.random() - 0.5) * spreadFactor;
      dir.normalize();

      // Check obstacle occlusion first
      let minObsDist = w.range;
      let hitGloo: GlooInstance | null = null;
      const allCols = this.getAllColliders();
      for (const c of allCols) {
        const d = rayHitsAABB(camOrigin.x, camOrigin.y, camOrigin.z, dir.x, dir.y, dir.z, minObsDist, c);
        if (d !== null && d < minObsDist) {
          minObsDist = d;
          hitGloo = this.glooWalls.find((g) => g.collider.id === c.id) ?? null;
        }
      }

      // Check explosive barrels
      let hitBarrel = false;
      if (this.arena) {
        for (const barrel of this.arena.barrels) {
          if (!barrel.active) continue;
          const bRect: RectCollider = { id: barrel.id, x: barrel.x, z: barrel.z, w: 1.1, d: 1.1, h: 1.4 };
          const d = rayHitsAABB(camOrigin.x, camOrigin.y, camOrigin.z, dir.x, dir.y, dir.z, minObsDist, bRect);
          if (d !== null && d < minObsDist) {
            minObsDist = d;
            hitBarrel = true;
            barrel.hp -= w.damage;
            this.spawnBurst(barrel.x, 1.0, barrel.z, 0xf97316, 8, 7);
            if (barrel.hp <= 0) {
              this.detonateBarrel(barrel);
            }
          }
        }
      }

      // Check bots
      let hitBot: BotActor | null = null;
      let hitHead = false;
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        const bodyRect: RectCollider = { id: bot.id, x: bot.x, z: bot.z, w: 1.15, d: 1.15, h: 1.62, y: bot.y };
        const headRect: RectCollider = { id: `${bot.id}_h`, x: bot.x, z: bot.z, w: 0.72, d: 0.72, h: 0.62, y: bot.y + 1.56 };
        const dHead = rayHitsAABB(camOrigin.x, camOrigin.y, camOrigin.z, dir.x, dir.y, dir.z, minObsDist, headRect);
        const dBody = rayHitsAABB(camOrigin.x, camOrigin.y, camOrigin.z, dir.x, dir.y, dir.z, minObsDist, bodyRect);
        if (dHead !== null && dHead < minObsDist) {
          minObsDist = dHead;
          hitBot = bot;
          hitHead = true;
        } else if (dBody !== null && dBody < minObsDist) {
          minObsDist = dBody;
          hitBot = bot;
          hitHead = false;
        }
      }

      const endPoint = _v2.copy(camOrigin).addScaledVector(dir, minObsDist);
      hitPointForNet.copy(endPoint);
      this.spawnTracer(ox, oy, oz, endPoint.x, endPoint.y, endPoint.z, w.tracerColor);

      if (w.explosiveRadius) {
        this.triggerExplosion(endPoint.x, Math.max(0.2, endPoint.y), endPoint.z, w.explosiveRadius, w.damage * modeDef.damageMult, 'player');
      } else if (hitBot) {
        const dmg = calculateWeaponDamage(w.id, minObsDist, hitHead, modeDef.damageMult, modeDef.headshotInstantKill);
        totalDmgSent += dmg;
        if (hitHead) anyHeadshot = true;
        bestHitTargetDist = minObsDist;
        this.damageBot(hitBot, dmg, hitHead, w.name, 'player');
        this.spawnBurst(endPoint.x, endPoint.y, endPoint.z, hitHead ? 0xfbbf24 : 0xef4444, hitHead ? 14 : 8, 8);
      } else if (hitGloo) {
        hitGloo.hp -= w.damage;
        this.spawnBurst(endPoint.x, endPoint.y, endPoint.z, 0x38bdf8, 8, 6);
        if (hitGloo.hp <= 0) this.destroyGloo(hitGloo);
      } else if (!hitBarrel && minObsDist < w.range) {
        this.spawnBurst(endPoint.x, endPoint.y, endPoint.z, 0xe2e8f0, 5, 5);
      }
    }

    this.cb.onSendShot?.({
      weaponId: w.id,
      ox,
      oy,
      oz,
      tx: hitPointForNet.x,
      ty: hitPointForNet.y,
      tz: hitPointForNet.z,
      dist: totalDmgSent > 0 ? bestHitTargetDist : undefined,
      dmg: totalDmgSent > 0 ? totalDmgSent : undefined,
      headshot: anyHeadshot,
    });

    if (slot.ammo === 0) {
      this.startReload();
    }
    this.pushHud(true);
  }

  private performSwordSlash() {
    if (this.fireCooldown > 0) return;
    const katana = WEAPON_CATALOG.katana_blade;
    const modeDef = getModeById(this.modeId);
    const swordDef = getSwordSkinById(this.playerSwordSkin);

    this.fireCooldown = katana.fireIntervalMs;
    this.slashAnimTimer = 0.34;
    this.slashSwingToggle *= -1;
    this.trauma = Math.min(1, this.trauma + 0.16);
    soundEngine.playSwordSlash();

    // Crisp forward lunge impulse along look direction
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    this.pvx += fx * 6.5;
    this.pvz += fz * 6.5;

    const arcY = this.py + 1.25;
    this.spawnSlashArc(this.px, arcY, this.pz, this.yaw, this.playerSwordSkin);
    this.spawnBurst(this.px + fx * 2.1, arcY, this.pz + fz * 2.1, swordDef.slashHex, 14, 7.5);
    this.cb.onSendSlash?.(this.px, arcY, this.pz, this.yaw, this.playerSwordSkin);

    let hitAny = false;
    // Check bots inside wide front crescent arc (5.8m)
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const dx = bot.x - this.px;
      const dz = bot.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist <= katana.range) {
        const dot = (dx * fx + dz * fz) / Math.max(0.01, dist);
        if (dot > 0.15 || dist < 1.9) {
          hitAny = true;
          const isHead = this.pitch > 0.14;
          const dmg = Math.round(katana.damage * modeDef.damageMult * (isHead ? katana.headshotMult : 1));
          this.damageBot(bot, dmg, isHead, swordDef.name, 'player');
          this.spawnBurst(bot.x, bot.y + 1.25, bot.z, swordDef.slashHex, 18, 9);
          // Slight knockback
          bot.x += (dx / Math.max(0.01, dist)) * 1.1;
          bot.z += (dz / Math.max(0.01, dist)) * 1.1;
        }
      }
    }

    // Also slice nearby explosive barrels & gloo walls
    if (this.arena) {
      for (const barrel of this.arena.barrels) {
        if (!barrel.active) continue;
        const d = Math.hypot(barrel.x - this.px, barrel.z - this.pz);
        if (d <= katana.range) {
          barrel.hp -= katana.damage;
          this.spawnBurst(barrel.x, 1.0, barrel.z, 0xf97316, 10, 7);
          if (barrel.hp <= 0) this.detonateBarrel(barrel);
        }
      }
    }
    for (const g of [...this.glooWalls]) {
      const d = Math.hypot(g.collider.x - this.px, g.collider.z - this.pz);
      if (d <= katana.range) {
        g.hp -= katana.damage;
        this.spawnBurst(g.collider.x, 1.3, g.collider.z, 0x38bdf8, 10, 6);
        if (g.hp <= 0) this.destroyGloo(g);
      }
    }

    if (hitAny) {
      soundEngine.playSwordHit();
      this.hitstopTimer = 0.04;
      this.trauma = Math.min(1, this.trauma + 0.18);
    }
    this.pushHud(true);
  }

  private spawnSlashArc(x: number, y: number, z: number, yaw: number, swordSkinId: SwordSkinId) {
    const sw = getSwordSkinById(swordSkinId);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = yaw;

    const outerGeo = new THREE.TorusGeometry(2.85, 0.24, 7, 26, Math.PI * 1.05);
    const outerMat = new THREE.MeshBasicMaterial({
      color: sw.slashHex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.rotation.x = -Math.PI / 2 + 0.18;
    outerMesh.rotation.z = -Math.PI * 0.02;
    outerMesh.scale.set(1.18, 1.05, 0.72);
    group.add(outerMesh);

    const innerGeo = new THREE.TorusGeometry(2.72, 0.065, 6, 24, Math.PI * 0.98);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.rotation.x = -Math.PI / 2 + 0.18;
    innerMesh.rotation.z = Math.PI * 0.02;
    innerMesh.scale.set(1.16, 1.04, 0.62);
    group.add(innerMesh);

    // Secondary sweeping diagonal plasma/ember cross-slash crescent across the front arc
    const crossMesh = new THREE.Mesh(outerGeo, outerMat);
    crossMesh.rotation.x = -Math.PI / 2 - 0.34;
    crossMesh.rotation.z = 0.22;
    crossMesh.scale.set(1.02, 0.95, 0.56);
    group.add(crossMesh);

    this.scene.add(group);
    this.slashArcs.push({
      group,
      outerMat,
      innerMat,
      life: 0.55,
      maxLife: 0.55,
      startYaw: yaw,
      spinDir: this.slashSwingToggle,
    });
  }

  private damageBot(bot: BotActor, dmg: number, headshot: boolean, weaponName: string, attackerId: string) {
    if (!bot.alive) return;
    bot.hp = Math.max(0, bot.hp - dmg);
    bot.hitFlashTimer = 0.08;
    bot.rig.bodyMeshes.forEach((m) => {
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.emissive) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = 0.85;
      }
    });

    if (attackerId === 'player') {
      this.damageDealt += dmg;
      if (headshot) this.headshots += 1;
      const isKill = bot.hp <= 0;
      this.hitMarkerType = isKill ? 'kill' : headshot ? 'head' : 'body';
      this.hitMarkerSeq += 1;
      soundEngine.playHitMarker(headshot);

      // Project floating damage number to viewport
      _v3.set(bot.x, bot.y + (headshot ? 2.15 : 1.5), bot.z).project(this.camera);
      if (_v3.z >= -1 && _v3.z <= 1) {
        const sx = (_v3.x * 0.5 + 0.5) * (this.container.clientWidth || window.innerWidth);
        const sy = (-_v3.y * 0.5 + 0.5) * (this.container.clientHeight || window.innerHeight);
        this.cb.onDamagePopup({ id: this.popupSeq++, x: sx, y: sy, amount: dmg, headshot });
      }
    }

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.koTimer = 0.55;
      const killerName = attackerId === 'player' ? this.playerName : this.bots.find((b) => b.id === attackerId)?.name ?? 'Storm';
      this.pushKillFeed(killerName, bot.name, weaponName, headshot);
      this.spawnBurst(bot.x, bot.y + 1.1, bot.z, 0xf97316, 22, 10);
      if (attackerId === 'player') {
        this.kills += 1;
        this.ep = Math.min(this.maxEp, this.ep + 30);
        this.hitstopTimer = 0.045;
        this.trauma = Math.min(1, this.trauma + 0.35);
        this.killBanner = headshot ? `HEADSHOT ELIMINATION · ${bot.name}` : `ELIMINATED · ${bot.name}`;
        this.killBannerTimer = 2.0;
        soundEngine.playKillSting();
      }
      this.pushHud(true);
    }
  }

  private damagePlayer(amount: number, sourceName: string) {
    if (this.hp <= 0 || this.phase !== 'playing') return;
    const res = applyShieldAndHpDamage(this.hp, this.shield, amount);
    this.hp = res.hp;
    this.shield = res.shield;
    this.hurtSeq += 1;
    this.trauma = Math.min(1, this.trauma + 0.24);
    if (this.hp <= 0) {
      this.pushKillFeed(sourceName, this.playerName, 'Eliminated', false);
    }
  }

  private startReload() {
    const slot = this.weaponSlots[this.activeSlot];
    const w = WEAPON_CATALOG[slot.id];
    if (w.isMelee || slot.reloading || slot.ammo >= w.magSize) return;
    slot.reloading = true;
    slot.reloadTimer = w.reloadMs;
    soundEngine.playReload();
  }

  private useMedkit() {
    if (this.medkitCount <= 0 || this.hp >= this.maxHp) return;
    this.medkitCount -= 1;
    this.hp = Math.min(this.maxHp, this.hp + 55);
    this.shield = Math.min(this.maxShield, this.shield + 20);
    this.spawnBurst(this.px, this.py + 1.1, this.pz, 0x10b981, 14, 5);
    soundEngine.playPickup();
    this.pushHud(true);
  }

  private deployGlooWall() {
    if (this.glooCount <= 0) return;
    this.glooCount -= 1;
    this.glooDeployed += 1;
    const dist = 4.2;
    const gx = this.px - Math.sin(this.yaw) * dist;
    const gz = this.pz - Math.cos(this.yaw) * dist;
    this.createGlooInstance(`gloo_${Date.now()}_${Math.random()}`, gx, gz, this.yaw);
    this.spawnBurst(gx, 1.2, gz, 0x38bdf8, 18, 7);
    soundEngine.playGlooDeploy();
    this.cb.onSendGloo?.(gx, gz, this.yaw);
    this.pushHud(true);
  }

  private createGlooInstance(id: string, x: number, z: number, yaw: number) {
    const mesh = buildGlooWallMesh(this.hexTex);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = yaw;
    mesh.scale.set(1, 0.12, 1);
    this.scene.add(mesh);

    const rotBig = Math.abs(Math.sin(yaw)) > 0.55;
    this.glooWalls.push({
      id,
      mesh,
      collider: {
        id,
        x,
        z,
        w: rotBig ? 1.1 : 5.4,
        d: rotBig ? 5.4 : 1.1,
        h: 2.8,
        kind: 'gloo',
      },
      hp: 180,
      scalePop: 0.12,
    });
  }

  private destroyGloo(g: GlooInstance) {
    this.scene.remove(g.mesh);
    this.spawnBurst(g.collider.x, 1.4, g.collider.z, 0x7dd3fc, 22, 9);
    this.glooWalls = this.glooWalls.filter((item) => item.id !== g.id);
  }

  private throwGrenade() {
    if (this.grenadeCount <= 0) return;
    this.grenadeCount -= 1;
    const vx = -Math.sin(this.yaw) * 16;
    const vz = -Math.cos(this.yaw) * 16;
    const vy = 7.6 + this.pitch * 8;
    const gx = this.px - Math.sin(this.yaw) * 0.9;
    const gy = this.py + 1.5;
    const gz = this.pz - Math.cos(this.yaw) * 0.9;

    this.spawnRemoteGrenade(gx, gy, gz, vx, vy, vz, 'player');
    this.cb.onSendGrenade?.(gx, gy, gz, vx, vy, vz);
    this.pushHud(true);
  }

  private detonateBarrel(barrel: BuiltArena['barrels'][number]) {
    barrel.active = false;
    barrel.mesh.visible = false;
    barrel.respawnAt = performance.now() + 18000;
    this.triggerExplosion(barrel.x, 1.0, barrel.z, 8.2, 95, 'Fuel Barrel');
  }

  private triggerExplosion(x: number, y: number, z: number, radius: number, damage: number, ownerId: string) {
    soundEngine.playExplosion(0.32);
    this.trauma = Math.min(1, this.trauma + 0.45);
    this.spawnBurst(x, y, z, 0xff5a1f, 34, 14);
    this.spawnBurst(x, y + 0.5, z, 0xfde047, 16, 10);

    // Expanding shockwave ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.9, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff8c1a,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.25, z);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, life: 0.42, maxLife: 0.42, maxScale: radius * 1.15 });

    // Damage bots
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const dist = Math.hypot(bot.x - x, bot.z - z);
      if (dist <= radius) {
        const dmg = Math.round(damage * (1 - dist / (radius * 1.2)));
        this.damageBot(bot, Math.max(12, dmg), false, ownerId === 'player' ? 'Blast' : ownerId, ownerId);
      }
    }

    // Damage player if inside blast
    const pDist = Math.hypot(this.px - x, this.pz - z);
    if (pDist <= radius) {
      const dmg = Math.round(damage * 0.55 * (1 - pDist / (radius * 1.25)));
      if (dmg > 4) this.damagePlayer(dmg, 'Explosion');
    }
  }

  private tryPickupNearbyLoot() {
    if (!this.arena) return;
    for (const node of this.arena.lootNodes) {
      if (!node.active) continue;
      if (Math.hypot(node.x - this.px, node.z - this.pz) < 3.4) {
        this.consumeLoot(node);
        return;
      }
    }
  }

  private consumeLoot(node: LootNode) {
    node.active = false;
    node.respawnAt = performance.now() + 30000;
    const mesh = this.lootMeshes.get(node.id);
    if (mesh) mesh.visible = false;
    soundEngine.playPickup();

    if (node.kind === 'medkit') {
      this.medkitCount = Math.min(5, this.medkitCount + 1);
      this.ep = Math.min(this.maxEp, this.ep + 25);
    } else if (node.kind === 'armor') {
      this.shield = Math.min(this.maxShield, this.shield + 45);
    } else if (node.kind === 'gloo') {
      this.glooCount = Math.min(9, this.glooCount + 2);
    } else if (node.kind === 'grenade') {
      this.grenadeCount = Math.min(8, this.grenadeCount + 2);
    } else if (node.kind === 'weapon' && node.weaponId) {
      const targetSlot = this.activeSlot === 2 ? 0 : this.activeSlot;
      this.weaponSlots[targetSlot] = {
        id: node.weaponId,
        ammo: WEAPON_CATALOG[node.weaponId].magSize,
        reloading: false,
        reloadTimer: 0,
      };
      this.refreshPlayerRig();
    }
    this.spawnBurst(node.x, 0.8, node.z, 0xfde047, 10, 6);
    this.pushHud(true);
  }

  private updateZone(dt: number, speedMult: number) {
    this.zone = advanceZone(this.zone, dt, speedMult, 0.37);
    const s = Math.max(0.05, this.zone.radius / 88);
    this.stormMesh.scale.set(s, 1, s);
    this.stormMesh.position.set(this.zone.centerX, 14.8, this.zone.centerZ);

    if (isOutsideZone(this.px, this.pz, this.zone)) {
      this.damagePlayer(this.zone.damagePerSec * dt, 'Firestorm');
    }
  }

  private updateBots(dt: number, modeDef: ReturnType<typeof getModeById>) {
    const allCols = this.getAllColliders();
    for (const bot of this.bots) {
      if (!bot.alive) {
        if (bot.koTimer > 0) {
          bot.koTimer -= dt;
          bot.rig.group.rotation.x = THREE.MathUtils.lerp(bot.rig.group.rotation.x, Math.PI / 2, dt * 8);
          bot.rig.group.position.y = Math.max(-0.2, bot.rig.group.position.y - dt * 0.6);
          if (bot.koTimer <= 0) {
            bot.rig.group.visible = false;
          }
        }
        continue;
      }

      if (bot.hitFlashTimer > 0) {
        bot.hitFlashTimer -= dt;
        if (bot.hitFlashTimer <= 0) {
          bot.rig.bodyMeshes.forEach((m) => {
            const mat = m.material as THREE.MeshStandardMaterial;
            if (mat.emissive) mat.emissiveIntensity = 0;
          });
        }
      }

      // Storm damage
      if (isOutsideZone(bot.x, bot.z, this.zone)) {
        bot.hp -= this.zone.damagePerSec * dt * 1.1;
        if (bot.hp <= 0) {
          this.damageBot(bot, 1, false, 'Firestorm', 'storm');
          continue;
        }
      }

      // Target nearest visible combatant (player or another bot)
      let targetX = this.px;
      let targetZ = this.pz;
      let targetIsPlayer = true;
      let targetBot: BotActor | null = null;
      let bestDist = Math.hypot(this.px - bot.x, this.pz - bot.z);

      for (const other of this.bots) {
        if (!other.alive || other.id === bot.id) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < bestDist * 0.92) {
          bestDist = d;
          targetX = other.x;
          targetZ = other.z;
          targetIsPlayer = false;
          targetBot = other;
        }
      }

      // Pull back inward if outside zone
      const outZone = isOutsideZone(bot.x, bot.z, this.zone);
      const goalX = outZone ? this.zone.centerX : targetX;
      const goalZ = outZone ? this.zone.centerZ : targetZ;
      const dx = goalX - bot.x;
      const dz = goalZ - bot.z;
      const distGoal = Math.max(0.01, Math.hypot(dx, dz));
      const dirX = dx / distGoal;
      const dirZ = dz / distGoal;

      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeDir = -bot.strafeDir;
        bot.strafeTimer = 1.4 + Math.random() * 2.0;
      }

      let moveX = 0;
      let moveZ = 0;
      const botSpeed = bot.archetype === 'rusher' ? 5.6 : bot.archetype === 'flanker' ? 5.1 : 3.9;
      const desiredRange = bot.archetype === 'rusher' ? 12 : bot.archetype === 'flanker' ? 18 : 28;

      if (outZone || bestDist > desiredRange + 4) {
        moveX = dirX * botSpeed;
        moveZ = dirZ * botSpeed;
      } else if (bestDist < desiredRange - 6 && bot.archetype === 'marksman') {
        moveX = -dirX * botSpeed * 0.7;
        moveZ = -dirZ * botSpeed * 0.7;
      }
      // Tangential strafe for distinctive flanker/rusher movement
      const strafeScale = bot.archetype === 'flanker' ? 0.92 : 0.45;
      moveX += -dirZ * bot.strafeDir * botSpeed * strafeScale;
      moveZ += dirX * bot.strafeDir * botSpeed * strafeScale;

      let nx = bot.x + moveX * dt;
      let nz = bot.z + moveZ * dt;
      for (const c of allCols) {
        const res = resolveCircleRectCollision({ x: nx, z: nz }, 0.56, c, 0);
        nx = res.x;
        nz = res.z;
      }
      const clamped = resolveArenaBounds({ x: nx, z: nz }, getMapById(this.mapId).arenaRadius - 2);
      bot.x = clamped.x;
      bot.z = clamped.z;

      const aimYaw = Math.atan2(-(targetX - bot.x), -(targetZ - bot.z));
      bot.yaw = aimYaw;
      const spd = Math.hypot(moveX, moveZ);
      bot.walkPhase += spd * dt * 1.4;
      bot.rig.leftLeg.rotation.x = Math.sin(bot.walkPhase) * 0.5;
      bot.rig.rightLeg.rotation.x = -Math.sin(bot.walkPhase) * 0.5;
      bot.rig.group.position.set(bot.x, bot.y, bot.z);
      bot.rig.group.rotation.y = bot.yaw;

      // Shoot with telegraph windup & line-of-sight check
      bot.shootCooldown -= dt;
      if (bot.shootCooldown <= 0 && bestDist < 42 && !outZone) {
        // Quick obstacle check
        const losX = (targetX - bot.x) / Math.max(0.01, bestDist);
        const losZ = (targetZ - bot.z) / Math.max(0.01, bestDist);
        let blocked = false;
        for (const c of allCols) {
          if (rayHitsAABB(bot.x, 1.35, bot.z, losX, 0, losZ, bestDist, c) !== null) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          const w = WEAPON_CATALOG[bot.weaponId];
          this.spawnTracer(bot.x, 1.35, bot.z, targetX, 1.25, targetZ, w.tracerColor);
          const accuracy = targetIsPlayer ? 0.36 : 0.52;
          if (Math.random() < accuracy) {
            const rawDmg = targetIsPlayer
              ? Math.max(5, Math.round(w.damage * 0.32 * modeDef.damageMult))
              : Math.max(8, Math.round(w.damage * 0.65));
            if (targetIsPlayer) {
              this.damagePlayer(rawDmg, bot.name);
            } else if (targetBot) {
              this.damageBot(targetBot, rawDmg, false, w.name, bot.id);
            }
          }
          bot.shootCooldown = (bot.archetype === 'marksman' ? 1.8 : 0.95) + Math.random() * 0.7;
        } else {
          bot.shootCooldown = 0.45;
        }
      }
    }
  }

  private updatePeers(dt: number) {
    this.peers.forEach((peer) => {
      const k = 1 - Math.exp(-10 * dt);
      peer.x += (peer.targetX - peer.x) * k;
      peer.y += (peer.targetY - peer.y) * k;
      peer.z += (peer.targetZ - peer.z) * k;
      peer.yaw = peer.targetYaw;
      peer.rig.group.position.set(peer.x, peer.y, peer.z);
      peer.rig.group.rotation.y = peer.yaw;
    });
  }

  private updateGrenades(dt: number, damageMult: number) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vy -= 19.5 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      if (g.y < 0.24) {
        g.y = 0.24;
        g.vy = Math.abs(g.vy) * 0.42;
        g.vx *= 0.68;
        g.vz *= 0.68;
      }
      g.mesh.position.set(g.x, g.y, g.z);
      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
        this.triggerExplosion(g.x, Math.max(0.4, g.y), g.z, 8.5, 92 * damageMult, g.ownerId);
      }
    }
  }

  private updateGlooPop(dt: number) {
    for (const g of this.glooWalls) {
      if (g.scalePop < 1) {
        g.scalePop = Math.min(1, g.scalePop + dt * 5.8);
        g.mesh.scale.set(1, g.scalePop, 1);
      }
    }
  }

  private updateLootAndBarrels(dt: number, nowMs: number) {
    if (!this.arena) return;
    const spin = dt * 1.4;
    for (const node of this.arena.lootNodes) {
      const mesh = this.lootMeshes.get(node.id);
      if (!node.active && nowMs >= node.respawnAt) {
        node.active = true;
        if (mesh) mesh.visible = true;
      }
      if (node.active && mesh) {
        mesh.rotation.y += spin;
      }
    }
    const modeDef = getModeById(this.modeId);
    if (modeDef.explosiveBarrelsRespawn) {
      for (const barrel of this.arena.barrels) {
        if (!barrel.active && nowMs >= barrel.respawnAt) {
          barrel.active = true;
          barrel.hp = 30;
          barrel.mesh.visible = true;
        }
      }
    }
  }

  private updateCamera(dt: number) {
    const isMeleeActive = Boolean(WEAPON_CATALOG[this.weaponSlots[this.activeSlot]?.id]?.isMelee);
    const targetFov = this.scoped && !isMeleeActive ? (this.weaponSlots[this.activeSlot].id === 'awm_zenith' ? 28 : 42) : this.isSprinting() ? 70 : 62;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
    this.camera.updateProjectionMatrix();

    // Third-person shoulder offset
    const backDist = this.scoped ? 1.8 : 5.4;
    const sideOffset = this.scoped ? 0.55 : 0.92;
    const heightOffset = this.scoped ? 1.85 : 2.55;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const desiredX = this.px + sinY * backDist + cosY * sideOffset;
    const desiredY = this.py + heightOffset - Math.sin(this.pitch) * backDist * 0.45;
    const desiredZ = this.pz + cosY * backDist - sinY * sideOffset;

    // Pull camera forward if colliding with wall
    let finalX = desiredX;
    let finalY = Math.max(0.8, desiredY);
    let finalZ = desiredZ;
    const anchorX = this.px;
    const anchorY = this.py + 1.65;
    const anchorZ = this.pz;
    const toCamX = desiredX - anchorX;
    const toCamY = desiredY - anchorY;
    const toCamZ = desiredZ - anchorZ;
    const maxCamDist = Math.hypot(toCamX, toCamY, toCamZ);
    if (maxCamDist > 0.2) {
      let safeDist = maxCamDist;
      const ndx = toCamX / maxCamDist;
      const ndy = toCamY / maxCamDist;
      const ndz = toCamZ / maxCamDist;
      for (const c of this.getAllColliders()) {
        const hit = rayHitsAABB(anchorX, anchorY, anchorZ, ndx, ndy, ndz, safeDist, c);
        if (hit !== null && hit < safeDist) {
          safeDist = Math.max(0.9, hit - 0.35);
        }
      }
      finalX = anchorX + ndx * safeDist;
      finalY = Math.max(0.8, anchorY + ndy * safeDist);
      finalZ = anchorZ + ndz * safeDist;
    }

    const damp = 1 - Math.exp(-16 * dt);
    this.camera.position.x += (finalX - this.camera.position.x) * damp;
    this.camera.position.y += (finalY - this.camera.position.y) * damp;
    this.camera.position.z += (finalZ - this.camera.position.z) * damp;

    // Decaying trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 2.1);
    const shake = this.trauma * this.trauma * 0.26;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    const lookDist = 28;
    const lookX = this.px - sinY * lookDist + cosY * sideOffset * 0.4 + sx;
    const lookY = this.py + 1.55 + Math.sin(this.pitch) * lookDist * 0.6 + sy;
    const lookZ = this.pz - cosY * lookDist - sinY * sideOffset * 0.4;
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  private spawnTracer(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number, colorHex: number) {
    _v1.set(ox, oy, oz);
    _v2.set(tx, ty, tz);
    const dist = _v1.distanceTo(_v2);
    if (dist < 0.2) return;
    const geo = new THREE.CylinderGeometry(0.032, 0.032, dist, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(_v1).lerp(_v2, 0.5);
    _v3.copy(_v2).sub(_v1).normalize();
    _quat.setFromUnitVectors(_up, _v3);
    mesh.quaternion.copy(_quat);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.095, maxLife: 0.095 });
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = (Math.random() - 0.5) * speed;
      slot.vy = (Math.random() * 0.8 + 0.15) * speed * 0.7;
      slot.vz = (Math.random() - 0.5) * speed;
      slot.maxLife = 0.28 + Math.random() * 0.35;
      slot.life = slot.maxLife;
      slot.scale = 0.65 + Math.random() * 0.9;
      slot.color.setHex(colorHex);
      this.particleMesh.setColorAt(
        (this.particleCursor + PARTICLE_POOL_SIZE - 1) % PARTICLE_POOL_SIZE,
        slot.color,
      );
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateParticles(dt: number) {
    let dirty = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.08, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _scale.set(s, s, s);
      _v1.set(p.x, p.y, p.z);
      _mat.compose(_v1, _quat.identity(), _scale);
      this.particleMesh.setMatrixAt(i, _mat);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateTracersAndShockwaves(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const progress = 1 - s.life / s.maxLife;
        const scale = 1 + progress * s.maxScale;
        s.mesh.scale.set(scale, scale, scale);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
      }
    }

    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const arc = this.slashArcs[i];
      arc.life -= dt;
      if (arc.life <= 0) {
        this.scene.remove(arc.group);
        arc.group.children.forEach((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
          }
        });
        arc.outerMat.dispose();
        arc.innerMat.dispose();
        this.slashArcs.splice(i, 1);
      } else {
        const progress = 1 - arc.life / arc.maxLife;
        const scale = 0.72 + progress * 1.12;
        arc.group.scale.set(scale, 1, scale);
        arc.group.rotation.y = arc.startYaw + arc.spinDir * (progress * 1.4 - 0.7);
        arc.outerMat.opacity = (1 - progress) * 0.95;
        arc.innerMat.opacity = (1 - progress) * 0.98;
      }
    }
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, headshot: boolean) {
    const item: KillFeedItem = {
      id: `kf_${Date.now()}_${Math.random()}`,
      killer,
      victim,
      weapon,
      headshot,
      timestamp: Date.now(),
    };
    this.killFeed = [item, ...this.killFeed].slice(0, 4);
    this.cb.onKillFeed(this.killFeed);
  }

  private finishMatch(victory: boolean, placement: number) {
    this.phase = 'gameover';
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    if (victory) soundEngine.playVictoryFanfare();
    else soundEngine.playDefeatSting();

    const prevBest = Number(localStorage.getItem('emberfall_best_kills') || '0');
    const bestKills = Math.max(prevBest, this.kills);
    localStorage.setItem('emberfall_best_kills', String(bestKills));

    const aliveBots = this.bots.filter((b) => b.alive).length;
    const alivePeers = Array.from(this.peers.values()).filter((p) => p.alive).length;

    this.cb.onGameOver({
      victory,
      placement,
      totalCombatants: this.bots.length + 1 + alivePeers,
      kills: this.kills,
      damageDealt: this.damageDealt,
      headshots: this.headshots,
      survivalSec: Math.round(this.survivalSec),
      glooDeployed: this.glooDeployed,
      bestKills,
      trustScore: 100,
      mapName: getMapById(this.mapId).name,
      modeName: getModeById(this.modeId).name,
    });
    void aliveBots;
  }

  private pushHud(force: boolean, nowMs = performance.now()) {
    if (!force && nowMs - this.lastHudPush < 90) return;
    this.lastHudPush = nowMs;

    let pickupPrompt: string | null = null;
    if (this.arena) {
      for (const n of this.arena.lootNodes) {
        if (!n.active) continue;
        if (Math.hypot(n.x - this.px, n.z - this.pz) < 3.5) {
          pickupPrompt =
            n.kind === 'weapon' && n.weaponId
              ? `[E] ${WEAPON_CATALOG[n.weaponId].name}`
              : `[E] ${n.kind.toUpperCase()}`;
          break;
        }
      }
    }

    const aliveBots = this.bots.filter((b) => b.alive).length;
    const alivePeers = Array.from(this.peers.values()).filter((p) => p.alive).length;

    this.cb.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      ep: Math.round(this.ep),
      maxEp: this.maxEp,
      aliveCount: aliveBots + alivePeers + (this.hp > 0 ? 1 : 0),
      totalCount: this.bots.length + 1 + this.peers.size,
      kills: this.kills,
      damageDealt: this.damageDealt,
      activeSlot: this.activeSlot,
      weapons: this.weaponSlots.map((s) => {
        const w = WEAPON_CATALOG[s.id];
        return {
          id: s.id,
          ammo: s.ammo,
          magSize: w.magSize,
          reloading: s.reloading,
          reloadProgress: s.reloading ? 1 - s.reloadTimer / w.reloadMs : 1,
        };
      }),
      glooCount: this.glooCount,
      grenadeCount: this.grenadeCount,
      medkitCount: this.medkitCount,
      zonePhase: this.zone.phase,
      zoneTimerSec: Math.ceil(this.zone.timerSec),
      zoneShrinking: this.zone.shrinking,
      outsideZone: isOutsideZone(this.px, this.pz, this.zone),
      zoneRadius: Math.round(this.zone.radius),
      pingMs: this.pingMs,
      playerCountOnline: this.onlineCount,
      inMultiplayerRoom: this.inMultiplayerRoom,
      roomId: this.roomId,
      hitMarkerType: this.hitMarkerType,
      hitMarkerSeq: this.hitMarkerSeq,
      hurtSeq: this.hurtSeq,
      killBanner: this.killBanner,
      pickupPrompt,
      sprinting: this.isSprinting(),
      scoped: this.scoped,
      survivalSec: Math.round(this.survivalSec),
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
