import {isbnKey,bookInventory,bookInventoryStates,bookReadingStates,normText} from './books.mjs';

export const bookMediaFields=['photo','copyrightPhoto','tocPhoto','boxPhoto'];
const invalid=t=>{throw Object.assign(Error(t),{code:422});};
const sizes={name:160,author:160,translator:160,publisher:160,edition:120,isbn:36,language:40,medium:40,format:12,tag:40,readingStatus:20,inventoryStatus:20,position:160,summary:3000,toc:6000,notes:3000};
export function readBookEditor(x,{partial=false}={}){
 const out={};
 for(const [k,max] of Object.entries(sizes)){
  if(typeof x[k]!=='string'&&x[k]!=null)invalid('请核对书目信息');
  out[k]=String(x[k]??'').trim();
  if(out[k].length>max)invalid('图书信息超出填写长度');
 }
 if(!partial&&!out.name)invalid('请输入书名');
 if(out.isbn&&!isbnKey(out.isbn))invalid('ISBN 格式不正确，可留空后再补');
 out.isbn=isbnKey(out.isbn);
 if(!['single','set'].includes(out.format))invalid('请选择单册或套装');
 if(out.readingStatus&&!bookReadingStates.includes(out.readingStatus))invalid('请选择阅读状态');
 if(out.inventoryStatus&&!bookInventoryStates.includes(out.inventoryStatus))invalid('请选择库存状态');
 for(const [k,min,max] of [['setCount',1,999],['minMonths',0,216],['maxMonths',0,216]]){
  const v=x[k];
  if(v==null||v===''){out[k]=null;continue;}
  if(!/^\d{1,3}$/.test(String(v))||Number(v)<min||Number(v)>max)invalid('请核对月龄或总册数');
  out[k]=Number(v);
 }
 if(out.minMonths!=null&&out.maxMonths!=null&&out.minMonths>out.maxMonths)invalid('适龄上限不能小于起始月龄');
 out.exclude=x.exclude===true||x.exclude==='yes';
 if(out.format!=='set')out.setCount=null;
 return out;
}
export function bookEditorInventory(prior,fields){
 const current=bookInventory(prior);
 if(current==='借出'||prior?.archived)return prior?.inventoryStatus||current;
 return fields.inventoryStatus==='暂收起'?'暂收起':'在家';
}
export function bookEditorMembers(raw,read,fields,self,{partial=false}={}){
 if(raw==null)return [];
 if(!Array.isArray(raw)||raw.length>99)invalid('请核对套装册目');
 if(fields.format!=='set')return [];
 const members=[],unique=new Set();
 for(const x of raw){
  if(!x||typeof x!=='object'||x.name!=null&&typeof x.name!=='string'||x.bookId!=null&&typeof x.bookId!=='string')invalid('请核对套装册目');
  const b=x.bookId&&read(x.bookId);
  if(x.bookId&&(!b||b.id===self||b.archived||b.deleted||b.format==='set'))invalid('关联的单册已不在书架，请重新选择');
  const name=String(b?.name||x.name||'').trim(),summary=String(x.summary||'').trim();
  if(!name||name.length>160||summary.length>400)invalid('请核对套装册目名称');
  const k=b?'copy:'+b.id:'title:'+normText(name);
  if(unique.has(k))invalid('这个册目已登记');unique.add(k);
  members.push({bookId:b?.id||null,name,...(summary?{summary}:{})});
 }
 if(!partial&&fields.setCount!=null&&members.length>fields.setCount)invalid('总册数不能少于已登记册数');
 return members;
}
export function bookEditorPurchase(x,id,name){
 if(x==null||x.source==='none')return null;
 if(!x||!['paid','gift','unknown'].includes(x.source)||typeof x.amount!=='string'||typeof x.date!=='string')invalid('请核对购买信息');
 const raw=x.amount.trim();
 if(x.source==='paid'&&!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw))invalid('请输入有效实付金额，最多两位小数');
 if(x.source==='paid'&&!x.date)invalid('请填写实际购买日期');
 const [a,b='']=raw.split('.');
 return {id:'book-purchase-'+id,bookId:id,name,category:'图书',gift:x.source==='gift',source:{paid:'购买',gift:'礼物',unknown:'未知'}[x.source],amount:x.source==='paid'?Number(a)*100+Number(b.padEnd(2,'0')):null,date:x.date};
}
