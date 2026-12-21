import {readingSnapshot} from './book-history.mjs';
import {demoGarments,demoGarmentPhoto} from './demo-garments.mjs';
import {ledgerSum,demoPurchaseRows,todayInHouse,refundHistory} from './ledger.mjs';
export const A='/assets/';
export const tx = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const day=todayInHouse;
export const uid = () => {
 const crypto=globalThis.crypto;
 if(typeof crypto?.randomUUID==='function')return crypto.randomUUID();
 // getRandomValues is available over LAN HTTP. Keep the same UUIDv4 wire format.
 if(typeof crypto?.getRandomValues!=='function')throw Error('浏览器缺少安全随机数功能，请更新浏览器后重试。');
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;
 bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
};
const referenceBookCovers=new Set(['ocean-whale','moon-boat','forest-music','four-seasons']);
// Only the bundled demonstration books use covers cut from the reference designs.
export const bookPic = p => A+'samples/books/sample-book-'+p+(referenceBookCovers.has(p)?'-design.webp':'-thumb.webp');
const titledDemoPhotos=new Set([...referenceBookCovers].map(bookPic));
export const demoCoverShowsTitle=book=>book?.demo===true&&titledDemoPhotos.has(book.photo);
export const garmentPic=demoGarmentPhoto;
const today=day();
const seeded = {
 garments:demoGarments,
 books:[
 ['animal-friends','动物朋友','认知'],['moon-boat','晚安小月亮','语言'],['color-kitten','颜色小猫','艺术'],['touch-sheep','小手摸一摸','感官'],['feelings','我的情绪书','情绪'],['rainy-walk','雨天散步','感官'],['bunny-brushing','小手刷一刷','生活'],['forest-music','森林朋友套装','认知'],['ocean-whale','小鲸去散步','语言'],['four-seasons','小熊的四季','认知'],['train-adventure','声音的小旅行','感官'],
 ].map(([id,name,tag],i)=>({id:'demo-'+id,name,tag,photo:bookPic(id),status:i<2?'常读':'未读',demo:true,...(id==='forest-music'?{format:'set',members:[{bookId:'demo-animal-friends',name:'动物朋友'},{bookId:'demo-bunny-brushing',name:'小手刷一刷'},{name:'森林音乐会'}],setCount:4}:{}),language:'中文'})),
 reading:[{id:'demo-read',bookId:'demo-animal-friends',name:'动物朋友',date:today,minutes:12,mood:'很喜欢',notes:'一起找藏在森林里的小动物。',demo:true}],
};
export const demoBook=id=>seeded.books.find(b=>b.id===id);
// Older mobile browsers may only provide AbortController. Preserve request
// deadlines without patching the browser's global AbortSignal object.
export function deadlineSignal(milliseconds){
 if(typeof globalThis.AbortSignal?.timeout==='function')return globalThis.AbortSignal.timeout(milliseconds);
 const controller=new AbortController();
 const clock=setTimeout(()=>controller.abort(new DOMException('请求超时','TimeoutError')),milliseconds);
 clock?.unref?.();
 return controller.signal;
}

let live={},recordScope=null;
export const state={
 get settings(){return live.settings?.find(x=>x.id==='home')??{demo:true,nickname:'宝贝',household:'小鲸成长屋',city:''};},
 get weather(){return live.weather?.find(x=>x.id==='home');},
 get weatherPlan(){return live.weather?.find(x=>x.id==='plan');},
 get list(){return live;}
};
export function list(kind,{archive=false}={}){
 const saved=live[kind]||[];
 const ids=new Set(saved.map(x=>x.id));
 const seed=state.settings.demo===false?[]:(kind==='purchases'?demoPurchaseRows(day()):seeded[kind]||[]).filter(x=>!ids.has(x.id));
 return [...saved,...seed].filter(x=>!x.deleted && (archive?!!x.archived:!x.archived));
}
export const one=(kind,id)=>list(kind).find(x=>x.id===id);
export const draftLastSaved=id=>Object.hasOwn(live.draftLastSaved||{},id)?live.draftLastSaved[id]:'';
function rememberDraftSave(current,id,response){
 const saved=response.headers.get('X-He-Draft-Saved-At');
 if(saved&&Number.isFinite(Date.parse(saved)))current.draftLastSaved={...current.draftLastSaved,[id]:saved};
}
export function householdReadScope(session){
 const account=session?.account;
 return session?.mode==='mail'&&account?.id&&account?.home
  ?JSON.stringify([account.id,account.home,account.role]):null;
}
async function readRecords(signal){
 const scope=recordScope;
 const r=await fetch('/api/records',{signal,...(scope?{cache:'no-store',headers:{'x-he-record-scope':scope}}:{})});if(!r.ok)throw Error('没能载入小屋资料');return r.json();}
