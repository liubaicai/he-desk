import {randomUUID} from 'node:crypto';
import {isbnKey} from './books.mjs';
const text=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'';
export function exactOpenLibrary(raw,isbn){
 const book=raw?.['ISBN:'+isbn], found=[...(book?.identifiers?.isbn_13||[]),...(book?.identifiers?.isbn_10||[])];
 if(!found.some(x=>isbnKey(x)===isbn)||!text(book?.title,160))return null;
 const url=typeof book.url==='string'&&/^https:\/\/openlibrary\.org\/books\/OL[0-9]+M(?:\/|$)/.test(book.url)?book.url:'';
 return {name:text(book.title,160),author:(Array.isArray(book.authors)?book.authors:[]).map(x=>text(x?.name,90)).filter(Boolean).slice(0,5).join('、'),
  publisher:(Array.isArray(book.publishers)?book.publishers:[]).map(x=>text(x?.name,90)).filter(Boolean).slice(0,3).join('、'),
  edition:text(book.publish_date,50),isbn,provenance:'Open Library（ISBN 已匹配）',sourceUrl:url};
}
export const makeCatalogLookup=(fetcher=fetch)=>async isbn=>{
 const url=new URL('https://openlibrary.org/api/books');
 url.search=new URLSearchParams({bibkeys:'ISBN:'+isbn,format:'json',jscmd:'data'});
 const r=await fetcher(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(4500)});
 if(!r.ok)throw Error('目录暂时无法读取');
 const chunks=[];let bytes=0;
 for await(const chunk of r.body){
  bytes+=chunk.length;if(bytes>256*1024)throw Error('目录返回太大');chunks.push(chunk);
 }
 return exactOpenLibrary(JSON.parse(Buffer.concat(chunks)),isbn);
};
const limits={name:160,author:160,publisher:160,edition:80};
const fields=(book)=>Object.fromEntries(Object.entries(limits).map(([k,max])=>[k,text(book?.[k],max)]));
const providerURL=s=>typeof s==='string'&&/^https:\/\/openlibrary\.org\/books\/OL[0-9]+M(?:\/|$)/.test(s)?s.slice(0,500):'';
export function catalogAPI(family,lookup){
 const recent=new Map(),cached=new Map(),receipts=new Map(),lifetime=60000,ttl=10*60000;
 const scope=u=>JSON.stringify([u.home,u.id,u.session??'local']);
 function deliver(value,user,now){
  if(value.status!=='found')return value;
  for(const [k,v] of receipts)if(v.until<=now)receipts.delete(k);
  if(receipts.size>=320)receipts.delete(receipts.keys().next().value);
  const token=randomUUID(),book=value.book;
  receipts.set(token,{scope:scope(user),until:now+ttl,isbn:book.isbn,fields:fields(book),sourceUrl:providerURL(book.sourceUrl)});
  return {status:'found',book,evidenceToken:token};
 }
 function stamp(x,prior,access){
  const token=x.evidenceToken;
  delete x.evidenceToken;delete x.catalogEvidence;delete x.sourceUrl;
  x.provenance=text(x.provenance,200);
  if(x.provenance==='Open Library（ISBN 已匹配）')x.provenance='';
  let record=prior?.catalogEvidence?.provider==='openlibrary'&&prior.catalogEvidence.isbn===x.isbn?prior.catalogEvidence:null;
  if(token){
   const proof=typeof token==='string'&&receipts.get(token);
   if(!proof||proof.until<=Date.now()||proof.scope!==scope(access)||proof.isbn!==x.isbn)
    throw Error('ISBN 查询凭据已失效或号码已更改。请重新查询，或明确选择手动登记。');
   record={provider:'openlibrary',isbn:proof.isbn,fields:proof.fields,sourceUrl:proof.sourceUrl};
  }
  if(record){
   const current=fields(x);
   x.catalogEvidence={...record,manualFields:Object.keys(limits).filter(k=>current[k]!==record.fields[k])};
   if(providerURL(record.sourceUrl))x.sourceUrl=record.sourceUrl;
  }
 }
 async function handle(p,req,res,read,json){
  if(p!=='/api/catalog/lookup')return false;
  const user=family.session(req);
  if(!user||!family.local&&!user.home){json(res,403,{error:'请先登录并加入小屋'});return true;}
  if(req.method!=='POST'){json(res,405,{error:'请用书目查询按钮'});return true;}
  const isbn=isbnKey((await read(req))?.isbn);
  if(!isbn){json(res,400,{error:'请先输入有效 ISBN'});return true;}
  if(!lookup){json(res,200,{status:'disabled'});return true;}
  const now=Date.now(), hit=cached.get(isbn);
  if(hit&&hit.until>now){json(res,200,deliver(hit.value,user,now));return true;}
  if(now-(recent.get(user.id)||0)<4000||now-(recent.get('global')||0)<1100){json(res,429,{error:'查询太快，请稍后重试'});return true;}
  recent.set(user.id,now);recent.set('global',now);
  if(recent.size>250)for(const [k,t] of recent)if(t+60000<now)recent.delete(k);
  try{
   const book=await lookup(isbn),clean=fields(book);
   const value=book&&isbnKey(book.isbn)===isbn&&clean.name?{status:'found',book:{...clean,isbn,sourceUrl:providerURL(book.sourceUrl)}}:{status:'not_found'};
   if(cached.size>=80)cached.delete(cached.keys().next().value);
   cached.set(isbn,{until:now+lifetime,value});json(res,200,deliver(value,user,Date.now()));
  }catch{json(res,503,{error:'外部目录不可用，可手动录入。此结果不表示没有这本书。'});}
  return true;
 }
 return {handle,stamp};
}
