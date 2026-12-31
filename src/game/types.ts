export type GamePhase = 'title' | 'matchmaking' | 'playing' | 'paused' | 'gameover';

export type MapId = 'suncoast' | 'redrock' | 'ironwood';

export type ModeId = 'classic_br' | 'firestorm_rush' | 'sniper_zero' | 'explosive_mayhem';

export type WeaponId =
  | 'm4_apex'
  | 'ak47_inferno'
  | 'scar_titan'
  | 'groza_storm'
  | 'mp40_fury'
  | 'mp5_ghost'
  | 'm1887_nova'
  | 'm1014_blaze'
  | 'awm_zenith'
  | 'gl_titan'
  | 'katana_blade';

export type WeaponFinishId =
  | 'carbon'
  | 'solar_gold'
  | 'frost_edge'
  | 'crimson_core'
  | 'emerald_venom'
  | 'royal_violet';

export type SwordSkinId = 'crimson_katana' | 'solar_edge' | 'frost_cleaver' | 'plasma_blade';

export type SkinId =
  | 'vanguard_obsidian'
  | 'solar_phoenix'
  | 'arctic_phantom'
  | 'crimson_ronin'
  | 'jungle_viper'
  | 'cobalt_valkyrie'
  | 'cobra_striker'
  | 'neon_samurai'
  | 'golden_emperor'
  | 'shadow_reaper';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export type BotArchetype = 'rusher' | 'marksman' | 'flanker';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: 'AR' | 'SMG' | 'SG' | 'SR' | 'GL' | 'MELEE';
  role: string;
  damage: number;
  headshotMult: number;
  fireIntervalMs: number;
  magSize: number;
  reloadMs: number;
  range: number;
  spread: number;
  pellets: number;
  tracerColor: number;
  explosiveRadius?: number;
  isMelee?: boolean;
  rarity: Rarity;
  free: boolean;
}

export interface SwordSkinDef {
  id: SwordSkinId;
  name: string;
  tier: string;
  description: string;
  bladeHex: string;
  edgeHex: string;
  slashHex: number;
  hiltHex: string;
  free: boolean;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  tier: string;
  description: string;
  primary: string;
  secondary: string;
  accent: string;
  visor: string;
  metalness: number;
  roughness: number;
  crestStyle: 'none' | 'fin' | 'horns' | 'halo' | 'hood' | 'wings';
  capeColor?: string;
  auraColor?: number;
  free: boolean;
}

export interface WeaponFinishDef {
  id: WeaponFinishId;
  name: string;
  bodyHex: string;
  accentHex: string;
  metalness: number;
  roughness: number;
  free: boolean;
}

export interface MapDef {
  id: MapId;
  name: string;
  biome: string;
  summary: string;
  image: string;
  skyTop: number;
  skyBottom: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  groundColor: string;
  groundAccent: string;
  waterColor?: number;
  stormColor: number;
  arenaRadius: number;
  ambientParticleColor: number;
}

export interface ModeDef {
  id: ModeId;
  name: string;
  tag: string;
  isEvent: boolean;
  summary: string;
  image?: string;
  stormSpeedMult: number;
  glooRegenPerSec: number;
  startingGloo: number;
  startingGrenades: number;
  startingWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  allowedWeapons: WeaponId[];
  gravityMult: number;
  jumpBoostMult: number;
  damageMult: number;
  matchDurationSec: number;
  headshotInstantKill?: boolean;
  explosiveBarrelsRespawn?: boolean;
}

export interface RectCollider {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  y?: number;
  destructible?: boolean;
  hp?: number;
  maxHp?: number;
  kind?: 'building' | 'wall' | 'container' | 'rock' | 'gloo' | 'crate' | 'tower';
}

export interface ZoneState {
  phase: number;
  centerX: number;
  centerZ: number;
  radius: number;
  targetCenterX: number;
  targetCenterZ: number;
  targetRadius: number;
  shrinking: boolean;
  timerSec: number;
  damagePerSec: number;
}

