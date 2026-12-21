import * as THREE from "three";
import type {Duty} from "./duty";
import {randomStream} from "./geometry";

// One atlas, independent of the number of workstations. The application
// switches with the person at the desk. Nothing here is saved as user data.
export const apps=["sleep","notes","code","art","photo","sound","plans","ledger","brief","clinic","cargo","nursery"] as const;
export type Desktop=typeof apps[number];
const tasks:Partial<Record<Duty,Desktop>>={
  desk:"code",studio:"art",press:"photo",sound:"sound",site:"plans",workshop:"plans",
  case:"brief",clinic:"clinic",medical:"clinic",office:"ledger",market:"cargo",garden:"nursery"
};
export function screenFor(duty?:Duty):Desktop{
  return !duty?"sleep":tasks[duty]??"notes";
}
// Draw the source once. Each instance reveals only the cells its
// operator has typed. Page offsets are in the unscaled atlas.
export const sourceRows=["    const water = forecast(day)","    const berth = water.find(slot => {","        return slot.depth > boat.draft + 1.3","    })","    return berth?.time","}"];
export const workNotes:Record<Desktop,string>={
  sleep:"",code:"",notes:"傍晚去东岸记录潮汐，带上望远镜。",brief:"补充第三泊位的交接时间和维修记录。",
  art:"降低天空饱和度，保留风帆上的暖光。",photo:"选取日落前的第二张，校正海平线。",
  sound:"保留海浪声，淡出远处的汽笛。",plans:"复核候船厅东侧入口的净宽。",
  clinic:"体温恢复正常，明早再测一次。",cargo:"核对第七批货物后，通知码头交接。",
  ledger:"核对今日成交记录，结转下期余额。",nursery:"午后开窗通风，傍晚检查幼苗。"
};
const width=640,height=360;
export function paperAtlas(small:boolean){
  const node=document.createElement("canvas");
  const scale=small?.6:1;
  node.width=width*scale*4;node.height=height*scale*3;
  const ctx=node.getContext("2d")!;
  ctx.scale(scale,scale);
  const rand=randomStream(922);
  const bg="#1e242c",dock="#343c45",slate="#81909e",bright="#f7f6ee",mint="#88e5c1",
    rust="#ed8558",gold="#e8bc76",blue="#74b6e7",pink="#ff7585",violet="#b191ef";
  function rect(x:number,y:number,w:number,h:number,color:string){
    ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
  }
  function dot(x:number,y:number,r:number,color:string){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  }
  function word(text:string,x:number,y:number,color=bright,size=11,font="500"){
    ctx.fillStyle=color;ctx.font=font+" "+size+"px system-ui, sans-serif";ctx.fillText(text,x,y);
  }
  function path(points:number[][],color:string,lineWidth=1){
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=lineWidth;
    for(const [x,y] of points)ctx.lineTo(x,y);
    ctx.stroke();
  }
  function frame(title:string,bar:string){
    rect(0,0,640,32,dock);
    for(let i=0;i<3;i++)dot(17+i*13,16,3.5,[pink,gold,mint][i]);
    word(title,68,20,bright,12,"600");
    word(bar,408,20,"#d7e3e9");
    rect(0,338,640,22,dock);
    word("EDEN     /     LOCAL",17,353,mint,9,"bold");
    word("已保存       •       100 %",526,353,bright,9);
  }
  function scenery(x:number,y:number,w:number,h:number,night=false){
    ctx.save();ctx.translate(x,y);ctx.scale(w/378,h/258);
    ctx.beginPath();ctx.rect(0,0,378,258);ctx.clip();
    const sky=ctx.createLinearGradient(0,0,0,201);
    sky.addColorStop(0,night?"#2e304b":"#87aec3");sky.addColorStop(1,night?"#c96c6c":"#ffd7a1");
    ctx.fillStyle=sky;ctx.fillRect(0,0,378,258);
    dot(238,83,33,"#ffeca1");
    for(let j=0;j<3;j++){
      const y=120+j*14;
      ctx.beginPath();
      ctx.moveTo(0,202);
      for(let u=0;u<=378;u+=3)ctx.lineTo(u,y+26*Math.sin(.019*u-j*.9)+9*Math.cos(.042*u)+4*Math.cos(.087*u));
      ctx.lineTo(378,202);
      ctx.fillStyle=["#b08079","#856675","#454960"][j];ctx.fill();
    }
    for(let i=0;i<24;i++){
      const x=rand()*154,h=13+rand()**2*89;
      rect(x,177-h,8+rand()*11,h,night?"#31324e":"#4b5562");
      for(let k=0;k<h;k+=5)if(rand()>.5)rect(x+1,177-h+k,6,1,"#ffe6a9");
    }
    rect(0,177,378,82,night?"#4a4365":"#3d737f");
    for(let i=0;i<250;i++){
      const x=rand()*378;
      rect(x,178+rand()*81,rand()*14,.3+rand()*1.3,Math.abs(x-232)<rand()*51?"#ffc588":night?"#796888":"#95c1c6");
    }
    ctx.fillStyle="#fffbe6";
    ctx.beginPath();ctx.moveTo(188,207);ctx.lineTo(222,207);ctx.lineTo(220,147);ctx.fill();
    path([[220,146],[220,210]],bg,2);
    path([[177,211],[232,211],[228,214],[181,214]],bg,2);
    ctx.restore();
  }
  function plots(app:Desktop){
    const health=app==="clinic",ledger=app==="ledger",ink=ledger?mint:health?"#75f0cb":gold;
    frame(health?"海湾诊所     /     监护仪":ledger?"街区经济     /     成交记录":"苗圃     /     温室环境","概览          趋势          记录          导出");
    const titles=health?["ECG   II","SpO₂","RESP"]:ledger?["鱼市   /   每小时","渔获","成交量"]:["水温","光照","土壤湿度"];
    const values=health?["72","98","15"]:ledger?["42.18","16 t","322"]:["23°","58","81%"];
    for(let j=0;j<3;j++){
      const y=36+j*100,c=[ink,blue,health?gold:rust][j];
      rect(5,y,630,96,"#101b23");
      word(titles[j],16,y+17,c);
      word(values[j],520,y+62,c,31,"bold");
      for(let i=0;i<28;i++)rect(12+i*18,y+20,1,67,"#223036");
      for(let i=0;i<4;i++)rect(12,y+21+i*21,486,1,"#223036");
      let v=72;
      const list=[];
      for(let k=0;k<484;k++){
        const t=(k/74)%1;
        const l=(x:number,w:number)=>Math.exp(-(((t-x)/w)**2));
        const beat=5*l(.17,.048)-7*l(.314,.018)+32*l(.35,.028)-15*l(.39,.023)+9*l(.653,.087);
        const h=health?(j===0?beat:j===1?17*Math.sin(6.283*t)-5*Math.cos(t*12.56):17*Math.sin(k*.042))
          :14*Math.cos(.032*k+j*3)+9*Math.sin(k*.053)+3*rand();
        if(ledger){
          if(k%5)continue;
          const delta=20*(rand()-.551);
          const next=THREE.MathUtils.clamp(v+delta,32,79);
          rect(15+k,y+v,3,next-v,delta<0?mint:pink);
          rect(16+k,y+Math.min(v,next)-3-rand()*4,1,Math.abs(next-v)+10,delta<0?mint:pink);
          v=next;
        }else list.push([15+k,y+55-h]);
      }
      if(!ledger)path(list,c,1.56);
    }
  }
  function page(app:Desktop){
    rect(0,0,640,360,bg);
    if(app==="sleep"){
      scenery(0,0,640,360,true);
      rect(0,0,640,360,"#0c182cbf");
      word("E D E N    W O R K S",202,185,bright,24,"600");
      return;
    }
    if(app==="code"){
      frame("编辑器     /     Harbor.ts","文件        搜索         调试         运行");
      rect(0,32,118,306,"#161a20");
      const files=["BAY","  ├─   assets","  ├─   src","     ├─   sea","     ├─   Harbor.ts","     ├─   Buoy.ts","     ├─   tides.ts","     └─   wind.ts","  └─   test"];
      files.forEach((s,i)=>word(s,9,61+i*20,i===4?mint:slate));
      const lines=["import { forecast } from './tides'","","type Berth = {","    name: string","    draft: number","}","","export function arrival(boat: Berth, day: number) {",...sourceRows];
      lines.forEach((s,i)=>{
        const y=59+17.5*i;
        word(String(i+1),135,y,slate);

        s.split(/(\b(?:import|type|from|export|const|return|function|number|string)\b|forecast|Berth|[0-9.]+)/g).reduce((x,part)=>{
          ctx.font="12px monospace";ctx.fillStyle=/^(return|import|type|from|export|const|function)$/.test(part)?violet:
            /^(number|string|Berth)$/.test(part)?blue:/^(forecast|[0-9.]+)/.test(part)?gold:bright;
          ctx.fillText(part,x,y);return x+ctx.measureText(part).width;
        },174);
      });
    }else if(app==="sound"){
      frame("声音     /     防波堤的清晨","剪辑        均衡        合成        混音");
      word("04    |    03    |    062",25,58,mint,14,"bold");
      for(let i=0;i<60;i++)rect(156+7.72*i,59,i%5?1:2,i%5?4:10,slate);
      for(let i=0;i<5;i++){
        const y=77+i*50;
        const color=[blue,mint,gold,violet,pink][i];
        rect(6,y,115,46,dock);rect(6,y,5,46,color);
        word((i+1)+"   "+["海浪","海鸥","缆绳","汽笛","远处的交谈"][i],24,y+20);
        rect(140,y,477,46,"#141a20");
        for(let k=0;k<465;k+=1.72){
          if(Math.sin(.037*k+i*5)<-.84||k>447)continue;
          const v=1+18*(.2+rand()*.8)*Math.abs(Math.sin(.056*k+i)*.687+.31*Math.cos(.15*k));
          rect(148+k,y+23-v,1.43,2*v,color);
        }
      }
    }else if(app==="art"||app==="photo"){
      frame(app==="art"?"画室     /     风帆":"照片     /     一日海湾","工具         色彩         画幅        图层");
      rect(5,38,74,294,dock);
      rect(505,38,130,294,dock);
      for(let i=0;i<10;i++){
        const color=[blue,mint,gold,slate,rust,violet,pink,bright,bg,"#65687e"][i];
        rect(16+i%2*28,54+Math.floor(i/2)*28,23,23,color);
      }
      dot(37,229,19,mint);dot(51,254,16,bg);
      word("着色",518,62);
      for(let j=0;j<6;j++){
        rect(518,77+j*11,99,2,slate);dot(535+rand()*62,78+j*11,3.6,j%2?gold:bright);
      }
      rect(512,153,116,1,slate);
      word("图层",518,171);
      for(let j=0;j<4;j++){
        scenery(516,180+36*j,39,28,j%2===0);
        word(["校色","风帆","水面","天空"][j],565,198+36*j);
      }
      scenery(103,56,378,258,app==="photo");
      if(app==="photo")for(const k of [1,2]){
        rect(103+126*k,56,1,258,"#ffffff60");
        rect(103,56+86*k,378,1,"#ffffff60");
      }
    }else if(app==="plans"){
      frame("建模     /     码头候船厅","平面        立面        剖面         等轴测");
      rect(0,32,640,306,"#193649");
      for(let i=0;i<38;i++)rect(i*17,32,1,306,"#244961");
      for(let i=0;i<18;i++)rect(0,34+i*17,640,1,"#244961");
      const corner=(x:number,y:number,z:number)=>[309+x*16-z*16,221+x*7+z*7-y*22];
      for(const y of [0,3,5,6]){
        path([corner(-8,y,-4),corner(8,y,-4),corner(8,y,4),corner(-8,y,4),corner(-8,y,-4)],bright,1.5);
      }
      for(let x=-8;x<=8;x++)for(const z of [-4,4])path([corner(x,0,z),corner(x,6,z)],x%4===0?bright:blue,x%4===0?2:.7);
      for(const x of [-8,8])for(let z=-3;z<4;z++)path([corner(x,0,z),corner(x,6,z)],blue);
      word("A — 03",543,278,gold,19,"600");
      word("东南立面",544,301);
      path([[78,210],[78,79],[94,79],[63,79]],gold);
      word("6.00",48,157,gold);
    }else if(app==="cargo"){
      frame("码头     /     入库单","船次        货物        交接         封签");
      const rows=["鲷鱼","竹荚鱼","扇贝","青花鱼","金枪鱼","鱿鱼","带鱼"];
      const xs=[35,156,287,393,519];
      ["批次","类别","箱数","泊位","状态"].forEach((t,i)=>word(t,xs[i],65,mint,13));
      rows.forEach((s,i)=>{
        const y=98+i*34;
        rect(12,y-19,616,32,i%2?dock:"#29343a");
        ["WB–0"+(22+i),s,String(i*2+3),"B / 0"+(1+i%4),i<5?"已入库":"待确认"].forEach((t,j)=>word(t,xs[j],y,j===4?i<5?mint:gold:bright,13));
      });
    }else if(app==="brief"||app==="notes"){
      const legal=app==="brief";
      const paper="#f2eee3";
      frame(legal?"文档     /     码头租赁协议":"城市读物     /     东岸来信","目录        书签         批注        阅读");
      rect(0,32,640,306,paper);
      word(legal?"西湾 / 民事卷":"EDEN    •    DAILY",32,70,"#9b5338",13,"bold");
      word(legal?"西湾码头租赁协议":"沿着海岸，去看鲸鱼",32,117,bg,26,"700");
      rect(32,135,257,2,"#c5b69e");
      const paragraphs=legal?["一、标的物为西湾码头第三泊位。","二、租赁范围以红线图为准。","三、双方共同维护水道畅通。","四、附图与本协议一并保管。"]:["天刚亮，渔船就出港了。","远处的海面升起一缕白雾。","鲸的背鳍划过水面，缓缓下潜。","我们在防波堤边多坐了一会儿。"];
      paragraphs.forEach((t,i)=>word(t,32,173+32*i,bg,15));
      scenery(311,58,305,247);
    }else plots(app);
  }
  for(const [i,app] of apps.entries()){
    ctx.save();
    ctx.translate(i%4*width,Math.floor(i/4)*height);
    ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
    page(app);
    if(workNotes[app]){
      rect(0,338,640,22,dock);
      word("随手记",18,353,mint,12);
      Array.from(workNotes[app]).forEach((c,i)=>word(c,83+14*i,354,bright,13));
    }
    ctx.restore();
  }
  const atlas=new THREE.CanvasTexture(node);
  atlas.colorSpace=THREE.SRGBColorSpace;
  atlas.anisotropy=4;
  return atlas;
}
