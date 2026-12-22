import {Loungers} from "../Loungers";
import {useEffect} from "react";
import {makeGroves} from "./groves";
import {renderScale} from "../../renderQuality";
import {Wildlife} from "./Wildlife";
import {RouteGuide} from "../RouteGuide";
import {NeighborhoodCourt} from "../tennis/NeighborhoodCourt";
import {WindFarm} from "./WindFarm";
import {FramePacer} from "./FramePacer";
import {HotelFronts} from "./Blocks";
import {Settlements} from "./Settlements";
import {WeatherEffects} from "../WeatherEffects";
import {ParticleEffects} from "../ParticleEffects";
import {BlueWater} from "./BlueWater";
import {Seabirds} from "../Seabirds";
import {Marina} from "../Marina";
import {APARTMENTS} from "@eden/shared";
import {BayHouse} from "../BayHouse";
import {ShoreHotels} from "../ShoreHotels";
import {WalkableInteriors} from "../WalkableInteriors";
import {Rooftop} from "../Rooftop";
import {StreetDetail} from "../StreetDetail";
import {EcoFarmAndBuilds3D} from "../EcoFarmAndBuilds3D";
import {TrafficSystem} from "../TrafficSystem";
import {TrafficLights} from "../TrafficLights";
import {WestBay} from "../WestDistrict";
import {TennisClub} from "../tennis/TennisClub";
import {AgentAvatar} from "../AgentAvatar";
import {AmbientCitizenSystem} from "../AmbientCitizenSystem";
import {DockWorkers} from "../Quayside";
import {residentDestinations} from "../pedestrians";
import {Port} from "../Port";
import {Beachgoers} from "../Beachgoers";
import {Screens} from "../Screens";
import {Workbenches} from "../Workbenches";
import {Suspense,useMemo,useState,lazy} from "react";
import {Canvas,useThree,useFrame} from "@react-three/fiber";
import * as T from "three";
import {CAMERA_PRESETS,useEdenStore} from "../../store";
import {Atmosphere} from "../Atmosphere";
import {OrbitAndFollowController,FirstFrame} from "../WorldCamera";
import {FirstPersonController} from "../FirstPersonController";
import {Walkways} from "../pedestrians";
import {drawing,useDrawing} from "./drawing";
import {Illustration,useArt} from "./Illustration";
import {type Palette} from "./pigment";
import {downtown} from "./architecture";
import {bridge,coast,islands,uplands} from "./shore";

const InteractiveProps=lazy(()=>import("../PhysicsWorldProps"));
function WalkMode(){
  const active=useEdenStore(s=>s.cameraMode==="first_person");
  return active?<Suspense fallback={null}><InteractiveProps/></Suspense>:null;
}

type Props={onReady:()=>void;cleanView:boolean};
function Islands({art,highest}:{art:Palette;highest:number}){
  const land=useMemo(()=>{
    const group=new T.Group();
    group.add(drawing(art,coast,"海岸与港口"),drawing(art,bridge,"跨海大桥"),drawing(art,islands,"群岛"),
      drawing(art,uplands,"山麓与海岬"));
    return group;
  },[art]);
  const city=useMemo(()=>drawing(art,(g,p,r)=>downtown(g,p,r,highest),"中央街区"),[art,highest]);
  useDrawing(land);
  useDrawing(city);
  return <>
    {/* The city batch includes the island itself. Keep it at every zoom. */}
    <primitive object={land}/><primitive object={city}/>
    <mesh onUpdate={o=>o.layers.enable(9)} material={art.dome} frustumCulled={false} renderOrder={100}>
      <sphereGeometry args={[1,32,16]}/>
    </mesh>
    <mesh frustumCulled={false} onUpdate={o=>o.layers.enable(9)} material={art.sea} rotation-x={-Math.PI/2} position={[-105,-.7,-30]}>
      <planeGeometry args={[1980,1650,120,98]}/>
    </mesh>
  </>;
}

function Homes(){
  const [inside,setInside]=useState(false);
  useFrame(({camera})=>{
    const {x,z}=camera.position;
    const near=(x-APARTMENTS.x)**2+(z-APARTMENTS.z)**2<(inside?20:15)**2;
    if(inside!==near)setInside(near);
  });
  return <>
    {inside&&<BayHouse/>}
    <StreetDetail x={0} z={0} range={59} distant={<HotelFronts/>}><ShoreHotels/></StreetDetail>
    <WalkableInteriors/>
    <StreetDetail x={0} z={0} range={303}><Rooftop/></StreetDetail>
  </>;
}

