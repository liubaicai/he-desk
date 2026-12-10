import {A,tx,list,one,state,day,pic,yuan,spend} from './store.mjs';
export const icon=n=>`<img class="icon" src="${A}icons/${n}.svg" alt="">`;
const img=(p,name='',cls='')=>pic(p)?`<img loading="lazy" class="${cls}" src="${pic(p)}" alt="${tx(name)}" decoding="async">`:'';
const media=(p,cls='')=>img(A+p,'',cls);
const arrow='<span class="arrow" aria-hidden="true">›</span>';
export const btn=(s,href,c='')=>`<a class="btn ${c}" href="${tx(href)}">${s}</a>`;
export const control=(s,action,data='',c='')=>`<button type="button" class="btn ${c}" data-action="${action}" data-value="${tx(data)}">${s}</button>`;
const card=(s,c='')=>`<section class="card ${c}">${s}</section>`;
const note=(s,to)=>to?`<a href="${tx(to)}" class="notice"><span class="grow">${s}</span>${arrow}</a>`:`<div class="notice">${s}</div>`;
const blank=(s,cta)=>card(`<div class="empty"><h2>${s}</h2>${cta??''}</div>`);
const item=(label,to,sub='',photo='',tail=arrow)=>`<a class="item" href="${tx(to)}">${photo?img(photo,'','cover'):''}<div class="grow"><h3>${tx(label)}</h3><small>${tx(sub)}</small></div>${tail}</a>`;
const plain=(title,k,href,subf)=>list(k).map(x=>item(x.name||x.title||x.date,href(x),subf?.(x)||'',x.photo)).join('')||blank(title);
const heading=(title,extra='')=>`<div class="line between titleline"><h1 class="heading">${title}</h1>${extra}</div>`;
const chip=(title,url,on)=>`<a class="chip${on?' on':''}" href="${tx(url)}">${tx(title)}</a>`;
const chips=(labels,current,q,key)=>`<div class="chips">${labels.map((n,i)=>chip(n,withQ(q,key,i?n:''),i?n===current:!current)).join('')}</div>`;
const withQ=(u,k,v)=>{let a=new URL(u);v?a.searchParams.set(k,v):a.searchParams.delete(k);return a.pathname+a.search;};
const search=(u,label)=>`<form data-form="search" role="search" class="search">${icon('search')}<input type="search" aria-label="${label}" name="q" placeholder="${label}" value="${tx(u.searchParams.get('q'))}"></form>`;
const field=(label,name,value='',type='text',others='')=>`<label class="field">${label}<input name="${name}" type="${type}" value="${tx(value)}" ${others}></label>`;
const select=(label,name,vals,v='')=>`<label class="field">${label}<select name="${name}">${vals.map(x=>Array.isArray(x)?`<option value="${tx(x[0])}" ${String(v)===String(x[0])?'selected':''}>${tx(x[1])}</option>`:`<option ${v===x?'selected':''}>${tx(x)}</option>`).join('')}</select></label>`;
const area=(l,n,v='')=>`<label class="field">${l}<textarea name="${n}" rows="3">${tx(v)}</textarea></label>`;
const form=(mode,id,body,submit='保存')=>`<form class="stack" data-form="${mode}" data-id="${tx(id||'')}">${card(`<div class="fields">${body}</div>`)}<button class="btn primary" type="submit">${submit}</button></form>`;
const date=(l,n,v)=>field(l,n,v||day(),'date');
const cats=['上装','下装','连体衣','外套','鞋袜','帽子','其他'];
const themes=['语言','认知','情绪','感官','生活','艺术'];
const fit=['合身','偏小','待复查','待长大'];
const care=['可穿','待洗','晾晒','收纳'];
const seasons=['春秋','夏季','秋冬','四季'];
const demo=()=>state.settings.demo!==false;
const pick=(arr,u,key)=>{const q=(u.searchParams.get('q')||'').trim().toLowerCase(),x=u.searchParams.get(key);return arr.filter(a=>(!x||x.toString()===a[key])&&(!q||[a.name,a.tag,a.author,a.isbn,a.size,a.category].some(s=>String(s??'').toLowerCase().includes(q))));};
const garmentURL=x=>'/wardrobe/items/'+x.id, bookURL=x=>'/books/'+x.id;
const linkRows=(rows)=>rows.map(r=>item(...r)).join('');