export async function refreshHouseholdLabel(name,active,signal){
 const current=live,scope=recordScope,prior=live.settings;
 const records=await readRecords(signal);
 if(!active()||live!==current||recordScope!==scope||live.settings!==prior||signal?.aborted)return false;
 const row=records.settings?.find(x=>x.id==='home');
 if(row?.household!==name||!Number.isInteger(row._rev))return false;
 if((prior?.find(x=>x.id==='home')?._rev??0)>row._rev)return false;
 live.settings=[...(prior||[]).filter(x=>x.id!=='home'),row];
 return true;
}
export async function refreshCleanupRecords(scope,stillHere){
 const current=live,prior=Object.entries(current);
 const r=await fetch('/api/records',{signal:deadlineSignal(4000),cache:'no-store',headers:{'x-he-cleanup-scope':scope}});
 if(!r.ok)throw Error('未能刷新关联记录');
 const records=await r.json();
 if(!stillHere()||live!==current||prior.some(([k,v])=>current[k]!==v)||Object.keys(current).length!==prior.length)throw Error('小屋记录已变化');
 live=records;
}
export async function init(allow=true,signal,scope=null){
 const loading=live={};
 recordScope=allow?scope:null;
 if(!allow)return true;
 let records;
 try{records=await readRecords(signal);}
 catch(error){
  if(live!==loading)return false;
  throw error;
 }
 if(live!==loading)return false;
 if(signal?.aborted)throw signal.reason;
 live=records;
 return true;
}
export async function loadJoinedFamily(scope,stillHere,signal,nextRecordScope=null){
 const current=live;
 const response=await fetch('/api/records',{cache:'no-store',headers:{'x-he-invite-join-scope':scope,...(nextRecordScope?{'x-he-record-scope':nextRecordScope}:{})},signal});
 if(!response.ok)throw Error('暂未能读取这次加入的小屋');
 const records=await response.json();
 if(live!==current||!stillHere())return false;
 live=records;recordScope=nextRecordScope;return true;
}
export async function refreshReadingInputs(signal=deadlineSignal(8000),stillHere=()=>true){
 const kinds=['reading','books','editions'],current=live,scope=recordScope,prior=kinds.map(k=>live[k]),records=await readRecords(signal);
 if(live!==current||recordScope!==scope||kinds.some((k,i)=>current[k]!==prior[i]))throw Error('小屋或共读资料已变化');
 if(!stillHere())return;
 if(!records||typeof records!=='object'||Array.isArray(records)||kinds.some(k=>Object.hasOwn(records,k)&&!Array.isArray(records[k])))
  throw Error('共读资料不完整');
 for(const k of kinds)live[k]=records[k]||[];
}
const editorChildProfiles=new WeakMap();
function rememberEditorChildProfile(current,settings){
 const entry=editorChildProfiles.get(current);
 if(entry?.settings===settings)entry.settings=current.settings;
}
export function hasEditorChildProfile(scope){
 const saved=editorChildProfiles.get(live);
 return saved?.scope===scope&&saved.settings===live.settings;
}
export async function loadEditorChildProfile(scope,id,active,signal){
 const current=live,settings=current.settings;
 const r=await fetch('/api/records/child/profile',{cache:'no-store',headers:{'x-he-measurement-scope':scope},signal});
 if(!r.ok)throw Error('未能读取宝宝资料');
 const profile=await r.json();
 if(!active()||signal?.aborted||live!==current||current.settings!==settings)return false;
 if(profile?.id!==id||!Number.isInteger(profile.revision)||!Array.isArray(profile.history))throw Error('宝宝资料已变化');
 const base=settings?.find(x=>x.id==='home')??{id:'home'};
 current.settings=[{...base,nickname:profile.nickname,birth:profile.birth,avatarPreset:profile.avatarPreset,
  height:profile.height,weight:profile.weight,measurements:profile.history,_rev:profile.revision},...(settings||[]).filter(x=>x.id!=='home')];
 editorChildProfiles.set(current,{scope,settings:current.settings});
 return true;
}
// A successful scoped save already returns the full canonical child profile.
export function applyChildSaveReceipt({records,prior,scope,result}){
 if(live!==records||live.settings!==prior)return false;
 const home=prior?.find(row=>row.id==='home')??{id:'home'};
 live.settings=[{...home,nickname:result.nickname,birth:result.birth,avatarPreset:result.avatarPreset,
  height:result.height,weight:result.weight,measurements:result.history,_rev:result.revision,childProfileManaged:true},
  ...(prior||[]).filter(row=>row.id!=='home')];
 editorChildProfiles.set(live,{scope,settings:live.settings});
 return true;
}
export async function profileReadback({scope,before,fields},active){
 const current=live,settings=current.settings;
 const message='暂未核对到宝宝资料。输入仍保留，没有再次提交。';
 const timer=new AbortController(),deadline=setTimeout(()=>timer.abort(),8000);
 let result;
 try{
  const r=await fetch('/api/records/child/profile',{cache:'no-store',headers:{'x-he-measurement-scope':scope},signal:timer.signal});
  if(!r.ok)throw Error(message);
  result=await r.json();
 }catch{throw Error(message);}
 finally{clearTimeout(deadline);}
 if(live!==current||current.settings!==settings||!active()||result?.id!==before.id)
  throw Error('小屋或宝宝资料已变化，没有再次提交。');
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const keys=['nickname','birth','avatarPreset'];
 const existingHistory=Array.isArray(result.history)&&equal(result.history,before.history)&&result.height===before.height&&result.weight===before.weight;
 if(result.revision===before.revision&&existingHistory&&keys.every(key=>result[key]===before[key]))return null;
 if(result.revision!==before.revision+1||!existingHistory||!keys.every(key=>result[key]===fields[key]))
  throw Error('宝宝资料已有别的更新，无法确认这次保存。输入仍保留，请核对后再保存。');
 const home=settings?.find(x=>x.id==='home')??{id:'home'};
 current.settings=[{...home,...fields,measurements:result.history,_rev:result.revision,childProfileManaged:true},...(settings||[]).filter(x=>x.id!=='home')];
 rememberEditorChildProfile(current,settings);
 return result;
}
export async function measurementReadback({scope,before,attempt},active,matches=()=>true){
 const current=live,settings=current.settings;
 const message='暂未核对到原测量。当前输入仍保留，没有重新提交。';
 let result;
 try{
  const r=await fetch('/api/records/child/profile',{cache:'no-store',headers:{'x-he-measurement-scope':scope},signal:deadlineSignal(5000)});
  if(!r.ok)throw Error(message);
  result=await r.json();
  if(!result||!Array.isArray(result.history))throw Error(message);
 }catch{throw Error(message);}
 if(live!==current||current.settings!==settings||!active()||result.id!==before.id)throw Error('小屋或宝宝资料已变化，没有重新提交。');
 const oldRow=before.history.find(x=>x.id===attempt.id),newRow=result.history?.find(x=>x.id===attempt.id);
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(result.revision===before.revision&&equal(oldRow,newRow))return null;
 if(result.revision!==before.revision+1||!equal(newRow,attempt))throw Error('原测量或宝宝资料已变化，无法确认这次保存。当前输入仍保留，没有覆盖记录。');
 if(!matches())throw Error('上次测量已保存。本页后来填写的内容没有提交，请从历史核对后更正。');
 const home=settings?.find(x=>x.id==='home')??{id:'home'};
 current.settings=[{...home,nickname:result.nickname,birth:result.birth,avatarPreset:result.avatarPreset,
  measurements:result.history,_rev:result.revision,childProfileManaged:true},...(settings||[]).filter(x=>x.id!=='home')];
 rememberEditorChildProfile(current,settings);
 return result;
}
export async function observationReadback(id,scope,stillHere){
 const current=live,prior=current.observations;
 const r=await fetch('/api/records/observations/'+encodeURIComponent(id),{cache:'no-store',headers:{'x-he-capture-scope':scope},signal:deadlineSignal(5000)});
 if(!r.ok)throw Error('未能核对观察状态');
 const {observation,neverCreated}=await r.json();
 if(live!==current||!stillHere()||current.observations!==prior)throw Error('小屋或观察已变化');
 if(observation&&observation.id!==id)throw Error('观察编号不匹配');
 const found=observation&&!observation.archived&&!observation.deleted?observation:null;
 current.observations=[...(found?[found]:[]),...(prior||[]).filter(x=>x.id!==id)];
 return {observation:found,neverCreated:observation===null&&neverCreated===true};
}
export async function probeObservationDeletion(id,scope,active){
 const current=live,prior=current.observations,account=recordScope;
 const response=await fetch('/api/records/observations/'+encodeURIComponent(id),{
  cache:'no-store',headers:{'x-he-capture-scope':scope},signal:deadlineSignal(3500)
 });
 if(!response.ok)throw Error('未能核对原观察');
 const {observation}=await response.json();
 if(!active()||live!==current||recordScope!==account||current.observations!==prior)throw Error('小屋或观察已变化');
 if(observation===null){
  current.observations=(prior||[]).filter(x=>x.id!==id);
  return null;
 }
 if(observation?.id!==id)throw Error('观察编号不匹配');
 return observation;
}
export function garmentCareReadback(previous,care,stillHere){
 return garmentMutationReadback(previous,{care},stillHere);
}
export function garmentFitReadback(previous,fit,fitCheckedAt,stillHere){
 return garmentMutationReadback(previous,{fit,fitCheckedAt},stillHere);
}
async function garmentMutationReadback(previous,change,stillHere){
 const current=live,prior=current.garments,scope=recordScope;
 const response=await fetch('/api/records',{cache:'no-store',signal:deadlineSignal(8000),...(scope?{headers:{'x-he-record-scope':scope}}:{})});
 if(!response.ok)return null;
 const {garments}=await response.json();
 if(!stillHere()||current!==live||current.garments!==prior||recordScope!==scope)return null;
 const next=garments?.find(x=>x.id===previous.id&&!x.deleted&&!x.archived);
 if(!next||next._rev!==previous._rev+1||Object.entries(change).some(([k,v])=>next[k]!==v))return null;
 const stable=['name','category','size','fit','notes','photo','back','label',...(Object.hasOwn(change,'fit')?['care','childId','lifecycle']:[])];
 if(stable.some(k=>!Object.hasOwn(change,k)&&next[k]!==previous[k]))return null;
 current.garments=[next,...(prior||[]).filter(x=>x.id!==next.id)];
 return next;
}
export async function archiveRestoreReadback(kind,attempt,active,captureScope){
 if(kind!=='garments'&&kind!=='books')return null;
 const current=live,prior=current[kind],scope=recordScope;
 const next=await exactScopedReceipt(kind,kind==='garments'?'garment':'book',attempt.id,captureScope,deadlineSignal(8000));
 if(!active()||live!==current||current[kind]!==prior||recordScope!==scope||next?.archived||next?.deleted)return null;
 const projected=kind==='garments'?['_rev','modelVersion','_alertInventoryRevision','_alertFitRevision']:['_rev'];
 const fields=row=>JSON.stringify(Object.keys(row).filter(k=>!projected.includes(k)).sort().map(k=>[k,row[k]]));
 if(!next||next._rev!==(attempt._rev??1)+1||fields(next)!==fields(attempt))return null;
 current[kind]=prior.map(row=>row.id===attempt.id?next:row);
 return next;
}
export async function saveBookEditorRow(attempt,active,{draft=false}={}){
 const kind=draft?'drafts':'books',current=live,prior=current[kind],scope=recordScope;
 try{return await save(kind,attempt,{scoped:true,optimistic:true,signal:deadlineSignal(8000)});}
 catch(e){
  if(e.status&&e.status<500)throw e;
  const stillHere=()=>active()&&live===current&&current[kind]===prior&&recordScope===scope;
  if(!stillHere())throw e;
  let records;
  try{records=await readRecords(deadlineSignal(3500));}catch{}
  if(!stillHere())throw e;
  const row=records?.[kind]?.find(x=>x.id===attempt.id&&!x.archived&&!x.deleted&&(!draft||x.kind==='books'));
  const fields=x=>JSON.stringify(Object.keys(x).filter(k=>k!=='_rev'&&k!=='archivedOn').sort().map(k=>[k,x[k]]));
  if(!row||row._rev!==attempt._rev+1||fields(row)!==fields(attempt))
   throw Object.assign(Error(draft?'暂未核对到这份草稿，请读回最新版本后再保存':'暂未核对到这次修改，请核对书架或读回最新版本后再保存'),{status:409});
  current[kind]=[row,...(prior||[]).filter(x=>x.id!==row.id)];
  if(draft&&records.draftLastSaved?.[row.id])current.draftLastSaved={...current.draftLastSaved,[row.id]:records.draftLastSaved[row.id]};
  return row;
 }
}
export async function bookCustodyReadback(previous,patch,stillHere,captureScope){
 const current=live,scope=recordScope,prior=current.books;
 const next=await exactScopedReceipt('books','book',previous.id,captureScope,deadlineSignal(8000));
 if(!stillHere()||current!==live||recordScope!==scope||current.books!==prior)return null;
 if(!next||next.archived||next.deleted||next._rev!==previous._rev+1||Object.entries(patch).some(([k,v])=>next[k]!==v))return null;
 if(['name','isbn','position','notes','photo'].some(k=>next[k]!==previous[k]))return null;
 current.books=[next,...(prior||[]).filter(x=>x.id!==next.id)];
 return next;
}
async function exactScopedReceipt(kind,key,id,scope,signal){
 const response=await fetch('/api/records/'+kind+'/'+encodeURIComponent(id),{
  cache:'no-store',signal,headers:{'x-he-capture-scope':scope}
 });
 if(!response.ok)throw Error('无法核对原记录');
 const row=(await response.json())?.[key];
 if(row!==null&&row?.id!==id)throw Error('回执记录编号不匹配');
 return row;
}
export async function probeReadingDeletion(attempt,active){
 const current=live,scope=recordScope,prior=live.reading;
 const row=await exactScopedReceipt('reading','reading',attempt.id,attempt.scope,deadlineSignal(3500));
 if(!active()||current!==live||scope!==recordScope||current.reading!==prior)throw Error('小屋或共读已变化');
 if(!row&&attempt.demo)return {absent:false,revision:0};
 if(!row||row.deleted===true){
  current.reading=[...(row?[row]:[]),...(prior||[]).filter(x=>x.id!==attempt.id)];
  return {absent:true};
 }
 return {absent:false,revision:row.archived?null:row._rev??1};
}
export async function readingHistoryReceipt(id,scope,active){
 const current=live,prior=current.reading;
 const r=await fetch('/api/records/reading/'+encodeURIComponent(id),{cache:'no-store',signal:deadlineSignal(5000),headers:{'x-he-capture-scope':scope}});
 if(!r.ok)throw Error('暂不能核对原共读');
 const {reading,neverCreated}=await r.json();
 if(!active()||current!==live||prior!==current.reading||reading!==null&&reading?.id!==id)throw Error('当前共读或小屋已变化');
 const found=reading&&!reading.deleted&&!reading.archived?reading:null;
 current.reading=[...(found?[found]:[]),...(prior||[]).filter(row=>row.id!==id)];
 return {reading:found,neverCreated:reading===null&&neverCreated===true};
}
export async function readingEditReadback(attempt,values,stillHere,captureScope){
 const current=live,account=recordScope,prior=current.reading,priorEditions=current.editions,signal=deadlineSignal(8000);
 const active=()=>stillHere()&&live===current&&recordScope===account&&current.reading===prior;
 const hit=await exactScopedReceipt('reading','reading',attempt.id,captureScope,signal);
 if(!active()||!hit||hit.archived||hit.deleted||hit._rev!==attempt._rev+1)return null;
 let expected=attempt,newEdition;
 if(attempt._rev===0&&attempt.editionName&&!attempt.editionId){
  if(current.editions!==priorEditions||hit.bookId||!hit.editionId)return null;
  const isbn=attempt.editionIsbn||'';
  // Confirm only the new manual title actually linked by this exact reading.
  if(isbn?hit.editionId!=='edition-'+isbn:!/^reading-edition-[a-f0-9]{32}$/.test(hit.editionId))return null;
  newEdition=await exactScopedReceipt('editions','edition',hit.editionId,captureScope,signal);
  if(!active()||current.editions!==priorEditions||!newEdition||newEdition.archived||newEdition.deleted||newEdition._rev!==1||newEdition.sourceLabel!=='手动登记书目'||
    newEdition.name!==attempt.editionName||newEdition.isbn!==isbn)return null;
  expected={...attempt,...readingSnapshot(newEdition),editionId:newEdition.id};
 }
 const sameKeys=['source','bookId','editionId','childId','name','tag','isbn'];
 if(sameKeys.some(k=>(hit[k]??null)!==(expected[k]??null))||
    Object.entries(values).some(([k,v])=>hit[k]!==v))return null;
 if(attempt.growthTheme==='inherit'?Object.hasOwn(hit,'growthTheme'):hit.growthTheme!==attempt.growthTheme)return null;
 current.reading=[hit,...(prior||[]).filter(x=>x.id!==hit.id)];
 if(newEdition)current.editions=[newEdition,...(priorEditions||[]).filter(x=>x.id!==newEdition.id)];
 return hit;
}
export async function wearHistoryReceipt(id,captureScope,stillHere){
 const current=live,scope=recordScope,prior=current.wear,garments=current.garments,signal=deadlineSignal(5500);
 const active=()=>stillHere()&&current===live&&scope===recordScope&&current.wear===prior&&current.garments===garments;
 const r=await fetch('/api/records/wear/'+encodeURIComponent(id),{cache:'no-store',signal,headers:{'x-he-capture-scope':captureScope}});
 if(!r.ok)throw Error('暂不能核对原穿着');
 const {wear,neverCreated}=await r.json();
 if(!active()||wear!==null&&wear?.id!==id)throw Error('小屋或穿着记录已变化');
 const found=wear&&!wear.deleted&&!wear.archived?wear:null;
 const affected=[...new Set((Array.isArray(found?.laundryGarmentIds)?found.laundryGarmentIds:[]).filter(key=>typeof key==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(key)))];
 let latest,careFresh=true;
 if(affected.length){
  try{latest=await Promise.all(affected.map(key=>exactScopedReceipt('garments','garment',key,captureScope,signal)));}
  catch{careFresh=false;}
 }
 if(!active())throw Error('小屋或穿着记录已变化');
 current.wear=[...(found?[found]:[]),...(prior||[]).filter(row=>row.id!==id)];
 if(latest){const ids=new Set(affected);current.garments=[...latest.filter(Boolean),...(garments||[]).filter(row=>!ids.has(row.id))];}
 return {wear:found,neverCreated:wear===null&&neverCreated===true,careFresh};
}
export async function probeWearDeletion(attempt,active){
 const current=live,scope=recordScope,prior=live.wear;
 const row=await exactScopedReceipt('wear','wear',attempt.id,attempt.scope,deadlineSignal(3500));
 if(!active()||current!==live||scope!==recordScope||current.wear!==prior)throw Error('小屋或穿着记录已变化');
 if(!row&&attempt.demo)return {absent:false,revision:attempt.revision};
 if(!row||row.deleted===true){
  current.wear=[...(row?[row]:[]),...(prior||[]).filter(x=>x.id!==attempt.id)];
  return {absent:true};
 }
 return {absent:false,revision:row.archived?null:row._rev??1};
}
export async function wearEditReadback(attempt,stillHere,captureScope){
 const current=live,scope=recordScope,prior=current.wear,garments=current.garments,signal=deadlineSignal(8000);
 const active=()=>stillHere()&&current===live&&scope===recordScope&&current.wear===prior&&current.garments===garments;
 const hit=await exactScopedReceipt('wear','wear',attempt.id,captureScope,signal);
 const keys=['date','scene','feedback','notes','sourceOutfitId'];
 if(!active()||!hit||hit.archived||hit.deleted||hit._rev!==attempt._rev+1||hit.name!==attempt.name.trim()||keys.some(key=>(hit[key]??'')!==(attempt[key]??'')))return false;
 const affected=[...new Set(attempt.laundry.map(x=>x.id))];
 const laundry=[...new Set([...(Array.isArray(attempt.laundryGarmentIds)?attempt.laundryGarmentIds:[]),...affected])];
 if(JSON.stringify(hit.garmentIds)!==JSON.stringify(attempt.garmentIds)||JSON.stringify(hit.laundryGarmentIds??[])!==JSON.stringify(laundry))return false;
 const updated=await Promise.all(affected.map(id=>exactScopedReceipt('garments','garment',id,captureScope,signal)));
 if(!active())return false;
 current.wear=[hit,...(prior||[]).filter(x=>x.id!==hit.id)];
 if(affected.length){
  const ids=new Set(affected);
  current.garments=[...updated.filter(Boolean),...(garments||[]).filter(x=>!ids.has(x.id))];
 }
 return true;
}
export async function probePurchaseDeletion(attempt,active){
 const current=live,scope=recordScope,prior=current.purchases;
 const row=await exactScopedReceipt('purchases','purchase',attempt.id,attempt.scope,deadlineSignal(4000));
 if(!active()||current!==live||scope!==recordScope||current.purchases!==prior)throw Error('账本或登录小屋已变化');
 if(row===null&&attempt.demo)return {absent:false,revision:0};
 const absent=row===null||row.deleted===true;
 if(absent)current.purchases=(prior||[]).filter(x=>x.id!==attempt.id);
 else if(prior?.some(x=>x.id===attempt.id))current.purchases=prior.map(x=>x.id===attempt.id?row:x);
 else current.purchases=[row,...(prior||[])];
 return {absent,revision:row?._rev??1};
}
export async function probeRefundDeletion(attempt,active){
 const current=live,scope=recordScope,prior=current.purchases;
 const row=await exactScopedReceipt('purchases','purchase',attempt.id,attempt.scope,deadlineSignal(4000));
 if(!active()||current!==live||scope!==recordScope||current.purchases!==prior)throw Error('账本或登录小屋已变化');
 if(row===null&&attempt.demo)return {gone:false,absent:false,revision:0};
 const gone=row===null||row.deleted===true||row.archived===true;
 if(gone)current.purchases=(prior||[]).filter(x=>x.id!==attempt.id);
 else current.purchases=(prior||[]).some(x=>x.id===row.id)?prior.map(x=>x.id===row.id?row:x):[row,...(prior||[])];
 return {gone,absent:!gone&&!refundHistory(row).some(x=>x.key===attempt.key),revision:row?._rev??1};
}
export async function refundHistoryReceipt(id,key,captureScope,active){
 const current=live,scope=recordScope,prior=current.purchases;
 const r=await fetch('/api/records/purchases/'+encodeURIComponent(id)+'/refunds/'+encodeURIComponent(key),{
  cache:'no-store',headers:{'X-He-Capture-Scope':captureScope},signal:deadlineSignal(8000)});
 if(!r.ok)throw Error('不能核对退款');
 const {purchase,found,neverCreated}=await r.json();
 if(!active()||live!==current||scope!==recordScope||prior!==current.purchases)throw Error('小屋或账目已变化');
 if(purchase!==null&&(purchase?.id!==id||purchase.demo||purchase.deleted||purchase.archived))throw Error('不能核对退款');
 const exists=!!purchase&&refundHistory(purchase).some(row=>row.key===key);
 if(found!==exists)throw Error('不能核对退款编号');
 if(purchase)current.purchases=[purchase,...(prior||[]).filter(x=>x.id!==id)];
 else if(prior?.some(x=>x.id===id&&!x.demo))current.purchases=prior.filter(x=>x.id!==id);
 return {purchase,found:exists,neverCreated:!!purchase&&!exists&&neverCreated===true};
}
export async function purchaseHistoryReceipt(id,captureScope,active){
 const current=live,scope=recordScope,prior=current.purchases;
 const r=await fetch('/api/records/purchases/'+encodeURIComponent(id),{
  cache:'no-store',headers:{'X-He-Capture-Scope':captureScope},signal:deadlineSignal(8000)});
 if(!r.ok)throw Error('不能核对账目');
 const {purchase,neverCreated}=await r.json();
 if(!active()||live!==current||scope!==recordScope||prior!==current.purchases)throw Error('小屋或账目已变化');
 if(purchase!==null&&purchase?.id!==id)throw Error('不能核对账目');
 const found=purchase&&!purchase.demo&&!purchase.deleted&&!purchase.archived?purchase:null;
 current.purchases=found?[found,...(prior||[]).filter(x=>x.id!==id)]:(prior||[]).filter(x=>x.id!==id);
 return {purchase:found,neverCreated:purchase===null&&neverCreated===true};
}
export async function purchaseReadback(attempt,stillHere,captureScope){
 const current=live,scope=recordScope,prior=current.purchases;
 const hit=await exactScopedReceipt('purchases','purchase',attempt.id,captureScope,deadlineSignal(8000));
 if(!stillHere()||current!==live||recordScope!==scope||current.purchases!==prior||hit?.archived||hit?.deleted)return null;
 const keys=['name','category','source','amount','gift','date','channel','notes','discountNote','beneficiary','beneficiaryChildId','refund','refundDate'];
 if(!hit||hit._rev!==attempt._rev+1||keys.some(key=>hit[key]!==attempt[key])||JSON.stringify(hit.refunds)!==JSON.stringify(attempt.refunds))return null;
 const lines=x=>x.lines?.map(({kind,id,amount})=>[kind,id,amount]);
 if(JSON.stringify(lines(hit))!==JSON.stringify(lines(attempt)))return null;
 current.purchases=[hit,...(prior||[]).filter(x=>x.id!==hit.id)];
 return hit;
}
export async function weatherHistoryReceipt(kind,values,revision,captureScope,active){
 const current=live,scope=recordScope,prior=current.weather;
 const hit=await exactScopedReceipt('weather','weather',kind,captureScope,deadlineSignal(7000));
 if(!active()||current!==live||scope!==recordScope||current.weather!==prior)throw Error('小屋或天气记录已变化');
 if(hit!==null&&hit?.id!==kind)throw Error('无法核对天气记录');
 const liveRow=hit&&!hit.archived&&!hit.deleted?hit:null;
 const actual=liveRow?(liveRow._rev??1):0;
 const state=!hit&&revision===0||liveRow&&actual===revision?'not-written':
  liveRow&&actual===revision+1&&Object.entries(values).every(([key,value])=>liveRow[key]===value)?'saved':'changed';
 const rows=(prior||[]).filter(x=>x.id!==kind);
 current.weather=liveRow?[liveRow,...rows]:rows;
 return state;
}
export async function weatherReadback(id,values,revision,stillHere){
 const current=live,prior=current.weather;
 const response=await fetch('/api/records',{cache:'no-store',signal:deadlineSignal(8000)});
 if(!response.ok)return false;
 const records=await response.json();
 if(!stillHere()||current!==live||current.weather!==prior)return false;
 const hit=records.weather?.find(x=>x.id===id&&!x.archived&&!x.deleted);
 if(!hit||hit._rev!==revision+1||hit.kind!==(id==='plan'?'assumption':'actual')||
    Object.entries(values).some(([key,value])=>hit[key]!==value))return false;
 current.weather=[hit,...(prior||[]).filter(x=>x.id!==id)];
 return true;
}
export async function refreshGrowthInputs(stillHere){
 const kinds=['reading','books','editions','observations'],current=live,scope=recordScope,prior=kinds.map(k=>live[k]);
 const records=await readRecords(deadlineSignal(8000));
 if(live!==current||recordScope!==scope||!stillHere()||kinds.some((k,i)=>live[k]!==prior[i]))throw Error('成长来源已变化，请重试');
 if(!records||typeof records!=='object'||Array.isArray(records)||kinds.some(k=>Object.hasOwn(records,k)&&!Array.isArray(records[k])))
  throw Error('未能核对成长来源');
 for(const k of kinds)live[k]=records[k]||[];
}
export async function refreshReminderInputs(signal=deadlineSignal(8000),active=()=>true){
 const kinds=['garments','reminders','settings'],current=live,scope=recordScope,prior=kinds.map(k=>live[k]);
 const records=await readRecords(signal);
 if(live!==current||recordScope!==scope||!active()||kinds.some((k,i)=>live[k]!==prior[i]))throw Error('小屋或提醒已变化');
 for(const k of kinds)live[k]=records[k]||[];
}
export async function refreshExactBooks(ids,stillHere,captureScope){
 const current=live,scope=recordScope,prior=current.books,keys=[...new Set(ids)];
 if(!keys.length||keys.length>24)throw Error('无法核对所选图书');
 const signal=deadlineSignal(8000);
 const snapshots=await Promise.all(keys.map(async id=>[id,await exactScopedReceipt('books','book',id,captureScope,signal)]));
 if(!stillHere()||current!==live||recordScope!==scope||current.books!==prior)throw Error('小屋或图书已变化');
 const fresh=new Map(snapshots),known=new Set((prior||[]).map(row=>row.id));
 current.books=[...(prior||[]).flatMap(row=>fresh.has(row.id)?(fresh.get(row.id)?[fresh.get(row.id)]:[]):[row]),
  ...snapshots.flatMap(([id,row])=>row&&!known.has(id)?[row]:[])];
}
export async function refreshBooks(signal,active=()=>true){
 const current=live,records=await readRecords(signal);
 if(live!==current||!active())throw Error('小屋已切换');
 live.books=records.books||[];
}
export async function refreshPriceBackfill(active,signal){
 const current=live,records=await readRecords(signal);
 if(live!==current)throw Error('小屋已切换');
 if(active())for(const k of ['purchases','garments','books'])live[k]=records[k]||[];
}
export async function refreshExactPurchase(id,active,captureScope){
 const current=live,scope=recordScope,prior=current.purchases;
 const row=await exactScopedReceipt('purchases','purchase',id,captureScope,deadlineSignal(8000));
 if(!active()||current!==live||recordScope!==scope||current.purchases!==prior)throw Error('小屋或账目已变化');
 const list=prior||[],match=list.some(x=>x.id===id);
 current.purchases=match?list.flatMap(x=>x.id!==id?[x]:row?[row]:[]):row?[row,...list]:list;
}
export async function refreshPurchases(active,signal=deadlineSignal(8000)){
 const current=live,scope=recordScope,prior=live.purchases,records=await readRecords(signal);
 if(live!==current||scope!==recordScope||prior!==current.purchases)throw Error('小屋或账目已变化');
 if(!records||typeof records!=='object'||Array.isArray(records)||Object.hasOwn(records,'purchases')&&!Array.isArray(records.purchases))
  throw Error('无法核对流水记录');
 if(active())live.purchases=records.purchases||[];
}
export async function refreshGarments(active=()=>true,signal){const current=live,records=await readRecords(signal);if(live!==current)throw Error('小屋已切换');if(active())live.garments=records.garments||[];}
export async function refreshEditorRows(id,inventory,captureScope,stillHere){
 const current=live,scope=recordScope,garments=current.garments,drafts=current.drafts,signal=deadlineSignal(6500);
 const active=()=>stillHere()&&live===current&&recordScope===scope&&current.garments===garments&&current.drafts===drafts;
 const garment=await exactScopedReceipt('garments','garment',id,captureScope,signal);
 if(!active())throw Error('衣物或小屋已变化');
 if(!inventory&&(!garment||garment.archived||garment.deleted))
  await refreshExactDraft(id,captureScope,active,signal);
 if(!stillHere()||live!==current||recordScope!==scope||current.garments!==garments)
  throw Error('衣物或小屋已变化');
 const others=(garments||[]).filter(x=>x.id!==id);
 current.garments=garment?[garment,...others]:others;
}
export async function refreshOutfits(active=()=>true,signal){
 const current=live,records=await readRecords(signal);
 if(live!==current||!active())throw Error('小屋已切换');
 for(const k of ['outfits','garments'])live[k]=records[k]||[];
}
export async function outfitFavoriteReadback(previous,favorite,active){
 const current=live;
 const response=await fetch('/api/records',{cache:'no-store',signal:deadlineSignal(8000)});
 if(!response.ok)return null;
 const records=await response.json();
 if(live!==current||!active())return null;
 const next=records.outfits?.find(x=>x.id===previous.id);
 const known=current.outfits?.find(x=>x.id===previous.id);
 if(!next||next.deleted||next.archived||next._rev!==(previous._rev??1)+1||next.favorite!==favorite||!known||(known._rev??1)>next._rev)return null;
 const {favorite:beforeFavorite,_rev:beforeRev,...before}=previous;
 const {favorite:afterFavorite,_rev:afterRev,...after}=next;
 if(JSON.stringify(before)!==JSON.stringify(after))return null;
 current.outfits=current.outfits.map(x=>x.id===next.id?next:x);
 return next;
}
export async function setOutfitFavorite(row,favorite){
 const current=live;
 const r=await fetch('/api/records/outfits/'+encodeURIComponent(row.id),{method:'PATCH',signal:deadlineSignal(8000),headers:{'content-type':'application/json','if-match':'"'+(row._rev??1)+'"'},body:JSON.stringify({favorite})});
 if(!r.ok){const result=await r.json().catch(()=>null);throw Object.assign(Error(result?.error||'没有收到收藏确认'),{status:r.status});}
 const record=await r.json();
 if(live!==current)throw Error('小屋已切换');
 if(live.outfits?.some(x=>x.id===row.id))live.outfits=live.outfits.map(x=>x.id===row.id&&(x._rev??1)<=(record._rev??1)?record:x);
 return record;
}
export async function bookSetReadback(previous,rev,members,active,captureScope){
 const current=live,scope=recordScope,prior=current.books;
 const next=await exactScopedReceipt('books','book',previous.id,captureScope,deadlineSignal(8000));
 if(live!==current||recordScope!==scope||!active()||current.books!==prior)return null;
 if(!next||next.format!=='set'||next.archived||next.deleted||next._rev!==rev+1||JSON.stringify(next.members)!==JSON.stringify(members))return null;
 const unchanged=row=>JSON.stringify(Object.keys(row).filter(k=>k!=='members'&&k!=='_rev').sort().map(k=>[k,row[k]]));
 if(unchanged(next)!==unchanged(previous))return null;
 current.books=[next,...(prior||[]).filter(row=>row.id!==next.id)];
 return next;
}
export async function changeBookSet(id,expected,command,signal){
 const current=live;
 const r=await fetch('/api/books/sets/'+encodeURIComponent(id)+'/members',{method:'PATCH',signal,headers:{'content-type':'application/json','if-match':'"'+expected+'"'},body:JSON.stringify(command)});
 const result=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(Error(result?.error||'册目未保存'),{status:r.status});
 if(live!==current)throw Error('小屋已切换');
 if(result?.id!==id||result._rev!==expected+1||!Array.isArray(result.members))throw Error('没有收到有效的册目确认');
 live.books=[result,...(live.books||[]).filter(x=>x.id!==id)];
 return result;
}
export async function save(kind,x,{optimistic=false,signal,scoped=true}={}){
 const current=live;
 x={...x,id:x.id||uid()};
 const r=await fetch('/api/records/'+kind+'/'+encodeURIComponent(x.id),{method:'PUT',signal,headers:{'content-type':'application/json',...(scoped&&recordScope?{'x-he-record-scope':recordScope}:{}),...(optimistic?{'if-match':'"'+(x._rev??(x.id&&live[kind]?.some(r=>r.id===x.id)?1:0))+'"'}:{})},body:JSON.stringify(x)});
 if(!r.ok){const error=await r.json().catch(()=>null);throw Object.assign(Error(error?.error||'没有收到保存确认'),{status:r.status,reason:error?.reason,edition:error?.edition});}
 const record=await r.json();
 if(live!==current)throw Error('小屋已切换');
 live[kind]=[record,...(live[kind]||[]).filter(v=>v.id!==x.id)];
 if(kind==='drafts')rememberDraftSave(current,x.id,r);
 return record;
}
// The same draft ID can exist in another household or survive a lost intake response.
export async function garmentIntakeReceipt(attempt,active,{readback=false,signal}={}){
 const current=live, prior=current.garments;
 const headers={'x-he-capture-scope':attempt.scope,'x-he-garment-intent':attempt.token};
 const response=await fetch('/api/records/garments/'+encodeURIComponent(attempt.id),readback?{cache:'no-store',headers,signal}:{
  method:'PUT',headers:{...headers,'content-type':'application/json','if-match':'"0"'},body:JSON.stringify(attempt.payload)
 });
 if(!active()||current!==live||prior!==current.garments)throw Error('小屋或衣物已变化，请回衣柜核对。');
 const data=await response.json().catch(()=>null);
 if(!active()||current!==live||prior!==current.garments)throw Error('小屋或衣物已变化，请回衣柜核对。');
 if(!response.ok)throw Object.assign(Error(data?.error||'未能核对衣物入库状态'),{status:response.status});
 const row=readback?data?.garment:data;
 if(readback&&row===null)return null;
  const preview=attempt.payload.previewJob;
  const replaced=new Set(['previewJob','previewDraftRev','previewTemplate','photo','back','label',...(!attempt.payload.category?['category']:[])]);
  if(!row||row.deleted||row.archived||row._rev!==1||row.id!==attempt.id||
     preview&&(row.modelVersion?.id!==preview||!row.modelVersion.available||attempt.payload.previewTemplate&&row.modelVersion.template!==attempt.payload.previewTemplate||!row.photo||!row.back||row.label)||
     !Object.keys(attempt.payload).every(k=>k==='_rev'||preview&&replaced.has(k)||Object.hasOwn(row,k)&&JSON.stringify(row[k])===JSON.stringify(attempt.payload[k])))
   throw Error('这条衣物无法确认为本次入库，可能已变化。');
  if(preview)current.drafts=(current.drafts||[]).filter(x=>x.id!==row.id);
 current.garments=[row,...(prior||[]).filter(x=>x.id!==row.id)];
 return row;
}
export async function outfitCreationReceipt(attempt,active,{readback=false,signal}={}){
 const current=live,prior=current.outfits;
 const r=await fetch('/api/records/outfits/'+encodeURIComponent(attempt.id),{
  cache:'no-store',signal,headers:{'x-he-outfit-scope':attempt.scope,'x-he-outfit-intent':attempt.token,...(readback?{}:{'content-type':'application/json','if-match':'"0"'})},
  ...(readback?{}:{method:'PUT',body:JSON.stringify({...attempt.payload,id:attempt.id,_rev:0,outfitCreation:1})})
 });
 const data=await r.json().catch(()=>null);
 if(!active()||live!==current||current.outfits!==prior)throw Error('小屋或搭配已变化，请查看搭配收藏');
 if(!r.ok)throw Object.assign(Error(data?.error||'没能核对保存状态，请重试'),{status:r.status});
 const row=readback?data?.outfit:data;
 if(readback&&row===null)return null;
 if(!row||row.id!==attempt.id||row._rev!==1||row.archived||row.deleted)throw Error('没收到有效的保存确认，请重试');
 current.outfits=[row,...(prior||[]).filter(o=>o.id!==row.id)];
 return row;
}
async function refreshExactDraft(id,scope,active,signal){
 const current=live,prior=current.drafts;
 const r=await fetch('/api/records/drafts/'+encodeURIComponent(id),{cache:'no-store',signal,headers:{'x-he-capture-scope':scope}});
 if(!r.ok)throw Error('未能核对草稿');
 const {draft}=await r.json();
 if(current!==live||prior!==live.drafts||!active()||draft!==null&&draft?.id!==id)throw Error('草稿或小屋已变化');
 const rest=prior||[];
 current.drafts=draft&&!draft.deleted?(rest.some(row=>row.id===id)?rest.map(row=>row.id===id?draft:row):[draft,...rest]):rest.filter(row=>row.id!==id);
 if(draft&&!draft.deleted)rememberDraftSave(current,id,r);
 else if(current.draftLastSaved)delete current.draftLastSaved[id];
 return draft;
}
export async function refreshDraftReturn(id,scope,active,kind='garments'){
 const draft=await refreshExactDraft(id,scope,active,deadlineSignal(1500));
 return draft&&!draft.deleted&&!draft.archived&&draft.kind===kind?draft:null;
}
export async function refreshDraftBox(active){
 const current=live,scope=recordScope,keys=['drafts','garments','draftLastSaved'];
 const prior=keys.map(key=>current[key]),records=await readRecords(deadlineSignal(4000));
 if(!active()||current!==live||scope!==recordScope||keys.some((key,i)=>current[key]!==prior[i]))
  throw Error('当前草稿箱已经变化');
 if(!records||typeof records!=='object'||Array.isArray(records)||keys.slice(0,2).some(key=>Object.hasOwn(records,key)&&!Array.isArray(records[key])))
  throw Error('没有读到有效的草稿箱');
 current.drafts=records.drafts||[];current.garments=records.garments||[];current.draftLastSaved=records.draftLastSaved||{};
}
export async function discardedDraftReadback(id,scope,active){
 const draft=await refreshExactDraft(id,scope,active,deadlineSignal(8000));
 return draft===null;
}
export async function captureDraftReadback({before,attempt,scope},active,matches){
 const current=live,sessionScope=recordScope,prior=current.drafts;
 let r,draft;
 try{
  r=await fetch('/api/records/drafts/'+encodeURIComponent(attempt.id),{cache:'no-store',signal:deadlineSignal(8000),headers:{'x-he-capture-scope':scope}});
  if(!r.ok)throw Error('readback');
  ({draft}=await r.json());
 }catch{throw Error('未能核对保存状态。选图仍保留，请检查连接后再核对。');}
 if(live!==current||recordScope!==sessionScope||!active()||live.drafts!==prior)throw Error('小屋或草稿已变化，请重新核对。');
 const fields=row=>JSON.stringify(Object.keys(row).filter(k=>k!=='_rev').sort().map(k=>[k,row[k]]));
 const expected=before?before._rev??1:0;
 if(!draft&&!before)throw Error('没有读回刚提交的草稿，当前选图保留。请从草稿箱核对，不会自动重建。');
 if(draft&&before&&(draft._rev??1)===expected&&fields(draft)===fields(before))return null;
 if(!draft||draft.deleted||draft.archived||draft._rev!==expected+1||fields(draft)!==fields(attempt)||!matches())
   throw Error('草稿或所选照片已变化，未覆盖。请从草稿箱核对已保存内容。');
 current.drafts=[draft,...(prior||[]).filter(row=>row.id!==draft.id)];
 rememberDraftSave(current,draft.id,r);
 return draft;
}
export async function captureGarmentReadback({before,attempt,scope},active,matches){
 const current=live,sessionScope=recordScope,prior=current.garments;
 let garment;
 try{
  const r=await fetch('/api/records/garments/'+encodeURIComponent(attempt.id),{cache:'no-store',signal:deadlineSignal(8000),headers:{'x-he-capture-scope':scope}});
  if(!r.ok)throw Error('readback');
  ({garment}=await r.json());
 }catch{throw Error('未能核对补拍回执。已选照片仍保留，请检查连接后再核对。');}
 if(live!==current||recordScope!==sessionScope||!active()||current.garments!==prior)throw Error('小屋或原衣物已变化，请重新核对。');
 // The server owns these revisions and the projected model badge, not the capture form.
 const fields=row=>JSON.stringify(Object.keys(row).filter(k=>!['_rev','modelVersion','_alertInventoryRevision','_alertFitRevision'].includes(k)).sort().map(k=>[k,row[k]]));
 const expected=before._rev??1;
 if(!garment||garment.deleted||garment.archived)throw Error('找不到原衣物或它已归档。已选照片仍保留，不会重新创建。');
 if((garment._rev??1)===expected&&fields(garment)===fields(before))return null;
 if(garment._rev!==expected+1||fields(garment)!==fields(attempt)||!matches())
   throw Error('原衣物或所选照片已变化，不能确认上次补拍。已选照片仍保留，没有覆盖。');
 current.garments=[garment,...(prior||[]).filter(row=>row.id!==garment.id)];
 return garment;
}
export async function remove(kind,x,{optimistic=false,signal,scoped=true}={}){
 if(x.demo)return save(kind,{...x,deleted:true},{optimistic,signal,scoped});
 const current=live;
 const r=await fetch('/api/records/'+kind+'/'+encodeURIComponent(x.id),{method:'DELETE',signal,headers:{...(optimistic?{'if-match':'"'+(x._rev??1)+'"'}:{}),...(scoped&&recordScope?{'x-he-record-scope':recordScope}:{})}});
 if(!r.ok){const error=await r.json().catch(()=>null);throw Object.assign(Error(error?.error||'删除失败'),{status:r.status});}
 if(live!==current)throw Error('小屋已切换');
 current[kind]=(current[kind]||[]).filter(y=>y.id!==x.id);
 if(kind==='drafts'&&current.draftLastSaved)delete current.draftLastSaved[x.id];
}
export function pic(url){return /^(?:\/assets\/|data:image\/(?:jpeg|webp|png);base64,|\/api\/media\/[0-9a-f-]{36}\/preview$)/.test(url||'')?tx(url):'';}
export const yuan=n=>n==null?'价格待补':'¥'+(n/100).toLocaleString('zh-CN',{maximumFractionDigits:2});
export const spend=(records,period,asof=day())=>ledgerSum(records,period,asof);
export async function refreshBookCheck(active,signal=deadlineSignal(8000),{includeWishlist=false}={}){
 const current=live,rows=await readRecords(signal);
 if(live!==current)throw Error('小屋已切换');
 if(!active())return;
 for(const k of ['books','drafts','editions',...(includeWishlist?['wishlist']:[])])live[k]=rows[k]||[];
 live.draftLastSaved=rows.draftLastSaved||{};
}
export async function refreshExactWishlistNote(id,active,captureScope){
 const current=live,scope=recordScope,prior=current.wishlist;
 const row=await exactScopedReceipt('wishlist','wishlist',id,captureScope,deadlineSignal(8000));
 if(!active()||current!==live||recordScope!==scope||current.wishlist!==prior)throw Error('收藏或小屋已变化');
 const others=(prior||[]).filter(x=>x.id!==id);
 current.wishlist=row?[row,...others]:others;
}
export async function refreshWishlist(active=()=>true,signal){
 const current=live,rows=await readRecords(signal);
 if(live!==current)throw Error('小屋已切换');
 if(active())live.wishlist=rows.wishlist||[];
}
export async function refreshExactBookSource(kind,id,active,captureScope){
 if(kind==='books'){await refreshExactBooks([id],active,captureScope);return one('books',id);}
 if(kind!=='editions')return null;
 const current=live,scope=recordScope,prior=current.editions;
 const row=await exactScopedReceipt('editions','edition',id,captureScope,deadlineSignal(8000));
 if(!active()||current!==live||recordScope!==scope||current.editions!==prior)throw Error('小屋或候选书目已变化');
 const others=(prior||[]).filter(x=>x.id!==id);
 current.editions=row?[row,...others]:others;
 return one('editions',id);
}
export async function refreshBookComparison(){
 const current=live,rows=await readRecords();
 if(live!==current)throw Error('小屋已切换');
 for(const k of ['books','editions'])live[k]=rows[k]||[];
}
export async function refreshBookEditor(signal,active=()=>true){
 const current=live,rows=await readRecords(signal);
 if(live!==current)throw Error('小屋已切换');
 if(!active())return;
 for(const k of ['books','drafts','wishlist','purchases','reading'])live[k]=rows[k]||[];
 live.draftLastSaved=rows.draftLastSaved||{};
}
export async function confirmBookDraft(id,input,active=()=>true,{readbackOnly=false}={}){
 const current=live,scope=recordScope,path='/api/books/drafts/'+encodeURIComponent(id)+'/';
 const stillHere=()=>active()&&live===current&&recordScope===scope;
 const headers={'content-type':'application/json',...(scope?{'x-he-record-scope':scope}:{})};
 const body=JSON.stringify(input);
 const request=async(check=false)=>{
  const r=await fetch(path+(check?'receipt':'confirm'),{method:'POST',headers,body,
   signal:deadlineSignal(check?3500:8000)});
  const out=await r.json().catch(()=>null);
  return {r,out};
 };
 let reply;
 try{reply=await request(readbackOnly);}catch{/* an interrupted request may already have committed */}
 if(!stillHere())throw Error('小屋已切换');
 if(readbackOnly&&reply?.r.status===409&&reply.out?.reason==='unverified')return null;
 if(!reply||reply.r.status>=500||reply.r.ok&&!reply.out?.book){
  if(readbackOnly)throw Error('暂未核对到这次入库，没有重新提交');
  let recovered;
  try{recovered=await request(true);}catch{}
  if(!stillHere())throw Error('小屋已切换');
  if(!recovered?.r.ok||!recovered.out?.book)throw Error('暂未核对到这次入库，请保持原内容再确认，或先到书架核对');
  reply=recovered;
 }
 const {r,out}=reply;
 if(!r.ok||!out?.book||out.book.id!==id)throw Object.assign(Error(out?.error||'未收到保存确认，可以原样重试'),{status:r.status,bookData:out});
 const update=(k,v)=>{if(v&&!(live[k]||[]).some(x=>x.id===v.id&&(x._rev??1)>(v._rev??1)))live[k]=[v,...(live[k]||[]).filter(x=>x.id!==v.id)];};
 update('books',out.book);update('purchases',out.purchase);update('wishlist',out.wish);
 live.drafts=(live.drafts||[]).filter(x=>x.id!==id||(x._rev??1)>input.revision);
 if(out.replayed)try{await refreshBookEditor(deadlineSignal(3500),stillHere);}catch{/* exact receipt remains authoritative */ }
 if(!stillHere())throw Error('小屋已切换');
 return out.book;
}

