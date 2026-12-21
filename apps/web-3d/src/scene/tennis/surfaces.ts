import * as THREE from "three";
import {court} from "./rally";
import {tones,type Palette} from "../anime/pigment";

// Draw line widths in metres. The lines and the physics share the same
// boundaries, even as the camera moves from a baseline to the other end.
function coating(art:Palette,screen:boolean){
  return new THREE.ShaderMaterial({
    uniforms:{...art.u,uCourt:{value:new THREE.Vector4(court.halfLength,court.doubles,court.singles,court.service)}},
    side:THREE.DoubleSide,
    defines:screen?{CURTAIN:1}:{},
    vertexShader:`
      varying vec2 courtXY,st;
      varying vec3 point;
      void main(){
        courtXY=position.xz;
        st=uv;
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }
    `,fragmentShader:`
      ${tones}
      varying vec2 courtXY,st;
      varying vec3 point;
      uniform vec4 uCourt;
      uniform sampler2D pitch;
      float stripe(float x,float radius,float pixel){
        return 1.-smoothstep(radius-.67*pixel,radius+.67*pixel,abs(x));
      }
      void main(){
      #ifdef CURTAIN
        vec3 color=texture2D(pitch,vec2(.012)+st*.474).rgb;
      #else
      vec2 p=abs(courtXY),px=max(fwidth(courtXY),vec2(.0001));
      float base=uCourt.x,side=uCourt.y,singles=uCourt.z,service=uCourt.w;
      float lane=max(p.x-side,p.y-base);
      float outside=smoothstep(-.5*max(px.x,px.y),.5*max(px.x,px.y),lane);
      float greenway=smoothstep(-.058,.058,p.x-singles);
      float edge=stripe(p.x-(side-.025),.025,px.x);
      edge=max(edge,stripe(p.x-singles+.025,.025,px.x));
      edge=max(edge,stripe(p.y-base+.043,.043,px.y));
      edge=max(edge,stripe(p.y-service+.025,.025,px.y)*(1.-smoothstep(singles-px.x,singles,p.x)));
      edge=max(edge,stripe(p.x,.025,px.x)*(1.-smoothstep(service-px.y,service,p.y)+smoothstep(base-.202,base-.18,p.y)));
      vec2 coord=courtXY*.224;
      vec2 uv=abs(fract(coord*.5)*2.-1.)*.47+.014;
      vec3 blue=texture2D(pitch,uv+vec2(0.,.5)).rgb;
      vec3 teal=texture2D(pitch,uv+vec2(.5)).rgb;
      vec3 color=mix(blue,teal,outside);
      color=mix(color,vec3(1.,1.,.96),edge*(1.-outside));
      float wall=min(${court.side.toFixed(2)}-p.x,${court.baseline.toFixed(2)}-p.y);
      float leaves=texture2D(pitch,vec2(.514,.015)+.47*fract(courtXY*.044)).g;
      color*=1.-.106*exp(-4.*p.y)*step(p.x,6.4)-(.46-.283*leaves)*(1.-smoothstep(.0,3.3,wall));
      #endif
      gl_FragColor=vec4(mix(hour(color),color,dark*.68),1.);
      }
    `
  });
}
export const acrylic=(art:Palette)=>coating(art,false);
export const canvasScreen=(art:Palette)=>coating(art,true);

function canvas(w:number,h:number){
  const el=document.createElement("canvas");
  el.width=w;el.height=h;
  const ctx=el.getContext("2d")!;
  const texture=new THREE.CanvasTexture(el);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=8;
  return {texture,ctx};
}

// Mipmaps keep the fine knots in the net from flickering when the lens
// crosses a sideline. Woven wire uses diamonds and metal highlights.
export function meshCloth(diamond:boolean){
  const {texture,ctx:c}=canvas(512,512);
  c.lineCap="round";
  const size=64;
  for(let layer=0;layer<2;layer++){
    c.lineWidth=layer?.96:diamond?4.6:3.75;
    c.strokeStyle=layer?(diamond?"#749087":"#3e4543"):(diamond?"#172b27":"#0f141b");
    c.beginPath();
    for(let i=-8;i<=16;i++){
      const k=i*size-layer;
      if(diamond){
        c.moveTo(k,0);c.lineTo(k+512,512);
        c.moveTo(k,0);c.lineTo(k-512,512);
      }else{
        c.moveTo(k,0);c.lineTo(k,512);
        c.moveTo(0,k);c.lineTo(512,k);
      }
    }
    c.stroke();
  }
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  const material=new THREE.MeshStandardMaterial({
    map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false,roughness:diamond?.584:.877,
    metalness:diamond?.33:0,
  });
  material.forceSinglePass=true;
  material.addEventListener("dispose",()=>texture.dispose());
  return material;
}

export function contactMap(){
  const {texture,ctx}=canvas(128,128);
  const grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,"#ffffff");grad.addColorStop(.31,"#ffffffaa");
  grad.addColorStop(.68,"#ffffff37");grad.addColorStop(1,"#ffffff00");
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  return texture;
}
