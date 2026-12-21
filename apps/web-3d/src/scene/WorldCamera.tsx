import {viewPosition} from "./anime/chart";
import {useEffect,useMemo,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import * as THREE from "three";
import {APARTMENTS,LIFT,hotels,hotelBed} from "@eden/shared";
import {CAMERA_PRESETS,useEdenStore} from "../store";
import {useAtmosphere} from "./Atmosphere";
import {findView,followFrame} from "./followCamera";
import {PortraitTracker,portraitFrame} from "./portraitCamera";
import {livePedestrians,type Walkways} from "./pedestrians";
import {resetLens,tourFrame} from "./tourCamera";
import {fishingTrip} from "./seamanship";
import {bindPanorama,Panorama} from "./panorama";
import {opticalFocus} from "./lensFocus";

export function OrbitAndFollowController({layout,cleanView}:{layout:Walkways;cleanView:boolean}) {
  const { camera, size } = useThree();
  const controls=useMemo(()=>new Panorama(camera as THREE.PerspectiveCamera),[camera]);
  const manual=useRef(false);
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
  },[canvas,cameraMode,scenicView,tennisCamera,west,riding]);
  const cameraPreset = useEdenStore((s) => s.cameraPreset);
  const cameraFlyTarget = useEdenStore((s) => s.cameraFlyTarget);
  const cameraFlyNonce = useEdenStore((s) => s.cameraFlyNonce);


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

  useEffect(()=>controls.bounds(snapshot?.mapSectors),[controls,snapshot?.mapSectors]);
  useEffect(()=>{
    if(cameraMode==="first_person"||gamePhase!=="playing")return;
    function begin(){
      const state=useEdenStore.getState();
      if(state.activeModal||state.commandPaletteOpen||state.cameraMode==="first_person")return false;
      isFlying.current=false;
      if(state.cameraMode!=="orbit"){
        manual.current=state.cameraMode==="tour";
        lastTour.current="";
        state.setCameraMode("orbit");
      }
      return true;
    }
    const unbind=bindPanorama(canvas,controls,{begin,reset:()=>useEdenStore.getState().flyToPreset("overview")});
    function travel(e:Event){
      if(!begin())return;
      const {x,z}=(e as CustomEvent<{x:number;z:number}>).detail;
      if(Number.isFinite(x)&&Number.isFinite(z))controls.moveTo(x,z);
    }
    window.addEventListener("eden:travel",travel);
    return ()=>{
      unbind();
      window.removeEventListener("eden:travel",travel);
    };
  },[canvas,controls,gamePhase,cameraMode==="first_person"]);

  useFrame(()=>{
    if(gamePhase!=="playing"||cameraMode!=="orbit")return;
    const {x,z}=controls.target;
    const yaw=Math.atan2(x-camera.position.x,camera.position.z-z);
    if(Math.abs(x-viewPosition.x)+Math.abs(z-viewPosition.z)<.041&&Math.abs(yaw-viewPosition.yaw)<.004)return;
    Object.assign(viewPosition,{x,z,yaw});
    window.dispatchEvent(new Event("eden:bearing"));
  },-.09);

  // Trigger smooth cinematic fly-to whenever the user selects a preset or clicks a 3D landmark/building/resident
  useEffect(() => {
    if (cameraMode === "first_person"||cameraMode==="tour") return;
    if(manual.current){
      manual.current=false;
      return;
    }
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
      controls.target.copy(lookAtVec);
      return;
    }

    // Stage 3: Dramatic AAA Cut-In Swoop from High Altitude into the World
    if (gamePhase === "entering") {
      if (pendingEntryMode.kind === "follow")followResident(pendingEntryMode.agentId,clock.elapsedTime);
      camera.position.lerp(desiredCam, Math.min(1, dt * 3.8));
      lookAtVec.lerp(desiredTarget, Math.min(1, dt * 4.2));
      camera.lookAt(lookAtVec);
      controls.target.copy(lookAtVec);
      controls.update();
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
      controls.target.copy(lookAtVec);
      controls.update();
      opticalFocus.distance=camera.position.distanceTo(lookAtVec);
      lastTour.current=cut;
      return;
    }
    if(cameraMode==="first_person"){lastTour.current="";return;}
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
      controls.target.copy(desiredTarget);
      controls.update();
    }

    if (cameraMode === "follow" && selectedAgentId && snapshot) {
      isFlying.current = false;
      if(portrait&&camera instanceof THREE.PerspectiveCamera){
        const body=livePedestrians.get(selectedAgentId);
        const shot=body&&tracker.update(selectedAgentId,body,layout,frame.current,clock.elapsedTime,dt);
        if(shot){
          camera.position.copy(tracker.position);
          controls.target.copy(tracker.focus);
          controls.update();
          camera.quaternion.copy(tracker.orientation);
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
        controls.target.lerp(desiredTarget,alpha);
        camera.position.lerp(desiredCam,alpha);
        controls.update();
      }
      return;
    }

    if (isFlying.current) {
      controls.target.lerp(desiredTarget, Math.min(1, dt * 4.0));
      camera.position.lerp(desiredCam, Math.min(1, dt * 3.4));
      controls.update();
      if (camera.position.distanceTo(desiredCam) < 0.085 && controls.target.distanceTo(desiredTarget) < 0.085) {
        camera.position.copy(desiredCam);
        controls.target.copy(desiredTarget);
        controls.update();
        isFlying.current = false;
      }
    } else controls.step(dt);
  },-.2);

  return null;
}

// React can mount the canvas while the scene is still suspended on textures.
// Report readiness only after a complete frame has been submitted to WebGL.
export function FirstFrame({onReady}:{onReady:()=>void}){
  const frame=useRef<number>();
  useFrame(()=>{
    if(frame.current===undefined)frame.current=requestAnimationFrame(onReady);
  });
  useEffect(()=>()=>{if(frame.current!==undefined)cancelAnimationFrame(frame.current);frame.current=undefined;},[]);
  return null;
}
