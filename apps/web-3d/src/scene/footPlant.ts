import {footrestHeight} from "./seating";
import * as THREE from "three";
import {footfall,footprint} from "./locomotion";

export interface Movement {
  x:number;
  y:number;
  z:number;
  yaw:number;
  /** Normalized sitting depth and cushion height relative to the floor. */
  sitting?:number;
  /** Half-turn at the end of a beach approach, from facing the chair to sitting. */
  chairTurn?:number;
  seatId?:string;
  equipment?:import("./reporting").Equipment;
  task?:import("./station").Task;
  seatHeight?:number;
  driving?:number;
  footwell?:{height:number;ankleZ:number};
  steering?:number;
  lying?:number;
  embrace?:number;
  lounge?:number;
  tray?:import("./suncare").ChairBreak;
  lotion?:number;
  care?:import("./suncare").SunCare;
  coated?:number;
  typed?:number;
  speaking?:number;
  nod?:number;
  lean?:number;
  mood?:number;
  energy?:number;
  looking?:number;
  /** Ground sampled in world space including steps and uneven terrain. */
  onPlant?:(x:number,z:number,yaw:number,side:number,size:number)=>void;
  groundAt?:(x:number,z:number)=>number;
}
export type Bones=Record<string,THREE.Bone>;
export interface BodyScale {x:number; y:number; z:number}
const {clamp,lerp,smoothstep}=THREE.MathUtils;
const up=new THREE.Vector3(0,1,0);
const forward=new THREE.Vector3(0,0,1);
const local=new THREE.Vector3(),normal=new THREE.Vector3(),bend=new THREE.Vector3(),hinge=new THREE.Vector3();
const upperRotation=new THREE.Quaternion(),lowerRotation=new THREE.Quaternion();

const resolution=80, zero=70, size=180;
type Sole={ height:Float32Array; roll:Float32Array; flat:number; back:Float32Array; front:Float32Array };
export type SupportPatch={x:number;z:number;yaw:number;gap:number};
// The resident GLBs group the woven sock and the hard shoe under
// a single foot joint. Blend the cuff towards the tibia once per LOD.
// The ankle hinge is in metres even for quantized meshopt positions.
const fitted=new WeakSet<THREE.BufferGeometry>();
export function fitCuffs(mesh:THREE.SkinnedMesh){
  const {geometry,skeleton}=mesh;
  if(fitted.has(geometry)||geometry.hasAttribute("_kit"))return;
  fitted.add(geometry);
  const {position,skinIndex,skinWeight,uv}=geometry.attributes;
  const joints=skeleton.bones.map((b,i)=>{
    if(b.name!=="LeftFoot"&&b.name!=="RightFoot")return;
    const shin=skeleton.bones.findIndex(other=>other.name===b.name.replace("Foot","Leg"));
    if(shin<0)return;
    return {shin,space:skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix)};
  });
  const p=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
    const foot=joints[skinIndex.getX(i)];
    if(!foot||uv.getX(i)<.5||uv.getX(i)>.75||uv.getY(i)<2/3||skinWeight.getX(i)<1)continue;
    p.fromBufferAttribute(position,i).applyMatrix4(foot.space);
    const t=smoothstep(p.y,.004,.063)*(1-smoothstep(p.z,.045,.071));
    const blend=Math.round(255*t)/255;
    if(blend>0){
      skinIndex.setY(i,foot.shin);
      skinWeight.setXY(i,1-blend,blend);
    }
  }
  skinIndex.needsUpdate=skinWeight.needsUpdate=true;
}

