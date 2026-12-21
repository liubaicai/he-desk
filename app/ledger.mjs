export const ledgerCategories=['衣物','图书'];
export const isCents=x=>Number.isSafeInteger(x)&&x>=0;
export const isoDate=s=>{
 if(typeof s!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(s))return false;
 const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;
};
export const validMonth=s=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const validYear=s=>typeof s==='string'&&/^\d{4}$/.test(s);
const legacyRefundValid=x=>isCents(x.refund)&&x.refund>0&&!x.gift&&isCents(x.amount)&&x.refund<=x.amount&&isoDate(x.refundDate);
export const comparePurchaseDate=(a,b)=>String(isoDate(b.date)?b.date:'').localeCompare(isoDate(a.date)?a.date:'');
export const withinPeriod=(date,period,asof)=>period==='all'||isoDate(date)&&date.startsWith(asof.slice(0,period==='year'?4:7));
export function ledgerQuery(q,today){
 const checked=q.get('period'),period=['month','year','all'].includes(checked)?checked:'month';
 const month=validMonth(q.get('month'))?q.get('month'):today.slice(0,7);
 const year=validYear(q.get('year'))?q.get('year'):month.slice(0,4);
 const category=ledgerCategories.includes(q.get('category'))?q.get('category'):'';
 const asof=period==='year'?year:month;
 return {period,month,year,category,asof};
}
export function ledgerSum(records,period,asof) {
 const z={paid:0,refund:0,clothes:0,books:0,gifts:0,unknown:0,undated:0,invalid:0};
 for(const x of records){
  if(!ledgerCategories.includes(x.category))continue;
  const k=x.category==='图书'?'books':'clothes';
  if(x.gift)z.gifts++;
  else if(x.amount==null)z.unknown++;
  else if(!isCents(x.amount))z.invalid++;
  else {
   if(!isoDate(x.date))z.undated+=x.amount;
   if(withinPeriod(x.date,period,asof)){z.paid+=x.amount;z[k]+=x.amount;}
  }
  if(refundHistory(x).length&&refundIssue(x)){z.invalid++;continue;}
  for(const r of refundHistory(x))if(withinPeriod(r.date,period,asof)){z.refund+=r.amount;z[k]-=r.amount;}
 }
 return {...z,net:z.paid-z.refund};
}
export function validatePurchase(x,previous){
 const explicit=x.refundChange===true;delete x.refundChange;
 if(previous?.refund&&!explicit){
  if((Object.hasOwn(x,'refund')&&x.refund!==previous.refund)||(Object.hasOwn(x,'refundDate')&&x.refundDate!==previous.refundDate))
   return '请在退款记录里更正已记退款';
  x.refund=previous.refund;x.refundDate=previous.refundDate;
 }
 if(x.amount!=null&&!isCents(x.amount))return '实付金额必须为非负整数分';
 if(x.gift&&x.amount!=null)return '礼物不计实付金额';
 if(x.date&&!isoDate(x.date))return '请输入实际购买日期，或保留为空';
 if(x.refund!=null&&!isCents(x.refund))return '退款金额必须为非负整数分';
 if(x.refund>0&&!legacyRefundValid(x))return '已有退款：必须保留有效实付和退款日期，且实付不能低于已退金额。请先更正退款。';
 if(explicit&&!x.refund){x.refund=0;x.refundDate='';}
 return '';
}

