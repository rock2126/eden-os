import {BufferGeometry,Color,Float32BufferAttribute,MathUtils,Vector3} from "three";

const {cos,sin,PI,abs,sqrt}=Math;
const {lerp,smoothstep,clamp}=MathUtils;
type Point=[number,number,number];
type Ring=[z:number,y:number,width:number,height:number];
const white="#f3f1e8",pearl="#e0e1dc",back="#8a99a6",ink="#252931";
const ochre="#e0a23c",foot="#b77643";

// Flight and resting silhouettes share one topology. At rest the primaries
// layer over the tail and the secondaries wrap down the sides of the body.
export function gullShape(detailed:boolean){
  const vertices:number[]=[],folded:number[]=[],colors:number[]=[],codes:number[]=[],indices:number[]=[];
  const color=new Color(),tint=new Color();
  const at=()=>vertices.length/3;
  function vertex(p:Point,dye:string|Color,weight=1,tag=0,u=0,v=0,rest=p){
    vertices.push(...p);folded.push(...rest);
    color.set(dye).multiplyScalar(weight);
    colors.push(color.r,color.g,color.b);
    codes.push(tag,u,v);
  }
  function face(a:number,b:number,c:number,d:number,reverse=false){
    if(reverse)indices.push(a,c,b,c,a,d);
    else indices.push(a,b,c,c,d,a);
  }
  function loft(points:Ring[],n:number,dye:string,tag=0,cx=0){
    const start=at();
    for(let j=0;j<points.length;j++){
      const [z,y,w,h]=points[j];
      for(let i=0;i<n;i++){
        const t=i*2*PI/n,k=sin(t);
        vertex([cx+cos(t)*w,y+h*k,z],dye,.955+.092*k,tag,0,z);
        const a=start+j*n+i,b=start+j*n+(i+1)%n;
        if(j)face(a-n,b-n,b,a);
      }
    }
  }
  function oval([x,y,z]:Point,[w,h,d]:Point,dye:string,tag:number,n=12){
    const profile:Ring[]=[];
    for(let j=0;j<=n/2;j++){
      const t=PI*(2*j/n-.5),a=Math.max(.001,cos(t));
      profile.push([z+d*sin(t),y,a*w,a*h]);
    }
    loft(profile,n,dye,tag,x);
  }
  function leg(a:Point,b:Point,r:number,dye:string,joint=0){
    const start=at(),u=new Vector3(...a),v=new Vector3(...b);
    const across=v.clone().sub(u).normalize();
    const n=new Vector3(1,0,0).cross(across).normalize();
    const m=across.clone().cross(n),p=new Vector3();
    for(const base of [u,v])for(let j=0;j<7;j++){
      const t=j*2*PI/7;
      p.copy(base).addScaledVector(n,r*cos(t)).addScaledVector(m,r*sin(t));
      vertex([p.x,p.y,p.z],dye,1,3,joint);
      const i=start+j,k=start+(j+1)%7;
      if(base===v)face(i,k,k+7,i+7);
    }
  }
  // Sweep one continuous shell around the breast and up the back of
  // the neck. Ventral and dorsal landmarks move independently through
  // the throat so a turn of the head never reveals a join.
  const side=detailed?36:10;
  const body=[
    // keel z, y, nape z, y, half width, head weight
    [-.211,.021,-.211,.022,.0001,0],
    [-.169,-.008,-.173,.041,.038,0],
    [-.123,-.035,-.112,.062,.059,0],
    [-.067,-.061,-.044,.072,.073,0],
    [.011,-.076,.018,.073,.081,0],
    [.077,-.067,.049,.077,.075,0],
    [.115,-.043,.068,.087,.064,.048],
    [.135,-.016,.078,.104,.055,.146],
    [.144,.017,.088,.124,.049,.362],
    [.152,.041,.105,.143,.045,.635],
    [.161,.056,.129,.153,.046,.868],
    [.177,.064,.155,.155,.046,1],
    [.196,.071,.178,.151,.041,1],
    [.207,.08,.196,.142,.032,1],
    [.219,.087,.212,.128,.022,1],
    [.228,.094,.224,.111,.013,1],
    [.23,.103,.23,.104,.0001,1],
  ];
  const sections=detailed?4:1;
  const base=at();
  for(let j=0;j<=(body.length-1)*sections;j++){
    const ring=Math.floor(j/sections),f=j/sections-ring;
    const row=(i:number)=>body[clamp(i,0,body.length-1)];
    const [bz,by,tz,ty,w,head]=row(ring).map((b,i)=>{
      const a=row(ring-1)[i],c=row(ring+1)[i],d=row(ring+2)[i];
      return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    });
    for(let i=0;i<side;i++){
      const theta=2*PI*i/side,k=sin(theta),v=.5+.5*k;
      const z=lerp(bz,tz,v),y=lerp(by,ty,v);
      const eyeShade=Math.exp(-(((y-.111)/.011)**2+((z-.175)/.015)**2));
      const x=cos(theta)*w*(1-.023*eyeShade);
      tint.set(white).lerp(color.set(back),smoothstep(k,.145,.72)*(1-smoothstep(z,.006,.085)));
      vertex([x,y,z],tint,1+.071*k-.18*eyeShade,1,clamp(head,0,1),z);
      const a=base+j*side+i,b=base+j*side+(i+1)%side;
      if(j)face(a-side,b-side,b,a);
    }
  }
  const gold="#ffbf32";
  loft([[.195,.101,.022,.015],[.218,.101,.018,.014],[.234,.101,.013,.011],
    [.251,.101,.011,.009],[.268,.101,.009,.009],[.276,.1,.008,.009],
    [.282,.097,.006,.008],[.286,.093,.004,.007],[.288,.087,.001,.003]],detailed?20:9,gold,5);
  if(detailed)loft([[.197,.087,.019,.009],[.222,.085,.015,.007],[.247,.085,.01,.006],
    [.26,.085,.009,.007],[.27,.085,.008,.009],[.278,.085,.006,.006],
    [.285,.086,.001,.001]],14,ochre,5);
  for(const s of [-1,1]){
    if(detailed){
      oval([s*.0081,.083,.268],[.0019,.0056,.008],"#ca3f18",5);
      oval([s*.012,.105,.24],[.0017,.0013,.0057],"#684122",5,10);
      oval([s*.0418,.111,.175],[.0037,.0083,.0084],"#c06035",2,18);
      oval([s*.0438,.111,.175],[.0032,.0069,.007],"#f0d378",2,16);
      oval([s*.0459,.111,.176],[.0024,.0041,.0042],"#161619",2,16);
      oval([s*.0479,.1126,.177],[.00053,.00089,.00089],white,2,8);
      const root:Point=[s*.029,-.049,-.026],ankle:Point=[s*.034,-.102,-.053],heel:Point=[s*.034,-.15,-.024];
      leg(root,ankle,.0059,"#db963b");
      leg(ankle,heel,.0049,"#e9a438",1);
      oval(ankle,[.0067,.0076,.0069],ochre,3,8);
      for(const j of [-1,0,1]){
        const tip:Point=[s*.034+.017*j,-.152,.033-.009*abs(j)];
        leg(heel,tip,.003,ochre,2);
        if(j===1)continue;
        const i=at();
        vertex(heel,foot,1,3,2);vertex(tip,ochre,1,3,2);
        vertex([s*.034+.017*(j+1),-.152,.033-.009*abs(j+1)],ochre,1,3,2);
        indices.push(i,i+1,i+2);
      }
      leg(heel,[s*.034,-.152,-.048],.0026,foot,2);
    }else oval([s*.043,.11,.175],[.005,.007,.008],ink,2,6);
  }

  // A fan of individual round-tipped tail feathers.
  const tail=detailed?11:5;
  for(let i=0;i<tail;i++){
    const k=i/(tail-1)*2-1,root=at();
    for(let j=0;j<5;j++){
      const v=[0,.3,.7,.945,1][j],r=(j===4?.762:1)*.137/tail;
      for(const sign of [-1,1]){
        vertex([k*lerp(.037,.093,v)+r*sign,.018+v*.017-.012*k*k+.00029*i,
          -.104-v*(.172-.013*k*k)],pearl,.75+.27*v,4,k,v);
      }
      const a=root+2*j;
      if(j)face(a-2,a-1,a+1,a);
    }
  }

  // The leading edge is a closed airfoil. Stagger primaries, secondaries
  // and rows of coverts over it, keeping their tips free on the downstroke.
  for(const s of [-1,1]){
    function wing(u:number,v:number,dye:string,gain:number,depth:number,tag=6){
      const f=clamp(u,0,1);
      const lead=.088+.022*sin(f*PI)-.198*smoothstep(f,.336,1);
      const width=.214+.046*sin(f*PI)-.196*smoothstep(f,.397,1);
      const t=.019*sqrt(Math.max(0,4*v*(1-v)))*(1-.83*f);
      const y=.036+.073*sin(f*PI*.997)-.019*f+Math.max(0,1-f*4)*.012+depth*t;
      const x=.041+.673*f;
      const z=lead-width*v;
      // The leading edge closes over the mantle. Each row curls
      // down the breast and converges behind the tail.
      const turn=1.445*v+.191*f;
      const narrow=smoothstep(f,.468,1);
      const sx=.001+(.086-.066*narrow)*sin(turn)+.232*t*depth;
      const sy=.072+.012*sin(f*PI)-.016*f-(.075-.058*narrow)*(1-cos(turn))+.39*t*depth;
      const sz=.05+.037*v-(.321+.116*v)*f+.042*sin(PI*v)*(1-f);
      vertex([s*x,y,z],dye,gain,tag,u,v,[s*sx,sy,sz]);
    }
    const ribs=detailed?27:10,span=detailed?9:5;
    for(const top of [1,-1]){
      const first=at();
      for(let i=0;i<=ribs;i++){
        const u=.921*i/ribs;
        for(let j=0;j<=span;j++){
          const v=.748*j/span;
          wing(u,v,u>.639?ink:top>0?"#96a6b4":pearl,1,top);
          const a=first+i*(span+1)+j;
          if(i&&j)face(a-span-2,a-1,a,a-span-1,s*top<0);
        }
      }
    }
    const rows=detailed?[21,17,14]:[10];
    rows.forEach((count,row)=>{
      for(let i=0;i<count;i++){
        const root=at();
        const k=(i+.5)/count;
        const start=k*(.824-row*.112),tip=k*(1.022-row*.164);
        const primary=row===0&&k>.662;
        const n=detailed?7:3;
        for(let j=0;j<=n;j++){
          const f=j/n;
          const tipTaper=j===n?.793:1;
          const u=lerp(start,tip,f);
          const v=lerp(.128-row*.036,1-.274*row-.087*k+.014*sin(i*1.713),f);
          const flash=primary&&(k>.913&&f>.85&&f<.93||f>.986);
          const dye=primary?flash?white:ink:row===0&&f>.971?"#d1d6d5":row===1?"#98a8b6":back;
          for(let m=0;m<3;m++){
            const off=(m-1)*tipTaper*.691/count;
            const shade=.866+.087*f+.035*cos(i*3.4)+.056*(m===1?1:0);
            wing(u+off,v-.017*abs(m-1)*f,dye,shade,1.13+.113*row+i*.002+.056*(m===1?1:0),7);
            const a=root+j*3+m;
            if(j&&m)face(a-4,a-3,a,a-1,s<0);
          }
        }
      }
    });
  }
  const g=new BufferGeometry();
  g.setIndex(indices);
  g.setAttribute("position",new Float32BufferAttribute(folded,3));
  g.computeVertexNormals();
  g.setAttribute("tuckedNormal",g.attributes.normal.clone());
  g.setAttribute("tucked",g.attributes.position);
  g.setAttribute("position",new Float32BufferAttribute(vertices,3));
  g.setAttribute("zone",new Float32BufferAttribute(codes,3));
  g.setAttribute("color",new Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
