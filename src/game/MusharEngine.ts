import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildMusharWorld, BuiltWorld } from './worldBuilder';
import {
  DirectionalCharacterRig,
  DirectionalJumpPhase,
} from './DirectionalCharacterRig';
import { createContactShadowTexture } from './textures';
import {
  CharacterGender,
  NearbyPrompt,
  ScreenMode,
  ZoneId,
} from './types';
import { ZONES } from './worldData';

export interface EngineCallbacks {
  onCollect: (id: string, kind: 'star' | 'coin') => void;
  onNearbyChange: (prompt: NearbyPrompt | null) => void;
  onZoneChange: (zoneId: ZoneId) => void;
  onWebGLContextLost?: () => void;
}

const STANDEE_HEIGHT = 2.95;
const MAX_RUN_SPEED = 8.4;
const CROUCH_DURATION = 0.09;
const LAND_DURATION = 0.135;
const JUMP_LAUNCH_VEL = 8.4;
const GRAVITY = 21.5;

const _camTarget = new THREE.Vector3();
const _camPosTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

function dampAngle(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function createDirectionRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);
  // Subtle warm gold ground ring
  ctx.strokeStyle = 'rgba(245, 185, 66, 0.55)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(c, c, 86, 0, Math.PI * 2);
  ctx.stroke();

  // Soft forward pointer chevron pointing toward -Y on canvas (+Z in world after -PI/2 X rotation)
  ctx.fillStyle = 'rgba(245, 185, 66, 0.85)';
  ctx.beginPath();
  ctx.moveTo(c, size - 16);
  ctx.lineTo(c - 26, size - 54);
  ctx.lineTo(c + 26, size - 54);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const detectSoftwareGl = (): boolean => {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
};

