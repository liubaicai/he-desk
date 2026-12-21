import {assetRecordSource,assetPhotoAnchor,assetOrigin,assetBack,avatarAssetOrigin,garmentAssetOrigin} from './asset-origin.mjs';
import {privacyOriginPath} from './settings-origin.mjs';
import {baseRevision} from './model-spec.mjs';
import {tx,pic,one,list as records,deadlineSignal} from './store.mjs';
import {captureURL,garmentEditorURL,garmentSlots} from './capture.mjs';
import {bookDraftContinuationLink} from './books.mjs';
import {wardrobeOriginURL} from './wardrobe.mjs';
import {taskListURL,homePendingBack,taskStatusFilters,taskTypeFilters,safeTaskChoice as safeChoice} from './task-origin.mjs';

const label={queued:'排队中',running:'运行中',needs_review:'待确认',succeeded:'已完成',failed:'失败',cancel_requested:'正在取消',cancelled:'已取消'};
const titles={'template-input':'3D 衣物素材核对','photo-check':'照片核对','garment-ai':'3D 衣物贴图'};
const assetKinds={garments:'衣物',books:'图书',drafts:'草稿',outfits:'搭配',wear:'穿着记录',reading:'共读',observations:'家长观察'};
const button=(name,action,id='',cls='')=>`<button type="button" class="btn ${cls}" data-action="${action}" data-value="${tx(id)}">${name}</button>`;
const link=(name,url,cls='')=>`<a href="${tx(url)}" class="btn ${cls}">${name}</a>`;
const stamp=s=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(new Date(s));
const kb=n=>n<1024*1024?Math.round(n/1024)+' KB':(n/1024/1024).toFixed(1)+' MB';
export const isMedia=c=>['M13','M46','M47','M55'].includes(c.page?.id);
export async function info(path,data,signal,headers){
 const r=await fetch('/api/'+path,data===undefined?{signal,headers}:{method:'POST',signal,headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
 const x=await r.json();if(!r.ok)throw Object.assign(Error(x.error),{status:r.status});return x;
}
export async function storeImage(source,preview,scope){
 const head=new DataView(new ArrayBuffer(4));head.setUint32(0,preview.size);
 const signal=deadlineSignal(60000);
 try{
  const r=await fetch('/api/media',{method:'POST',signal,...(scope?{headers:{'x-he-record-scope':scope}}:{}),body:new Blob([head.buffer,preview,source],{type:'application/octet-stream'})});
  const x=await r.json();if(!r.ok)throw Error(x.error);return x.preview;
 }catch(error){
  if(signal.aborted)throw Error('等待照片保存超时，请检查连接后重试。');
  throw error;
 }
}
const cover=(url,alt='')=>pic(url)?`<img src="${pic(url)}" alt="${tx(alt)}" loading="lazy">`:'';
const taskName=j=>one(j.kind,j.target)?.name||'家庭素材';
const statePill=(j,mark='')=>`<span class="media-pill media-${tx(j.status)}">${mark}${label[j.status]||'状态待刷新'}</span>`;
const taskStatusGlyph={queued:'timer',running:'pulse',needs_review:'attention',succeeded:'tick',failed:'cross',cancel_requested:'timer',cancelled:'cross'};
const title=(s,action='')=>`<div class="line between"><h1 class="heading">${s}</h1>${action}</div>`;
const groups=[['','全部'],['active','运行中'],['needs_review','待确认'],['failed','失败'],['done','已结束']];
function filterURL(u,name,v){const x=new URLSearchParams(u.search);v?x.set(name,v):x.delete(name);return u.pathname+(x.size?'?'+x:'');}
function tabs(u,k,choices){return `<div class="chips">${choices.map(([x,n])=>`<a class="chip ${(u.searchParams.get(k)||'')===x?'on':''}" href="${tx(filterURL(u,k,x))}">${n}</a>`).join('')}</div>`;}
const assetKindsURL={garments:'/wardrobe/items/',books:'/books/',outfits:'/outfits/'};
function assetLink(o){
 const id=encodeURIComponent(o.id);
 if(o.kind==='books'){
  const book=one('books',o.id)||records('books',{archive:true}).find(x=>x.id===o.id);
  if(!book)return null;
  return (book.format==='set'?'/book-sets/':'/books/')+id+(book.archived?'?from=archive':'');
 }
 if(o.kind==='garments'){
  const active=one('garments',o.id),archived=!active&&records('garments',{archive:true}).some(row=>row.id===o.id);
  return active||archived?'/wardrobe/items/'+id+(archived?'?from=archive':''):null;
 }
 if(o.kind==='reading')return one('reading',o.id)?'/reading-logs/'+id+'?mode=view':null;
 if(o.kind==='observations')return one('observations',o.id)?'/growth/observations/'+id:null;
 if(o.kind==='wear')return one('wear',o.id)?'/wear-logs/'+id:null;
 return Object.hasOwn(assetKindsURL,o.kind)?assetKindsURL[o.kind]+id:null;
}
function assets(list,u){
 const requested=u.searchParams.get('type'),type=['photo','avatar','garment3d'].includes(requested)?requested:'',owner=u.searchParams.get('ownerId')||'';
 const ownerOptions=new Map(),allModels=records('garments').filter(g=>g.modelVersion?.available);
 if(owner){
  for(const photo of list)for(const row of photo.owners)
   if(row.id===owner&&Object.hasOwn(assetKinds,row.kind))ownerOptions.set(row.kind,row.name||assetKinds[row.kind]);
  const matchingModel=allModels.find(g=>g.id===owner);
  if(matchingModel&&!ownerOptions.has('garments'))ownerOptions.set('garments',matchingModel.name||'衣物');
 }
 const requestedKind=u.searchParams.get('ownerKind')||'',qualified=!!owner&&Object.hasOwn(assetKinds,requestedKind);
 const ownerKind=qualified?requestedKind:ownerOptions.size===1?ownerOptions.keys().next().value:'',ambiguous=!!owner&&!qualified&&ownerOptions.size>1;
 const scopedURL=(kind,keepOwner=true)=>{
  const target=new URL(u);
  target.searchParams.delete('manage');
  if(!keepOwner)target.searchParams.delete('ownerId');
  if(kind)target.searchParams.set('ownerKind',kind);else target.searchParams.delete('ownerKind');
  return target.pathname+target.search;
 };
 const view=list.filter(x=>!owner||!ambiguous&&!!ownerKind&&x.owners.some(o=>o.id===owner&&o.kind===ownerKind));
 const canManage=(!type||type==='photo')&&view.length>0,manage=canManage&&u.searchParams.get('manage')==='1';
 const models=allModels.filter(g=>!owner||!ambiguous&&ownerKind==='garments'&&owner===g.id);
 const tab=(k,n)=>{
  const target=new URL(filterURL(u,'type',k),u.origin);
  if(k==='avatar'||k==='garment3d'||!manage)target.searchParams.delete('manage');
  if(k==='avatar'){target.searchParams.delete('ownerId');target.searchParams.delete('ownerKind');}
  return '<a class="chip '+(type===k?'on':'')+'" '+(type===k?'aria-current="page"':'')+' href="'+tx(target.pathname+target.search)+'">'+n+'</a>';
 };
 const art=k=>'<img src="/assets/decorations/'+k+'.webp" alt="">';
 const mark=k=>'<img class="icon" src="/assets/icons/'+k+'.svg" alt="">';
 const photoRow=x=>{
  const fieldLabels={back:'背面原图',label:'标签原图',copyrightPhoto:'版权页',tocPhoto:'目录照',boxPhoto:'套装外盒'};
  const owners=owner?x.owners.filter(o=>o.id===owner&&o.kind===ownerKind):x.owners;
  const labels=[...new Set(owners.flatMap(o=>(o.fields||[]).map(k=>k==='photo'?(o.kind==='garments'?'正面原图':o.kind==='books'?'封面原图':'原图'):fieldLabels[k]).filter(Boolean)))];
  const role=labels.length>1?'多用途照片':labels[0]||'照片',used=owners.length>0;
  const name=tx(owners.find(o=>o.name)?.name||'未关联照片');
  const id=assetPhotoAnchor(x.id);
  return '<article class="media-asset"'+(id?' id="'+id+'"':'')+'><button type="button" class="m46-preview" aria-label="查看 '+name+' 的照片详情" data-action="media-asset" data-value="'+tx(x.id)+'">'+(cover(x.preview)||mark('camera'))+'</button><div>'+
   (manage?'<label class="m46-select"><input type="checkbox" name="asset" aria-label="选择 '+name+'" value="'+tx(x.id)+'"></label>':'')+
   '<h3>'+role+'</h3><small>'+name+'</small><div class="m46-photo-tags"><span class="'+(used?'m46-photo-used':'')+'">'+(used?'已关联':'未关联')+'</span></div></div></article>';
 };
 const fromPrivacy=privacyOriginPath(u.searchParams);
 return '<header class="m46-head"><a href="'+(fromPrivacy||'/settings')+'" aria-label="'+(fromPrivacy?'返回隐私设置':'返回设置')+'">'+mark('back')+'</a><h1 aria-label="照片与模型资产">照片与模型</h1>' +(canManage?link(manage?'结束':'管理',filterURL(u,'manage',manage?'':'1'),'tiny m46-manage'):'')+'<img class="m46-brand" src="/assets/brand/wordmark-zh-light.svg" alt="小鲸成长屋"></header>'+
 '<section class="m46-hero">'+art('m46-hero-whale-original')+art('m46-hero-cottage-original')+'<h2>本小屋的珍贵资料</h2><p>'+list.length+' 张照片 / '+(records('garments').filter(g=>g.modelVersion?.available).length+1)+' 个模型</p></section>'+
 '<div class="m46-tabs" aria-label="资产类型">'+[['','全部'],['photo','照片'],['avatar','宝宝模型'],['garment3d','衣物模型']].map(([k,l])=>tab(k,l)).join('')+'</div>'+
 (owner?'<div class="m46-owners"><p>'+ (ambiguous?'有多种记录使用了同一个编号，请先选择物品。':ownerOptions.has(ownerKind)?'正在查看 '+tx(assetKinds[ownerKind]+' · '+ownerOptions.get(ownerKind)):'当前范围没有找到该物品的资产。')+'</p>'+
  (ambiguous?'<div class="m46-owner-choices">'+[...ownerOptions].map(([kind,name])=>link(tx(assetKinds[kind]+' · '+name),scopedURL(kind),'tiny')).join('')+'</div>':'')+
  link('显示全部物品',scopedURL('',false),'tiny')+'</div>':'')+
 (!type||type==='photo'?'<section class="m46-card"><h2>'+mark('camera')+'照片 · '+view.length+' 张</h2><p>原图与预览分开保存。旧录入只有缩略图，不会被当作原图。</p>'+
 (view.length?(manage?'<form data-form="media-cleanup-review">':'')+'<div class="m46-photos">'+view.map(photoRow).join('')+'</div>'+(manage?'<aside class="m46-cleanup"><p>删除前先查看清理范围。所选照片的原图和预览会一起清理，关联记录会保留。</p><small data-m46-count role="status">已选 0 / 12 张</small><div>'+link('取消',filterURL(u,'manage',''),'tiny')+'<button class="btn primary" type="submit" disabled>查看清理范围</button></div></aside></form>':''):'<p>还没有保存独立原图。</p>')+'</section>':'')+
 (!owner&&(!type||type==='avatar')?'<section class="m46-card"><h2>'+mark('stage')+'宝宝模型</h2><div class="m46-model"><div><strong>通用宝宝底模</strong><small>'+baseRevision+' · 内置资源</small></div>'+link('查看版本','/avatar?'+new URLSearchParams({assetFrom:avatarAssetOrigin(u)}),'tiny')+'</div><p>内置底模仅供查看，不参与照片清理。</p></section>':'')+
 (owner&&type==='avatar'?'<p class="m46-card">宝宝模型不按衣物或图书筛选。点「宝宝模型」查看当前宝宝底模。</p>':'')+
 (!type||type==='garment3d'?'<section class="m46-card"><h2>'+mark('nav-wardrobe-outline')+'衣物模型</h2>'+
 (models.length?models.map(g=>'<div class="m46-model"><div><strong>'+tx(g.name)+'</strong><small>'+tx(g.modelVersion.tag)+' · 正在使用</small></div>'+link('查看版本','/wardrobe/items/'+encodeURIComponent(g.id)+'/model?'+new URLSearchParams({mode:'view',assetFrom:garmentAssetOrigin(u,g.id)}),'tiny')+'</div>').join(''):'<p>当前范围没有已启用的衣物版本。内置模板不属于家庭照片。</p>')+'</section>':'')+
 '<section class="m46-retain"><h2>清理与备份</h2><p>清理会解除素材引用，停止依赖旧原图的未完成任务，不会删除仓库内置模板。自动备份尚未配置；已有手工备份由部署方单独清理。</p>'+link('查看素材任务','/tasks?'+new URLSearchParams({assetFrom:assetOrigin(new URL(u.pathname+u.search,u.origin))}),'tiny m46-task-link')+'</section>';
}
const taskMoment={queued:'入队',running:'开始核对',needs_review:'等待确认',failed:'失败',succeeded:'完成',cancel_requested:'请求停止',cancelled:'停止'};
const taskStatus=(j,x)=>!x||x===j.status||x==='active'&&['queued','running','cancel_requested'].includes(j.status)||x==='done'&&['cancelled','succeeded'].includes(j.status);
const taskRowId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(id)?'task-row-'+id:'';
function taskReturn(u,j){
 const from=u.searchParams.get('taskList');
 if(!from||!/^\/tasks(?:[?][^#]*)?$/.test(from))return '';
 const back=taskListURL(new URL(from,u.origin)),q=new URL(back,u.origin).searchParams;
 if(!j)return back;
 const anchor=taskRowId(j.id),visible=taskStatus(j,q.get('status'))&&(!q.get('type')||q.get('type')===j.type);
 if(!anchor)return back;
 return visible?back+'#'+anchor:back+(q.size?'&':'?')+'changedTask='+encodeURIComponent(j.id);
}
function taskDraftBack(u,j){
 const from=u.searchParams.getAll('fromDraftShelf'),mode=from[0];
 if(j.kind!=='drafts'||from.length!==1||!['all','book','garment'].includes(mode))return '';
 const query=new URLSearchParams();
 if(mode!=='all')query.set('type',mode);
 if(u.searchParams.getAll('draftManage').length===1&&u.searchParams.get('draftManage')==='1')query.set('manage','1');
 if(homePendingBack(u.searchParams))query.set('fromToday','pending');
 const matches=j.targetAvailable&&(mode==='all'||j.draftKind===(mode==='book'?'books':'garments'));
 const anchor=matches&&/^[A-Za-z0-9_-]{1,100}$/.test(j.target)?'#draft-row-'+encodeURIComponent(j.target):'';
 return '/drafts'+(query.size?'?'+query:'')+anchor;
}
function tasks(rows,u,role){
 const x=safeChoice(taskStatusFilters,u.searchParams.get('status')),t=safeChoice(taskTypeFilters,u.searchParams.get('type'));
 const source=new URL(taskListURL(u),u.origin),scope=rows.filter(j=>!t||j.type===t);
 const result=scope.filter(j=>taskStatus(j,x));
 const reset=new URL(source);
 reset.searchParams.delete('status');
 if(!scope.length)reset.searchParams.delete('type');
 const showOther=rows.length>0&&(x||t)&&!result.length;

 const changed=u.searchParams.get('changedTask'),moved=changed&&rows.find(j=>j.id===changed&&taskRowId(j.id)&&!result.includes(j));
 const movedStatus=moved?(taskStatus(moved,'active')?'active':taskStatus(moved,'done')?'done':safeChoice(taskStatusFilters,moved.status)):'';
 const fromAssets=role==='admin'?assetBack(source.searchParams):'';
 const fromPrivacy=role==='admin'&&!fromAssets?privacyOriginPath(source.searchParams):'';
 const fromToday=!fromAssets&&!fromPrivacy?homePendingBack(source.searchParams):'';
 const movedRoute=moved?'/tasks'+ '?' + new URLSearchParams({...(movedStatus?{status:movedStatus}:{}),...(t?{type:moved.type}:{}),...(fromAssets?{assetFrom:fromAssets}:fromPrivacy?{fromPrivacy:'1'}:fromToday?{fromToday:'pending'}:{})}).toString()+'#'+taskRowId(moved.id):'';
 const go=j=>'/tasks/'+encodeURIComponent(j.id)+'?taskList='+encodeURIComponent(taskListURL(source));
 const intake=path=>path+'?'+new URLSearchParams({captureTasks:taskListURL(source)});
 const art=k=>'<img src="/assets/decorations/'+k+'.webp" alt="">';
 const marks=k=>'<img class="icon" src="/assets/icons/'+k+'.svg" alt="">';
 return '<div class="m47-brand"><img src="/assets/decorations/m47-brand-original.webp" alt="小鲸成长屋">'+art('m47-task-shelf-original')+'</div>'+
 '<header class="m47-head"><a class="m47-back" href="'+tx(fromAssets||fromPrivacy||fromToday||'/settings')+'" aria-label="'+(fromAssets?'返回照片与模型资产':fromPrivacy?'返回隐私设置':fromToday?'返回今日待办':'返回设置')+'">'+marks('back')+'</a><h1>任务中心</h1>'+button('刷新','media-refresh','','tiny')+'</header><small data-m47-synced></small>'+
 '<div class="m47-filters" aria-label="任务状态">'+groups.map(([k,n])=>'<a class="'+(x===k?'on':'')+'" '+(x===k?'aria-current="page"':'')+' href="'+tx(filterURL(source,'status',k))+'">'+n+' <span>'+scope.filter(j=>taskStatus(j,k)).length+'</span></a>').join('')+'</div>'+
  '<div class="m47-types">'+tabs(source,'type',[['','全部类型'],['photo-check','照片核对'],['template-input','3D 素材'],['garment-ai','衣物贴图']])+'</div>'+
 (moved?'<section class="m47-filter-notice" role="status"><p>刚查看的任务现为「'+tx(label[moved.status]||'已更新')+'」，不在当前筛选中。</p>'+link('查看任务现在的位置',movedRoute,'tiny')+'</section>':'')+
 (result.map(j=>{
  const target=one(j.kind,j.target),intent=j.status==='needs_review'?(j.canManage?'去确认':'查看详情'):j.status==='succeeded'?'查看结果':j.status==='failed'?'查看问题':['queued','running','cancel_requested'].includes(j.status)?'查看进度':'查看详情';
  const anchor=taskRowId(j.id),returned=!!anchor&&u.hash==='#'+anchor;
  const moment=taskMoment[j.status]||'更新';
  const source=j.kind==='drafts'?(target?.kind==='books'?'图书草稿':target?.kind==='garments'?'衣物草稿':''):j.kind==='garments'?'衣柜衣物':'';
  // Do not show a new or unrelated photo as evidence for an old task.
  const thumbnail=j.status==='cancelled'||j.currentThumbnail===false?'':cover(target?.photo);
  return '<a class="m47-task'+(returned?' m47-returned':'')+'" data-task-state="'+tx(j.status)+'"'+(anchor?' id="'+tx(anchor)+'"':'')+' href="'+tx(go(j))+'"><span class="m47-art">'+(thumbnail||marks(j.type==='template-input'?'stage':'camera'))+'</span><div><h3>'+tx(titles[j.type]||'素材任务')+' · '+tx(taskName(j))+'</h3><p>'+tx(j.step)+'</p>'+(j.status==='running'?'<span class="m47-task-activity" aria-hidden="true"></span>':'')+
   '<small class="m47-task-moment">'+(source?source+' · ':'')+moment+'：<time datetime="'+tx(j.updated)+'">'+stamp(j.updated)+'</time></small></div><span class="m47-status">'+statePill(j,taskGlyph(taskStatusGlyph[j.status]||'timer'))+'<span class="m47-intent">'+intent+' '+marks('chevron-right')+'</span></span></a>';
 }).join('')||
 '<section class="m47-empty"><img width="78" src="/assets/ui/ui-state-empty-tasks.svg" alt=""><h2>这里没有对应的任务</h2>'+
 (showOther?'<div class="m47-intake-options">'+link(scope.length&&t?'查看该类型的全部任务':'查看全部任务',reset.pathname+reset.search,'tiny m47-clear-empty')+'</div>':
 role==='viewer'?link('查看衣柜','/wardrobe','tiny'):'<div class="m47-intake-options">'+link('拍照录入衣物',intake('/wardrobe/items/new'),'tiny')+link('录入图书',intake('/books/new'),'tiny')+'</div>')+'</section>')+
 '<footer class="m47-footer"><p class="m47-note">离开页面后，任务仍会继续。</p><div class="m47-footer-privacy">'+art('m47-footer-whale-original')+
  '<span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3 20 6v5c0 4-3 7-8 10-5-3-8-6-8-10V6zM9 12l2 2 4-4"/></svg>只显示当前小屋允许查看的任务。</span></div><p class="m47-note">直接下载不进入队列。</p></footer>';
}
const taskGlyph=(n)=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${{
 list:'<path d="M7 6h13M7 12h13M7 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
 coat:'<path d="M8 4h8l5 4-2 6-3-2 1 8H7l1-8-3 2-2-6zM9 4c0 4 6 4 6 0m-3 5v11"/>',
 timer:'<circle cx="12" cy="13" r="8"/><path d="M12 8v5l3 2M10 2h4m-2 0v3"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 3 4 4-3 6 6M16 8h.01"/>',
 cube:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5 12 12l8-4.5M12 12v9"/>',
 tick:'<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.3 2.3 4.7-5.2"/>',
 attention:'<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16h.01"/>',
 pulse:'<circle cx="12" cy="12" r="8" stroke-dasharray="2 4"/>',
 cross:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
 back:'<path d="m14 6-6 6 6 6"/>'
}[n]||''}</svg>`;
function taskHeader(to='/tasks'){
 return `<div class="m13-house"><img src="/assets/decorations/decoration-whale.svg" alt="">小鲸成长屋<span aria-hidden="true">♡</span></div>
 <header class="m13-title">${link(taskGlyph('back')+'<span class="m13-sr">返回</span>',to,'m13-back')}<h1>处理任务</h1>${link(taskGlyph('list')+'全部任务','/tasks','m13-all')}</header>`;
}
export const taskLoading=(message='')=>taskHeader()+(message?'<p data-media-error class="notice">'+message+'</p>':'<p class="notice" role="status">正在读取任务…</p>');
const recognizesGarment=j=>j.type==='photo-check'&&j.kind==='drafts'&&j.draftKind==='garments'&&j.recognize===true;
const suggestionLabels={name:'名称',category:'类别',color:'颜色',size:'尺码',season:'季节',material:'材质',weight:'厚薄',pattern:'图案',notes:'备注'};
function suggestionPanel(values){
 const rows=Object.entries(suggestionLabels).flatMap(([key,label])=>{
  const value=values?.[key];
  return typeof value==='string'&&value.trim()?`<li data-suggestion="${key}"><b>${label}</b> ${tx(value.trim())}</li>`:[];
 });
 return rows.length?`<div data-m13-suggestions><h3 class="m13-tag">${taskGlyph('coat')}识别建议</h3><ul>${rows.join('')}</ul></div>`:'';
}
function timeline(j){
 const e=j.events||[],state=j.status;
 const fresh=e.slice(Math.max(0,e.findLastIndex(x=>x.status==='queued')));
 const running=fresh.some(x=>x.status==='running'),found=fresh.some(x=>x.status==='needs_review'||x.status==='succeeded');
 const stopped=state==='cancelled'||state==='cancel_requested'||state==='failed';
 const waiting=stopped?'未完成':'未开始';
 const stages=[
  ['加入本地队列',state==='queued'?'排队中':'已完成'],
  ['核对原图',found?'已完成':state==='running'?'处理中':running&&stopped?label[state]:waiting],
  [recognizesGarment(j)?'识别衣物字段':'检查素材结果',found?'已完成':state==='running'?'等待核对':waiting],
  ['人工确认',state==='succeeded'?'已完成':state==='needs_review'?'待确认':waiting]
 ];
 return `<section class="m13-card m13-timeline">
 <h2 class="m13-tag">${taskGlyph('timer')}任务处理阶段</h2><ol>${stages.map(([name,status])=>`<li data-step-state="${status==='已完成'?'done':['待确认','处理中','排队中','正在取消'].includes(status)?'active':'waiting'}"><span class="m13-dot" aria-hidden="true">${status==='已完成'?'✓':''}</span><div><b>${name}</b><small>${status}</small></div></li>`).join('')}</ol>
 ${e.length?`<details class="m13-events"><summary>查看处理记录</summary><ul>${e.map(x=>`<li><b>${tx(label[x.status]||'状态更新')}</b> ${tx(x.step)}<time datetime="${tx(x.at)}">${stamp(x.at)}</time></li>`).join('')}</ul></details>`:''}</section>`;
}
function task(j,role,u){
 const id=encodeURIComponent(j.target);
 const book=j.kind==='drafts'&&j.draftKind==='books';
 const target=j.targetAvailable?(book?bookDraftContinuationLink('/books/drafts/'+id+'/matches',u.searchParams,one('drafts',j.target)):
  j.kind==='drafts'?garmentEditorURL(false,j.target,u.searchParams):wardrobeOriginURL('/wardrobe/items/'+id,u.searchParams)):null;
 const generated=j.type==='garment-ai';
 const edit=j.canManage,processing=['queued','running'].includes(j.status),review=j.status==='needs_review'&&j.inputsCurrent,reviewed=j.status==='succeeded'&&j.inputsCurrent,tpl=generated||j.type==='template-input';
 const ready=review||reviewed;
 const recognize=recognizesGarment(j);
 const suggestions=recognize&&ready&&target&&role!=='viewer'?suggestionPanel(j.suggestions):'';
 const reviewURL=suggestions||j.build&&ready&&target&&role!=='viewer'?new URL(target,u.origin):null;
 if(reviewURL)reviewURL.searchParams.set('recognition',j.id);
 const modelURL=new URL(wardrobeOriginURL('/wardrobe/items/'+id+'/model',u.searchParams),u.origin);
 modelURL.searchParams.set('mode',generated?'review':'configure');
 if(generated)modelURL.searchParams.set('versionId',j.id);
 const pins=j.pins.map(x=>{const name=x.slot==='photo'?(book?'封面':'正面'):x.label;
  return `<figure>${cover(x.preview,name)}<figcaption>${tx(name)}</figcaption>${role==='admin'?'<a download class="m13-original" href="'+tx(x.preview.replace('/preview','/source'))+'">下载原图</a>':''}</figure>`;}).join('');
 const fallback=j.status==='cancelled'?'已停止，不会继续处理或发布结果。':j.status==='cancel_requested'?'已请求取消，需等任务显示「已取消」。':j.status==='failed'?'本次没有得到可确认的结果。':j.status==='succeeded'?'这是已完成的历史核对，不需要等待。':'任务在本地运行，完成后可回来查看。';
 const labelPrimary=generated?'查看 3D 贴图版本':tpl?'查看并配置模板':j.kind==='drafts'?'继续手动填写':'返回衣物详情';
 const primary=reviewURL?link(taskGlyph('tick')+(j.build?'查看 3D 并确认入库':'核对识别字段'),reviewURL.pathname+reviewURL.search,'primary m13-primary')+(j.build?'':link('继续手动填写',target,'m13-secondary')):
   tpl&&target&&ready&&(!generated||role!=='viewer')?link(taskGlyph('tick')+labelPrimary,modelURL.pathname+modelURL.search,'primary m13-primary'):
   target?link(taskGlyph('tick')+(book?'继续确认书目':j.kind==='drafts'?'继续手动填写':'返回衣物详情'),target,'primary m13-primary'):'';
 const listBack=taskReturn(u,j),returnPath=listBack||taskDraftBack(u,j);
 const captureOrigin=u.searchParams.getAll('fromBookCapture'),garmentOrigin=u.searchParams.getAll('fromGarmentCapture');
 const draft=j.kind==='drafts'&&j.type==='photo-check'&&j.targetAvailable?one('drafts',j.target):null;
 const captureBack=book&&draft?.kind==='books'&&captureOrigin.length===1&&captureOrigin[0]==='1'?
  bookDraftContinuationLink('/books/new?draftId='+id,u.searchParams,draft):
  !book&&draft?.kind==='garments'&&garmentOrigin.length===1&&garmentSlots.some(([slot])=>slot===garmentOrigin[0])?
   captureURL(u.searchParams,{draftId:j.target,slot:garmentOrigin[0]}):'';
 const recheck=edit&&draft&&j.addedDraftPhoto===true&&!j.inputsCurrent?
  book?bookDraftContinuationLink('/books/new?draftId='+id,u.searchParams,draft):
   captureURL(u.searchParams,{draftId:j.target,slot:captureBack?garmentOrigin[0]:'photo'}):'';
 const guidance=j.build&&ready?'请核对 3D 和衣物信息，确认后一起入库。':suggestions?'识别建议供参考，请逐项核对后保存。':
  recognize&&!j.inputsCurrent&&j.targetAvailable&&['needs_review','succeeded'].includes(j.status)?'原照片或草稿已变化，请重新识别或手动填写。':
  recognize&&processing?'识别完成后可在这里核对建议，也可以先手动填写。':
  recognize&&j.status==='failed'?'这次未能识别衣物，可继续手动填写。':
  !ready?fallback:generated?'请由编辑成员检查正背贴图、版型和颜色，确认后才会用于试穿。':
  tpl?'这里只核对素材，不会生成新网格或自动启用模型。':book?'这里只核对照片；请返回确认书名、ISBN 和版本。':
  recognize?'没有可用的识别建议，请手动核对衣物资料。':'本次仅核对照片。拍过标签时，可在确认页尝试本机读取尺码。';
 return taskHeader(listBack||captureBack||returnPath||target||'/tasks')+
 `<div class="m13-sync"><small data-m13-synced>尚未收到同步确认</small>${button('刷新状态','media-refresh','','tiny')}</div>`+
  `<section class="m13-card m13-source"><div class="m13-banner">${taskGlyph(tpl?'coat':'image')}<div><h2>${generated?'3D 衣物贴图':tpl?'衣物 3D 素材核对':recognize?'衣物识别':'照片核对'}</h2><small>${tx(j.targetAvailable?taskName(j):'原记录已不可用')}</small></div>${statePill(j)}<img src="/assets/decorations/decoration-cloud.svg" alt=""></div>
 <div class="m13-source-body"><h3 class="m13-tag">${taskGlyph('image')}原素材</h3>
 ${j.pins.length?`<div class="m13-inputs"><div class="m13-pins">${pins}</div>${j.base?`<div class="m13-base">${taskGlyph('cube')}<span>固定宝宝底模<strong>${tx(j.base)}</strong></span></div>`:''}</div>`:
 `<p class="m13-note">${j.status==='cancelled'?'任务已停止，此处不再展示原素材。':'此任务暂无可展示的照片。'}</p>`}
 <p class="m13-update"><time datetime="${tx(j.updated)}">更新于 ${stamp(j.updated)}</time></p></div></section>
 ${timeline(j)}
 <section class="m13-card m13-result"><h2 class="m13-tag">${taskGlyph('cube')}处理结果</h2>
  <div class="m13-result-panel">${taskGlyph(tpl?'cube':'image')}<div><b>${suggestions?'衣物识别完成':ready?(tpl?'正背原图已核对':'照片已核对'):(label[j.status]||'状态待刷新')}</b><p role="status">${tx(j.step)}</p>${!j.inputsCurrent&&j.status==='succeeded'?'<small>这次结果仅供查阅，不再对应当前记录。</small>':''}</div></div>
  ${suggestions}<p class="m13-caution">${guidance}</p>
 ${!target?'<p class="m13-note">原记录已不可用，不能继续填写或发布此任务。</p>':''}</section>
 <div class="m13-actions">${recheck?link(taskGlyph('image')+'回拍照页重新核对',recheck,'primary m13-primary m13-recheck')+
  (target?link(book?'继续确认书目':'继续手动填写',target,'m13-secondary'):''):primary}
 ${tpl&&target&&ready?link('返回衣物详情',target,'m13-secondary'):''}
 ${edit&&processing?button('请求取消','media-cancel',j.id,'danger m13-secondary'):''}
 ${edit&&j.status==='failed'&&j.inputsCurrent?button('重试','media-retry',j.id,'m13-secondary'):''}
   ${edit&&review&&!generated&&!j.build?button('确认素材核对完成','media-confirm',j.id,'m13-secondary'):''}
 ${link(taskGlyph('timer')+'稍后处理',returnPath||'/tasks','m13-secondary')}
 <p class="m13-note">离开页面后仍可返回查看</p>${tpl?'':'<img class="m13-corner-art left" src="/assets/decorations/m13-task-left-original.webp" alt=""><img class="m13-corner-art right" src="/assets/decorations/m13-task-right-original.webp" alt="">'}</div>`;
}
export function mediaView(c,data,role){
 if(c.page.id==='M46')return assets(data,c.url);
 if(c.page.id==='M47')return tasks(data,c.url,role);
 return task(data,role,c.url);
}
export async function loadMedia(c,signal){
 return info(c.page.id==='M55'?'models/'+encodeURIComponent(c.id):c.page.id==='M46'?'media':c.page.id==='M13'?'jobs/'+encodeURIComponent(c.id):'jobs',undefined,signal);
}
export function mediaCleanupTasks(photos){
 const impacted=[...new Map(photos.flatMap(p=>(p.cleanupTasks||[]).map(j=>[j.id,j]))).values()];
 return '<section data-m46-task-impact><h3>会停止的任务 · '+impacted.length+' 项</h3>'+
  (impacted.length?'<ul>'+impacted.map(j=>'<li>'+tx(titles[j.type]||'素材任务')+(j.name?' · '+tx(j.name):'')+'</li>').join('')+'</ul>':'<p>没有未完成任务依赖所选照片。</p>')+'</section>';
}
export function assetPanel(x,origin){
 return `<div class="media-current">${cover(x.preview,'当前预览')}</div><p>原图 ${kb(x.bytes)} · 预览 ${kb(x.previewBytes)} · ${tx(x.mime)}</p><p>保存于 <time datetime="${tx(x.created)}">${stamp(x.created)}</time></p>
 <a class="btn" download href="${tx(x.preview.replace('/preview','/source'))}">下载原图（可能含原始拍摄信息）</a>
 <h3>删除会影响</h3>${x.owners.length?`<ul>${x.owners.map(o=>{const href=assetLink(o),name=tx(o.name||'未命名记录');return `<li>${tx(assetKinds[o.kind]||o.kind)} · ${href?link(name,assetRecordSource(href,origin,x.id),'tiny m46-asset-owner-link'):name}</li>`;}).join('')}</ul><small>以上引用会清除，衣物、图书和其他字段仍保留。</small>`:'<p>没有已保存记录引用此照片。</p>'}
 ${mediaCleanupTasks([x])}<small>清理照片不会删除内置模板。</small>
 ${button('查看这张照片的清理范围','media-remove',x.id,'danger')}`;
}
