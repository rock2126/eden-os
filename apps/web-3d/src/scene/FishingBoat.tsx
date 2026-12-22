import {beforeCut} from "./ShotPreparation";
import {Surface} from "./Surface";
import {memo,useEffect,useMemo,useRef,type RefObject} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {FISH_PIER as pier,TRAWLER,wardrobe,type ResidentModel} from "@eden/shared";
import {useEdenStore} from "../store";
import {MeshBuilder,TAU,type XYZ} from "./geometry";
import {trawlerWheel as wheel} from "./steering";
import {useAtmosphere} from "./Atmosphere";
import {fishingTrip as boat,applyHull,sailingTimes} from "./seamanship";
import {Resident} from "./Resident";
import {makePose} from "./pedestrians";
import {FishBox} from "./DockGear";
import {fishGeometry} from "./fish";
import {BoatWake} from "./BoatWake";

const {smoothstep,lerp}=THREE.MathUtils;
const cream="#e2e0cb",wood="#ad7444",blue="#327880",navy="#182b3c",rope="#dfc090",
      rust="#933823",red="#cd3b19",steel="#a2a9a5",rubber="#191e20",orange="#ff8c2d";
const top=TRAWLER.deck;
const pilotZ=.91;
const spindle:XYZ=[0,top+wheel.height,pilotZ+wheel.depth];
const drum:XYZ=[0,1.395,-3.144];
const deckhand:XYZ=[-.37,top,-1.877];
const full:XYZ=[1,1,0];
const hull:[number,number][]=[[-4,.964],[-3.8,1.109],[-2.5,1.2],[-1,1.25],[.48,1.28],
  [1.88,1.225],[2.51,1.082],[3.51,.612],[4.18,.044]];