export interface AntiCheatEvent {
  id: string;
  timestamp: number;
  playerId: string;
  playerName: string;
  code:
    | 'SPEED_HACK'
    | 'TELEPORT_DETECTED'
    | 'RAPID_FIRE'
    | 'INVALID_WEAPON'
    | 'RANGE_EXCEEDED'
    | 'DAMAGE_TAMPER'
    | 'PACKET_REPLAY'
    | 'COOLDOWN_BYPASS'
    | 'RATE_LIMIT';
  severity: 'low' | 'medium' | 'high' | 'critical';
  action: 'FLAGGED' | 'RUBBERBANDED' | 'DROPPED' | 'TEMP_BLOCKED' | 'KICKED';
  detail: string;
  trustScore: number;
}

export interface SecuritySnapshot {
  status: 'CLEAN' | 'WARNED' | 'RESTRICTED' | 'KICKED';
  trustScore: number;
  packetsValidated: number;
  packetsRejected: number;
  violations: AntiCheatEvent[];
}

export interface KillFeedItem {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  timestamp: number;
}

export interface DamagePopup {
  id: number;
  x: number;
  y: number;
  amount: number;
  headshot: boolean;
}

export interface LootNode {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'weapon' | 'medkit' | 'armor' | 'gloo' | 'grenade';
  weaponId?: WeaponId;
  rarity: Rarity;
  active: boolean;
  respawnAt: number;
}

export interface MatchResult {
  victory: boolean;
  placement: number;
  totalCombatants: number;
  kills: number;
  damageDealt: number;
  headshots: number;
  survivalSec: number;
  glooDeployed: number;
  bestKills: number;
  trustScore: number;
  mapName: string;
  modeName: string;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  ep: number;
  maxEp: number;
  aliveCount: number;
  totalCount: number;
  kills: number;
  damageDealt: number;
  activeSlot: number;
  weapons: {
    id: WeaponId;
    ammo: number;
    magSize: number;
    reloading: boolean;
    reloadProgress: number;
  }[];
  glooCount: number;
  grenadeCount: number;
  medkitCount: number;
  zonePhase: number;
  zoneTimerSec: number;
  zoneShrinking: boolean;
  outsideZone: boolean;
  zoneRadius: number;
  pingMs: number;
  playerCountOnline: number;
  inMultiplayerRoom: boolean;
  roomId: string | null;
  hitMarkerType: 'none' | 'body' | 'head' | 'kill';
  hitMarkerSeq: number;
  hurtSeq: number;
  killBanner: string | null;
  pickupPrompt: string | null;
  sprinting: boolean;
  scoped: boolean;
  survivalSec: number;
}

export interface MinimapActor {
  x: number;
  z: number;
  yaw: number;
  isPlayer?: boolean;
  isHuman?: boolean;
  isEnemy?: boolean;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  skin: SkinId;
  finish: WeaponFinishId;
  swordSkin?: SwordSkinId;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  alive: boolean;
  isBot?: boolean;
}