function Groves(){
  const art=useArt();
  const grove=useMemo(()=>makeGroves(art),[art]);
  useEffect(()=>()=>grove.dispose(),[grove]);
  useFrame(({camera})=>grove.update(camera));
  return <primitive object={grove.group}/>;
}

function World({onReady,cleanView}:Props){
  const art=useArt();
  const snapshot=useEdenStore(s=>s.snapshot);
  const footprint=snapshot?.builtStructures?.map(b=>b.posX+","+b.posZ).join("/");
  const beds=snapshot?.farmPlots?.map(b=>b.posX+","+b.posZ).join("/");
  const layout=useMemo(()=>new Walkways(snapshot?.builtStructures,snapshot?.farmPlots),[footprint,beds]);
  const residents=useMemo(()=>snapshot?.agents.filter(a=>a.status!=="ascended")??[],[snapshot?.agents]);
  const targets=useMemo(()=>residentDestinations(residents,layout),[layout,residents]);
  const selected=useEdenStore(s=>s.selectedAgentId);
  const small=useThree(s=>s.size.width<=820);
  const highest=Math.max(1,...residents.map(a=>Math.ceil((a.citizenNumber??1)/4)));
  return <>
    <Islands art={art} highest={highest}/>
    <Settlements/><WeatherEffects/><ParticleEffects/><WalkMode/>
    <WindFarm/><BlueWater/><StreetDetail x={0} z={87} range={325}><Marina/></StreetDetail><Seabirds/>
    <hemisphereLight args={["#fff9ee","#a6c4f1",1.86]}/>
    <directionalLight position={[21,28,14]} intensity={1.529}/>
    <Screens small={small}>
      <Homes/><EcoFarmAndBuilds3D/>
      <WestBay/><NeighborhoodCourt/>
      <StreetDetail x={-412.5} z={-40.5} range={178}><TennisClub/></StreetDetail>
      <StreetDetail x={0} z={11} range={202}>
      <TrafficSystem/><StreetDetail x={0} z={5} range={80}><TrafficLights/></StreetDetail>
      <Loungers/><Beachgoers/><AmbientCitizenSystem layout={layout}/><StreetDetail x={0} z={4} range={79}><Workbenches/></StreetDetail>
      <DockWorkers layout={layout}/>
      </StreetDetail>
      <Port/>
      {residents.map((agent,i)=><AgentAvatar key={agent.id} agent={agent} clean={cleanView}
        layout={layout} destination={targets[i]} isSelected={agent.id===selected}
        onSelect={id=>{const st=useEdenStore.getState();if(st.gamePhase==="playing")st.selectAgent(id,true)}}/>)}
    </Screens>
    <OrbitAndFollowController layout={layout} cleanView={cleanView}/>
    <Groves/><Wildlife/>
    <RouteGuide clean={cleanView}/><FirstPersonController/>
    <FirstFrame onReady={onReady}/>
  </>;
}

export function AnimeCanvas(props:Props){
  const small=useMemo(()=>window.innerWidth<=820||window.matchMedia("(pointer: coarse)").matches,[]);
  const initial=useMemo(()=>renderScale(useEdenStore.getState().quality,window.innerWidth,window.innerHeight,window.devicePixelRatio,small),[small]);
  return <Canvas flat frameloop="demand" dpr={initial} gl={{antialias:true,powerPreference:"default",toneMapping:T.NoToneMapping}}
    camera={{position:CAMERA_PRESETS.overview.pos,fov:small?58:46,near:.095,far:2200}}
    style={{width:"100%",height:"100%"}}
    onPointerMissed={()=>{
      const state=useEdenStore.getState();
      if(state.gamePhase==="playing"&&state.cameraMode!=="first_person"&&state.cameraMode!=="tour")state.selectAgent(null,false);
    }}>
    <FramePacer touch={small}/>
    <Suspense fallback={null}>
      <Atmosphere><Illustration>
        <World {...props}/>
      </Illustration></Atmosphere>
    </Suspense>
  </Canvas>;
}
