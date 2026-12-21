import * as T from "three";
import {useEffect} from "react";
import type {Palette} from "./pigment";
import {Forms} from "./forms";

type Build=(g:Forms,p:Forms,shadow:Forms)=>void;

export function drawing(art:Palette,build:Build,name:string){
  const group=new T.Group();
  group.name=name;
  const forms=[new Forms(),new Forms(),new Forms()] as const;
  build(...forms);
  forms.forEach((f,i)=>{
    if(f.count)group.add(f.mesh(i===2?art.shade:art.solid,name+"/"+i));
  });
  return group;
}

export function useDrawing(scene:T.Object3D){
  useEffect(()=>()=>scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()}),[scene]);
}

