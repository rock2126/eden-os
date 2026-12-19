import * as THREE from "three";
import { Loft, contour } from "./loft";
import { TAU } from "./geometry";

// Length, breadth and depth are fractions of total length from caudal tip
// to mouth. The same yellowtail mesh is used for free swimmers and the catch.
export const species=["银鲹","黄尾笛鲷","蝶鱼","海金鱼","角蝶鱼","蓝倒吊"] as const;
const profiles=[
  [.362,.084,.136,.153,.114,.21],[.317,.074,.133,.15,.142,.23],
  [.315,.095,.267,.146,.31,.53],[.351,.073,.176,.185,.147,.317],
  [.333,.074,.252,.167,.223,.367],[.294,.08,.224,.168,.204,.358]
];
export function fishGeometry(kind:number,simple=false){
  const [eyeZ,thick,deep,fork,sail,frill]=profiles[kind];
  const disk=kind===2||kind===4;
  const rows=[[-.342,.011,.037,.007],[-.298,.218,.218,.01],[-.236,.368,.351,.0],
    [-.107,.684,.686,-.01],[.087,.93,1,.001],[.193,1,.963,.0],
    [.319,.83,.721,.0],[.411,.534,.379,-.026],[.493,.188,.102,-.026],
    [.509,.007,.011,-.021]];
  const model=new Loft();
  const width=(z:number)=>contour(rows,z,1)*thick;
  const height=(z:number)=>contour(rows,z,2)*deep;
  model.surface(simple?17:31,simple?10:16,(t,q)=>{
    const a=q*TAU,z=-.342+.851*t,yOffset=contour(rows,z,3);
    const x=width(z)*Math.sin(a),y=height(z)*Math.cos(a);
    model.vertex(x,y+yOffset,z,Math.sin(a),Math.cos(a),0);
  });
  const finSteps=simple?5:9;
  // Forked caudal fin, swept leading edges and delicate rays.
  model.surface(simple?10:17,finSteps,(t,q)=>{
    const b=2*t-1;
    const r=Math.abs(b),a=q*TAU;
    const bend=disk?.058:.135;
    const end=-.5+(1-Math.pow(r,1.43))*bend;
    const start=-.273-.22*r**1.66;
    const z=THREE.MathUtils.lerp(end,start,.5+.5*Math.sin(a));
    model.vertex(Math.cos(a)*(.002+.014*(1-r)),fork*b,z,t,Math.sin(a),1);
  });
  for(const side of [-1,1]){
    const crest=side===1;
    model.surface(simple?11:18,finSteps,(t,q)=>{
      const a=TAU*q;
      const z=-.248+t*(crest?.524:.361);
      const high=crest?sail:frill*.38;
      const lift=Math.sin(Math.PI*t)**.694*Math.pow(t,.916)*high;
      const thread=kind===4&&crest?t**3.917*Math.sin(t*Math.PI)**.36:0;
      const edge=.5+.5*Math.sin(a);
      model.vertex(Math.cos(a)*(.0034+.015*(1-edge)),
        side*(height(z)*.933-.014+(lift+.542*thread)*edge),z-(lift*frill+.61*thread)*edge,t,edge,2);
    },side===1);
    if(!simple)model.surface(8,6,(t,q)=>{
      const a=TAU*q;
      model.vertex(side*(thick*(.87+.532*t)+Math.cos(a)*.005),-.028-.091*t+
        Math.sin(a)*.049*(1-t*t),.226-.213*t,t,Math.sin(a),3,t);
    },side<0);
    const eyeR=disk?.036:kind===3?.033:.023;
    const ex=width(eyeZ);
    const ey=height(eyeZ)*.236;
    model.bump([side*(ex-.003),ey,eyeZ],[.012,eyeR,eyeR*1.06],4,simple?6:9);
    model.bump([side*(ex+.004),ey,eyeZ],[.014,eyeR*.734,eyeR*.732],5,simple?5:8);
  }
  const geo=model.build();
  const color=new THREE.Color(),rgb=[];
  const surface=geo.attributes.surface;
  for(let i=0;i<surface.count;i++){
    const part=surface.getZ(i);
    if(part===0)color.set("#334d5e").lerp(new THREE.Color("#d9dfce"),THREE.MathUtils.smoothstep(-surface.getY(i),-.66,.361));
    else color.set(part===4?"#e5ba71":part===5?"#111514":"#7b8f83");
    rgb.push(color.r,color.g,color.b);
  }
  geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
  return geo;
}
