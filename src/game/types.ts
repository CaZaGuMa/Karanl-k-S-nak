export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'levelClear'
  | 'victory'
  | 'gameover';

export type ActiveSlot = 'flashlight' | 'shotgun' | 'medkit';

export type PickupKind = 'key' | 'ammo' | 'battery' | 'medkit';

export type CreatureState =
  | 'patrol'
  | 'investigate'
  | 'chase'
  | 'windup'
  | 'attack'
  | 'dead';

export interface GridCoord {
  x: number;
  z: number;
}

export interface PickupSpawn {
  id: string;
  kind: PickupKind;
  gx: number;
  gz: number;
  collected: boolean;
}

export interface CreatureSpawn {
  id: string;
  gx: number;
  gz: number;
  patrol: GridCoord[];
}

export interface LevelConfig {
  level: number;
  name: string;
  subtitle: string;
  size: number;
  braidChance: number;
  keyCount: number;
  creatureCount: number;
  creatureHp: number;
  creatureSpeed: number;
  creatureChaseSpeed: number;
  hearingRadius: number;
  sightLightRadius: number;
  sightDarkRadius: number;
  ammoBoxes: number;
  batteries: number;
  extraMedkits: number;
  lampCount: number;
  fogDensity: number;
}

export const CELL_SIZE = 4.0;
export const WALL_HEIGHT = 3.6;
export const PLAYER_RADIUS = 0.55;
export const PLAYER_EYE_HEIGHT = 1.65;

export const MAX_HP = 6;
export const MAX_AMMO = 6;
export const MAX_MEDKITS = 3;
export const MEDKIT_HEAL = 3;

export const LEVEL_CONFIGS: LevelConfig[] = [
  {
    level: 1,
    name: 'Giriş Tünelleri',
    subtitle: 'Üst Katman · 2 Anahtar Gerekli',
    size: 11,
    braidChance: 0.42,
    keyCount: 2,
    creatureCount: 2,
    creatureHp: 2,
    creatureSpeed: 2.05,
    creatureChaseSpeed: 3.15,
    hearingRadius: 24,
    sightLightRadius: 14,
    sightDarkRadius: 5.5,
    ammoBoxes: 2,
    batteries: 2,
    extraMedkits: 1,
    lampCount: 8,
    fogDensity: 0.068,
  },
  {
    level: 2,
    name: 'Bakım Koridorları',
    subtitle: 'Orta Katman · 3 Anahtar Gerekli',
    size: 13,
    braidChance: 0.36,
    keyCount: 3,
    creatureCount: 4,
    creatureHp: 2,
    creatureSpeed: 2.35,
    creatureChaseSpeed: 3.5,
    hearingRadius: 29,
    sightLightRadius: 15.5,
    sightDarkRadius: 6.2,
    ammoBoxes: 3,
    batteries: 2,
    extraMedkits: 2,
    lampCount: 10,
    fogDensity: 0.075,
  },
  {
    level: 3,
    name: 'Reaktör Katı',
    subtitle: 'Alt Katman · 4 Anahtar Gerekli',
    size: 15,
    braidChance: 0.32,
    keyCount: 4,
    creatureCount: 6,
    creatureHp: 3,
    creatureSpeed: 2.55,
    creatureChaseSpeed: 3.85,
    hearingRadius: 34,
    sightLightRadius: 17,
    sightDarkRadius: 6.8,
    ammoBoxes: 4,
    batteries: 3,
    extraMedkits: 2,
    lampCount: 12,
    fogDensity: 0.082,
  },
];

export interface MinimapSnapshot {
  size: number;
  walls: number[][];
  explored: number[][];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  exitX: number;
  exitZ: number;
  exitUnlocked: boolean;
  exitDiscovered: boolean;
  keys: Array<{ x: number; z: number; discovered: boolean; collected: boolean }>;
  alertPulse: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  level: number;
  totalLevels: number;
  levelName: string;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  medkits: number;
  maxMedkits: number;
  flashlightOn: boolean;
  battery: number;
  stamina: number;
  activeSlot: ActiveSlot;
  keysCollected: number;
  keysTotal: number;
  exitUnlocked: boolean;
  creaturesAlive: number;
  creaturesTotal: number;
  killsTotal: number;
  elapsedSeconds: number;
  levelElapsedSeconds: number;
  pointerLocked: boolean;
  muted: boolean;
  showMinimap: boolean;
  damageFlash: number;
  healFlash: number;
  noiseWarning: number;
  hitMarker: number;
  toastText: string;
  toastKind: 'info' | 'key' | 'danger' | 'heal';
  toastId: number;
  bestLevel: number;
  bestVictoryTime: number | null;
  minimap: MinimapSnapshot;
}

export interface SaveRecord {
  bestLevel: number;
  bestVictoryTime: number | null;
}

const STORAGE_KEY = 'karanlik_siginak_records_v1';

export function loadSaveRecord(): SaveRecord {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { bestLevel: 0, bestVictoryTime: null };
    }
    const parsed = JSON.parse(raw) as Partial<SaveRecord>;
    return {
      bestLevel: typeof parsed.bestLevel === 'number' ? parsed.bestLevel : 0,
      bestVictoryTime:
        typeof parsed.bestVictoryTime === 'number' ? parsed.bestVictoryTime : null,
    };
  } catch {
    return { bestLevel: 0, bestVictoryTime: null };
  }
}

export function persistSaveRecord(record: SaveRecord): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
