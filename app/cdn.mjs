// File names, lengths and digests always come from the authenticated local origin.
// Never send a user-supplied image path, query string or household credentials.
import {assetDir,baseHash} from './model-spec.mjs';
const engine='/app/stage.mjs',room='/assets/backgrounds/bg-nursery-room-mobile.webp';
const imagePath=/^\/assets\/(backgrounds|decorations|furniture|illustrations|icons|ui)\/[\w-]+\.(webp|png|jpe?g|svg|avif)$/i;
const localHost=h=>h==='localhost'||h.endsWith('.local')||/^\d+\.\d+\.\d+\.\d+$/.test(h)&&/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)||/^\[(::1\]|f[cd]|fe[89ab])/.test(h);
let scope,current,ready;
async function api(name){
 const res=await fetch('/api/cdn/'+name,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'无法读取资源加速配置');
 return result;
}
function baseURL(text){
 const url=new URL(text);
 if((url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))||url.username||url.password||url.search||url.hash)throw Error('请填写无密钥和查询参数的 HTTPS 地址');
 return url.href.replace(/\/+$/,'')+'/';
}
async function digest(bytes){
 const sum=crypto.subtle?await crypto.subtle.digest('SHA-256',bytes):(await import('/vendor/hashes/sha2.js')).sha256(bytes);
 return Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
}
async function download(url,entry,{signal,progress,base,probe=false,scopeSignal}={}){
 const ctl=new AbortController(),abort=()=>ctl.abort();
 signal?.throwIfAborted();scopeSignal?.throwIfAborted();
 signal?.addEventListener('abort',abort,{once:true});scopeSignal?.addEventListener('abort',abort,{once:true});
 let timer;
 const arm=()=>{clearTimeout(timer);timer=setTimeout(abort,probe?3500:5500);};
 arm();
 try{
  const res=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:ctl.signal,cache:probe?'no-store':'default'});
  if(!res.ok||!res.body)throw Error('资源不可用');
  const bytes=new Uint8Array(entry.size),reader=res.body.getReader();
  let n=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   bytes.set(value,n);n+=value.length;
   if(!probe)arm();
   progress?.(base?Math.floor(100*n/bytes.length):undefined);
  }
  if(n!==entry.size||await digest(bytes)!==entry.hash)throw Error('资源版本校验失败');
  ctl.signal.throwIfAborted();return bytes.buffer;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);scopeSignal?.removeEventListener('abort',abort);abort();}
}
function sample(files,config){
 const path=config.models?assetDir+'trousers.glb':config.images?room:engine;
 if(!files[path])throw Error('请更新资源包');
 return path;
}
async function measure(files,config,signal){
 const path=sample(files,config),entry=files[path],remote=baseURL(config.baseURL)+entry.path;
 const time=async url=>{const start=performance.now();await download(url,entry,{probe:true,signal});return Math.round(performance.now()-start);};
 const [local,cdn]=await Promise.all([path===engine?null:time(path).catch(()=>null),time(remote).catch(()=>null)]);
 return {local,cdn};
}
function clearAssets(){
 if(!current)return;
 current.controller.abort();
 for(const url of current.urls)URL.revokeObjectURL(url);
 document.documentElement.style.removeProperty('--room-image');
 current=null;
}
async function configure(state,config){
 if(!config.enabled||config.strategy==='local'||config.lanFirst&&localHost(location.hostname))return;
 state.pendingImages=config.images;
 const prefix=baseURL(config.baseURL),files=await api('files');
 if(state!==current)return;
 if(config.strategy==='auto'){
  const {local,cdn}=await measure(files,config,state.controller.signal);
  if(state!==current||cdn===null||local!==null&&local<=cdn)return;
 }
 Object.assign(state,{config,files,prefix});
}
export function syncCDN(session){
 const account=session?.account;
 const key=session?.mode==='local'?'local':account?.home?JSON.stringify([account.id,account.home]):'';
 if(key===scope)return;
 clearAssets();scope=key;ready=null;
 if(!key)return;
 const state=current={controller:new AbortController(),assets:new Map(),urls:new Set()};
 ready=api('status').then(config=>state===current&&configure(state,config)).catch(()=>{}).finally(()=>{state.pendingImages=false;});
}
async function remote(state,kind,path,options){
 if(!state?.config?.[kind]||!Object.hasOwn(state.files,path))return null;
 const entry=state.files[path];
 if(path===assetDir+'base.glb'&&entry.hash!==baseHash)return null;
 const stop=state.controller.signal;
 if(stop.aborted)return null;
 try{
  const bytes=await download(state.prefix+entry.path,entry,{scopeSignal:stop,...options});
  return state===current?bytes:null;
 }catch{options?.signal?.throwIfAborted();return null;}
}
export async function cdnModel(path,signal,progress,base){
 if(!path.startsWith(assetDir))return null;
 return remote(current,'models',path,{signal,progress,base});
}
async function waitForConfig(ms){
 if(!ready||current?.config)return;
 let timer;
 try{await Promise.race([ready,new Promise(resolve=>{timer=setTimeout(resolve,ms);})]);}finally{clearTimeout(timer);}
}
export async function cdnStage(signal,progress){
 await waitForConfig(1800);
 signal.throwIfAborted();
 const state=current;
 if(!state?.config?.engine)return null;
 if(state.lib)return state.lib;
 const bytes=await remote(state,'engine',engine,{signal,progress});
 if(!bytes)return null;
 // Execute only the exact self-contained module built by this installation.
 const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}));
 try{const lib=await import(url);signal.throwIfAborted();return state.lib=lib;}
 catch{signal.throwIfAborted();return null;}
 finally{URL.revokeObjectURL(url);}
}
function imageURL(state,path){
 if(!state.assets.has(path))state.assets.set(path,remote(state,'images',path).then(bytes=>{
  if(!bytes||state!==current){state.assets.delete(path);return path;}
  const ext=path.split('.').pop().toLowerCase();
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/'+({svg:'svg+xml',jpg:'jpeg'}[ext]||ext)}));
  state.urls.add(url);return url;
 }));
 return state.assets.get(path);
}
export function mountPage(root,html){
 const state=current;
 if(!state?.config?.images&&!state?.pendingImages){root.innerHTML=html;return;}
 // A template keeps the browser from starting a second, local image fetch.
 const template=document.createElement('template');template.innerHTML=html;
 const selected=[];
 for(const img of template.content.querySelectorAll('img[src]')){
  const path=img.getAttribute('src');
  if(!imagePath.test(path))continue;
  img.removeAttribute('src');selected.push([img,path]);
 }
 const stage=template.content.querySelector('.room-stage,today-avatar,#tryon-stage');
 if(stage)document.documentElement.style.setProperty('--room-image','none');
 root.replaceChildren(template.content);
 void waitForConfig(900).then(()=>{
  for(const [img,path] of selected)if(img.isConnected)imageURL(state,path).then(url=>{if(img.isConnected&&!img.hasAttribute('src'))img.src=state===current?url:path;});
  if(stage?.isConnected)imageURL(state,room).then(url=>{if(state===current)document.documentElement.style.setProperty('--room-image',`url("${url}")`);});
 });
}
