import type { BadgeDef, SuitAccent, WorldDef, WorldId } from '../types';

export const SUIT_ACCENTS: SuitAccent[] = [
  { id: 'amber', label: 'Solar Amber', hex: '#F59E0B' },
  { id: 'sky', label: 'Glacier Sky', hex: '#38BDF8' },
  { id: 'emerald', label: 'Pine Emerald', hex: '#34D399' },
  { id: 'coral', label: 'Basalt Coral', hex: '#FB7185' },
  { id: 'slate', label: 'Silver Alloy', hex: '#CBD5E1' },
];

export const BADGES: BadgeDef[] = [
  {
    id: 'first_horizon',
    title: 'First Horizon',
    description: 'Complete onboarding and step into Infinity World.',
    requirement: 'Complete setup',
  },
  {
    id: 'relic_seeker',
    title: 'Relic Seeker',
    description: 'Collect 5 solar relics across any world.',
    requirement: '5 relics',
  },
  {
    id: 'wayfinder',
    title: 'Coastal Wayfinder',
    description: 'Complete a level in Aurelia Valley.',
    requirement: 'Clear Aurelia',
  },
  {
    id: 'ember_runner',
    title: 'Ember Runner',
    description: 'Ignite all shrines in an Obsidian Citadel stage.',
    requirement: 'Clear Citadel',
  },
  {
    id: 'prism_architect',
    title: 'Prism Architect',
    description: 'Solve a light-beam challenge in Astral Sanctum.',
    requirement: 'Solve puzzle',
  },
  {
    id: 'kinetic_master',
    title: 'Kinetic Engineer',
    description: 'Spawn 15 objects in Kinetic Forge.',
    requirement: '15 spawns',
  },
  {
    id: 'trailblazer',
    title: 'Trailblazer',
    description: 'Travel 500 meters across all worlds.',
    requirement: '500 m explored',
  },
  {
    id: 'squad_member',
    title: 'Squad Member',
    description: 'Join or host a live multiplayer room.',
    requirement: '1 session',
  },
];

