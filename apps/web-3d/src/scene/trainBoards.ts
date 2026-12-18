import {CanvasTexture,SRGBColorSpace} from "three";
import {carriage,doorX,english,stops} from "./metro";
import {MeshBuilder,type XYZ} from "./geometry";
import {nose} from "./rollingStock";

// Each direction is a single mesh. The outer cab shows the terminus, while
// the interior panels show the same line and all four numbered stops.
export function trainBoards(){
  const canvas=document.createElement("canvas");
  canvas.width=1024;canvas.height=512;
  const c=canvas.getContext("2d")!;
  const green="#71ffe4",yellow="#ffc36a",white="#fffbe8",black="#081423";
  const fronts=[0,1].map(i=>{
    const station=i===0?3:0;
    const y=i*160;
    c.fillStyle=black;c.fillRect(0,y,1024,160);
    c.fillStyle=green;c.font="900 105px system-ui";c.textAlign="center";
    c.fillText("W",92,y+118);
    c.fillStyle=yellow;c.font="800 111px system-ui";
    c.fillText(stops[station],346,y+119);
    c.textAlign="left";c.font="bold 66px system-ui";
    c.fillText(english[station].toUpperCase(),535,y+103,463);
    // Leave dark spaces between emitters, with enough coverage to retain
    // thin strokes once the display is reduced to a few pixels.
    c.fillStyle="rgba(0,4,7,.48)";
    for(let x=1;x<1024;x+=7)c.fillRect(x,y,1.5,160);
    for(let r=0;r<160;r+=7)c.fillRect(0,y+r,1024,1.5);
    const board=new MeshBuilder();
    for(const end of [-1,1]){
      const p=(h:number,v:number):XYZ=>[(nose-.09)*end,2.008+.127*v,-end*h*.882];
      board.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),white,1,1-y/512,0,1-(y+160)/512);
    }
    return board.build();
  });
  c.fillStyle="#faf1da";c.fillRect(0,320,1024,192);
  c.fillStyle="#175864";c.fillRect(0,320,164,192);
  c.textAlign="center";c.fillStyle=white;c.font="900 63px system-ui";
  c.fillText("W",82,406);
  c.font="bold 34px system-ui";c.fillText("西湾线",82,465);
  c.fillStyle="#175864";c.fillRect(247,381,660,12);
  for(const [i,name] of stops.entries()){
    const x=247+i*218;
    c.fillStyle="#175864";c.beginPath();c.arc(x,387,30,0,2*Math.PI);c.fill();
    c.fillStyle=white;c.font="bold 31px system-ui";c.fillText("0"+(i+1),x,398);
    c.fillStyle=black;c.font="bold 39px system-ui";c.fillText(name,x,459);
    c.font="bold 25px system-ui";c.fillText(english[i],x,494);
  }
  const route=new MeshBuilder();
  for(const j of [-1,0,1])for(const side of [-1,1])for(const end of [-1,1]){
    const x=j*carriage+end*doorX;
    const p=(h:number,v:number):XYZ=>[x-h*side*.763,2.027+v*.116,1.17*side];
    route.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),white,1,.371,0,.005);
  }
  const tex=new CanvasTexture(canvas);
  tex.colorSpace=SRGBColorSpace;
  tex.anisotropy=4;
  return {fronts,route:route.build(),tex};
}
