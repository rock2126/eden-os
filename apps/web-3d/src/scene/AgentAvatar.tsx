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
  premium: "#facc15", // Gold - Gemini flagship
  standard: "#38bdf8", // Cyan - Standard
  economy: "#94a3b8", // Slate - Workers AI economy
};

export function AgentAvatar({ agent, isSelected, onSelect }: AgentAvatarProps) {
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const currentPos = useRef(new THREE.Vector3(agent.position.x, 0, agent.position.z));
  const targetVec = new THREE.Vector3(agent.position.x, 0, agent.position.z);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    currentPos.current.lerp(targetVec, Math.min(1, delta * 2.6));

    if (groupRef.current) {
      const bob =
        agent.status === "hibernated"
          ? 0.25
          : agent.status === "working"
            ? Math.sin(t * 7) * 0.08
            : Math.abs(Math.sin(t * 3 + agent.name.length)) * 0.16;

      groupRef.current.position.set(currentPos.current.x, bob, currentPos.current.z);
      groupRef.current.rotation.y =
        agent.status === "hibernated" ? 0 : Math.sin(t * 0.8 + agent.name.length) * 0.5;
    }

    if (haloRef.current) {
      haloRef.current.rotation.z = t * 1.4;
    }
  });

  const ringColor = TIER_RING_COLOR[agent.modelTier];
  const isHibernated = agent.status === "hibernated";
  const isDating = agent.status === "dating" || agent.status === "intimate";
  const isWorking = agent.status === "working";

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
          <ringGeometry args={[0.72, 0.96, 24]} />
          <meshStandardMaterial
            color={isSelected ? "#38bdf8" : "#f8fafc"}
            emissive={isSelected ? "#38bdf8" : "#94a3b8"}
            emissiveIntensity={2}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Low-Poly Cyber Body */}
      <mesh position={[0, 0.85, 0]} castShadow rotation={[isHibernated ? Math.PI / 2 : 0, 0, 0]}>
        <coneGeometry args={[0.52, 1.35, 6]} />
        <meshStandardMaterial
          color={isHibernated ? "#475569" : agent.traits.primaryColor}
          emissive={isHibernated ? "#1e293b" : agent.traits.secondaryColor}
          emissiveIntensity={isSelected ? 0.9 : 0.35}
          metalness={0.45}
          roughness={0.3}
        />
      </mesh>

      {/* Low-Poly Geometric Head */}
      <mesh position={[0, isHibernated ? 0.65 : 1.82, isHibernated ? 0.8 : 0]} castShadow>
        <icosahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive={agent.traits.primaryColor}
          emissiveIntensity={0.4}
          metalness={0.3}
          roughness={0.2}
        />
      </mesh>

      {/* Model Tier Floating Halo */}
      <mesh ref={haloRef} position={[0, 2.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.44, 0.055, 8, 24]} />
        <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={1.8} />
      </mesh>

      {/* Status Indicator Crystal */}
      {isWorking && (
        <mesh position={[0, 2.95, 0]}>
          <boxGeometry args={[0.35, 0.24, 0.08]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.2} />
        </mesh>
      )}
      {isDating && (
        <mesh position={[0, 2.95, 0]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={2.4} />
        </mesh>
      )}

      {/* Lightweight Name, Balance & Live Thought Bubble */}
      <Html position={[0, 3.45, 0]} center distanceFactor={24} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
          {(isSelected || hovered || isDating || isWorking) && agent.thought && (
            <div
              style={{
                maxWidth: 180,
                padding: "3px 8px",
                borderRadius: 8,
                background: "rgba(9, 15, 34, 0.88)",
                border: `1px solid ${agent.traits.primaryColor}77`,
                fontSize: 10,
                color: "#e2e8f0",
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
              background: isSelected ? "rgba(14, 165, 233, 0.28)" : "rgba(7, 12, 28, 0.82)",
            }}
          >
            <span>{agent.name}</span>
            <span style={{ color: ringColor, marginLeft: 5 }}>{agent.balanceCredits}¢</span>
            {agent.generation > 1 && (
              <span style={{ color: "#e879f9", marginLeft: 4 }}>G{agent.generation}</span>
            )}
          </div>
        </div>
      </Html>
    </group>
  );
}
