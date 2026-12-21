import {useEffect,useRef,useState,type PointerEvent} from "react";
import {ChevronDown,Map as MapIcon,Maximize2,Minimize2,Navigation2} from "lucide-react";
import {useEdenStore} from "../store";
import {chartMarks,inWorld,onChart,viewPosition} from "../scene/anime/chart";
import "./coast-map.css";

const navigate=(x:number,z:number)=>window.dispatchEvent(new CustomEvent("eden:travel",{detail:{x,z}}));

export function CoastMap(){
  const enabled=useEdenStore(s=>s.cameraMode==="orbit"&&!s.activeModal&&!s.commandPaletteOpen&&!s.leftDrawerOpen&&!s.selectedAgentId);
  const [open,setOpen]=useState(()=>window.innerWidth>=1240&&window.innerHeight>=660);
  const [large,expand]=useState(false);
  const marker=useRef<HTMLDivElement>(null);
  const pointer=useRef<number>();
  const narrow=window.innerWidth<820;
  useEffect(()=>{
    if(!enabled||!open)return;
    let previous="";
    function update(){
      const {x,z,yaw}=viewPosition;
      const [u,v]=onChart(x,z);
      const pos=(100*u).toFixed(2)+"%";
      const top=(100*v).toFixed(2)+"%";
      const angle=yaw.toFixed(3);
      const current=pos+top+angle;
      const el=marker.current;
      if(!el||current===previous)return;
      el.style.left=pos;
      el.style.top=top;
      el.style.transform="translate(-50%,-50%) rotate("+angle+"rad)";
      previous=current;
    }
    update();
    // The navigation marker is separate from simulation snapshots and
    // the React tree. No event or layout work for a static viewpoint.
    window.addEventListener("eden:bearing",update);
    return ()=>window.removeEventListener("eden:bearing",update);
  },[enabled,open]);
  useEffect(()=>{
    if(!enabled)return;
    function hotkey(e:KeyboardEvent){
      if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
      const t=e.target as HTMLElement;
      if(t.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(t.tagName))return;
      if(e.code==="KeyM"){setOpen(v=>!v);expand(false);}
      if(e.key==="Escape"&&large){expand(false);e.stopPropagation()}
    }
    window.addEventListener("keydown",hotkey,true);
    return ()=>window.removeEventListener("keydown",hotkey,true);
  },[enabled,large]);
  function move(e:PointerEvent<HTMLDivElement>){
    if(e.pointerId!==pointer.current)return;
    const {left,top,width,height}=e.currentTarget.getBoundingClientRect();
    const [x,z]=inWorld((e.clientX-left)/width,(e.clientY-top)/height);
    navigate(x,z);
  }
  if(!enabled)return null;
  if(!open)return <button type="button" aria-label="打开海图" className="chart-reopen" title="打开海图 (M)"
    onClick={()=>{setOpen(true);expand(narrow)}}><MapIcon size={16}/></button>;
  return <aside className={"coast-chart"+(large?" chart-wide":"")} aria-label="星湾海图">
    <div className="chart-paper" title="拖动海图移动镜头" onPointerDown={e=>{
      if(e.button!==0||pointer.current!=null)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pointer.current=e.pointerId;
      move(e);
    }} onLostPointerCapture={()=>{pointer.current=undefined}} onPointerMove={move}>
      {chartMarks.map(([title,x,z])=>{
        const [u,v]=onChart(x,z);
        return <span key={title} style={{left:u*100+"%",top:v*100+"%"}}>{title}</span>;
      })}
      <div className="chart-needle" ref={marker}><Navigation2 size={15} fill="currentColor"/></div>
    </div>
    <div className="chart-tools">
      <button type="button" title={large?"缩小海图":"放大海图"} aria-label={large?"缩小海图":"放大海图"}
        onClick={()=>expand(v=>!v)}>{large?<Minimize2/>:<Maximize2/>}</button>
      <button type="button" title="收起海图 (M)" aria-label="收起海图" onClick={()=>setOpen(false)}><ChevronDown/></button>
    </div>
  </aside>;
}
