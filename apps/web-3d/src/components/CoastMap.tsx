import {scoreLines} from "../scene/tennis/Scoreboard";
import {getAtmosphere} from "../scene/Atmosphere";
import {beachGuests,visitorNames} from "../scene/shoreStroll";
import {bayLife} from "../scene/tennis/westLife";
import {animalPlaces,isAnimal} from "../scene/anime/wildPlaces";
import {useEffect,useRef,useState,useSyncExternalStore,type PointerEvent} from "react";
import {
  Cat,Dog,Leaf,MountainSnow,PawPrint,Anchor,AudioLines,Bird,Building2,ChevronDown,Clapperboard,Compass,Crosshair,FerrisWheel,
  Fish,Hand,Map as MapIcon,Maximize2,Minimize2,Minus,Navigation2,Plus,Sailboat,Ship,
  TrainFront,Umbrella,Volleyball,Waves,WavesLadder,
} from "lucide-react";
import {SCENIC_VIEWS,useEdenStore,type ScenicView} from "../store";
import {inWorld,onChart,viewPosition} from "../scene/anime/chart";
import {sights,callouts,type Sight} from "../scene/sights";
import {currentLine} from "../scene/metroCamera";
import {fishingTrip} from "../scene/seamanship";
import {courtSoundOn,listenToCourt,silenceCourt,subscribeAudio} from "../scene/tennis/courtAudio";
import "./coast-map.css";

const icons={tennis:Volleyball,metro:TrainFront,west:FerrisWheel,canal:Sailboat,city:Building2,
  whales:Waves,deep:WavesLadder,reef:Fish,gulls:Bird,fishing:Ship,quay:Anchor,shore:Umbrella,
  cats:Cat,dogs:Dog,tiger:PawPrint,fox:MountainSnow,pasture:Leaf,birds:Bird};
const moveTo=(x:number,z:number)=>window.dispatchEvent(new CustomEvent("eden:travel",{detail:{x,z}}));
const adjust=(detail:string)=>window.dispatchEvent(new CustomEvent("eden:adjust",{detail}));
const picture=(id:ScenicView,index:number)=>{
  const animal=isAnimal(id);
  const i=animal?Object.keys(animalPlaces).indexOf(id):index;
  return {backgroundPosition:(i%3*50)+"% "+(Math.floor(i/3)*100/(animal?1:3))+"%"};
};

function WorldPin({spot}:{spot:Sight}){
  const Icon=icons[spot.id];
  return <div className="place-spot" hidden aria-hidden="true" ref={el=>{
    if(spot.onScreen!==el){spot.visible=false;spot.px=-500;spot.py=-500}
    spot.onScreen=el??undefined;
  }}>
    <i><Icon/></i><span>{SCENIC_VIEWS[spot.id]}</span>
  </div>;
}

function MovingStatus({view}:{view:ScenicView}){
  const [message,setMessage]=useState("");
  useEffect(()=>{
    function update(){
      setMessage(view==="tennis"?scoreLines()[0]:view==="metro"?currentLine.status+" · "+currentLine.stop:
        view==="fishing"?fishingTrip.ops.phase:"");
    }
    update();
    if(view!=="tennis"&&view!=="metro"&&view!=="fishing")return;
    const timer=window.setInterval(update,360);
    return ()=>window.clearInterval(timer);
  },[view]);
  return message?<small>{message}</small>:null;
}

function friendsStatus(){
  if(!bayLife.playing)return bayLife.players.map(p=>p.message);
  return scoreLines().slice(1);
}
function ClubFriends(){
  const who=useEdenStore(s=>s.tennisCamera);
  const follow=useEdenStore(s=>s.setTennisCamera);
  const [state,refresh]=useState(friendsStatus);
  useEffect(()=>{
    const tick=window.setInterval(()=>refresh(before=>{
      const next=friendsStatus();
      return next.some((v,i)=>before[i]!==v)?next:before;
    }),351);
    return ()=>clearInterval(tick);
  },[]);
  return <div className="bay-friends" aria-label="西湾球友">
    {bayLife.players.map((p,i)=>{
      const key=p.id?"shawn":"mei",active=key===who;
      return <button type="button" key={p.key} aria-label={"跟随 "+p.name}
        aria-pressed={active} title={p.name+" · "+state[i]+"　"+p.reason}
        onClick={()=>follow(active?"director":key)}>
        <i style={{backgroundPositionX:i?"100%":"0%"}}/>
        <span>{bayLife.playing?<b className="live-score">{state[i]}</b>:<>{p.name}<small>{state[i]}</small></>}</span>
      </button>;
    })}
  </div>;
}

