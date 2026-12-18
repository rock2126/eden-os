import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useAtmosphere } from "./Atmosphere";
import { useCityTextures } from "./cityTextures";
import { MeshBuilder, TAU, type XYZ } from "./geometry";

const dark="#2e3940", ivory="#ebe9da", signal="#ae3624", glass="#18334a";
const circle=(a:number,y:number,r:number):XYZ=>[Math.sin(a)*r,y,Math.cos(a)*r];

function balcony(mesh:MeshBuilder,y:number,r:number,count:number){
  for(let i=0;i<count;i++){
    const a=i/count*TAU, b=(i+1)/count*TAU;
    mesh.beam(circle(a,y,r),circle(a,y+1.21,r),.041,dark);
    for(const h of [.52,1.16])mesh.beam(circle(a,y+h,r),circle(b,y+h,r),.044,dark);
  }
}

function beacon(){
  const mesh = new MeshBuilder(), windows=new MeshBuilder();
  balcony(mesh,31.9,3.21,24);
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    mesh.beam(circle(a,31.8,1.88),circle(a,35.7,1.88),.1,dark)
      .beam(circle(a,29.38,2.11),circle(a,31.64,3.26),.095,dark,true);
  }
  mesh.beam([0,37.48,0],[0,40.31,0],.064,dark)
    .beam([0,37.6,0],[0,38.55,0],.2,dark);
  for(let i=0;i<7;i++){
    const a=1.22*i, y=3.55+i*4.14, r=3.61-1.5*y/32;
    mesh.box(circle(a,y,r),[.92,1.7,.21],ivory,[0,a,0]);
    windows.box(circle(a,y,r+.12),[.68,1.45,.08],"#ffcf8c",[0,a,0]);
    mesh.box(circle(a,y,r+.17),[.074,1.49,.055],dark,[0,a,0]);
  }
  // Low keeper's cottage and a covered entrance beside the lamp tower.
  mesh.box([-5,1.2,-1.2],[5.4,3.5,4.9],ivory)
    .box([-4.5,3.86,-2.4],[.6,2.36,.6],dark);
  for(const side of [-1,1]) {
    mesh.box([-5,3.53,-1.2+1.31*side],[5.86,.22,3.02],signal,[side*.51,0,0]);
    mesh.quad([-5+2.7*side,2.9,-3.65],[-5+2.7*side,2.9,1.25],[-5+2.7*side,4.21,-1.19],[-5+2.7*side,4.21,-1.21],ivory);
    for(const dx of [-1.65,0,1.65]){
      mesh.box([-5+dx,1.6,-1.2+side*2.47],[1.14,1.47,.08],dark);
      windows.box([-5+dx,1.6,-1.2+side*2.53],[.93,1.26,.08],"#ffc782");
    }
  }
  return {fittings:mesh.build(), windows:windows.build()};
}

const shaftVertex=/* glsl */`
  varying float fade, facing;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    facing=abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));
    fade=uv.y;
    gl_Position=projectionMatrix*p;
  }
`;
const shaftFragment=/* glsl */`
  uniform float power;
  varying float fade, facing;
  void main(){
    // Fall off along the beam and soften the contour at grazing angles.
    gl_FragColor=vec4(1.,.78,.4, power * pow(fade,2.7) * smoothstep(.06,.95,facing));
  }
`;

