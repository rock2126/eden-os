export type RenderQuality="auto"|"high"|"eco";

export function savedQuality():RenderQuality{
  try{
    const q=window.localStorage.getItem("eden_render_quality");
    if(q==="high"||q==="eco")return q;
  }catch{/* Storage can be unavailable in a private window. */}
  return "auto";
}

// Cap the full drawing buffer, including on rotated tablets and UHD monitors.
export function renderScale(mode:RenderQuality,width:number,height:number,density:number,touch:boolean){
  const high=mode==="high";
  const pixels=mode==="eco"?1_500_000:touch?(high?2_500_000:1_650_000):(high?6_000_000:3_800_000);
  const target=mode==="eco"?1:high?Math.min(3,Math.max(1.5,density)):Math.min(2,Math.max(1.2,density));
  return Math.min(target,Math.sqrt(pixels/Math.max(1,width*height)));
}
