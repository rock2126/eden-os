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

function cap(){
  const hat=new MeshBuilder(),embroider=new MeshBuilder();
  const cloth="#23232d",welt="#393945",edge="#171922";
  const crown=new THREE.SphereGeometry(1,48,21,0,TAU,0,PI*.493);
  crown.scale(.089,.111,.112);
  crown.translate(0,.107,.016);
  const panel=(t:number,v:number):XYZ=>[.0893*sin(t)*cos(v),.107+.11145*sin(v),.016+.1123*cos(t)*cos(v)];
  for(let k=0;k<6;k++){
    const t=(k+.5)*TAU/6;
    for(let j=0;j<20;j++){
      const s=PI/40;
      hat.beam(panel(t,j*s),panel(t,(j+1)*s),.00091,welt);
    }
    const pt=panel(k*TAU/6,.899);
    hat.ellipsoid(pt,[.0033,.0029,.0033],welt);
    hat.ellipsoid([pt[0]*1.012,pt[1]+.0009,pt[2]*1.012],[.0021,.0022,.0022],edge);
  }
  hat.ellipsoid([0,.219,.016],[.007,.003,.007],cloth);
  for(let j=0;j<64;j++)hat.beam(panel(j*TAU/64,0),panel((j+1)*TAU/64,0),.0026,edge);
  function visor(i:number,depth:number,height=0):XYZ{
    const f=2*i/40-1;
    return [.087*sin(f*1.435),.126-.025*f*f+height-.007*depth,
      .044+.074*cos(f*1.276)+depth*(.084-.061*Math.abs(f)**5)];
  }
  for(let i=0;i<40;i++){
    for(let k=0;k<5;k++){
      const v=k/5,w=(k+1)/5;
      hat.quad(visor(i,v),visor(i,w),visor(i+1,w),visor(i+1,v),cloth);
      hat.quad(visor(i+1,v,-.0043),visor(i+1,w,-.0043),visor(i,w,-.0043),visor(i,v,-.0043),edge);
    }
    hat.beam(visor(i,1,-.0022),visor(i+1,1,-.0022),.00265,edge);
    for(const d of [.842,.897,.951])embroider.beam(visor(i,d,.00025),visor(i+1,d,.00025),.00031,welt);
  }
  for(let k=0;k<3;k++)embroider.beam([-.009+k*.006,.143,.1228],[-.004+k*.006,.151+k*.003,.1189],.00123,"#dedcd4");
  return {crown,hat:hat.build(),seams:embroider.build()};
}

export function SportCap(){
  const g=useMemo(cap,[]);
  return <group name="Six-panel cap" position={[0,.001,.009]} rotation={[-.047,0,0]} scale={[1.021,1,1.018]}>
    <mesh geometry={g.crown} castShadow receiveShadow><meshStandardMaterial color="#23232d" roughness={.86}/></mesh>
    <mesh geometry={g.hat} castShadow receiveShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={.77}/></mesh>
    <mesh geometry={g.seams}><meshStandardMaterial vertexColors roughness={.67}/></mesh>
  </group>;
}