function today(){
 const gs=list('garments').filter(x=>x.care==='可穿'),book=list('books')[0],recent=list('reading')[0],sum=spend(list('purchases'),'month'),wea=state.weather;
 let outfit=[gs.find(x=>x.category==='上装'),gs.find(x=>x.category==='下装'),gs.find(x=>x.model==='mary-jane')].filter(Boolean);
 return `<div class="line between titleline"><h1 class="heading" style="font-size:23px">今天，也在好好长大。</h1>${btn(wea?`☀ ${tx(wea.city)} ${tx(wea.temp)}℃`:'☀ 设置天气','/weather','tiny')}</div>
 <div class="hero fullbleed">${media('samples/scenes/sample-hero-toddler.webp')}${btn('拍照录入','/wardrobe/items/new','tiny')}</div>
 ${card(`<div class="group-title"><h2>🧥 今日穿搭</h2><small>${wea?'按手填天气参考':'今日手动搭配'}</small></div>${outfit.length?`<div class="stylelist">${outfit.map(x=>`<a href="${garmentURL(x)}">${img(x.photo,x.name)}</a>`).join('')}${btn('看这套穿搭 ›','/try-on','primary tiny')}</div>`:btn('先录一件衣服','/wardrobe/items/new','tiny')}`)}
 ${card(`<div class="line">${book?img(book.photo,book.name,'cover'):''}<div class="grow"><h2>📖 今晚一起读</h2><p>${tx(book?.name||'书架还没有图书')}</p><small>${recent?'最近一次：'+tx(recent.date):'读完可以写下一句回忆'}</small></div>${btn('记录共读',book?'/reading-logs/new?bookId='+book.id:'/books/new','tiny')}</div>`,'item')}
 ${note(`<b>${list('garments').filter(x=>x.care==='待洗').length}</b> 件衣物待洗 · 衣柜提醒`,'/reminders')}
 ${item('本月净投入','/spending',yuan(sum.net))}`;
}

function closet({url:u}){
 const f=u.searchParams.get('category')||'',gs=pick(list('garments'),u,'category'),pre=gs.slice(0,9);
 return heading('宝贝的衣柜',btn('☰ 列表','/wardrobe/items'+u.search,'tiny'))+
 `<div class="spread">${card('<b>♧ 合身可穿 '+gs.filter(x=>x.care==='可穿'&&x.fit==='合身').length+' 件</b>','tint')}${card('<b>待洗 '+gs.filter(x=>x.care==='待洗').length+' 件</b>','pink')}</div>`+
 chips(['全部',...cats],f,u,'category')+
 (gs.length?`<div class="furniture wood-clothes">${media('furniture/furniture-wardrobe-mobile.webp')}<div class="taglist"><span>上装</span><span>裤裙</span><span>鞋袜</span></div><div class="closet-grid">${pre.map(x=>`<a href="${garmentURL(x)}" aria-label="${tx(x.name)}">${img(x.photo,x.name)}</a>`).join('')}</div></div>`:blank('衣柜里还没有衣服',btn('拍照录入','/wardrobe/items/new','primary')))+
 btn('查看全部 ›','/wardrobe/items'+u.search,'tiny')+
 `<div class="actions">${btn(icon('camera')+' 拍照录入','/wardrobe/items/new','primary')}${btn('去试穿','/try-on','danger')}</div>`;
}

function garmentList({url:u}){
 const gs=pick(list('garments'),u,'category').filter(x=>!u.searchParams.get('care')||x.care===u.searchParams.get('care'));
 return heading('衣物管理',btn('拍照录入','/wardrobe/items/new','primary tiny'))+search(u,'搜索名称、尺码')+chips(['全部',...cats],u.searchParams.get('category'),u,'category')+chips(['全部',...care],u.searchParams.get('care'),u,'care')+
 note('衣柜和列表使用同一批衣物。','/wardrobe'+u.search)+
 (gs.length?gs.map(x=>item(x.name,garmentURL(x),[x.category,x.season,'尺码 '+x.size,x.care].filter(Boolean).join(' · '),x.photo)).join(''):blank('没有符合条件的衣物',btn('清空筛选','/wardrobe/items','tiny')));
}

