import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {createWardrobe,planOutfit} from '/assets/models/try-on/wardrobe-v1/wardrobe.mjs';
import {assetDir as dir,baseHash,baseRevision,getTemplate,hairStyles,isColor,textureRoot} from './model-spec.mjs';
import {preparePhoto} from './garment-texture.mjs';

const loader=new GLTFLoader();
let manifest,baseBytes;
// Content-Length describes the gzip payload. Fetch streams decoded bytes.
async function modelBytes(url,signal,progress,base,accelerate){
 const remote=await accelerate?.(url.split('?')[0],signal,progress,base);
 if(remote)return remote;
 const r=await fetch(url,{signal});
 if(!r.ok)throw Error('模型下载失败');
 const size=Number(r.headers.get('X-Model-Bytes'));
 if(!r.body||!Number.isSafeInteger(size)||size<=0||size>32*1024*1024)return r.arrayBuffer();
 const bytes=new Uint8Array(size),reader=r.body.getReader();
 let offset=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  bytes.set(value,offset);offset+=value.length;
  progress?.(base?Math.floor(100*offset/size):undefined);
 }
 if(offset!==size)throw Error('模型文件不完整');
 return bytes.buffer;
}
async function readBase(signal,progress,accelerate){
 if(!baseBytes){
  // Fetch integrity buffers the entire response on LAN HTTP. Verify the same
  // hash locally after streaming, before any GLB data reaches the parser.
  const url=dir+'base.glb?v='+baseHash;
  const [b,hashes]=await Promise.all([modelBytes(url,signal,progress,true,accelerate),
   globalThis.crypto?.subtle?null:import('/vendor/hashes/sha2.js')]);
  const sum=hashes?hashes.sha256(new Uint8Array(b)):await crypto.subtle.digest('SHA-256',b);
  if(Array.from(new Uint8Array(sum),x=>x.toString(16).padStart(2,'0')).join('')!==baseHash)throw Error('宝宝底模版本不一致');
  signal?.throwIfAborted();
  baseBytes=b;
 }
 return baseBytes;
}
// The portrait and its UVs ship together in the verified GLB.
function prepareFace(scene,renderer){
 const face=scene.getObjectByName('Body_Face');
 if(!face?.isSkinnedMesh||!face.material?.map)throw Error('底模缺少内嵌面部贴图');
 const map=face.material.map;
 map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 map.needsUpdate=true;
 return 'embedded';
}
export function createTodayAvatar(el,items,signal,progress,accelerate,hairScope){
 if(!items.length&&el.dataset.example==='true')items=['cardigan','floral-skirt','mary-jane'].map(template=>({template,base:baseRevision}));
 return createStage(el,items,{signal,progress,accelerate,hairScope,preview:true,reducedMotion:document.documentElement.dataset.motion==='reduce'});
}
function disposeScene(scene,resources=new Set()){
 scene?.traverse(o=>{
  if(o.geometry)resources.add(o.geometry);
  if(o.skeleton)resources.add(o.skeleton);
  for(const mat of [o.material].flat().filter(Boolean)){
   for(const v of Object.values(mat))if(v?.isTexture)resources.add(v);
   resources.add(mat);
  }
 });
 for(const resource of resources){
  resource.dispose();
  if(resource.isTexture)resource.image?.close?.();
 }
}
// Only the renderer sees this extra slot. It reuses the wardrobe rig checks
// and visibility rules without changing the outfit or the garment manifest.
function withHair(m){
 const templates={...m.templates};
 for(const id of Object.keys(hairStyles))if(id!=='short'){
  templates['hair-'+id]={slot:'hair',hideBase:['Head_Hair','Head_Bow']};
 }
 return {...m,slots:[...m.slots,'hair'],templates};
}
const unsavedHair=new Map();
function stageHair(el,manager,accelerate,scope,editable){
 const key='he-desk:hair:'+scope;
 const dock=document.createElement('div'),select=document.createElement('select');
 dock.className='avatar-hair';
 const label=document.createElement('label'),title=document.createElement('span');title.textContent='发型';
 select.setAttribute('aria-label','宝宝发型');
 for(const [id,name] of Object.entries(hairStyles))select.add(new Option(name,id));
 label.append(title,select);
 const note=document.createElement('span');note.setAttribute('role','status');
 const retry=document.createElement('button');retry.type='button';retry.textContent='暂用短发 · 重试';retry.hidden=true;
 if(editable)dock.append(label);
 dock.append(note,retry);el.append(dock);
 let outfit,isolated,request,failed;
 const loaded=new Set();
 function read(){
  let id=unsavedHair.get(key);
  try{id??=localStorage.getItem(key);}catch{}
  select.value=Object.hasOwn(hairStyles,id)?id:'short';
 }
 read();
 async function load(id){
  const controller=new AbortController();request={id,controller};
  const {signal}=controller;
  const timer=setTimeout(()=>controller.abort(),30000);
  let scene;
  try{
   const bytes=await modelBytes(dir+'hair-'+id+'.glb',signal,undefined,false,accelerate);
   signal.throwIfAborted();
   ({scene}=await loader.parseAsync(bytes,dir));
   signal.throwIfAborted();
   manager.add('hair-'+id,scene);
   scene=null;
   loaded.add(id);
  }catch{
   if(request?.controller===controller)failed=id;
  }finally{
   clearTimeout(timer);
   // Parsing can finish after a new selection, a hat or a route change.
   if(scene)disposeScene(scene);
   if(request?.controller===controller){request=null;update();}
  }
 }
 function update(){
  const id=isolated||outfit.headwear?'short':select.value;
  if(request&&request.id!==id){request.controller.abort();request=null;}
  if(failed!==id)failed=null;
  const custom=loaded.has(id);
  manager.setOutfit(custom?{...outfit,hair:'hair-'+id}:outfit);
  el.dataset.hair=isolated?'none':custom?id:'short';
  dock.hidden=isolated;
  retry.hidden=!failed;
  if(id!=='short'&&!custom&&!failed&&!request)load(id);
  note.textContent=request?'正在换发型…':outfit.headwear&&select.value!=='short'?'戴帽时用短发\n摘帽恢复所选发型':'';
 }
 select.onchange=()=>{
  if(!Object.hasOwn(hairStyles,select.value)){read();return;}
  try{localStorage.setItem(key,select.value);unsavedHair.delete(key);}catch{unsavedHair.set(key,select.value);}
  update();
 };
 retry.onclick=()=>{failed=null;update();};
 const sync=e=>{
  if(e.key!==null&&e.key!==key)return;
  unsavedHair.delete(key);read();
  if(!isolated)update();
 };
 window.addEventListener('storage',sync);
 return {
  show(next,solo){outfit=next;isolated=solo;update();},
  dispose(){
   window.removeEventListener('storage',sync);
   request?.controller.abort();request=null;dock.remove();delete el.dataset.hair;
  }
 };
}
function plan(m,options,preview){
 if(!preview&&!options?.length)throw Error('当前没有可用的模板');
 const outfit={},byTemplate=new Map();
 for(const x of options){
  const t=getTemplate(x?.template),slot=t?.slot;
  if(!slot||x.base!==baseRevision||m.templates[x.template]?.slot!==slot||(x.version||x.texture===true)&&!isColor(x.color))throw Error('有衣物版本与当前底模不兼容');
  if(x.texture===true)textureRoot(x.garment,x.version);
  if(outfit[slot])throw Error('同一槽位只能试穿一件');
  outfit[slot]=x.template;byTemplate.set(x.template,x);
 }
 const visible=planOutfit(m,outfit).visible;
 if(!visible.length&&!preview)throw Error('当前没有可显示的衣物模板');
 return {visible,outfit,byTemplate};
}
export async function createStage(el,options,{signal,progress,accelerate,hairScope='local',reducedMotion=false,fixed=false,preview=false}={}){
 // Fetch the verified base alongside the manifest. Do not occupy a WebGL
 // context while a slow connection is still downloading the public files.
 const loading=new Map();
 async function load(id,m,request,onBytes){
  if(loading.has(id))return loading.get(id);
   const bytes=await modelBytes(dir+m.templates[id].file,request,onBytes,false,accelerate);
  request?.throwIfAborted();
  const result=await loader.parseAsync(bytes,dir);
  request?.throwIfAborted();
  loading.set(id,result);
  return result;
 }
 const [base,m]=await Promise.all([
  readBase(signal,progress,accelerate).then(b=>{signal?.throwIfAborted();return loader.parseAsync(b,dir);}),
  (async()=>{
   if(!manifest){
    const data=await accelerate?.(dir+'manifest.json',signal);
    manifest=data?JSON.parse(new TextDecoder().decode(data)):await fetch(dir+'manifest.json',{signal}).then(r=>{if(!r.ok)throw Error('缺少模板清单');return r.json();});
   }
   const m=manifest;
   const initial=plan(m,options,preview);
   await Promise.all(initial.visible.map(id=>load(id,m,signal,progress)));
   return m;
  })()
 ]);
 signal?.throwIfAborted();
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 let disposed=false,frame,resize,controls,pending,scene,hair,isolated=false;
 const photos=new Map(),parts=new Map();
 function resetPhoto(id){
  for(const {mesh,material} of parts.get(id))mesh.material=material;
  photos.get(id)?.dispose();photos.delete(id);
 }
 function release(){
  disposed=true;pending?.abort();cancelAnimationFrame(frame);resize?.disconnect();controls?.dispose();
  for(const id of photos.keys())resetPhoto(id);
  const resources=new Set();
  for(const group of parts.values())for(const {display,worn} of group){
   resources.add(display);resources.add(worn);
  }
  hair?.dispose();disposeScene(scene,resources);
  renderer.dispose();renderer.domElement.remove();
  for(const key of ['mounted','azimuth','facing','faceSource','presentation'])delete el.dataset[key];
 }
 try{
  const defaults=new Map();
  let outfit;
  const faceSource=prepareFace(base.scene,renderer);
  scene=new T.Scene();
  const manager=createWardrobe(base.scene,withHair(m)),baseMeshes=[];
  base.scene.traverse(o=>{if(o.isSkinnedMesh||o.isMesh)baseMeshes.push(o);});
  // Soft surround light carries the fabric colour. A weaker camera-relative
  // key keeps the same relief on folds at every angle of the turntable.
  const key=new T.DirectionalLight(0xfffaf6,1.34);
  const rim=new T.DirectionalLight(0xffede2,.68);
  scene.add(base.scene,new T.HemisphereLight(0xfffcfa,0xf1e9e4,1.78),key,rim);
  // Preserve the proportions of the orthographic reference at every azimuth.
  const camera=new T.OrthographicCamera(-.64,.64,.64,-.64,.03,30);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
  controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=false;controls.enableZoom=false;controls.enableDamping=false;
  renderer.domElement.style.touchAction='pan-y';
  controls.target.set(0,.46,0);controls.minPolarAngle=Math.PI/2-.25;controls.maxPolarAngle=Math.PI/2+.10;
  const readAngle=()=>{
   key.position.set(-.32,.85,1).applyQuaternion(camera.quaternion);
   rim.position.set(.78,.66,-.82).applyQuaternion(camera.quaternion);
   const actual=T.MathUtils.radToDeg(controls.getAzimuthalAngle());
   el.dataset.azimuth=String(actual);
   const facing=[0,90,180].find(a=>Math.abs(Math.abs(actual)-a)<=2&&(a!==90||actual>=0));
   el.dataset.facing=facing??'free';
  };
  controls.addEventListener('change',readAngle);
  function angle(a){
   const r=T.MathUtils.degToRad(a),radius=2.14;camera.position.set(radius*Math.sin(r),controls.target.y,radius*Math.cos(r));controls.update();
   el.dataset.angle=String(a);readAngle();
  }
  angle(fixed?0:15);
  // On narrow screens the canvas reserves space for the angle controls.
  const size=()=>{
   const {clientWidth:w,clientHeight:h}=renderer.domElement.isConnected?renderer.domElement:el;
   if(!w||!h)return;
   renderer.setSize(w,h,false);
   camera.right=camera.top*w/h;camera.left=-camera.right;
   camera.updateProjectionMatrix();
  };
  resize=new ResizeObserver(size);resize.observe(renderer.domElement);size();
  const mixer=new T.AnimationMixer(base.scene);
  const idle=base.animations.find(a=>a.name==='Idle');
  const moving=idle&&!fixed&&!reducedMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const breathing=moving?mixer.clipAction(idle).play():null;
  const greeting=moving?base.animations.find(a=>a.name==='Wave'):null;
  const wave=greeting?mixer.clipAction(greeting).setLoop(T.LoopOnce,1):null;
  function greet(){
   if(!wave||isolated||wave.isRunning())return;
   wave.reset().setEffectiveWeight(0).play();
  }
  function advance(dt){
   if(wave?.isRunning()){
    // Keep the idle clock running under the gesture. Both clips drive the
    // whole skeleton, including the planted feet and the blinking eyelids.
    const t=wave.time+dt;
    const mix=T.MathUtils.smoothstep(Math.min(t,greeting.duration-t),0,.38);
    breathing.setEffectiveWeight(1-mix);wave.setEffectiveWeight(mix);
   }
   mixer.update(dt);
  }
  // Show clothes alone in their exported pose, without the avatar's wrist rotation.
  function setPresentation(){
   hair.show(outfit,isolated);
   if(isolated)for(const mesh of baseMeshes)mesh.visible=false;
   for(const group of parts.values())for(const {mesh,display,worn} of group){
    mesh.skeleton=isolated?display:worn;
   }
  }
  async function dress(items,request,onBytes){
   if(disposed)return;
   pending?.abort();pending=new AbortController();
   const controller=pending,{signal}=controller;
   request?.throwIfAborted();
   request?.addEventListener('abort',()=>controller.abort(),{once:true});
   const {visible,outfit:next,byTemplate}=plan(m,items,preview);
   const garments=await Promise.all(visible.map(id=>load(id,m,signal,onBytes)));
   if(signal.aborted)return;
   visible.forEach((id,i)=>{
    if(!parts.has(id)){
     const meshes=[];
     garments[i].scene.traverse(mesh=>{if(mesh.isSkinnedMesh)meshes.push({mesh,display:mesh.skeleton});});
     manager.add(id,garments[i].scene);
     parts.set(id,meshes.map(({mesh,display})=>({mesh,display,worn:mesh.skeleton,geometry:mesh.geometry,material:mesh.material})));
     defaults.set(id,meshes.flatMap(({mesh})=>[mesh.material].flat()).filter(mat=>mat.color).map(mat=>[mat,mat.color.clone()]));
     if(isolated)setPresentation();
    }
   });
   const prepared=new Map();
   const results=await Promise.allSettled(visible.map(async id=>{
    const model=byTemplate.get(id),spec=m.templates[id];
    if(!defaults.get(id).some(([mat])=>mat.name===spec.fabric))throw Error('衣物布料不可用');
    if(model.texture===true)prepared.set(id,await preparePhoto(model,parts.get(id),spec,signal));
   }));
   const failed=results.find(r=>r.status==='rejected');
   if(signal.aborted||failed){
    for(const photo of prepared.values())photo.dispose();
    if(!signal.aborted)throw failed.reason;
    return;
   }
   for(const id of photos.keys())resetPhoto(id);
   visible.forEach(id=>{
    const x=byTemplate.get(id),photo=prepared.get(id);
    if(photo){
     photos.set(id,photo);
     parts.get(id).forEach(({mesh},i)=>mesh.material=photo.materials[i]);
    }else if(x.color)manager.setFabric(id,{color:x.color});
    else for(const [mat,color] of defaults.get(id))mat.color.copy(color);
   });
   outfit=next;
   hair??=stageHair(el,manager,accelerate,hairScope,!fixed);
   setPresentation();
   const mounted=visible.map(id=>{
    const x=byTemplate.get(id),meshes=parts.get(id).filter(({mesh})=>mesh.visible);
    const color=meshes.flatMap(({mesh})=>[mesh.material].flat()).find(mat=>mat.name===m.templates[id].fabric)?.color;
    if(!meshes.length||x.color&&'#'+color?.getHexString()!==x.color.toLowerCase())throw Error('未装载预期的布料或网格');
    return {template:id,version:x.version||null,base:baseRevision,color:color?'#'+color.getHexString():null,meshes:meshes.length,...(photos.has(id)?{texture:true}:{})};
   });
   renderer.render(scene,camera);
   el.dataset.mounted=JSON.stringify(mounted);el.dataset.faceSource=faceSource;
   if(!preview)el.querySelector('#stage-label').textContent=photos.size?'可旋转 3D · 照片贴图':'可旋转 3D · 模板示意';
  }
  await dress(options,signal);
  signal?.throwIfAborted();
  if(!preview){
   el.querySelector('.fallback-stage').hidden=true;
  }
  el.classList.add('live');el.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','拖动旋转试穿形象');
  if(wave){
   const canvas=renderer.domElement;
   canvas.setAttribute('aria-label','点按挥手，拖动旋转试穿形象');
   canvas.setAttribute('role','button');canvas.tabIndex=0;
   let tap=null;
   canvas.addEventListener('pointerdown',e=>{
    tap=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
   });
   canvas.addEventListener('pointermove',e=>{
    if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6)tap=null;
   });
   canvas.addEventListener('pointercancel',()=>{tap=null;});
   canvas.addEventListener('pointerup',e=>{
    if(tap?.id===e.pointerId&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=6)greet();
    tap=null;
   });
   canvas.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)greet();}
   });
  }
  function isolate(on){
   isolated=on;
   setPresentation();
   el.dataset.presentation=on?'garment':'avatar';
   renderer.render(scene,camera);
  }
  let last=performance.now();
  const tick=now=>{if(disposed)return;advance(Math.min(.067,(now-last)/1000));last=now;controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(tick);};
  frame=requestAnimationFrame(tick);
  return {angle,isolate,change:dress,dispose(){if(!disposed){mixer.stopAllAction();release();}}};
 }catch(e){release();throw e;}
}