export const transactionTypes=['all','payment','refund','gift'];
export const refundEventId=(id,key='legacy')=>String(id)+':refund'+(key==='legacy'?'':':'+key);
export const todayInHouse=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
export const demoPurchaseRows=day=>[
 {id:'demo-purchase-1',name:'雾蓝毛开衫',category:'衣物',amount:8900,date:day,demo:true},
 {id:'demo-purchase-2',name:'动物绘本套装',category:'图书',amount:12000,date:day,demo:true},
 {id:'demo-purchase-3',name:'保暖外套',category:'衣物',amount:18000,refund:4000,refundDate:day,date:day,demo:true},
];
const oneValue=(p,k)=>{const a=p.getAll(k);return a.length===1?a[0]:'';};
const spendingOverviewOrigin=p=>{
 const period=oneValue(p,'overviewPeriod'),month=oneValue(p,'overviewMonth'),year=oneValue(p,'overviewYear'),category=oneValue(p,'overviewCategory');
 if(!['month','year','all'].includes(period)||period==='month'&&!validMonth(month)||period==='year'&&!validYear(year))return null;
 return {period,month:validMonth(month)?month:'',year:validYear(year)?year:'',category:ledgerCategories.includes(category)?category:''};
};
const addSpendingOverview=(p,o)=>{
 if(o)for(const k of ['period','month','year','category'])if(o[k])p.set('overview'+k[0].toUpperCase()+k.slice(1),o[k]);
 return p;
};
export function overviewTransactionsURL(target,overview){
 const p=addSpendingOverview(new URLSearchParams(target),overview);
 return '/spending/transactions'+(p.size?'?'+p:'');
}
export const overviewPurchaseOrigin=p=>oneValue(p,'fromOverview')==='1'?spendingOverviewOrigin(p):null;
export const overviewAllocationAnchor=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id)?'m05-allocation-'+id:'';
export function overviewPurchaseBack(url,purchase){
 const p=url.searchParams,origin=overviewPurchaseOrigin(p);
 if(!origin)return '';
 const period=ledgerQuery(new URLSearchParams(origin));
 const anchor=oneValue(p,'overviewAllocation')==='1'&&purchase&&!purchase.gift&&(!origin.category||origin.category===purchase.category)&&
  withinPeriod(purchase.date,period.period,period.asof)&&Array.isArray(purchase.lines)&&purchaseUnallocated(purchase)>0
  ?overviewAllocationAnchor(purchase.id):'';
 return overviewBackURL(p)+(anchor?'#'+anchor:'');
}
const overviewPurchaseParams=overview=>addSpendingOverview(new URLSearchParams({fromOverview:'1'}),overview);
export function overviewPurchaseURL(overview){
 return '/spending/purchases/new?'+overviewPurchaseParams(overview);
}
export function overviewPurchaseDetailURL(id,overview,{allocation=false}={}){
 const p=overviewPurchaseParams(overview);
 if(allocation)p.set('overviewAllocation','1');
 return purchaseDetailURL(id,p);
}
export function overviewBackURL(p){
 const q=spendingOverviewOrigin(p);
 return q?'/spending?'+new URLSearchParams(Object.entries(q).filter(([,v])=>v)):'/spending';
}
const searchKey=s=>String(s||'').normalize('NFKC').trim().toLocaleLowerCase('zh-CN');
const monthLast=m=>{
 const [y,n]=m.split('-').map(Number);
 const days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 return m+'-'+days[n-1];
};
export function transactionQuery(p,now=todayInHouse()){
 const f=oneValue(p,'from'),t=oneValue(p,'to');
 let from=f,to=t;
 const invalid=p.getAll('from').length>1||p.getAll('to').length>1||!!(f&&!isoDate(f)||t&&!isoDate(t)||f&&t&&f>t);
 if(!p.has('from')&&!p.has('to')&&!invalid){
  const {period,asof}=ledgerQuery(new URLSearchParams([['period',oneValue(p,'period')||'all'],['month',oneValue(p,'month')],['year',oneValue(p,'year')]]),now);
  if(period==='month'){from=asof+'-01';to=monthLast(asof);}
  if(period==='year'){from=asof.slice(0,4)+'-01-01';to=asof.slice(0,4)+'-12-31';}
 }
 const category=oneValue(p,'category'),choice=oneValue(p,'type');
 const type=transactionTypes.includes(choice)?choice:oneValue(p,'kind')==='gift'?'gift':'all';
 const overview=spendingOverviewOrigin(p);
 return {from,to,category:ledgerCategories.includes(category)?category:'',type,q:oneValue(p,'q').trim().slice(0,140),invalid,...(overview?{overview}:{})};
}
export const transactionParams=filter=>addSpendingOverview(new URLSearchParams(Object.entries({
 from:isoDate(filter.from)?filter.from:'',to:isoDate(filter.to)?filter.to:'',category:filter.category,
 type:filter.type==='all'?'':filter.type,q:filter.q
}).filter(([,v])=>v)),filter.overview);
export const transactionPath=filter=>{const p=transactionParams(filter);return '/spending/transactions'+(p.size?'?'+p:'');};
export function transactionReturn(u){
 if(oneValue(u.searchParams,'fromLedger')!=='1')return '';
 const f=transactionQuery(u.searchParams);return transactionPath(f.invalid?{overview:f.overview}:f);
}
export function purchaseTransactions(records,filter){
 const rows=[],blank={paid:0,refund:0,net:0,unknown:0};
 if(filter.invalid)return {rows,...blank};
 const q=searchKey(filter.q);
 const inRange=d=>!filter.from&&!filter.to||isoDate(d)&&(!filter.from||d>=filter.from)&&(!filter.to||d<=filter.to);
 const add=(x,kind,day,amount,refund)=>{
  if(!inRange(day)||filter.type!=='all'&&filter.type!==kind&&!(filter.type==='payment'&&kind==='unknown'))return;
  rows.push({x,kind,date:isoDate(day)?day:'',amount,id:refund?refundEventId(x.id,refund.key):String(x.id)+':'+kind,...(refund?{refund}:{})});
 };
 for(const x of records){
  if(!x||x.archived||x.deleted||!ledgerCategories.includes(x.category)||filter.category&&x.category!==filter.category)continue;
  if(q&&![x.name,x.channel,...purchaseLines(x).map(l=>l?.name)].some(v=>searchKey(v).includes(q)))continue;
  if(x.gift)add(x,'gift',x.date,null);
  else if(isCents(x.amount))add(x,'payment',x.date,x.amount);
  else add(x,'unknown',x.date,null);
  for(const r of bookedRefunds(x))add(x,'refund',r.date,-r.amount,r);
 }
 rows.sort((a,b)=>b.date.localeCompare(a.date)||Number(b.kind==='refund')-Number(a.kind==='refund')||a.id.localeCompare(b.id));
 return rows.reduce((sum,r)=>{
  if(r.kind==='payment')sum.paid+=r.amount;
  if(r.kind==='refund')sum.refund-=r.amount;
  if(r.kind==='unknown')sum.unknown++;
  sum.net=sum.paid-sum.refund;return sum;
 },{rows,...blank});
}

