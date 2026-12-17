import {A,tx,list,one,state,day} from './store.mjs';
import {outfitIds,garmentSlot,wearPath,outfitListOrigin,outfitSource} from './outfits.mjs';
import {canWear,canMarkLaundry,garmentForChild,garmentDetailOriginReturn} from './wardrobe.mjs';
import {photoAssetBack} from './asset-origin.mjs';
import {editorThumb,m15Icon} from './outfit-editor.mjs';
import {readingDateText} from './book-history.mjs';
import {isoDate} from './ledger.mjs';
import {setupNativeDate,manualRecordDate} from './family-ui.mjs';

const paths={edit:'<path d="m14 5 5 5M3 21l1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20z"/>',pin:'<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',therm:'<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0Z"/><path d="M12 10v7"/>',wash:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 8h18M7 5.5h.1m3 0h.1"/><circle cx="12" cy="14.5" r="3.8"/>',check:'<path d="m4 12 5 5L20 6"/>',snow:'<path d="M12 2v20M3 7l18 10M21 7 3 17M9 4l3 3 3-3M9 20l3-3 3 3"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',next:'<path d="m9 5 7 7-7 7"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>'};
const icon=(n)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[n]+'</svg>';
const img=(p,c='')=>'<img class="'+c+'" src="'+A+p+'" alt="">';
const feedback=[['有点冷','偏冷','snow'],['刚刚好','合适','check'],['有点热','偏热','sun']];
const normalize=v=>({'偏冷':'有点冷','合适':'刚刚好','偏热':'有点热'})[v]||v||'';
function shortDate(s,stack=false){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');
 if(!m)return '日期未记';
 const label=m[2]+'月'+m[3]+'日';
 if(m[1]===day().slice(0,4))return label;
 return (stack?'<small>'+m[1]+'年</small>':m[1]+'年')+label;
}
const ordered=(a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.id).localeCompare(String(a.id));
const outdoors=s=>/户外|公园|散步|出游|室外|游乐/.test(s||'');
const parkScene=s=>/^(?:(?:户外|室外)[\s·・/—-]*)?公园(?:散步)?$/.test((s||'').trim());
const sceneMark=(s)=>img(outdoors(s)?'decorations/m17-timeline-park-original.webp':'decorations/m17-timeline-room-original.webp');
const garment=id=>one('garments',id);
const thumb=(z)=>editorThumb({...z,slot:garmentSlot(z)||'other'});
const link=(c,url,cl='')=>'<a class="'+cl+'" href="'+tx(url)+'">'+c+'</a>';
const control=(c,action,value,cl='',data='')=>'<button type="button" class="'+cl+'" data-action="'+action+'" data-value="'+tx(value)+'" '+data+'>'+c+'</button>';
const snapshot=(x)=>Array.isArray(x?.garmentIds)?x.garmentIds.map(id=>x.items?.find?.(i=>i?.id===id)||{id,name:'未保存名称的单品'}):[];
function thumbDeck(items){
 const pieces=items.slice(0,4),slots=pieces.map(garmentSlot);
 const classic=pieces.length===3&&['top','outer'].includes(slots[0])&&slots[1]==='bottom'&&slots[2]==='shoes';
 return pieces.length?'<div class="m17-thumbs" data-count="'+pieces.length+'"'+(classic?' data-layout="layered"':'')+'>'+pieces.map(thumb).join('')+'</div>':'<p class="m17-no-thumbs">选择本次穿过的衣物</p>';
}
function sceneView(x){
 const name=x.scene||'未填写';
 return '<div class="m17-scene"><span>'+icon('pin')+'场景</span><b>'+tx(name)+'</b>'+
  (parkScene(name)?img('decorations/m17-park-original.webp','m17-land-park'):outdoors(name)?img('decorations/prop-oak-plank-thumb.webp','m17-land-wood')+img('decorations/prop-pothos-thumb.webp','m17-land-tree'):img('decorations/prop-house-lamp-thumb.webp','m17-land-home'))+'</div>';
}
function washRow(p,prior,edit,selected,fresh,wearer,original){
 const g=garment(p.id),transferred=!!g&&!garmentForChild(g,wearer,original);
 const available=!transferred&&canMarkLaundry(g),on=edit&&available&&selected;
 return '<label class="m17-wash-row" '+(fresh&&!selected?'hidden':'')+'>'+(edit?'<input type="checkbox" name="laundry" value="'+tx(p.id)+'" data-revision="'+(g?._rev??(g?.demo?0:1))+'" '+(on?'':'disabled')+' data-eligible="'+(available?'yes':'no')+'">':
  '<span class="m17-frozen-wash" aria-label="'+(prior?'记录中曾标记待洗':'记录中未标记待洗')+'">'+(prior?icon('check'):'')+'</span>')+thumb(p)+'<b>'+tx(p.name||'未命名单品')+'</b>'+
  (prior?'<small>曾标待洗</small>':'')+(edit&&selected&&!on&&(!prior||transferred)?'<small>'+tx(transferred?'已转交，旧记录保留':g?.care==='晾晒'?'正在晾晒':'目前不可标记')+'</small>':'')+'</label>';
}
function historicMeta(x){
 return '<details class="m17-meta" data-m17-meta><summary>日期、标题、场景及备注</summary>'+metaFields(x)+'</details>';
}
function metaFields(x){
 const today=day(),date=x.date||today,legacyFuture=date>today;
 const dateField=setupNativeDate()?'<span class="m17-datebox"><span data-m17-date aria-hidden="true">'+tx(readingDateText(date))+'</span>'+icon('next')+'<input type="date" name="date" aria-label="穿着日期" required'+(legacyFuture?'':' max="'+today+'"')+' value="'+tx(date)+'"'+(legacyFuture?' aria-describedby="m17-date-help"':'')+'></span>':manualRecordDate(date,{label:'穿着日期',describedBy:legacyFuture?'m17-date-help':''});
 return '<div class="m17-meta-fields"><label>日期'+dateField+(legacyFuture?'<small id="m17-date-help">原日期晚于今天。可保留原日期更正备注；要改日期或标记待洗，请选今天或更早（北京时间）。</small>':'')+'</label><label>搭配标题<input type="text" name="name" maxlength="80" required value="'+tx(x.name||'今天这套衣服')+'"></label><label>场景<input type="text" maxlength="60" name="scene" value="'+tx(x.scene||'')+'" placeholder="例如：户外 · 公园"></label><label>备注<textarea name="notes" rows="2" maxlength="600">'+tx(x.notes||'')+'</textarea></label></div>';
}
const noRows=(label,action='')=>'<div class="m17-empty"><b>'+label+'</b>'+action+'</div>';
export function wearView({url:u,id,canEdit=true,canExport=false,archiveReturn={}}){
 const q=u.searchParams,ofilter=q.get('outfitId'),gfilter=q.get('garmentId'),today=q.get('today')==='1',fresh=u.pathname==='/wear-logs/new';
 const original=state.settings.childId||'home',x=one('wear',id),wearer=x?.childId||original;
 const supplied=ofilter&&one('outfits',ofilter);
 const o=supplied&&(!Object.hasOwn(supplied,'childId')||supplied.childId===original)?supplied:null;
 const edit=fresh&&canEdit||x&&canEdit&&q.get('mode')==='edit';
 const outfitList=o&&(!x||x.sourceOutfitId===o.id)?outfitListOrigin(u):'';
 const garmentBack=!ofilter&&!archiveReturn.returnPath&&one('garments',gfilter)&&(!x||x.garmentIds?.includes(gfilter))?garmentDetailOriginReturn(q):'';
 const root=wearPath({source:ofilter,garment:gfilter,garmentFrom:garmentBack,archiveScope:archiveReturn.token,outfitList}),search=new URL(root,u).search,create=wearPath({source:ofilter,garment:gfilter,garmentFrom:garmentBack,create:true,outfitList});
 const detail=(id,edit=false)=>'/wear-logs/'+encodeURIComponent(id)+search+(edit?(search?'&':'?')+'mode=edit':'')+'#wear-detail';
 const timelineRows=list('wear').sort(ordered);
 const rows=timelineRows.filter(v=>(!gfilter||v.garmentIds?.includes(gfilter))&&(!ofilter||v.sourceOutfitId===ofilter));
 const displayName=r=>r.name||r.scene||'穿着记录';
 const sameWear=r=>JSON.stringify([r.childId||original,r.date,displayName(r)]);
 const counts=new Map(),ranks=new Map(),ordinals=new Map();
 for(const r of timelineRows)counts.set(sameWear(r),(counts.get(sameWear(r))||0)+1);
 for(const r of timelineRows){
  const key=sameWear(r);
  if(counts.get(key)<2)continue;
  const n=(ranks.get(key)||0)+1;ranks.set(key,n);ordinals.set(r.id,n);
 }
 const backLabel=m15Icon('back')+'<span class="visuallyhidden">返回</span>';
 const snapshots=Array.isArray(x?.items)?x.items:[];
 const fromAssets=canExport&&x?photoAssetBack(q,[x.photo,...snapshots.map(item=>item?.photo)]):'';
 const back=fromAssets?link(m15Icon('back')+'<span class="visuallyhidden">返回照片与模型资产</span>',fromAssets,'btn m17-back'):
  archiveReturn.returnPath?link(archiveReturn.label&&!id&&!fresh?m15Icon('back')+'<span class="visuallyhidden">'+archiveReturn.label+'</span>':backLabel,id||fresh?root:archiveReturn.returnPath,'btn m17-back'):
  garmentBack?link(m15Icon('back')+'<span class="visuallyhidden">'+(id||fresh?'返回穿着记录':'返回衣物详情')+'</span>',id||fresh?root:garmentBack,'btn m17-back'):
   control(backLabel,'m17-back',x||fresh?root:'/wardrobe','btn m17-back');
 const createBtn=!archiveReturn.returnPath&&canEdit&&!fresh&&(!ofilter||o)?link(m15Icon('plus')+'新记录',create,'btn primary m17-new'):'<span class="m17-head-spacer"></span>';
 const header='<header class="m17-head">'+back+'<h1>穿着记录</h1>'+createBtn+'</header>';
 const sourceId=x?x.sourceOutfitId:ofilter;
 const currentSource=sourceId?(fresh?o:one('outfits',sourceId)):null;
 const sourceSnapshot=x?.sourceOutfitName||(!fresh&&!id&&ofilter?rows.find(v=>v.sourceOutfitName)?.sourceOutfitName:null);
 const sourceName=sourceSnapshot||currentSource?.name;
 const currentName=currentSource?.name;
 const sourceBadge=!fresh&&!edit&&currentSource?link('查看原搭配','/outfits/'+encodeURIComponent(currentSource.id)+(outfitList?outfitSource(u):''),'m17-source-link'):
  !fresh&&!currentSource&&sourceSnapshot?'<small>原搭配已不在收藏</small>':'';
 const source=sourceId?'<p class="m17-source"><span>搭配来源：'+tx(sourceName||'原搭配已不在收藏')+
  (sourceSnapshot&&currentName&&sourceSnapshot!==currentName?'<small>当前名称：'+tx(currentName)+'</small>':'')+'</span>'+sourceBadge+'</p>':'';
 const timeline=fresh?'':rows.length?'<div class="m17-timeline" aria-label="历史穿着">'+rows.map(r=>{
  const chosen=r.id===id,scene=r.scene||displayName(r),title=displayName(r),n=ordinals.get(r.id);
  const label=n?' aria-label="'+tx(readingDateText(r.date)+'，'+title+'，同日同名记录 '+n)+'"':'';
  return '<div class="m17-tick'+(chosen?' active':'')+'"><a data-m17-row="'+tx(r.id)+'" '+(chosen?'aria-current="true"':'')+label+' href="'+tx(detail(r.id))+'">'+sceneMark(scene)+
   '<time datetime="'+tx(r.date)+'">'+shortDate(r.date,true)+(n?'<small>同日记录 '+n+'</small>':'')+'</time><span title="'+tx(title)+'">'+tx(title)+'</span>'+icon('next')+'</a></div>';
 }).join('')+'</div>':!id?noRows('还没有关联的穿着记录',ofilter||gfilter?link('查看全部','/wear-logs','btn tiny'):''):'';
 if(id&&!x)return header+source+timeline+noRows('没找到这条穿着记录',link('返回记录',root,'btn tiny'));
 if(fresh&&!canEdit)return header+noRows('当前角色只能查看',link('返回记录',root,'btn tiny'));
 if(fresh&&ofilter&&!o)return header+source+noRows((supplied?'这套搭配属于其他宝宝':'这套搭配已不可用'),link('不关联搭配，重新记录','/wear-logs/new','btn primary tiny'));
 if(!fresh&&!x)return header+source+timeline+(state.settings.demo!==false?'<p class="m17-caption">M17 · 演示数据</p>':'');
 const presets=q.has('ids')||!!ofilter||!!gfilter;
 const ids=q.has('ids')?(q.get('ids')||'').split(',').filter(Boolean):o?outfitIds(o):gfilter?[gfilter]:[];
 const stock=list('garments').filter(g=>garmentForChild(g,wearer,original));
 const eligible=today||ofilter&&!q.has('ids')?stock.filter(canWear):stock;
 const picks=fresh?[...new Set(ids)].map(key=>eligible.find(g=>g.id===key)).filter(Boolean):snapshot(x);
 const all=fresh?[...picks,...eligible.filter(g=>!picks.some(p=>p.id===g.id))]:picks;
 const dropped=fresh&&presets&&ids.some(key=>!picks.some(p=>p.id===key));
 const model=x||{date:day(),name:o?.name,scene:o?.scene};
 const prior=new Set(Array.isArray(x?.laundryGarmentIds)?x.laundryGarmentIds:[]);
 const headLine=x?shortDate(x.date)+(edit?' · 编辑记录':' · '+(x.name||'穿着详情'))+
  (ordinals.has(x.id)?' · 同日记录 '+ordinals.get(x.id):''):'记录今天的穿着';
 const intro='<section class="m17-card">'+
  '<div class="m17-wood">'+icon(edit?'edit':'info')+'<h2'+(x?' id="wear-detail" tabindex="-1"':'')+'>'+tx(headLine)+'</h2>'+
  (x&&!edit&&canEdit?link('编辑',detail(x.id,true),'btn tiny m17-edit'):'')+'</div>'+
  '<div class="m17-outfit" role="group" aria-label="实际穿着与场景">'+thumbDeck(picks)+sceneView(model)+'</div>';
 const current=normalize(model.feedback);
 const feelings='<section class="m17-section"><h3>'+icon('therm')+'温感反馈</h3><div class="m17-feelings">'+feedback.map(([v,label,mark])=>edit?'<label><input type="radio" name="feedback" value="'+tx(v)+'" '+(v===current?'checked':'')+'><span>'+icon(mark)+label+'</span></label>':'<span class="'+(v===current?'active':'')+'">'+icon(mark)+label+'</span>').join('')+'</div>'+
 (!edit&&!current?'<small>没有记录温感</small>':'')+'</section>';
 const laundry='<section class="m17-section m17-washes"><h3>'+icon('wash')+(edit?'哪些衣物需要洗？':'当时穿着的单品')+'</h3>'+
  '<div class="m17-wash-list">'+(all.length?all.map(z=>washRow(z,prior.has(z.id),edit,!fresh||picks.some(v=>v.id===z.id),fresh,wearer,original)).join(''):'<p>没有可显示的单品。</p>')+'</div>'+
  (edit?'<p class="m17-hint">'+icon('info')+(x?'只处理本次新勾选的衣物，旧洗护不会重放。':'只将勾选衣物转为待洗。')+'</p>':'')+'</section>';
 const fields=fresh?metaFields(model):historicMeta(model);
 const wearPicker=fresh?'<details class="m17-meta" data-m17-picker '+(!picks.length?'open':'')+'><summary>选择实际穿过的单品</summary><div class="m17-pick-list">'+
 all.map(g=>'<label><input type="checkbox" name="worn" value="'+tx(g.id)+'" '+(picks.some(p=>p.id===g.id)?'checked':'')+'>'+tx(g.name)+'</label>').join('')+
 (!all.length?'<p>没有可选衣物，可先返回衣柜。</p>':'')+'</div></details>':'';
 const history=x?'<div class="m17-read-meta">'+(isoDate(x.date)?'<time datetime="'+tx(x.date)+'">'+tx(readingDateText(x.date))+'</time>':'日期未记')+(x.notes?'<p>'+tx(x.notes)+'</p>':'')+'</div>':'';
 const body=intro+feelings+laundry+(edit?fields+wearPicker+
  (dropped?'<p class="notice">部分预选衣物已不可用，请核对后再记录。</p>':'')+
  '<p class="m17-form-status" data-m17-status role="status" hidden></p><button type="submit" class="btn primary m17-save">'+icon('check')+(x?'保存更正':'保存穿着记录')+'</button>':history)+
  (x&&canEdit?control('删除记录','m17-delete',x.id,'m17-delete','data-revision="'+(x._rev??1)+'" aria-label="删除穿着记录"')+
  '<p class="m17-form-status" data-m17-delete-status role="status" hidden></p>'+
  '<button class="btn" type="button" data-action="m17-delete-check" hidden>核对删除结果</button>':'')+'</section>';
 return header+source+timeline+(edit?'<form data-form="wear" data-child="'+tx(wearer)+'" data-id="'+tx(x?.id||'')+'" data-revision="'+(x?._rev??0)+'">'+body+'</form>':body)+
  (state.settings.demo!==false?'<p class="m17-caption">M17 · 演示数据</p>':'');
}
