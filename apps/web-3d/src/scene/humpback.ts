import {Loft,contour} from "./loft";
import * as THREE from "three";
import type { MacroWeather } from "@eden/shared";
import { getOceanWaveHeight } from "./worldPhysics";
import { randomStream, TAU, type XYZ } from "./geometry";

const {lerp,smoothstep}=THREE.MathUtils;
export const BREATH_INTERVAL=34;
export const BLOW_AT=8.08;

// The pod follows the outside shelf, beyond the islands and the shipping lanes.
// Distance along the spine is in metres, not a percentage of the animation clip.
export function podPosition(time:number,index:number,weather:MacroWeather){
  const a=(time-index*4.18)*.043;
  const r=63+index*9.6;
  const x=-53+r*Math.sin(a),z=361+(r-10)*Math.cos(a);
  const yaw=Math.atan2(r*Math.cos(a),-(r-10)*Math.sin(a));
  const phase=((time+5.5-index*11.5)%BREATH_INTERVAL+BREATH_INTERVAL)%BREATH_INTERVAL;
  const size=index?.758:1;
  const crest=getOceanWaveHeight(x,z,time,weather);
  const y=-.7+depth(phase)*size+crest*.64*smoothstep(depth(phase),-2.8,-.98);
  return {x,y,z,yaw,phase,size};
}

function depth(t:number){
  const p=(t+BREATH_INTERVAL)%BREATH_INTERVAL;
  const rise=smoothstep(p,.24,8.2);
  const dive=smoothstep(p,11.9,21.5);
  return -10.01+9.2*(rise-dive)-1.72*Math.sin(Math.PI*smoothstep(p,20,34))**2;
}

export const jointCount=33;
export function whaleBones(){
  return Array.from({length:jointCount},()=>new THREE.Matrix4());
}

const shift=new THREE.Vector3(),point=new THREE.Vector3(),arm=new THREE.Vector3();
const euler=new THREE.Euler();

/** Integrate unit-length tangent vectors outward from the thorax. A change of
 * pitch travels down the animal instead of hinging its entire body at once. */
export function swimStroke(matrices:THREE.Matrix4[],time:number,phase:number){
  const diving=smoothstep(phase,11.64,14.6)*(1-smoothstep(phase,16,19.1));
  const cruising=1-smoothstep(phase,3.6,8.4)+smoothstep(phase,14.8,19.5);
  const roll=.047*Math.sin(time*1.13)+.106*Math.cos(time*.39)*cruising;
  for(const dir of [-1,1]){
    point.set(0,0,0);
    arm.set(0,0,0);
    for(let i=0;i<=16;i++){
      const z=dir*i*.5;
      const rear=smoothstep(-z,.51,7.02);
      const delay=phase+THREE.MathUtils.clamp(z,-6,3.42)*.24;
      const climb=Math.atan2(depth(delay+.3)-depth(delay-.3),1.677);
      const beat=time*1.227+Math.min(z,1.2)*.483;
      const push=(.044+.458*rear)*(.18+.82*cruising);
      const pitch=climb*.84+Math.sin(beat)*push-diving*(.452*rear+.298*smoothstep(-z,.23,3.21));
      const bank=roll+rear*.13*Math.cos(beat);
      const azimuth=-.016*z+.037*rear*Math.sin(time*.865+z*.63);
      const matrix=matrices[16+dir*i].makeRotationFromEuler(euler.set(-pitch,azimuth,bank,"YXZ"));
      shift.set(0,0,dir*.25).applyMatrix4(matrix);
      if(i>0)point.add(arm).add(shift);
      arm.copy(shift);
      matrix.setPosition(shift.multiplyScalar(-2*i).add(point));
    }
  }
}

// z, half-beam, upper and lower contours, lateral lip line.
const sections=[
  [-6.72,.032,.036,-.047,-.01],[-6.52,.21,.21,-.19,.009],
  [-6.13,.264,.377,-.35,.01],[-5.39,.243,.482,-.49,.04],[-4.4,.39,.616,-.634,.08],
  [-3.21,.663,.92,-.812,.1],[-2.46,.842,1.085,-1.051,.08],[-1.4,1.147,1.267,-1.31,.03],
  [0,1.422,1.382,-1.48,.026],[1.8,1.492,1.437,-1.459,.026],[2.85,1.429,1.336,-1.27,.083],
  [3.69,1.264,1.09,-1.113,.206],[4.65,1.018,.829,-.865,.264],
  [5.68,.697,.716,-.54,.284],[6.147,.459,.655,-.24,.268],[6.461,.217,.518,.074,.251],
  [6.55,.007,.308,.255,.274],
];
const flipper=[
  [0,1.09,1.985,.492,.18],[.133,1.648,1.731,.511,.25],
  [.328,2.176,1.103,.504,.193],[.482,2.8,.75,.53,.16],
  [.68,3.455,.158,.382,.126],[.857,3.99,-.482,.228,.076],
  [.964,4.268,-.898,.147,.049],[1,4.358,-1.113,.007,.009],
];
const tail=[
  [0,-6.095,.453,.24],[.073,-6.219,.584,.165],[.261,-6.238,.687,.129],
  [.475,-6.374,.629,.096],[.723,-6.652,.508,.067],[.9,-6.988,.361,.035],
  [.975,-7.294,.208,.017],[1,-7.564,.005,.003],
];

