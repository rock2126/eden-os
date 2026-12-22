import {memo,useMemo} from "react";
import {Forms,Swatch as S} from "./anime/forms";
import {tree} from "./anime/architecture";
import {useArt} from "./anime/Illustration";
import {useDrawing} from "./anime/drawing";
export type Tree=[x:number,y:number,z:number,scale:number];
type Species="pine"|"oak"|"palm"|"bush";

export const Trees=memo(function Trees({trees,type}:{trees:Tree[];type:Species}){
  const art=useArt();
  const mesh=useMemo(()=>{
    const g=new Forms();
    trees.forEach(([x,y,z,size],i)=>{
      const leaf=type==="palm"?S.Palm:type==="pine"?S.Pine:type==="oak"?i%5?S.Shade:S.Cherry:
        i%3===0?S.Hydrangea:i%3===1?S.Citrus:S.Bougainvillea;
      tree(g,leaf,x,y,z,size*(type==="bush"?.866:type==="palm"?7.63:5.82));
    });
    const treesMesh=g.mesh(art.solid,"绿化");
    treesMesh.userData.trunks=g.trunks;
    return treesMesh;
  },[trees,type,art]);
  useDrawing(mesh);
  return <primitive object={mesh}/>;
});