function trawler(){
  const hulls=new MeshBuilder(),rig=new MeshBuilder(),glass=new MeshBuilder(),lamps=new MeshBuilder();
  const winch=new MeshBuilder(),helm=new MeshBuilder();
  hulls.hull(hull,-.819,-.066,[.53,.82,-.29],[.881,.934,-.09],rust)
    .hull(hull,-.066,.109,[.881,.934,-.09],[.915,.963,-.071],rubber)
    .hull(hull,.109,.644,[.915,.963,-.071],[.98,.991,-.021],blue)
    .hull(hull,.644,.72,[.98,.991,-.021],full,cream)
    .hull(hull,.72,top,full,full,navy,wood);
  for(const s of [-1,1]){
    for(let i=1;i<hull.length;i++){
      const [z,x]=hull[i],[pz,px]=hull[i-1];
      const a=top+.366+Math.max(0,pz-1)*.101,b=top+.366+Math.max(0,z-1)*.101;
      if(s===-1&&i===4)continue;
      rig.beam([s*x,top,z],[s*x,b,z],.021,steel)
        .beam([s*px,a,pz],[s*x,b,z],.024,steel)
        .beam([s*px,a-.174,pz],[s*x,b-.174,z],.014,steel);
      if(i>4)hulls.quad([s*px,top,pz],[s*x,top,z],[s*x,b-.157,z],[s*px,a-.157,pz],blue);
    }
    for(const z of [-3.435,-2.74,1.322,2.19]){
      const x=s*(1.194-.03*Math.max(0,-z-2));
      rig.beam([x,1.127,z],[x+s*.097,.612,z],.013,rope);
      hulls.ellipsoid([x+s*.094,.49,z],[.108,.236,.11],z>0?cream:orange);
      hulls.ellipsoid([x+s*.094,.712,z],[.064,.048,.064],navy);
    }
    // A-frame, pulley lines and net drum.
    rig.beam([s*.975,top,-2.315],[s*.773,3.59,-3.689],.079,blue);
    rig.beam([s*.934,top,-3.728],[s*.773,3.59,-3.689],.063,steel);
    rig.box([s*.844,top+.037,drum[2]],[.29,.074,.579],navy);
    for(const dz of [-.198,.198])rig.beam([s*.844,top,drum[2]+dz],[s*.844,drum[1],drum[2]],.061,blue,true);
    rig.beam([s*.805,drum[1],drum[2]],[s*.922,drum[1],drum[2]],.107,steel);
    winch.beam([s*.776,0,0],[s*.809,0,0],.315,blue);
    for(let i=0;i<6;i++){
      const a=TAU*i/6;
      winch.beam([s*.809,.074*Math.cos(a),.074*Math.sin(a)],[s*.809,.29*Math.cos(a),.29*Math.sin(a)],.015,steel);
    }
    rig.beam([s*.763,3.44,-3.68],[s*.813,3.44,-3.68],.112,navy);
    rig.beam([s*.688,1.598,-3.22],[s*.79,3.503,-3.692],.019,rope);
    rig.beam([s*.819,3.671,-3.69],[s*.612,3.045,1.546],.012,steel);
    // The wheelhouse is open at the stern. The skipper stands behind real glass.
    for(const z of [.317,1.706,2.334])rig.beam([s*.815,top,z],[s*.815,2.937,z],.042,cream,true);
    hulls.box([s*.822,1.239,1.323],[.075,.881,2.013],cream);
    rig.box([s*.831,1.284,1.316],[.036,.122,2.02],blue);
    glass.box([s*.815,2.243,1.326],[.021,1.109,1.996],"#48797a");
    hulls.box([s*.782,2.947,1.367],[.123,.137,2.337],blue);
    rig.box([s*.532,2.229,2.363],[.033,1.282,.039],cream);
    lamps.ellipsoid([s*.866,2.972,1.62],[.069,.084,.106],s>0?"#42ebaa":"#ff4923");
    rig.beam([s*.5,3.025,1.411],[0,4.55,1.323],.018,steel);
    rig.beam([s*.403,3.058,2.233],[s*.57,4.347,2.393],.009,steel);
    rig.box([s*.339,1.921,2.402],[.212,.021,.02],navy);
  }
  hulls.box([0,1.226,2.33],[1.651,.872,.106],cream);
  glass.box([0,2.249,2.343],[1.613,1.221,.031],"#58868b");
  rig.box([0,2.21,2.375],[.038,1.292,.05],cream);
  hulls.cushion([0,2.929,1.296],[1.928,.172,2.549],.052,cream,undefined,2);
  hulls.box([0,1.229,1.83],[1.59,.887,.548],navy);
  rig.box([0,1.772,1.722],[1.498,.124,.467],blue,[-.271,0,0]);
  // The skipper and the visible rim share the same deck-space pivot.
  const axle:XYZ=[0,spindle[1]-.342*Math.sin(wheel.tilt),spindle[2]+.342*Math.cos(wheel.tilt)];
  rig.beam(spindle,axle,.049,steel);
  rig.box([0,1.945,axle[2]],[.227,.389,.148],navy,[wheel.tilt,0,0]);
  const rim=(i:number):XYZ=>[wheel.radius*Math.cos(TAU*i/40),wheel.radius*Math.sin(TAU*i/40),0];
  for(let i=0;i<40;i++){
    helm.beam(rim(i),rim(i+1),wheel.tube,i===10?orange:rubber);
    if(i%8===0)helm.beam([0,0,0],rim(i),.013,steel);
  }
  helm.beam([0,0,-.031],[0,0,.034],.053,steel);
  helm.beam([0,0,-.036],[0,0,-.031],.041,blue);
  for(const x of [-.508,-.291,.3,.59])lamps.box([x,1.855,1.716],[.177,.03,.132],"#5da8a4",[-.286,0,0]);
  rig.beam([0,3,1.313],[0,5.381,1.313],.044,cream);
  rig.beam([-.869,4.151,1.313],[.869,4.151,1.313],.032,cream);
  rig.beam([0,3.118,1.845],[0,3.363,1.845],.226,cream);
  rig.beam([0,3.211,1.845],[0,3.237,1.845],.231,blue);
  lamps.ellipsoid([0,5.361,1.313],[.06,.115,.06],"#ffe7af");
  rig.beam([-.849,3.605,-3.693],[.849,3.605,-3.693],.062,blue);
  lamps.box([0,3.491,-3.696],[.628,.063,.095],"#fff2cd");
  for(let i=-11;i<=11;i++)winch.beam([(i-.5)*.067,0,0],[(i+.5)*.067,0,0],i%3?.246:.249,i%3?rope:wood);
  winch.beam([-.804,0,0],[.804,0,0],.19,navy);
  for(let i=0;i<7;i++)rig.box([0,top+.012,-2.713+i*.425],[2.23,.018,.017],"#6d4a35");
  rig.box([0,.851,3.225],[.627,.123,.791],cream);
  rig.box([0,.921,3.225],[.556,.043,.713],navy);
  return {hulls:hulls.build(),rig:rig.build(),glass:glass.build(),lamps:lamps.build(),
    helm:helm.build(),winch:winch.build()};
}

