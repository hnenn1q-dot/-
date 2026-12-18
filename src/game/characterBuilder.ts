import * as THREE from 'three';
import {
  CharacterGender,
  FingerPose,
  SignPose,
  ThumbPose,
} from './types';
import {
  loadMusharBibLogoTexture,
  loadMusharLogoTexture,
  MUSHAR_LOGO_ASPECT,
} from './textures';
import { NEUTRAL_IDLE_RIGHT_POSE } from './signLanguage';

export type JumpPhase = 'ground' | 'crouch' | 'rise' | 'fall' | 'land';

export interface LocomotionParams {
  horizontalSpeed: number;
  maxRunSpeed: number;
  stridePhase: number;
  jumpPhase: JumpPhase;
  jumpPhaseProgress: number;
  isSigning: boolean;
  greetWaveActive?: boolean;
  dt: number;
  elapsed: number;
}

export interface ArticulatedFingerRig {
  mcp: THREE.Group;
  pip: THREE.Group;
  dip: THREE.Group;
}

export interface ArticulatedThumbRig {
  base: THREE.Group;
  prox: THREE.Group;
  dist: THREE.Group;
}

export interface SigningHandRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  thumb: ArticulatedThumbRig;
  index: ArticulatedFingerRig;
  middle: ArticulatedFingerRig;
  ring: ArticulatedFingerRig;
  pinky: ArticulatedFingerRig;
}

export interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}

export interface MusharCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftLegRig: LegRig;
  rightLegRig: LegRig;
  rightArm: SigningHandRig;
  eyelids: THREE.Mesh[];
  gender: CharacterGender;
  applySignPose: (
    pose: SignPose,
    lambda: number,
    dt: number,
    elapsed: number,
  ) => void;
  snapSignPose: (pose: SignPose) => void;
  updateLocomotion: (params: LocomotionParams) => void;
}

function makeFinger(
  mat: THREE.Material,
  nailMat: THREE.Material,
  len1: number,
  len2: number,
  len3: number,
  radius: number,
  x: number,
  y: number,
): ArticulatedFingerRig {
  const mcp = new THREE.Group();
  mcp.position.set(x, y, 0);

  const j1 = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.03, 14, 12),
    mat,
  );
  mcp.add(j1);

  const seg1 = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, len1, 8, 12),
    mat,
  );
  seg1.position.y = len1 * 0.5 + radius * 0.25;
  seg1.castShadow = true;
  mcp.add(seg1);

  const pip = new THREE.Group();
  pip.position.y = len1 + radius * 0.5;
  mcp.add(pip);

  const j2 = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.96, 12, 10),
    mat,
  );
  pip.add(j2);

  const seg2 = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius * 0.94, len2, 8, 12),
    mat,
  );
  seg2.position.y = len2 * 0.5 + radius * 0.2;
  seg2.castShadow = true;
  pip.add(seg2);

  const dip = new THREE.Group();
  dip.position.y = len2 + radius * 0.45;
  pip.add(dip);

  const seg3 = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius * 0.88, len3, 8, 12),
    mat,
  );
  seg3.position.y = len3 * 0.45 + radius * 0.15;
  seg3.castShadow = true;
  dip.add(seg3);

  // Tiny soft rounded fingernail on back (-Z side) so palm vs back reads clearly!
  const nail = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.52, 10, 8),
    nailMat,
  );
  nail.scale.set(0.85, 1.05, 0.35);
  nail.position.set(0, len3 * 0.65 + radius * 0.25, -radius * 0.72);
  dip.add(nail);

  return { mcp, pip, dip };
}

function makeThumb(
  mat: THREE.Material,
  nailMat: THREE.Material,
  radius: number,
): ArticulatedThumbRig {
  const base = new THREE.Group();
  // Inner side (+X) when right palm faces viewer (+Z)
  base.position.set(0.098, 0.028, 0.02);

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.18, 14, 12),
    mat,
  );
  base.add(ball);

  const seg1 = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius * 1.08, 0.056, 8, 12),
    mat,
  );
  seg1.position.y = 0.04;
  seg1.castShadow = true;
  base.add(seg1);

  const prox = new THREE.Group();
  prox.position.y = 0.078;
  base.add(prox);

  const j = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.02, 12, 10),
    mat,
  );
  prox.add(j);

  const seg2 = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius * 1.0, 0.046, 8, 12),
    mat,
  );
  seg2.position.y = 0.035;
  seg2.castShadow = true;
  prox.add(seg2);

  const dist = new THREE.Group();
  dist.position.y = 0.068;
  prox.add(dist);

  const tip = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius * 0.94, 0.036, 8, 12),
    mat,
  );
  tip.position.y = 0.022;
  tip.castShadow = true;
  dist.add(tip);

  const nail = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.56, 10, 8),
    nailMat,
  );
  nail.scale.set(0.88, 1.02, 0.35);
  nail.position.set(0, 0.032, -radius * 0.78);
  dist.add(nail);

  return { base, prox, dist };
}

function makeSimpleMittenHand(
  skinMat: THREE.Material,
  nailMat: THREE.Material,
): THREE.Group {
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, 16, 14),
    skinMat,
  );
  palm.scale.set(0.95, 1.12, 0.58);
  palm.position.y = -0.055;
  palm.castShadow = true;
  hand.add(palm);

  const offsets = [-0.055, -0.018, 0.019, 0.054];
  const lens = [0.055, 0.065, 0.06, 0.046];
  offsets.forEach((ox, i) => {
    const f = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.019, lens[i], 6, 10),
      skinMat,
    );
    f.position.set(ox, -0.125 - lens[i] * 0.25, 0.012);
    f.rotation.x = 0.22;
    f.castShadow = true;
    hand.add(f);
  });

  const thumb = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.022, 0.048, 6, 10),
    skinMat,
  );
  thumb.position.set(-0.082, -0.065, 0.02);
  thumb.rotation.z = -0.65;
  hand.add(thumb);

  // subtle palm pad detail
  const pad = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 10, 8),
    nailMat,
  );
  pad.scale.set(1, 0.85, 0.3);
  pad.position.set(0, -0.06, 0.042);
  hand.add(pad);

  return hand;
}

