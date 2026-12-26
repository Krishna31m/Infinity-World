import * as THREE from 'three';

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createNoiseTexture(
  options: {
    size?: number;
    baseHex: string;
    grainHexA: string;
    grainHexB: string;
    repeat?: [number, number];
    gridLines?: number;
    gridAlpha?: number;
    seed?: number;
    anisotropy?: number;
  },
): THREE.CanvasTexture {
  const size = options.size ?? 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(options.seed ?? 42);

  ctx.fillStyle = options.baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 5;
    ctx.globalAlpha = 0.04 + rand() * 0.09;
    ctx.fillStyle = rand() > 0.5 ? options.grainHexA : options.grainHexB;
    ctx.fillRect(x, y, r, r);
  }

  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 18 + rand() * 70;
    const h = 4 + rand() * 16;
    ctx.globalAlpha = 0.03 + rand() * 0.05;
    ctx.fillStyle = rand() > 0.5 ? options.grainHexA : options.grainHexB;
    ctx.fillRect(x, y, w, h);
  }

  if (options.gridLines && options.gridLines > 0) {
    ctx.globalAlpha = options.gridAlpha ?? 0.18;
    ctx.strokeStyle = options.grainHexB;
    ctx.lineWidth = 2;
    const step = size / options.gridLines;
    for (let i = 0; i <= options.gridLines; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (options.repeat) tex.repeat.set(options.repeat[0], options.repeat[1]);
  tex.anisotropy = options.anisotropy ?? 4;
  return tex;
}

export function createWoodCrateTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(77);

  ctx.fillStyle = '#9C6F44';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6; i++) {
    const y = (i / 6) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(65,38,18,0.16)' : 'rgba(255,220,175,0.08)';
    ctx.fillRect(0, y, size, size / 6);
    ctx.fillStyle = 'rgba(40,22,10,0.45)';
    ctx.fillRect(0, y, size, 2);
  }

  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(55,32,14,0.12)' : 'rgba(235,190,130,0.08)';
    ctx.fillRect(rand() * size, rand() * size, 20 + rand() * 48, 2);
  }

  ctx.strokeStyle = '#5C3A1E';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, size - 18, size - 18);

  ctx.beginPath();
  ctx.moveTo(18, 18);
  ctx.lineTo(size - 18, size - 18);
  ctx.strokeStyle = 'rgba(72,44,20,0.75)';
  ctx.lineWidth = 12;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createNameTagSprite(label: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(11, 15, 20, 0.82)';
  ctx.beginPath();
  ctx.roundRect(18, 12, 220, 40, 20);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#F4F6F9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.6, 1);
  return sprite;
}

export interface AvatarRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  thrusterLeft: THREE.Mesh;
  thrusterRight: THREE.Mesh;
  accentMat: THREE.MeshStandardMaterial;
}

export function createExplorerAvatar(accentHex: string, shadowTex: THREE.Texture): AvatarRig {
  const root = new THREE.Group();

  const suitDark = new THREE.MeshStandardMaterial({
    color: 0x26303d,
    roughness: 0.72,
    metalness: 0.18,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xd9e0e8,
    roughness: 0.32,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.28,
    metalness: 0.45,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.18,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    roughness: 0.08,
    metalness: 0.9,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });

  // Contact shadow disc
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Legs
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.19, 0.85, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.26), suitDark);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    leg.add(thigh);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.24), plateMat);
    shin.position.y = -0.58;
    shin.castShadow = true;
    leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.36), suitDark);
    boot.position.set(0, -0.78, 0.06);
    boot.castShadow = true;
    leg.add(boot);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  // Torso
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.34), suitDark);
  pelvis.position.y = 0.92;
  pelvis.castShadow = true;
  root.add(pelvis);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.38), plateMat);
  chest.position.y = 1.28;
  chest.castShadow = true;
  root.add(chest);

  const chestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.42), accentMat);
  chestTrim.position.y = 1.38;
  root.add(chestTrim);

  // Backpack & twin thrusters
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.24), suitDark);
  pack.position.set(0, 1.3, -0.28);
  pack.castShadow = true;
  root.add(pack);

  const thrusterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.6,
  });
  const thrusterLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 10), thrusterMat);
  thrusterLeft.position.set(-0.14, 1.02, -0.3);
  const thrusterRight = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 10), thrusterMat);
  thrusterRight.position.set(0.14, 1.02, -0.3);
  root.add(thrusterLeft, thrusterRight);

  // Shoulder pauldrons + Arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.45, 1.48, 0);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), accentMat);
    pauldron.scale.set(1, 0.78, 1);
    pauldron.castShadow = true;
    arm.add(pauldron);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.18), suitDark);
    upper.position.y = -0.22;
    upper.castShadow = true;
    arm.add(upper);
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.16), plateMat);
    glove.position.y = -0.5;
    glove.castShadow = true;
    arm.add(glove);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  root.add(leftArm, rightArm);

  // Helmet
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), plateMat);
  helmet.position.y = 1.78;
  helmet.castShadow = true;
  root.add(helmet);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.35), visorMat);
  visor.position.set(0, 1.79, 0.06);
  root.add(visor);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.28), accentMat);
  crest.position.set(0, 2.02, -0.02);
  root.add(crest);

  return { root, leftLeg, rightLeg, leftArm, rightArm, thrusterLeft, thrusterRight, accentMat };
}