function Sailor({helm=false}:{helm?:boolean}){
  const look=useMemo(()=>wardrobe(helm?2461:8274,(helm?"harbor":"maker") as ResidentModel,blue,cream),[helm]);
  const gait=useMemo(()=>({current:makePose({x:0,z:0},0)}),[]);
  const speed=useRef(0);
  const root=useRef<THREE.Group>(null);
  useFrame(({clock})=>{
    const b=gait.current,t=clock.elapsedTime;
    b.clock=t;
    b.indoors=helm;
    if(helm){
      b.activity="helm";
      b.looking=.234*Math.sin(t*.78)-.43*boat.helm;
      b.steering=boat.helm;
    }else{
      b.activity=boat.weatherHold?"idle":boat.ops.watch;
      b.yaw=boat.ops.bearing;
      if(root.current)root.current.rotation.y=b.yaw;
      b.looking=.231*Math.sin(t*1.22);
    }
    b.mood=73;
  },-1);
  return <>
    <group ref={root} position={helm?[0,top,pilotZ]:deckhand}>
      <Resident appearance={look} speed={speed} walker={gait} activity="idle" uniform={helm?"pilot":"quay"}/>
    </group>
    {!helm&&<ControlLines sailor={root}/>}
  </>;
}

// Two running lines lead from the top blocks to the net drum. During a
// pull, the bight passes through the curled fingers of the live mesh.
function ControlLines({sailor}:{sailor:RefObject<THREE.Group>}){
  const cables=useRef<THREE.InstancedMesh>(null);
  const fit=useMemo(()=>{
    const unit=new THREE.Vector3(0,1,0),length=new THREE.Vector3(),point=new THREE.Vector3();
    const thumb=new THREE.Vector3(),rope=new THREE.Object3D();
    const local=new THREE.Matrix4();
    const strands=["Left","Right"].map((side,i)=>{
      const x=deckhand[0]+(i?1:-1)*.132;
      const upper=new THREE.Vector3(x,3.544,-3.677);
      const lower=new THREE.Vector3(x,drum[1]+.177,drum[2]+.157);
      return {side,upper,lower,rest:upper.clone().lerp(lower,.74),
        finger:undefined as THREE.Object3D|undefined,thumb:undefined as THREE.Object3D|undefined};
    });
    function segment(mesh:THREE.InstancedMesh,index:number,a:THREE.Vector3,b:THREE.Vector3){
      length.subVectors(b,a);
      rope.position.lerpVectors(a,b,.5);
      rope.scale.y=length.length();
      rope.quaternion.setFromUnitVectors(unit,length.normalize());
      rope.updateMatrix();
      mesh.setMatrixAt(index,rope.matrix);
    }
    let atRest=false;
    return (mesh:THREE.InstancedMesh,actor:THREE.Group,grip:number)=>{
      if(atRest&&!grip)return;
      atRest=!grip;
      if(grip>0){
        mesh.updateWorldMatrix(true,false);
        local.copy(mesh.matrixWorld).invert();
      }
      for(let i=0;i<strands.length;i++){
        const line=strands[i];
        line.finger??=actor.getObjectByName(line.side+"HandMiddle2");
        line.thumb??=actor.getObjectByName(line.side+"HandThumb3");
        point.copy(line.rest);
        if(grip>0&&line.finger&&line.thumb){
          line.finger.getWorldPosition(point);
          point.lerp(line.thumb.getWorldPosition(thumb),.5).applyMatrix4(local);
          point.lerp(line.rest,1-grip);
        }
        segment(mesh,2*i,line.upper,point);
        segment(mesh,2*i+1,point,line.lower);
      }
      mesh.instanceMatrix.needsUpdate=true;
    };
  },[]);
  useFrame(()=>{
    if(cables.current&&sailor.current)fit(cables.current,sailor.current,boat.weatherHold?0:boat.ops.handling);
  },-.28);
  return <instancedMesh ref={cables} args={[undefined,undefined,4]} frustumCulled={false}>
    <cylinderGeometry args={[.014,.014,1,6]}/><meshStandardMaterial color="#efb863"/>
  </instancedMesh>;
}

