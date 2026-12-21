import {noise,smooth} from "./terrain";
import {randomStream} from "./geometry";
import {Swatch as S,type Forms} from "./anime/forms";
import {tree} from "./anime/architecture";

const reefX=-11.922,reefZ=63.17;
const banks=[
  [-14.513,61.931,1.75,1.69],[-13.18,60.117,1.68,1.14],
  [-10.516,60.45,1.71,1.74],[-8.614,62.36,1.61,1.632],
  [-8.418,64.906,1.886,.916],[-12.071,66.925,1.363,1.372],
  [-14.85,65.115,1.94,1.217],[-12.915,63.082,1.24,.642],
  [-10.52,64.233,1.06,.872],[-11.787,61.549,.731,.837],
  [-16.158,62.843,1.723,.762],[-15.873,66.52,1.961,.941],
];
/** Swimming clearance and the render mesh share the same coral heads. */
export function reefFloor(x:number,z:number){
  if(Math.abs(x-reefX)>12||Math.abs(z-reefZ)>10)return -5.395;
  const a=noise(x*.71,z*.81),b=noise(x*1.918,z*1.962);
  let high=0;
  for(const [u,v,r,h] of banks){
    const d=((x-u)**2+(z-v)**2)/(r*r)+.21*(a-.5);
    high=Math.max(high,(1-smooth(.018,1.287,d))*h);
  }
  const shelf=.233*a+.136*b;
  return -5.46+shelf+high*(.722+.29*a+.186*b+.291*(noise(x*5,z*5)-.5));
}

export function reef(g:Forms,plants:Forms){
  const rand=randomStream(439);
  g.terrain(-41,36,18,91,56,56,reefFloor,()=>[S.SeaBed,0x65ccdb],3.96);
  for(let i=0;i<116;i++){
    const a=rand()*Math.PI*2,r=2+rand()*8;
    const x=reefX+Math.cos(a)*r,z=reefZ+Math.sin(a)*.83*r;
    const h=reefFloor(x,z),size=.12+.53*rand();
    g.post(x,h-.216,z,size,.353+size*.39,0x43868c,size*.71,7,S.Stone);
    const kind=[S.CoralFan,S.Sponge,S.Seaweed][i%3];
    tree(plants,kind,x,h+.081,z,.221+rand()*.846);
    for(const sign of [-1,1]){
      const dx=x+sign*.48,dz=z+rand()-.5;
      tree(plants,S.Seaweed,dx,reefFloor(dx,dz)-.143,dz,.51+.39*rand(),0xcffafa);
    }
  }
}
