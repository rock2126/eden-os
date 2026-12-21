import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {windFarm} from "./shore";
import {Forms,TAU,type Point} from "./forms";
import {useArt} from "./Illustration";

function blades(){
  const g=new Forms();
  g.tube([0,0,-.193],[0,0,.422],.573,0xf5fcff,.38,12);
  g.tube([0,0,.421],[0,0,.623],.376,0xec6e48,.088,12);
  for(let j=0;j<3;j++){
    const a=TAU*j/3;
    const at=(r:number,w:number,h:number):Point=>[r*Math.cos(a)-w*Math.sin(a),r*Math.sin(a)+w*Math.cos(a),h];
    for(const [d,e,w1,w2] of [[.52,1.92,.163,.459],[1.92,7.531,.459,.158],[7.531,8.724,.158,.064]]){
      const color=d>7?0xee6b52:0xf3fbff;
      g.quad(at(d,w1,.086),at(e,w2,.086),at(e,-w2,-.065),at(d,-w1,-.065),undefined,color);
      g.quad(at(d,-w1,-.065),at(e,-w2,-.065),at(e,-w2,.055),at(d,-w1,.055),undefined,0x9eb8cd);
    }
  }
  return g.geometry();
}

export function WindFarm(){
  const asset=useMemo(blades,[]);
  const instance=useRef<T.InstancedMesh>(null);
  const art=useArt();
  const matrix=useMemo(()=>new T.Matrix4(),[]);
  const angle=useRef(0);
  useFrame(({camera},dt)=>{
    const turbine=instance.current;
    if(!turbine)return;
    angle.current-=Math.min(.1,dt)*(.541+.652*art.u.rain.value);
    turbine.visible=camera.position.x> -225;
    if(!turbine.visible)return;
    windFarm.forEach(({x,y,z},i)=>{
      matrix.makeRotationZ(angle.current*(1+i*.034)+i*.913).setPosition(x,y+18.276,z+1.11);
      turbine.setMatrixAt(i,matrix);
    });
    turbine.instanceMatrix.needsUpdate=true;
  });
  return <instancedMesh name="东岸风车" ref={instance} args={[asset,art.solid,windFarm.length]}/>;
}
