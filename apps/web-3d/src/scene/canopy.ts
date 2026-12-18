import * as THREE from "three";
import {MeshBuilder,TAU,randomStream,type XYZ} from "./geometry";

type Segment=[x:number,y:number,z:number,radius:number];
const {cos,sin}=Math;

export function broadleaf(bush:boolean){
  const wood=new MeshBuilder(),leaves=new MeshBuilder();
  const random=randomStream(bush?88231:53126);
  function branch(path:Segment[],n:number){
    // Parallel transport along crooked branches, so the bark cannot
    // flip over on an almost vertical segment.
    let normal=new THREE.Vector3(1,0,0);
    let previous:XYZ[]=[];
    for(const [j,[x,y,z,r]] of path.entries()){
      const a=path[Math.max(0,j-1)],b=path[Math.min(j+1,path.length-1)];
      const tangent=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
      const side=new THREE.Vector3().crossVectors(tangent,normal).normalize();
      normal.crossVectors(side,tangent).normalize();
      const ring:XYZ[]=[];
      for(let i=0;i<n;i++){
        const theta=i*TAU/n;
        const u=r*cos(theta)*(1+.076*cos(5*theta+j*.189));
        const v=r*sin(theta)*(1+.037*sin(3*theta+.39*j));
        ring.push([x+normal.x*u+side.x*v,y+normal.y*u+side.y*v,z+normal.z*u+side.z*v]);
      }
      if(j>0)for(let i=0;i<n;i++){
        const k=(i+1)%n;
        wood.quad(previous[i],previous[k],ring[k],ring[i],i%3===2?"#8a735c":"#816e59");
      }
      previous=ring;
    }
  }
  function spray([x,y,z]:Segment,theta:number,exposure:number){
    const count=bush?7:9;
    for(let i=0;i<count;i++){
      const a=theta+i*2.4-.37+random()*.74;
      const reach=(bush?.287:.612)*(.21+random()*.921);
      const drop=i===0||i===3;
      const lift=(bush?.36:.726)*(drop?-.26+random()*.287:.514+random()*.75)-.165*reach;
      const w=(bush?.206:.413)*(.647+.513*random());
      const plane=a+random()*1.52-.763;
      const dx=cos(plane)*w,dz=-sin(plane)*w;
      const hue=.83+random()*.25;
      const tint=new THREE.Color(hue,1,hue*.957).multiplyScalar((.62+.515*random())*(drop?.613:1)*exposure);
      const tile=bush&&i%4===1?2+i%3%2:+(random()<.136);
      const u=(tile%2)*.5,v=tile<2?.5:0;
      const tilt=(random()-.5)*w;
      const pt=(t:number,sign:number):XYZ=>[
        x+sin(a)*reach*t+dx*sign,y+lift*t+.292*reach*sin(Math.PI*t)+sign*tilt,z+cos(a)*reach*t+dz*sign
      ];
      leaves.quad(pt(0,-1),pt(0,1),pt(.5,1),pt(.5,-1),tint,u+.496,v+.25,u+.004,v+.001);
      leaves.quad(pt(.5,-1),pt(.5,1),pt(1,1),pt(1,-1),tint,u+.496,v+.496,u+.004,v+.25);
    }
  }

  if(bush){
    for(let i=0;i<12;i++){
      const a=i*2.4,h=.071+.219*random(),r=.117+.201*random();
      const end:Segment=[cos(a)*r,h,sin(a)*r,.005];
      branch([[0,-.073,0,.012],end],4);
      spray(end,a,.837+.27*h);
    }
  }else{
    const trunk:Segment[]=[[0,-.16,0,.264],[0,.11,0,.17],[-.036,.68,.033,.127],
      [.026,1.276,.016,.113],[.097,1.604,.043,.098],[.083,2.004,-.074,.072],[-.024,2.572,-.088,.055],
      [.16,3.146,.052,.039],[.086,3.339,.115,.012]];
    branch(trunk,11);
    for(let i=0;i<8;i++){
      const angle=i*2.398+random()*.514;
      const base=trunk[3+Math.floor(i/2)];
      const rise=.636+random()*.478;
      const length=1.52-.0871*i+.344*random();
      const curve=.327+random()*.338;
      const point=(u:number,turn:number,h:number,r:number):Segment=>{
        const a=angle+turn;
        return [base[0]+u*length*cos(a),base[1]+rise*h,base[2]+u*length*sin(a),r];
      };
      const elbow=point(.494,curve,.646,.037);
      const fork=point(.728,curve-.176,.73,.026);
      const tip=point(1,curve-.225,.892,.009);
      branch([[base[0],base[1],base[2],.067-.0025*i],
        point(.189,.252,.331,.053),elbow,fork,tip],7);
      spray(tip,angle,.83+.059*i);
      for(const s of [-1,1]){
        const turn=curve+s*(.273+random()*.328);
        const twig=point(.727+.293*random(),turn,1+.321*random(),.008);
        branch([s===1?[elbow[0],elbow[1],elbow[2],.023]:[fork[0],fork[1],fork[2],.02],
          point(s===1?.614:.727,turn-.142*s,.9,.014),twig],4);
        spray(twig,angle+turn,.778+.053*i);
      }
      if(i%2===0)spray(elbow,angle,.624+.076*i);
    }
    spray(trunk[8],.277,1.143);
  }
  return {trunk:wood.build(),crown:leaves.build()};
}
