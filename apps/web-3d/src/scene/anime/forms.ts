import * as T from "three";

export type Point=[number,number,number];
type Shade=number;
export const enum Swatch {
  Grass,Sand,Brick,Deck,Asphalt,Tile,Stone,Roof,Soil,
  Veranda,Glass,Coral,Deco,Cafe,Surf,Books,Fruit,
  Palm,Shade,Pine,Cherry,Trawler,Sail,Freighter,Ferry,
  Paint,Lamp,Shadow,Water,Foam,Window,Ink,
  Citrus,Hydrangea,Bougainvillea,Tomato,Grain,Greens,CoralFan,Seaweed,Sponge,
  Balcony,Library,Coffee,Office,Framed,Market,
  Mint,Taxi,Convertible,Van,MetroFront,MetroRear,
  Whale,Turtle,Tang,Blue,Clown,Sardine,
  Fabric,Net,SeaBed,Wake,
  Feather,Shell,Scaly,
  GardenFlat,Hotel,Azure,Workshop,Inn,Lilac,Loft,Resort,
  Ginger,Silver,Calico,Shiba,Golden,Collie,Rabbit,Pigeon,Sparrow,
  Tiger,Fox,Wool,Deer,Raven,Bluebird,Granite,Meadow,Fern,
  Fronds,Alpine,Panicle,Daisy,Lupine,Poppy,Boulder,Log,Berry,Goat,
}
const {cos,sin,PI}=Math;
export const TAU=PI*2;

