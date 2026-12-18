import * as THREE from "three";

// Right-hand traffic. Equal arc-length samples also work for vehicle following.
const west=[[-38,2.46],[-41,2.46],[-43.4,1.34],[-44.8,-1],[-44.8,-7],[-44.8,-14.5],[-43.6,-17.4],[-40.2,-18.47],[-32,-18.47]];
const port=[[-47.87,4],[-47.87,11],[-47.76,17],[-46.3,19.36],[-42.1,20.75],[-40.73,23.15],[-40.55,26.74],[-38.5,29],[-35,29.64],[-26,29.64],[-12,29.64]];
const square=[[-12,5.6],[-8.5,5.85],[-5,6.81],[0,8.27],[5,6.83],[8.5,5.75],[12.05,5.58]];
const north=[[-8,-21.56],[-20,-21.56],[-32,-21.56],[-42.4,-21.56],[-45.95,-20.65],[-47.76,-17.6],[-47.87,-12],[-47.87,-5]];
const south=[[1.65,22],[1.65,14],[2.5,10.38],[5.84,5.84],[8.24,0],[6.72,-4.8]];
function lane(points:number[][]){
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),true);
  curve.arcLengthDivisions=1400;
  const length=curve.getLength();
  return {length,at:(u:number,v:THREE.Vector3)=>curve.getPointAt(((u/length)%1+1)%1,v)};
}
export const lanes=[
  lane([...north,[-47.8,.3],[-46.35,3.95],[-42.7,5.6],[-30,5.6],[-19,5.6],...square,[17.23,5.56],[20.25,4.23],[21.35,1],[21.35,-7],[21.35,-17],[19.94,-20.31],[16.4,-21.56],[5,-21.56]]),
  lane([...west,[-18,-18.47],[-3,-18.47],[9,-18.47],[14.7,-18.47],[17.5,-17.5],[18.6,-14.67],[18.6,-6],[18.6,4],[18.56,13],[17.87,20.55],[17.69,23.57],[16.52,25.81],[14.82,26.59],[10,26.59],[5.5,26.59],[2.7,25.35],...south,[3.1,-7.72],[0,-8.3],[-5,-6.65],[-7.83,-2.63],[-9.37,.74],[-12.6,2.39],[-20,2.46],[-29,2.46]]),
  lane([...north,...port,[-3.39,29.64],[.24,28.49],[1.61,25.7],...south,[3.15,-8.03],[1.67,-11.08],[1.67,-16.91],[.36,-20.3],[-3.45,-21.56]]),
];

export const vehicles=[
  {type:"family-sedan",lane:0,offset:.06,speed:9.6,paint:"#e5e0d1",length:4.9},
  {type:"suv",lane:0,offset:.38,speed:8.7,paint:"#7b232a",length:4.65},
  {type:"electric-gt",lane:0,offset:.67,speed:9.25,paint:"#1c585b",length:4.67},
  {type:"yellow-taxi",lane:1,offset:.08,speed:8.85,paint:"#e7a115",length:5.05},
  {type:"hatchback",lane:1,offset:.36,speed:9.55,paint:"#7da5b2",length:4.1},
  {type:"family-sedan",lane:1,offset:.63,speed:8.92,paint:"#334762",length:4.9},
  {type:"electric-gt",lane:1,offset:.87,speed:9.1,paint:"#c46032",length:4.67},
  {type:"pickup-truck",lane:2,offset:.25,speed:8.95,paint:"#c6c6b1",length:5.3},
  {type:"yellow-taxi",lane:2,offset:.52,speed:9.35,paint:"#ffc021",length:5.05},
  {type:"suv",lane:2,offset:.76,speed:8.45,paint:"#464851",length:4.65},
] as const;
export type VehicleSpec=typeof vehicles[number];
export type VehicleType=VehicleSpec["type"]|"farm-tractor";
