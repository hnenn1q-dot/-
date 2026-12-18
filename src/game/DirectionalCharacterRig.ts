import * as THREE from 'three';
import { CharacterGender } from './types';

export type DirectionalJumpPhase = 'ground' | 'crouch' | 'rise' | 'fall' | 'land';
export type FacingDir = 'front' | 'right' | 'back' | 'left';

export interface DirectionalAnimParams {
  horizontalSpeed: number;
  maxRunSpeed: number;
  stridePhase: number;
  jumpPhase: DirectionalJumpPhase;
  jumpPhaseProgress: number;
  /** Velocity expressed relative to camera screen axes: +right = screen right, +forward = away from camera */
  relRight: number;
  relForward: number;
  /** When true, character smoothly faces the camera (e.g., on Start screen) */
  forceFront?: boolean;
  greetWaveActive?: boolean;
  dt: number;
  elapsed: number;
}

interface SpriteMeta {
  file: string;
  w: number;
  h: number;
  aspect: number;
  footBottomY: number;
  heightRatioToFront: number;
}

interface RigPartMeta {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  pivotX: number;
  pivotY: number;
  z: number;
}

interface SlicedRigMeta {
  fullW: number;
  fullH: number;
  centerX: number;
  groundY: number;
  parts: {
    upper: RigPartMeta;
    legL: RigPartMeta;
    legR: RigPartMeta;
  };
}

interface DirectionalManifest {
  _frontHeight: number;
  _sharedGroundY: number;
  _frontRig: SlicedRigMeta;
  _backRig: SlicedRigMeta;
  front: SpriteMeta;
  side: SpriteMeta;
  back: SpriteMeta;
  walk: SpriteMeta;
  run: SpriteMeta;
  jump: SpriteMeta;
  side_l: SpriteMeta;
  walk_l: SpriteMeta;
  run_l: SpriteMeta;
}

const MANIFEST_CACHE: Partial<Record<CharacterGender, Promise<DirectionalManifest>>> = {};

function loadManifest(gender: CharacterGender): Promise<DirectionalManifest> {
  if (!MANIFEST_CACHE[gender]) {
    MANIFEST_CACHE[gender] = fetch(`/assets/mushar/sprites/${gender}/manifest.json`).then((r) => {
      if (!r.ok) throw new Error(`Failed to load directional sprite manifest for ${gender}`);
      return r.json() as Promise<DirectionalManifest>;
    });
  }
  return MANIFEST_CACHE[gender]!;
}

interface ArticulatedGroup {
  root: THREE.Group;
  upperPivot: THREE.Group;
  legLPivot: THREE.Group;
  legRPivot: THREE.Group;
  upperRestY: number;
  legLRestY: number;
  legRRestY: number;
  materials: THREE.MeshBasicMaterial[];
  opacity: number;
}

interface PoseSprite {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  baseY: number;
  opacity: number;
}

function setGroupOpacity(mats: THREE.MeshBasicMaterial[], opacity: number): void {
  const visible = opacity > 0.01;
  for (let i = 0; i < mats.length; i++) {
    mats[i].opacity = opacity;
    mats[i].visible = visible;
  }
}

/**
 * Multi-directional character rig driven directly by the user-supplied turnaround sprites:
 * - front (away? NO: toward camera!) & back (away from camera!): articulated upper + alternating legL/legR stepping
 * - right (side / walk / run): true right-facing profile & stride poses with crisp official «مُشار» logo
 * - left (side_l / walk_l / run_l): true left-facing body poses WITH strictly UN-MIRRORED official «مُشار» logo
 * - jump: authentic joyful mid-air leap pose from the reference sheet
 *
 * Uses smooth directional hysteresis, cross-fades, and velocity-locked stride timing so feet never skate
 * and turns between directions feel fluid and natural.
 */
export class DirectionalCharacterRig {
  public readonly root: THREE.Group;
  public readonly gender: CharacterGender;
  public ready = false;

  private worldHeight: number;
  private maxAniso: number;
  private disposables: Array<{ dispose: () => void }> = [];
  private disposed = false;