function capture(kind){
 const b=kind==='books',name=b?'录入一本书':'录入一件衣服';
 return heading(name,btn('存草稿','/drafts','tiny'))+
 `<div class="chips"><button class="chip on" data-action="capture-slot" data-value="photo">${b?'拍封面':'正面'}</button><button class="chip" data-action="capture-slot" data-value="${b?'isbn':'back'}">${b?'扫ISBN':'背面'}</button><button class="chip" data-action="capture-slot" data-value="${b?'manual':'label'}">${b?'手动输入':'标签'}</button></div>
 <div id="photo-frame" class="photo-frame"><div><h2>${b?'把完整封面放进画面':'平铺衣物，整件入镜'}</h2><small>${b?'也可以输入书名或 ISBN':'背面和标签可以稍后补拍'}</small></div></div>
 <div class="actions"><label class="btn">${icon('camera')} 拍照<input class="visuallyhidden" type="file" accept="image/*" capture="environment" data-photo></label><label class="btn danger">从相册选<input class="visuallyhidden" type="file" accept="image/*" data-photo></label></div>
 <div class="stack">${control(b?'识别这本书':'开始识别','capture-review',kind,'primary')}${control('手动录入','capture-manual',kind,'tiny')}</div>
 <p class="caption">当前为本地录入。未连接云识别服务，照片不会外发。</p>`;
}

function garmentEdit({id,url:u}){
 const e=one('garments',id)||one('drafts',id)||{};
 return heading('确认这件衣服')+`<div class="photo-pair">${e.photo?img(e.photo,e.name):'<div class="notice">尚未添加正面图</div>'}${e.back?img(e.back):'<div class="notice">背面可稍后补充</div>'}</div>`+
 note('先确认基本信息，价格与背面可稍后补。')+
 form('garment',e.id,field('名称','name',e.name,'text','required')+select('类别','category',cats,e.category)+field('颜色','color',e.color)+field('尺码','size',e.size)+select('季节','season',seasons,e.season)+select('合身','fit',fit,e.fit)+select('洗护状态','care',care,e.care)+field('实付（元，可留空）','cost',e.price==null?'':e.price/100,'number','min="0" step="0.01"')+area('备注','notes',e.notes),'✓ 确认保存');
}

function garmentDetail({id,url:u}){
 const g=one('garments',id);if(!g)return blank('这件衣物不存在或已归档',btn('回衣柜','/wardrobe'));
 const back=u.searchParams.get('side')==='back';
 return heading('衣物详情',btn('编辑',garmentURL(g)+'/edit','tiny'))+
 card(`${img(back?g.back:g.photo,g.name,'detail-image')}<h2>${tx(g.name)}</h2><div class="chips">${chip('正面',garmentURL(g),!back)}${chip('背面',garmentURL(g)+'?side=back',back)}</div>${back&&!g.back?'<small>背面尚未补拍</small>':''}<small>${tx(g.notes)}</small>`,'detail-card')+
 note(`尺码 ${tx(g.size||'待补')} · ${tx(g.fit||'待复查')} · ${tx(g.season)}`)+
 card(`<div class="line between"><strong>洗护状态 <span class="pillcount">${tx(g.care)}</span></strong>${control('更多状态','care',g.id,'tiny')}</div>`)+
 (g.model?note('此类衣物可使用 3D 模板示意','/try-on?garmentId='+g.id):note('暂无兼容模型，可继续用二维搭配'))+
 item('购买摘要','/spending/purchases/new?garmentId='+g.id,yuan(g.price))+
 `<div class="actions">${btn('去试穿','/try-on?garmentId='+g.id,'primary')}${btn('加入搭配','/outfits/new?garmentId='+g.id)}</div>`+
 control('归档衣物','archive','garments:'+g.id,'tiny');
}

