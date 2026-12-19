import {StreetDetail} from "./StreetDetail";
import {Html} from "@react-three/drei";
import {TrafficLights} from "./TrafficLights";
import {PublicSquare,DistrictLandmarks} from "./PublicSquare";
import {Storefronts} from "./Storefronts";
import { WORLD_DISTRICTS, type DistrictId } from "@eden/shared";
import { useEdenStore } from "../store";
import { Trees, type Tree } from "./Vegetation";
import {Beachgoers} from "./Beachgoers";
import {ShoreHotels} from "./ShoreHotels";
import {BayHouse} from "./BayHouse";
import { Marina } from "./Marina";
import { Port } from "./Port";

const PALM_TREES: Array<[number, number, number]> = [
  [-28, 33, 0.2],
  [-20.86, 34.55, -0.15],
  [-12, 33.5, 0.25],
  [-4, 33.5, -0.22],
  [4, 33.5, 0.18],
  [12, 33.5, -0.2],
  [20, 33.5, 0.22],
  [28, 33, -0.18],
  [36, 33, 0.16],
  [-11, 21.5, 0.15],
  [-23.9, 15.8, -0.2],
  [16, 16.1, -0.18],
  [11.4, -5.7, 0.1],
  [-11.5, -6.9, -0.12],
];

const palms: Tree[] = PALM_TREES.map(([x,z,lean])=>[x,-.05,z,1+lean]);

function PropertySignposts({ showLabels }: { showLabels: boolean }) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const properties = snapshot?.properties ?? [];
  const agents = snapshot?.agents ?? [];
  const agentMap = new Map(agents.map((a) => [a.id, a]));

  return (
    <group>
      {properties.map((p) => {
        const owner = p.ownerAgentId ? agentMap.get(p.ownerAgentId) : null;
        return (
          <group key={p.id} position={[p.posX, 0, p.posZ]}>
            <mesh position={[0, 1.25, 0]}>
              <cylinderGeometry args={[0.05, 0.07, 2.5, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh position={[0, 2.6, 0]}>
              <octahedronGeometry args={[0.24, 0]} />
              <meshStandardMaterial
                color={owner ? owner.traits.primaryColor : "#94a3b8"}
                emissive={owner ? owner.traits.primaryColor : "#475569"}
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
            {showLabels && (
              <Html position={[0, 3.25, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
                <div className="agent-tag" style={{ fontSize: 10 }}>
                  {p.name} · {owner ? owner.name : `${p.priceCredits}¢`}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function EdenCityWorld() {
  const showLabels = useEdenStore((s) => s.showLabels);


  return (
    <group name="城市主岛">
      {showLabels && (Object.keys(WORLD_DISTRICTS) as DistrictId[]).map((id) => {
        const z = WORLD_DISTRICTS[id];
        return (
          <group key={id} position={[z.center.x, 0.04, z.center.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <ringGeometry args={[z.radius - 0.25, z.radius, 48]} />
              <meshStandardMaterial
                color={z.accent}
                emissive={z.accent}
                emissiveIntensity={1.4}
                transparent
                opacity={0.65}
                toneMapped={false}
              />
            </mesh>
            {showLabels && (
              <Html position={[0, 4.2, z.radius + 0.7]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
                <div className="agent-tag" style={{ borderColor: `${z.accent}aa`, color: z.accent }}>
                  {z.zhName}
                </div>
              </Html>
            )}
          </group>
        );
      })}

      <StreetDetail x={-29} z={12} mirror={40}><BayHouse/></StreetDetail>
      <ShoreHotels/>
      <Beachgoers/>

      <Trees trees={palms} type="palm" />


      <Marina />
      <Port />
      <PublicSquare/>
      <StreetDetail x={0} z={0} mirror={38}>
        <TrafficLights/>
        <Storefronts/>
        <DistrictLandmarks />
      </StreetDetail>
      {showLabels&& <PropertySignposts showLabels={showLabels} />}
    </group>
  );
}
