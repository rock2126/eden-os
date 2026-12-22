import {renderScale} from "../src/renderQuality";
import {describe,it,expect,vi} from "vitest";
import {PerspectiveCamera,Vector3} from "three";
import {CAMERA_PRESETS,scenicKeys,SCENIC_VIEWS} from "../src/store";
import {Panorama,WheelGesture,bindPanorama} from "../src/scene/panorama";
import {onChart,inWorld} from "../src/scene/anime/chart";
import {Arrival,callouts,liveFrame,sightAt,trackSubject,clearView} from "../src/scene/sights";
import {resetLens} from "../src/scene/tourCamera";
import {serviceAt} from "../src/scene/metro";
import {podPosition} from "../src/scene/humpback";
import {quietAfter,quietView} from "../src/scene/anime/FramePacer";

function setup(){
  const camera=new PerspectiveCamera(46,1.6,.095,2200);
  const p=new Panorama(camera);
  camera.position.set(...CAMERA_PRESETS.overview.pos);
  p.target.set(...CAMERA_PRESETS.overview.target);
  p.bounds();
  p.update();
  camera.updateMatrixWorld();
  return p;
}
const settle=(rig,hz=60)=>{for(let i=0;i<hz;i++)rig.step(1/hz);rig.camera.updateMatrixWorld()};
const distance=p=>p.camera.position.distanceTo(p.target);
const finite=p=>p.toArray().every(Number.isFinite);

