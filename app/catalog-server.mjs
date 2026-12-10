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
export function catalogAPI(family,lookup){
 const recent=new Map(),cached=new Map(),lifetime=60000;
 return async(p,req,res,read,json)=>{
  if(p!=='/api/catalog/lookup')return false;
  const user=family.session(req);
  if(!user||!family.local&&!user.home){json(res,403,{error:'请先登录并加入小屋'});return true;}
  if(req.method!=='POST'){json(res,405,{error:'请用书目查询按钮'});return true;}
  const isbn=isbnKey((await read(req))?.isbn);
  if(!isbn){json(res,400,{error:'请先输入有效 ISBN'});return true;}
  if(!lookup){json(res,200,{status:'disabled'});return true;}
  const now=Date.now(), hit=cached.get(isbn);
  if(hit&&hit.until>now){json(res,200,hit.value);return true;}
  if(now-(recent.get(user.id)||0)<4000||now-(recent.get('global')||0)<1100){json(res,429,{error:'查询太快，请稍后重试'});return true;}
  recent.set(user.id,now);recent.set('global',now);
  if(recent.size>250)for(const [k,t] of recent)if(t+60000<now)recent.delete(k);
  try{
   const book=await lookup(isbn);
   const value=book&&isbnKey(book.isbn)===isbn?{status:'found',book}:{status:'not_found'};
   if(cached.size>=80)cached.delete(cached.keys().next().value);
   cached.set(isbn,{until:now+lifetime,value});json(res,200,value);
  }catch{json(res,503,{error:'外部目录不可用，可手动录入。此结果不表示没有这本书。'});}
  return true;
 };
}
