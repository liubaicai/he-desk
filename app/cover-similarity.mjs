import {decodeLocalPhoto} from './local-photo-input.mjs';
// Deliberately does not infer ISBN, edition or ownership from artwork.
export const coverLimit=24;
export const safeSavedCover=url=>typeof url==='string'&&/^(?:\/assets\/samples\/books\/sample-book-[a-z0-9-]+-thumb\.webp|\/api\/media\/[0-9a-f-]{36}\/preview)$/.test(url);
const count=18*18;
function vector(rgba){
 const ys=new Float32Array(count);let sum=0,sumSquare=0;
 for(let j=0,i=0;j<count;j++,i+=4){const y=(rgba[i]+2*rgba[i+1]+rgba[i+2])/4;ys[j]=y;sum+=y;sumSquare+=y*y;}
 const mean=sum/count,sd=Math.sqrt(Math.max(0,sumSquare/count-mean*mean));
 if(sd<10)return null;
 const out=new Float32Array(count*3);
 for(let j=0,i=0;j<count;j++,i+=4){
  out[3*j]=Math.max(-2,Math.min(2,(ys[j]-mean)/Math.max(30,sd)));
  out[3*j+1]=(rgba[i]-rgba[i+1])/180;out[3*j+2]=(rgba[i+2]-rgba[i+1])/180;
 }
 return out;
}
function distance(a,b){
 if(!a||!b)return 5;
 let d=0;
 for(let j=0;j<a.length;j+=3)d+=.68*(a[j]-b[j])**2+.16*(a[j+1]-b[j+1])**2+.16*(a[j+2]-b[j+2])**2;
 return Math.sqrt(d/count);
}
function sample({image,width,height},angles,trims){
 const scale=Math.min(1,420/Math.max(width,height)),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
 const base=document.createElement('canvas'),tile=document.createElement('canvas');
 base.width=w;base.height=h;tile.width=18;tile.height=18;
 const bx=base.getContext('2d'),tx=tile.getContext('2d',{willReadFrequently:true}),all=[];
 tx.imageSmoothingQuality='high';
 if(Math.min(w,h)<25)return all;
 for(const angle of angles){
  bx.resetTransform();bx.fillStyle='#aaa49c';bx.fillRect(0,0,w,h);
  bx.translate(w/2,h/2);bx.rotate(angle*Math.PI/180);bx.drawImage(image,-w/2,-h/2,w,h);
  for(const trim of trims){
   tx.clearRect(0,0,18,18);
   tx.drawImage(base,w*trim,h*trim,w*(1-2*trim),h*(1-2*trim),0,0,18,18);
   const v=vector(tx.getImageData(0,0,18,18).data);if(v)all.push(v);
  }
 }
 return all;
}
export async function compareSavedCovers(file,books,signal){
 if(!file?.type?.startsWith('image/')||file.size>20*1024*1024)throw Error('请选择 20 MB 以内的图片。');
 const groups=new Map();
 for(const b of books)if(safeSavedCover(b.photo)){
  if(!groups.has(b.photo))groups.set(b.photo,[]);
  groups.get(b.photo).push({id:b.id,name:b.name,photo:b.photo});
 }
 const total=groups.size,pool=[...groups].slice(0,coverLimit);
 if(!pool.length)return {reason:'none',checked:0,total};
 const source=await decodeLocalPhoto(file,file.type);let query;
 try{query=sample(source,[-8,-4,0,4,8],[.04,.08,.12,.16]);}finally{source.release();}
 if(signal?.aborted)throw Error();
 if(!query.length)return {reason:'unclear',checked:0,total};
 const ranked=[];
 for(let i=0;i<pool.length;i+=4){
  if(signal?.aborted)throw Error();
  await Promise.all(pool.slice(i,i+4).map(async([path,records])=>{
   let bmp;
   try{
    const r=await fetch(path,{signal,credentials:'same-origin',redirect:'error'});
    if(!r.ok||!/^image\//.test(r.headers.get('content-type')||''))return;
    const image=await r.blob();if(image.size>2500000)return;
    bmp=await decodeLocalPhoto(image,image.type);const [v]=sample(bmp,[0],[.08]);
    if(v)ranked.push({records,score:Math.min(...query.map(x=>distance(x,v)))});
   }catch{}finally{bmp?.release();}
  }));
 }
 if(signal?.aborted)throw Error();
 ranked.sort((a,b)=>a.score-b.score);
 const [best,second]=ranked,checked=ranked.length;
 if(!checked)return {reason:'unreadable',checked,total};
 if(best.score>(second ? .30 : .18))return {reason:'unclear',checked,total};
 if(best.records.length!==1||second&&second.score-best.score<.10)return {reason:'ambiguous',checked,total};
 return {candidate:best.records[0],checked,total};
}
