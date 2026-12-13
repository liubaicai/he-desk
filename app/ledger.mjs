export const ledgerCategories=['衣物','图书'];
export const isCents=x=>Number.isSafeInteger(x)&&x>=0;
export const isoDate=s=>{
 if(typeof s!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(s))return false;
 const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;
};
export const validMonth=s=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const validYear=s=>typeof s==='string'&&/^\d{4}$/.test(s);
export const validRefund=x=>isCents(x.refund)&&x.refund>0&&!x.gift&&isCents(x.amount)&&x.refund<=x.amount&&isoDate(x.refundDate);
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
  if(x.refund){
   if(!validRefund(x)){z.invalid++;continue;}
   if(withinPeriod(x.refundDate,period,asof)){z.refund+=x.refund;z[k]-=x.refund;}
  }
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
 if(x.refund>0&&!validRefund(x))return '已有退款：必须保留有效实付和退款日期，且实付不能低于已退金额。请先更正退款。';
 if(explicit&&!x.refund){x.refund=0;x.refundDate='';}
 return '';
}

export const transactionTypes=['all','payment','refund','gift'];
export const refundEventId=id=>String(id)+':refund';
export const todayInHouse=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
export const demoPurchaseRows=day=>[
 {id:'demo-purchase-1',name:'雾蓝毛开衫',category:'衣物',amount:8900,date:day,demo:true},
 {id:'demo-purchase-2',name:'动物绘本套装',category:'图书',amount:12000,date:day,demo:true},
 {id:'demo-purchase-3',name:'保暖外套',category:'衣物',amount:18000,refund:4000,refundDate:day,date:day,demo:true},
];
const oneValue=(p,k)=>{const a=p.getAll(k);return a.length===1?a[0]:'';};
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
 return {from,to,category:ledgerCategories.includes(category)?category:'',type,q:oneValue(p,'q').trim().slice(0,140),invalid};
}
export const transactionParams=filter=>new URLSearchParams(Object.entries({
 from:isoDate(filter.from)?filter.from:'',to:isoDate(filter.to)?filter.to:'',category:filter.category,
 type:filter.type==='all'?'':filter.type,q:filter.q
}).filter(([,v])=>v));
export const transactionPath=filter=>{const p=transactionParams(filter);return '/spending/transactions'+(p.size?'?'+p:'');};
export function transactionReturn(u){
 if(oneValue(u.searchParams,'fromLedger')!=='1')return '';
 const f=transactionQuery(u.searchParams);return transactionPath(f.invalid?{}:f);
}
export function purchaseTransactions(records,filter){
 const rows=[],blank={paid:0,refund:0,net:0,unknown:0};
 if(filter.invalid)return {rows,...blank};
 const q=searchKey(filter.q);
 const inRange=d=>!filter.from&&!filter.to||isoDate(d)&&(!filter.from||d>=filter.from)&&(!filter.to||d<=filter.to);
 const add=(x,kind,day,amount)=>{
  if(!inRange(day)||filter.type!=='all'&&filter.type!==kind&&!(filter.type==='payment'&&kind==='unknown'))return;
  rows.push({x,kind,date:isoDate(day)?day:'',amount,id:kind==='refund'?refundEventId(x.id):String(x.id)+':'+kind});
 };
 for(const x of records){
  if(!x||x.archived||x.deleted||!ledgerCategories.includes(x.category)||filter.category&&x.category!==filter.category)continue;
  if(q&&![x.name,x.channel].some(v=>searchKey(v).includes(q)))continue;
  if(x.gift)add(x,'gift',x.date,null);
  else if(isCents(x.amount))add(x,'payment',x.date,x.amount);
  else add(x,'unknown',x.date,null);
  if(validRefund(x))add(x,'refund',x.refundDate,-x.refund);
 }
 rows.sort((a,b)=>b.date.localeCompare(a.date)||Number(b.kind==='refund')-Number(a.kind==='refund')||a.id.localeCompare(b.id));
 return rows.reduce((sum,r)=>{
  if(r.kind==='payment')sum.paid+=r.amount;
  if(r.kind==='refund')sum.refund-=r.amount;
  if(r.kind==='unknown')sum.unknown++;
  sum.net=sum.paid-sum.refund;return sum;
 },{rows,...blank});
}
