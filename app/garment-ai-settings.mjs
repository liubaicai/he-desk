const kinds={vision:'识图选款与主色',image:'增强正背面贴图'};
const url='/api/garment-ai/settings';

export function aiSettingsHTML(){
 return `<details class="card" data-garment-ai><summary><strong>衣物建模 · 外部增强</strong></summary>
 <div class="fields">
 <p>默认仅在本地建模。打开后，全家建模时会向对应服务发送去背景的正背面衣物图。请先确认照片中只有衣物，并核对服务商的收费与留存规则。</p>
 <small>填写 OpenAI 兼容接口的基础地址，含版本路径。建议使用 HTTPS。可信家庭内网可用 HTTP，图片和密钥会明文传输。更换地址将清除旧密钥。</small>
 <p role="status" data-load-status>正在读取设置…</p>
 ${Object.entries(kinds).map(([kind,label])=>`<form class="card" data-ai-kind="${kind}" autocomplete="off" hidden>
 <div class="fields"><label class="line"><input type="checkbox" name="enabled"> 启用${label}</label>
 <label class="field">基础地址<input name="baseURL" type="url" maxlength="512" placeholder="https://api.openai.com/v1" autocapitalize="none" spellcheck="false"></label>
 <label class="field">模型名称<input name="model" maxlength="160" placeholder="${kind==='vision'?'gpt-4.1-mini':'gpt-image-1'}" autocapitalize="none" spellcheck="false"></label>
 <label class="field">API 密钥（可选）<input type="password" name="apiKey" maxlength="2048" autocomplete="new-password"></label>
 <label data-ai-clear hidden><input type="checkbox" name="clearKey"> 删除已保存的密钥</label>
 <button type="submit" class="btn primary">保存${kind==='vision'?'识图':'贴图'}设置</button>
 <small role="status"></small></div></form>`).join('')}
 </div></details>`;
}

export function bindAISettings(root){
 const card=root.querySelector('[data-garment-ai]');
 if(!card||card.dataset.bound)return;
 card.dataset.bound='1';
 const status=card.querySelector('[data-load-status]');
 let loading=false,actor;
 function display(form,data){
  const f=form.elements;
  f.enabled.checked=data.enabled;
  f.baseURL.value=data.baseURL;f.model.value=data.model;
  f.apiKey.value='';f.clearKey.checked=false;
  f.apiKey.placeholder=data.hasKey?'已保存，留空保留':'无需认证可留空';
  form.querySelector('[data-ai-clear]').hidden=!data.hasKey;
  form.hidden=false;
 }
 async function load(){
  if(!card.open||loading||actor)return;
  loading=true;
  try{
   const res=await fetch(url,{cache:'no-store',redirect:'error'});
   if(!res.ok)throw Error();
   const data=await res.json();
   for(const form of card.querySelectorAll('form'))display(form,data[form.dataset.aiKind]);
   actor=data.actor;status.hidden=true;
  }catch{status.textContent='读取失败，请确认管理员权限后重新展开。';}
  finally{loading=false;}
 }
 card.addEventListener('toggle',load);
 card.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();
  const form=event.target,f=form.elements,button=form.querySelector('button'),message=form.querySelector('[role=status]');
  if(!actor||button.disabled)return;
  const item={enabled:f.enabled.checked,baseURL:f.baseURL.value.trim(),model:f.model.value.trim(),apiKey:f.apiKey.value.trim(),clearKey:f.clearKey.checked};
  if(item.clearKey&&item.apiKey){message.textContent='请仅选择删除或更换密钥。';return;}
  if(item.enabled&&(!item.model||!item.baseURL)){message.textContent='启用前请填写基础地址和模型名称。';return;}
  const kind=form.dataset.aiKind;
  for(const field of f)field.disabled=true;
  message.textContent='正在保存…';
  try{
   const res=await fetch(url,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({actor,[kind]:item})});
   const data=await res.json();
   if(!res.ok){message.textContent=data.error||'保存失败，请核对设置。';return;}
   display(form,data[kind]);message.textContent=item.enabled?'已保存并启用。':'已保存并关闭。';
  }catch{message.textContent='未能确认保存结果，请刷新后核对。';}
  finally{for(const field of f)field.disabled=false;}
 });
 load();
}
