import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { AgentProfile } from "@eden/shared";

interface AgentAvatarProps {
  agent: AgentProfile;
  isSelected: boolean;
  onSelect: (agentId: string) => void;
}

const TIER_RING_COLOR: Record<AgentProfile["modelTier"], string> = {
  premium: "#facc15",
  standard: "#38bdf8",
  economy: "#94a3b8",
};

/**
 * Multi-jointed Humanoid Cyber Citizen (~1.8m realistic scale for 1st-person eye-level interaction):
 * - Articulated head with glowing cyber visor, tailored jacket torso, swinging arms, striding legs
 * - Faces real movement direction automatically with smooth gait animation
 */
export function AgentAvatar({ agent, isSelected, onSelect }: AgentAvatarProps) {
  const groupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const currentPos = useRef(new THREE.Vector3(agent.position.x, 0, agent.position.z));
  const facingYaw = useRef(0);
  const targetVec = new THREE.Vector3(agent.position.x, 0, agent.position.z);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const prevX = currentPos.current.x;
    const prevZ = currentPos.current.z;
    currentPos.current.lerp(targetVec, Math.min(1, delta * 2.4));

    const dx = currentPos.current.x - prevX;
    const dz = currentPos.current.z - prevZ;
    const speed = Math.hypot(dx, dz) / Math.max(0.001, delta);
    const isMoving = speed > 0.12 && agent.status !== "hibernated";

    if (isMoving) {
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - facingYaw.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      facingYaw.current += diff * Math.min(1, delta * 7);
    }

    if (groupRef.current) {
      const bob = agent.status === "hibernated" ? 0.3 : isMoving ? Math.abs(Math.sin(t * 9)) * 0.08 : 0;
      groupRef.current.position.set(currentPos.current.x, bob, currentPos.current.z);
      groupRef.current.rotation.y = facingYaw.current;
    }

    // Natural humanoid gait & activity animations
    const phase = t * 9 + agent.name.length;
    const legSwing = isMoving ? Math.sin(phase) * 0.65 : 0;
    const armSwing = agent.status === "working" ? -0.95 + Math.sin(t * 14) * 0.14 : isMoving ? -legSwing * 0.8 : Math.sin(t * 1.8) * 0.06;

    if (leftLegRef.current) leftLegRef.current.rotation.x = legSwing;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -legSwing;
    if (leftArmRef.current) leftArmRef.current.rotation.x = armSwing;
    if (rightArmRef.current) rightArmRef.current.rotation.x = agent.status === "working" ? armSwing : -armSwing;
    if (haloRef.current) haloRef.current.rotation.z = t * 1.5;
  });

  const ringColor = TIER_RING_COLOR[agent.modelTier];
  const isHibernated = agent.status === "hibernated";
  const isDating = agent.status === "dating" || agent.status === "intimate";
  const isWorking = agent.status === "working";
  const jacketColor = isHibernated ? "#475569" : agent.traits.primaryColor;
  const trimColor = isHibernated ? "#334155" : agent.traits.secondaryColor;

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(agent.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
    >
      {/* Ground selection aura */}
      {(isSelected || hovered) && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.58, 0.82, 28]} />
          <meshStandardMaterial
            color={isSelected ? "#38bdf8" : "#f8fafc"}
            emissive={isSelected ? "#38bdf8" : "#94a3b8"}
            emissiveIntensity={2.2}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Articulated Humanoid Rig */}
      <group rotation={[isHibernated ? -Math.PI / 2 : 0, 0, 0]} position={[0, isHibernated ? 0.35 : 0, 0]}>
        {/* Left Leg */}
        <group ref={leftLegRef} position={[-0.14, 0.78, 0]}>
          <mesh position={[0, -0.34, 0]} castShadow>
            <capsuleGeometry args={[0.095, 0.46, 6, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.71, 0.05]} castShadow>
            <boxGeometry args={[0.16, 0.12, 0.28]} />
            <meshStandardMaterial color={trimColor} emissive={trimColor} emissiveIntensity={0.4} roughness={0.4} />
          </mesh>
        </group>

        {/* Right Leg */}
        <group ref={rightLegRef} position={[0.14, 0.78, 0]}>
          <mesh position={[0, -0.34, 0]} castShadow>
            <capsuleGeometry args={[0.095, 0.46, 6, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.71, 0.05]} castShadow>
            <boxGeometry args={[0.16, 0.12, 0.28]} />
            <meshStandardMaterial color={trimColor} emissive={trimColor} emissiveIntensity={0.4} roughness={0.4} />
          </mesh>
        </group>

        {/* Torso / Cyber Jacket */}
        <mesh position={[0, 1.12, 0]} castShadow>
          <boxGeometry args={[0.46, 0.64, 0.26]} />
          <meshStandardMaterial
            color={jacketColor}
            emissive={trimColor}
            emissiveIntensity={isSelected ? 0.65 : 0.22}
            metalness={0.35}
            roughness={0.38}
          />
        </mesh>
        {/* Glowing Jacket Collar Trim */}
        <mesh position={[0, 1.44, 0.02]}>
          <boxGeometry args={[0.48, 0.06, 0.28]} />
          <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={1.8} toneMapped={false} />
        </mesh>

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.31, 1.38, 0]}>
          <mesh position={[0, -0.26, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.4, 6, 10]} />
            <meshStandardMaterial color={jacketColor} roughness={0.45} />
          </mesh>
          <mesh position={[0, -0.54, 0]}>
            <sphereGeometry args={[0.075, 8, 8]} />
            <meshStandardMaterial color="#f1d3b3" roughness={0.6} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.31, 1.38, 0]}>
          <mesh position={[0, -0.26, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.4, 6, 10]} />
            <meshStandardMaterial color={jacketColor} roughness={0.45} />
          </mesh>
          <mesh position={[0, -0.54, 0]}>
            <sphereGeometry args={[0.075, 8, 8]} />
            <meshStandardMaterial color="#f1d3b3" roughness={0.6} />
          </mesh>
        </group>

        {/* Head + Hair + Glowing Cyber Visor */}
        <group position={[0, 1.66, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.2, 14, 14]} />
            <meshStandardMaterial color="#f3d5b5" roughness={0.55} />
          </mesh>
          {/* Stylized Hair Cap */}
          <mesh position={[0, 0.07, -0.02]} castShadow>
            <sphereGeometry args={[0.215, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color={trimColor} roughness={0.5} />
          </mesh>
          {/* Glowing Cyber Sunglasses / Visor */}
          <mesh position={[0, 0.02, 0.17]}>
            <boxGeometry args={[0.28, 0.08, 0.07]} />
            <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={2.6} toneMapped={false} />
          </mesh>
        </group>
      </group>

      {/* Model Tier Floating Halo */}
      <mesh ref={haloRef} position={[0, 2.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.28, 0.032, 8, 24]} />
        <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={2.2} toneMapped={false} />
      </mesh>

      {/* Activity Crystal */}
      {isWorking && (
        <mesh position={[0, 2.38, 0]}>
          <boxGeometry args={[0.28, 0.18, 0.06]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
      )}
      {isDating && (
        <mesh position={[0, 2.38, 0]}>
          <octahedronGeometry args={[0.16, 0]} />
          <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
      )}

      {/* Name, Balance & Thought Bubble */}
      <Html position={[0, 2.75, 0]} center distanceFactor={20} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
          {(isSelected || hovered || isDating || isWorking) && agent.thought && (
            <div
              style={{
                maxWidth: 185,
                padding: "3px 8px",
                borderRadius: 8,
                background: "rgba(9, 15, 34, 0.88)",
                border: `1px solid ${agent.traits.primaryColor}88`,
                fontSize: 10,
                color: "#f1f5f9",
                lineHeight: 1.3,
                textAlign: "center",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {agent.thought.slice(0, 26)}
            </div>
          )}
          <div
            className="agent-tag"
            style={{
              borderColor: isSelected ? "#38bdf8" : `${ringColor}88`,
              background: isSelected ? "rgba(14, 165, 233, 0.32)" : "rgba(7, 12, 28, 0.84)",
            }}
          >
            <span>{agent.name}</span>
            <span style={{ color: ringColor, marginLeft: 5 }}>{agent.balanceCredits}¢</span>
            {agent.generation > 1 && <span style={{ color: "#e879f9", marginLeft: 4 }}>G{agent.generation}</span>}
          </div>
        </div>
      </Html>
    </group>
  );
}
