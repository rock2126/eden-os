import {useId,useRef,useState} from "react";
import {Check,ChevronDown,X} from "lucide-react";
import type {AgentProfile} from "@eden/shared";
import {ageLabel,citizenCode,genderOf,matchesCitizenCode} from "../residents";
import {ResidentPortrait} from "./ResidentPortrait";

type Props={
  people:AgentProfile[];
  value:string;
  onPick:(id:string)=>void;
  detail?:(person:AgentProfile)=>string;
};

export function ResidentPicker({people,value,onPick,detail}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const [query,search]=useState("");
  const [open,setOpen]=useState(false);
  const title=useId();
  const current=people.find(a=>a.id===value);
  const term=query.trim().toLowerCase();
  const matches=open?people.filter(a=>!term||(!/^\d+$/.test(term)&&a.name.toLowerCase().includes(term))||matchesCitizenCode(citizenCode(a),term)):[];
  return <>
    <button type="button" className="resident-trigger" aria-haspopup="dialog" aria-expanded={open}
      aria-label={'选择居民，当前'+(current?.name??'未选择')} disabled={!people.length}
      onClick={()=>{
        search("");setOpen(true);
        dialog.current?.showModal();
        requestAnimationFrame(()=>list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({block:"center"}));
      }}>
      <strong>{current?.name??'暂无居民'}</strong><ChevronDown size={16}/>
    </button>
    <dialog ref={dialog} className="resident-picker" aria-labelledby={title}
      onClose={()=>setOpen(false)} onKeyDown={e=>{e.stopPropagation();if(e.key==="Escape"){e.preventDefault();dialog.current?.close()}}}
      onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <section>
        <header><strong id={title}>选择居民</strong><small>{matches.length} 位</small>
          <button type="button" aria-label="关闭居民选择" onClick={()=>dialog.current?.close()}><X size={18}/></button>
        </header>
        <input type="search" aria-label="搜索居民" placeholder="搜索名字或市民号" value={query}
          onChange={e=>{search(e.target.value);list.current?.scrollTo(0,0)}}/>
        <div className="hud-scroll" ref={list}>
          {matches.map(a=><button type="button" key={a.id} aria-current={a.id===value}
            onClick={()=>{dialog.current?.close();onPick(a.id)}}>
            <ResidentPortrait person={a}/>
            <span><strong>{a.name}</strong><small>{citizenCode(a)} · {detail?.(a)??genderOf(a).symbol+ageLabel(a)}</small></span>
            <small>{a.status==="ascended"?"先贤祠":a.status==="hibernated"?"休眠":a.balanceCredits+"¢"}</small>
            {a.id===value&&<Check size={17}/>}
          </button>)}
          {!matches.length&&<p role="status">没有找到居民，试试其他名字或市民号</p>}
        </div>
      </section>
    </dialog>
  </>;
}
