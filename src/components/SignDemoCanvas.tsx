import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { getSignById, NEUTRAL_IDLE_RIGHT_POSE } from '../game/signLanguage';
import { FingerPose, ThumbPose } from '../game/types';

interface SignDemoCanvasProps {
  signId: string | null;
  playing: boolean;
  slowMotion: boolean;
  replayToken: number;
  yawOffset: number;
}

interface FingerRig {
  mcp: THREE.Group;
  pip: THREE.Group;
  dip: THREE.Group;
}

interface ThumbRig {
  base: THREE.Group;
  prox: THREE.Group;
  dist: THREE.Group;
}

function makeFinger(
  skinMat: THREE.Material,
  nailMat: THREE.Material,
  l1: number,
  l2: number,
  l3: number,
  r: number,
  x: number,
  y: number,
): FingerRig {
  const mcp = new THREE.Group();
  mcp.position.set(x, y, 0);
  mcp.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 14, 12), skinMat));
  const s1 = new THREE.Mesh(new THREE.CapsuleGeometry(r, l1, 8, 12), skinMat);
  s1.position.y = l1 * 0.5 + r * 0.25;
  mcp.add(s1);

  const pip = new THREE.Group();
  pip.position.y = l1 + r * 0.48;
  mcp.add(pip);
  pip.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.98, 12, 10), skinMat));
  const s2 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.94, l2, 8, 12), skinMat);
  s2.position.y = l2 * 0.5 + r * 0.2;
  pip.add(s2);

  const dip = new THREE.Group();
  dip.position.y = l2 + r * 0.42;
  pip.add(dip);
  const s3 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.88, l3, 8, 12), skinMat);
  s3.position.y = l3 * 0.46 + r * 0.14;
  dip.add(s3);

  const nail = new THREE.Mesh(new THREE.SphereGeometry(r * 0.52, 10, 8), nailMat);
  nail.scale.set(0.85, 1.05, 0.35);
  nail.position.set(0, l3 * 0.68 + r * 0.2, -r * 0.72);
  dip.add(nail);

  return { mcp, pip, dip };
}

function makeThumb(
  skinMat: THREE.Material,
  nailMat: THREE.Material,
  r: number,
): ThumbRig {
  const base = new THREE.Group();
  base.position.set(0.24, 0.08, 0.04);
  base.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.18, 14, 12), skinMat));
  const s1 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 1.06, 0.14, 8, 12), skinMat);
  s1.position.y = 0.095;
  base.add(s1);

  const prox = new THREE.Group();
  prox.position.y = 0.19;
  base.add(prox);
  prox.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.0, 12, 10), skinMat));
  const s2 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.98, 0.12, 8, 12), skinMat);
  s2.position.y = 0.08;
  prox.add(s2);

  const dist = new THREE.Group();
  dist.position.y = 0.16;
  prox.add(dist);
  const s3 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.92, 0.09, 8, 12), skinMat);
  s3.position.y = 0.055;
  dist.add(s3);

  const nail = new THREE.Mesh(new THREE.SphereGeometry(r * 0.56, 10, 8), nailMat);
  nail.scale.set(0.88, 1.02, 0.35);
  nail.position.set(0, 0.08, -r * 0.78);
  dist.add(nail);

  return { base, prox, dist };
}

/**
 * Dedicated close-up articulated hand-and-sleeve demonstrator shown inside the
 * Learning Stage panel alongside the exact original character illustration.
 * Supports real Play / Pause / Replay / Slow Motion / Yaw rotation.
 * Switching signId immediately resets the previous motion with zero bleed-through.
 */