function Trawl(){
  const mesh=useRef<THREE.LineSegments>(null),bundle=useRef<THREE.InstancedMesh>(null);
  const fish=useMemo(()=>fishGeometry(0,true),[]);
  const silver=useMemo(()=>new THREE.Object3D(),[]);
  const fenders=useRef<THREE.Group>(null),lines=useRef<THREE.LineSegments>(null);
  const count=24,rows=29;
  const {net,bridle}=useMemo(()=>{
    const net=new THREE.BufferGeometry(),bridle=new THREE.BufferGeometry();
    const indices:number[]=[];
    for(let j=0;j<rows;j++)for(let i=0;i<count;i++){
      const id=j*count+i;
      indices.push(id,(j+1)*count+(i+1)%count,id,(j+1)*count+(i+count-1)%count);
    }
    net.setIndex(indices);
    net.setAttribute("position",new THREE.BufferAttribute(new Float32Array((rows+1)*count*3),3)
      .setUsage(THREE.DynamicDrawUsage));
    bridle.setAttribute("position",new THREE.BufferAttribute(new Float32Array(12),3));
    return {net,bridle};
  },[]);
  useFrame(({clock})=>{
    if(!mesh.current||!bundle.current||!lines.current||!fenders.current)return;
    const {down,haul,deploy}=boat.ops;
    const t=clock.elapsedTime;
    const sway=.129*Math.sin(t*1.87+boat.boat.roll*7.12);
    const bag=smoothstep(boat.elapsed,46,64)*(1-smoothstep(boat.elapsed,76,78));
    const show=deploy>.002;
    mesh.current.visible=lines.current.visible=fenders.current.visible=show;
    bundle.current.visible=bag>.01;
    if(!show)return;
    // A weighted cod-end trails the head rope. It fills, swings under
    // the winch, then comes inboard before the vessel turns home.
    const tail=lerp(-3.24,-4.726,deploy)-down*6.315;
    const start=-3.76-deploy*.581-down*2.76;
    const y=lerp(2.43,.067,down)-haul*.117;
    const position=net.attributes.position;
    const weight=1.175+.411*bag+down*1.437;
    const slope=Math.atan2(start-tail,weight),normalY=-Math.sin(slope),normalZ=Math.cos(slope);
    for(let j=0;j<=rows;j++){
      const u=j/rows;
      const trap=Math.sin(Math.PI*u);
      const width=lerp(.483,.817,bag)*(.198+.828*trap)+down*.863*(1-u);
      const z=lerp(start,tail,u);
      const drop=weight*u;
      for(let i=0;i<count;i++){
        const a=Math.PI*2*(i+(j%2)*.31)/count;
        position.setXYZ(j*count+i,sway+width*Math.sin(a),y-drop+width*normalY*Math.cos(a),
          z+width*normalZ*Math.cos(a));
      }
    }
    position.needsUpdate=true;
    const links=bridle.attributes.position;
    for(const [i,s] of [-1,1].entries()){
      links.setXYZ(2*i,s*.777,3.453,-3.707);
      links.setXYZ(2*i+1,sway+s*(.096+down*.86),y,start);
    }
    links.needsUpdate=true;
    fenders.current.position.set(sway,y,start);
    for(let i=0;i<fenders.current.children.length;i++)
      fenders.current.children[i].position.x=(i-3)*(.058+.289*down);
    if(bag>.01){
      // Scatter fish in cross sections perpendicular to the cod-end. The
      // centreline and the radial limits follow the same changing net shape.
      bundle.current.count=Math.min(32,Math.ceil(bag*32));
      for(let i=0;i<bundle.current.count;i++){
        const u=.369+.101*(i%5)+.029*Math.sin(i*7+t*3.18);
        const a=i*2.39996;
        const r=(.07+.284*((i*19)%31)/31)*Math.sin(Math.PI*u)*bag;
        silver.position.set(sway+r*Math.cos(a),y-weight*u+normalY*r*Math.sin(a),
          lerp(start,tail,u)+normalZ*r*Math.sin(a));
        silver.rotation.set(.582*Math.cos(i*3.62+t*1.217),1.421*i+.147*Math.sin(t*4.2+i),i*2.183);
        silver.scale.setScalar((.306+.087*Math.cos(a))*Math.min(1,bag*32-i));
        silver.updateMatrix();
        bundle.current.setMatrixAt(i,silver.matrix);
      }
      bundle.current.instanceMatrix.needsUpdate=true;
    }
  });
  return <>
    <lineSegments ref={mesh} geometry={net} frustumCulled={false}><lineBasicMaterial color="#796b49"/></lineSegments>
    <lineSegments ref={lines} geometry={bridle} frustumCulled={false}><lineBasicMaterial color={rope}/></lineSegments>
    <group ref={fenders}>{Array.from({length:7},(_,i)=><mesh key={i}>
      <sphereGeometry args={[.074,8,6]}/><meshStandardMaterial color={i%2?orange:cream}/>
    </mesh>)}</group>
    <instancedMesh ref={bundle} args={[fish,undefined,32]} frustumCulled={false} castShadow>
      <meshStandardMaterial vertexColors metalness={.274} roughness={.254}/>
    </instancedMesh>
  </>;
}

