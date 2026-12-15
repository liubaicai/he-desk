export const localPhotoAccept='image/jpeg,image/png,image/webp';
const localPhotoTypes=new Set(localPhotoAccept.split(','));
const max=20*1024*1024;
export async function localPhotoTypeFromBytes(file){
 if(!file||file.size<12||file.size>max)return '';
 const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
 if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return 'image/jpeg';
 if([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a].every((v,i)=>b[i]===v))return 'image/png';
 if(b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50)return 'image/webp';
 return '';
}
export async function validateLocalPhoto(file){
 const supportedError='请选择 20 MB 以内的 JPEG、PNG 或 WebP 图片';
 if(!file||file.size<12||file.size>max||file.type&&!localPhotoTypes.has(file.type))throw Error(supportedError);
 const type=await localPhotoTypeFromBytes(file);
 if(file.type&&type!==file.type)throw Error('图片格式与文件内容不一致，请换张照片');
 if(!type)throw Error(supportedError);
 return type;
}
