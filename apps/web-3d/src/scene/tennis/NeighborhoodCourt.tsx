import {Scoreboard} from "./Scoreboard";
import {Suspense,useMemo,useLayoutEffect,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {COMMUNITY_COURT as c} from "@eden/shared";
import {useEdenStore} from "../../store";
import {StreetDetail} from "../StreetDetail";
import {useArt} from "../anime/Illustration";
import {drawing,useDrawing} from "../anime/drawing";
import {Swatch as S} from "../anime/forms";
import {tree} from "../anime/architecture";
import {Clubhouse} from "./Clubhouse";
import {Practice,type ClubSession} from "./TennisClub";
import {advanceMatch,bookedPlayers,leaveMatch} from "./club";

export function NeighborhoodCourt(){
  const art=useArt();
  const pair=useEdenStore(s=>s.snapshot?.agents);
  const players=useMemo(()=>pair&&bookedPlayers(pair),[pair]);
  const session=useRef<ClubSession>();
  const key=players?.map(p=>p.id+"/"+p.visit?.day+"/"+p.visit?.id).join("|");
  const match=useMemo(()=>players?{players,time:0,active:false}:undefined,[key]);
  useLayoutEffect(()=>{
    session.current=match;
    return ()=>{if(match)leaveMatch(match)};
  },[match]);
  const gardens=useMemo(()=>drawing(art,(g,leaves)=>{
    g.block(c.x,-.67,c.z,36.9,c.y+.667,18.835,0xe7e3da,S.Stone,4);
    for(const k of [-1,1])for(let i=0;i<10;i++){
      const x=c.x+(i-4.5)*3.8;
      if(Math.abs(x-c.x)<3.48)continue;
      tree(leaves,i%4?S.Shade:S.Cherry,x,c.y-.16,c.z+k*10.955,4.56+(i%3)*1.056);
    }
  },"北岸社区球场"),[art]);
  useDrawing(gardens);
  useFrame((_,dt)=>{
    const game=session.current;
    if(!game)return;
    const s=useEdenStore.getState();
    advanceMatch(game,s.simSpeed>0?dt:0,s.snapshot?.cityState.activeWeather==="typhoon");
  },-.73);
  return <>
    <primitive object={gardens}/>
    <StreetDetail x={c.x} z={c.z} range={172}>
      <group position={[c.x,c.y,c.z]} rotation-y={Math.PI*.5}>
        <Clubhouse/>
        {match&&<Scoreboard club={match}/>}
        {match&&<Suspense fallback={null}><Practice key={key} club={match}/></Suspense>}
      </group>
    </StreetDetail>
  </>;
}