function head(z:number,a:number):XYZ{
  const width=contour(sections,z,1),s=Math.cos(a),lip=contour(sections,z,4);
  const jaw=Math.abs(s)**(1-.19*smoothstep(z,2.1,3.2));
  const upper=contour(sections,z,2);
  const end=s>=0?upper:contour(sections,z,3);
  const pleats=s<0?Math.pow(.5+.5*Math.cos(a*62),4)*.031*
    smoothstep(z,-2.8,.36)*(1-smoothstep(z,5.92,6.539))*smoothstep(-s,.07,.3):0;
  const ridge=.081*smoothstep(z,2.141,3.472)*smoothstep(s,.973,1)*(1-smoothstep(z,5.98,6.49));
  const crease=smoothstep(z,2.15,2.81)*.052*(1-smoothstep(Math.abs(s),.001,.097));
  const x=Math.sin(a)*(width+pleats-crease);
  const y=lerp(lip,end,jaw)+ridge-pleats;
  return [x,y,z];
}

export function whaleGeometry(){
  const model=new Loft();
  const rng=randomStream(38473732);
  model.surface(178,128,(f,g)=>{
    const z=lerp(-6.72,6.55,f),angle=TAU*g;
    model.vertex(...head(z,angle),Math.sin(angle),Math.cos(angle),0);
  });
  // The tapered dorsal fin starts at the rear of the hump.
  const dorsal=[[0,-2.721,.616,.17,.88],[.39,-2.747,.397,.143,1.166],
    [.795,-2.802,.183,.082,1.37],[1,-3.06,.006,.009,1.483]];
  model.surface(24,22,(t,q)=>{
    model.vertex(Math.cos(TAU*q)*contour(dorsal,t,3),contour(dorsal,t,4),
      contour(dorsal,t,1)+Math.sin(TAU*q)*contour(dorsal,t,2),t,q,1);
  });
  for(const sign of [-1,1]){
    model.surface(62,30,(t,q)=>{
      const a=TAU*q,s=Math.cos(a);
      const scallops=.057*(Math.cos(64*t)+.3*Math.cos(153*t))*
        smoothstep(t,.083,.29)*(1-smoothstep(t,.839,.966))*smoothstep(s,.55,1);
      const x=contour(flipper,t,1)+.615*t,z=contour(flipper,t,2)+contour(flipper,t,3)*s;
      model.vertex(sign*x,-.574-.694*t+.123*Math.sin(t*4)+
        Math.sin(a)*contour(flipper,t,4)+s*.119*(1-t*t),z+scallops,t,s,2,t);
    },sign<0);
    model.surface(74,32,(t,q)=>{
      const a=TAU*q,s=Math.cos(a);
      const serrated=.029*(Math.sin(t*95)+.58*Math.cos(t*212))*smoothstep(-s,.72,1)*Math.sin(Math.PI*t);
      model.vertex(sign*t*2.338,.187*t*t+Math.sin(a)*contour(tail,t,3)+.111*s*t,
        contour(tail,t,1)+s*contour(tail,t,2)+serrated,t,s,3);
    },sign<0);
    const eye=head(2.487,Math.PI/2);
    model.bump([sign*(eye[0]-.046),.119,eye[2]],[.107,.134,.213],1,16);
    model.bump([sign*(eye[0]+.039),.119,eye[2]],[.043,.061,.095],4,18);
    model.bump([sign*(eye[0]+.061),.121,eye[2]],[.027,.044,.061],5,16);
    for(let i=0;i<9;i++){
      const z=3.36+.367*i;
      const p=head(z,sign*(.576+rng()*.451));
      const r=rng()*.057+.059;
      model.bump(p,[r,r*.926,r*1.107],1,10);
      if(i>5)model.bump([p[0]+sign*r*.61,p[1]+r*.61,z],[r*.46,r*.41,r*.45],6);
    }
    for(let i=0;i<6;i++){
      const p=head(4.81+i*.319,sign*(1.797+rng()*.21));
      model.bump(p,[.083,.075,.079],1,10);
      model.bump([p[0]+sign*.059,p[1]-.036,p[2]],[.04,.049,.05],6);
    }
    for(let i=0;i<5;i++){
      const p=head(2.81-.037*i,sign*(.061+i*.0226));
      model.bump(p,[.041,.014,.073],5);
    }
  }
  for(let i=0;i<7;i++){
    const z=3.445+i*.447;
    model.bump(head(z,0),[.094,.064,.132],1,10);
  }
  return model.build();
}
