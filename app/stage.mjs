import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {createWardrobe,planOutfit} from '/assets/models/try-on/wardrobe-v1/wardrobe.mjs';

const dir='/assets/models/try-on/wardrobe-v1/';
const loader=new GLTFLoader();
let manifest;
export async function createStage(el,models,{reducedMotion=false}={}){
 const m=manifest??=await fetch(dir+'manifest.json').then(r=>{if(!r.ok)throw Error('missing manifest');return r.json();});
 const outfit={};
 for(const id of models)if(m.templates[id])outfit[m.templates[id].slot]=id;
 const visible=planOutfit(m,outfit).visible;
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 let base, disposed=false, frame, resize, controls;
 try{
   const [loaded,...assets]=await Promise.all([loader.loadAsync(dir+m.base),...visible.map(i=>loader.loadAsync(dir+m.templates[i].file))]);base=loaded;
   const scene=new T.Scene();const manager=createWardrobe(base.scene,m);
   visible.forEach((id,i)=>manager.add(id,assets[i].scene));manager.setOutfit(outfit);
   scene.add(base.scene,new T.HemisphereLight(0xfff7eb,0xc5a990,2.15));
   const key=new T.DirectionalLight(0xfff1e6,2.2);key.position.set(2,3,4);scene.add(key);
   const fill=new T.DirectionalLight(0xddefff,.8);fill.position.set(-2,1,2);scene.add(fill);
   const camera=new T.PerspectiveCamera(34,1,.03,30);
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
   controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=false;controls.enableZoom=false;controls.enableDamping=true;
   controls.target.set(0,.52,0);controls.minPolarAngle=Math.PI/2-.25;controls.maxPolarAngle=Math.PI/2+.10;
   function angle(a){const r=T.MathUtils.degToRad(a);camera.position.set(1.98*Math.sin(r),.56,1.98*Math.cos(r));controls.update();}
   angle(15);
   const size=()=>{const {clientWidth:w,clientHeight:h}=el;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
   resize=new ResizeObserver(size);resize.observe(el);size();
   const mixer=new T.AnimationMixer(base.scene);
   const idle=base.animations.find(a=>a.name==='Idle');if(idle&&!reducedMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)mixer.clipAction(idle).play();
   let last=performance.now();
   el.querySelector('.fallback-stage').hidden=true;el.classList.add('live');el.prepend(renderer.domElement);
   el.querySelector('#stage-label').textContent='可旋转 3D · 模板示意';
   renderer.domElement.setAttribute('aria-label','拖动旋转试穿形象');
   const tick=now=>{if(disposed)return;mixer.update(Math.min(.067,(now-last)/1000));last=now;controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(tick);};
   frame=requestAnimationFrame(tick);
   return {angle,dispose(){disposed=true;cancelAnimationFrame(frame);resize.disconnect();controls.dispose();mixer.stopAllAction();scene.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat().filter(Boolean)){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});renderer.dispose();renderer.domElement.remove();}};
 }catch(e){resize?.disconnect();controls?.dispose();renderer.dispose();throw e;}
}