export function createBeaconSpire(stoneMat: THREE.Material, brassMat: THREE.Material, glowColor: number): THREE.Group {
  const g = new THREE.Group();
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.9, 1.4, 8), stoneMat);
  base1.position.y = 0.7;
  base1.castShadow = true;
  base1.receiveShadow = true;
  g.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.6, 2.2, 8), stoneMat);
  base2.position.y = 2.5;
  base2.castShadow = true;
  base2.receiveShadow = true;
  g.add(base2);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 15, 8), stoneMat);
  shaft.position.y = 11;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  for (const ry of [6.5, 11.5, 16.5]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(ry === 6.5 ? 2.05 : ry === 11.5 ? 1.7 : 1.32, 0.16, 10, 24), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    g.add(ring);
  }

  const lantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.3, 0),
    new THREE.MeshStandardMaterial({
      color: glowColor,
      emissive: glowColor,
      emissiveIntensity: 2.0,
      roughness: 0.15,
      metalness: 0.4,
    }),
  );
  lantern.position.y = 20;
  lantern.name = 'beaconCrystal';
  g.add(lantern);

  const crown = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.1, 8, 28), brassMat);
  crown.rotation.x = Math.PI * 0.35;
  crown.position.y = 20;
  crown.name = 'beaconRing';
  g.add(crown);

  return g;
}

export function createSolarRelic(accentColor = 0xf59e0b): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.4,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 1,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xe6c07b,
    metalness: 0.9,
    roughness: 0.22,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), coreMat);
  core.castShadow = true;
  g.add(core);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 8, 28), ringMat);
  g.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.03, 8, 28), ringMat);
  ringB.rotation.x = Math.PI / 2;
  g.add(ringB);

  g.userData.ringA = ringA;
  g.userData.ringB = ringB;
  g.userData.core = core;
  return g;
}

export function createCrystalShrine(): { group: THREE.Group; crystalMat: THREE.MeshStandardMaterial; ring: THREE.Mesh; pointLight: THREE.PointLight } {
  const group = new THREE.Group();
  const basaltMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.85, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x9c7b4f, roughness: 0.35, metalness: 0.8 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.2, 0.7, 6), basaltMat);
  plinth.position.y = 0.35;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.8, 6), basaltMat);
    pillar.position.set(Math.cos(a) * 1.35, 1.7, Math.sin(a) * 1.35);
    pillar.castShadow = true;
    group.add(pillar);
  }

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.8,
    roughness: 0.18,
    metalness: 0.3,
  });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), crystalMat);
  crystal.scale.set(0.8, 1.5, 0.8);
  crystal.position.y = 2.45;
  crystal.name = 'shrineCrystal';
  group.add(crystal);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 8, 28), trimMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.75;
  group.add(ring);

  const pointLight = new THREE.PointLight(0x60a5fa, 0.8, 12, 2);
  pointLight.position.set(0, 2.8, 0);
  group.add(pointLight);

  return { group, crystalMat, ring, pointLight };
}

export function createPrismMonolith(): THREE.Group {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.45, metalness: 0.1 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a857, roughness: 0.28, metalness: 0.88 });
  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.85,
    clearcoat: 1,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.45, 16), marbleMat);
  base.position.y = 0.225;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 8, 32), brassMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.48;
  g.add(ring);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.3, 1.6), brassMat);
  frame.position.y = 1.6;
  frame.castShadow = true;
  g.add(frame);

  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.9, 1.28), mirrorMat);
  pane.position.y = 1.6;
  g.add(pane);

  // Subtle top direction chevron showing mirror facing normal (+X)
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 4), brassMat);
  cap.rotation.z = -Math.PI / 2;
  cap.position.set(0.35, 2.95, 0);
  g.add(cap);

  return g;
}

export function createPineTreeMesh(trunkMat: THREE.Material, leafMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 2.8, 7), trunkMat);
  trunk.position.y = 1.4;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const tiers = [
    { r: 2.1, h: 3.1, y: 3.2 },
    { r: 1.55, h: 2.7, y: 5.0 },
    { r: 0.95, h: 2.3, y: 6.6 },
  ];
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), leafMat);
    cone.position.y = t.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

export function createArchway(mat: THREE.Material, brassMat: THREE.Material, width = 7, height = 6.5): THREE.Group {
  const g = new THREE.Group();
  const left = new THREE.Mesh(new THREE.BoxGeometry(1.4, height, 1.4), mat);
  left.position.set(-width / 2, height / 2, 0);
  left.castShadow = true;
  left.receiveShadow = true;
  const right = left.clone();
  right.position.x = width / 2;

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 2.6, 1.2, 1.8), mat);
  lintel.position.set(0, height + 0.55, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;

  const inlay = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.16, 1.92), brassMat);
  inlay.position.set(0, height + 0.55, 0);

  g.add(left, right, lintel, inlay);
  return g;
}