export const MAP_CATALOG: MapDef[] = [
  {
    id: 'suncoast',
    name: 'Suncoast Island',
    biome: 'Tropical Coast',
    summary: 'Turquoise bays, terracotta villas, harbor containers, and a towering central radar beacon.',
    image: '/src/assets/images/map_suncoast_1798690986151.jpg',
    skyTop: 0x2568a8,
    skyBottom: 0xb7dcf2,
    fogColor: 0xaed4ec,
    fogDensity: 0.0056,
    sunColor: 0xfff1d2,
    sunIntensity: 2.35,
    hemiSky: 0x86c5f4,
    hemiGround: 0x6e5b42,
    hemiIntensity: 1.05,
    groundColor: '#8d9b58',
    groundAccent: '#d6be8a',
    waterColor: 0x1c7fa3,
    stormColor: 0xff6b1a,
    arenaRadius: 88,
    ambientParticleColor: 0xfff4d6,
  },
  {
    id: 'redrock',
    name: 'Redrock Canyon',
    biome: 'Desert Mesa',
    summary: 'Layered sandstone ridges, rusted steel hangars, elevated sniper lanes, and golden dust light.',
    image: '/src/assets/images/map_redrock_1798690985026.jpg',
    skyTop: 0x3b3556,
    skyBottom: 0xe69f66,
    fogColor: 0xd99562,
    fogDensity: 0.0062,
    sunColor: 0xffc682,
    sunIntensity: 2.5,
    hemiSky: 0xf4b67c,
    hemiGround: 0x5d3523,
    hemiIntensity: 0.95,
    groundColor: '#b96d44',
    groundAccent: '#8d482a',
    stormColor: 0xff4c1a,
    arenaRadius: 86,
    ambientParticleColor: 0xffb878,
  },
  {
    id: 'ironwood',
    name: 'Ironwood Base',
    biome: 'Alpine Outpost',
    summary: 'Misty evergreen pines, snow-dusted concrete barracks, steel bridge lanes, and a ridge radar dish.',
    image: '/src/assets/images/map_ironwood_1798690985802.jpg',
    skyTop: 0x3a4d61,
    skyBottom: 0xbac8d4,
    fogColor: 0xb4c2ce,
    fogDensity: 0.0068,
    sunColor: 0xe8f2ff,
    sunIntensity: 2.0,
    hemiSky: 0xbad0e6,
    hemiGround: 0x424a52,
    hemiIntensity: 1.15,
    groundColor: '#5c6a5c',
    groundAccent: '#ced8de',
    stormColor: 0x38bdf8,
    arenaRadius: 86,
    ambientParticleColor: 0xeaf4ff,
  },
];

export const MODE_CATALOG: ModeDef[] = [
  {
    id: 'classic_br',
    name: 'Classic Royale',
    tag: 'Standard',
    isEvent: false,
    summary: '16 combatants drop in. Loot rifles, swing your katana, deploy gloo walls, and claim Booyah!',
    stormSpeedMult: 1.0,
    glooRegenPerSec: 0,
    startingGloo: 4,
    startingGrenades: 2,
    startingWeapon: 'm4_apex',
    secondaryWeapon: 'mp40_fury',
    allowedWeapons: [
      'm4_apex',
      'ak47_inferno',
      'scar_titan',
      'groza_storm',
      'mp40_fury',
      'mp5_ghost',
      'm1887_nova',
      'm1014_blaze',
      'awm_zenith',
    ],
    gravityMult: 1.0,
    jumpBoostMult: 1.0,
    damageMult: 1.0,
    matchDurationSec: 240,
  },
  {
    id: 'firestorm_rush',
    name: 'Firestorm Rush',
    tag: 'Limited Event',
    isEvent: true,
    summary: 'Double-speed ember storm, rapid gloo wall regeneration, and blazing close-quarters combat.',
    image: '/src/assets/images/event_firestorm_1798690986970.jpg',
    stormSpeedMult: 1.85,
    glooRegenPerSec: 0.16,
    startingGloo: 5,
    startingGrenades: 3,
    startingWeapon: 'groza_storm',
    secondaryWeapon: 'm1887_nova',
    allowedWeapons: ['groza_storm', 'ak47_inferno', 'mp40_fury', 'm1887_nova', 'm1014_blaze', 'gl_titan'],
    gravityMult: 1.0,
    jumpBoostMult: 1.05,
    damageMult: 1.15,
    matchDurationSec: 150,
  },
  {
    id: 'sniper_zero',
    name: 'Sniper Zero',
    tag: 'Limited Event',
    isEvent: true,
    summary: 'Low-gravity leaps and lethal bolt-action rifles. Headshots eliminate instantly.',
    image: '/src/assets/images/event_sniper_1798690987568.jpg',
    stormSpeedMult: 1.35,
    glooRegenPerSec: 0.08,
    startingGloo: 4,
    startingGrenades: 1,
    startingWeapon: 'awm_zenith',
    secondaryWeapon: 'awm_zenith',
    allowedWeapons: ['awm_zenith'],
    gravityMult: 0.62,
    jumpBoostMult: 1.32,
    damageMult: 1.4,
    matchDurationSec: 180,
    headshotInstantKill: true,
  },
  {
    id: 'explosive_mayhem',
    name: 'Explosive Mayhem',
    tag: 'Weekend Event',
    isEvent: true,
    summary: 'Heavy launchers, extra frag grenades, and respawning fuel barrels across the arena.',
    stormSpeedMult: 1.45,
    glooRegenPerSec: 0.12,
    startingGloo: 4,
    startingGrenades: 6,
    startingWeapon: 'gl_titan',
    secondaryWeapon: 'm1014_blaze',
    allowedWeapons: ['gl_titan', 'm1014_blaze', 'm1887_nova', 'mp40_fury'],
    gravityMult: 0.92,
    jumpBoostMult: 1.08,
    damageMult: 1.25,
    matchDurationSec: 165,
    explosiveBarrelsRespawn: true,
  },
];