export const SignDemoCanvas: React.FC<SignDemoCanvasProps> = ({
  signId,
  playing,
  slowMotion,
  replayToken,
  yawOffset,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    signId,
    playing,
    slowMotion,
    yawOffset,
    timer: 0,
    prevSignId: null as string | null,
    lastReplayToken: replayToken,
  });

  useEffect(() => {
    stateRef.current.signId = signId;
    stateRef.current.playing = playing;
    stateRef.current.slowMotion = slowMotion;
    stateRef.current.yawOffset = yawOffset;
    if (replayToken !== stateRef.current.lastReplayToken) {
      stateRef.current.lastReplayToken = replayToken;
      stateRef.current.timer = 0;
      stateRef.current.prevSignId = null; // Force crisp reset from neutral
    }
  }, [signId, playing, slowMotion, replayToken, yawOffset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || 220;
    const h = container.clientHeight || 220;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 20);
    camera.position.set(0, 0.28, 2.55);
    camera.lookAt(0, 0.2, 0);

    const hemi = new THREE.HemisphereLight(0xfff7eb, 0xd8a87e, 1.05);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff2dc, 1.4);
    key.position.set(2.5, 4, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffcb99, 0.65);
    rim.position.set(-2.5, 2, -2);
    scene.add(rim);

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffd7bd,
      roughness: 0.58,
      metalness: 0,
    });
    const nailMat = new THREE.MeshStandardMaterial({
      color: 0xf4b696,
      roughness: 0.52,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0xf8ecda,
      roughness: 0.85,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x6b3f24,
      roughness: 0.82,
    });

    const stage = new THREE.Group();
    stage.position.y = -0.18;
    scene.add(stage);

    // Warm cream & chocolate forearm sleeve cuff so hand feels naturally attached
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.55, 20),
      sleeveMat,
    );
    forearm.position.y = -0.34;
    stage.add(forearm);

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.048, 12, 24),
      cuffMat,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.07;
    stage.add(cuff);

    const wristPivot = new THREE.Group();
    wristPivot.position.y = -0.02;
    stage.add(wristPivot);

    const wristBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 16, 14),
      skinMat,
    );
    wristPivot.add(wristBall);

    const palm = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 24, 20),
      skinMat,
    );
    palm.scale.set(1.06, 0.96, 0.44);
    palm.position.y = 0.2;
    wristPivot.add(palm);

    const thenar = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 16, 14),
      skinMat,
    );
    thenar.scale.set(0.95, 1.06, 0.55);
    thenar.position.set(0.14, 0.13, 0.055);
    wristPivot.add(thenar);

    const thumb = makeThumb(skinMat, nailMat, 0.062);
    const index = makeFinger(skinMat, nailMat, 0.14, 0.11, 0.08, 0.052, 0.17, 0.35);
    const middle = makeFinger(skinMat, nailMat, 0.16, 0.125, 0.088, 0.054, 0.055, 0.38);
    const ring = makeFinger(skinMat, nailMat, 0.145, 0.115, 0.082, 0.051, -0.065, 0.36);
    const pinky = makeFinger(skinMat, nailMat, 0.115, 0.09, 0.07, 0.046, -0.175, 0.32);
    wristPivot.add(thumb.base, index.mcp, middle.mcp, ring.mcp, pinky.mcp);

    const snapFinger = (rig: FingerRig, f: FingerPose) => {
      rig.mcp.rotation.set(f.mcp, 0, f.splay);
      rig.pip.rotation.x = f.pip;
      rig.dip.rotation.x = f.dip;
    };

    const dampFinger = (rig: FingerRig, f: FingerPose, lambda: number, dt: number) => {
      rig.mcp.rotation.x = THREE.MathUtils.damp(rig.mcp.rotation.x, f.mcp, lambda, dt);
      rig.mcp.rotation.z = THREE.MathUtils.damp(rig.mcp.rotation.z, f.splay, lambda, dt);
      rig.pip.rotation.x = THREE.MathUtils.damp(rig.pip.rotation.x, f.pip, lambda, dt);
      rig.dip.rotation.x = THREE.MathUtils.damp(rig.dip.rotation.x, f.dip, lambda, dt);
    };

    const dampThumb = (rig: ThumbRig, t: ThumbPose, lambda: number, dt: number) => {
      rig.base.rotation.x = THREE.MathUtils.damp(rig.base.rotation.x, t.baseX, lambda, dt);
      rig.base.rotation.y = THREE.MathUtils.damp(rig.base.rotation.y, t.baseY, lambda, dt);
      rig.base.rotation.z = THREE.MathUtils.damp(rig.base.rotation.z, t.baseZ, lambda, dt);
      rig.prox.rotation.x = THREE.MathUtils.damp(rig.prox.rotation.x, t.prox, lambda, dt);
      rig.dist.rotation.x = THREE.MathUtils.damp(rig.dist.rotation.x, t.dist, lambda, dt);
    };

    const snapNeutral = () => {
      const p = NEUTRAL_IDLE_RIGHT_POSE;
      wristPivot.rotation.set(0, 0, 0);
      thumb.base.rotation.set(p.thumb.baseX, p.thumb.baseY, p.thumb.baseZ);
      thumb.prox.rotation.x = p.thumb.prox;
      thumb.dist.rotation.x = p.thumb.dist;
      snapFinger(index, p.index);
      snapFinger(middle, p.middle);
      snapFinger(ring, p.ring);
      snapFinger(pinky, p.pinky);
    };

    let disposed = false;
    let frameId = 0;
    let last = performance.now();

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      const s = stateRef.current;
      // Stop previous animation completely when switching signs!
      if (s.signId !== s.prevSignId) {
        s.prevSignId = s.signId;
        s.timer = 0;
        snapNeutral();
      }

      const speed = s.slowMotion ? 0.55 : 1.0;
      if (s.playing) {
        s.timer += dt * speed;
      }

      stage.rotation.y = THREE.MathUtils.damp(stage.rotation.y, s.yawOffset, 10, dt);

      const entry = s.signId ? getSignById(s.signId) : undefined;
      const pose = entry?.pose ?? NEUTRAL_IDLE_RIGHT_POSE;

      // Only advance pose interpolation while playing (or if fresh frame hasn't arrived)
      if (s.playing || s.timer < 0.01) {
        const lambda = 9 * speed;
        let extraWristZ = 0;
        let extraIndexMcp = 0;
        if (pose.dynamic === 'wave_ra') {
          extraWristZ = Math.sin(s.timer * 5.2) * 0.24;
        } else if (pose.dynamic === 'flick_ten') {
          const wave = (Math.sin(s.timer * 4.0) + 1) * 0.5;
          extraIndexMcp = wave * 0.42;
          extraWristZ = -wave * 0.14;
        }

        wristPivot.rotation.x = THREE.MathUtils.damp(
          wristPivot.rotation.x,
          pose.arm.wristX,
          lambda,
          dt,
        );
        wristPivot.rotation.y = THREE.MathUtils.damp(
          wristPivot.rotation.y,
          pose.arm.wristY,
          lambda,
          dt,
        );
        wristPivot.rotation.z = THREE.MathUtils.damp(
          wristPivot.rotation.z,
          pose.arm.wristZ + extraWristZ,
          lambda,
          dt,
        );

        dampThumb(thumb, pose.thumb, lambda + 4, dt);
        dampFinger(
          index,
          extraIndexMcp
            ? { ...pose.index, mcp: pose.index.mcp + extraIndexMcp }
            : pose.index,
          lambda + 4,
          dt,
        );
        dampFinger(middle, pose.middle, lambda + 4, dt);
        dampFinger(ring, pose.ring, lambda + 4, dt);
        dampFinger(pinky, pose.pinky, lambda + 4, dt);
      }

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const nw = container.clientWidth || 220;
      const nh = container.clientHeight || 220;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="h-full w-full"
      aria-label="عرض حركة اليد والأصابع للشارة المختارة"
    />
  );
};
