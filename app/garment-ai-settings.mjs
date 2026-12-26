const kinds={vision:'识图 · 衣物与图书',image:'生图 · 衣物贴图与图书封面'};
const formats={
 vision:{openai:'OpenAI · Chat Completions',responses:'OpenAI · Responses',anthropic:'Anthropic · Messages',gemini:'Google · Gemini'},
 image:{openai:'OpenAI · Images Edits',gemini:'Google · Gemini'}
};
const endpoint=format=>format==='gemini'?'https://generativelanguage.googleapis.com/v1beta':format==='anthropic'?'https://api.anthropic.com/v1':'https://api.openai.com/v1';
const url='/api/garment-ai/';

export function aiSettingsHTML(){
 return `<section class="card ai-settings-shell" data-garment-ai>
 <div class="fields">
 <p class="ai-lead">全家共用识图与生图服务。衣物还原重绘需要同时开启两项，完成后用同一张透明正面图试穿和挂入衣柜。</p>
 <details class="ai-guide"><summary>查看传输范围、安全与模型目录说明</summary><div class="ai-guide-body">
 <p>衣物重绘会发送去背景的衣物图、版型、实拍主色和识别出的共有配色。画背面时还会参考重绘正面的色组与织纹明暗特征。小屋不会向生图服务转发衣物标签照或识图文字。选择图书识别会发送所选照片预览，生成封面会发送封面预览和书目信息。请核对服务商的收费与留存规则。</p>
 <small>基础地址需包含版本路径。建议使用 HTTPS，内网 HTTP 会明文传输图片和密钥。更换地址将清除旧密钥。</small>
 <small>已配置的服务会自动查询模型。新地址填完密钥后离开输入框即可查询，免密服务可直接点「刷新列表」。参数来自小屋缓存的 models.dev 公共目录。查询不发送衣物图片。</small>
 </div></details>
 <p role="status" data-load-status>正在读取设置…</p>
 ${Object.entries(kinds).map(([kind,label])=>`<form class="card ai-service-card" data-ai-kind="${kind}" autocomplete="off" hidden>
 <div class="fields"><div class="ai-card-head"><label class="line"><input type="checkbox" name="enabled"> <span>启用${label}</span></label><span class="ai-badge" data-ai-badge>未启用</span></div>
 ${kind==='vision'?`<label class="ai-subcheck"><input type="checkbox" name="intake"> <span>衣物录入时也使用识图模型</span></label>
 <small class="ai-hint">开启后，手动提交识图时会发送所选正面、背面和标签预览（含背景），请避开人脸与隐私信息。</small>`:''}
 <label class="field">API 格式<select name="format">${Object.entries(formats[kind]).map(([id,title])=>`<option value="${id}">${title}</option>`).join('')}</select></label>
 <label class="field">基础地址<input name="baseURL" type="url" maxlength="512" autocapitalize="none" spellcheck="false"></label>
 <label class="field">API 密钥（可选）<input type="password" name="apiKey" maxlength="2048" autocomplete="new-password"></label>
 <label data-ai-clear hidden><input type="checkbox" name="clearKey"> 删除已保存的密钥</label>
 <input name="filterModels" type="search" hidden aria-label="筛选可用模型" placeholder="输入关键词筛选模型" autocapitalize="none" spellcheck="false">
 <div class="ai-picker"><label class="field">可用模型<select name="available" dir="ltr"></select></label>
 <button type="button" class="btn" data-refresh>刷新列表</button></div>
 <small role="status" data-model-status></small>
 <label class="field">模型 ID（可手动填写）<input name="model" maxlength="160" autocapitalize="none" spellcheck="false"></label>
 <div data-model-info aria-live="polite"></div>
 <button type="submit" class="btn primary">保存${kind==='vision'?'识图':'生图'}设置</button>
 <small role="status" data-save-status></small></div></form>`).join('')}
 </div></section>`;
}