const shoeCache=new WeakMap<THREE.BufferGeometry,Map<number,Sole>>();
// The fitted shoes are rigid with a different sole profile on each GLB.
// Inverse bind matrices also undo meshopt's position quantization transform.
export function readSole(mesh:THREE.SkinnedMesh,bone:THREE.Bone):Sole {
  const geo=mesh.geometry;
  let known=shoeCache.get(geo);
  if(!known)shoeCache.set(geo,known=new Map());
  const id=mesh.skeleton.bones.indexOf(bone);
  const prior=known.get(id);
  if(prior)return prior;
  const height=new Float32Array(size),roll=new Float32Array(size);
  const {position,skinIndex,uv}=geo.attributes;
  const back=new Float32Array(size),front=new Float32Array(size);
  const shoe=new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[id],mesh.bindMatrix);
  const c=new Float32Array(size),s=new Float32Array(size);
  for(let j=0;j<size;j++){
    c[j]=Math.cos((j-zero)/resolution);
    s[j]=Math.sin((j-zero)/resolution);
  }
  for(let i=0;i<position.count;i++){
    // The coast rigs use rigid skin vertices under the ankle rather than shoes.
    const foot=uv.getY(i)<2/3&&uv.getX(i)<.5;
    if(skinIndex.getX(i)!==id||(!foot&&(uv.getY(i)<2/3||uv.getX(i)<.5||uv.getX(i)>.75)))continue;
    local.fromBufferAttribute(position,i).applyMatrix4(shoe);
    if(local.y>0)continue;
    const pad=local.z<.047?back:front;
    for(let j=0;j<size;j++)pad[j]=Math.max(pad[j],s[j]*local.z-c[j]*local.y);
  }
  for(let j=0;j<size;j++)height[j]=Math.max(back[j],front[j]);
  // Rolling without slipping requires dz / d(pitch) = ankle height.
  for(const dir of [-1,1]){
    for(let i=zero+dir;i>=0&&i<size;i+=dir)
      roll[i]=roll[i-dir]+dir*(height[i]+height[i-dir])/(2*resolution);
  }
  // Rest meshes can point downwards. Find the angle where both heel
  // and forefoot bear weight, then measure pitch from that orientation.
  let flat=zero;
  for(let j=zero-19;j<=zero+3;j++)if(height[j]<height[flat])flat=j;
  const result={height,roll,flat,back,front};
  known.set(id,result);
  return result;
}

interface StepState {
  frame:Float32Array;
  phase:number;
  run:number;
  walk:number;
  distance:number;
  turn:number;
  sit:number;
  drive:number;
  root?:Movement;
}

// Five alternating steps. The second foot begins its swing only when
// the first has taken the load. Angles are fractions of a half-turn.
export function pivotFoot(progress:number,left:boolean){
  const t=5*progress;
  const step=left?2*clamp(Math.floor(t/2),0,2):1+2*clamp(Math.floor((t-1)/2),0,1);
  const from=clamp((step-1)/4,0,1),to=clamp((step+1)/4,0,1);
  const fraction=smoothstep(t,step,step+1);
  return lerp(from,to,fraction);
}

