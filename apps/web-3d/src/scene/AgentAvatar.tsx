import {taskAt} from "./station";
import {fieldKit} from "./reporting";
import {dressFor} from "./duty";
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
import {ResidentJourney,dailyActivity} from "./residentJourney";
import { Resident } from "./Resident";
import { getGroundHeight } from "./worldPhysics";
import {livePedestrians,type Walkways,type Destination} from "./pedestrians";

function groundAt(x:number,z:number){
  const world=useEdenStore.getState().snapshot;
  return getGroundHeight(x,z,world?.farmPlots,world?.mapSectors);
}

interface AgentAvatarProps {
  agent: AgentProfile;
  clean:boolean;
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

export function AgentAvatar({agent,clean,destination,layout,isSelected,onSelect}:AgentAvatarProps){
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
      bodyScale === 1 && paceScale === 1
        ? baseLook
        : {
            ...baseLook,
            height: Number((baseLook.height * bodyScale).toFixed(4)),
            width: Number((baseLook.width * (0.86 + 0.14 * bodyScale)).toFixed(4)),
            pace: Number((baseLook.pace * paceScale).toFixed(4)),
          },
    [baseLook, bodyScale, paceScale]
  );
  const [hovered, setHovered] = useState(false);
  const showLabels = useEdenStore((s) => s.showLabels);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const inInspector=cameraMode==="follow"&&isSelected;

  const trip=useMemo(()=>new ResidentJourney(agent,destination,look.seed),[agent.id,agent.citizenNumber,look.seed]);
  const pose=useMemo(()=>({current:trip.body}),[trip]);
  const attention=useRef<number|undefined>(undefined);
  const hidden=cameraMode==="first_person"&&isMyAvatar;
  const career=useEdenStore(s=>s.snapshot?.careers?.find(c=>c.agentId===agent.id));
  const duty=dressFor(destination.visit,career);
  const activity=dailyActivity(agent,destination);
  const task=taskAt(destination.visit,duty);
  const label=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    livePedestrians.set(agent.id,trip.body);
    return ()=>trip.dispose();
  },[agent.id,trip]);

  useFrame(({clock},delta)=>{
    const group=groupRef.current;
    if(!group)return;
    const state=useEdenStore.getState(),body=trip.body;
    trip.advance(agent,destination,layout,look.pace,Math.min(.066,delta),clock.elapsedTime,
      state.snapshot?.timestamp??0,groundAt,state.gamePhase==="playing"&&state.simSpeed>0);
    body.duty=duty;
    body.equipment=body.activity==="read"&&activity==="read"&&!body.inHall?fieldKit(duty):undefined;
    body.task=body.activity==="craft"?task:undefined;
    speed.current=body.speed;
    attention.current=trip.attention;
    group.position.set(body.x,body.y+.003*(1-(body.sitting??0)-(body.lying??0)),body.z);
    if(body.deck){
      group.rotation.set(body.deck.pitch,body.deck.yaw,body.deck.roll,"YXZ");
      group.rotateY(body.yaw-body.deck.yaw);
    }else group.rotation.set(0,body.yaw,0,"YXZ");
    if(label.current&&body.activityLabel&&label.current.textContent!==body.activityLabel)
      label.current.textContent=body.activityLabel;
  },-1);

  const ringColor = TIER_RING_COLOR[agent.modelTier];
  const isDating = agent.status === "dating" || agent.status === "intimate";
  const isWorking = agent.status === "working";
  const moodColor = agent.mood >= 72 ? "#4ade80" : agent.mood >= 42 ? "#facc15" : "#fb7185";
  const detail=isSelected||hovered||showLabels;
  const rings=!clean&&!inInspector&&!["home","hotel","road"].includes(agent.visit?.venue??"");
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
      {rings&&(isSelected || hovered) && (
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
      {detail&&rings && <mesh position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.43, 24]} />
        <meshBasicMaterial color={moodColor} transparent opacity={energyOpacity} side={THREE.DoubleSide} />
      </mesh>}

      <Resident citizen duty={duty} uniform={destination.visit?.venue==="dock"?"quay":destination.visit?.venue==="fishing"?"deck":undefined}
        task={task} walker={pose} appearance={look} speed={speed} watering={agent.currentAction?.includes("浇水")||destination.visit?.title.includes("浇水")}
        activity={activity} selected={isSelected} attention={attention}/>
      {/* Clean Hover/Selected/Toggle Nameplate (Human Digital Avatar stays visibly badged!) */}
      {!clean&&(!inInspector||showLabels) && (isSelected || hovered || showLabels || isMyAvatar) && (
        <Html position={[0, destination.visit?.venue==="home"?1.872:2.35, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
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
            {rings&&(isSelected || hovered) && (
              <div className="agent-vitals">
                <span style={{ color: moodColor }}>● {Math.round(agent.mood)} 心情</span>
                <span ref={label}>{actionLabel}</span>
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