export const WEAPON_CATALOG: Record<WeaponId, WeaponDef> = {
  m4_apex: {
    id: 'm4_apex',
    name: 'M4A1 Apex',
    category: 'AR',
    role: 'Assault · Balanced',
    damage: 24,
    headshotMult: 2.0,
    fireIntervalMs: 120,
    magSize: 30,
    reloadMs: 1400,
    range: 92,
    spread: 0.014,
    pellets: 1,
    tracerColor: 0xffd166,
    rarity: 'rare',
    free: true,
  },
  ak47_inferno: {
    id: 'ak47_inferno',
    name: 'AK47 Inferno',
    category: 'AR',
    role: 'Assault · High Power',
    damage: 33,
    headshotMult: 2.1,
    fireIntervalMs: 165,
    magSize: 30,
    reloadMs: 1550,
    range: 88,
    spread: 0.022,
    pellets: 1,
    tracerColor: 0xff5a1f,
    rarity: 'legendary',
    free: true,
  },
  scar_titan: {
    id: 'scar_titan',
    name: 'SCAR Titan',
    category: 'AR',
    role: 'Assault · Laser Stable',
    damage: 26,
    headshotMult: 2.0,
    fireIntervalMs: 132,
    magSize: 32,
    reloadMs: 1380,
    range: 95,
    spread: 0.01,
    pellets: 1,
    tracerColor: 0x38bdf8,
    rarity: 'epic',
    free: true,
  },
  groza_storm: {
    id: 'groza_storm',
    name: 'Groza Storm',
    category: 'AR',
    role: 'Assault · Heavy Auto',
    damage: 30,
    headshotMult: 2.05,
    fireIntervalMs: 112,
    magSize: 32,
    reloadMs: 1450,
    range: 90,
    spread: 0.015,
    pellets: 1,
    tracerColor: 0xa855f7,
    rarity: 'legendary',
    free: true,
  },
  mp40_fury: {
    id: 'mp40_fury',
    name: 'MP40 Fury',
    category: 'SMG',
    role: 'SMG · Rapid Close',
    damage: 18,
    headshotMult: 1.85,
    fireIntervalMs: 74,
    magSize: 28,
    reloadMs: 1150,
    range: 52,
    spread: 0.03,
    pellets: 1,
    tracerColor: 0xff9f43,
    rarity: 'epic',
    free: true,
  },
  mp5_ghost: {
    id: 'mp5_ghost',
    name: 'MP5 Ghost',
    category: 'SMG',
    role: 'SMG · Tight Burst',
    damage: 20,
    headshotMult: 1.9,
    fireIntervalMs: 92,
    magSize: 34,
    reloadMs: 1180,
    range: 58,
    spread: 0.022,
    pellets: 1,
    tracerColor: 0x2dd4bf,
    rarity: 'rare',
    free: true,
  },
  m1887_nova: {
    id: 'm1887_nova',
    name: 'M1887 Nova',
    category: 'SG',
    role: 'Shotgun · Burst',
    damage: 15,
    headshotMult: 1.75,
    fireIntervalMs: 520,
    magSize: 6,
    reloadMs: 1550,
    range: 28,
    spread: 0.072,
    pellets: 6,
    tracerColor: 0xffe082,
    rarity: 'epic',
    free: true,
  },
  m1014_blaze: {
    id: 'm1014_blaze',
    name: 'M1014 Blaze',
    category: 'SG',
    role: 'Shotgun · Auto Spread',
    damage: 13,
    headshotMult: 1.65,
    fireIntervalMs: 360,
    magSize: 8,
    reloadMs: 1700,
    range: 25,
    spread: 0.085,
    pellets: 6,
    tracerColor: 0xf97316,
    rarity: 'epic',
    free: true,
  },
  awm_zenith: {
    id: 'awm_zenith',
    name: 'AWM Zenith',
    category: 'SR',
    role: 'Sniper · Long Precision',
    damage: 82,
    headshotMult: 2.6,
    fireIntervalMs: 880,
    magSize: 5,
    reloadMs: 1850,
    range: 145,
    spread: 0.002,
    pellets: 1,
    tracerColor: 0x38bdf8,
    rarity: 'legendary',
    free: true,
  },
  gl_titan: {
    id: 'gl_titan',
    name: 'Titan GL',
    category: 'GL',
    role: 'Launcher · Splash Blast',
    damage: 66,
    headshotMult: 1.15,
    fireIntervalMs: 740,
    magSize: 4,
    reloadMs: 2050,
    range: 76,
    spread: 0.015,
    pellets: 1,
    tracerColor: 0xff5a1f,
    explosiveRadius: 6.4,
    rarity: 'legendary',
    free: true,
  },
  katana_blade: {
    id: 'katana_blade',
    name: 'Katana Blade',
    category: 'MELEE',
    role: 'Sword · Dash Slash VFX',
    damage: 68,
    headshotMult: 1.5,
    fireIntervalMs: 380,
    magSize: 1,
    reloadMs: 250,
    range: 5.8,
    spread: 0,
    pellets: 1,
    tracerColor: 0xf43f5e,
    isMelee: true,
    rarity: 'legendary',
    free: true,
  },
};