export const WORLDS: WorldDef[] = [
  {
    id: 'aurelia',
    name: 'Aurelia Valley',
    subtitle: 'Sunlit alpine highlands and ancient coastal ruins',
    mode: 'Open World',
    description:
      'Traverse rolling coastal cliffs, terraced limestone ruins, pine groves, and a shimmering sea basin while charting solar relics around the lighthouse spire.',
    image: '/src/assets/images/hero_infinity_world_1798304361022.jpg',
    accentHex: '#F59E0B',
    environmentTag: 'Coastal Ruins',
    playerRange: 'Solo or Co-op',
    levels: [
      {
        id: 'aurelia-1',
        index: 1,
        title: 'Beacon Ridge',
        summary: 'Survey the lower headland and gather relics beneath the main spire.',
        objectiveLabel: 'Collect solar relics',
        targetCount: 6,
        parTimeSec: 75,
        seed: 101,
      },
      {
        id: 'aurelia-2',
        index: 2,
        title: 'Cedar Cove',
        summary: 'Roam the wider pine basin and limestone causeways along the water.',
        objectiveLabel: 'Collect solar relics',
        targetCount: 9,
        parTimeSec: 110,
        seed: 204,
      },
      {
        id: 'aurelia-3',
        index: 3,
        title: 'Crown Spire Run',
        summary: 'A full valley expedition spanning cliffs, arches, and coastal shrines.',
        objectiveLabel: 'Collect solar relics',
        targetCount: 12,
        parTimeSec: 145,
        seed: 309,
      },
    ],
  },
  {
    id: 'obsidian',
    name: 'Obsidian Citadel',
    subtitle: 'Volcanic basalt canyon lit by magma fissures',
    mode: 'Adventure',
    description:
      'Sprint and leap across hexagonal basalt ledges and stone arch bridges above glowing molten rivers. Ignite ancient crystal shrines before the canyon cools.',
    image: '/src/assets/images/world_obsidian_citadel_1798304360170.jpg',
    accentHex: '#F97316',
    environmentTag: 'Basalt Canyon',
    playerRange: 'Solo',
    levels: [
      {
        id: 'obsidian-1',
        index: 1,
        title: 'Ember Bridge',
        summary: 'Cross the central span and awaken 4 crystal shrines.',
        objectiveLabel: 'Ignite crystal shrines',
        targetCount: 4,
        parTimeSec: 65,
        seed: 412,
      },
      {
        id: 'obsidian-2',
        index: 2,
        title: 'Caldera Steps',
        summary: 'Chain boosted leaps along the volcanic rim to kindle 6 shrines.',
        objectiveLabel: 'Ignite crystal shrines',
        targetCount: 6,
        parTimeSec: 95,
        seed: 518,
      },
      {
        id: 'obsidian-3',
        index: 3,
        title: 'Heart of Basalt',
        summary: 'Navigate the full dusk canyon and awaken every citadel beacon.',
        objectiveLabel: 'Ignite crystal shrines',
        targetCount: 8,
        parTimeSec: 125,
        seed: 625,
      },
    ],
  },
  {
    id: 'astral',
    name: 'Astral Sanctum',
    subtitle: 'Floating marble sky-temple above the clouds',
    mode: '3D Puzzle',
    description:
      'Rotate optical prism monoliths to redirect warm solar light beams across suspended courtyards and activate every harmonic receiver to open the portal.',
    image: '/src/assets/images/world_astral_sanctum_1798304359959.jpg',
    accentHex: '#38BDF8',
    environmentTag: 'Sky Temple',
    playerRange: 'Solo',
    levels: [
      {
        id: 'astral-1',
        index: 1,
        title: 'First Reflection',
        summary: 'Align two angled prisms to guide the beam into the north receiver.',
        objectiveLabel: 'Power receivers',
        targetCount: 1,
        parTimeSec: 45,
        seed: 701,
      },
      {
        id: 'astral-2',
        index: 2,
        title: 'Twin Meridian',
        summary: 'Route twin beam paths around stone columns across the marble deck.',
        objectiveLabel: 'Power receivers',
        targetCount: 2,
        parTimeSec: 80,
        seed: 712,
      },
      {
        id: 'astral-3',
        index: 3,
        title: 'Zenith Convergence',
        summary: 'Synchronize four prism relays to illuminate the central sanctum gate.',
        objectiveLabel: 'Power receivers',
        targetCount: 2,
        parTimeSec: 115,
        seed: 723,
      },
    ],
  },
  {
    id: 'kinetic',
    name: 'Kinetic Forge',
    subtitle: 'Travertine coastal physics sandbox terrace',
    mode: 'Physics Sandbox',
    description:
      'Spawn brushed steel spheres, oak crates, basalt monoliths, and barrels. Adjust gravity, trigger radial impulse waves, and knock down engineered stacks.',
    image: '/src/assets/images/world_kinetic_forge_1798304362155.jpg',
    accentHex: '#10B981',
    environmentTag: 'Coastal Terrace',
    playerRange: 'Solo or Co-op',
    levels: [
      {
        id: 'kinetic-1',
        index: 1,
        title: 'Monolith Courtyard',
        summary: 'Classic stacked crate & monolith arena overlooking the calm horizon.',
        objectiveLabel: 'Topple target pins',
        targetCount: 6,
        parTimeSec: 60,
        seed: 801,
      },
      {
        id: 'kinetic-2',
        index: 2,
        title: 'Low-Gravity Lab',
        summary: 'Experiment with moon-like rebounds and sweeping impulse launches.',
        objectiveLabel: 'Topple target pins',
        targetCount: 8,
        parTimeSec: 75,
        seed: 812,
      },
      {
        id: 'kinetic-3',
        index: 3,
        title: 'Free Build Terrace',
        summary: 'Open creative sandbox with unlimited spawns and live physics tuning.',
        objectiveLabel: 'Objects spawned',
        targetCount: 15,
        parTimeSec: 90,
        seed: 823,
      },
    ],
  },
  {
    id: 'horizon',
    name: 'Horizon Plaza',
    subtitle: 'Mountain observatory built for live squads',
    mode: 'Multiplayer',
    description:
      'Meet friends in a synchronized circular twilight amphitheater, send beacon pings, collect shared relics together, and launch expeditions from the compass monument.',
    image: '/src/assets/images/world_horizon_plaza_1798304363211.jpg',
    accentHex: '#38BDF8',
    environmentTag: 'Observatory Hub',
    playerRange: 'Up to 8 Players',
    levels: [
      {
        id: 'horizon-1',
        index: 1,
        title: 'Observatory Gathering',
        summary: 'Gather around the compass monument and hunt shared sky relics.',
        objectiveLabel: 'Shared relics found',
        targetCount: 10,
        parTimeSec: 120,
        seed: 901,
      },
      {
        id: 'horizon-2',
        index: 2,
        title: 'Twilight Relay',
        summary: 'Race across the outer terrace rings with your squad to light beacons.',
        objectiveLabel: 'Shared relics found',
        targetCount: 14,
        parTimeSec: 140,
        seed: 912,
      },
      {
        id: 'horizon-3',
        index: 3,
        title: 'Summit Free Roam',
        summary: 'Social free-roam plaza with live pings, movement sync, and sandbox toys.',
        objectiveLabel: 'Shared relics found',
        targetCount: 18,
        parTimeSec: 180,
        seed: 923,
      },
    ],
  },
];

export const HERO_IMAGE = '/src/assets/images/hero_infinity_world_1798304361022.jpg';

export function getWorldById(id: WorldId): WorldDef {
  return WORLDS.find((w) => w.id === id) ?? WORLDS[0];
}

export function getLevelById(worldId: WorldId, levelId: string) {
  const world = getWorldById(worldId);
  return world.levels.find((l) => l.id === levelId) ?? world.levels[0];
}

export function getSuitHex(colorId: string): string {
  return SUIT_ACCENTS.find((s) => s.id === colorId)?.hex ?? '#F59E0B';
}
