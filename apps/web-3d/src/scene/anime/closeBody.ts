import {BufferGeometry,Float32BufferAttribute,Uint8BufferAttribute,Vector3,type Matrix4} from "three";

const cache=new WeakMap<BufferGeometry,BufferGeometry>();

// Share a curved close-up mesh across residents with the same source rig.
// An edge is split by both of its neighbours or neither. Never connect
// different UV islands, cuff boundaries, or separate layers of clothing.
export function closeBody(source:BufferGeometry,bind:Matrix4){
  const hit=cache.get(source);
  if(hit)return hit;
  const {position,normal,uv,garment,skinIndex,skinWeight}=source.attributes;
  const count=position.count,indices=source.getIndex()!;
  const points:number[]=[],normals:number[]=[],coords:number[]=[],zones:number[]=[];
  const joints:number[]=[],weights:number[]=[],triangles:number[]=[];
  for(let i=0;i<count;i++){
    points.push(position.getX(i),position.getY(i),position.getZ(i));
    normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
    coords.push(uv.getX(i),uv.getY(i));
    zones.push(garment.getX(i));
    for(let k=0;k<4;k++){
      joints.push(skinIndex.getComponent(i,k));
      weights.push(skinWeight.getComponent(i,k));
    }
  }
  const edges=new Map<number,number>();
  const key=(a:number,b:number)=>Math.min(a,b)*count+Math.max(a,b);
  for(let i=0;i<indices.count;i++){
    const id=key(indices.getX(i),indices.getX(i%3===2?i-2:i+1));
    edges.set(id,(edges.get(id)??0)+1);
  }
  const p=new Vector3(),q=new Vector3(),n=new Vector3(),m=new Vector3(),d=new Vector3();
  const scale=new Vector3().setFromMatrixColumn(bind,0).length();
  // Relax isolated peaks along the surface normal. Keep open seams,
  // hems and shoe contact geometry fixed, even where UVs split a vertex.
  const fixed=new Uint8Array(count),degree=new Uint16Array(count);
  const mean=new Float32Array(count*3),meanNormal=new Float32Array(count*3);
  for(const [id,uses] of edges){
    const a=Math.floor(id/count),b=id%count;
    if(uses!==2||zones[a]!==zones[b])fixed[a]=fixed[b]=1;
    if(n.fromArray(normals,3*a).dot(m.fromArray(normals,3*b))<.36)continue;
    degree[a]++;degree[b]++;
    for(let k=0;k<3;k++){
      mean[3*a+k]+=points[3*b+k];mean[3*b+k]+=points[3*a+k];
      meanNormal[3*a+k]+=normals[3*b+k];meanNormal[3*b+k]+=normals[3*a+k];
    }
  }
  for(let i=0;i<count;i++){
    if(fixed[i]||degree[i]<3||zones[i]===3)continue;
    const j=i*3;
    p.fromArray(points,j);n.fromArray(normals,j).normalize();
    const offset=q.fromArray(mean,j).divideScalar(degree[i]).sub(p).dot(n);
    const limit=(zones[i]===0?.002:.005)/scale;
    p.addScaledVector(n,Math.max(-limit,Math.min(limit,.58*offset)));
    p.toArray(points,j);
    n.lerp(m.fromArray(meanNormal,j).normalize(),.36).normalize().toArray(normals,j);
  }
  function split(a:number,b:number){
    const id=key(a,b),value=edges.get(id)!;
    if(value>=count)return value;
    if(value!==2||zones[a]!==zones[b]||zones[a]===3)return -1;
    p.fromArray(points,a*3);q.fromArray(points,b*3);
    d.subVectors(q,p);
    const length=d.length()*scale;
    if(length<.022)return -1;
    n.fromArray(normals,a*3).normalize();m.fromArray(normals,b*3).normalize();
    if(n.dot(m)<.12)return -1;
    // Cubic Hermite midpoint with tangents projected onto the two
    // endpoint planes. Bound the correction on long, thin triangles.
    const max=.006/scale;
    p.lerp(q,.5).addScaledVector(n,Math.max(-max,Math.min(max,-d.dot(n)/8)))
      .addScaledVector(m,Math.max(-max,Math.min(max,d.dot(m)/8)));
    const index=zones.length;
    edges.set(id,index);
    points.push(p.x,p.y,p.z);
    n.add(m).normalize();
    normals.push(n.x,n.y,n.z);
    coords.push((coords[2*a]+coords[2*b])*.5,(coords[2*a+1]+coords[2*b+1])*.5);
    zones.push(zones[a]);
    // Bone slots are sorted independently at the endpoints.
    const influences=new Map<number,number>();
    for(const v of [a,b])for(let j=v*4;j<v*4+4;j++){
      if(weights[j])influences.set(joints[j],(influences.get(joints[j])??0)+weights[j]);
    }
    const top=[...influences].sort((x,y)=>y[1]-x[1]).slice(0,4);
    const sum=top.reduce((s,v)=>s+v[1],0);
    for(let k=0;k<4;k++){
      joints.push(top[k]?.[0]??0);
      weights.push(top[k]?top[k][1]/sum:0);
    }
    return index;
  }
  function emit(a:number,b:number,c:number,ab:number,bc:number,ca:number){
    if(ab<0){
      if(bc>=0&&ca>=0)triangles.push(a,b,bc,a,bc,ca,ca,bc,c);
      else if(bc>=0)triangles.push(a,b,bc,a,bc,c);
      else if(ca>=0)triangles.push(a,b,ca,b,c,ca);
      else triangles.push(a,b,c);
    }else if(bc<0)emit(b,c,a,bc,ca,ab);
    else if(ca<0)emit(c,a,b,ca,ab,bc);
    else triangles.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
  }
  for(let i=0;i<indices.count;i+=3){
    const a=indices.getX(i),b=indices.getX(i+1),c=indices.getX(i+2);
    emit(a,b,c,split(a,b),split(b,c),split(c,a));
  }
  const geo=new BufferGeometry();
  geo.setIndex(triangles);
  geo.setAttribute("position",new Float32BufferAttribute(points,3));
  geo.setAttribute("normal",new Float32BufferAttribute(normals,3));
  geo.setAttribute("uv",new Float32BufferAttribute(coords,2));
  geo.setAttribute("garment",new Uint8BufferAttribute(zones,1));
  geo.setAttribute("skinIndex",new Uint8BufferAttribute(joints,4));
  geo.setAttribute("skinWeight",new Float32BufferAttribute(weights,4));
  cache.set(source,geo);
  return geo;
}
