import {garmentAssetBack} from './asset-origin.mjs';
import {tx,pic} from './store.mjs';
import {baseRevision,getTemplate,resolveModel} from './model-spec.mjs';
const path=g=>'/wardrobe/items/'+encodeURIComponent(g.id)+'/model';
const href=(n,p,cls='')=>`<a href="${tx(p)}" class="btn ${cls}">${n}</a>`;
const act=(n,a,v='',cls='')=>`<button class="btn ${cls}" type="button" data-action="${a}" data-value="${tx(v)}">${n}</button>`;
const note=s=>`<p class="notice">${tx(s)}</p>`;
const fallback='/assets/samples/scenes/sample-hero-toddler.webp';
const img=(src,alt='')=>`<img src="${pic(src)||fallback}" alt="${tx(alt)}">`;
export function stageControls(model,{review=false,mode,illustration=true,flat=''}={}){
 const compact=mode==='try-on',art=illustration?fallback:'/assets/backgrounds/bg-nursery-room-mobile.webp';
 const open=review?'<button type="button" class="btn tiny" data-action="open-stage" data-auto-stage>加载 3D</button>':act('打开 3D','open-stage','','tiny');
 const inspection=review?`<div class="m55-presentation">${act('仅看衣物','stage-isolate','','tiny')}<span data-m55-presentation role="status">穿到宝宝身上</span></div>`:'';
 const viewStatus=review?'<span data-m55-angle class="m55-angle-status" role="status"></span>':'';
 const angles=`<div class="chips model-angles">${[0,90,180].map((a,i)=>act(['正面','侧面','背面'][i],'stage-angle',a,'tiny')).join('')}${review?'':act('重置','stage-angle',15,'tiny')}</div>`;
 const contents=`<div id="tryon-stage" class="stage${compact&&flat?' try-has-flat':''}" data-models="${tx(JSON.stringify(model))}" data-review="${review?'yes':'no'}">
 <img class="fallback-stage" src="${art}" alt="${illustration?'通用场景示意，不代表当前衣物':'小屋背景，当前衣物见下方二维搭配'}"><span class="pillcount stage-label" id="stage-label">${compact?(flat?'二维衣物搭配':'还没有选择衣物'):'二维示意 · 未加载衣物'}</span>
 ${compact&&flat?flat:''}${(compact||review)&&model.length?`<div class="try-angle-dock">${angles}</div>`:''}</div>
 <div class="line between ${compact?'try-stage-status':''}"><small id="stage-hint">${compact?(model.length?'3D 为模板示意，不判断实际合身。':'当前搭配可继续用二维查看和记录。'):(model.length?'旋转检查模板外观，不判断实际合身。':'此衣物没有兼容版本，仅作二维示意。')}</small>${model.length?open:''}</div>`;
 return compact?`<div class="try-stage-block">${contents}</div>`:review?`<section class="m55-stage">${model.length?inspection:''}${contents}${viewStatus}</section>`:contents+angles;
}
export function modelPage(c,data,g,canViewAssets=false){
 if(!g)return '<h1>3D 衣物验收</h1>'+note('衣物不存在或已归档');
 const p=path(g),requested=c.url.searchParams.get('versionId'),mode=c.url.searchParams.get('mode');
 const assetsBack=mode==='view'&&canViewAssets?garmentAssetBack(c.url.searchParams,g.id):'';
 const avatar=c.url.searchParams.get('avatarVersionId');
 const active=data.versions.find(v=>v.id===data.active);
 const chosen=requested?data.versions.find(v=>v.id===requested):active||data.versions[0];
 const configure=mode==='configure'||(!chosen&&!requested);
 const x=chosen&&resolveModel(g,chosen);
 const color=chosen?.color||'#6990ad';
 const enhanced=flags=>[flags?.vision&&'识图',flags?.image&&'图像生成'].filter(Boolean).join('、');
 const vision=data.enhancement?.vision,redraw=vision&&data.enhancement?.image;
 const canGenerate=data.canWrite&&data.options.length&&g.photo?.startsWith('/api/media/')&&g.back?.startsWith('/api/media/');
 const photoVersion=chosen?.texture&&chosen.available;
 const textureURL='/api/models/'+encodeURIComponent(g.id)+'/texture/'+encodeURIComponent(chosen?.id)+'/';
 const status=v=>v?.id===active?.id?'当前使用':v?.status==='approved'?'历史版本':v?.status==='held'?'已保留旧版':'待验收';
 const selected=avatar&&avatar!==baseRevision?{issue:'指定的宝宝版本不可用'}:x;
 return `<header class="m55-head"><a href="${tx(assetsBack||p.slice(0,-6))}" aria-label="${assetsBack?'返回照片与模型资产':'返回衣物详情'}">‹</a><h1>3D 衣物验收</h1><img src="/assets/brand/wordmark-zh-light.svg" alt="小鲸成长屋"></header><div class="m55-content">
 <div class="model-hero">${img(g.photo,g.name)}<div class="grow"><b>${tx(g.name)}</b><small>同一套宝宝骨架 · 模板适配</small></div><span class="pillcount">${active?'当前 '+tx(active.tag):'尚未启用'}</span></div>
 <div class="chips m55-modes">${href('配置模板',p+'?mode=configure',configure?'primary tiny':'tiny')}${href('版本对照',p+'?mode=view',!configure?'primary tiny':'tiny')}</div>`+
 (configure?`<section class="card stack"><h2>原始正背照片</h2><div class="photo-pair">${g.photo?img(g.photo,'衣物正面'):'<div class="notice">待补正面</div>'}${g.back?img(g.back,'衣物背面'):'<div class="notice">待补背面</div>'}</div>
 <small>${data.checked?'已核对当前两张原图':'需核对两张私有原图。旧缩略图不可作为原图。'} · ${tx(data.base)}</small>
 <div class="chips">${href('补拍照片','/wardrobe/items/new?update='+encodeURIComponent(g.id),'tiny')}${data.canWrite&&g.photo?.startsWith('/api/media/')&&g.back?.startsWith('/api/media/')&&!data.checked?act('核对正背原图','media-template',g.id,'primary tiny'):''}</div></section>`+
  (canGenerate?`<section class="card stack"><h2>从照片生成 3D 贴图</h2><p>请将单件衣物平铺拍摄，正背面朝向一致，避免拍入人物。</p><small>${redraw?'识图和生图会收到衣物抠图，生图还会收到版型、配色和正面织纹特征，用于重绘试穿和衣柜贴图。外部服务可能收费。':vision?'识图会发送去背景的正背面图片，可能收费。未开启生图。':'仅在小屋处理。还原重绘需同时开启识图和生图。'}</small>${act(redraw?'识别重绘并生成 3D':'生成基础贴图','media-generate',g.id,'primary')}</section>`:'')+
  (data.canWrite&&data.options.length?`<form class="card stack" data-form="model-prepare" data-id="${tx(g.id)}"><h2>选择版型和布料颜色</h2><label class="field">标准版型<select name="template">${data.options.map(([key,n])=>`<option value="${key}" ${key===chosen?.template?'selected':''}>${tx(n)}</option>`).join('')}</select></label>
  <label class="field model-color">布料颜色<input name="color" type="color" value="${color}"></label><p class="muted">手动配置会创建纯色模板版本，不使用照片贴图。</p>
 <button class="btn primary" type="submit" ${data.checked?'':'disabled'}>保存待验收版本</button></form>`:note(data.options.length?'仅编辑成员可以配置模板。':'衣物类别没有已验证的 3D 模板，仍可二维试穿。')):
 (!chosen?note('找不到该衣物版本，当前试穿不受影响。'):
 `<div class="line between model-version-card"><b>${tx(chosen.tag)} · ${tx(getTemplate(chosen.template)?.label||'不可用模板')}</b>
 <span class="model-chip" style="--fabric:${color}"></span><span class="pillcount">${status(chosen)}</span></div>`+
 (selected?.issue?note(selected.issue+'。保持二维示意。'):'')+
  stageControls(selected?.model?[selected.model]:[],{review:true})+
  (photoVersion?`<section class="card stack"><h2>正背面贴图</h2><div class="photo-pair"><img src="${textureURL}front" alt="正面贴图"><img src="${textureURL}back" alt="背面贴图"></div><p>识别类别 · ${tx(chosen.category)}　主色 · ${tx(chosen.color)}</p><small>${chosen.enhanced.length?'外部增强 · '+enhanced(Object.fromEntries(chosen.enhanced.map(k=>[k,true]))):'本地处理'} · 轮廓为近似示意，无法判断合身程度。</small>${chosen.warnings.map(note).join('')}</section>`:'')+
 `<section class="m55-reference"><div><h2>适配宝宝模型</h2><p>${tx(data.base)} · 模板只作示意</p></div>${g.photo?`<figure>${img(g.photo,'衣物正面')}<figcaption>正面原图</figcaption></figure>`:''}${g.back?`<figure>${img(g.back,'衣物背面')}<figcaption>背面原图</figcaption></figure>`:''}</section>
 <details class="m55-check" open><summary>验收检查项</summary><ul><li>确认正面、侧面和背面的轮廓</li><li>对照两张原图，检查颜色与覆盖范围</li><li>观察是否有明显穿模或错位</li></ul></details>`+
 `<section class="card stack"><h2>当前与预览版本</h2><div class="two-cols"><div class="model-cell">当前使用<b>${active?tx(active.tag)+' · '+tx(active.color):'尚未启用'}</b></div><div class="model-cell">正在查看<b>${tx(chosen.tag)} · ${color}</b></div></div>
 <p class="muted">预览不会改变试穿。模板省略衣物真实细节，颜色只是示意。</p></section>`+
 (chosen.id!==data.active&&data.canWrite&&selected?.model?
 `<form class="card stack" data-form="model-activate" data-id="${tx(g.id)}"><input type="hidden" name="version" value="${tx(chosen.id)}"><label class="line"><input type="checkbox" name="reviewed" required>我已查看模板正面、侧面和背面</label>
 <div class="actions m55-decision">${act('保留旧版','model-keep',chosen.id)}<button class="btn primary" type="submit" data-model-enable disabled>确认启用</button></div></form>`:
 (chosen.id===data.active&&selected?.model?href('到试穿查看当前版本','/try-on?garmentId='+encodeURIComponent(g.id),'primary'):'')) ))+
 (data.versions.length?`<section class="card stack"><h2>版本记录</h2>${data.versions.map(v=>href(tx(v.tag)+' · '+status(v)+(v.available?'':' · 不可用'),p+'?mode='+ (v.status==='approved'?'view':'review')+'&versionId='+encodeURIComponent(v.id),'tiny'+(v.id===chosen?.id?' primary':''))).join('')}</section>`:'')+'</div>';
}
