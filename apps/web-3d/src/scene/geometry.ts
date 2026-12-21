import * as THREE from "three";

export type XYZ = [number, number, number];
export const TAU = Math.PI * 2;

export function randomStream(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Set UVs in metres so different sized ground surfaces use the same texel density. */
export function ground(width: number, depth: number, repeat: number, nx = 1, nz = 1) {
  const geometry = new THREE.PlaneGeometry(width, depth, nx, nz);
  geometry.rotateX(-Math.PI / 2);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / repeat, uv.getY(i) * depth / repeat);
  return geometry;
}

const box = new THREE.BoxGeometry(1, 1, 1);
const rod = new THREE.CylinderGeometry(1, 1, 1, 7);
const pin = new THREE.CylinderGeometry(1,1,1,5,1,true);
const ball = new THREE.SphereGeometry(1,10,7);
const bead=new THREE.SphereGeometry(1,6,4);
const roundedTemplates=new Map<number,THREE.BoxGeometry>();
const yAxis = new THREE.Vector3(0, 1, 0);

/** Combine static details into one indexed draw per material. No scene graph node per mullion, cable or leaf. */
export class MeshBuilder {
  private positions: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];
  private tint = new THREE.Color();
  private transform = new THREE.Matrix4();
  private vertex = new THREE.Vector3();

  get vertexCount(){return this.positions.length/3;}

  private append(template: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
    const base = this.positions.length / 3;
    const { position, uv } = template.attributes;
    this.tint.set(color);
    for (let i = 0; i < position.count; i++) {
      this.vertex.fromBufferAttribute(position, i).applyMatrix4(this.transform);
      this.positions.push(this.vertex.x, this.vertex.y, this.vertex.z);
      this.colors.push(this.tint.r, this.tint.g, this.tint.b);
      this.uvs.push(uv.getX(i), uv.getY(i));
    }
    const index = template.index!;
    for (let i = 0; i < index.count; i++) this.indices.push(base + index.getX(i));
    return this;
  }

  box(center: XYZ, size: XYZ, color: THREE.ColorRepresentation, rotation?: XYZ) {
    if (rotation) this.transform.makeRotationFromEuler(new THREE.Euler(...rotation, "YXZ"));
    else this.transform.identity();
    this.transform.scale(this.vertex.set(...size)).setPosition(...center);
    return this.append(box, color);
  }

  /** A filleted block, with a true world-space corner radius. */
  cushion(center:XYZ,size:XYZ,radius:number,color:THREE.ColorRepresentation,rotation?:XYZ,n=3){
    if(radius<.007)n=1;
    let g=roundedTemplates.get(n);
    if(!g){
      g=new THREE.BoxGeometry(1,1,1,n+1,n+1,n+1);
      roundedTemplates.set(n,g);
    }
    const t=g.clone();
    const a=t.attributes.position;
    const r=Math.min(radius,...size.map(v=>v*.498));
    const v=new THREE.Vector3(),d=new THREE.Vector3();
    for(let i=0;i<a.count;i++){
      v.fromBufferAttribute(a,i);
      const k=.5/(n+1);
      d.set(v.x-THREE.MathUtils.clamp(v.x,-k,k),v.y-THREE.MathUtils.clamp(v.y,-k,k),v.z-THREE.MathUtils.clamp(v.z,-k,k)).normalize();
      a.setXYZ(i,Math.sign(v.x)*(size[0]*.5-r)+d.x*r,Math.sign(v.y)*(size[1]*.5-r)+d.y*r,Math.sign(v.z)*(size[2]*.5-r)+d.z*r);
    }
    if(rotation)this.transform.makeRotationFromEuler(new THREE.Euler(...rotation,"YXZ"));
    else this.transform.identity();
    this.transform.setPosition(...center);
    return this.append(t,color);
  }

  ellipsoid(center: XYZ, radii: XYZ, color: THREE.ColorRepresentation, rotation?: XYZ) {
    if (rotation) this.transform.makeRotationFromEuler(new THREE.Euler(...rotation, "YXZ"));
    else this.transform.identity();
    this.transform.scale(this.vertex.set(...radii)).setPosition(...center);
    return this.append(Math.max(...radii)<.08?bead:ball,color);
  }

  /** A horizontal section at each height. Points run from the stern to the bow on +X. */
  hull(sections: [z:number, halfWidth:number][], bottom: number, top:number,
       lowerScale: XYZ, upperScale: XYZ, color: THREE.ColorRepresentation, cap?: THREE.ColorRepresentation) {
    const point = (i:number, side:number, y:number, scale:XYZ): XYZ => {
      const [z,w]=sections[i];
      return [side*w*scale[0], y, z*scale[1]+scale[2]];
    };
    for (let i=0;i<sections.length-1;i++){
      for(const s of [-1,1]){
        const j=s===1?i:i+1, k=s===1?i+1:i;
        this.quad(point(j,s,bottom,lowerScale), point(j,s,top,upperScale), point(k,s,top,upperScale),point(k,s,bottom,lowerScale),color);
      }
      if(cap)this.quad(point(i,-1,top,upperScale),point(i+1,-1,top,upperScale),point(i+1,1,top,upperScale),point(i,1,top,upperScale),cap);
    }
    for (const s of [-1,1]) {
      const i = s===1 ? sections.length-1 : 0;
      this.quad(point(i,-s,bottom,lowerScale),point(i,s,bottom,lowerScale),point(i,s,top,upperScale),point(i,-s,top,upperScale),color);
    }
    return this;
  }

  beam(a: XYZ, b: XYZ, radius: number, color: THREE.ColorRepresentation, square = false) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const axis = end.clone().sub(start);
    const r = square ? radius * 2 : radius;
    this.transform.compose(
      start.lerp(end, 0.5),
      new THREE.Quaternion().setFromUnitVectors(yAxis, axis.clone().normalize()),
      this.vertex.set(r, axis.length(), r),
    );
    return this.append(square?box:radius<.041?pin:rod,color);
  }

  triangle(a:XYZ,b:XYZ,c:XYZ,color:THREE.ColorRepresentation){
    const base=this.vertexCount;
    this.positions.push(...a,...b,...c);
    this.tint.set(color);
    for(let i=0;i<3;i++)this.colors.push(this.tint.r,this.tint.g,this.tint.b);
    this.uvs.push(0,0,1,0,0,1);
    this.indices.push(base,base+1,base+2);
    return this;
  }

  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: THREE.ColorRepresentation, u = 1, v = 1, u0=0,v0=0) {
    const base = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c, ...d);
    this.tint.set(color);
    for (let i = 0; i < 4; i++) this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    this.uvs.push(u0,v0,u,v0,u,v,u0,v);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return this;
  }

  build() {
    const result = new THREE.BufferGeometry();
    result.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    result.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    result.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    result.setIndex(this.indices);
    result.computeVertexNormals();
    return result;
  }
}
