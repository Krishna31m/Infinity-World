import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  EngineCallbacks,
  GameSettings,
  HudSnapshot,
  RemotePlayerState,
  SandboxPropType,
  WorldId,
} from '../types';
import { getLevelById } from '../data/worlds';
import { soundEngine } from '../utils/audio';
import {
  type AvatarRig,
  createArchway,
  createBeaconSpire,
  createContactShadowTexture,
  createCrystalShrine,
  createExplorerAvatar,
  createNameTagSprite,
  createNoiseTexture,
  createPineTreeMesh,
  createPrismMonolith,
  createSolarRelic,
  createWoodCrateTexture,
} from './proceduralAssets';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

interface RelicEntity {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  baseY: number;
  collected: boolean;
  phase: number;
}

interface ShrineEntity {
  id: string;
  group: THREE.Group;
  crystalMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  pointLight: THREE.PointLight;
  beam: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  ignited: boolean;
}

interface PrismEntity {
  id: string;
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  dirIndex: number; // 0..3 => +X, +Z, -X, -Z outgoing redirect direction
  hitBox: THREE.Mesh;
}

interface ReceiverEntity {
  id: string;
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  powered: boolean;
  coreMat: THREE.MeshStandardMaterial;
  beam: THREE.Mesh;
}

interface PhysicsBody {
  id: string;
  type: SandboxPropType;
  mesh: THREE.Mesh | THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  vrx: number;
  vrz: number;
  radius: number;
  halfHeight: number;
  mass: number;
  isPin?: boolean;
  toppled?: boolean;
  initialY: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface PingWave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface RemoteAvatarEntry {
  rig: AvatarRig;
  tag: THREE.Sprite;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  speed: number;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
}

interface PlatformBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  topY: number;
}