function bookshelf({url:u}){
 const tag=u.searchParams.get('tag'),bs=pick(list('books'),u,'tag');const top=bs[0],reading=list('reading');
 return heading('宝贝书架',btn(icon('camera')+' 录入','/books/new','tiny'))+search(u,'搜索书名 / ISBN')+chips(['全部',...themes],tag,u,'tag')+
 (bs.length?`<div class="furniture wood-books">${media('furniture/furniture-bookshelf-mobile.webp')}<div class="shelf-grid">${bs.slice(0,6).map(b=>`<a class="shelf-book" href="${bookURL(b)}" aria-label="${tx(b.name)}">${img(b.photo,b.name)}<span>${tx(b.status||'未读')}</span></a>`).join('')}</div></div>`:blank('书架现在还空着',btn('录入一本书','/books/new','primary')))+
 (top?card(`<div class="line">${img(top.photo,top.name,'cover')}<div class="grow"><h2>继续一起读</h2><small>${tx(top.name)} · 共读 ${reading.filter(r=>r.bookId===top.id).length} 次</small></div>${btn('记录共读','/reading-logs/new?bookId='+top.id,'primary tiny')}</div>`,'item'):'')+
 note('买前查一查　拍封面、看看家里有没有','/books/check')+
 `<div class="actions">${btn('管理图书','/books'+u.search)}${btn('想读清单','/books/wishlist')}</div>`;
}

function bookList({url:u}){
 const bs=pick(list('books'),u,'tag').filter(x=>!u.searchParams.get('status')||x.status===u.searchParams.get('status'));
 return heading('图书管理',btn('录入图书','/books/new','primary tiny'))+search(u,'书名、作者或 ISBN')+chips(['全部','未读','常读','想读','借出'],u.searchParams.get('status'),u,'status')+
 (bs.length?bs.map(x=>item(x.name,bookURL(x),[x.tag,x.author,x.status].filter(Boolean).join(' · '),x.photo)).join(''):blank('没有匹配的图书',btn('清空筛选','/books','tiny')))+
 btn('买前查重','/books/check');
}

function bookEdit({id}){
 const b=one('books',id)||one('drafts',id)||{};
 return heading('确认图书信息')+(b.photo?card(img(b.photo,b.name,'detail-image')+`<h2>${tx(b.name||'新图书')}</h2><small>核对后再加入书架</small>`,'detail-card'):'')+
 form('book',b.id,field('书名','name',b.name,'text','required')+field('作者','author',b.author)+field('ISBN（选填）','isbn',b.isbn)+select('成长主题','tag',themes,b.tag)+select('阅读状态','status',['未读','常读','想读','借出'],b.status)+field('书架位置','position',b.position)+area('内容备注','notes',b.notes),'查重并保存');
}

function bookDetail({id}){
 const b=one('books',id);if(!b)return blank('这本图书不在书架中',btn('回书架','/bookshelf'));
 const r=list('reading').filter(x=>x.bookId===id);
 return heading('图书详情',btn('编辑',bookURL(b)+'/edit','tiny'))+
 card(`${img(b.photo,b.name,'detail-image')}<h2>${tx(b.name)}</h2><p>${tx(b.author||'作者待补')}</p><small>${tx(b.isbn||'无 ISBN')} · ${tx(b.status)}</small><p>${tx(b.position||'在家书架')}</p>`,'detail-card')+
 card(`<h2>已经一起读了 <strong>${r.length}</strong> 次</h2>${r.length?`<small>孩子最近喜好：${tx(r[0].mood)}</small>`:'<small>一起开始第一次吧</small>'}`,'tint')+
 (b.notes?card(`<h2>书目与备注</h2><p>${tx(b.notes)}</p>`):'')+
 `<div class="actions">${btn('记录一次共读','/reading-logs/new?bookId='+id,'primary')}${btn('查看阅读历史','/reading-logs?bookId='+id)}</div>`+control('归档图书','archive','books:'+id,'tiny');
}

function reading({id,url:u}){
 const r=one('reading',id)||{},bs=list('books');
 return heading('记录这次共读')+
 form('reading',r.id,select('选择图书','bookId',[['','请选择'],...bs.map(b=>[b.id,b.name])],r.bookId||u.searchParams.get('bookId'))+date('共读日期','date',r.date)+select('阅读进度','progress',['读了一会儿','读完了'],r.progress)+select('孩子的喜欢程度','mood',['很喜欢','喜欢','不喜欢','暂不确定'],r.mood)+field('时长（分钟）','minutes',r.minutes,'number','min="0" max="1440"')+area('当时的情景','notes',r.notes),'保存共读记录')+(r.id?control('删除这条记录','delete','reading:'+r.id,'danger tiny'):'');
}

