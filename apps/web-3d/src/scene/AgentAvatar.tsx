import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import {
  GENDER_META,
  computeAgeBodyScale,
  computeAgePaceMultiplier,
  type AgentProfile,
} from "@eden/shared";
import { useEdenStore } from "../store";
import { citizenCode, residentLook } from "../residents";
import { activityFor } from "./residentMotion";
import { Resident } from "./Resident";
import { getGroundHeight } from "./worldPhysics";
import { distance,livePedestrians,makePose,takeStep,turn,type Walkways,type Destination,type FootPoint } from "./pedestrians";

interface AgentAvatarProps {
  agent: AgentProfile;
  destination:Destination;
  layout:Walkways;
  isSelected: boolean;
  onSelect: (agentId: string) => void;
}

const TIER_RING_COLOR: Record<AgentProfile["modelTier"], string> = {
  premium: "#facc15",
  standard: "#38bdf8",
  economy: "#94a3b8",
};

export function AgentAvatar({agent,destination,layout,isSelected,onSelect}:AgentAvatarProps){
  const groupRef=useRef<THREE.Group>(null);
  const speed=useRef(0);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const isHumanAvatar = Boolean(agent.traits.isHumanAvatar);
  const isMyAvatar = Boolean(myAvatarId && agent.id === myAvatarId);
  // Immutable profiles arrive as new JSON objects on each tick.
  const baseLook = useMemo(
    () => residentLook(agent),
    [agent.id, agent.citizenNumber, agent.avatarSeed, agent.traits.appearance?.seed]
  );
  const bodyScale = computeAgeBodyScale(agent.ageYears, isHumanAvatar);
  const paceScale = computeAgePaceMultiplier(agent.lifeStage);
  const look = useMemo(
    () =>
      bodyScale === 1
        ? baseLook
        : {
            ...baseLook,
            height: Number((baseLook.height * bodyScale).toFixed(4)),
            width: Number((baseLook.width * (0.86 + 0.14 * bodyScale)).toFixed(4)),
          },
    [baseLook, bodyScale]
  );
  const variant=baseLook.seed;
  const [hovered, setHovered] = useState(false);
  const showLabels = useEdenStore((s) => s.showLabels);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const inInspector=cameraMode==="follow"&&isSelected;

  const idleYaw=destination.yaw??Math.sin(variant)*2.42;
  const pose=useRef(makePose(destination,idleYaw));
  const waypoints=useRef<FootPoint[]>([]);
  const restingUntil=useRef(0);
  const attention=useRef<number|undefined>(undefined);
  const activity=activityFor(agent.status,agent.currentAction??"");
  const hidden=cameraMode==="first_person" && isMyAvatar;

  useEffect(()=>{
    livePedestrians.set(agent.id,pose.current);
    return ()=>{livePedestrians.delete(agent.id);};
  },[agent.id]);
  useEffect(()=>{
    // The first-person controller owns the position while the rig is hidden.
    if(hidden){waypoints.current=[];return;}
    const body=pose.current;
    if(!layout.canStand(body))Object.assign(body,layout.nearest({x:body.x,z:body.z}));
    waypoints.current=distance(body,destination)>.03?layout.route(body,destination):[];
    restingUntil.current=0;
  },[layout,destination.x,destination.z,hidden]);

  useFrame(({clock},delta)=>{
    if(!groupRef.current)return;
    const state=useEdenStore.getState();
    const body=pose.current,dt=Math.min(delta,.09);
    const time=clock.elapsedTime;
    // Small trips around an assigned destination keep free residents active
    // between simulation decisions without changing the authoritative position.
    if(waypoints.current.length===0){
      if(!restingUntil.current)restingUntil.current=time+3+(variant%14);
      if(!isHumanAvatar && agent.status==="active" && destination.yaw==null && activity!=="tend"
        && time>=restingUntil.current && state.gamePhase==="playing" && state.simSpeed>0){
        const t=time*.41+variant;
        const end=layout.nearest({x:destination.x+3.5*Math.sin(t),z:destination.z+3.5*Math.cos(t)});
        if(distance(body,end)>1.7&&distance(body,end)<5&&layout.clear(body,end)){
          waypoints.current=[end,destination];
        }
        restingUntil.current=time+17+variant%15;
      }
    }
    takeStep(body,waypoints.current,baseLook.pace * paceScale,dt,layout);
    attention.current=undefined;
    if(body.speed<.04&&waypoints.current.length===0){
      let facing=idleYaw;
      if(activity!=="rest"&&activity!=="tend"&&activity!=="craft"){
        let closest=activity==="talk"?3.1:2.15;
        for(const other of livePedestrians.values()){
          if(other===body||other.speed>.12)continue;
          const d=distance(body,other);
          if(d>closest||!layout.clear(body,other))continue;
          closest=d;
          const angle=Math.atan2(other.x-body.x,other.z-body.z);
          if(activity==="talk"||d<1.65)facing=angle;
          const diff=angle-body.yaw;
          attention.current=Math.atan2(Math.sin(diff),Math.cos(diff));
        }
      }
      body.yaw=turn(body.yaw,facing,dt*2.25);
    }
    speed.current=body.speed;
    const ground=getGroundHeight(body.x,body.z,state.snapshot?.farmPlots,state.snapshot?.mapSectors);
    body.y=ground;
    groupRef.current.position.set(body.x,ground+.005,body.z);
    groupRef.current.rotation.y=body.yaw;
  },-1);

  const ringColor = TIER_RING_COLOR[agent.modelTier];
  const isDating = agent.status === "dating" || agent.status === "intimate";
  const isWorking = agent.status === "working";
  const moodColor = agent.mood >= 72 ? "#4ade80" : agent.mood >= 42 ? "#facc15" : "#fb7185";
  const detail=isSelected||hovered||showLabels;
  const energyOpacity = 0.22 + Math.max(0, Math.min(100, agent.energy)) / 260;
  const actionLabel = agent.currentAction || (isWorking ? "专注工作" : isDating ? "寻找共鸣" : "漫游城市");

  if (hidden) {
    return null;
  }

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(agent.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
    >
      {/* Ground selection aura */}
      {(isSelected || hovered) && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.53, 40]} />
          <meshStandardMaterial
            color={isSelected ? "#38bdf8" : "#f8fafc"}
            emissive={isSelected ? "#38bdf8" : "#94a3b8"}
            emissiveIntensity={2.2}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}
      {detail && <mesh position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.43, 24]} />
        <meshBasicMaterial color={moodColor} transparent opacity={energyOpacity} side={THREE.DoubleSide} />
      </mesh>}

      <Resident citizen walker={pose} appearance={look} speed={speed} watering={agent.currentAction?.includes("浇水")}
        activity={activity} selected={isSelected} attention={attention}/>
      {/* Clean Hover/Selected/Toggle Nameplate (Human Digital Avatar stays visibly badged!) */}
      {(!inInspector||showLabels) && (isSelected || hovered || showLabels || isMyAvatar) && (
        <Html position={[0, 2.35, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
            {(isSelected || hovered) && agent.thought && (
              <div
                style={{
                  maxWidth: 195,
                  padding: "3px 9px",
                  borderRadius: 8,
                  background: "rgba(6, 10, 22, 0.9)",
                  border: `1px solid ${agent.traits.primaryColor}88`,
                  fontSize: 10,
                  color: "#f1f5f9",
                  lineHeight: 1.3,
                  textAlign: "center",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {agent.thought.slice(0, 28)}
              </div>
            )}
            <div
              className="agent-tag"
              style={{
                borderColor: isMyAvatar ? "#facc15" : isHumanAvatar ? "#22d3ee" : isSelected ? "#38bdf8" : `${ringColor}88`,
                background: isMyAvatar
                  ? "rgba(250, 204, 21, 0.24)"
                  : isSelected
                    ? "rgba(7, 35, 55, 0.9)"
                    : "rgba(6, 10, 22, 0.86)",
              }}
            >
              {isHumanAvatar && (
                <span style={{ color: isMyAvatar ? "#facc15" : "#38bdf8", marginRight: 5, fontWeight: 800 }}>
                  {isMyAvatar ? "★ 我的分身" : "👤 人类"}
                </span>
              )}
              <span>{agent.name}</span>{" "}
              <span style={{ color: GENDER_META[agent.gender].color, fontSize: 10 }}>
                {GENDER_META[agent.gender].symbol}{isHumanAvatar ? "永生" : `${agent.ageYears}岁`}
              </span>{" "}
              <span className="citizen-number">{citizenCode(agent)}</span>
              <span style={{ color: ringColor, marginLeft: 5 }}>{agent.balanceCredits}¢</span>

            </div>
            {(isSelected || hovered) && (
              <div className="agent-vitals">
                <span style={{ color: moodColor }}>● {Math.round(agent.mood)} 心情</span>
                <span>{actionLabel}</span>
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
