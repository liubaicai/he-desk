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
export function bookEvidenceURL(path,params,draftId,extra={}){
 const query=new URLSearchParams();
 if(draftId){
  if(path==='/books/check'||path==='/books/compare'){query.set('draftId',draftId);if(params.get('from')==='matches')query.set('from','matches');}
 }
 for(const [k,lim] of Object.entries({q:140,isbn:26,...(draftId?{pick:180}:{candidateId:100})})){
  const v=params.get(k);if(v)query.set(k,v.slice(0,lim));
 }
 for(const [k,v] of Object.entries(extra))if(v)query.set(k,v);
 return path+(query.size?'?'+query:'');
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
export function ownedPicks(books,logs,{theme='',language='',months=null}={}) {
 const saved=new Map();const last=new Map();
 for(const x of logs){if(x.date>(last.get(x.bookId)||''))last.set(x.bookId,x.date);}
 for(const x of books){
  if(bookInventory(x)!=='在家'||x.exclude||x.format==='set')continue;
  if(theme&&x.tag!==theme||language&&x.language!==language)continue;
  if(months!=null && ((x.minMonths!=null&&Number(x.minMonths)>months)||(x.maxMonths!=null&&Number(x.maxMonths)<months)))continue;
  const key=isbnKey(x.isbn)||x.id, a=saved.get(key)??[];
  a.push(x);saved.set(key,a);
 }
 return [...saved.values()].map(copies=>{
  copies.sort((a,b)=>(last.get(a.id)||'').localeCompare(last.get(b.id)||''));
  return {book:copies[0],copies,last:copies.map(x=>last.get(x.id)||'').sort().at(-1)||''};
 }).sort((a,b)=>a.last.localeCompare(b.last)||a.book.name.localeCompare(b.book.name,'zh-CN'));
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
export function booksURL(path,p,opts={}){
 const out=new URLSearchParams();
 for(const k of keys){
  const v=Object.hasOwn(opts,k)?opts[k]:p.get(k)||(k==='theme'?p.get('tag'):k==='readingStatus'&&bookReadingStates.includes(p.get('status'))?p.get('status'):k==='inventoryStatus'&&bookInventoryStates.includes(p.get('status'))?p.get('status'):'');
  if(v)out.set(k,String(v));
 }
 if(path==='/bookshelf'){out.delete('batch');if(out.get('inventoryStatus')==='曾经持有')out.delete('inventoryStatus');}
 if(opts.from)out.set('from','books');
 return path+(out.size?'?'+out.toString():'');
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
