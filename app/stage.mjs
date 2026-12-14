import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {createWardrobe,planOutfit} from '/assets/models/try-on/wardrobe-v1/wardrobe.mjs';
import {assetDir as dir,baseHash,baseRevision,getTemplate,isColor} from './model-spec.mjs';

const loader=new GLTFLoader();
let manifest,baseBytes;
function readBase(file){
 if(!baseBytes)baseBytes=(async()=>{
  const r=await fetch(dir+file+'?v='+baseHash);
  if(!r.ok)throw Error('固定的宝宝底模下载失败');
  const b=await r.arrayBuffer(),sum=await crypto.subtle.digest('SHA-256',b);
  if(Array.from(new Uint8Array(sum),x=>x.toString(16).padStart(2,'0')).join('')!==baseHash)throw Error('宝宝底模版本不一致');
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
export async function createStage(el,options,{reducedMotion=false,fixed=false}={}){
 if(!globalThis.isSecureContext||!globalThis.crypto?.subtle?.digest)throw Error('3D 校验需要安全连接');
 const m=manifest??=await fetch(dir+'manifest.json').then(r=>{if(!r.ok)throw Error('缺少模板清单');return r.json();});
 if(!options?.length)throw Error('当前没有可用的模板');
 const outfit={},byTemplate=new Map();
 for(const x of options){
  const t=getTemplate(x?.template),slot=t?.slot;
  if(!slot||x.base!==baseRevision||m.templates[x.template]?.slot!==slot||x.version&&!isColor(x.color))throw Error('有衣物版本与当前底模不兼容');
  if(outfit[slot])throw Error('同一槽位只能试穿一件');
  outfit[slot]=x.template;byTemplate.set(x.template,x);
 }
 const visible=planOutfit(m,outfit).visible;
 if(!visible.length)throw Error('当前没有可显示的衣物模板');
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 let disposed=false,frame,resize,controls;
 try{
  const [base,...garments]=await Promise.all([readBase(m.base).then(b=>loader.parseAsync(b,dir)),...visible.map(i=>loader.loadAsync(dir+m.templates[i].file))]);
  const faceSource=prepareFace(base.scene,renderer);
  const scene=new T.Scene(),manager=createWardrobe(base.scene,m),baseMeshes=[],meshSets=new Map();
  base.scene.traverse(o=>{if(o.isSkinnedMesh||o.isMesh)baseMeshes.push(o);});
  visible.forEach((id,i)=>{
   const meshes=[];garments[i].scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
   meshSets.set(id,meshes);
   manager.add(id,garments[i].scene);
   const v=byTemplate.get(id);if(v.color)manager.setFabric(id,{color:v.color});
  });
  manager.setOutfit(outfit);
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
  const mounted=visible.map(id=>{
   const x=byTemplate.get(id),meshes=meshSets.get(id).filter(o=>o.visible),color=meshes.flatMap(o=>[o.material].flat()).find(mat=>mat.name===m.templates[id].fabric)?.color;
   if(!meshes.length||x.color&&'#'+color?.getHexString()!==x.color)throw Error('未装载预期的布料或网格');
   return {template:id,version:x.version||null,base:baseRevision,color:color?'#'+color.getHexString():null,meshes:meshes.length};
  });
  renderer.render(scene,camera);
  el.dataset.mounted=JSON.stringify(mounted);el.dataset.faceSource=faceSource;
  el.querySelector('.fallback-stage').hidden=true;el.classList.add('live');el.prepend(renderer.domElement);
  el.querySelector('#stage-label').textContent='可旋转 3D · 模板示意';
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
  return {angle,isolate,dispose(){
   disposed=true;cancelAnimationFrame(frame);resize.disconnect();controls.dispose();mixer.stopAllAction();
   scene.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat().filter(Boolean)){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});
   renderer.dispose();renderer.domElement.remove();delete el.dataset.mounted;delete el.dataset.azimuth;delete el.dataset.facing;delete el.dataset.faceSource;
  }};
 }catch(e){resize?.disconnect();controls?.dispose();renderer.dispose();throw e;}
}
