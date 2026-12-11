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
