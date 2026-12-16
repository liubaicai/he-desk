import {photoExtensions} from './photo-container.mjs';
import {reportZip} from './report-zip.mjs';
import {bookSlots,garmentSlots} from './capture.mjs';
import {demoPurchaseRows,purchaseTransactions,todayInHouse,transactionQuery} from './ledger.mjs';
// Portable reports are deliberately not a restorable backup.
const groups = ['garments','books','editions','reading','wear','outfits','observations','purchases','wishlist','weather','reminders'];
const omit = new Set(['photo','cover','front','back','label','copyrightPhoto','tocPhoto','boxPhoto','editionSelection','preview','original','image','images','thumbnail','avatar','modelVersion','_rev']);
const mediaText = /data:\s*(?:image|application|video|audio)\s*\/|blob:|\/api\/media\/|\/(?:assets\/)?.+\.(?:png|jpe?g|webp|gif|svg|avif|glb|gltf)(?:\?|#|$)/i;
const dayKey = (s) => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
 !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
function clean(x,depth=0){
 if(depth>48)return null;
 if(typeof x==='string')return mediaText.test(x)?null:x;
 if(Array.isArray(x))return x.map(v=>clean(v,depth+1));
 if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).filter(([key])=>!omit.has(key)&&!mediaText.test(key)).map(([key,v])=>[key,clean(v,depth+1)]));
 return x;
}
const assetSlots=new Set([...garmentSlots,...bookSlots].map(([key])=>key));
const mediaRef=/^\/api\/media\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/(?:preview|source)$/;
function collectPhotoRefs(value,ids,depth=0){
 if(!value||typeof value!=='object'||depth>48)return;
 if(Array.isArray(value)){for(const item of value)collectPhotoRefs(item,ids,depth+1);return;}
 for(const [key,item] of Object.entries(value)){
  if(assetSlots.has(key)&&typeof item==='string'){
   const id=mediaRef.exec(item)?.[1];if(id)ids.add(id);
  }else if(!omit.has(key))collectPhotoRefs(item,ids,depth+1);
 }
}
const col = x => {
 let s=x==null?'':typeof x==='object'?JSON.stringify(x):String(x);
 // Prevent formulas when arbitrary record text is opened in a spreadsheet.
 if(typeof x==='string'&&/^(?:[\s\uFEFF]*[=+@-]|[\t\r\n])/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
};
const row = values => values.map(col).join(',');
export function exportAPI(db,family,all){
 const assets=db.prepare('SELECT id,mime,length(original) AS bytes,length(preview) AS previewBytes,created FROM media WHERE scope=? ORDER BY created DESC,id');
 const mediaBytes=db.prepare('SELECT original,preview FROM media WHERE scope=? AND id=?');
 const ledgerRows=db.prepare('SELECT kind,id,data FROM records WHERE kind=? OR (kind=? AND id=?) ORDER BY updated DESC');
 return (p,u,req,res,json)=>{
  if(p!=='/api/export')return false;
  if(req.method!=='POST'){json(res,405,{error:'请从导出页面发起下载'});return true;}
  const a=family.session(req);
  if(!a||!family.local&&!a.home||a.role!=='admin'){
   json(res,a?403:401,{error:'仅本小屋管理员可导出家庭记录'});return true;
  }
  const expected=req.headers['x-he-export-scope'];
  if(expected!=null&&expected!==JSON.stringify([a.id,family.local?null:a.home])){
   json(res,403,{error:'小屋会话已变更，请刷新后重新确认导出范围'});return true;
  }
  const params=u.searchParams,format=params.get('format')||'json',extras=params.get('assets')||'none';
  if(params.get('scope')==='transactions'){
   const f=transactionQuery(params);
   if(format!=='csv'||extras!=='none'||f.invalid){json(res,400,{error:'请检查流水导出的格式与日期范围'});return true;}
   const scope=a.home?a.home+':':'',saved=ledgerRows.all(scope+'purchases',scope+'settings','home'),purchases=saved.filter(r=>r.kind===scope+'purchases').map(r=>JSON.parse(r.data));
   const mode=saved.find(r=>r.kind===scope+'settings'&&r.id==='home');
   const ids=new Set(purchases.map(r=>r.id));
   const withDemo=!(mode&&JSON.parse(mode.data).demo===false);
   const stats=purchaseTransactions([...purchases,...(withDemo?demoPurchaseRows(todayInHouse()).filter(x=>!ids.has(x.id)):[])],f);
   const types={payment:'付款',refund:'退款',gift:'礼物',unknown:'价格待补'};
   const content='\uFEFF'+[row(['流水 ID','购买 ID','实际日期','类型','分类','物品','渠道','带符号金额（分）','数据']),
    ...stats.rows.map(e=>row([e.id,e.x.id,e.date,types[e.kind],e.x.category,e.x.name,e.x.channel,e.amount,e.x.demo?'示例':'实际']))].join('\r\n')+'\r\n';
   res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Cache-Control':'private, no-store',
    'Content-Disposition':'attachment; filename="he-desk-transactions-'+todayInHouse()+'.csv"','X-He-Desk-Records':String(stats.rows.length)});
   res.end(content);return true;
  }
  const from=params.get('from')||'',to=params.get('to')||'';
  if(!['json','csv'].includes(format)||!['none','list','media'].includes(extras)||format==='csv'&&extras!=='none'||from&&!dayKey(from)||to&&!dayKey(to)||from&&to&&from>to){
   json(res,400,{error:'请检查导出格式和日期范围'});return true;
  }
  const scope=a.home?a.home+':':'', filtered=!!(from||to);
  const inRange=d=>dayKey(d)&&(!from||d>=from)&&(!to||d<=to);
  const records=Object.fromEntries(groups.map(k=>[k,[]])),photoIds=filtered&&extras!=='none'?new Set():null;
  for(const r of all.iterate(scope+'%',scope)){
   const kind=r.kind.slice(scope.length);
   if(!groups.includes(kind))continue;
   const x=JSON.parse(r.data);
   // Portable reports keep the visible history, including archived rows, but
   // do not copy records marked deleted in legacy data.
   if(!x||x.deleted||filtered&&!inRange([x.date,x.created].find(dayKey)))continue;
   if(photoIds)collectPhotoRefs(x,photoIds);
   records[kind].push(clean(x));
  }
  const exportedAt=new Date().toISOString();
  const count=Object.values(records).reduce((n,g)=>n+g.length,0);
  const media=extras!=='none'?assets.all(scope).filter(x=>!photoIds||photoIds.has(x.id)):null;
  if(extras==='media'){
   const max=24*1024*1024, ext=photoExtensions;
   if(media.length>500||media.reduce((n,x)=>n+x.bytes+x.previewBytes,0)>max){json(res,413,{error:'照片包超过 24 MiB 或 500 张，请缩小日期范围后重试。'});return true;}
   if(media.some(x=>!ext[x.mime]||!/^[-\w]{1,100}$/.test(x.id)||x.id.includes('..'))){json(res,422,{error:'发现不支持的素材格式，请改为导出图片清单。'});return true;}
   const paths=x=>({source:'photos/'+x.id+'-original.'+ext[x.mime],preview:'photos/'+x.id+'-preview.jpg'});
   const report=JSON.stringify({schema:'he-desk-records-v1',exportedAt,restorable:false,range:{from:from||null,to:to||null,includesUndated:!filtered},count,records,assetManifest:media.map(x=>({...x,files:paths(x)}))},null,2);
   if(Buffer.byteLength(report)>4*1024*1024){json(res,413,{error:'记录较多，请缩小日期范围后导出照片包。'});return true;}
   const files=[['records.json',report],['README.txt','Private family export. Contains records, current original photos and previews. This is not a restorable backup. Keep it private.']];
   for(const x of media){
    const file=mediaBytes.get(scope,x.id),names=paths(x);
    if(!file){json(res,409,{error:'图片已发生变化，请重新导出。'});return true;}
    files.push([names.source,file.original],[names.preview,file.preview]);
   }
   const zip=reportZip(files);
   res.writeHead(200,{'Content-Type':'application/zip','Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="he-desk-photos-'+exportedAt.slice(0,10)+'.zip"','X-He-Desk-Records':String(count)});
   res.end(zip);return true;
  }
  const content=format==='json'?JSON.stringify({schema:'he-desk-records-v1',exportedAt,restorable:false,range:{from:from||null,to:to||null,includesUndated:!filtered},count,records,...(media?{assetManifest:media}: {})},null,2):
   '\uFEFF'+[row(['记录类型','记录 ID','日期','名称','金额','内容（JSON）']),...Object.entries(records).flatMap(([k,values])=>values.map(x=>row([k,x.id,x.date||x.created,x.name||x.title,x.amount,x])))].join('\r\n')+'\r\n';
  const filename='he-desk-records-'+exportedAt.slice(0,10)+'.'+format;
  res.writeHead(200,{'Content-Type':(format==='csv'?'text/csv':'application/json')+'; charset=utf-8','Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="'+filename+'"','X-He-Desk-Records':String(count)});
  res.end(content);
  return true;
 };
}