export async function refundReadback(purchase,key,attempt,stillHere,captureScope){
 const current=live,scope=recordScope,prior=current.purchases;
 const next=await exactScopedReceipt('purchases','purchase',purchase.id,captureScope,deadlineSignal(8000));
 if(!stillHere()||current!==live||recordScope!==scope||current.purchases!==prior||next?.archived||next?.deleted)return null;
 if(!next||next._rev!==purchase._rev+1||['amount','category','date','name','source','gift'].some(k=>next[k]!==purchase[k])||
    JSON.stringify(next.lines)!==JSON.stringify(purchase.lines))return null;
 const rows=x=>x.map(r=>[r.key,r.lineId,r.amount,r.date,r.reason]);
 const expected=[...refundHistory(purchase).filter(r=>r.key!==key),{...attempt,key}];
 if(JSON.stringify(rows(refundHistory(next)))!==JSON.stringify(rows(expected)))return null;
 current.purchases=[next,...(prior||[]).filter(x=>x.id!==next.id)];
 return next;
}
export async function changePurchaseRefund(id,key,revision,update,signal){
 const current=live;
 const response=await fetch('/api/records/purchases/'+encodeURIComponent(id)+'/refunds/'+encodeURIComponent(key),{
  method:update?'PUT':'DELETE',signal,
  headers:{'if-match':'"'+revision+'"',...(recordScope?{'x-he-record-scope':recordScope}:{}),...(update?{'content-type':'application/json'}:{})},
  ...(update?{body:JSON.stringify(update)}:{})
 });
 const next=await response.json().catch(()=>null);
 if(!response.ok)throw Object.assign(Error(next?.error||'没有收到退款确认。'),{status:response.status});
 if(!next||next.id!==id)throw Error('没有收到有效退款确认。');
 if(live!==current)throw Error('小屋已切换。');
 const old=live.purchases?.find(r=>r.id===id);
 if(!old||(old._rev??1)<=next._rev)live.purchases=[next,...(live.purchases||[]).filter(r=>r.id!==id)];
 return next;
}

export async function savePriceBackfill(intent,rows){
 const current=live;
 const response=await fetch('/api/records/purchases/backfill',{method:'POST',signal:deadlineSignal(8000),headers:{'content-type':'application/json',...(recordScope?{'x-he-record-scope':recordScope}:{})},body:JSON.stringify({intent,rows})});
 const out=await response.json().catch(()=>null);
 if(!response.ok)throw Object.assign(Error(out?.error||'没有收到保存确认。'),{status:response.status});
 if(!Array.isArray(out?.rows)||!Array.isArray(out?.ids))throw Error('没有收到保存确认，可原样重试。');
 if(live!==current)throw Error('小屋已切换。');
 const latest=new Map(out.rows.map(x=>[x.id,x])),ids=new Set(out.ids);
 const remaining=(live.purchases||[]).filter(p=>!ids.has(p.id)||latest.has(p.id)&&(p._rev??1)>latest.get(p.id)._rev);
 const retained=new Set(remaining.map(p=>p.id));
 live.purchases=[...out.rows.filter(p=>!retained.has(p.id)),...remaining];
 return out;
}