export const GUN_LIST: WeaponDef[] = Object.values(WEAPON_CATALOG).filter((w) => !w.isMelee);

export const SWORD_SKIN_CATALOG: SwordSkinDef[] = [
  {
    id: 'crimson_katana',
    name: 'Crimson Katana',
    tier: 'Mythic · Free',
    description: 'Blazing scarlet edge with fiery crescent slash trails.',
    bladeHex: '#27272a',
    edgeHex: '#fb7185',
    slashHex: 0xf43f5e,
    hiltHex: '#b91c1c',
    free: true,
  },
  {
    id: 'solar_edge',
    name: 'Solar Edge',
    tier: 'Mythic · Free',
    description: 'Molten gold blade emitting radiant amber shock arcs.',
    bladeHex: '#451a03',
    edgeHex: '#fde047',
    slashHex: 0xfbbf24,
    hiltHex: '#f59e0b',
    free: true,
  },
  {
    id: 'frost_cleaver',
    name: 'Frost Cleaver',
    tier: 'Legendary · Free',
    description: 'Cryo-forged steel unleashing ice-blue arc sparks.',
    bladeHex: '#cbd5e1',
    edgeHex: '#38bdf8',
    slashHex: 0x38bdf8,
    hiltHex: '#0284c7',
    free: true,
  },
  {
    id: 'plasma_blade',
    name: 'Plasma Blade',
    tier: 'Evo · Free',
    description: 'Violet energy edge with high-voltage sweeping trails.',
    bladeHex: '#1e1b4b',
    edgeHex: '#c084fc',
    slashHex: 0xa855f7,
    hiltHex: '#7e22ce',
    free: true,
  },
];