function showInfo(box,{state,updatedAt,info},kind){
 box.replaceChildren();
 function line(tag,text){
  const el=document.createElement(tag);el.textContent=text;box.append(el);
 }
 if(state==='unavailable'){line('small','暂时无法获取 models.dev 参数，仍可保存模型。');return;}
 if(!info)line('small','models.dev 未找到明确匹配的参数，可继续使用此模型 ID。');
 else{
  const labels={image:'图片',text:'文本',audio:'音频',video:'视频',pdf:'PDF'};
  const {input,output}=info.modalities||{};
  const types=list=>list?.length?list.map(x=>Object.hasOwn(labels,x)?labels[x]:x).join('、'):'未知';
  line('strong',`${info.name||info.id} · ${info.provider}`);
  line('span',`输入 ${types(input)} → 输出 ${types(output)}`);
  const limits=[];
  for(const [key,label] of [['context','上下文'],['input','最大输入'],['output','最大输出']]){
   const n=info.limit?.[key];if(Number.isFinite(n))limits.push(label+' '+n.toLocaleString('zh-CN'));
  }
  if(limits.length)line('span',limits.join(' · ')+' tokens');
  const features=[];
  for(const [key,label] of [['reasoning','推理'],['temperature','温度'],['tool_call','工具调用'],['structured_output','结构化输出']]){
   if(typeof info[key]==='boolean')features.push(label+(info[key]?' ✓':' ×'));
  }
  if(features.length)line('span',features.join('　'));
  const prices=[];
  for(const [key,label] of [['input','输入'],['output','输出']])if(Number.isFinite(info.cost?.[key]))prices.push(label+' $'+info.cost[key]);
  if(prices.length)line('span','参考价（每百万 tokens）'+prices.join(' · '));
  if(info.status==='deprecated')line('b','目录标记该模型已弃用，请核对服务可用性。');
  const need=kind==='vision'?'text':'image';
  if(input?.length&&!input.includes('image')||output?.length&&!output.includes(need))line('b',`请核对能力。${kind==='vision'?'识图需要图片输入和文本输出。':'贴图需要图片输入和图片输出。'}`);
 }
 const time=updatedAt?new Date(updatedAt).toLocaleString('zh-CN',{hour12:false}):'';
 line('small',`models.dev · ${state==='stale'?'更新失败，沿用旧缓存':'缓存更新于'} ${time}`);
}

// Each service owns its requests. A late reply must not replace a newer selection.
function picker(form,actor){
 const f=form.elements,kind=form.dataset.aiKind,list=f.available;
 const status=form.querySelector('[data-model-status]'),info=form.querySelector('[data-model-info]');
 let saved,models=[],listing,metadata,timer,lookupTimer;
 async function post(path,data,signal){
  const res=await fetch(url+path,{method:'POST',cache:'no-store',redirect:'error',signal,headers:{'content-type':'application/json'},
   body:JSON.stringify({actor,kind,format:f.format.value,baseURL:f.baseURL.value.trim(),...data})});
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'请检查连接设置。');
  return result;
 }
 const sameAddress=()=>saved.baseURL===f.baseURL.value.trim().replace(/\/+$/,'');
 function hints(){
  f.baseURL.placeholder=endpoint(f.format.value);
  f.apiKey.placeholder=saved.hasKey&&sameAddress()&&!f.clearKey.checked?'已保存，留空保留':'无需认证可留空';
  f.model.placeholder=f.format.value==='gemini'?'gemini-…':f.format.value==='anthropic'?'claude-…':kind==='vision'?'gpt-4.1-mini':'gpt-image-1';
 }
 function selectCurrent(){
  const id=f.model.value.trim();list.value=models.includes(id)?id:'';
 }
 function filter(){
  const query=f.filterModels.value.trim().toLowerCase();
  const ids=query?models.filter(id=>id.toLowerCase().includes(query)):models;
  const hint=ids.length?`请选择（${ids.length} 个）`:query?'未找到匹配项':'可手动填写模型 ID';
  list.replaceChildren(new Option(hint,''),...ids.map(id=>new Option(id,id)));
  selectCurrent();
  if(list.selectedIndex<0)list.selectedIndex=0;
 }
 function options(ids){
  models=ids;f.filterModels.hidden=ids.length<=20;f.filterModels.value='';filter();
 }
 function lookup(delay=0){
  clearTimeout(lookupTimer);metadata?.abort();info.replaceChildren();
  const model=f.model.value.trim();selectCurrent();
  if(!model||!f.baseURL.value.trim())return;
  lookupTimer=setTimeout(async()=>{
   if(!form.isConnected)return;
   const {signal}=metadata=new AbortController();
   info.textContent='正在查询模型参数…';
   try{
    const result=await post('metadata',{model},signal);
    if(!signal.aborted)showInfo(info,result,kind);
   }catch{if(!signal.aborted)info.textContent='模型参数暂不可用，仍可保存。';}
  },delay);
 }
 function reset(){
  clearTimeout(timer);listing?.abort();options([]);status.textContent='';hints();
 }
 async function refresh(manual=false){
  reset();
  if(!form.isConnected||!f.baseURL.value.trim()){status.textContent='请先填写基础地址。';return;}
  if(f.clearKey.checked&&f.apiKey.value){status.textContent='请仅选择删除或更换密钥。';return;}
  // Do not probe a new endpoint while the user is still entering credentials.
  if(!manual&&!f.apiKey.value.trim()&&(!sameAddress()||f.clearKey.checked)){
   status.textContent='填好密钥后自动获取。无需密钥时请点「刷新列表」。';return;
  }
  const {signal}=listing=new AbortController();status.textContent='正在获取模型列表…';
  try{
   const data=await post('models',{apiKey:f.apiKey.value.trim(),clearKey:f.clearKey.checked},signal);
   if(signal.aborted)return;
   options(data.models);
   status.textContent=!models.length?'未返回可用模型，可手动填写。':f.model.value&&!list.value?'当前 ID 不在列表中，已保留。':'';
  }catch(error){if(!signal.aborted)status.textContent=`${error.message} 可手动填写模型 ID。`;}
 }
 f.baseURL.oninput=()=>{
  // A newly typed secret belongs only to the address it was typed for.
  f.apiKey.value='';reset();lookup(600);
 };
 function schedule(){hints();clearTimeout(timer);timer=setTimeout(refresh,250);}
 f.apiKey.oninput=event=>{reset();if(event.inputType==='insertFromPaste')schedule();};
 f.apiKey.onchange=f.baseURL.onchange=f.clearKey.onchange=schedule;
 f.format.onchange=()=>{hints();refresh();lookup();};
 form.querySelector('[data-refresh]').onclick=()=>refresh(true);
 f.filterModels.oninput=filter;
 f.filterModels.onkeydown=event=>{if(event.key==='Enter')event.preventDefault();};
 list.onchange=()=>{if(list.value){f.model.value=list.value;status.textContent='';lookup();}};
 f.model.oninput=()=>{if(models.length)status.textContent='';lookup(450);};
 return data=>{
  saved=data;f.enabled.checked=data.enabled;f.format.value=data.format||'openai';
  if(f.intake)f.intake.checked=data.intake!==false;
  const badge=form.querySelector('[data-ai-badge]');
  const syncBadge=()=>{if(badge){badge.textContent=f.enabled.checked?'已启用':'未启用';badge.classList.toggle('is-on',f.enabled.checked);}};
  f.enabled.onchange=syncBadge;syncBadge();
  f.baseURL.value=data.baseURL;f.model.value=data.model;f.apiKey.value='';f.clearKey.checked=false;
  form.querySelector('[data-ai-clear]').hidden=!data.hasKey;
  form.hidden=false;refresh();lookup();
 };
}

