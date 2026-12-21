import {houseX,roomZ,houseWidth,houseDepth,place,promenade} from "./tennis/clubWalk";
import { inMarina,inWestBay,onMarinaBridge,WEST_BAY } from "@eden/shared";
import { randomStream } from "./geometry";
import {court,onCourt} from "./tennis/rally";
import { smooth } from "./terrain";

export const avenues=[-535,-501,-466,-438,-387,-353,-318,-283,-249];
export const streetsWest=[-59,-22,18,50,82];
export const roadHalf=4.18;
export const walkTop=WEST_BAY.level;
export const roadTop=walkTop+.014;
export const metroZ=streetsWest[1];
export const railStations=[-518,-452,-335.5,-266];

export interface Block{
  x:number;z:number;w:number;d:number;
  row:number;col:number;
  use:"tennis"|"square"|"garden"|"market"|"financial"|"terrace"|"neighbourhood";
}

export interface Lot{
  x:number;z:number;w:number;d:number;
  height:number;style:number;id:number;
  kind:Block["use"];entrance:1|-1;
}

export const blocks:Block[]=[];
export const lots:Lot[]=[];
export const westObstacles:{minX:number;maxX:number;minZ:number;maxZ:number;height:number}[]=[];
function solid(x:number,z:number,w:number,d:number,height:number){
  westObstacles.push({minX:x-.5*w,maxX:x+.5*w,minZ:z-.5*d,maxZ:z+.5*d,height});
}

function use(col:number,row:number):Block["use"]{
  if(col===3&&row===0)return "tennis";
  if((col===2&&row===3)||(col===6&&row===1))return "square";
  if((col===5&&row===2)||(col===0&&row===1))return "garden";
  if((col===4||col===7)&&row===3)return "market";
  if(col>=4&&row<=1||col===5&&row===3||col===3)return "financial";
  if(row===0||col<2)return "neighbourhood";
  return "terrace";
}

const dice=randomStream(812487);
for(let row=0;row<streetsWest.length-1;row++){
  for(let col=0;col<avenues.length-1;col++){
    if(col===3&&row>0)continue;
    const x=(avenues[col]+avenues[col+1])*.5,z=(streetsWest[row]+streetsWest[row+1])*.5;
    const w=avenues[col+1]-avenues[col]-2*roadHalf,d=streetsWest[row+1]-streetsWest[row]-2*roadHalf;
    const kind=use(col,row);
    blocks.push({x,z,w,d,col,row,use:kind});
    if(kind==="garden"||kind==="square"){
      if(kind==="square"){
        // Narrow bands follow the circular outside lip to within a shoe.
        const radius=3.382,half=radius/12;
        for(let i=0;i<12;i++){
          const dz=i*half;
          const width=2*Math.sqrt(radius*radius-dz*dz);
          for(const sign of [-1,1])solid(x,z+sign*(dz+.5*half),width,half,.466);
        }
      }
      continue;
    }
    const tall=kind==="financial"||kind==="tennis",market=kind==="market";
    const nx=(w>25.96&&(!tall||col===3||dice()>.661))||market?2:1;
    const nz=tall||market||kind==="terrace"&&row===2?1:2;
    const sx=(w-5.71)/nx,sz=(d-5.74)/nz;
    for(let i=0;i<nx;i++){
      for(let j=0;j<nz;j++){
        const xx=x+(i-(nx-1)/2)*sx,zz=z+(j-(nz-1)/2)*sz;
        const width=sx-1.08-dice()*1.32,depth=sz-1.17-dice()*1.014;
        const height=tall?col===5&&row===1?129.72:34.24+64.62*dice():
          market?6.817+dice()*.56:kind==="terrace"?16.6+23.243*dice():9.21+16.454*dice();
        const style=Math.floor(dice()*12);
        const entrance=nz===1?(row===0?-1:1):j===0?-1:1;
        // Keep the random stream for the rest of the skyline stable.
        if(kind==="tennis")continue;
        lots.push({x:xx,z:zz,w:width,d:depth,height,style,id:lots.length,kind,entrance});
        solid(xx,zz,width,depth,height);
      }
    }
  }
}

