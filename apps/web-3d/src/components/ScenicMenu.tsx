import {ridingShots,westShots} from "../scene/bayCamera";
import {currentLine} from "../scene/metroCamera";
import {courtSoundOn,listenToCourt,silenceCourt,subscribeAudio} from "../scene/tennis/courtAudio";
import {shots,type TennisCamera} from "../scene/tennis/broadcast";
import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {AudioLines,Binoculars,ChevronDown,ChevronLeft,ChevronRight,X} from "lucide-react";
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
      <Binoculars/>{active?SCENIC_VIEWS[view]:"导览"}<ChevronDown/>
    </button>
    {active&&<>
      <button onClick={()=>step(1)} aria-label="下一个观景点" title="下一个观景点 ]"><ChevronRight/></button>
      <button onClick={()=>{change(false);exit("overview");}} aria-label="退出观景" title="退出观景 Esc"><X/></button>
    </>}
  </div>;
}

function CourtViews(){
  const active=useEdenStore(s=>s.tennisCamera);
  const change=useEdenStore(s=>s.setTennisCamera);
  const audio=useSyncExternalStore(subscribeAudio,courtSoundOn);
  function toggleAudio(){
    if(audio)silenceCourt();
    else void listenToCourt();
  }
  return <nav className="court-views" aria-label="网球场镜头">
    {(Object.keys(shots) as TennisCamera[]).map(id=><button key={id} type="button"
      onClick={()=>change(id)} aria-pressed={active===id}>{shots[id]}</button>)}
    {typeof AudioContext!=="undefined"&&<button className="court-sound" type="button"
      aria-pressed={audio} aria-label="球场音效" title={audio?"关闭球场音效":"开启球场音效"}
      onClick={toggleAudio}><AudioLines size={16}/></button>}
  </nav>;
}

function BayViews({canal}:{canal:boolean}){
  const current=useEdenStore(s=>canal?s.canalCamera:s.westCamera);
  return <nav className="court-views" aria-label={canal?"游船镜头":"长堤镜头"}>
    {canal?(Object.keys(ridingShots) as (keyof typeof ridingShots)[]).map(id=>
      <button key={id} type="button" onClick={()=>useEdenStore.getState().setCanalCamera(id)}
        aria-pressed={id===current}>{ridingShots[id]}</button>):
      (Object.keys(westShots) as (keyof typeof westShots)[]).map(id=>
        <button key={id} type="button" onClick={()=>useEdenStore.getState().setWestCamera(id)}
          aria-pressed={id===current}>{westShots[id]}</button>)}
  </nav>;
}

function TrainStatus(){
  const [notice,setNotice]=useState("");
  useEffect(()=>{
    const update=()=>setNotice(currentLine.status+"  ·  "+currentLine.stop);
    update();
    const timer=window.setInterval(update,230);
    return ()=>window.clearInterval(timer);
  },[]);
  return <div className="sailing-status train-status"><i/>西湾线<span>{notice}</span></div>;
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
  if(!open){
    if(active&&(view==="west"||view==="canal"))return <BayViews canal={view==="canal"}/>;
    if(active&&view==="metro")return <TrainStatus/>;
    if(active&&view==="tennis")return <CourtViews/>;
    return active&&view==="fishing"?<BoatStatus/>:null;
  }
  return <section ref={root} className="scenic-menu" id="scenic-menu" role="dialog" aria-label="观景点">
    <header><span>城市、海岸与远洋</span><button type="button" onClick={()=>change(false)} aria-label="关闭观景菜单"><X size={16}/></button></header>
    <div className="scenic-cards">
      {scenicKeys.map((key,i)=><button key={key} aria-pressed={active&&view===key} data-view={key}
        onClick={()=>{tour(key);change(false);}}>
        <i className="scenic-postcard" aria-hidden="true" style={{
          backgroundPosition:(i%3*50)+"% "+(Math.floor(i/3)*100/3)+"%",
        }}/>
        <span>{SCENIC_VIEWS[key]}</span>
        {(key==="whales"||key==="reef")&&<kbd aria-hidden>{key==="whales"?"9":"0"}</kbd>}
      </button>)}
    </div>
    <nav className="scenic-overflow" aria-label="城市镜头">
      {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map(id=><button key={id}
        onClick={()=>{useEdenStore.getState().flyToPreset(id);change(false);}}>{CAMERA_PRESETS[id].shortLabel}</button>)}
    </nav>
    <footer>拖动平移 · 右键旋转 · 滚轮或捏合缩放</footer>
  </section>;
}