export const SKIN_CATALOG: SkinDef[] = [
  {
    id: 'vanguard_obsidian',
    name: 'Vanguard Obsidian',
    tier: 'Core · Free',
    description: 'Stealth matte-carbon tactical armor with amber thermal optics.',
    primary: '#222831',
    secondary: '#393e46',
    accent: '#f59e0b',
    visor: '#fb923c',
    metalness: 0.52,
    roughness: 0.45,
    crestStyle: 'fin',
    auraColor: 0xf59e0b,
    free: true,
  },
  {
    id: 'solar_phoenix',
    name: 'Solar Phoenix',
    tier: 'Mythic · Free',
    description: 'Burnished gold carapace with crimson ember trim and sweeping mantle.',
    primary: '#991b1b',
    secondary: '#1e1b18',
    accent: '#fbbf24',
    visor: '#fef08a',
    metalness: 0.78,
    roughness: 0.28,
    crestStyle: 'wings',
    capeColor: '#b91c1c',
    auraColor: 0xfbbf24,
    free: true,
  },
  {
    id: 'arctic_phantom',
    name: 'Arctic Phantom',
    tier: 'Legendary · Free',
    description: 'Glacier-white recon shell built for zero-visibility snowfields.',
    primary: '#dbe7f0',
    secondary: '#334155',
    accent: '#38bdf8',
    visor: '#7dd3fc',
    metalness: 0.4,
    roughness: 0.36,
    crestStyle: 'hood',
    capeColor: '#94a3b8',
    auraColor: 0x38bdf8,
    free: true,
  },
  {
    id: 'crimson_ronin',
    name: 'Crimson Ronin',
    tier: 'Mythic · Free',
    description: 'Layered lacquered plates with twin crest horns and dark bronze trim.',
    primary: '#7f1d1d',
    secondary: '#292524',
    accent: '#e11d48',
    visor: '#fda4af',
    metalness: 0.65,
    roughness: 0.32,
    crestStyle: 'horns',
    capeColor: '#450a0a',
    auraColor: 0xf43f5e,
    free: true,
  },
  {
    id: 'jungle_viper',
    name: 'Jungle Viper',
    tier: 'Epic · Free',
    description: 'Olive ballistic rig tuned for coastal undergrowth and rapid ambush.',
    primary: '#3f6212',
    secondary: '#27272a',
    accent: '#84cc16',
    visor: '#bef264',
    metalness: 0.35,
    roughness: 0.62,
    crestStyle: 'fin',
    auraColor: 0x84cc16,
    free: true,
  },
  {
    id: 'cobalt_valkyrie',
    name: 'Cobalt Valkyrie',
    tier: 'Legendary · Free',
    description: 'Deep navy aero-plate with illuminated silver halo stabilizer.',
    primary: '#1e3a8a',
    secondary: '#111827',
    accent: '#60a5fa',
    visor: '#e0f2fe',
    metalness: 0.72,
    roughness: 0.25,
    crestStyle: 'halo',
    capeColor: '#1d4ed8',
    auraColor: 0x60a5fa,
    free: true,
  },
  {
    id: 'cobra_striker',
    name: 'Cobra Striker',
    tier: 'Evo · Free',
    description: 'Venom red exo-suit with dual horns and blazing aura ring.',
    primary: '#dc2626',
    secondary: '#18181b',
    accent: '#fb923c',
    visor: '#fef08a',
    metalness: 0.75,
    roughness: 0.24,
    crestStyle: 'horns',
    capeColor: '#991b1b',
    auraColor: 0xef4444,
    free: true,
  },
  {
    id: 'neon_samurai',
    name: 'Violet Samurai',
    tier: 'Evo · Free',
    description: 'Imperial amethyst blade armor crowned by twin plasma wings.',
    primary: '#4c1d95',
    secondary: '#111827',
    accent: '#c084fc',
    visor: '#e879f9',
    metalness: 0.8,
    roughness: 0.22,
    crestStyle: 'wings',
    capeColor: '#581c87',
    auraColor: 0xa855f7,
    free: true,
  },
  {
    id: 'golden_emperor',
    name: 'Golden Emperor',
    tier: 'Mythic · Free',
    description: 'All-gold championship plate with radiant sovereign halo.',
    primary: '#d97706',
    secondary: '#292524',
    accent: '#fef08a',
    visor: '#ffffff',
    metalness: 0.92,
    roughness: 0.18,
    crestStyle: 'halo',
    capeColor: '#b45309',
    auraColor: 0xfde047,
    free: true,
  },
  {
    id: 'shadow_reaper',
    name: 'Shadow Reaper',
    tier: 'Legendary · Free',
    description: 'Void-black hooded phantom with icy cyan death optics.',
    primary: '#0f172a',
    secondary: '#020617',
    accent: '#22d3ee',
    visor: '#67e8f9',
    metalness: 0.58,
    roughness: 0.34,
    crestStyle: 'hood',
    capeColor: '#020617',
    auraColor: 0x06b6d4,
    free: true,
  },
];

