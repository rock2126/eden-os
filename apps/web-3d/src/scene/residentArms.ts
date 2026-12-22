import {cupTray,palmDepth,type ChairBreak} from "./suncare";
import {tabletGrip,type TabletPose} from "./tablet";
import {steeringGrip,trawlerWheel} from "./steering";
import {contactPoint,type EquipmentPose} from "./reporting";
import {clayGrip,handleGrip,lapOffset} from "./grasp";
import {bench,clayRadius,clayY,pinDepth,polishZ,pourAngle,pourX,pourY,rollingHeight,type Task} from "./station";
import {homeKeys,labKeys,padLookup,typingPitch,typingYaw} from "./keyboard";
import {drinkingHand,sipAngle} from "./drink";
import * as THREE from "three";
import {Channel} from "./locomotion";
import type {Bones} from "./footPlant";

const {clamp,lerp,smoothstep}=THREE.MathUtils;
const aim=new THREE.Vector3(),pole=new THREE.Vector3(),across=new THREE.Vector3();
const target=new THREE.Vector3(),delta=new THREE.Vector3(),palm=new THREE.Vector3();
const upperQ=new THREE.Quaternion(),foreQ=new THREE.Quaternion(),wristQ=new THREE.Quaternion();
const axisX=new THREE.Vector3(1,0,0);

// Transform a landmark into the unscaled body, excluding the scene parent.
export function bodyPoint(bone:THREE.Bone,p:THREE.Vector3) {
  p.copy(bone.position);
  let b=bone.parent;
  while(b instanceof THREE.Bone){
    p.applyQuaternion(b.quaternion).add(b.position);
    b=b.parent;
  }
  return p;
}

export interface ArmPose {
  t:number;
  walk:number;
  run:number;
  read:number;
  talk:number;
  address:number;
  wave:number;
  tend:number;
  craft:number;
  equipment?:EquipmentPose;
  tablet?:TabletPose;
  task?:Task;
  carry:number;
  sit:number;
  drive:number;
  steering:number;
  computer:number;
  typed:number;
  lab:boolean;
  meal:number;
  sip:number;
  sleep:number;
  embrace:number;
  lounge:number;
  tray?:ChairBreak;
  lotion:number;
  care?:import("./suncare").SunCare;
  seatLevel?:number;
  crate:number;
  haul:number;
  helm:number;
  signal:number;
}

