import {MathUtils, PerspectiveCamera, Vector2, Vector3} from "three";
import {getGroundHeight, WORLD_BOUNDS} from "./worldPhysics";
import type {MapSectorRecord} from "@eden/shared";

const {clamp,lerp}=MathUtils;
const halfPi=Math.PI*.5;

// A continuous surveying camera. Coordinates are in world metres. The centre
// of the view, rather than the camera, is bounded to inhabited land + sea.
export class Panorama {
  readonly target=new Vector3();
  readonly aim=new Vector3();
  private radius=1;
  private azimuth=0;
  private pitch=0;
  private distance=1;
  private yaw=0;
  private elevation=0;
  private water=false;
  private minX=WORLD_BOUNDS.minX;
  private maxX=WORLD_BOUNDS.maxX;
  private minZ=WORLD_BOUNDS.minZ;
  private maxZ=435;
  private offset=new Vector3();
  private grabbed=new Vector3();
  private arranged=false;
  private moving=false;

  constructor(readonly camera:PerspectiveCamera){}

  bounds(sectors?:MapSectorRecord[]){
    this.minX=WORLD_BOUNDS.minX;
    this.maxX=WORLD_BOUNDS.maxX;
    this.minZ=WORLD_BOUNDS.minZ;
    this.maxZ=435;
    for(const s of sectors??[]){
      this.minX=Math.min(this.minX,s.centerX-s.size*.5);
      this.maxX=Math.max(this.maxX,s.centerX+s.size*.5);
      this.minZ=Math.min(this.minZ,s.centerZ-s.size*.5);
      this.maxZ=Math.max(this.maxZ,s.centerZ+s.size*.5);
    }
  }
  // A scripted shot may hand the camera back while standing, sitting,
  // underwater or half-way through a fly-to. Adopt the actual pose once.
  update(){
    this.arranged=false;
    this.moving=false;
    this.camera.lookAt(this.target);
  }
  acquire(){
    if(this.arranged)return;
    const v=this.offset.copy(this.camera.position).sub(this.target);
    this.radius=this.distance=clamp(v.length(),.32,970);
    this.azimuth=this.yaw=Math.atan2(v.x,v.z);
    this.pitch=this.elevation=Math.atan2(v.y,Math.hypot(v.x,v.z));
    this.aim.copy(this.target);
    this.water=this.camera.position.y<-.74;
    this.arranged=true;
  }
  private limit(){
    this.aim.x=clamp(this.aim.x,this.minX,this.maxX);
    this.aim.z=clamp(this.aim.z,this.minZ,this.maxZ);
    this.aim.y=clamp(this.aim.y,this.water?-15:.14,115);
    this.moving=true;
  }
  moveTo(x:number,z:number,height?:number){
    this.acquire();
    this.aim.x=x;
    this.aim.z=z;
    this.aim.y=height??Math.max(getGroundHeight(x,z)+1.43,Math.min(9,.078*this.distance+1.26));
    this.water=false;
    this.distance=clamp(this.distance,19,125);
    this.elevation=clamp(this.elevation,.264,1.391);
    this.limit();
  }
  // Local right and forward on the ground. Unlike screen-space panning the
  // camera does not sink below the streets when dragged at a low angle.
  pan(dx:number,dy:number,height:number){
    this.acquire();
    const m=2*Math.tan(this.camera.getEffectiveFOV()*Math.PI/360)*this.distance/Math.max(1,height);
    const u=-dx*m,v=-dy*m/Math.max(.414,Math.sin(this.elevation));
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    this.aim.x+=u*c+v*s;
    this.aim.z+=v*c-u*s;
    this.limit();
  }
  rotate(horizontal:number,vertical:number){
    this.acquire();
    this.yaw-=horizontal;
    this.elevation=clamp(this.elevation+vertical,this.water?-1.334:-.63,halfPi-.014);
    this.limit();
  }
  // Cursor-centred dolly. For rays near the horizon the focus plane is
  // used instead of projecting to a point kilometres behind the skyline.
  zoom(factor:number,nx=0,ny=0){
    this.acquire();
    const next=clamp(this.distance*factor,.92,715);
    const fraction=1-next/this.distance;
    const h=this.distance*Math.tan(this.camera.getEffectiveFOV()*Math.PI/360);
    const dx=nx*h*this.camera.aspect,dy=h*ny;
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw);
    const front=dy*Math.sin(this.elevation),above=dy*Math.cos(this.elevation);
    this.grabbed.set(c*dx-s*front,above,-s*dx-c*front);
    this.aim.addScaledVector(this.grabbed,fraction);
    if(fraction>0&&this.aim.y>2.3&&!this.water){
      const floor=getGroundHeight(this.aim.x,this.aim.z)+1.54;
      const lower=Math.min(this.aim.y,Math.max(floor,1.54));
      this.aim.y=lerp(this.aim.y,lower,fraction*MathUtils.smoothstep(next,24,64)*.61);
    }
    if(next>10&&fraction<0){
      if(this.water){this.water=false;this.aim.y=1.36;}
      this.aim.y=Math.max(this.aim.y,Math.min(16,next*.075));
      this.elevation=Math.max(this.elevation,Math.min(.53,Math.max(0,next-110)*.00161));
    }
    this.distance=next;
    this.limit();
  }
  step(dt:number){
    if(!this.moving)return false;
    const follow=1-Math.exp(-Math.min(.1,dt)*17.6);
    this.target.lerp(this.aim,follow);
    this.radius=lerp(this.radius,this.distance,follow);
    this.azimuth=lerp(this.azimuth,this.yaw,follow);
    this.pitch=lerp(this.pitch,this.elevation,follow);
    const left=Math.abs(this.distance-this.radius)+this.target.distanceTo(this.aim)
      +this.radius*(Math.abs(this.azimuth-this.yaw)+Math.abs(this.pitch-this.elevation));
    if(left<this.distance*.000054){
      this.target.copy(this.aim);
      this.radius=this.distance;
      this.azimuth=this.yaw%=2*Math.PI;
      this.pitch=this.elevation;
      this.moving=false;
    }
    const plane=this.radius*Math.cos(this.pitch);
    const v=this.camera.position.set(this.target.x+Math.sin(this.azimuth)*plane,
      this.target.y+this.radius*Math.sin(this.pitch),this.target.z+Math.cos(this.azimuth)*plane);
    if(!this.water){
      const minimum=Math.max(.29,getGroundHeight(v.x,v.z)+.42);
      v.y=Math.max(minimum,v.y);
    }else v.y=clamp(v.y,-20,-.91);
    this.camera.lookAt(this.target);
    return true;
  }
}