function growth(){
 const r=list('reading'),obs=list('observations');
 const xy=[[30,38],[67,38],[27,53],[70,54],[36,68],[65,68]];
 return heading('宝贝的成长树')+
 card(`<div class="line">${img(A+'samples/avatars/sample-avatar-toddler-thumb.webp','','avatar')}<div><h3>每一次共读，都长出新叶子</h3><small>共读 ${r.length} 次　观察 ${obs.length} 条</small></div></div>`)+
 `<div class="growth-tree">${media('illustrations/illustration-growth-tree-mobile.webp')}${themes.map((t,i)=>`<a class="node ${r.some(x=>one('books',x.bookId)?.tag===t)||obs.some(x=>x.tag===t)?'':'quiet'}" href="/growth/nodes/${encodeURIComponent(t)}" style="left:${xy[i][0]}%;top:${xy[i][1]}%;transform:translate(-50%,-50%)">${t}</a>`).join('')}</div>`+
 note('成长树记录接触、尝试与观察，不评价能力或排名。')+
 `<div class="actions">${btn('添加观察','/growth/observations/new')}${btn('阅读记录','/reading-logs','primary')}</div>`+
 item('最近的成长瞬间','/growth/timeline',obs[0]?.name||r[0]?.name||'暂无记录');
}

function spending({url:u}){
 const p=u.searchParams.get('period')||'month',ps=list('purchases'),v=spend(ps,p),labels={month:'本月',year:'本年',all:'累计'},c=Math.round(v.clothes/Math.max(1,v.clothes+v.books)*100);
 return heading('花费账本',btn('导出','/settings/data','tiny'))+
 `<div class="line between"><span class="pill tiny">${p==='month'?day().slice(0,7):p==='year'?day().slice(0,4):'全部记录'}</span><div class="chips">${Object.keys(labels).map(x=>chip(labels[x],withQ(u,'period',x),x===p)).join('')}</div></div>`+
 card(`${media('decorations/prop-whale-plush.webp')}<h3>${labels[p]}净投入</h3><strong>${yuan(v.net)}</strong><p>实付 ${yuan(v.paid)}　退款 ${yuan(v.refund)}</p>`,'totals')+
 card(`<div class="line between"><div class="ring" style="--share:${Math.max(0,Math.min(100,c))}%"><b>${yuan(v.net)}</b></div><div class="named grow"><div class="line"><span>▣ 衣物</span><b>${yuan(v.clothes)}</b></div><div class="line"><span>▣ 图书</span><b>${yuan(v.books)}</b></div></div></div>`)+
 `<div class="group-title"><h2>最近购买</h2>${btn('全部流水','/spending/transactions','tiny')}</div>`+
 (ps.slice(0,3).map(x=>item(x.name,'/spending/purchases/'+x.id,x.date||'日期待补','',`<b>${x.gift?'礼物':yuan(x.amount)}</b>`)).join('')||blank('还没有任何购买记录'))+
 note(`待补价格 ${v.unknown} 件 · 礼物 ${v.gifts} 件`,'/spending/missing-prices')+
 (v.undated?note(`日期待补 ${yuan(v.undated)}，只计累计。`):'')+btn('记一笔购买','/spending/purchases/new','primary');
}

function purchaseEdit({id,url:u}){
 const e=one('purchases',id)||{},g=one('garments',u.searchParams.get('garmentId'));
 return heading('记录一笔购买')+
 form('purchase',e.id,field('物品名称','name',e.name||g?.name,'text','required')+select('类别','category',['衣物','图书'],e.category)+field('实际购买日期（可留空）','date',e.date,'date')+select('来源','source',['购买','礼物'],e.gift?'礼物':'购买')+field('实付金额（元，可留空）','amount',e.amount==null?'':e.amount/100,'number','min="0" step="0.01"')+field('购买渠道','channel',e.channel)+area('备注','notes',e.notes),'保存购买记录');
}

