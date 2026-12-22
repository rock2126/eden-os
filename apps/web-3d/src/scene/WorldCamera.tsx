import {useArt} from "./anime/Illustration";
import {isAnimal} from "./anime/wildPlaces";
import {journeys} from "./residentJourney";
import {routeFrame} from "./wayfinding";
import {Arrival,chartElevation,clearView,liveFrame,placeSights,trackSubject,sightAtPixel,highlightSight} from "./sights";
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
import {bindPanorama,Panorama,type CameraAction} from "./panorama";

export function OrbitAndFollowController({layout,cleanView}:{layout:Walkways;cleanView:boolean}) {
  const { camera, size } = useThree();
  const {u}=useArt();
  const controls=useMemo(()=>new Panorama(camera as THREE.PerspectiveCamera),[camera]);
  const manual=useRef<number>();
  const gamePhase = useEdenStore((s) => s.gamePhase);
  const pendingEntryMode = useEdenStore((s) => s.pendingEntryMode);
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const scenicView=useEdenStore(s=>s.scenicView);
  const trace=useEdenStore(s=>s.cameraMode==="follow"&&s.routeView);
  const portrait=useEdenStore(s=>s.cameraMode==="follow"&&s.portraitView&&!!s.selectedAgentId);
  const lastTour=useRef("");
  const directed=useEdenStore(s=>s.directed);
  const journey=useMemo(()=>({
    key:-1,hand:false,prepared:false,arriving:false,arrival:new Arrival(),
    anchor:new THREE.Vector3(),next:new THREE.Vector3(),delta:new THREE.Vector3()
  }),[]);
  const west=useEdenStore(s=>s.westCamera);
  const riding=useEdenStore(s=>s.canalCamera);
  const tennisCamera=useEdenStore(s=>s.tennisCamera);
  const beach=useEdenStore(s=>s.beachCamera);
  const lens=useRef(resetLens());
  const cityView=cameraMode==="tour"&&scenicView==="city"&&directed;
  const birdView=scenicView==="gulls";
  const {night}=useAtmosphere();
  useEffect(()=>{
    if(!cityView)return;
    const initial=camera.zoom;
    return ()=>{camera.zoom=initial;camera.updateProjectionMatrix()};
  },[cityView,camera]);
  const railView=cameraMode==="tour"&&scenicView==="metro";
  const bayView=cameraMode==="tour"&&(scenicView==="canal"||scenicView==="west");
  const canvas=useThree(s=>s.gl.domElement);
  const cameraPreset = useEdenStore((s) => s.cameraPreset);
  const cameraFlyTarget = useEdenStore((s) => s.cameraFlyTarget);
  const cameraFlyNonce = useEdenStore((s) => s.cameraFlyNonce);


  const isFlying = useRef(false);
  const isPortrait = size.width < size.height * 0.86;
  const desiredTarget = useMemo(() => new THREE.Vector3(2, 4, 2), []);
  const desiredCam = useMemo(() => new THREE.Vector3(34, 34, 62), []);
  const lookAtVec = useMemo(() => new THREE.Vector3(2, 6, 4), []);

  const lastView=useRef({id:"",angle:0,radius:0,checkAt:-1});
  const tracker=useMemo(()=>new PortraitTracker(),[]);
  const sightTarget=useRef<THREE.Vector3>();
  const frame=useMemo(()=>portraitFrame(size.width,size.height,0,cleanView),[size.width,size.height,cleanView]);
  useEffect(()=>{
    if(!portrait||!(camera instanceof THREE.PerspectiveCamera))return;
    const {fov}=camera;
    return ()=>{
      camera.fov=fov;
      camera.updateProjectionMatrix();
      tracker.reset();
    };
  },[portrait,camera,tracker]);
  function followResident(id:string,time:number){
    const body=livePedestrians.get(id);
    if(!body)return false;
    const mobile=size.width<=820;
    const sheet=mobile&&!cleanView;
    if(body.tennis?.playing){
      const side=body.tennis.side?-1:1;
      desiredCam.set(body.x+3.17*side,body.y+1.584,body.z+1.398);
      desiredTarget.set(body.x,body.y+(sheet?.671:1.058),body.z-(mobile?0:.46)*side);
      return true;
    }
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
      mobile&&!cleanView,0);
    desiredCam.set(body.x+x*radius,body.y+height,body.z+z*radius);
    desiredTarget.set(body.x+z*offset,body.y+aim,body.z-x*offset);
    return true;
  }

  useEffect(()=>controls.bounds(snapshot?.mapSectors),[controls,snapshot?.mapSectors]);
  useEffect(()=>{
    if(cameraMode==="first_person"||gamePhase!=="playing")return;
    function begin(action:CameraAction="pan"){
      const state=useEdenStore.getState();
      if(state.activeModal||state.commandPaletteOpen||state.cameraMode==="first_person")return false;
      isFlying.current=false;
      if(state.cameraMode==="tour"&&action!=="pan"){
        // Dollying and orbiting keep the moving subject. A translational
        // drag instead releases it at the current pose, even mid-flight.
        if(!journey.hand)journey.prepared=false;
        controls.tracking=true;
        if(state.directed)useEdenStore.setState({directed:false});
        journey.hand=true;
        journey.arriving=false;
        return true;
      }
      controls.tracking=false;
      if(state.cameraMode!=="orbit"){
        manual.current=state.cameraMode==="tour"?state.cameraFlyNonce:undefined;
        lastTour.current="";
        state.setCameraMode("orbit");
      }
      return true;
    }
    function locate(x:number,y:number){
      const id=sightAtPixel(x,y);
      const st=useEdenStore.getState();
      if(!id||st.activeModal||st.commandPaletteOpen||st.cameraMode!=="orbit")return false;
      st.takeTour(id);
      return true;
    }
    function hover(e:PointerEvent){
      if(!e.buttons)highlightSight(e.clientX,e.clientY);
    }
    function adjust(e:Event){
      const action=(e as CustomEvent<string>).detail;
      if(!begin(action==="north"?"rotate":action==="release"?"pan":"zoom"))return;
      if(action==="north")controls.faceNorth();
      if(action==="in"||action==="out")controls.zoom(action==="in"?.698:1.437);
    }
    const unbind=bindPanorama(canvas,controls,{begin,pick:locate,reset:()=>useEdenStore.getState().flyToPreset("overview")});
    function travel(e:Event){
      if(!begin())return;
      const {x,z}=(e as CustomEvent<{x:number;z:number}>).detail;
      if(Number.isFinite(x)&&Number.isFinite(z))controls.moveTo(x,z,chartElevation(x,z));
    }
    window.addEventListener("eden:travel",travel);
    window.addEventListener("eden:adjust",adjust);
    canvas.addEventListener("pointermove",hover,{passive:true});
    return ()=>{
      unbind();
      window.removeEventListener("eden:travel",travel);
      window.removeEventListener("eden:adjust",adjust);
      canvas.removeEventListener("pointermove",hover);
    };
  },[canvas,controls,gamePhase,journey,cameraMode==="first_person"]);

  useFrame(({clock})=>{
    if(cleanView||gamePhase!=="playing"||(cameraMode!=="orbit"&&cameraMode!=="tour"))return;
    placeSights(camera,clock.elapsedTime,snapshot?.cityState?.activeWeather??"clear",night,size.width,size.height,cameraMode==="orbit");
    const {x,z}=controls.target;
    const yaw=Math.atan2(x-camera.position.x,camera.position.z-z);
    if(Math.abs(x-viewPosition.x)+Math.abs(z-viewPosition.z)<.041&&Math.abs(yaw-viewPosition.yaw)<.004)return;
    Object.assign(viewPosition,{x,z,yaw});
    window.dispatchEvent(new Event("eden:bearing"));
  },-.09);

  // Trigger smooth cinematic fly-to whenever the user selects a preset or clicks a 3D landmark/building/resident
  useEffect(() => {
    if (cameraMode === "first_person"||cameraMode==="tour") return;
    if(journey.key===cameraFlyNonce&&lastTour.current)return;
    // A gesture hands over the actual pose once. Explicit flights receive
    // a new nonce, so later Home or room requests are never swallowed.
    if(manual.current!=null){
      const takeover=manual.current===cameraFlyNonce;
      manual.current=undefined;
      if(takeover)return;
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
    // React may still be committing the previous tour or portrait after
    // the native pointer handler has switched modes. Do not let its last
    // frame reset the newly acquired radius, target or underwater layer.
    sightTarget.current=undefined;
    if(useEdenStore.getState().cameraMode!==cameraMode)return;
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
      const t=clock.elapsedTime,sky=snapshot?.cityState?.activeWeather??"clear";
      const aspect=size.width/size.height;
      const entering=journey.key!==cameraFlyNonce||!lastTour.current;
      const previousPlayer=lens.current.selected;
      if(entering){
        journey.key=cameraFlyNonce;
        journey.hand=journey.prepared=false;
        controls.tracking=false;
        lens.current={...resetLens(),selected:tennisCamera,west,riding,beach};
      }
      if(journey.hand){
        // Follow translation only. User-controlled azimuth, tilt, distance
        // and lens centre are independent of any later broadcast cuts.
        trackSubject(scenicView,t,sky,night,journey.next,lens.current);
        if(journey.prepared)controls.carry(journey.delta.subVectors(journey.next,journey.anchor));
        journey.anchor.copy(journey.next);
        journey.prepared=true;
        controls.step(dt);
        clearView(scenicView,camera.position,controls.target);
        camera.lookAt(controls.target);
        return;
      }
      if(directed)tourFrame(scenicView,t,sky,isPortrait,desiredCam,desiredTarget,lens.current,aspect,night);
      else liveFrame(scenicView,t,sky,night,aspect,desiredCam,desiredTarget,lens.current);
      const shot=lens.current.shot;
      const zoom=!cityView||isPortrait?1:shot==="view"?.702:shot==="east"||shot==="west"?1.17:1;
      if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix()}
      const cut=directed&&(scenicView==="tennis"||cityView||birdView||bayView||railView)?scenicView+shot:scenicView;
      if(entering){
        const exchange=lastTour.current==="tennis"&&scenicView==="tennis"&&!directed&&
          ((previousPlayer==="mei"&&tennisCamera==="shawn")||(previousPlayer==="shawn"&&tennisCamera==="mei"));
        journey.arrival.begin(camera.position,controls.target,desiredCam,exchange);
        journey.arriving=true;
      }
      if(journey.arriving){
        journey.arriving=journey.arrival.advance(delta,camera.position,controls.target,desiredCam,desiredTarget);
      }
      if(!journey.arriving){
        const directCut=directed&&(lastTour.current!==cut||cityView||birdView||bayView||railView);
        // Habitat cameras already damp their bearing. Filtering translation
        // again loses the subject when the simulation advances by a long frame.
        const alpha=directCut||scenicView==="metro"||isAnimal(scenicView)?1:1-Math.exp(-dt*(scenicView==="fishing"?6.5:15.2));
        camera.position.lerp(desiredCam,alpha);
        controls.target.lerp(desiredTarget,alpha);
      }
      controls.update();
      lastTour.current=cut;
      return;
    }
    controls.tracking=false;
    if(cameraMode==="first_person"){lastTour.current="";return;}
    if(lastTour.current){
      // Cut back from the ocean so the return path cannot cross the seabed
      // or an intervening building. Ordinary in-city transitions still fly.
      lastTour.current="";
      if(cameraMode==="follow"&&selectedAgentId)followResident(selectedAgentId,clock.elapsedTime);
      else if(journey.key===cameraFlyNonce){isFlying.current=false;return;}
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
      if(trace&&camera instanceof THREE.PerspectiveCamera){
        const trip=journeys.get(selectedAgentId);
        if(trip&&routeFrame(trip,size.width,size.height,camera.fov,desiredCam,desiredTarget)){
          const blend=1-Math.exp(-dt*6.4);
          camera.position.lerp(desiredCam,blend);
          controls.target.lerp(desiredTarget,blend);
          controls.update();
          return;
        }
      }
      if(portrait&&camera instanceof THREE.PerspectiveCamera){
        const body=livePedestrians.get(selectedAgentId);
        const shot=body&&tracker.update(selectedAgentId,body,layout,frame,clock.elapsedTime,dt);
        if(shot){
          sightTarget.current=tracker.eye;
          camera.position.copy(tracker.position);
          controls.target.copy(tracker.focus);
          controls.update();
          camera.quaternion.copy(tracker.orientation);
          if(Math.abs(camera.fov-shot.fov)>.001){
            camera.fov=shot.fov;
            camera.updateProjectionMatrix();
          }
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

  // Run after the camera has chosen this frame's actual subject.
  useFrame(()=>{
    const ray=u.sightRay.value;
    if(cameraMode!=="tour"&&cameraMode!=="follow"){ray.set(0,0,0,0);return}
    const focus=sightTarget.current??controls.target;
    const x=focus.x-camera.position.x,y=focus.y-camera.position.y,z=focus.z-camera.position.z;
    const d=Math.hypot(x,y,z);
    if(d<.01)ray.set(0,0,0,0);
    else ray.set(x/d,y/d,z/d,d);
  });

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
