import {residentSeed} from "../residents";
import {temperament} from "./trafficRules";
import {distance,makePose,type FootPoint,type Walkways} from "./pedestrians";

export interface AmbientCitizen {
  id: string;
  errand: "walk" | "jog" | "shopping";
  route: Array<[number, number]>;
  speed: number;
  phase: number;
  outfit: string;
}

export const AMBIENT_CITIZEN_COUNT = 30;

// These are circuits through neighbourhoods. Sending a returning stream
// back between the same planter and wall can trap both directions.
const ROUTES: Array<Array<[number, number]>> = [
  [[-22,-14.95],[-8.04,-15.2],[-8.63,-6.52],[-15,-2.3],[-21.5,-2.6]],
  [[-22,9.3],[-8.14,9.37],[-4.21,11.16],[-4.26,15.75],[-11.43,17.11],[-22.05,16.4]],
  [[-24,18.45],[-24,23.89],[-6.78,24.02],[-6.57,20.61],[-6.54,17.38],[-21.6,16.61]],
  [[-5.91,-29.5],[-8,-15.87],[-6.9,-8.3],[-3.19,-1.3],[-4.1,3.7],[-5.9,9.57],[-4.27,16.02],
    [4.43,16.02],[6.3,9.01],[3.64,2.9],[3.72,-3.71],[6.25,-9.13],[6.81,-15.85],[8,-29.68]],
  [[8.55,-7.67],[15.91,-7.72],[16.2,-2],[12.5,-1.59],[10.79,-3.79]],
  [[23.93,9.7],[28,9.25],[28,4.57],[36.28,4.6],[36.6,13.64],[35.65,19.36],[23.93,19.53]],
  [[37.03,5.61],[45.52,5.93],[45.8,8.21],[38.44,8.03],[38.46,14.93],[45.84,15.2],
    [45.43,20.77],[39.17,20.46],[38.57,15.44],[36.81,14.35]],
  [[-28,35.28],[-8.87,35.45],[7.21,35.3],[22.42,35.6],[34.4,35.27],[35.24,32.12],
    [26.03,32.33],[13.17,32.33],[2,32.3],[-12,32.35],[-24,32.26]],
  [[-34.38,8.75],[-33.8,16.68],[-30.41,17.02],[-26.8,17.31],[-24.11,16.96],[-23.25,9.47],
    [-18.13,8.41],[-18.37,-1.16],[-23.24,-3.1],[-23.67,-8.46],[-31.8,-9.18],[-36.4,-6.64],[-34.14,-1.98]],
  [[-3.56,-1.88],[-2.64,-3.81],[2.58,-3.9],[3.68,-1.54],[3.48,2.69],[1.67,4.01],[-2.81,3.74],[-3.6,1.51]],
  [[4.29,9.55],[15.93,8.72],[16.51,12.8],[15.62,23.94],[6.75,24.12],[4.2,18.9],[4.26,13.9]],
  [[24.32,-14.83],[29.56,-14.75],[30.12,-8.2],[32.83,-3.82],[25.55,-1.44],[23.67,-6]],
];

const OUTFITS = ["#2563eb", "#db2777", "#059669", "#ea580c", "#7c3aed", "#334155", "#b45309"];
function seeded(value: string, index: number): number {
  return (residentSeed(`${value}:${index}`) % 1000) / 1000;
}

export function createCitizens(): AmbientCitizen[] {
  return Array.from({ length: AMBIENT_CITIZEN_COUNT }, (_, index) => {
    const errand = index % 7===2?"jog":index%4===1?"shopping":"walk";
    const circuit = index % ROUTES.length;
    const route = ROUTES[circuit];
    const rank = Math.floor(index/ROUTES.length);
    const count = Math.ceil((AMBIENT_CITIZEN_COUNT-circuit)/ROUTES.length);
    const salt = `citizen-${index}`;
    return {
      id: salt,
      errand,
      route,
      speed: errand==="jog"?2.5: .91+seeded(salt,1)*.67,
      phase: (rank+.11+seeded(salt,2)*.64)/count,
      outfit: OUTFITS[Math.floor(seeded(salt, 5) * OUTFITS.length)],
    };
  });
}

export function ambientJourney(citizen:AmbientCitizen,layout:Walkways,seed:number) {
  const stops=citizen.route.map(([x,z])=>layout.nearest({x,z},true));
  const points:FootPoint[]= [stops[0]];
  for(const stop of [...stops.slice(1),stops[0]])points.push(...layout.route(points[points.length-1],stop));
  const lengths=points.slice(1).map((p,i)=>distance(p,points[i]));
  let progress=lengths.reduce((sum,n)=>sum+n,0)*(citizen.phase%1);
  let i=0;
  while(progress>lengths[i]&&i<lengths.length-1)progress-=lengths[i++];
  // A newcomer joins a crossing from its kerb. Starting halfway across
  // would leave the walker waiting in traffic on the next red phase.
  const a=points[i],b=points[i+1]??a;
  const t=b.crossing?0:progress/Math.max(lengths[i]||0,.001);
  const body=makePose({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},Math.atan2(b.x-a.x,b.z-a.z),temperament(citizen.id));
  body.habits.urgency=citizen.errand==="jog"?.42:.12+(seed%47)/100;
  const walker={current:body};
  return {body,walker,loop:points.slice(1),path:points.slice(i+1)};
}
