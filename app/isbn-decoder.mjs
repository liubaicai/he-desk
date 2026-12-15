// Keep image bytes on this device. The worker only reads same-origin installed code.
export const localISBNAvailable=()=>typeof Worker==='function'&&(typeof createImageBitmap==='function'||typeof Image==='function');
export function localISBNDetector(){
 return {detect(bitmap,{signal}={}){
  if(signal?.aborted)return Promise.reject(Error('已更换图片'));
  const srcW=bitmap.naturalWidth||bitmap.width,srcH=bitmap.naturalHeight||bitmap.height;
  const scale=Math.min(1,1440/Math.max(srcW,srcH));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(srcW*scale));
  canvas.height=Math.max(1,Math.round(srcH*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const {width,height,data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  return new Promise((resolve,reject)=>{
   const worker=new Worker('/app/isbn-worker.js');
   let timer;
   const finish=(error,result)=>{
    clearTimeout(timer);signal?.removeEventListener('abort',cancel);worker.terminate();
    if(error)reject(Error('本机条码读取失败'));else resolve(result);
   };
   const cancel=()=>finish(true);
   signal?.addEventListener('abort',cancel,{once:true});
   worker.onmessage=e=>finish(e.data?.error,e.data?.result||[]);
   worker.onerror=()=>finish(true);
   timer=setTimeout(()=>finish(true),6500);
   try{worker.postMessage({width,height,buffer:data.buffer},[data.buffer]);}catch{finish(true);}
  });
 }};
}
