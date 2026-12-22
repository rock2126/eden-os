import {readingPose,placeOnTray} from "./tablet";
import {attachment,shotTime} from "./reporting";
import {pinDepth} from "./station";
import {lowerLip} from "./drink";
import * as THREE from "three";
import {armRig,type ArmPose} from "./residentArms";
import {fitCuffs,makeLeg,type Movement} from "./footPlant";
import {Channel as C,makeSample,running,sampleCycle,strideLength} from "./locomotion";
export {strideAt} from "./locomotion";

export type Activity = "idle" | "portrait" | "talk" | "read" | "wave" | "tend" | "rest" | "carry" | "craft" |
  "computer" | "meal" | "drive" | "sleep" | "crate" | "haul" | "helm" | "signal";
const {clamp,lerp,smoothstep}=THREE.MathUtils;
export function activityFor(status:string,text:string):Activity {
  if(status==="hibernated" || /充电休整|休眠|睡觉/.test(text))return "rest";
  if(/种植|种菜|播种|浇水|采摘|丰收|耕种|收获/.test(text))return "tend";
  if(/消费微店|买菜|采购|取货|配送|逛市场/.test(text))return "carry";
  if(/手工|创作|绘画|料理|制作|制陶|维修|修理|冲泡|雕刻|缝制/.test(text))return "craft";
  if(/交谈|约会|聊天|谈判|会面|咨询|指导|授课|讲解|陪伴|接待/.test(text))return "talk";
  if(/阅读|调研|浏览|冲浪|反思|接单|写作|撰写|编码|设计|查看|处理订单/.test(text))return "read";
  if(status==="dating"||status==="intimate")return "talk";
  return status==="working"?"read":"idle";
}

export function softMinimum(a:number,b:number,smoothing:number){
  const h=Math.max(0,smoothing-Math.abs(a-b));
  return Math.min(a,b)-h*h/(4*smoothing);
}