describe("direct panorama input",()=>{
  it("pans in camera space, rotates a full turn and preserves orbit distance",()=>{
    const p=setup(),initial=distance(p),before=p.target.clone();
    p.pan(209,-96,900);settle(p);
    expect(p.target.distanceTo(before)).toBeGreaterThan(10);
    expect(distance(p)).toBeCloseTo(initial,4);
    const after=p.camera.position.clone();
    p.rotate(2*Math.PI,0);settle(p);
    expect(after.distanceTo(p.camera.position)).toBeLessThan(.002);
    p.zoom(.419);settle(p);
    expect(distance(p)).toBeCloseTo(.419*initial,3);
    p.zoom(1/.419);settle(p);
    expect(distance(p)).toBeCloseTo(initial,3);
  });
  it("uses the same damping at 30, 60 and 120 Hz",()=>{
    const out=[30,60,120].map(rate=>{
      const p=setup();p.pan(36,96,706);p.rotate(-.327,.286);p.zoom(.755,.1,.2);
      for(let j=0;j<rate*.2;j++)p.step(1/rate);
      return p.camera.position;
    });
    expect(out[0].distanceTo(out[2])).toBeLessThan(.001);
    expect(out[1].distanceTo(out[2])).toBeLessThan(.001);
  });
  it("lets a precise scrolling gesture build momentum without switching to zoom",()=>{
    const device=new WheelGesture();
    const read=(stamp,y,changes)=>device.read({timeStamp:stamp,deltaMode:0,deltaX:0,deltaY:y,...changes});
    expect(read(0,.247)).toBe("pan");
    expect(read(16,119.7)).toBe("pan");
    expect(read(49,53)).toBe("pan");
    expect(read(348,-165.5)).toBe("zoom");
    expect(read(450,-3,{deltaMode:1})).toBe("zoom");
    expect(read(456,122,{deltaX:18})).toBe("pan");
    expect(read(468,-6,{ctrlKey:true})).toBe("pinch");
    expect(read(485,-6,{shiftKey:true})).toBe("rotate");
  });
  it("does not fall through to a click when a drag ends, and releases listeners",()=>{
    const target=new EventTarget(),canvas=new EventTarget(),p=setup(),pick=vi.fn();
    Object.assign(canvas,{clientHeight:850,style:{touchAction:"auto",removeProperty(){}},
      getBoundingClientRect:()=>({left:0,top:0,width:1360,height:850})});
    vi.stubGlobal("window",target);
    const emit=(type,x,y,extra={})=>canvas.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),
      {pointerId:5,button:0,clientX:x,clientY:y,pointerType:"mouse"},extra));
    try{
      const off=bindPanorama(canvas,p,{begin:()=>true,reset:vi.fn(),pick});
      emit("pointerdown",40,40);emit("pointermove",350,70);emit("pointerup",350,70);
      expect(emit("click",350,70)).toBe(false);
      expect(pick).not.toHaveBeenCalled();
      emit("pointerdown",40,40);emit("pointerup",40,40);emit("click",40,40);
      expect(pick).toHaveBeenCalledWith(40,40);
      off();
      expect(canvas.style.touchAction).toBe("auto");
      emit("click",50,50);
      expect(pick).toHaveBeenCalledTimes(1);
    }finally{vi.unstubAllGlobals()}
  });
  it("accepts a pinch, a twist and a cancelled touch before the next gesture",()=>{
    const p=setup(),canvas=new EventTarget(),d=distance(p);
    vi.stubGlobal("window",new EventTarget());
    Object.assign(canvas,{clientHeight:800,style:{touchAction:"",removeProperty(){}},
      getBoundingClientRect:()=>({left:0,top:0,width:390,height:800})});
    const emit=(type,pointerId,clientX,clientY)=>canvas.dispatchEvent(Object.assign(
      new Event(type),{pointerId,button:0,pointerType:"touch",clientX,clientY}));
    try{
      const off=bindPanorama(canvas,p,{begin:()=>true,reset:vi.fn()});
      emit("pointerdown",1,136,320);emit("pointerdown",2,257,320);
      emit("pointermove",1,62,345);emit("pointermove",2,323,298);
      emit("pointercancel",1,62,345);emit("pointercancel",2,323,298);
      settle(p);
      expect(distance(p)).toBeLessThan(.51*d);
      const aim=p.target.clone();
      emit("pointerdown",8,40,35);emit("pointermove",8,212,80);emit("pointerup",8,212,80);
      settle(p);
      expect(p.target.distanceTo(aim)).toBeGreaterThan(4);
      off();
    }finally{vi.unstubAllGlobals()}
  });
  it("can dive, surface and take over an actual underwater pose without jumping to town",()=>{
    const p=setup();
    p.moveTo(-12,63);settle(p);
    p.focus(0,0);settle(p);
    expect(p.camera.position.y).toBeLessThan(-.91);
    p.update();p.pan(36,0,800);settle(p);
    expect(p.target.z).toBeGreaterThan(50);
    expect(p.camera.position.y).toBeLessThan(-.9);
    p.focus(0,0);settle(p);
    expect(p.camera.position.y).toBeGreaterThan(.3);
    p.moveTo(-1e6,1e6);settle(p);
    expect(p.target.z).toBe(435);
    expect(p.target.x).toBeGreaterThan(-550);
    p.zoom(NaN,1,1);p.zoom(0);settle(p);expect(finite(p.camera.position)).toBe(true);
  });
  it("paces only inactive panoramas, never a live follow or active visitor",()=>{
    expect(quietView(quietAfter,0,"playing","orbit")).toBe(true);
    expect(quietView(quietAfter,1,"playing","orbit")).toBe(false);
    for(const mode of ["tour","first_person","follow"])expect(quietView(60000,0,"playing",mode)).toBe(false);
  });
});

