import {forehand,backhand} from "./strokes";
import {MathUtils,Vector3} from "three";
import type {PlayerFrame} from "./rally";
const {clamp,lerp,smoothstep}=MathUtils;
const {cos,sin,PI}=Math;
const power=(x:number,center:number,width:number)=>Math.exp(-(((x-center)/width)**2));

export interface Step {
  x:number;z:number;lift:number;yaw:number;pitch:number;
}
export function pathAt(p:PlayerFrame,u:number){
  const {prior,next,direction}=p;
  const weight=smoothstep(u,0,1),free=Math.sin(PI*weight);
  const x=lerp(prior.position.x,next.position.x,weight)-
    .51*free*free*clamp((prior.position.x+next.position.x)*.5,-1.72,1.72);
  const z=lerp(prior.position.z,next.position.z,weight)+direction*free*.146;
  return {x,z};
}

// A step changes ONE foot's position. Sample the court coordinate of
// each support rather than sliding two ankle bones below a moving pelvis.
export function plant(p:PlayerFrame,side:number):Step{
  const {direction:d,since,until,prior,next}=p;
  const travel=d*(next.position.x-prior.position.x);
  const recovery=Math.abs(clamp((prior.position.x+next.position.x)*.5,-1.72,1.72));
  const count=2*Math.max(2,Math.ceil((Math.abs(travel)+1.56*recovery+.57)/.731));
  const step=(since+until-.393)/count;
  const u=clamp((since-.17)/step,0,count);
  const first=travel>0?1:-1;
  const start=side===first?0:1;
  const index=Math.min(count-2+start,Math.max(start,start+Math.floor((u-start)/2)*2));
  const f=clamp(u-index,0,1),weight=smoothstep(f,0,1);
  const a=index===start?0:(index-.5)/count;
  const b=index+2>=count?1:(index+1.5)/count;
  const pad=(t:number)=>{
    const q=pathAt(p,t);
    const l=1-smoothstep(t,0,.451),r=smoothstep(t,.566,1);
    const lead=l*prior.hand+r*next.hand;
    const span=Math.abs(pathAt(p,t+.5/count).x-pathAt(p,t-.5/count).x);
    const wide=clamp(.066+span*.528,.246-.087*sin(PI*t),.327);
    return {
      x:q.x+d*side*wide,
      z:q.z+d*(side*lead*.167+.023*side),
      yaw:.187*side-.237*lead,
    };
  };
  const before=pad(a),after=pad(b);
  const slip=sin(PI*f);
  const transfer=power(p.phase,.195,.115);
  const load=power(p.phase,-.195,.205);
  const stride=Math.hypot(after.x-before.x,after.z-before.z);
  return {
    x:(lerp(before.x,after.x,weight)-p.x)*d,
    z:(lerp(before.z,after.z,weight)-p.z)*d,
    yaw:lerp(before.yaw,after.yaw,weight),
    pitch:slip*sin(PI*(.81-f))*.37+(side*p.swing.hand<0?.422*transfer:.105*load),
    lift:slip*slip*(.044+.062*stride),
  };
}

export function strokeShape(p:PlayerFrame){
  const t=p.phase,h=p.swing.hand;
  const ready=power(t,-.398,.304);
  const drive=power(t,.027,.154);
  const finish=power(t,.274,.313);
  const feed=power(t,-.164,.183);
  const ease=1-smoothstep(Math.abs(t),.79,1.04);
  // Start the uncoil in the pelvis. The shoulders, forearm and head
  // follow successively, transferring weight to the forward foot.
  const hip=h*ease*(.483*power(t,.194,.321)-.539*power(t,-.273,.246));
  const turn=h*ease*(.882*power(t,.245,.276)-.96*power(t,-.286,.281))+
    (h<0?.55*power(t,0,.282):0);
  const yaw=hip+(.025*h)*finish;
  return {hip:yaw,turn,lean:.178+.066*feed-.092*finish,
    shift:h*(.063*finish-.062*feed-.04*drive),
    press:.023*ready+.042*feed-.025*drive-.02*finish,ready,drive,finish};
}

// The grip sits 92 mm from the butt. The sweet spot is 435 mm farther
// up the shaft. Both the geometry and the IK target use these distances.
export const sweetSpot=.435;
export function swingAt(p:PlayerFrame,scale:number){
  const t=p.phase,stroke=p.swing,back=stroke.hand<0;
  const keys=back?backhand:forehand;
  const offset=(stroke.impact.y-.875*scale);
  const u=clamp(t,keys[0][0],keys[keys.length-1][0]);
  let i=0;
  while(i+2<keys.length&&u>keys[i+1][0])i++;
  const a=keys[Math.max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[Math.min(i+2,keys.length-1)];
  const width=c[0]-b[0],f=(u-b[0])/width;
  function sample(k:number){
    const m=(c[k]-a[k])/(c[0]-a[0]),n=(d[k]-b[k])/(d[0]-b[0]);
    return lerp(b[k],c[k],f*f*(3-2*f))+width*f*(1-f)*((1-f)*m-f*n);
  }
  const blend=smoothstep(Math.abs(u),.48,.98);
  const grip=new Vector3(sample(1),sample(2)*scale,sample(3));
  // Preserve the full follow-through while meeting each bounce at its own
  // height. A taller player's contact is correspondingly further out.
  grip.y+=power(t,0,.213)*offset;
  grip.x+=power(t,0,.158)*((stroke.impact.x-stroke.position.x)*p.direction-(back?.556:-.839));
  const axis=new Vector3(sample(4),sample(5),sample(6)).normalize();
  const normal=new Vector3(sample(7),sample(8),sample(9));
  normal.addScaledVector(axis,-axis.dot(normal)).normalize();
  return {grip,axis,normal,back,blend,roll:sample(10),brace:sample(11),drive:sample(12),assist:sample(13)};
}