// M35 stores an order once. Linked rows distribute, rather than duplicate, its cash amount.
export const purchaseLineLimit=24;
const linkKinds=['books','garments'];
export const purchaseKinds={books:'图书',garments:'衣物'};
export const purchaseTypes=['购买','礼物','价格未知'];
export function purchaseCents(value){
 const v=String(value??'').trim();
 if(!v)return null;
 if(!/^\d{1,11}(?:\.\d{1,2})?$/.test(v))throw Error('金额请输入非负数字，最多两位小数。');
 const [whole,decimal='']=v.split('.');
 return Number(whole)*100+Number(decimal.padEnd(2,'0'));
}
export const moneyInput=v=>isCents(v)?(v/100).toFixed(2):'';
export const purchaseLines=x=>Array.isArray(x?.lines)?x.lines:[
 ...(x?.bookId?[{kind:'books',id:x.bookId,name:x.name,amount:null}]:[]),
 ...(x?.garmentId?[{kind:'garments',id:x.garmentId,name:x.name,amount:null}]:[])
];
export const purchaseHas=(x,kind,id)=>purchaseLines(x).some(l=>l?.kind===kind&&l.id===id);
export const purchaseItemAmount=(x,kind,id)=>Array.isArray(x?.lines)?
 x.lines.find(l=>l.kind===kind&&l.id===id)?.amount??null:x?.amount??null;
