import {beachBalls,sandCollider} from "./coastLayout";
import {beachHeight} from "./terrain";
import { useEffect,useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { TrimeshCollider, CuboidCollider, CylinderCollider, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import type { BuiltStructureRecord } from "@eden/shared";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { useCityTextures } from "./cityTextures";
import { farmRails } from "./streetLayout";
import { MeshBuilder } from "./geometry";
import { getOceanWaveHeight,GRAVITY,roomFurniture, ENTERABLE_INTERIORS, SKYLINE_BUILDINGS } from "./worldPhysics";

interface CrateSpec {
  id: string;
  pos: [number, number, number];
  size: [number, number, number];
  color: string;
}

interface BallSpec {
  id: string;
  pos: [number, number, number];
  radius: number;
  color: string;
}

interface BarrelSpec {
  id: string;
  pos: [number, number, number];
  color: string;
}

const PUSHABLE_CRATES: CrateSpec[] = [
  { id: "crate-1", pos: [-19.8, 0.45, -10], size: [0.85, 0.85, 0.85], color: "#ebcea4" },
  { id: "crate-2", pos: [-18.8, 0.45, -10.2], size: [0.85, 0.85, 0.85], color: "#c49f73" },
  { id: "crate-3", pos: [-19.3, 1.32, -10.15], size: [0.78, 0.78, 0.78], color: "#f2d5a2" },
  { id: "crate-4", pos: [26.8, 0.42, -4.8], size: [0.8, 0.8, 0.8], color: "#e1c394" },
  { id: "crate-5", pos: [27.7, 0.42, -4.5], size: [0.8, 0.8, 0.8], color: "#e1c394" },
  { id: "crate-6", pos: [24.2, 0.42, 13.5], size: [0.82, 0.82, 0.82], color: "#c9af83" },
  { id: "crate-7", pos: [24.3, 0.42, 14.5], size: [0.82, 0.82, 0.82], color: "#e9d5ae" },
];

const BOUNCY_BALLS: BallSpec[] = [
  { id: "ball-1", pos: [-6.5, 1.2, 37.5], radius: 0.28, color: "#ec4899" },
  { id: "ball-2", pos: [2.5, 1.4, 38.2], radius: 0.25, color: "#38bdf8" },
  { id: "ball-3", pos: [11.0, 1.2, 37.8], radius: 0.305, color: "#facc15" },
  { id: "ball-4", pos: [-14.0, 1.2, 38.5], radius: 0.25, color: "#34d399" },
  { id: "ball-5", pos: [19.48, 1.2, 38.1], radius: 0.238, color: "#a855f7" },
  // Inside Starlight Cafe doorway so player can kick it inside the furnished room!
  { id: "ball-6", pos: [-11.0, 0.9, 15.6], radius: 0.188, color: "#fb923c" },
];

const ROLLING_BARRELS: BarrelSpec[] = [
  { id: "bar-1", pos: [38.2, 0.55, 13.5], color: "#c49f73" },
  { id: "bar-2", pos: [38.3, 0.55, 14.6], color: "#78350f" },
  { id: "bar-3", pos: [-46.8, 0.55, 22.1], color: "#46657d" },
  { id: "bar-4", pos: [-45.5, 0.55, 22.1], color: "#934637" },
];

function PushableCrate({ spec, woodTex, woodNormal }: { spec: CrateSpec; woodTex: THREE.Texture; woodNormal: THREE.Texture }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const crate=useMemo(()=>{
    const b=new MeshBuilder();
    const [w,h,d]=spec.size;
    b.box([0,0,0],[w-.054,h-.061,d-.054],spec.color);
    for(const s of [-1,1]){
      for(const t of [-1,1]){
        b.box([s*(w/2-.031),0,t*(d/2-.031)],[.062,h,.062],"#f5dab7");
        b.box([0,s*(h/2-.048),t*(d/2-.021)],[w,.093,.042],"#f5dab7");
        b.box([s*(w/2-.021),t*(h/2-.048),0],[.042,.093,d],"#f5dab7");
      }
      b.beam([.06-w*.5,.07-h*.5,d*.48*s],[w*.5-.06,h*.5-.07,d*.48*s],.032,"#f3d5ac",true);
    }
    return b.build();
  },[spec]);
  const kickCrate = () => {
    const rb = rbRef.current;
    if (!rb) return;
    rb.applyImpulse({ x: (Math.random() - 0.5) * 4.5, y: 4.2, z: (Math.random() - 0.5) * 4.5 }, true);
    rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * 1.6, y: 0.8, z: (Math.random() - 0.5) * 1.6 }, true);
  };

  return (
    <RigidBody
      ref={rbRef}
      position={spec.pos}
      colliders="cuboid"
      mass={1.4}
      restitution={0.22}
      friction={0.75}
      linearDamping={0.45}
      angularDamping={0.55}
    >
      <mesh geometry={crate}
        castShadow
        receiveShadow
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            kickCrate();
          }
        }}
      >
        <meshStandardMaterial map={woodTex} normalMap={woodNormal} vertexColors roughness={.78}/>
      </mesh>
    </RigidBody>
  );
}

