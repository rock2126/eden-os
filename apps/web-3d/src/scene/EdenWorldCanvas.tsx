import {StreetDetail} from "./StreetDetail";
import {RoomLighting} from "./RoomLighting";
import {Screens} from "./Screens";
import {Workbenches} from "./Workbenches";
import {ShotPreparation} from "./ShotPreparation";
import {PortraitTracker,portraitFrame} from "./portraitCamera";
import {CinematicLens,opticalFocus} from "./CinematicLens";
import {GRAVITY} from "./worldPhysics";
import {dragLens,resetLens,tourFrame} from "./tourCamera";
import {DockWorkers} from "./Quayside";
import {fishingTrip} from "./seamanship";
import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { AdaptiveEvents, Line, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Bloom, EffectComposer, SMAA, N8AO, ToneMapping } from "@react-three/postprocessing";
import { BlendFunction, SMAAPreset, ToneMappingMode } from "postprocessing";
import { Atmosphere,useAtmosphere } from "./Atmosphere";
import {Seabirds} from "./Seabirds";
import * as THREE from "three";
import { APARTMENTS, LIFT, hotels, hotelBed } from "@eden/shared";
import { CAMERA_PRESETS, useEdenStore } from "../store";
import {Skyline} from "./Skyline";
import {WaterfrontSurfaces} from "./Ocean";
import { EdenCityWorld } from "./EdenCityWorld";
import { EcoFarmAndBuilds3D } from "./EcoFarmAndBuilds3D";
import { TrafficSystem } from "./TrafficSystem";
import { AgentAvatar } from "./AgentAvatar";
import { findView, followFrame } from "./followCamera";
import { livePedestrians, Walkways, residentDestinations } from "./pedestrians";
import { ParticleEffects } from "./ParticleEffects";
import { WeatherEffects } from "./WeatherEffects";
import { FirstPersonController } from "./FirstPersonController";
import { AmbientCitizenSystem } from "./AmbientCitizenSystem";
import { WalkableInteriors } from "./WalkableInteriors";
import { PhysicsWorldProps } from "./PhysicsWorldProps";
import { ProceduralFrontier3D } from "./ProceduralFrontier3D";
import { OpenWorldExpanse } from "./OpenWorldExpanse";

