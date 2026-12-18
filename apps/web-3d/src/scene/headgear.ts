import * as THREE from "three";
import {MeshBuilder,TAU,type XYZ} from "./geometry";
import {faceOf} from "./facialShape";
import type {Duty} from "./duty";

type Kind="pilot"|"panama"|"baker"|"cap"|"pencil"|"wire"|"square"|"amber"|"draft"|"cans"|"safety";
const equipment:Partial<Record<Duty,Kind>>={
  skipper:"pilot",garden:"panama",kitchen:"baker",counter:"cap",bar:"cap",studio:"pencil",desk:"wire",office:"amber",
  clinic:"wire",case:"square",site:"draft",sound:"cans",workshop:"safety",
};
const {cos,sin,pow,abs,sign,max,min}=Math;
const metal="#b7b1a3",black="#292d2e",brass="#cca76a",coal="#352f2c";

export function measureHead(body:THREE.SkinnedMesh,head:THREE.Bone){
  const {frame:f}=faceOf(body.geometry);
  const transform=body.skeleton.boneInverses[body.skeleton.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  const unit=transform.getMaxScaleOnAxis();
  const pivot=new THREE.Vector3(f.x,f.y,f.z).applyMatrix4(transform);
  const {position,uv}=body.geometry.attributes;
  let nose=0,brow=0,ear=0,crown=0,side=0,back=0,front=0;
  for(let i=0;i<position.count;i++){
    if(uv.getX(i)>.5)continue;
    const y=(position.getY(i)-f.y)*unit;
    if(y<-.03)continue;
    const x=abs(position.getX(i)-f.x)*unit,z=(position.getZ(i)-f.z)*unit;
    const hair=uv.getY(i)>2/3;
    if(!hair){
      if(abs(y)<.008&&x<.012)nose=max(nose,z);
      if(y>.012&&y<.025&&x>.016&&x<.048)brow=max(brow,z);
      if(abs(y)<.02)ear=max(ear,x);
    }
    if(y>.03&&y<.063){
      side=max(side,x);
      front=max(front,z);
      back=min(back,z);
    }
    crown=max(crown,y);
  }
  return {pivot,nose,brow,ear,crown,side,back,front,span:f.w*unit};
}

type Size=ReturnType<typeof measureHead>;
// A tilted, slightly wrapped lens. The bridge rests above the nose and
// both temples go over the ears, independently of the head bone origin.
function spectacles(m:MeshBuilder,lens:MeshBuilder,kind:Kind,fit:Size){
  const wire=kind==="wire"||kind==="amber",clear=kind==="safety",square=kind==="square";
  const dye=kind==="amber"?brass:kind==="wire"?"#63676a":square?"#673e29":clear?"#344143":"#302c2a";
  const r=clear?.029:.025;
  const a=clear?.021:wire?.019:square?.017:.016;
  const power=square?.623:wire?.882:.692;
  const center=max(fit.span*.5+.002,r+.0065);
  const z=max(fit.brow+.0077,fit.nose+.007,.016);
  const h=wire?.00123:clear?.00245:.002;
  const curve=(x:number)=>sign(x)*pow(abs(x),power);
  const edge=(x:number,y:number):XYZ=>[x,y,z-(x/center)**2*.0017+.134*y];
  for(const s of [-1,1]){
    const frame=(t:number):XYZ=>edge(s*(center+r*curve(cos(t))),-.003+a*curve(sin(t)));
    for(let i=0;i<44;i++){
      const p=frame(TAU*i/44),q=frame(TAU*(i+1)/44);
      m.beam(p,q,h,dye);
      m.ellipsoid(p,[h,h,h],dye);
      const c=edge(s*center,-.003);
      lens.quad(p,q,c,c,"#e6f0f6");
    }
    // Spring, inset pin and sheathed tip.
    const x=s*(center+r);
    const hinge=edge(x,.004);
    m.cushion([x,.004,hinge[2]-.001],[.008,h*3.21,.006],h*.85,dye,undefined,2);
    m.ellipsoid([x+s*.001,.004,hinge[2]+.002],[.0009,.0009,.00065],metal);
    const bends:XYZ[]=[hinge,[s*(center+r+.006),.0046,z-.013],[s*fit.ear*.869,.003,-.063],
      [s*fit.ear*.911,.002,-.087],[s*fit.ear*.912,-.002,-.103],[s*fit.ear*.854,-.023,-.122]];
    for(let j=1;j<bends.length;j++)m.beam(bends[j-1],bends[j],j<3?h*1.06:.00234,j<3?dye:coal);
    m.beam(edge(s*(center-r),.002),[s*.009,-.004,fit.nose],.00083,metal);
    m.ellipsoid([s*.009,-.005,fit.nose],[.00163,.004,.0024],"#afa595",[0,0,s*.252]);
  }
  const bridge=Array.from({length:12},(_,i)=>edge((i/11*2-1)*(center-r+.001),.002+.003*sin(Math.PI*i/11)));
  for(let i=0;i<11;i++)m.beam(bridge[i],bridge[i+1],h*1.1,dye);
}
const straw="#d9ad65";
function hat(b:MeshBuilder,kind:Kind,size:Size){
  const chef=kind==="baker",farmer=kind==="panama";
  const pilot=kind==="pilot";
  const crown=pilot?"#203548":chef?"#f8f4ed":farmer?straw:"#373631";
  const shade=pilot?"#101d31":chef?"#e0dbd1":farmer?"#956134":"#222321";
  const band=pilot?"#122332":chef?"#f1eadc":farmer?"#675238":"#27282a";
  const w=min(.111,max(.092,size.side+.007)),z0=(size.front+size.back)*.5;
  const d=max(.112,(size.front-size.back)*.5+.008);
  const y=.034,h=max(.095,size.crown-y+.017)+(chef?.051:0);
  const edge=(a:number,u:number,v:number):XYZ=>{
    const r=1+(chef?.039*cos(30*a)*THREE.MathUtils.smoothstep(v,.331,.607):0);
    const indent=farmer?.016*cos(a)*cos(a)*max(v-.735,0)*3:0;
    return [w*cos(a)*u*r,y+h*v-.008*sin(a)-indent,z0+d*sin(a)*u*r];
  };
  const shape=chef?[[.902,0],[.959,.016],[1,.267],[1,.285],[1.202,.65],[1.18,.88],[1.071,.973],[.92,1],[0,1]]:
    [[.94,.006],[1,.016],[1.018,.199],[.98,.221],[.969,.468],[.844,.751],[.675,.911],[.507,.98],[.292,1],[0,1]];
  const seg=chef?120:60;
  for(let i=0;i<seg;i++){
    const a=i*TAU/seg,t=(i+1)*TAU/seg;
    for(let j=1;j<shape.length;j++){
      const [u,v]=shape[j-1],[r,s]=shape[j];
      b.quad(edge(a,u,v),edge(a,r,s),edge(t,r,s),edge(t,u,v),
        j===1||j===3?shade:j===2?band:chef&&i%4===1?band:crown);
    }
    if(farmer||!chef&&i<seg/2){
      const rim=(a:number,reach:number):XYZ=>{
        const wave=farmer?sin(3*a)*.006-.002:.004-.017*cos(a)**2;
        const add=farmer?.092:.084*max(0,sin(a))**2;
        return [(w+reach*add)*cos(a),y+.005-.008*sin(a)+reach*wave,z0+(d+reach*add)*sin(a)];
      };
      b.quad(rim(a,0),rim(t,0),rim(t,1),rim(a,1),crown);
      b.beam(rim(a,1),rim(t,1),farmer?.003:.002,shade);
    }
    if(!chef&&i%10===0)for(let j=3;j<shape.length;j++){
      const [u,v]=shape[j-1],[r,s]=shape[j];
      b.beam(edge(a,u+.004,v),edge(a,r+.004,s),.0013,shade);
    }
    if(pilot&&i<seg/2){
      b.beam(edge(a,1.013,.123),edge(t,1.013,.123),.0015,brass);
    }
  }
  if(pilot){
    const mark=edge(Math.PI*.5,1.006,.357);
    const center:XYZ=[mark[0],mark[1],mark[2]+.001];
    b.ellipsoid(center,[.009,.011,.003],brass);
    for(const s of [-1,1])for(const row of [-1,1]){
      b.beam([.006*s,center[1]+.002*row,center[2]],
        [.024*s,center[1]+.004+.002*row,center[2]-.0025],.0013,brass);
    }
  }
}
function headphone(b:MeshBuilder,fit:Size){
  const r=max(fit.side,fit.ear)+.016,top=fit.crown+.016;
  const at=(a:number,offset:number):XYZ=>[r*cos(a),top*sin(a)-.005,-.096+offset];
  for(const d of [-.012,.012])for(let i=0;i<32;i++){
    b.beam(at(Math.PI*i/32,d),at(Math.PI*(i+1)/32,d),.0021,metal);
    if(i>3&&i<28)b.beam(at(Math.PI*i/32,d*.53),at(Math.PI*(i+1)/32,d*.53),.011,coal);
  }
  for(const s of [-1,1]){
    const x=s*(fit.ear+.009);
    b.ellipsoid([x,-.024,-.092],[.023,.055,.044],"#231e19");
    b.ellipsoid([x+s*.013,-.024,-.092],[.021,.049,.04],"#465253");
    b.beam([x+s*.022,-.024,-.092],[x+s*.031,-.024,-.092],.033,black);
    b.beam([x+s*.031,-.024,-.092],[x+s*.032,-.024,-.092],.021,metal);
    b.beam([x+s*.032,-.024,-.092],[x+s*.033,-.024,-.092],.019,black);
    b.cushion([x+s*.034,-.024,-.092],[.004,.011,.004],.002,brass,undefined,2);
    b.beam(at(s>0?0:Math.PI,0),[x+s*.019,-.027,-.092],.0054,black);
  }
}
function pencil(m:MeshBuilder,size:Size){
  const x=-size.ear*.909;
  m.beam([x,.002,-.136],[x+.006,.027,-.014],.0034,"#e49929");
  m.beam([x+.006,.027,-.015],[x+.006,.029,-.008],.0035,metal);
  m.beam([x+.006,.029,-.008],[x+.006,.03,-.004],.0032,"#cc736a");
  m.beam([x,.002,-.136],[x,0,-.146],.002,"#e8cc8a");
  m.beam([x,0,-.146],[x,-.0004,-.149],.001,coal);
}
export function fittedHeadgear(body:THREE.SkinnedMesh,head:THREE.Bone){
  let current:Kind|undefined;
  let fit:Size|undefined;
  const mount=new THREE.Group();
  mount.name="Work accessories";
  const opaque=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.362});
  const glass=new THREE.MeshPhysicalMaterial({color:"#b1cbd2",transparent:true,opacity:.087,
    roughness:.116,metalness:.123,clearcoat:.41,side:THREE.DoubleSide,depthWrite:false});
  glass.forceSinglePass=true;
  function clear(){
    for(const item of mount.children)(item as THREE.Mesh).geometry.dispose();
    mount.clear();
  }
  function update(duty:Duty,d2:number){
    const kind=equipment[duty];
    mount.visible=!!kind&&d2<280;
    if(!kind||kind===current||!mount.visible)return;
    clear();
    current=kind;
    fit??=measureHead(body,head);
    mount.position.copy(fit.pivot);
    if(!mount.parent)head.add(mount);
    const m=new MeshBuilder(),lens=new MeshBuilder();
    if(kind==="pencil")pencil(m,fit);
    else if(kind==="cans")headphone(m,fit);
    else if(kind==="baker"||kind==="cap"||kind==="pilot"||kind==="panama")hat(m,kind,fit);
    else spectacles(m,lens,kind,fit);
    const shell=new THREE.Mesh(m.build(),opaque);
    opaque.roughness=kind==="baker"||kind==="cap"||kind==="pilot"||kind==="panama"?.836:.326;
    opaque.metalness=kind==="wire"||kind==="amber"?.46:.083;
    shell.castShadow=shell.receiveShadow=true;
    shell.raycast=()=>{};
    mount.add(shell);
    if(lens.vertexCount){
      const pair=new THREE.Mesh(lens.build(),glass);
      pair.raycast=()=>{};
      mount.add(pair);
    }
  }
  return {update,dispose(){
    clear();current=undefined;
    glass.dispose();opaque.dispose();mount.removeFromParent();
  }};
}
