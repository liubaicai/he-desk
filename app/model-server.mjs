import {createHash,randomUUID} from 'node:crypto';
import {processGarment,calibratedBack} from './garment-process.mjs';
import {baseRevision,baseHash,getTemplate,isColor,templateSpec,supportsGarmentBase} from './model-spec.mjs';
const fault=(code,message)=>Object.assign(Error(message),{code});

export function modelAPI(db,{family,get,media,ai}){
 db.exec(`CREATE TABLE IF NOT EXISTS garment_previews(scope TEXT,id TEXT,front BLOB,back BLOB,details TEXT,PRIMARY KEY(scope,id))`);
 db.exec(`CREATE TABLE IF NOT EXISTS wardrobe_textures(scope TEXT NOT NULL,garment TEXT NOT NULL,version TEXT NOT NULL,
   photo TEXT NOT NULL,reverse TEXT NOT NULL,front BLOB NOT NULL,back BLOB NOT NULL,details TEXT NOT NULL,PRIMARY KEY(scope,garment,version));
  CREATE TRIGGER IF NOT EXISTS remove_derived_texture AFTER DELETE ON media BEGIN
   DELETE FROM wardrobe_textures WHERE scope=OLD.scope AND (photo=OLD.id OR reverse=OLD.id);
  END;`);
 db.exec(`CREATE TABLE IF NOT EXISTS wardrobe_versions(
  scope TEXT NOT NULL, garment TEXT NOT NULL,id TEXT NOT NULL,tag TEXT NOT NULL,template TEXT NOT NULL,
  color TEXT NOT NULL,base TEXT NOT NULL,pins TEXT NOT NULL,digest TEXT NOT NULL,
  status TEXT NOT NULL,created TEXT NOT NULL,PRIMARY KEY(scope,garment,id),UNIQUE(scope,garment,digest));
  CREATE TABLE IF NOT EXISTS wardrobe_active(scope TEXT NOT NULL,garment TEXT NOT NULL,version TEXT NOT NULL,PRIMARY KEY(scope,garment));`);
 const query=new Map();
 const q=t=>{if(!query.has(t))query.set(t,db.prepare(t));return query.get(t);};
 const garment=(s,id)=>JSON.parse(get.get(s+'garments',id)?.data||'null');
 const active=(s,id)=>q('SELECT version FROM wardrobe_active WHERE scope=? AND garment=?').get(s,id)?.version??null;
 const version=(s,id,v)=>q('SELECT * FROM wardrobe_versions WHERE scope=? AND garment=? AND id=?').get(s,id,v);
 const versions=(s,id)=>q('SELECT * FROM wardrobe_versions WHERE scope=? AND garment=? ORDER BY rowid DESC').all(s,id);
 function compat(s,g,v){
  if(!g||g.archived||g.deleted)return '衣物未在用';
  if(!supportsGarmentBase(v.base))return '固定的宝宝底模已不可用';
  if(getTemplate(v.template)?.category!==g.category)return '模板与衣物类别不兼容';
  if(!media.matchesSources(s,g,JSON.parse(v.pins)))return '原图已清理或替换，需重新核对';
  return '';
 }
 function expose(s,g,v){
  const issue=compat(s,g,v);
  const texture=q('SELECT details FROM wardrobe_textures WHERE scope=? AND garment=? AND version=?').get(s,g.id,v.id);
  return {id:v.id,tag:v.tag,template:v.template,color:v.color,base:v.base,status:v.status,available:!issue,issue,created:v.created,
   ...(texture?{texture:true,...JSON.parse(texture.details)}:{})};
 }
 async function generate(input){
  const {job:{scope:s,target:id,id:v},pins}=input;
  const result=await processGarment(input);
  if(!result||!input.active())return;
  const {template,color,front,back,details}=result;
  if(input.job.kind==='drafts'){
   const preview={id:v,template,color,base:baseRevision,texture:true,...details,category:getTemplate(template).category,available:true};
   q('INSERT OR REPLACE INTO garment_previews VALUES (?,?,?,?,?)').run(s,v,front,back,JSON.stringify(preview));
   return preview;
  }
  const key=createHash('sha256').update('texture:'+v).digest('hex');
  const tag='v'+(versions(s,id).length+1);
  db.exec('BEGIN IMMEDIATE');
  try{
   q('INSERT INTO wardrobe_versions VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(s,id,v,tag,template,color,baseRevision,JSON.stringify(pins),key,'candidate',new Date().toISOString());
   q('INSERT INTO wardrobe_textures VALUES (?,?,?,?,?,?,?,?)').run(s,id,v,pins.find(p=>p.slot==='photo').id,pins.find(p=>p.slot==='back').id,front,back,JSON.stringify(details));
   media.finishAI(s,v,'needs_review',`${tag} · ${getTemplate(template).label} · 已生成正背贴图，请预览并确认启用。`);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 function review(s,id,v,user,admin){
  const job=media.reviewJob(s,v);
  return job?.kind==='drafts'&&job.target===id&&(admin||job.creator===user)?job:null;
 }
 // Called inside the intake transaction. Preserve alpha in both media variants and
 // pin the approved version to the replacements before retiring the draft sources.
 function publish(s,g,draft,user,admin,created){
  const {id,previewJob:v,previewDraftRev}=g;
  if(draft?.kind!=='garments'||draft.archived||draft.deleted||previewDraftRev!==(draft._rev||1)||g.archived||g.deleted)
   throw fault(409,'草稿已变更，请重新打开并核对后入库。');
  const job=review(s,id,v,user,admin);
  if(!job)throw fault(409,'这份预览已失效或无权验收，请重新核对任务。');
  const pins=JSON.parse(job.pins);
  for(const slot of ['photo','back','label']){
   const pin=pins.find(p=>p.slot===slot),url=pin?`/api/media/${pin.id}/preview`:'';
   if(slot==='photo'&&!pin||(g[slot]??'')!==url||(draft[slot]??'')!==url)
    throw fault(409,'照片已变化，请重新生成衣物预览。');
  }
  const row=q('SELECT * FROM garment_previews WHERE scope=? AND id=?').get(s,v);
  const preview=row&&JSON.parse(row.details);
  if(!preview||preview.id!==v||!preview.available||!preview.texture||!supportsGarmentBase(preview.base)||!isColor(preview.color)||!getTemplate(preview.template)||!row.front?.length||!row.back?.length)
   throw fault(409,'衣物预览不完整，请重新生成。');
  const category=getTemplate(preview.template).category;
  if(g.category==null||g.category==='')g.category=category;
   const template=g.previewTemplate??(g.category===category?preview.template:Object.keys(templateSpec).find(t=>templateSpec[t].category===g.category));
   if(g.previewTemplate!=null&&getTemplate(template)?.category!==g.category)throw fault(409,'版型与类别不匹配，请重新核对。');
   delete g.previewTemplate;
  if(!template)throw fault(409,'所选类别暂无适配的 3D 版型，请修改类别后重试，草稿已保留。');
  delete g.previewJob;delete g.previewDraftRev;delete g.label;delete g.modelVersion;
  const replacements=['photo','back'].map(slot=>{
   const bytes=slot==='photo'?row.front:row.back;
   const key=randomUUID(),sha=createHash('sha256').update(bytes).digest('hex');
   q('INSERT INTO media VALUES (?,?,?,?,?,?,?,?)').run(s,key,user,'image/png',bytes,bytes,sha,created);
   g[slot]=`/api/media/${key}/preview`;
   return {slot,id:key,sha};
  });
  const key=createHash('sha256').update('texture:'+v).digest('hex');
  const {fit,warnings,enhanced,inferBack,fabricCalibrated,fabricMatch}=preview;
  q('INSERT INTO wardrobe_versions VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(s,id,v,'v1',template,preview.color,baseRevision,JSON.stringify(replacements),key,'approved',created);
  q('INSERT INTO wardrobe_textures VALUES (?,?,?,?,?,?,?,?)').run(s,id,v,replacements[0].id,replacements[1].id,row.front,row.back,JSON.stringify({fit,category:g.category,warnings,enhanced,inferBack,fabricCalibrated,fabricMatch}));
  q('INSERT INTO wardrobe_active VALUES (?,?,?)').run(s,id,v);
  return pins;
 }
 function project(scope,g){
  // Strip client-supplied projections. Only the version pointer may control active rendering.
  delete g.modelVersion;
  const id=active(scope,g.id);
  if(!id)return g;
  const v=version(scope,g.id,id);
  g.modelVersion=v?expose(scope,g,v):{id,available:false,issue:'启用的版本不存在'};
  return g;
 }
 function context(req){
  const u=family.session(req);
  if(!u)throw fault(401,'请先登录');
  if(!family.local&&!u.home)throw fault(403,'请先建立或加入小屋');
  return {scope:u.home?u.home+':':'',user:u.id,write:['admin','editor'].includes(u.role),admin:u.role==='admin'};
 }
 async function handle(p,req,res,body,json){
  if(!p.startsWith('/api/models'))return false;
  const [,id,action,textureId,side]=/^\/api\/models\/([\w-]{1,100})(?:\/(prepare|activate|keep|texture\/([\w-]{1,100})\/(front|back)))?$/.exec(p)||[];
  if(!id)throw fault(404,'没有找到衣物版本接口');
  const a=context(req),s=a.scope;
  const response=x=>{json(res,200,x);return true;};
  let g=garment(s,id);
  if(textureId&&['GET','HEAD'].includes(req.method)){
   if(req.headers['sec-fetch-site']==='cross-site')throw fault(404,'纹理不可用');
   const v=version(s,id,textureId);
   let row;
   // Android caches the stored pair and applies the correction offline.
   const fields=side==='back'&&req.headers['x-he-texture']!=='stored'?
    `back,details,CASE WHEN NOT coalesce(json_extract(details,'$.fabricCalibrated'),0) THEN front END AS reference`:side;
   if(v){
    if(!a.write&&v.status!=='approved'||compat(s,g,v))throw fault(404,'纹理不可用');
    row=q(`SELECT ${fields} FROM wardrobe_textures WHERE scope=? AND garment=? AND version=?`).get(s,id,textureId);
   }else if(a.write&&review(s,id,textureId,a.user,a.admin)){
    row=q(`SELECT ${fields} FROM garment_previews WHERE scope=? AND id=?`).get(s,textureId);
   }
   let bytes=row?.[side];
   if(!bytes)throw fault(404,'未找到衣物纹理');
   // Old versions have no calibration flag. Serve the same display copy to
   // 2D and 3D clients without changing pinned bytes, media IDs or hashes.
   if(row.reference){
    const info=JSON.parse(row.details);
    if(!info.inferBack||info.enhanced?.includes('image')){
     bytes=await calibratedBack(row.reference,bytes,info.fabricMatch).catch(()=>bytes);
    }
   }
   res.writeHead(200,{'Content-Type':'image/png','Content-Length':bytes.length,'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin'});
   res.end(req.method==='HEAD'?undefined:bytes);return true;
  }
  if(!g||g.archived||g.deleted)throw fault(404,'请先保存或恢复这件衣物');
  if(req.method==='GET'&&!action){
   const current=active(s,id),rows=versions(s,id);
   return response({active:current,base:baseRevision,hash:baseHash,canWrite:a.write,enhancement:{...ai.enabled(s),revision:ai.revision(s)},
    checked:!!media.readyTemplate(s,id),versions:rows.filter(v=>a.write||v.status==='approved').map(v=>expose(s,g,v)),
    options:Object.entries(templateSpec).filter(([,t])=>t.category===g.category).map(([key,t])=>[key,t.label])});
  }
  if(req.method!=='POST'||!action||textureId)throw fault(405,'操作不支持');
  if(!a.write)throw fault(403,'只有编辑或管理员可以修改模型版本');
  if(!req.headers['content-type']?.startsWith('application/json'))throw fault(415,'需要 JSON 设置');
  const data=await body(req),now=context(req);
  if(!now.write||now.scope!==s||now.user!==a.user)throw fault(403,'家庭访问权限已改变');
  if(!data||typeof data!=='object'||Array.isArray(data))throw fault(400,'没有收到版本设置');
  g=garment(s,id);
  if(!g||g.archived||g.deleted)throw fault(404,'衣物已归档或删除');
  if(action==='prepare'){
   const pins=media.readyTemplate(s,id);
   if(!pins)throw fault(409,'请先完成当前正背原图的素材核对');
   const template=data.template,color=String(data.color||'').toLowerCase();
   if(getTemplate(template)?.category!==g.category||!isColor(color))throw fault(400,'请选择兼容的模板和有效颜色');
   const key=createHash('sha256').update(JSON.stringify([template,color,baseRevision,pins])).digest('hex');
   const existing=q('SELECT * FROM wardrobe_versions WHERE scope=? AND garment=? AND digest=?').get(s,id,key);
   if(existing)return response(expose(s,g,existing));
   const v=randomUUID(),tag='v'+(versions(s,id).length+1);
   q('INSERT INTO wardrobe_versions VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(s,id,v,tag,template,color,baseRevision,JSON.stringify(pins),key,'candidate',new Date().toISOString());
   return response(expose(s,g,version(s,id,v)));
  }
  const v=version(s,id,typeof data.version==='string'?data.version:'');
  if(!v)throw fault(404,'没有找到这件衣物的版本');
  if(action==='keep'){
   if(v.status==='candidate')q("UPDATE wardrobe_versions SET status='held' WHERE scope=? AND garment=? AND id=?").run(s,id,v.id);
   media.finishAI(s,v.id,'succeeded','已保留旧版');
   return response({active:active(s,id)});
  }
  if(data.reviewed!==true)throw fault(400,'请明确确认验收后再启用');
  if(!Object.hasOwn(data,'expected')||data.expected!==active(s,id))throw fault(409,'当前版本已被另一页面修改，请刷新');
  const issue=compat(s,g,v);
  if(issue)throw fault(409,issue);
  db.exec('BEGIN IMMEDIATE');
  try{
   q("UPDATE wardrobe_versions SET status='approved' WHERE scope=? AND garment=? AND id=?").run(s,id,v.id);
   q('INSERT INTO wardrobe_active VALUES (?,?,?) ON CONFLICT(scope,garment) DO UPDATE SET version=excluded.version').run(s,id,v.id);
   media.finishAI(s,v.id,'succeeded','已验收并启用照片贴图版本');
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return response({active:v.id});
 }
 return {handle,project,generate,publish,clear(s,id){q('DELETE FROM wardrobe_textures WHERE scope=? AND garment=?').run(s,id);q('DELETE FROM wardrobe_active WHERE scope=? AND garment=?').run(s,id);q('DELETE FROM wardrobe_versions WHERE scope=? AND garment=?').run(s,id);}};
}
