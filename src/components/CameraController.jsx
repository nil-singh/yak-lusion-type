import { useRef, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";

/*
  Scroll-driven cinematic camera

  The camera orbits a full 360° around the scene as you scroll,
  with height and distance changes to match the text section mood.

  Priority system:
    1. Click-to-focus (highest)  — flies to selected model
    2. User dragging              — pauses scroll-drive for 3s
    3. Scroll-driven (default)    — follows keyframe path
*/

const KF = [
  // scroll   camera position           look-at target          FOV
  { s: 0.00, p: [ 5,   3,    7  ], l: [0,  0.5,  0 ], fov: 45 },
  { s: 0.08, p: [ 7,   4,    4  ], l: [0,  0.3, -0.5], fov: 42 },
  { s: 0.16, p: [ 8,   2.5,  0  ], l: [0,  0.8,  0 ], fov: 38 }, // side view, zoom in
  { s: 0.24, p: [ 6,   5,   -4  ], l: [0,  0,    0 ], fov: 40 }, // high angle
  { s: 0.33, p: [ 1,   6,   -7  ], l: [0,  0,    0 ], fov: 44 }, // bird's eye back
  { s: 0.42, p: [-5,   2,   -5  ], l: [0,  0.5,  0 ], fov: 42 }, // swing to left-back
  { s: 0.50, p: [-7,   1.2,  1  ], l: [0,  1.0,  0 ], fov: 36 }, // low left, close
  { s: 0.58, p: [-5,   3,    5  ], l: [0,  0.5,  0 ], fov: 40 }, // swing to left-front
  { s: 0.66, p: [-2,   7,    6  ], l: [0,  0,   -1 ], fov: 48 }, // high overview
  { s: 0.74, p: [ 2,   1.5,  5  ], l: [0,  0.8,  0 ], fov: 35 }, // low front, close push
  { s: 0.82, p: [ 4,   2,    6  ], l: [0,  0.5,  0 ], fov: 40 },
  { s: 0.92, p: [ 5,   3.5,  7  ], l: [0,  0.5,  0 ], fov: 44 }, // pull back out
  { s: 1.00, p: [ 5,   3,    7  ], l: [0,  0.5,  0 ], fov: 45 }, // full circle
];

function lerpKF(scroll) {
  let a = KF[0], b = KF[KF.length - 1];
  for (let i = 0; i < KF.length - 1; i++) {
    if (scroll >= KF[i].s && scroll <= KF[i + 1].s) {
      a = KF[i]; b = KF[i + 1]; break;
    }
  }
  const range = b.s - a.s;
  const t = range > 0 ? (scroll - a.s) / range : 0;
  const s = t * t * (3 - 2 * t); // smoothstep

  const mix = (A, B) => A.map((v, i) => v + (B[i] - v) * s);
  return {
    pos: mix(a.p, b.p),
    look: mix(a.l, b.l),
    fov: a.fov + (b.fov - a.fov) * s,
  };
}

export default function CameraController({ focusTarget, scrollRef }) {
  const ctrlRef = useRef();
  const { camera } = useThree();

  const isFocusing = useRef(false);
  const focusPos = useRef(new THREE.Vector3());
  const focusLook = useRef(new THREE.Vector3());
  const userDragging = useRef(false);
  const dragTimer = useRef(null);

  const curPos = useRef(new THREE.Vector3(5, 3, 7));
  const curLook = useRef(new THREE.Vector3(0, 0.5, 0));
  const curFov = useRef(45);

  // Click-to-focus
  useEffect(() => {
    if (focusTarget) {
      const p = focusTarget.position || [0, 0, 0];
      focusLook.current.set(p[0], p[1] + 0.5, p[2]);
      focusPos.current.set(p[0] + 2, p[1] + 1.2, p[2] + 3);
      isFocusing.current = true;
    } else {
      isFocusing.current = false;
    }
  }, [focusTarget]);

  // Detect manual orbit to pause scroll-drive
  useEffect(() => {
    const down = () => { userDragging.current = true; clearTimeout(dragTimer.current); };
    const up = () => {
      dragTimer.current = setTimeout(() => { userDragging.current = false; }, 3000);
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      clearTimeout(dragTimer.current);
    };
  }, []);

  useFrame(() => {
    if (!ctrlRef.current) return;
    const scroll = scrollRef?.current ?? 0;

    if (isFocusing.current) {
      curPos.current.lerp(focusPos.current, 0.04);
      curLook.current.lerp(focusLook.current, 0.04);
    } else if (!userDragging.current) {
      const kf = lerpKF(scroll);
      curPos.current.lerp(new THREE.Vector3(...kf.pos), 0.025);
      curLook.current.lerp(new THREE.Vector3(...kf.look), 0.025);
      curFov.current = THREE.MathUtils.lerp(curFov.current, kf.fov, 0.03);
      camera.fov = curFov.current;
      camera.updateProjectionMatrix();
    } else {
      curPos.current.copy(camera.position);
      curLook.current.copy(ctrlRef.current.target);
      return;
    }

    camera.position.copy(curPos.current);
    ctrlRef.current.target.copy(curLook.current);
    ctrlRef.current.update();
  });

  return (
    <OrbitControls
      ref={ctrlRef}
      enablePan enableZoom enableRotate
      minDistance={1.5} maxDistance={25}
      minPolarAngle={0.1} maxPolarAngle={Math.PI / 2.05}
      dampingFactor={0.06} enableDamping
    />
  );
}
