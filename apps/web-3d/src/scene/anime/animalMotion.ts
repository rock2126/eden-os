import {Euler,MathUtils,Matrix4,Quaternion,Vector3} from "three";
import {TAU} from "./forms";
import {jointCount,legAnchor,markings,tailJoints,type Species} from "./animalMesh";

const {sin,cos,PI}=Math;
const {clamp,smoothstep,lerp}=MathUtils;
const V=Vector3;
const poseOf=()=>Array.from({length:jointCount},()=>new Matrix4());
export type Ground=(x:number,z:number)=>number;
export type AnimalFrame={
  kind:Species;x:number;y:number;z:number;yaw:number;scale:number;
  time:number;phase:number;speed:number;forage:number;rest:number;attention:number;
  curvature?:number;
  pathPosition?:number;
  pawArc?:(s:AnimalFrame,distance:number,result:Vector3)=>number;
  flutter:number;fly:number;roll:number;leap:number;flightPitch?:number;
};

function hinge(m:Matrix4,base:Matrix4|undefined,x:number,y:number,z:number,pitch:number,turn=0,bank=0){
  euler.set(pitch,turn,bank,"YXZ");
  m.makeRotationFromEuler(euler);
  offset.set(x,y,z).applyMatrix4(m).negate();
  m.setPosition(offset.x+x,offset.y+y,offset.z+z);
  if(base)m.premultiply(base);
}
const offset=new V(),euler=new Euler(),v=new V(),w=new V(),q=new Quaternion();

// Send each end of a curved segment to its joint without scaling its
// width. Only stretch along the local bone, even during a downhill turn.
function segment(m:Matrix4,a:Vector3,b:Vector3,start:Vector3,end:Vector3){
  const l=v.subVectors(b,a).length(),d=w.subVectors(end,start).length();
  v.normalize();
  w.normalize();
  m.makeRotationFromQuaternion(q.setFromUnitVectors(v,w));
  const scale=d/l-1;
  const e=m.elements;
  for(let j=0;j<3;j++){
    const k=j*4;
    const stretch=scale*v.getComponent(j);
    e[k]+=stretch*w.x;e[k+1]+=stretch*w.y;e[k+2]+=stretch*w.z;
  }
  m.setPosition(offset.copy(start).sub(v.copy(a).applyMatrix4(m)));
}
function blink(t:number,seed:number){
  const interval=2.62+seed%19*.073;
  return 1-.982*(1-smoothstep(Math.abs((t+seed*.031)%interval-.113),.008,.084));
}
function eyelids(m:Matrix4,head:Matrix4,y:number,s:number){
  m.makeScale(1,s,1);
  m.elements[13]=y*(1-s);
  m.premultiply(head);
}

function feet(kind:Species){
  return Array.from({length:4},(_,i)=>{
    const [x,y,z]=legAnchor(kind,i),front=i<2;
    const a=new V(x,y,z),b=new V(x,y*.581,z+(front?-.042:.097));
    const c=new V(x,y*.28,z+(front?.004:-.063)),d=new V(x,.059,z);
    return {a,b,c,d,start:new V(),knee:new V(),heel:new V(),end:new V(),reach:a.distanceTo(b)+b.distanceTo(c)+c.distanceTo(d)};
  });
}
const direction=new V(),pole=new V();
const identity=new Matrix4();

// A foot spends the stance phase translating opposite to the animal's
// motion. The forward return is a smooth cubic with zero lift velocity at
// both ends. The unwrapped path length, not a timer, advances the phase.
export function pawStep(phase:number,stance:number,stride:number){
  if(phase<stance)return stride*(stance*.5-phase);
  const u=(phase-stance)/(1-stance);
  return stride*(-stance*.5+u*u*(3-2*u)-u*(1-stance));
}

