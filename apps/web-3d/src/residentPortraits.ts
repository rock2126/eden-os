import {residentSeed,type ResidentAppearance} from "@eden/shared";

// Identity and inherited proportions, independent of current movement speed.
export const portraitKey=(look:ResidentAppearance)=>residentSeed(JSON.stringify(look));
