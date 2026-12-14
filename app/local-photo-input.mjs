export const localPhotoAccept='image/jpeg,image/png,image/webp';
const localPhotoTypes=new Set(localPhotoAccept.split(','));
const max=20*1024*1024;
export async function validateLocalPhoto(file){
 if(!file||file.size<12||file.size>max||!localPhotoTypes.has(file.type))throw Error('请选择 20 MB 以内的 JPEG、PNG 或 WebP 图片');
 const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const jpeg=b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;
 const png=[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a].every((v,i)=>b[i]===v);
 const webp=b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50;
 if(!(file.type==='image/jpeg'&&jpeg||file.type==='image/png'&&png||file.type==='image/webp'&&webp))throw Error('图片格式与文件内容不一致，请换张照片');
}
