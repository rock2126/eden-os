import {useEffect,useMemo} from "react";
import {BlendFunction,Effect,EffectAttribute,ShaderPass} from "postprocessing";
import {useFrame} from "@react-three/fiber";
import {
  HalfFloatType,LinearMipmapLinearFilter,MathUtils,ShaderMaterial,Texture,
  Uniform,Vector2,Vector4,WebGLRenderTarget,type WebGLRenderer
} from "three";

export const opticalFocus={distance:0};

// Store only the light behind the focal plane. Keep its coverage in A
// so that even a tiny, bright foreground silhouette (a racket string,
// a strand of hair) can never be scattered into the background.
const prefilter=/* glsl */`
  uniform sampler2D inputBuffer,sceneDepth;
  uniform vec2 halfPixel;
  uniform vec4 optics;
  varying vec2 coord;

  vec4 gatherBehind(vec2 p){
    float weight=smoothstep(optics.z,optics.w,texture2D(sceneDepth,p).r);
    vec3 color=texture2D(inputBuffer,p).rgb;
    float luma=dot(color,vec3(.2126,.7152,.0722));
    weight*=1.+.31*clamp(luma-.48,0.,2.);
    return vec4(color,1.)*weight;
  }
  void main(){
    vec2 v=vec2(halfPixel.x,-halfPixel.y);
    gl_FragColor=.25*(gatherBehind(coord+halfPixel)+gatherBehind(coord-halfPixel)
      +gatherBehind(coord+v)+gatherBehind(coord-v));
  }
`;

function aperture(mobile:boolean){
  const taps=mobile?10:21;
  return `
  uniform vec4 optics;
  uniform sampler2D behind;
  void mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){
    float z=-getViewZ(depth);
    float radius=optics.y*max(0.,1.-optics.x/z);
    float pixels=radius*resolution.y;
    vec3 scene=inputColor.rgb;
    if(pixels>.61){
      vec2 disc=radius*vec2(1./aspect,1.);
      // Average a patch of the disk per sample. A point sample for each
      // tap would draw several copies of every thin railing at wide stops.
      float level=clamp(log2(pixels/${mobile?"3.61":"5.04"}),.0,3.);
      vec2 d=vec2(.839,.544);
      vec4 sum=vec4(.0);
      for(int i=0;i<${taps};i++){
        d=mat2(-.737369,.67549,-.67549,-.737369)*d;
        float r=sqrt((float(i)+.51)/${taps}.);
        sum+=textureLod(behind,uv+disc*d*r,level);
      }
      float weight=smoothstep(.61,2.01,pixels)*smoothstep(.0,1.,sum.a);
      scene=mix(scene,sum.rgb/max(sum.a,.0001),weight);
    }
    float Y=dot(scene,vec3(.2126,.7152,.0722));
    float warm=smoothstep(.105,.936,Y);
    scene*=mix(vec3(.981,1.008,1.035),vec3(1.079,1.018,.954),warm);
    float edge=dot(uv-.5,uv-.5);
    scene*=1.025-.31*edge*edge;
    outputColor=vec4(scene,inputColor.a);
  }`;
}

class Lens extends Effect{
  private plate:WebGLRenderTarget;
  private filter:ShaderPass;
  private depth=new Uniform<Texture|null>(null);
  private pixel=new Vector2();
  private settings:Vector4;
  constructor(mobile:boolean){
    const plate=new WebGLRenderTarget(1,1,{
      depthBuffer:false,type:HalfFloatType,generateMipmaps:true,minFilter:LinearMipmapLinearFilter
    });
    const settings=new Vector4();
    super("EdenLens",aperture(mobile),{
      attributes:EffectAttribute.DEPTH|EffectAttribute.CONVOLUTION,
      blendFunction:BlendFunction.NORMAL,
      uniforms:new Map<string,Uniform>([["optics",new Uniform(settings)],["behind",new Uniform(plate.texture)]]),
    });
    this.plate=plate;
    this.settings=settings;
    this.filter=new ShaderPass(new ShaderMaterial({
      depthTest:false,depthWrite:false,toneMapped:false,
      uniforms:{sceneDepth:this.depth,inputBuffer:new Uniform(null),halfPixel:new Uniform(this.pixel),optics:new Uniform(settings)},
      vertexShader:"varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader:prefilter,
    }));
  }
  setDepthTexture(texture:Texture){this.depth.value=texture}
  setSize(width:number,height:number){
    this.plate.setSize(Math.max(1,Math.ceil(width/2)),Math.max(1,Math.ceil(height/2)));
    this.pixel.set(.5/width,.5/height);
  }
  focus(distance:number,near:number,far:number){
    const {smoothstep}=MathUtils;
    const f=Math.max(.4,distance);
    const aperture=Math.min(.010,.0165/f)*smoothstep(f,.46,1)*(1-smoothstep(f,4.5,12));
    const zone=MathUtils.lerp(.194,.64,smoothstep(f,.97,2.211));
    const depth=(z:number)=>(1-near/z)*far/(far-near);
    this.settings.set(f+zone,aperture,depth(f+zone*.56),depth(f+zone*1.35));
  }
  update(renderer:WebGLRenderer,input:WebGLRenderTarget){
    if(!this.depth.value){this.settings.y=0;return;}
    if(this.settings.y*input.height>.61)this.filter.render(renderer,input,this.plate);
  }
  dispose(){
    this.plate.dispose();
    this.filter.dispose();
  }
}

export function CinematicLens({mobile}:{mobile:boolean}){
  const effect=useMemo(()=>new Lens(mobile),[mobile]);
  useEffect(()=>()=>effect.dispose(),[effect]);
  useFrame(({camera})=>effect.focus(opticalFocus.distance,camera.near,camera.far));
  return <primitive object={effect}/>;
}
