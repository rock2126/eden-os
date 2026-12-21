import {useMemo} from "react";
import * as T from "three";
import {useArt} from "./Illustration";
import {tones} from "./pigment";

// Reuse the room panels on noticeboards and prints. No photo texture
// creation or image download occurs when a resident moves between floors.
export function Panel({picture}:{picture:number}){
  const art=useArt();
  const uniforms=useMemo(()=>({...art.u,cell:{value:new T.Vector2(picture%2,2-Math.floor(picture/2))}}),[art,picture]);
  return <shaderMaterial uniforms={uniforms} toneMapped={false} side={T.DoubleSide}
    vertexShader={`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
    fragmentShader={`
      ${tones}
      varying vec2 st;uniform vec2 cell;uniform sampler2D rooms;
      void main(){
        vec3 c=texture2D(rooms,(cell+.012+.976*st)/vec2(2.,3.)).rgb;
        gl_FragColor=vec4(mix(hour(c),c,dark*.36),1.);
      }
    `}/>;
}
