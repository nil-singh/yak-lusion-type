import { useRef, useEffect, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF, useAnimations, Html, DragControls } from "@react-three/drei";
import * as THREE from "three";

/*
  GLBModel — loads one GLB with:
  - Animation playback (if available)
  - Scroll-driven rotation + bob (models come alive as you scroll)
  - Hover float effect
  - Click to select
  - 3D annotation label on select
  - Optional drag mode
*/
export default function GLBModel({ config, selected, onSelect, dragEnabled, scrollRef }) {
  const groupRef = useRef();
  const innerRef = useRef();
  const { scene, animations } = useGLTF(config.url);
  const { actions, mixer } = useAnimations(animations, groupRef);
  const [hovered, setHovered] = useState(false);
  const [showAnnotation, setShowAnnotation] = useState(false);
  const baseY = useRef(config.position[1]);
  const baseRotY = useRef(config.rotation?.[1] || 0);

  // Play animation if model has one
  useEffect(() => {
    if (config.autoAnimate && actions) {
      const names = Object.keys(actions);
      if (names.length > 0) {
        actions[names[0]]?.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      }
    }
    scene.traverse((c) => {
      if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; }
    });
  }, [actions, scene, config.autoAnimate]);

  // Show annotation after selection delay
  useEffect(() => {
    if (selected) {
      const t = setTimeout(() => setShowAnnotation(true), 500);
      return () => clearTimeout(t);
    }
    setShowAnnotation(false);
  }, [selected]);

  useFrame((state, dt) => {
    if (mixer) mixer.update(dt);
    if (!groupRef.current) return;

    const t = state.clock.elapsedTime;
    const scroll = scrollRef?.current ?? 0;

    // ── Scroll-driven model rotation ──
    // Each model rotates at a unique rate based on its index/id
    const idHash = config.id.charCodeAt(0) + config.id.charCodeAt(config.id.length - 1);
    const rotSpeed = 0.3 + (idHash % 5) * 0.15; // unique per model
    const rotDirection = idHash % 2 === 0 ? 1 : -1;

    // Scroll adds rotation — full 360° over the page
    const scrollRotation = scroll * Math.PI * 2 * rotSpeed * rotDirection;

    // Gentle idle spin on top
    const idleSpin = t * 0.08 * rotDirection;

    if (innerRef.current) {
      innerRef.current.rotation.y = baseRotY.current + scrollRotation + idleSpin;
    }

    // ── Scroll-driven vertical bob ──
    // Models float up and down in a wave pattern offset by their position
    const phase = config.position[0] * 0.5 + config.position[2] * 0.3;
    const scrollBob = Math.sin(scroll * Math.PI * 4 + phase) * 0.15;
    const hoverLift = hovered && !selected ? 0.12 : 0;

    groupRef.current.position.y = THREE.MathUtils.lerp(
      groupRef.current.position.y,
      baseY.current + scrollBob + hoverLift,
      0.06
    );

    // ── Scale pulse on scroll ──
    const scalePulse = 1 + Math.sin(scroll * Math.PI * 3 + phase) * 0.03;
    if (innerRef.current) {
      innerRef.current.scale.setScalar(config.scale * scalePulse);
    }
  });

  const inner = (
    <group
      ref={groupRef}
      position={config.position}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { setHovered(false); document.body.style.cursor = "default"; }}
    >
      <group ref={innerRef} rotation={config.rotation}>
        <primitive object={scene} scale={config.scale} />
      </group>

      {/* Selection ring */}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.6, 0.85, 64]} />
          <meshBasicMaterial color="#4de8cc" transparent opacity={0.3} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Hover ring */}
      {hovered && !selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.7, 0.75, 64]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.12} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* 3D annotation */}
      {showAnnotation && (
        <Html position={[0, 2.2, 0]} center distanceFactor={8} style={{ pointerEvents: "none" }}>
          <div style={{
            background: "rgba(16,16,28,0.92)", border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 10, padding: "10px 14px", backdropFilter: "blur(12px)",
            minWidth: 130, textAlign: "center",
          }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#4de8cc", fontFamily: "Manrope,sans-serif" }}>
              {config.label}
            </div>
            <div style={{ fontSize: 10, color: "#5a5a72", fontFamily: "IBM Plex Mono,monospace", marginTop: 3 }}>
              {config.tag}
            </div>
          </div>
        </Html>
      )}
    </group>
  );

  if (dragEnabled) {
    return <DragControls autoTransform>{inner}</DragControls>;
  }
  return inner;
}
