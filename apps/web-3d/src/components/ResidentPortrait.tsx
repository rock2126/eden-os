import type { AgentProfile } from "@eden/shared";
import { usePortrait } from "../residentPortraits";

export function ResidentPortrait({person,className="resident-thumb"}:{person:AgentProfile;className?:string}) {
  return <img className={className} src={usePortrait(person)} alt=""/>;
}
