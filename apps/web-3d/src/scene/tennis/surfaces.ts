import * as THREE from "three";
import {randomStream} from "../geometry";
import {court} from "./rally";

// Acrylic and silica over asphalt. Paint shares the same geometry and
// granularity as the underlying coat, including the doubles alleys.
export function acrylic(){
  const random=randomStream(21481);
  const n=512,bytes=new Uint8Array(n*n*4);
  for(let i=0;i<bytes.length;i+=4){
    const grain=random(),pore=random()>.96;
    bytes[i]=Math.floor(255*grain);
    bytes[i+1]=Math.floor(255*random());
    bytes[i+2]=Math.floor(255*random());
    bytes[i+3]=pore?243:73;
  }
  const grain=new THREE.DataTexture(bytes,n,n);
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
  grain.generateMipmaps=true;
  grain.magFilter=THREE.LinearFilter;
  grain.minFilter=THREE.LinearMipmapLinearFilter;
  grain.anisotropy=8;
  grain.needsUpdate=true;
  const material=new THREE.MeshStandardMaterial({roughness:.847});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uQuartz={value:grain};
    shader.uniforms.uCourt={value:new THREE.Vector4(court.halfLength,court.doubles,court.singles,court.service)};
    shader.vertexShader="varying vec2 courtXY;\n"+shader.vertexShader
      .replace("#include <begin_vertex>","#include <begin_vertex>\n courtXY=position.xz;");
    shader.fragmentShader=`
      varying vec2 courtXY;
      uniform vec4 uCourt;
      uniform sampler2D uQuartz;
      float stripe(float x,float radius,float pixel) {
        return 1.-smoothstep(radius-.67*pixel,radius+.67*pixel,abs(x));
      }
    `+shader.fragmentShader
    .replace("#include <map_fragment>",`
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
      vec4 grit=texture2D(uQuartz,courtXY*.886);
      float weather=texture2D(uQuartz,courtXY*.009).r-.5;
      float stain=texture2D(uQuartz,courtXY*.00074).g-.5;
      float dapple=texture2D(uQuartz,courtXY*.0711).b-.5;
      float scour=exp(-pow(abs(p.y-base)*.85,2.)-.061*p.x*p.x);
      float wear=clamp((.44+.24*weather+.11*stain+.18*dapple)*scour,0.,1.);
      float band=cos(courtXY.x*3.17)*.009;
      vec3 pool=mix(vec3(.026,.166,.361),vec3(.034,.198,.385),greenway);
      vec3 resin=mix(pool,vec3(.054,.268,.173),outside);
      resin=mix(resin,vec3(.863,.88,.855),edge*(1.-outside)*(.995-.099*wear));
      resin*=1.+.048*weather+.061*stain+.066*dapple+band+.214*wear+.18*(grit.r-.5)-.16*(grit.a-.311);
      // Ambient occlusion below the tape and near the backstops.
      float wall=min(${court.side.toFixed(2)}-p.x,${court.baseline.toFixed(2)}-p.y);
      resin*=1.-.28*exp(-4.3*max(0.,wall))-.102*exp(-6.*p.y)*step(p.x,6.4);
      diffuseColor.rgb=resin;
    `)
    .replace("#include <normal_fragment_maps>",`
      vec3 bump=vec3((grit.g-.5)*.121,0.,(grit.b-.5)*.121);
      normal=normalize(normal+mat3(viewMatrix)*bump);
    `)
    .replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.882+.127*(grit.b-.5)-.256*wear-.046*edge,.55,.98);
    `);
  };
  material.addEventListener("dispose",()=>grain.dispose());
  return material;
}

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

export function canvasScreen(){
  const {texture,ctx:c}=canvas(2048,256);
  c.fillStyle="#1f5446";c.fillRect(0,0,2048,256);
  const dice=randomStream(1201);
  for(let x=0;x<2048;x++){
    c.fillStyle="rgba(9,27,19,"+(.035+dice()*.05)+")";
    c.fillRect(x,0,1,256);
  }
  for(let y=0;y<256;y+=2){
    c.fillStyle="#90ac9f0f";c.fillRect(0,y,2048,1);
  }
  for(let i=0;i<9;i++){
    c.fillStyle="#1a3b38";c.fillRect(i*256,0,3,256);
    c.fillStyle="#406659";c.fillRect(i*256+3,0,1,256);
  }
  c.fillStyle="#143d35";c.fillRect(0,0,2048,6);c.fillRect(0,250,2048,6);
  c.fillStyle="#e4e4d4";c.textBaseline="middle";c.textAlign="center";
  c.font="bold italic 72px Helvetica,Arial,sans-serif";
  c.fillText("WEST BAY",1024,106);
  c.font="bold 24px Helvetica,Arial,sans-serif";
  c.fillText("T  E  N  N  I  S    /    E  D  E  N",1024,172);
  for(const x of [767,1177]){
    c.fillStyle="#e6e69a";c.fillRect(x,171,106,2);
  }
  const mat=new THREE.MeshStandardMaterial({map:texture,side:THREE.DoubleSide,roughness:.864});
  mat.addEventListener("dispose",()=>texture.dispose());
  return mat;
}

export function contactMap(){
  const {texture,ctx}=canvas(128,128);
  const grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,"#ffffff");grad.addColorStop(.31,"#ffffffaa");
  grad.addColorStop(.68,"#ffffff37");grad.addColorStop(1,"#ffffff00");
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  return texture;
}
