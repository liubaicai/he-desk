import {cdnStage,cdnModel} from './cdn.mjs';
import {stageControls} from './model-ui.mjs';
import {resolveModel,textureRoot} from './model-spec.mjs';
import {tx} from './store.mjs';

// Include the dynamic Three.js import in the deadline. A stalled module fetch
// cannot be cancelled by fetch signals, so gate its continuation as well.
let moduleAttempt=0;
export async function stageLibrary(signal,progress){
 const bundled=await cdnStage(signal,progress);
 if(bundled)return bundled;
 const attempt=moduleAttempt;
 try{
  const lib=await (attempt?import('./stage.mjs?retry='+attempt):import('./stage.mjs'));
  signal.throwIfAborted();return lib;
 }catch(error){if(!signal.aborted)moduleAttempt++;throw error;}
}
export async function loadScene(request,slow,run){
 const {signal}=request;
 let last=performance.now(),percent,shown=-1;
 const progress=value=>{last=performance.now();if(value!==undefined)percent=value;};
 const started=last;
 const timer=setInterval(()=>{
  const now=performance.now();
  if(now-last>=30000){request.abort(new DOMException('3D 加载超时','TimeoutError'));return;}
  if(now-started>=6000&&percent!==shown){shown=percent;slow(percent);}
 },500);
 const cancelled=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 try{return await Promise.race([cancelled,run(signal,progress)]);}
 catch(error){request.abort();throw error;}
 finally{clearInterval(timer);}
}
export const sceneProgress=p=>p===undefined?'3D 后台加载中':p===100?'正在准备衣物':'底模加载 '+p+'%';

export function mountIntakeStage(host,draft,model,hairScope){
 const selected=resolveModel({...draft,category:draft.category||model.category},model);
 const root=document.createElement('section');
 root.className='card stack';
 host.replaceChildren(root);
 let request,stage;
 const dispose=()=>{request?.abort();stage?.dispose();root.remove();};
 let url;
 try{if(model.available&&model.texture)url=textureRoot(draft.id,model.id);}catch{}
 root.innerHTML=`<h2>核对 3D 贴图</h2>
  <small>${model.enhanced?.includes('image')?'已使用生图模型处理贴图':'使用本地衣物抠图'}${model.inferBack?' · 背面为推测':''}</small>
 ${selected.model&&url?stageControls([selected.model],{review:true}):`<p class="notice">${tx(selected.issue||'贴图不可用，请重新生成。')}</p>`}
 ${url?`<div class="photo-pair"><img src="${url}front" alt="正面贴图"><img src="${url}back" alt="背面贴图"></div>`:''}
 ${(model.warnings||[]).map(w=>`<p class="notice">${tx(w)}</p>`).join('')}`;
 if(!selected.model||!url)return dispose;
 const anchor=root.querySelector('.stage'),hint=root.querySelector('#stage-hint');
 const retry=root.querySelector('[data-auto-stage]'),toggle=root.querySelector('[data-action=stage-isolate]');
 // This editor owns its scene independently of the full-page try-on controls.
 for(const button of root.querySelectorAll('[data-action=stage-angle]'))button.onclick=()=>{
  stage?.angle(Number(button.dataset.value));
  root.querySelector('[data-m55-angle]').textContent='已切换视角：'+button.textContent;
 };
 for(const button of root.querySelectorAll('[data-action]'))button.removeAttribute('data-action');
 toggle.disabled=true;
 toggle.onclick=()=>{
  const solo=anchor.dataset.presentation!=='garment';
  stage.isolate(solo);toggle.textContent=solo?'穿在宝宝身上':'仅看衣物';
  root.querySelector('[data-m55-presentation]').textContent=solo?'衣物单独':'穿到宝宝身上';
 };
 async function open(){
  request?.abort();
  for(const image of root.querySelectorAll('.photo-pair img')){
   if(image.complete&&!image.naturalWidth)image.src=image.src;
  }
  const attempt=request=new AbortController();
  const current=()=>attempt===request&&root.parentNode===host;
  retry.disabled=true;retry.textContent='正在加载…';hint.textContent='可先核对下方正背贴图。';
  const slow=percent=>{
   if(!current())return;
   hint.textContent=sceneProgress(percent);retry.disabled=false;retry.textContent='重试 3D';
  };
  try{
   const scene=await loadScene(attempt,slow,async(signal,progress)=>{
    const lib=await stageLibrary(signal,progress);
    return lib.createStage(anchor,[selected.model],{signal,progress,accelerate:cdnModel,fixed:true,hairScope});
   });
   if(!current()){scene.dispose();return;}
   stage=scene;toggle.disabled=false;retry.remove();hint.textContent='左右拖动检查衣物，版型仅作示意。';
  }catch(e){
   if(!current())return;
   retry.disabled=false;retry.textContent='重试 3D';
   hint.textContent=e.name==='TimeoutError'?'加载超时，请重试。':'3D 暂不可用，可先核对下方正背贴图。';
  }
 }
 retry.onclick=open;open();
 return dispose;
}
