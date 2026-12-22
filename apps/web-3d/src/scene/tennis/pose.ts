import {matchBall,type MatchFrame} from "./match";
import {Bone,Euler,MathUtils,Matrix4,Object3D,Quaternion,SkinnedMesh,Vector3} from "three";
import {readSole,type Bones} from "../footPlant";
import {softMinimum,type createGait} from "../residentMotion";
import {plant,strokeShape,sweetSpot,swingAt} from "./footwork";
import {pointAt,type PlayerFrame} from "./rally";
import {fromPlayer,nextBall,practicePosition,release,seatHeight,toPlayer,type Position,type Session} from "./session";

const {clamp,lerp,smoothstep}=MathUtils;
const {sin,cos,sqrt}=Math;
const xyz=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const rotation=(pitch:number,yaw:number,bank=0)=>
  new Quaternion().setFromEuler(new Euler(pitch,yaw,bank,"YXZ"));
const inverse=(q:Quaternion)=>q.clone().invert();
const axis=(a:Vector3,b:Vector3)=>new Quaternion().setFromUnitVectors(a,b);
const basis=(y:Vector3,z:Vector3)=>{
  const x=xyz().crossVectors(y,z).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,xyz().crossVectors(x,y)));
};
const lobe=(t:number,offset:number,width:number)=>Math.exp(-(((t-offset)/width)**2));

function origin(b:Bone){
  const v=b.position.clone();
  for(let parent=b.parent;parent instanceof Bone;parent=parent.parent)
    v.applyQuaternion(parent.quaternion).add(parent.position);
  return v;
}

// Work in the player's frame. This lets the same solver handle both ends of
// the court without parent/world matrix lag, including at a camera cut.
function chain(upper:Bone,middle:Bone,end:Bone,grip=0){
  const a=middle.position.length(),b=end.position.length()+grip;
  const first=middle.position.clone().normalize(),second=end.position.clone().normalize();
  const reach=a+b-.001;
  const restNormal=xyz().crossVectors(first,second).normalize();
  const upperFrame=inverse(basis(first,restNormal)),lowerFrame=inverse(basis(second,restNormal));
  return {
    reach,
    solve(base:Vector3,target:Vector3,pole:Vector3,parent:Quaternion,orient:Quaternion){
      const unit=target.clone().sub(base);
      const d=clamp(unit.length(),Math.abs(a-b)+.001,reach);
      unit.normalize();
      const along=(d*d+a*a-b*b)/(2*d);
      const elbow=pole.addScaledVector(unit,-unit.dot(pole)).normalize()
        .multiplyScalar(sqrt(Math.max(0,a*a-along*along))).addScaledVector(unit,along);
      const forearm=unit.multiplyScalar(d).sub(elbow);
      const bend=xyz().crossVectors(elbow,forearm).normalize();
      const q1=basis(elbow.normalize(),bend).multiply(upperFrame);
      const q2=basis(forearm.normalize(),bend).multiply(lowerFrame);
      upper.quaternion.copy(inverse(parent)).multiply(q1);
      middle.quaternion.copy(inverse(q1)).multiply(q2);
      end.quaternion.copy(inverse(q2)).multiply(orient);
    }
  };
}

function leg(mesh:SkinnedMesh,bones:Bones,side:number){
  const name=side>0?"Left":"Right";
  const thigh=bones[name+"UpLeg"],calf=bones[name+"Leg"],ankle=bones[name+"Foot"];
  const link=chain(thigh,calf,ankle),sole=readSole(mesh,ankle);
  const target=xyz(),base=xyz();
  const footQ=new Quaternion();
  return {
    target,
    prepare(p:PlayerFrame){
      const step=plant(p,side);
      const f=clamp(sole.flat+step.pitch*80,0,sole.height.length-1.001);
      const i=Math.floor(f);
      const z=lerp(sole.roll[i],sole.roll[i+1],f-i)-sole.roll[sole.flat];
      const height=lerp(sole.height[i],sole.height[i+1],f-i);
      target.set(step.x+sin(step.yaw)*z,height+step.lift,step.z+cos(step.yaw)*z);
      footQ.copy(rotation((f-70)/80,step.yaw));
      const hip=bones.Hips;
      base.copy(thigh.position).applyQuaternion(hip.quaternion);
      const x=base.x+hip.position.x-target.x,zDist=base.z+hip.position.z-target.z;
      return target.y-base.y+sqrt(Math.max(0,link.reach**2-x*x-zDist*zDist));
    },
    solve(){
      const pole=xyz(side*.262,0,1).applyQuaternion(bones.Hips.quaternion);
      link.solve(base.add(bones.Hips.position),target,pole,bones.Hips.quaternion,footQ);
    }
  };
}

