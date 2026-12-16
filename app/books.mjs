import {taskIntakeReturn} from './task-origin.mjs';
import {isoDate,backfillInventoryOriginParams,purchasedInventoryOriginParams,readingCoverOriginParams} from './ledger.mjs';
// Evidence comes only from the local holdings and fields entered by the user.
export const normText = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu,'');
export function isbnKey(s) {
 const i=String(s??'').normalize('NFKC').toUpperCase().replace(/[-\s]/g,'');
 if(/^\d{13}$/.test(i) && /^(978|979[1-9])/.test(i) && [...i].reduce((a,n,k)=>a+Number(n)*(k%2?3:1),0)%10===0) return i;
 if(!/^\d{9}[\dX]$/.test(i) || [...i].reduce((a,n,k)=>a+(n==='X'?10:Number(n))*(10-k),0)%11) return '';
 const base='978'+i.slice(0,9);
 return base+(10-[...base].reduce((a,n,k)=>a+Number(n)*(k%2?3:1),0)%10)%10;
}
export function editionSelection(hits,isbn,requested){
 const key=isbnKey(isbn);
 const eligible=key?hits.filter(h=>isbnKey(h.book.isbn)===key):hits;
 return eligible.find(h=>h.book.id===requested)||eligible[0]||null;
}
const editionFields=['name','author','translator','publisher','edition','language','tag','toc','summary','medium','minMonths','maxMonths'];
export const verifiedBookISBN = d => d?.isbnSource==='candidate'?'':isbnKey(d?.isbn);
function cleanCandidate(row,{newCover=false}={}){
 const {editionSelection:prev,chosenFrom,...kept}=row;
 if(prev){
  for(const k of editionFields)if(Object.hasOwn(prev.fields||{},k)&&prev.fields[k]===kept[k])delete kept[k];
  if(!newCover&&prev.cover&&prev.cover===kept.photo)delete kept.photo;
 }else if(chosenFrom)kept.editionNeedsReview=true;
 if(row.isbnSource==='candidate'){
  delete kept.isbn;delete kept.isbnSource;delete kept.editionId;delete kept.wishlistId;
 }
 return kept;
}
export function rejectEdition(draft){
 const d=cleanCandidate(draft);
 if(!draft.editionSelection&&draft.chosenFrom){delete d.editionId;delete d.wishlistId;}
 return d;
}
export function editionPatch(draft,book,inputISBN,source='owned'){
 const expected=verifiedBookISBN(draft)||isbnKey(inputISBN),incoming=isbnKey(book?.isbn);
 if(expected&&incoming!==expected)throw Error('候选版本的 ISBN 与已核验号码不同；请保留原号码并手动填写。');
 const base=cleanCandidate(draft);
 const fields=Object.fromEntries(editionFields.filter(k=>book[k]!=null&&book[k]!==''&&(base[k]==null||base[k]===''||k==='name'&&base.name==='新图书')).map(k=>[k,book[k]]));
 const cover=base.photo?null:book.photo||null;
 return {...base,...fields,isbn:expected||incoming,isbnSource:expected?'entered':incoming?'candidate':'',
  chosenFrom:book.id,...(cover?{photo:cover}:{}),editionSelection:{id:book.id,source,isbn:expected||incoming,fields,...(cover?{cover}:{})}};
}
export function bookISBNChange(row,next,{newCover=false}={}){
 const isbn=isbnKey(next);
 if(isbn===isbnKey(row.isbn))return {...row,isbn,isbnSource:'entered'};
 const kept=cleanCandidate(row,{newCover});
 if(!row.editionSelection&&(row.editionId||row.wishlistId))kept.editionNeedsReview=true;
 delete kept.editionId;delete kept.wishlistId;
 return {...kept,isbn,isbnSource:'entered'};
}
export function bookMatchQuery(params,d){
 const raw=(params.get('q')||'').trim().slice(0,140),typed=(params.get('isbn')||'').trim().slice(0,26);
 const explicit=verifiedBookISBN(d),queryISBN=isbnKey(raw),fromParam=isbnKey(typed);
 return {name:raw&&!queryISBN?raw:d?.name==='新图书'?'':d?.name,author:d?.author,
  isbn:explicit||fromParam||queryISBN||'',verified:explicit,invalid:!!(!explicit&&(typed&&!fromParam||/^[\d\sXx-]{9,18}$/.test(raw)&&!queryISBN))};
}
export function matchCandidates(active,archive,catalog,q){
 if(q.invalid)return [];
 const rankCatalog=candidates(catalog,q).filter(h=>h.rank>1&&!h.member).map(x=>({...x,held:false,source:'catalog'}));
 const known=new Map([...active,...archive].map(b=>[b.id,b]));
 const heights=[...candidates(active,q,{archive}).filter(x=>x.rank>1).map(x=>{
  const linked=x.member?.bookId&&known.get(x.member.bookId);
  return {...x,source:x.member?'member':x.held?'owned':'archive',linked:linked||null};
 }),...rankCatalog];
 const completeness=x=>['photo','publisher','author','translator','edition','medium'].reduce((n,k)=>n+Number(!!x.book[k]),0);
 return heights.map((h,i)=>({...h,key:h.source+'~'+h.book.id+(h.member?'~'+i:''),selectable:['owned','catalog'].includes(h.source)&&(!q.isbn||isbnKey(h.book.isbn)===q.isbn)}))
  .sort((a,b)=>Number(b.selectable)-Number(a.selectable)||b.rank-a.rank||Number(b.held)-Number(a.held)||completeness(b)-completeness(a));
}
export function catalogWishlistMatch(edition,rows){
 if(!edition?.id||!Array.isArray(rows))return null;
 const isbn=isbnKey(edition.isbn);
 return rows.find(row=>isbn?isbnKey(row.isbn)===isbn:row.editionId===edition.id&&!isbnKey(row.isbn))||null;
}
export function wishlistCheckContext(params){
 const keys=['fromWishlist','wishStatus','wishQ','wishShelf'];
 if(keys.some(key=>params.getAll(key).length>1))return null;
 const id=params.get('fromWishlist')||'',status=params.get('wishStatus')||'',term=params.get('wishQ')||'';
 if(!/^[A-Za-z0-9_-]{1,160}$/.test(id)||status&&!['想读','已购买'].includes(status)||term!==term.trim().slice(0,100))return null;
 const shelf=wishlistShelfScope(params,'wishShelf');
 return {id,status,term,...(shelf===null?{}:{shelf})};
}
function wishlistCatalogParams(params,entry){
 const once=k=>params.getAll(k).length===1?params.get(k):'';
 const origin=once('wishCatalog'),result=new URLSearchParams();
 if(once('wishEntry')!==entry||!/^[A-Za-z0-9_-]{1,160}$/.test(origin||''))return result;
 result.set('wishCatalog',origin);result.set('wishEntry',entry);
 const lookup=once('wishCatalogLookup');
 if(lookup&&isbnKey(lookup)===lookup)result.set('wishCatalogLookup',lookup);
 const discover=recommendationReturnParams(params.getAll('wishCatalogRecommendation'),'discover');
 if(discover)result.set('wishCatalogRecommendation',discover);
 return result;
}
function recommendationShelfScope(query,key='shelf'){
 const values=query.getAll(key);
 if(values.length!==1||values[0].length>1800)return null;
 const filters=bookManagementCheckParams(new URLSearchParams({fromBookManagement:values[0]}));
 return filters?.get('inventoryStatus')==='曾经持有'?null:filters;
}
export function wishlistShelfScope(query,key='shelf'){
 const scope=recommendationShelfScope(query,key);
 return scope?String(scope):null;
}
function recommendationWishScope(query){
 const values=query.getAll('wishList');
 if(values.length!==1||values[0].length>3000)return null;
 const q=new URLSearchParams(values[0]),keys=[...q.keys()],status=q.get('status')||'',term=q.get('q')||'';
 const originKeys=['wishCatalog','wishEntry','wishCatalogLookup','wishCatalogRecommendation'];
 if(new Set(keys).size!==keys.length||keys.some(key=>!['status','q','shelf',...originKeys].includes(key))||
  status&&!['想读','已购买'].includes(status)||term!==term.trim().slice(0,100))return null;
 const shelf=wishlistShelfScope(q);
 if(q.has('shelf')&&shelf===null)return null;
 const scope=new URLSearchParams();
 if(status)scope.set('status',status);if(term)scope.set('q',term);if(shelf!==null)scope.set('shelf',shelf);
 if(originKeys.some(key=>q.has(key))){
  const catalog=q.get('wishCatalog'),entry=q.get('wishEntry'),valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(id);
  if(shelf!==null||!valid(catalog)||!valid(entry))return null;
  scope.set('wishCatalog',catalog);scope.set('wishEntry',entry);
  const lookup=q.get('wishCatalogLookup');
  if(lookup!==null){if(!lookup||isbnKey(lookup)!==lookup)return null;scope.set('wishCatalogLookup',lookup);}
  const origin=q.get('wishCatalogRecommendation');
  if(origin!==null){
   if(origin.length>3000)return null;
   const discover=new URLSearchParams(origin);
   if(discover.getAll('wishList').length>1)return null;
   // Carry the original discovery filters, never another wishlist round trip.
   discover.delete('wishList');
   const clean=recommendationReturnParams([String(discover)],'discover');
   if(!clean)return null;
   scope.set('wishCatalogRecommendation',clean);
  }
 }
 return scope;
}
export function recommendationWishlistBack(query){
 const scope=recommendationWishScope(query);
 return scope?'/books/wishlist'+(scope.size?'?'+scope:''):'';
}
export function recommendationShelfBack(query){
 const filters=recommendationShelfScope(query);
 return filters?booksURL('/bookshelf',filters,{batch:''})+'#shelf-next':'/bookshelf';
}
const recommendationFilters=mode=>({tag:60,language:40,months:3,...(mode==='discover'?{budget:16}:{})});
export function recommendationParams(query,mode){
 const result=new URLSearchParams({mode}),wish=recommendationWishScope(query),shelf=recommendationShelfScope(query);
 if(wish)result.set('wishList',wish);else if(shelf)result.set('shelf',shelf);
 for(const [key,limit] of Object.entries(recommendationFilters(mode))){
  const values=query.getAll(key);
  if(values.length===1&&values[0].length<=limit)result.set(key,values[0]);
  else if((key==='months'||key==='budget')&&values.length)result.set(key,'');
 }
 return result;
}
export function recommendationReturnParams(values,mode){
 if(values.length!==1||values[0].length>5500)return null;
 const q=new URLSearchParams(values[0]),keys=[...q.keys()],allowed=recommendationFilters(mode);
 if(q.get('mode')!==mode||keys.some(k=>!['mode','shelf','wishList'].includes(k)&&!Object.hasOwn(allowed,k))||
  new Set(keys).size!==keys.length||q.has('shelf')&&!recommendationShelfScope(q)||q.has('wishList')&&!recommendationWishScope(q))return null;
 return recommendationParams(q,mode);
}
// Only a recommendation Compare link may carry its internal, bounded list filters.
export function discoveryCompareParams(params){
 const keys=[...params.keys()];
 if(keys.some(k=>!['left','right','fromDiscoveryCompare'].includes(k))||new Set(keys).size!==keys.length)return null;
 return recommendationReturnParams(params.getAll('fromDiscoveryCompare'),'discover');
}
export function bookManagementCheckParams(params){
 const values=params.getAll('fromBookManagement');
 if(values.length!==1||values[0].length>2600)return null;
 const q=new URLSearchParams(values[0]),keys=[...q.keys()],allowed={
  q:v=>v.length<=140,theme:v=>v.length<=60,format:v=>['single','set'].includes(v),
  readingStatus:v=>bookReadingStates.includes(v),inventoryStatus:v=>[...bookInventoryStates,'曾经持有'].includes(v),
  sort:v=>['name','author','latest'].includes(v),page:v=>/^[1-9][0-9]{0,5}$/.test(v)
 };
 if(new Set(keys).size!==keys.length||keys.some(k=>!Object.hasOwn(allowed,k)||!allowed[k](q.get(k))))return null;
 return q;
}
export function catalogEvidenceContext(params){
 const keys=['fromCatalogEvidence','catalogStep','fromLocalISBN','fromRecommendation','wishDetail'];
 if(keys.some(key=>params.getAll(key).length>1))return null;
 const id=params.get('fromCatalogEvidence')||'',step=params.get('catalogStep')||'';
 const local=isbnKey(params.get('fromLocalISBN'))||'',discovery=params.get('fromRecommendation')||'';
 const wish=params.get('wishDetail')||'';
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id)||!['check','compare'].includes(step)||discovery.length>5500||wish.length>7000)return null;
 return {id,step,local,discovery,wish};
}
export function bookDraftShelf(params){
 const values=params.getAll('draftShelf');
 return values.length===1&&['book','all','today-book','today-all'].includes(values[0])?values[0]:'';
}
export function bookDraftShelfBack(shelf,id=''){
 const p=new URLSearchParams();
 if(shelf==='book'||shelf==='today-book')p.set('type','book');
 if(shelf==='today-book'||shelf==='today-all')p.set('fromToday','pending');
 return '/drafts'+(p.size?'?'+p:'')+(/^[A-Za-z0-9_-]{1,100}$/.test(id)?'#draft-row-'+encodeURIComponent(id):'');
}
export function bookDraftShelfLink(path,shelf){
 return shelf?path+(path.includes('?')?'&':'?')+new URLSearchParams({draftShelf:shelf}):path;
}
export function shelfEntryReturn(q){
 const marker=q.getAll('fromShelf'),scope=q.getAll('shelfIntake');
 if(marker.length!==1||marker[0]!=='1'||scope.length>1||scope[0]?.length>1000)return '';
 const params=scope.length?new URLSearchParams(scope[0]):q;
 return booksURL('/bookshelf',params,{batch:''});
}
export function shelfCheckContext(params){
 const q=new URLSearchParams({fromShelf:'1'});
 const source=new URL(booksURL('/bookshelf',params,{batch:''}),'https://local.invalid').searchParams;
 if(source.size)q.set('shelfIntake',source);
 return q;
}
export function bookIntakeReturn(params){
 const managed=bookManagementCheckParams(params);
 if(managed)return '/books'+(managed.size?'?'+managed:'');
 return shelfEntryReturn(params);
}
export function catalogIntakeOrigin(params){
 const values=params.getAll('catalogIntakeOrigin'),raw=values[0];
 if(values.length!==1||!raw||raw.length>12000)return null;
 const context=new URLSearchParams(raw),id=context.get('id'),keys=[...context.keys()];
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id||'')||new Set(keys).size!==keys.length||
  keys.some(key=>!['id','fromLocalISBN','fromRecommendation','wishDetail'].includes(key)))return null;
 return {id,context,raw};
}
export function bookDraftContinuationLink(path,params,draft){
 const shelf=bookDraftShelf(params);
 if(shelf){
  if(new URL(path,'https://local.invalid').searchParams.has('draftShelf'))return path;
  return bookDraftShelfLink(path,shelf);
 }
 const wish=wishlistCheckContext(params),catalog=draft?.kind==='books'&&catalogIntakeOrigin(params);
 if(wish&&draft?.wishlistId===wish.id){
  const query=new URLSearchParams({fromWishlist:wish.id,...(wish.status?{wishStatus:wish.status}:{}),...(wish.term?{wishQ:wish.term}:{}),...(wish.shelf===undefined?{}:{wishShelf:wish.shelf})});
  if(catalog)query.set('catalogIntakeOrigin',catalog.raw);
  return path+(path.includes('?')?'&':'?')+query;
 }
 if(catalog){
  const to=new URL(path,'https://local.invalid');to.searchParams.set('catalogIntakeOrigin',catalog.raw);
  return to.pathname+to.search+to.hash;
 }
 const managed=draft?.kind==='books'&&bookManagementCheckParams(params);
 if(managed){
  const to=new URL(path,'https://local.invalid');to.searchParams.set('fromBookManagement',managed);
  return to.pathname+to.search+to.hash;
 }
 const shelfReturn=draft?.kind==='books'&&shelfEntryReturn(params);
 if(!shelfReturn){
  const task=draft?.kind==='books'&&taskIntakeReturn(params);
  if(!task)return path;
  const to=new URL(path,'https://local.invalid');to.searchParams.set('captureTasks',task);
  return to.pathname+to.search+to.hash;
 }
 const to=new URL(path,'https://local.invalid'),src=new URL(shelfReturn,to.origin).searchParams;
 to.searchParams.set('fromShelf','1');if(src.size)to.searchParams.set('shelfIntake',src);
 return to.pathname+to.search+to.hash;
}
export function bookSetCheckContext(params){
 const values=params.getAll('setCheck'),raw=values[0];
 if(values.length!==1||!raw||raw.length>1800)return null;
 const data=new URLSearchParams(raw);
 const allowed=['set','copy','name','edit','source'],keys=[...data.keys()];
 if(keys.some(k=>!allowed.includes(k))||keys.length!==new Set(keys).size)return null;
 const set=data.get('set'),copy=data.get('copy'),name=data.get('name')||'',edit=data.get('edit'),source=new URLSearchParams(data.get('source')||'');
 const id=/^[-A-Za-z0-9_]{1,100}$/;
 if(!id.test(set||'')||copy&&!id.test(copy)||!copy&&(!name||name.length>160)||edit&&edit!=='1')return null;
 const filterKeys=[...source.keys()],filters=['q','theme','format','readingStatus','inventoryStatus','sort','page','from'];
 if(filterKeys.some(k=>!filters.includes(k))||filterKeys.length!==new Set(filterKeys).size)return null;
 return {raw,set,copy,name,edit:edit==='1',source};
}
function ownedBookDetailOrigin(params,key){
 const all=params.getAll(key),raw=all[0]||'';
 if(all.length!==1||raw.length>12000||!/^\/books\/[A-Za-z0-9_-]{1,100}(?:\?[^#]*)?$/.test(raw))return null;
 const u=new URL(raw,'https://local.invalid');
 if(u.pathname+u.search!==raw)return null;
 return {id:u.pathname.slice(7),href:raw};
}
export const bookDetailCompareOrigin=params=>ownedBookDetailOrigin(params,'fromBookCompare');
export const setMemberDetailOrigin=params=>ownedBookDetailOrigin(params,'fromSetMemberDetail');
export function bookEvidenceURL(path,params,draftId,extra={}){
 const query=new URLSearchParams();
 if(draftId){
  const shelf=bookDraftShelf(params);if(shelf)query.set('draftShelf',shelf);
  if(path==='/books/check'||path==='/books/compare'){query.set('draftId',draftId);if(params.get('from')==='matches')query.set('from','matches');}
 }
 for(const [k,lim] of Object.entries({q:140,isbn:26,...(draftId?{pick:180}:{candidateId:100})})){
  const v=params.get(k);if(v)query.set(k,v.slice(0,lim));
 }
 const wish=!draftId&&['/books/check','/books/compare'].includes(path)?wishlistCheckContext(params):null;
 if(wish){query.set('fromWishlist',wish.id);if(wish.status)query.set('wishStatus',wish.status);if(wish.term)query.set('wishQ',wish.term);if(wish.shelf!==undefined)query.set('wishShelf',wish.shelf);if(params.getAll('showCopies').length===1&&params.get('showCopies')==='1')query.set('showCopies','1');for(const [k,v] of wishlistCatalogParams(params,wish.id))query.set(k,v);}
 const catalog=!draftId&&!wish&&['/books/check','/books/compare'].includes(path)?catalogEvidenceContext(params):null;
 if(catalog){
  query.set('fromCatalogEvidence',catalog.id);query.set('catalogStep',catalog.step);
  if(catalog.wish)query.set('wishDetail',catalog.wish);
  if(catalog.local)query.set('fromLocalISBN',catalog.local);if(catalog.discovery)query.set('fromRecommendation',catalog.discovery);
 }
 const set=!draftId&&!wish&&!catalog&&['/books/check','/books/compare'].includes(path)?bookSetCheckContext(params):null;
 if(set)query.set('setCheck',set.raw);
 const management=!draftId&&!params.has('draftId')&&!wish&&!catalog&&!set&&['/books/check','/books/compare'].includes(path)?bookManagementCheckParams(params):null;
 if(management)query.set('fromBookManagement',String(management));
 const discovery=path==='/books/compare'&&!params.has('draftId')?discoveryCompareParams(params):null;
 if(discovery)query.set('fromDiscoveryCompare',String(discovery));
 const bookSource=path==='/books/compare'&&!params.has('draftId')&&!wish&&!catalog&&!set&&!management&&!discovery?bookDetailCompareOrigin(params):null;
 if(bookSource)query.set('fromBookCompare',bookSource.href);
 if(!draftId&&!params.has('draftId')&&!wish&&!catalog&&!set&&!management&&!discovery&&['/books/check','/books/compare'].includes(path)){
  const shelf=shelfEntryReturn(params);
  if(shelf)for(const [k,v] of shelfCheckContext(new URL(shelf,'https://local.invalid').searchParams))query.set(k,v);
 }
 for(const [k,v] of Object.entries(extra))if(v)query.set(k,v);
 return path+(query.size?'?'+query:'');
}
export function bookDraftEvidenceURL(path,params,draft,extra={}){
 const book=draft?.kind==='books'?draft:null;
 const safe=new URLSearchParams(params);
 if(!book&&safe.has('draftId'))for(const key of ['fromWishlist','wishStatus','wishQ','wishShelf'])safe.delete(key);
 const target=bookEvidenceURL(path,safe,book?.id,extra);
 return book?bookDraftContinuationLink(target,params,book):target;
}
export function bookCheckQuery(params,draft=null,reference=null){
 const raw=(params.get('q')||'').trim().slice(0,140),typed=(params.get('isbn')||'').trim().slice(0,26);
 const given=isbnKey(raw),explicit=isbnKey(typed),verified=verifiedBookISBN(draft);
 const numbers=new Set([given,explicit,verified].filter(Boolean));
 const codeLike=/^[\d\sX-]{9,26}$/i.test(raw.normalize('NFKC'));
 const conflict=numbers.size>1,invalid=!!(typed&&!explicit||codeLike&&!given);
 const text=raw&&!given&&!codeLike?raw:'';
 const number=verified||explicit||given||isbnKey(draft?.isbn),candidateISBN=isbnKey(reference?.isbn);
 const accepted=reference&&(!number||candidateISBN===number)&&(!text||normText(reference.name)===normText(text));
 const isbn=number||(accepted?candidateISBN:'');
 const base=draft||(accepted?reference:null);
 return {name:text||(base?.name==='新图书'?'':base?.name)||'',author:base?.author,tag:base?.tag,
  input:raw||typed||base?.name||(verified||''),isbn,verified,conflict,invalid,has:!!(raw||typed||base)};
}
export function checkBookGroups(active,archived,catalog,q){
 const out={exact:[],editions:[],members:[],topics:[],history:[],unknown:0};
 if(!q.has||q.invalid||q.conflict)return out;
 const anchor=q.isbn&&[...active,...archived,...catalog].find(b=>isbnKey(b.isbn)===q.isbn);
 const intent={...q,name:q.name||anchor?.name,author:q.author||anchor?.author,tag:q.tag||anchor?.tag};
 const hits=candidates(active,intent,{archive:archived});
 for(const h of hits){
  if(!h.held){if(h.rank>=2)out.history.push(h);continue;}
  if(h.member){out.members.push(h);continue;}
  if(h.rank===4)out.exact.push(h);
  else if(h.rank>=2)out.editions.push(h);
  else out.topics.push(h);
 }
 const byId=new Map(active.map(b=>[b.id,b])),title=normText(intent.name);
 for(const book of active.filter(b=>b.format==='set')){
  const list=book.members||[];
  if(!Number.isInteger(Number(book.setCount))||Number(book.setCount)<=0||list.length<Number(book.setCount)||
    list.some(m=>!byId.get(m.bookId)||byId.get(m.bookId).format==='set'))out.unknown++;
  for(const member of list){
   const linked=byId.get(member.bookId);
   if(!linked||linked.format==='set')continue;
   const linkedISBN=isbnKey(linked.isbn),same=!!intent.isbn&&intent.isbn===linkedISBN;
   if(same||title&&normText(linked.name)===title){
    out.members.push({book,member,held:true,type:'套装册目',reason:same?'关联单册的 ISBN 一致':'关联单册书名相同，版本仍需核对'});
   }
  }
 }
 return out;
}
// These suggestions are editable queries, never evidence about edition or ownership.
export function nearbyBookTitles(active,name){
 const query=[...normText(name)];
 if(query.length<4||query.length>42||(!query.some(c=>/\p{Script=Han}/u.test(c))&&query.length<6))return [];
 const near=other=>{
  const candidate=[...other];
  if(Math.abs(query.length-candidate.length)>1)return false;
  const [short,long]=query.length<=candidate.length?[query,candidate]:[candidate,query];
  let i=0,j=0,edits=0;
  while(i<short.length&&j<long.length){
   if(short[i]===long[j]){i++;j++;continue;}
   if(++edits>1)return false;
   if(short.length===long.length)i++;
   j++;
  }
  return edits+long.length-j===1;
 };
 const results=new Map();
 for(const book of active){
  if(!book?.name||book.deleted||book.archived)continue;
  const title=book.name.trim().slice(0,140),key=normText(title);
  if(!results.has(key)&&near(key))results.set(key,title);
  if(results.size>3)return [];
 }
 return [...results.values()].sort((a,b)=>a.localeCompare(b,'zh-CN'));
}
export function detectedISBNs(codes){
 return [...new Set(codes.filter(x=>x?.format==='ean_13'&&/^\d{13}$/.test(x.rawValue)).map(x=>isbnKey(x.rawValue)).filter(Boolean))];
}
export function candidates(owned, query, {archive=[]}={}) {
 const q=normText(query.name), a=normText(query.author), i=isbnKey(query.isbn), tag=normText(query.tag), hits=[];
 for(const book of [...owned,...archive]){
  const key=isbnKey(book.isbn);
  const title=normText(book.name),author=normText(book.author);
  const held=!book.archived;
  let type,reason,rank;
  if(i&&key&&i===key){type='同版 ISBN';reason='标准化的 ISBN 一致';rank=4;}
  else if(q&&title===q&&a&&a===author){type=key&&i?'同作品、ISBN 不同':'可能是同一作品';reason='书名、作者相同';rank=3;}
  else if(q && title.includes(q)){type='书名候选';reason='书名匹配，但版本尚未核实';rank=2;}
  else if(tag&&normText(book.tag)===tag){type='同主题';reason='主题相同，不代表内容重复';rank=1;}
  if(rank)hits.push({book,type,reason,rank,held});
  if(book.format!=='set')continue;
  for(const member of book.members??[]){
   if(member.bookId && owned.some(x=>x.id===member.bookId))continue; // represented above
   if(q && normText(member.name)===q)hits.push({book,member,type:'套装册目',reason:'册目标题一致，子册版本未核实',rank:2,held});
  }
 }
 return hits.sort((a,b)=>b.rank-a.rank || Number(b.held)-Number(a.held));
}
function contents(value){
 const titles=new Map();
 for(const raw of String(value??'').slice(0,6000).split(/[\n；;]+/)){
  const title=raw.normalize('NFKC').trim().replace(/^\d{1,3}(?:、\s*|[.)]\s+)/,'').trim();
  const key=title.toLowerCase().replace(/\s+/g,' ');
  if(key&&!titles.has(key))titles.set(key,title);
 }
 return titles;
}
export function compareBooks(left,right) {
 const l=contents(left.toc),r=contents(right.toc),both=!!(l.size&&r.size);
 return {sameTag:!!normText(left.tag)&&normText(left.tag)===normText(right.tag),both,
  left:[...l.values()],right:[...r.values()],
  common:both?[...l].filter(([key])=>r.has(key)).map(([,title])=>title):[],
  leftOnly:both?[...l].filter(([key])=>!r.has(key)).map(([,title])=>title):[],
  rightOnly:both?[...r].filter(([key])=>!l.has(key)).map(([,title])=>title):[],
  coverage:both?'两边均有目录':l.size||r.size?'只有一边有目录':'两边均无目录'};
}
export const compareBookRef=(source,id)=>source+'~'+id;
export function compareBookChoices(owned,archive,catalog){
 const all=[...owned.map(book=>({source:'owned',book})),...archive.map(book=>({source:'archive',book})),...catalog.map(book=>({source:'catalog',book}))];
 const counts=new Map();
 for(const x of all)counts.set(x.book.id,(counts.get(x.book.id)||0)+1);
 return all.map(x=>({...x,key:compareBookRef(x.source,x.book.id),value:counts.get(x.book.id)===1?x.book.id:compareBookRef(x.source,x.book.id)}));
}
export function compareBookSelection(candidates,key){
 return candidates.find(x=>x.key===key||x.value===key)||null;
}
export function recommendationAge(book,months){
 const min=book.minMonths!=null&&book.minMonths!==''&&Number.isInteger(Number(book.minMonths))&&Number(book.minMonths)>=0&&Number(book.minMonths)<=216?Number(book.minMonths):null;
 const max=book.maxMonths!=null&&book.maxMonths!==''&&Number.isInteger(Number(book.maxMonths))&&Number(book.maxMonths)>=0&&Number(book.maxMonths)<=216?Number(book.maxMonths):null;
 return {min,max,match:months==null||(min==null||months>=min)&&(max==null||months<=max)};
}
const rotationKey=b=>verifiedBookISBN(b)?'isbn:'+verifiedBookISBN(b):'copy:'+b.id;
export function ownedPicks(books,logs,{theme='',language='',months=null,childId,archive=[],editions=[],asOf}={}) {
 const saved=new Map(),last=new Map(),lastCopy=new Map();
 const byId=new Map([...archive,...books].filter(x=>x.format!=='set').map(x=>[x.id,x]));
 const catalog=new Set(editions.map(x=>x.id));
 const children=new Set(logs.filter(x=>!x.deleted&&!x.archived).map(x=>x.childId).filter(Boolean));
 const current=childId||(!children.size?null:children.size===1?[...children][0]:null);
 const allowLegacy=children.size===0||children.size===1&&children.has(current);
 const recent=(m,k,d)=>{if(d>(m.get(k)||''))m.set(k,d);};
 for(const r of logs){
  if(r.archived||r.deleted||!isoDate(r.date)||asOf&&r.date>asOf||(r.childId?r.childId!==current:!allowLegacy))continue;
  const ref=byId.get(r.bookId),isbn=isbnKey(r.isbn);
  if(r.editionId){if(!r.bookId&&catalog.has(r.editionId)&&isbn&&['图书馆','借阅'].includes(r.source))recent(last,'isbn:'+isbn,r.date);continue;}
  if(!ref)continue;
  // Unidentified old dates affect the recorded physical copy only.
  if(!isbn||isbn===verifiedBookISBN(ref))recent(lastCopy,ref.id,r.date);
  if(isbn)recent(last,'isbn:'+isbn,r.date);
 }
 for(const x of books){
  if(x.deleted||bookInventory(x)!=='在家'||x.exclude||x.format==='set')continue;
  if((theme&&x.tag!==theme)||(language&&x.language!==language)||!recommendationAge(x,months).match)continue;
  const key=rotationKey(x), a=saved.get(key)??[];
  a.push(x);saved.set(key,a);
 }
 return [...saved].map(([key,copies])=>{
  copies.sort((a,b)=>(lastCopy.get(a.id)||'').localeCompare(lastCopy.get(b.id)||'')||String(a.id).localeCompare(String(b.id)));
  return {book:copies[0],copies,last:[last.get(key)||'',...copies.map(x=>lastCopy.get(x.id)||'')].sort().at(-1)||''};
 }).sort((a,b)=>a.last.localeCompare(b.last)||a.book.name.localeCompare(b.book.name,'zh-CN'));
}

export const catalogSourceLabel=b=>b?.catalogEvidence?.provider==='openlibrary'&&b.catalogEvidence.isbn===isbnKey(b.isbn)?'Open Library · ISBN 已匹配':'手动登记';
export const referenceCents=value=>{
 const s=String(value??'').trim();
 if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(s))return null;
 const [whole,decimal='']=s.split('.');
 return Number(whole)*100+Number(decimal.padEnd(2,'0'));
};
export function discoveryPicks(rows,books,{theme='',language='',months=null,budget=null}={}){
 const owned=new Set(books.filter(x=>!x.archived&&!x.deleted).map(verifiedBookISBN).filter(Boolean));
 return rows.filter(b=>!b.deleted&&!b.archived&&!b.exclude&&!owned.has(verifiedBookISBN(b))&&(!theme||b.tag===theme)&&
  (!language||b.language===language)&&recommendationAge(b,months).match&&
  (budget==null||!Number.isSafeInteger(b.referencePrice)||b.referencePrice<=budget))
  .sort((a,b)=>Number(Number.isSafeInteger(b.referencePrice))-Number(Number.isSafeInteger(a.referencePrice)));
}

export const bookReadingStates=['未读','常读'];
export const bookInventoryStates=['在家','借出','暂收起'];
export function bookReading(b){return (b?.readingStatus===''||bookReadingStates.includes(b?.readingStatus))?b.readingStatus:bookReadingStates.includes(b?.status)?b.status:b?.status==='借出'?'':'未读';}
export function bookInventory(b){return b?.archived?'曾经持有':bookInventoryStates.includes(b?.inventoryStatus)?b.inventoryStatus:bookInventoryStates.includes(b?.status)?b.status:'在家';}
export function bookStates(b,fields={}){
 const reading=fields.readingStatus??bookReading(b),stock=fields.inventoryStatus??(bookInventory(b)==='曾经持有'?(b.inventoryStatus||(b.status==='借出'?'借出':'在家')):bookInventory(b));
 return {readingStatus:reading,inventoryStatus:stock,status:stock==='借出'?'借出':reading||''};
}
const keys=['q','theme','format','readingStatus','inventoryStatus','sort','page','batch'];
export const bookListOrigin=p=>['books','shelf','shelf-next'].includes(p.get('from'))?p.get('from'):'';
export const shelfBookAnchor=id=>'shelf-book-'+encodeURIComponent(id);
export {readingCoverOriginParams};
export function booksURL(path,p,opts={}){
 const out=new URLSearchParams();
 for(const k of keys){
  const v=Object.hasOwn(opts,k)?opts[k]:p.get(k)||(k==='theme'?p.get('tag'):k==='readingStatus'&&bookReadingStates.includes(p.get('status'))?p.get('status'):k==='inventoryStatus'&&bookInventoryStates.includes(p.get('status'))?p.get('status'):'');
  if(v)out.set(k,String(v));
 }
 if(path==='/bookshelf'){out.delete('batch');if(out.get('inventoryStatus')==='曾经持有')out.delete('inventoryStatus');}
 const from=opts.from===true?'books':opts.from;
 if(['books','shelf','shelf-next'].includes(from))out.set('from',from);
 const managed=Object.hasOwn(opts,'managedSet')?opts.managedSet:p.getAll('managedSet').length===1?p.get('managedSet'):'';
 if(from==='books'&&/^\/books\/[-A-Za-z0-9_]{1,100}(?:\/edit)?$/.test(path)&&/^[-A-Za-z0-9_]{1,100}$/.test(managed||''))
  out.set('managedSet',managed);
 if(path!=='/books/new'&&/^\/(?:books|book-sets)\/[-A-Za-z0-9_]{1,100}(?:\/edit)?$/.test(path)){
  const ledger=purchasedInventoryOriginParams(p)||backfillInventoryOriginParams(p);
  const reading=!from&&path.startsWith('/books/')?readingCoverOriginParams(p):null;
  const direct=ledger||reading;
  if(direct)for(const [key,value] of direct)out.set(key,value);
 }
 return path+(out.size?'?'+out.toString():'');
}
export function bookShelfReturn(p,id,{anchor=true}={}){
 const from=bookListOrigin(p);
 if(from!=='shelf'&&from!=='shelf-next')return '';
 const target=booksURL('/bookshelf',p,{batch:''});
 return !anchor?target:target+(from==='shelf-next'?'#shelf-next':/^[A-Za-z0-9_-]{1,100}$/.test(id||'')?'#'+shelfBookAnchor(id):'');
}
export function managedBookQuery(books,p){
 const q=String(p.get('q')||'').trim(),theme=p.get('theme')||p.get('tag')||'',format=p.get('format')||'',legacy=p.get('status');
 const reading=bookReadingStates.includes(p.get('readingStatus')||legacy)?p.get('readingStatus')||legacy:'';
 const inventory=[...bookInventoryStates,'曾经持有'].includes(p.get('inventoryStatus')||legacy)?p.get('inventoryStatus')||legacy:'';
 const sort=p.get('sort')||'latest',term=normText(q),key=isbnKey(q);
 const matches=books.filter(b=>b&&!b.deleted&&(inventory?bookInventory(b)===inventory:!b.archived)&&(!theme||b.tag===theme)&&
  (!['single','set'].includes(format)||(b.format==='set'?'set':'single')===format)&&(!reading||(b.format!=='set'&&bookReading(b)===reading))&&
  (!q||(key?isbnKey(b.isbn)===key:term&&[b.name,b.author,b.tag,b.isbn].some(v=>normText(v).includes(term)))));
 if(sort==='name'||sort==='author')matches.sort((a,b)=>String(a[sort]||'').localeCompare(String(b[sort]||''),'zh-CN',{numeric:true}));
 return {q,theme,reading,inventory,format,sort,matches};
}
export function bookPage(rows,p,size=6){
 const pages=Math.max(1,Math.ceil(rows.length/size)),page=Math.min(pages,Math.max(1,Math.floor(Number(p.get('page')))||1));
 return {pages,page,items:rows.slice((page-1)*size,page*size)};
}
export function groupBookRows(matches,all){
 const records=new Map(all.filter(b=>!b.deleted).map(b=>[b.id,b])),groupedIds=new Set();
 const members=new Map();
 for(const b of matches){
  if(b.format!=='set')continue;
  const seen=new Set(),rows=[];
  for(const m of b.members||[]){
   const linked=m.bookId&&records.get(m.bookId);
   if(linked&&linked.format!=='set'){
    if(seen.has(linked.id))continue;
    seen.add(linked.id);groupedIds.add(linked.id);rows.push({linked,name:linked.name});
   }else rows.push({name:m.name||'册目未命名'});
  }
  members.set(b.id,rows);
 }
 return {rows:matches.filter(b=>b.format==='set'||!groupedIds.has(b.id)),members,singles:matches.filter(b=>b.format!=='set').length};
}
