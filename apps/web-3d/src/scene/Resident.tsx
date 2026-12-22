import {embraceShift} from "./sharedRest";
import {inDetailView} from "./detailCone";
import {physicalLoad,inRain} from "./skinResponse";
import {memo,Suspense,useEffect,useMemo,useRef,type MutableRefObject} from "react";
import {useFrame} from "@react-three/fiber";
import {useGLTF} from "@react-three/drei";
import * as THREE from "three";
import type {AgentProfile,ResidentAppearance} from "@eden/shared";
import {figure} from "./anime/actors";
import {figureType,illustration} from "./anime/casting";
import {useArt} from "./anime/Illustration";
import {ContactShade} from "./ContactShade";
import {livePedestrians,type WalkerPose} from "./pedestrians";
import {currentDress,type Duty} from "./duty";
import type {Activity} from "./residentMotion";
import type {Visitor} from "./coastMotion";
import type {Task} from "./station";
import type {Seatmate} from "./eyeContact";
import {FishBox,type Uniform} from "./DockGear";
import {FieldKit} from "./FieldKit";
import {fieldKit} from "./reporting";
import {Bedding} from "./Bedding";
import {CraftTools} from "./Workbenches";
import {positionCup} from "./drink";
import {GardenTool,Tablet,PorcelainCup} from "./WorkTools";
import {screenFor} from "./desktop";

export interface ResidentProps {
  person?:AgentProfile;
  appearance: ResidentAppearance;
  speed: MutableRefObject<number>;
  activity: Activity;
  selected?: boolean;
  walker?: MutableRefObject<WalkerPose>;
  citizen?: boolean;
  seatmate?: Seatmate;
  visitor?:Visitor;
  west?:0|1;
  uniform?:Uniform;
  duty?:Duty;
  task?:Task;
  watering?: boolean;
  headshot?:boolean;
  prepare?:MutableRefObject<boolean>&{holdPlates?:boolean};
  attention?: MutableRefObject<number|undefined>;
}

const position=new THREE.Vector3(),palm=new THREE.Vector3();

