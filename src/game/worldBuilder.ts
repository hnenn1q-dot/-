import * as THREE from 'three';
import {
  createAwningTexture,
  createContactShadowTexture,
  createGrassTexture,
  createSignLabelTexture,
  createSkyDomeTexture,
  createStonePathTexture,
  createWoodTexture,
} from './textures';
import { buildNpcCharacter } from './characterBuilder';
import { ZoneId } from './types';

export interface WorldCollider {
  x: number;
  z: number;
  radius: number;
}

export interface WorldCollectible {
  id: string;
  kind: 'star' | 'coin';
  mesh: THREE.Group;
  x: number;
  z: number;
  baseY: number;
  collected: boolean;
}

export interface WorldInteractable {
  id: string;
  zoneId: ZoneId;
  kind: 'npc' | 'signboard';
  label: string;
  x: number;
  z: number;
  radius: number;
  ring: THREE.Mesh;
  waveArm?: THREE.Group;
}

export interface BuiltWorld {
  group: THREE.Group;
  colliders: WorldCollider[];
  collectibles: WorldCollectible[];
  interactables: WorldInteractable[];
  clouds: THREE.Group[];
  fountainRings: THREE.Mesh[];
  seesawBeam: THREE.Group;
  updateWorld: (dt: number, elapsed: number) => void;
}

function makeRoundedTree(
  x: number,
  z: number,
  scale: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  shadowTex: THREE.Texture,
): THREE.Group {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);

  // Soft contact shadow
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2 * scale, 3.2 * scale),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  tree.add(sh);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24 * scale, 0.36 * scale, 1.8 * scale, 12),
    trunkMat,
  );
  trunk.position.y = 0.9 * scale;
  trunk.castShadow = true;
  tree.add(trunk);

  // Soft lush multi-puff rounded canopy (ZERO blocks!)
  const puffs: [number, number, number, number][] = [
    [0, 2.35, 0, 1.15],
    [-0.72, 1.98, 0.35, 0.78],
    [0.74, 2.02, -0.2, 0.82],
    [0.2, 2.15, 0.65, 0.72],
    [-0.25, 2.1, -0.68, 0.75],
    [0, 3.0, 0.1, 0.78],
  ];
  puffs.forEach(([px, py, pz, r]) => {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(r * scale, 16, 14),
      leafMat,
    );
    puff.position.set(px * scale, py * scale, pz * scale);
    puff.castShadow = true;
    puff.receiveShadow = true;
    tree.add(puff);
  });

  return tree;
}

function makeStarMesh(goldMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const spikes = 5;
  const outer = 0.42;
  const inner = 0.2;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / spikes + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  geo.center();
  const star = new THREE.Mesh(geo, goldMat);
  star.castShadow = true;
  g.add(star);

  // Warm soft glow ring behind star
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.035, 8, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffea9a,
      transparent: true,
      opacity: 0.6,
    }),
  );
  g.add(halo);
  return g;
}

function makeCoinMesh(goldMat: THREE.Material, peachMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.09, 20),
    goldMat,
  );
  coin.rotation.x = Math.PI / 2;
  coin.castShadow = true;
  g.add(coin);

  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.11, 16),
    peachMat,
  );
  inner.rotation.x = Math.PI / 2;
  g.add(inner);
  return g;
}

function makeLanternPost(
  x: number,
  z: number,
  brownMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const post = new THREE.Group();
  post.position.set(x, 0, z);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.11, 2.8, 12),
    brownMat,
  );
  pole.position.y = 1.4;
  pole.castShadow = true;
  post.add(pole);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.26, 0.24, 14),
    brownMat,
  );
  base.position.y = 0.12;
  post.add(base);

  const arm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.055, 0.55, 6, 10),
    brownMat,
  );
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.26, 2.75, 0);
  post.add(arm);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), glowMat);
  bulb.position.set(0.48, 2.52, 0);
  post.add(bulb);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.22, 12),
    brownMat,
  );
  cap.position.set(0.48, 2.78, 0);
  post.add(cap);
  return post;
}