function BouncyBall({ spec }: { spec: BallSpec }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const shadow=beachBalls[Number(spec.id.substring(5))-1];
  useEffect(()=>()=>{shadow?.set(0,0,0,0);},[shadow]);
  const ball=useMemo(()=>{
    const geom=new THREE.SphereGeometry(spec.radius,40,26).toNonIndexed();
    const uv=geom.attributes.uv;
    const colors=[];
    const white=new THREE.Color("#f6ebd4"),color=new THREE.Color(spec.color);
    for(let i=0;i<uv.count;i+=3){
      const u=(uv.getX(i)+uv.getX(i+1)+uv.getX(i+2))/3;
      const v=uv.getY(i);
      const c=v<.1||v>.9||Math.floor(u*8)%2===0?white:color;
      for(let j=0;j<3;j++)colors.push(c.r,c.g,c.b);
    }
    geom.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    return geom;
  },[spec]);
  useFrame(({clock},delta)=>{
    const rb=rbRef.current;
    if(!rb)return;
    const p=rb.translation();
    shadow?.set(p.x,p.y,p.z,spec.radius);
    if(p.z<=33||p.x< -33||p.x>49)return;
    const r=spec.radius,ground=beachHeight(p.x,p.z);
    const weather=useEdenStore.getState().snapshot?.cityState?.activeWeather??"clear";
    const water=getOceanWaveHeight(p.x,p.z,clock.elapsedTime,weather)-.7;
    const v=rb.linvel();
    const gap=p.y-ground-r;
    if(p.y-r<water&&ground<water){
      // Buoyancy and drag act on the submerged spherical cap. A receding
      // wave stops pushing as soon as it leaves the bottom of the ball.
      const h=THREE.MathUtils.clamp((water-p.y+r)/r,0,2);
      const fraction=h*h*(3-h)*.25;
      const mass=rb.mass()*Math.min(delta,.04);
      const lift=Math.min(65,-GRAVITY*fraction*39);
      const drag=Math.min(1,h*3.7);
      rb.applyImpulse({x:-2.9*v.x*mass*drag,y:(lift-7.8*v.y*drag)*mass,
        z:-(.73+v.z)*1.52*mass*drag},true);
    }else if(!rb.isSleeping()&&Math.abs(gap)<.0024&&Math.abs(v.y)<.06){
      // Rolling resistance dissipates horizontal energy when in contact
      // with loose sand. Never put a slow ball to sleep at a bounce apex.
      if(Math.hypot(v.x,v.z)<.115)rb.sleep();
      else{
        const drag=-rb.mass()*Math.min(.19,delta*5.42);
        rb.applyImpulse({x:drag*v.x,y:0,z:drag*v.z},true);
        const w=rb.angvel();
        rb.setAngvel({x:w.x*.91,y:w.y*.92,z:w.z*.91},true);
      }
    }
  });
  const kickBall = () => {
    const rb = rbRef.current;
    if (!rb) return;
    const m=rb.mass();
    rb.applyImpulse({ x: (Math.random() - 0.5)*7.2*m, y: 4.4*m, z: (Math.random() - 0.5)*7.2*m }, true);
  };

  return (
    <RigidBody
      ref={rbRef}
      position={spec.pos}
      colliders="ball"
      mass={0.45}
      ccd
      restitution={0.68}
      friction={0.4}
      linearDamping={0.35}
      angularDamping={0.35}
    >
      <mesh geometry={ball} rotation={[.66,.25,.7]}
        castShadow
        receiveShadow
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            kickBall();
          }
        }}
      >
        <meshStandardMaterial vertexColors roughness={.35}/>
      </mesh>
    </RigidBody>
  );
}

