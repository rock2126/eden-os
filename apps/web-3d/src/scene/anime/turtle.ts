import * as T from "three";
import {reefFloor} from "../reef";
import {Forms,Swatch as S,TAU,type Point} from "./forms";
import type {Palette} from "./pigment";

const {sin,cos,PI}=Math;
function rounded(g:Forms,at:Point,r:Point,material:S,tint:number,m=20,n=10){
  const base=g.count;
  for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
    const a=TAU*i/m,b=(j/n-.5)*PI;
    const x=sin(a)*cos(b),z=cos(a)*cos(b),y=sin(b);
    const taper=material===S.Shell?.934+.155*z:1;
    const height=material===S.Shell&&y<0?y*.37:y;
    g.vertex([at[0]+r[0]*x*taper,at[1]+r[1]*height,at[2]+r[2]*z],
      [x/r[0],y/r[1],z/r[2]],material,tint,.5+.489*x,.5+.489*z);
    if(!i||!j)continue;
    const k=base+j*(m+1)+i;
    g.tri(k-m-2,k-m-1,k);g.tri(k-m-2,k,k-1);
  }
}

function carapace(g:Forms){
  rounded(g,[0,-.024,0],[.231,.063,.319],S.Fabric,0xe6d793);
  rounded(g,[0,.006,0],[.257,.149,.342],S.Shell,0xfff9d1,32,16);
  rounded(g,[0,.007,.32],[.074,.056,.151],S.Scaly,0xb8c79d);
  // Carry the scales down the brow and across the beak on one surface.
  const start=g.count;
  for(let j=0;j<=18;j++)for(let i=0;i<=32;i++){
    const a=TAU*i/32,b=PI*(j/18-.5),x=sin(a)*cos(b),y=sin(b),z=cos(a)*cos(b);
    const jaw=T.MathUtils.smoothstep(-y,.18,.82);
    const beak=.019*Math.max(0,z)*Math.exp(-((y+.376)**2)*9);
    g.vertex([.082*x*(1-.17*jaw),.034+.081*y,.429+.097*z+beak],
      [x,y,z],S.Scaly,0xffedac,.5+.46*x,.5+.43*z+.059*y,.92+.08*y);
    if(i&&j){
      const k=start+j*33+i;
      g.tri(k-34,k-33,k);g.tri(k-34,k,k-1);
    }
  }
  for(const k of [-1,1]){
    rounded(g,[k*.069,.064,.468],[.016,.016,.021],S.Paint,0x202738,10,6);
    rounded(g,[k*.078,.071,.478],[.004,.005,.006],S.Lamp,0xfffef2,7,4);
    rounded(g,[k*.135,-.014,-.284],[.069,.026,.122],S.Scaly,0xe6da9a);
    g.tube([0,-.011,.53],[k*.061,-.003,.506],.0026,0x473b33,.0019,5);
  }
}

function paddle(){
  const g=new Forms(),m=12,n=17;
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
    const t=i/n,a=j/m*TAU;
    const r=.008+.067*sin(PI*(.134+t*.861));
    const x=.363*t,y=.021*sin(PI*t)+cos(a)*r*.37;
    const z=-.169*t*t+sin(a)*r*1.24;
    g.vertex([x,y,z],[t*.28,cos(a),sin(a)],S.Scaly,0xdfe4a9,.041+t*.917,.5+.47*sin(a));
    const k=i*(m+1)+j;
    if(i&&j){g.tri(k-m-2,k-m-1,k);g.tri(k-m-2,k,k-1)}
  }
  return g.geometry();
}

export function turtlePose(time:number){
  const a=.207*time+.0166*sin(1.29*time),depth=sin(time*.58);
  const x=-11.88+3.535*sin(a),z=63.13+2.76*cos(a);
  const y=Math.max(reefFloor(x,z)+.519,-2.684+.372*depth);
  return {x,y,z,yaw:Math.atan2(3.535*cos(a),-2.76*sin(a)),pitch:-.18*cos(time*.58),roll:.105*sin(2*a)};
}

export function turtle(art:Palette){
  const g=new Forms();carapace(g);
  const body=g.mesh(art.solid,"绿海龟"),fin=paddle();
  const flippers=[-1,1].map(side=>{
    const joint=new T.Group();
    joint.position.set(side*.177,-.014,.178);joint.scale.x=side;
    const mesh=new T.Mesh(fin,art.solid);
    joint.add(mesh);body.add(joint);
    return joint;
  });
  body.traverse(o=>o.layers.enable(9));
  return {body,swim(t:number){
    const p=turtlePose(t);
    body.position.set(p.x,p.y,p.z);
    body.rotation.set(p.pitch,p.yaw,p.roll,"YXZ");
    flippers.forEach((joint,i)=>{
      const phase=t*2.573+.157*i;
      joint.rotation.set(.283*cos(phase),.261+.382*sin(phase),.69*cos(phase)-.118,"YZX");
      joint.children[0].rotation.y=.136+.238*sin(phase-.38);
    });
  }};
}