function makeZoneSign(
  x: number,
  z: number,
  rotY: number,
  title: string,
  subtitle: string,
  woodMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.12, 1.85, 12),
    woodMat,
  );
  post.position.y = 0.92;
  post.castShadow = true;
  g.add(post);

  const tex = createSignLabelTexture(title, subtitle);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.88, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x6b3f24, roughness: 0.72 }),
  );
  board.position.y = 1.9;
  board.castShadow = true;
  g.add(board);

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(2.26, 0.8),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
  face.position.set(0, 1.9, 0.068);
  g.add(face);

  const backFace = face.clone();
  backFace.position.z = -0.068;
  backFace.rotation.y = Math.PI;
  g.add(backFace);

  return g;
}

function makeInteractRing(x: number, z: number, color = 0xf5b942): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.4, 32),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.06, z);
  return ring;
}

export function buildMusharWorld(maxAnisotropy: number): BuiltWorld {
  const group = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const collectibles: WorldCollectible[] = [];
  const interactables: WorldInteractable[] = [];
  const clouds: THREE.Group[] = [];
  const fountainRings: THREE.Mesh[] = [];

  const grassTex = createGrassTexture(maxAnisotropy);
  const stoneTex = createStonePathTexture(maxAnisotropy);
  const woodTex = createWoodTexture(maxAnisotropy);
  const awningTex = createAwningTexture('#f49b6c', '#fff6e8', maxAnisotropy);
  const schoolAwningTex = createAwningTexture('#d89c52', '#fff7eb', maxAnisotropy);
  const shadowTex = createContactShadowTexture();

  // Palette-harmonized materials (warm chocolate, cream, peach, gold, sage)
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.94,
    metalness: 0,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.88,
    metalness: 0,
  });
  const creamWallMat = new THREE.MeshStandardMaterial({
    color: 0xfbf0de,
    roughness: 0.86,
  });
  const sandWallMat = new THREE.MeshStandardMaterial({
    color: 0xedd3b0,
    roughness: 0.88,
  });
  const chocoRoofMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a2b,
    roughness: 0.72,
  });
  const warmWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.82,
  });
  const peachMat = new THREE.MeshStandardMaterial({
    color: 0xf4a67c,
    roughness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.28,
    metalness: 0.65,
  });
  const glowWindowMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffbe55,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x7a4e30,
    roughness: 0.9,
  });
  const leafMatA = new THREE.MeshStandardMaterial({
    color: 0x7ca95c,
    roughness: 0.84,
  });
  const leafMatB = new THREE.MeshStandardMaterial({
    color: 0x90ba66,
    roughness: 0.84,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x6ec3d9,
    roughness: 0.16,
    metalness: 0.15,
    transparent: true,
    opacity: 0.86,
  });

  // ===================== SKY DOME & EXPANSIVE GROUND =====================
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(120, 32, 20),
    new THREE.MeshBasicMaterial({
      map: createSkyDomeTexture(),
      side: THREE.BackSide,
      fog: false,
    }),
  );
  group.add(skyDome);

  // Rolling ground extends far into horizon fog (never a floating box!)
  const ground = new THREE.Mesh(new THREE.CircleGeometry(115, 64), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Soft distant hill mounds around perimeter
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const dist = 46 + (i % 3) * 8;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(12 + (i % 4) * 3.5, 20, 14),
      i % 2 === 0 ? leafMatA : leafMatB,
    );
    hill.scale.set(1.6, 0.38, 1.35);
    hill.position.set(Math.cos(ang) * dist, -1.2, Math.sin(ang) * dist);
    hill.receiveShadow = true;
    group.add(hill);
  }

  // ===================== CENTRAL GOLDEN FOUNTAIN PLAZA =====================
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(8.2, 8.6, 0.08, 48),
    stoneMat,
  );
  plaza.position.y = 0.02;
  plaza.receiveShadow = true;
  group.add(plaza);

  // Decorative path spokes connecting all 6 zones seamlessly
  const zoneCenters: [number, number][] = [
    [0, 14], // home
    [-16, 4], // school
    [16, 4], // garden
    [-14, -14], // library
    [14, -14], // shop
    [0, -18], // playground
  ];
  zoneCenters.forEach(([zx, zz]) => {
    const len = Math.hypot(zx, zz);
    const angle = Math.atan2(zx, zz);
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.05, len),
      stoneMat,
    );
    road.position.set(zx * 0.5, 0.015, zz * 0.5);
    road.rotation.y = angle;
    road.receiveShadow = true;
    group.add(road);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.9, 0.06, 32),
      stoneMat,
    );
    pad.position.set(zx, 0.015, zz);
    pad.receiveShadow = true;
    group.add(pad);
  });

  // Central Fountain
  const fountainGroup = new THREE.Group();
  const fBase = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.35, 14, 36),
    sandWallMat,
  );
  fBase.rotation.x = Math.PI / 2;
  fBase.position.y = 0.32;
  fBase.castShadow = true;
  fBase.receiveShadow = true;
  fountainGroup.add(fBase);

  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.25, 2.25, 0.42, 32),
    waterMat,
  );
  fWater.position.y = 0.24;
  fountainGroup.add(fWater);

  const fPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.46, 1.85, 20),
    sandWallMat,
  );
  fPillar.position.y = 0.92;
  fPillar.castShadow = true;
  fountainGroup.add(fPillar);

  const fTopBowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 22, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    goldMat,
  );
  fTopBowl.position.y = 1.9;
  fountainGroup.add(fTopBowl);

  const fCrest = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 18, 14),
    goldMat,
  );
  fCrest.position.y = 2.15;
  fountainGroup.add(fCrest);

  for (let i = 0; i < 2; i++) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.8 + i * 0.45, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
      }),
    );
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.48;
    fountainGroup.add(r);
    fountainRings.push(r);
  }
  group.add(fountainGroup);
  colliders.push({ x: 0, z: 0, radius: 2.75 });

  // ===================== 1. HOME (المنزل) [0, 14] =====================
  const homeGroup = new THREE.Group();
  homeGroup.position.set(0, 0, 19.5);
  const hBody = new THREE.Mesh(
    new THREE.CylinderGeometry(4.0, 4.1, 3.6, 28),
    creamWallMat,
  );
  hBody.scale.set(1.3, 1, 0.95);
  hBody.position.y = 1.8;
  hBody.castShadow = true;
  hBody.receiveShadow = true;
  homeGroup.add(hBody);

  const hRoof = new THREE.Mesh(
    new THREE.ConeGeometry(5.6, 2.8, 32),
    chocoRoofMat,
  );
  hRoof.scale.set(1.1, 1, 0.85);
  hRoof.position.y = 4.9;
  hRoof.castShadow = true;
  homeGroup.add(hRoof);

  const hDoor = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.82, 1.0, 8, 16),
    warmWoodMat,
  );
  hDoor.scale.set(1, 1, 0.4);
  hDoor.position.set(0, 1.15, -3.72);
  homeGroup.add(hDoor);

  [-2.2, 2.2].forEach((wx) => {
    const win = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 16, 14),
      glowWindowMat,
    );
    win.scale.set(1, 1.1, 0.25);
    win.position.set(wx, 2.1, -3.45);
    homeGroup.add(win);
  });
  group.add(homeGroup);
  colliders.push({ x: 0, z: 19.5, radius: 4.5 });

  // Home Signboard Interactable
  const homeSignPos: [number, number] = [2.6, 13.5];
  group.add(
    makeZoneSign(
      homeSignPos[0],
      homeSignPos[1],
      Math.PI,
      'المنزل',
      'ابدأ التعلّم',
      warmWoodMat,
    ),
  );
  const homeRing = makeInteractRing(homeSignPos[0], homeSignPos[1]);
  group.add(homeRing);
  interactables.push({
    id: 'm_home',
    zoneId: 'home',
    kind: 'signboard',
    label: 'لوحة المنزل · ابدأ أول إشارة',
    x: homeSignPos[0],
    z: homeSignPos[1],
    radius: 3.1,
    ring: homeRing,
  });

  // ===================== 2. SCHOOL (المدرسة) [-16, 4] =====================
  const schoolGroup = new THREE.Group();
  schoolGroup.position.set(-21, 0, 5.5);
  schoolGroup.rotation.y = Math.PI * 0.42;

  const sBody = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 4.2, 5.2),
    creamWallMat,
  );
  sBody.position.y = 2.1;
  sBody.castShadow = true;
  sBody.receiveShadow = true;
  schoolGroup.add(sBody);

  const sTrim = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.45, 5.5),
    chocoRoofMat,
  );
  sTrim.position.y = 4.25;
  schoolGroup.add(sTrim);

  // Rounded Golden School Dome
  const sDome = new THREE.Mesh(
    new THREE.SphereGeometry(2.0, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
    goldMat,
  );
  sDome.position.y = 4.4;
  sDome.castShadow = true;
  schoolGroup.add(sDome);

  const sAwning = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.25, 1.8),
    new THREE.MeshStandardMaterial({ map: schoolAwningTex, roughness: 0.72 }),
  );
  sAwning.position.set(0, 2.75, 3.1);
  sAwning.rotation.x = 0.25;
  schoolGroup.add(sAwning);

  const sDoor = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.95, 1.0, 8, 16),
    chocoRoofMat,
  );
  sDoor.scale.set(1, 1, 0.35);
  sDoor.position.set(0, 1.25, 2.65);
  schoolGroup.add(sDoor);

  [-2.6, 2.6].forEach((wx) => {
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.3, 0.16),
      glowWindowMat,
    );
    win.position.set(wx, 2.3, 2.62);
    schoolGroup.add(win);
  });
  group.add(schoolGroup);
  colliders.push({ x: -21, z: 5.5, radius: 5.0 });

  group.add(
    makeZoneSign(-13.8, 8.2, Math.PI * 0.42, 'المدرسة', 'عالم الحروف', warmWoodMat),
  );
  const teacher = buildNpcCharacter(0x6d4227, 0xf2b24e, 0xf4c7a5, 'hijab');
  teacher.root.position.set(-15.5, 0, 4.6);
  teacher.root.rotation.y = Math.PI * 0.42;
  group.add(teacher.root);
  const schoolRing = makeInteractRing(-15.5, 4.6);
  group.add(schoolRing);
  interactables.push({
    id: 'm_school',
    zoneId: 'school',
    kind: 'npc',
    label: 'الأستاذة نورة · درس الحروف',
    x: -15.5,
    z: 4.6,
    radius: 3.3,
    ring: schoolRing,
    waveArm: teacher.waveArm,
  });

  // ===================== 3. GARDEN (الحديقة) [16, 4] =====================
  // Flower beds + cute wooden bench + Elder NPC
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const fx = 16.5 + Math.cos(ang) * 4.8;
    const fz = 4.5 + Math.sin(ang) * 4.8;
    const bed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.28, 16),
      chocoRoofMat,
    );
    bed.position.set(fx, 0.14, fz);
    group.add(bed);
    for (let j = 0; j < 4; j++) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10),
        j % 2 === 0 ? peachMat : goldMat,
      );
      fl.position.set(
        fx + Math.cos(j * 1.57) * 0.36,
        0.4,
        fz + Math.sin(j * 1.57) * 0.36,
      );
      group.add(fl);
    }
  }
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.26, 0.9),
    warmWoodMat,
  );
  bench.position.set(19.5, 0.55, 2.2);
  bench.rotation.y = -0.6;
  bench.castShadow = true;
  group.add(bench);
  group.add(makeRoundedTree(21, 7.5, 1.25, trunkMat, leafMatA, shadowTex));
  group.add(makeRoundedTree(22.5, 1.2, 1.05, trunkMat, leafMatB, shadowTex));

  group.add(
    makeZoneSign(13.2, 7.8, -Math.PI * 0.38, 'الحديقة', 'أرقام ١ إلى ٥', warmWoodMat),
  );
  const elder = buildNpcCharacter(0xf7ecd9, 0x7aa368, 0xe8b691, 'ghutra');
  elder.root.position.set(15.6, 0, 4.2);
  elder.root.rotation.y = -Math.PI * 0.45;
  group.add(elder.root);
  const gardenRing = makeInteractRing(15.6, 4.2, 0x7aa368);
  group.add(gardenRing);
  interactables.push({
    id: 'm_garden',
    zoneId: 'garden',
    kind: 'npc',
    label: 'العم سالم · أرقام الحديقة',
    x: 15.6,
    z: 4.2,
    radius: 3.3,
    ring: gardenRing,
    waveArm: elder.waveArm,
  });

  // ===================== 4. LIBRARY (المكتبة) [-14, -14] =====================
  const libGroup = new THREE.Group();
  libGroup.position.set(-18.5, 0, -18.5);
  libGroup.rotation.y = Math.PI * 0.25;
  const lBase = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.5, 3.6, 24),
    sandWallMat,
  );
  lBase.position.y = 1.8;
  lBase.castShadow = true;
  lBase.receiveShadow = true;
  libGroup.add(lBase);

  const lDome = new THREE.Mesh(
    new THREE.SphereGeometry(4.3, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.5),
    chocoRoofMat,
  );
  lDome.position.y = 3.5;
  lDome.castShadow = true;
  libGroup.add(lDome);

  const lFinial = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 14), goldMat);
  lFinial.position.y = 7.9;
  libGroup.add(lFinial);

  const lDoor = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.85, 1.0, 8, 16),
    goldMat,
  );
  lDoor.scale.set(1, 1, 0.35);
  lDoor.position.set(0, 1.2, 4.22);
  libGroup.add(lDoor);
  group.add(libGroup);
  colliders.push({ x: -18.5, z: -18.5, radius: 4.7 });

  group.add(
    makeZoneSign(-10.5, -12.5, Math.PI * 0.25, 'المكتبة', 'كنوز الكلمات', warmWoodMat),
  );
  const librarian = buildNpcCharacter(0x8a5636, 0xf5b942, 0xf4c7a5, 'hijab');
  librarian.root.position.set(-13.8, 0, -13.5);
  librarian.root.rotation.y = Math.PI * 0.22;
  group.add(librarian.root);
  const libRing = makeInteractRing(-13.8, -13.5);
  group.add(libRing);
  interactables.push({
    id: 'm_library',
    zoneId: 'library',
    kind: 'npc',
    label: 'الأمينة ليلى · كنوز المكتبة',
    x: -13.8,
    z: -13.5,
    radius: 3.3,
    ring: libRing,
    waveArm: librarian.waveArm,
  });

  // ===================== 5. SHOP (المتجر) [14, -14] =====================
  const shopGroup = new THREE.Group();
  shopGroup.position.set(18.5, 0, -18);
  shopGroup.rotation.y = -Math.PI * 0.25;

  const shBody = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 3.6, 4.8),
    creamWallMat,
  );
  shBody.position.y = 1.8;
  shBody.castShadow = true;
  shBody.receiveShadow = true;
  shopGroup.add(shBody);

  const shAwning = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.32, 2.5),
    new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.7 }),
  );
  shAwning.position.set(0, 2.85, 3.2);
  shAwning.rotation.x = 0.28;
  shAwning.castShadow = true;
  shopGroup.add(shAwning);

  const shCounter = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.0, 1.1),
    warmWoodMat,
  );
  shCounter.position.set(0, 0.5, 2.9);
  shCounter.castShadow = true;
  shopGroup.add(shCounter);

  // Cute fruit baskets on shop counter
  [-1.6, 0, 1.6].forEach((bx, i) => {
    const fCol = i === 0 ? 0xe86b52 : i === 1 ? 0xf5b942 : 0x87b35e;
    const fruit = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 12),
      new THREE.MeshStandardMaterial({ color: fCol, roughness: 0.55 }),
    );
    fruit.position.set(bx, 1.28, 2.9);
    shopGroup.add(fruit);
  });
  group.add(shopGroup);
  colliders.push({ x: 18.5, z: -18, radius: 4.5 });

  group.add(
    makeZoneSign(10.5, -12.2, -Math.PI * 0.25, 'المتجر', 'أرقام ٦ إلى ١٠', warmWoodMat),
  );
  const shopkeeper = buildNpcCharacter(0x6b3f24, 0xffd0ad, 0xe7b48f, 'cap');
  shopkeeper.root.position.set(13.8, 0, -13.2);
  shopkeeper.root.rotation.y = -Math.PI * 0.25;
  group.add(shopkeeper.root);
  const shopRing = makeInteractRing(13.8, -13.2);
  group.add(shopRing);
  interactables.push({
    id: 'm_shop',
    zoneId: 'shop',
    kind: 'npc',
    label: 'البائع خالد · مساعدة المتجر',
    x: 13.8,
    z: -13.2,
    radius: 3.3,
    ring: shopRing,
    waveArm: shopkeeper.waveArm,
  });

  // ===================== 6. PLAYGROUND (ساحة الألعاب) [0, -18] =====================
  const playGroup = new THREE.Group();
  playGroup.position.set(0, 0, -20.5);

  // Playful rounded golden arch
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(2.8, 0.3, 14, 32, Math.PI),
    goldMat,
  );
  arch.position.set(0, 0.1, 3.8);
  arch.castShadow = true;
  playGroup.add(arch);

  // Rounded slide
  const slideTower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.2, 2.5, 18),
    creamWallMat,
  );
  slideTower.position.set(-2.6, 1.25, -1.5);
  slideTower.castShadow = true;
  playGroup.add(slideTower);

  const slideRamp = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.46, 2.7, 10, 16),
    peachMat,
  );
  slideRamp.rotation.x = 1.0;
  slideRamp.scale.set(1.2, 1, 0.38);
  slideRamp.position.set(-2.6, 1.1, 0.45);
  slideRamp.castShadow = true;
  playGroup.add(slideRamp);

  // Animated Seesaw
  const fulcrum = new THREE.Mesh(
    new THREE.ConeGeometry(0.48, 0.72, 14),
    chocoRoofMat,
  );
  fulcrum.position.set(2.4, 0.36, -0.5);
  playGroup.add(fulcrum);

  const seesawBeam = new THREE.Group();
  seesawBeam.position.set(2.4, 0.72, -0.5);
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.18, 0.56),
    goldMat,
  );
  plank.castShadow = true;
  seesawBeam.add(plank);
  playGroup.add(seesawBeam);

  group.add(playGroup);
  colliders.push({ x: -2.6, z: -22, radius: 1.5 });

  group.add(
    makeZoneSign(3.2, -16.2, 0, 'ساحة الألعاب', 'تحدي المرح', warmWoodMat),
  );
  const coach = buildNpcCharacter(0xf49b6c, 0x6b3f24, 0xe8b691, 'cap');
  coach.root.position.set(0, 0, -16.8);
  coach.root.rotation.y = 0;
  group.add(coach.root);
  const playRing = makeInteractRing(0, -16.8);
  group.add(playRing);
  interactables.push({
    id: 'm_playground',
    zoneId: 'playground',
    kind: 'npc',
    label: 'الكابتن فهد · مهرجان الألعاب',
    x: 0,
    z: -16.8,
    radius: 3.3,
    ring: playRing,
    waveArm: coach.waveArm,
  });

  // ===================== TREES, LANTERNS & COZY PROPS =====================
  const treeSpots: [number, number, number][] = [
    [-9.5, 13.5, 1.15],
    [9.8, 13.8, 1.2],
    [-11.5, 18.2, 1.0],
    [11.2, 18.5, 1.05],
    [-26, -3, 1.3],
    [25, -3.5, 1.25],
    [-24, -12, 1.15],
    [25, -11, 1.1],
    [-9, -24, 1.25],
    [9.5, -24.5, 1.18],
    [-28, 15, 1.35],
    [28, 16, 1.3],
    [-11, -3.8, 0.92],
    [10.8, -3.8, 0.92],
  ];
  treeSpots.forEach(([tx, tz, ts], i) => {
    group.add(
      makeRoundedTree(
        tx,
        tz,
        ts,
        trunkMat,
        i % 2 === 0 ? leafMatA : leafMatB,
        shadowTex,
      ),
    );
    colliders.push({ x: tx, z: tz, radius: 0.72 * ts });
  });

  const lanternSpots: [number, number][] = [
    [-5.8, 5.8],
    [5.8, 5.8],
    [-5.8, -5.8],
    [5.8, -5.8],
    [-3.5, 13.0],
    [3.5, -13.0],
  ];
  lanternSpots.forEach(([lx, lz]) => {
    group.add(makeLanternPost(lx, lz, chocoRoofMat, glowWindowMat));
  });

  // Fluffy rounded drifting clouds in warm sky
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf2,
    roughness: 0.95,
    metalness: 0,
  });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    const ang = (i / 9) * Math.PI * 2;
    const rad = 32 + (i % 3) * 14;
    c.position.set(Math.cos(ang) * rad, 19 + (i % 3) * 4, Math.sin(ang) * rad);
    [
      [0, 0, 0, 2.2],
      [-1.8, -0.3, 0.2, 1.5],
      [1.9, -0.25, -0.1, 1.65],
      [0.4, 0.9, 0.2, 1.35],
    ].forEach(([cx, cy, cz, r]) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), cloudMat);
      p.position.set(cx, cy, cz);
      p.scale.set(1.2, 0.72, 1.0);
      c.add(p);
    });
    group.add(c);
    clouds.push(c);
  }

  // ===================== COLLECTIBLE STARS & COINS =====================
  const starPositions: [number, number][] = [
    [0, 7.5],
    [-9, 3.2],
    [9, 3.2],
    [-7.5, -8.5],
    [7.5, -8.5],
    [0, -11.5],
    [-16, 1.2],
    [16, 8.2],
  ];
  starPositions.forEach(([sx, sz], i) => {
    const m = makeStarMesh(goldMat);
    m.position.set(sx, 1.18, sz);
    group.add(m);
    collectibles.push({
      id: `star_${i}`,
      kind: 'star',
      mesh: m,
      x: sx,
      z: sz,
      baseY: 1.18,
      collected: false,
    });
  });

  const coinPositions: [number, number][] = [
    [-3.2, 10.2],
    [3.2, 10.2],
    [-5.8, 1.5],
    [5.8, 1.5],
    [-11.8, 6.0],
    [11.8, 6.0],
    [-5.2, -13.5],
    [5.2, -13.5],
    [-11, -10.5],
    [11, -10.5],
  ];
  coinPositions.forEach(([cx, cz], i) => {
    const m = makeCoinMesh(goldMat, peachMat);
    m.position.set(cx, 0.95, cz);
    group.add(m);
    collectibles.push({
      id: `coin_${i}`,
      kind: 'coin',
      mesh: m,
      x: cx,
      z: cz,
      baseY: 0.95,
      collected: false,
    });
  });

  const updateWorld = (dt: number, elapsed: number) => {
    // Animate collectibles smoothly
    for (let i = 0; i < collectibles.length; i++) {
      const c = collectibles[i];
      if (c.collected) continue;
      c.mesh.rotation.y += dt * (c.kind === 'star' ? 1.8 : 2.5);
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.8 + i) * 0.16;
    }

    // Gentle cloud drift
    for (let i = 0; i < clouds.length; i++) {
      clouds[i].position.x += Math.sin(elapsed * 0.08 + i) * dt * 0.25;
    }

    // Fountain water ripples
    for (let i = 0; i < fountainRings.length; i++) {
      const p = ((elapsed * 0.7 + i * 0.5) % 1);
      fountainRings[i].scale.setScalar(1 + p * 1.45);
      (fountainRings[i].material as THREE.MeshBasicMaterial).opacity =
        (1 - p) * 0.52;
    }

    // Seesaw gentle motion
    seesawBeam.rotation.z = Math.sin(elapsed * 1.4) * 0.22;

    // NPCs friendly gentle waving
    for (let i = 0; i < interactables.length; i++) {
      const item = interactables[i];
      if (item.waveArm) {
        item.waveArm.rotation.z = -2.35 + Math.sin(elapsed * 3.8 + i) * 0.28;
        item.waveArm.rotation.x = -0.25;
      }
      const pulse = 1 + Math.sin(elapsed * 3.0 + i) * 0.08;
      item.ring.scale.setScalar(pulse);
    }
  };

  return {
    group,
    colliders,
    collectibles,
    interactables,
    clouds,
    fountainRings,
    seesawBeam,
    updateWorld,
  };
}
