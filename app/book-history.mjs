// A physical copy, a catalog entry, and a verified historical ISBN are distinct.
import {bookInventory,bookListOrigin,booksURL,isbnKey,verifiedBookISBN} from './books.mjs';
import {isoDate} from './ledger.mjs';

export const readingMoods=['喜欢','很喜欢','不喜欢','暂不确定'];
export const readingOrder=(a,b)=>String(isoDate(b.date)?b.date:'').localeCompare(isoDate(a.date)?a.date:'')||String(a.id).localeCompare(String(b.id));

export function childReading(logs,childId='home'){
 const seen=new Set(),identified=new Set(logs.map(r=>r.childId).filter(Boolean));
 return logs.filter(r=>{
  if(!r.id||r.deleted||r.archived||seen.has(r.id))return false;
  if(r.childId?r.childId!==childId:identified.size>0&&(!childId||[...identified].some(k=>k!==childId)))return false;
  seen.add(r.id);return true;
 }).sort(readingOrder);
}

function physicalReadingMatches(copy,r){
 const source=readingSourceKey(r.source);
 if(!copy||copy.format==='set'||r.bookId!==copy.id||r.editionId||source&&source!=='owned')return false;
 const reported=String(r.isbn||'').trim(),isbn=isbnKey(reported);
 return !reported||!!isbn&&isbn===verifiedBookISBN(copy);
}
export function physicalCopyReading(copy,logs,childId='home'){
 return childReading(logs,childId).filter(r=>physicalReadingMatches(copy,r));
}
export function bookEditReadingReturn(q,bookId,getBook){
 if(q.getAll('from').length!==1||q.get('from')!=='book-edit'||q.getAll('editBookId').length!==1)return '';
 const id=q.get('editBookId');
 if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id||''))return '';
 const editor=getBook(id),member=getBook(bookId);
 if(!editor||!member||member.format==='set'||member.archived||member.deleted||
   !(editor.format==='set'?(editor.members||[]).some(m=>m?.bookId===bookId):id===bookId))return '';
 return '/books/'+encodeURIComponent(id)+'/edit';
}
export function todayReadingReturn(q,book){
 const marker=q.getAll('fromToday'),ids=q.getAll('bookId');
 if(marker.length!==1||marker[0]!=='1'||ids.length!==1||ids[0]!==book?.id||
   !book||book.archived||book.deleted||book.format==='set'||bookInventory(book)!=='在家')return '';
 return '/today#today-reading';
}
// Only a current link between a real set and the exact selected copy can supply a return.
export function bookSetReadingReturn(q,bookId,getBook){
 if(!bookId||q.getAll('bookId').length!==1||q.get('bookId')!==bookId||q.getAll('fromSet').length!==1)return '';
 const id=q.get('fromSet');
 if(!/^[-A-Za-z0-9_]{1,100}$/.test(id||''))return '';
 const set=getBook(id),copy=getBook(bookId);
 if(!set||set.deleted||set.archived||set.format!=='set'||!copy||copy.deleted||copy.archived||copy.format==='set'||
    !(set.members||[]).some(m=>m?.bookId===bookId))return '';
 const path=booksURL('/book-sets/'+encodeURIComponent(id),q,{batch:'',from:bookListOrigin(q)});
 const edit=q.getAll('setMode').length===1&&q.get('setMode')==='edit';
 return path+(edit?(path.includes('?')?'&':'?')+'mode=edit':'')+'#set-book-'+encodeURIComponent(bookId);
}
// Continue with an available physical copy, not a set shell or an unrelated edition.
export function homeReadingChoices(books,logs,{childId='home',asOf}={}){
 const ready=new Map(books.filter(b=>!b.deleted&&!b.archived&&!b.exclude&&b.format!=='set'&&bookInventory(b)==='在家').map(b=>[b.id,b]));
 const own=childReading(logs,childId).filter(r=>(!asOf||!(r.date>asOf))&&physicalReadingMatches(ready.get(r.bookId),r));
 const counts=new Map();
 for(const row of own)counts.set(row.bookId,(counts.get(row.bookId)||0)+1);
 return {ready,latest:ready.get(own[0]?.bookId),counts};
}

export function editionReading(subject,logs,{outside=false,includeUnverified=!outside,childId}={}){
 if(!subject?.id)return [];
 const edition=subject.format==='set'?'':isbnKey(subject.isbn);
 return childReading(logs,childId).filter(r=>{
  const exact=outside?r.editionId===subject.id:!r.editionId&&r.bookId===subject.id;
  // A blank snapshot is never backfilled from a mutable catalog or owned copy.
  const isbn=isbnKey(r.isbn);
  if(!edition)return exact;
  return isbn?isbn===edition:includeUnverified&&exact;
 });
}

export const readingEditionKey=book=>JSON.stringify([isbnKey(book.isbn),typeof book.editionId==='string'?book.editionId:'']);
export const readingEditionLabel=book=>[book.name,book.edition,isbnKey(book.isbn)||'ISBN 未登记'].filter(Boolean).join(' · ');

