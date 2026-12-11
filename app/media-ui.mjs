import {tx,pic,one} from './store.mjs';

const label={queued:'排队中',running:'运行中',needs_review:'待确认',succeeded:'已完成',failed:'失败',cancel_requested:'正在取消',cancelled:'已取消'};
const titles={'template-input':'3D 衣物素材核对','photo-check':'照片核对'};
const assetKinds={garments:'衣物',books:'图书',drafts:'草稿',outfits:'搭配',wear:'穿着记录',reading:'共读',observations:'家长观察'};
const button=(name,action,id='',cls='')=>`<button type="button" class="btn ${cls}" data-action="${action}" data-value="${tx(id)}">${name}</button>`;
const link=(name,url,cls='')=>`<a href="${tx(url)}" class="btn ${cls}">${name}</a>`;
const stamp=s=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(new Date(s));
const kb=n=>n<1024*1024?Math.round(n/1024)+' KB':(n/1024/1024).toFixed(1)+' MB';
export const isMedia=c=>['M13','M46','M47','M55'].includes(c.page?.id);
export async function info(path,data,signal){
 const r=await fetch('/api/'+path,data===undefined?{signal}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 const x=await r.json();if(!r.ok)throw Error(x.error);return x;
}
export async function storeImage(source,preview){
 const head=new DataView(new ArrayBuffer(4));head.setUint32(0,preview.size);
 const r=await fetch('/api/media',{method:'POST',body:new Blob([head.buffer,preview,source],{type:'application/octet-stream'})});
 const x=await r.json();if(!r.ok)throw Error(x.error);return x.preview;
}
const cover=(url,alt='')=>pic(url)?`<img src="${pic(url)}" alt="${tx(alt)}" loading="lazy">`:'';
const taskName=j=>one(j.kind,j.target)?.name||'家庭素材';
const statePill=j=>`<span class="media-pill media-${tx(j.status)}">${label[j.status]||'状态待刷新'}</span>`;
const title=(s,action='')=>`<div class="line between"><h1 class="heading">${s}</h1>${action}</div>`;
const groups=[['','全部'],['active','运行中'],['needs_review','待确认'],['failed','失败'],['done','已结束']];
function filterURL(u,name,v){const x=new URLSearchParams(u.search);v?x.set(name,v):x.delete(name);return u.pathname+(x.size?'?'+x:'');}
function tabs(u,k,choices){return `<div class="chips">${choices.map(([x,n])=>`<a class="chip ${(u.searchParams.get(k)||'')===x?'on':''}" href="${tx(filterURL(u,k,x))}">${n}</a>`).join('')}</div>`;}
function assets(list,u){
 const type=u.searchParams.get('type')||'',owner=u.searchParams.get('ownerId'),view=list.filter(x=>!owner||x.owners.some(o=>o.id===owner));
 return title('照片与模型资产')+
  `<div class="media-banner"><img src="/assets/decorations/prop-whale-plush.webp" alt=""><div><b>本小屋的珍贵资料</b><small>${list.length} 份原图 · 预览单独保存</small></div></div>`+
  tabs(u,'type',[['','全部'],['photo','照片'],['avatar','宝宝模型'],['garment3d','衣物模型']])+((!type||['all','photo'].includes(type))?
   `<div class="notice">原图与预览分开保存。旧录入只有缩略图，不会被当作原图。</div>`+
   (view.length?'<div class="media-grid">'+view.map(x=>`<section class="item media-asset">${cover(x.preview)}<div class="grow"><h3>${tx(x.owners.find(o=>o.name)?.name||'未关联照片')}</h3><small>原图 ${kb(x.bytes)} · 预览 ${kb(x.previewBytes)}</small><small>${x.owners.length} 条关联 · ${stamp(x.created)}</small></div>${button('详情','media-asset',x.id,'tiny')}</section>`).join('')+'</div>':'<section class="card empty">还没有保存独立原图</section>'):'')+
  (['avatar','garment3d'].includes(type)?`<section class="card stack"><h2>${type==='avatar'?'通用宝宝底模':'仓库衣物模板'}</h2><p>内置资源不计入家庭照片，也不会被照片清理删除。</p>${link('查看仓库模板','/try-on','tiny')}</section>`:'')+
  '<p class="caption">清理后当前小屋不能再访问原图与预览。部署方手工备份需独立按保留规则清理。</p>';
}
function tasks(rows,u){
 const x=u.searchParams.get('status')||'',t=u.searchParams.get('type')||'';
 const show=j=>(!t||j.type===t)&&(!x||x===j.status||x==='active'&&['queued','running','cancel_requested'].includes(j.status)||x==='done'&&['cancelled','succeeded'].includes(j.status));
 return title('后台任务',button('刷新','media-refresh','','tiny'))+tabs(u,'status',groups)+tabs(u,'type',[['','全部类型'],['photo-check','照片核对'],['template-input','3D 衣物素材']])+
 (rows.filter(show).map(j=>`<a class="item media-task" href="/tasks/${tx(j.id)}"><div class="grow"><h3>${titles[j.type]} · ${tx(taskName(j))}</h3><small>${tx(j.step)}</small><small>${stamp(j.updated)}</small></div>${statePill(j)}<span class="arrow">›</span></a>`).join('')||
  `<section class="card empty"><img width="90" src="/assets/ui/ui-state-empty-tasks.svg" alt=""><h2>这里没有对应的任务</h2>${link('拍照录入','/wardrobe/items/new','tiny')}</section>`);
}
function task(j,role){
 const edit=j.canManage;
 const to=j.kind==='drafts'?'/wardrobe/drafts/'+j.target+'/review':'/wardrobe/items/'+j.target;
 return title('生成与处理任务',link('全部任务','/tasks','tiny'))+
  `<section class="card stack media-summary"><div class="line between"><h2>${titles[j.type]}</h2>${statePill(j)}</div><b>${tx(taskName(j))}</b><p>${tx(j.step)}</p><small>更新于 ${stamp(j.updated)}</small>${j.base?'<small>固定宝宝底模：'+tx(j.base)+'</small>':''}</section>`+
  (j.events?.length?`<section class="card stack"><h2>任务处理进度</h2><ol class="media-steps">${j.events.map(x=>`<li><strong>${label[x.status]}</strong><small>${tx(x.step)}</small></li>`).join('')}</ol></section>`:'')+
  (j.pins.length?`<section class="card stack"><h2>本次固定的照片</h2><div class="media-pin">${j.pins.map(x=>`<div>${cover(x.preview,x.label)}<b>${tx(x.label)}</b><small>快照 ${tx(x.sha.slice(0,9))}</small>${role==='admin'?'<a download class="btn tiny" href="'+tx(x.preview.replace('/preview','/source'))+'">下载原图</a>':''}</div>`).join('')}</div></section>`:'')+
  (edit&&['queued','running'].includes(j.status)?button('请求取消','media-cancel',j.id,'danger'):edit&&j.status==='failed'?button('重试','media-retry',j.id,'primary'):
   ['needs_review','succeeded'].includes(j.status)?`<div class="stack">${link(j.kind==='drafts'?'去手动确认衣物':'打开衣物详情',to,'primary')}${j.type==='template-input'?link('去配置并验收 3D 衣物','/wardrobe/items/'+encodeURIComponent(j.target)+'/model?mode=configure','')+'<small>原图核对不是生成新网格，不影响当前试穿。</small>':''}${edit&&j.status==='needs_review'?button('确认素材核对完成','media-confirm',j.id,'tiny'):''}</div>`:'');
}
export function mediaView(c,data,role){
 if(c.page.id==='M46')return assets(data,c.url);
 if(c.page.id==='M47')return tasks(data,c.url);
 return task(data,role);
}
export async function loadMedia(c,signal){
 return info(c.page.id==='M55'?'models/'+encodeURIComponent(c.id):c.page.id==='M46'?'media':c.page.id==='M13'?'jobs/'+encodeURIComponent(c.id):'jobs',undefined,signal);
}
export function assetPanel(x){
 return `<div class="media-current">${cover(x.preview,'当前预览')}</div><p>原图 ${kb(x.bytes)} · 预览 ${kb(x.previewBytes)} · ${tx(x.mime)}</p>
 <a class="btn" download href="${tx(x.preview.replace('/preview','/source'))}">下载原图（可能含原始拍摄信息）</a>
 <h3>删除会影响</h3>${x.owners.length?`<ul>${x.owners.map(o=>`<li>${tx(assetKinds[o.kind]||o.kind)} · ${tx(o.name||'未命名记录')}</li>`).join('')}</ul><small>以上引用会清除，衣物、图书和其他字段仍保留。</small>`:'<p>没有已保存记录引用此照片。</p>'}
 <small>依赖这张原图的未完成任务会失效；不会自动影响仓库内置模板。</small>
 ${button('解除引用并清理原图和预览','media-remove',x.id,'danger')}`;
}