export function createGait(mesh:THREE.SkinnedMesh,seed:number,speech={value:0},coastSway=0){
  fitCuffs(mesh);
  const bones=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]));
  const hips=bones.Hips,head=bones.Head;
  const scale=hips.parent!.scale;
  const left=makeLeg(mesh,bones,"Left",1,scale),right=makeLeg(mesh,bones,"Right",-1,scale);
  const length=.5*(left.length+right.length);
  const restY=.5*(left.restHeight+right.restHeight);
  let field:ReturnType<typeof attachment>|undefined;
  let tablet:ReturnType<typeof readingPose>|undefined;
  const lip=lowerLip();
  const articulation=new THREE.Vector2(),seat=new THREE.Vector2();
  const moveLeft=armRig(bones,"Left",1,lip,mesh),moveRight=armRig(bones,"Right",-1,lip,mesh);
  const ease=.15+((seed>>>6)%71)*.01;
  const arm=bones.LeftHand.position.length()+bones.LeftForeArm.position.length();
  const typingLean=.23+.119*(1-smoothstep(arm,.484,.573));
  const period=11+(seed%9);
  const pillowSide=(seed%2?1:-1)*(.214+.36*ease);
  const sample=makeSample(),other=makeSample();
  const chest=new THREE.Quaternion();
  let phase=(seed%997)/997,gaze=0,velocity=0,lastYaw=NaN,turnSpeed=0;
  const pose:ArmPose={
    t:0,walk:0,run:0,read:0,talk:0,address:0,wave:0,tend:0,craft:0,carry:0,
    sit:0,drive:0,steering:0,lab:false,typed:0,computer:0,meal:0,sip:0,sleep:0,embrace:0,lounge:0,lotion:0,crate:0,haul:0,helm:0,signal:0
  };
  function gait(time:number,dt:number,speed:number,activity:Activity,selected:boolean,
                partnerAngle?:number,root?:Movement){
    const t=pose.t=time+(seed%311)*.47;
    const portrait=activity==="portrait";
    const sit=pose.sit=clamp(root?.sitting??0,0,1);
    const drive=pose.drive=clamp(root?.driving??0,0,1);
    const sleep=pose.sleep=clamp(root?.lying??0,0,1);
    const embrace=pose.embrace=(root?.embrace??0)*sleep;
    const lounge=pose.lounge=(root?.lounge??0)*sit;
    pose.lotion=(root?.lotion??0)*lounge;
    const tray=pose.tray=root?.tray;
    pose.care=root?.care;pose.seatLevel=root?.seatHeight;
    const steering=pose.steering=root?.steering??0;
    const smooth=1-Math.exp(-dt*8);
    const yaw=root?.yaw??0;
    const angle=Number.isFinite(lastYaw)?yaw-lastYaw:0;
    lastYaw=yaw;
    const rotation=Math.atan2(Math.sin(angle),Math.cos(angle));
    const free=(1-sit)*(1-sleep);
    turnSpeed=lerp(turnSpeed,clamp(rotation/Math.max(dt,.001),-4,4)*free,smooth);
    const turning=smoothstep(Math.abs(turnSpeed),.34,2.6)*(1-smoothstep(speed,.18,.94));
    const turningStride=turning*.58;
    // Phase is integrated by travelled distance. During a braking step the
    // support foot stays anchored while the trailing foot comes to rest.
    velocity=lerp(velocity,speed*free,1-Math.exp(-dt*13));
    const run=pose.run=running(velocity);
    const stride=strideLength(velocity,length,run)*(1+((seed>>>9)%11-5)*.006);
    const walk=pose.walk=lerp(pose.walk,Math.max(smoothstep(speed,.02,.72),turningStride)*free,1-Math.exp(-dt*13));
    const travel=speed*free/stride;
    phase=(phase+dt*Math.max(travel,turning*.91,walk*(1-smoothstep(speed,.08,.36))*.61))%1;
    const opposite=(phase+.5)%1;
    sampleCycle(sample,phase,velocity,ease,run);
    sampleCycle(other,opposite,velocity,ease,run);
    const idle=(1-walk)*(1-sleep);
    const engaged=partnerAngle!=null;
    const checking=activity==="read"||((activity==="computer")&&sit<.25);
    const chatting=activity==="talk"||engaged&&["idle","meal","carry","read"].includes(activity);
    const voice=root?.speaking??smoothstep(Math.sin(t*1.19+Math.sin(t*.48)),-.36,.55);
    const gesturing=chatting?voice:0;
    const sipTime=t%(7.92+ease);
    pose.sip=tray?.sip??smoothstep(sipTime,1.4,2.61)*(1-smoothstep(sipTime,3.51,4.69));
    pose.talk=lerp(pose.talk,gesturing*idle*(1-pose.sip*pose.meal),smooth);
    pose.read=tray?(checking?tray.carry:0):lerp(pose.read,checking&&!engaged?idle:0,smooth);
    pose.lab=root?.seatId?.startsWith("desk")??false;
    pose.computer=lerp(pose.computer,activity==="computer"?sit:0,smooth);
    pose.meal=tray?(activity==="meal"?tray.reach:0):lerp(pose.meal,activity==="meal"?idle:0,smooth);
    pose.task=root?.task;
    pose.craft=lerp(pose.craft,activity==="craft"?idle:0,smooth);
    pose.carry=lerp(pose.carry,activity==="carry"?free:0,smooth);
    pose.tend=lerp(pose.tend,activity==="tend"?idle*(.796+.131*Math.sin(t*2.18)):0,smooth);
    const waving=activity==="wave" || (activity==="idle" && !engaged && selected && t%period<1.42 && !root?.driving && !sit);
    pose.wave=portrait?0:lerp(pose.wave,waving?idle*free:0,smooth);
    pose.crate=lerp(pose.crate,activity==="crate"?free:0,smooth);
    pose.haul=lerp(pose.haul,activity==="haul"?free:0,smooth);
    pose.helm=lerp(pose.helm,activity==="helm"?free:0,smooth);
    pose.signal=lerp(pose.signal,activity==="signal"?free:0,smooth);
    const {talk,read,craft,tend,computer,meal,sip,crate,haul}=pose;
    const sway=portrait?.1:1;
    const focus=chatting?clamp(partnerAngle??0,-.87,.87)*(1-.94*sip*meal):0;
    gaze=lerp(gaze,focus*idle+(root?.looking??0)+.102*turnSpeed,smooth*.74);
    pose.address=clamp(gaze,-1,1);
    const breath=.008*Math.sin(t*(1.36+ease*.56))*(1-sleep)+
      sleep*.0064*Math.sin(t*(1.106+ease*.34));
    const walkPower=walk*(1-.57*turning);
    const pelvisYaw=sample[C.PelvisYaw]*walkPower*(1+.51*coastSway);
    // A slow weight shift inclines the pelvis over the supporting foot.
    const settle=activity==="idle"?idle*free*sway*Math.sin(.69*t+seed%7):0;
    const pelvisRoll=.032*settle+sample[C.PelvisRoll]*walkPower*(.66+.68*coastSway);
    const x=.026*settle+sample[C.Sway]*walkPower*(1+.59*coastSway)+.014*Math.sin(t*1.24)*idle*sway*free;
    const transition=Math.sin(sit*Math.PI);
    hips.position.set(x,restY,sample[C.Surge]*walkPower*.43+.028*transition);
    // Lead a step into a turn with the pelvis. Foot IK still uses the
    // planted sole and the spine counter-rotates to preserve the gaze.
    const pivotYaw=.044*turnSpeed*turning*free;
    hips.rotation.set(-.078*sit-.834*lounge,pelvisYaw+pivotYaw+.73*embrace,pelvisRoll);
    const distance=stride*scale.y/scale.z;
    const a=left.contact({frame:sample,phase,run,walk,distance,turn:turning,sit,drive,root});
    const b=right.contact({frame:other,phase:opposite,run,walk,distance,turn:turning,sit,drive,root});
    const reach=softMinimum(a,b,.012);
    // The illustrated head is larger, so damp vertical bob on longer
    // strides before solving both legs against the planted soles.
    const rise=sample[C.Rise]*length/.823*(.812+.15*run);
    const dip=.026+.018*smoothstep(velocity,1,1.94)+.057*run;
    const standing=restY-length*.006+walkPower*(rise-length*dip)-.114*tend;
    // A rounded reach limit keeps knee velocity continuous instead of
    // snapping to full extension or dragging the head down at contact.
    seat.set((root?.seatHeight??.469)/scale.y,smoothstep(sit,.81,.987)*(1-drive));
    const sitting=seat.x+.137*length+(.028-.04*drive)+
      (root?.seatId?.startsWith("sand/")?.023+.007*lounge:0);
    hips.position.y=softMinimum(reach,lerp(standing,sitting,sit),.037);
    left.pose();right.pose();

    const pressing=pose.task==="roll"?pinDepth(t)-.421:0;
    const bending=pose.task==="pour"?.186:pose.task?.334+pressing*1.426:.138;
    const kit=root?.equipment;
    const watching=kit?shotTime(t)*read:0;
    const work=.086*read-.048*watching+typingLean*computer+bending*craft;
    const tired=activity==="rest"?.11:0;
    const bend=haul*(.21+.126*Math.cos(t*3.7))-.059*crate+.56*tend+.445*transition+.142*drive+.081*sit+work+tired;
    const lean=-.095*lounge+(root?.lean??0)+(.052+.15*run+sample[C.Lean])*walkPower+bend+breath+sleep*.188-.143*Math.abs(embrace);
    const chestYaw=sample[C.ChestYaw]*walkPower+.03*turnSpeed+
      watching*.079*Math.sin(.81*t)+(.019*sway*idle*free+.044*talk)*Math.sin(1.45*t)+.24*gaze-.042*steering+.12*haul*Math.sin(t*3.7);
    const roll=-.026*settle+sample[C.ChestRoll]*walkPower-.021*turnSpeed*walk;
    const twist=chestYaw-pelvisYaw-pivotYaw+.37*embrace;
    bones.Spine.rotation.set(lean*.52,twist*.52,(roll-pelvisRoll)*.75);
    bones.Spine1.rotation.set(lean*.32,twist*.23,(roll-pelvisRoll)*.2);
    bones.Spine2.rotation.set(lean*.16,twist*.25,(roll-pelvisRoll)*.05);
    chest.copy(hips.quaternion).multiply(bones.Spine.quaternion).multiply(bones.Spine1.quaternion).multiply(bones.Spine2.quaternion);
    if((read>.001||tray&&checking)&&!kit){
      tablet??=readingPose();
      tablet.update(t,hips.position.y*scale.y,arm/.534*scale.y,read);
      if(tray)placeOnTray(tablet,seat.x*scale.y,tray.carry);
      pose.tablet=tablet;
    }else pose.tablet=undefined;
    const turn=watching*.134*Math.sin(.81*t)+gaze-.78*chestYaw+sample[C.HeadYaw]*walkPower*.41+
      (pose.tablet?.turn??0)*read+(1-(kit?0:read)*.91)*sway*(.117*idle*free*Math.sin(.79*t)+.052*Math.sin(1.32*t)*(1-sleep))+
      sleep*pillowSide*(.95+.05*Math.sin(.123*t))*(1-Math.abs(embrace))+.26*embrace;
    const nod=root?.nod??0;
    const headPitch=.21*(pose.care?.reach??0)+.30*lounge+.223*Math.abs(pose.lotion)+.026*sway*Math.cos(t*1.38)*(1-.91*sleep)+sample[C.HeadPitch]*walkPower*.47+
      (pose.tablet?.nod??.44)*read-.47*watching+.179*computer+.102*meal-.26*meal*sip+.073*nod+.025*talk*Math.sin(t*3.7)+.62*tend+
      .36*tired+(pose.task?.578:.29)*craft+.081*transition+.054*walk-.72*lean+.102*sleep+.22*haul+.098*crate-.282*pose.signal;
    bones.Neck.rotation.set(headPitch*.39,turn*.36,-roll*.36);
    head.rotation.set(.61*headPitch,.64*turn,.024*sway*Math.sin(.94*t)*(1-sleep)-.41*roll+.061*talk+.102*sleep*pillowSide);
    if(kit)field??=attachment(mesh,head,hips);
    pose.equipment=kit&&field?field.update(kit,t):undefined;
    moveLeft(pose,sample,chest);
    moveRight(pose,other,chest);
    if(activity!=="computer")pose.typed=0;
    if(root)root.typed=pose.typed;
    // Leave real closures between syllables. Lip rounding leads the
    // vowel, while the jaw follows its amplitude. A drink interrupts both.
    // Vary the pace within a phrase, keep pauses between phrases and
    // shape an upcoming rounded vowel a little before the jaw opens.
    const beat=3.18*t+.111*Math.sin(5.1*t)+.177*Math.sin(2.31*t);
    const syllable=Math.floor(beat),phaseOfWord=beat-syllable;
    const shape=Math.sin(syllable*2.912+2.38*Math.sin(syllable*1.31));
    const timeToPeak=.476+.136*shape;
    const phaseIn=phaseOfWord/timeToPeak;
    const phaseOut=(phaseOfWord-timeToPeak)/(1-timeToPeak);
    const peak=smoothstep(phaseIn,0,1)*(1-smoothstep(phaseOut,0,1));
    const aperture=.664+.336*Math.cos(syllable*2.49+.13);
    const rest=.19*smoothstep(Math.sin(2.16*beat+.31),-.12,.73);
    const breathGap=1-smoothstep(Math.cos(.71*beat+.2),.836,.977);
    const jaw=breathGap*lerp(rest,aperture,peak);
    const round=smoothstep(Math.sin(2.36*(beat+.143)+.513*Math.sin(beat)),.02,.989);
    const atRim=smoothstep(sip*meal,.68,.993);
    const voiceWeight=(1-atRim)*talk;
    speech.value=voiceWeight*smoothstep(jaw,.055,.992);
    articulation.set(voiceWeight*breathGap*(.21+.62*peak)*round,atRim);
    return read;
  }
  return Object.assign(gait,{articulation,pose,seat,patches:[...left.patches,...right.patches]});
}