function makeSneaker(
  creamMat: THREE.Material,
  brownMat: THREE.Material,
  goldMat: THREE.Material,
): THREE.Group {
  const shoe = new THREE.Group();
  const sole = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.115, 0.14, 10, 18),
    creamMat,
  );
  sole.rotation.x = Math.PI / 2;
  sole.scale.set(0.95, 1.0, 0.48);
  sole.position.set(0, 0.055, 0.055);
  sole.castShadow = true;
  shoe.add(sole);

  const upper = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.105, 0.11, 10, 18),
    brownMat,
  );
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(0.92, 1.0, 0.62);
  upper.position.set(0, 0.1, 0.04);
  upper.castShadow = true;
  shoe.add(upper);

  // Cream rounded toe cap
  const toe = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 16, 12),
    creamMat,
  );
  toe.scale.set(0.94, 0.56, 0.88);
  toe.position.set(0, 0.095, 0.145);
  shoe.add(toe);

  // Cream lace straps
  for (let i = 0; i < 3; i++) {
    const lace = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.012, 0.075, 4, 8),
      i === 2 ? goldMat : creamMat,
    );
    lace.rotation.z = Math.PI / 2;
    lace.position.set(0, 0.165 - i * 0.012, 0.045 + i * 0.036);
    shoe.add(lace);
  }

  return shoe;
}

function makeCuteFace(
  headGroup: THREE.Group,
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  isGirl: boolean,
): THREE.Mesh[] {
  const eyelids: THREE.Mesh[] = [];

  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x5c3318,
    roughness: 0.15,
    metalness: 0.05,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x1e1008,
    roughness: 0.12,
  });
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf7a48a,
    roughness: 0.85,
    transparent: true,
    opacity: 0.55,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0xb95645,
    roughness: 0.6,
  });

  [-0.145, 0.145].forEach((ex) => {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(ex, 0.02, 0.345);
    eyePivot.rotation.y = ex > 0 ? 0.22 : -0.22;

    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 22, 18),
      eyeWhiteMat,
    );
    sclera.scale.set(0.95, 1.06, 0.5);
    eyePivot.add(sclera);

    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 20, 16),
      irisMat,
    );
    iris.scale.set(0.94, 1.05, 0.45);
    iris.position.set(0, -0.005, 0.022);
    eyePivot.add(iris);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 16, 14),
      pupilMat,
    );
    pupil.scale.set(0.94, 1.04, 0.4);
    pupil.position.set(0, -0.005, 0.036);
    eyePivot.add(pupil);

    const catch1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.021, 10, 8),
      catchMat,
    );
    catch1.position.set(0.022, 0.028, 0.056);
    eyePivot.add(catch1);

    const catch2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 8, 8),
      catchMat,
    );
    catch2.position.set(-0.02, -0.022, 0.054);
    eyePivot.add(catch2);

    // Subtle upper lash line
    const lash = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.012, 8, 18, Math.PI * 0.78),
      hairMat,
    );
    lash.position.set(0, 0.026, 0.036);
    lash.rotation.z = Math.PI * 0.11;
    eyePivot.add(lash);

    // Eyelid for gentle blinking
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.092, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      skinMat,
    );
    lid.scale.set(0.96, 1.05, 0.55);
    lid.position.set(0, 0.015, 0.018);
    lid.scale.y = 0.02;
    eyePivot.add(lid);
    eyelids.push(lid);

    // Cute soft eyebrow
    const brow = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.014, 0.075, 6, 10),
      hairMat,
    );
    brow.rotation.z = Math.PI / 2 + (ex > 0 ? -0.14 : 0.14);
    brow.position.set(0, 0.135, 0.01);
    eyePivot.add(brow);

    headGroup.add(eyePivot);

    // Peachy cheeks
    const cheek = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 14, 12),
      cheekMat,
    );
    cheek.scale.set(1.2, 0.65, 0.35);
    cheek.position.set(ex * 1.38, -0.09, 0.335);
    headGroup.add(cheek);
  });

  // Cute tiny rounded nose
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 14, 12),
    skinMat,
  );
  nose.scale.set(1.05, 0.88, 0.9);
  nose.position.set(0, -0.055, 0.405);
  headGroup.add(nose);

  // Joyful curved smile
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.085, -0.14, 0.365),
    new THREE.Vector3(0, isGirl ? -0.19 : -0.195, 0.39),
    new THREE.Vector3(0.085, -0.14, 0.365),
  ]);
  const smile = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 16, 0.017, 8, false),
    mouthMat,
  );
  headGroup.add(smile);

  // Inner bright happy teeth arc (tiny peek for warmth)
  const smileFill = new THREE.Mesh(
    new THREE.SphereGeometry(0.058, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
  );
  smileFill.scale.set(1.25, 0.42, 0.25);
  smileFill.position.set(0, -0.158, 0.375);
  headGroup.add(smileFill);

  // Rounded ears
  [-0.405, 0.405].forEach((ex) => {
    const ear = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 16, 14),
      skinMat,
    );
    ear.scale.set(0.55, 0.96, 0.85);
    ear.position.set(ex, -0.02, -0.02);
    headGroup.add(ear);
  });

  return eyelids;
}