export const purchaseUnallocated=x=>isCents(x?.amount)?x.amount-purchaseLines(x).reduce((n,l)=>n+(isCents(l.amount)?l.amount:0),0):null;
export const purchaseChildId=settings=>settings?.childId||'home';
export function purchaseOrder(x,previous,getItem,settings){
 if(typeof x.name!=='string'||!x.name.trim()||x.name.trim().length>140)return '请填写购买名称（最多 140 字）。';
 if(!ledgerCategories.includes(x.category)||!purchaseTypes.includes(x.source))return '请确认类别与付款类型。';
 if(x.source==='购买'&&!isCents(x.amount)||x.source!=='购买'&&x.amount!==null||x.gift!==(x.source==='礼物'))return '请核对付款类型和购买金额。';
 if(typeof x.date!=='string'||x.date&&!isoDate(x.date))return '请输入实际购买日期，或保留为空。';
 for(const [key,max] of [['channel',100],['notes',500],['discountNote',300]])if(typeof x[key]!=='string'||x[key].length>max)return '渠道或备注太长，请缩短后保存。';
 if(!Array.isArray(x.lines)||x.lines.length>purchaseLineLimit)return '一笔购买最多关联 '+purchaseLineLimit+' 件物品。';
 if(!['child','shared',''].includes(x.beneficiary)||!previous&&x.beneficiary==='')return '请选择受益孩子或家庭共享。';
 const childId=purchaseChildId(settings);
 if(x.beneficiary==='child'){
  const expected=previous?.beneficiary==='child'?previous.beneficiaryChildId:childId;
  if(x.beneficiaryChildId!==expected)return '受益孩子已变化，请核对家庭资料。';
 }else if(x.beneficiaryChildId!=null)return '家庭共享不指定孩子。';
 const refs=new Set();let assigned=0;
 for(const l of x.lines){
  if(!l||!linkKinds.includes(l.kind)||typeof l.id!=='string'||!/^[-\w]{1,100}$/.test(l.id)||refs.has(l.kind+':'+l.id))return '同一物品不能重复关联。';
  if(purchaseKinds[l.kind]!==x.category)return '同一笔先关联同类物品，衣物和图书请分别记录。';
  refs.add(l.kind+':'+l.id);
  const item=getItem(l.kind,l.id),old=purchaseLines(previous).find(p=>p.kind===l.kind&&p.id===l.id);
  if((!item||item.deleted||item.archived)&&!old)return '有物品已归档或移除，请重新选择。';
  l.name=String(old?.name||item?.name||'未命名物品').slice(0,160);
  if(l.amount!==null&&!isCents(l.amount))return '每行金额须为非负整数分，或留空待分摊。';
  if(l.amount!==null){
   if(!isCents(x.amount))return '礼物或价格未知不分摊金额。';
   assigned+=l.amount;if(!Number.isSafeInteger(assigned)||assigned>x.amount)return '物品分摊合计不能超过实付。';
  }
 }
 x.name=x.name.trim();x.bookId=x.lines.find(l=>l.kind==='books')?.id??null;
 x.garmentId=x.lines.find(l=>l.kind==='garments')?.id??null;
 if(x.beneficiary==='child'){
  if(previous?.beneficiary!=='child')x.beneficiaryName=String(settings?.nickname||'宝贝').slice(0,100);
  else x.beneficiaryName=previous.beneficiaryName||'宝贝';
 }else x.beneficiaryName='';
 return '';
}
export function purchaseClaims(x,getItem){
 const out=[];
 for(const l of purchaseLines(x)){
  if(!l||!linkKinds.includes(l.kind)||!l.id)continue;
  out.push(l.kind+':'+l.id);
  if(l.kind!=='books')continue;
  const book=getItem('books',l.id);
  if(book?.format==='set'&&Array.isArray(book.members))for(const r of book.members)if(r?.bookId)out.push('books:'+r.bookId);
 }
 return out;
}

// A legacy refund is an order-level row with a permanent event URL.
export const refundLimit=100;
export const refundKey=k=>typeof k==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(k);
export const purchaseLineKey=l=>l.kind+':'+l.id;
export const refundHistory=x=>Array.isArray(x?.refunds)?x.refunds:x?.refund!=null&&x.refund!==0?
 [{key:'legacy',lineId:null,amount:x.refund,date:x.refundDate||'',reason:''}]:[];
