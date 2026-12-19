import * as THREE from "three";
import {TAU,type XYZ} from "./geometry";
const {lerp}=THREE.MathUtils;

type Profile=readonly number[];
/** Catmull-Hermite interpolation in physical (non-uniform) coordinates. */
export function contour(rows:Profile[],d:number,k:number){
  let i=0;
  while(i<rows.length-2&&d>rows[i+1][0])i++;
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],e=rows[Math.min(rows.length-1,i+2)];
  const len=c[0]-b[0], t=THREE.MathUtils.clamp((d-b[0])/len,0,1);
  const mb=(c[k]-a[k])/(c[0]-a[0])*len, mc=(e[k]-b[k])/(e[0]-b[0])*len;
  return lerp(b[k],c[k],t*t*(3-2*t))+t*(1-t)*((1-t)*mb-t*mc);
}

// A packed surface attribute identifies skin, fin, eye and shell materials.
export class Loft {
  xyz:number[]=[];
  desc:number[]=[];
  indices:number[]=[];
  vertex(x:number,y:number,z:number,u:number,v:number,kind:number,weight=0){
    this.xyz.push(x,y,z);
    this.desc.push(u,v,kind,weight);
  }
  surface(rows:number,steps:number,point:(f:number,g:number)=>void,reversed=false){
    const start=this.xyz.length/3;
    for(let i=0;i<=rows;i++){
      for(let j=0;j<steps;j++){
        point(i/rows,j/steps);
        if(i===rows)continue;
        const a=start+i*steps+j,b=start+i*steps+(j+1)%steps,c=a+steps,d=b+steps;
        if(reversed)this.indices.push(a,b,c,b,d,c);
        else this.indices.push(a,c,b,b,c,d);
      }
    }
  }
  bump(center:XYZ,r:XYZ,kind:number,steps=8){
    this.surface(Math.ceil(steps*.6),steps,(f,g)=>{
      const a=Math.PI*(f-.5),b=TAU*g;
      this.vertex(center[0]+r[0]*Math.cos(b)*Math.cos(a),center[1]+r[1]*Math.sin(a),
        center[2]+r[2]*Math.sin(b)*Math.cos(a),f,g,kind);
    });
  }
  build(){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(this.xyz,3));
    geometry.setAttribute("surface",new THREE.Float32BufferAttribute(this.desc,4));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