export function bindAISettings(root){
 const card=root.querySelector('[data-garment-ai]');
 if(!card||card.dataset.bound)return;
 card.dataset.bound='1';
 const status=card.querySelector('[data-load-status]'),display={};
 let actor;
 async function load(){
  try{
   const res=await fetch(url+'settings',{cache:'no-store',redirect:'error'});
   if(!res.ok)throw Error();
   const data=await res.json();
   for(const form of card.querySelectorAll('form')){
    const kind=form.dataset.aiKind;
    display[kind]=picker(form,data.actor);display[kind](data[kind]);
   }
   actor=data.actor;status.hidden=true;
   }catch{status.textContent='读取失败，请确认管理员权限后刷新页面。';}
 }
 card.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();
  const form=event.target,f=form.elements,button=form.querySelector('[type=submit]'),message=form.querySelector('[data-save-status]');
  if(!actor||button.disabled)return;
  const item={enabled:f.enabled.checked,format:f.format.value,baseURL:f.baseURL.value.trim(),model:f.model.value.trim(),apiKey:f.apiKey.value.trim(),clearKey:f.clearKey.checked};
  if(item.clearKey&&item.apiKey){message.textContent='请仅选择删除或更换密钥。';return;}
  if(item.enabled&&(!item.model||!item.baseURL)){message.textContent='启用前请填写基础地址和模型名称。';return;}
  const kind=form.dataset.aiKind;
  if(f.intake)item.intake=f.intake.checked;
  for(const field of f)field.disabled=true;
  message.textContent='正在保存…';
  try{
   const res=await fetch(url+'settings',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({actor,[kind]:item})});
   const data=await res.json();
   if(!res.ok){message.textContent=data.error||'保存失败，请核对设置。';return;}
   display[kind](data[kind]);message.textContent=item.enabled?'已保存并启用。':'已保存并关闭。';
  }catch{message.textContent='未能确认保存结果，请刷新后核对。';}
  finally{for(const field of f)field.disabled=false;}
 });
 load();
}