describe("the twelve chart and in-world subjects",()=>{
  it("round trips chart coordinates from the west coast to the whales",()=>{
    expect(scenicKeys).toHaveLength(18);
    expect(new Set(Object.values(SCENIC_VIEWS)).size).toBe(18);
    expect(Object.keys(callouts).sort()).toEqual([...scenicKeys].sort());
    for(let x=-543;x<375;x+=23)for(let z=-325;z<434;z+=17){
      const [a,b]=inWorld(...onChart(x,z));
      expect(a).toBeCloseTo(x,5);expect(b).toBeCloseTo(z,5);
    }
  });
  it("carries the real moving subject through wheel zoom and orbit on desktop and portrait screens",()=>{
    for(const aspect of [1.6,.46])for(const id of scenicKeys){
      const p=setup(),lens=resetLens(),loc=new Vector3(),next=new Vector3();
      liveFrame(id,16,"clear",false,aspect,p.camera.position,p.target,lens);
      p.update();p.tracking=true;
      const r=distance(p),offset=p.target.clone();
      p.zoom(.61,1,-1);p.rotate(.422,.15);settle(p);
      expect(distance(p),id).toBeCloseTo(.61*r,3);
      expect(offset.distanceTo(p.target),id).toBeLessThan(.0001);
      trackSubject(id,16,"clear",false,loc,lens);
      trackSubject(id,16.173,"clear",false,next,lens);
      const delta=next.sub(loc);
      p.carry(delta);settle(p);
      expect(p.target.distanceTo(offset.add(delta)),id).toBeLessThan(.0001);
      p.zoom(1.5);settle(p);
      expect(distance(p),id).toBeCloseTo(.915*r,3);
      clearView(id,p.camera.position,p.target);
      expect(finite(p.camera.position),id).toBe(true);
    }
  });
  it("updates location dots from the same train and whale clocks",()=>{
    const point=new Vector3();
    for(let t=0;t<174;t+=.623){
      sightAt("metro",t,"clear",false,point);
      expect(point.x).toBeCloseTo(serviceAt(t,1).x,6);
      for(const [id,index] of [["whales",0],["deep",1]]){
        sightAt(id,t,"typhoon",false,point);
        const h=podPosition(t,index,"typhoon");
        expect(point.distanceTo(new Vector3(h.x,h.y,h.z))).toBeLessThan(.001);
      }
    }
  });
  it("opens the view to both baselines on a cross-court handover",()=>{
    const cam=new PerspectiveCamera(46,16/9,.095,2200);
    const aim=new Vector3(-11,.95,0),target=new Vector3(11,.95,0);
    const begin=new Vector3(-10,1.67,3),end=new Vector3(10,1.67,3);
    const arrival=new Arrival();
    arrival.begin(begin,aim,end,true);
    expect(arrival.advance(.835,cam.position,aim,end,target)).toBe(true);
    cam.lookAt(aim);
    cam.updateMatrixWorld();
    for(const baseline of [-12,12]){
      const ndc=new Vector3(baseline,1,0).project(cam);
      expect(Math.abs(ndc.x)).toBeLessThan(.96);
      expect(Math.abs(ndc.y)).toBeLessThan(1);
    }
    expect(arrival.advance(.85,cam.position,aim,end,target)).toBe(false);
    arrival.begin(begin,aim,end);
    expect(arrival.advance(.6,cam.position,aim,end,target)).toBe(false);
  });
  it("keeps every route finite through a full cycle and does not jump on handover",()=>{
    const eye=new Vector3(),aim=new Vector3(),arrival=new Arrival();
    for(const id of scenicKeys){
      const lens=resetLens();
      for(let frame=0;frame<680;frame++){
        liveFrame(id,frame*.247,"clear",false,1.62,eye,aim,lens);
        if(!finite(eye)||!finite(aim)||eye.distanceTo(aim)<.29)throw Error(id+" at "+frame);
      }
      const p=setup(),start=p.camera.position.clone();
      arrival.begin(start,p.target,eye);
      arrival.advance(0,p.camera.position,p.target,eye,aim);
      expect(start.distanceTo(p.camera.position)).toBe(0);
      expect(arrival.advance(2,p.camera.position,p.target,eye,aim)).toBe(false);
    }
  });
});

it("distinguishes quality presets while capping the rotated drawing buffer",()=>{
  for(const [w,h,d,touch] of [[390,844,3,true],[1366,768,1,false],[1440,900,2,false]]){
    const scale=mode=>renderScale(mode,w,h,d,touch);
    expect(scale("high")).toBeGreaterThan(scale("auto"));
    expect(scale("auto")).toBeGreaterThan(scale("eco"));
    expect(scale("high")).toBe(renderScale("high",h,w,d,touch));
    expect(scale("high")**2*w*h).toBeLessThanOrEqual(touch?2500001:6000001);
  }
  expect(renderScale("auto",3840,2160,2,false)**2*3840*2160).toBeCloseTo(3800000);
});
