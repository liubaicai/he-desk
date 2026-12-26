import {isHEICContainer,photoExtensions} from './photo-container.mjs';
import {mapRecordPhotos} from './record-media-fields.mjs';
import {isbnKey} from './books.mjs';
import {bookSlots} from './capture.mjs';
import {getTemplate} from './model-spec.mjs';
import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';

const error=(code,message)=>Object.assign(Error(message),{code});
const digest=b=>createHash('sha256').update(b).digest('hex');
const originLimit=20*1024*1024,previewLimit=2*1024*1024;
const slots={photo:'正面 / 封面',back:'背面',label:'标签',copyrightPhoto:'版权页',tocPhoto:'目录',boxPhoto:'套装外盒'};
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const mediaRx=new RegExp('^/api/media/('+uuid+')/(preview|source)$');
const assetRx=new RegExp('^/api/media/('+uuid+')/preview$');
const idRx=new RegExp('^'+uuid+'$');
const entity=/^[\w-]{1,100}$/;
import {baseRevision,supportsGarmentBase} from './model-spec.mjs';
import {updateReminderConditions} from './wardrobe.mjs';
const mimeOf=b=>{
 if(b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217)return 'image/jpeg';
 if(b.length>=33&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.subarray(12,16).toString()==='IHDR')return 'image/png';
 if(b.length>=20&&b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP'&&b.readUInt32LE(4)+8===b.length)return 'image/webp';
 if(isHEICContainer(b))return 'image/heic';
 return '';
};
// Motion photos, depth maps and camera metadata can follow the still image.
// Validate the still with a bounded decoder, but retain the entire private original.
async function sourceMime(source){
 const mime=mimeOf(source);
 if(mime)return mime;
 const jpeg=source[0]===255&&source[1]===216&&source[2]===255;
 const webp=source.length>=20&&source.toString('ascii',0,4)==='RIFF'&&source.toString('ascii',8,12)==='WEBP';
 if(!jpeg&&!webp)throw error(415,'无法识别原图，请选择 JPEG、PNG、WebP 或 HEIC 照片');
 const size=webp?source.readUInt32LE(4)+8:source.length;
 try{
  if(size<20||size>source.length)throw Error();
  const image=sharp(source.subarray(0,size),{limitInputPixels:128*1024*1024,failOn:'warning'});
  await image.resize(1,1).raw().toBuffer();
  return jpeg?'image/jpeg':'image/webp';
 }catch{throw error(415,`${jpeg?'JPEG':'WebP'} 原图无法完整解码，请从相册导出静态照片后重试`);}
}
async function jpegPreview(bytes){
 const mime=mimeOf(bytes);
 if(mime==='image/jpeg')return bytes;
 // Some browsers fall back to PNG when canvas JPEG encoding isn't available.
 if(mime==='image/png'||mime==='image/webp'){
  try{
   const preview=await sharp(bytes,{limitInputPixels:4096**2,failOn:'warning'})
    .resize(1080,1080,{fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer();
   if(preview.length<=previewLimit)return preview;
  }catch{/* Report the preview separately from the user's original. */}
 }
 throw error(415,'照片预览无法读取，请重新选择照片或更换浏览器');
}
async function packageBytes(req){
 const blocks=[];let n=0;
 for await(const x of req){n+=x.length;if(n>originLimit+previewLimit+4)throw error(413,'原图须小于 20 MB，预览须小于 2 MB');blocks.push(x);}
 const data=Buffer.concat(blocks);
 if(n<16)throw error(400,'图片数据不完整');
 const len=data.readUInt32BE(0);
 if(len<4||len>previewLimit||n<=4+len||n-4-len>originLimit)throw error(400,'无效的原图或预览大小');
 const source=data.subarray(4+len),mime=await sourceMime(source);
 const preview=await jpegPreview(data.subarray(4,4+len));
 return {preview,source,mime};
}
function photoReferences(kind,row,url,clear){
 let count=0;
 const fields=[];
 const next=mapRecordPhotos(kind,row,(value,key,parent)=>{
  if(value!==url)return value;
  count++;
  if(parent==='record')fields.push(key);
  return clear?null:value;
 });
 return {count,fields,next};
}
export function mediaAPI(db,{family,all,put,get,ai,generate,catalogLookup,delay=180,timer=setTimeout}){
 db.exec(`PRAGMA secure_delete=ON;
  CREATE TABLE IF NOT EXISTS media (scope TEXT NOT NULL,id TEXT NOT NULL,creator TEXT NOT NULL,mime TEXT NOT NULL,
    original BLOB NOT NULL,preview BLOB NOT NULL,sha TEXT NOT NULL,created TEXT NOT NULL,PRIMARY KEY(scope,id));
  CREATE TABLE IF NOT EXISTS media_jobs (scope TEXT NOT NULL,id TEXT NOT NULL,creator TEXT NOT NULL,type TEXT NOT NULL,
    kind TEXT NOT NULL,target TEXT NOT NULL,fingerprint TEXT NOT NULL,base TEXT,pins TEXT NOT NULL,status TEXT NOT NULL,
    step TEXT NOT NULL,updated TEXT NOT NULL,PRIMARY KEY(scope,id));
  CREATE TABLE IF NOT EXISTS media_events (scope TEXT NOT NULL,job TEXT NOT NULL,status TEXT NOT NULL,step TEXT NOT NULL,at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS garment_intake (scope TEXT NOT NULL,id TEXT NOT NULL,revision TEXT NOT NULL,
    suggestions TEXT,recognize INTEGER NOT NULL DEFAULT 1,build INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(scope,id));
  CREATE TABLE IF NOT EXISTS garment_previews(scope TEXT,id TEXT,front BLOB,back BLOB,details TEXT,PRIMARY KEY(scope,id));
  CREATE INDEX IF NOT EXISTS media_job_fingerprint ON media_jobs(scope,fingerprint);
 `);
 // Existing intake rows were recognition-only jobs.
 const columns=db.prepare('PRAGMA table_info(garment_intake)').all().map(x=>x.name);
 if(!columns.includes('recognize'))db.exec('ALTER TABLE garment_intake ADD COLUMN recognize INTEGER NOT NULL DEFAULT 1');
 if(!columns.includes('build'))db.exec('ALTER TABLE garment_intake ADD COLUMN build INTEGER NOT NULL DEFAULT 0');
 if(!columns.includes('bookRev'))db.exec('ALTER TABLE garment_intake ADD COLUMN bookRev INTEGER');
 if(!columns.includes('lookup'))db.exec('ALTER TABLE garment_intake ADD COLUMN lookup INTEGER NOT NULL DEFAULT 0');
 if(!columns.includes('coverStatus'))db.exec('ALTER TABLE garment_intake ADD COLUMN coverStatus TEXT');
 // Private, retryable generation hints never belong in editor suggestions or records.
 if(!columns.includes('fabric'))db.exec('ALTER TABLE garment_intake ADD COLUMN fabric TEXT');
 const qs=new Map(),q=s=>{if(!qs.has(s))qs.set(s,db.prepare(s));return qs.get(s);};
 const stamp=()=>new Date().toISOString(),timers=new Map();
 const record=(scope,kind,id)=>JSON.parse(get.get(scope+kind,id)?.data||'null');
 const findJob=(scope,id)=>q('SELECT * FROM media_jobs WHERE scope=? AND id=?').get(scope,id);
 const intake=j=>j.type==='photo-check'&&j.kind==='drafts'&&q('SELECT * FROM garment_intake WHERE scope=? AND id=?').get(j.scope,j.id);
 const previewFor=(scope,id)=>q('SELECT details FROM garment_previews WHERE scope=? AND id=?').get(scope,id);
 const garmentSlots=['photo','back','label'];
 const checked='衣物照片已核对，本次未调用识图模型，请手动确认字段';
 const event=(scope,id,status,step,at)=>q('INSERT INTO media_events VALUES (?,?,?,?,?)').run(scope,id,status,step,at);
 function writeStatus(scope,id,status,step){
  const at=stamp();q('UPDATE media_jobs SET status=?,step=?,updated=? WHERE scope=? AND id=?').run(status,step,at,scope,id);
  if(status==='cancelled')q('UPDATE garment_intake SET suggestions=NULL,fabric=NULL WHERE scope=? AND id=?').run(scope,id);
  if(status==='cancelled'||status==='failed'||status==='succeeded')q('DELETE FROM garment_previews WHERE scope=? AND id=?').run(scope,id);
  event(scope,id,status,step,at);
 }
 const meta=(scope,id)=>q('SELECT id,creator,mime,length(original) AS bytes,length(preview) AS previewBytes,sha,created FROM media WHERE scope=? AND id=?').get(scope,id);
 const assetURL=id=>'/api/media/'+id+'/preview';
 const sourcePins=(scope,value)=>Object.keys(slots).flatMap(slot=>{
  const id=assetRx.exec(value[slot]||'')?.[1],r=id&&meta(scope,id);
  return r?[{slot,id,sha:r.sha}]:[];
 });
 const account=req=>{
  const a=family.session(req);
  if(!a)throw error(401,'请先登录');
  if(!family.local&&!a.home)throw error(403,'请先建立或加入小屋');
  return {scope:a.home?a.home+':':'',role:a.role,actor:a.id};
 };
 const requireWrite=a=>{if(!['admin','editor'].includes(a.role))throw error(403,'当前角色不可更改素材或任务');};
 function checkCleanupScope(req,a){
  const token=req.headers['x-he-cleanup-scope'];
  if(token!=null&&token!==JSON.stringify([a.actor,family.local?null:a.scope.slice(0,-1)]))throw error(403,'小屋会话已变更，请刷新后重新核对清理范围');
 }
 function references(scope,url,clear=false){
  return all.all(scope+'%',scope).filter(x=>x.kind!==scope+'settings').flatMap(row=>{
   const r=JSON.parse(row.data),kind=row.kind.slice(scope.length),{count,fields,next}=photoReferences(kind,r,url,clear);
   return count?[{kind,id:row.id,revision:r._rev||1,name:r.name||r.title||'',fields,next}]:[];
  });
 }
 const activeCleanupJobs=scope=>q("SELECT id,type,kind,target,pins FROM media_jobs WHERE scope=? AND status IN ('queued','running','needs_review','cancel_requested') ORDER BY id").all(scope).map(j=>({...j,pins:JSON.parse(j.pins)}));
 const cleanupJobsFor=(jobs,id)=>jobs.filter(j=>j.pins.some(p=>p.id===id));
 const refVersion=(refs,jobs)=>digest(JSON.stringify([refs.map(({kind,id,revision})=>[kind,id,revision]).sort(),jobs.map(j=>j.id)]));
 const addedDraftSource=(scope,job,target,pins)=>job.kind==='drafts'&&job.type==='photo-check'&&
  sourcePins(scope,target).some(({slot})=>!pins.some(pin=>pin.slot===slot));
 const publicJob=(j,account,detail=false)=>{
  if(j.status==='needs_review'&&intake(j)?.build&&!reviewJob(j.scope,j.id))j=findJob(j.scope,j.id);
  const values=JSON.parse(j.pins), target=(detail||j.status==='succeeded')&&record(j.scope,j.kind,j.target);
  const front=values.find(x=>x.slot==='photo');
  const currentThumbnail=j.status!=='succeeded'||!!(front&&target&&!target.archived&&!target.deleted&&target.photo===assetURL(front.id));
  const draftKind=j.kind==='drafts'&&['garments','books'].includes(target?.kind)?target.kind:null;
  const targetAvailable=!!target&&!target.archived&&!target.deleted&&(j.kind==='garments'||!!draftKind);
  const recognition=intake(j),inputsCurrent=detail&&j.status!=='cancelled'&&targetAvailable&&!validate(j.scope,j);
  const preview=inputsCurrent&&recognition?.build&&j.status==='needs_review'&&previewFor(j.scope,j.id);
  const display=step=>step.includes('自动识别未接入')&&record(j.scope,j.kind,j.target)?.kind==='garments'?checked:step;
  return {
  id:j.id,type:j.type,kind:j.kind,target:j.target,status:j.status,step:display(j.step),updated:j.updated,recognize:!!recognition?.recognize,build:!!recognition?.build,
   ...(recognition?.bookRev?{bookAI:true}:{}),
   ...(recognition?.coverStatus&&['succeeded','failed'].includes(j.status)?{coverStatus:recognition.coverStatus}:{}),
   ...(preview?.details?{model:JSON.parse(preview.details)}:{}),
  ...(inputsCurrent&&recognition?.suggestions&&['needs_review','succeeded','failed'].includes(j.status)?{suggestions:JSON.parse(recognition.suggestions)}:{}),
  base:j.base,canManage:account.role==='admin'||account.role==='editor'&&account.actor===j.creator,
  ...(!currentThumbnail?{currentThumbnail:false}:{}),
  ...(detail?{targetAvailable,...(targetAvailable&&draftKind?{draftKind,...(addedDraftSource(j.scope,j,target,values)?{addedDraftPhoto:true}:{})}:{}),inputsCurrent,
    events:q('SELECT status,step,at FROM media_events WHERE scope=? AND job=? ORDER BY rowid DESC LIMIT 12').all(j.scope,j.id).reverse().map(e=>({...e,step:display(e.step)}))}:{}),
  pins:!detail||j.status==='cancelled'?[]:values.filter(x=>meta(j.scope,x.id)).map(({slot,id,sha})=>({slot,label:slots[slot],sha,preview:assetURL(id)}))
 };};
 const aiFingerprint=(scope,target,pins,value)=>digest(JSON.stringify(['garment-ai',target,baseRevision,pins,value.category,ai.revision(scope)]));
 function validate(scope,job){
  if(job.base&&!supportsGarmentBase(job.base))return '固定宝宝版本已停用，需要重新核对';
  if(!family.local&&!q("SELECT 1 FROM memberships WHERE user=? AND home=? AND role IN ('admin','editor')").get(job.creator,scope.slice(0,-1)))return '创建者已无处理权限';
  const value=record(scope,job.kind,job.target);
  if(!value||value.archived||value.deleted)return '关联记录不存在或已归档';
  const pins=JSON.parse(job.pins);
  const recognition=intake(job);
  if(recognition?.bookRev){
   if(value.kind!=='books'||(value._rev??1)!==recognition.bookRev||!ai.enabled(scope).vision||ai.revision(scope)!==recognition.revision)return '草稿或识图设置已变化，请重新提交';
  }else if(recognition&&(value.kind!=='garments'||recognition.recognize&&!ai.intake(scope)||ai.revision(scope)!==recognition.revision))return '草稿或增强设置已变化，请重新提交';
  if(job.type==='garment-ai'&&['queued','running','failed'].includes(job.status)&&aiFingerprint(scope,job.target,pins,value)!==job.fingerprint)return '类别或增强设置已变化，请重新生成';
  for(const {slot,id,sha} of pins){
   const source=recognition?.bookRev&&slot==='photo'&&value.bookOriginal?value.bookOriginal:value[slot];
   if(source!==assetURL(id)||meta(scope,id)?.sha!==sha)return '源照片已替换或清理';
  }
  if(addedDraftSource(scope,job,value,pins))
   return '草稿新增了原图，请重新核对照片';
  return '';
 }
 function reviewJob(scope,id){
  const row=findJob(scope,id);
  if(row?.status!=='needs_review'||!intake(row)?.build)return null;
  const issue=validate(scope,row);
  if(!issue&&previewFor(scope,id)?.details)return row;
  writeStatus(scope,id,'cancelled',issue||'预览已失效，请重新生成');
  return null;
 }
 function finishIntake(scope,id){
  const row=findJob(scope,id);
  if(row?.status!=='needs_review'||!intake(row)?.build)throw error(409,'预览已失效，请重新生成');
  writeStatus(scope,id,'succeeded','已核对贴图并完成衣物入库');
  q('UPDATE garment_intake SET suggestions=NULL,fabric=NULL WHERE scope=? AND id=?').run(scope,id);
 }
 function releaseSources(scope,pins,jobId){
  const other=activeCleanupJobs(scope).filter(j=>j.id!==jobId);
  const remove=q('DELETE FROM media WHERE scope=? AND id=? AND sha=?');
  for(const pin of pins){
   if(!garmentSlots.includes(pin.slot)||cleanupJobsFor(other,pin.id).length||references(scope,assetURL(pin.id)).length)continue;
   remove.run(scope,pin.id,pin.sha);
  }
 }
 async function bookIntake(job,request,photos,active,signal,previous){
  const {scope,id,target,creator}=job,options={active,revision:request.revision,signal};
  // A retry after an edit failure is bound to the saved draft revision and
  // original pins. Do not send the other photos or run ISBN lookup again.
  const retry=request.coverStatus==='failed'&&!!previous;
  const fields=retry?previous:await ai.recognizeBook(scope,photos,options);
  if(!active())return;
  const draft=record(scope,'drafts',target),isbn=isbnKey(fields.isbn),existing=isbnKey(draft.isbn);
  if(existing&&isbn&&existing!==isbn)throw Error('ISBN mismatch');
  let matched=false;
  if(!retry&&request.lookup&&catalogLookup&&isbn){
   writeStatus(scope,id,'running','正在按 ISBN 核对 Open Library 书目');
   try{
    const result=await catalogLookup(isbn);
    if(isbnKey(result?.isbn)===isbn){
     matched=true;
     for(const key of ['name','author','publisher','edition'])if(!fields[key]&&typeof result[key]==='string')fields[key]=result[key].trim().slice(0,key==='edition'?80:160);
    }
   }catch{/* The photo remains usable without an external match. */}
  }
  if(!active())return;
  for(const [key,value] of Object.entries(fields)){
   if(key==='isbn'&&(draft.chosenFrom||draft.editionId||draft.wishlistId))continue;
   if(draft[key]==null||draft[key]===''||key==='name'&&draft.name==='新图书'&&!draft.editorNameEntered)draft[key]=value;
  }
  let cover,problem;
  if(photos.photo&&ai.enabled(scope).image){
   writeStatus(scope,id,'running','已识别书目，正在还原重绘正封面');
   try{cover=await ai.generateCover(scope,photos.photo,fields,options);}
   catch(error){problem=error.coverMessage||'封面重绘失败';}
  }
  if(!active())return;
  db.exec('BEGIN IMMEDIATE');
  try{
   if(!active()){db.exec('ROLLBACK');return;}
   if(cover){
    const sha=digest(cover),saved=q('SELECT id FROM media WHERE scope=? AND sha=?').get(scope,sha);
    const total=q('SELECT coalesce(sum(length(original)+length(preview)),0) AS n FROM media WHERE scope=?').get(scope).n;
    if(saved||total+cover.length*2<=300*1024*1024){
     const asset=saved?.id||randomUUID();
     if(!saved)q('INSERT INTO media VALUES (?,?,?,?,?,?,?,?)').run(scope,asset,creator,'image/jpeg',cover,cover,sha,stamp());
     if(assetURL(asset)!==draft.photo)draft.bookOriginal ||= draft.photo;
     draft.photo=assetURL(asset);
     if(draft.editionSelection)delete draft.editionSelection.cover;
    }else problem='照片空间不足，无法保存重绘封面';
   }
   if(!retry||!problem){
    draft._rev=request.bookRev+1;
    put.run(scope+'drafts',target,JSON.stringify(draft),stamp());
   }
   const status=problem?'failed':cover?'redrawn':'skipped';
   q('UPDATE garment_intake SET bookRev=?,coverStatus=?,suggestions=? WHERE scope=? AND id=?')
    .run(problem?draft._rev:request.bookRev,status,problem?JSON.stringify(fields):null,scope,id);
   if(problem)writeStatus(scope,id,'failed',`${problem}。已保留书目和实拍，可直接核对或重试封面重绘。`);
   else writeStatus(scope,id,'succeeded',(matched?'ISBN 已匹配 Open Library，':'图书已识别，')+
    (cover?'已还原重绘封面，请核对文字和插画，可改用实拍。':(photos.photo?'未开启生图':'未提供正封面')+'，仅识别书目。'));
   checkJobs(scope,'drafts',target);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 // Keep the queue in SQLite. Only one CPU worker can hold original images at a time.
 let closed=false,working=null;
 async function drain(){
  if(closed||working)return;
  const job=q(`SELECT j.* FROM media_jobs j LEFT JOIN garment_intake i USING(scope,id)
   WHERE (j.type='garment-ai' OR i.id IS NOT NULL) AND j.status='queued' ORDER BY j.rowid LIMIT 1`).get();
  if(!job)return;
  const {scope,id,target}=job,controller=new AbortController();
  working={scope,id,controller};
  const active=()=>!closed&&!controller.signal.aborted&&findJob(scope,id)?.status==='running'&&!validate(scope,job);
  const recognition=intake(job);
  try{
   const invalid=validate(scope,job);
   if(invalid){writeStatus(scope,id,'cancelled',invalid);return;}
   let suggestions=recognition?.suggestions?JSON.parse(recognition.suggestions):null;
   let fabric=recognition?.fabric?JSON.parse(recognition.fabric):null;
   if(recognition?.recognize&&(!suggestions||recognition.bookRev)){
    writeStatus(scope,id,'running',recognition.bookRev?(suggestions?'正在核对实拍封面':'正在识别图书照片'):recognition.build?'正在识别衣物信息并匹配 3D 版型':'正在识别衣物照片，请稍候');
    const photos={};
    for(const pin of JSON.parse(job.pins)){
     if(recognition.bookRev?!bookSlots.some(([k])=>k===pin.slot):!garmentSlots.includes(pin.slot))throw Error();
     const r=q('SELECT original,preview FROM media WHERE scope=? AND id=?').get(scope,pin.id);
     if(!r||digest(r.original)!==pin.sha)throw Error();
     photos[pin.slot]=Buffer.from(r.preview);
    }
    if(!active())return;
    if(recognition.bookRev){await bookIntake(job,recognition,photos,active,controller.signal,suggestions);return;}
    const recognized=await ai.recognize(scope,photos,{active,revision:recognition.revision,build:!!recognition.build});
    if(!recognized||Array.isArray(recognized)||typeof recognized!=='object')throw Error();
    const {fabricMatch,fabricPalette,...fields}=recognized;
    if(!Object.keys(fields).length)throw Error();
    suggestions=fields;
    fabric=recognition.build&&photos.back&&fabricMatch?{fabricMatch,fabricPalette}:null;
    if(!active())return;
    q('UPDATE garment_intake SET suggestions=?,fabric=? WHERE scope=? AND id=?').run(JSON.stringify(suggestions),fabric&&JSON.stringify(fabric),scope,id);
   }
   if(recognition&&!recognition.build){
    writeStatus(scope,id,'needs_review','已识别衣物信息，请核对建议字段');
    return;
   }
   const pins=JSON.parse(job.pins),enabled=ai.enabled(scope),revision=ai.revision(scope);
   const inferBack=!!recognition?.build&&!pins.some(pin=>pin.slot==='back');
   const garment=record(scope,job.kind,target);
   if(recognition?.build){
    garment.category=garment.category||suggestions?.category||'上装';
    if(suggestions?.name&&(!garment.name||garment.name==='新衣物'))garment.name=suggestions.name;
   }
   const selectedTemplate=recognition?.build&&getTemplate(suggestions?.template)?.category===garment.category?suggestions?.template:undefined;
   const recognized=!!recognition?.recognize&&!!suggestions;
   const progress=step=>{if(active())writeStatus(scope,id,'running',step);};
   writeStatus(scope,id,'running',inferBack?'正在根据正面生成预览，背面为推测效果':'正在读取并核对正背照片');
   const version=await generate({job,pins,garment,inferBack,selectedTemplate,active,signal:controller.signal,fabricMatch:fabric?.fabricMatch??'unknown',
    read(slot){
     if(!active())throw Error();
     if(inferBack&&slot==='back')slot='photo';
     const pin=pins.find(x=>x.slot===slot),source=q('SELECT original,mime,preview FROM media WHERE scope=? AND id=?').get(scope,pin.id),bytes=source?.original;
     if(!bytes||digest(bytes)!==pin.sha)throw Error();
     return source.mime==='image/heic'?source.preview:bytes;
    },
    progress, imageOnly:enabled.image&&!enabled.vision,
    enhance:enabled.vision&&(!recognized||enabled.image)?
     (result,templates)=>ai.enhance(scope,result,templates,{active,revision,inferBack,skipVision:recognized,progress,signal:controller.signal,
      fabricMatch:fabric?.fabricMatch,fabricPalette:fabric?.fabricPalette}):null
   });
   if(recognition?.build&&active()){
    if(!version||!previewFor(scope,id)?.details)throw Error();
    const prefix=version.enhanced?.includes('image')?'已完成衣物重绘':'已生成本地贴图';
    writeStatus(scope,id,'needs_review',prefix+(inferBack?'，背面为推测效果，请核对后入库。':'，请核对后入库。'));
   }
  }catch(error){
   if(active()){
    const needsRecognition=recognition?.recognize&&!intake(job)?.suggestions;
    writeStatus(scope,id,'failed',recognition?.bookRev?'未能识别图书或 ISBN 不一致，请核对原图后重试。':
     needsRecognition?'衣物识别未完成，未调用生图服务。可手动填写或重试。':
     error.publicMessage||(recognition?.build?'贴图生成未完成，可手动填写或重试。':'未能处理衣物照片，请检查正背原图并重试。'));
   }
  }finally{
   if(!closed&&['running','cancel_requested'].includes(findJob(scope,id)?.status))writeStatus(scope,id,'cancelled','已停止处理，照片、设置或权限可能已变化。');
   working=null;
   if(!closed)setImmediate(drain);
  }
 }
 function schedule(j){
  const {scope,id}=j,key=scope+id;
  if(j.type==='garment-ai'||intake(j)){
   if(findJob(scope,id)?.status==='cancel_requested'){
    if(working?.scope===scope&&working.id===id)working.controller.abort();
    writeStatus(scope,id,'cancelled','已取消，不再发布结果');
   }
   setImmediate(drain);return;
  }
  if(timers.has(key))return;
  function later(f){timers.set(key,timer(()=>{timers.delete(key);f();},delay,j));}
  later(()=>{
   const row=findJob(scope,id);
   if(row?.status==='cancel_requested'){writeStatus(scope,id,'cancelled','处理已停止，没有发布结果');return;}
   if(!row||!['queued','running'].includes(row.status))return;
   let invalid=validate(scope,row);
   if(invalid){writeStatus(scope,id,'cancelled',invalid);return;}
   writeStatus(scope,id,'running','正在核对原图和照片槽位');
   later(()=>{
    const live=findJob(scope,id);
    if(live?.status==='cancel_requested'){writeStatus(scope,id,'cancelled','处理已停止，没有发布结果');return;}
    if(live?.status!=='running')return;
    invalid=validate(scope,live);
    if(invalid){writeStatus(scope,id,'cancelled',invalid);return;}
    try{
     for(const {id,sha} of JSON.parse(live.pins)){
      const r=q('SELECT original FROM media WHERE scope=? AND id=?').get(scope,id);
      if(!r||digest(r.original)!==sha)throw Error('校验未通过');
     }
     const garment=live.kind==='garments'||record(scope,live.kind,live.target)?.kind==='garments';
    writeStatus(scope,id,'needs_review',live.type==='template-input'?'正背素材已核对，等待模板验收；没有生成新模型':garment?checked:'照片已核对，本次未使用 AI，请手动确认书目');
    }catch{writeStatus(scope,id,'failed','读取或校验原图失败，可重试');}
   });
  });
 }
 for(const row of q("SELECT * FROM media_jobs WHERE status IN ('queued','running','cancel_requested')").all()){
  if((row.type==='garment-ai'||intake(row))&&row.status==='running')writeStatus(row.scope,row.id,'failed','服务已重启，请确认后重试。');
  else schedule(row);
 }
 function checkPhotos(scope,x){
  if(x.bookOriginal!=null){
   const original=assetRx.exec(x.bookOriginal)?.[1];
   if(!original||!meta(scope,original))throw error(409,'图书原图已失效，请重新选择');
  }
  for(const slot of Object.keys(slots)){
   const value=x[slot];
   if(typeof value!=='string'||!value.startsWith('/api/media/'))continue;
   const id=assetRx.exec(value)?.[1];
   if(!id||!meta(scope,id))throw error(409,'此照片已清理或不属于当前小屋，请重新选择');
  }
 }
 function checkJobs(scope,kind,id){
  // Intake saves the garment under its draft ID before removing the draft.
  const transferred=kind==='drafts'&&!record(scope,kind,id)&&record(scope,'garments',id);
  for(const row of q("SELECT * FROM media_jobs WHERE scope=? AND kind=? AND target=? AND status IN ('queued','running','needs_review')").all(scope,kind,id)){
   const completed=transferred&&row.status==='needs_review'&&intake(row);
    if(completed?.recognize&&!completed.bookRev&&!completed.build&&JSON.parse(row.pins).every(pin=>transferred[pin.slot]===assetURL(pin.id))){
    writeStatus(scope,row.id,'succeeded','衣物已入库，识别任务已完成');
    continue;
   }
   const issue=validate(scope,row);if(issue)writeStatus(scope,row.id,'cancelled',issue);
  }
  if(kind==='drafts'&&!record(scope,kind,id))q(`UPDATE garment_intake SET suggestions=NULL,fabric=NULL WHERE scope=? AND id IN
   (SELECT id FROM media_jobs WHERE scope=? AND kind='drafts' AND target=?)`).run(scope,scope,id);
 }
 function detachPhoto(scope,ref){
  const next={...ref.next,_rev:ref.revision+1};
  // The detached photo does not change care, fit, or inventory membership.
  if(ref.kind==='garments')updateReminderConditions(record(scope,ref.kind,ref.id),next);
  put.run(scope+ref.kind,ref.id,JSON.stringify(next),stamp());
 }
 async function handle(p,req,res,body,json){
  if(p!=='/api/media'&&!p.startsWith('/api/media/')&&p!=='/api/jobs'&&!p.startsWith('/api/jobs/'))return false;
  const a=account(req),s=a.scope,read=['GET','HEAD'].includes(req.method);
  if(req.headers['sec-fetch-site']==='cross-site')throw error(403,'请从小屋打开素材');
  const reply=x=>{json(res,200,x);return true;};
  const bytesRoute=mediaRx.exec(p);
  if(bytesRoute&&read){
   const [,id,variant]=bytesRoute,key=variant==='source'?'original':'preview';
   if(a.role==='viewer'&&(variant==='source'||!references(s,assetURL(id)).some(x=>['garments','books','outfits','wear','reading'].includes(x.kind))))throw error(404,'素材不存在');
   const r=q('SELECT mime,creator,'+key+' AS bytes FROM media WHERE scope=? AND id=?').get(s,id);
   if(!r||variant==='source'&&a.role!=='admin'&&r.creator!==a.actor)throw error(404,'素材不存在');
   const previewMime=Buffer.from(r.bytes.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':'image/jpeg';
   res.writeHead(200,{'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin','Content-Type':variant==='source'?r.mime:previewMime,'Content-Length':r.bytes.length,
    ...(variant==='source'?{'Content-Disposition':'attachment; filename="photo-'+id+'.'+photoExtensions[r.mime]+'"'}:{})});
   res.end(req.method==='HEAD'?undefined:r.bytes);return true;
  }
  if(p==='/api/media'&&read){
   if(a.role!=='admin')throw error(403,'只有管理员可以管理原图');
   checkCleanupScope(req,a);
   const activeJobs=activeCleanupJobs(s);
   return reply(q('SELECT id,creator,mime,length(original) AS bytes,length(preview) AS previewBytes,sha,created FROM media WHERE scope=? ORDER BY created DESC').all(s).map(x=>{
    const refs=references(s,assetURL(x.id)),jobs=cleanupJobsFor(activeJobs,x.id);
    return {...x,preview:assetURL(x.id),version:refVersion(refs,jobs),owners:refs.map(({kind,id,name,fields})=>({kind,id,name,fields})),
     cleanupTasks:jobs.map(({id,type,kind,target})=>({id,type,name:refs.find(r=>r.kind===kind&&r.id===target)?.name||''}))};
   }));
  }
  if(p==='/api/media'&&req.method==='POST'){
   requireWrite(a);
   const expected=req.headers['x-he-record-scope'];
   const matchesScope=v=>expected==null||!family.local&&expected===JSON.stringify([v.actor,v.scope.slice(0,-1),v.role]);
   if(!matchesScope(a))throw error(403,'登录账号、小屋或角色已变化，请回到原小屋再上传。');
   if(req.headers['content-type']!=='application/octet-stream')throw error(415,'请上传原图与预览');
   const b=await packageBytes(req),fresh=account(req);
   requireWrite(fresh);if(fresh.scope!==s||fresh.actor!==a.actor||!matchesScope(fresh))throw error(403,'家庭访问权限已改变');
   const total=q('SELECT coalesce(sum(length(original)+length(preview)),0) AS n FROM media WHERE scope=?').get(s).n;
   const sha=digest(b.source);
   const saved=q('SELECT id FROM media WHERE scope=? AND creator=? AND sha=?').get(s,a.actor,sha);
   if(!saved&&total+b.source.length+b.preview.length>300*1024*1024)throw error(413,'此小屋原图已满，请先清理不再使用的素材');
   const id=saved?.id||randomUUID();
   if(!saved)q('INSERT INTO media VALUES (?,?,?,?,?,?,?,?)').run(s,id,a.actor,b.mime,b.source,b.preview,sha,stamp());
   return reply({id,preview:assetURL(id),sha});
  }
  if(p==='/api/media/batch-remove'&&req.method==='POST'){
   if(a.role!=='admin')throw error(403,'只有管理员可以清理素材');
   checkCleanupScope(req,a);
   const {photos}=await body(req)||{},fresh=account(req);
   if(fresh.scope!==s||fresh.actor!==a.actor||fresh.role!=='admin')throw error(403,'家庭访问权限已改变');
   if(!Array.isArray(photos)||!photos.length||photos.length>12||photos.some(x=>!x||!idRx.test(x.id)||typeof x.version!=='string')||new Set(photos.map(x=>x.id)).size!==photos.length)
    throw error(400,'请选择不重复的照片，每次最多 12 张');
   const ids=new Set(photos.map(x=>x.id));
   db.exec('BEGIN IMMEDIATE');
   try{
    const activeJobs=activeCleanupJobs(s);
    for(const {id,version} of photos){
     if(!meta(s,id))throw error(404,'列表中有照片已清理，请刷新后重选');
     if(version!==refVersion(references(s,assetURL(id)),cleanupJobsFor(activeJobs,id)))throw error(409,'照片引用或相关任务已变化，本批未清理。请重新查看影响范围');
    }
    for(const {id} of photos){
     for(const r of references(s,assetURL(id),true))detachPhoto(s,r);
     q('DELETE FROM media WHERE scope=? AND id=?').run(s,id);
    }
    for(const row of activeJobs)
     if(row.pins.some(x=>ids.has(x.id)))writeStatus(s,row.id,'cancelled','源照片已清理，没有发布结果');
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   return reply({removed:photos.length});
  }
  const remove=/^\/api\/media\/([^/]+)\/remove$/.exec(p);
  if(remove&&idRx.test(remove[1])&&req.method==='POST'){
   if(a.role!=='admin')throw error(403,'只有管理员可以清理素材');
   checkCleanupScope(req,a);
   const {version}=await body(req)||{},fresh=account(req),id=remove[1],url=assetURL(id);
   if(fresh.scope!==s||fresh.actor!==a.actor||fresh.role!=='admin')throw error(403,'家庭访问权限已改变');
   if(!meta(s,id))throw error(404,'此照片已清理');
   const refs=references(s,url,true),jobs=cleanupJobsFor(activeCleanupJobs(s),id);
   if(version!==refVersion(refs,jobs))throw error(409,'照片引用或相关任务已变化，请重新查看影响范围后确认');
   db.exec('BEGIN IMMEDIATE');
   try{
    for(const r of refs)detachPhoto(s,r);
    q('DELETE FROM media WHERE scope=? AND id=?').run(s,id);
    for(const row of jobs)writeStatus(s,row.id,'cancelled','源照片已清理，没有发布结果');
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   return reply({ok:true});
  }
  if(!p.startsWith('/api/jobs'))throw error(404,'素材接口不存在');
  const visible=j=>j&&(a.role!=='viewer'||j.kind==='garments')&&(j.kind!=='drafts'||a.role==='admin'||a.actor===j.creator);
  if(p==='/api/jobs'&&read)return reply(q('SELECT * FROM media_jobs WHERE scope=? ORDER BY updated DESC').all(s).filter(visible).map(j=>publicJob(j,a)));
  const [,jobId,action]=/^\/api\/jobs\/([^/]+)(?:\/([^/]+))?$/.exec(p)||[];
  if(jobId&&read){
   const j=findJob(s,jobId);
   if(!visible(j))throw error(404,'没有找到此任务');
   return reply(publicJob(j,a,true));
  }
  if(req.method!=='POST')throw error(404,'任务接口不存在');
  requireWrite(a);
  if(p==='/api/jobs'){
   const d=await body(req)||{},fresh=account(req);
   requireWrite(fresh);if(fresh.scope!==s||fresh.actor!==a.actor)throw error(403,'家庭访问权限已改变');
   const {type,kind,target}=d;
   if(!['photo-check','template-input','garment-ai'].includes(type)||!['drafts','garments'].includes(kind)||!entity.test(target||''))throw error(400,'无效的任务来源');
   if(type!=='photo-check'&&kind!=='garments')throw error(400,'请先保存衣物');
   const value=record(s,kind,target);
   if(!value||value.archived||value.deleted)throw error(404,'关联记录不存在');
    const aiJob=type==='garment-ai',bookAI=d.bookAI===true,recognize=bookAI||d.recognize===true,build=d.build===true;
    if(bookAI){
     if(type!=='photo-check'||kind!=='drafts'||value.kind!=='books'||build)throw error(400,'仅图书草稿可识别图书');
     if(!ai.enabled(s).vision||ai.revision(s)!==d.revision||d.draftRev!==(value._rev??1))throw error(409,'图书草稿或识图设置已变化，请刷新重试');
    }else if(recognize||build){
     if(type!=='photo-check'||kind!=='drafts'||value.kind!=='garments')throw error(400,'仅衣物草稿可请求识图或建模');
     if(d.draftRev!==undefined&&d.draftRev!==(value._rev??1))throw error(409,'草稿已变化，请重新核对照片。');
     if((recognize&&!ai.intake(s))||typeof d.revision!=='string'||d.revision!==ai.revision(s))throw error(409,'请核对最新的衣物增强设置后重试。');
    }
    if(aiJob&&d.revision!==undefined&&d.revision!==ai.revision(s))throw error(409,'请核对最新的外部增强设置后重新生成。');
    // When reprocessing an edited draft both models must use the real photo.
    const sources=bookAI&&value.bookOriginal&&value.photo?{...value,photo:value.bookOriginal}:value;
    const pins=sourcePins(s,sources).filter(p=>!aiJob||['photo','back'].includes(p.slot));
    if(bookAI&&value.bookOriginal&&!pins.some(p=>p.slot==='photo'))throw error(409,'实拍封面已失效，请重新选择');
    if((recognize||build)&&pins.some(pin=>bookAI?!bookSlots.some(([k])=>k===pin.slot):!garmentSlots.includes(pin.slot)))throw error(409,'请核对照片槽位');
    if(build&&!pins.some(pin=>pin.slot==='photo'))throw error(409,'请先添加衣物正面照片');
   if(!pins.length||type!=='photo-check'&&!['photo','back'].every(slot=>pins.some(p=>p.slot===slot)))throw error(409,'请补拍所需原图；旧预览不能用于校验');
    const fingerprint=bookAI?digest(JSON.stringify(['book-intake',target,pins,d.revision,d.draftRev,d.lookup===true])):
     build?digest(JSON.stringify(['garment-preview',target,pins,d.revision,baseRevision,recognize,value.category])):
     recognize?digest(JSON.stringify(['garment-intake',target,pins,d.revision])):
     aiJob?aiFingerprint(s,target,pins,value):digest(JSON.stringify([type,kind,target,type==='template-input'?baseRevision:null,pins]));
    const prior=q("SELECT * FROM media_jobs WHERE scope=? AND fingerprint=? AND status NOT IN ('cancelled','failed') ORDER BY rowid DESC LIMIT 1").get(s,fingerprint);
    if(prior&&!visible(prior))throw error(403,'请从自己的草稿新建任务');
    if(prior){
     if(!(aiJob||recognize||build)||d.regenerate!==true||!['needs_review','succeeded'].includes(prior.status))return reply(publicJob(prior,a,true));
     if(aiJob&&prior.status==='needs_review')writeStatus(s,prior.id,'succeeded','已保留该版本，可在版本记录查看');
    }
    const id=randomUUID();
    db.exec('BEGIN IMMEDIATE');
    try{
     if(recognize||build){
      // Retire previous attempts so /retry and delayed responses cannot revive older suggestions.
      for(const old of q(`SELECT j.* FROM media_jobs j LEFT JOIN garment_intake i USING(scope,id)
       WHERE j.scope=? AND j.kind='drafts' AND j.type='photo-check' AND j.target=? AND j.status!='cancelled'
       AND ((i.id IS NOT NULL AND (i.bookRev IS NULL OR j.status!='succeeded')) OR (j.pins=? AND j.status IN ('queued','running','needs_review')) )`).all(s,target,JSON.stringify(pins))){
       if(!visible(old))throw error(403,'请从自己的草稿新建任务');
       writeStatus(s,old.id,'cancelled','已由新的录入任务替代');
      }
      q('INSERT INTO garment_intake(scope,id,revision,recognize,build,bookRev,lookup) VALUES (?,?,?,?,?,?,?)').run(s,id,d.revision,Number(recognize),Number(build),bookAI?d.draftRev:null,Number(bookAI&&d.lookup===true));
     }
     q('INSERT INTO media_jobs VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(s,id,a.actor,type,kind,target,fingerprint,build||type!=='photo-check'?baseRevision:null,JSON.stringify(pins),'queued','已加入本地处理队列',stamp());
     event(s,id,'queued','已加入本地处理队列',stamp());
     db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
   const j=findJob(s,id);schedule(j);return reply(publicJob(j,a,true));
  }
  const j=findJob(s,jobId);
  if(!visible(j))throw error(404,'没有找到此任务');
  if(a.role!=='admin'&&j.creator!==a.actor)throw error(403,'只有任务创建者或管理员可更改状态');
  if(action==='cancel'&&['queued','running'].includes(j.status)){writeStatus(s,j.id,'cancel_requested','正在停止处理');schedule(j);}
  else if(action==='cancel'&&j.status==='needs_review'&&intake(j)?.build)writeStatus(s,j.id,'cancelled','已取消入库预览');
  else if(action==='retry'&&j.status==='failed'&&!validate(s,j)){writeStatus(s,j.id,'queued','已重新加入队列');schedule(j);}
  else if(action==='confirm'&&j.type!=='garment-ai'&&!intake(j)?.build&&j.status==='needs_review'&&!validate(s,j))writeStatus(s,j.id,'succeeded','素材已确认，没有发布模型');
  else throw error(409,'当前状态不能执行此操作');
  return reply(publicJob(findJob(s,j.id),a,true));
 }
 function matchesSources(s,g,pins){
  return ['photo','back'].every(slot=>pins.some(x=>x.slot===slot&&g[slot]===assetURL(x.id)&&meta(s,x.id)?.sha===x.sha));
 }
 function readyTemplate(s,id){
  const g=record(s,'garments',id);
  if(!g)return null;
  for(const row of q("SELECT base,pins FROM media_jobs WHERE scope=? AND target=? AND kind='garments' AND type IN ('template-input','garment-ai') AND status IN ('needs_review','succeeded') ORDER BY updated DESC").all(s,id)){
   if(!supportsGarmentBase(row.base))continue;
   const pins=JSON.parse(row.pins).filter(x=>x.slot==='photo'||x.slot==='back');
   if(matchesSources(s,g,pins))return pins;
  }
  return null;
 }
 function finishAI(scope,id,status,step){
  const job=findJob(scope,id);
  if(job?.type==='garment-ai'&&['running','needs_review'].includes(job.status))writeStatus(scope,id,status,step);
 }
 return {handle,checkPhotos,checkJobs,matchesSources,readyTemplate,finishAI,reviewJob,finishIntake,releaseSources,close(){closed=true;working?.controller.abort();for(const timer of timers.values())clearTimeout(timer);timers.clear();}};
}
