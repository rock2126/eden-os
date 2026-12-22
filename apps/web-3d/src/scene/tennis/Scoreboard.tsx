import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {CanvasTexture,SRGBColorSpace} from "three";
import {digits,matchFrame} from "./match";
import {practiceTime} from "./session";
import {bayLife} from "./westLife";
import {court} from "./rally";
import type {ClubSession} from "./TennisClub";

export function scoreLines(club?:ClubSession){
  const active=club?club.active:bayLife.playing;
  const clock=practiceTime(bayLife.time);
  const frame=club?matchFrame(club.time):clock.match??practiceTime(bayLife.time-clock.rest-.001).match!;
  const {score}=frame;
  const names=club?club.players.map(p=>p.name):["Mei","Shawn"];
  const points=digits(score);
  const status=!active?"等待开赛":!club&&clock.inBreak?"场边休息":score.winner!==undefined?
    names[score.winner]+" 获胜":frame.label;
  return [status,...names.map((name,i)=>!active?name:
    (score.server===i&&score.winner===undefined?"● ":"")+name+"   "+score.games[i]+"   "+points[i])];
}
export function Scoreboard({club}:{club?:ClubSession}){
  const texture=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=1024;canvas.height=320;
    const map=new CanvasTexture(canvas);
    map.colorSpace=SRGBColorSpace;
    return map;
  },[]);
  const last=useRef("");
  useEffect(()=>()=>texture.dispose(),[texture]);
  useFrame(()=>{
    const [status,a,b]=scoreLines(club);
    const key=status+a+b;
    if(last.current===key)return;
    last.current=key;
    const c=texture.image.getContext("2d")!;
    c.fillStyle="#103935";c.fillRect(0,0,1024,320);
    c.strokeStyle="#87b7a6";c.lineWidth=4;c.strokeRect(9,9,1006,302);
    c.fillStyle="#f6f3da";c.font="bold 76px sans-serif";c.fillText("希望网球场",46,150);
    c.font="44px sans-serif";c.fillStyle="#d0f482";c.fillText("三局两胜",50,224);
    c.fillText(status,524,83,246);c.fillText("局　分",791,83,181);
    c.fillStyle="white";c.font="bold 60px sans-serif";
    for(const [i,line] of [a,b].entries()){
      const [name,games,points]=line.split("   ");
      const y=176+i*82;
      c.fillText(name,496,y,273);
      if(games){c.fillText(games,797,y);c.fillText(points,879,y,101)}
    }
    texture.needsUpdate=true;
  });
  return <>{[-1,1].map(side=><mesh key={side} position={[0,1.56,side*(court.baseline-.17)]}
    rotation-y={side>0?Math.PI:0}>
    <planeGeometry args={[5.76,1.8]}/><meshBasicMaterial map={texture} toneMapped={false}/>
  </mesh>)}</>;
}
