import {useEffect,useRef,useState} from "react";
import {Binoculars,ChevronDown,ChevronLeft,ChevronRight,X} from "lucide-react";
import {scenicKeys,SCENIC_VIEWS,useEdenStore,CAMERA_PRESETS,type CameraPresetId} from "../store";
import {fishingTrip} from "../scene/seamanship";
import "./scenic.css";

interface Toggle {open:boolean;change:(show:boolean)=>void}

export function ScenicButton({open,change}:Toggle){
  const active=useEdenStore(s=>s.cameraMode==="tour");
  const view=useEdenStore(s=>s.scenicView);
  const tour=useEdenStore(s=>s.takeTour);
  const exit=useEdenStore(s=>s.flyToPreset);
  function step(d:number){
    change(false);
    const n=scenicKeys.length;
    tour(scenicKeys[(scenicKeys.indexOf(view)+d+n)%n]);
  }
  return <div className="view-switch">
    {active&&<button onClick={()=>step(-1)} aria-label="上一个观景点" title="上一个观景点 ["><ChevronLeft/></button>}
    <button type="button" className="view-discover" aria-controls={open?"scenic-menu":undefined} aria-expanded={open}
      aria-haspopup="dialog" onClick={()=>change(!open)} title="探索海岸与城市">
      <Binoculars/>{active?SCENIC_VIEWS[view]:"观景"}<ChevronDown/>
    </button>
    {active&&<>
      <button onClick={()=>step(1)} aria-label="下一个观景点" title="下一个观景点 ]"><ChevronRight/></button>
      <button onClick={()=>{change(false);exit("overview");}} aria-label="退出观景" title="退出观景 Esc"><X/></button>
    </>}
  </div>;
}

function BoatStatus(){
  const [status,setStatus]=useState(fishingTrip.ops.phase);
  useEffect(()=>{
    const timer=window.setInterval(()=>setStatus(fishingTrip.ops.phase),450);
    return ()=>window.clearInterval(timer);
  },[]);
  return <div className="sailing-status"><i/>星湾渔 0716<span>{status}</span></div>;
}

export function ScenicMenu({open,change}:Toggle){
  const root=useRef<HTMLElement>(null);
  const active=useEdenStore(s=>s.cameraMode==="tour");
  const view=useEdenStore(s=>s.scenicView);
  const tour=useEdenStore(s=>s.takeTour);
  useEffect(()=>{
    if(!open)return;
    function outside(e:PointerEvent){
      const target=e.target;
      if(target instanceof Element&&!root.current?.contains(target)&&!target.closest(".view-switch"))change(false);
    }
    function key(e:KeyboardEvent){
      if(e.key!=="Escape")return;
      e.stopPropagation();
      change(false);
    }
    document.addEventListener("pointerdown",outside);
    window.addEventListener("keydown",key,true);
    return ()=>{
      document.removeEventListener("pointerdown",outside);
      window.removeEventListener("keydown",key,true);
    };
  },[open,change]);
  if(!open)return active&&view==="fishing"?<BoatStatus/>:null;
  return <section ref={root} className="scenic-menu" id="scenic-menu" role="dialog" aria-label="观景点">
    <header><span>沿岸与远洋</span><button type="button" onClick={()=>change(false)} aria-label="关闭观景菜单"><X size={16}/></button></header>
    <div className="scenic-cards">
      {scenicKeys.map(key=><button key={key} aria-pressed={active&&view===key} data-view={key}
        onClick={()=>{tour(key);change(false);}}>
        <img src={"/views/"+key+".webp"} alt=""/>
        <span>{SCENIC_VIEWS[key]}</span>
        {(key==="whales"||key==="reef")&&<kbd aria-hidden>{key==="whales"?"9":"0"}</kbd>}
      </button>)}
    </div>
    <nav className="scenic-overflow" aria-label="城市镜头">
      {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map(id=><button key={id}
        onClick={()=>{useEdenStore.getState().flyToPreset(id);change(false);}}>{CAMERA_PRESETS[id].shortLabel}</button>)}
    </nav>
    <footer>拖动环顾 · 滚轮或双指缩放 · 双击复位</footer>
  </section>;
}
