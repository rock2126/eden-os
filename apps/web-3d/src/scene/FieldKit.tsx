import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import type {Group,Mesh,MeshStandardMaterial} from "three";
import {MeshBuilder,TAU,type XYZ} from "./geometry";
import {eyecup,type Equipment} from "./reporting";
import type {ArmPose} from "./residentArms";

const black="#202123",flat="#323335",bronze="#af8751",pewter="#a2a7a8",rubber="#14161a";
const warm="#bb5038",glass="#10181d";
function camera(){
  const b=new MeshBuilder();
  // The rear eyepiece defines the optical datum in reporting.ts.
  b.cushion([-.008,-.041,.001],[.143,.091,.042],.012,black);
  b.cushion([-.009,-.008,.001],[.142,.016,.043],.006,flat);
  b.cushion([-.009,-.082,0],[.136,.01,.039],.003,rubber);
  b.cushion([-.057,-.04,.017],[.042,.086,.05],.016,"#44342b");
  b.cushion([-.057,-.01,.019],[.043,.023,.046],.01,black);
  b.cushion([0,0,0],[.047,.039,.045],.01,flat);
  b.cushion([0,0,-.034],[.036,.026,.028],.007,rubber);
  b.cushion([0,0,-eyecup],[.024,.016,.001],.0004,glass);
  b.cushion([0,.018,0],[.019,.005,.022],.001,pewter);
  b.cushion([-.006,-.044,-.023],[.082,.059,.007],.002,flat);
  b.box([-.006,-.044,-.027],[.072,.05,.002],"#456055");
  b.box([-.006,-.029,-.028],[.072,.021,.001],"#7599af");
  for(const x of [-.014,.002])b.box([x,-.043,-.029],[.00053,.014,.00057],"#e8e8e8");
  for(const y of [-.05,-.036])b.box([-.006,y,-.029],[.017,.0006,.00057],"#e8e8e8");
  for(const x of [-.046,.041]){
    b.beam([x,-.004,0],[x,.008,0],.013,black);
    b.beam([x,.007,0],[x,.009,0],.012,flat);
    for(let i=0;i<20;i++){
      const a=i*TAU/20;
      b.box([x+.0115*Math.sin(a),.009,.0115*Math.cos(a)],[i%5?.0005:.001,.0006,.002],pewter,[0,a,0]);
    }
  }
  b.beam([-.055,.001,.027],[-.055,.008,.027],.009,pewter);
  b.beam([-.055,.007,.027],[-.055,.009,.027],.006,black);
  for(const s of [-1,1])b.beam([s*.067-.008,-.008,.002],[s*.078-.008,-.008,.002],.003,pewter);
  for(let j=0;j<4;j++)b.beam([-.057,-.023-j*.012,-.02],[-.057,-.023-j*.012,-.024],.003,flat);
  // Machined concentric rings, textured grip and multicoated front element.
  const circle=(a:number,r:number,z:number):XYZ=>[r*Math.cos(a),-.039+r*Math.sin(a),z];
  const lathe=(r1:number,z1:number,r2:number,z2:number,color:string)=>{
    for(let i=0;i<56;i++){
      const a=i*TAU/56,c=a+TAU/56;
      b.quad(circle(a,r1,z1),circle(c,r1,z1),circle(c,r2,z2),circle(a,r2,z2),color);
    }
  };
  let r=.037,z=.019;
  for(const [rr,zz,col] of [
    [.037,.026,pewter],[.038,.027,flat],[.038,.039,black],[.041,.043,flat],
    [.041,.048,black],[.041,.05,warm],[.041,.069,rubber],[.04,.07,black],
    [.04,.083,bronze],[.04,.084,flat],[.041,.085,black],[.041,.118,rubber],
    [.042,.119,flat],[.042,.126,black],[.039,.126,flat],[.038,.124,rubber],
    [.033,.124,black],[.031,.117,flat],[.028,.116,glass],[.024,.117,"#24485e"],
    [.018,.118,"#183740"],[.013,.1186,"#23312c"],[.007,.119,"#0f181e"],[0,.1193,"#0a0e13"]
  ] as const){
    lathe(r,z,rr,zz,col);
    r=rr;z=zz;
  }
  for(let i=0;i<80;i++){
    const a=TAU*i/80;
    for(const id of [0,1])b.box(circle(a,.041,id?.1015:.0585),[.0013,.0018,id?.032:.017],flat,[0,0,a]);
    if(i%2===0)b.box(circle(a,.0403,.078),[.0007,.0007,i%8?.0034:.006],pewter,[0,0,a]);
  }
  b.ellipsoid([.011,-.021,.117],[.008,.0021,.001],"#5f95af",[0,0,-.562]);
  return b.build();
}

