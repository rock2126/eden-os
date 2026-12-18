import * as THREE from "three";

export type Activity = "idle" | "portrait" | "talk" | "read" | "wave" | "tend" | "rest" | "carry" | "craft";
const tau=Math.PI*2;
const {clamp,lerp,smoothstep}=THREE.MathUtils;
const forward=new THREE.Vector3(0,0,1);
const lateral=new THREE.Vector3(1,0,0);
const local=new THREE.Vector3(),normal=new THREE.Vector3(),bend=new THREE.Vector3(),hinge=new THREE.Vector3();
const upperRotation=new THREE.Quaternion(),lowerRotation=new THREE.Quaternion();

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

// One cycle is two steps. During stance, z moves backwards exactly as far as
// the pelvis moved forwards. Swing starts with toe-off and ends on the heel.
export function strideAt(phase:number,speed:number,legLength:number) {
  const run=smoothstep(speed,1.7,2.7);
  const distance=legLength*clamp(1.09+speed*.38,1.16,2.31);
  const stance=lerp(.58,.39,run);
  const swing=clamp((phase-stance)/(1-stance),0,1);
  const lift=Math.sin(swing*Math.PI);
  const roll=.45*smoothstep(phase,stance-.14,stance)*(1-smoothstep(swing,.14,.62))
    -.14*(1-smoothstep(phase,0,.074))-.14*smoothstep(swing,.68,1);
  const reach=Math.min(phase,stance);
  // Hermite interpolation keeps the velocity continuous at the two contacts.
  const z=distance*(stance/2-reach+swing*swing*(3-2*swing)*stance-swing*(1-swing)*(1-2*swing)*(1-stance));
  const y=legLength*(lift*lift*(.11+.18*run)+Math.max(roll*.16,-roll*.071));
  return {distance,z,y,roll};
}

function leg(bones:Record<string,THREE.Bone>,side:string,sign:number,hip:THREE.Bone) {
  const thigh=bones[side+"UpLeg"], shin=bones[side+"Leg"],foot=bones[side+"Foot"];
  const first=shin.position.length(),second=foot.position.length(),length=first+second;
  const a=shin.position.clone().normalize(),b=foot.position.clone().normalize();
  const ankleHeight=hip.position.y+thigh.position.y+shin.position.y+foot.position.y;
  const pivot=new THREE.Vector3(),ankle=new THREE.Vector3();
  let roll=0;
  return {
    length,
    contact(phase:number,speed:number,walk:number){
      const step=strideAt(phase,speed,length);
      roll=step.roll*walk;
      ankle.set(sign*(.112-.023*walk),ankleHeight+step.y*walk,step.z*walk+.006);
      pivot.copy(thigh.position).applyQuaternion(hip.quaternion);
      const x=ankle.x-pivot.x-hip.position.x,z=ankle.z-pivot.z;
      // Limit the hip's vertical excursion to the reach of the supporting leg.
      return ankle.y-pivot.y+Math.sqrt(Math.max(.001,(length-.001)**2-x*x-z*z));
    },
    pose(){
      pivot.add(hip.position);
      local.subVectors(ankle,pivot);
      const distance=clamp(local.length(),.05,length-.0001);
      local.normalize();
      const along=(first*first-second*second+distance*distance)/(2*distance);
      normal.copy(forward).addScaledVector(local,-forward.dot(local)).normalize();
      hinge.copy(local).multiplyScalar(along).addScaledVector(normal,Math.sqrt(Math.max(0,first*first-along*along)));
      upperRotation.setFromUnitVectors(a,bend.copy(hinge).normalize());
      lowerRotation.setFromUnitVectors(b,bend.copy(local).multiplyScalar(distance).sub(hinge).normalize());
      thigh.quaternion.copy(hip.quaternion).invert().multiply(upperRotation);
      shin.quaternion.copy(upperRotation).invert().multiply(lowerRotation);
      foot.rotation.set(roll,sign*.047,0);
      foot.quaternion.premultiply(upperRotation.copy(lowerRotation).invert());
    }
  };
}

