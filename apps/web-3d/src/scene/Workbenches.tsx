import {memo,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {MeshBuilder,randomStream,TAU,type XYZ} from "./geometry";
import {Surface} from "./Surface";
import {spun} from "./deskProps";
import {getGroundHeight} from "./worldPhysics";
import {bench,tables,pinDepth,rollingHeight,clayRadius,polishZ,pourAngle,pourX,pourY,type Task} from "./station";
import type {WalkerPose} from "./pedestrians";

const gun="#303b3b",steel="#b5bdba",beech="#d6a05d",handle="#743d29",linen="#ffedc6";
function joinery(){
  const board=new MeshBuilder(),frame=new MeshBuilder(),items=new MeshBuilder();
  for(const p of tables){
    const {x,z}=p;
    const ground=getGroundHeight(x,z);
    const y=ground+bench;
    const cafe=p.venue==="cafe";
    const d=cafe?.349:.562;
    const front=z-.258,mid=front-.5*d;
    const stain=cafe?"#c99869":"#a07449";
    board.cushion([x,y-.023,mid],[.93,.046,d],.007,stain,undefined,2);
    board.box([x,y-.193,mid],[.883,.031,d-.026],stain);
    for(const a of [-1,1]){
      for(const side of [-1,1]){
        const bx=x+.414*a,bz=mid+side*(d*.5-.033);
        frame.box([bx,ground+bench*.5,bz],[.034,bench-.033,.034],gun);
        frame.beam([bx,ground,bz],[bx,ground+.041,bz],.027,steel);
      }
      frame.box([x,y-.079,mid+a*(d*.5-.037)],[.868,.063,.027],gun);
      board.cushion([x+.224*a,y-.126,mid],[.403,.089,d-.09],.006,"#a96b44",undefined,2);
      frame.box([x+.228*a,y-.126,front-.033],[.113,.018,.025],steel);
    }
    board.box([x,y-.635,mid],[.856,.035,d-.028],stain);
    for(let i=-3;i<4;i++){
      const tx=x+.111*i,h=.132+.069*(i&1);
      items.beam([tx,y-.616,mid],[tx,y-.616+h,mid],.049,i%3?"#ded1ad":"#bc664f");
      items.beam([tx,y-.618+h,mid],[tx,y-.596+h,mid],.055,handle);
    }
    board.box([x,y-.771,mid],[.837,.031,.036],gun);
    // Cloth, flour crock, wooden spoons and a few samples at the edges.
    const dx=x+.371,az=front-.221;
    items.cushion([x-.389,y+.016,mid],[.12,.032,.211],.014,cafe?"#47605b":"#354655",undefined,2);
    for(let i=0;i<3;i++)items.box([x-.356-i*.008,y+.032,mid],[.004,.001,.189],linen);
    items.beam([dx,y,az],[dx,y+.126,az],.067,cafe?linen:"#69756d");
    items.beam([dx,y+.12,az],[dx,y+.127,az],.058,gun);
    for(let j=-1;j<=1;j++){
      const tip:XYZ=[dx+.067*j,y+.242-.058*Math.abs(j),az-.012*j];
      board.beam([dx,y+.113,az],tip,.008,beech);
      board.ellipsoid(tip,[.017,.032,.009],beech,[.07,.81,-.64*j]);
    }
  }
  return {board:board.build(),frame:frame.build(),items:items.build()};
}
export const Workbenches=memo(function Workbenches(){
  const g=useMemo(joinery,[]);
  return <>
    <mesh geometry={g.board} castShadow receiveShadow><Surface kind="oak" bevel={.002} roughness={.526}/></mesh>
    <mesh geometry={g.frame} castShadow receiveShadow><Surface kind="steel" roughness={.318} metalness={.47}/></mesh>
    <mesh geometry={g.items} castShadow receiveShadow><Surface kind="enamel" roughness={.49}/></mesh>
  </>;
});

function bakery(b:MeshBuilder,m:MeshBuilder){
  const rand=randomStream(327);
  // Flour, a rolled sheet and a scattering of crumbs.
  b.ellipsoid([0,.004,.425],[.14,.007,.16],"#f7d9a0");
  for(let i=0;i<65;i++){
    const a=TAU*rand(),r=.77+.53*rand();
    b.ellipsoid([Math.cos(a)*r*.134,.0009,.428+.122*r*Math.sin(a)],
      [.002+rand()*.003,.0008,.001+rand()*.004],i%4?"#fff3dc":"#c8894a");
  }
  const knot=(x:number,h:number)=>[x,h,0] as XYZ;
  const color=(i:number)=>i===1?"#ffdfa0":"#cb8247";
  const ring=(x:number,r:number,a:number):XYZ=>[x,r*Math.sin(a),r*Math.cos(a)];
  const profile=[[0,.036],[.122,.036],[.128,.035],[.134,.024],[.14,.011],[.153,.011],[.157,.016],
    [.268,.016],[.277,.019],[.286,.017],[.29,.011],[.293,0]];
  for(const sign of [-1,1]){
    for(let j=1;j<profile.length;j++){
      const [x,r]=profile[j-1],[z,w]=profile[j];
      for(let i=0;i<26;i++){
        const a=sign*TAU*i/26,d=sign*TAU*(i+1)/26;
        m.quad(ring(sign*x,r,a),ring(sign*z,w,a),ring(sign*z,w,d),ring(sign*x,r,d),j<5?color(j):j===5?steel:handle);
      }
    }
    m.ellipsoid(knot(sign*.169,0),[.003,.0166,.0166],"#c99853");
  }
}

function pottery(b:MeshBuilder,m:MeshBuilder){
  const clay="#b76042",lip="#d88b62";
  const profile:[number,number,string][]=[[0,0,clay],[.054,0,clay]];
  for(let j=0;j<=40;j++){
    const h=j*.151/40;
    profile.push([clayRadius(h),h,j===40?lip:j%6?"#b96746":"#ab5735"]);
  }
  for(let j=40;j>=4;j--){
    const h=j*.151/40;
    profile.push([clayRadius(h)-.007,h,j===40?lip:"#91482c"]);
  }
  profile.push([0,.015,"#743825"]);
  spun(m,0,0,profile);
  spun(m,0,0,[[0,.001,""],[.14,.001,gun],[.14,.008,"#8f979b"],[.135,.009,steel],[0,.009,"#d2d2c2"]]);
  for(let j=0;j<8;j++)m.ellipsoid([Math.sin(j*3.1)*.106,.01,Math.cos(j*3.1)*.106],[.002,.001,.012],clay,[0,j*3.1,0]);
  spun(b,0,.401,[[0,0,""],[.151,0,gun],[.151,.005,gun],[0,.005,"#545f63"]]);
  b.ellipsoid([.233,-.006,.493],[.054,.043,.065],clay);
}
const outlet=new THREE.Vector3(.306,.054,.088);
function coffee(b:MeshBuilder,m:MeshBuilder){
  const copper="#cc864e",porcelain="#e8e5dc";
  // A porcelain pour-over cone sits on a dark blue mug.
  spun(b,.045,.403,[[0,0,""],[.035,0,porcelain],[.043,.009,gun],[.046,.091,"#22414c"],
    [.048,.093,porcelain],[.046,.097,porcelain],[.014,.097,porcelain],[.016,.118,porcelain],
    [.066,.19,porcelain],[.063,.193,porcelain],[.059,.191,porcelain],[.054,.171,linen],[0,.168,"#502517"]]);
  for(let i=0;i<10;i++){
    const h=(j:number):XYZ=>[.088+.033*Math.sin(j*Math.PI/10),.051+.028*Math.cos(j*Math.PI/10),.386];
    b.beam(h(i),h(i+1),.006,"#234653");
  }
  // Gooseneck and lid pivot about the handle.
  spun(m,.152,.039,[[0,-.052,copper],[.051,-.052,gun],[.067,-.038,copper],[.06,.037,copper],
    [.039,.049,copper],[.042,.051,handle],[0,.057,gun]]);
  m.ellipsoid([.152,.064,.039],[.019,.012,.018],gun);
  m.beam([.049,-.063,.012],[.049,.055,.012],.013,handle);
  for(const s of [1,-1])m.beam([.049,.052*s,.012],[.111,.038*s,.039],.008,gun);
  const curve=new THREE.CubicBezierCurve3(new THREE.Vector3(.193,-.019,.039),new THREE.Vector3(.277,-.058,.039),
    new THREE.Vector3(.236,.094,.071),outlet);
  const path=curve.getPoints(18);
  for(let j=0;j<18;j++)m.beam(path[j].toArray(),path[j+1].toArray(),.008-j*.00015,copper);
}
function workshop(b:MeshBuilder,m:MeshBuilder){
  b.cushion([0,.019,.437],[.339,.038,.192],.005,beech);
  b.cushion([.104,.043,.501],[.072,.011,.034],.004,"#994f34");
  for(let i=-4;i<5;i++)b.ellipsoid([-.214+i*.003,.002,.434+i*.021],[.009,.002,.004],beech);
  m.cushion([0,.043,0],[.085,.012,.133],.004,"#935131");
  m.cushion([0,.067,0],[.082,.038,.125],.009,"#825438");
  m.cushion([0,.091,0],[.046,.017,.072],.008,gun);
}
const shape={roll:bakery,throw:pottery,pour:coffee,polish:workshop};
export function CraftTools({body,task,pose}:{body:WalkerPose;task:Task;pose:{t:number;craft:number}}){
  const station=useRef<THREE.Group>(null);
  const active=useRef<THREE.Mesh>(null),stream=useRef<THREE.Mesh>(null);
  const kit=useMemo(()=>{
    const b=new MeshBuilder(),m=new MeshBuilder();
    shape[task](b,m);
    return {board:b.build(),tool:m.build(),point:new THREE.Vector3()};
  },[task]);
  useFrame(({camera})=>{
    const g=station.current,tool=active.current;
    if(!tool||!g)return;
    g.visible=body.task===task&&pose.craft>.01&&Math.hypot(camera.position.x-body.x,camera.position.z-body.z)<39;
    if(!g.visible)return;
    // A paused worker leaves the workpiece on the table.
    const {t}=pose;
    tool.rotation.set(0,0,0);
    if(task==="roll"){
      const z=pinDepth(t);
      tool.position.set(0,rollingHeight-bench,z);
      tool.rotation.x=(z-.421)/.036;
    }else if(task==="throw"){
      tool.position.set(0,0,.401);
      tool.rotation.y=t*4.12;
    }else if(task==="pour"){
      const roll=pourAngle(t);
      tool.position.set(pourX(t)-.087,pourY(t)-bench,.313);
      tool.rotation.z=-roll;
      if(stream.current){
        const fluid=stream.current;
        const tip=kit.point.copy(outlet).applyQuaternion(tool.quaternion).add(tool.position);
        const height=tip.y-.17;
        fluid.position.copy(tip);
        fluid.position.y-=height*.5;
        const width=.0024*THREE.MathUtils.smoothstep(-tool.rotation.z,.35,.576);
        fluid.scale.set(width,height,width);
        fluid.visible=width>.0001;
      }
    }else tool.position.set(-.058,0,polishZ(t));
  },-.27);
  return <group ref={station} position={[0,bench,0]} visible={false}>
    <mesh geometry={kit.board} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={.438}/>
    </mesh>
    <mesh geometry={kit.tool} ref={active} castShadow receiveShadow>
      {task==="throw"?<Surface kind="plaster" span={.17} roughness={.269} bevel={.0006}/>:
        task==="pour"?<Surface kind="steel" roughness={.259} metalness={.59} bevel={.0006}/>:
        <Surface kind="oak" roughness={.385} span={.14} bevel={.0007}/>}
    </mesh>
    {task==="pour"&&<mesh ref={stream}>
      <cylinderGeometry args={[.92,1,1,7]}/>
      <meshPhysicalMaterial color="#c6ebef" transparent opacity={.78} roughness={.09} depthWrite={false}/>
    </mesh>}
  </group>;
}