export const SouthernLighthouse=memo(function SouthernLighthouse(){
  const ref=useRef<THREE.Group>(null);
  const {fittings,windows}=useMemo(beacon,[]);
  const {lights}=useAtmosphere();
  const {concreteWall,concreteNormal}=useCityTextures();
  const beam=useMemo(()=>({power:{value:0}}),[]);
  beam.power.value=lights*.48;
  useFrame((_,delta)=>{if(ref.current)ref.current.rotation.y+=Math.min(.05,delta)*.54;});
  return (
    <group position={[6,1.81,192]}>
      {[-1,6.4,12.8,19.2,25.6].map((lo,i)=>{
        const hi=(i+1)*6.4;
        return <mesh key={i} position={[0,(lo+hi)/2,0]} castShadow receiveShadow>
          <cylinderGeometry args={[3.6-hi*1.5/32,3.6-lo*1.5/32,hi-lo,48]}/>
          <meshStandardMaterial color={i%2?"#c54935":"#ffffff"} map={concreteWall} normalMap={concreteNormal} roughness={.67}/>
        </mesh>;
      })}
      <mesh geometry={fittings} castShadow receiveShadow><meshStandardMaterial vertexColors metalness={.28} roughness={.46} side={THREE.DoubleSide}/></mesh>
      <mesh geometry={windows}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.12+lights*2.1)}/></mesh>
      <mesh position={[0,31.64,0]}><cylinderGeometry args={[3.44,3.27,.59,48]}/><meshStandardMaterial color={dark}/></mesh>
      <mesh position={[0,33.78,0]}><cylinderGeometry args={[1.86,1.86,3.74,24]}/>
        <meshStandardMaterial color="#93bccc" transparent depthWrite={false} opacity={.31} metalness={.5} roughness={.16}/>
      </mesh>
      <mesh position={[0,33.83,0]}><cylinderGeometry args={[1.14,1.14,2.32,24]}/>
        <meshBasicMaterial color={new THREE.Color("#ffcf83").multiplyScalar(.47+lights*7)}/>
      </mesh>
      <mesh position={[0,35.6,0]}><cylinderGeometry args={[2.47,2.47,.36,32]}/><meshStandardMaterial color={dark}/></mesh>
      <mesh position={[0,36.82,0]}><coneGeometry args={[2.44,2.27,32]}/><meshStandardMaterial color={signal} metalness={.42} roughness={.39}/></mesh>
      <group ref={ref} position={[0,33.8,0]} visible={lights>.1}>
        {[-1,1].map(side=>(
          <mesh key={side} position={[0,0,-side*35]} rotation={[side*Math.PI/2,0,0]}>
            <cylinderGeometry args={[.73,7,70,40,12,true]}/>
            <shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending}
              uniforms={beam} vertexShader={shaftVertex} fragmentShader={shaftFragment} />
          </mesh>
        ))}
      </group>
    </group>
  );
});

function dome(){
  const metal=new MeshBuilder(),windows=new MeshBuilder();
  balcony(metal,8.11,12.87,64);
  for(let i=0;i<48;i++){
    const a=i*TAU/48;
    metal.box(circle(a,4.16,12.13),[.22,7.84,.42],ivory,[0,a,0]);
    windows.box(circle(a,5.68,12),[1.29,2.81,.15],i%5===3||i%11===1?"#fec986":"#628299",[0,a,0]);
  }
  const arc=(x:number,angle:number):XYZ=>[x,8+Math.sin(angle)*11.88,Math.cos(angle)*11.88];
  for(let i=0;i<28;i++){
    const s=i*.102,t=(i+1)*.102;
    metal.quad(arc(-1.92,s),arc(1.92,s),arc(1.92,t),arc(-1.92,t),dark);
    for(const side of [-2.1,2.1])metal.beam(arc(side,s),arc(side,t),.28,ivory,true);
  }
  metal.beam([0,12,6],[0,18.4,16.2],1.57,dark)
    .beam([0,15.5,11.66],[0,18.13,15.8],1.72,ivory)
    .beam([0,18.4,16.2],[0,18.6,16.52],1.22,glass);
  return {metal:metal.build(),windows:windows.build()};
}

export const Observatory=memo(function Observatory(){
  const {metal,windows}=useMemo(dome,[]);
  const {lights}=useAtmosphere();
  return (
    <group rotation={[0,.63,0]}>
      <mesh geometry={metal} castShadow receiveShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={.42} metalness={.47}/></mesh>
      <mesh geometry={windows}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.5+lights*1.4)}/></mesh>
      <mesh position={[0,4,0]}><cylinderGeometry args={[11.96,11.96,8,64]}/><meshStandardMaterial color={dark}/></mesh>
      <mesh position={[0,7.83,0]}><cylinderGeometry args={[13.25,13.18,.62,64]}/><meshStandardMaterial color={ivory}/></mesh>
      <mesh position={[0,8,0]}><sphereGeometry args={[11.8,64,30,0,TAU,0,Math.PI/2]}/>
        <meshStandardMaterial color="#dbe1ea" metalness={.57} roughness={.27}/>
      </mesh>
    </group>
  );
});