function arm(bones:Record<string,THREE.Bone>,side:string,s:number){
  const arm=bones[side+"Arm"], elbow=bones[side+"ForeArm"],hand=bones[side+"Hand"];
  const upper=elbow.position.clone().normalize(),fore=hand.position.clone().normalize();
  const finger=(name:string,joint:number)=>bones[side+"Hand"+name+joint];
  const index=finger("Middle",1).position.clone().normalize();
  // The axis across the knuckles differs slightly with each fitted hand.
  // Rotate into the grip in the hand's local frame, including the little finger.
  const axis=finger("Pinky",1).position.clone().sub(finger("Index",1).position).multiplyScalar(s);
  axis.addScaledVector(index,-axis.dot(index)).normalize();
  const fingers=["Index","Middle","Ring","Pinky"].map((name,i)=>({
    base:finger(name,1),middle:finger(name,2),end:finger(name,3),amount:.79+i*.113
  }));
  const wrist=new THREE.Quaternion();
  const thumb=finger("Thumb",1);
  const across=new THREE.Vector3(),want=new THREE.Vector3(),palmNormal=new THREE.Vector3();
  const crossed=new THREE.Vector3();
  return (t:number,walk:number,swing:number,run:number,talk:number,read:number,greet:number,tend:number,craft:number,carry:number)=>{
    const beat=Math.sin(3.4*t+s)*talk;
    const working=craft*(s>0?.28:Math.sin(5.7*t));
    const loaded=s>0?carry:0;
    const flick=greet*Math.sin(t*7);
    const lift=read*(s>0?.85:1)+talk*(.34+.19*s)+greet*.74;
    const reach=-s*swing*(.45+.53*run)*(1-.83*loaded);
    const expressive=talk*(.57+.43*Math.sin(t*3.41+s*.97));
    const grip=clamp(.37+.14*walk+.42*run+.6*loaded+.27*read+.15*craft+.61*tend-.21*expressive-.39*greet,0,1);
    for(const {base,middle,end,amount} of fingers){
      base.quaternion.setFromAxisAngle(axis,.49*grip*amount-.095*greet);
      middle.quaternion.setFromAxisAngle(axis,1.23*grip*amount);
      end.quaternion.setFromAxisAngle(axis,.71*grip*amount);
    }
    thumb.rotation.z=-s*(.35*grip-.18*greet);
    local.set(s*(.19+.045*walk+.22*expressive+.48*greet+.12*loaded),-1,-.101+reach+.49*lift+(s>0?.27:.41)*tend+.37*craft-.22*run).normalize();
    // Compensate for the forward bend of the spine. A hanging arm stays
    // vertical under gravity while the hand working the bed reaches out.
    if(tend>.001)local.applyAxisAngle(lateral,-.59*tend);
    upperRotation.setFromUnitVectors(upper,local);
    arm.quaternion.copy(upperRotation);
    local.set(s*(.019-.41*lift+.31*flick-.47*craft-.21*run-.19*expressive),-1+1.54*read+2.09*greet+.66*talk+.73*expressive+run*(1.19+reach)+.93*craft+.18*working,
      .31+reach*(1-.92*run)+.18*beat+.71*talk+.55*read+(s>0?.15:1.48)*tend+.52*run+.23*greet+.82*craft-.23*loaded).normalize();
    if(tend>.001)local.applyAxisAngle(lateral,-.71*tend);
    lowerRotation.setFromUnitVectors(fore,local);
    elbow.quaternion.copy(upperRotation).invert().multiply(lowerRotation);
    // Roll the palm inwards at rest, out to wave, and up when explaining.
    local.set(-s*(.066+.34*craft+.28*run)+flick*.61,
      -1+1.87*read+2.5*greet+.58*talk+.75*expressive+run*(1.18+.88*reach)+.87*craft+.24*working,
      .22+reach*(1-.86*run)+.59*talk+.38*tend+.55*run+.39*craft-.19*loaded).normalize();
    if(tend>.001)local.applyAxisAngle(lateral,-.57*tend);
    hand.quaternion.setFromUnitVectors(index,local);
    across.copy(axis).applyQuaternion(hand.quaternion);
    palmNormal.set(-s*(1-.84*greet),-.2+.95*expressive-.27*craft,.18+1.22*greet-.63*read);
    want.crossVectors(local,palmNormal).normalize();
    const angle=Math.atan2(local.dot(crossed.crossVectors(across,want)),across.dot(want));
    hand.quaternion.premultiply(wrist.setFromAxisAngle(local,clamp(angle,-1.47,1.47)*.86))
      .premultiply(lowerRotation.invert());
  };
}