function OrbitAndFollowController({layout,cleanView}:{layout:Walkways;cleanView:boolean}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, size } = useThree();
  const gamePhase = useEdenStore((s) => s.gamePhase);
  const pendingEntryMode = useEdenStore((s) => s.pendingEntryMode);
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const scenicView=useEdenStore(s=>s.scenicView);
  const portrait=useEdenStore(s=>s.cameraMode==="follow"&&s.portraitView&&!!s.selectedAgentId);
  const lastTour=useRef("");
  const west=useEdenStore(s=>s.westCamera);
  const riding=useEdenStore(s=>s.canalCamera);
  const tennisCamera=useEdenStore(s=>s.tennisCamera);
  const lens=useRef(resetLens());
  const cityView=cameraMode==="tour"&&scenicView==="city";
  const birdView=scenicView==="gulls";
  const {night}=useAtmosphere();
  useEffect(()=>{
    if(!cityView)return;
    const initial=camera.zoom;
    return ()=>{camera.zoom=initial;camera.updateProjectionMatrix()};
  },[cityView,camera]);
  const railView=cameraMode==="tour"&&scenicView==="metro";
  const bayView=cameraMode==="tour"&&(scenicView==="canal"||scenicView==="west");
  useEffect(()=>{
    if(!railView&&!bayView)return;
    const previous=camera.far;
    camera.far=railView?212:293;
    camera.updateProjectionMatrix();
    return ()=>{camera.far=previous;camera.updateProjectionMatrix()};
  },[railView,bayView,camera]);
  const canvas=useThree(s=>s.gl.domElement);
  useEffect(()=>{
    if(cameraMode!=="tour")return;
    lens.current={...resetLens(),selected:tennisCamera,west,riding};
    return dragLens(canvas,lens.current);
  },[canvas,cameraMode,scenicView,tennisCamera,west,riding]);
  const cameraPreset = useEdenStore((s) => s.cameraPreset);
  const cameraFlyTarget = useEdenStore((s) => s.cameraFlyTarget);
  const cameraFlyNonce = useEdenStore((s) => s.cameraFlyNonce);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);

  const isFlying = useRef(false);
  const isPortrait = size.width < size.height * 0.86;
  const desiredTarget = useMemo(() => new THREE.Vector3(2, 4, 2), []);
  const desiredCam = useMemo(() => new THREE.Vector3(34, 34, 62), []);
  const lookAtVec = useMemo(() => new THREE.Vector3(2, 6, 4), []);

  const lastView=useRef({id:"",angle:0,radius:0,checkAt:-1});
  const topBarBottom=useRef(0);
  const tracker=useMemo(()=>new PortraitTracker(),[]);
  const frame=useRef(portraitFrame(size.width,size.height,65,cleanView));
  useEffect(()=>{
    if(!portrait||!(camera instanceof THREE.PerspectiveCamera))return;
    const {fov}=camera;
    return ()=>{
      camera.fov=fov;
      camera.updateProjectionMatrix();
      tracker.reset();
    };
  },[portrait,camera,tracker]);
  useEffect(()=>{
    const narrow=size.width<=820;
    const bar=document.querySelector(narrow?".topbar-mobile-subbar":".topbar-shell");
    topBarBottom.current=bar?.getBoundingClientRect().bottom || (narrow?94:65);
    frame.current=portraitFrame(size.width,size.height,topBarBottom.current,cleanView);
  },[size.width,size.height,gamePhase,cleanView,cameraMode,portrait]);

  function followResident(id:string,time:number){
    const body=livePedestrians.get(id);
    if(!body)return false;
    const mobile=size.width<=820;
    const sheet=mobile&&!cleanView;
    if(body.liftFloor!=null&&Math.abs(body.z-LIFT.z)<1.5){
      const lead=Math.min(body.z+.811,LIFT.z+.87);
      desiredCam.set(LIFT.x+.73,body.y+1.88,lead);
      desiredTarget.set(LIFT.x,body.y+(sheet?.925:1.32),body.z);
      return true;
    }
    const hotel=body.seatId?.startsWith("hotel/")&&hotels.find(h=>body.seatId?.startsWith("hotel/"+h.id+"/"));
    if(hotel){
      const resting=body.lying??0;
      const sign=body.x>hotel.x?1:-1;
      if(!body.lying&&body.seatId?.includes("/tea/")){
        desiredCam.set(hotel.x-sign*(mobile?1.728:.211),1.531,hotel.z-(mobile?.146:2.099));
        desiredTarget.set(hotel.x+sign*(mobile?1.812:0),sheet?.759:1.214,hotel.z+1.603);
        return true;
      }
      const x=hotel.x+sign*(resting*(mobile?.48:1.923)+(1-resting)*.184);
      desiredCam.set(x,1.649+resting*1.097,hotel.z+2.326-resting*2.669);
      desiredTarget.set(hotel.x+sign*(1-resting)*(mobile?1.81:.31),1.29-resting*.463-(sheet?.409:0),
        hotel.z+(hotelBed.z-.17)*resting);
      return true;
    }
    if(body.seatId?.startsWith("desk")){
      // Stand between the two adjacent seats and just in front of the
      // keyboards. Looking across the desk clears all three displays.
      const side=body.x<12?-1:1;
      desiredCam.set(body.x+side*(mobile?1.272:1.114),body.y+1.44,body.z-.446);
      desiredTarget.set(body.x,body.y+(sheet?.822:1.063),body.z-(mobile?.162:.316));
      return true;
    }
    if(body.apartment){
      const room=(body.apartment%100)-1;
      const side=room%2?1:-1,wing=room<2?-1:1;
      const h=body.y;
      const edge=APARTMENTS.x+side;
      if(body.inHall&&Math.abs(body.x-APARTMENTS.x)<1.02){
        desiredCam.set(APARTMENTS.x+.36,h+1.84,Math.min(APARTMENTS.z+3.55,body.z+1.92));
        desiredTarget.set(body.x,h+(sheet?.717:1.15),body.z);
      }else if(body.lying||Math.abs(body.x-APARTMENTS.x)>2.21){
        desiredCam.set(edge+side*.124,h+2.169,APARTMENTS.z+wing*1.477);
        desiredTarget.set(body.x,h+(sheet?.331:.727),body.z+wing*.209);
      }else{
        desiredCam.set(APARTMENTS.x+side*2.833,h+1.457,APARTMENTS.z+wing*2.433);
        desiredTarget.set(body.x,h+(sheet?.728:1.051),body.z+wing*(mobile?.147:.284));
      }
      return true;
    }
    if(body.vehicleId==="trawler"){
      const {boat}=fishingTrip;
      const angle=boat.yaw+2.342;
      desiredCam.set(body.x+4.816*Math.sin(angle),body.y+2.481,body.z+4.816*Math.cos(angle));
      desiredTarget.set(body.x,body.y+(sheet?.212:.953),body.z);
      return true;
    }
    if(body.vehicleId){
      const yaw=body.yaw-.825;
      const ahead=body.driving??0;
      desiredCam.set(body.x+3.61*Math.sin(yaw),body.y+1.827,body.z+3.61*Math.cos(yaw));
      desiredTarget.set(body.x+.56*ahead*Math.sin(body.yaw),body.y+(sheet?.062:.846),body.z+.56*ahead*Math.cos(body.yaw));
      return true;
    }
    const previous=lastView.current;
    if(previous.id!==id||previous.checkAt<time){
      const chosen=findView(body,layout,mobile,previous.id===id?previous.angle:undefined);
      lastView.current={...chosen,id,checkAt:time+.21};
    }
    const {angle,radius}=lastView.current;
    const x=Math.sin(angle),z=Math.cos(angle);
    const offset=mobile||cleanView?0:radius*Math.min(.33,165/size.height);
    const fov=camera instanceof THREE.PerspectiveCamera?camera.getEffectiveFOV():58;
    const {height,aim}=followFrame(radius,(body.headY??1.64)-.43*(body.sitting??0),fov,size.height,
      mobile&&!cleanView,cleanView?0:topBarBottom.current);
    desiredCam.set(body.x+x*radius,body.y+height,body.z+z*radius);
    desiredTarget.set(body.x+z*offset,body.y+aim,body.z-x*offset);
    return true;
  }

  // Trigger smooth cinematic fly-to whenever the user selects a preset or clicks a 3D landmark/building/resident
  useEffect(() => {
    if (cameraMode === "first_person"||cameraMode==="tour") return;
    if (cameraFlyTarget && cameraFlyTarget.pos !== CAMERA_PRESETS[cameraPreset].pos) {
      desiredCam.set(...cameraFlyTarget.pos);
      desiredTarget.set(...cameraFlyTarget.target);
      isFlying.current = true;
      return;
    }
    const preset = CAMERA_PRESETS[cameraPreset];
    if (!preset) return;
    desiredCam.set(...preset.pos);
    desiredTarget.set(...preset.target);
    if (isPortrait && cameraPreset==="overview") {
      desiredCam.set(14,17,84);
      desiredTarget.set(-7,16,-5);
    }else if(isPortrait)desiredCam.sub(desiredTarget).multiplyScalar(1.44).add(desiredTarget);
    isFlying.current = true;
  }, [cameraPreset, cameraFlyTarget, cameraFlyNonce, desiredCam, desiredTarget, isPortrait, cameraMode === "first_person",cameraMode==="tour"]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(0.05, delta);

    // Stage 1 & 2: Live Cinematic Aerial Establishing Orbit behind Boot / Game Title Screen
    if (gamePhase === "booting" || gamePhase === "title") {
      const t = clock.elapsedTime * 0.026 + 0.23;
      const radius = isPortrait ? 87 : 126;
      camera.position.set(Math.sin(t) * radius, 29 + Math.sin(t) * 9, Math.cos(t) * radius);
      lookAtVec.set(0, 20, -4);
      camera.lookAt(lookAtVec);
      if (controlsRef.current) {
        controlsRef.current.target.copy(lookAtVec);
      }
      return;
    }

    // Stage 3: Dramatic AAA Cut-In Swoop from High Altitude into the World
    if (gamePhase === "entering") {
      if (pendingEntryMode.kind === "follow")followResident(pendingEntryMode.agentId,clock.elapsedTime);
      camera.position.lerp(desiredCam, Math.min(1, dt * 3.8));
      lookAtVec.lerp(desiredTarget, Math.min(1, dt * 4.2));
      camera.lookAt(lookAtVec);
      if (controlsRef.current) {
        controlsRef.current.target.copy(lookAtVec);
        controlsRef.current.update();
      }
      return;
    }

    if(cameraMode==="tour"){
      isFlying.current=false;
      tourFrame(scenicView,clock.elapsedTime,snapshot?.cityState.activeWeather??"clear",isPortrait,desiredCam,desiredTarget,lens.current,size.width/size.height,night);
      if(cityView){
        const shot=lens.current.shot;
        const zoom=isPortrait?1:shot==="view"?.702:shot==="east"||shot==="west"?1.17:1;
        if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix()}
      }
      const cut=scenicView==="tennis"||cityView||birdView||bayView?scenicView+lens.current.shot:scenicView;
      const alpha=lastTour.current!==cut||scenicView==="metro"||cityView||birdView||bayView?1:1-Math.exp(-dt*(scenicView==="fishing"?5.7:13.8));
      camera.position.lerp(desiredCam,alpha);
      lookAtVec.lerp(desiredTarget,alpha);
      camera.lookAt(lookAtVec);
      controlsRef.current?.target.copy(lookAtVec);
      opticalFocus.distance=camera.position.distanceTo(lookAtVec);
      lastTour.current=cut;
      return;
    }
    if(cameraMode==="first_person"||!controlsRef.current){lastTour.current="";return;}
    if(lastTour.current){
      // Cut back from the ocean so the return path cannot cross the seabed
      // or an intervening building. Ordinary in-city transitions still fly.
      lastTour.current="";
      if(cameraMode==="follow"&&selectedAgentId)followResident(selectedAgentId,clock.elapsedTime);
      else if(!isFlying.current){
        desiredCam.set(...CAMERA_PRESETS[cameraPreset].pos);
        desiredTarget.set(...CAMERA_PRESETS[cameraPreset].target);
      }
      camera.position.copy(desiredCam);
      controlsRef.current.target.copy(desiredTarget);
      controlsRef.current.update();
    }

    if (cameraMode === "follow" && selectedAgentId && snapshot) {
      isFlying.current = false;
      if(portrait&&camera instanceof THREE.PerspectiveCamera){
        const body=livePedestrians.get(selectedAgentId);
        const shot=body&&tracker.update(selectedAgentId,body,layout,frame.current,clock.elapsedTime,dt);
        if(shot){
          camera.position.copy(tracker.position);
          camera.quaternion.copy(tracker.orientation);
          controlsRef.current.target.copy(tracker.focus);
          if(Math.abs(camera.fov-shot.fov)>.001){
            camera.fov=shot.fov;
            camera.updateProjectionMatrix();
          }
          opticalFocus.distance=shot.depth;
          return;
        }
      }
      if (followResident(selectedAgentId,clock.elapsedTime)) {
        const body=livePedestrians.get(selectedAgentId);
        const lift=body?.liftFloor!=null;
        const response=lift?28:body?.vehicleId?9.3:5.46;
        const alpha=1-Math.exp(-dt*response);
        controlsRef.current.target.lerp(desiredTarget,alpha);
        camera.position.lerp(desiredCam,alpha);
        controlsRef.current.update();
      }
      return;
    }

    if (isFlying.current) {
      controlsRef.current.target.lerp(desiredTarget, Math.min(1, dt * 4.0));
      camera.position.lerp(desiredCam, Math.min(1, dt * 3.4));
      controlsRef.current.update();
      if (camera.position.distanceTo(desiredCam) < 0.085 && controlsRef.current.target.distanceTo(desiredTarget) < 0.085) {
        camera.position.copy(desiredCam);
        controlsRef.current.target.copy(desiredTarget);
        controlsRef.current.update();
        isFlying.current = false;
      }
    }
  },-.2);

  if (cameraMode === "first_person" && gamePhase === "playing") return null;

  const isMobile = typeof window !== "undefined" && window.innerWidth <= 820;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={gamePhase === "playing"&&cameraMode!=="tour"}
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={isMobile ? 0.72 : 1.0}
      panSpeed={isMobile ? 0.85 : 1.0}
      zoomSpeed={isMobile ? 0.9 : 1.0}
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      minDistance={cameraMode==="follow"?.71:1.22}
      maxDistance={720}
      maxPolarAngle={Math.PI / 2.002}
      onStart={() => {
        isFlying.current = false;
        if (useEdenStore.getState().cameraMode === "follow") {
          setCameraMode("orbit");
        }
      }}
    />
  );
}