function recorder(){
  const b=new MeshBuilder();
  b.cushion([0,-.007,0],[.063,.151,.041],.009,"#31393b");
  b.cushion([0,-.068,0],[.066,.035,.044],.007,black);
  b.cushion([0,-.022,.019],[.053,.071,.009],.004,flat);
  b.cushion([0,.025,-.02],[.055,.055,.006],.003,black);
  b.box([0,.025,-.024],[.047,.036,.003],"#8cabad");
  for(let j=0;j<6;j++)b.box([.005,.021+j*.0026,-.026],[.024-j%3*.003,.0007,.001],"#2c3b40");
  b.beam([0,-.025,-.02],[0,-.025,-.025],.014,black);
  b.beam([0,-.025,-.024],[0,-.025,-.026],.007,warm);
  for(const s of [-1,1]){
    for(let i=0;i<4;i++)b.ellipsoid([s*.021,-.005-.012*i,-.02],[.004,.003,.002],rubber);
    b.beam([s*.031,.033,0],[s*.036,.033,0],.011,black);
    b.beam([s*.034,.033,0],[s*.037,.033,0],.009,pewter);
    b.beam([s*.014,-.076,0],[s*.014,-.089,0],.013,rubber);
    // Matched X/Y pair with wire basket and two isolated mounts.
    const mic=(u:number):XYZ=>[s*(u-.009),.068+u,s*.009];
    b.beam(mic(-.003),mic(.018),.011,pewter);
    b.beam(mic(.016),mic(.041),.009,rubber);
    for(let k=0;k<15;k++){
      const start=.017+k*.00165;
      b.beam(mic(start),mic(start+.00061),.0098,k%5?pewter:bronze);
    }
    b.ellipsoid(mic(.041),[.0094,.0094,.0094],pewter);
    for(const t of [-1,1])
      b.beam([s*.029,.058,t*.017],[s*.044,.104,t*.017],.002,flat);
    b.beam([s*.044,.104,-.017],[s*.044,.104,.017],.002,flat);
  }
  return b.build();
}

export function FieldKit({kind,pose}:{kind:Equipment,pose:ArmPose}){
  const body=useMemo(()=>kind==="camera"?camera():recorder(),[kind]);
  const led=useRef<MeshStandardMaterial>(null),bars=useRef<Group>(null);
  useFrame(()=>{
    const frame=pose.equipment;
    if(!frame)return;
    if(led.current)led.current.emissiveIntensity=kind==="camera"?frame.release*3.1:.33+1.48*frame.release;
    if(bars.current)for(const [i,line] of bars.current.children.entries()){
      const m=.54+.257*Math.sin(i+pose.t*23)+.096*Math.cos(pose.t*31);
      (line as Mesh).scale.x=m;
      line.position.x=(1-m)*.021;
    }
  },-.27);
  return <>
    <mesh geometry={body} castShadow><meshStandardMaterial vertexColors roughness={.328} metalness={.41}/></mesh>
    <mesh position={kind==="camera"?[.047,-.017,.022]:[0,.052,.022]}>
      <sphereGeometry args={[.0028,9,7]}/>
      <meshStandardMaterial ref={led} color="#852e1a" emissive="#ff4115"/>
    </mesh>
    {kind==="recorder"&&<group ref={bars}>
      {[.014,.018].map(y=><mesh key={y} position={[0,y,-.026]}><boxGeometry args={[.042,.0023,.001]}/><meshBasicMaterial color="#0c5441"/></mesh>)}
    </group>}
  </>;
}