export function buildMusharCharacter(
  gender: CharacterGender,
): MusharCharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffd7bd,
    roughness: 0.62,
    metalness: 0,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xf7bfa0,
    roughness: 0.55,
    metalness: 0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: gender === 'boy' ? 0x4b2b1a : 0x512e1d,
    roughness: 0.48,
    metalness: 0.04,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf8ecda,
    roughness: 0.86,
    metalness: 0,
  });
  const brownMat = new THREE.MeshStandardMaterial({
    color: gender === 'boy' ? 0x6b4026 : 0x72452a,
    roughness: 0.88,
    metalness: 0,
  });
  const darkBrownMat = new THREE.MeshStandardMaterial({
    color: 0x4a2a17,
    roughness: 0.84,
    metalness: 0,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf2b34f,
    roughness: 0.34,
    metalness: 0.28,
  });

  const logoTex = loadMusharLogoTexture();
  const logoMat = new THREE.MeshBasicMaterial({
    map: logoTex,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    toneMapped: false, // Exact original chocolate, peach & gold colors!
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  const bibLogoTex = loadMusharBibLogoTexture();
  const bibLogoMat = new THREE.MeshBasicMaterial({
    map: bibLogoTex,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    toneMapped: false, // Exact original logo + subtle cream contour for brown bib!
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  // ===================== 3-JOINT ARTICULATED LEGS & SNEAKERS =====================
  // Standing hip height = 0.54; thigh (0.24) + shin (0.24) + sneaker ankle drop (0.06) = 0.54 -> exact y=0 ground contact!
  const buildLeg = (sideX: number): LegRig => {
    const hip = new THREE.Group();
    hip.position.set(sideX, 0.54, 0);

    const hipBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.112, 16, 12),
      brownMat,
    );
    hip.add(hipBall);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.106, 0.125, 10, 16),
      brownMat,
    );
    thigh.position.y = -0.115;
    thigh.castShadow = true;
    hip.add(thigh);

    if (gender === 'boy') {
      // Cargo pocket on outer thigh
      const pocket = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.052, 0.068, 8, 12),
        darkBrownMat,
      );
      pocket.scale.set(0.42, 1.0, 1.15);
      pocket.position.set(sideX > 0 ? 0.108 : -0.108, -0.12, 0.01);
      hip.add(pocket);
    }

    // Knee pivot — bends cleanly backward (+X rotation in right-handed coords)
    const knee = new THREE.Group();
    knee.position.set(0, -0.24, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.098, 14, 12),
      brownMat,
    );
    knee.add(kneeCap);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.094, 0.105, 10, 16),
      brownMat,
    );
    shin.position.y = -0.105;
    shin.castShadow = true;
    knee.add(shin);

    // Rolled ankle cuff on shin
    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.096, 0.032, 10, 20),
      gender === 'boy' ? darkBrownMat : brownMat,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.205;
    knee.add(cuff);

    // Ankle pivot — keeps sneakers level during stride & jump anticipation
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.24, 0);
    knee.add(ankle);

    const sneaker = makeSneaker(creamMat, brownMat, goldMat);
    sneaker.position.y = -0.06;
    ankle.add(sneaker);

    return { hip, knee, ankle };
  };

  const leftLegRig = buildLeg(0.145);
  const rightLegRig = buildLeg(-0.145);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  bodyGroup.add(leftLeg, rightLeg);

  // ===================== TORSO (EXACT OUTFIT MATCH!) =====================
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.27, 0.02),
    new THREE.Vector2(0.31, 0.12),
    new THREE.Vector2(0.29, 0.38),
    new THREE.Vector2(0.26, 0.56),
    new THREE.Vector2(0.16, 0.65),
    new THREE.Vector2(0.0, 0.66),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 28);
  const torsoMesh = new THREE.Mesh(
    torsoGeo,
    gender === 'boy' ? creamMat : creamMat,
  );
  torsoMesh.position.y = 0.48;
  torsoMesh.scale.set(1.06, 1.0, 0.84);
  torsoMesh.castShadow = true;
  bodyGroup.add(torsoMesh);

  if (gender === 'boy') {
    // Hoodie bottom brown ribbed hem
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.042, 10, 24),
      creamMat,
    );
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.06, 0.84, 1);
    hem.position.y = 0.54;
    bodyGroup.add(hem);

    // Chocolate brown kangaroo front pocket
    const pocket = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 18, 14),
      brownMat,
    );
    pocket.scale.set(1.05, 0.68, 0.35);
    pocket.position.set(0, 0.68, 0.245);
    pocket.castShadow = true;
    bodyGroup.add(pocket);

    // Brown hood collar resting smoothly around neck & shoulders
    const hood = new THREE.Mesh(
      new THREE.TorusGeometry(0.205, 0.068, 12, 24),
      brownMat,
    );
    hood.rotation.x = Math.PI / 2 + 0.22;
    hood.position.set(0, 1.09, -0.02);
    hood.castShadow = true;
    bodyGroup.add(hood);

    const hoodBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 18, 14),
      brownMat,
    );
    hoodBack.scale.set(1.05, 0.72, 0.78);
    hoodBack.position.set(0, 1.04, -0.17);
    bodyGroup.add(hoodBack);

    // Exact official 3-hand «مُشار» logo gently curved across hoodie chest (ratio 1895:724 = 2.617)
    const boyLogoW = 0.42;
    const boyLogoH = boyLogoW / MUSHAR_LOGO_ASPECT;
    const boyLogoGeo = new THREE.PlaneGeometry(boyLogoW, boyLogoH, 10, 1);
    const bPos = boyLogoGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const lx = bPos.getX(i);
      const curveZ = -(lx * lx) * 1.15;
      bPos.setZ(i, curveZ);
    }
    boyLogoGeo.computeVertexNormals();
    const logoPlane = new THREE.Mesh(boyLogoGeo, logoMat);
    logoPlane.position.set(0, 0.9, 0.252);
    logoPlane.renderOrder = 2;
    bodyGroup.add(logoPlane);
  } else {
    // Girl: Brown Overalls / Dungarees lower body & bib
    const overallLower = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 24, 18),
      brownMat,
    );
    overallLower.scale.set(1.05, 0.75, 0.86);
    overallLower.position.set(0, 0.64, 0);
    overallLower.castShadow = true;
    bodyGroup.add(overallLower);

    // Front bib panel
    const bib = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.165, 0.18, 10, 18),
      brownMat,
    );
    bib.scale.set(1.12, 1.0, 0.42);
    bib.position.set(0, 0.84, 0.215);
    bib.castShadow = true;
    bodyGroup.add(bib);

    // Shoulder straps with golden buttons
    [-0.145, 0.145].forEach((sx) => {
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 0.94, 0.215),
        new THREE.Vector3(sx * 1.15, 1.11, 0.08),
        new THREE.Vector3(sx * 1.1, 1.09, -0.12),
        new THREE.Vector3(sx, 0.76, -0.22),
      ]);
      const strap = new THREE.Mesh(
        new THREE.TubeGeometry(strapCurve, 18, 0.032, 8, false),
        brownMat,
      );
      strap.castShadow = true;
      bodyGroup.add(strap);

      const button = new THREE.Mesh(
        new THREE.CylinderGeometry(0.034, 0.034, 0.022, 16),
        goldMat,
      );
      button.rotation.x = Math.PI / 2;
      button.position.set(sx, 0.96, 0.268);
      bodyGroup.add(button);
    });

    // Exact official 3-hand «مُشار» logo gently curved across overalls bib with subtle cream contour
    const girlLogoW = 0.35;
    const girlLogoH = girlLogoW / MUSHAR_LOGO_ASPECT;
    const girlLogoGeo = new THREE.PlaneGeometry(girlLogoW, girlLogoH, 10, 1);
    const gPos = girlLogoGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const lx = gPos.getX(i);
      const curveZ = -(lx * lx) * 0.95;
      gPos.setZ(i, curveZ);
    }
    girlLogoGeo.computeVertexNormals();
    const logoPlane = new THREE.Mesh(girlLogoGeo, bibLogoMat);
    logoPlane.position.set(0, 0.84, 0.292);
    logoPlane.renderOrder = 2;
    bodyGroup.add(logoPlane);
  }

  // Soft neck connecting torso & head naturally
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.105, 0.14, 16),
    skinMat,
  );
  neck.position.y = 1.14;
  bodyGroup.add(neck);

  // ===================== HEAD & EXACT HAIRSTYLE =====================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0.02);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 32, 26), skinMat);
  head.scale.set(1.02, 0.94, 0.95);
  head.castShadow = true;
  headGroup.add(head);

  const eyelids = makeCuteFace(headGroup, skinMat, hairMat, gender === 'girl');

  // Hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.422, 28, 22),
    hairMat,
  );
  hairCap.scale.set(1.04, 0.96, 0.98);
  hairCap.position.set(0, 0.055, -0.055);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  if (gender === 'boy') {
    // Fluffy layered curly brown hair clusters matching reference!
    const curls: [number, number, number, number][] = [
      [0, 0.34, 0.06, 0.18],
      [-0.18, 0.3, 0.14, 0.15],
      [0.18, 0.3, 0.14, 0.15],
      [-0.08, 0.27, 0.28, 0.135],
      [0.11, 0.28, 0.26, 0.14],
      [-0.27, 0.22, 0.22, 0.12],
      [0.27, 0.22, 0.2, 0.125],
      [-0.36, 0.12, 0.02, 0.13],
      [0.36, 0.12, 0.02, 0.13],
      [-0.28, 0.25, -0.18, 0.16],
      [0.28, 0.25, -0.18, 0.16],
      [0, 0.32, -0.22, 0.175],
      [-0.18, 0.08, -0.34, 0.15],
      [0.18, 0.08, -0.34, 0.15],
      [0, 0.02, -0.36, 0.16],
    ];
    curls.forEach(([cx, cy, cz, r]) => {
      const c = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 14), hairMat);
      c.position.set(cx, cy, cz);
      c.castShadow = true;
      headGroup.add(c);
    });
  } else {
    // Wavy long chocolate brown hair framing face + golden-peach hair clip!
    [-0.32, 0.32].forEach((side) => {
      const strandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.8, 0.24, 0.08),
        new THREE.Vector3(side * 1.15, 0.04, 0.04),
        new THREE.Vector3(side * 1.18, -0.26, -0.06),
        new THREE.Vector3(side * 1.22, -0.58, -0.12),
      ]);
      const wave = new THREE.Mesh(
        new THREE.TubeGeometry(strandCurve, 18, 0.155, 14, false),
        hairMat,
      );
      wave.castShadow = true;
      headGroup.add(wave);
    });

    // Long full wavy back hair curtain
    for (let i = -2; i <= 2; i++) {
      const backCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(i * 0.14, 0.22, -0.22),
        new THREE.Vector3(i * 0.17, -0.06, -0.32),
        new THREE.Vector3(i * 0.19, -0.38, -0.3),
        new THREE.Vector3(i * 0.18, -0.62, -0.22),
      ]);
      const lock = new THREE.Mesh(
        new THREE.TubeGeometry(backCurve, 16, 0.145, 12, false),
        hairMat,
      );
      lock.castShadow = true;
      headGroup.add(lock);
    }

    // Soft side bangs
    const bangLeft = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.22, 8, 14),
      hairMat,
    );
    bangLeft.rotation.z = -0.82;
    bangLeft.rotation.x = 0.22;
    bangLeft.position.set(-0.18, 0.24, 0.28);
    headGroup.add(bangLeft);

    const bangRight = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.24, 8, 14),
      hairMat,
    );
    bangRight.rotation.z = 0.78;
    bangRight.rotation.x = 0.24;
    bangRight.position.set(0.19, 0.235, 0.275);
    headGroup.add(bangRight);

    // Signature golden-peach rounded hair clip (exact match!)
    const clip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, 0.095, 8, 12),
      goldMat,
    );
    clip.rotation.z = 0.55;
    clip.rotation.y = -0.45;
    clip.position.set(-0.295, 0.24, 0.27);
    headGroup.add(clip);
    const clipHole = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.015, 0.055, 6, 8),
      hairMat,
    );
    clipHole.rotation.z = 0.55;
    clipHole.rotation.y = -0.45;
    clipHole.position.set(-0.302, 0.24, 0.29);
    headGroup.add(clipHole);
  }

  // ===================== LEFT ARM (natural swinging) =====================
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(0.32, 1.0, 0);
  bodyGroup.add(leftShoulder);

  const lShCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 16, 14),
    creamMat,
  );
  leftShoulder.add(lShCap);

  const lUpper = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.078, 0.19, 8, 14),
    creamMat,
  );
  lUpper.position.y = -0.14;
  lUpper.castShadow = true;
  leftShoulder.add(lUpper);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.26, 0);
  leftShoulder.add(leftElbow);

  const lFore = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.074, 0.18, 8, 14),
    creamMat,
  );
  lFore.position.y = -0.12;
  lFore.castShadow = true;
  leftElbow.add(lFore);

  const lCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.024, 8, 18),
    gender === 'boy' ? brownMat : creamMat,
  );
  lCuff.rotation.x = Math.PI / 2;
  lCuff.position.y = -0.21;
  leftElbow.add(lCuff);

  const lHand = makeSimpleMittenHand(skinMat, nailMat);
  lHand.position.y = -0.22;
  leftElbow.add(lHand);

  // ===================== RIGHT ARM + FULLY ARTICULATED SIGNING HAND =====================
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.32, 1.0, 0);
  bodyGroup.add(rightShoulder);

  const rShCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 16, 14),
    creamMat,
  );
  rightShoulder.add(rShCap);

  const rUpper = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.078, 0.19, 8, 14),
    creamMat,
  );
  rUpper.position.y = -0.14;
  rUpper.castShadow = true;
  rightShoulder.add(rUpper);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.26, 0);
  rightShoulder.add(rightElbow);

  const rFore = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.074, 0.18, 8, 14),
    creamMat,
  );
  rFore.position.y = -0.12;
  rFore.castShadow = true;
  rightElbow.add(rFore);

  const rCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.024, 8, 18),
    gender === 'boy' ? brownMat : creamMat,
  );
  rCuff.rotation.x = Math.PI / 2;
  rCuff.position.y = -0.21;
  rightElbow.add(rCuff);

  // Wrist pivot positioned right inside the cuff so hand NEVER detaches!
  // At ARM_FRONT (shoulderX + elbowX ≈ -PI/2), +PI/2 brings the palm completely upright facing +Z.
  const rightWristBase = new THREE.Group();
  rightWristBase.position.set(0, -0.23, 0);
  rightWristBase.rotation.set(Math.PI / 2, 0, 0);
  rightElbow.add(rightWristBase);

  const rightWrist = new THREE.Group();
  rightWristBase.add(rightWrist);

  // Smooth rounded palm (scaled generously so signs read crystal-clear for kids on iPad!)
  const handScale = 1.24;
  const handModel = new THREE.Group();
  handModel.scale.setScalar(handScale);
  rightWrist.add(handModel);

  const wristBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.056, 14, 12),
    skinMat,
  );
  wristBall.position.y = 0.0;
  handModel.add(wristBall);

  const palm = new THREE.Mesh(
    new THREE.SphereGeometry(0.098, 22, 18),
    skinMat,
  );
  palm.scale.set(1.06, 0.96, 0.44);
  palm.position.set(0, 0.078, 0);
  palm.castShadow = true;
  handModel.add(palm);

  // Subtle palm mound on thumb side (+X, +Z palm face)
  const thenar = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 14, 12),
    skinMat,
  );
  thenar.scale.set(0.95, 1.05, 0.55);
  thenar.position.set(0.058, 0.048, 0.022);
  handModel.add(thenar);

  // 5 Individually articulated fingers connected seamlessly to palm
  const thumb = makeThumb(skinMat, nailMat, 0.025);
  const index = makeFinger(skinMat, nailMat, 0.056, 0.044, 0.032, 0.021, 0.068, 0.142);
  const middle = makeFinger(skinMat, nailMat, 0.064, 0.05, 0.035, 0.0215, 0.022, 0.152);
  const ring = makeFinger(skinMat, nailMat, 0.058, 0.045, 0.033, 0.0205, -0.026, 0.144);
  const pinky = makeFinger(skinMat, nailMat, 0.046, 0.036, 0.028, 0.0185, -0.07, 0.128);

  handModel.add(thumb.base, index.mcp, middle.mcp, ring.mcp, pinky.mcp);

  const rightArm: SigningHandRig = {
    shoulder: rightShoulder,
    elbow: rightElbow,
    wrist: rightWrist,
    thumb,
    index,
    middle,
    ring,
    pinky,
  };

  const dampFinger = (
    rig: ArticulatedFingerRig,
    target: FingerPose,
    lambda: number,
    dt: number,
  ) => {
    rig.mcp.rotation.x = THREE.MathUtils.damp(rig.mcp.rotation.x, target.mcp, lambda, dt);
    rig.mcp.rotation.z = THREE.MathUtils.damp(rig.mcp.rotation.z, target.splay, lambda, dt);
    rig.pip.rotation.x = THREE.MathUtils.damp(rig.pip.rotation.x, target.pip, lambda, dt);
    rig.dip.rotation.x = THREE.MathUtils.damp(rig.dip.rotation.x, target.dip, lambda, dt);
  };

  const dampThumb = (
    rig: ArticulatedThumbRig,
    target: ThumbPose,
    lambda: number,
    dt: number,
  ) => {
    rig.base.rotation.x = THREE.MathUtils.damp(rig.base.rotation.x, target.baseX, lambda, dt);
    rig.base.rotation.y = THREE.MathUtils.damp(rig.base.rotation.y, target.baseY, lambda, dt);
    rig.base.rotation.z = THREE.MathUtils.damp(rig.base.rotation.z, target.baseZ, lambda, dt);
    rig.prox.rotation.x = THREE.MathUtils.damp(rig.prox.rotation.x, target.prox, lambda, dt);
    rig.dist.rotation.x = THREE.MathUtils.damp(rig.dist.rotation.x, target.dist, lambda, dt);
  };

  const applySignPose = (
    pose: SignPose,
    lambda: number,
    dt: number,
    elapsed: number,
  ) => {
    // Compute optional clean dynamic sign motion ONLY for the active sign!
    let extraWristZ = 0;
    let extraIndexMcp = 0;
    if (pose.dynamic === 'wave_ra') {
      extraWristZ = Math.sin(elapsed * 5.2) * 0.24;
    } else if (pose.dynamic === 'flick_ten') {
      const wave = (Math.sin(elapsed * 4.0) + 1) * 0.5;
      extraIndexMcp = wave * 0.42;
      extraWristZ = -wave * 0.14;
    }

    rightArm.shoulder.rotation.x = THREE.MathUtils.damp(
      rightArm.shoulder.rotation.x,
      pose.arm.shoulderX,
      lambda,
      dt,
    );
    rightArm.shoulder.rotation.y = THREE.MathUtils.damp(
      rightArm.shoulder.rotation.y,
      pose.arm.shoulderY,
      lambda,
      dt,
    );
    rightArm.shoulder.rotation.z = THREE.MathUtils.damp(
      rightArm.shoulder.rotation.z,
      pose.arm.shoulderZ,
      lambda,
      dt,
    );

    rightArm.elbow.rotation.x = THREE.MathUtils.damp(
      rightArm.elbow.rotation.x,
      pose.arm.elbowX,
      lambda,
      dt,
    );
    rightArm.elbow.rotation.y = THREE.MathUtils.damp(
      rightArm.elbow.rotation.y,
      pose.arm.elbowY,
      lambda,
      dt,
    );
    rightArm.elbow.rotation.z = THREE.MathUtils.damp(
      rightArm.elbow.rotation.z,
      pose.arm.elbowZ,
      lambda,
      dt,
    );

    rightArm.wrist.rotation.x = THREE.MathUtils.damp(
      rightArm.wrist.rotation.x,
      pose.arm.wristX,
      lambda,
      dt,
    );
    rightArm.wrist.rotation.y = THREE.MathUtils.damp(
      rightArm.wrist.rotation.y,
      pose.arm.wristY,
      lambda,
      dt,
    );
    rightArm.wrist.rotation.z = THREE.MathUtils.damp(
      rightArm.wrist.rotation.z,
      pose.arm.wristZ + extraWristZ,
      lambda,
      dt,
    );

    dampThumb(rightArm.thumb, pose.thumb, lambda + 4, dt);
    dampFinger(
      rightArm.index,
      extraIndexMcp
        ? { ...pose.index, mcp: pose.index.mcp + extraIndexMcp }
        : pose.index,
      lambda + 4,
      dt,
    );
    dampFinger(rightArm.middle, pose.middle, lambda + 4, dt);
    dampFinger(rightArm.ring, pose.ring, lambda + 4, dt);
    dampFinger(rightArm.pinky, pose.pinky, lambda + 4, dt);
  };

  const snapSignPose = (pose: SignPose) => {
    rightArm.shoulder.rotation.set(pose.arm.shoulderX, pose.arm.shoulderY, pose.arm.shoulderZ);
    rightArm.elbow.rotation.set(pose.arm.elbowX, pose.arm.elbowY, pose.arm.elbowZ);
    rightArm.wrist.rotation.set(pose.arm.wristX, pose.arm.wristY, pose.arm.wristZ);
    rightArm.thumb.base.rotation.set(pose.thumb.baseX, pose.thumb.baseY, pose.thumb.baseZ);
    rightArm.thumb.prox.rotation.x = pose.thumb.prox;
    rightArm.thumb.dist.rotation.x = pose.thumb.dist;
    const setF = (rig: ArticulatedFingerRig, f: FingerPose) => {
      rig.mcp.rotation.set(f.mcp, 0, f.splay);
      rig.pip.rotation.x = f.pip;
      rig.dip.rotation.x = f.dip;
    };
    setF(rightArm.index, pose.index);
    setF(rightArm.middle, pose.middle);
    setF(rightArm.ring, pose.ring);
    setF(rightArm.pinky, pose.pinky);
  };

  const updateLocomotion = ({
    horizontalSpeed,
    maxRunSpeed,
    stridePhase,
    jumpPhase,
    jumpPhaseProgress,
    isSigning,
    greetWaveActive = false,
    dt,
    elapsed,
  }: LocomotionParams) => {
    // Normalized speed: 0 = stand, ~0.5 = walk, 1.0 = full run
    const speedRatio = THREE.MathUtils.clamp(
      horizontalSpeed / Math.max(0.01, maxRunSpeed),
      0,
      1.1,
    );
    const moveBlend = THREE.MathUtils.smoothstep(speedRatio, 0.02, 0.16);
    const runBlend = THREE.MathUtils.smoothstep(speedRatio, 0.48, 0.95);

    // Default neutral standing targets
    let bodyY = Math.sin(elapsed * 1.9) * 0.008;
    let bodyPitch = 0;
    let bodyYawTwist = 0;
    let bodyRoll = 0;

    let lHipX = 0;
    let lKneeX = 0.04; // Subtle relaxed standing knee softness
    let lAnkleX = -0.04;
    let rHipX = 0;
    let rKneeX = 0.04;
    let rAnkleX = -0.04;

    let lShX = 0.02;
    let lShZ = 0.13;
    let lElbX = -0.18;
    let rShX = 0.02;
    let rShZ = -0.13;
    let rElbX = -0.18;

    let headPitch = Math.sin(elapsed * 1.5) * 0.012;
    let headRoll = 0;
    let headYaw = 0;

    if (jumpPhase === 'crouch') {
      // Brief anticipation knee bend before takeoff
      const t = Math.sin(jumpPhaseProgress * Math.PI * 0.5);
      bodyY = -0.125 * t;
      bodyPitch = 0.18 * t;
      lHipX = -0.44 * t;
      rHipX = -0.44 * t;
      lKneeX = 0.84 * t;
      rKneeX = 0.84 * t;
      lAnkleX = -0.4 * t;
      rAnkleX = -0.4 * t;
      lShX = 0.34 * t;
      rShX = 0.34 * t;
      lElbX = -0.42 * t;
      rElbX = -0.42 * t;
      headPitch = -0.1 * t;
    } else if (jumpPhase === 'rise') {
      // Crisp airborne upward extension with gentle asymmetric tuck
      bodyY = 0.02;
      bodyPitch = 0.08 * moveBlend - 0.04;
      lHipX = -0.34;
      lKneeX = 0.52;
      lAnkleX = 0.12;
      rHipX = 0.16;
      rKneeX = 0.28;
      rAnkleX = 0.18;
      lShX = -0.48;
      lShZ = 0.34;
      lElbX = -0.5;
      rShX = -0.42;
      rShZ = -0.34;
      rElbX = -0.45;
      headPitch = -0.05;
    } else if (jumpPhase === 'fall') {
      // Controlled descent preparing sneakers for ground contact
      bodyY = 0.01;
      bodyPitch = 0.04;
      lHipX = -0.22;
      lKneeX = 0.34;
      lAnkleX = -0.18;
      rHipX = 0.08;
      rKneeX = 0.26;
      rAnkleX = -0.14;
      lShX = -0.28;
      lShZ = 0.42;
      lElbX = -0.32;
      rShX = -0.25;
      rShZ = -0.42;
      rElbX = -0.32;
      headPitch = 0.03;
    } else if (jumpPhase === 'land') {
      // Smooth landing knee absorption back to standing
      const bell = Math.sin(jumpPhaseProgress * Math.PI);
      bodyY = -0.105 * bell;
      bodyPitch = 0.14 * bell;
      lHipX = -0.38 * bell;
      rHipX = -0.38 * bell;
      lKneeX = 0.72 * bell + 0.04;
      rKneeX = 0.72 * bell + 0.04;
      lAnkleX = -0.34 * bell;
      rAnkleX = -0.34 * bell;
      lShX = 0.2 * bell;
      lShZ = 0.2 * bell + 0.12;
      rShX = 0.2 * bell;
      rShZ = -0.2 * bell - 0.12;
      headPitch = 0.04 * bell;
    } else if (moveBlend > 0.005) {
      // Natural stride-matched Walk -> Run gait (ZERO ground sliding!)
      const pL = stridePhase;
      const pR = stridePhase + Math.PI;

      const hipAmp = THREE.MathUtils.lerp(0.42, 0.72, runBlend) * moveBlend;
      const kneeSwingAmp = THREE.MathUtils.lerp(0.56, 0.96, runBlend) * moveBlend;
      const kneeStanceAmp = THREE.MathUtils.lerp(0.08, 0.16, runBlend) * moveBlend;

      // Left leg (+X)
      const sinL = Math.sin(pL);
      const cosL = Math.cos(pL);
      lHipX = -sinL * hipAmp; // negative X swings leg FORWARD (+Z)
      const lSwing = Math.max(0, cosL);
      lKneeX = 0.04 + lSwing * kneeSwingAmp + (1 - lSwing) * kneeStanceAmp * Math.max(0, sinL);
      lAnkleX = -(lHipX + lKneeX) * 0.52 + (cosL > 0 ? -0.06 * moveBlend : 0.12 * Math.max(0, -cosL) * moveBlend);

      // Right leg (-X) — exact opposite phase
      const sinR = Math.sin(pR);
      const cosR = Math.cos(pR);
      rHipX = -sinR * hipAmp;
      const rSwing = Math.max(0, cosR);
      rKneeX = 0.04 + rSwing * kneeSwingAmp + (1 - rSwing) * kneeStanceAmp * Math.max(0, sinR);
      rAnkleX = -(rHipX + rKneeX) * 0.52 + (cosR > 0 ? -0.06 * moveBlend : 0.12 * Math.max(0, -cosR) * moveBlend);

      // Subtle grounded pelvis dip/rise (double frequency of stride — calm, NOT bouncy!)
      const doubleWave = Math.cos(pL * 2); // +1 at passing, -1 at double support
      bodyY = doubleWave * THREE.MathUtils.lerp(0.022, 0.038, runBlend) * moveBlend - 0.018 * moveBlend;

      // Gentle athletic forward lean during walk -> run
      bodyPitch = THREE.MathUtils.lerp(0.03, 0.135, runBlend) * moveBlend;

      // Subtle counter-rotation of upper torso around Y (realistic human gait)
      bodyYawTwist = -Math.sin(pL) * THREE.MathUtils.lerp(0.055, 0.095, runBlend) * moveBlend;
      bodyRoll = Math.sin(pL) * 0.022 * moveBlend;

      // Natural OPPOSITE arm swing synced cleanly to leg stride
      const armAmp = THREE.MathUtils.lerp(0.42, 0.68, runBlend) * moveBlend;
      lShX = sinL * armAmp; // when left leg goes forward (sinL>0), left arm swings BACK (+X)
      rShX = -sinL * armAmp; // right arm swings FORWARD (-X)
      lShZ = 0.13 + runBlend * 0.04;
      rShZ = -0.13 - runBlend * 0.04;
      lElbX = -0.22 - runBlend * 0.54 - Math.max(0, -lShX) * 0.35;
      rElbX = -0.22 - runBlend * 0.54 - Math.max(0, -rShX) * 0.35;

      // Keep head level and steady against torso lean (NO bobblehead wobble!)
      headPitch = -bodyPitch * 0.65;
      headYaw = -bodyYawTwist * 0.55;
      headRoll = -bodyRoll * 0.6;
    }

    // Friendly subtle wave on Start screen tap/greeting
    if (greetWaveActive && !isSigning && jumpPhase === 'ground') {
      rShX = -0.85;
      rShZ = -0.65;
      rElbX = -0.8 + Math.sin(elapsed * 11) * 0.3;
      headRoll = -0.06;
    }

    const legLambda = jumpPhase === 'crouch' || jumpPhase === 'land' ? 24 : 16;
    const bodyLambda = jumpPhase === 'crouch' || jumpPhase === 'land' ? 22 : 13;

    bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, bodyY, bodyLambda, dt);
    bodyGroup.rotation.x = THREE.MathUtils.damp(
      bodyGroup.rotation.x,
      isSigning ? 0 : bodyPitch,
      bodyLambda,
      dt,
    );
    bodyGroup.rotation.y = THREE.MathUtils.damp(
      bodyGroup.rotation.y,
      isSigning ? 0 : bodyYawTwist,
      12,
      dt,
    );
    bodyGroup.rotation.z = THREE.MathUtils.damp(
      bodyGroup.rotation.z,
      isSigning ? 0 : bodyRoll,
      12,
      dt,
    );

    // Apply 3-joint legs smoothly
    leftLegRig.hip.rotation.x = THREE.MathUtils.damp(leftLegRig.hip.rotation.x, lHipX, legLambda, dt);
    leftLegRig.knee.rotation.x = THREE.MathUtils.damp(leftLegRig.knee.rotation.x, Math.max(0, lKneeX), legLambda, dt);
    leftLegRig.ankle.rotation.x = THREE.MathUtils.damp(leftLegRig.ankle.rotation.x, lAnkleX, legLambda, dt);

    rightLegRig.hip.rotation.x = THREE.MathUtils.damp(rightLegRig.hip.rotation.x, rHipX, legLambda, dt);
    rightLegRig.knee.rotation.x = THREE.MathUtils.damp(rightLegRig.knee.rotation.x, Math.max(0, rKneeX), legLambda, dt);
    rightLegRig.ankle.rotation.x = THREE.MathUtils.damp(rightLegRig.ankle.rotation.x, rAnkleX, legLambda, dt);

    // Left arm
    leftShoulder.rotation.x = THREE.MathUtils.damp(leftShoulder.rotation.x, lShX, 14, dt);
    leftShoulder.rotation.z = THREE.MathUtils.damp(leftShoulder.rotation.z, lShZ, 12, dt);
    leftElbow.rotation.x = THREE.MathUtils.damp(leftElbow.rotation.x, lElbX, 14, dt);

    // Calm steady head
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, isSigning ? -0.02 : headPitch, 10, dt);
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, isSigning ? 0 : headYaw, 10, dt);
    headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, isSigning ? 0 : headRoll, 10, dt);

    // Gentle natural blinking every ~4.3 seconds
    const blinkCycle = elapsed % 4.3;
    const blinkScale =
      blinkCycle > 4.12 ? Math.sin(((blinkCycle - 4.12) / 0.18) * Math.PI) : 0.02;
    for (let i = 0; i < eyelids.length; i++) {
      eyelids[i].scale.y = Math.max(0.02, blinkScale * 1.05);
    }

    // When NOT actively signing, drive right arm smoothly via natural locomotion pose
    if (!isSigning) {
      const walkPose: SignPose = {
        ...NEUTRAL_IDLE_RIGHT_POSE,
        arm: {
          ...NEUTRAL_IDLE_RIGHT_POSE.arm,
          shoulderX: rShX,
          shoulderZ: rShZ,
          elbowX: rElbX,
        },
      };
      applySignPose(walkPose, jumpPhase === 'ground' ? 14 : 18, dt, elapsed);
    }
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftShoulder,
    leftElbow,
    leftLeg,
    rightLeg,
    leftLegRig,
    rightLegRig,
    rightArm,
    eyelids,
    gender,
    applySignPose,
    snapSignPose,
    updateLocomotion,
  };
}