export function armRig(bones:Bones,side:string,s:number,lip:THREE.Vector3,mesh:THREE.SkinnedMesh){
  const arm=bones[side+"Arm"],elbow=bones[side+"ForeArm"],hand=bones[side+"Hand"];
  const clavicle=bones[side+"Shoulder"];
  const upper=elbow.position.clone().normalize(),fore=hand.position.clone().normalize();
  const lengthA=elbow.position.length(),lengthB=hand.position.length();
  const finger=(name:string,joint:number)=>bones[side+"Hand"+name+joint];
  const middle=finger("Middle",1);
  const index=middle.position.clone().normalize();
  const axis=finger("Pinky",1).position.clone().sub(finger("Index",1).position).multiplyScalar(s);
  axis.addScaledVector(index,-axis.dot(index)).normalize();
  const down=[false,false,false,false];
  const fingers=["Index","Middle","Ring","Pinky"].map((name,i)=>({
    base:finger(name,1),middle:finger(name,2),end:finger(name,3),amount:.79+i*.112
  }));
  const thumb=finger("Thumb",1),thumb2=finger("Thumb",2);
  const firstAxis=thumb2.position.clone().normalize(),secondAxis=finger("Thumb",3).position.clone().normalize();
  const localGrip=new THREE.Quaternion(),orientThumb=new THREE.Quaternion();
  const shoulder=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),pointer=new THREE.Vector3();
  const wristTarget=new THREE.Vector3(),chestInverse=new THREE.Quaternion();
  const proportion=(lengthA+lengthB)/.534;
  const hip=bones.Hips;
  const thigh=bones[side+"UpLeg"],shin=bones[side+"Leg"];
  const fullCount=mesh.geometry.attributes.position.count;
  let seatFit:{height:number;geo:THREE.BufferGeometry;offset:number}|undefined;
  const knee=new THREE.Vector3(),start=new THREE.Vector3();
  let pin:ReturnType<typeof handleGrip>|undefined;
  let clay:ReturnType<typeof clayGrip>|undefined;
  let rim:ReturnType<typeof steeringGrip>|undefined;
  let device:ReturnType<typeof tabletGrip>|undefined;
  const rise=.061*proportion;
  let pad:ReturnType<typeof padLookup>|undefined;

  function pointArm(v:THREE.Vector3,front:number,out:number){
    const c=Math.cos(out);
    v.set(s*Math.sin(out),-Math.cos(front)*c,Math.sin(front)*c);
  }

  // Aim the metacarpal at an actual prop or tabletop. The elbow stays below
  // the shoulder and opens to the outside as the hand approaches the face.
  function reach(amount:number,x:number,y:number,z:number,px:number,py:number,pz:number,raising=0,overShoulder=0,pourLift=0){
    if(amount<.001)return;
    aim.set(s*px,py,pz).normalize();
    wristTarget.set(x,y,z).addScaledVector(aim,-middle.position.length());
    delta.subVectors(wristTarget,shoulder);
    const d=clamp(delta.length(),Math.abs(lengthA-lengthB)+.01,lengthA+lengthB-.003);
    delta.normalize();
    pole.set(s*(.62+.26*raising),-1,-.86+.95*raising);
    if(overShoulder)pole.lerp(target.set(s*.63,-.38,1),overShoulder);
    if(pourLift)pole.lerp(target.set(s*1.54,1.48,-.54),pourLift);
    pole.addScaledVector(delta,-pole.dot(delta)).normalize();
    const along=(d*d+lengthA*lengthA-lengthB*lengthB)/(2*d);
    pole.multiplyScalar(Math.sqrt(Math.max(0,lengthA*lengthA-along*along))).addScaledVector(delta,along);
    delta.multiplyScalar(d).sub(pole);
    a.lerp(pole.normalize(),amount).normalize();
    b.lerp(delta.normalize(),amount).normalize();
    pointer.lerp(aim,amount).normalize();
  }

  return (pose:ArmPose,frame:Float32Array,chest:THREE.Quaternion)=>{
    const {t,walk,run,talk,tend,craft,carry,sit,drive,steering,computer,meal,sip,sleep,crate,haul,helm,signal}=pose;
    // Close the grip at lap height, then lift the rigid device.
    const read=pose.tablet&&pose.tray?(s>0?pose.tray.reach:pose.tray.assist):
      pose.tablet?smoothstep(pose.read,.05,.63):pose.read;
    const loaded=s>0?carry:0,can=s<0?tend:0;
    const wave=s<0?pose.wave:0;
    const beat=.5+.5*Math.sin(t*3.4+s+.42*Math.sin(t*1.1));
    const gesture=talk*(s>0?1-carry:1)*(.34+.66*beat)*(.73+.27*s*Math.cos(t*1.81));
    const movement=walk*(1-.84*loaded-.8*can);
    const loose=(1-walk)*(1-sit)*(1-sleep)*(1-loaded)*(1-can)*(1-read)*(1-wave)*(1-talk)*(1-craft)*(1-haul)*(1-crate)*(1-helm)*(1-signal);
    const drift=loose*(.031*Math.sin(1.51*t+s)+s*.026);
    const lift=lerp(-.093+drift,frame[Channel.Upper]*lerp(.78,.85,run),movement);
    // Re-map the faster running capture to a relaxed city jog, with the
    // elbow kept flexed during recovery and a soft lag at the wrist.
    const lower=lerp(.213+.71*drift,Math.max(lift+.13,frame[Channel.Fore]*lerp(.78,.735,run)),movement);
    const abduction=clamp(frame[Channel.UpperOut],.06,.29);
    // Leave room for the hip and swinging thigh when a free hand passes
    // the hem. A loaded arm must retain its prop-specific reach.
    const clearance=(1-loaded)*(1-can)*(1-gesture)*(1-wave);
    const out=.196+.62*walk*(abduction-.15);
    pointArm(a,lift+.26*gesture-.22*loaded,out+clearance*Math.max(0,.258-out+.009*loose*Math.sin(t*1.51+s))+.14*loaded+.21*gesture);
    pointArm(b,lower+.94*gesture-.035*loaded,.024+movement*clamp(frame[Channel.ForeOut],-.25,.16)*.51-.34*gesture+.057*clearance);
    pointArm(pointer,lower-.12+.84*gesture-.13*loaded,-.064-.27*gesture-.1*run);
    // Slide the shoulder girdle with a free arm. Resolve the elbow in
    // this rotated frame so prop targets and wrist orientation stay put.
    const swing=movement*(1-sit)*(1-drive)*(1-read)*(1-crate)*(1-haul)*(1-helm);
    const relax=loose*(1-meal)*(1-computer);
    clavicle.rotation.set(0,-s*(.237*lift*swing+.037*relax),
      s*(.043*swing*Math.sin(lift*3.)+relax*(-.054+.023*Math.sin(t*1.59+s))));
    bodyPoint(arm,shoulder);
    const y=hip.position.y;
    const u=proportion;

    // A seated speaker frees one hand on a phrase and turns it palm
    // up. Its partner stays supported on the leg. Ease to a closed
    // posture between phrases and before reaching for any prop.
    const rest=sit*(1-drive);
    const sideBias=smoothstep(s*(pose.address+.615*Math.sin(t*.821)),-.4,.451);
    const accent=.5+.5*Math.sin(t*3.92+s+.66*Math.sin(4.74*t));
    const liftHand=rest*(1-read)*(1-meal)*(1-computer)*(1-sleep)*
      smoothstep(talk,.025,.937)*(.163+.837*sideBias)*(.69+.31*accent);
    if(rest>.001){
      bodyPoint(thigh,start);bodyPoint(shin,knee);
      const angle=(knee.y-start.y)/Math.max(.15,knee.z-start.z);
      const p=target.copy(start).lerp(knee,.745);
      const x=s*(.191+.073*beat)*u+.049*pose.address;
      const z=(.338+.081*accent)*u;
      const h=y+(.253+.076*beat)*u;
      reach(rest,lerp(p.x,x,liftHand),lerp(p.y+.148*u+(seatFit?.offset??0),h,liftHand),
        lerp(p.z,z,liftHand),-.031+liftHand*(.138+.42*pose.address*s),
        lerp(angle,.393+.231*accent,liftHand),1);
    }
    const rub=Math.max(0,pose.lotion*s),care=pose.care;
    if(pose.lounge){
      // Rest one forearm alongside the thigh. The other hand follows
      // the opposite deltoid, with a small circular spreading motion.
      const size=hip.parent!.scale,seat=pose.seatLevel??.431;
      reach(pose.lounge,s*.344/size.x,(seat+.27)/size.y,.031/size.z,-.12,-.087,1,.54);
      if(care){
        if(s<0){
          const {angle,x,y:height,z}=care;
          // Put the fingers round the dispenser, with the wrist clear of
          // the cap as the bottle tilts and the left palm turns upward.
          const c=Math.cos(angle),h=Math.sin(angle),open=1-care.grip;
          // Approach from outside the caddy, then oppose the thumb as
          // the fingers close. Rotate the palm around the bottle axis.
          reach(care.reach,(x-.0503*c-.033*open)/size.x,(seat+height-.0503*h)/size.y,
            (z+.0045-.04*open-.33*(1-care.reach))/size.z,
            .243*c+.15*h,-.243*h+.15*c,1,.744,0,care.lift);
        }else{
          reach(care.ready,.025/size.x,(seat+.333)/size.y,palmDepth/size.z,-.804,.06,.334,.412);
        }
      }
      if(rub){
        const opposite=bodyPoint(bones[s>0?"RightArm":"LeftArm"],target);
        const phase=3.67*t;
        const sweep=.5+.5*Math.sin(phase);
        // Move the knuckles in an arc above the torso. Blending the
        // two solved arm directions makes the fingers pass through it.
        const lift=Math.sin(Math.PI*rub);
        const along=lerp(.012,.079,sweep);
        reach(1,lerp(s*.344/size.x,opposite.x-s*along*u,rub),
          lerp((seat+.27)/size.y,opposite.y+(.065-.063*sweep)*u,rub)+.165*lift,
          lerp(.031/size.z,opposite.z+(.08+.042*sweep+.008*Math.cos(phase))*u,rub)+.082*lift,
          lerp(-.12,-.947,rub),lerp(-.087,-.315,rub),lerp(1,-.162,rub),.54,rub);
      }
    }
    reach(sleep,s*.21*u,y-.023*u,.074*u,-.14,-1,.04);
    if(pose.embrace){
      const dir=Math.sign(pose.embrace),outer=s!==dir;
      // Stagger the two upper arms over the quilt. Fold the lower
      // forearms towards the pillow rather than through the mattress.
      const lift=dir>0?.425:.203;
      reach(Math.abs(pose.embrace),dir*(outer?.412:.126)/hip.parent!.scale.x,
        y+(outer?lift:.493)*u,outer?(dir>0?.235:.184):-.091,dir*s,outer?-.32:.91,outer?-.49:.2,outer?2.13:0);
    }
    const field=pose.equipment;
    const camera=field?.kind==="camera";
    const monitor=!camera&&field&&s>0?field.lift:0;
    if(field){
      const point=contactPoint(field,s,target).divide(hip.parent!.scale);
      if(camera){
        if(s<0)aim.set(.28,.519,1);
        else aim.set(-1,-.224,.174);
      }else if(s<0)aim.set(.099,.25,1);
      else{
        // Keep the elbow outside the head as the forearm folds up.
        aim.set(-.17,-.12,1).lerp(delta.set(-.036,.963,-.329).applyQuaternion(field.aim),monitor);
      }
      if(camera||s<0)aim.applyQuaternion(field.rotation);
      reach(read,point.x,point.y,point.z,aim.x*s,aim.y,aim.z,camera?field.lift:monitor*.95);
    }else if(pose.tablet){
      device??=tabletGrip(s,middle.position.length());
      device.update(pose.tablet,hip.parent!.scale);
      const {point,pointer:direction}=device;
      reach(read,point.x,point.y,point.z,s*direction.x,direction.y,direction.z);
    }
    if(computer>.001){
      const k=hip.parent!.scale;
      const keys=pose.lab?labKeys:homeKeys;
      const rhythm=t*2.13+s+.84*Math.sin(.85*t);
      reach(computer,s*(.074+.013*Math.sin(rhythm))/k.x,keys.height/k.y+rise,
        (keys.depth-.054*proportion+.009*Math.cos(rhythm))/k.z,-typingYaw,typingPitch,1);
      pad??=padLookup(mesh,axis,index,fingers);
    }
    const k=hip.parent!.scale;
    const task=pose.task;
    if(task==="roll"){
      reach(craft,s*.212/k.x,(rollingHeight+(pin?.height??.041))/k.y,(pinDepth(t)+(pin?.depth??.026))/k.z,-.126,-.201,1);
    }else if(task==="throw"){
      const h=clayY(t+s*.21);
      reach(craft,s*(clay?clay(h):clayRadius(h)+.024)/k.x,(bench+h+.051)/k.y,.374/k.z,.024,.061,1);
    }else if(task==="polish"){
      const depth=s<0?polishZ(t):.403;
      reach(craft,(s<0?-.058:.143)/k.x,(bench+(s<0?.154:.109))/k.y,depth/k.z,-.23,-.241,1);
    }else if(task==="pour"){
      if(s<0)reach(craft,(pourX(t)-.087)/k.x,pourY(t)/k.y,.328/k.z,.15,-.196,1);
      else reach(craft,.142/k.x,(bench+.084)/k.y,.366/k.z,-.031,-.124,1);
    }else reach(craft,s*(.125+.026*Math.sin(t*4+s)),y+u*(.183+.035*Math.sin(t*6+s*2)),.363*u,-.28,-.3,.97);
    reach(wave,-.324*u,y+u*(.542+.066*Math.sin(3*t)),.325*u,Math.sin(t*6.1)*.67,.93,.14);
    if(tend>0){
      if(s<0)reach(tend,-.252*u,y-.17*u,.505*u,-.32,-.73,.8);
      else reach(tend,.133*u,y-.047*u,.283*u,-.39,-.88,.48);
    }
    if(s<0&&meal>.001){
      const drink=drinkingHand(bones.Head,lip,hip.parent!.scale,target);
      // The cup rises on an arc in front of the chin, then settles back
      // against the lower lip. Straight-line interpolation clips the nose.
      const arc=Math.sin(Math.PI*sip);
      let x=-.206*u,h=y+.237*u,z=.374*u;
      if(pose.tray){
        // The cup and the solver use the same knuckle as the handle anchor.
        const f=pose.tray.carry;
        x=lerp((cupTray.x-.102)/k.x,x,f);
        h=lerp(((pose.seatLevel??.418)+cupTray.y-.006)/k.y,h,f)+.06*Math.sin(Math.PI*f);
        z=lerp((cupTray.z+.017)/k.z,z,f);
      }
      const raisingCup=pose.tray?sip:0;
      reach(meal,lerp(x,drink.x,sip),lerp(h,drink.y,sip)+.025*arc,
        lerp(z,drink.z,sip)+.043*arc,-.054*(pose.tray?.carry??1)-.323*raisingCup,
        -Math.sin(sipAngle*sip)+.35*raisingCup,Math.cos(sipAngle*sip),.6*raisingCup);
    }
    reach(crate,s*.264*u,y+.126*u,.357*u,-.126,-.157,.971);
    const pull=t*3.7+(s<0?Math.PI:0);
    reach(haul,s*.077*u,y+u*(.219-.112*Math.sin(pull)),(.405+.14*Math.cos(pull))*u,-.271,-.57,.71);
    if(s<0)reach(signal,-.344*u,y+(.659+.074*Math.sin(4.8*t))*u,.281*u,-.32,.93,.27);
    const steeringWeight=Math.max(drive,helm);
    if(steeringWeight>.001){
      rim??=steeringGrip(s);
      rim.update(steering,k,helm>drive?trawlerWheel:undefined);
      const {point,pointer:direction}=rim;
      reach(steeringWeight,point.x,point.y,point.z,s*direction.x,direction.y,direction.z);
    }

    upperQ.setFromUnitVectors(upper,a);
    foreQ.setFromUnitVectors(fore,b);
    chestInverse.copy(chest).multiply(clavicle.quaternion).invert();
    arm.quaternion.copy(chestInverse).multiply(upperQ);
    elbow.quaternion.copy(upperQ).invert().multiply(foreQ);
    // Align the hand using both the finger direction and the knuckle axis.
    // Orienting only the wrist-to-index vector twists palms outward.
    hand.quaternion.setFromUnitVectors(index,pointer);
    across.copy(axis).applyQuaternion(hand.quaternion);
    palm.set(-s*(1-wave)*(1-computer),-.12+.95*gesture-.82*computer-.91*sit*(1-drive)*(1-(s<0?meal:0))-.61*craft,.09+wave-.48*read-.47*drive);
    if(rim&&steeringWeight>.001)palm.lerp(rim.face,steeringWeight);
    if(pose.tablet&&device)palm.lerp(device.face,read);
    const lap=rest*(1-pose.lounge)*(1-wave)*(1-computer)*(1-read)*(1-sleep)*(s<0?1-meal:1);
    if(lap>.001){
      const roll=liftHand*(2.049+.612*beat);
      palm.lerp(aim.set(-s*(.076+Math.sin(roll)),-Math.cos(roll),.052-.283*liftHand),lap);
    }
    if(pose.lounge)palm.lerp(aim.set(-s*.176,-1,.042),pose.lounge);
    if(care){
      if(s<0){
        const c=Math.cos(care.angle),h=Math.sin(care.angle);
        palm.lerp(aim.set(c+.36*h,h-.36*c,.015),care.reach);
      }
      else palm.lerp(aim.set(-.104,1,.11),care.ready).x-=.72*Math.sin(Math.PI*care.ready);
    }
    if(rub)palm.lerp(aim.set(0,-.578,-.816),rub);
    if(task&&craft>.001){
      if(task==="roll"||task==="polish")palm.lerp(aim.set(s*.084,-1,0),craft);
      else if(s<0&&task==="pour"){
        const roll=pourAngle(t);
        palm.lerp(aim.set(Math.cos(roll),-Math.sin(roll),.084),craft);
      }else palm.lerp(aim.set(-s,-.21,.05),craft);
    }
    if(field){
      if(s<0)aim.set(1,-.111,0);
      else if(camera)aim.set(-.03,1,-.056);
      else aim.set(-.521,-.784,.053).lerp(delta.set(-1,.026,.083).applyQuaternion(field.aim),monitor);
      if(camera||s<0)aim.applyQuaternion(field.rotation);
      palm.lerp(aim,read);
    }
    if(s<0&&meal>0)palm.lerp(aim.set(1,0,0),meal);
    aim.crossVectors(pointer,palm).normalize();
    const twist=Math.atan2(pointer.dot(delta.crossVectors(across,aim)),across.dot(aim));
    hand.quaternion.premultiply(wristQ.setFromAxisAngle(pointer,twist)).premultiply(foreQ.invert());

    const wrap=s<0&&care?care.grip:0;
    const held=clamp(loaded+can+drive+haul+.7*crate+helm+(s<0?meal+(care?.grip??0):0),0,1);
    const grip=clamp(.34+.072*loose*Math.sin(.86*t+s)+.048*walk+.31*run+.77*held+.17*read+.23*craft-.18*gesture-.32*wave-.25*computer,.025,1);
    for(let i=0;i<fingers.length;i++){
      const {base,middle,end,amount}=fingers[i];
      let relaxed=lerp(grip*amount,.063+.012*i,lap);
      relaxed=lerp(relaxed,.142+.057*i+.128*beat,liftHand);
      if(pad&&computer>.001){
        const phase=t*6.54+Math.sin(2.85*t)+s*.83+i*1.67;
        const moving=smoothstep(Math.cos(.92*t+s*.37),-.963,-.47);
        const strike=smoothstep(Math.sin(phase),.34,.985)*moving;
        // Count only a new press, never another frame on a held key.
        const pressed=computer>.92&&strike>.76;
        if(pressed&&!down[i])pose.typed++;
        down[i]=pressed;
        const lift=lerp(.005+.0016*Math.cos(i+t*3),-.0008,strike);
        relaxed=lerp(relaxed,pad(i,lift/hip.parent!.scale.y-rise),computer);
      }
      if(task&&craft>.001){
        const handle=task==="roll"?.602:task==="throw"?-.128:task==="pour"?(s<0?.824:.641):.494;
        relaxed=lerp(relaxed,handle+(task==="roll"?-.046*i:.032*i),craft);
      }
      if(field){
        const shutter=camera&&i===0;
        const squeeze=s<0?(shutter?.282+.083*field.release:.623-.048*i):
          camera?.314-.024*i:lerp(.221+i*.028,.029+i*.019,monitor);
        relaxed=lerp(relaxed,squeeze,read);
      }
      if(pose.tablet&&device)relaxed=lerp(relaxed,device.curl[i],read);
      if(steeringWeight>.001)relaxed=lerp(relaxed,i===3?.264:i===2?.584:i===0?.625:.677,steeringWeight);
      if(pose.lounge)relaxed=lerp(relaxed,.133+.021*i,pose.lounge);
      if(care&&s<0)relaxed=lerp(relaxed,.53+.026*i+.011*care.squeeze,wrap);
      const curl=s<0?lerp(relaxed,i===3?.68:i===2?.98:1.164,meal):relaxed;
      base.quaternion.setFromAxisAngle(axis,(.79+.117*wrap)*curl-.082*wave);
      middle.quaternion.setFromAxisAngle(axis,(1.14-.04*wrap)*curl);
      end.quaternion.setFromAxisAngle(axis,.63*curl);
    }
    thumb.rotation.set(0,0,-s*(.23*grip-.14*wave));
    thumb2.quaternion.setFromAxisAngle(axisX,.42*grip);
    thumb2.rotation.z=-s*.41*held;
    if(task==="pour")thumb.quaternion.slerp(orientThumb.setFromAxisAngle(axis,s<0?.294:-.322),craft);
    if(task==="throw")thumb.quaternion.slerp(orientThumb.setFromAxisAngle(axis,-.447),craft);
    if(task==="roll")thumb.quaternion.slerp(orientThumb.setFromAxisAngle(axis,.236),craft);
    if(craft>.999){
      if(task==="throw")clay??=clayGrip(mesh,middle,s);
      if(task==="roll")pin??=handleGrip(mesh,middle,s);
    }
    if(field){
      if(s>0&&!camera)thumb.quaternion.slerp(orientThumb.setFromAxisAngle(axis,-.336),read);
      else{
        // Oppose the thumb against the rim of the lens or the rear dial.
        localGrip.copy(hand.quaternion).invert().multiply(foreQ).multiply(field.rotation);
        if(s<0)aim.set(1,.446,camera?-.478:-1.26);
        else aim.set(.193,1,-.192);
        aim.normalize().applyQuaternion(localGrip);
        thumb.quaternion.slerp(orientThumb.setFromUnitVectors(firstAxis,aim),read);
        if(s<0)aim.set(1,camera?.593:.22,.012);
        else aim.set(-.093,1,-.024);
        aim.normalize().applyQuaternion(localGrip).applyQuaternion(wristQ.copy(thumb.quaternion).invert());
        thumb2.quaternion.slerp(orientThumb.setFromUnitVectors(secondAxis,aim),read);
      }
    }
    const clasp=pose.tablet?device:rim;
    const pressure=pose.tablet?read:steeringWeight;
    if(clasp&&pressure>.001){
      localGrip.copy(hand.quaternion).invert().multiply(foreQ);
      aim.copy(clasp.first).applyQuaternion(localGrip);
      thumb.quaternion.slerp(orientThumb.setFromUnitVectors(firstAxis,aim),pressure);
      aim.copy(clasp.second).applyQuaternion(localGrip).applyQuaternion(wristQ.copy(thumb.quaternion).invert());
      thumb2.quaternion.slerp(orientThumb.setFromUnitVectors(secondAxis,aim),pressure);
    }
    if(lap>.001)thumb.quaternion.slerp(orientThumb.setFromAxisAngle(axis,-.516),lap);
    if(lap>.9999&&liftHand<.002&&mesh.geometry.attributes.position.count>=fullCount&&
        (seatFit?.geo!==mesh.geometry||Math.abs(seatFit.height-y)>.012)){
      const adjustment=lapOffset(mesh,hip,side);
      seatFit={height:y,geo:mesh.geometry,offset:adjustment+(seatFit?.offset??0)};
    }
    if(computer>.001)thumb.quaternion.slerp(orientThumb.setFromAxisAngle(axis,-.42),computer);
    if(s<0&&meal>.002){
      // Oppose the thumb over the upper curve of the handle. Transform
      // from the cup's frame to the rotated palm, then to each joint.
      localGrip.copy(hand.quaternion).invert().multiply(foreQ)
        .multiply(wristQ.setFromAxisAngle(axisX,sipAngle*sip));
      aim.set(.36,.46,.812).normalize().applyQuaternion(localGrip);
      thumb.quaternion.slerp(orientThumb.setFromUnitVectors(firstAxis,aim),meal);
      aim.set(.37,-.073,.926).normalize().applyQuaternion(localGrip)
        .applyQuaternion(wristQ.copy(thumb.quaternion).invert());
      thumb2.quaternion.slerp(orientThumb.setFromUnitVectors(secondAxis,aim),meal);
    }
  };
}

