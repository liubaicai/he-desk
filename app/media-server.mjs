import {isHEICContainer,photoExtensions} from './photo-container.mjs';
import {createHash,randomUUID} from 'node:crypto';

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
async function packageBytes(req){
 const blocks=[];let n=0;
 for await(const x of req){n+=x.length;if(n>originLimit+previewLimit+4)throw error(413,'原图须小于 20 MB，预览须小于 2 MB');blocks.push(x);}
 const data=Buffer.concat(blocks);
 if(n<16)throw error(400,'图片数据不完整');
 const len=data.readUInt32BE(0);
 if(len<4||len>previewLimit||n<=4+len||n-4-len>originLimit)throw error(400,'无效的原图或预览大小');
 const preview=data.subarray(4,4+len),source=data.subarray(4+len),mime=mimeOf(source);
 if(!mime||mimeOf(preview)!=='image/jpeg')throw error(415,'支持 JPEG、PNG、WebP 或 HEIC 原图，以及 JPEG 预览');
 return {preview,source,mime};
}
const mediaFields=Object.keys(slots);
// Only documented photo fields are references. Literal text, including a
// pasted preview URL in a note, is content and must survive photo cleanup.
function photoReferences(kind,row,url,clear){
 let count=0;
 const matching=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)?keys.filter(key=>value[key]===url):[];
 const detach=(value,keys)=>{
  const matches=matching(value,keys);count+=matches.length;
  return clear&&matches.length?{...value,...Object.fromEntries(matches.map(key=>[key,null]))}:value;
 };
 const fields=matching(row,mediaFields);
 let next=detach(row,mediaFields);
 if(['outfits','wear'].includes(kind)&&Array.isArray(row?.items)){
  const before=count,items=row.items.map(item=>detach(item,mediaFields));
  if(clear&&count!==before)next={...next,items};
 }
 if(kind==='drafts'&&row?.kind==='books'){
  const before=count,editionSelection=detach(row.editionSelection,['cover']);
  if(clear&&count!==before)next={...next,editionSelection};
 }
 return {count,fields,next};
}
export function mediaAPI(db,{family,all,put,get,delay=180,timer=setTimeout}){
 db.exec(`PRAGMA secure_delete=ON;
  CREATE TABLE IF NOT EXISTS media (scope TEXT NOT NULL,id TEXT NOT NULL,creator TEXT NOT NULL,mime TEXT NOT NULL,
    original BLOB NOT NULL,preview BLOB NOT NULL,sha TEXT NOT NULL,created TEXT NOT NULL,PRIMARY KEY(scope,id));
  CREATE TABLE IF NOT EXISTS media_jobs (scope TEXT NOT NULL,id TEXT NOT NULL,creator TEXT NOT NULL,type TEXT NOT NULL,
    kind TEXT NOT NULL,target TEXT NOT NULL,fingerprint TEXT NOT NULL,base TEXT,pins TEXT NOT NULL,status TEXT NOT NULL,
    step TEXT NOT NULL,updated TEXT NOT NULL,PRIMARY KEY(scope,id));
  CREATE TABLE IF NOT EXISTS media_events (scope TEXT NOT NULL,job TEXT NOT NULL,status TEXT NOT NULL,step TEXT NOT NULL,at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS media_job_fingerprint ON media_jobs(scope,fingerprint);
 `);
 const qs=new Map(),q=s=>{if(!qs.has(s))qs.set(s,db.prepare(s));return qs.get(s);};
 const stamp=()=>new Date().toISOString(),timers=new Map();
 const record=(scope,kind,id)=>JSON.parse(get.get(scope+kind,id)?.data||'null');
 const findJob=(scope,id)=>q('SELECT * FROM media_jobs WHERE scope=? AND id=?').get(scope,id);
 const event=(scope,id,status,step,at)=>q('INSERT INTO media_events VALUES (?,?,?,?,?)').run(scope,id,status,step,at);
 function writeStatus(scope,id,status,step){
  const at=stamp();q('UPDATE media_jobs SET status=?,step=?,updated=? WHERE scope=? AND id=?').run(status,step,at,scope,id);
  event(scope,id,status,step,at);
 }
 const meta=(scope,id)=>q('SELECT id,creator,mime,length(original) AS bytes,length(preview) AS previewBytes,sha,created FROM media WHERE scope=? AND id=?').get(scope,id);
 const assetURL=id=>'/api/media/'+id+'/preview';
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
 const publicJob=(j,account,detail=false)=>{
  const values=JSON.parse(j.pins), target=detail&&record(j.scope,j.kind,j.target);
  const draftKind=j.kind==='drafts'&&['garments','books'].includes(target?.kind)?target.kind:null;
  const targetAvailable=!!target&&!target.archived&&!target.deleted&&(j.kind==='garments'||!!draftKind);
  return {
  id:j.id,type:j.type,kind:j.kind,target:j.target,status:j.status,step:j.step,updated:j.updated,
  base:j.base,canManage:account.role==='admin'||account.role==='editor'&&account.actor===j.creator,
  ...(detail?{targetAvailable,...(targetAvailable&&draftKind?{draftKind}:{}),inputsCurrent:j.status!=='cancelled'&&targetAvailable&&!validate(j.scope,j),
    events:q('SELECT status,step,at FROM media_events WHERE scope=? AND job=? ORDER BY rowid DESC LIMIT 12').all(j.scope,j.id).reverse()}:{}),
  pins:!detail||j.status==='cancelled'?[]:values.filter(x=>meta(j.scope,x.id)).map(({slot,id,sha})=>({slot,label:slots[slot],sha,preview:assetURL(id)}))
 };};
 function validate(scope,job){
  if(job.base&&!supportsGarmentBase(job.base))return '固定宝宝版本已停用，需要重新核对';
  if(!family.local&&!q("SELECT 1 FROM memberships WHERE user=? AND home=? AND role IN ('admin','editor')").get(job.creator,scope.slice(0,-1)))return '创建者已无处理权限';
  const value=record(scope,job.kind,job.target);
  if(!value||value.archived||value.deleted)return '关联记录不存在或已归档';
  for(const {slot,id,sha} of JSON.parse(job.pins)){
   if(value[slot]!==assetURL(id)||meta(scope,id)?.sha!==sha)return '源照片已替换或清理';
  }
  return '';
 }
 function schedule(j){
  const {scope,id}=j,key=scope+id;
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
     writeStatus(scope,id,'needs_review',live.type==='template-input'?'正背素材已核对，等待模板验收；没有生成新模型':'照片已核对，请手动确认字段；自动识别未接入');
    }catch{writeStatus(scope,id,'failed','读取或校验原图失败，可重试');}
   });
  });
 }
 for(const row of q("SELECT * FROM media_jobs WHERE status IN ('queued','running','cancel_requested')").all())schedule(row);
 function checkPhotos(scope,x){
  for(const slot of Object.keys(slots)){
   const value=x[slot];
   if(typeof value!=='string'||!value.startsWith('/api/media/'))continue;
   const id=assetRx.exec(value)?.[1];
   if(!id||!meta(scope,id))throw error(409,'此照片已清理或不属于当前小屋，请重新选择');
  }
 }
 function checkJobs(scope,kind,id){
  for(const row of q("SELECT * FROM media_jobs WHERE scope=? AND kind=? AND target=? AND status IN ('queued','running','needs_review')").all(scope,kind,id)){
   const issue=validate(scope,row);if(issue)writeStatus(scope,row.id,'cancelled',issue);
  }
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
   res.writeHead(200,{'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin','Content-Type':variant==='source'?r.mime:'image/jpeg','Content-Length':r.bytes.length,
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
   if(!['photo-check','template-input'].includes(type)||!['drafts','garments'].includes(kind)||!entity.test(target||''))throw error(400,'无效的任务来源');
   if(type==='template-input'&&kind!=='garments')throw error(400,'请先保存衣物');
   const value=record(s,kind,target);
   if(!value||value.archived||value.deleted)throw error(404,'关联记录不存在');
   const pins=Object.keys(slots).flatMap(slot=>{
    const id=assetRx.exec(value[slot]||'')?.[1],r=id&&meta(s,id);return r?[{slot,id,sha:r.sha}]:[];
   });
   if(!pins.length||type==='template-input'&&!['photo','back'].every(slot=>pins.some(p=>p.slot===slot)))throw error(409,'请补拍所需原图；旧预览不能用于校验');
   const fingerprint=digest(JSON.stringify([type,kind,target,type==='template-input'?baseRevision:null,pins]));
   const prior=q("SELECT * FROM media_jobs WHERE scope=? AND fingerprint=? AND status NOT IN ('cancelled','failed') ORDER BY updated DESC LIMIT 1").get(s,fingerprint);
   if(prior){if(a.role!=='admin'&&prior.creator!==a.actor&&kind==='drafts')throw error(403,'请从自己的草稿新建任务');return reply(publicJob(prior,a,true));}
   const id=randomUUID();
   q('INSERT INTO media_jobs VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(s,id,a.actor,type,kind,target,fingerprint,type==='template-input'?baseRevision:null,JSON.stringify(pins),'queued','已加入本地处理队列',stamp());
   event(s,id,'queued','已加入本地处理队列',stamp());
   const j=findJob(s,id);schedule(j);return reply(publicJob(j,a,true));
  }
  const j=findJob(s,jobId);
  if(!visible(j))throw error(404,'没有找到此任务');
  if(a.role!=='admin'&&j.creator!==a.actor)throw error(403,'只有任务创建者或管理员可更改状态');
  if(action==='cancel'&&['queued','running'].includes(j.status)){writeStatus(s,j.id,'cancel_requested','正在停止处理');schedule(j);}
  else if(action==='retry'&&j.status==='failed'&&!validate(s,j)){writeStatus(s,j.id,'queued','已重新加入队列');schedule(j);}
  else if(action==='confirm'&&j.status==='needs_review'&&!validate(s,j))writeStatus(s,j.id,'succeeded','素材已确认，没有发布模型');
  else throw error(409,'当前状态不能执行此操作');
  return reply(publicJob(findJob(s,j.id),a,true));
 }
 function matchesSources(s,g,pins){
  return ['photo','back'].every(slot=>pins.some(x=>x.slot===slot&&g[slot]===assetURL(x.id)&&meta(s,x.id)?.sha===x.sha));
 }
 function readyTemplate(s,id){
  const g=record(s,'garments',id);
  if(!g)return null;
  for(const row of q("SELECT base,pins FROM media_jobs WHERE scope=? AND target=? AND kind='garments' AND type='template-input' AND status IN ('needs_review','succeeded') ORDER BY updated DESC").all(s,id)){
   if(!supportsGarmentBase(row.base))continue;
   const pins=JSON.parse(row.pins).filter(x=>x.slot==='photo'||x.slot==='back');
   if(matchesSources(s,g,pins))return pins;
  }
  return null;
 }
 return {handle,checkPhotos,checkJobs,matchesSources,readyTemplate,close(){for(const timer of timers.values())clearTimeout(timer);timers.clear();}};
}