function BeachFriends(){
  const visitor=useEdenStore(s=>s.beachCamera);
  const follow=useEdenStore(s=>s.setBeachCamera);
  const closed=useEdenStore(s=>{
    const light=getAtmosphere(s.dayNightMode,s.snapshot?.stats.worldTimeHour??12,s.snapshot?.cityState.activeWeather??"clear");
    return light.storm?"风雨中，游客已离开海滩":light.night?"夜深了，游客已离开海滩":"";
  });
  if(closed)return <small className="coast-closed">{closed}</small>;
  return <div className="beach-friends" aria-label="海滩游客">
    {beachGuests.map((id,i)=><button key={id} type="button" aria-label={"跟随 "+visitorNames[id]}
      aria-pressed={id===visitor} onClick={()=>follow(id===visitor?undefined:id)}>
      <i style={{backgroundPosition:(i%2)*100+"% "+Math.floor(i/2)*100+"%"}}/>
      {visitorNames[id]}
    </button>)}
  </div>;
}

function CourtSound(){
  const audio=useSyncExternalStore(subscribeAudio,courtSoundOn);
  if(typeof AudioContext==="undefined")return null;
  return <button type="button" aria-pressed={audio} aria-label="球场音效" title="球场音效"
    onClick={()=>{if(audio)silenceCourt();else void listenToCourt()}}><AudioLines/></button>;
}