const DIR_VECTORS: Array<{ x: number; z: number }> = [
  { x: 1, z: 0 },  // 0: +X
  { x: 0, z: 1 },  // 1: +Z
  { x: -1, z: 0 }, // 2: -X
  { x: 0, z: -1 }, // 3: -Z
];

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class InfinityWorldEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private callbacks: EngineCallbacks;
  private shadowTex: THREE.CanvasTexture;
  private worldGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private remoteGroup = new THREE.Group();

  private playerRig: AvatarRig;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 14;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerYaw = Math.PI;
  private grounded = true;
  private stamina = 100;
  private distanceTraveled = 0;
  private runPhase = 0;
  private sprintActive = false;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private keys: Record<string, boolean> = {};

  private camYaw = 0;
  private camPitch = 0.42;
  private camDist = 11.5;
  private camPreset = 0; // 0 third-person, 1 wide scenic, 2 close
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;

  private worldId: WorldId = 'aurelia';
  private levelId = 'aurelia-1';
  private levelTitle = 'Beacon Ridge';
  private objectiveLabel = 'Collect solar relics';
  private targetCount = 6;
  private parTimeSec = 75;
  private suitHex = '#F59E0B';
  private settings: GameSettings;
  private status: 'playing' | 'paused' | 'victory' = 'playing';
  private score = 0;
  private elapsedSec = 0;
  private timeOfDay: 'golden' | 'dusk' | 'zenith' = 'golden';
  private lastEventText: string | null = null;
  private eventClearAt = 0;
  private victorySent = false;

  // World entities
  private relics: RelicEntity[] = [];
  private shrines: ShrineEntity[] = [];
  private prisms: PrismEntity[] = [];
  private receivers: ReceiverEntity[] = [];
  private beamMeshes: THREE.Mesh[] = [];
  private emitters: Array<{ x: number; y: number; z: number; dirIndex: number }> = [];
  private platforms: PlatformBox[] = [];
  private waterMesh: THREE.Mesh | null = null;
  private beaconRotators: THREE.Object3D[] = [];
  private cloudPuffs: THREE.Object3D[] = [];
  private embers: THREE.Points | null = null;
  private portalMesh: THREE.Mesh | null = null;
  private puzzleMoves = 0;

  // Sandbox physics
  private physicsBodies: PhysicsBody[] = [];
  private gravity = 15.5;
  private bounciness = 0.42;
  private selectedProp: SandboxPropType = 'sphere';
  private sandboxSpawned = 0;
  private woodTex: THREE.CanvasTexture;
  private steelMat: THREE.MeshStandardMaterial;
  private basaltPropMat: THREE.MeshStandardMaterial;
  private brassPropMat: THREE.MeshStandardMaterial;
  private oakMat: THREE.MeshStandardMaterial;
  private pinMat: THREE.MeshStandardMaterial;

  // FX & Multiplayer
  private burstParticles: BurstParticle[] = [];
  private pingWaves: PingWave[] = [];
  private remoteAvatars = new Map<string, RemoteAvatarEntry>();
  private preCollectedIds = new Set<string>();
  private lastMoveSendAt = 0;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();

  // Loop
  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private hudTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private maxAniso = 4;

  // Lighting refs
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  constructor(
    container: HTMLElement,
    options: {
      worldId: WorldId;
      levelId: string;
      suitHex: string;
      settings: GameSettings;
      preCollectedIds?: string[];
      callbacks: EngineCallbacks;
    },
  ) {
    this.container = container;
    this.worldId = options.worldId;
    this.levelId = options.levelId;
    this.suitHex = options.suitHex;
    this.settings = { ...options.settings };
    this.callbacks = options.callbacks;
    if (options.preCollectedIds) {
      options.preCollectedIds.forEach((id) => this.preCollectedIds.add(id));
    }

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const dprCap = this.settings.graphics === 'high' ? 2 : this.settings.graphics === 'medium' ? 1.5 : 1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const rect = container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Zero-dependency studio IBL environment map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(this.settings.fov, w / h, 0.15, 420);

    // Balanced 3-point warm/cool rig
    this.hemiLight = new THREE.HemisphereLight(0xaad6ff, 0x4b4238, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe7c2, 2.2);
    this.keyLight.position.set(36, 52, 28);
    this.keyLight.castShadow = this.renderer.shadowMap.enabled;
    const shadowSize = this.settings.graphics === 'high' ? 2048 : 1024;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 160;
    const d = 52;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7cc4ff, 0.75);
    this.rimLight.position.set(-34, 24, -36);
    this.scene.add(this.rimLight);

    this.shadowTex = createContactShadowTexture();
    this.woodTex = createWoodCrateTexture(this.maxAniso);
    this.steelMat = new THREE.MeshPhysicalMaterial({
      color: 0xd0d7e2,
      metalness: 0.92,
      roughness: 0.18,
      clearcoat: 0.6,
    });
    this.basaltPropMat = new THREE.MeshStandardMaterial({
      color: 0x333942,
      roughness: 0.82,
      metalness: 0.18,
    });
    this.brassPropMat = new THREE.MeshStandardMaterial({
      color: 0xc9963d,
      metalness: 0.85,
      roughness: 0.28,
    });
    this.oakMat = new THREE.MeshStandardMaterial({
      map: this.woodTex,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.pinMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.45,
      emissive: 0x78350f,
      emissiveIntensity: 0.22,
    });

    this.playerRig = createExplorerAvatar(this.suitHex, this.shadowTex);
    this.scene.add(this.worldGroup, this.fxGroup, this.remoteGroup, this.playerRig.root);

    this.buildWorld(this.worldId, this.levelId);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTs = performance.now();
    this.pushHudSnapshot(true);
    this.tick();
  }

  private clearGroup(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const m = mesh.material;
          if (Array.isArray(m)) {
            m.forEach((mat) => {
              if (
                mat !== this.steelMat &&
                mat !== this.basaltPropMat &&
                mat !== this.brassPropMat &&
                mat !== this.oakMat &&
                mat !== this.pinMat
              ) {
                mat.dispose();
              }
            });
          } else if (
            m &&
            m !== this.steelMat &&
            m !== this.basaltPropMat &&
            m !== this.brassPropMat &&
            m !== this.oakMat &&
            m !== this.pinMat
          ) {
            m.dispose();
          }
        }
      });
    }
  }

  private groundHeightAt(x: number, z: number): number {
    let h = 0;
    if (this.worldId === 'aurelia') {
      const r = Math.hypot(x, z);
      const ridge = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 2.1 + Math.sin((x + z) * 0.05) * 1.4;
      const bowl = Math.max(0, 1 - r / 54);
      const spirePlateau = r < 9 ? 1.5 * Math.cos((r / 9) * (Math.PI / 2)) : 0;
      const coastalDrop = r > 44 ? -Math.pow((r - 44) * 0.35, 1.5) : 0;
      h = Math.max(-2.6, ridge * bowl + spirePlateau + coastalDrop);
    } else if (this.worldId === 'obsidian') {
      // Base canyon floor is molten lava (-4.5); platforms define safe walkable heights
      h = -4.5;
    } else if (this.worldId === 'astral') {
      h = -18;
    } else if (this.worldId === 'kinetic') {
      h = 0;
    } else if (this.worldId === 'horizon') {
      const r = Math.hypot(x, z);
      if (r < 11) h = 0.7;
      else if (r < 19) h = 0.35;
      else if (r < 34) h = 0;
      else h = -12;
    }

    for (const p of this.platforms) {
      if (Math.abs(x - p.x) <= p.halfW && Math.abs(z - p.z) <= p.halfD) {
        if (p.topY > h) h = p.topY;
      }
    }
    return h;
  }

  private buildWorld(worldId: WorldId, levelId: string) {
    this.clearGroup(this.worldGroup);
    this.clearGroup(this.fxGroup);
    this.relics = [];
    this.shrines = [];
    this.prisms = [];
    this.receivers = [];
    this.beamMeshes = [];
    this.emitters = [];
    this.platforms = [];
    this.physicsBodies = [];
    this.beaconRotators = [];
    this.cloudPuffs = [];
    this.burstParticles = [];
    this.pingWaves = [];
    this.waterMesh = null;
    this.embers = null;
    this.portalMesh = null;
    this.puzzleMoves = 0;
    this.sandboxSpawned = 0;
    this.score = 0;
    this.elapsedSec = 0;
    this.distanceTraveled = 0;
    this.stamina = 100;
    this.victorySent = false;
    this.status = 'playing';

    const level = getLevelById(worldId, levelId);
    this.levelTitle = level.title;
    this.objectiveLabel = level.objectiveLabel;
    this.targetCount = level.targetCount;
    this.parTimeSec = level.parTimeSec;

    if (worldId === 'aurelia') {
      this.buildAurelia(level.targetCount, level.seed);
    } else if (worldId === 'obsidian') {
      this.buildObsidian(level.targetCount, level.seed);
    } else if (worldId === 'astral') {
      this.buildAstral(level.index);
    } else if (worldId === 'kinetic') {
      this.buildKinetic(level.index);
    } else {
      this.buildHorizon(level.targetCount, level.seed);
    }

    // Place player cleanly on surface
    const startY = this.groundHeightAt(this.playerX, this.playerZ);
    this.playerY = Math.max(0, startY);
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.grounded = true;
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.camYaw = Math.PI;
    this.snapCamera();
  }

  private buildAurelia(relicCount: number, seed: number) {
    this.timeOfDay = 'golden';
    this.scene.background = new THREE.Color(0x88b4d8);
    this.scene.fog = new THREE.FogExp2(0x9bc0dc, 0.0085);
    this.hemiLight.color.setHex(0xbbe0ff);
    this.hemiLight.groundColor.setHex(0x4c5d3f);
    this.hemiLight.intensity = 1.05;
    this.keyLight.color.setHex(0xffdfa8);
    this.keyLight.intensity = 2.45;
    this.keyLight.position.set(42, 46, 26);

    const grassTex = createNoiseTexture({
      baseHex: '#4f6d43',
      grainHexA: '#65884f',
      grainHexB: '#3b5233',
      repeat: [12, 12],
      seed: seed + 5,
      anisotropy: this.maxAniso,
    });
    const stoneTex = createNoiseTexture({
      baseHex: '#b8ae9c',
      grainHexA: '#cfc6b6',
      grainHexB: '#8e8473',
      repeat: [3, 3],
      gridLines: 4,
      gridAlpha: 0.2,
      seed: seed + 12,
      anisotropy: this.maxAniso,
    });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.86, metalness: 0.06 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd1a24e, roughness: 0.26, metalness: 0.88 });

    // Sculpted rolling terrain mesh
    const terrainGeo = new THREE.PlaneGeometry(132, 132, 72, 72);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, this.groundHeightAt(x, z));
    }
    terrainGeo.computeVertexNormals();
    const terrain = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0.02 }),
    );
    terrain.receiveShadow = true;
    this.worldGroup.add(terrain);

    // Coastal ocean basin
    const waterGeo = new THREE.PlaneGeometry(360, 360, 24, 24);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x166b85,
      roughness: 0.14,
      metalness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.92,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -1.15;
    water.receiveShadow = true;
    this.worldGroup.add(water);
    this.waterMesh = water;

    // Distant sunlit mountain ring
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x627382, roughness: 0.92, metalness: 0.05 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dist = 108 + (i % 3) * 14;
      const peakH = 22 + (i % 4) * 11;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(22 + (i % 3) * 6, peakH, 7), peakMat);
      peak.position.set(Math.cos(a) * dist, peakH * 0.42 - 3, Math.sin(a) * dist);
      peak.rotation.y = a;
      this.worldGroup.add(peak);
    }

    // Central beacon spire
    const spire = createBeaconSpire(stoneMat, brassMat, 0xf59e0b);
    spire.position.set(0, this.groundHeightAt(0, 0) - 0.3, 0);
    this.worldGroup.add(spire);
    const c = spire.getObjectByName('beaconCrystal');
    const cr = spire.getObjectByName('beaconRing');
    if (c) this.beaconRotators.push(c);
    if (cr) this.beaconRotators.push(cr);

    // Coastal stone archways
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const ax = Math.cos(a) * 16;
      const az = Math.sin(a) * 16;
      const arch = createArchway(stoneMat, brassMat, 6.2, 5.4);
      arch.position.set(ax, this.groundHeightAt(ax, az) - 0.25, az);
      arch.rotation.y = -a + Math.PI / 2;
      this.worldGroup.add(arch);
    }

    // Terraced stone ruin pillars & low walls
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 24 + (i % 2) * 8;
      const rx = Math.cos(a) * r;
      const rz = Math.sin(a) * r;
      const h = 2.4 + (i % 3) * 1.4;
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, h, 1.4), stoneMat);
      col.position.set(rx, this.groundHeightAt(rx, rz) + h * 0.45, rz);
      col.rotation.y = a;
      col.castShadow = true;
      col.receiveShadow = true;
      this.worldGroup.add(col);
    }

    // Pine groves framing the perimeter
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4c3626, roughness: 0.92 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x2f5335, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x3b6540, roughness: 0.85 }),
    ];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + (seed % 7) * 0.1;
      const dist = 26 + ((i * 7 + seed) % 16);
      const tx = Math.cos(a) * dist;
      const tz = Math.sin(a) * dist;
      const gy = this.groundHeightAt(tx, tz);
      if (gy < -0.2) continue;
      const tree = createPineTreeMesh(trunkMat, leafMats[i % 2], 0.85 + ((i * 3) % 5) * 0.1);
      tree.position.set(tx, gy - 0.15, tz);
      tree.rotation.y = i * 1.3;
      this.worldGroup.add(tree);
    }

    // Instanced boulders
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a7870, roughness: 0.9, metalness: 0.05 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 28);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + 0.2;
      const dist = 14 + ((i * 11 + seed) % 28);
      const rx = Math.cos(a) * dist;
      const rz = Math.sin(a) * dist;
      const s = 0.65 + (i % 4) * 0.3;
      dummy.position.set(rx, this.groundHeightAt(rx, rz) + s * 0.2, rz);
      dummy.rotation.set(i * 0.4, i * 1.1, 0);
      dummy.scale.set(s * 1.2, s * 0.72, s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.computeBoundingSphere();
    this.worldGroup.add(rocks);

    // Solar Relics distributed across valley
    for (let i = 0; i < relicCount; i++) {
      const id = `${this.levelId}-relic-${i}`;
      const a = (i / relicCount) * Math.PI * 2 + 0.35;
      const dist = i % 2 === 0 ? 13 + (i % 3) * 4 : 24 + (i % 3) * 4.5;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const baseY = Math.max(0.2, this.groundHeightAt(x, z)) + 1.45;
      const mesh = createSolarRelic(0xf59e0b);
      mesh.position.set(x, baseY, z);
      const already = this.preCollectedIds.has(id);
      mesh.visible = !already;
      this.worldGroup.add(mesh);
      this.relics.push({ id, mesh, x, y: baseY, z, baseY, collected: already, phase: i * 0.9 });
    }

    this.playerX = 0;
    this.playerZ = 18;
    this.playerYaw = Math.PI;
  }

  private buildObsidian(shrineCount: number, seed: number) {
    this.timeOfDay = 'dusk';
    this.scene.background = new THREE.Color(0x141b2b);
    this.scene.fog = new THREE.FogExp2(0x1b1e2c, 0.015);
    this.hemiLight.color.setHex(0x6c88bd);
    this.hemiLight.groundColor.setHex(0x7c2d12);
    this.hemiLight.intensity = 0.85;
    this.keyLight.color.setHex(0xffb36b);
    this.keyLight.intensity = 2.1;
    this.keyLight.position.set(28, 36, 18);

    const basaltTex = createNoiseTexture({
      baseHex: '#252932',
      grainHexA: '#363c48',
      grainHexB: '#161920',
      repeat: [4, 4],
      gridLines: 4,
      gridAlpha: 0.25,
      seed,
      anisotropy: this.maxAniso,
    });
    const basaltMat = new THREE.MeshStandardMaterial({ map: basaltTex, roughness: 0.84, metalness: 0.16 });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xff6a00,
      emissive: 0xea580c,
      emissiveIntensity: 1.85,
      roughness: 0.35,
      metalness: 0.1,
    });

    // Molten river floor
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), lavaMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = -3.8;
    this.worldGroup.add(lava);
    this.waterMesh = lava;

    const addDeck = (x: number, z: number, w: number, d: number, topY: number) => {
      const h = topY + 5;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basaltMat);
      mesh.position.set(x, topY - h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
      this.platforms.push({ x, z, halfW: w / 2, halfD: d / 2, topY });
    };

    // Main central hub deck & radiating basalt bridges
    addDeck(0, 0, 18, 18, 0);
    const branchCoords: Array<[number, number, number, number]> = [
      [0, -22, 11, 11],
      [0, 22, 11, 11],
      [22, 0, 11, 11],
      [-22, 0, 11, 11],
      [20, -20, 10, 10],
      [-20, -20, 10, 10],
      [20, 20, 10, 10],
      [-20, 20, 10, 10],
    ];
    // Connect central hub to outer islands with wide carved bridges
    addDeck(0, -12.5, 5.2, 8, 0.05);
    addDeck(0, 12.5, 5.2, 8, 0.05);
    addDeck(12.5, 0, 8, 5.2, 0.05);
    addDeck(-12.5, 0, 8, 5.2, 0.05);
    addDeck(11, -11, 12, 4.4, 0.08);
    addDeck(-11, -11, 12, 4.4, 0.08);
    addDeck(11, 11, 12, 4.4, 0.08);
    addDeck(-11, 11, 12, 4.4, 0.08);

    branchCoords.forEach(([x, z, w, d], idx) => addDeck(x, z, w, d, idx < 4 ? 0.35 : 0.7));

    // Towering hexagonal basalt cliffs framing the canyon perimeter
    const hexGeo = new THREE.CylinderGeometry(3.8, 4.2, 24, 6);
    const cliffs = new THREE.InstancedMesh(hexGeo, basaltMat, 36);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const dist = 42 + (i % 3) * 6;
      const hScale = 0.7 + (i % 5) * 0.28;
      dummy.position.set(Math.cos(a) * dist, 12 * hScale - 6, Math.sin(a) * dist);
      dummy.scale.set(1, hScale, 1);
      dummy.rotation.y = a;
      dummy.updateMatrix();
      cliffs.setMatrixAt(i, dummy.matrix);
    }
    cliffs.computeBoundingSphere();
    this.worldGroup.add(cliffs);

    // Rising ember points
    const emberCount = 120;
    const emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      emberPos[i * 3] = (Math.random() - 0.5) * 68;
      emberPos[i * 3 + 1] = -2 + Math.random() * 18;
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({ color: 0xffa040, size: 0.28, transparent: true, opacity: 0.85 });
    const emberPts = new THREE.Points(emberGeo, emberMat);
    this.worldGroup.add(emberPts);
    this.embers = emberPts;

    // Place crystal shrines
    const used = branchCoords.slice(0, shrineCount);
    used.forEach(([x, z], idx) => {
      const { group, crystalMat, ring, pointLight } = createCrystalShrine();
      const y = this.groundHeightAt(x, z);
      group.position.set(x, y, z);
      this.worldGroup.add(group);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.36, 26, 10),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 }),
      );
      beam.position.set(x, y + 15, z);
      beam.visible = false;
      this.worldGroup.add(beam);

      this.shrines.push({
        id: `${this.levelId}-shrine-${idx}`,
        group,
        crystalMat,
        ring,
        pointLight,
        beam,
        x,
        y,
        z,
        ignited: false,
      });
    });

    this.playerX = 0;
    this.playerZ = 5;
    this.playerYaw = Math.PI;
  }

  private buildAstral(levelIndex: number) {
    this.timeOfDay = 'zenith';
    this.scene.background = new THREE.Color(0xcde2f3);
    this.scene.fog = new THREE.FogExp2(0xd9e8f5, 0.01);
    this.hemiLight.color.setHex(0xeef6ff);
    this.hemiLight.groundColor.setHex(0x8ba3ba);
    this.hemiLight.intensity = 1.2;
    this.keyLight.color.setHex(0xfff1d6);
    this.keyLight.intensity = 2.25;
    this.keyLight.position.set(28, 48, 22);

    const marbleTex = createNoiseTexture({
      baseHex: '#e6e8ec',
      grainHexA: '#f8fafc',
      grainHexB: '#b9c2cf',
      repeat: [7, 7],
      gridLines: 4,
      gridAlpha: 0.25,
      seed: 700 + levelIndex,
      anisotropy: this.maxAniso,
    });
    const marbleMat = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.38, metalness: 0.08 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a857, roughness: 0.24, metalness: 0.9 });

    // Main floating temple courtyard
    const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 3.2, 34), marbleMat);
    deck.position.set(0, -1.6, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    this.worldGroup.add(deck);
    this.platforms.push({ x: 0, z: 0, halfW: 17, halfD: 17, topY: 0 });

    // Brass astronomical halo rings framing the temple
    const haloA = new THREE.Mesh(new THREE.TorusGeometry(22, 0.22, 12, 64), brassMat);
    haloA.position.set(0, 8, -16);
    haloA.rotation.x = 0.25;
    this.worldGroup.add(haloA);
    this.beaconRotators.push(haloA);

    const haloB = new THREE.Mesh(new THREE.TorusGeometry(26, 0.16, 10, 64), brassMat);
    haloB.position.set(0, 5, 0);
    haloB.rotation.x = Math.PI / 2;
    haloB.rotation.y = 0.1;
    this.worldGroup.add(haloB);

    // Floating sunlit clouds underneath
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.98, metalness: 0 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const dist = 20 + (i % 4) * 14;
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(6 + (i % 3) * 3, 1), cloudMat);
      puff.scale.set(1.8, 0.55, 1.3);
      puff.position.set(Math.cos(a) * dist, -10 - (i % 3) * 4, Math.sin(a) * dist);
      this.worldGroup.add(puff);
      this.cloudPuffs.push(puff);
    }

    // Add perimeter arches
    const portalArch = createArchway(marbleMat, brassMat, 7.5, 6.8);
    portalArch.position.set(0, 0, -15);
    this.worldGroup.add(portalArch);
    const portal = new THREE.Mesh(
      new THREE.PlaneGeometry(6.1, 6.2),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, side: THREE.DoubleSide }),
    );
    portal.position.set(0, 3.1, -15);
    this.worldGroup.add(portal);
    this.portalMesh = portal;

    // Build level-specific emitter, prism monoliths, and receivers on a clean 6m grid
    const addEmitter = (x: number, z: number, dirIndex: number) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 2.2, 8), marbleMat);
      ped.position.set(x, 1.1, z);
      ped.castShadow = true;
      this.worldGroup.add(ped);
      const lens = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 2.2 }),
      );
      lens.position.set(x, 1.6, z);
      this.worldGroup.add(lens);
      this.emitters.push({ x, y: 1.6, z, dirIndex });
    };

    const addPrism = (id: string, x: number, z: number, startDir: number) => {
      const group = createPrismMonolith();
      group.position.set(x, 0, z);
      this.worldGroup.add(group);
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 3.4, 2.6),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitBox.position.set(0, 1.6, 0);
      hitBox.userData.prismId = id;
      group.add(hitBox);
      const entity: PrismEntity = { id, group, x, y: 1.6, z, dirIndex: startDir % 4, hitBox };
      this.applyPrismVisualRotation(entity);
      this.prisms.push(entity);
    };

    const addReceiver = (id: string, x: number, z: number) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 0.8, 8), marbleMat);
      base.position.y = 0.4;
      base.castShadow = true;
      group.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 8, 28), brassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.6;
      group.add(ring);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        emissive: 0x0f172a,
        emissiveIntensity: 0.4,
        roughness: 0.2,
        metalness: 0.5,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), coreMat);
      core.position.y = 1.6;
      group.add(core);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.3, 18, 10),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.5 }),
      );
      beam.position.set(0, 10.6, 0);
      beam.visible = false;
      group.add(beam);
      this.worldGroup.add(group);
      this.receivers.push({ id, group, x, y: 1.6, z, powered: false, coreMat, beam });
    };

    if (levelIndex === 1) {
      addEmitter(-10, 6, 0); // +X
      addPrism('p1', 0, 6, 1); // needs dirIndex 3 (-Z)
      addPrism('p2', 0, -4, 2); // needs dirIndex 0 (+X)
      addReceiver('r1', 10, -4);
      this.targetCount = 1;
    } else if (levelIndex === 2) {
      addEmitter(-10, 6, 0); // +X -> (-2,6)
      addPrism('p1', -2, 6, 1); // needs 3 (-Z) -> (-2,-6)
      addPrism('p2', -2, -6, 2); // needs 0 (+X) -> receiver at (10,-6)
      addReceiver('r1', 10, -6);

      addEmitter(10, 8, 2); // -X -> (2,8)
      addPrism('p3', 2, 8, 1); // needs 3 (-Z) -> (2,0)
      addPrism('p4', 2, 0, 0); // needs 2 (-X) -> receiver at (-10,0)
      addReceiver('r2', -10, 0);
      this.targetCount = 2;
    } else {
      addEmitter(-12, 8, 0);
      addPrism('p1', -4, 8, 0); // needs 3 (-Z)
      addPrism('p2', -4, 0, 1); // needs 0 (+X)
      addPrism('p3', 4, 0, 2); // needs 3 (-Z)
      addReceiver('r1', 4, -10);

      addEmitter(12, 8, 2);
      addPrism('p4', 6, 8, 0); // needs 3 (-Z) -> wait offset at x=6,z=8
      addPrism('p5', 6, -4, 1); // needs 2 (-X) -> receiver at (-10,-4)
      addReceiver('r2', -10, -4);
      this.targetCount = 2;
    }

    this.recomputeBeams();
    this.playerX = -6;
    this.playerZ = 12;
    this.playerYaw = Math.PI;
  }

  private applyPrismVisualRotation(prism: PrismEntity) {
    const targetYaw = -prism.dirIndex * (Math.PI / 2);
    prism.group.rotation.y = targetYaw;
  }

  private recomputeBeams() {
    for (const m of this.beamMeshes) {
      this.worldGroup.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.beamMeshes = [];

    for (const r of this.receivers) {
      r.powered = false;
      r.coreMat.color.setHex(0x64748b);
      r.coreMat.emissive.setHex(0x0f172a);
      r.coreMat.emissiveIntensity = 0.4;
      r.beam.visible = false;
    }

    const addBeamSegment = (x1: number, z1: number, x2: number, z2: number, y: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) return;
      const geo = new THREE.CylinderGeometry(0.11, 0.11, len, 8);
      geo.rotateZ(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      mesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      this.worldGroup.add(mesh);
      this.beamMeshes.push(mesh);
    };

    for (const emitter of this.emitters) {
      let cx = emitter.x;
      let cz = emitter.z;
      let dir = emitter.dirIndex;
      for (let bounce = 0; bounce < 8; bounce++) {
        const dv = DIR_VECTORS[dir];
        let bestDist = 26;
        let hitPrism: PrismEntity | null = null;
        let hitRec: ReceiverEntity | null = null;

        for (const p of this.prisms) {
          const dx = p.x - cx;
          const dz = p.z - cz;
          const along = dx * dv.x + dz * dv.z;
          const perp = Math.abs(dx * -dv.z + dz * dv.x);
          if (along > 0.5 && perp < 0.9 && along < bestDist) {
            bestDist = along;
            hitPrism = p;
            hitRec = null;
          }
        }
        for (const r of this.receivers) {
          const dx = r.x - cx;
          const dz = r.z - cz;
          const along = dx * dv.x + dz * dv.z;
          const perp = Math.abs(dx * -dv.z + dz * dv.x);
          if (along > 0.5 && perp < 0.95 && along < bestDist) {
            bestDist = along;
            hitRec = r;
            hitPrism = null;
          }
        }

        const nx = cx + dv.x * bestDist;
        const nz = cz + dv.z * bestDist;
        addBeamSegment(cx, cz, nx, nz, emitter.y);

        if (hitRec) {
          hitRec.powered = true;
          hitRec.coreMat.color.setHex(0xfde047);
          hitRec.coreMat.emissive.setHex(0xf59e0b);
          hitRec.coreMat.emissiveIntensity = 2.0;
          hitRec.beam.visible = true;
          break;
        }
        if (hitPrism) {
          cx = hitPrism.x;
          cz = hitPrism.z;
          dir = hitPrism.dirIndex;
          continue;
        }
        break;
      }
    }

    const poweredCount = this.receivers.filter((r) => r.powered).length;
    if (this.portalMesh) {
      const mat = this.portalMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = poweredCount >= this.targetCount ? 0.55 : 0.08 + poweredCount * 0.14;
      mat.color.setHex(poweredCount >= this.targetCount ? 0xf59e0b : 0x38bdf8);
    }

    if (poweredCount >= this.targetCount && this.targetCount > 0 && !this.victorySent && this.status === 'playing') {
      this.score = 450 + Math.max(0, 300 - this.puzzleMoves * 20);
      this.triggerVictory();
    }
  }

  private buildKinetic(levelIndex: number) {
    this.timeOfDay = 'golden';
    this.scene.background = new THREE.Color(0xa6cbe3);
    this.scene.fog = new THREE.FogExp2(0xbad6e8, 0.008);
    this.hemiLight.color.setHex(0xd6eeff);
    this.hemiLight.groundColor.setHex(0x8e8473);
    this.hemiLight.intensity = 1.1;
    this.keyLight.color.setHex(0xffe9c7);
    this.keyLight.intensity = 2.25;
    this.keyLight.position.set(34, 42, 32);

    this.gravity = levelIndex === 2 ? 6.2 : 15.5;
    this.bounciness = levelIndex === 2 ? 0.72 : 0.44;

    const travTex = createNoiseTexture({
      baseHex: '#d5cbb8',
      grainHexA: '#e7dfd0',
      grainHexB: '#b0a58f',
      repeat: [10, 10],
      gridLines: 4,
      gridAlpha: 0.24,
      seed: 800 + levelIndex,
      anisotropy: this.maxAniso,
    });
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(56, 2.4, 56),
      new THREE.MeshStandardMaterial({ map: travTex, roughness: 0.78, metalness: 0.06 }),
    );
    floor.position.y = -1.2;
    floor.receiveShadow = true;
    this.worldGroup.add(floor);
    this.platforms.push({ x: 0, z: 0, halfW: 28, halfD: 28, topY: 0 });

    // Calm ocean around terrace
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      new THREE.MeshPhysicalMaterial({ color: 0x1b6d88, roughness: 0.16, metalness: 0.25, clearcoat: 0.85 }),
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -4.2;
    this.worldGroup.add(sea);
    this.waterMesh = sea;

    // Low perimeter curb blocks
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x9e9584, roughness: 0.82 });
    const curbCoords: Array<[number, number, number, number]> = [
      [0, -27.5, 56, 1.2],
      [0, 27.5, 56, 1.2],
      [-27.5, 0, 1.2, 54],
      [27.5, 0, 1.2, 54],
    ];
    for (const [cx, cz, w, d] of curbCoords) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, d), curbMat);
      curb.position.set(cx, 0.45, cz);
      curb.receiveShadow = true;
      curb.castShadow = true;
      this.worldGroup.add(curb);
    }

    // Architectural bronze ramp accents
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.35, 9), this.brassPropMat);
    ramp.position.set(-12, 1.2, -10);
    ramp.rotation.x = 0.25;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    this.worldGroup.add(ramp);

    // Spawn engineered stacks of props / target pins
    const pinCount = levelIndex === 3 ? 0 : this.targetCount;
    for (let i = 0; i < pinCount; i++) {
      const row = Math.floor(i / 4);
      const col = i % 4;
      this.spawnPhysicsBody('monolith', -3.6 + col * 2.4, 1.3 + row * 2.3, -8 + row * 0.5, 0, 0, 0, true);
    }
    this.spawnPhysicsBody('sphere', 7, 1.2, -2, 0, 0, 0, false);
    this.spawnPhysicsBody('crate', 10, 0.9, -4, 0, 0, 0, false);
    this.spawnPhysicsBody('crate', 10, 2.7, -4, 0, 0, 0, false);
    this.spawnPhysicsBody('barrel', -8, 1.1, -2, 0, 0, 0, false);
    this.sandboxSpawned = 0;

    this.playerX = 0;
    this.playerZ = 14;
    this.playerYaw = Math.PI;
  }

  private buildHorizon(relicCount: number, seed: number) {
    this.timeOfDay = 'dusk';
    this.scene.background = new THREE.Color(0x283852);
    this.scene.fog = new THREE.FogExp2(0x3a4a63, 0.0082);
    this.hemiLight.color.setHex(0xb3cdf2);
    this.hemiLight.groundColor.setHex(0x6b5642);
    this.hemiLight.intensity = 1.0;
    this.keyLight.color.setHex(0xffd296);
    this.keyLight.intensity = 2.2;
    this.keyLight.position.set(32, 34, -36);

    const plazaTex = createNoiseTexture({
      baseHex: '#7d838d',
      grainHexA: '#99a0aa',
      grainHexB: '#59606b',
      repeat: [8, 8],
      gridLines: 4,
      gridAlpha: 0.22,
      seed,
      anisotropy: this.maxAniso,
    });
    const stoneMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.65, metalness: 0.14 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.85, emissive: 0x92400e, emissiveIntensity: 0.25 });

    // Tiered circular amphitheater plaza
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(34, 38, 6, 48), stoneMat);
    outer.position.y = -3;
    outer.receiveShadow = true;
    this.worldGroup.add(outer);

    const mid = new THREE.Mesh(new THREE.CylinderGeometry(19, 20, 0.35, 48), stoneMat);
    mid.position.y = 0.175;
    mid.receiveShadow = true;
    this.worldGroup.add(mid);

    const inner = new THREE.Mesh(new THREE.CylinderGeometry(11, 12, 0.7, 48), stoneMat);
    inner.position.y = 0.35;
    inner.receiveShadow = true;
    this.worldGroup.add(inner);

    // Warm recessed amber beacon rings
    for (const r of [11.2, 19.2, 31.5]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.14, 10, 64),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = r === 11.2 ? 0.72 : r === 19.2 ? 0.37 : 0.04;
      this.worldGroup.add(ring);
    }

    // Central compass monument
    const spire = createBeaconSpire(stoneMat, brassMat, 0x38bdf8);
    spire.scale.setScalar(0.72);
    spire.position.set(0, 0.65, 0);
    this.worldGroup.add(spire);
    const c = spire.getObjectByName('beaconCrystal');
    const cr = spire.getObjectByName('beaconRing');
    if (c) this.beaconRotators.push(c);
    if (cr) this.beaconRotators.push(cr);

    // Surrounding snow-capped alpine peaks
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x4b5c75, roughness: 0.9 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const d = 88 + (i % 3) * 16;
      const h = 30 + (i % 4) * 12;
      const p = new THREE.Mesh(new THREE.ConeGeometry(22 + (i % 3) * 5, h, 7), peakMat);
      p.position.set(Math.cos(a) * d, h * 0.35 - 12, Math.sin(a) * d);
      this.worldGroup.add(p);
    }

    // Shared relics
    for (let i = 0; i < relicCount; i++) {
      const id = `${this.levelId}-relic-${i}`;
      const a = (i / relicCount) * Math.PI * 2 + 0.25;
      const d = i % 2 === 0 ? 15 : 26;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const baseY = this.groundHeightAt(x, z) + 1.4;
      const mesh = createSolarRelic(0x38bdf8);
      mesh.position.set(x, baseY, z);
      const already = this.preCollectedIds.has(id);
      mesh.visible = !already;
      this.worldGroup.add(mesh);
      this.relics.push({ id, mesh, x, y: baseY, z, baseY, collected: already, phase: i * 0.7 });
    }

    this.playerX = 0;
    this.playerZ = 14;
    this.playerYaw = Math.PI;
  }

  private spawnPhysicsBody(
    type: SandboxPropType,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    isPin = false,
  ): PhysicsBody {
    // Cap total dynamic objects for steady FPS
    if (this.physicsBodies.length > 48) {
      const old = this.physicsBodies.shift();
      if (old) this.worldGroup.remove(old.mesh);
    }

    let mesh: THREE.Mesh | THREE.Group;
    let radius = 0.8;
    let halfHeight = 0.8;
    let mass = 1;

    if (type === 'sphere') {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 16), this.steelMat);
      radius = 0.85;
      halfHeight = 0.85;
      mass = 1.6;
    } else if (type === 'crate') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), this.oakMat);
      radius = 0.92;
      halfHeight = 0.75;
      mass = 1.0;
    } else if (type === 'monolith') {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 2.5, 0.95),
        isPin ? this.pinMat : this.basaltPropMat,
      );
      radius = 0.68;
      halfHeight = 1.25;
      mass = isPin ? 0.8 : 2.2;
    } else {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.55, 16), this.oakMat);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const bandTop = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 20), this.brassPropMat);
      bandTop.rotation.x = Math.PI / 2;
      bandTop.position.y = 0.45;
      const bandBot = bandTop.clone();
      bandBot.position.y = -0.45;
      g.add(bandTop, bandBot);
      mesh = g;
      radius = 0.68;
      halfHeight = 0.78;
      mass = 1.15;
    }

    if ((mesh as THREE.Mesh).isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    mesh.position.set(x, y, z);
    this.worldGroup.add(mesh);

    const body: PhysicsBody = {
      id: `pb_${Math.random().toString(36).slice(2, 8)}`,
      type,
      mesh,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      rx: 0,
      rz: 0,
      vrx: 0,
      vrz: 0,
      radius,
      halfHeight,
      mass,
      isPin,
      toppled: false,
      initialY: y,
    };
    this.physicsBodies.push(body);
    return body;
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 14) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mat);
      m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.2;
      this.fxGroup.add(m);
      this.burstParticles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 5.5,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.4,
      });
    }
  }

  private spawnPingWave(x: number, y: number, z: number, colorHex: number) {
    const geo = new THREE.TorusGeometry(0.6, 0.08, 8, 32);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.15, z);
    this.fxGroup.add(mesh);
    this.pingWaves.push({ mesh, life: 0, maxLife: 1.0 });
  }

  private setEventText(text: string) {
    this.lastEventText = text;
    this.eventClearAt = performance.now() + 2600;
  }

  private triggerVictory() {
    if (this.victorySent) return;
    this.victorySent = true;
    this.status = 'victory';
    soundEngine.playVictory();
    const stars =
      this.elapsedSec <= this.parTimeSec * 0.8
        ? 3
        : this.elapsedSec <= this.parTimeSec * 1.35
          ? 2
          : 1;
    const relicsCollected =
      this.worldId === 'aurelia' || this.worldId === 'horizon'
        ? this.relics.filter((r) => r.collected).length
        : this.worldId === 'obsidian'
          ? this.shrines.filter((s) => s.ignited).length
          : 0;
    this.callbacks.onVictory({
      worldId: this.worldId,
      levelId: this.levelId,
      score: this.score,
      elapsedSec: this.elapsedSec,
      stars,
      relicsCollected,
      distanceM: Math.round(this.distanceTraveled),
    });
    this.pushHudSnapshot(true);
  }

  // ---- Public Control API ----

  public setPaused(paused: boolean) {
    if (this.status === 'victory') return;
    this.status = paused ? 'paused' : 'playing';
    this.pushHudSnapshot(true);
  }

  public restartLevel() {
    this.preCollectedIds.clear();
    this.buildWorld(this.worldId, this.levelId);
    this.pushHudSnapshot(true);
  }

  public loadWorldLevel(worldId: WorldId, levelId: string, preCollectedIds?: string[]) {
    this.worldId = worldId;
    this.levelId = levelId;
    this.preCollectedIds = new Set(preCollectedIds ?? []);
    this.buildWorld(worldId, levelId);
    this.pushHudSnapshot(true);
  }

  public updateSettings(next: GameSettings) {
    this.settings = { ...next };
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    const dprCap = this.settings.graphics === 'high' ? 2 : this.settings.graphics === 'medium' ? 1.5 : 1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphics !== 'low';
    this.keyLight.castShadow = this.renderer.shadowMap.enabled;
  }

  public setSuitHex(hex: string) {
    this.suitHex = hex;
    this.playerRig.accentMat.color.set(hex);
    this.playerRig.accentMat.emissive.set(hex);
  }

  public setVirtualMove(dx: number, dy: number) {
    this.virtualMoveX = Math.max(-1, Math.min(1, dx));
    this.virtualMoveY = Math.max(-1, Math.min(1, dy));
  }

  public setSprint(active: boolean) {
    this.sprintActive = active;
  }

  public lookBy(dx: number, dy: number) {
    const sens = this.settings.sensitivity * 0.0055;
    this.camYaw -= dx * sens;
    const inv = this.settings.invertY ? -1 : 1;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * inv, 0.14, 1.18);
  }

  public triggerJump() {
    if (this.status !== 'playing') return;
    if (this.grounded) {
      this.playerVy = 9.2;
      this.grounded = false;
      soundEngine.playJump();
    }
  }

  public triggerInteract() {
    if (this.status !== 'playing') return;

    if (this.worldId === 'astral') {
      let closest: PrismEntity | null = null;
      let best = 6.2;
      for (const p of this.prisms) {
        const d = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
        if (d < best) {
          best = d;
          closest = p;
        }
      }
      if (closest) {
        this.rotatePrism(closest);
      } else {
        this.setEventText('Step closer to a prism monolith to rotate it.');
      }
      return;
    }

    if (this.worldId === 'obsidian') {
      for (const s of this.shrines) {
        if (!s.ignited && Math.hypot(s.x - this.playerX, s.z - this.playerZ) < 4.5) {
          this.igniteShrine(s);
          return;
        }
      }
      this.setEventText('Approach a crystal shrine to ignite it.');
      return;
    }

    if (this.worldId === 'kinetic') {
      this.spawnProp(this.selectedProp);
      return;
    }

    // Horizon / Aurelia: trigger ping wave
    this.triggerPulse();
  }

  public triggerPulse() {
    if (this.status !== 'playing') return;
    soundEngine.playPulse();
    const colorHex = new THREE.Color(this.suitHex).getHex();
    this.spawnPingWave(this.playerX, this.playerY, this.playerZ, colorHex);
    this.callbacks.onPulseShared?.(this.playerX, this.playerY, this.playerZ);

    if (this.worldId === 'kinetic') {
      let hitCount = 0;
      for (const b of this.physicsBodies) {
        const dx = b.x - this.playerX;
        const dz = b.z - this.playerZ;
        const dy = b.y - (this.playerY + 0.8);
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 14 && dist > 0.1) {
          const force = (1 - dist / 14) * 20 / b.mass;
          b.vx += (dx / dist) * force;
          b.vy += 4.5 * (1 - dist / 14);
          b.vz += (dz / dist) * force;
          b.vrx += (dz / dist) * 5;
          b.vrz -= (dx / dist) * 5;
          hitCount++;
        }
      }
      this.setEventText(hitCount > 0 ? `Impulse pushed ${hitCount} objects` : 'Impulse wave emitted');
    } else if (this.worldId === 'horizon') {
      this.setEventText('Beacon ping sent to squad');
    }
  }

  public setSelectedProp(type: SandboxPropType) {
    this.selectedProp = type;
    this.pushHudSnapshot(true);
  }

  public spawnProp(type: SandboxPropType = this.selectedProp) {
    if (this.worldId !== 'kinetic' || this.status !== 'playing') return;
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);
    const x = this.playerX + fx * 3.8;
    const y = this.playerY + 2.8;
    const z = this.playerZ + fz * 3.8;
    const vx = fx * 9.5;
    const vy = 3.2;
    const vz = fz * 9.5;
    this.spawnPhysicsBody(type, x, y, z, vx, vy, vz, false);
    this.sandboxSpawned += 1;
    this.score += 25;
    soundEngine.playSpawn();
    this.callbacks.onSandboxSpawnShared?.(type, x, y, z, vx, vy, vz);
    this.setEventText(`Launched ${type}`);

    if (this.levelId === 'kinetic-3' && this.sandboxSpawned >= this.targetCount && !this.victorySent) {
      this.triggerVictory();
    }
  }

  public setSandboxGravity(g: number) {
    this.gravity = Math.max(2, Math.min(22, g));
    this.pushHudSnapshot(true);
  }

  public setSandboxBounciness(b: number) {
    this.bounciness = Math.max(0.1, Math.min(0.95, b));
    this.pushHudSnapshot(true);
  }

  public clearSandboxProps() {
    for (const b of this.physicsBodies) {
      this.worldGroup.remove(b.mesh);
    }
    this.physicsBodies = [];
    this.setEventText('Cleared terrace objects');
    this.pushHudSnapshot(true);
  }

  public toggleCameraPreset() {
    this.camPreset = (this.camPreset + 1) % 3;
    this.camDist = this.camPreset === 0 ? 11.5 : this.camPreset === 1 ? 19.5 : 6.8;
    this.camPitch = this.camPreset === 1 ? 0.62 : this.camPreset === 2 ? 0.28 : 0.42;
    this.setEventText(this.camPreset === 0 ? 'Standard camera' : this.camPreset === 1 ? 'Wide vista camera' : 'Close camera');
  }

  public resetPlayer() {
    this.playerX = 0;
    this.playerZ = this.worldId === 'aurelia' ? 18 : 12;
    this.playerY = Math.max(0, this.groundHeightAt(this.playerX, this.playerZ));
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
  }

  // ---- Multiplayer Sync Methods ----

  public syncRemotePlayers(players: RemotePlayerState[], selfId: string | null) {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (selfId && p.id === selfId) continue;
      activeIds.add(p.id);
      if (!this.remoteAvatars.has(p.id)) {
        const rig = createExplorerAvatar(p.suitHex, this.shadowTex);
        const tag = createNameTagSprite(p.callsign, p.suitHex);
        tag.position.set(0, 2.75, 0);
        rig.root.add(tag);
        rig.root.position.set(p.x, p.y, p.z);
        this.remoteGroup.add(rig.root);
        this.remoteAvatars.set(p.id, {
          rig,
          tag,
          targetX: p.x,
          targetY: p.y,
          targetZ: p.z,
          targetYaw: p.yaw,
          speed: p.speed,
          curX: p.x,
          curY: p.y,
          curZ: p.z,
          curYaw: p.yaw,
        });
      }
    }
    for (const [id, entry] of this.remoteAvatars.entries()) {
      if (!activeIds.has(id)) {
        this.remoteGroup.remove(entry.rig.root);
        this.remoteAvatars.delete(id);
      }
    }
  }

  public updateRemotePosition(id: string, x: number, y: number, z: number, yaw: number, speed: number) {
    const entry = this.remoteAvatars.get(id);
    if (!entry) return;
    entry.targetX = x;
    entry.targetY = y;
    entry.targetZ = z;
    entry.targetYaw = yaw;
    entry.speed = speed;
  }

  public handleRemotePing(x: number, y: number, z: number, colorHex: string, callsign: string) {
    this.spawnPingWave(x, y, z, new THREE.Color(colorHex).getHex());
    soundEngine.playPing();
    this.setEventText(`${callsign} pinged a beacon`);
  }

  public handleRemoteRelic(relicId: string, by: string) {
    const relic = this.relics.find((r) => r.id === relicId);
    if (!relic || relic.collected) return;
    relic.collected = true;
    relic.mesh.visible = false;
    this.score += 100;
    this.spawnBurst(relic.x, relic.y, relic.z, 0x38bdf8, 12);
    this.setEventText(`${by} collected a relic`);
    if (this.relics.every((r) => r.collected) && !this.victorySent) {
      this.triggerVictory();
    }
  }

  public handleRemoteSandboxSpawn(
    propType: SandboxPropType,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
  ) {
    this.spawnPhysicsBody(propType, x, y, z, vx, vy, vz, false);
  }

  public handleRemotePulse(x: number, y: number, z: number) {
    this.spawnPingWave(x, y, z, 0x38bdf8);
    if (this.worldId === 'kinetic') {
      for (const b of this.physicsBodies) {
        const dx = b.x - x;
        const dz = b.z - z;
        const dist = Math.hypot(dx, b.y - y, dz);
        if (dist < 14 && dist > 0.1) {
          const force = (1 - dist / 14) * 16 / b.mass;
          b.vx += (dx / dist) * force;
          b.vy += 3.5 * (1 - dist / 14);
          b.vz += (dz / dist) * force;
        }
      }
    }
  }

  private rotatePrism(prism: PrismEntity) {
    prism.dirIndex = (prism.dirIndex + 1) % 4;
    this.puzzleMoves += 1;
    this.applyPrismVisualRotation(prism);
    soundEngine.playRotate();
    this.spawnBurst(prism.x, 1.8, prism.z, 0x38bdf8, 8);
    this.recomputeBeams();
  }

  private igniteShrine(shrine: ShrineEntity) {
    if (shrine.ignited) return;
    shrine.ignited = true;
    shrine.crystalMat.color.setHex(0xfbbf24);
    shrine.crystalMat.emissive.setHex(0xf59e0b);
    shrine.crystalMat.emissiveIntensity = 2.2;
    shrine.pointLight.color.setHex(0xf59e0b);
    shrine.pointLight.intensity = 2.6;
    shrine.beam.visible = true;
    this.score += 150;
    soundEngine.playShrine();
    this.spawnBurst(shrine.x, shrine.y + 2.4, shrine.z, 0xf59e0b, 18);
    this.setEventText('Crystal shrine ignited');
    if (this.shrines.filter((s) => s.ignited).length >= this.targetCount) {
      this.triggerVictory();
    }
  }

  // ---- Input & Lifecycle ----

  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys[e.code] = true;
    soundEngine.unlock();

    if (e.code === 'Space' && !e.repeat) this.triggerJump();
    if (e.code === 'KeyE' && !e.repeat) this.triggerInteract();
    if (e.code === 'KeyF' && !e.repeat) this.triggerPulse();
    if (e.code === 'KeyC' && !e.repeat) this.toggleCameraPreset();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    soundEngine.unlock();
    this.draggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.draggingLook || this.status !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.lookBy(dx, dy);
  };

  private onPointerUp = (e: PointerEvent) => {
    const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    this.draggingLook = false;
    // Short tap/click on prism in Astral Sanctum rotates it directly
    if (moved < 6 && this.worldId === 'astral' && this.status === 'playing') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const targets = this.prisms.map((p) => p.hitBox);
      const hits = this.raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.prismId;
        const found = this.prisms.find((p) => p.id === id);
        if (found) this.rotatePrism(found);
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.012, 5.5, 24);
  };

  private onResize = () => {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: true });
    el.addEventListener('webglcontextlost', this.onContextLost);
  }

  private snapCamera() {
    const cx = this.playerX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const cy = this.playerY + 2.0 + Math.sin(this.camPitch) * this.camDist;
    const cz = this.playerZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.playerX, this.playerY + 1.5, this.playerZ);
  }

  private stepSimulation(dt: number, elapsedMs: number) {
    // Animate world ambience even when paused? Only animate active gameplay
    if (this.status !== 'playing') return;

    this.elapsedSec += dt;

    // Input direction
    let ix = this.virtualMoveX;
    let iz = this.virtualMoveY;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) iz -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) iz += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;

    const inputLen = Math.hypot(ix, iz);
    if (inputLen > 1) {
      ix /= inputLen;
      iz /= inputLen;
    }

    const wantsSprint = this.sprintActive || Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const isBoosting = wantsSprint && inputLen > 0.1 && this.stamina > 2;
    if (isBoosting) {
      this.stamina = Math.max(0, this.stamina - dt * 28);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 22);
    }

    // Camera-relative movement basis
    _forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    _right.set(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    _vA.set(0, 0, 0);
    _vA.addScaledVector(_forward, -iz);
    _vA.addScaledVector(_right, ix);

    const maxSpeed = isBoosting ? 13.5 : 8.2;
    const targetVx = _vA.x * maxSpeed;
    const targetVz = _vA.z * maxSpeed;
    this.playerVx = THREE.MathUtils.damp(this.playerVx, targetVx, 11, dt);
    this.playerVz = THREE.MathUtils.damp(this.playerVz, targetVz, 11, dt);

    const prevX = this.playerX;
    const prevZ = this.playerZ;
    this.playerX += this.playerVx * dt;
    this.playerZ += this.playerVz * dt;

    // World bounds keep players smoothly inside outdoor perimeters
    if (this.worldId === 'aurelia') {
      const r = Math.hypot(this.playerX, this.playerZ);
      if (r > 43) {
        this.playerX = (this.playerX / r) * 43;
        this.playerZ = (this.playerZ / r) * 43;
      }
      // Keep out of beacon spire center
      if (r < 4.5 && r > 0.01) {
        this.playerX = (this.playerX / r) * 4.5;
        this.playerZ = (this.playerZ / r) * 4.5;
      }
    } else if (this.worldId === 'kinetic') {
      this.playerX = THREE.MathUtils.clamp(this.playerX, -25.8, 25.8);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -25.8, 25.8);
    } else if (this.worldId === 'astral') {
      this.playerX = THREE.MathUtils.clamp(this.playerX, -15.6, 15.6);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -15.6, 15.6);
    } else if (this.worldId === 'horizon') {
      const r = Math.hypot(this.playerX, this.playerZ);
      if (r > 32) {
        this.playerX = (this.playerX / r) * 32;
        this.playerZ = (this.playerZ / r) * 32;
      }
      if (r < 3.6 && r > 0.01) {
        this.playerX = (this.playerX / r) * 3.6;
        this.playerZ = (this.playerZ / r) * 3.6;
      }
    } else if (this.worldId === 'obsidian') {
      this.playerX = THREE.MathUtils.clamp(this.playerX, -30, 30);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -30, 30);
    }

    const horizSpeed = Math.hypot(this.playerVx, this.playerVz);
    this.distanceTraveled += Math.hypot(this.playerX - prevX, this.playerZ - prevZ);

    // Gravity & ground landing
    const groundY = this.groundHeightAt(this.playerX, this.playerZ);
    const wasGrounded = this.grounded;
    this.playerVy -= 23.5 * dt;
    this.playerY += this.playerVy * dt;

    if (this.playerY <= groundY) {
      this.playerY = groundY;
      if (!wasGrounded && this.playerVy < -5) {
        soundEngine.playLand();
      }
      this.playerVy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Volcanic lava fall respawn
    if (this.worldId === 'obsidian' && this.playerY < -2.6) {
      this.resetPlayer();
      this.setEventText('Returned to central bridge');
    }

    // Smooth avatar yaw facing movement direction
    if (horizSpeed > 0.4) {
      const desiredYaw = Math.atan2(this.playerVx, this.playerVz);
      let diff = desiredYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);
    }

    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Articulated limb swing
    if (horizSpeed > 0.35 && this.grounded) {
      this.runPhase += dt * (isBoosting ? 14 : 9.5);
      const swing = Math.min(0.68, horizSpeed * 0.068);
      this.playerRig.leftLeg.rotation.x = Math.sin(this.runPhase) * swing;
      this.playerRig.rightLeg.rotation.x = -Math.sin(this.runPhase) * swing;
      this.playerRig.leftArm.rotation.x = -Math.sin(this.runPhase) * swing * 0.8;
      this.playerRig.rightArm.rotation.x = Math.sin(this.runPhase) * swing * 0.8;
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, this.grounded ? 0 : 0.35, 10, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, this.grounded ? 0 : -0.35, 10, dt);
      this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, 0, 10, dt);
      this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, 0, 10, dt);
    }

    const boostScale = isBoosting || !this.grounded ? 1.8 : 0.9;
    this.playerRig.thrusterLeft.scale.y = THREE.MathUtils.damp(this.playerRig.thrusterLeft.scale.y, boostScale, 12, dt);
    this.playerRig.thrusterRight.scale.y = THREE.MathUtils.damp(this.playerRig.thrusterRight.scale.y, boostScale, 12, dt);

    // Smooth camera follow + FOV boost cue
    const desiredFov = this.settings.fov + (isBoosting ? 6.5 : 0);
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, desiredFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    _vB.set(
      this.playerX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
      Math.max(this.playerY + 1.8, this.playerY + 2.0 + Math.sin(this.camPitch) * this.camDist),
      this.playerZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
    );
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _vB.x, 10, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _vB.y, 10, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _vB.z, 10, dt);
    _vC.set(this.playerX, this.playerY + 1.5, this.playerZ);
    this.camera.lookAt(_vC);

    // Animate collectibles & beacon crowns
    const t = elapsedMs * 0.001;
    for (const r of this.beaconRotators) {
      r.rotation.y += dt * 0.65;
      r.rotation.z += dt * 0.25;
    }
    for (const puff of this.cloudPuffs) {
      puff.position.x += Math.sin(t * 0.1 + puff.position.z * 0.05) * dt * 0.25;
    }
    if (this.waterMesh && this.worldId === 'aurelia') {
      this.waterMesh.position.y = -1.15 + Math.sin(t * 0.9) * 0.08;
    }
    if (this.embers) {
      const attr = this.embers.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let ey = attr.getY(i) + dt * 1.4;
        if (ey > 16) ey = -2.5;
        attr.setY(i, ey);
      }
      attr.needsUpdate = true;
    }

    // Relic bob + pickup check
    for (const relic of this.relics) {
      if (relic.collected) continue;
      relic.mesh.position.y = relic.baseY + Math.sin(t * 2.1 + relic.phase) * 0.25;
      const ra = relic.mesh.userData.ringA as THREE.Object3D | undefined;
      const rb = relic.mesh.userData.ringB as THREE.Object3D | undefined;
      const core = relic.mesh.userData.core as THREE.Object3D | undefined;
      if (ra) ra.rotation.y += dt * 1.4;
      if (rb) rb.rotation.x += dt * 1.1;
      if (core) core.rotation.y -= dt * 1.6;

      if (Math.hypot(relic.x - this.playerX, relic.z - this.playerZ) < 2.1 && Math.abs(relic.y - (this.playerY + 1.0)) < 2.8) {
        relic.collected = true;
        relic.mesh.visible = false;
        this.score += 100;
        soundEngine.playRelic();
        this.spawnBurst(relic.x, relic.y, relic.z, this.worldId === 'horizon' ? 0x38bdf8 : 0xf59e0b, 14);
        this.callbacks.onRelicCollectShared?.(relic.id);
        this.setEventText('Solar relic collected');
        if (this.relics.every((r) => r.collected)) {
          this.triggerVictory();
        }
      }
    }

    // Obsidian shrines auto-ignite when close
    for (const s of this.shrines) {
      const crystal = s.group.getObjectByName('shrineCrystal');
      if (crystal) {
        crystal.rotation.y += dt * (s.ignited ? 1.8 : 0.7);
        crystal.position.y = 2.45 + Math.sin(t * 2.2 + s.x) * 0.14;
      }
      if (!s.ignited && Math.hypot(s.x - this.playerX, s.z - this.playerZ) < 2.9) {
        this.igniteShrine(s);
      }
    }

    // Sandbox rigid body simulation
    if (this.worldId === 'kinetic') {
      this.stepPhysics(dt);
    }

    // Update FX particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.fxGroup.remove(p.mesh);
        this.burstParticles.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(1 - p.life / p.maxLife);
    }

    for (let i = this.pingWaves.length - 1; i >= 0; i--) {
      const w = this.pingWaves[i];
      w.life += dt;
      if (w.life >= w.maxLife) {
        this.fxGroup.remove(w.mesh);
        w.mesh.geometry.dispose();
        (w.mesh.material as THREE.Material).dispose();
        this.pingWaves.splice(i, 1);
        continue;
      }
      const prog = w.life / w.maxLife;
      w.mesh.scale.setScalar(1 + prog * 18);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.85;
    }

    // Smooth remote player avatars
    for (const entry of this.remoteAvatars.values()) {
      entry.curX = THREE.MathUtils.damp(entry.curX, entry.targetX, 12, dt);
      entry.curY = THREE.MathUtils.damp(entry.curY, entry.targetY, 12, dt);
      entry.curZ = THREE.MathUtils.damp(entry.curZ, entry.targetZ, 12, dt);
      let dYaw = entry.targetYaw - entry.curYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      entry.curYaw += dYaw * Math.min(1, dt * 10);
      entry.rig.root.position.set(entry.curX, entry.curY, entry.curZ);
      entry.rig.root.rotation.y = entry.curYaw;
      const swing = entry.speed > 0.5 ? Math.sin(t * 10) * 0.48 : 0;
      entry.rig.leftLeg.rotation.x = swing;
      entry.rig.rightLeg.rotation.x = -swing;
      entry.rig.leftArm.rotation.x = -swing * 0.7;
      entry.rig.rightArm.rotation.x = swing * 0.7;
    }

    // Broadcast local movement at ~15Hz
    if (this.callbacks.onPlayerMove && elapsedMs - this.lastMoveSendAt > 66) {
      this.lastMoveSendAt = elapsedMs;
      this.callbacks.onPlayerMove(this.playerX, this.playerY, this.playerZ, this.playerYaw, horizSpeed);
    }

    if (this.lastEventText && elapsedMs > this.eventClearAt) {
      this.lastEventText = null;
    }
  }

  private stepPhysics(dt: number) {
    const g = this.gravity;
    const e = this.bounciness;
    const bodies = this.physicsBodies;

    for (const b of bodies) {
      b.vy -= g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.rx += b.vrx * dt;
      b.rz += b.vrz * dt;

      // Floor collision
      if (b.y - b.halfHeight < 0) {
        b.y = b.halfHeight;
        if (Math.abs(b.vy) > 2.2) {
          soundEngine.playImpact(Math.min(1, Math.abs(b.vy) / 14));
        }
        b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * e : 0;
        b.vx *= Math.max(0, 1 - dt * 2.2);
        b.vz *= Math.max(0, 1 - dt * 2.2);
        b.vrx *= Math.max(0, 1 - dt * 3.0);
        b.vrz *= Math.max(0, 1 - dt * 3.0);
      }

      // Perimeter curb bounds
      if (b.x < -26.2 + b.radius) {
        b.x = -26.2 + b.radius;
        b.vx = Math.abs(b.vx) * e;
      } else if (b.x > 26.2 - b.radius) {
        b.x = 26.2 - b.radius;
        b.vx = -Math.abs(b.vx) * e;
      }
      if (b.z < -26.2 + b.radius) {
        b.z = -26.2 + b.radius;
        b.vz = Math.abs(b.vz) * e;
      } else if (b.z > 26.2 - b.radius) {
        b.z = 26.2 - b.radius;
        b.vz = -Math.abs(b.vz) * e;
      }

      // Player pushing objects smoothly
      const pdx = b.x - this.playerX;
      const pdz = b.z - this.playerZ;
      const pDist = Math.hypot(pdx, pdz);
      const minP = b.radius + 0.65;
      if (pDist < minP && pDist > 0.001 && b.y - b.halfHeight < this.playerY + 1.8) {
        const nx = pdx / pDist;
        const nz = pdz / pDist;
        const overlap = minP - pDist;
        b.x += nx * overlap;
        b.z += nz * overlap;
        const push = Math.max(3.5, Math.hypot(this.playerVx, this.playerVz)) * 0.9 / b.mass;
        b.vx += nx * push * dt * 8;
        b.vz += nz * push * dt * 8;
      }
    }

    // Simple pairwise sphere/box impulse collision
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const minDist = a.radius + b.radius;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap * 0.4;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap * 0.4;
          b.z += nz * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const rvz = b.vz - a.vz;
          const velAlong = rvx * nx + rvy * ny + rvz * nz;
          if (velAlong < 0) {
            const imp = (-(1 + e) * velAlong) / (1 / a.mass + 1 / b.mass);
            a.vx -= (imp / a.mass) * nx;
            a.vy -= (imp / a.mass) * ny;
            a.vz -= (imp / a.mass) * nz;
            b.vx += (imp / b.mass) * nx;
            b.vy += (imp / b.mass) * ny;
            b.vz += (imp / b.mass) * nz;
            if (Math.abs(velAlong) > 2.8) {
              soundEngine.playImpact(Math.min(0.8, Math.abs(velAlong) / 14));
            }
          }
        }
      }
    }

    // Track pin topples for objective
    let toppledPins = 0;
    for (const b of bodies) {
      b.mesh.position.set(b.x, b.y, b.z);
      if (b.type === 'sphere') {
        b.mesh.rotation.x += b.vz * dt * 1.1;
        b.mesh.rotation.z -= b.vx * dt * 1.1;
      } else {
        b.mesh.rotation.set(b.rx, 0, b.rz);
      }
      if (b.isPin) {
        if (Math.hypot(b.vx, b.vz) > 2.5 || b.y > b.initialY + 0.9 || Math.abs(b.x) > 6.5 || Math.abs(b.z + 8) > 3.5) {
          b.toppled = true;
        }
        if (b.toppled) toppledPins++;
      }
    }

    if (this.levelId !== 'kinetic-3' && toppledPins >= this.targetCount && this.targetCount > 0 && !this.victorySent) {
      this.score += toppledPins * 100;
      this.triggerVictory();
    }
  }

  private getHudSnapshot(): HudSnapshot {
    let progressCurrent = 0;
    let interactPrompt: string | null = null;
    let nearestTargetDirDeg: number | null = null;
    let nearestTargetDist: number | null = null;

    const findNearest = (items: Array<{ x: number; z: number }>) => {
      let bestDist = Infinity;
      let bestItem: { x: number; z: number } | null = null;
      for (const it of items) {
        const d = Math.hypot(it.x - this.playerX, it.z - this.playerZ);
        if (d < bestDist) {
          bestDist = d;
          bestItem = it;
        }
      }
      if (bestItem) {
        nearestTargetDist = Math.round(bestDist);
        const angleTo = Math.atan2(bestItem.x - this.playerX, bestItem.z - this.playerZ);
        let rel = ((angleTo - this.camYaw) * 180) / Math.PI;
        while (rel > 180) rel -= 360;
        while (rel < -180) rel += 360;
        nearestTargetDirDeg = rel;
      }
    };

    if (this.worldId === 'aurelia' || this.worldId === 'horizon') {
      const rem = this.relics.filter((r) => !r.collected);
      progressCurrent = this.relics.length - rem.length;
      findNearest(rem);
    } else if (this.worldId === 'obsidian') {
      const rem = this.shrines.filter((s) => !s.ignited);
      progressCurrent = this.shrines.length - rem.length;
      findNearest(rem);
      for (const s of rem) {
        if (Math.hypot(s.x - this.playerX, s.z - this.playerZ) < 4.5) {
          interactPrompt = 'Ignite shrine (E)';
          break;
        }
      }
    } else if (this.worldId === 'astral') {
      progressCurrent = this.receivers.filter((r) => r.powered).length;
      for (const p of this.prisms) {
        if (Math.hypot(p.x - this.playerX, p.z - this.playerZ) < 5.6) {
          interactPrompt = 'Rotate prism (E or Tap)';
          break;
        }
      }
      findNearest(this.receivers.filter((r) => !r.powered));
    } else if (this.worldId === 'kinetic') {
      progressCurrent =
        this.levelId === 'kinetic-3'
          ? this.sandboxSpawned
          : this.physicsBodies.filter((b) => b.isPin && b.toppled).length;
      interactPrompt = `Launch ${this.selectedProp} (E)`;
    }

    const headingDeg = (((this.camYaw * 180) / Math.PI) % 360 + 360) % 360;

    return {
      worldId: this.worldId,
      levelId: this.levelId,
      levelTitle: this.levelTitle,
      objectiveText: this.objectiveLabel,
      progressCurrent,
      progressTarget: this.targetCount,
      score: this.score,
      elapsedSec: this.elapsedSec,
      stamina: Math.round(this.stamina),
      speed: Math.round(Math.hypot(this.playerVx, this.playerVz) * 10) / 10,
      fps: this.currentFps,
      coords: {
        x: Math.round(this.playerX),
        y: Math.round(this.playerY),
        z: Math.round(this.playerZ),
      },
      headingDeg,
      timeOfDay: this.timeOfDay,
      status: this.status,
      interactPrompt,
      lastEventText: this.lastEventText,
      nearestTargetDirDeg,
      nearestTargetDist,
      puzzleMoves: this.worldId === 'astral' ? this.puzzleMoves : undefined,
      multiplayerCount: this.remoteAvatars.size > 0 ? this.remoteAvatars.size + 1 : undefined,
      activeBoost: this.sprintActive || Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']),
      sandbox:
        this.worldId === 'kinetic'
          ? {
              gravity: this.gravity,
              bounciness: this.bounciness,
              objectCount: this.physicsBodies.length,
              selectedProp: this.selectedProp,
            }
          : undefined,
    };
  }

  private pushHudSnapshot(force = false) {
    if (!force && this.hudTimer < 0.08) return;
    this.hudTimer = 0;
    this.callbacks.onHudUpdate(this.getHudSnapshot());
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (sync) gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync && gl.deleteSync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.stepSimulation(dt, now);
    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    this.pushHudSnapshot(false);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('wheel', this.onWheel);
    el.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearGroup(this.worldGroup);
    this.clearGroup(this.fxGroup);
    this.clearGroup(this.remoteGroup);
    this.shadowTex.dispose();
    this.woodTex.dispose();
    this.steelMat.dispose();
    this.basaltPropMat.dispose();
    this.brassPropMat.dispose();
    this.oakMat.dispose();
    this.pinMat.dispose();
    this.renderer.dispose();
    if (el.parentNode === this.container) {
      this.container.removeChild(el);
    }
  }
}