export function readingSnapshot(target){
 const result={};
 for(const k of ['name','tag','isbn'])if(Object.hasOwn(target,k))result[k]=target[k];
 return result;
}

export function readingSelection(q,books,editions){
 const id=q.get('bookId'),eid=q.get('editionId');
 const book=id?books.find(x=>x.id===id&&x.format!=='set'):null;
 const catalog=eid?editions.find(x=>x.id===eid):null;
 const canonical=eid?.startsWith('edition-')?isbnKey(eid.slice(8)):'';
 const related=canonical&&eid==='edition-'+canonical?books.find(x=>x.format!=='set'&&isbnKey(x.isbn)===canonical):null;
 const edition=catalog||(related?{id:eid,isbn:canonical,name:related.name}:null);
 const match=book&&edition&&(
  isbnKey(book.isbn)&&isbnKey(book.isbn)===isbnKey(edition.isbn)||
  !isbnKey(book.isbn)&&!isbnKey(edition.isbn)&&book.editionId===edition.id);
 return {id,eid,book,edition,catalog,invalid:q.getAll('bookId').length>1||q.getAll('editionId').length>1||id&&!book||eid&&!edition||id&&eid&&!match};
}

export function filterReading(logs,q,{books=[],editions=[],childId}={}){
 const scope=readingSelection(q,books,editions);
 const from=q.get('from')||'',to=q.get('to')||'',reaction=q.get('reaction')||'',caregiver=q.get('caregiver')||'';
 const invalid=!!scope.invalid||!!(from&&!isoDate(from)||to&&!isoDate(to)||from&&to&&from>to||reaction&&!readingMoods.includes(reaction));
 const base=childReading(logs,childId);
 if(invalid)return {...scope,invalid,base,rows:[]};
 let rows=scope.book?base.filter(r=>!r.editionId&&r.bookId===scope.id):
  scope.edition?editionReading(scope.edition,logs,{outside:true,childId}):base;
 rows=rows.filter(r=>((!from&&!to)||isoDate(r.date)&&(!from||r.date>=from)&&(!to||r.date<=to))&&
  (!reaction||r.mood===reaction)&&(!caregiver||r.caregiver===caregiver));
 return {...scope,invalid,base,rows};
}

export function sameDayReadingOrdinals(rows){
 const sameDayCopy=row=>isoDate(row.date)&&(row.editionId||row.bookId)?JSON.stringify([
  row.date,row.editionId?'edition':'book',row.editionId||row.bookId,isbnKey(row.isbn)
 ]):'';
 const sameDayCounts=new Map(),sameDaySeen=new Map(),sameDayOrder=new Map();
 for(const row of rows){const key=sameDayCopy(row);if(key)sameDayCounts.set(key,(sameDayCounts.get(key)||0)+1);}
 for(const row of rows){
  const key=sameDayCopy(row);if(!key||sameDayCounts.get(key)<2)continue;
  const n=(sameDaySeen.get(key)||0)+1;sameDaySeen.set(key,n);sameDayOrder.set(row.id,n);
 }
 return sameDayOrder;
}

export function readingListReturn(value){
 if(typeof value!=='string'||!(value==='/reading-logs'||value.startsWith('/reading-logs?')))return '';
 return value;
}

export function lastBookReaction(rows){
 const dates=rows.filter(x=>isoDate(x.date)&&readingMoods.includes(x.mood));
 const date=dates[0]?.date;
 return {date,moods:date?[...new Set(dates.filter(x=>x.date===date).map(x=>x.mood))]:[]};
}

export const readingProgress=['读了一会儿','读完了'];
export const readingSources={owned:'自有',borrowed:'借阅',library:'图书馆',other:'其他'};
export const readingSourceKey=s=>Object.keys(readingSources).find(k=>readingSources[k]===s);
export const readingTextLimits={caregiver:40,parentReview:1200,pages:80,characters:120,notes:1600};
export function readingInput(x){
 if(!isoDate(x.date))throw Error('请填写有效的共读日期');
 if(x.progress&&!readingProgress.includes(x.progress)||x.mood&&!readingMoods.includes(x.mood))throw Error('请重新选择阅读进度或孩子喜好');
 if(x.minutes!=null&&(!Number.isInteger(x.minutes)||x.minutes<1||x.minutes>1440))throw Error('时长可留空，填写时请输入 1 到 1440 分钟');
 const values={date:x.date,progress:x.progress||'',mood:x.mood||'',minutes:x.minutes??null};
 for(const [k,limit] of Object.entries(readingTextLimits)){
  const value=x[k]??'';
  if(typeof value!=='string'||value.trim().length>limit)throw Error('选填内容过长，请缩短后再保存');
  values[k]=value.trim();
 }
 return values;
}

export function readingDateText(value){
 if(!isoDate(value))return '请选择日期';
 const [y,m,d]=value.split('-').map(Number);
 return y+'年'+m+'月'+d+'日';
}
