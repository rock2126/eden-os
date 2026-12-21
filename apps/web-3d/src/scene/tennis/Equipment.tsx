import {useMemo} from "react";
import * as THREE from "three";
import {MeshBuilder,TAU,type XYZ} from "../geometry";
import {ballRadius} from "./rally";
import {sweetSpot} from "./footwork";

const {sin,cos,sqrt,PI}=Math;
const carbon="#242632",bumper="#13151d",titanium="#acb3bd";

// The racket's origin is the grip, +Y points at the tip and the plane
// through the strings is local z=0. Use physical, recessed strings.
function stringRacket(shawn:boolean){
  const body=new MeshBuilder(),lines=new MeshBuilder();
  const tape=shawn?"#f4ead6":"#d89ad3";
  const paint=shawn?"#126e86":"#a77750";
  const cap=shawn?"#da5520":"#9e57a2";
  body.beam([0,-.088,0],[0,.125,0],.0171,tape);
  body.beam([0,-.096,0],[0,-.083,0],.0191,cap);
  body.beam([0,-.097,0],[0,-.094,0],.014,bumper);
  body.beam([0,.121,0],[0,.134,0],.0174,carbon);
  for(let i=0;i<12;i++){
    for(let j=0;j<10;j++){
      const pt=(k:number):XYZ=>[sin(k*TAU/10)*.01679,-.083+.0169*(i+k/10),cos(k*TAU/10)*.01679];
      lines.beam(pt(j),pt(j+1),.00075,shawn?"#beb4a4":"#ac6bac");
    }
  }
  for(const sign of [-1,1]){
    body.beam([.006*sign,.126,0],[.035*sign,.192,0],.0104,carbon);
    body.beam([.035*sign,.191,0],[.084*sign,.315,0],.009,carbon);
    body.beam([.038*sign,.194,.0051],[.062*sign,.253,.0051],.0043,paint);
    body.beam([.038*sign,.194,-.0051],[.062*sign,.253,-.0051],.0043,paint);
  }
  const edge=(i:number,r=.126,h=.163,z=0):XYZ=>[r*sin(i*TAU/96),sweetSpot+h*cos(i*TAU/96),z];
  for(let i=0;i<96;i++){
    const j=i<48?i:96-i;
    body.beam(edge(i-.075),edge(i+1.075),.0094,j>18&&j<30?paint:carbon);
    if(j<18)body.beam(edge(i-.07,.132,.17),edge(i+1.07,.132,.17),.0052,bumper);
    if(i%2===0)body.ellipsoid(edge(i,.118,.154),[.0032,.0029,.003],bumper);
    for(const s of [-1,1])lines.beam(edge(i,.126,.163,.009*s),edge(i+1,.126,.163,.009*s),.00084,j<14?paint:titanium);
  }
  for(let i=0;i<16;i++){
    const x=(i-7.5)*.0142,dy=.161*sqrt(1-(x/.125)**2);
    lines.beam([x,sweetSpot-dy,0],[x,sweetSpot+dy,0],.000763,"#c8c3b7");
  }
  for(let i=-9;i<=9;i++){
    const y=i*.0152,dx=.126*sqrt(1-(y/.163)**2);
    lines.beam([-dx,sweetSpot+y,.00057],[dx,sweetSpot+y,.00057],.000757,"#d6d4bf");
  }
  body.ellipsoid([0,sweetSpot-.148,.001],[.012,.0066,.0034],cap);
  return {body:body.build(),lines:lines.build()};
}

export function Racket({shawn}:{shawn:boolean}){
  const g=useMemo(()=>stringRacket(shawn),[shawn]);
  return <>
    <mesh geometry={g.body} castShadow receiveShadow>
      <meshStandardMaterial vertexColors metalness={.194} roughness={.332}/>
    </mesh>
    <mesh geometry={g.lines}>
      <meshStandardMaterial vertexColors roughness={.522}/>
    </mesh>
  </>;
}

// One continuous wavy seam around two interlocking felt panels.
export function felt(){
  const seam=new THREE.CurvePath<THREE.Vector3>();
  const p=[];
  for(let j=0;j<108;j++){
    const a=TAU*j/108,b=.863*sin(2*a);
    p.push(new THREE.Vector3(sin(a)*cos(b),sin(b),cos(a)*cos(b)).multiplyScalar(ballRadius*.989));
  }
  seam.add(new THREE.CatmullRomCurve3(p,true));
  return new THREE.TubeGeometry(seam,144,.00142,6,true);
}

export function TennisBall(){
  const line=useMemo(felt,[]);
  return <>
    <mesh castShadow>
      <sphereGeometry args={[ballRadius,32,22]}/>
      <meshStandardMaterial color="#e0f632" roughness={.98} emissive="#a9b612" emissiveIntensity={.26}/>
    </mesh>
    <mesh geometry={line}><meshStandardMaterial color="#f8f7d6"/></mesh>
  </>;
}
