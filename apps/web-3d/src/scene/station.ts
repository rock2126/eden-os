import {places,type ResidentVisit} from "@eden/shared";
import type {Duty} from "./duty";

export type Task="roll"|"pour"|"throw"|"polish";
export const bench=.938;
export const tables=places.filter(p=>!p.seat&&(p.venue==="market"||p.venue==="cafe"));

export function taskAt(visit:ResidentVisit|undefined,duty:Duty):Task|undefined{
  if(visit?.kind!=="craft"||!tables.some(p=>p.id===visit.stop))return;
  if(visit.venue==="cafe")return duty==="bar"?"pour":"roll";
  return /维修|修理|机修|木工|repair|polish|mechanic/i.test(visit.title)?"polish":"throw";
}

// All values in the table frame, measured from the worker's feet. Opposing
// hands and tools share these paths even when the camera drops a frame.
export function pinDepth(t:number){
  const push=.48*Math.sin(t*3.46)+.52*Math.sin(t*3.46+.26*Math.sin(t*1.24));
  return .421+.075*push*(.77+.23*Math.sin(.94*t));
}
export const rollingHeight=bench+.011+.036;
export function clayY(t:number){return .074+.041*Math.sin(2.27*t+.46*Math.sin(4.17*t))}
export function clayRadius(y:number){return .067+.018*Math.cos((y-.032)*27)}
export function polishZ(t:number){return .419+.05*Math.sin(t*7.216)}
export function pourAngle(t:number){return .368+.351*Math.sin(1.741*t+.27*Math.sin(t*2.227))}
export function pourY(t:number){return 1.268+.057*pourAngle(t)+.013*Math.cos(2.19*t)}
export function pourX(t:number){return -.164+.016*Math.sin(t*2.32)}