function RollingBarrel({ spec }: { spec: BarrelSpec }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const bump = () => {
    const rb = rbRef.current;
    if (!rb) return;
    rb.applyImpulse({ x: (Math.random() - 0.5) * 4.0, y: 3.4, z: (Math.random() - 0.5) * 4.0 }, true);
    rb.applyTorqueImpulse({ x: 1.5, y: 0.4, z: -1.2 }, true);
  };

  return (
    <RigidBody
      ref={rbRef}
      position={spec.pos}
      colliders={false}
      mass={1.8}
      restitution={0.32}
      friction={0.62}
      linearDamping={0.4}
      angularDamping={0.4}
    >
      <CylinderCollider args={[0.48, 0.36]} />
      <mesh
        castShadow
        receiveShadow
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            bump();
          }
        }}
      >
        <cylinderGeometry args={[0.36, 0.36, 0.96, 28]} />
        <meshStandardMaterial color={spec.color} roughness={0.62} metalness={0.25} />
        {[-.46,-.19,.19,.46].map(y=><mesh key={y} position={[0,y,0]}>
          <cylinderGeometry args={[.372,.372,.033,28]}/>
          <meshStandardMaterial color="#5b5e5b" metalness={.66} roughness={.39}/>
        </mesh>)}
      </mesh>
    </RigidBody>
  );
}

function FirstPersonPhysicsPusher() {
  const rbRef = useRef<RapierRigidBody>(null);
  const { camera } = useThree();

  useFrame(() => {
    const rb = rbRef.current;
    if (!rb) return;
    const st = useEdenStore.getState();
    if (st.gamePhase === "playing" && st.cameraMode === "first_person") {
      rb.setNextKinematicTranslation({
        x: camera.position.x,
        y: Math.max(0.55, camera.position.y - 0.85),
        z: camera.position.z,
      });
    } else {
      rb.setNextKinematicTranslation({ x: 0, y: -20, z: 0 });
    }
  });

  return (
    <RigidBody ref={rbRef} type="kinematicPosition" colliders={false} position={[0, -20, 0]}>
      <CuboidCollider args={[0.46, 0.82, 0.46]} />
    </RigidBody>
  );
}

/**
 * Full-World WASM Rapier Physics Shell:
 * - Wide terrain slab + Starlight Pier + Central Plaza Dais
 * - All 18 Skyscrapers + 3 Hollow Open-Door Interiors (balls & crates bounce right inside rooms!)
 * - Countryside Red Barn, Silo, Tractor, Harbor Containers, and all dynamically built 3D Houses
 * - Pushable crates, rolling barrels & bouncy beach balls across City, Beach, Harbor & Eco-Farm
 */
const EMPTY_STRUCTURES: BuiltStructureRecord[] = [];

