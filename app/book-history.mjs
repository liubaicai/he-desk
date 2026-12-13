// A physical copy, a catalog entry, and a verified historical ISBN are distinct.
import {isbnKey} from './books.mjs';
import {isoDate} from './ledger.mjs';

export const readingMoods=['喜欢','很喜欢','不喜欢','暂不确定'];
export const readingOrder=(a,b)=>String(isoDate(b.date)?b.date:'').localeCompare(isoDate(a.date)?a.date:'')||String(a.id).localeCompare(String(b.id));

export function childReading(logs,childId){
 const seen=new Set(),identified=new Set(logs.map(r=>r.childId).filter(Boolean));
 return logs.filter(r=>{
  if(!r.id||r.deleted||r.archived||seen.has(r.id))return false;
  if(r.childId?r.childId!==childId:identified.size>0&&(!childId||[...identified].some(k=>k!==childId)))return false;
  seen.add(r.id);return true;
 }).sort(readingOrder);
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

export function readingListReturn(value){
 if(typeof value!=='string'||!(value==='/reading-logs'||value.startsWith('/reading-logs?')))return '';
 return value;
}

export function lastBookReaction(rows){
 const dates=rows.filter(x=>isoDate(x.date)&&readingMoods.includes(x.mood));
 const date=dates[0]?.date;
 return {date,moods:date?[...new Set(dates.filter(x=>x.date===date).map(x=>x.mood))]:[]};
}