function arm(bones:Bones,side:number){
  const name=side>0?"Left":"Right";
  const upper=bones[name+"Arm"],fore=bones[name+"ForeArm"],hand=bones[name+"Hand"];
  const link=chain(upper,fore,hand);
  const finger=(id:string,i:number)=>bones[name+"Hand"+id+i];
  const across=finger("Index",1).position.clone().sub(finger("Pinky",1).position);
  const palm=finger("Middle",1).position.clone();
  const forward=palm.clone().normalize();
  across.addScaledVector(forward,-forward.dot(across)).normalize();
  const clenched=hand.position.clone().normalize();
  const neutral=axis(forward,clenched);
  const inward=xyz().crossVectors(forward,across).multiplyScalar(side);
  const handOffset=palm.clone().multiplyScalar(.898).addScaledVector(inward,.0241);
  const cup=palm.clone().multiplyScalar(.958).addScaledVector(inward,.0412);
  const wrap=inverse(basis(across,forward));
  // The lower hand sits diagonally across the handle. The supporting
  // hand is more square to it. Curl the fingers about the same bevel.
  const bevelAngle=side<0?.41:.125;
  const tilted=across.clone().multiplyScalar(cos(bevelAngle)).addScaledVector(forward,sin(bevelAngle));
  const bevel=inverse(basis(tilted,forward));
  const fingers=["Index","Middle","Ring","Pinky"].map((id,i)=>{
    const a=finger(id,1),b=finger(id,2),c=finger(id,3);
    const direction=xyz().crossVectors(tilted,inward).multiplyScalar(side);
    const bend=(angle:number)=>direction.clone().multiplyScalar(cos(angle)).addScaledVector(inward,sin(angle));
    const root=axis(b.position.clone().normalize(),bend(.64+i*.087));
    const second=axis(c.position.clone().normalize(),bend(1.84+i*.092));
    return {a,b,c,root,middle:inverse(root).multiply(second)};
  });
  const thumb=finger("Thumb",1),thumb2=finger("Thumb",2),thumb3=finger("Thumb",3);
  const qA=axis(thumb2.position.clone().normalize(),inward.clone().multiplyScalar(.863)
    .addScaledVector(forward,.477).addScaledVector(across,.144).normalize());
  const qB=inverse(qA).multiply(axis(thumb3.position.clone().normalize(),
    inward.clone().multiplyScalar(.63).addScaledVector(forward,.729).addScaledVector(across,-.257).normalize()));
  function curl(weight:number){
    fingers.forEach(({a,b,c,root,middle})=>{
      a.quaternion.identity().slerp(root,weight);
      b.quaternion.identity().slerp(middle,weight);
      c.quaternion.setFromAxisAngle(across,-side*.984*weight);
    });
    thumb.quaternion.identity().slerp(qA,weight);
    thumb2.quaternion.identity().slerp(qB,weight);
    thumb3.quaternion.setFromAxisAngle(across,side*.581*weight);
  }
  const radii=[0,1,2].map(k=>bones[name+"Radius"+k]);
  const contact=xyz();
  return function reach(grip:Vector3,shaft:Vector3,normal:Vector3,chest:Quaternion,
    hold:number,free:Vector3,angle:number,swivel:number,cupWeight=0,carry=0,tilt=0){
    // The tennis IK chain starts in chest space, independent of gait sway.
    bones[name+"Shoulder"].quaternion.identity();
    const base=origin(upper);
    const point=free.clone().lerp(grip,hold);
    const lift=smoothstep(point.y-base.y,-.145,.184);
    const elbow=xyz(side*.981,-.661,-.531+1.791*lift).applyQuaternion(chest);
    elbow.applyAxisAngle(point.clone().sub(base).normalize(),swivel);
    const dir=xyz().crossVectors(normal,shaft).multiplyScalar(cos(angle)).addScaledVector(normal,sin(angle));
    const wanted=basis(shaft,dir).multiply(bevel);
    if(cupWeight){
      // Opposite sides of one ball. Ease the palm from a receiving
      // position towards its natural bearing when carrying or tossing.
      const bearing=xyz(side*.619,side*.018,.788).lerp(xyz(-.141,-.193,.972),carry)
        .lerp(side<0?xyz(-.396,-.693,.61):xyz(-.293,.504,.815),tilt).normalize();
      const up=xyz(-.32,-side,.092).lerp(xyz(-1,-.038,.034),carry).normalize();
      const face=basis(xyz().crossVectors(up,bearing).multiplyScalar(side).normalize(),bearing).multiply(wrap);
      wanted.slerp(face,cupWeight);
    }
    const offset=handOffset.clone().lerp(cup,cupWeight).applyQuaternion(wanted).lerp(point.clone().sub(base).setLength(palm.length()),1-hold);
    link.solve(base,point.sub(offset),elbow,chest,wanted);
    const shoulder=chest.clone().multiply(upper.quaternion);
    const foreQ=shoulder.clone().multiply(fore.quaternion);
    const ray=clenched.clone().applyQuaternion(foreQ);
    const newQ=wanted.clone().multiply(inverse(neutral));
    const arc=axis(clenched.clone().applyQuaternion(newQ),ray);
    newQ.premultiply(arc);
    const open=foreQ.clone().multiply(neutral);
    const roll=foreQ.clone().slerp(newQ,hold);
    // Apply pronation along the forearm. Keep the elbow crease aligned
    // with the upper arm instead of collapsing it under a wrist turn.
    const untwist=inverse(roll).multiply(foreQ);
    for(let i=0;i<radii.length;i++)radii[i].quaternion.identity().slerp(untwist,1-i/3);
    fore.quaternion.copy(inverse(shoulder)).multiply(roll);
    hand.quaternion.copy(inverse(roll)).multiply(open.slerp(wanted,hold));
    curl(.054+(.946-.43*cupWeight)*hold);
    return contact.copy(origin(hand)).add(offset);
  };
}

