import type {AgentProfile} from "@eden/shared";
import {currentLook} from "../residents";
import {faceSheet,illustration} from "../scene/anime/casting";

type Props={person:AgentProfile;className?:string};
export function ResidentPortrait({person,className="resident-thumb"}:Props) {
  const id=illustration(currentLook(person),person);
  return <span className={className} aria-hidden="true" style={{
    backgroundImage:"url(/anime/"+faceSheet(id)+".webp)",backgroundSize:"400% 400%",
    backgroundPosition:(id%4*100/3)+"% "+(Math.floor(id%16/4)*100/3)+"%",
  }}/>;
}
