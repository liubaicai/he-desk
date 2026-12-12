// Edition history and the availability of an individual copy are independent.
import {isbnKey} from './books.mjs';
import {isoDate} from './ledger.mjs';

export const readingOrder=(a,b)=>String(isoDate(b.date)?b.date:'').localeCompare(isoDate(a.date)?a.date:'')||String(a.id).localeCompare(String(b.id));
export function editionReading(subject,logs,{books=[],editions=[],outside=false,childId}={}){
 if(!subject?.id)return [];
 const own=new Map(books.filter(x=>x.format!=='set').map(x=>[x.id,x]));
 const catalog=new Map(editions.map(x=>[x.id,x]));
 const edition=subject.format==='set'?'':isbnKey(subject.isbn);
 const seen=new Set(), identified=new Set(logs.map(r=>r.childId).filter(Boolean));
 return logs.filter(r=>{
  if(!r.id||r.deleted||r.archived||seen.has(r.id))return false;
  if(r.childId?r.childId!==childId:identified.size>0&&(!childId||[...identified].some(k=>k!==childId)))return false;
  const reference=r.editionId?catalog.get(r.editionId):own.get(r.bookId);
  const exact=outside?r.editionId===subject.id:!r.editionId&&r.bookId===subject.id;
  // A historical ISBN snapshot outranks any subsequent correction to the copy.
  const isbn=isbnKey(r.isbn)||(!r.isbn?isbnKey(reference?.isbn):'');
  if(edition?isbn?isbn!==edition:!exact:!exact)return false;
  seen.add(r.id);return true;
 }).sort(readingOrder);
}
export function lastBookReaction(rows){
 const dates=rows.filter(x=>isoDate(x.date)&&['喜欢','很喜欢','不喜欢','暂不确定'].includes(x.mood));
 const date=dates[0]?.date;
 return {date,moods:date?[...new Set(dates.filter(x=>x.date===date).map(x=>x.mood))]:[]};
}