function BoatName(){
  const map=useMemo(()=>{
    const c=document.createElement("canvas");c.width=512;c.height=96;
    const g=c.getContext("2d")!;
    g.fillStyle="#165460";g.fillRect(0,0,512,96);
    g.fillStyle="#f4ead5";g.textAlign="center";g.font="bold 57px system-ui";
    g.fillText("星 湾 渔   0716",256,68);
    const texture=new THREE.CanvasTexture(c);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=4;
    return texture;
  },[]);
  useEffect(()=>()=>map.dispose(),[map]);
  return <>{[-1,1].map(side=><mesh key={side} position={[side*.872,1.356,1.32]} rotation-y={side*Math.PI/2}>
    <planeGeometry args={[1.75,.327]}/><meshStandardMaterial map={map}/>
  </mesh>)}</>;
}

function Gangway(){
  const deck=useRef<THREE.Group>(null);
  const path=useMemo(()=>{
    const g=new MeshBuilder();
    g.box([.5,-.039,0],[1,.078,.634],steel);
    for(let i=0;i<9;i++)g.box([.056+i*.11,.003,0],[.022,.005,.591],rubber);
    for(const s of [-1,1])g.box([.5,-.014,s*.326],[1,.092,.037],orange);
    return g.build();
  },[]);
  useFrame(()=>{
    if(!deck.current)return;
    const anchor=boat.landing,dx=anchor.x-(pier.x+.732);
    const roll=Math.atan2(anchor.y-pier.deck,Math.max(.532,dx));
    deck.current.rotation.z=lerp(1.369,roll,boat.ops.gangway);
    deck.current.scale.x=lerp(.915,THREE.MathUtils.clamp(Math.hypot(dx,anchor.y-pier.deck)+.053,.724,1.08),boat.ops.gangway);
  });
  return <group ref={deck} position={[pier.x+.732,pier.deck+.01,pier.z]}>
    <mesh geometry={path} castShadow receiveShadow><Surface kind="steel" roughness={.55} metalness={.48}/></mesh>
  </group>;
}

