// Chrome may delay the final WebP decode until texSubImage2D, blocking
// the frame that uses a new outfit. Resolve opaque images to pixels here.
// No colour conversion, resampling or vertical flip is needed.
self.onmessage=async({data}:{data:{id:number;blob:Blob}})=>{
  const {id,blob}=data;
  let image:ImageBitmap|undefined;
  try{
    image=await createImageBitmap(blob,{colorSpaceConversion:"none",premultiplyAlpha:"none"});
    const {width,height}=image;
    const c=new OffscreenCanvas(width,height);
    const ctx=c.getContext("2d",{alpha:false,willReadFrequently:true});
    if(!ctx)throw Error("Missing 2D canvas");
    ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,width,height).data.buffer;
    self.postMessage({id,width,height,pixels},{transfer:[pixels]});
  }catch{
    self.postMessage({id});
  }finally{
    image?.close();
  }
};

export {};
