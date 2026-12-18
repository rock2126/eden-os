import {useMemo} from "react";
import {BlendFunction,Effect,EffectAttribute} from "postprocessing";
import {useFrame} from "@react-three/fiber";
import {Uniform} from "three";

export const opticalFocus={distance:0};

// A physical focus distance in metres. Blur only behind the subject,
// rejecting nearer silhouettes on every tap so a passing racket, front
// hand, eyelash or ball stays sharp against trees and bright windows.
function aperture(mobile:boolean){
  const taps=mobile?9:17;
  return `
  uniform float subjectDistance;
  void mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){
    float z=-getViewZ(depth);
    float f=max(.4,subjectDistance);
    float aperture=min(.010,.0165/f)*smoothstep(.46,1.,f)*(1.-smoothstep(4.5,12.,f));
    float rack=smoothstep(.97,2.211,f);
    float zone=mix(.194,.64,rack);
    float radius=aperture*max(0.,1.-(f+zone)/z);
    vec3 scene=inputColor.rgb;
    if(radius>.44*texelSize.y){
      vec2 disc=radius*vec2(1./aspect,1.);
      vec2 d=vec2(.839,.544);
      vec3 sum=scene;
      float total=1.;
      for(int i=0;i<${taps};i++){
        d=mat2(-.737369,.67549,-.67549,-.737369)*d;
        float r=sqrt((float(i)+.51)/${taps}.);
        vec2 coord=uv+disc*d*r;
        float other=-getViewZ(readDepth(coord));
        float reject=smoothstep(f+zone*.68,f+zone*2.12,other);
        vec3 c=texture2D(inputBuffer,coord).rgb;
        float w=reject*(1.+.38*clamp(dot(c,vec3(.22,.59,.19))-.38,0.,2.));
        sum+=c*w;
        total+=w;
      }
      scene=mix(inputColor.rgb,sum/total,smoothstep(.44,1.35,radius*resolution.y));
    }
    float Y=dot(scene,vec3(.2126,.7152,.0722));
    float warm=smoothstep(.105,.936,Y);
    scene*=mix(vec3(.981,1.008,1.035),vec3(1.079,1.018,.954),warm);
    float edge=dot(uv-.5,uv-.5);
    scene*=1.025-.31*edge*edge;
    outputColor=vec4(scene,inputColor.a);
  }`;
}

export function CinematicLens({mobile}:{mobile:boolean}){
  const focus=useMemo(()=>new Uniform(2.8),[]);
  const effect=useMemo(()=>new Effect("EdenLens",aperture(mobile),{
    attributes:EffectAttribute.DEPTH|EffectAttribute.CONVOLUTION,
    blendFunction:BlendFunction.NORMAL,
    uniforms:new Map([["subjectDistance",focus]]),
  }),[mobile,focus]);
  useFrame(()=>{focus.value=opticalFocus.distance});
  return <primitive object={effect}/>;
}
