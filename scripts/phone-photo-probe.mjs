import {localPhotoAccept,localPhotoTypeFromBytes,validateLocalPhoto,decodeLocalPhoto} from '/app/local-photo-input.mjs';

const fields=['entry','reported','detected','accepted','decoded','secure','result-state'];
const elements=Object.fromEntries(fields.map(id=>[id,document.getElementById(id)]));
const set=(id,value)=>{elements[id].textContent=value;};
set('secure',globalThis.isSecureContext?'是':'否；这不阻止本页本机读图');
set('result-state','尚未选择测试图。');
let generation=0;
const prepared=/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i;
for(const input of document.querySelectorAll('input[type=file][data-entry]')){
 input.accept=localPhotoAccept;input.disabled=false;
 input.addEventListener('change',async()=>{
  const file=input.files?.[0],entry=input.dataset.entry;input.value='';
  if(!file)return;
  const version=++generation,current=()=>version===generation;
  set('entry',entry);
  set('reported',!file.type?'未标注':prepared.test(file.type)?file.type:'其它标注');
  set('detected','读取中…');set('accepted','检查中…');set('decoded','尚未解码');
  set('result-state','正在本机检查。');
  const detected=await localPhotoTypeFromBytes(file).catch(()=>'');
  if(!current())return;
  set('detected',detected||'未识别为本应用支持的静态图片');
  let type;
  try{type=await validateLocalPhoto(file);}
  catch{
   if(!current())return;
   set('accepted','未通过');set('decoded','未尝试');set('result-state','检查完成，未上传文件。');return;
  }
  if(!current())return;
  set('accepted','通过');set('decoded','解码中…');
  let decoded;
  try{
   decoded=await decodeLocalPhoto(file,type);
   if(current())set('decoded','可解码');
  }catch{
   if(current())set('decoded','无法解码');
  }finally{
   decoded?.release();
   if(current())set('result-state','检查完成，未上传文件。');
  }
 });
}
