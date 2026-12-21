import {renderScale} from "../../renderQuality";
import {useEffect,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import {useEdenStore} from "../../store";

// The renderer follows the display during interaction and performances.
// A stationary view still shows the tide and people, at half-rate. A
// hidden tab never schedules the next frame.
export const quietAfter=12000;
export function quietView(now:number,active:number,phase:string,mode:string){
  return phase==="playing"&&mode==="orbit"&&now-active>=quietAfter;
}

export function FramePacer({touch}:{touch:boolean}){
  const quality=useEdenStore(s=>s.quality);
  const size=useThree(s=>s.size);
  const cap=renderScale(quality,size.width,size.height,window.devicePixelRatio,touch);
  const invalidate=useThree(s=>s.invalidate);
  const setDpr=useThree(s=>s.setDpr);
  const timer=useRef(0);
  const busy=useRef(performance.now());
  const budget=useRef({frames:0,slow:0,fast:0,hold:0});
  useEffect(()=>{
    setDpr(cap);
    budget.current={frames:0,slow:0,fast:0,hold:performance.now()+1800};
    invalidate();
  },[cap,quality,setDpr,invalidate]);
  useEffect(()=>{
    function wake(){
      busy.current=performance.now();
      if(timer.current){window.clearTimeout(timer.current);timer.current=0}
      if(!document.hidden)invalidate();
    }
    const ac=new AbortController();
    const opt={passive:true,capture:true,signal:ac.signal};
    const move=(e:PointerEvent)=>{if(e.buttons)wake()};
    for(const event of ["pointerdown","wheel","gesturechange","keydown","resize","eden:travel","eden:adjust"])
      window.addEventListener(event,wake,opt);
    window.addEventListener("pointermove",move,opt);
    document.addEventListener("visibilitychange",wake,opt);
    wake();
    return ()=>{ac.abort();window.clearTimeout(timer.current);timer.current=0};
  },[invalidate]);
  useFrame(({viewport},dt)=>{
    if(document.hidden)return;
    const s=useEdenStore.getState();
    const now=performance.now();
    if(quietView(now,busy.current,s.gamePhase,s.cameraMode)){
      if(!timer.current)timer.current=window.setTimeout(()=>{
        timer.current=0;
        if(!document.hidden)invalidate();
      },20);
      return;
    }
    invalidate();
    // A single large camera cut, loading frame or return from a background
    // tab is not evidence of sustained GPU pressure.
    const b=budget.current;
    if(quality!=="auto"||s.gamePhase!=="playing"||dt>.18||dt<.004||now<b.hold)return;
    b.slow+=Number(dt>.027);b.frames++;
    if(b.frames<72)return;
    const floor=Math.min(cap,Math.max(1,cap*.65));
    const current=viewport.dpr;
    b.fast=b.slow<3?b.fast+1:0;
    const next=b.slow>19?Math.max(floor,current-.175):b.fast>=5?Math.min(cap,current+.075):current;
    if(Math.abs(next-current)>.01){
      setDpr(next);b.fast=0;b.hold=now+2200;
    }
    b.slow=b.frames=0;
  },-3);
  return null;
}
