import {terrace,terraceY} from "./terraceRoute";
import {opticalFocus} from "./CinematicLens";
import {platform,serviceAt,trackSpacing} from "./metro";
import {metroZ,railStations} from "./westBay";
import {getActiveInterior} from "./worldPhysics";
import {memo,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {APARTMENTS as home,hotels} from "@eden/shared";
import * as THREE from "three";
import {useAtmosphere} from "./Atmosphere";
import {livePedestrians} from "./pedestrians";
import {useEdenStore} from "../store";

// A window and a reading lamp can light an entire flat. Move the shadow
// frustum to the room in view rather than maintaining a shadow map per bed.
export const RoomLighting=memo(function RoomLighting(){
  const fill=useRef<THREE.PointLight>(null);
  const key=useRef<THREE.SpotLight>(null);
  const target=useMemo(()=>new THREE.Object3D(),[]);
  const {lights,night}=useAtmosphere();
  const atRail=useMemo(()=>new THREE.Vector3(),[]);
  useFrame(({camera,clock})=>{
    const main=key.current,bounce=fill.current;
    if(!main||!bounce)return;
    const p=camera.position;
    const riding=useEdenStore.getState().cameraMode==="tour"&&useEdenStore.getState().scenicView==="metro";
    main.shadow.autoUpdate=true;
    if(p.x < -240&&p.x> -546&&p.y>platform-.21&&p.y<platform+3.354&&Math.abs(p.z-metroZ)<7.35){
      // Centre one pool of light under the nearest coach or canopy.
      // Moving the source with the carriage keeps seated faces stable.
      camera.getWorldDirection(atRail).multiplyScalar(riding?opticalFocus.distance:2.84).add(p);
      const lane=atRail.z>metroZ?1:-1;
      const service=serviceAt(clock.elapsedTime,lane);
      const stop=railStations.some(x=>Math.abs(x-atRail.x)<15.23);
      const train=Math.abs(atRail.x-service.x)<14.48;
      if(stop||train){
        const onPlatform=stop&&Math.abs(p.z-metroZ)>3.011;
        const side=onPlatform?3.739:trackSpacing;
        const h=onPlatform?2.766:2.054;
        const x=atRail.x,z=metroZ+lane*side;
        main.visible=true;
        const aisle=atRail.z>z?1:-1;
        main.position.set(x-(onPlatform?.71:.46),h+platform,z+(onPlatform?.43*lane:-.243*aisle));
        target.position.set(x+.086,platform+(onPlatform?.99:1.172),onPlatform?z-.217*lane:atRail.z);
        main.color.set(onPlatform?"#ffe2bc":"#fff1db");
        main.intensity=onPlatform?(night?8.64:6.17):(night?3.124:1.924);
        bounce.position.set(x+.825,platform+h-.215,z-.613*(onPlatform?lane:aisle));
        bounce.intensity=onPlatform?3.13:night?2.14:1.44;
        bounce.color.set("#b4ddff");
        target.updateMatrixWorld();
        return;
      }
    }
    const {selectedAgentId,cameraMode}=useEdenStore.getState();
    // On a follow shot, use the subject's room when a wall separates the
    // bed from the optical centre, even before the fly-to has settled.
    const actor=selectedAgentId&&cameraMode==="follow"?livePedestrians.get(selectedAgentId):undefined;
    const at=actor&&Math.hypot(actor.x-p.x,actor.z-p.z)<4.7?actor:p;
    const skyline=cameraMode==="tour"&&useEdenStore.getState().scenicView==="city";
    if(Math.abs(p.x-terrace.x)<6.4&&Math.abs(p.z-terrace.z)<9.65&&Math.abs(p.y-terraceY-1.074)<4.228){
      const {x,z,tableZ}=terrace;
      const y=terraceY;
      main.visible=true;
      main.position.set(x,y+2.09,z+tableZ+.068);
      target.position.set(x,y+.377,z+tableZ);
      main.color.set(night?"#ffb76c":"#ffe1be");
      main.intensity=night?3.44:lights>.4?4.936:1.382;
      bounce.position.set(x,y+1.102,z+tableZ+.707);
      bounce.color.set(night?"#ffbd91":"#ffdbbc");
      bounce.intensity=night?.986:1.047;
      target.updateMatrixWorld();
      return;
    }
    const hotel=hotels.find(h=>Math.abs(h.x-at.x)<4.83&&Math.abs(h.z-at.z)<5&&p.y<4.33);
    const dx=at.x-home.x,dz=at.z-home.z;
    const floor=Math.floor((p.y-home.lobbyHeight)/home.floor);
    const room=!hotel&&p.y<4.23?getActiveInterior(at.x,at.z):undefined;
    const publicRoom=room&&room.id!=="interior-lobby"&&!room.id.startsWith("hotel-");
    const inside=!!hotel||publicRoom||Math.abs(dx)<4.64&&Math.abs(dz)<4.67&&floor>=0;
    // Hold the shader's light count steady during rapid cuts between
    // a coach and the viaduct. Do not render an unused shadow map.
    main.visible=inside||riding||skyline;
    main.shadow.autoUpdate=inside;
    if(!inside){
      main.intensity=0;
      bounce.color.set("#ffe1bb");
      bounce.intensity=11*(1-THREE.MathUtils.smoothstep(Math.hypot(dx,dz,p.y-2),4.2,7));
      bounce.position.set(home.x,3.01,home.z+.931);
      return;
    }
    const s=dx>=0?1:-1,v=dz>=0?1:-1;
    if(room&&publicRoom){
      const lab=room.id==="interior-lab",cafe=room.id==="interior-cafe";
      // One broad source, above and in front of the monitors. Its spill
      // favours the face and hands, while the window lights the silhouette.
      const x=room.cx,z=room.cz;
      const side=lab?1:-1;
      main.position.set(x+side*(cafe?1.44:1.59),lab?2.578:2.49,z+(lab?-.692:cafe?-1.476:1.251));
      target.position.set(x-side*.443,1.123,z+(lab?.427:cafe?-.4:-.876));
      bounce.position.set(x-side*1.47,1.977,z+(lab?-.467:cafe?-1.27:1.156));
      main.color.set(lab?(night?"#b0d6fd":"#ffefdb"):night?"#ffc17e":"#ffe4c3");
      main.intensity=(night?.83:1)*(lab?7.41:cafe?4.81:9.63);
      bounce.color.set(night?"#c2cbe7":"#c2d9ee");
      bounce.intensity=lab?2.19:cafe?1.61:3.08;
    }else if(hotel){
      const side=at.x>hotel.x?1:-1;
      const sleep=at.z<hotel.z+.43;
      main.position.set(hotel.x+side*(sleep?1.69:2.56),sleep?2.09:2.46,hotel.z+(sleep?-1.1:.006));
      target.position.set(hotel.x+side*(sleep?.287:1.56),.9,hotel.z+(sleep?-1.37:1.75));
      bounce.color.set(night?"#e7bc9e":"#ffe1bb");
      bounce.position.set(hotel.x-.229,2.709,hotel.z+.292);
      main.color.set(night?"#ffbc81":"#ffe0b3");
      main.intensity=night?3.39:7.83;
      bounce.intensity=night?3.9:8.47;
    }else{
      const y=home.lobbyHeight+.14+Math.max(0,floor)*home.floor;
      const bed=Math.abs(dx)>2.261;
      const sourceX=bed?3.41:2.87;
      const sourceZ=bed?2.146:3.165;
      main.position.set(home.x+s*sourceX,y+(bed?1.967:2.166),home.z+v*sourceZ);
      target.position.set(home.x+s*(bed?2.692:1.49),y+(bed?.7:1.101),home.z+v*(bed?2.461:2.54));
      bounce.position.set(home.x+s*1.435,y+2.067,home.z+v*.912);
      main.color.set(night?"#ffbb79":lights>.47?"#ffcf93":"#ffe3bf");
      bounce.color.set(night?"#99b3dc":"#cbdcf7");
      main.intensity=(bed?2.14:5.72)*(night?.65:1.22);
      bounce.intensity=night?1.03:2.04;
    }
    target.updateMatrixWorld();
  });
  return <>
    <primitive object={target}/>
    <spotLight ref={key} target={target} angle={1.14} penumbra={.933}
      castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-near={.135} shadow-normalBias={.0021} shadow-bias={-.00014}
      color="#ffce9e" intensity={0} decay={2} distance={4.57}/>
    <pointLight ref={fill} color="#ffe1bb" decay={2} intensity={0} distance={4.977}/>
  </>;
});