export type WheelMotion="pan"|"rotate"|"pinch"|"zoom";
export class WheelGesture {
  private precise=false;
  private last=-Infinity;
  read(e:Pick<WheelEvent,"deltaX"|"deltaY"|"deltaMode"|"ctrlKey"|"shiftKey"|"metaKey"|"timeStamp">):WheelMotion{
    if(e.ctrlKey||e.metaKey)return "pinch";
    if(e.shiftKey)return "rotate";
    // Trackpads supply pixel deltas with a ramp-up and momentum tail;
    // traditional wheels send ticks (some browsers convert each to 100px).
    if(e.timeStamp-this.last>165)this.precise=false;
    this.last=e.timeStamp;
    if(e.deltaMode!==0)this.precise=false;
    else if(e.deltaX!==0||Math.abs(e.deltaY)<42)this.precise=true;
    return this.precise?"pan":"zoom";
  }
}

type Finger={x:number;y:number;button:number};
type GestureEvent=Event&{scale:number;rotation?:number;clientX:number;clientY:number};
type Handlers={begin:()=>boolean;reset:()=>void};

export function bindPanorama(canvas:HTMLCanvasElement,rig:Panorama,{begin,reset}:Handlers){
  const pointers=new Map<number,Finger>();
  const wheel=new WheelGesture();
  const first=new Vector2();
  let drag=false,ignoreClick=false,pinch=0,twist=0,lastTap=-Infinity;
  const lastPoint=new Vector2();
  const saved=canvas.style.touchAction;
  canvas.style.touchAction="none";
  function down(e:PointerEvent){
    if(e.button>2)return;
    if(pointers.size===0){
      first.set(e.clientX,e.clientY);
      drag=false;ignoreClick=false;
    }
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:e.button});
    if(pointers.size>1)ignoreClick=true;
    canvas.setPointerCapture?.(e.pointerId);
  }
  function zoom(f:number,x:number,y:number){
    const rect=canvas.getBoundingClientRect();
    rig.zoom(f,2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
  }
  function move(e:PointerEvent){
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const x=e.clientX,y=e.clientY;
    if(!drag&&pointers.size===1&&Math.hypot(x-first.x,y-first.y)<(e.pointerType==="touch"?6:3))return;
    if(!begin())return;
    drag=ignoreClick=true;
    canvas.style.cursor="grabbing";
    const dx=x-p.x,dy=y-p.y;
    const h=Math.max(1,canvas.clientHeight);
    if(pointers.size>1){
      const q=Array.from(pointers.values()).find(i=>i!==p)!;
      const a=p.x-q.x,b=p.y-q.y,c=x-q.x,d=y-q.y;
      const prev=Math.hypot(a,b),next=Math.hypot(c,d);
      rig.pan(.5*dx,0,h);
      rig.rotate(0,dy*1.3/h);
      if(prev>18&&next>18){
        zoom(prev/next,.5*(q.x+x),.5*(q.y+y));
        rig.rotate(Math.atan2(a*d-b*c,a*c+b*d),0);
      }
    }else if(p.button!==0||e.shiftKey||e.altKey||e.ctrlKey){
      rig.rotate(dx*4.15/h,dy*2.69/h);
    }else rig.pan(dx,dy,h);
    p.x=x;p.y=y;
    e.stopPropagation();
  }
  function up(e:PointerEvent){
    if(!pointers.delete(e.pointerId))return;
    if(canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    if(e.type==="pointerup"&&!ignoreClick&&e.button===0&&e.pointerType==="touch"){
      if(e.timeStamp-lastTap<315&&Math.hypot(e.clientX-lastPoint.x,e.clientY-lastPoint.y)<33&&begin()){
        zoom(.409,e.clientX,e.clientY);lastTap=-Infinity;ignoreClick=true;
      }else{lastTap=e.timeStamp;lastPoint.set(e.clientX,e.clientY);}
    }
    if(!pointers.size)canvas.style.removeProperty("cursor");
  }
  function click(e:MouseEvent){
    if(ignoreClick){e.stopImmediatePropagation();e.preventDefault();}
  }
  function double(e:MouseEvent){
    if(ignoreClick||!begin())return;
    zoom(.409,e.clientX,e.clientY);e.stopPropagation();
  }
  function roll(e:WheelEvent){
    if(!begin())return;
    e.preventDefault();
    const motion=wheel.read(e);
    const unit=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
    const dx=e.deltaX*unit,dy=e.deltaY*unit;
    if(motion==="rotate")rig.rotate((dx||dy)*.0047,dx?dy*.003:0);
    else if(motion==="pan")rig.pan(-dx,-dy,canvas.clientHeight);
    else if(!pinch)zoom(Math.exp(clamp(dy*(motion==="pinch"?.0102:.00231),-.95,.95)),e.clientX,e.clientY);
  }
  function gesture(e:Event){
    if(!begin())return;
    e.preventDefault();
    const g=e as GestureEvent;
    if(e.type==="gestureend"){pinch=0;return;}
    if(e.type==="gesturechange"&&pinch>0&&g.scale>0){
      zoom(pinch/g.scale,g.clientX,g.clientY);
      rig.rotate(((g.rotation??0)-twist)*Math.PI/180,0);
    }
    pinch=g.scale;
    twist=g.rotation??0;
  }
  function keys(e:KeyboardEvent){
    const el=e.target as HTMLElement;
    if(e.metaKey||e.ctrlKey||e.altKey||el.isContentEditable||/INPUT|TEXTAREA|SELECT|BUTTON/.test(el.tagName))return;
    if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","+","-","="].includes(e.key)||!begin())return;
    e.preventDefault();
    const dx=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft");
    const dy=Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp");
    if(e.key==="Home")reset();
    else if(!dx&&!dy)rig.zoom(e.key==="-"?1.25:.8);
    else if(e.shiftKey)rig.rotate(-dx*.15,dy*.12);
    else rig.pan(-dx*73,-dy*73,canvas.clientHeight);
  }
  function cancel(){
    pointers.clear();pinch=0;drag=false;
    canvas.style.removeProperty("cursor");
  }
  const ac=new AbortController();
  const opt={signal:ac.signal,capture:true};
  canvas.addEventListener("pointerdown",down,opt);
  canvas.addEventListener("pointermove",move,opt);
  canvas.addEventListener("pointerup",up,opt);
  canvas.addEventListener("pointercancel",up,opt);
  canvas.addEventListener("lostpointercapture",up,opt);
  canvas.addEventListener("click",click,opt);
  canvas.addEventListener("dblclick",double,opt);
  canvas.addEventListener("contextmenu",e=>e.preventDefault(),opt);
  canvas.addEventListener("wheel",roll,{...opt,passive:false});
  for(const event of ["gesturestart","gesturechange","gestureend"])
    canvas.addEventListener(event,gesture,{...opt,passive:false});
  window.addEventListener("blur",cancel,opt);
  window.addEventListener("keydown",keys,opt);
  return ()=>{cancel();canvas.style.touchAction=saved;ac.abort();};
}
