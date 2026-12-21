import {createContext,useContext,useEffect,useMemo,type ReactNode} from "react";
import {useFrame,useLoader,useThree} from "@react-three/fiber";
import {TextureLoader} from "three";
import {useAtmosphere} from "../Atmosphere";
import {atlasNames,palette,type Palette} from "./pigment";

const paths=atlasNames.map(name=>"/anime/"+name+".webp");
// All the sheets live on this origin. Let the browser share the same
// decoded image with the CSS avatar (a CORS-mode image is a separate
// cache entry). Keep this loader private to the local atlas URLs.
class IllustrationLoader extends TextureLoader {
  constructor(){
    super();
    delete (this as {crossOrigin?:string}).crossOrigin;
  }
}
const Context=createContext<Palette|null>(null);
export function useArt(){
  const art=useContext(Context);
  if(!art)throw new Error("Missing illustration palette");
  return art;
}

// TextureLoader caches the same group of atlases across family and world
// cameras. Separate uniforms keep the family studio in daylight at night.
export function Illustration({children,studio=false}:{children:ReactNode;studio?:boolean}){
  const maps=useLoader(IllustrationLoader,paths);
  const gl=useThree(s=>s.gl);
  const art=useMemo(()=>palette(maps,gl.getContext().getContextAttributes()?.antialias),[maps,gl]);
  const light=useAtmosphere();
  useEffect(()=>()=>art.dispose(),[art]);
  useFrame(({clock,camera})=>{
    if(!studio)art.apply(light);
    art.u.time.value=clock.elapsedTime;
    art.u.immersed.value=Number(!studio&&camera.position.y<-.75);
  });
  return <Context.Provider value={art}>{children}</Context.Provider>;
}
