import * as THREE from "three";
import {memo,useMemo} from "react";
import {umbrellas} from "./coastLayout";
import {MeshBuilder,TAU,type XYZ} from "./geometry";
import {Surface} from "./Surface";

const linen="#efe6ce", canvas="#f1e6cd", piping="#d6c8a8",teak="#a96638";
const hardwood="#875437", brass="#b59963",graphite="#31312a";

function loungers(){
  const wood=new MeshBuilder(),cloth=new MeshBuilder(),trim=new MeshBuilder();
  for(const [i,{x,y,z,color}] of umbrellas.entries()){
    const h=y+2.536;
    const tone=i%3===2?"#e9dbc2":linen;
    wood.beam([x,y-.25,z],[x,h+.058,z],.031,hardwood);
    wood.beam([x,y+.068,z],[x,y+1.368,z],.038,teak);
    wood.beam([x,y-.014,z],[x,y+.094,z],.146,hardwood);
    for(const [offset,r] of [[1.291,.044],[1.653,.062],[2.408,.083],[2.54,.053]]){
      trim.beam([x,y+offset,z],[x,y+offset+.043,z],r,brass);
    }
    trim.ellipsoid([x,h+.093,z],[.037,.067,.037],brass);
    // Tension follows the radial ribs. Each fabric gore hangs slightly
    // between them. The valance and the vent are separately sewn.
    const sectors=12;
    for(let j=0;j<sectors;j++){
      const a=TAU*j/sectors;
      const panel=j%2===0?color:canvas;
      function top(f:number,r:number,dy=0):XYZ{
        const angle=a+f*TAU/sectors;
        const arc=Math.sin(f*Math.PI);
        const radius=r*(1.735-.051*arc);
        return [x+Math.cos(angle)*radius,h-(.279*r+.248*r*r)-arc*.041*r+dy,z+Math.sin(angle)*radius];
      }
      for(let k=0;k<4;k++){
        const v=k*.25,w=v+.25;
        for(let n=0;n<4;n++){
          const r=.089+n*.22775,t=r+.22775;
          cloth.quad(top(v,r),top(w,r),top(w,t),top(v,t),panel);
        }
        const a0=-.113-.043*Math.sin(Math.PI*v),a1=-.113-.043*Math.sin(Math.PI*w);
        cloth.quad(top(v,1),top(w,1),top(w,1,a1),top(v,1,a0),panel);
        cloth.quad(top(v,1,a0),top(w,1,a1),top(w,1,a1-.011),top(v,1,a0-.011),piping);
        cloth.quad(top(v,.012,.053),top(w,.012,.053),top(w,.23,.021),top(v,.23,.021),panel);
      }
      for(let n=0;n<4;n++){
        const a0=n/4,a1=a0+.25;
        wood.beam(top(0,a0,-.032),top(0,a1,-.032),.011,hardwood,true);
        trim.beam(top(0,a0,.004),top(0,a1,.004),.0032,piping,true);
      }
      wood.beam([x,y+1.677,z],top(0,.52,-.037),.01,teak,true);
      trim.ellipsoid(top(0,1,-.029),[.018,.017,.018],brass);
    }
    for(const side of [-1,1]){
      const cx=x+side*.923;
      const angle=.47+.078*((i+(side+1)/2)%3);
      const heel=z+.282;
      for(const d of [-1,1]){
        const edge=cx+d*.359;
        wood.cushion([edge,y+.292,z+.631],[.068,.097,2.03],.014,teak,undefined,2);
        for(const offset of [-.133,1.411]){
          const base=z+offset;
          wood.beam([edge,y-.046,base],[edge,y+.282,base+.053],.029,hardwood,true);
          trim.beam([edge-.037,y+.291,base],[edge+.037,y+.291,base],.013,brass);
        }
        wood.beam([edge,y+.349,heel],[edge,y+.349+.796*Math.sin(angle),heel-.796*Math.cos(angle)],.022,teak,true);
        trim.beam([edge,y+.31,z-.31],[edge,y+.342+.407*Math.sin(angle),heel-.407*Math.cos(angle)],.012,brass);
      }
      for(let slat=0;slat<17;slat++){
        wood.box([cx,y+.31,z-.32+slat*.119],[.712,.036,.106],slat%4===0?hardwood:teak);
      }
      cloth.cushion([cx,y+.399,heel+.677],[.756,.115,1.348],.043,tone);
      const tilt:[number,number,number]=[angle,0,0];
      const back=(t:number,rise:number):XYZ=>[cx,y+.403+t*Math.sin(angle)+rise*Math.cos(angle),
        heel-t*Math.cos(angle)+rise*Math.sin(angle)];
      cloth.cushion(back(.383,0),[.754,.122,.751],.046,tone,tilt);
      // Piped seam follows both back and seat.
      for(const d of [-1,1]){
        const a=back(.043,.029),b=back(.732,.029);
        a[0]=b[0]=cx+d*.375;
        cloth.beam(a,b,.0046,piping);
        cloth.beam([a[0],y+.425,z+.313],[a[0],y+.425,z+1.592],.0046,piping);
      }
      if(side===1||i%2===1){
        cloth.cushion(back(.579,.092),[.501,.097,.237],.048,canvas,tilt);
        for(const d of [-1,1]){
          const p=back(.579,.094);p[0]+=d*.17;
          cloth.cushion(p,[.025,.099,.239],.012,color,tilt,2);
        }
      }
      if((i+side)%3!==0){
        const z0=z+1.187;
        cloth.cushion([cx,y+.467,z0],[.761,.022,.419],.011,color,undefined,2);
        for(const t of [-1,1])for(const band of [0,.026]){
          cloth.box([cx,y+.479,z0+t*(.147+band)],[.753,.002,.011],linen);
        }
        const edge=cx+side*.38;
        cloth.cushion([edge+side*.015,y+.324,z0],[.021,.283,.419],.01,color,undefined,2);
        for(let k=-14;k<15;k++)
          cloth.box([edge+side*.015,y+.171+.005*Math.sin(k*2.9),z0+k*.014],[.005,.023,.005],piping);
      }
    }
    const desk=z+1.077;
    wood.beam([x,y-.054,desk],[x,y+.435,desk],.044,hardwood);
    wood.beam([x,y-.064,desk],[x,y+.011,desk],.147,teak);
    wood.cushion([x,y+.454,desk],[.462,.043,.474],.021,teak,undefined,2);
    if(i%2===0){
      for(const offset of [-1,1]){
        const u=x+offset*.1,v=desk+offset*.057;
        trim.beam([u,y+.476,v],[u,y+.617,v],.039,offset===1?"#b97738":"#d9a851");
        trim.beam([u,y+.617,v],[u,y+.621,v],.041,linen);
        trim.beam([u,y+.596,v],[u+offset*.042,y+.712,v],.004,offset===1?linen:color);
        trim.ellipsoid([u-offset*.031,y+.625,v],[.025,.024,.006],"#ddad37");
      }
    }else{
      cloth.box([x,y+.486,desk],[.211,.019,.279],hardwood,[0,.12,0]);
      cloth.box([x,y+.503,desk],[.208,.017,.277],linen,[0,.12,0]);
      cloth.box([x,y+.514,desk],[.214,.006,.281],color,[0,.12,0]);
      for(const side of [-1,1])trim.ellipsoid([x+.039*side,y+.53,desk],[.031,.008,.023],graphite);
      trim.beam([x-.067,y+.536,desk],[x+.067,y+.536,desk],.0033,brass);
    }
  }
  return {wood:wood.build(),cloth:cloth.build(),trim:trim.build()};
}

export const SunDeck=memo(function SunDeck(){
  const g=useMemo(loungers,[]);
  return <>
    <mesh geometry={g.wood} receiveShadow castShadow><Surface kind="walnut" roughness={.59}/></mesh>
    <mesh geometry={g.cloth} receiveShadow castShadow><Surface kind="cotton" roughness={.863}
      side={THREE.DoubleSide} bevel={0} span={.46}/></mesh>
    <mesh geometry={g.trim} receiveShadow><Surface kind="steel" metalness={.31} roughness={.413}/></mesh>
  </>;
});
