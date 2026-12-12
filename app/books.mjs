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
export function editionPatch(draft,book,inputISBN){
 const expected=isbnKey(draft?.isbn)||isbnKey(inputISBN),incoming=isbnKey(book?.isbn);
 if(expected&&incoming!==expected)throw Error('候选版本的 ISBN 与已核验号码不同；请保留原号码并手动填写。');
 const snapshot=Object.fromEntries(editionFields.filter(k=>book[k]!=null).map(k=>[k,book[k]]));
 const inherited=draft?.editionSelection?.fields||{};
 // Never replace a user-entered field or their explicitly attached cover.
 const fields=Object.fromEntries(Object.entries(snapshot).filter(([k])=>draft[k]==null||draft[k]===''||k==='name'&&draft.name==='新图书'||Object.hasOwn(inherited,k)&&draft[k]===inherited[k]));
 const sameCover=!!draft.photo&&draft.photo===draft.editionSelection?.cover;
 const cover=!draft.photo||sameCover?book.photo||(sameCover?draft.photo:null):null;
 const carried=Object.fromEntries(Object.entries(inherited).filter(([k,v])=>draft[k]===v));
 return {...fields,isbn:expected||incoming,chosenFrom:book.id,editionNeedsReview:!!draft.editionNeedsReview,
  ...(cover?{photo:cover}:{}),editionSelection:{id:book.id,isbn:expected||incoming,fields:{...carried,...fields},...(cover?{cover}:{})}};
}
export function bookISBNChange(row,next,{newCover=false}={}){
 const isbn=isbnKey(next);
 if(isbn===isbnKey(row.isbn))return {...row,isbn};
 const {editionSelection:prev,chosenFrom,editionId,wishlistId, ...kept}=row;
 if(prev){
  for(const k of editionFields)if(Object.hasOwn(prev.fields||{},k)&&prev.fields[k]===kept[k])delete kept[k];
  if(!newCover&&prev.cover&&prev.cover===kept.photo)delete kept.photo;
 }
 if(!prev&&(chosenFrom||editionId||wishlistId))kept.editionNeedsReview=true;
 return {...kept,isbn};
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
const contents=s=>String(s??'').split(/[\n；;]+/).map(x=>x.trim()).filter(Boolean);
export function compareBooks(left,right) {
 const l=contents(left.toc), r=contents(right.toc), leftKeys=new Set(l.map(normText)),rightKeys=new Set(r.map(normText));
 const common=l.filter(x=>rightKeys.has(normText(x)));
 return {sameTag:!!left.tag&&left.tag===right.tag,common,
  leftOnly:l.filter(x=>!rightKeys.has(normText(x))),rightOnly:r.filter(x=>!leftKeys.has(normText(x))),
  coverage:l.length&&r.length?'两边均有目录':l.length||r.length?'只有一边有目录':'两边均无目录'};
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
