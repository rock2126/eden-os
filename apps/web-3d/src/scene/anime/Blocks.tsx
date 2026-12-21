import {parcel} from "../parcels";
import {useMemo} from "react";
import {hotels} from "@eden/shared";
import {useEdenStore} from "../../store";
import {drawing,useDrawing} from "./drawing";
import {roofTop,shop,tree} from "./architecture";
import {Swatch as S} from "./forms";
import {useArt} from "./Illustration";

// The small exterior batches replace detailed furnishings in wide shots.
export function HotelFronts(){
  const art=useArt();
  const painted=useMemo(()=>drawing(art,g=>{
    for(const h of hotels)shop(g,h.x,-.034,h.z,h.w,3.712,h.d,h.id==="tide"?0:2);
  },"临海门面"),[art]);
  useDrawing(painted);
  return <primitive object={painted}/>;
}

export function TownLots(){
  const art=useArt();
  const plots=useEdenStore(s=>s.snapshot?.farmPlots);
  const lots=useEdenStore(s=>s.snapshot?.builtStructures);
  const lotsKey=lots?.map(b=>[b.style,b.posX,b.posZ,b.accentColor].join(",")).join("/");
  const cropsKey=plots?.map(p=>[p.posX,p.posZ,p.cropType,p.growthStage].join(",")).join("/");
  const painted=useMemo(()=>drawing(art,(g,p)=>{
    for(const lot of lots??[]){
      const {style}=lot;
      const {x,z,scaleX,scaleZ}=parcel(lot.posX,lot.posZ);
      const tall=style==="beach_villa"||style==="cyber_studio";
      shop(g,x,.02,z,4.51*scaleX,3.1,4.49*scaleZ,style==="artisan_cafe"?0:2);
      if(tall)g.block(x,3.161,z,4.29*scaleX,2.557,4.24*scaleZ,0xffffff,S.Deco,5,.18,S.Tile);
      roofTop(g,x,tall?5.735:3.331,z,4.53*scaleX,4.57*scaleZ,1.079);
    }
    for(const a of plots??[]){
      const {posX:x,posZ:z}=a;
      g.block(x,.032,z,3.1,.324,3.1,0xffe9ca,S.Deck,2,1,S.Soil);
      if(a.cropType!=="empty"){
        for(const k of [-1,0,1])tree(p,a.cropType==="golden_wheat"?S.Grain:S.Greens,
          x+k*.852,.33,z,.57+.229*a.growthStage);
      }
    }
  },"农田与民宅"),[art,cropsKey,lotsKey]);
  useDrawing(painted);
  return <primitive object={painted}/>;
}