export function refundIssue(x,rows=refundHistory(x)){
 if(!rows.length)return '';
 if(rows.length>refundLimit||x?.gift||!isCents(x?.amount))
  return '已有退款：必须保留有效实付，礼物和未知价格不能退款。';
 const seen=new Set(),sum=new Map(),linked=Array.isArray(x.lines)?x.lines:[];let total=0;
 for(const r of rows){
  if(!r||!refundKey(r.key)||seen.has(r.key)||!isCents(r.amount)||!r.amount||!isoDate(r.date))
   return '请核对退款金额与实际日期。';
  seen.add(r.key);total+=r.amount;
  if(!Number.isSafeInteger(total)||total>x.amount)return '累计退款不能超过订单实付。';
  if(r.lineId!==null){
   const line=linked.find(l=>purchaseLineKey(l)===r.lineId);
   const amt=(sum.get(r.lineId)||0)+r.amount;
   if(!line||!isCents(line.amount)||amt>line.amount)return '退款不能超过该物品的分摊实付；请保留原购买行。';
   sum.set(r.lineId,amt);
  }
 }
 return '';
}
export const bookedRefunds=x=>refundIssue(x)?[]:refundHistory(x);
export const validRefund=x=>bookedRefunds(x).length>0;
export const refundedTotal=x=>bookedRefunds(x).reduce((n,r)=>n+r.amount,0);
export function refundBudget(x,editing){
 if(x?.gift||!isCents(x?.amount))return [];
 const rows=bookedRefunds(x).filter(r=>r.key!==editing?.key);
 const balance=x.amount-rows.reduce((n,r)=>n+r.amount,0);
 const linked=Array.isArray(x.lines)?x.lines:[];
 const opts=linked.map(l=>{
  const id=purchaseLineKey(l),used=rows.reduce((n,r)=>n+(r.lineId===id?r.amount:0),0);
  return {id,name:l.name,limit:isCents(l.amount)?Math.min(balance,l.amount-used):null};
 });
 if(!linked.length||editing?.lineId===null)opts.unshift({id:null,name:'整笔购买',limit:balance});
 return opts;
}
function backfillSource(q){
 const fromLedger=oneValue(q,'fromLedger')==='1',filter=fromLedger?transactionQuery(q):null;
 const out=filter&&!filter.invalid?transactionParams(filter):new URLSearchParams();
 if(fromLedger)out.set('fromLedger','1');
 else{
  const period=oneValue(q,'period'),month=oneValue(q,'month'),year=oneValue(q,'year');
  if(['month','year','all'].includes(period))out.set('period',period);
  if(validMonth(month))out.set('month',month);
  if(validYear(year))out.set('year',year);
 }
 const category=oneValue(q,'category');
 if(ledgerCategories.includes(category))out.set('category',category);
 if(oneValue(q,'queue')==='paid-dates')out.set('queue','paid-dates');
 return out;
}
export function backfillPurchaseBack(url,id){
 const p=url.searchParams;
 if(oneValue(p,'fromBackfill')!=='1')return '';
 const safe=backfillSource(p);
 return '/spending/missing-prices'+(safe.size?'?'+safe:'')+(/^[A-Za-z0-9_-]{1,100}$/.test(id||'')?'#m37-purchase-'+id:'');
}
export function backfillOriginParams(source){
 const q=backfillSource(source);q.set('fromBackfill','1');return q;
}
export function backfillInventoryOriginParams(q){
 const row=oneValue(q,'backfillRow');
 if(oneValue(q,'fromBackfill')!=='1'||!/^m37-(?:purchase|books|garments)-[A-Za-z0-9_-]{1,100}$/.test(row))return null;
 const safe=backfillOriginParams(q);safe.set('backfillRow',row);return safe;
}
export function purchasedInventoryOriginParams(q){
 const id=oneValue(q,'fromPurchaseItem');
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))return null;
 const focus=oneValue(q,'refundId'),prefix=id+':refund:';
 const refundId=focus===refundEventId(id)||focus.startsWith(prefix)&&refundKey(focus.slice(prefix.length))?focus:'';
 const safe=new URL(purchaseDetailURL(id,q,{refundId}),'https://local.invalid').searchParams;
 safe.set('fromPurchaseItem',id);return safe;
}
export function backfillPurchaseURL(id,source){
 return purchaseDetailURL(id,backfillOriginParams(source));
}
// Only carry the selected refund of this exact order through editing.
export function purchaseEditorRefund(purchase,params){
 const focus=oneValue(params,'refundId');
 return focus&&purchase?.id&&refundHistory(purchase).some(r=>refundKey(r?.key)&&refundEventId(purchase.id,r.key)===focus)?focus:'';
}
export function readingCoverOriginParams(p){
 const origin=p.getAll('readingCoverHistory'),ids=p.getAll('readingCoverRow'),path=origin[0]||'';
 if(origin.length!==1||ids.length!==1||path.length>1400||!(path==='/reading-logs'||path.startsWith('/reading-logs?'))||
   !/^[A-Za-z0-9_-]{1,100}$/.test(ids[0]))return null;
 const u=new URL(path,'https://local.invalid');
 return new URLSearchParams({readingCoverHistory:u.pathname+u.search,readingCoverRow:ids[0]});
}
// Fixed internal path and allowlisted book-list state; never accept a destination URL.
export function purchaseBookOrigin(q){
 if(!(q instanceof URLSearchParams))return null;
 const id=oneValue(q,'purchaseBookId');
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))return null;
 const raw=oneValue(q,'purchaseBookList');
 const source=new URLSearchParams(raw.length<=2200?raw:'');
 const p=new URLSearchParams(),from=oneValue(source,'from');
 if(['books','shelf','shelf-next'].includes(from)){
  p.set('from',from);
  for(const k of ['q','theme','format','readingStatus','inventoryStatus','sort','page']){
   const v=oneValue(source,k);if(v&&v.length<=180)p.set(k,v);
  }
 }else{
  const reading=readingCoverOriginParams(source);
  if(reading)for(const [key,value] of reading)p.set(key,value);
 }
 const setPriceFrom=oneValue(source,'setPriceFrom');
 if(setPriceFrom.length<=900&&/^\/books\/[-A-Za-z0-9_]{1,100}(?:\?|$)/.test(setPriceFrom))p.set('setPriceFrom',setPriceFrom);
 const setMember=oneValue(source,'fromSetMemberDetail');
 if(setMember.length<=1500&&/^\/books\/[A-Za-z0-9_-]{1,100}(?:\?[^#]*)?$/.test(setMember))p.set('fromSetMemberDetail',setMember);
 return {id,params:p,href:'/books/'+encodeURIComponent(id)+(p.size?'?'+p:'')};
}
export function purchaseGarmentOrigin(q){
 if(!(q instanceof URLSearchParams)||q.has('purchaseBookId'))return null;
 const id=oneValue(q,'purchaseGarmentId'),raw=oneValue(q,'purchaseGarmentList');
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))return null;
 const source=new URLSearchParams(raw.length<=1800?raw:''),p=new URLSearchParams();
 const from=oneValue(source,'from');
 if(['cabinet','list'].includes(from)){
  p.set('from',from);
  for(const k of ['q','category','season','fit','care','wearable','bay','page','size','sort']){
   const v=oneValue(source,k);if(v&&v.length<=180)p.set(k,v);
  }
 }
 const alert=oneValue(source,'alert');
  if(from==='reminders'&&/^(?:fit|temporary|shortage)-[0-7]$/.test(alert)){
  p.set('from',from);p.set('alert',alert);
  const status=oneValue(source,'remindStatus'),type=oneValue(source,'remindType');
  if(['open','snoozed','done'].includes(status))p.set('remindStatus',status);
  if(['laundry','size','stock'].includes(type))p.set('remindType',type);
 }
 const draftType=oneValue(source,'draftType');
 if(from==='drafts'&&['all','garment'].includes(draftType)){
  p.set('from','drafts');p.set('draftType',draftType);
  const draftEdit=oneValue(source,'draftEdit');
  if(id.length<=90&&draftEdit==='m11-edit-'+id)p.set('draftEdit',draftEdit);
 }
 if(oneValue(source,'side')==='back')p.set('side','back');
 return {id,params:p,href:'/wardrobe/items/'+encodeURIComponent(id)+(p.size?'?'+p:'')};
}
// An intake link may return only to the exact garment it initially selected.
export function purchaseNewGarmentOrigin(q){
 const origin=purchaseGarmentOrigin(q);
 return origin&&!q.has('bookId')&&!q.has('editorReturn')&&oneValue(q,'garmentId')===origin.id?origin:null;
}
export function purchaseDetailURL(id,returnParams={},patch={}){
 const q=new URLSearchParams();
 const u=returnParams instanceof URL?returnParams.searchParams:returnParams;
 if(u instanceof URLSearchParams&&oneValue(u,'fromBackfill')==='1'){
  for(const [key,value] of backfillSource(u))q.set(key,value);
  q.set('fromBackfill','1');
 }else if(u instanceof URLSearchParams&&oneValue(u,'fromLedger')==='1'){
  const filter=transactionQuery(u);
  for(const [key,value] of transactionParams(filter.invalid?{}:filter))q.set(key,value);
  q.set('fromLedger','1');
 }else if(u instanceof URLSearchParams){
  const origin=overviewPurchaseOrigin(u);
  if(origin){
   q.set('fromOverview','1');addSpendingOverview(q,origin);
   if(oneValue(u,'overviewAllocation')==='1')q.set('overviewAllocation','1');
  }else{
   const book=purchaseBookOrigin(u),garment=!book&&purchaseGarmentOrigin(u);
   if(book){q.set('purchaseBookId',book.id);if(book.params.size)q.set('purchaseBookList',book.params);}
   if(garment){q.set('purchaseGarmentId',garment.id);if(garment.params.size)q.set('purchaseGarmentList',garment.params);}
  }
 }
 for(const k of ['panel','refundId','purchaseLineId'])if(patch[k])q.set(k,patch[k]);
 return '/spending/purchases/'+encodeURIComponent(id)+(q.size?'?'+q:'');
}