function EventBeams() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const events = snapshot?.recentEvents ?? [];
  const show = useEdenStore((s) => s.showLabels && s.cameraMode !== "first_person");
  if (!show) return null;
  const beamEvents = events.slice(0, 4).filter((e) => e.targetPosition);

  return (
    <group>
      {beamEvents.map((evt) => {
        const start = new THREE.Vector3(evt.position.x, 2.2, evt.position.z);
        const end = new THREE.Vector3(evt.targetPosition!.x, 2.2, evt.targetPosition!.z);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        mid.y += 4.5;
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const points = curve.getPoints(20);
        const color =
          evt.type === "romance" || evt.type === "birth"
            ? "#f472b6"
            : evt.type === "trade"
              ? "#facc15"
              : "#38bdf8";

        return <Line key={evt.id} points={points} color={color} lineWidth={1.8} transparent opacity={0.68} />;
      })}
    </group>
  );
}

// React can mount the canvas while the scene is still suspended on textures.
// Report readiness only after a complete frame has been submitted to WebGL.
function FirstFrame({onReady}:{onReady:()=>void}){
  const frame=useRef<number>();
  useFrame(()=>{
    if(frame.current===undefined)frame.current=requestAnimationFrame(onReady);
  });
  useEffect(()=>()=>{if(frame.current!==undefined)cancelAnimationFrame(frame.current);frame.current=undefined;},[]);
  return null;
}