export function createAthlete(mesh:SkinnedMesh){
  const bones:Bones=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]));
  const {Hips:hips,Spine,Spine1,Spine2,Neck,Head}=bones;
  const rest=hips.position.y, scale=rest/.907;
  const left=leg(mesh,bones,1),right=leg(mesh,bones,-1);
  const racketHand=arm(bones,-1),support=arm(bones,1);
  const eyes=xyz(),tip=xyz(),footL=left.target,footR=right.target;
  function pose(p:PlayerFrame,racket:Object3D,match?:MatchFrame){
    const t=p.phase;
    const body=strokeShape(p);
    const swing=swingAt(p,scale);
    const {hip,turn,lean,shift,press,finish}=body;
    const load=clamp((.92*scale-p.swing.impact.y)*.772,-.045,.205)*lobe(t,-.032,.225);
    hips.position.set(shift,0,-.055+.083*finish);
    hips.quaternion.copy(rotation(.046,hip,-shift*.36));
    const limit=softMinimum(left.prepare(p),right.prepare(p),.034);
    const desired=rest-(.094+press)*scale-load;
    hips.position.y=softMinimum(limit,desired,.059);
    left.solve();
    right.solve();

    // Stay upright for the higher bounces and uncoil a little sooner.
    const high=smoothstep(p.swing.impact.y/scale,.778,1.052)*lobe(t,-.01,.177);
    const chest=rotation(lean+.38*load-.138*high,turn-(swing.back?.19:0)*high,-shift*.43);
    const unit=new Quaternion().slerp(inverse(hips.quaternion).multiply(chest),1/3);
    for(const b of [Spine,Spine1,Spine2])b.quaternion.copy(unit);
    // Watch the actual serve and return, including a wide miss. Hold
    // the contact through the first moments of the follow-through.
    let tracking=1;
    if(match){
      if(!matchBall(eyes,match)){
        tracking=0;
        eyes.set(p.x,1.42,-p.z);
      }else if(match.last){
        tracking=1-smoothstep(match.t-match.a.end,-.178,.18);
        if(match.next&&match.done)tracking+=smoothstep(match.t-match.next.start,-.66,-.345);
      }
      if(t>0&&t<.32)eyes.lerp(p.swing.impact,1-smoothstep(t,.043,.32));
    }else{
      pointAt(eyes,p.swing.time+Math.min(t,-.054));
      eyes.lerp(pointAt(xyz(),p.swing.time+t-.043),smoothstep(t,.054,.319));
    }
    const distance=Math.max(.92,p.direction*(eyes.z-p.z));
    eyes.x=lerp(p.x,eyes.x,tracking);
    eyes.y=lerp(rest+.521,eyes.y,tracking);
    eyes.z=p.z+p.direction*distance;
    const dx=p.direction*(eyes.x-p.x);
    const yaw=clamp(Math.atan2(dx,distance),turn-1.19,turn+1.19);
    const tilt=clamp(Math.atan2(rest+.521-eyes.y,Math.hypot(distance,dx)),-.215,.482);
    const head=rotation(tilt,yaw,-.028*turn);
    Neck.quaternion.identity().slerp(inverse(chest).multiply(head),.42);
    Head.quaternion.copy(inverse(Neck.quaternion)).multiply(inverse(chest)).multiply(head);

    const {grip,axis,normal,back,blend}=swing;
    // Let the ready racket follow the chest on a wide recovery step.
    // Holding it fixed in world height hyperextends the supporting wrist.
    grip.y+=(hips.position.y-desired)*blend;
    const held=racketHand(grip,axis,normal,chest,1,grip,swing.roll,swing.drive);
    racket.position.copy(held);
    racket.quaternion.copy(basis(axis,normal));
    const hold=back?1-smoothstep(t,.086,.226)+smoothstep(t,.69,.99):blend;
    const open=lobe(t,-.326,.236);
    const balance=back?xyz(.227-.083*finish,1.11*scale+.136*finish,.449):xyz(.31+.247*finish-.158*open,
      scale*(1.013+.221*open+.113*finish),.443+.171*open-.341*finish);
    support(held.clone().addScaledVector(axis,.097),axis,normal,chest,hold,balance,swing.brace,swing.assist);
    tip.copy(held).addScaledVector(axis,sweetSpot);
  }
  const all=mesh.skeleton.bones;
  const snapshot=(list:Bone[])=>{
    const saved=list.map(b=>b.quaternion.clone());
    return {
      save(){list.forEach((b,i)=>saved[i].copy(b.quaternion));},
      mix(weight:number){list.forEach((b,i)=>b.quaternion.slerp(saved[i],1-weight));}
    };
  };
  const before=snapshot(all),base=xyz(),priorRacket=new Quaternion(),priorGrip=xyz();
  const playerHand=(side:string)=>snapshot(all.filter(b=>b.name.startsWith(side)&&/(Arm|Radius|Hand)/.test(b.name)));
  const receivingHand=playerHand("Left"),restingHand=playerHand("Right");
  const gripPoint=xyz(),handPoint=xyz(),ball=xyz();
  function recover(actor:Position,clock:Session,racket:Object3D,gait:ReturnType<typeof createGait>,dt:number){
    const {p,x,z,yaw,sit,speed,attention,voice,blend}=actor;
    const t=clock.rest,id=p.id;
    if(blend<1){
      pose(p,racket,clock.match);
      if(!blend){
        // A hidden tab or an offscreen update can skip the entire
        // walk from the bench. Do not carry the seat into a lunge.
        gait.seat.y=0;
        return;
      }
      before.save();
      base.copy(hips.position);
      priorRacket.copy(racket.quaternion);
      priorGrip.copy(racket.position);
    }
    const look=attention*(id?-1:1);
    const stop=smoothstep(t,14.107,14.911)*(1-smoothstep(t,22.35,23.372));
    const offering=smoothstep(t,15.121,15.844)*(1-smoothstep(t,17.91,18.885));
    const receiving=smoothstep(t,16.976,17.812)*(1-smoothstep(t,release,release+.322));
    const handling=id?offering:receiving;
    const following=handling*(1-smoothstep(t,18.342,19.752));
    const gaze=look*(.951-.292*following);
    for(const b of all)if(b.name.includes("Radius"))b.quaternion.identity();
    gait(t,dt,speed,attention?"talk":"idle",false,attention?gaze:undefined,
      {x,y:0,z,yaw,sitting:sit,seatHeight,speaking:voice,nod:attention*(1-voice)*sin(t*6.122)});
    const mei=id?practicePosition(0,clock):actor;
    nextBall(ball,t,mei);
    const partner=practicePosition(id?0:1,clock);
    eyes.set(partner.x,1.51-.304*partner.sit,partner.z).lerp(ball,following);
    Head.rotation.x+=following*(.28+(id?.261:0)*(1-smoothstep(t,15.9,17.4)));
    const pickup=id?smoothstep(t,15.019,15.819)*(1-smoothstep(t,15.918,16.904)):0;
    const reachAcross=smoothstep(t,16.186,17.675)*(1-smoothstep(t,18.125,19.297));
    Spine.rotation.z+=.391*pickup+(id?.148:-.11)*reachAcross;
    Spine.rotation.x+=.102*pickup+.12*reachAcross;
    Head.rotation.z-=.214*pickup;
    const chest=hips.quaternion.clone().multiply(Spine.quaternion).multiply(Spine1.quaternion).multiply(Spine2.quaternion);

    // Lean the racket against the slats to free Shawn's right hand. When
    // standing, the racket swings a little behind the weight-bearing step.
    const parked=id?stop:0;
    const grip=xyz(-.317,.823*scale,.168+.053*sin(t*5.761)).lerp(xyz(-.315,.654,.29),sit)
      .lerp(xyz(-.258,.577,.264),parked);
    const axis=xyz(-.394,-.31,.863).lerp(xyz(-.65,.15,.81),sit)
      .lerp(xyz(-.204,-.906,.265),parked).normalize();
    const normal=xyz(1,0,0).addScaledVector(axis,-axis.x).normalize();
    const roll=lerp(id?.518:.286,.419,parked);
    const swivel=lerp(lerp(-.571,id?-.472:-.384,sit),.28,parked);
    if(handling)toPlayer(ball,actor);
    const clear=id?smoothstep(t,14.994,15.364)*(1-smoothstep(t,21.291,22.128)):0;
    const relax=id?smoothstep(t,18.227,19.014)*(1-smoothstep(t,21.219,22.055)):0;
    if(relax)restingHand.save();
    const palm=grip.clone().lerp(xyz(-.281,.73,.353),clear).lerp(ball,offering*id);
    // Uncurl the hand as the frame settles against the bench. Lead
    // with the elbow, scoop underneath, then let the hand rest on the
    // thigh. Continuing to match the shaft can wind the radius past pi.
    const scoop=clear*(1-smoothstep(t,15.815,16.649));
    gripPoint.copy(racketHand(palm,axis,normal,chest,1,palm,roll,
      lerp(swivel,.612+.222*offering,clear),lerp(.552*parked,1,clear),0,scoop));
    if(relax)restingHand.mix(1-relax);
    racket.position.copy(gripPoint).lerp(grip,parked);
    racket.quaternion.copy(basis(axis,normal));
    if(id)handPoint.copy(gripPoint);
    else if(handling){
      receivingHand.save();
      const carry=smoothstep(t,18.262,19.744);
      const toss=smoothstep(t,40.361,release);
      handPoint.copy(support(ball,axis,normal,chest,1,ball,0,.061,1,carry,toss));
      receivingHand.mix(handling);
    }
    if(blend<1){
      before.mix(blend);
      hips.position.lerp(base,1-blend);
      racket.quaternion.slerp(priorRacket,1-blend);
      racket.position.lerp(priorGrip,1-blend);
    }
    footL.copy(origin(bones.LeftFoot));
    footR.copy(origin(bones.RightFoot));
    if(!attention)fromPlayer(eyes.set(0,1.37,3.11),actor);
  }
  return {pose,eyes,tip,footL,footR,scale,recover,handPoint,gripPoint};
}