  // Inner pivot handles squash/stretch, lean, turn pulse, and vertical bobbing
  private bodyPivot = new THREE.Group();

  // Articulated front & back rigs (upper body + alternating left/right legs)
  private frontRig: ArticulatedGroup | null = null;
  private backRig: ArticulatedGroup | null = null;

  // Side/walk/run & jump sprites
  private rightGroup = new THREE.Group();
  private leftGroup = new THREE.Group();
  private rightSprites: { side: PoseSprite; walk: PoseSprite; run: PoseSprite } | null = null;
  private leftSprites: { side: PoseSprite; walk: PoseSprite; run: PoseSprite } | null = null;
  private jumpSprite: PoseSprite | null = null;

  // Directional state & smooth blends
  private currentDir: FacingDir = 'front';
  private dirOpacity: Record<FacingDir, number> = { front: 1, right: 0, back: 0, left: 0 };
  private jumpBlend = 0;
  private lastFacingSign = 1; // +1 right, -1 left (used for gentle air tilt during jumps)

  constructor(gender: CharacterGender, worldHeight = 2.95, maxAniso = 4) {
    this.gender = gender;
    this.worldHeight = worldHeight;
    this.maxAniso = maxAniso;
    this.root = new THREE.Group();
    this.root.add(this.bodyPivot);
    void this.init();
  }

  private loadTex(url: string): THREE.Texture {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.maxAniso;
    this.disposables.push(tex);
    return tex;
  }