export function PhysicsWorldProps() {
  const tex = useCityTextures();
  const shore=useMemo(sandCollider,[]);
  const builtStructures = useEdenStore((s) => s.snapshot?.builtStructures) ?? EMPTY_STRUCTURES;

  return (
    <group>
      {/* Comprehensive Fixed World Colliders */}
      <RigidBody type="fixed" colliders={false}>
        {/* Stop the street slab at the promenade. The shore uses the
            exact rendered triangles, down to the tidal channel. */}
        <CuboidCollider args={[750,.5,391.5]} position={[0,-.531,-358.5]}/>
        <CuboidCollider args={[12,.5,4]} position={[-50,-.553,37]}/>
        <TrimeshCollider args={shore} friction={.85} restitution={.023}/>
        <CuboidCollider args={[750,.5,750]} position={[0,-14,0]}/>
        {/* Starlight Wooden Pier Deck */}
        <CuboidCollider args={[2.2, 0.25, 10]} position={[6, 0.35, 53]} />
        {/* Central Plaza Raised Dais */}
        <CylinderCollider args={[0.15, 6.4]} position={[0, 0.15, 0]} />
        {/* Countryside Barn, Silo, Tractor & Harbor Containers */}
        <CuboidCollider args={[2.35, 2.5, 2.65]} position={[41.5, 2.5, 11.5]} />
        <CuboidCollider args={[1.1, 4.0, 1.1]} position={[44.84, 4.0, 11.01]} />
        <CuboidCollider args={[1.33, 1.24, 2]} position={[36.65, 1.24, 19.3]} />
        {farmRails.map(([x,z,w,d],i)=><CuboidCollider key={i} args={[w*.5,.51,d*.5]} position={[x,.51,z]}/>)}
        {[-56.24,-47.09].map(x=><CuboidCollider key={x} args={[3.28,1.8,5.09]} position={[x,1.8,28.42]}/>)}

        {/* All 18 Skyscrapers */}
        {SKYLINE_BUILDINGS.filter(b=>!b.openLobby).map((b, i) => (
          <CuboidCollider
            key={`sky-${i}`}
            args={[(b.w + 1.1) / 2, b.h / 2, (b.d + 1.1) / 2]}
            position={[b.x, b.h / 2, b.z]}
          />
        ))}

        {roomFurniture.map(([x,z,w,d,h,y=0],i)=><CuboidCollider key={"seat"+i} args={[w*.5,h*.5,d*.5]} position={[x,y+h*.5,z]}/>)}
        {/* Hollow Open-Door Interior Walls (allows physics props to enter & bounce inside rooms!) */}
        {ENTERABLE_INTERIORS.map((spec) => {
          const hw = spec.w / 2;
          const hd = spec.d / 2;
          const wingW = (spec.w - spec.doorWidth) / 2;
          const hh = spec.h / 2;
          return (
            <group key={spec.id}>
              {/* Floor slab */}
              <CuboidCollider args={[hw, 0.07, hd]} position={[spec.cx, 0.07, spec.cz]} />
              {/* Back, Left, Right walls */}
              <CuboidCollider args={[hw, hh, 0.14]} position={[spec.cx, hh + 0.14, spec.cz - hd]} />
              <CuboidCollider args={[0.14, hh, hd]} position={[spec.cx - hw, hh + 0.14, spec.cz]} />
              <CuboidCollider args={[0.14, hh, hd]} position={[spec.cx + hw, hh + 0.14, spec.cz]} />
              {/* Front-left & Front-right doorway wings */}
              <CuboidCollider args={[wingW / 2, hh, 0.14]} position={[spec.cx - hw + wingW / 2, hh + 0.14, spec.cz + hd]} />
              <CuboidCollider args={[wingW / 2, hh, 0.14]} position={[spec.cx + hw - wingW / 2, hh + 0.14, spec.cz + hd]} />
            </group>
          );
        })}

        {/* Dynamically Built Custom 3D Houses */}
        {builtStructures.map((b) => (
          <CuboidCollider key={b.id} args={[2.65, 2.2, 2.35]} position={[b.posX, 2.2, b.posZ]} />
        ))}
      </RigidBody>

      <FirstPersonPhysicsPusher />

      {PUSHABLE_CRATES.map((crate) => (
        <PushableCrate key={crate.id} spec={crate} woodTex={tex.woodFloor} woodNormal={tex.woodNormal} />
      ))}

      {BOUNCY_BALLS.map((ball) => (
        <BouncyBall key={ball.id} spec={ball} />
      ))}

      {ROLLING_BARRELS.map((barrel) => (
        <RollingBarrel key={barrel.id} spec={barrel} />
      ))}
    </group>
  );
}
