import {init,save,remove,list,one,state,A,tx,day,uid} from './store.mjs';
import {candidates,isbnKey,normText} from './books.mjs';
import {view,icon,btn,control} from './views.mjs';

const app=document.querySelector('#app'), sheet=document.querySelector('#sheet'), notice=document.querySelector('#notice');
const manifest=await fetch('/api/pages').then(r=>r.json());
let context,stage,stageToken=0,slot='photo',photos={},noticeTimer;
const tabs=[['today','今日','/today'],['wardrobe','衣柜','/wardrobe'],['bookshelf','书架','/bookshelf'],['growth','成长','/growth'],['spending','花费','/spending']];
const routes=manifest.pages.flatMap(page=>page.routes.map(path=>({page,path,bits:path.split('/').slice(1)}))).sort((a,b)=>b.bits.filter(x=>!x.startsWith(':')).length-a.bits.filter(x=>!x.startsWith(':')).length);
function match(u){
 const bits=u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
 for(const r of routes){if(bits.length!==r.bits.length)continue;const p={};if(r.bits.every((t,i)=>t.startsWith(':')?(p[t.slice(1)]=bits[i],true):t===bits[i]))return {page:r.page,path:r.path,params:p,id:Object.values(p)[0],url:u};}
 return {page:manifest.pages.find(x=>x.id==='M51'),url:u};
}
function tab(path){return /^(\/wardrobe|\/try-on|\/outfits|\/wear-logs)/.test(path)?'wardrobe':/^(\/book|\/reading|\/catalog)/.test(path)?'bookshelf':path.startsWith('/growth')?'growth':path.startsWith('/spending')?'spending':'today';}
function pop(s){notice.textContent=s;notice.classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice.classList.remove('show'),3000);}
function go(href,{replace=false}={}){
 const to=new URL(href,location.href);if(to.origin!==location.origin)return;
 history[replace?'replaceState':'pushState']({internal:true},'',to.pathname+to.search);
 render(true);
}
function brand(){return `<a class="brand" href="/today"><img src="${A}brand/mark-light.svg" alt=""><span>小鲸成长屋<small>把小日子收进小屋</small></span></a>`;}
function render(scroll=false){
 if(location.pathname==='/'){history.replaceState({},'','/today');}
 context=match(new URL(location.href));stage?.dispose();stage=null;stageToken++;
 if(sheet.open)sheet.close();
 const active=tab(location.pathname),top=['M01','M02','M03','M04','M05','M08'].includes(context.page?.id),user=state.settings;
 slot='photo';photos={};
 document.title=(context.page?.name||'小屋')+' · 小鲸成长屋';
 app.innerHTML=`<header class="apphead">${top?brand():`<button class="back" type="button" data-action="back" aria-label="返回">‹</button>${brand()}`}<span class="grow"></span>
 ${user.demo!==false?'<a class="demo" href="/settings/preferences">演示数据</a>':''}
 <a class="iconbtn" href="/settings" aria-label="设置">${context.page?.id==='M01'?'<img class="avatar" src="'+A+'samples/avatars/sample-avatar-toddler-thumb.webp" alt="">':icon('settings')}</a></header>
 <main>${view(context)}</main><nav aria-label="主要页面">${tabs.map(([n,name,href])=>`<a class="${active===n?'on':''}" href="${href}" ${active===n?'aria-current="page"':''}><img src="${A}icons/nav-${n}-${active===n?'active':'outline'}.svg" alt="">${name}</a>`).join('')}</nav>`;
 if(scroll)scrollTo(0,0);
}
window.addEventListener('popstate',()=>render(true));
function modal(title,body){
 sheet.innerHTML=`<div class="line between"><h2>${title}</h2>${control('关闭','close','','tiny')}</div><div class="stack">${body}</div>`;
 if(!sheet.open)sheet.showModal();
}
async function imageFile(file){
 if(!file?.type?.startsWith('image/'))throw Error('请选择图像文件');
 if(file.size>20*1024*1024)throw Error('请选 20 MB 以内的照片');
 const map=await createImageBitmap(file);const cv=document.createElement('canvas'),s=Math.min(1,1080/Math.max(map.width,map.height));
 cv.width=Math.round(map.width*s);cv.height=Math.round(map.height*s);cv.getContext('2d').drawImage(map,0,0,cv.width,cv.height);map.close();return cv.toDataURL('image/jpeg',.82);
}
function showPhoto(){const f=document.querySelector('#photo-frame');if(f&&photos[slot]){f.textContent='';const i=document.createElement('img');i.src=photos[slot];i.alt='当前录入照片';f.append(i);}else if(f){f.textContent='还没有这一面的照片';}}
document.addEventListener('change',async e=>{
 if(!e.target.matches('[data-photo]'))return;
 try{const f=e.target.files[0];if(!f)return;const current=slot;photos[current]=await imageFile(f);if(slot===current)showPhoto();pop('照片已添加');}catch(e){pop(e.message||'照片格式暂不支持');}
});
async function click(e){
 const link=e.target.closest('a[href]');
 if(link&&link.origin===location.origin&&!link.download&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){e.preventDefault();go(link.href);return;}
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,v=b.dataset.value;
 switch(a){
  case 'back':if(history.state?.internal)history.back();else go('/today');break;
  case 'close':sheet.close();break;
  case 'care':modal('更新洗护状态',['可穿','待洗','晾晒','收纳'].map(s=>control(s,'set-care',v+':'+s)).join(''));break;
  case 'set-care':{const [id,s]=v.split(':');const g=one('garments',id);if(g)await save('garments',{...g,care:s});pop('洗护状态已更新');render();break;}
  case 'archive':case 'restore':case 'delete':{
   const [kind,id]=v.split(':');const x=one(kind,id)||list(kind,{archive:true}).find(k=>k.id===id);if(!x)return;
   if(a==='delete'){if(!confirm('确定删除这条记录？'))return;await remove(kind,x);}
   else await save(kind,{...x,archived:a==='archive'});
   if(a==='restore'){render();pop('已恢复');}else {go(kind==='garments'?'/wardrobe':kind==='books'?'/bookshelf':kind==='reading'?'/reading-logs':'/spending');pop(a==='archive'?'已归档，可在收藏箱恢复':'已删除');}break;
  }
  case 'capture-slot':
   if(v==='manual'){await draft('books');break;}
   if(v==='isbn'){modal('输入 ISBN','<form class="stack" data-form="isbn"><label class="field">ISBN<input name="isbn" type="text" inputmode="numeric" required placeholder="输入背面条形码数字"></label><button class="btn primary">使用 ISBN</button></form>');break;}
   slot=v;document.querySelectorAll('[data-action=capture-slot]').forEach(x=>x.classList.toggle('on',v===x.dataset.value));showPhoto();break;
  case 'capture-review':case 'capture-manual':
   if(a==='capture-review'&&v==='books'){await draft(v,{},'matches');break;}
   if(a==='capture-review')pop('尚未连接识别服务，先手动确认。');await draft(v);break;
  case 'select-edition': {
   const [did,bid]=v.split(':'),d=one('drafts',did),book=one('books',bid);
   if(d?.kind!=='books'||!book)throw Error('书目候选已经不可用');
   const fields=['name','author','translator','publisher','edition','isbn','language','tag','toc','summary','medium','minMonths','maxMonths'];
   const patch=Object.fromEntries(fields.filter(k=>book[k]!=null).map(k=>[k,book[k]]));
   await save('drafts',{...d,...patch,photo:d.photo||book.photo,chosenFrom:book.id});
   go('/books/drafts/'+did+'/review');break;
  }
  case 'set-remove':{
   const [id,index]=v.split(':'),b=one('books',id),i=Number(index);
   if(!b?.members?.[i])return;
   if(!confirm('只解除套装关系，保留这本藏书和购买记录？'))return;
   await save('books',{...b,members:b.members.filter((_,j)=>j!==i)});render();pop('已解除册目关系');break;
  }
  case 'exclude-pick':{
   const b=one('books',v);if(!b)return;
   await save('books',{...b,exclude:true});render();pop('不再把这册加入家中推荐');break;
  }
  case 'wishlist-book':{
   const b=one('books',v);if(!b)return;
   await addWish(b);pop('已加入想读，不影响库存');break;
  }
  case 'wishlist-intake':{
   const w=one('wishlist',v);if(!w)return;
   const old=list('drafts').find(x=>x.kind==='books'&&x.wishlistId===v);
   if(old){go('/books/drafts/'+old.id+'/review');return;}
   await draft('books',{name:w.name,isbn:w.isbn||'',tag:w.tag,photo:w.photo,wishlistId:v});break;
  }
  case 'wishlist-remove':{
   const w=one('wishlist',v);if(!w||!confirm('从想读清单移除？藏书不受影响。'))return;
   await remove('wishlist',w);render();break;
  }
  case 'open-stage': {
   if(stage)return;const anchor=document.querySelector('#tryon-stage');if(!anchor)return;
   const opt=JSON.parse(anchor.dataset.models);if(!opt.length){pop('当前衣服没有兼容的模板，继续使用二维预览。');return;}
   const token=++stageToken;b.disabled=true;b.textContent='正在加载…';
   try {const lib=await import('./stage.mjs');const c=await lib.createStage(anchor,opt);if(token!==stageToken||!anchor.isConnected){c.dispose();return;}stage=c;b.textContent='已打开 3D';}
   catch{if(token===stageToken){b.disabled=false;b.textContent='重试 3D';pop('3D 暂不可用，仍可换衣和记录。');}}
   break;
  }
  case 'stage-angle':if(stage)stage.angle(Number(v));else pop('先打开 3D');break;
  case 'pick-garment':modal('从衣柜换一件',list('garments').filter(x=>x.care==='可穿').map(g=>btn(tx(g.name),'/try-on?garmentId='+g.id)).join('')||'当前没有可穿衣物');break;
  case 'download':{
   const a=document.createElement('a');const href=URL.createObjectURL(new Blob([JSON.stringify(state.list,null,2)],{type:'application/json'}));a.href=href;a.download='小鲸成长屋-'+day()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);break;
  }
 }
}
document.addEventListener('click',e=>click(e).catch(x=>pop(x.message)));
async function draft(kind,extra={},step='review'){
 if(!['garments','books'].includes(kind))return;
 const d=await save('drafts',{name:kind==='books'?'新图书':'新衣物',kind,...photos,...extra,created:day()});go((kind==='books'?'/books/drafts/':'/wardrobe/drafts/')+d.id+'/'+step);
}
const cash=v=>v===''||v==null?null:Math.round(Number(v)*100);
async function addWish(x){
 const identity=isbnKey(x.isbn)||[normText(x.name),normText(x.author)].filter(Boolean).join(':');
 if(!identity)throw Error('请先填写书名');
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity)));
 const id='wish-'+Array.from(digest.slice(0,12),v=>v.toString(16).padStart(2,'0')).join('');
 const old=one('wishlist',id);
 const fields=Object.fromEntries(['name','isbn','author','tag','photo','edition','notes'].filter(k=>x[k]).map(k=>[k,x[k]]));
 return save('wishlist',{...fields,...old,id,status:old?.status||'想读'});
}
async function submitted(e){
 const f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();const data=new FormData(f),o=Object.fromEntries(data),id=f.dataset.id||null,m=f.dataset.form;
 if(m==='search'){let u=new URL(location.href);o.q.trim()?u.searchParams.set('q',o.q.trim()):u.searchParams.delete('q');go(u.pathname+u.search,{replace:true});return;}
 const button=f.querySelector('button[type=submit]')||f.querySelector('button');if(button)button.disabled=true;
 try{
  if(m==='isbn'){const x=isbnKey(o.isbn);if(!x)throw Error('ISBN 校验不通过，请检查位数和末位');await draft('books',{isbn:x},'matches');return;}
  if(m==='compare'){if(!o.left||!o.right||o.left===o.right)throw Error('请选择两本不同的图书');go('/books/compare?'+new URLSearchParams(o));return;}
  if(m==='recommend'){go('/books/recommendations?'+new URLSearchParams({...o,mode:f.dataset.mode}));return;}
  if(m==='wishlist-new'){
   if(!o.name.trim())throw Error('请输入书名');
   if(o.isbn&&!isbnKey(o.isbn))throw Error('ISBN 格式不正确，可以留空');
   await addWish({...o,name:o.name.trim(),isbn:isbnKey(o.isbn)});go('/books/wishlist',{replace:true});pop('已加入想读');return;
  }
  if(m==='set-member'){
   const set=one('books',id),linked=one('books',o.bookId);
   if(set?.format!=='set')throw Error('套装不可用');
   if(o.bookId&&(!linked||linked.format==='set'))throw Error('只能关联已有单册');
   const n=linked?.name||String(o.name).trim();
   if(!n)throw Error('请选择已有藏书，或输入册目书名');
   const ms=set.members||[];
   if(ms.some(x=>linked?x.bookId===linked.id:!x.bookId&&normText(x.name)===normText(n)))throw Error('这个册目已登记');
   if(set.setCount&&ms.length>=set.setCount)throw Error('已达到套装总册数，请先更新总册数');
   await save('books',{...set,members:[...ms,{bookId:linked?.id||null,name:n,summary:o.summary}]});render();pop('册目已保存，不另计支出');return;
  }
  if(m==='garment'||m==='book'){
   const kind=m==='book'?'books':'garments',old=one(kind,id),d=one('drafts',id);
   if(!o.name.trim())throw Error('请输入名称');
   if(m==='book'){
    if(o.isbn&&!isbnKey(o.isbn))throw Error('ISBN 格式不正确，可留空后再补');
    o.isbn=isbnKey(o.isbn);o.exclude=o.exclude==='yes';
    for(const k of ['setCount','minMonths','maxMonths'])o[k]=o[k]===''?null:Number(o[k]);
    if(o.minMonths!=null&&o.maxMonths!=null&&o.maxMonths<o.minMonths)throw Error('适龄上限不能小于起始月龄');
    if(o.format!=='set'&&old?.members?.length)throw Error('请先解除已有册目再改回单册');
    if(o.format==='set'&&o.setCount!=null&&o.setCount<(old?.members||[]).length)throw Error('总册数不能少于已登记册数');
    const evidence=candidates(list('books').filter(b=>b.id!==id),o).filter(x=>x.rank>=2);
    if(evidence.length && !confirm('本机藏书有 '+evidence.length+' 条相同或相近证据（'+evidence[0].type+'）。确认继续保存这册？'))return;
   }
   const x=await save(kind,{...d,...old,...o,id:id||uid(),name:o.name.trim(),...(m==='garment'?{price:cash(o.cost)}:{})});
   if(d?.wishlistId&&m==='book'){
    const w=one('wishlist',d.wishlistId);
    if(w)await save('wishlist',{...w,status:'已购买',ownedId:x.id});
   }
   if(d)await remove('drafts',d);go((m==='book'?(x.format==='set'?'/book-sets/':'/books/'):'/wardrobe/items/')+x.id);
  }else if(m==='reading'){
   const b=one('books',o.bookId);if(!b)throw Error('请选择一本在书架里的图书');
   const r=await save('reading',{...o,id,name:b.name,minutes:o.minutes?Number(o.minutes):null});go('/reading-logs?bookId='+encodeURIComponent(r.bookId));
  }else if(m==='observation'){await save('observations',{...o,id});go('/growth/timeline');}
  else if(m==='purchase'){
   const prev=one('purchases',id), b=one('books',prev?.bookId||context.url.searchParams.get('bookId'));
   if(b&&list('purchases').some(x=>x.id!==id&&x.bookId===b.id))throw Error('已有这册或这套的购买行，请编辑原记录');
   await save('purchases',{...prev,...o,id,bookId:b?.id||prev?.bookId,amount:o.source==='礼物'?null:cash(o.amount),gift:o.source==='礼物'});
   go(b?.format==='set'?'/book-sets/'+b.id:'/spending/transactions');
  }
  else if(m==='refund'){
   const p=one('purchases',id);if(!p||cash(o.refund)>p.amount)throw Error('退款不能超出实付金额');
   await save('purchases',{...p,refund:cash(o.refund),refundDate:o.refundDate});render();
  }else if(m==='outfit'){
   const ids=data.getAll('garmentIds');if(!ids.length)throw Error('至少选择一件衣服');
   const chosen=ids.map(v=>one('garments',v));const groups=chosen.map(x=>x.category);if(new Set(groups).size!==groups.length||groups.includes('连体衣')&&(groups.includes('上装')||groups.includes('下装')))throw Error('一套搭配不能有同槽位衣服，连体衣不能再叠上装和下装。');
   const x=await save('outfits',{...o,id,garmentIds:ids});go('/outfits/'+x.id);
  }else if(m==='wear'){await save('wear',{...one('wear',id),...o,id,garmentIds:(context.url.searchParams.get('ids')??'').split(',').filter(Boolean)});go('/wear-logs');}
  else if(m==='weather'){await save('weather',{...o,id:'home',updated:day()});go('/today');}
  else if(m==='settings'||m==='preferences'){await save('settings',{...state.settings,...o,id:'home',demo:m==='preferences'?o.demo==='yes':state.settings.demo});go('/settings');}
  pop('已保存');
 }finally{if(button.isConnected)button.disabled=false;}
}
document.addEventListener('submit',e=>submitted(e).catch(x=>pop(x.message)));
try{await init();render();}catch{app.textContent='没能载入小屋，刷新页面试试。';}
