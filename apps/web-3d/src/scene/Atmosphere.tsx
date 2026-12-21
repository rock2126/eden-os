import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { MacroWeather } from "@eden/shared";
import * as THREE from "three";
import { useEdenStore, type DayNightMode } from "../store";

export function getAtmosphere(mode: DayNightMode, hour: number, weather: MacroWeather) {
  const time = mode === "auto" ? ((hour % 24) + 24) % 24 : { day: 13.4, sunset: 17.5, night: 23 }[mode];
  const angle = ((time - 6) / 12) * Math.PI;
  const night = time < 5.5 || time >= 19.5;
  const dusk = !night && (time < 7.5 || time >= 16.5);
  const storm = weather === "typhoon";
  const sunset = dusk && !storm;
  const elevation = night ? 0.4 : dusk ? 0.155 : Math.max(0.35, Math.sin(angle) * 0.9);
  const bearing = night ? -0.86 : Math.cos(angle) * .92;
  const sun = new THREE.Vector3(Math.sin(bearing) * Math.cos(elevation), Math.sin(elevation), -Math.cos(bearing) * Math.cos(elevation));
  const haze = night ? "#273857" : storm ? "#78899a" : dusk ? "#8d8fa4" : "#b5d2e9";
  return {
    sun, night, storm, sunset,
    sky: storm || night ? "rain" : dusk ? "dusk" : "day",
    haze: new THREE.Color(weather === "love_festival" ? (night ? "#503051" : "#e5a4b9") : haze),
    density: storm ? 0.0062 : night ? 0.0039 : dusk ? 0.00285 : 0.00285,
    sunColor: new THREE.Color(night ? "#91bfff" : storm ? "#d1e0f1" : dusk ? "#ffbc7e" : "#fff0db"),
    strength: night ? 0.52 : storm ? 0.65 : dusk ? 4.25 : 3.6,
    lights: night ? 1 : storm ? 0.62 : dusk ? 0.7 : 0.04,
  };
}

type Lighting = ReturnType<typeof getAtmosphere>;
const SkyContext = createContext<Lighting>(getAtmosphere("sunset", 18, "clear"));
export const useAtmosphere = () => useContext(SkyContext);

export function Atmosphere({children}:{children:ReactNode}) {
  const mode = useEdenStore((s) => s.dayNightMode);
  const hour = useEdenStore((s) => s.dayNightMode === "auto" ? s.snapshot?.stats.worldTimeHour ?? 18 : 0);
  const weather = useEdenStore((s) => s.snapshot?.cityState?.activeWeather ?? "clear");
  const light = useMemo(() => getAtmosphere(mode, hour, weather), [mode, hour, weather]);
  return (
    <SkyContext.Provider value={light}>
      {children}
    </SkyContext.Provider>
  );
}