export const FishingBoat=memo(function FishingBoat(){
  const {hulls,rig,glass,lamps,helm,winch}=useMemo(trawler,[]);
  const wheelMesh=useRef<THREE.Mesh>(null),drumMesh=useRef<THREE.Mesh>(null);
  const {lights}=useAtmosphere();
  const node=useRef<THREE.Group>(null),catchRack=useRef<THREE.Group>(null);
  useEffect(()=>()=>boat.reset(),[]);
  useFrame(({clock},delta)=>{
    const s=useEdenStore.getState();
    const moving=s.gamePhase==="playing"&&s.simSpeed>0;
    boat.update(moving?Math.min(.083,delta):0,clock.elapsedTime,s.snapshot?.cityState.activeWeather??"clear");
    if(node.current)applyHull(node.current,boat.boat);
    if(wheelMesh.current)wheelMesh.current.rotation.z=boat.helm;
    if(drumMesh.current)drumMesh.current.rotation.x=boat.ops.down*TAU*5;
    if(catchRack.current){
      const t=boat.elapsed;
      const amount=smoothstep(t,74,sailingTimes.home)*(1-smoothstep(t,121,130));
      catchRack.current.visible=amount>.01;
      catchRack.current.scale.y=amount;
      catchRack.current.children[2].visible=t<117.37;
    }
  },-2);
  return <>
    <group ref={node} userData={beforeCut} name="星湾渔 0716">
      <mesh geometry={hulls} castShadow receiveShadow>
        <Surface kind="enamel" roughness={.472} metalness={.175} side={THREE.DoubleSide} contrast={.33}/>
      </mesh>
      <mesh geometry={rig} castShadow receiveShadow><Surface kind="steel" roughness={.465} metalness={.391}/></mesh>
      <mesh geometry={glass}><meshStandardMaterial vertexColors transparent opacity={.37} depthWrite={false} roughness={.092} metalness={.69}/></mesh>
      <mesh geometry={lamps}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(1.54+lights*3.2)}/></mesh>
      <BoatName/>
      <mesh ref={wheelMesh} position={spindle} rotation-x={wheel.tilt} geometry={helm} castShadow>
        <Surface kind="steel"/>
      </mesh>
      <mesh ref={drumMesh} position={drum} geometry={winch} castShadow><Surface kind="steel"/></mesh>
      {[-1,1].map(side=><mesh key={side} position={[side*.882,2.171,2.054]} rotation-y={Math.PI/2} castShadow>
        <torusGeometry args={[.233,.064,8,28]}/><meshStandardMaterial color={red}/>
      </mesh>)}
      <group ref={catchRack} position={[.721,top,-2.135]}>
        {[0,1,2].map(i=><group key={i} position={[0,.103+i*.174,0]}><FishBox/></group>)}
      </group>
      <Trawl/>
      <Sailor helm/><Sailor/>
    </group>
    <Gangway/>
    <BoatWake boat={boat.boat} width={2.48} bow={4.03}/>
  </>;
});