function purchaseDetail({id}){
 const x=one('purchases',id);if(!x)return blank('没有这笔购买记录',btn('查看全部流水','/spending/transactions'));
 return heading('购买详情',btn('编辑','/spending/purchases/'+id+'/edit','tiny'))+
 card(`<h2>${tx(x.name)}</h2><p>${x.gift?'礼物':yuan(x.amount)} · ${tx(x.date||'日期待补')}</p><small>${tx(x.channel)} ${tx(x.notes)}</small></div>`)+
 (x.amount!=null&&!x.gift?form('refund',id,field('退款金额（元）','refund',x.refund?x.refund/100:'','number','required min="0.01" step="0.01"')+date('退款日期','refundDate',x.refundDate),'保存退款'):'')+control('删除记录','delete','purchases:'+id,'tiny danger');
}

function tryon({url:u}){
 const outfitId=u.searchParams.get('outfitId'),id=u.searchParams.get('garmentId');
 if(outfitId&&id)return blank('搭配和衣物不能同时指定',btn('返回试穿舞台','/try-on'));
 const choose=one('garments',id),out=one('outfits',outfitId),ids=out?.garmentIds||[];
 const use=choose?[choose]:ids.length?ids.map(x=>one('garments',x)).filter(Boolean):demo()?list('garments').filter(g=>['demo-tshirt-peach','demo-dress-floral','demo-shoes-mary-jane'].includes(g.id)):[];
 return heading('我的衣柜',btn(icon('camera')+' 拍照','/wardrobe/items/new','tiny'))+
 `<div class="chips">${chip('衣柜','/wardrobe')}${chip('试穿','/try-on',true)}${chip('形象','/avatar')}</div>
 <div class="stage" id="tryon-stage" data-models="${tx(JSON.stringify(use.map(g=>g.model).filter(Boolean)))}">${media('samples/scenes/sample-hero-toddler.webp','fallback-stage')}<span class="pillcount stage-label" id="stage-label">二维预览</span></div>
 <div class="line between"><small id="stage-hint">照片仅用于二维预览，3D 使用模板示意。</small>${control('打开 3D','open-stage','','tiny')}</div>
 <div class="chips">${control('正面','stage-angle','0','tiny')}${control('背面','stage-angle','180','tiny')}${control('重置','stage-angle','15','tiny')}</div>
 ${card(`<h2>今日搭配</h2><div class="scene-list">${use.map(g=>`<a href="${garmentURL(g)}">${img(g.photo,g.name)}<span>${tx(g.name)}</span></a>`).join('')||'<small>先从衣柜选一件衣物</small>'}</div>`)}
 <div class="actions">${control('换一件','pick-garment')}${btn('今天穿这套','/wear-logs/new?ids='+encodeURIComponent(use.map(x=>x.id).join(',')),'primary')}</div>`;
}
function outfitEdit({id,url:u}){
 const o=one('outfits',id)||{},gs=list('garments').filter(x=>x.care==='可穿'), selected=o.garmentIds||[u.searchParams.get('garmentId')];
 return heading(o.id?'编辑搭配':'新建搭配')+form('outfit',o.id,field('搭配名称','name',o.name,'text','required')+
 gs.map(g=>`<label class="item">${img(g.photo,g.name,'cover')}<span class="grow">${tx(g.name)}</span><input type="checkbox" name="garmentIds" value="${tx(g.id)}" ${selected.includes(g.id)?'checked':''}></label>`).join('')+area('适合的场景','notes',o.notes),'保存搭配');
}
function outfit({id}){
 const o=one('outfits',id);if(!o)return blank('没找到这套搭配',btn('返回收藏','/outfits'));
 return heading(tx(o.name),btn('编辑','/outfits/'+o.id+'/edit','tiny'))+
 note(tx(o.notes||'已收藏的搭配'))+o.garmentIds.map(g=>{const x=one('garments',g);return x?item(x.name,garmentURL(x),x.care,x.photo):note('有衣物已归档');}).join('')+
 `<div class="actions">${btn('试穿','/try-on?outfitId='+o.id,'primary')}${btn('开始穿着记录','/wear-logs/new?ids='+encodeURIComponent(o.garmentIds.join(',')))}</div>`;
}
function settings(){
 return heading('设置')+card(`<div class="line">${img(A+'samples/avatars/sample-avatar-toddler-thumb.webp','','avatar')}<div><h2>${tx(state.settings.household)}</h2><small>${tx(state.settings.nickname)} · 本机资料</small></div></div>`)+linkRows([
 ['宝宝资料','/settings/children/home','昵称、出生月份'],['宝宝形象','/avatar','通用角色与换装预览'],['家庭成员','/settings/family','家庭与邀请'],['偏好与提醒','/settings/preferences','演示数据与天气入口'],['隐私与 AI 授权','/settings/privacy','本机照片不会外发'],['数据导出与备份','/settings/data','导出本地 JSON'],['后台任务','/tasks'],['录入草稿','/drafts'],['收藏箱与归档','/archive'],['帮助','/help']]);
}
function archive(){
 const x=['garments','books'].flatMap(k=>list(k,{archive:true}).map(r=>card(`<div class="line between"><b>${tx(r.name)}</b>${control('恢复','restore',k+':'+r.id,'tiny')}</div>`)));
 return heading('成长收藏箱')+(x.length?x.join(''):blank('还没有归档物品'));
}
function fallback({page}){
 if(!page||page.id==='M51')return heading('没有找到页面')+blank('这个页面暂时无法打开',btn('回今日小屋','/today','primary'));
 return heading(tx(page.name))+note('此页面已按规格登记，功能尚未接入。')+
 card(`<h2>待实现功能</h2><ul>${page.features.map(f=>`<li>${tx(f)}</li>`).join('')}</ul></div>`)+btn('回今日小屋','/today','primary');
}
export const views={
 M01:today,M02:tryon,M03:bookshelf,M04:growth,M05:spending,M08:closet,M09:garmentList,M10:()=>capture('garments'),M11:garmentEdit,M12:garmentDetail,
 M14:()=>heading('搭配收藏',btn('新建搭配','/outfits/new','primary tiny'))+plain('还没有收藏的搭配','outfits',x=>'/outfits/'+x.id,x=>x.notes||x.garmentIds.length+' 件衣服'),
 M15:outfitEdit,M16:outfit,
 M17:({url:u,id})=>u.pathname==='/wear-logs'?heading('穿着记录',btn('新增','/wear-logs/new','primary tiny'))+plain('还没有记录','wear',x=>'/wear-logs/'+x.id,x=>x.feedback):
 (()=>{const x=one('wear',id)||{};return heading('记录今天的穿着')+form('wear',x.id,date('日期','date',x.date)+field('搭配标题','name',x.name||'今天这套衣服','text','required')+select('冷暖反馈','feedback',['刚刚好','有点冷','有点热'],x.feedback)+area('活动或备注','notes',x.notes),'保存穿着记录');})(),
 M18:()=>heading('天气与出行')+note('先用手动天气；未接入第三方实时预报。')+
 form('weather','home',field('城市','city',state.weather?.city,'text','required')+field('温度（℃）','temp',state.weather?.temp,'number','required min="-70" max="65"')+select('活动','activity',['日常','户外','出游'],state.weather?.activity),'保存今天的天气'),
 M19:()=>heading('提醒中心')+(list('garments').filter(x=>x.care==='待洗'||x.fit==='待复查').map(x=>item(x.name,garmentURL(x),x.care==='待洗'?'待洗':'尺码待复查',x.photo)).join('')||blank('当前没有洗护和尺码提醒')),
 M20:bookList,M21:()=>capture('books'),M23:bookEdit,M24:bookDetail,
 M26:({url:u})=>heading('买前查一查')+search(u,'书名或 ISBN')+
 (u.searchParams.has('q')?(pick(list('books'),u,'tag').map(b=>item(b.name,bookURL(b),'家庭藏书候选',b.photo)).join('')||blank('家里没查到同名或同 ISBN 的记录')):note('按家庭藏书查找，不将结果当成出版目录。')),
 M29:({url:u})=>heading('共读历史',btn('记录共读','/reading-logs/new','primary tiny'))+
 (list('reading').filter(x=>!u.searchParams.get('bookId')||x.bookId===u.searchParams.get('bookId')).map(r=>item(r.name,'/reading-logs/'+r.id,r.date+' · '+r.mood)).join('')||blank('还没有共读记录')),
 M30:reading,
 M31:({id})=>heading(tx(id))+
 note('显示与这一主题相关的共读和观察，不判断掌握程度。')+
 list('reading').filter(x=>one('books',x.bookId)?.tag===id).map(x=>item(x.name,'/reading-logs/'+x.id,x.date)).join('')+
 list('observations').filter(x=>x.tag===id).map(x=>item(x.name,'/growth/observations/'+x.id,x.date)).join('')+btn('添加观察','/growth/observations/new','primary'),
 M32:({id})=>{const o=one('observations',id)||{};return heading('记录家长观察')+form('observation',o.id,field('事件名称','name',o.name,'text','required')+date('日期','date',o.date)+select('成长主题','tag',themes,o.tag)+area('当时发生了什么','notes',o.notes),'保存观察');},
 M33:()=>heading('成长回忆')+([...list('reading').map(x=>['共读',x]),...list('observations').map(x=>['观察',x])].sort((a,b)=>b[1].date.localeCompare(a[1].date)).map(([k,x])=>item(x.name,(k==='共读'?'/reading-logs/':'/growth/observations/')+x.id,x.date+' · '+k)).join('')||blank('记录第一次一起读或观察吧')),
 M34:()=>heading('购买流水',btn('记一笔','/spending/purchases/new','primary tiny'))+plain('没有购买流水','purchases',x=>'/spending/purchases/'+x.id,x=>(x.date||'日期待补')+' · '+(x.gift?'礼物':yuan(x.amount))),
 M35:purchaseEdit,M36:purchaseDetail,
 M37:()=>heading('补充价格')+(list('purchases').filter(x=>x.amount==null&&!x.gift).map(x=>item(x.name,'/spending/purchases/'+x.id+'/edit','金额待补')).join('')||blank('没有待补价格的购买记录')),
 M38:settings,
 M39:()=>heading('宝宝资料')+form('settings','home',field('宝宝昵称','nickname',state.settings.nickname,'text','required')+field('出生月份','birth',state.settings.birth,'month')+field('小屋名称','household',state.settings.household,'text','required'),'保存资料'),
 M40:()=>heading('宝宝形象')+card(`${media('samples/avatars/sample-avatar-toddler-thumb.webp','avatar')}<h2>通用卡通女孩</h2><small>使用仓库中的可换装模型，不采集孩子人脸。</small>`)+btn('查看试穿舞台','/try-on','primary'),
 M43:()=>heading('偏好与提醒')+form('preferences','home',select('展示示例衣物、绘本与账单','demo',[['yes','显示示例'],['no','仅显示我录入的数据']],demo()?'yes':'no'),'保存偏好')+item('天气条件','/weather','城市、温度与出行方式'),
 M44:()=>heading('隐私与 AI 授权')+card('<h2>只在当前本机处理</h2><p>第一阶段没有外部图片接口。拍摄的图片在浏览器压缩后保存到本机数据库，不会发送给模型供应商。请勿把开发服务暴露给公网。</p>'),
 M45:()=>heading('数据导出与备份')+note('导出当前本机录入的 JSON，不包含未修改的虚构示例。不会覆盖现有数据。')+control('导出本机 JSON','download','','primary'),
 M48:archive,
 M50:()=>heading('帮助与产品说明')+card('<h2>这里可以做什么</h2><p>录入衣物和图书、保存搭配、记共读和花费。3D 使用仓库里的衣物模板，只做样式示意，不判断合身。</p>')+item('建议从今日小屋开始','/today')+item('看所有手机版规格','/settings'),
 M51:fallback,
 M52:()=>heading('录入草稿箱')+plain('还没有草稿','drafts',d=>(d.kind==='garments'?'/wardrobe/drafts/':'/books/drafts/')+d.id+'/review',x=>x.kind==='garments'?'衣物草稿':'图书草稿'),
};
export const view = c => (views[c.page?.id]||fallback)(c);
