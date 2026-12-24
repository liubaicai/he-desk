import {taskIntakeReturn} from './task-origin.mjs';
import {resolveModel} from './model-spec.mjs';
import {backfillInventoryOriginParams,purchasedInventoryOriginParams} from './ledger.mjs';
export const categories=['上装','下装','连体衣','外套','鞋袜','帽子','其他','袜子'];
export const careStates=['可穿','待洗','晾晒','收纳'];
export const fitStates=['合身','偏小','待复查','待长大'];
export const seasons=['春秋','夏季','秋冬','四季'];
export const garmentSort=[['latest','最近更新'],['name','按名称'],['size','按尺码']];
export const garmentFilters=['q','category','season','fit','care','size','sort'];
export const wardrobeBays=[
 {id:'hang',name:'上装',categories:['上装','外套','连体衣'],limit:6},
 {id:'fold',name:'裤裙',categories:['下装'],limit:6},
 {id:'shoe',name:'鞋袜',categories:['鞋袜','袜子'],limit:4},
 {id:'accessory',name:'配饰',categories:['帽子','其他'],limit:4}
];
export const garmentBay=g=>wardrobeBays.find(b=>b.categories.includes(g?.category))||wardrobeBays[3];
const reminderAlert=/^(temporary|shortage|fit)-[0-7]$/;
const reminderStates=['open','snoozed','done'],reminderKinds=['laundry','size','stock'];
export function reminderPreferencesLink(status,type){
 const p=new URLSearchParams({fromReminders:'1'});
 if(reminderStates.includes(status))p.set('remindStatus',status);
 if(reminderKinds.includes(type))p.set('remindType',type);
 return '/settings/preferences?'+p+'#inventory';
}
export function reminderPreferencesBack(input){
 if(input.getAll('fromReminders').length!==1||input.get('fromReminders')!=='1')return '';
 return reminderListFromParams(input);
}
function reminderListFromParams(input){
 const p=new URLSearchParams(),status=input.get('remindStatus'),type=input.get('remindType');
 if(input.getAll('remindStatus').length===1&&reminderStates.includes(status))p.set('status',status);
 if(input.getAll('remindType').length===1&&reminderKinds.includes(type))p.set('type',type);
 return '/reminders'+(p.size?'?'+p:'');
}
const wardrobePageNumber=/^[1-9]\d{0,5}$/;
const wardrobeKeys=[...garmentFilters,'bay','wearable','alert','remindStatus','remindType'];
function reminderWardrobeParams(id,status,type){
 if(!reminderAlert.test(id||''))return new URLSearchParams();
 const p=new URLSearchParams({alert:id});
 if(reminderStates.includes(status))p.set('remindStatus',status);
 if(reminderKinds.includes(type))p.set('remindType',type);
 return p;
}
export function reminderWardrobeLink(id,status,type){
 const p=reminderWardrobeParams(id,status,type);return '/wardrobe/items'+(p.size?'?'+p:'');
}
export function reminderGarmentLink(garmentId,id,status,type){
 const p=reminderWardrobeParams(id,status,type);
 if(p.size)p.set('from','reminders');
 return wardrobeOriginURL('/wardrobe/items/'+encodeURIComponent(garmentId),p);
}
export function reminderGarmentBack(input){
 const id=input.get('alert');
 if(input.getAll('from').length!==1||input.get('from')!=='reminders'||input.getAll('alert').length!==1||!reminderAlert.test(id||''))return '';
 return reminderWardrobeBack(input)+'#m19-related-'+id;
}
export function reminderWardrobeBack(input){
 if(input.getAll('alert').length!==1||!reminderAlert.test(input.get('alert')||''))return '/reminders';
 return reminderListFromParams(input);
}
export function wardrobeURL(path,input,overrides={}){
 const p=new URLSearchParams();
 for(const k of [...wardrobeKeys,'page','batch']){
  const value=Object.hasOwn(overrides,k)?overrides[k]:input.get(k);
  if(value)p.set(k,value);
 }
 if(path==='/wardrobe'){p.delete('batch');p.delete('alert');}
 if((!Object.hasOwn(overrides,'page')&&input.getAll('page').length!==1)||!wardrobePageNumber.test(p.get('page')||''))p.delete('page');
 if(input.getAll('alert').length>1||!reminderAlert.test(p.get('alert')||''))p.delete('alert');
 if(!p.has('alert')||input.getAll('remindStatus').length>1||!reminderStates.includes(p.get('remindStatus')))p.delete('remindStatus');
 if(!p.has('alert')||input.getAll('remindType').length>1||!reminderKinds.includes(p.get('remindType')))p.delete('remindType');
 if(p.get('wearable')!=='1')p.delete('wearable');
 if(!wardrobeBays.some(b=>b.id===p.get('bay')))p.delete('bay');
 const q=p.toString();return path+(q?'?'+q:'');
}
const wardrobeEntity=/^[A-Za-z0-9_-]{1,100}$/;
export function garmentDetailOriginReturn(params){
 const refs=params.getAll('garmentId'),tokens=params.getAll('garmentFrom');
 if(refs.length!==1||!wardrobeEntity.test(refs[0])||tokens.length!==1||tokens[0].length>900)return '';
 const path='/wardrobe/items/'+encodeURIComponent(refs[0]),raw=tokens[0];
 if(raw!==path&&!raw.startsWith(path+'?'))return '';
 const u=new URL(raw,'https://local.invalid');
 if(u.pathname!==path)return '';
 const q=u.searchParams,from=q.getAll('from').length===1?q.get('from'):'';
 const reminder=from==='reminders'&&reminderGarmentBack(q),drafts=from==='drafts'&&wardrobeDraftSource(q);
 if(!reminder&&from==='reminders')for(const key of ['alert','remindStatus','remindType'])q.delete(key);
 if(drafts&&q.getAll('draftEdit').length===1&&q.get('draftEdit')!=='m11-edit-'+refs[0])q.delete('draftEdit');
 return wardrobeOriginURL(path,q,{from:reminder||drafts||['cabinet','list'].includes(from)?from:'',side:q.get('side')==='back'?'back':''});
}
export function outfitListOrigin(u){
 const values=u?.searchParams.getAll('outfitList')||[],raw=values.length===1?values[0]:'';
 if(raw.length>1200||!/^\/outfits(?:\?[^#\\]*)?$/.test(raw))return '';
 const p=new URL(raw,'https://local.invalid').searchParams,safe=new URLSearchParams();
 const q=p.get('q')?.trim().slice(0,80),season=p.get('season'),source=p.get('source'),garment=p.get('garmentId');
 if(q)safe.set('q',q);
 if(seasons.includes(season))safe.set('season',season);
 if(['manual','weather'].includes(source))safe.set('source',source);
 if(p.get('favorite')==='1')safe.set('favorite','1');
 if(wardrobeEntity.test(garment||''))safe.set('garmentId',garment);
 const garmentFrom=garmentDetailOriginReturn(p);if(garmentFrom)safe.set('garmentFrom',garmentFrom);
 return '/outfits'+(safe.size?'?'+safe:'');
}
export function tryCabinetOrigin(input){
 const values=input.getAll('tryCabinet'),raw=values[0]||'';
 if(values.length!==1||raw.length>900||!/^\/wardrobe\?[^#\\]+$/.test(raw))return '';
 const local=new URL(raw,'https://local.invalid'),canonical=wardrobeURL('/wardrobe',local.searchParams);
 return canonical===raw?canonical:'';
}
function tryDetailFields(input){
 const ids=input.get('tryIds')?.split(',')||[];
 if(input.getAll('tryIds').length!==1||ids.length<1||ids.length>6||new Set(ids).size!==ids.length||!ids.every(id=>wardrobeEntity.test(id)))return null;
 const avatar=input.get('tryAvatar'),origin=input.get('trySource');
 const requestedAvatar=input.has('tryAvatar')?(input.getAll('tryAvatar').length===1&&/^[A-Za-z0-9_@.-]{1,100}$/.test(avatar||'')?avatar:''):null;
 return {ids,avatar:requestedAvatar,
  list:wardrobeEntity.test(origin||'')?outfitListOrigin({searchParams:input}):'',
  detail:wardrobeEntity.test(origin||'')&&input.getAll('tryReturn').length===1&&input.get('tryReturn')==='detail',
  live:input.getAll('tryLive').length===1&&input.get('tryLive')==='1',origin:wardrobeEntity.test(origin||'')?origin:'',cabinet:tryCabinetOrigin(input)};
}
export function tryOnDetailReturn(input,itemId){
 if(input.get('from')!=='try-on')return '';
 const origin=tryDetailFields(input);if(!origin||!origin.ids.includes(itemId))return '';
 return tryOnURL(origin.ids.map(id=>({id})),origin.avatar,origin.live,origin.origin,origin.list,origin.detail,origin.cabinet);
}
export function tryOnDetailLink(path,items,avatar,live,origin,list,detail,cabinet){
 const input=new URLSearchParams({from:'try-on',tryIds:items.map(x=>x.id).join(',')});
 if(avatar!==null&&avatar!==undefined)input.set('tryAvatar',avatar);
 if(live)input.set('tryLive','1');
 if(origin)input.set('trySource',origin);
 if(list)input.set('outfitList',list);
 if(origin&&detail)input.set('tryReturn','detail');
 if(cabinet)input.set('tryCabinet',cabinet);
 return wardrobeOriginURL(path,input);
}
// Known wardrobe return sources travel through photo, edit and view; never accept a URL to follow.

export function wardrobeDraftSource(q){
 const from=q.getAll('from'),scope=q.getAll('draftType');
 return from.length===1&&from[0]==='drafts'&&scope.length===1&&['all','garment','today-all','today-garment'].includes(scope[0])?scope[0]:'';
}
export function tryCaptureOrigin(input){
 const values=input.getAll('tryCapture'),raw=values[0]||'';
 if(values.length!==1||raw.length>3500||!/^\/try-on\?[^#\\]+$/.test(raw))return '';
 const u=new URL(raw,'https://local.invalid'),q=u.searchParams;
 if(new Set(q.keys()).size!==q.size||!q.has('ids'))return '';
 const ids=q.get('ids')?q.get('ids').split(','):[];
 if(ids.length>6||new Set(ids).size!==ids.length||!ids.every(id=>wardrobeEntity.test(id)))return '';
 const avatar=q.get('avatarVersionId'),fromOutfit=q.get('fromOutfit')||'';
 if(avatar&&!/^[A-Za-z0-9_@.-]{1,100}$/.test(avatar)||fromOutfit&&!wardrobeEntity.test(fromOutfit))return '';
 const route=tryOnURL(ids.map(id=>({id})),avatar,q.get('view')==='3d',fromOutfit,outfitListOrigin(u),q.get('tryReturn')==='detail',tryCabinetOrigin(q));
 return route===raw?route:'';
}
export function wardrobeOriginURL(path,input,overrides={}){
 const href=wardrobeURL(path,input,{batch:'',...overrides});
 const from=Object.hasOwn(overrides,'from')?overrides.from:input.get('from');
 const side=Object.hasOwn(overrides,'side')?overrides.side:input.get('side');
 const extra=new URLSearchParams();
 const taskBack=!from&&taskIntakeReturn(input);
 if(taskBack)extra.set('captureTasks',taskBack);
 if(from==='cabinet'||from==='list'||from==='reminders'&&reminderGarmentBack(input))extra.set('from',from);
 const drafts=from==='drafts'&&wardrobeDraftSource(input);
 if(drafts){
  extra.set('from','drafts');extra.set('draftType',drafts);
  const edit=input.getAll('draftEdit');
  if(edit.length===1&&/^m11-edit-[A-Za-z0-9_-]{1,90}$/.test(edit[0]))extra.set('draftEdit',edit[0]);
 }
 if(from==='archive'){
  extra.set('from','archive');
  const type=input.get('type'),reason=input.get('reason');
  if(input.getAll('type').length===1&&type==='garments')extra.set('type',type);
  if(input.getAll('reason').length===1&&['small','gifted','sold','returned','ordinary'].includes(reason))extra.set('reason',reason);
 }
 if(from==='try-on'){
  const source=tryDetailFields(input);
  if(source){
   extra.set('from','try-on');extra.set('tryIds',source.ids.join(','));
   if(source.avatar!==null)extra.set('tryAvatar',source.avatar);
   if(source.live)extra.set('tryLive','1');
   if(source.origin)extra.set('trySource',source.origin);
   if(source.list)extra.set('outfitList',source.list);
   if(source.detail)extra.set('tryReturn','detail');
   if(source.cabinet)extra.set('tryCabinet',source.cabinet);
  }
 }

 if(from==='outfit'&&/^[a-zA-Z0-9_-]{1,100}$/.test(input.get('outfitId')||'')){
  extra.set('from','outfit');extra.set('outfitId',input.get('outfitId'));
  const old=input.get('outfitList')||'';
  if(old.length<=400&&/^\/outfits(?:\?[^#\\]*)?$/.test(old))extra.set('outfitList',old);
 }
 if(side==='back')extra.set('side','back');
 const capture=tryCaptureOrigin(input);if(capture&&!from)extra.set('tryCapture',capture);
 // An item reached through the ledger keeps a sanitized order or queue
 // context in its editor and photo capture, but not in 3D model controls.
 if(/^\/wardrobe\/items\/[^/]+(?:\/edit)?$/.test(path)){
  const ledger=purchasedInventoryOriginParams(input)||backfillInventoryOriginParams(input);
  if(ledger){
   const next=new URL(href,'https://wardrobe.invalid');
   for(const [key,value] of extra)next.searchParams.set(key,value);
   for(const [key,value] of ledger)next.searchParams.set(key,value);
   return next.pathname+next.search;
  }
 }
 return href+(extra.size?(href.includes('?')?'&':'?')+extra:'');
}
export function wardrobePage(rows,input,size=16){
 const last=Math.max(1,Math.ceil(rows.length/size));const raw=input.get('page');
 const page=input.getAll('page').length===1&&wardrobePageNumber.test(raw||'')?Math.min(Number(raw),last):1;
 return {page,last,items:rows.slice((page-1)*size,page*size)};
}
export const garmentDisposition=g=>g?.lifecycle==='已送人'?'gifted':g?.lifecycle==='已出售'?'sold':g?.lifecycle==='已退货'?'returned':'';
const wardrobeSearchKey=value=>String(value??'').normalize('NFKC').toLowerCase().trim();
// The active wardrobe and archived garments intentionally share the same text search,
 // while each keeps its own visibility, archive-reason and category filters.
export function garmentSearchMatcher(text,{includeSeason=false}={}){
 const normalized=wardrobeSearchKey(String(text??'').slice(0,140));
 const terms=[...normalized.matchAll(/(\d{2,3})\s*(?:cm|厘米)(?=\s|$)|\S+/gu)];
 const matchers=terms.map(([term,height])=>height?{height,re:new RegExp('(?:^|[^0-9])'+height+'\\s*(?:cm|厘米)(?![0-9])','u')}:
  terms.length>1&&/^\d+$/.test(term)?new RegExp('(?:^|[^0-9])'+term+'(?:$|[^0-9])'):term);
 return garment=>{
  if(!terms.length)return true;
  const fields=[garment.name,garment.size,garment.category,garment.pattern,garment.material,garment.color,...(includeSeason?[garment.season]:[])].map(wardrobeSearchKey);
  const size=/^(\d{2,3})(?:\s*(?:cm|厘米)|\s*\/\s*\d{2,3}\s*[abcy]?)?$/.exec(fields[1])?.[1];
  return matchers.every(term=>typeof term==='string'?fields.some(value=>value.includes(term)):
   term.height?size===term.height||fields.some(value=>term.re.test(value)):fields.some(value=>term.test(value)));
 };
}
export function wardrobeQuery(rows,input) {
 const f=Object.fromEntries(garmentFilters.map(k=>[k,String(input.get(k)??'').trim()]));
 const matchTerms=garmentSearchMatcher(f.q),bay=wardrobeBays.find(b=>b.id===input.get('bay'))?.id||'';
 const matches=rows.filter(g=>!g.archived&&!g.deleted&&!garmentDisposition(g)&&(!bay||garmentBay(g).id===bay)&&(input.get('wearable')!=='1'||canWear(g))&&['category','season','fit','care','size'].every(k=>!f[k]||String(g[k]??'')===f[k])&&matchTerms(g));
 if(f.sort==='name'||f.sort==='size'){
  const k=f.sort;matches.sort((a,b)=>String(a[k]??'').localeCompare(String(b[k]??''),'zh-CN',{numeric:true}));
 }
 return {f,bay,matches,wearable:matches.filter(canWear).length,wash:matches.filter(g=>g.care==='待洗').length};
}
export function canMarkLaundry(g){
 return !!g&&!g.archived&&!g.deleted&&(!g.lifecycle||g.lifecycle==='在用')&&['可穿','待洗'].includes(g.care);
}
export function canWear(g){return !!g&&!g.archived&&g.care==='可穿'&&g.fit==='合身'&&(!g.lifecycle||g.lifecycle==='在用');}
export function wearReason(g){
 if(!g||g.archived)return '已归档或缺少记录';
 if(g.lifecycle&&g.lifecycle!=='在用')return g.lifecycle;
 if(g.care!=='可穿')return g.care||'洗护状态待核实';
 return g.fit==='合身'?'':g.fit||'合身状态待确认';
}
export function fitSnapshot(ids,get){
 return [...new Set(ids)].map(get).filter(Boolean).map(g=>({id:g.id,name:g.name,category:g.category,photo:g.photo||''}));
}
export const ownedSlots={上装:'top',下装:'bottom',连体衣:'onepiece',外套:'outer',鞋袜:'shoes',帽子:'headwear',袜子:'socks'};
export function outfitSlots(items,eligible=canWear){
 const seen=new Set(),slot=[];
 for(const g of items){
  const key=ownedSlots[g?.category];if(!key||!eligible(g))return {error:'有物品不能用于本次搭配'};
  if(seen.has(key))return {error:'同一个槽位只能选一件'};
  seen.add(key);slot.push(key);
 }
 return seen.has('onepiece')&&(seen.has('top')||seen.has('bottom'))?{replace:true,slot}:{slot};
}

export const tryOnModes=['outfitId','garmentId','ids'];
const fittingSlot=(g,eligible=canWear)=>g&&Object.hasOwn(ownedSlots,g.category)&&eligible(g)?ownedSlots[g.category]:null;
export const tryOnWearable=g=>!!fittingSlot(g);
// Intake can approve a model before fit and laundry are confirmed. Only the
// preview accepts blank fields. Recording wear still requires canWear.
export function canPreview3D(g){
 return !!g&&!g.archived&&!g.deleted&&(!g.lifecycle||g.lifecycle==='在用')&&
  (!g.fit||g.fit==='合身')&&(!g.care||g.care==='可穿')&&!!resolveModel(g).model;
}
// Existing direct links can still show a flat preview of a saved 2D item.
export const linkedPreview=g=>canWear(g)||canPreview3D(g);
// This only selects records for the active wearer; render assets and model
// versions are chosen separately.
export function tryOnWardrobe(garments,getOutfit,child){
 const inventory=garments.filter(g=>garmentForChild(g,child));
 const byId=new Map(inventory.map(g=>[g.id,g]));
 return {inventory,getGarment:id=>byId.get(id),getOutfit:id=>{
  const outfit=getOutfit(id);
  return outfit&&(!outfit.childId||outfit.childId===child)?outfit:null;
 }};
}
export function tryOnSelection(params,getGarment,getOutfit,demo,eligible=canWear){
 const modes=tryOnModes.filter(k=>params.has(k));
 if(modes.length>1||modes.some(k=>params.getAll(k).length!==1))return {selection:[],issue:'只可指定一组搭配来源，请重新选择。'};
 const [mode]=modes,val=mode&&params.get(mode);
 const outfit=mode==='outfitId'&&getOutfit(val);
 const refs=mode==='outfitId'?outfit?.garmentIds:mode==='garmentId'?[val]:mode==='ids'?val.split(',').filter(Boolean):
  demo?['demo-cardigan-blue','demo-dress-floral','demo-shoes-mary-jane']:[];
 if(!Array.isArray(refs)||mode==='garmentId'&&!val)return {selection:[],issue:'未找到指定的衣物或搭配。'};
 const selection=[],seen=new Set();
 let missing=0,incompatible=false;
 for(const id of refs){
  const g=getGarment(id),slot=fittingSlot(g,eligible);
  if(!slot){missing++;continue;}
  if(seen.has(slot)){incompatible=true;continue;}
  seen.add(slot);selection.push(g);
 }
 if(outfitSlots(selection,eligible).replace)incompatible=true;
 const issue=incompatible?'该搭配有冲突的衣物槽位，请在换件中调整。':missing?'部分衣物缺失、待洗或不合身；只保留当前可穿的单品。':'';
 return {selection,issue,incompatible};
}
export function swapTryOn(selection,candidate,eligible=canWear){
 const slotOf=g=>fittingSlot(g,eligible);
 const slot=slotOf(candidate);
 if(!slot)return null;
 const conflicts=g=>slot==='onepiece'?['top','bottom'].includes(slotOf(g)):['top','bottom'].includes(slot)&&slotOf(g)==='onepiece';
 const removed=selection.filter(conflicts);
 const next=selection.filter(g=>!conflicts(g));
 const at=next.findIndex(g=>slotOf(g)===slot);
 if(at<0)next.push(candidate);else next[at]=candidate;
 const valid=outfitSlots(next,eligible);
 return valid.error||valid.replace?null:{next,removed};
}
export function tryOnPicks(selection,items){
 const variants=[];
 if(!selection.length){
  const defaultSet=[];
  for(const category of ['上装','下装','鞋袜']){
   const item=items.find(g=>g.category===category&&tryOnWearable(g));if(item)defaultSet.push(item);
  }
  return defaultSet.length?[defaultSet]:[];
 }
 for(const current of selection){
  const other=items.find(g=>g.id!==current.id&&g.category===current.category&&tryOnWearable(g));
  const proposed=other&&swapTryOn(selection,other);
  if(proposed?.next)variants.push(proposed.next);
  if(variants.length===2)break;
 }
 return variants;
}
export function tryOnURL(items,avatar,live=false,origin,list,detail,cabinet){
 const params=new URLSearchParams({ids:items.map(x=>x.id).join(',')});
 if(avatar!==null&&avatar!==undefined)params.set('avatarVersionId',avatar);
 if(live)params.set('view','3d');
 if(cabinet){const stored=tryCabinetOrigin(new URLSearchParams({tryCabinet:cabinet}));if(stored)params.set('tryCabinet',stored);}
 if(origin){
  params.set('fromOutfit',origin);
  const listPath=outfitListOrigin({searchParams:new URLSearchParams(list?{outfitList:list}:{})});
  if(listPath)params.set('outfitList',listPath);
  if(detail)params.set('tryReturn','detail');
 }
 return '/try-on?'+params;
}

// Keep reminder occurrences tied to wardrobe conditions, not every record save.
const conditionKey=(g,inventory)=>JSON.stringify([g.category||'',g.fit||'',!g.archived&&!g.deleted&&(!g.lifecycle||g.lifecycle==='在用'),inventory?(g.fit==='合身'?g.care||'':''):g.fitCheckedAt||'']);
export function reminderConditionRevision(row,inventory){
 const key=inventory?'_alertInventoryRevision':'_alertFitRevision',rev=Number.isSafeInteger(row?._rev)&&row._rev>0?row._rev:0;
 const value=row?.[key];
 return Number.isSafeInteger(value)&&value>=0&&value<=rev?value:rev;
}
export function updateReminderConditions(old,next){
 for(const [key,inventory] of [['_alertInventoryRevision',true],['_alertFitRevision',false]]){
  const same=old&&conditionKey(old,inventory)===conditionKey(next,inventory),prior=reminderConditionRevision(old,inventory);
  next[key]=same?prior:next._rev;
 }
 return next;
}

// An unassigned historic item belongs to the original child, not every wardrobe.
export function garmentForChild(row,child,originalChild=child){
 return !!row&&(Object.hasOwn(row,'assignedChildId')?row.assignedChildId===child:child===originalChild);
}

// Display hints for named colors only. The saved value remains the user's text.
const garmentSwatches=Object.freeze({
 '雾蓝':'#7993a6','浅蓝':'#9bbcd8','蓝':'#4a78a8','藏青':'#28394e','深蓝':'#34557a',
 '白':'#f8f4e9','米白':'#e9ddc4','奶白':'#f1e4cb','米':'#e5d0aa','浅灰':'#c7c6c2','灰':'#909092','黑':'#37383b',
 '粉':'#d99da8','浅粉':'#e6b5be','紫':'#a18ab2','红':'#b85551','橙':'#d68755','黄':'#dab166',
 '浅绿':'#adc39b','绿':'#7d9c74','卡其':'#b59a72','棕':'#97745f','咖啡':'#765c50'
});
export function garmentColorSwatch(value){
 if(typeof value!=='string')return '';
 const key=value.normalize('NFKC').trim().replace(/色$/,'');
 return Object.hasOwn(garmentSwatches,key)?garmentSwatches[key]:'';
}
