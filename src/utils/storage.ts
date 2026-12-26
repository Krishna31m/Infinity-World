import type { GameSettings, PlayerProfile } from '../types';

const PROFILE_KEY = 'infinity_world_profile_v1';
const SETTINGS_KEY = 'infinity_world_settings_v1';

export const DEFAULT_PROFILE: PlayerProfile = {
  callsign: 'Voyager',
  suitColorId: 'amber',
  onboarded: false,
  totalRelics: 0,
  totalDistanceM: 0,
  sandboxSpawned: 0,
  puzzlesSolved: 0,
  multiplayerSessions: 0,
  levelProgress: {},
  unlockedBadges: [],
};

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'high',
  sensitivity: 1.0,
  invertY: false,
  fov: 62,
  masterVolume: 0.65,
  muted: false,
  touchControls: 'auto',
  showFps: false,
};

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, levelProgress: {}, unlockedBadges: [] };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      levelProgress: parsed.levelProgress ?? {},
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
    };
  } catch {
    return { ...DEFAULT_PROFILE, levelProgress: {}, unlockedBadges: [] };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function evaluateBadges(profile: PlayerProfile): string[] {
  const next = new Set<string>(profile.unlockedBadges);
  if (profile.onboarded) next.add('first_horizon');
  if (profile.totalRelics >= 5) next.add('relic_seeker');
  if (profile.totalDistanceM >= 500) next.add('trailblazer');
  if (profile.sandboxSpawned >= 15) next.add('kinetic_master');
  if (profile.puzzlesSolved >= 1) next.add('prism_architect');
  if (profile.multiplayerSessions >= 1) next.add('squad_member');

  for (const [lvlId, prog] of Object.entries(profile.levelProgress)) {
    if (!prog.completed) continue;
    if (lvlId.startsWith('aurelia')) next.add('wayfinder');
    if (lvlId.startsWith('obsidian')) next.add('ember_runner');
    if (lvlId.startsWith('astral')) next.add('prism_architect');
  }
  return Array.from(next);
}

export function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
