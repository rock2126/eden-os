import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { CROP_META, type BuiltStructureRecord, type FarmPlotRecord } from "@eden/shared";
import { useEdenStore } from "../store";
import { getCityTextures } from "./cityTextures";

function WindmillTower({ position }: { position: [number, number, number] }) {
  const bladesRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (bladesRef.current) {
      bladesRef.current.rotation.z -= delta * 1.15;
    }
  });

  return (
    <group position={position}>
      {/* Red Countryside Barn Base */}
      <mesh position={[0, 2.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.6, 4.4, 5.2]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.78} />
      </mesh>
      {/* Barn Pitched Roof */}
      <mesh position={[0, 5.3, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[4.0, 2.2, 4]} />
        <meshStandardMaterial color="#78350f" roughness={0.82} />
      </mesh>
      {/* White Barn X-Door */}
      <mesh position={[-2.33, 1.4, 0]}>
        <boxGeometry args={[0.08, 2.6, 2.0]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.7} />
      </mesh>
      {/* Silo & Windmill Mast */}
      <mesh position={[3.2, 4.0, -1.2]} castShadow>
        <cylinderGeometry args={[0.7, 1.1, 8.0, 12]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
      </mesh>
      <group ref={bladesRef} position={[3.2, 7.6, -0.35]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]} position={[0, 0, 0]}>
            <boxGeometry args={[0.35, 3.6, 0.08]} />
            <meshStandardMaterial color="#fde68a" roughness={0.6} />
          </mesh>
        ))}
        <mesh>
          <cylinderGeometry args={[0.25, 0.25, 0.3, 10]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
      </group>
    </group>
  );
}

