import {promisify} from 'node:util';
import {gzip} from 'node:zlib';

const compress=promisify(gzip);
const defaults={enabled:false,baseURL:'',models:true,images:true,engine:true,strategy:'auto',lanFirst:true};
const fault=(code,message)=>Object.assign(Error(message),{code});
const invalid=()=>{throw fault(400,'请核对 CDN 地址、加速范围与加载策略。');};
const changed=()=>{throw fault(403,'当前小屋或账号已变化，请刷新。');};

function endpoint(value){
 if(typeof value!=='string'||value.length>512||/[\x00-\x1f\x7f]/.test(value))invalid();
 value=value.trim();
 if(!value)return '';
 const authority=/^https?:\/\/([^/]+)/i.exec(value)?.[1];
 if(!authority||authority.includes('@')||/[\s?#\\<>"']/.test(value))invalid();
 let url;
 try{url=new URL(value);}catch{invalid();}
 // Check the original authority too. URL normalizes numeric aliases to 127.0.0.1.
 if(url.protocol==='http:'&&!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(authority))invalid();
 const normalized=url.href.replace(/\/+$/,'');
 if(normalized.length>512)invalid();
 return normalized;
}

function update(previous,data){
 if(!data||typeof data!=='object'||Array.isArray(data))invalid();
 const {actor,...patch}=data;
 const keys=Object.keys(patch);
 if(!keys.length||keys.some(key=>!Object.hasOwn(defaults,key)||typeof patch[key]!==typeof defaults[key]))invalid();
 const next={...previous,...patch};
 next.baseURL=endpoint(next.baseURL);
  if(!['auto','cdn','local'].includes(next.strategy)||next.enabled&&(!next.baseURL||!(next.models||next.images||next.engine)))invalid();
 return next;
}

export function cdnAPI(db,{family,publicOrigin,acceptsGzip=()=>false}){
 let manifest,compressed;
 db.exec('CREATE TABLE IF NOT EXISTS cdn_settings(scope TEXT PRIMARY KEY, config TEXT NOT NULL)');
 const get=db.prepare('SELECT config FROM cdn_settings WHERE scope=?');
 const put=db.prepare('INSERT INTO cdn_settings(scope,config) VALUES (?,?) ON CONFLICT(scope) DO UPDATE SET config=excluded.config');
 const read=scope=>({...defaults,...JSON.parse(get.get(scope)?.config||'{}')});
 function access(req,admin){
  const user=family.session(req);
  if(!user)throw fault(401,'请先登录');
  if(!family.local&&!user.home||!['admin','editor','viewer'].includes(user.role))throw fault(403,'请先加入小屋');
  if(admin&&user.role!=='admin')throw fault(403,'仅家庭管理员可管理 CDN');
  return {scope:user.home?user.home+':':'',actor:JSON.stringify([user.id,user.home])};
 }
 async function handle(p,req,res,body,json){
  const route=/^\/api\/cdn\/(settings|status|files|package)$/.exec(p)?.[1];
  if(!route)return false;
  const site=req.headers['sec-fetch-site'],origin=req.headers.origin;
  const allowed=publicOrigin||(req.socket?.encrypted?'https://':'http://')+req.headers.host;
  if(site&&site!=='same-origin'||origin&&origin!==allowed)throw fault(403,'请从小屋页面发起操作');
  const admin=route==='settings'||route==='package';
  const {scope,actor}=access(req,admin);
  if(req.method==='POST'&&route==='settings'){
   if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']))throw fault(415,'需要 JSON 设置');
   const data=await body(req);
   if(access(req,true).actor!==actor||data?.actor!==actor)changed();
   put.run(scope,JSON.stringify(update(read(scope),data)));
  }else if(req.method!=='GET')throw fault(405,'操作不支持');

  if(route==='settings'||route==='status'){
   const config=read(scope);
   json(res,200,admin?{actor,...config}:config.enabled?config:{enabled:false});
  }else{
   // Build from bundled public resources only. The configured CDN is never contacted here.
   const {cdnPack}=await import('./cdn-pack.mjs');
   const pack=await cdnPack();
   if(access(req,admin).actor!==actor)changed();
   if(route==='files'){
    // cdnPack returns an immutable, process-wide manifest. No family fields are cached.
    manifest??=Buffer.from(JSON.stringify(pack.files));
    const useGzip=acceptsGzip(req.headers['accept-encoding']);
    const bytes=useGzip?await(compressed??=compress(manifest,{level:4}).catch(error=>{compressed=null;throw error;})):manifest;
    if(access(req,false).actor!==actor)changed();
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Length':bytes.length,
     'Cache-Control':'private, no-cache',Vary:'Accept-Encoding',...(useGzip?{'Content-Encoding':'gzip'}:{})});
    res.end(bytes);
   }else{
    const bytes=await pack.zip();
    if(access(req,true).actor!==actor)changed();
    res.writeHead(200,{'Content-Type':'application/zip','Content-Length':bytes.length,
     'Content-Disposition':'attachment; filename="he-desk-cdn.zip"','Cache-Control':'no-store'});
    res.end(bytes);
   }
  }
  return true;
 }
 return {handle};
}