// One stride per full cycle. A walking hind paw arrives about three
// quarters of a cycle after the same-side forepaw, near its last print.
export function strideFor(kind:Species){
  const m=markings(kind);
  return m.rabbit?.92:m.long?1.013:m.tiger?1.068:m.fox?1.114:m.tabby?.828:.948;
}
export function buildAnimalPose(kind:Species,seed:number){
  const pose=poseOf(),m=markings(kind),{chest:y,height,snout:z}=m;
  const legs=feet(kind);
  const lateral=new V(),up=new V(),back=new V();
  const chain=tailJoints(kind).map(p=>new V(...p)),a=new V(),b=new V();
  const stride=strideFor(kind);
  const slope=(s:AnimalFrame,ground:Ground,dx:number,dz:number)=>{
    const cs=cos(s.yaw),sn=sin(s.yaw);
    return (ground(s.x+(dx*cs+dz*sn)*s.scale,s.z+(dz*cs-dx*sn)*s.scale)-s.y)/s.scale;
  };
  function step(s:AnimalFrame,ground:Ground){
    const {phase,rest,forage,attention}=s;
    const gait=smoothstep(s.speed/s.scale,.035,.67);
    const time=s.time+seed*.268;
    const grade=clamp((slope(s,ground,0,.32)-slope(s,ground,0,-.32))/.64,-.69,.69);
    const pitch=-Math.atan(grade)+.146*forage-.244*rest;
    const wave=sin(2*phase*TAU);
    const spring=m.rabbit?.212*gait*Math.max(0,-cos(phase*TAU))**2:0;
    const bob=(m.cat?.006:.013)*sin(3.82*time)+(m.cat?.011:.022)*wave*gait+spring+s.leap;
    const bend=forage*(m.long?.127:.147)+rest*(m.long?.29:.316);
    hinge(pose[0],undefined,0,y,0,pitch,.031*sin(phase*TAU)*gait,.033*cos(phase*TAU)*gait);
    pose[0].elements[13]+=bob-bend;
    const stalking=m.tiger||m.fox;
    // A predator tracks the horizon on a hill. Let the shoulders climb
    // while the muzzle still aims slightly down the trail.
    const track=stalking?(m.fox?.258:.069)*gait-.52*pitch*(1-forage):0;
    const neck=forage*(m.long?1.786:1.358)+(m.cat?.021:.058)*gait*wave
      -(stalking?.212:.419)*attention+.19*rest+track;
    hinge(pose[1],pose[0],0,y,m.tiger?.425:.295,neck,.162*sin(time*1.29)*forage);
    const look=.131*sin(time*.672)+.056*sin(time*2.78)+.356*attention;
    hinge(pose[2],pose[1],0,height,z,-neck*.358+(m.tiger?.154:0)+.092*cos(time*1.28)+.131*forage
      -(stalking?.43:0)*pitch*(1-forage),
      look,gait*.033*sin(phase*TAU)+attention*.219);
    for(const sign of [-1,1]){
      const twitch=Math.max(0,sin(4.22*time+sign))**7;
      hinge(pose[sign<0?3:4],pose[2],sign*.1,height+.079,z-.018,
        -.096-.272*twitch-.174*gait,sign*(.232*twitch-.093),sign*.076*cos(time*2.147));
    }
    eyelids(pose[27],pose[2],height+.032,(1-.713*rest)*blink(s.time,seed));
    for(let i=0;i<4;i++){
      const {a,b,c,d,start,knee,heel,end,reach}=legs[i];
      const front=i<2,sign=i%2===0?-1:1;
      const trot=m.fox&&s.pawArc?1:smoothstep(s.speed/s.scale,m.cat?2.25:1.24,m.cat?3.31:2.1);
      const lag=lerp(m.cat?.253:.217,.5,trot);
      const cycle=(phase+(m.rabbit?(front?.29:0)+i%2*.041:i%2*.5+(front?0:lag)))%1;
      const stance=m.rabbit?.44:lerp(m.cat?.644:.619,.526,trot);
      const swing=Math.max(0,(cycle-stance)/(1-stance));
      const rise=sin(swing*PI)**2;
      const dz=pawStep(cycle,stance,stride)*(s.pawArc?1:gait);
      // Transport a planted pad along the local arc. A straight backwards
      // slide would drag the outside paw through the turn.
      const curve=s.curvature??0,angle=s.pawArc?s.pawArc(s,dz,offset):curve*dz;
      const lateral=s.pawArc?offset.x:curve?(1-cos(angle))/curve:0;
      const advance=s.pawArc?offset.z:curve?sin(angle)/curve:dz;
      const stepZ=advance+d.z*cos(angle)-d.x*sin(angle)+rest*(front?.228:.061);
      const stepX=lateral+d.x*cos(angle)+d.z*sin(angle)+sign*(rest*(front?.032:.121)+.013*rise*gait);
      // Rotate each pad about its planted point, including across a
      // hillside. Rotating at the ankle moves the toes through the floor.
      const toe=m.rabbit?.052:.031,cs=cos(angle),sn=sin(angle);
      const x=stepX+toe*sn,z=stepZ+toe*cs;
      const floor=slope(s,ground,x,z);
      const forward=(slope(s,ground,x+.064*sn,z+.064*cs)-floor)/.064;
      const across=(slope(s,ground,x+.055*cs,z-.055*sn)-floor)/.055;
      const turn=-Math.atan(forward)+rise*(m.cat?.19+.327*cos(PI*swing):.354);
      const roll=Math.atan(across*cos(turn));
      const lift=gait*rise*(m.long?.096:m.cat?.077+.024*trot:.127)+s.leap+spring*.76;
      const j=5+i*4,pad=pose[j+3];
      hinge(pad,identity,d.x,0,d.z+toe,turn,angle,roll);
      pad.elements[12]+=x-d.x;
      pad.elements[13]+=floor+lift;
      pad.elements[14]+=z-d.z-toe;
      end.copy(d).applyMatrix4(pad);
      start.copy(a).applyMatrix4(pose[0]);
      if((m.cat||m.fox)&&front){
        start.z+=(m.fox?.154:.24)*dz;
        start.y+=.019*gait*Math.cos(cycle*TAU);
      }
      const span=direction.subVectors(end,start).length();
      direction.normalize();
      pole.set(.142*sign,0,front?-1:1);
      pole.addScaledVector(direction,-pole.dot(direction)).normalize();
      const fold=Math.sqrt(Math.max(0,reach*reach-span*span));
      // Keep the stifle under the thigh. An unrestricted bend pushes it
      // through the belly on short strides and while grazing downhill.
      const bendOffset=front?.24*fold+.019:Math.min(.27*fold+.01,.19*a.y);
      knee.lerpVectors(start,end,.468).addScaledVector(pole,bendOffset);
      heel.lerpVectors(knee,end,.643);
      if(!front)heel.addScaledVector(pole,-.039-.097*fold);
      else heel.addScaledVector(pole,-.023);
      segment(pose[j],a,b,start,knee);
      segment(pose[j+1],b,c,knee,heel);
      segment(pose[j+2],c,d,heel,end);
    }
    a.copy(chain[0]).applyMatrix4(pose[0]);
    // Transport the cross section along the curl. Independent shortest-arc
    // rotations flip the fur when a Shiba tail bends past 180 degrees.
    lateral.set(1,0,0).transformDirection(pose[0]);
    let turn=0;
    for(let i=0;i<6;i++){
      const u=i/5;
      const wag=sin(time*(m.dog?7.94:2.535)-u*2.45);
      const upright=kind==="shiba"?1.174+u*2.92:m.tabby?1.14-.75*u*u:
        m.fox?-.556+.597*u:m.tiger?-1.17+1.43*u:m.rabbit?.793:m.goat?.82+.29*u:m.long?-.927:.363-.478*u;
      const arch=lerp(upright,-.33,rest)+.11*wag;
      const arc=lerp(turn,wag*(m.dog?.676:.47)+rest*1.62,.427);
      turn=arc;
      const length=chain[i].z-chain[i+1].z;
      b.set(cos(arch)*sin(arc),sin(arch),-cos(arch)*cos(arc)).multiplyScalar(length).add(a);
      b.y=Math.max(b.y,.069+slope(s,ground,b.x,b.z));
      const bone=pose[21+i];
      back.subVectors(a,b).normalize();
      up.crossVectors(back,lateral).normalize();
      lateral.crossVectors(up,back);
      bone.makeBasis(lateral,up,back.multiplyScalar(a.distanceTo(b)/length));
      bone.setPosition(offset.copy(a).sub(v.copy(chain[i]).applyMatrix4(bone)));
      a.copy(b);
    }
  }
  function fly(s:AnimalFrame){
    const {fly,flutter,forage,time}=s;
    const beat=TAU*s.phase,hop=Math.max(0,sin(time*7.2))**4*(1-fly)*.041*smoothstep(s.speed,0,.382);
    const incline=fly*(s.flightPitch??0);
    hinge(pose[0],undefined,0,.24,0,incline+.532*forage-.057*flutter*cos(beat),0,s.roll);
    pose[0].elements[13]+=hop;
    hinge(pose[2],pose[0],0,.316,.123,.932*forage+.051*sin(time*3.8)-.49*incline,.431*sin(time*2.41)*(1-fly));
    eyelids(pose[27],pose[2],.351,blink(s.time,seed));
    for(let i=0;i<2;i++){
      const sign=i?1:-1;
      const fold=1-smoothstep(fly,.04,.756);
      let last=pose[0];
      for(let j=0;j<3;j++){
        const pivot=[.076,.228,.448][j];
        const f=pose[5+3*i+j];
        const beatAt=beat-j*.725;
        const bank=((j===0?.116:.026)+flutter*(j===0?.864:.403)*sin(beatAt))*(1-fold);
        const sweep=(j===0?.039:.137)*flutter*(1-cos(beatAt))*(1-fold);
        // A resting wing lies along the flank, with primaries tucked
        // under the tail. During upstroke the wrist trails the elbow.
        if(j===0&&fold>0){
          f.makeRotationFromEuler(euler.set(-1.389*fold,sign*(1.614*fold+sweep),sign*bank,"YXZ"));
          f.scale(v.set(1-.343*fold,1,1-.284*fold));
          offset.set(sign*pivot,.263,.008).applyMatrix4(f).negate();
          f.setPosition(offset.x+sign*(pivot+.056*fold),offset.y+.263+.035*fold,offset.z+.008+.068*fold);
          f.premultiply(last);
        }else hinge(f,last,sign*pivot,.263-.054*pivot*pivot,.007,0,sign*sweep,sign*bank);
        last=f;
      }
      const leg=pose[11+i];
      hinge(leg,pose[0],sign*.042,.194,.006,1.39*fly+.37*hop*sign-.532*forage);
      // The body pitches during a peck, but planted toes stay put.
      if(fly<1){
        offset.set(sign*.05,.006,.108).applyMatrix4(leg);
        leg.elements[13]+=(.006+hop-offset.y)*(1-fly);
        leg.elements[14]+=(.108-offset.z)*(1-fly);
      }
    }
    hinge(pose[21],pose[0],0,.23,-.18,.113*cos(beat)*flutter+.255*forage+.157*fly);
  }
  return {pose,stride,blinkAmount:(t:number)=>1-blink(t,seed),update:(s:AnimalFrame,ground:Ground)=>m.bird?fly(s):step(s,ground)};
}