// Positions stay in metres. All painted walls, paving, trees, metalwork and
// trim in a block share an indexed mesh, a material and a single GPU draw.
export class Forms {
  readonly trunks:import("../treeCollision").Trunk[]=[];
  private positions:number[]=[];
  private normals:number[]=[];
  private indices:number[]=[];
  private paint:number[]=[];
  private coords:number[]=[];
  private u=new T.Vector3();
  private v=new T.Vector3();
  get count(){return this.positions.length/3}
  scaleFrom(first:number,center:Point,scale:number){
    for(let i=3*first;i<this.positions.length;i++){
      this.positions[i]=center[i%3]+scale*(this.positions[i]-center[i%3]);
    }
  }
  vertex(p:Point,n:Point,s:Swatch,tint:Shade,x:number,y:number,shade=1){
    this.positions.push(...p);
    this.normals.push(...n);
    this.coords.push(x,y);
    this.paint.push((tint>>16)*shade/255,((tint>>8)&255)*shade/255,(tint&255)*shade/255,s);
  }
  tri(a:number,b:number,c:number){this.indices.push(a,b,c)}
  quad(a:Point,b:Point,c:Point,d:Point,s=Swatch.Paint,t=0xffffff,w=1,h=1,x=0,y=0){
    const i=this.count;
    this.u.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    this.v.set(d[0]-a[0],d[1]-a[1],d[2]-a[2]);
    this.u.cross(this.v).normalize();
    const n=this.u.toArray();
    this.vertex(a,n,s,t,x,y);
    this.vertex(b,n,s,t,x+w,y);
    this.vertex(c,n,s,t,x+w,y+h);
    this.vertex(d,n,s,t,x,y+h);
    this.indices.push(i,i+1,i+2,i,i+2,i+3);
    return this;
  }
  plane(x:number,y:number,z:number,w:number,d:number,s=Swatch.Paint,t=0xffffff,repeat=0,angle=0){
    const a=.5*cos(angle),b=.5*sin(angle);
    const at=(i:number,j:number):Point=>[x+i*a*w+j*b*d,y,z+j*a*d-i*b*w];
    return this.quad(at(-1,1),at(1,1),at(1,-1),at(-1,-1),s,t,repeat?w/repeat:1,repeat?d/repeat:1);
  }
  wall(x:number,y:number,z:number,w:number,h:number,s:Swatch,t=0xffffff,angle=0,n=1,m=1){
    const dx=cos(angle)*w*.5,dz=-sin(angle)*w*.5;
    return this.quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],s,t,n,m);
  }
  block(x:number,y:number,z:number,w:number,h:number,d:number,t:Shade,s=Swatch.Paint,span=0,rows=1,top=s,bottom=false) {
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,f=y+h;
    const m=span?Math.max(1,Math.round(w/span)):1,n=span?Math.max(1,Math.round(d/span)):1;
    this.quad([a,y,e],[b,y,e],[b,f,e],[a,f,e],s,t,m,rows);
    this.quad([b,y,c],[a,y,c],[a,f,c],[b,f,c],s,t,m,rows);
    this.quad([b,y,e],[b,y,c],[b,f,c],[b,f,e],s,t,n,rows);
    this.quad([a,y,c],[a,y,e],[a,f,e],[a,f,c],s,t,n,rows);
    this.quad([a,f,e],[b,f,e],[b,f,c],[a,f,c],top,t,m,n);
    if(bottom)this.quad([a,y,c],[b,y,c],[b,y,e],[a,y,e],top,t);
    return this;
  }
  // The two radii let taper and roof overhangs share the same primitive.
  tube(a:Point,b:Point,r:number,t:Shade,r2=r,n=6,s=Swatch.Paint,cap=true){
    const v=this.u.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    if(!v.lengthSq())return this;
    const p=this.v.set(Math.abs(v.y)>.94?1:0,Math.abs(v.y)>.94?0:1,0).cross(v).normalize();
    const q=new T.Vector3().crossVectors(v,p);
    const point=(o:Point,radius:number,i:number):Point=>{
      const u=radius*cos(i*TAU/n),w=radius*sin(i*TAU/n);
      return [o[0]+p.x*u+q.x*w,o[1]+p.y*u+q.y*w,o[2]+p.z*u+q.z*w];
    };
    const base=Array.from({length:n},(_,k)=>point(a,r,k));
    const ring=Array.from({length:n},(_,k)=>point(b,r2,k));
    const normal=v.toArray();
    if(cap&&r2>0){
      const i=this.count;
      for(let k=0;k<n;k++)this.vertex(ring[k],normal,s,t,.5+.5*cos(k*TAU/n),.5+.5*sin(k*TAU/n));
      for(let k=1;k<n-1;k++)this.tri(i,i+k,i+k+1);
    }
    for(let k=0;k<n;k++){
      const j=(k+1)%n;
      this.quad(base[k],base[j],ring[j],ring[k],s,t);
    }
    return this;
  }
  post(x:number,y:number,z:number,r:number,h:number,t:Shade,r2=r,n=8,s=Swatch.Paint){
    return this.tube([x,y,z],[x,y+h,z],r,t,r2,n,s);
  }
  blob(x:number,y:number,z:number,w:number,d:number,strength=.4,angle=0){
    return this.plane(x,y,z,w,d,Swatch.Shadow,Math.round(strength*255)*0x10101,0,angle);
  }
  // Cross-reference the world-space collision height field; sample normals
  // at lattice vertices so a smooth slope survives even at a low polygon budget.
  terrain(x1:number,z1:number,x2:number,z2:number,n:number,m:number,field:(x:number,z:number)=>number,
    pick:(x:number,y:number,z:number)=>[Swatch,number],span=6){
    const dx=(x2-x1)/n,dz=(z2-z1)/m;
    const grades=new Float32Array((n+1)*(m+1));
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++)grades[j*(n+1)+i]=field(x1+i*dx,z2-j*dz);
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const k=j*(n+1)+i;
      const x=x1+i*dx,z=z2-j*dz;
      const [s,t]=pick(x,grades[k],z);
      const p=this.count;
      const push=(ii:number,jj:number,kk:number)=>{
        const u=ii+i,v=jj+j;
        const gx=(grades[kk+Number(u<n)]-grades[kk-Number(u>0)])/(dx*(u&&u<n?2:1));
        const gz=(grades[kk+(n+1)*Number(v<m)]-grades[kk-(n+1)*Number(v>0)])/(dz*(v&&v<m?2:1));
        const normal=this.u.set(-gx,1,gz).normalize().toArray();
        this.vertex([x+ii*dx,grades[kk],z-jj*dz],normal,s,t,u*dx/span,v*dz/span);
      };
      push(0,0,k);push(1,0,k+1);push(1,1,k+n+2);push(0,1,k+n+1);
      this.indices.push(p,p+1,p+2,p,p+2,p+3);
    }
    // Match the two rendered triangles, not the continuous height field
    // between samples. A steep ridge can differ by several metres.
    return (x:number,z:number)=>{
      const u=T.MathUtils.clamp((x-x1)/dx,0,n), v=T.MathUtils.clamp((z2-z)/dz,0,m);
      const i=Math.min(n-1,Math.floor(u)), j=Math.min(m-1,Math.floor(v));
      const a=u-i,b=v-j,k=i+j*(n+1);
      return a>b
        ? grades[k]*(1-a)+grades[k+1]*(a-b)+grades[k+n+2]*b
        : grades[k]*(1-b)+grades[k+n+1]*(b-a)+grades[k+n+2]*a;
    };
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute("normal",new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute("paint",new T.Float32BufferAttribute(this.paint,4));
    g.setAttribute("uv",new T.Float32BufferAttribute(this.coords,2));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
  mesh(material:T.Material,name:string){
    const mesh=new T.Mesh(this.geometry(),material);
    mesh.name=name;
    mesh.raycast=()=>{};
    return mesh;
  }
}