export const WEAPON_FINISH_CATALOG: WeaponFinishDef[] = [
  {
    id: 'carbon',
    name: 'Tactical Carbon',
    bodyHex: '#272c35',
    accentHex: '#64748b',
    metalness: 0.55,
    roughness: 0.45,
    free: true,
  },
  {
    id: 'solar_gold',
    name: 'Solar Gold',
    bodyHex: '#b45309',
    accentHex: '#fde047',
    metalness: 0.9,
    roughness: 0.2,
    free: true,
  },
  {
    id: 'frost_edge',
    name: 'Frost Edge',
    bodyHex: '#cbd5e1',
    accentHex: '#38bdf8',
    metalness: 0.78,
    roughness: 0.22,
    free: true,
  },
  {
    id: 'crimson_core',
    name: 'Crimson Core',
    bodyHex: '#450a0a',
    accentHex: '#f43f5e',
    metalness: 0.72,
    roughness: 0.28,
    free: true,
  },
  {
    id: 'emerald_venom',
    name: 'Emerald Venom',
    bodyHex: '#14532d',
    accentHex: '#4ade80',
    metalness: 0.68,
    roughness: 0.28,
    free: true,
  },
  {
    id: 'royal_violet',
    name: 'Royal Violet',
    bodyHex: '#3b0764',
    accentHex: '#c084fc',
    metalness: 0.84,
    roughness: 0.22,
    free: true,
  },
];

export const RARITY_COLOR: Record<Rarity, number> = {
  common: 0xe2e8f0,
  rare: 0x38bdf8,
  epic: 0xf59e0b,
  legendary: 0xef4444,
};

export function getMapById(id: MapId): MapDef {
  return MAP_CATALOG.find((m) => m.id === id) ?? MAP_CATALOG[0];
}

export function getModeById(id: ModeId): ModeDef {
  return MODE_CATALOG.find((m) => m.id === id) ?? MODE_CATALOG[0];
}

export function getSkinById(id: SkinId): SkinDef {
  return SKIN_CATALOG.find((s) => s.id === id) ?? SKIN_CATALOG[0];
}

export function getWeaponFinishById(id: WeaponFinishId): WeaponFinishDef {
  return WEAPON_FINISH_CATALOG.find((f) => f.id === id) ?? WEAPON_FINISH_CATALOG[0];
}

export function getSwordSkinById(id: SwordSkinId): SwordSkinDef {
  return SWORD_SKIN_CATALOG.find((s) => s.id === id) ?? SWORD_SKIN_CATALOG[0];
}
