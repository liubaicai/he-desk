import {isHEICHeader,isHEICContainer} from './photo-container.mjs';
export const localPhotoAccept='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
const localPhotoTypes=new Set(['image/jpeg','image/png','image/webp']);
export const rawHEICError='当前浏览器暂不支持 HEIC / HEIF，请改选 JPEG、PNG 或 WebP';
const max=20*1024*1024;
// The vendored OCR worker accepts transferred ImageBitmap and reads it with OffscreenCanvas.
export const localOCRAvailable=()=>typeof globalThis.Worker==='function'&&typeof globalThis.createImageBitmap==='function'&&
 typeof globalThis.ImageBitmap!=='undefined'&&typeof globalThis.OffscreenCanvas==='function'&&!!globalThis.WebAssembly;
export async function localPhotoTypeFromBytes(file){
 if(!file||file.size<12||file.size>max)return '';
 const b=new Uint8Array(await file.slice(0,256).arrayBuffer());
 if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return 'image/jpeg';
 if([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a].every((v,i)=>b[i]===v))return 'image/png';
 if(b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50)return 'image/webp';
 if(isHEICHeader(b,file.size)&&isHEICContainer(new Uint8Array(await file.arrayBuffer())))return 'image/heic';
 return '';
}
export async function validateLocalPhoto(file){
 const supportedError='请选择 20 MB 以内的 JPEG、PNG、WebP 或浏览器支持的 HEIC 图片';
 if(!file||file.size<12||file.size>max)throw Error(supportedError);
 const converterLabel=/^image\/(?:heic|heif)(?:-sequence)?$/i.test(file.type);
 if(file.type&&!localPhotoTypes.has(file.type)&&!converterLabel)throw Error(supportedError);
 const type=await localPhotoTypeFromBytes(file);
 // The album can supply JPEG/PNG/WebP bytes but keep the original HEIC label.
 if(converterLabel){
  if(type)return type;
  throw Error(rawHEICError);
 }
 if(file.type&&type!==file.type)throw Error('图片格式与文件内容不一致，请换张照片');
 if(!type)throw Error(supportedError);
 return type;
}

export async function decodeLocalPhoto(file,type){
 if(typeof createImageBitmap==='function')try{
  const image=await createImageBitmap(file);
  return {image,width:image.width,height:image.height,release:()=>image.close()};
 }catch{}
 const url=URL.createObjectURL(file.type===type?file:file.slice(0,file.size,type));
 const release=()=>URL.revokeObjectURL(url);
 try{
  const image=await new Promise((resolve,reject)=>{
   const img=new Image(),finish=(ok)=>{
    clearTimeout(timer);img.onload=img.onerror=null;
    if(ok&&img.naturalWidth&&img.naturalHeight)resolve(img);
    else{img.removeAttribute('src');reject(Error(type==='image/heic'?rawHEICError:'不能打开这张照片，请从相册换一张'));}
   };
   const timer=setTimeout(()=>finish(false),7000);
   img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=url;
  });
  return {image,width:image.naturalWidth,height:image.naturalHeight,release};
 }catch(error){release();throw error;}
}