export function alongCanal(z:number){
  return z>=WEST_BAY.canalStart&&z<=WEST_BAY.maxZ;
}

export function marinaGrade(x:number){
  const b=WEST_BAY;
  return 2.15*smooth(b.canalLeft-5.5,b.canalLeft+9.71,x)*smooth(b.canalRight+5.5,b.canalRight-9.71,x);
}

export const bridgeApron={depth:1,width:2.5};
export function bridgeLanding(x:number,z:number){
  const {canalLeft,canalRight,bridges}=WEST_BAY;
  const limit=5.5-bridgeApron.width;
  if(x<canalLeft-5.5||x>canalRight+5.5||x>canalLeft-limit&&x<canalRight+limit)return 0;
  const d=Math.min(Math.abs(z-bridges[0]),Math.abs(z-bridges[1]))-5.8;
  if(d<0||d>bridgeApron.depth)return 0;
  return marinaGrade(x)*(1-d/bridgeApron.depth);
}

export const crossingsWest=avenues.flatMap(x=>streetsWest.map(z=>({x,z})));

export interface StreetWest {
  east:boolean;c:number;from:number;to:number;
}
export const roadsWest:StreetWest[]=[
  ...streetsWest.flatMap(z=>z===82?[{east:true,c:z,from:-539.18,to:-433.82},{east:true,c:z,from:-391.18,to:-244.82}]:
    [{east:true,c:z,from:-539.18,to:z===18?-235:-244.82}]),
  ...avenues.map(x=>({east:false,c:x,from:-63.18,to:86.18})),
];

export function isWestStreet(x:number,z:number){
  for(const r of roadsWest){
    const a=r.east?x:z,b=r.east?z:x;
    if(Math.abs(b-r.c)<=roadHalf&&a>=r.from&&a<=r.to)return true;
  }
  return false;
}

export function bayHeight(x:number,z:number):number|undefined{
  if(onCourt(x,z))return court.y;
  if(!inWestBay(x,z)||inMarina(x,z)&&!onMarinaBridge(x,z))return undefined;
  const ramp=WEST_BAY.bridges.some(b=>Math.abs(z-b)<=5.8)?marinaGrade(x):bridgeLanding(x,z);
  return ramp+(isWestStreet(x,z)?roadTop:walkTop);
}

export const westLights: [number,number,number][]=[];
export const westTrees:[number,number,number][]=[];
for(const {x,z,w,d,col,row} of blocks){
  for(const k of [-1,1]){
    const cx=x+k*(w*.5-.667);
    const cz=z+k*(d*.5-.668);
    westLights.push([cx,cz,k]);
    solid(cx,cz,.191,.191,5.742);
    const tx=x-k*(w*.5-1.12);
    for(const p of [-.248,.248]){
      if(row===0&&col===3&&p>0)continue;
      const tz=z+p*d;
      westTrees.push([tx,tz,.811+.274*dice()]);
      solid(tx,tz,.438,.438,5.89);
    }
  }
}

export const wheel={x:-456,z:90.38,r:14.17,y:18.872,period:242,count:22};
export const boardingHeight=wheel.y-wheel.r-2.687;
solid(wheel.x,wheel.z,14.28,4.069,boardingHeight-walkTop);
for(const s of [-1,1])for(const u of [-1,1]){
  solid(wheel.x+s*8.4,wheel.z+u*1.886,2.23,1.386,2.81);
}