export function CoastMap(){
  const enabled=useEdenStore(s=>(s.cameraMode==="orbit"||s.cameraMode==="tour")&&!s.activeModal&&!s.commandPaletteOpen&&!s.leftDrawerOpen&&!s.selectedAgentId);
  const current=useEdenStore(s=>s.cameraMode==="tour"?s.scenicView:null);
  const focus=useEdenStore(s=>s.takeTour);
  const player=useEdenStore(s=>s.tennisCamera);
  const beach=useEdenStore(s=>s.beachCamera);
  const directed=useEdenStore(s=>s.directed);
  const toggleDirector=useEdenStore(s=>s.toggleDirector);
  const [open,setOpen]=useState(()=>window.innerWidth>=1240&&window.innerHeight>=660);
  const [large,expand]=useState(false);
  const [peek,setPeek]=useState<ScenicView|null>(null);
  const [hint,showHint]=useState(true);
  const marker=useRef<HTMLButtonElement>(null);
  const paper=useRef<HTMLDivElement>(null);
  const chartGesture=useRef(0);
  const pointer=useRef<number>();
  const press=useRef<{x:number;y:number}>();
  const dragged=useRef(false);
  const narrow=window.innerWidth<=820;
  useEffect(()=>{
    function hide(){showHint(false)}
    function show(){setOpen(true);expand(true);setPeek(null);hide()}
    const timer=window.setTimeout(hide,4800);
    const ac=new AbortController();
    window.addEventListener("eden:show-map",show,{signal:ac.signal});
    for(const event of ["keydown","pointerdown","wheel"])window.addEventListener(event,hide,{signal:ac.signal,once:true,passive:true});
    return ()=>{window.clearTimeout(timer);ac.abort()};
  },[]);
  useEffect(()=>{
    if(!enabled||!open)return;
    let previous="";
    function update(){
      const {x,z,yaw}=viewPosition;
      const [u,v]=onChart(x,z);
      const pos=(100*u).toFixed(2)+"%",top=(100*v).toFixed(2)+"%",angle=yaw.toFixed(3);
      const value=pos+top+angle;
      const el=marker.current;
      if(!el||value===previous)return;
      el.style.left=pos;
      el.style.top=top;
      el.style.transform="translate(-50%,-50%) rotate("+angle+"rad)";
      previous=value;
    }
    function wheel(e:WheelEvent){
      e.preventDefault();
      const el=(e.target as Element).closest<HTMLElement>("[data-sight]");
      const id=el?.dataset.sight as ScenicView|undefined;
      if(performance.now()<chartGesture.current)return;
      const live=useEdenStore.getState();
      const view=live.cameraMode==="tour"?live.scenicView:null;
      if(id&&id!==view&&e.deltaY<0){chartGesture.current=performance.now()+875;focus(id);return}
      if(e.deltaY!==0){
        chartGesture.current=performance.now()+108;
        adjust(e.deltaY>0?"out":"in");
      }
    }
    const panel=paper.current;
    panel?.addEventListener("wheel",wheel,{passive:false});
    update();
    window.addEventListener("eden:bearing",update);
    return ()=>{
      panel?.removeEventListener("wheel",wheel);
      window.removeEventListener("eden:bearing",update);
      pointer.current=undefined;
    };
  },[enabled,open,focus]);
  useEffect(()=>{
    if(!enabled)return;
    function hotkey(e:KeyboardEvent){
      if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
      const t=e.target as HTMLElement;
      if(t.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(t.tagName))return;
      if(e.code==="KeyM"){setOpen(v=>!v);expand(false);setPeek(null)}
      if(e.key==="Escape"&&large){expand(false);e.stopPropagation()}
    }
    window.addEventListener("keydown",hotkey,true);
    return ()=>window.removeEventListener("keydown",hotkey,true);
  },[enabled,large]);

  function move(e:PointerEvent<HTMLDivElement>){
    if(e.pointerId!==pointer.current)return;
    // A drag can start on a moving marker or photograph. Preserve the
    // normal click until a genuine drag has crossed the touch slop.
    if(press.current){
      if(Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)<5)return;
      press.current=undefined;
      dragged.current=true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setPeek(null);
    }
    const {left,top,width,height}=e.currentTarget.getBoundingClientRect();
    const [x,z]=inWorld((e.clientX-left)/width,(e.clientY-top)/height);
    moveTo(x,z);
  }
  if(!enabled)return null;
  const name=peek??current;
  const playerName=!peek&&current==="shore"&&beach?visitorNames[beach]:!peek&&current==="tennis"?(player==="mei"?"Mei":player==="shawn"?"Shawn":""):"";
  return <>
    {!current&&sights.map(spot=><WorldPin key={spot.id} spot={spot}/>)}
    {hint&&!current&&<div role="status" className="panorama-hint">
      {narrow?"轻点地标靠近 · 单指平移 · 双指缩放或旋转":"拖动平移　右键或 Shift 拖动旋转　滚轮或捏合缩放　点地标靠近"}
    </div>}
    {!open?<button type="button" aria-label="展开海图和视角控制" className="chart-reopen" title="展开海图和视角控制 (M)"
      onClick={()=>{setOpen(true);expand(narrow)}}><MapIcon size={17}/></button>:
    <aside className={"coast-chart"+(large?" chart-wide":"")} aria-label="海图和视角控制">
      <header>
        <span>{name?SCENIC_VIEWS[name]:"星湾海图"}</span>
        {playerName?<small>{playerName}</small>:current&&!peek&&<MovingStatus view={current}/>}
        <button type="button" title={large?"缩小海图":"放大海图"} aria-label={large?"缩小海图":"放大海图"}
          onClick={()=>expand(v=>!v)}>{large?<Minimize2/>:<Maximize2/>}</button>
        <button type="button" title="收起控制面板 (M)" aria-label="收起控制面板"
          onClick={()=>{setPeek(null);setOpen(false)}}><ChevronDown/></button>
      </header>
      <div className="chart-paper" ref={paper} onPointerDown={e=>{
        if(e.button!==0||pointer.current!=null)return;
        pointer.current=e.pointerId;
        dragged.current=false;
        if((e.target as Element).closest("button")){
          press.current={x:e.clientX,y:e.clientY};
        }else{
          press.current=undefined;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }
      }} onClickCapture={e=>{
        if(dragged.current&&e.detail){e.preventDefault();e.stopPropagation()}
        dragged.current=false;
      }} onLostPointerCapture={e=>{
        if(e.target===e.currentTarget)pointer.current=undefined;
      }} onPointerUp={()=>{pointer.current=undefined}} onPointerCancel={()=>{pointer.current=undefined}}
        onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId))pointer.current=undefined}}
        onPointerMove={move}>
        <svg viewBox="0 0 1000 800" preserveAspectRatio="none" className="chart-leaders" aria-hidden="true">
          {sights.map(spot=><line key={spot.id} ref={el=>{spot.line=el??undefined}}/>)}
        </svg>
        {sights.map((spot,i)=>{
          const id=spot.id;
          const [x,y]=callouts[id];
          const title=SCENIC_VIEWS[id];
          return <div className="chart-place" key={id}>
            <i ref={el=>{if(spot.map!==el)spot.lastU=-1;spot.map=el??undefined}}/>
            <button type="button" style={{left:x+"%",top:y+"%"}} data-sight={id} aria-label={title}
              aria-pressed={current===id} ref={el=>{spot.pin=el??undefined}}
              onMouseEnter={()=>setPeek(id)} onMouseLeave={()=>setPeek(null)}
              onFocus={()=>setPeek(id)} onBlur={()=>setPeek(null)}
              onClick={e=>{e.currentTarget.blur();setPeek(null);focus(id);if(narrow)expand(false)}}>
              <i className={isAnimal(id)?"wild-icon":undefined} style={picture(id,i)}/><span>{title}</span>
            </button>
          </div>;
        })}
        <button type="button" className="chart-needle" title="朝向北方" aria-label="朝向北方" onClick={()=>adjust("north")} ref={marker}><Navigation2 fill="currentColor"/></button>
      </div>
      {current==="tennis"&&<ClubFriends/>}
      {current==="shore"&&<BeachFriends/>}
      <div className="chart-tools">
        <button type="button" title="拉远" aria-label="拉远" onClick={()=>adjust("out")}><Minus/></button>
        <button type="button" title="靠近" aria-label="靠近" onClick={()=>adjust("in")}><Plus/></button>
        <button type="button" title="回到全景" aria-label="回到全景起点" onClick={()=>useEdenStore.getState().flyToPreset("overview")}><Compass/></button>
        {current?<><button type="button" title="重新对准" aria-label="重新对准" onClick={()=>focus(current)}><Crosshair/></button>
          <button type="button" title="自动运镜" aria-label="自动运镜" aria-pressed={directed} onClick={toggleDirector}><Clapperboard/></button>
          <button type="button" title="在当前位置自由浏览" aria-label="停止跟随" onClick={()=>adjust("release")}><Hand/></button>
          {current==="tennis"&&<CourtSound/>}
        </>:<small>拖动海图跨区</small>}
      </div>
    </aside>}
  </>;
}