  private makeMat(tex: THREE.Texture, initialOpacity = 0): THREE.MeshBasicMaterial {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: initialOpacity,
      alphaTest: 0.02,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false, // Preserves 100% exact original artwork colors & logo!
    });
    mat.visible = initialOpacity > 0.01;
    this.disposables.push(mat);
    return mat;
  }

  private buildSlicedRig(baseUrl: string, meta: SlicedRigMeta, pxToUnit: number, baseZ: number): ArticulatedGroup {
    const root = new THREE.Group();
    const upperPivot = new THREE.Group();
    const legLPivot = new THREE.Group();
    const legRPivot = new THREE.Group();

    const toWorld = (px: number, py: number) => ({
      x: (px - meta.centerX) * pxToUnit,
      y: -(py - meta.groundY) * pxToUnit,
    });

    const parts = meta.parts;
    const uPivot = toWorld(parts.upper.pivotX, parts.upper.pivotY);
    const lPivot = toWorld(parts.legL.pivotX, parts.legL.pivotY);
    const rPivot = toWorld(parts.legR.pivotX, parts.legR.pivotY);

    upperPivot.position.set(uPivot.x, uPivot.y, baseZ + 0.016);
    legLPivot.position.set(lPivot.x, lPivot.y, baseZ + 0.004);
    legRPivot.position.set(rPivot.x, rPivot.y, baseZ + 0.004);
    root.add(legLPivot, legRPivot, upperPivot);

    const materials: THREE.MeshBasicMaterial[] = [];

    const attach = (pivot: THREE.Group, part: RigPartMeta, renderOrder: number) => {
      const tex = this.loadTex(`${baseUrl}/${part.file}`);
      const mat = this.makeMat(tex, 0);
      materials.push(mat);

      const geo = new THREE.PlaneGeometry(part.w * pxToUnit, part.h * pxToUnit);
      this.disposables.push(geo);

      const mesh = new THREE.Mesh(geo, mat);
      const cx = part.x + part.w * 0.5;
      const cy = part.y + part.h * 0.5;
      mesh.position.set(
        (cx - part.pivotX) * pxToUnit,
        -(cy - part.pivotY) * pxToUnit,
        0,
      );
      mesh.renderOrder = renderOrder;
      pivot.add(mesh);
    };

    attach(legLPivot, parts.legL, 11);
    attach(legRPivot, parts.legR, 11);
    attach(upperPivot, parts.upper, 13);

    return {
      root,
      upperPivot,
      legLPivot,
      legRPivot,
      upperRestY: uPivot.y,
      legLRestY: lPivot.y,
      legRRestY: rPivot.y,
      materials,
      opacity: 0,
    };
  }

  private buildPoseSprite(
    parent: THREE.Group,
    baseUrl: string,
    info: SpriteMeta,
    pxToUnit: number,
    zOffset: number,
    renderOrder: number,
  ): PoseSprite {
    const tex = this.loadTex(`${baseUrl}/${info.file}`);
    const mat = this.makeMat(tex, 0);
    const meshW = info.w * pxToUnit;
    const meshH = info.h * pxToUnit;
    const geo = new THREE.PlaneGeometry(meshW, meshH);
    this.disposables.push(geo);

    const mesh = new THREE.Mesh(geo, mat);
    // Ground exact sneaker bottom directly on y = 0
    const bottomGap = info.h - info.footBottomY;
    const baseY = meshH * 0.5 - bottomGap * pxToUnit;
    mesh.position.set(0, baseY, zOffset);
    mesh.renderOrder = renderOrder;
    parent.add(mesh);
    return { mesh, mat, baseY, opacity: 0 };
  }

  private async init(): Promise<void> {
    const manifest = await loadManifest(this.gender);
    if (this.disposed) return;

    const baseUrl = `/assets/mushar/sprites/${this.gender}`;
    const pxToUnit = this.worldHeight / manifest._frontHeight;

    this.frontRig = this.buildSlicedRig(baseUrl, manifest._frontRig, pxToUnit, 0.0);
    this.backRig = this.buildSlicedRig(baseUrl, manifest._backRig, pxToUnit, -0.02);
    this.bodyPivot.add(this.frontRig.root, this.backRig.root);

    this.rightGroup.position.z = 0.005;
    this.leftGroup.position.z = 0.005;
    this.bodyPivot.add(this.rightGroup, this.leftGroup);

    this.rightSprites = {
      side: this.buildPoseSprite(this.rightGroup, baseUrl, manifest.side, pxToUnit, 0.0, 12),
      walk: this.buildPoseSprite(this.rightGroup, baseUrl, manifest.walk, pxToUnit, 0.008, 13),
      run: this.buildPoseSprite(this.rightGroup, baseUrl, manifest.run, pxToUnit, 0.016, 14),
    };

    this.leftSprites = {
      side: this.buildPoseSprite(this.leftGroup, baseUrl, manifest.side_l, pxToUnit, 0.0, 12),
      walk: this.buildPoseSprite(this.leftGroup, baseUrl, manifest.walk_l, pxToUnit, 0.008, 13),
      run: this.buildPoseSprite(this.leftGroup, baseUrl, manifest.run_l, pxToUnit, 0.016, 14),
    };

    this.jumpSprite = this.buildPoseSprite(this.bodyPivot, baseUrl, manifest.jump, pxToUnit, 0.028, 16);
    // Raise jump pose slightly so tucked sneakers look joyful & airborne
    this.jumpSprite.baseY += 0.24;
    this.jumpSprite.mesh.position.y = this.jumpSprite.baseY;

    // Start immediately visible in clean front standing pose
    setGroupOpacity(this.frontRig.materials, 1);
    this.dirOpacity.front = 1;
    this.ready = true;
  }

  /**
   * Pick cardinal facing direction from camera-relative velocity with hysteresis band (~12°)
   * so diagonal movement near 45° / 135° never flickers between sprites.
   */
  private resolveDirection(relRight: number, relForward: number): FacingDir {
    // Angle: 0 = toward camera (front), +PI/2 = screen right, -PI/2 = screen left, ±PI = away (back)
    const relYaw = Math.atan2(relRight, -relForward);
    const absDeg = Math.abs(THREE.MathUtils.radToDeg(relYaw));
    const cur = this.currentDir;

    // Sticky hysteresis keeps current view slightly wider before switching
    const frontMax = cur === 'front' ? 60 : 48;
    const backMin = cur === 'back' ? 120 : 132;

    if (absDeg <= frontMax) return 'front';
    if (absDeg >= backMin) return 'back';
    return relYaw >= 0 ? 'right' : 'left';
  }

  public getFacingDir(): FacingDir {
    return this.currentDir;
  }

  private animateVerticalRig(
    rig: ArticulatedGroup,
    isBack: boolean,
    moveBlend: number,
    runBlend: number,
    stridePhase: number,
    jumpPhase: DirectionalJumpPhase,
    jumpPhaseProgress: number,
    elapsed: number,
    dt: number,
  ): void {
    let bodyY = Math.sin(elapsed * 2.0) * 0.015;
    let upperRotZ = 0;
    let legLRotZ = 0;
    let legRRotZ = 0;
    let legLSy = 1.0;
    let legRSy = 1.0;
    let legLY = 0;
    let legRY = 0;

    if (jumpPhase === 'crouch') {
      const t = Math.sin(jumpPhaseProgress * Math.PI * 0.5);
      bodyY = -0.14 * t;
      legLSy = 1.0 - 0.16 * t;
      legRSy = 1.0 - 0.16 * t;
      legLRotZ = -0.09 * t;
      legRRotZ = 0.09 * t;
    } else if (jumpPhase === 'land') {
      const bell = Math.sin(jumpPhaseProgress * Math.PI);
      bodyY = -0.125 * bell;
      legLSy = 1.0 - 0.14 * bell;
      legRSy = 1.0 - 0.14 * bell;
      legLRotZ = -0.08 * bell;
      legRRotZ = 0.08 * bell;
    } else if (moveBlend > 0.005) {
      // Genuine alternating left/right leg stepping synced to velocity!
      const s = Math.sin(stridePhase);
      const liftL = Math.max(0, s);
      const liftR = Math.max(0, -s);

      const swing = THREE.MathUtils.lerp(0.085, 0.14, runBlend) * moveBlend;
      const shorten = THREE.MathUtils.lerp(0.14, 0.24, runBlend) * moveBlend;
      const lift = THREE.MathUtils.lerp(0.10, 0.17, runBlend) * moveBlend;

      // Viewer-left leg lifts & bends slightly outward; viewer-right stays planted flat on y=0!
      legLRotZ = -liftL * swing;
      legLSy = 1.0 - liftL * shorten;
      legLY = liftL * lift;

      legRRotZ = liftR * swing;
      legRSy = 1.0 - liftR * shorten;
      legRY = liftR * lift;

      // Natural weight transfer bob & subtle contrapposto hip sway (calm, NOT exaggerated!)
      bodyY = Math.abs(s) * THREE.MathUtils.lerp(0.048, 0.095, runBlend) * moveBlend;
      upperRotZ = -s * THREE.MathUtils.lerp(0.022, 0.042, runBlend) * moveBlend * (isBack ? -1 : 1);
    }

    const lam = jumpPhase === 'crouch' || jumpPhase === 'land' ? 24 : 16;
    rig.upperPivot.position.y = THREE.MathUtils.damp(rig.upperPivot.position.y, rig.upperRestY + bodyY, lam, dt);
    rig.upperPivot.rotation.z = THREE.MathUtils.damp(rig.upperPivot.rotation.z, upperRotZ, lam, dt);

    rig.legLPivot.rotation.z = THREE.MathUtils.damp(rig.legLPivot.rotation.z, legLRotZ, lam, dt);
    rig.legLPivot.scale.y = THREE.MathUtils.damp(rig.legLPivot.scale.y, legLSy, lam, dt);
    rig.legLPivot.position.y = THREE.MathUtils.damp(rig.legLPivot.position.y, rig.legLRestY + legLY, lam, dt);

    rig.legRPivot.rotation.z = THREE.MathUtils.damp(rig.legRPivot.rotation.z, legRRotZ, lam, dt);
    rig.legRPivot.scale.y = THREE.MathUtils.damp(rig.legRPivot.scale.y, legRSy, lam, dt);
    rig.legRPivot.position.y = THREE.MathUtils.damp(rig.legRPivot.position.y, rig.legRRestY + legRY, lam, dt);
  }

  private animateSideGroup(
    sprites: { side: PoseSprite; walk: PoseSprite; run: PoseSprite },
    groupOpacity: number,
    moveBlend: number,
    runBlend: number,
    stridePhase: number,
    facingSign: 1 | -1,
    jumpPhase: DirectionalJumpPhase,
    jumpPhaseProgress: number,
    elapsed: number,
    dt: number,
  ): void {
    // When idle -> 100% crisp profile `side`.
    // When walking -> smooth rhythmic cycle between `side` (feet passing!) and `walk` (stride extension!)
    // When running -> smooth transition into dynamic `run` stride with athletic bounce!
    const cyclePulse = 0.5 - 0.5 * Math.cos(stridePhase * 2); // 0 -> 1 -> 0 twice per stride
    let wSide = 1;
    let wWalk = 0;
    let wRun = 0;

    if (jumpPhase === 'ground' && moveBlend > 0.01) {
      // Blend from standing side into walk stride rhythmically
      const walkPoseWeight = THREE.MathUtils.lerp(0.28, 1.0, cyclePulse) * moveBlend;
      wRun = runBlend * THREE.MathUtils.lerp(0.68, 1.0, cyclePulse);
      wWalk = Math.max(0, walkPoseWeight * (1 - wRun * 0.78));
      wSide = Math.max(0, 1 - Math.max(wWalk, wRun));
    }

    // Normalize weights so cross-fade stays rich and opaque (zero ghosting!)
    const total = Math.max(0.001, wSide + wWalk + wRun);
    const tSide = (wSide / total) * groupOpacity;
    const tWalk = (wWalk / total) * groupOpacity;
    const tRun = (wRun / total) * groupOpacity;

    const fadeLam = 24;
    sprites.side.opacity = THREE.MathUtils.damp(sprites.side.opacity, tSide, fadeLam, dt);
    sprites.walk.opacity = THREE.MathUtils.damp(sprites.walk.opacity, tWalk, fadeLam, dt);
    sprites.run.opacity = THREE.MathUtils.damp(sprites.run.opacity, tRun, fadeLam, dt);

    // Subtle vertical bounce & forward lean synced strictly to stride!
    let bobY = Math.sin(elapsed * 2.0) * 0.014;
    let leanZ = 0;
    let sy = 1.0;

    if (jumpPhase === 'crouch') {
      const t = Math.sin(jumpPhaseProgress * Math.PI * 0.5);
      sy = 1.0 - 0.1 * t;
      leanZ = -0.05 * facingSign * t;
    } else if (jumpPhase === 'land') {
      const bell = Math.sin(jumpPhaseProgress * Math.PI);
      sy = 1.0 - 0.085 * bell;
      leanZ = -0.03 * facingSign * bell;
    } else if (moveBlend > 0.01) {
      const strideBob = Math.abs(Math.sin(stridePhase));
      bobY = strideBob * THREE.MathUtils.lerp(0.065, 0.14, runBlend) * moveBlend;
      leanZ = -facingSign * THREE.MathUtils.lerp(0.025, 0.065, runBlend) * moveBlend;
    }

    const applySprite = (sp: PoseSprite, extraLean: number) => {
      sp.mat.opacity = sp.opacity;
      sp.mat.visible = sp.opacity > 0.015;
      if (sp.mat.visible) {
        sp.mesh.position.y = sp.baseY + bobY;
        sp.mesh.rotation.z = leanZ + extraLean;
        sp.mesh.scale.set(1, sy, 1);
      }
    };

    applySprite(sprites.side, 0);
    applySprite(sprites.walk, -facingSign * 0.015 * moveBlend);
    applySprite(sprites.run, -facingSign * 0.025 * runBlend);
  }

  public updateAnimation({
    horizontalSpeed,
    maxRunSpeed,
    stridePhase,
    jumpPhase,
    jumpPhaseProgress,
    relRight,
    relForward,
    forceFront = false,
    greetWaveActive = false,
    dt,
    elapsed,
  }: DirectionalAnimParams): void {
    if (!this.ready || !this.frontRig || !this.backRig || !this.rightSprites || !this.leftSprites || !this.jumpSprite) {
      return;
    }

    const speedRatio = THREE.MathUtils.clamp(horizontalSpeed / Math.max(0.01, maxRunSpeed), 0, 1.1);
    const moveBlend = THREE.MathUtils.smoothstep(speedRatio, 0.02, 0.16);
    const runBlend = THREE.MathUtils.smoothstep(speedRatio, 0.45, 0.92);

    // 1. Update cardinal facing direction from camera-relative velocity (retains last direction when stopped!)
    if (forceFront) {
      this.currentDir = 'front';
    } else if (Math.hypot(relRight, relForward) > 0.18) {
      this.currentDir = this.resolveDirection(relRight, relForward);
      if (this.currentDir === 'right') this.lastFacingSign = 1;
      else if (this.currentDir === 'left') this.lastFacingSign = -1;
    }

    // 2. Joyful airborne jump pose blend
    const isAirborne = jumpPhase === 'rise' || jumpPhase === 'fall';
    const targetJump = isAirborne ? 1 : 0;
    this.jumpBlend = THREE.MathUtils.damp(this.jumpBlend, targetJump, isAirborne ? 22 : 16, dt);

    const groundVis = 1 - this.jumpBlend;
    const dirs: FacingDir[] = ['front', 'right', 'back', 'left'];
    const dirLambda = 18;
    for (const d of dirs) {
      const target = d === this.currentDir ? groundVis : 0;
      this.dirOpacity[d] = THREE.MathUtils.damp(this.dirOpacity[d], target, dirLambda, dt);
    }

    // 3. Subtle body squash/stretch & greeting hop energy on Start screen
    let bodyScaleY = 1.0;
    let bodyRotZ = 0;
    if (greetWaveActive && jumpPhase === 'ground') {
      bodyScaleY = 1 + Math.sin(elapsed * 12) * 0.032;
      bodyRotZ = Math.sin(elapsed * 9) * 0.04;
    }
    this.bodyPivot.scale.y = THREE.MathUtils.damp(this.bodyPivot.scale.y, bodyScaleY, 16, dt);
    this.bodyPivot.rotation.z = THREE.MathUtils.damp(this.bodyPivot.rotation.z, bodyRotZ, 16, dt);

    // 4. Animate active & fading directional views cleanly
    this.animateVerticalRig(this.frontRig, false, moveBlend, runBlend, stridePhase, jumpPhase, jumpPhaseProgress, elapsed, dt);
    this.animateVerticalRig(this.backRig, true, moveBlend, runBlend, stridePhase, jumpPhase, jumpPhaseProgress, elapsed, dt);
    setGroupOpacity(this.frontRig.materials, this.dirOpacity.front);
    setGroupOpacity(this.backRig.materials, this.dirOpacity.back);

    this.animateSideGroup(this.rightSprites, this.dirOpacity.right, moveBlend, runBlend, stridePhase, 1, jumpPhase, jumpPhaseProgress, elapsed, dt);
    this.animateSideGroup(this.leftSprites, this.dirOpacity.left, moveBlend, runBlend, stridePhase, -1, jumpPhase, jumpPhaseProgress, elapsed, dt);

    // 5. Animate joyful mid-air `jump.png` pose (with subtle tilt matching horizontal motion!)
    this.jumpSprite.mat.opacity = this.jumpBlend;
    this.jumpSprite.mat.visible = this.jumpBlend > 0.015;
    if (this.jumpSprite.mat.visible) {
      const airTilt = jumpPhase === 'rise'
        ? -this.lastFacingSign * 0.06 * moveBlend
        : this.lastFacingSign * 0.04 * moveBlend;
      const airStretch = jumpPhase === 'rise' ? 1.04 : 0.99;
      this.jumpSprite.mesh.rotation.z = THREE.MathUtils.damp(this.jumpSprite.mesh.rotation.z, airTilt, 14, dt);
      this.jumpSprite.mesh.scale.set(1, THREE.MathUtils.damp(this.jumpSprite.mesh.scale.y, airStretch, 14, dt), 1);
      // Horizontal flip of jump pose ONLY when strictly moving left? NO — jump pose has visible chest «مُشار» logo!
      // Keep scale.x ALWAYS +1 on jump sprite so the Arabic logo stays 100% readable & un-mirrored!
      this.jumpSprite.mesh.scale.x = 1;
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