function Character({appearance,person,visitor,west,seatmate,uniform,citizen,task,duty="everyday",watering=false,speed,
  activity,selected=false,attention,headshot,walker,prepare}:ResidentProps){
  const art=useArt();
  const face=west==null?illustration(appearance,person,visitor,uniform):west?4:0;
  const type=west==null?figureType(face,appearance.seed,visitor,uniform):west?"shawn":"mei";
  const {scene}=useGLTF("/anime/"+type+".glb",false,true);
  const rig=useMemo(()=>figure(scene,art,appearance,face,type,visitor,uniform,false,west!=null),
    [scene,art,appearance,face,type,visitor,uniform,west]);
  useEffect(()=>{
    if(!walker)return;
    walker.current.headY=rig.headY;
    walker.current.eyeY=rig.headY;
  },[walker,rig]);
  const gardenTool=useRef<THREE.Group>(null);
  const kit=fieldKit(duty);
  const device=useRef<THREE.Group>(null);
  const bag=useRef<THREE.Group>(null);
  const crate=useRef<THREE.Group>(null);
  const cup=useRef<THREE.Group>(null);
  const posture=useRef<THREE.Group>(null);
  const previous=useRef(-1);
  useEffect(()=>()=>rig.dispose(),[rig]);
  useEffect(()=>()=>{seatmate?.()},[seatmate]);
  useFrame(({camera,clock},dt)=>{
    const body=walker?.current;
    if(body?.tennis?.playing)return;
    const time=clock.elapsedTime;
    rig.root.getWorldPosition(position);
    const d2=camera.position.distanceToSquared(position);
    const far=!selected&&!headshot&&!prepare?.current;
    const visible=!far||d2<21||inDetailView(camera,position);
    if(posture.current)posture.current.visible=!body?.dormant&&visible&&(!far||d2<21800);
    if(body?.dormant||!visible||far&&d2>=21800)return;
    const since=previous.current<0?.35:time-previous.current;
    if(far&&since<(d2>7000?.115:d2>1600?.069:d2>650?.031:0))return;
    previous.current=time;
    const actual=body?.activity??activity;
    const delta=Math.min(.36,Math.max(dt,since));
    const reclining=body?.lying??0;
    rig.response.update(delta,physicalLoad(actual,speed.current,body),inRain(!!art.u.rain.value,position,body));
    const reading=rig.gait(time,delta,speed.current/appearance.height,actual,selected,attention?.current,body);
    rig.coated.value=body?.coated??0;
    rig.animate(d2,time,delta,speed.current,currentDress(duty,actual,body));
    rig.shadow.update(d2,body,headshot||!walker);
    if(!headshot&&posture.current){
      // Revolve about the pelvis so the head descends onto the pillow
      // while the hips remain in contact with the mattress.
      const h=rig.hips.position.y*appearance.height;
      const angle=reclining*Math.PI/2;
      posture.current.rotation.x=-angle;
      posture.current.position.set(embraceShift*(body?.embrace??0),
        THREE.MathUtils.lerp(h,(body?.seatHeight??.5)+.142+.035*Math.abs(body?.embrace??0),reclining)-Math.cos(angle)*h,Math.sin(angle)*h-(body?.seatId?.startsWith("hotel/")?.065:0)*reclining);
    }
    if(reclining>.84&&posture.current?.parent&&d2<1640){
      rig.pillow(posture.current.parent.matrixWorld,body?.seatHeight??.5,!!body?.seatId?.startsWith("hotel/"),reclining,body?.embrace);
    }
    if(d2<500||selected){
      const view=rig.vision.update();
      if(body)body.eyeFrame=view;
      const partner=body?.partnerId?livePedestrians.get(body.partnerId):undefined;
      const book=rig.gait.pose.tablet;
      const page=book&&reading>.82&&!partner&&device.current?.parent;
      const neighbor=seatmate?.(view);
      const target=partner?.eyeFrame?.center??((body?.interest??0)>.44?neighbor:undefined);
      const fixation=rig.vision.lookAt(book&&page?page.localToWorld(position.copy(book.line)):target);
      const {meal,sip}=rig.gait.pose;
      rig.emotions.update(time,Math.min(.36,Math.max(dt,since)),actual,speed.current,body,
        attention?.current,fixation,meal*sip,rig.gait.pose.equipment?.lift);
      rig.speech.value=rig.emotions.jaw(rig.speech.value,rig.gait.articulation.x);
    }else{
      seatmate?.();
      if(body)body.eyeFrame=undefined;
      rig.emotions.blink.value=reclining;
    }
    const box=crate.current;
    if(box?.parent){
      const load=rig.gait.pose.crate;
      box.visible=load>.12&&d2<3200;
      if(box.visible){
        rig.left.getWorldPosition(position);
        rig.right.getWorldPosition(palm);
        box.parent.worldToLocal(box.position.lerpVectors(position,palm,.5));
        box.position.y-=.059;
        box.scale.x=THREE.MathUtils.clamp(position.distanceTo(palm)/.535,.87,1.11);
      }
    }
    const mug=cup.current;
    if(mug?.parent){
      const {meal,sip}=rig.gait.pose;
      mug.visible=actual==="meal"&&(body?.tray?body.tray.carry>0:meal>.18)&&d2<756;
      if(mug.visible)positionCup(mug,rig.knuckle,sip);
    }
    const tablet=device.current;
    if(tablet?.parent){
      const frame=kit?rig.gait.pose.equipment:rig.gait.pose.tablet;
      tablet.visible=d2<784&&actual==="read"&&(body?.tray?body.tray.carry>0:reading>(kit?.78:.64))&&!!frame;
      if(tablet.visible&&frame){
        tablet.position.copy(frame.center);
        tablet.quaternion.copy(frame.rotation);
      }
    }
    const tool=gardenTool.current;
    if(tool?.parent){
      tool.visible=d2<1024&&actual==="tend";
      if(tool.visible){
        rig.right.getWorldPosition(position);
        tool.parent.worldToLocal(tool.position.copy(position));
        const t=time+appearance.seed%311*.47;
        const work=1-THREE.MathUtils.smoothstep(speed.current,.06,.76);
        tool.rotation.x=work*(watering?.334+.31*Math.sin(t*2.18):.4*Math.sin(t*4.36));
      }
    }
    const shopping=bag.current;
    if(shopping?.parent){
      shopping.visible=d2<1050&&actual==="carry";
      rig.left.getWorldPosition(position);
      shopping.parent.worldToLocal(shopping.position.copy(position));
      shopping.rotation.x=-.035*Math.sin(time*1.78)-.16*speed.current*Math.sin(time*5.9);
    }
  },-.31);
  return <>
    <group ref={posture} position={headshot?[0,-rig.headY,0]:[0,0,0]}>
      <primitive object={rig.root} dispose={null}/>
    </group>
    {walker&&!headshot&&<ContactShade body={walker.current} pads={rig.gait.patches}/>}
    {uniform&&<group ref={crate} visible={false}><FishBox/></group>}
    {citizen&&walker&&<Bedding body={walker.current} seed={appearance.seed} height={appearance.height}/>}
    {walker&&task&&<CraftTools task={task} body={walker.current} pose={rig.gait.pose}/>}
    {(activity==="meal"||west!=null)&&<group ref={cup} visible={false}><PorcelainCup/></group>}
    {activity==="carry"&&<group ref={bag}>
      <mesh position={[0,-.047,0]} rotation={[0,Math.PI/2,0]}><torusGeometry args={[.078,.006,5,18]}/><meshStandardMaterial color="#785439"/></mesh>
      <mesh position={[0,-.274,0]} castShadow><boxGeometry args={[.166,.347,.309]}/><meshStandardMaterial color="#ceab7a" roughness={.88}/></mesh>
      <mesh position={[.084,-.223,0]} rotation={[0,Math.PI/2,0]}><ringGeometry args={[.047,.057,24]}/><meshStandardMaterial color={appearance.accent}/></mesh>
      <mesh position={[0,-.108,0]}><boxGeometry args={[.144,.004,.286]}/><meshStandardMaterial color="#664934"/></mesh>
    </group>}
    {activity==="tend"&&<group ref={gardenTool} visible={false}><GardenTool water={watering}/></group>}
    {(activity==="read"||uniform==="deck"||west!=null)&&<group ref={device} visible={false}>{kit?<FieldKit pose={rig.gait.pose} kind={kit}/>:<Tablet pose={rig.gait.pose} app={visitor?"notes":uniform?"cargo":screenFor(duty)}/>}</group>}
  </>;
}

export const Resident=memo(function Resident(props:ResidentProps) {
  return <Suspense fallback={null}>
    <Character {...props}/>
  </Suspense>;
});
