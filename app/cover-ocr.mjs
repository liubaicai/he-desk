import {decodeLocalPhoto,validateLocalPhoto,localOCRAvailable} from './local-photo-input.mjs';

const base='/vendor/cover-ocr/v1/';
const identify={det:'PP-OCRv6_tiny_det',rec:'PP-OCRv6_tiny_rec'};
const limit=1440;
const unavailable='本机没有读出清楚的封面文字。可以手动输入书名或扫 ISBN。';

function workerSession(signal){
 if(signal.aborted)throw new DOMException('已取消','AbortError');
 const worker=new Worker(base+'worker.js',{type:'module'});
 const pending=new Map();let seq=0,closed=false;
 const end=error=>{
  if(closed)return;
  closed=true;
  worker.terminate();
  signal.removeEventListener('abort',cancel);
  for(const p of pending.values())p.reject(error);
  pending.clear();
 };
 const cancel=()=>end(new DOMException('已取消','AbortError'));
 signal.addEventListener('abort',cancel,{once:true});
 worker.addEventListener('error',()=>end(Error(unavailable)));
 worker.addEventListener('messageerror',()=>end(Error(unavailable)));
 worker.addEventListener('message',e=>{
  const {kind,requestId,status,payload}=e.data||{},job=pending.get(requestId);
  if(kind!=='worker-transport-response'||!job)return;
  pending.delete(requestId);
  if(status==='success')job.resolve(payload);else job.reject(Error(unavailable));
 });
 const call=(type,payload,transfer=[])=>new Promise((resolve,reject)=>{
  if(closed)return reject(new DOMException('已取消','AbortError'));
  const requestId=++seq;pending.set(requestId,{resolve,reject});
  try{worker.postMessage({kind:'worker-transport-request',type,requestId,payload},transfer);}
  catch(e){pending.delete(requestId);reject(e);}
 });
 return {call,close:cancel};
}

// Worker-only protocol of the pinned PaddleOCR.js 0.4.2 bundle.
// The Emscripten runtime stays in its own worker; the app document never imports it.
const defaults={text_det_limit_side_len:64,text_det_limit_type:'min',text_det_max_side_limit:4000,
 text_det_thresh:.3,text_det_box_thresh:.6,text_det_unclip_ratio:1.5,text_rec_score_thresh:0};

async function readLocalPhotoWords(file,signal,{labels=false}={}){
 if(!localOCRAvailable())
  throw Error('这个浏览器暂不支持本机封面读字，可手动输入或扫 ISBN。');
 const kind=await validateLocalPhoto(file);
 if(signal.aborted)throw new DOMException('已取消','AbortError');
 const decoded=await decodeLocalPhoto(file,kind);
 let bitmap,session;
 try{
  if(signal.aborted)throw new DOMException('已取消','AbortError');
  const scale=Math.min(1,limit/Math.max(decoded.width,decoded.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(decoded.width*scale));canvas.height=Math.max(1,Math.round(decoded.height*scale));
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error(unavailable);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(decoded.image,0,0,canvas.width,canvas.height);
  bitmap=await createImageBitmap(canvas);
  canvas.width=canvas.height=0;
 }finally{decoded.release();}
 try{
  session=workerSession(signal);
  const at=path=>new URL(base+path,location.origin).href;
  await session.call('init',{options:{
   pipelineConfig:{pipelineName:'OCR',raw:{},warnings:[],unsupportedFeatures:[],
    modelSelection:{textDetectionModelName:identify.det,textRecognitionModelName:identify.rec},
    assets:{det:{url:at('models/'+identify.det+'.tar')},rec:{url:at('models/'+identify.rec+'.tar')}},
    runtimeDefaults:defaults,pipelineBatchSize:1,textDetectionBatchSize:1,textRecognitionBatchSize:6},
   ortOptions:{backend:'wasm',numThreads:1,disableWasmProxy:true,wasmPaths:at('ort/')}
  }});
  const items=await session.call('predict',{sources:[{kind:'imageBitmap',imageBitmap:bitmap}],params:{textRecScoreThresh:.7}},[bitmap]);
  const rows=Array.isArray(items?.[0]?.items)?items[0].items:[];
  return [...new Set(rows.filter(x=>x.score>=.7&&typeof x.text==='string').map(x=>x.text.normalize('NFKC').replace(/[\p{C}]+/gu,' ').trim().slice(0,80))
   .filter(s=>s.length>=2&&(/\p{L}/u.test(s)||labels&&/[0-9]/.test(s))))].slice(0,labels?18:6);
 }finally{session?.close();bitmap?.close();}
}

export const readLocalCoverWords=(file,signal)=>readLocalPhotoWords(file,signal);
const childHeights=new Set(['50','52','56','59','60','62','65','66','68','70','73','74','75','76','80','85','86','90','95','98','100','104','105','110','115','116','120','122','125','128','130','134','135','140','145','146','150','152','155','158','160','164','165','170','175','180']);
export function garmentSizeChoices(lines){
 const choices=new Map();
 for(const line of lines){
  const normal=String(line).normalize('NFKC').toUpperCase().trim();
  const prefix=/^(?:SIZE|尺[码碼]|[码碼][数數]|[号號]型)\s*[:：]?\s*/;
  const explicit=prefix.test(normal);
  const value=normal.replace(prefix,'').replace(/\s*([/\-])\s*/g,'$1').trim();
  if(!value||/[%°℃]/.test(value)||/洗|涤|成分|编号/.test(value))continue;
  const standard=/^(\d{2,3})(?:\/(\d{2,3})\s*([ABCY])?)?$/.exec(value);
  // A whole label line may include the height unit. Never extract a number
  // from a measurement such as 胸围 90 CM or from care instructions.
  const height=/^(\d{2,3})\s*(?:CM|厘米)$/.exec(value);
  const age=/^(?:0?\d|1[0-8])(?:-(?:[1-9]|1[0-8]|2[0-4]))?\s*(?:T|Y|M|个月|月|岁)$/.test(value);
  const letter=/^(?:[2-4]X[SL]|XX[SL]|X[SL]|[SML])$/.test(value);
  const numbered=/^(\d{2,3})\s*[码碼]$/.exec(value);
  const heightSize=height&&childHeights.has(height[1])?height[1]:'';
  const numberedSize=numbered&&childHeights.has(numbered[1])?numbered[1]:'';
  if(!(standard&&childHeights.has(standard[1])&&(standard[2]==null||Number(standard[2])>=35&&Number(standard[2])<=120)||heightSize||numberedSize||age||explicit&&letter))continue;
  const result=heightSize||numberedSize||value.replace(/(\d)\s+([ABCTYM]|月|岁)/g,'$1$2');
  const confidence=explicit||numberedSize||standard?.[2]?2:1;
  choices.set(result,Math.max(choices.get(result)||0,confidence));
 }
 return [...choices].sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]);
}
export async function readLocalGarmentSizes(file,signal){
 return garmentSizeChoices(await readLocalPhotoWords(file,signal,{labels:true}));
}
