import { useMemo } from "react";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { getCityTextures } from "./cityTextures";
import { ENTERABLE_INTERIORS, type EnterableInteriorSpec } from "./worldPhysics";

/**
 * Furnished Open-Door Walkable Interiors:
 * - Hollow 3-wall + open front doorway architecture matching STATIC_COLLIDERS in worldPhysics.ts
 * - PBR normal-mapped hardwood/concrete interiors, warm interior lighting, sofas, coffee bar & workstations
 * - Players in First-Person mode can walk directly indoors through the open doorway!
 * - Clicking the building in Orbit mode smoothly glides the camera to the doorway.
 */
function WalkableInteriorBuilding({
  spec,
  showLabels,
}: {
  spec: EnterableInteriorSpec;
  showLabels: boolean;
}) {
  const tex = useMemo(() => getCityTextures(), []);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);

  const wallT = 0.24;
  const hw = spec.w / 2;
  const hd = spec.d / 2;
  const wingW = (spec.w - spec.doorWidth) / 2;
  const isLab = spec.id === "interior-lab";
  const isCafe = spec.id === "interior-cafe";

  return (
    <group
      position={[spec.cx, 0, spec.cz]}
      onClick={(e) => {
        const st = useEdenStore.getState();
        if (st.gamePhase === "playing" && st.cameraMode !== "first_person") {
          e.stopPropagation();
          flyToPoint(spec.doorPos[0], spec.doorPos[1], spec.zhName, 6.2);
        }
      }}
    >
      {/* Raised Interior Floor Slab (PBR Wood for Cafe/Residence, Concrete Tile for Lab) */}
      <mesh position={[0, 0.07, 0]} receiveShadow>
        <boxGeometry args={[spec.w + 0.4, 0.14, spec.d + 0.4]} />
        <meshStandardMaterial
          map={isLab ? tex.concreteWall : tex.woodFloor}
          normalMap={isLab ? tex.concreteNormal : tex.woodNormal}
          normalScale={new THREE.Vector2(0.95, 0.95)}
          roughness={isLab ? 0.55 : 0.72}
          metalness={isLab ? 0.2 : 0.06}
        />
      </mesh>

      {/* Back (North) Solid Wall */}
      <mesh position={[0, spec.h / 2 + 0.14, -hd]} castShadow receiveShadow>
        <boxGeometry args={[spec.w, spec.h, wallT]} />
        <meshStandardMaterial
          map={tex.concreteWall}
          normalMap={tex.concreteNormal}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          color={isCafe ? "#3d2f28" : isLab ? "#1e293b" : "#334155"}
          roughness={0.78}
        />
      </mesh>

      {/* Left (West) Wall with Panoramic Window */}
      <mesh position={[-hw, spec.h / 2 + 0.14, 0]} castShadow receiveShadow>
        <boxGeometry args={[wallT, spec.h, spec.d]} />
        <meshStandardMaterial
          map={tex.concreteWall}
          normalMap={tex.concreteNormal}
          color={isCafe ? "#3b2c25" : "#1e293b"}
          roughness={0.78}
        />
      </mesh>

      {/* Right (East) Glass Curtain Wall */}
      <mesh position={[hw, spec.h / 2 + 0.14, 0]}>
        <boxGeometry args={[0.12, spec.h - 0.3, spec.d - 0.4]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          transparent
          opacity={0.3}
          roughness={0.08}
          metalness={0.15}
          clearcoat={1}
        />
      </mesh>

      {/* Front-Left & Front-Right Doorway Wing Walls (leaving 2.6m open walk-in doorway!) */}
      <mesh position={[-hw + wingW / 2, spec.h / 2 + 0.14, hd]} castShadow receiveShadow>
        <boxGeometry args={[wingW, spec.h, wallT]} />
        <meshStandardMaterial
          map={tex.concreteWall}
          normalMap={tex.concreteNormal}
          color="#1e293b"
          roughness={0.74}
        />
      </mesh>
      <mesh position={[hw - wingW / 2, spec.h / 2 + 0.14, hd]} castShadow receiveShadow>
        <boxGeometry args={[wingW, spec.h, wallT]} />
        <meshStandardMaterial
          map={tex.concreteWall}
          normalMap={tex.concreteNormal}
          color="#1e293b"
          roughness={0.74}
        />
      </mesh>

      {/* Overhead Doorway Header Beam + Glowing Welcome Neon Sign */}
      <mesh position={[0, spec.h - 0.22, hd]}>
        <boxGeometry args={[spec.doorWidth + 0.2, 0.7, wallT]} />
        <meshStandardMaterial color="#0f172a" roughness={0.5} />
      </mesh>
      <mesh position={[0, spec.h + 0.38, hd + 0.14]}>
        <boxGeometry args={[3.4, 0.42, 0.12]} />
        <meshStandardMaterial color={spec.accent} emissive={spec.accent} emissiveIntensity={1.9} toneMapped={false} />
      </mesh>

      {/* Roof Slab + Perimeter Neon Trim */}
      <mesh position={[0, spec.h + 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.w + 0.5, 0.24, spec.d + 0.5]} />
        <meshStandardMaterial color="#0f172a" metalness={0.45} roughness={0.4} />
      </mesh>
      <mesh position={[0, spec.h + 0.34, 0]}>
        <boxGeometry args={[spec.w + 0.56, 0.08, spec.d + 0.56]} />
        <meshStandardMaterial color={spec.accent} emissive={spec.accent} emissiveIntensity={1.6} toneMapped={false} />
      </mesh>

      {/* Warm Interior Ceiling Pendant Lamp + Point Light */}
      <mesh position={[0, spec.h - 0.15, 0]}>
        <cylinderGeometry args={[0.35, 0.45, 0.14, 14]} />
        <meshStandardMaterial
          color="#fef3c7"
          emissive={isLab ? "#7dd3fc" : "#fbbf24"}
          emissiveIntensity={2.4}
          toneMapped={false}
        />
      </mesh>
      <pointLight
        position={[0, spec.h - 0.45, 0]}
        color={isLab ? "#bae6fd" : "#fde68a"}
        intensity={2.4}
        distance={11}
        decay={1.8}
      />

      {/* === INTERIOR FURNISHINGS === */}
      {isCafe && (
        <group position={[0, 0.14, 0]}>
          {/* Espresso Counter Bar along Back Wall */}
          <mesh position={[0, 0.55, -2.0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 1.1, 0.9]} />
            <meshStandardMaterial map={tex.woodFloor} normalMap={tex.woodNormal} color="#92400e" roughness={0.6} />
          </mesh>
          {/* Espresso Machine */}
          <mesh position={[-1.1, 1.32, -2.0]} castShadow>
            <boxGeometry args={[0.85, 0.48, 0.55]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </mesh>
          {/* Glowing Cafe Menu Display */}
          <mesh position={[0, 2.25, -2.88]}>
            <boxGeometry args={[3.2, 0.95, 0.08]} />
            <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={1.4} />
          </mesh>
          {/* Two Cafe Tables + Stools */}
          {[-1.9, 1.9].map((tx) => (
            <group key={tx} position={[tx, 0, 0.7]}>
              <mesh position={[0, 0.72, 0]} castShadow>
                <cylinderGeometry args={[0.62, 0.62, 0.08, 16]} />
                <meshStandardMaterial color="#d97706" roughness={0.5} />
              </mesh>
              <mesh position={[0, 0.36, 0]}>
                <cylinderGeometry args={[0.08, 0.24, 0.72, 10]} />
                <meshStandardMaterial color="#1e293b" metalness={0.7} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {spec.id === "interior-residence" && (
        <group position={[0, 0.14, 0]}>
          {/* Modern Lounge Sofa */}
          <mesh position={[-1.6, 0.38, -1.6]} castShadow receiveShadow>
            <boxGeometry args={[2.8, 0.52, 1.05]} />
            <meshStandardMaterial color="#ec4899" roughness={0.82} />
          </mesh>
          <mesh position={[-1.6, 0.78, -2.02]} castShadow>
            <boxGeometry args={[2.8, 0.55, 0.24]} />
            <meshStandardMaterial color="#db2777" roughness={0.82} />
          </mesh>
          {/* Glass Coffee Table */}
          <mesh position={[-1.6, 0.38, -0.2]} castShadow>
            <boxGeometry args={[1.6, 0.08, 0.9]} />
            <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.55} roughness={0.1} metalness={0.2} />
          </mesh>
          {/* Wall Holographic TV */}
          <mesh position={[1.8, 1.7, -2.92]}>
            <boxGeometry args={[2.2, 1.25, 0.08]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.25} />
          </mesh>
          {/* Cozy Bed / Desk Corner */}
          <mesh position={[2.0, 0.45, 0.8]} castShadow>
            <boxGeometry args={[1.8, 0.9, 0.9]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.7} />
          </mesh>
        </group>
      )}

      {isLab && (
        <group position={[0, 0.14, 0]}>
          {/* Collaborative Dual-Monitor Desk */}
          <mesh position={[0, 0.74, -0.6]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 0.1, 1.5]} />
            <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.35} />
          </mesh>
          {[-1.3, 0, 1.3].map((mx) => (
            <mesh key={mx} position={[mx, 1.18, -0.8]}>
              <boxGeometry args={[0.95, 0.58, 0.06]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.6} />
            </mesh>
          ))}
          {/* Glowing Edge Server Rack */}
          <mesh position={[-2.7, 1.25, -2.2]} castShadow>
            <boxGeometry args={[1.1, 2.5, 0.95]} />
            <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[-2.7, 1.4, -1.7]}>
            <boxGeometry args={[0.8, 1.8, 0.04]} />
            <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={1.8} toneMapped={false} />
          </mesh>
        </group>
      )}

      {/* Optional Floating Doorway Sign when Labels are Toggled On */}
      {showLabels && (
        <Html position={[0, spec.h + 1.15, hd]} center distanceFactor={28} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
          <div className="agent-tag" style={{ borderColor: spec.accent, fontSize: 10 }}>
            🚪 {spec.zhName}（可步入室内）
          </div>
        </Html>
      )}
    </group>
  );
}

export function WalkableInteriors() {
  const showLabels = useEdenStore((s) => s.showLabels);
  return (
    <group>
      {ENTERABLE_INTERIORS.map((spec) => (
        <WalkableInteriorBuilding key={spec.id} spec={spec} showLabels={showLabels} />
      ))}
    </group>
  );
}
