// Conservative recognition of HEVC-coded HEIF still-image containers.
// This is container validation, not a server-side codec or arbitrary video acceptance.
const four=(b,i)=>String.fromCharCode(...b.subarray(i,i+4));
const u32=(b,i)=>b[i]*0x1000000+b[i+1]*0x10000+b[i+2]*0x100+b[i+3];
export function isHEICHeader(b,fileBytes=b.length){
 if(b.length<20||four(b,4)!=='ftyp')return false;
 const size=u32(b,0);
 if(size<20||size>256||size>b.length||size>fileBytes||(size-16)%4!==0)return false;
 const brands=new Set([four(b,8)]);
 for(let i=16;i+4<=size;i+=4)brands.add(four(b,i));
 return !brands.has('avif')&&!brands.has('avis')&&!brands.has('msf1')&&
  (brands.has('heic')||brands.has('heix'));
}
export function isHEICContainer(b){
 if(!isHEICHeader(b))return false;
 let cursor=0,meta=false,data=false,count=0;
 while(cursor<b.length){
  if(cursor+8>b.length||++count>4096)return false;
  let size=u32(b,cursor),header=8;
  const type=four(b,cursor+4);
  if(size===1){
   if(cursor+16>b.length||u32(b,cursor+8)!==0)return false;
   size=u32(b,cursor+12);header=16;
  }else if(size===0)size=b.length-cursor;
  if(size<header||cursor+size>b.length)return false;
  if(type==='meta'){
   if(meta||size<header+13||b[cursor+header]!==0)return false;
   const start=cursor+header+4,end=cursor+size;
   for(let i=start,n=0;i+8<=end&&n<256;n++){
    const childSize=u32(b,i);
    if(childSize<8||i+childSize>end)break;
    if(four(b,i+4)==='hdlr'&&childSize>=24&&four(b,i+16)==='pict')meta=true;
    if(four(b,i+4)==='idat'&&childSize>8)data=true;
    i+=childSize;
   }
   if(!meta)return false;
  }
  if(type==='mdat'&&size>header)data=true;
  cursor+=size;
 }
 return meta&&data;
}

export const photoExtensions=Object.freeze({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/heic':'heic'});