export class MusharEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: BuiltWorld;

  // Multi-directional character rigs built from the EXACT user turnaround sprites + crisp 3-hand «مُشار» logo
  private rigs: Record<CharacterGender, DirectionalCharacterRig>;
  private playerRoot: THREE.Group;
  private playerShadow: THREE.Mesh;
  private directionRing: THREE.Mesh;
  private currentGender: CharacterGender;

  private isSoftwareGl: boolean;
  private pmremGenerator: THREE.PMREMGenerator;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;

  // Game state
  private screenMode: ScreenMode = 'start';
  private pausedForOverlay = false;
  private currentZone: ZoneId = 'home';
  private lastNearbyId: string | null = null;

  // Physics & smooth motion state
  private playerPos = new THREE.Vector3(0, 0, 10.5);
  private playerVelX = 0;
  private playerVelZ = 0;
  private playerVelY = 0;
  private moveYaw = Math.PI;
  private stridePhase = 0;
  private jumpPhase: DirectionalJumpPhase = 'ground';
  private jumpPhaseTimer = 0;
  private pendingJumpLaunchVel = JUMP_LAUNCH_VEL;
  private greetWaveTimer = 0;

  private joyInput = { x: 0, y: 0 };
  private keyState = new Set<string>();

  // Free 360° Orbital Camera state
  private cameraYaw = 0;
  private cameraPitch = 0.34;
  private targetCameraYaw = 0;
  private targetCameraPitch = 0.34;
  private cameraDist = 9.2;

  // Start screen interactive camera orbit
  private startYaw = 0.14;
  private startPitch = 0.15;
  private targetStartYaw = 0.14;
  private targetStartPitch = 0.15;

  // Smooth camera current states
  private curCamPos = new THREE.Vector3(1.1, 2.7, 17.6);
  private curCamLook = new THREE.Vector3(0, 1.5, 10.5);

  constructor(
    container: HTMLElement,
    initialGender: CharacterGender,
    collectedIds: string[],
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentGender = initialGender;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || 1024,
      container.clientHeight || 768,
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xfbe9ce);
    this.scene.fog = new THREE.FogExp2(0xfbe6ca, 0.012);

    this.camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || 1024) / (container.clientHeight || 768),
      0.1,
      220,
    );

    // Studio environment reflection for golden stars, fountain & domes
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;

    const hemi = new THREE.HemisphereLight(0xcceaff, 0xc79564, 0.85);
    hemi.position.set(0, 40, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.52);
    sun.position.set(22, 34, 24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0xffcf9e, 0.55);
    rimLight.position.set(-18, 14, -22);
    this.scene.add(rimLight);

    // Build Rich 3D Village World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildMusharWorld(maxAniso);
    this.scene.add(this.world.group);

    // Restore already-collected stars/coins
    const collectedSet = new Set(collectedIds);
    for (const c of this.world.collectibles) {
      if (collectedSet.has(c.id)) {
        c.collected = true;
        c.mesh.visible = false;
      }
    }

    // Build BOTH articulated 2D skeletal rigs directly from the EXACT original boy & girl PNG layers!
    this.playerRoot = new THREE.Group();
    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.visible = true;
    this.scene.add(this.playerRoot);

    this.rigs = {
      boy: new DirectionalCharacterRig('boy', STANDEE_HEIGHT, maxAniso),
      girl: new DirectionalCharacterRig('girl', STANDEE_HEIGHT, maxAniso),
    };
    this.rigs.boy.root.visible = initialGender === 'boy';
    this.rigs.girl.root.visible = initialGender === 'girl';
    this.playerRoot.add(this.rigs.boy.root, this.rigs.girl.root);

    // Soft grounded contact shadow underneath exact PNG sneakers
    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.5),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.set(this.playerPos.x, 0.045, this.playerPos.z);
    this.scene.add(this.playerShadow);

    // Subtle golden ground direction ring (rotates toward travel direction without touching character art!)
    const ringMat = new THREE.MeshBasicMaterial({
      map: createDirectionRingTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.directionRing = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), ringMat);
    this.directionRing.rotation.x = -Math.PI / 2;
    this.directionRing.position.set(this.playerPos.x, 0.055, this.playerPos.z);
    this.directionRing.renderOrder = 1;
    this.scene.add(this.directionRing);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.lastTime = performance.now();
    this.tick();
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keyState.add(e.code);
    if (e.code === 'Space') {
      this.triggerJump();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keyState.delete(e.code);
  };

  public setScreenMode(mode: ScreenMode): void {
    const enteringPlay = mode === 'play' && this.screenMode !== 'play';
    this.screenMode = mode;
    if (mode !== 'play') {
      this.joyInput.x = 0;
      this.joyInput.y = 0;
    }
    if (enteringPlay) {
      this.playerRoot.visible = true;
      this.playerPos.y = 0;
      this.playerVelY = 0;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.jumpPhase = 'ground';
      this.jumpPhaseTimer = 0;
      this.greetWaveTimer = 0;
    }
  }

  public setOverlayPaused(paused: boolean): void {
    this.pausedForOverlay = paused;
    if (paused) {
      this.joyInput.x = 0;
      this.joyInput.y = 0;
    }
  }

  public setCharacterGender(gender: CharacterGender): void {
    this.currentGender = gender;
    this.rigs.boy.root.visible = gender === 'boy';
    this.rigs.girl.root.visible = gender === 'girl';
    this.playerRoot.visible = true;
  }

  public setJoystick(x: number, y: number): void {
    this.joyInput.x = THREE.MathUtils.clamp(x, -1, 1);
    this.joyInput.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public orbitCamera(deltaYaw: number, deltaPitch: number): void {
    if (this.screenMode === 'start') {
      this.targetStartYaw -= deltaYaw;
      this.targetStartPitch = THREE.MathUtils.clamp(
        this.targetStartPitch + deltaPitch,
        0.04,
        0.65,
      );
      return;
    }
    if (this.screenMode !== 'play' || this.pausedForOverlay) return;
    this.targetCameraYaw -= deltaYaw;
    this.targetCameraPitch = THREE.MathUtils.clamp(
      this.targetCameraPitch + deltaPitch,
      0.14,
      0.96,
    );
  }

  public resetCamera(): void {
    this.targetCameraYaw = 0;
    this.targetCameraPitch = 0.34;
  }

  public triggerJump(): void {
    if (this.pausedForOverlay) return;
    if (this.jumpPhase === 'ground' || this.jumpPhase === 'land') {
      this.jumpPhase = 'crouch';
      this.jumpPhaseTimer = 0;
      this.pendingJumpLaunchVel = JUMP_LAUNCH_VEL;
    }
  }

  public triggerGreetHop(): void {
    this.greetWaveTimer = 1.4;
    if (this.jumpPhase === 'ground' || this.jumpPhase === 'land') {
      this.jumpPhase = 'crouch';
      this.jumpPhaseTimer = 0;
      this.pendingJumpLaunchVel = 5.4;
    }
  }

  public teleportToZone(zoneId: ZoneId): void {
    const z = ZONES.find((item) => item.id === zoneId);
    if (!z) return;
    this.playerPos.set(z.center[0], 0, z.center[1]);
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerVelY = 0;
    this.jumpPhase = 'ground';
    this.jumpPhaseTimer = 0;
    this.playerRoot.position.copy(this.playerPos);
    this.currentZone = zoneId;
    this.callbacks.onZoneChange(zoneId);
  }

  public resetCollectibles(): void {
    for (const c of this.world.collectibles) {
      c.collected = false;
      c.mesh.visible = true;
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 75);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    this.updateSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateSimulation(dt: number): void {
    this.world.updateWorld(dt, this.elapsed);

    if (this.greetWaveTimer > 0) {
      this.greetWaveTimer = Math.max(0, this.greetWaveTimer - dt);
    }

    // Smooth camera orbit angles
    this.cameraYaw = THREE.MathUtils.damp(
      this.cameraYaw,
      this.targetCameraYaw,
      10,
      dt,
    );
    this.cameraPitch = THREE.MathUtils.damp(
      this.cameraPitch,
      this.targetCameraPitch,
      10,
      dt,
    );
    this.startYaw = THREE.MathUtils.damp(
      this.startYaw,
      this.targetStartYaw,
      9,
      dt,
    );
    this.startPitch = THREE.MathUtils.damp(
      this.startPitch,
      this.targetStartPitch,
      9,
      dt,
    );

    // 1. Velocity-based horizontal movement with smooth acceleration & braking
    const canMove = this.screenMode === 'play' && !this.pausedForOverlay;
    let targetVelX = 0;
    let targetVelZ = 0;
    let inputMag = 0;

    if (canMove) {
      let inX = this.joyInput.x;
      let inY = this.joyInput.y;

      if (this.keyState.has('KeyA') || this.keyState.has('ArrowLeft')) inX -= 1;
      if (this.keyState.has('KeyD') || this.keyState.has('ArrowRight')) inX += 1;
      if (this.keyState.has('KeyW') || this.keyState.has('ArrowUp')) inY -= 1;
      if (this.keyState.has('KeyS') || this.keyState.has('ArrowDown')) inY += 1;

      const rawMag = Math.hypot(inX, inY);
      inputMag = Math.min(1, rawMag);
      if (rawMag > 0.08) {
        const nx = inX / rawMag;
        const ny = inY / rawMag;

        const forwardX = -Math.sin(this.cameraYaw);
        const forwardZ = -Math.cos(this.cameraYaw);
        const rightX = Math.cos(this.cameraYaw);
        const rightZ = -Math.sin(this.cameraYaw);

        const worldDirX = rightX * nx + forwardX * -ny;
        const worldDirZ = rightZ * nx + forwardZ * -ny;

        // Smooth walk -> run speed curve proportional to joystick push
        const targetSpeed =
          inputMag < 0.55
            ? THREE.MathUtils.lerp(1.6, 4.4, inputMag / 0.55)
            : THREE.MathUtils.lerp(4.4, MAX_RUN_SPEED, (inputMag - 0.55) / 0.45);

        targetVelX = worldDirX * targetSpeed;
        targetVelZ = worldDirZ * targetSpeed;
      }
    }

    const accelLambda =
      this.jumpPhase === 'rise' || this.jumpPhase === 'fall'
        ? 4.2
        : inputMag > 0.08
          ? 7.2
          : 10.5;
    this.playerVelX = THREE.MathUtils.damp(
      this.playerVelX,
      targetVelX,
      accelLambda,
      dt,
    );
    this.playerVelZ = THREE.MathUtils.damp(
      this.playerVelZ,
      targetVelZ,
      accelLambda,
      dt,
    );

    const horizontalSpeed = Math.hypot(this.playerVelX, this.playerVelZ);
    if (horizontalSpeed < 0.03 && inputMag <= 0.08) {
      this.playerVelX = 0;
      this.playerVelZ = 0;
    }

    if (canMove) {
      this.playerPos.x += this.playerVelX * dt;
      this.playerPos.z += this.playerVelZ * dt;

      if (horizontalSpeed > 0.18) {
        const desiredYaw = Math.atan2(this.playerVelX, this.playerVelZ);
        this.moveYaw = dampAngle(this.moveYaw, desiredYaw, 11.5, dt);
      }

      // Keep inside valley boundary
      const maxDist = 29;
      const distFromOrigin = Math.hypot(this.playerPos.x, this.playerPos.z);
      if (distFromOrigin > maxDist) {
        const s = maxDist / distFromOrigin;
        this.playerPos.x *= s;
        this.playerPos.z *= s;
      }

      // Smooth circle collisions against buildings & fountain
      const pRad = 0.65;
      for (let i = 0; i < this.world.colliders.length; i++) {
        const col = this.world.colliders[i];
        const dx = this.playerPos.x - col.x;
        const dz = this.playerPos.z - col.z;
        const d = Math.hypot(dx, dz);
        const minD = col.radius + pRad;
        if (d < minD && d > 0.001) {
          const push = (minD - d) / d;
          this.playerPos.x += dx * push;
          this.playerPos.z += dz * push;
        }
      }

      // Collectible pickup
      for (let i = 0; i < this.world.collectibles.length; i++) {
        const c = this.world.collectibles[i];
        if (c.collected) continue;
        const d = Math.hypot(this.playerPos.x - c.x, this.playerPos.z - c.z);
        if (d < 1.55) {
          c.collected = true;
          c.mesh.visible = false;
          this.callbacks.onCollect(c.id, c.kind);
        }
      }

      // Zone detection
      let closestZone: ZoneId = this.currentZone;
      let bestDist = Infinity;
      for (const z of ZONES) {
        const d = Math.hypot(
          this.playerPos.x - z.center[0],
          this.playerPos.z - z.center[1],
        );
        if (d < z.radius && d < bestDist) {
          bestDist = d;
          closestZone = z.id;
        }
      }
      if (closestZone !== this.currentZone) {
        this.currentZone = closestZone;
        this.callbacks.onZoneChange(closestZone);
      }

      // Nearby interactable detection
      let nearest: NearbyPrompt | null = null;
      let nearestDist = Infinity;
      for (const item of this.world.interactables) {
        const d = Math.hypot(
          this.playerPos.x - item.x,
          this.playerPos.z - item.z,
        );
        if (d <= item.radius && d < nearestDist) {
          nearestDist = d;
          nearest = {
            id: item.id,
            label: item.label,
            zoneId: item.zoneId,
            kind: item.kind,
          };
        }
      }
      const nextId = nearest?.id ?? null;
      if (nextId !== this.lastNearbyId) {
        this.lastNearbyId = nextId;
        this.callbacks.onNearbyChange(nearest);
      }
    }

    // 2. Clean 4-phase jump state machine (subtle crouch -> rise -> fall -> soft land)
    let jumpPhaseProgress = 0;
    if (this.jumpPhase === 'crouch') {
      this.jumpPhaseTimer += dt;
      jumpPhaseProgress = Math.min(1, this.jumpPhaseTimer / CROUCH_DURATION);
      if (this.jumpPhaseTimer >= CROUCH_DURATION) {
        this.jumpPhase = 'rise';
        this.jumpPhaseTimer = 0;
        this.playerVelY = this.pendingJumpLaunchVel;
      }
    } else if (this.jumpPhase === 'rise' || this.jumpPhase === 'fall') {
      this.playerVelY -= GRAVITY * dt;
      this.playerPos.y += this.playerVelY * dt;
      if (this.playerVelY < 0) {
        this.jumpPhase = 'fall';
      }
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        this.playerVelY = 0;
        this.jumpPhase = 'land';
        this.jumpPhaseTimer = 0;
      }
    } else if (this.jumpPhase === 'land') {
      this.jumpPhaseTimer += dt;
      jumpPhaseProgress = Math.min(1, this.jumpPhaseTimer / LAND_DURATION);
      if (this.jumpPhaseTimer >= LAND_DURATION) {
        this.jumpPhase = 'ground';
        this.jumpPhaseTimer = 0;
      }
    }

    // 3. Drive REAL hierarchical 2D skeletal limb animation synced strictly to world velocity!
    const speedRatio = THREE.MathUtils.clamp(horizontalSpeed / MAX_RUN_SPEED, 0, 1);
    const moveBlend = THREE.MathUtils.smoothstep(speedRatio, 0.02, 0.16);

    if (this.jumpPhase === 'ground' && horizontalSpeed > 0.05) {
      this.stridePhase += horizontalSpeed * dt * 2.15;
    }

    this.playerRoot.position.copy(this.playerPos);

    // Keep exact front-facing orientation toward camera so the 3-hand Arabic logo is NEVER mirrored!
    const dxCam = this.camera.position.x - this.playerPos.x;
    const dzCam = this.camera.position.z - this.playerPos.z;
    this.playerRoot.rotation.y = Math.atan2(dxCam, dzCam);

    // Project world velocity onto live camera screen axes so movement direction matches view:
    // +relForward = away from camera -> back view, -relForward = toward camera -> front view,
    // +relRight = screen right -> right view, -relRight = screen left -> left view!
    const camFwdX = -Math.sin(this.cameraYaw);
    const camFwdZ = -Math.cos(this.cameraYaw);
    const camRightX = Math.cos(this.cameraYaw);
    const camRightZ = -Math.sin(this.cameraYaw);
    const relRight = this.playerVelX * camRightX + this.playerVelZ * camRightZ;
    const relForward = this.playerVelX * camFwdX + this.playerVelZ * camFwdZ;

    this.rigs[this.currentGender].updateAnimation({
      horizontalSpeed: canMove ? horizontalSpeed : 0,
      maxRunSpeed: MAX_RUN_SPEED,
      stridePhase: this.stridePhase,
      jumpPhase: this.jumpPhase,
      jumpPhaseProgress,
      relRight: canMove ? relRight : 0,
      relForward: canMove ? relForward : 0,
      forceFront: this.screenMode === 'start' || this.screenMode === 'select',
      greetWaveActive: this.screenMode === 'start' && this.greetWaveTimer > 0,
      dt,
      elapsed: this.elapsed,
    });

    // Grounded contact shadow tracks character jump height
    this.playerShadow.position.set(this.playerPos.x, 0.045, this.playerPos.z);
    const shScale = Math.max(0.45, 1 - this.playerPos.y * 0.14);
    this.playerShadow.scale.setScalar(shScale);

    // Subtle ground direction marker rotates cleanly with movement direction
    this.directionRing.position.set(this.playerPos.x, 0.055, this.playerPos.z);
    this.directionRing.rotation.z = this.moveYaw;
    const ringMat = this.directionRing.material as THREE.MeshBasicMaterial;
    const targetRingOpacity = canMove && moveBlend > 0.05 ? 0.55 * moveBlend : 0;
    ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, targetRingOpacity, 10, dt);

    // Camera choreography
    if (this.screenMode === 'start') {
      const sDist = 7.4;
      const hDist = Math.cos(this.startPitch) * sDist;
      const vDist = Math.sin(this.startPitch) * sDist;
      _camPosTarget.set(
        this.playerPos.x + Math.sin(this.startYaw) * hDist,
        vDist + 1.55,
        this.playerPos.z + Math.cos(this.startYaw) * hDist,
      );
      _camTarget.set(this.playerPos.x, 1.48, this.playerPos.z);
    } else if (this.screenMode === 'select') {
      const ang = Math.sin(this.elapsed * 0.22) * 0.35;
      _camPosTarget.set(Math.sin(ang) * 16, 7.5, Math.cos(ang) * 18 + 4);
      _camTarget.set(0, 1.6, 5);
    } else {
      const horizDist = Math.cos(this.cameraPitch) * this.cameraDist;
      const vertDist = Math.sin(this.cameraPitch) * this.cameraDist;
      _camPosTarget.set(
        this.playerPos.x + Math.sin(this.cameraYaw) * horizDist,
        this.playerPos.y * 0.28 + vertDist + 1.55,
        this.playerPos.z + Math.cos(this.cameraYaw) * horizDist,
      );
      _camTarget.set(
        this.playerPos.x,
        this.playerPos.y * 0.28 + 1.4,
        this.playerPos.z,
      );
    }

    const camLambda = 8.5;
    this.curCamPos.x = THREE.MathUtils.damp(this.curCamPos.x, _camPosTarget.x, camLambda, dt);
    this.curCamPos.y = THREE.MathUtils.damp(this.curCamPos.y, _camPosTarget.y, camLambda, dt);
    this.curCamPos.z = THREE.MathUtils.damp(this.curCamPos.z, _camPosTarget.z, camLambda, dt);
    this.curCamLook.x = THREE.MathUtils.damp(this.curCamLook.x, _camTarget.x, camLambda + 1, dt);
    this.curCamLook.y = THREE.MathUtils.damp(this.curCamLook.y, _camTarget.y, camLambda + 1, dt);
    this.curCamLook.z = THREE.MathUtils.damp(this.curCamLook.z, _camTarget.z, camLambda + 1, dt);

    this.camera.position.copy(this.curCamPos);
    _lookTarget.copy(this.curCamLook);
    this.camera.lookAt(_lookTarget);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.rigs.boy.dispose();
    this.rigs.girl.dispose();
    (this.directionRing.material as THREE.MeshBasicMaterial).map?.dispose();
    (this.directionRing.material as THREE.MeshBasicMaterial).dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
