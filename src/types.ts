export type WorldId = 'aurelia' | 'obsidian' | 'astral' | 'kinetic' | 'horizon';

export type AppScreen =
  | 'onboarding'
  | 'home'
  | 'worlds'
  | 'lobby'
  | 'profile'
  | 'settings'
  | 'playing';

export type GameModeCategory =
  | 'Open World'
  | 'Adventure'
  | '3D Puzzle'
  | 'Physics Sandbox'
  | 'Multiplayer';

export interface LevelDef {
  id: string;
  index: number;
  title: string;
  summary: string;
  objectiveLabel: string;
  targetCount: number;
  timeLimitSec?: number;
  parTimeSec: number;
  seed: number;
}

export interface WorldDef {
  id: WorldId;
  name: string;
  subtitle: string;
  mode: GameModeCategory;
  description: string;
  image: string;
  accentHex: string;
  environmentTag: string;
  playerRange: string;
  levels: LevelDef[];
}

export interface SuitAccent {
  id: string;
  label: string;
  hex: string;
}

export interface LevelProgress {
  completed: boolean;
  bestTimeSec: number | null;
  bestScore: number;
  stars: number; // 0-3
}

export interface PlayerProfile {
  callsign: string;
  suitColorId: string;
  onboarded: boolean;
  totalRelics: number;
  totalDistanceM: number;
  sandboxSpawned: number;
  puzzlesSolved: number;
  multiplayerSessions: number;
  levelProgress: Record<string, LevelProgress>;
  unlockedBadges: string[];
}

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type TouchControlsMode = 'auto' | 'always' | 'off';

export interface GameSettings {
  graphics: GraphicsQuality;
  sensitivity: number; // 0.3 - 2.0
  invertY: boolean;
  fov: number; // 55 - 85
  masterVolume: number; // 0 - 1
  muted: boolean;
  touchControls: TouchControlsMode;
  showFps: boolean;
}

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  requirement: string;
}

export interface RemotePlayerState {
  id: string;
  callsign: string;
  suitHex: string;
  ready: boolean;
  isHost: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  pingAt?: number;
}

export interface RoomSummary {
  code: string;
  name: string;
  worldId: WorldId;
  levelId: string;
  playerCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing';
  hostName: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  color: string;
  text: string;
  ts: number;
}

export interface RoomState {
  code: string;
  name: string;
  worldId: WorldId;
  levelId: string;
  status: 'lobby' | 'playing';
  hostId: string;
  players: RemotePlayerState[];
  collectedIds: string[];
  messages: ChatMessage[];
}

export type SandboxPropType = 'sphere' | 'crate' | 'monolith' | 'barrel';

export interface SandboxState {
  gravity: number; // 2 to 22
  bounciness: number; // 0.1 to 0.95
  objectCount: number;
  selectedProp: SandboxPropType;
}

export interface HudSnapshot {
  worldId: WorldId;
  levelId: string;
  levelTitle: string;
  objectiveText: string;
  progressCurrent: number;
  progressTarget: number;
  score: number;
  elapsedSec: number;
  stamina: number; // 0 - 100
  speed: number;
  fps: number;
  coords: { x: number; y: number; z: number };
  headingDeg: number;
  timeOfDay: 'golden' | 'dusk' | 'zenith';
  status: 'playing' | 'paused' | 'victory';
  interactPrompt: string | null;
  lastEventText: string | null;
  nearestTargetDirDeg: number | null;
  nearestTargetDist: number | null;
  sandbox?: SandboxState;
  puzzleMoves?: number;
  multiplayerCount?: number;
  activeBoost?: boolean;
  starsEarned?: number;
  isNewBest?: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onVictory: (summary: {
    worldId: WorldId;
    levelId: string;
    score: number;
    elapsedSec: number;
    stars: number;
    relicsCollected: number;
    distanceM: number;
  }) => void;
  onPlayerMove?: (x: number, y: number, z: number, yaw: number, speed: number) => void;
  onRelicCollectShared?: (relicId: string) => void;
  onSandboxSpawnShared?: (propType: SandboxPropType, x: number, y: number, z: number, vx: number, vy: number, vz: number) => void;
  onPulseShared?: (x: number, y: number, z: number) => void;
}