export function makeLeg(mesh:THREE.SkinnedMesh,bones:Bones,side:string,sign:number,scale:BodyScale) {
  const thigh=bones[side+"UpLeg"],shin=bones[side+"Leg"],foot=bones[side+"Foot"];
  const hip=bones.Hips;
  const first=shin.position.length(),second=foot.position.length(),length=first+second;
  const a=shin.position.clone().normalize(),b=foot.position.clone().normalize();
  const sole=readSole(mesh,foot);
  const pivot=new THREE.Vector3(),ankle=new THREE.Vector3();
  const step=footfall();
  const stanceWidth=clamp(Math.abs(thigh.position.x)*1.13,.09,.136);
  const patches:SupportPatch[]=[{x:0,z:0,yaw:0,gap:0},{x:0,z:0,yaw:0,gap:0}];
  let pitch=0,yaw=0,bank=0,recline=0;
  let anchored=false,lockX=0,lockZ=0,lockYaw=0,previousPhase=0,previousFoot=0;
  let releaseX=0,releaseZ=0,releaseYaw=0;
  return {
    patches,length,restHeight:sole.height[sole.flat]+length-thigh.position.y,
    contact({frame,phase,run,walk,distance,turn,root,sit,drive}:StepState){
      footprint(step,frame,phase,run,distance,length);
      const travel=walk*(1-turn);
      pitch=step.roll*travel+(sole.flat-zero)/resolution;
      yaw=sign*lerp(.134,.071,walk);
      // On higher seats the forefoot pivots on the floor, leaving room
      // for the underside of the thigh. A flat sole would pull the knee
      // down through the cushion on short-shinned rigs.
      const chair=smoothstep(sit,.34,.93)*(1-drive);
      // Lift both feet before they reach the pedestal. On standing,
      // reverse the same movement only once the heels have cleared it.
      const rest=footrestHeight(root?.seatId)*smoothstep(sit,.04,.45)*(1-drive);
      let targetHeight=0;
      if(chair>0){
        const seat=((root?.seatHeight??.469)-rest)/scale.y;
        // Let the thigh descend slightly over the padded front edge,
        // keeping the knee clear even for the shortest shin.
        targetHeight=Math.max(seat+.062*length-second,
          Math.min(seat+.072*length-second,sole.height[sole.flat+66]));
        let i=sole.flat;
        const end=sole.flat+66;
        while(i<end&&sole.height[i]<targetHeight)i++;
        const fraction=clamp((targetHeight-sole.height[i-1])/Math.max(.00001,sole.height[i]-sole.height[i-1]),0,1);
        const h=i===sole.flat?i:i-1+fraction;
        pitch=lerp(pitch,(h-zero)/resolution,chair);
      }
      const sample=zero+pitch*resolution,index=Math.floor(sample),blend=sample-index;
      let height=lerp(sole.height[index],sole.height[index+1],blend);
      height+=Math.max(0,targetHeight-sole.height[sole.flat+66])*chair;
      const dz=lerp(sole.roll[index],sole.roll[index+1],blend)-sole.roll[sole.flat];
      const moving=walk>.06;
      let lift=step.lift*walk+turn*walk*.026*(1-step.support);
      const gap=lerp(stanceWidth,.069,travel);
      const x=sign*(gap+step.lateral*travel+.017*sit);
      const z=step.z*travel+.012*sign*(1-walk)*(1-sit)+sit*lerp(length*.496,(root?.footwell?.ankleZ??.551)/scale.z,drive);
      let footX=x,footZ=z;
      if(root){
        const s=Math.sin(root.yaw),c=Math.cos(root.yaw);
        const targetX=root.x+x*scale.x*c+z*scale.z*s;
        const targetZ=root.z-x*scale.x*s+z*scale.z*c;
        const support=phase<=step.stance;
        const canPlant=moving && sit<.125 && !root.lying;
        if(!canPlant || (phase>step.stance+.13 && phase<.96))anchored=false;
        if(canPlant && support && (!anchored || phase<previousPhase)){
          anchored=true;
          lockX=targetX;lockZ=targetZ;lockYaw=yaw+root.yaw;
          if(travel>.43)root.onPlant?.(lockX,lockZ,lockYaw,sign,scale.z);
        }
        // Stay planted through a turn. Release at toe-off, and release
        // implausible anchors when a server correction moves the root.
        if(anchored){
          if(support){
            releaseX=lockX-targetX;
            releaseZ=lockZ-targetZ;
            releaseYaw=lockYaw-root.yaw-yaw;
          }
          const dx=releaseX,dz=releaseZ;
          const error=dx*dx+dz*dz;
          const strength=(1-smoothstep(phase,step.stance,step.stance+.127))*
            smoothstep(walk,.08,.74)*(1-smoothstep(error,.012,.12))*(1-smoothstep(sit,0,.12));
          footX+=strength*(dx*c-dz*s)/scale.x;
          footZ+=strength*(dx*s+dz*c)/scale.z;
          const angle=releaseYaw;
          yaw+=strength*clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.58,.58);
        }
        // Sample separate contact levels on slopes. Limit the vertical
        // correction at curbs so a trailing foot cannot pull the hip down.
        bank=0;
        if(root.groundAt && sit<.001){
          // Project both sole axes through the resident's actual X/Z scale.
          // Include ankle travel as the weight rolls from heel to toe.
          const sy=Math.sin(yaw),cy=Math.cos(yaw);
          const fx=c*sy*scale.x+s*cy*scale.z,fz=-s*sy*scale.x+c*cy*scale.z;
          const rx=c*cy*scale.x-s*sy*scale.z,rz=-s*cy*scale.x-c*sy*scale.z;
          const px=root.x+c*footX*scale.x+s*footZ*scale.z+fx*dz*step.support;
          const pz=root.z-s*footX*scale.x+c*footZ*scale.z+fz*dz*step.support;
          const level=root.groundAt(px,pz);
          const offset=clamp((level-root.y)/scale.y,-.16,.18);
          let response=.35;
          if(root.onPlant||Math.abs(offset)>.00005||Math.abs(previousFoot)>.00005){
            const right=root.groundAt(px+rx*.056,pz+rz*.056)-level;
            const left=root.groundAt(px-rx*.056,pz-rz*.056)-level;
            const toe=root.groundAt(px+fx*.144,pz+fz*.144)-level;
            const heel=root.groundAt(px-fx*.063,pz-fz*.063)-level;
            // Opposite slopes agree on a ramp but disagree on a kerb.
            // Reject a step discontinuity instead of tipping the shoe into it.
            const kink=Math.max(Math.abs(right+left),Math.abs((toe*7+heel*16)/23));
            const ramp=1-smoothstep(kink,.0018,.007);
            const weight=ramp*(1-smoothstep(lift,.018,.116));
            const across=weight*clamp((right-left)/(.112*scale.y),-.21,.21);
            const along=weight*clamp((toe-heel)/(.207*scale.y),-.25,.25);
            if(Math.abs(offset-previousFoot)<.024)response+=.65*ramp;
            // Rotate the fitted sole normal onto the local ground normal
            // without changing the mocap roll angle in the tangent plane.
            const norm=Math.hypot(1,across,along);
            pitch=Math.asin(clamp(Math.sin(pitch)*norm/Math.hypot(1,along),-1,1))-Math.atan(along);
            bank=Math.atan2(across,Math.cos(pitch)-along*Math.sin(pitch));
            height*=norm;
          }
          previousFoot=lerp(previousFoot,offset,response);
        }else previousFoot=0;
      }
      if(root?.lying)pitch+=root.lying*.788;
      previousPhase=phase;
      let roll=lerp(dz*step.support,Math.min(.036,dz),chair);
      if(root?.chairTurn!=null){
        const u=root.chairTurn;
        // Work from the absolute bearing so the stance foot stays fixed
        // on the sand while the pelvis rotates independently above it.
        const bearing=Math.PI*(1-pivotFoot(u,sign>0))-root.yaw;
        const weight=smoothstep(u,0,.08);
        const swing=sign>0?0:1;
        const wave=Math.sin(Math.PI*clamp((5*u-swing)%2,0,1));
        const span=sign*stanceWidth;
        footX=lerp(footX,span*Math.cos(bearing),weight);
        footZ=lerp(footZ,-span*Math.sin(bearing),weight);
        yaw=lerp(yaw,bearing+.13*sign,weight);
        roll*=1-weight;
        pitch=lerp(pitch,(sole.flat-zero)/resolution,weight);
        height=lerp(height,sole.height[sole.flat],weight);
        lift=lerp(lift,.064*wave*wave,weight);
        anchored=false;
      }
      ankle.set(footX+Math.sin(yaw)*roll,height+lift+previousFoot+(rest+drive*(root?.footwell?.height??0))/scale.y,
        footZ+Math.cos(yaw)*roll);
      const lounge=recline=root?.lounge??0;
      if(lounge){
        // Lift heels first, then slide the calf support out underneath.
        const raise=smoothstep(lounge,0,.72);
        ankle.z=lerp(ankle.z,length*1.011,lounge);
        ankle.y=lerp(ankle.y,((root?.seatHeight??.418)+.061)/scale.y,raise)+.045*Math.sin(Math.PI*lounge);
        pitch=lerp(pitch,-1.16,raise);
      }
      // Split the pressure footprint. At toe-off the heel may be
      // several centimetres above the ground even with a planted toe.
      const angle=pitch-(sole.flat-zero)/resolution;
      const cy=Math.cos(yaw),sy=Math.sin(yaw),ca=Math.cos(angle),sa=Math.sin(angle);
      for(let i=0;i<2;i++){
        const pad=patches[i],support=i?sole.front:sole.back;
        const z=(i?.119:-.012)*ca-sole.height[sole.flat]*sa;
        pad.x=(ankle.x+z*sy)*scale.x;
        pad.z=(ankle.z+z*cy)*scale.z;
        pad.yaw=yaw;
        pad.gap=Math.max(0,(height+lift-lerp(support[index],support[index+1],blend))*scale.y);
      }
      pivot.copy(thigh.position).applyQuaternion(hip.quaternion);
      const xDist=ankle.x-pivot.x-hip.position.x,zDist=ankle.z-pivot.z-hip.position.z;
      return ankle.y-pivot.y+Math.sqrt(Math.max(.001,(length-.0017)**2-xDist*xDist-zDist*zDist));
    },
    pose(){
      pivot.add(hip.position);
      local.subVectors(ankle,pivot);
      const distance=clamp(local.length(),.05,length-.0001);
      local.normalize();
      const along=(first*first-second*second+distance*distance)/(2*distance);
      // Aim the kneecap between the pelvis and the planted toes on turns.
      const hipYaw=hip.rotation.y;
      normal.copy(forward).applyAxisAngle(up,yaw*.68+hipYaw*.32);
      // The forward axis becomes nearly parallel to the extended leg.
      // Keep the bend plane vertical as the footrest comes up.
      if(recline)normal.lerp(up,recline);
      normal.addScaledVector(local,-normal.dot(local)).normalize();
      hinge.copy(local).multiplyScalar(along).addScaledVector(normal,Math.sqrt(Math.max(0,first*first-along*along)));
      upperRotation.setFromUnitVectors(a,bend.copy(hinge).normalize());
      lowerRotation.setFromUnitVectors(b,bend.copy(local).multiplyScalar(distance).sub(hinge).normalize());
      thigh.quaternion.copy(hip.quaternion).invert().multiply(upperRotation);
      shin.quaternion.copy(upperRotation).invert().multiply(lowerRotation);
      foot.rotation.set(pitch,yaw,bank,"YXZ");
      foot.quaternion.premultiply(upperRotation.copy(lowerRotation).invert());
    }
  };
}

