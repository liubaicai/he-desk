import {isCents,isoDate,purchaseKinds,purchaseClaims,purchaseLines,purchaseHas,purchaseItemAmount,backfillPurchaseBack} from './ledger.mjs';
export const priceBatchLimit=24;
export const recordRevision=r=>r?._rev??(r?.demo?0:r?1:0);
export const priceGap=p=>p&&!p.gift&&p.amount==null;
export const dateGap=p=>p&&!isoDate(p.date);
export const backfillKey=(kind,id)=>kind+':'+id;
const active=x=>x&&!x.deleted&&!x.archived;
export function purchaseInBackfillQueue(p,q){
 const cats=Object.values(purchaseKinds),cat=q.get('category'),dateOnly=q.getAll('queue').length===1&&q.get('queue')==='paid-dates';
 return !!(active(p)&&cats.includes(p.category)&&(!cats.includes(cat)||cat===p.category)&&
  (dateOnly?dateGap(p)&&!p.gift&&isCents(p.amount)&&p.amount>0:priceGap(p)||dateGap(p)));
}
export function directBackfillEditReturn(url,p){
 const tag=url.searchParams.getAll('backfillDirectEdit');
 if(tag.length!==1||tag[0]!=='1')return '';
 return backfillPurchaseBack(url,purchaseInBackfillQueue(p,url.searchParams)?p.id:'');
}
export const setMembers=books=>new Set(books.filter(x=>!x.deleted&&x.format==='set').flatMap(x=>(Array.isArray(x.members)?x.members:[]).map(r=>r?.bookId).filter(Boolean)));
export function backfillQueues(purchases,books,garments,category=''){
 const index={books:new Map(books.map(x=>[x.id,x])),garments:new Map(garments.map(x=>[x.id,x]))};
 const read=(kind,id)=>index[kind]?.get(id),members=setMembers(books);
 const claims=new Set(purchases.filter(x=>!x.deleted).flatMap(p=>purchaseClaims(p,read)));
 const existing=purchases.filter(p=>active(p)&&Object.values(purchaseKinds).includes(p.category)&&(!category||category===p.category)&&(priceGap(p)||dateGap(p)))
  .map(p=>{const lines=purchaseLines(p);const line=lines[0],item=line&&read(line.kind,line.id);return {p,line,item,wholeSet:lines.length===1&&item?.format==='set'};});
 const missing=Object.entries(index).filter(([k])=>!category||purchaseKinds[k]===category).flatMap(([kind,list])=>[...list.values()].filter(item=>{
  if(!active(item)||item.demo||claims.has(backfillKey(kind,item.id))||kind==='books'&&members.has(item.id))return false;
  return !purchaseClaims({lines:[{kind,id:item.id}]},read).some(key=>claims.has(key));
 }).map(item=>({kind,item})));
 return {price:existing.filter(x=>priceGap(x.p)),date:existing.filter(x=>!priceGap(x.p)),missing};
}
export function linePayment(p,kind,id,format){
 if(!p)return '未记账';
 if(p.gift)return '礼物';
 const line=purchaseItemAmount(p,kind,id);
 if(isCents(line))return format(line);
 return isCents(p.amount)?'订单实付 '+format(p.amount)+' · 单件待分摊':'价格待补';
}
export function linkedBookPurchase(purchases,books,id){
 const own=purchases.find(p=>purchaseHas(p,'books',id));
 if(own)return {purchase:own};
 const sets=new Set(books.filter(b=>!b.deleted&&b.format==='set'&&Array.isArray(b.members)&&b.members.some(m=>m?.bookId===id)).map(b=>b.id));
 const parent=purchases.find(p=>purchaseLines(p).some(l=>l.kind==='books'&&sets.has(l.id)));
 return {purchase:parent,parent:!!parent};
}
// A member may return from the chosen whole-set order, never from a title match.
export function bookPurchaseCanReturn(purchase,purchases,books,id){
 const copy=books.find(b=>b.id===id);
 if(!active(purchase)||!active(copy))return false;
 if(purchaseHas(purchase,'books',id))return true;
 if(copy.format==='set')return false;
 const linked=linkedBookPurchase(purchases,books,id);
 return !!linked.parent&&linked.purchase.id===purchase.id;
}
export const backfillId=x=>typeof x==='string'&&/^[-\w]{1,100}$/.test(x);
export function backfillInput(row){
 if(!row||!backfillId(row.id)||!Number.isSafeInteger(row.rev)||row.rev<0||
    !['purchases','books','garments'].includes(row.kind)||!(row.amount===undefined||isCents(row.amount))||
    !(row.gift===undefined||row.gift===true)||row.gift&&row.amount!==undefined||row.date!==undefined&&!isoDate(row.date)||
    row.amount===undefined&&!row.gift&&!row.date||
    row.kind!=='purchases'&&(row.confirmed!==true||row.amount===undefined&&!row.gift))return null;
 return {kind:row.kind,id:row.id,rev:row.rev,...(row.kind!=='purchases'?{confirmed:true}:{}),
  ...(row.gift?{gift:true}:row.amount!==undefined?{amount:row.amount}:{}),...(row.date?{date:row.date}:{})};
}