export function createGait(mesh:THREE.SkinnedMesh,seed:number,speech={value:0}){
  const bones=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]));
  const hips=bones.Hips,head=bones.Head;
  const restY=hips.position.y;
  const left=leg(bones,"Left",1,hips),right=leg(bones,"Right",-1,hips);
  const moveLeft=arm(bones,"Left",1),moveRight=arm(bones,"Right",-1);
  const period=11+(seed%9);
  let phase=(seed%997)/997,walk=0,read=0,talk=0,greet=0,tend=0,rest=0,craft=0,carry=0,gaze=0;
  return (time:number,dt:number,speed:number,activity:Activity,selected:boolean,partnerAngle?:number)=>{
    const t=time+(seed%311)*.47;
    const smooth=1-Math.exp(-dt*7.6);
    const run=smoothstep(speed,1.68,2.56);
    const stride=strideAt(0,speed,left.length).distance;
    phase=(phase+speed*dt/stride)%1;
    walk=lerp(walk,smoothstep(speed,.04,.75),smooth);
    rest=lerp(rest,activity==="rest"?1:0,smooth);
    const idle=(1-rest)*(1-walk);
    const gesture=t%period;
    // A reader occasionally lowers the tablet. Neighbours alternate between
    // speaking, listening and checking their screen on independent cycles.
    const engaged=partnerAngle!=null;
    const checking=activity==="read"&&gesture<period*(engaged?.43:.71);
    const chatting=activity==="talk"||(engaged&&!checking&&(activity==="read"||activity==="idle"||activity==="carry"));
    const speaking=smoothstep(Math.sin(t*1.19+Math.sin(t*.48)),-.36,.55);
    read=lerp(read,checking?idle:0,smooth);
    talk=lerp(talk,chatting?idle*(.12+.88*speaking):0,smooth);
    craft=lerp(craft,activity==="craft"?idle:0,smooth);
    carry=lerp(carry,activity==="carry"?1:0,smooth);
    gaze=lerp(gaze,chatting?idle*clamp(partnerAngle??0,-.84,.84):0,smooth*.53);
    tend=lerp(tend,activity==="tend"?idle*(.76+.18*Math.sin(t*2.18)):0,smooth);
    // Keep eyes aligned and hands clear of neighbouring faces in the family
    // comparison. Breathing and blinking continue at each person's own rate.
    const portrait=activity==="portrait";
    const sway=portrait ? .16 : 1;
    const waving=activity==="wave" || (activity==="idle" && !chatting && gesture<(selected ? 2.4 : 1.55));
    greet=portrait ? 0 : lerp(greet,waving ? idle : 0,smooth);
    const swing=Math.cos((phase-.046)*tau)*walk;
    const roll=Math.sin(phase*tau)*walk;
    const yaw=-swing*.116;
    hips.position.set(.033*roll+.019*Math.sin(t*1.24)*idle*sway,restY,0);
    hips.rotation.set(0,yaw,-roll*.045);
    const a=left.contact(phase,speed,walk),b=right.contact((phase+.5)%1,speed,walk);
    const bounce=.019*walk*(1+Math.cos(phase*tau*2));
    hips.position.y=Math.min(a,b,restY+.012-bounce-.13*tend);
    left.pose();right.pose();
    bones.Spine.rotation.set(.032*walk+.14*run+.58*tend+.12*rest+.11*craft,-yaw*1.32,.026*roll);
    bones.Spine1.rotation.x=.01*Math.sin(t*2.2)+.071*read+.04*craft;
    bones.Spine2.rotation.y=-yaw*.74+Math.sin(t*1.6)*(.026*sway+.047*talk);
    head.rotation.set(.024*sway*Math.cos(t*1.36)+.39*read+.055*talk*Math.sin(t*3.5)+.19*tend+.48*rest+.33*craft+(chatting?.056*Math.sin(t*4.9)*(1-speaking):0),
      gaze+sway*(.14*Math.sin(.8*t)*idle+.09*Math.sin(t*1.3))+.04*swing,.04*sway*Math.sin(.96*t));
    moveLeft(t,walk,swing,run,talk*(1-carry)*(.63+.37*Math.sin(t*1.4)),read,0,tend,craft,carry);
    moveRight(t,walk,swing,run,talk*(.72-.28*Math.sin(t*1.4)),read,greet,tend,craft,carry);
    speech.value=chatting?talk*(.46+.27*Math.sin(16.6*t)+.22*Math.cos(26.2*t)):0;
    return read;
  };
}