function FarmPlotMesh({ plot }: { plot: FarmPlotRecord }) {
  const cropMeta = plot.cropType !== "empty" ? CROP_META[plot.cropType] : null;
  const ripe = plot.cropType !== "empty" && plot.growthStage >= 3;

  return (
    <group position={[plot.posX, 0.04, plot.posZ]}>
      {/* Raised Wooden Garden Bed */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.1, 0.32, 3.1]} />
        <meshStandardMaterial color="#78350f" roughness={0.88} />
      </mesh>
      {/* Rich Soil Surface */}
      <mesh position={[0, 0.33, 0]} receiveShadow>
        <boxGeometry args={[2.82, 0.06, 2.82]} />
        <meshStandardMaterial color={plot.cropType === "empty" ? "#451a03" : "#362013"} roughness={0.95} />
      </mesh>

      {/* Growing 3D Crops (6 plants per raised bed) */}
      {plot.cropType !== "empty" &&
        [-0.8, 0, 0.8].map((ox) =>
          [-0.65, 0.65].map((oz) => {
            const h = plot.growthStage === 1 ? 0.32 : plot.growthStage === 2 ? 0.72 : 1.05;
            return (
              <group key={`${ox}-${oz}`} position={[ox, 0.36, oz]}>
                {/* Leafy Stalk */}
                <mesh position={[0, h / 2, 0]} castShadow>
                  <coneGeometry args={[0.22 + plot.growthStage * 0.06, h, 6]} />
                  <meshStandardMaterial color={plot.cropType === "golden_wheat" ? "#eab308" : "#22c55e"} roughness={0.75} />
                </mesh>
                {/* Fruit / Blossom when stage >= 2 */}
                {plot.growthStage >= 2 && cropMeta && (
                  <mesh position={[0.1, h * 0.72, 0.08]}>
                    <sphereGeometry args={[plot.growthStage === 3 ? 0.16 : 0.1, 8, 8]} />
                    <meshStandardMaterial
                      color={cropMeta.color}
                      emissive={plot.cropType === "neon_orchid" ? cropMeta.color : "#000000"}
                      emissiveIntensity={plot.cropType === "neon_orchid" ? 1.1 : 0}
                    />
                  </mesh>
                )}
              </group>
            );
          })
        )}

      {/* Golden Harvest Halo when Ripe */}
      {ripe && (
        <mesh position={[0, 0.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.55, 1.75, 24]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.8} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

function CustomStructureMesh({ item, showLabels }: { item: BuiltStructureRecord; showLabels: boolean }) {
  const accent = item.accentColor || "#38bdf8";

  return (
    <group position={[item.posX, 0.04, item.posZ]}>
      {/* Foundation Deck */}
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <boxGeometry args={[5.8, 0.3, 5.2]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>

      {item.style === "cozy_cabin" && (
        <>
          <mesh position={[0, 1.8, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.6, 3.1, 4.0]} />
            <meshStandardMaterial color="#92400e" roughness={0.82} />
          </mesh>
          <mesh position={[0, 4.2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[3.9, 2.0, 4]} />
            <meshStandardMaterial color="#451a03" roughness={0.85} />
          </mesh>
          {/* Warm glowing cabin windows */}
          <mesh position={[0, 1.8, 2.04]}>
            <boxGeometry args={[2.2, 1.2, 0.08]} />
            <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={1.2} />
          </mesh>
          {/* Chimney */}
          <mesh position={[1.4, 4.5, -0.8]} castShadow>
            <boxGeometry args={[0.55, 1.8, 0.55]} />
            <meshStandardMaterial color="#64748b" />
          </mesh>
        </>
      )}

      {item.style === "glass_greenhouse" && (
        <>
          <mesh position={[0, 1.7, 0]} castShadow>
            <boxGeometry args={[4.8, 3.0, 4.2]} />
            <meshPhysicalMaterial color="#a7f3d0" transparent opacity={0.45} roughness={0.1} metalness={0.1} />
          </mesh>
          {/* Interior Lush Plants */}
          {[-1.3, 0, 1.3].map((px) => (
            <mesh key={px} position={[px, 0.9, 0]}>
              <sphereGeometry args={[0.62, 10, 10]} />
              <meshStandardMaterial color="#16a34a" roughness={0.8} />
            </mesh>
          ))}
          {/* Neon Botanical Frame */}
          <mesh position={[0, 3.25, 0]}>
            <boxGeometry args={[5.0, 0.14, 4.4]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.1} />
          </mesh>
        </>
      )}

      {item.style === "beach_villa" && (
        <>
          {/* White Modern Villa Floors */}
          <mesh position={[0, 1.6, -0.3]} castShadow receiveShadow>
            <boxGeometry args={[5.2, 2.8, 3.6]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.45} />
          </mesh>
          <mesh position={[0.4, 3.9, -0.4]} castShadow>
            <boxGeometry args={[4.2, 2.0, 3.0]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
          </mesh>
          {/* Glowing Mini Pool in Front */}
          <mesh position={[0, 0.34, 2.0]}>
            <boxGeometry args={[3.8, 0.08, 1.3]} />
            <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={1.2} />
          </mesh>
          {/* Neon Roof Trim */}
          <mesh position={[0.4, 4.95, -0.4]}>
            <boxGeometry args={[4.3, 0.12, 3.1]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.3} />
          </mesh>
        </>
      )}

      {item.style === "artisan_cafe" && (
        <>
          <mesh position={[0, 1.7, -0.3]} castShadow receiveShadow>
            <boxGeometry args={[4.8, 3.0, 3.6]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.65} />
          </mesh>
          {/* Striped Awning */}
          <mesh position={[0, 2.4, 1.85]} rotation={[0.35, 0, 0]}>
            <boxGeometry args={[4.6, 0.14, 1.5]} />
            <meshStandardMaterial color="#ea580c" roughness={0.6} />
          </mesh>
          <mesh position={[0, 3.45, -0.3]}>
            <boxGeometry args={[3.4, 0.55, 0.2]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} />
          </mesh>
        </>
      )}

      {item.style === "cyber_studio" && (
        <>
          <mesh position={[0, 2.6, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.8, 4.8, 4.2]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[0, 2.5, 2.13]}>
            <boxGeometry args={[3.8, 3.6, 0.08]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.85} />
          </mesh>
          <mesh position={[0, 5.08, 0]}>
            <boxGeometry args={[5.0, 0.16, 4.4]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} />
          </mesh>
        </>
      )}

      {showLabels && (
        <Html position={[0, item.style === "cyber_studio" || item.style === "beach_villa" ? 5.9 : 5.1, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
          <div className="agent-tag" style={{ borderColor: accent, fontSize: 10 }}>
            🏠 {item.name} · {item.roomsCount}室
          </div>
        </Html>
      )}
    </group>
  );
}

/**
 * Scenic Countryside Farm Pickup Truck parked by the barn.
 */
function CountrysidePickupTruck() {
  return (
    <group position={[36.2, 0.08, 18.8]} rotation={[0, -0.55, 0]}>
      {/* Pickup Cab & Truck Bed */}
      <mesh position={[0, 0.56, -0.55]} castShadow>
        <boxGeometry args={[1.85, 0.72, 2.0]} />
        <meshStandardMaterial color="#16a34a" metalness={0.35} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.06, -0.55]} castShadow>
        <boxGeometry args={[1.62, 0.52, 1.25]} />
        <meshStandardMaterial color="#dcfce7" roughness={0.35} />
      </mesh>
      {/* Wooden Cargo Bed filled with Fresh Produce Crates */}
      <mesh position={[0, 0.48, 1.15]} castShadow>
        <boxGeometry args={[1.85, 0.52, 1.85]} />
        <meshStandardMaterial color="#92400e" roughness={0.85} />
      </mesh>
      <mesh position={[-0.35, 0.85, 1.1]}>
        <boxGeometry args={[0.62, 0.42, 0.62]} />
        <meshStandardMaterial color="#ef4444" roughness={0.75} />
      </mesh>
      <mesh position={[0.38, 0.85, 1.2]}>
        <boxGeometry args={[0.62, 0.42, 0.62]} />
        <meshStandardMaterial color="#facc15" roughness={0.75} />
      </mesh>
      {/* 4 Wheels */}
      {[
        [-0.92, 0.32, -1.1],
        [0.92, 0.32, -1.1],
        [-0.92, 0.32, 1.3],
        [0.92, 0.32, 1.3],
      ].map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.32, 0.32, 0.24, 12]} />
          <meshStandardMaterial color="#0f172a" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

function OrchardTree({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0.04, z]}>
      <mesh position={[0, 1.1, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.24, 2.2, 7]} />
        <meshStandardMaterial color="#78350f" roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.6, 0]} castShadow>
        <dodecahedronGeometry args={[1.25, 1]} />
        <meshStandardMaterial color="#15803d" roughness={0.85} />
      </mesh>
      <mesh position={[0.55, 2.2, 0.45]} castShadow>
        <dodecahedronGeometry args={[0.8, 1]} />
        <meshStandardMaterial color="#16a34a" roughness={0.85} />
      </mesh>
    </group>
  );
}

export function EcoFarmAndBuilds3D() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const showLabels = useEdenStore((s) => s.showLabels);
  const tex = useMemo(() => getCityTextures(), []);

  const farmPlots = snapshot?.farmPlots ?? [];
  const builtStructures = snapshot?.builtStructures ?? [];

  return (
    <group>
      {/* === 东岸独立田园生态农村区 (East Countryside Eco-Village — zero skyscraper overlap) === */}
      <group>
        {/* Rich PBR Normal-Mapped Countryside Meadow Pad */}
        <mesh position={[35, 0.03, 11.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[24, 22]} />
          <meshStandardMaterial
            map={tex.grass}
            normalMap={tex.grassNormal}
            normalScale={new THREE.Vector2(0.85, 0.85)}
            roughness={0.94}
          />
        </mesh>

        {/* Wooden Fence Perimeter */}
        {[-10.6, 10.6].map((dz) => (
          <mesh key={`fx-${dz}`} position={[35, 0.55, 11.5 + dz]}>
            <boxGeometry args={[23.6, 0.14, 0.12]} />
            <meshStandardMaterial color="#92400e" roughness={0.9} />
          </mesh>
        ))}
        {[-11.8, 11.8].map((dx) => (
          <mesh key={`fz-${dx}`} position={[35 + dx, 0.55, 11.5]}>
            <boxGeometry args={[0.12, 0.14, 21.2]} />
            <meshStandardMaterial color="#92400e" roughness={0.9} />
          </mesh>
        ))}

        {/* Red Barn + Rotating Windmill */}
        <WindmillTower position={[41.5, 0.04, 11.5]} />

        {/* Countryside Orchard Trees */}
        <OrchardTree x={42} z={3} />
        <OrchardTree x={45} z={6.5} />
        <OrchardTree x={44.5} z={18} />
        <OrchardTree x={38} z={20} />
        <OrchardTree x={26} z={2.5} />

        {/* Countryside Signboard (only when showLabels is on) */}
        {showLabels && (
          <Html position={[33, 4.4, 2.2]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
            <div className="agent-tag" style={{ borderColor: "#4ade80", color: "#dcfce7" }}>
              🌾 东岸生态农村 · 有机农庄
            </div>
          </Html>
        )}

        {/* 9 Live 3D Farm Plots */}
        {farmPlots.map((plot) => (
          <FarmPlotMesh key={plot.id} plot={plot} />
        ))}

        {/* Rural Harvest Pickup Truck */}
        <CountrysidePickupTruck />
      </group>

      {/* === 动态 3D 建造房屋与房间 (Custom Built 3D Structures) === */}
      {builtStructures.map((item) => (
        <CustomStructureMesh key={item.id} item={item} showLabels={showLabels} />
      ))}
    </group>
  );
}