// Keep both islands' silhouettes, weather and water at every distance. Do
// not submit the central streets and their interiors to *either* render pass
// (including the planar reflection) from deep in West Bay. All useFrame
// callbacks keep running, so returning never rewinds a driver or resident.
function CentralStreets({children}:{children:ReactNode}){
  const streets=useRef<THREE.Group>(null);
  useFrame(({camera})=>{
    const s=useEdenStore.getState();
    if(streets.current)streets.current.visible=camera.position.x> -295&&!(s.cameraMode==="tour"&&s.scenicView==="metro");
  });
  return <group ref={streets} name="中央街区">{children}</group>;
}

export function EdenWorldCanvas({onReady,cleanView}:{onReady:()=>void;cleanView:boolean}) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const agents = snapshot?.agents ?? [];
  const livingAgents = useMemo(() => agents.filter((a) => a.status !== "ascended"), [agents]);
  const footprint=snapshot?.builtStructures?.map(b=>b.posX+","+b.posZ).join("/");
  const beds=snapshot?.farmPlots?.map(b=>b.posX+","+b.posZ).join("/");
  const layout=useMemo(()=>new Walkways(snapshot?.builtStructures,snapshot?.farmPlots),[footprint,beds]);
  const destinations=useMemo(()=>residentDestinations(livingAgents,layout),[livingAgents,layout]);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const isMobileViewport = useMemo(
    () => typeof window !== "undefined" && (window.innerWidth <= 820 || window.matchMedia?.("(pointer: coarse)")?.matches),
    []
  );
  const westernTour=useEdenStore(s=>s.cameraMode==="tour"&&(s.scenicView==="metro"||s.scenicView==="west"||s.scenicView==="canal"));
  const cityTour=useEdenStore(s=>s.cameraMode==="tour"&&(s.scenicView==="city"||s.scenicView==="gulls"));
  const courtTour=useEdenStore(s=>s.cameraMode==="tour"&&s.scenicView==="tennis");
  const portrait=useEdenStore(s=>s.cameraMode==="follow"&&s.portraitView&&!!s.selectedAgentId);
  const [renderScale, setRenderScale] = useState(isMobileViewport ? 1.35 : 1.5);

  return (
    <Canvas
      shadows="soft"
      dpr={[1, renderScale]}
      gl={{
        antialias: false,
        toneMapping: THREE.NoToneMapping,
        toneMappingExposure: 1,
        powerPreference: "high-performance",
      }}
      camera={{ position: CAMERA_PRESETS.overview.pos, fov: isMobileViewport ? 58 : 46, near: 0.14, far: 2200 }}
      style={{ width: "100%", height: "100%" }}
      onPointerMissed={() => {
        const st = useEdenStore.getState();
        if (st.gamePhase === "playing" && st.cameraMode !== "first_person"&&st.cameraMode!=="tour") {
          selectAgent(null, false);
        }
      }}
    >
      <PerformanceMonitor
        bounds={() => [30, 58]}
        onDecline={() => setRenderScale(isMobileViewport ? 1.0 : 1.25)}
        onIncline={() => setRenderScale(isMobileViewport ? 1.35 : 1.5)}
        onFallback={() => setRenderScale(1.0)}
      />
      <AdaptiveEvents />
      <Suspense fallback={null}>
      <Atmosphere small={isMobileViewport}>
      {/* No sight line to the sea or its reflecting streets from inside
          the fenced tennis court. Retain the underwater layer controller. */}
      <group visible={!courtTour}><WaterfrontSurfaces west={westernTour}/></group>
      <Screens small={isMobileViewport}>
      <OpenWorldExpanse />
      <Seabirds/>
      <group visible={!westernTour}><Skyline /></group>
      <RoomLighting/>
      <WeatherEffects />
      <CentralStreets>
        <EdenCityWorld />
        <WalkableInteriors />
        <StreetDetail x={0} z={0} mirror={21}><Workbenches/></StreetDetail>
        <StreetDetail x={37} z={13} mirror={44}><EcoFarmAndBuilds3D /></StreetDetail>
        <Suspense fallback={null}>
          <Physics gravity={[0, GRAVITY, 0]}>
            <PhysicsWorldProps />
            <ProceduralFrontier3D />
            <StreetDetail x={0} z={0} mirror={47}><TrafficSystem /></StreetDetail>
          </Physics>
        </Suspense>
        <EventBeams />
        <ParticleEffects />
        <StreetDetail x={0} z={7} mirror={51}><AmbientCitizenSystem layout={layout}/></StreetDetail>
        <DockWorkers layout={layout}/>

        <StreetDetail x={0} z={9} mirror={54}>
        {livingAgents.map((agent,index) => (
          <AgentAvatar clean={cleanView}
            key={agent.id}
            agent={agent}
            destination={destinations[index]} layout={layout}
            isSelected={agent.id === selectedAgentId}
            onSelect={(id) => {
              if (useEdenStore.getState().gamePhase === "playing") {
                selectAgent(id, true);
              }
            }}
          />
        ))}
        </StreetDetail>
      </CentralStreets>
      </Screens>

      <OrbitAndFollowController layout={layout} cleanView={cleanView}/>
      <FirstPersonController />
      {(westernTour||cityTour)&&<ShotPreparation/>}
      <FirstFrame onReady={onReady}/>

      </Atmosphere>
      </Suspense>

      <EffectComposer multisampling={0}>
        {isMobileViewport ? <></> : <N8AO halfRes quality="low" aoRadius={1.35} intensity={1.65} distanceFalloff={1.2} />}
        {courtTour||westernTour||cityTour||portrait?<CinematicLens mobile={isMobileViewport}/>:<></>}
        <Bloom blendFunction={BlendFunction.ADD} mipmapBlur intensity={0.085} luminanceThreshold={1.28} luminanceSmoothing={0.54} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <SMAA preset={isMobileViewport ? SMAAPreset.LOW : SMAAPreset.MEDIUM} />
      </EffectComposer>
    </Canvas>
  );
}
