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
// The head is already painted with lighting in the source art. Keep its
// fabric/scene lighting separate and sample the strongly stretched face UVs
// with anisotropic filtering, rather than blurring the eyes in one direction.
async function applyConceptFace(scene,renderer){
 const face=scene.getObjectByName('Body_Face');
 if(!face?.isSkinnedMesh||!face.material?.map)return 'embedded';
 const original=face.material;
 let picture;
 try{
  picture=await new T.TextureLoader().loadAsync(dir+'face-concept-m02.jpg?v=1');
  picture.flipY=false;picture.colorSpace=T.SRGBColorSpace;
  // Match the crop in scripts/bake_mobile_face_texture.py (atlas 2292×2244).
  picture.repeat.set(2292/378,2244/744);picture.offset.set(-2/378,-2/744);
 }catch{picture=null;}
 const map=picture||original.map;
 map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 map.needsUpdate=true;
 face.material=new T.MeshBasicMaterial({map,side:T.FrontSide});
 return picture?'concept-m02':'embedded-sharp';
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
  const faceSource=await applyConceptFace(base.scene,renderer);
  const scene=new T.Scene(),manager=createWardrobe(base.scene,m),baseMeshes=[],meshSets=new Map();
  base.scene.traverse(o=>{if(o.isSkinnedMesh||o.isMesh)baseMeshes.push(o);});
  visible.forEach((id,i)=>{
   const meshes=[];garments[i].scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
   meshSets.set(id,meshes);
   manager.add(id,garments[i].scene);
   const v=byTemplate.get(id);if(v.color)manager.setFabric(id,{color:v.color});
  });
  manager.setOutfit(outfit);
  scene.add(base.scene,new T.HemisphereLight(0xfff7eb,0xc5a990,2.15));
  const key=new T.DirectionalLight(0xfff1e6,2.2);key.position.set(2,3,4);scene.add(key);
  const fill=new T.DirectionalLight(0xddefff,.8);fill.position.set(-2,1,2);scene.add(fill);
  const camera=new T.PerspectiveCamera(34,1,.03,30);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
  controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=false;controls.enableZoom=false;controls.enableDamping=false;
  renderer.domElement.style.touchAction='pan-y';
  controls.target.set(0,fixed?.52:.48,0);controls.minPolarAngle=Math.PI/2-.25;controls.maxPolarAngle=Math.PI/2+.10;
  const readAngle=()=>{
   const actual=T.MathUtils.radToDeg(controls.getAzimuthalAngle());
   el.dataset.azimuth=String(actual);
   const facing=[0,90,180].find(a=>Math.abs(Math.abs(actual)-a)<=2&&(a!==90||actual>=0));
   el.dataset.facing=facing??'free';
  };
  controls.addEventListener('change',readAngle);
  function angle(a){
   const r=T.MathUtils.degToRad(a);const radius=fixed?1.98:2.08;camera.position.set(radius*Math.sin(r),fixed?.56:.52,radius*Math.cos(r));controls.update();
   el.dataset.angle=String(a);readAngle();
  }
  angle(fixed?0:15);
  const size=()=>{const {clientWidth:w,clientHeight:h}=el;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
  resize=new ResizeObserver(size);resize.observe(el);size();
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
