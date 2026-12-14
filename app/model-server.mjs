import {createHash,randomUUID} from 'node:crypto';
import {baseRevision,baseHash,getTemplate,isColor,templateSpec,supportsGarmentBase} from './model-spec.mjs';
const fault=(code,message)=>Object.assign(Error(message),{code});

export function modelAPI(db,{family,get,media}){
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
  return {id:v.id,tag:v.tag,template:v.template,color:v.color,base:v.base,status:v.status,available:!issue,issue,created:v.created};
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
  return {scope:u.home?u.home+':':'',user:u.id,write:['admin','editor'].includes(u.role)};
 }
 async function handle(p,req,res,body,json){
  if(!p.startsWith('/api/models'))return false;
  const [,id,action]=/^\/api\/models\/([\w-]{1,100})(?:\/(prepare|activate|keep))?$/.exec(p)||[];
  if(!id)throw fault(404,'没有找到衣物版本接口');
  const a=context(req),s=a.scope;
  const response=x=>{json(res,200,x);return true;};
  let g=garment(s,id);
  if(!g||g.archived||g.deleted)throw fault(404,'请先保存或恢复这件衣物');
  if(req.method==='GET'&&!action){
   const current=active(s,id),rows=versions(s,id);
   return response({active:current,base:baseRevision,hash:baseHash,canWrite:a.write,
    checked:!!media.readyTemplate(s,id),versions:rows.filter(v=>a.write||v.status==='approved').map(v=>expose(s,g,v)),
    options:Object.entries(templateSpec).filter(([,t])=>t.category===g.category).map(([key,t])=>[key,t.label])});
  }
  if(req.method!=='POST'||!action)throw fault(405,'操作不支持');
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
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return response({active:v.id});
 }
 return {handle,project,clear(s,id){q('DELETE FROM wardrobe_active WHERE scope=? AND garment=?').run(s,id);q('DELETE FROM wardrobe_versions WHERE scope=? AND garment=?').run(s,id);}};
}