/**
 * Builds a smooth rounded friendly neighborhood NPC (Teacher, Shopkeeper, Librarian, Elder, Coach)
 */
export function buildNpcCharacter(
  robeColor: number,
  accentColor: number,
  skinColor = 0xf4c7a5,
  headgear: 'hijab' | 'cap' | 'ghutra' | 'none' = 'none',
): { root: THREE.Group; waveArm: THREE.Group } {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.62,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    color: robeColor,
    roughness: 0.86,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.72,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2316,
    roughness: 0.35,
  });

  // Rounded body silhouette
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.56, 12, 22),
    robeMat,
  );
  body.position.y = 0.68;
  body.castShadow = true;
  root.add(body);

  // Accent scarf / collar
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.068, 10, 22),
    accentMat,
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.1;
  root.add(scarf);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 20), skinMat);
  head.position.y = 1.46;
  head.castShadow = true;
  root.add(head);

  // Friendly eyes & smile
  [-0.1, 0.1].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), darkMat);
    eye.position.set(ex, 1.49, 0.28);
    root.add(eye);
  });
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, 1.37, 0.295),
    new THREE.Vector3(0, 1.335, 0.315),
    new THREE.Vector3(0.07, 1.37, 0.295),
  ]);
  root.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(smileCurve, 12, 0.015, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xb95645, roughness: 0.6 }),
    ),
  );

  if (headgear === 'hijab') {
    const drape = new THREE.Mesh(
      new THREE.SphereGeometry(0.355, 22, 18),
      accentMat,
    );
    drape.scale.set(1.04, 1.08, 1.05);
    drape.position.set(0, 1.48, -0.055);
    drape.castShadow = true;
    root.add(drape);
  } else if (headgear === 'ghutra') {
    const wrap = new THREE.Mesh(
      new THREE.SphereGeometry(0.345, 22, 18),
      new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.85 }),
    );
    wrap.position.set(0, 1.5, -0.05);
    root.add(wrap);
    const agal = new THREE.Mesh(
      new THREE.TorusGeometry(0.285, 0.032, 10, 24),
      darkMat,
    );
    agal.rotation.x = Math.PI / 2 - 0.14;
    agal.position.set(0, 1.66, -0.02);
    root.add(agal);
  } else if (headgear === 'cap') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.335, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      accentMat,
    );
    cap.position.y = 1.5;
    root.add(cap);
    const visor = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.06, 0.22, 6, 12),
      accentMat,
    );
    visor.rotation.z = Math.PI / 2;
    visor.scale.set(0.35, 1, 1.4);
    visor.position.set(0, 1.52, 0.3);
    root.add(visor);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.335, 20, 16),
      darkMat,
    );
    hair.position.set(0, 1.53, -0.05);
    root.add(hair);
  }

  // Waving right arm
  const waveArm = new THREE.Group();
  waveArm.position.set(-0.34, 1.0, 0);
  const armMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.072, 0.32, 8, 12),
    robeMat,
  );
  armMesh.position.y = -0.18;
  waveArm.add(armMesh);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), skinMat);
  hand.position.y = -0.38;
  waveArm.add(hand);
  root.add(waveArm);

  // Relaxed left arm
  const lArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.072, 0.32, 8, 12),
    robeMat,
  );
  lArm.position.set(0.36, 0.82, 0);
  lArm.rotation.z = 0.22;
  root.add(lArm);

  return { root, waveArm };
}
