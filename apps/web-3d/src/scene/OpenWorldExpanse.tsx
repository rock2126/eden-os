import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Float, Html } from "@react-three/drei";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { getCityTextures } from "./cityTextures";
import { getWindForce } from "./worldPhysics";

function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * GPU-Instanced Pine & Oak Forests across Northern Mountains, Eastern Plains & Southern Islands
 * Renders 360+ trees in just 2 draw calls for silky 60fps on desktop and mobile!
 */
function InstancedOpenWorldForests() {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);

  const trees = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; scale: number; tint: string }> = [];

    // 1. Northern Alpine Mountain Pines (160 trees)
    for (let i = 0; i < 160; i++) {
      const x = -280 + seeded(i, 1) * 560;
      const z = -92 - seeded(i, 2) * 210;
      // Keep north highway corridor clear (|x| > 11)
      if (Math.abs(x) < 12) continue;
      const elev = Math.max(0.2, Math.min(18, (-z - 95) * 0.08 + Math.sin(x * 0.03) * 2.5));
      list.push({
        x,
        y: elev,
        z,
        scale: 0.9 + seeded(i, 3) * 1.15,
        tint: i % 3 === 0 ? "#14532d" : i % 3 === 1 ? "#166534" : "#15803d",
      });
    }

    // 2. Eastern Sunlit Meadowlands & Hills (120 trees)
    for (let i = 0; i < 120; i++) {
      const x = 76 + seeded(i, 11) * 250;
      const z = -75 + seeded(i, 12) * 145;
      // Keep east highway corridor clear (|z - 12| > 11)
      if (Math.abs(z - 12) < 12) continue;
      list.push({
        x,
        y: 0.25,
        z,
        scale: 0.85 + seeded(i, 13) * 1.0,
        tint: i % 2 === 0 ? "#16a34a" : "#22c55e",
      });
    }

    // 3. Southern Tropical Islands Palms/Groves (80 trees)
    const islandCenters: Array<[number, number, number]> = [
      [6, 185, 28],
      [-92, 165, 24],
      [112, 155, 26],
      [-165, 235, 32],
      [170, 245, 30],
    ];
    for (let i = 0; i < 80; i++) {
      const [cx, cz, r] = islandCenters[i % islandCenters.length];
      const ang = seeded(i, 21) * Math.PI * 2;
      const rad = 5 + seeded(i, 22) * (r - 7);
      list.push({
        x: cx + Math.cos(ang) * rad,
        y: 1.4,
        z: cz + Math.sin(ang) * rad,
        scale: 0.9 + seeded(i, 23) * 0.9,
        tint: "#10b981",
      });
    }

    return list;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    trees.forEach((tr, i) => {
      if (trunkRef.current) {
        dummy.position.set(tr.x, tr.y + 1.4 * tr.scale, tr.z);
        dummy.scale.set(tr.scale, tr.scale, tr.scale);
        dummy.rotation.set(0, (i * 1.37) % Math.PI, 0);
        dummy.updateMatrix();
        trunkRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (crownRef.current) {
        dummy.position.set(tr.x, tr.y + 3.8 * tr.scale, tr.z);
        dummy.scale.set(tr.scale * 1.1, tr.scale * 1.4, tr.scale * 1.1);
        dummy.rotation.set(0, (i * 0.83) % Math.PI, 0);
        dummy.updateMatrix();
        crownRef.current.setMatrixAt(i, dummy.matrix);
        crownRef.current.setColorAt(i, color.set(tr.tint));
      }
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current) {
      crownRef.current.instanceMatrix.needsUpdate = true;
      if (crownRef.current.instanceColor) crownRef.current.instanceColor.needsUpdate = true;
    }
  }, [trees]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.22, 0.34, 2.8, 6]} />
        <meshStandardMaterial color="#6b3e26" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <coneGeometry args={[1.65, 4.2, 7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

/**
 * GPU-Instanced Outer Metropolitan Satellite Skylines (Northwest & Northeast Bay Districts)
 * Gives the sense of a vast sprawling megacity stretching across the horizon in just 2 draw calls!
 */
function DistantSatelliteSkyline() {
  const towerRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  const tex = useMemo(() => getCityTextures(), []);

  const towers = useMemo(() => {
    const arr: Array<{ x: number; z: number; w: number; h: number; d: number; neon: string }> = [];
    const neons = ["#38bdf8", "#f472b6", "#22d3ee", "#a855f7", "#facc15"];

    // Northwest Outer Tech Skyline
    for (let i = 0; i < 24; i++) {
      const x = -110 - seeded(i, 31) * 155;
      const z = -85 - seeded(i, 32) * 140;
      arr.push({
        x,
        z,
        w: 8 + seeded(i, 33) * 8,
        h: 22 + seeded(i, 34) * 58,
        d: 8 + seeded(i, 35) * 8,
        neon: neons[i % neons.length],
      });
    }
    // Northeast Harbor Cyber District
    for (let i = 0; i < 18; i++) {
      const x = 115 + seeded(i, 41) * 140;
      const z = -90 - seeded(i, 42) * 130;
      arr.push({
        x,
        z,
        w: 8 + seeded(i, 43) * 7,
        h: 18 + seeded(i, 44) * 46,
        d: 8 + seeded(i, 45) * 7,
        neon: neons[(i + 2) % neons.length],
      });
    }
    return arr;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    towers.forEach((b, i) => {
      if (towerRef.current) {
        dummy.position.set(b.x, b.h / 2, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        towerRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (capRef.current) {
        dummy.position.set(b.x, b.h + 0.35, b.z);
        dummy.scale.set(b.w + 0.35, 0.55, b.d + 0.35);
        dummy.updateMatrix();
        capRef.current.setMatrixAt(i, dummy.matrix);
        capRef.current.setColorAt(i, color.set(b.neon));
      }
    });
    if (towerRef.current) towerRef.current.instanceMatrix.needsUpdate = true;
    if (capRef.current) {
      capRef.current.instanceMatrix.needsUpdate = true;
      if (capRef.current.instanceColor) capRef.current.instanceColor.needsUpdate = true;
    }
  }, [towers]);

  return (
    <group>
      <instancedMesh ref={towerRef} args={[undefined, undefined, towers.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={tex.windowsCyan}
          emissiveMap={tex.windowsCyan}
          emissive="#ffffff"
          emissiveIntensity={0.62}
          metalness={0.72}
          roughness={0.25}
        />
      </instancedMesh>
      <instancedMesh ref={capRef} args={[undefined, undefined, towers.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" emissive="#38bdf8" emissiveIntensity={1.6} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Animated Wind Turbine whose rotor speed responds dynamically to EdenOS live wind force! */
function WindTurbine({ position, height = 26 }: { position: [number, number, number]; height?: number }) {
  const rotorRef = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    if (!rotorRef.current) return;
    const weather = useEdenStore.getState().snapshot?.cityState?.activeWeather ?? "clear";
    const wind = getWindForce(clock.getElapsedTime(), weather);
    const speed = 0.75 + wind.speedMs * 0.24;
    rotorRef.current.rotation.z -= Math.min(0.05, delta) * speed;
  });

  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.35, 0.72, height, 10]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, height, 0.55]}>
        <boxGeometry args={[1.1, 1.0, 2.2]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} />
      </mesh>
      <group ref={rotorRef} position={[0, height, 1.75]}>
        {[0, 1, 2].map((idx) => (
          <group key={idx} rotation={[0, 0, (idx * Math.PI * 2) / 3]}>
            <mesh position={[0, 4.8, 0]}>
              <boxGeometry args={[0.45, 9.6, 0.14]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.3} />
            </mesh>
          </group>
        ))}
        <mesh>
          <sphereGeometry args={[0.62, 10, 10]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.2} />
        </mesh>
      </group>
    </group>
  );
}

/** Grand Western Cable-Stayed Suspension Bridge spanning the strait to the Outer Harbor Archipelago */
function GrandSuspensionBridge() {
  const tex = useMemo(() => getCityTextures(), []);
  return (
    <group position={[-145, 0, 18]}>
      {/* Main Bridge Deck (x: -55 to -235 => length 180m) */}
      <mesh position={[0, 2.6, 0]} receiveShadow>
        <boxGeometry args={[180, 0.7, 9.5]} />
        <meshStandardMaterial map={tex.asphalt} roughness={0.5} metalness={0.22} />
      </mesh>
      {/* Glowing Highway Side Rails */}
      <mesh position={[0, 3.3, -4.6]}>
        <boxGeometry args={[180, 0.3, 0.22]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.9} toneMapped={false} />
      </mesh>
      <mesh position={[0, 3.3, 4.6]}>
        <boxGeometry args={[180, 0.3, 0.22]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.9} toneMapped={false} />
      </mesh>
      {/* Twin Cable-Stayed Pylons */}
      {[-42, 42].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          {[-4.5, 4.5].map((pz) => (
            <mesh key={pz} position={[0, 21, pz]}>
              <boxGeometry args={[2.2, 44, 2.0]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.45} />
            </mesh>
          ))}
          <mesh position={[0, 36, 0]}>
            <boxGeometry args={[2.0, 2.2, 11]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.4} toneMapped={false} />
          </mesh>
          <mesh position={[0, 18, 0]}>
            <boxGeometry args={[1.8, 1.6, 11]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.4} />
          </mesh>
          {/* Diagonal Illuminated Stay Cables */}
          {[-30, -20, -10, 10, 20, 30].map((cx) => {
            const len = Math.hypot(cx, 32);
            const ang = Math.atan2(cx, 32);
            return (
              <group key={cx}>
                {[-4.5, 4.5].map((pz) => (
                  <mesh key={pz} position={[cx / 2, 19, pz]} rotation={[0, 0, -ang]}>
                    <cylinderGeometry args={[0.07, 0.07, len, 5]} />
                    <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={1.2} />
                  </mesh>
                ))}
              </group>
            );
          })}
        </group>
      ))}
    </group>
  );
}

/** Towering 38m Southern Starlight Lighthouse with rotating golden searchlight beam */
function SouthernLighthouse() {
  const beamRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (beamRef.current) {
      beamRef.current.rotation.y += Math.min(0.05, delta) * 0.65;
    }
  });

  return (
    <group position={[6, 1.8, 192]}>
      <mesh position={[0, 16, 0]}>
        <cylinderGeometry args={[2.1, 3.6, 32, 14]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </mesh>
      <mesh position={[0, 11, 0]}>
        <cylinderGeometry args={[2.8, 3.1, 5, 14]} />
        <meshStandardMaterial color="#ef4444" roughness={0.5} />
      </mesh>
      <mesh position={[0, 22, 0]}>
        <cylinderGeometry args={[2.4, 2.6, 5, 14]} />
        <meshStandardMaterial color="#ef4444" roughness={0.5} />
      </mesh>
      <mesh position={[0, 33.8, 0]}>
        <cylinderGeometry args={[2.3, 2.3, 3.6, 12]} />
        <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={3.5} toneMapped={false} />
      </mesh>
      <mesh position={[0, 37.2, 0]}>
        <coneGeometry args={[2.8, 3.5, 12]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Rotating Searchlight Volumetric Cones */}
      <group ref={beamRef} position={[0, 33.8, 0]}>
        <mesh position={[0, 0, 34]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[7.5, 68, 12, 1, true]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0, -34]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[7.5, 68, 12, 1, true]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

/** Animated Cargo Ships gliding across the Western & Southern Straits */
function StraitShippingLanes() {
  const ship1Ref = useRef<THREE.Group>(null);
  const ship2Ref = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (ship1Ref.current) {
      const z = ((t * 5.2 + 260) % 520) - 260;
      ship1Ref.current.position.set(-145, 0.25 + Math.sin(t * 1.4) * 0.2, z);
    }
    if (ship2Ref.current) {
      const x = ((t * 4.4 + 320) % 640) - 320;
      ship2Ref.current.position.set(x, 0.25 + Math.cos(t * 1.2) * 0.2, 128);
    }
  });

  const ShipMesh = ({ color }: { color: string }) => (
    <group>
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[6.2, 3.0, 22]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.35} />
      </mesh>
      <mesh position={[0, 4.2, -5]}>
        <boxGeometry args={[4.8, 3.4, 5.2]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
      <mesh position={[0, 3.9, 3.5]}>
        <boxGeometry args={[4.8, 2.4, 11]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[0, 6.4, -5]}>
        <sphereGeometry args={[0.4, 8, 8]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={3.0} toneMapped={false} />
      </mesh>
    </group>
  );

  return (
    <group>
      <group ref={ship1Ref}>
        <ShipMesh color="#ea580c" />
      </group>
      <group ref={ship2Ref} rotation={[0, Math.PI / 2, 0]}>
        <ShipMesh color="#0284c7" />
      </group>
    </group>
  );
}

/**
 * Vast 1,400m x 1,400m+ Seamless Open-World Geography around Eden City:
 * - Infinite deep-horizon ocean plane (2,800m x 2,800m)
 * - 4-Way Grand Expressways & Cable-Stayed Western Suspension Bridge
 * - Northern Emerald Mountain Range, Snow Peaks, Alpine Mirror Lake & Observatory Dome
 * - Eastern Sunlit Meadowlands, Windmill Valley & Orchard Groves
 * - Western Outer Harbor Archipelago & Distant Satellite Cyber Skylines
 * - Southern Tropical Coral Atolls & Grand Rotating Starlight Lighthouse
 * - Floating Distant Sky Sanctuaries & High-Altitude Cloud Strata
 */
export function OpenWorldExpanse() {
  const showLabels = useEdenStore((s) => s.showLabels);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const tex = useMemo(() => getCityTextures(), []);

  const mountainPeaks = useMemo<Array<{ x: number; z: number; r: number; h: number; snow: boolean }>>(
    () => [
      { x: -240, z: -260, r: 78, h: 98, snow: true },
      { x: -135, z: -290, r: 92, h: 132, snow: true },
      { x: -25, z: -315, r: 105, h: 158, snow: true },
      { x: 95, z: -295, r: 88, h: 124, snow: true },
      { x: 215, z: -265, r: 84, h: 106, snow: true },
      { x: 310, z: -205, r: 74, h: 86, snow: false },
      { x: -325, z: -195, r: 76, h: 88, snow: false },
      { x: -75, z: -195, r: 48, h: 46, snow: false },
      { x: 68, z: -205, r: 52, h: 52, snow: false },
      { x: 345, z: -55, r: 68, h: 64, snow: false },
      { x: 355, z: 65, r: 62, h: 54, snow: false },
    ],
    []
  );

  const southernIslands = useMemo<Array<{ name: string; x: number; z: number; r: number; h: number }>>(
    () => [
      { name: "星湾灯塔主岛", x: 6, z: 185, r: 34, h: 2.2 },
      { name: "珊瑚西岛", x: -92, z: 165, r: 28, h: 2.0 },
      { name: "碧浪东屿", x: 112, z: 155, r: 30, h: 2.1 },
      { name: "远洋风帆群岛", x: -165, z: 235, r: 36, h: 2.5 },
      { name: "蔚蓝秘境沙洲", x: 170, z: 245, r: 34, h: 2.4 },
    ],
    []
  );

  const cloudStrata = useMemo<Array<[number, number, number, number]>>(
    () => [
      [-180, 118, -140, 44],
      [140, 128, -190, 52],
      [-240, 112, 95, 38],
      [220, 122, 110, 46],
      [10, 134, 210, 54],
      [-60, 126, -300, 58],
      [290, 116, -60, 40],
      [-300, 124, -40, 42],
    ],
    []
  );

  return (
    <group>
      {/* 1. Infinite Deep-Horizon Ocean Bed (2,800m x 2,800m) — zero cutoff from any altitude! */}
      <mesh position={[0, -1.25, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2800, 2800]} />
        <meshPhysicalMaterial
          color="#024f7c"
          emissive="#04192e"
          emissiveIntensity={0.32}
          metalness={0.68}
          roughness={0.22}
          clearcoat={0.75}
        />
      </mesh>

      {/* 2. Vast Northern Continental Foothills & Alpine Highlands (z: -50 -> -340) */}
      <mesh position={[0, -0.55, -195]} receiveShadow>
        <boxGeometry args={[720, 1.3, 290]} />
        <meshStandardMaterial map={tex.grass} normalMap={tex.grassNormal} color="#166534" roughness={0.92} />
      </mesh>

      {/* Alpine Mirror Lake */}
      <mesh position={[48, 0.28, -162]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[28, 32]} />
        <meshPhysicalMaterial color="#0284c7" emissive="#0369a1" emissiveIntensity={0.25} roughness={0.08} metalness={0.72} clearcoat={1} />
      </mesh>

      {/* Northern Starlight Observatory Dome */}
      <group
        position={[-28, 0.2, -172]}
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            flyToPoint(-28, -172, "北境星穹天文台", 24);
          }
        }}
      >
        <mesh position={[0, 4, 0]}>
          <cylinderGeometry args={[12, 14, 8, 16]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.35} />
        </mesh>
        <mesh position={[0, 8, 0]}>
          <sphereGeometry args={[11.8, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial color="#e2e8f0" roughness={0.22} metalness={0.55} clearcoat={0.9} />
        </mesh>
        <mesh position={[0, 14.2, 6]} rotation={[0.45, 0, 0]}>
          <boxGeometry args={[2.8, 1.6, 10]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.0} toneMapped={false} />
        </mesh>
        {showLabels && (
          <Html position={[0, 22, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
            <div className="agent-tag" style={{ borderColor: "#38bdf8" }}>🔭 北境星穹天文台</div>
          </Html>
        )}
      </group>

      {/* Dramatic Mountain Peaks & Snow Caps */}
      {mountainPeaks.map((m, idx) => (
        <group key={idx} position={[m.x, 0, m.z]}>
          <mesh position={[0, m.h / 2 - 1, 0]}>
            <coneGeometry args={[m.r, m.h, 7]} />
            <meshStandardMaterial color={idx % 2 === 0 ? "#1e3a2f" : "#1f2937"} roughness={0.94} />
          </mesh>
          {m.snow && (
            <mesh position={[0, m.h * 0.78, 0]}>
              <coneGeometry args={[m.r * 0.34, m.h * 0.34, 7]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.68} />
            </mesh>
          )}
        </group>
      ))}

      {/* 3. Vast Eastern Sunlit Meadowlands & Windmill Plains (x: +52 -> +380) */}
      <mesh position={[218, -0.5, -18]} receiveShadow>
        <boxGeometry args={[330, 1.25, 220]} />
        <meshStandardMaterial map={tex.grass} normalMap={tex.grassNormal} color="#15803d" roughness={0.9} />
      </mesh>
      {/* Eastern Rolling Hills */}
      {[
        [155, -35, 34, 14],
        [245, 42, 42, 18],
        [295, -45, 48, 22],
        [185, 58, 30, 11],
      ].map(([hx, hz, hr, hh], idx) => (
        <mesh key={idx} position={[hx, -1, hz]} scale={[1.3, hh / hr, 1.0]}>
          <sphereGeometry args={[hr, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={idx % 2 === 0 ? "#166534" : "#15803d"} roughness={0.92} />
        </mesh>
      ))}

      {/* 4. Western Outer Deep-Sea Industrial Archipelago (x: -230 -> -390) */}
      <group
        position={[-305, 0, 12]}
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            flyToPoint(-305, 12, "西岸深水能源群岛", 28);
          }
        }}
      >
        <mesh position={[0, -0.3, 0]} receiveShadow>
          <boxGeometry args={[155, 2.2, 165]} />
          <meshStandardMaterial map={tex.sidewalk} color="#334155" roughness={0.78} metalness={0.2} />
        </mesh>
        {/* Port Gantry Cranes */}
        {[-32, 0, 32].map((cz) => (
          <group key={cz} position={[62, 1, cz]}>
            <mesh position={[0, 11, 0]}>
              <boxGeometry args={[2.4, 22, 2.4]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.45} metalness={0.5} />
            </mesh>
            <mesh position={[8, 21, 0]}>
              <boxGeometry args={[24, 1.8, 2.2]} />
              <meshStandardMaterial color="#facc15" roughness={0.4} metalness={0.5} />
            </mesh>
          </group>
        ))}
        {showLabels && (
          <Html position={[0, 26, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
            <div className="agent-tag" style={{ borderColor: "#f59e0b" }}>🚢 西岸深水能源群岛</div>
          </Html>
        )}
      </group>

      {/* 5. 4-Way Grand Open-World Expressways & Cable-Stayed Bridge */}
      {/* North Alpine Expressway */}
      <mesh position={[0, 0.08, -190]} receiveShadow>
        <boxGeometry args={[10.5, 0.24, 285]} />
        <meshStandardMaterial map={tex.asphalt} normalMap={tex.asphaltNormal} roughness={0.52} />
      </mesh>
      <mesh position={[0, 0.22, -190]}>
        <boxGeometry args={[0.25, 0.05, 285]} />
        <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={1.2} />
      </mesh>

      {/* East Sunlit Valley Highway */}
      <mesh position={[190, 0.08, 12]} receiveShadow>
        <boxGeometry args={[280, 0.24, 9.6]} />
        <meshStandardMaterial map={tex.asphalt} normalMap={tex.asphaltNormal} roughness={0.52} />
      </mesh>
      <mesh position={[190, 0.22, 12]}>
        <boxGeometry args={[280, 0.05, 0.25]} />
        <meshStandardMaterial color="#4ade80" emissive="#4ade80" emissiveIntensity={1.1} />
      </mesh>

      {/* South Ocean Causeway to Lighthouse Archipelago */}
      <mesh position={[6, 0.65, 125]} receiveShadow>
        <boxGeometry args={[5.8, 0.45, 128]} />
        <meshStandardMaterial map={tex.asphalt} roughness={0.55} />
      </mesh>
      <mesh position={[3.1, 1.05, 125]}>
        <boxGeometry args={[0.18, 0.3, 128]} />
        <meshStandardMaterial color="#f472b6" emissive="#f472b6" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
      <mesh position={[8.9, 1.05, 125]}>
        <boxGeometry args={[0.18, 0.3, 128]} />
        <meshStandardMaterial color="#f472b6" emissive="#f472b6" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>

      {/* Grand Western Cable-Stayed Suspension Bridge */}
      <GrandSuspensionBridge />

      {/* 6. Southern Tropical Coral Atolls & Grand Rotating Lighthouse */}
      {southernIslands.map((isl) => (
        <group
          key={isl.name}
          position={[isl.x, 0, isl.z]}
          onClick={(e) => {
            if (useEdenStore.getState().gamePhase === "playing") {
              e.stopPropagation();
              flyToPoint(isl.x, isl.z, isl.name, 22);
            }
          }}
        >
          {/* Golden Sand Rim */}
          <mesh position={[0, isl.h * 0.35 - 0.6, 0]} receiveShadow>
            <cylinderGeometry args={[isl.r * 0.92, isl.r * 1.12, isl.h + 1.2, 20]} />
            <meshStandardMaterial map={tex.sand} color="#fde68a" roughness={0.88} />
          </mesh>
          {/* Lush Tropical Turf */}
          <mesh position={[0, isl.h * 0.72, 0]} receiveShadow>
            <cylinderGeometry args={[isl.r * 0.68, isl.r * 0.82, 0.6, 18]} />
            <meshStandardMaterial map={tex.grass} color="#16a34a" roughness={0.86} />
          </mesh>
          {showLabels && (
            <Html position={[0, 12, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
              <div className="agent-tag" style={{ borderColor: "#f472b6" }}>🏝️ {isl.name}</div>
            </Html>
          )}
        </group>
      ))}
      <SouthernLighthouse />

      {/* 7. Dynamic Wind Farm Turbines (Eastern Highlands + Western Offshore) */}
      {[
        [140, 0, -20],
        [178, 0, -32],
        [218, 0, -18],
        [258, 0, -34],
        [-210, -0.5, 86],
        [-242, -0.5, 114],
        [-176, -0.5, 110],
      ].map(([wx, wy, wz], idx) => (
        <WindTurbine key={idx} position={[wx, wy, wz]} height={idx >= 4 ? 30 : 25} />
      ))}

      {/* 8. Distant Floating Sky Sanctuaries (Grand Vertical Open-World Scale!) */}
      {[
        { pos: [-165, 76, -155] as [number, number, number], color: "#38bdf8" },
        { pos: [175, 82, -145] as [number, number, number], color: "#e879f9" },
        { pos: [125, 68, 175] as [number, number, number], color: "#34d399" },
      ].map((sky, idx) => (
        <Float key={idx} speed={0.8} floatIntensity={1.6}>
          <group position={sky.pos}>
            <mesh>
              <cylinderGeometry args={[18, 5, 12, 8]} />
              <meshStandardMaterial color="#1e293b" roughness={0.75} metalness={0.35} />
            </mesh>
            <mesh position={[0, 6.2, 0]}>
              <cylinderGeometry args={[18.2, 18.2, 1.2, 12]} />
              <meshStandardMaterial color="#15803d" roughness={0.85} />
            </mesh>
            <mesh position={[0, 11, 0]}>
              <octahedronGeometry args={[3.2, 0]} />
              <meshStandardMaterial color={sky.color} emissive={sky.color} emissiveIntensity={2.6} toneMapped={false} />
            </mesh>
          </group>
        </Float>
      ))}

      {/* 9. High-Altitude Soft Cloud Strata */}
      {cloudStrata.map(([cx, cy, cz, scale], idx) => (
        <mesh key={idx} position={[cx, cy, cz]} scale={[scale, 4.5, scale * 0.65]}>
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#e2e8f0" transparent opacity={0.38} roughness={1} depthWrite={false} />
        </mesh>
      ))}

      {/* 10. Animated Strait Cargo Ships, GPU Forests & Satellite Skylines */}
      <StraitShippingLanes />
      <InstancedOpenWorldForests />
      <DistantSatelliteSkyline />
    </group>
  );
}
