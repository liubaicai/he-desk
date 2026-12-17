import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {createWardrobe,planOutfit} from '/assets/models/try-on/wardrobe-v1/wardrobe.mjs';
import {assetDir as dir,baseHash,baseRevision,getTemplate,isColor} from './model-spec.mjs';

const loader=new GLTFLoader();
let manifest,baseBytes;
function readBase(file){
 if(!baseBytes)baseBytes=(async()=>{
  // On LAN HTTP, use Fetch integrity when Web Crypto is unavailable.
  const nativeDigest=globalThis.crypto?.subtle?.digest;
  const init={};
  if(!nativeDigest){
   if(!('integrity' in Request.prototype))throw Error('浏览器不支持底模完整性校验');
   init.integrity='sha256-'+btoa(String.fromCharCode(...baseHash.match(/../g).map(x=>parseInt(x,16))));
  }
  const r=await fetch(dir+file+'?v='+baseHash,init);
  if(!r.ok)throw Error('固定的宝宝底模下载失败');
  const b=await r.arrayBuffer();
  if(nativeDigest){
   const sum=await crypto.subtle.digest('SHA-256',b);
   if(Array.from(new Uint8Array(sum),x=>x.toString(16).padStart(2,'0')).join('')!==baseHash)throw Error('宝宝底模版本不一致');
  }
  return b;
 })().catch(e=>{baseBytes=null;throw e;});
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
export function createTodayAvatar(el,items){
 if(!items.length&&el.dataset.example==='true')items=['cardigan','floral-skirt','mary-jane'].map(template=>({template,base:baseRevision}));
 return createStage(el,items,{preview:true,reducedMotion:document.documentElement.dataset.motion==='reduce'});
}
function plan(m,options,preview){
 if(!preview&&!options?.length)throw Error('当前没有可用的模板');
 const outfit={},byTemplate=new Map();
 for(const x of options){
  const t=getTemplate(x?.template),slot=t?.slot;
  if(!slot||x.base!==baseRevision||m.templates[x.template]?.slot!==slot||x.version&&!isColor(x.color))throw Error('有衣物版本与当前底模不兼容');
  if(outfit[slot])throw Error('同一槽位只能试穿一件');
  outfit[slot]=x.template;byTemplate.set(x.template,x);
 }
 const visible=planOutfit(m,outfit).visible;
 if(!visible.length&&!preview)throw Error('当前没有可显示的衣物模板');
 return {visible,outfit,byTemplate};
}
export async function createStage(el,options,{reducedMotion=false,fixed=false,preview=false}={}){
 const m=manifest??=await fetch(dir+'manifest.json').then(r=>{if(!r.ok)throw Error('缺少模板清单');return r.json();});
 const initial=plan(m,options,preview);
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 let disposed=false,frame,resize,controls;
 try{
  const loading=new Map(),defaults=new Map();
  let outfit,revision=0;
  function load(id){
   if(!loading.has(id))loading.set(id,loader.loadAsync(dir+m.templates[id].file).catch(error=>{loading.delete(id);throw error;}));
   return loading.get(id);
  }
  const [base]=await Promise.all([readBase(m.base).then(b=>loader.parseAsync(b,dir)),...initial.visible.map(load)]);
  const faceSource=prepareFace(base.scene,renderer);
  const scene=new T.Scene(),manager=createWardrobe(base.scene,m),baseMeshes=[],meshSets=new Map();
  base.scene.traverse(o=>{if(o.isSkinnedMesh||o.isMesh)baseMeshes.push(o);});
  // The portrait and knit textures carry some baked lighting.
  scene.add(base.scene,new T.HemisphereLight(0xfffaf4,0xe6d5cc,1.48));
  const key=new T.DirectionalLight(0xfff6ef,1.08);key.position.set(-2,3,4);scene.add(key);
  const fill=new T.DirectionalLight(0xe6f1ff,.46);fill.position.set(3,1,2);scene.add(fill);
  const back=new T.DirectionalLight(0xfff6ec,.84);back.position.set(1,2,-3);scene.add(back);
  // Preserve the proportions of the orthographic reference at every azimuth.
  const camera=new T.OrthographicCamera(-.64,.64,.64,-.64,.03,30);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
  controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=false;controls.enableZoom=false;controls.enableDamping=false;
  renderer.domElement.style.touchAction='pan-y';
  controls.target.set(0,.46,0);controls.minPolarAngle=Math.PI/2-.25;controls.maxPolarAngle=Math.PI/2+.10;
  const readAngle=()=>{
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
  const idle=base.animations.find(a=>a.name==='Idle');if(idle&&!fixed&&!reducedMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)mixer.clipAction(idle).play();
  async function dress({visible,outfit:next,byTemplate}){
   const request=++revision;
   const garments=await Promise.all(visible.map(load));
   if(disposed||request!==revision)return;
   visible.forEach((id,i)=>{
    if(!meshSets.has(id)){
     const meshes=[];
     garments[i].scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
     manager.add(id,garments[i].scene);
     meshSets.set(id,meshes);
     defaults.set(id,meshes.flatMap(o=>[o.material].flat()).filter(mat=>mat.color).map(mat=>[mat,mat.color.clone()]));
    }
    const x=byTemplate.get(id);
    if(x.color)manager.setFabric(id,{color:x.color});
    else for(const [mat,color] of defaults.get(id))mat.color.copy(color);
   });
   manager.setOutfit(next);outfit=next;
   const mounted=visible.map(id=>{
    const x=byTemplate.get(id),meshes=meshSets.get(id).filter(o=>o.visible),color=meshes.flatMap(o=>[o.material].flat()).find(mat=>mat.name===m.templates[id].fabric)?.color;
    if(!meshes.length||x.color&&'#'+color?.getHexString()!==x.color)throw Error('未装载预期的布料或网格');
    return {template:id,version:x.version||null,base:baseRevision,color:color?'#'+color.getHexString():null,meshes:meshes.length};
   });
   renderer.render(scene,camera);
   el.dataset.mounted=JSON.stringify(mounted);el.dataset.faceSource=faceSource;
  }
  await dress(initial);
  if(!preview){
   el.querySelector('.fallback-stage').hidden=true;
   el.querySelector('#stage-label').textContent='可旋转 3D · 模板示意';
  }
  el.classList.add('live');el.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','拖动旋转试穿形象');
  function isolate(on){
   manager.setOutfit(outfit);
   if(on)for(const o of baseMeshes)o.visible=false;
   el.dataset.presentation=on?'garment':'avatar';
   renderer.render(scene,camera);
  }
  let last=performance.now();
  const tick=now=>{if(disposed)return;mixer.update(Math.min(.067,(now-last)/1000));last=now;controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(tick);};
  frame=requestAnimationFrame(tick);
  return {angle,isolate,change:items=>dress(plan(m,items,preview)),dispose(){
   disposed=true;cancelAnimationFrame(frame);resize.disconnect();controls.dispose();mixer.stopAllAction();
   scene.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat().filter(Boolean)){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});
   renderer.dispose();renderer.domElement.remove();delete el.dataset.mounted;delete el.dataset.azimuth;delete el.dataset.facing;delete el.dataset.faceSource;
  }};
 }catch(e){resize?.disconnect();controls?.dispose();renderer.dispose();throw e;}
}