export const parks=blocks.filter(b=>b.use==="square"||b.use==="garden");
export const basins=parks.filter(b=>b.use==="square");
export const beds:{x:number;z:number;w:number;d:number;h:number}[]=[];
export const benches:{x:number;z:number;facing:number}[]=[];
function bed(x:number,z:number,w:number,d:number,h:number){
  beds.push({x,z,w,d,h});
  solid(x,z,w,d,h);
}
function seat(x:number,z:number,facing:number){
  benches.push({x,z,facing});
  solid(x,z,2.426,.732,.841);
}
for(const {x,z,w,d,use} of parks){
  const square=use==="square";
  for(const a of [-1,1])for(const b of [-1,1]){
    const dx=(w/2-4.43)*a,dz=(d/2-4.39)*b;
    const sx=square?2.774:Math.min(6.142,w/2-4.717),sz=square?2.129:Math.min(6,d/2-5.265);
    bed(x+dx,z+dz,sx,sz,square?.347:.184);
    seat(x+dx,z+dz-b*(sz*.5+.514),-b);
  }
  if(!square){
    bed(x,z,4.95,3.992,.346);
    for(const a of [-1,1])seat(x,z+2.504*a,a);
  }
}
for(const [west,east] of [[-538,-478],[-437,-434],[-389,-246]]){
  for(let x=west;x<east;x+=12.134){
    bed(x,89.411,2.537,1.72,.457);
    seat(x,90.82,1);
  }
}



// Keep the foundations on the road median outside junctions and
// crosswalks. The outside lifts open flush with the station platforms.
export const metroPiers=avenues.slice(1).flatMap((right,i)=>{
  const left=avenues[i];
  return [left+9.6,...(right-left>42?[(left+right)/2]:[]),right-9.6];
});
export const liftZ=5.967;
for(const x of metroPiers)solid(x,metroZ,2.1,1.09,6.31);
for(const x of railStations)for(const side of [-1,1]){
  solid(x,metroZ+side*liftZ,2.44,2.012,10.712);
}

// End fences, side entrances, seats and net. Court +Z points east.
for(const k of [-1,1]){
  solid(court.x+k*court.basketZ,court.z-court.basketX,.564,.407,.972);
  solid(court.x+k*court.baseline,court.z,.102,2*court.side,3.717);
  for(const side of [-1,1]){
    solid(court.x+side*(court.baseline+1)*.5,court.z+k*court.side,court.baseline-1,.092,3.717);
    solid(court.x+side*3.61,court.z+k*8.142,2.9,.74,1.154);
    solid(court.x+side*12.94,court.z+k*9.97,.34,.34,8.35);
  }
}
solid(court.x,court.z,.112,2*court.post+.091,court.end);

for(const id of [0,1] as const){
  const x=houseX(id),back=roomZ-houseDepth*.5,front=roomZ+houseDepth*.5;
  solid(x,back,houseWidth,.17,3.24);
  for(const k of [-1,1]){
    solid(x+k*houseWidth*.5,roomZ,.117,houseDepth,3.26);
    solid(x+k*2.118,front,2.801,.214,3.174);
  }
  const bed=place(id,"sleep"),desk=place(id,"work"),seat=place(id,"tea");
  solid(bed.x,bed.z,1.371,2.31,.509);
  solid(desk.x,desk.z+.737,1.71,.671,.791);
  solid(desk.x,desk.z,.54,.512,.896);
  solid(seat.x,seat.z,.54,.512,.913);
}
solid(promenade,roomZ+.184,1.286,1.286,.771);

// A spatial lookup keeps remote buildings out of the inner-city walk solver.
const cells=new Map<string,typeof westObstacles>();
const cell=(x:number,z:number)=>Math.floor(x/18)+"/"+Math.floor(z/18);
for(const item of westObstacles){
  for(let x=item.minX-1;x<item.maxX+19;x+=18){
    for(let z=item.minZ-1;z<item.maxZ+19;z+=18){
      const id=cell(x,z);
      const bin=cells.get(id)??[];
      bin.push(item);
      cells.set(id,bin);
    }
  }
}
export const westNear=(x:number,z:number)=>cells.get(cell(x,z))??[];
