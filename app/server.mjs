import {androidUpdates} from './android-updates.mjs';
import {childPreferences} from './preferences.mjs';
import {childProfile,currentChildId,childForNewRecord,profilePatch,measurementInput} from './child-profile.mjs';
import {priceBatchLimit,recordRevision,priceGap,dateGap,setMembers as registeredSetMembers,backfillKey,backfillId,backfillInput} from './price-backfill.mjs';
import {readingSnapshot,readingSources,readingInput,readingEditionKey,readingEditionLabel} from './book-history.mjs';
import {demoBook} from './store.mjs';
import {weatherInput,localWeatherDay,weatherKind} from './advice.mjs';
import {fitSnapshot,canWear,canMarkLaundry,garmentForChild} from './wardrobe.mjs';
import {composeOutfit} from './outfits.mjs';
import {demoGarment,starterGarments} from './demo-garments.mjs';
import {validatePurchase,purchaseOrder,purchaseClaims,purchaseKinds,purchaseChildId,purchaseLines,purchaseUnallocated,refundHistory,refundIssue,refundLimit,isCents,isoDate,demoPurchaseRows,todayInHouse} from './ledger.mjs';
import {hasGrowthTheme,observationTypes,observationTheme} from './growth.mjs';
import { createServer } from 'node:http';
import { BlockList, isIPv6 } from 'node:net';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { resolve, sep, extname, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {familyAPI,sendmail} from './family-server.mjs';
import {mediaAPI} from './media-server.mjs';
import {modelAPI} from './model-server.mjs';
import {assetDir,baseHash} from './model-spec.mjs';
import {garmentAI} from './garment-ai-server.mjs';
import {cdnAPI} from './cdn-server.mjs';
import {catalogAPI,makeCatalogLookup} from './catalog-server.mjs';
import {exportAPI} from './export-server.mjs';
import {isbnKey,candidates,bookStates,catalogWishlistMatch} from './books.mjs';
import {makeWeatherForecast,forecastCities} from './weather-hourly.mjs';
import {readBookEditor,bookEditorInventory,bookEditorMembers,bookEditorPurchase,bookMediaFields,editSetMember} from './book-editor.mjs';
import {createHash} from 'node:crypto';
import {coverOCRResources} from './cover-ocr-resources.mjs';
import {updateReminderConditions} from './wardrobe.mjs';

const gzipStatic=promisify(gzip);
const staticText=new Set(['.html','.css','.mjs','.js','.svg','.webmanifest']);
// Shared working preferences are available to authorized editors. Child history
// and personal profile fields still use the narrower child-profile endpoint.
const editorWorkingPreferences=['city','activity','layerFeeling','readingLanguage','readingTheme','readingBudget','fitReviewDays','thresholds','_rev'];
const workingPreferences=child=>Object.fromEntries(editorWorkingPreferences.filter(k=>Object.hasOwn(child,k)).map(k=>[k,child[k]]));

function acceptsGzip(value){
 return String(value||'').split(',').some(part=>{
  const [name,...params]=part.trim().toLowerCase().split(';');
  if(name.trim()!=='gzip')return false;
  const q=params.map(x=>/^q\s*=\s*(.*)$/.exec(x.trim())).find(Boolean);
  const weight=q?Number(q[1]):1;
  return weight>0&&weight<=1;
 });
}

const root = fileURLToPath(new URL('../', import.meta.url));
import pageCatalog from '../docs/mobile-pages.json' with {type:'json'};
const catalog = {...pageCatalog};
catalog.appVersion=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const routes = catalog.pages.flatMap(page => page.routes.map(path => ({
  page, path, rx: new RegExp('^' + path.split('/').map(s => s.startsWith(':') ? '[^/]+' : esc(s)).join('/') + '/?$')
})));
const types = {'.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.glb':'model/gltf-binary','.html':'text/html; charset=utf-8'};
const kinds = new Set(['garments','books','reading','editions','purchases','outfits','wear','observations','drafts','settings','weather','reminders','wishlist']);
const json = (res,n,data) => {res.writeHead(n,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const cap = 6*1024*1024;
async function body(req) {
  let n=0;const chunks=[];
  for await (const x of req) {n+=x.length;if(n>cap)throw Object.assign(new Error('图片或内容超出 6 MB'),{code:413});chunks.push(x);}
  try{return JSON.parse(Buffer.concat(chunks));}catch{throw Object.assign(new Error('读取记录失败'),{code:400});}
}
function configuredForecast(){
  return (process.env.HE_DESK_WEATHER??'openmeteo')==='openmeteo'?makeWeatherForecast():null;
}
export async function createApp({file=process.env.HE_DESK_DB || join(root,'data','home.sqlite'),mode='local',avatarFile,starterWardrobe=false,deliver=null,secure=false,now,publicOrigin,jobDelay,jobTimer,staticCacheSeconds=0,catalogLookup=null,weatherForecast=configuredForecast(),serverFactory=createServer}={}) {
  // Pin a local portrait for this server run. Keep it out of the shared
  // asset tree, Android update manifest, and public cache.
  let portrait;
  if(mode==='local'&&!publicOrigin&&avatarFile){
    try{
      const bytes=await readFile(avatarFile);
      portrait={bytes,hash:createHash('sha256').update(bytes).digest('hex')};
    }catch(e){if(e.code!=='ENOENT')throw e;}
  }
  if(file!==':memory:')await mkdir(dirname(file),{recursive:true});
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,updated TEXT NOT NULL, PRIMARY KEY(kind,id)); CREATE TABLE IF NOT EXISTS book_confirmations (scope TEXT NOT NULL,id TEXT NOT NULL,signature TEXT NOT NULL, PRIMARY KEY(scope,id)); CREATE TABLE IF NOT EXISTS reading_creations (scope TEXT NOT NULL,id TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(scope,id)); CREATE TABLE IF NOT EXISTS purchase_creations (scope TEXT NOT NULL,id TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(scope,id)); CREATE TABLE IF NOT EXISTS refund_creations (scope TEXT NOT NULL,purchase TEXT NOT NULL,refund TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(scope,purchase,refund))');
  db.exec('CREATE TABLE IF NOT EXISTS price_backfills (scope TEXT NOT NULL,id TEXT NOT NULL,signature TEXT NOT NULL,ids TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(scope,id))');
  const backfillReceipt=db.prepare('SELECT signature,ids,created FROM price_backfills WHERE scope=? AND id=?');
  const saveBackfillReceipt=db.prepare('INSERT INTO price_backfills(scope,id,signature,ids,created) VALUES(?,?,?,?,?)');
  const all=db.prepare(`SELECT kind,id,data,updated FROM records WHERE kind LIKE ? AND (?<>'' OR instr(kind,':')=0) ORDER BY updated DESC`);
  const put=db.prepare('INSERT INTO records (kind,id,data,updated) VALUES (?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,updated=excluded.updated');
  const exact=db.prepare('SELECT data FROM records WHERE kind=? ORDER BY updated DESC,id');
  const updateFavorite=db.prepare('UPDATE records SET data=? WHERE kind=? AND id=?');
  db.exec('CREATE TABLE IF NOT EXISTS wear_creations (scope TEXT NOT NULL,id TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(scope,id))');
  db.exec('CREATE TABLE IF NOT EXISTS outfit_creations (scope TEXT NOT NULL,id TEXT NOT NULL,owner TEXT NOT NULL,token TEXT NOT NULL,signature TEXT NOT NULL,snapshot TEXT NOT NULL,PRIMARY KEY(scope,id))');
  const getOutfitCreation=db.prepare('SELECT owner,token,signature,snapshot FROM outfit_creations WHERE scope=? AND id=?');
  const addOutfitCreation=db.prepare('INSERT INTO outfit_creations(scope,id,owner,token,signature,snapshot) VALUES(?,?,?,?,?,?)');
  const outfitDigest=value=>createHash('sha256').update(value).digest('hex');
  const outfitIntent=req=>{const token=req.headers['x-he-outfit-intent'];return typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token)?outfitDigest(token):null;};
  const liveOutfitReceipt=(receipt,row)=>receipt&&row&&outfitDigest(row.data)===receipt.snapshot;
  db.exec('CREATE TABLE IF NOT EXISTS garment_intake_receipts (scope TEXT NOT NULL,id TEXT NOT NULL,owner TEXT NOT NULL,token TEXT NOT NULL,snapshot TEXT NOT NULL,PRIMARY KEY(scope,id))');
  if(!db.prepare('PRAGMA table_info(garment_intake_receipts)').all().some(col=>col.name==='signature'))
    db.exec('ALTER TABLE garment_intake_receipts ADD COLUMN signature TEXT');
  const getGarmentIntake=db.prepare('SELECT owner,token,snapshot,signature FROM garment_intake_receipts WHERE scope=? AND id=?');
  const setPreviewReceipt=db.prepare('INSERT INTO garment_intake_receipts(scope,id,owner,token,snapshot,signature) VALUES(?,?,?,?,?,?)');
  const setGarmentIntake=db.prepare('INSERT INTO garment_intake_receipts(scope,id,owner,token,snapshot) VALUES(?,?,?,?,?)');
  const invalidateGarmentIntake=db.prepare("UPDATE garment_intake_receipts SET snapshot='' WHERE scope=? AND id=?");
  const garmentIntent=req=>{
    const token=req.headers['x-he-garment-intent'];
    return typeof token==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(token)?outfitDigest(token):null;
  };
  const getWearCreation=db.prepare('SELECT signature FROM wear_creations WHERE scope=? AND id=?');
  const addWearCreation=db.prepare('INSERT INTO wear_creations(scope,id,signature) VALUES(?,?,?)');
  db.exec('CREATE TABLE IF NOT EXISTS observation_creations (scope TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(scope,id))');
  const getObservationCreation=db.prepare('SELECT 1 FROM observation_creations WHERE scope=? AND id=?');
  const rememberObservationCreation=db.prepare('INSERT OR IGNORE INTO observation_creations(scope,id) VALUES(?,?)');
  const getReadingCreation=db.prepare('SELECT signature FROM reading_creations WHERE scope=? AND id=?');
  const addReadingCreation=db.prepare('INSERT INTO reading_creations(scope,id,signature) VALUES(?,?,?)');
  const getPurchaseCreation=db.prepare('SELECT signature FROM purchase_creations WHERE scope=? AND id=?');
  const addPurchaseCreation=db.prepare('INSERT INTO purchase_creations(scope,id,signature) VALUES(?,?,?)');
  const getRefundCreation=db.prepare('SELECT signature FROM refund_creations WHERE scope=? AND purchase=? AND refund=?');
  const addRefundCreation=db.prepare('INSERT INTO refund_creations(scope,purchase,refund,signature) VALUES(?,?,?,?)');
  const get=db.prepare('SELECT data,updated FROM records WHERE kind=? AND id=?');
  const del=db.prepare('DELETE FROM records WHERE kind=? AND id=?');
  const pref=scope=>scope?scope+':':'';
  const stored=(scope,kind,id)=>{const r=get.get(scope+kind,id);return r?JSON.parse(r.data):null;};
  const homeSettings=scope=>stored(scope,'settings','home')||{};
  const purchaseInventory=(scope,kind,id)=>stored(scope,kind,id)||
    (family.local&&homeSettings(scope).demo!==false?(kind==='books'?demoBook(id):demoGarment(id)):null);
  function purchaseDuplicate(scope,x,id,readItem,old){
    if(x.deleted)return false;
    const list=purchaseClaims(x,readItem),keys=new Set(list);
    const prior=old&&!old.deleted?new Set(purchaseClaims(old,readItem)):new Set();
    if(old&&!old.deleted&&keys.size===prior.size&&[...keys].every(key=>prior.has(key))&&
       JSON.stringify(purchaseLines(old).map(l=>[l?.kind,l?.id]).sort())===JSON.stringify(purchaseLines(x).map(l=>[l?.kind,l?.id]).sort()))return false;
    if(keys.size!==list.length)return true;
    return keys.size>0&&exact.all(scope+'purchases').some(r=>{
      const prior=JSON.parse(r.data);
      return prior.id!==id&&!prior.deleted&&purchaseClaims(prior,readItem).some(key=>keys.has(key));
    });
  }
  const family=familyAPI(db,{mode,deliver,secure,now,setHome(scope,form){
    const kind=pref(scope)+'settings', old=get.get(kind,'home');
    const prior=old?JSON.parse(old.data):{};
    put.run(kind,'home',JSON.stringify({...prior,...form,id:'home',_rev:(prior._rev||0)+1}),new Date().toISOString());
    // Home creation already runs in a transaction. Never refill on reads or renames.
    if(starterWardrobe&&mode==='local'&&!scope&&!old&&form.demo===false&&!exact.get('garments')){
      for(const item of starterGarments())put.run('garments',item.id,JSON.stringify(item),new Date().toISOString());
    }
  }});
  const ai=garmentAI(db,{family});
  const cdn=cdnAPI(db,{family,publicOrigin,acceptsGzip});
  const media=mediaAPI(db,{family,all,put,get,ai,catalogLookup,generate:input=>model.generate(input),delay:jobDelay,timer:jobTimer});
  const lookup=catalogAPI(family,catalogLookup);
  const model=modelAPI(db,{family,get,media,ai});
  function publishGarment(req,scope,id,x){
    const token=garmentIntent(req),job=x.previewJob,signature=outfitDigest(JSON.stringify(x));
    if(!token||req.headers['if-match']!=='"0"'||typeof job!=='string'||!/^[-\w]{1,100}$/.test(job)||!Number.isSafeInteger(x.previewDraftRev))
      throw Object.assign(Error('请从草稿预览重新确认入库。'),{code:400});
    db.exec('BEGIN IMMEDIATE');
    try{
      const user=family.session(req);
      if(!['admin','editor'].includes(user?.role)||pref(user.home)!==scope||
        req.headers['x-he-capture-scope']!==JSON.stringify([mode,user.id,family.local?null:user.home]))
        throw Object.assign(Error('小屋会话或编辑权限已变更'),{code:403});
      const receipt=getGarmentIntake.get(scope,id),row=get.get(scope+'garments',id);
      if(receipt||row){
        if(!row||receipt?.owner!==user.id||receipt.token!==token||receipt.signature!==signature||receipt.snapshot!==outfitDigest(row.data))
          throw Object.assign(Error('本次入库已处理或衣物已更改，请核对原衣物。'),{code:409});
        const saved=model.project(scope,JSON.parse(row.data));
        db.exec('COMMIT');return saved;
      }
      const child=childForNewRecord(homeSettings(scope),x,'assignedChildId'),draft=stored(scope,'drafts',id);
      if(!child||draft&&Object.hasOwn(draft,'childId')&&draft.childId!==child)
        throw Object.assign(Error('宝宝资料已变化，请重新打开草稿核对。'),{code:409});
      const at=new Date().toISOString();
      x.id=id;x._rev=1;x.assignedChildId=child;delete x.archivedOn;
      const pins=model.publish(scope,x,draft,user.id,user.role==='admin',at);
      media.checkPhotos(scope,x);
      updateReminderConditions(null,x);
      const snapshot=JSON.stringify(x);
      put.run(scope+'garments',id,snapshot,at);
      setPreviewReceipt.run(scope,id,user.id,token,outfitDigest(snapshot),signature);
      del.run(scope+'drafts',id);
      media.finishIntake(scope,job);
      media.checkJobs(scope,'drafts',id);
      media.releaseSources(scope,pins,job);
      const saved=model.project(scope,x);
      db.exec('COMMIT');return saved;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  const exportData=exportAPI(db,family,all);
  const coverResources=coverOCRResources(root,acceptsGzip);
  // This manifest has route descriptions and public capability flags only.
  // Do not use its compression path for user-scoped APIs.
  const publicPageManifest=Buffer.from(JSON.stringify({...catalog,...(weatherForecast?{weatherForecast:true,forecastCities}:{}),...(catalogLookup?{catalogLookupAvailable:true}:{})}));
  let compressedPageManifest;
  // Only the bundled, public GLBs share compression work across requests.
  const modelBodies=new Map();
  const server=serverFactory(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    try{
      const u=new URL(req.url,'http://localhost');
      let p,malformedBrowser=false;
      try{p=decodeURIComponent(u.pathname);}catch{
        if(!['GET','HEAD'].includes(req.method)||/^\/(?:api|assets|app|vendor)(?:\/|$)/.test(u.pathname))return json(res,400,{error:'路径格式不正确'});
        p='/not-found';malformedBrowser=true;
      }
      const personal=portrait&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
        &&/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host)
        &&!req.headers.forwarded&&!req.headers['x-forwarded-for']&&!req.headers['x-forwarded-host'];
      if(p==='/api/local-avatar'){
        if(!personal||req.method!=='GET'||u.searchParams.get('v')!==portrait.hash||
          (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))
          return json(res,404,{error:'资源不存在'});
        const {bytes}=portrait;
        res.writeHead(200,{'Content-Type':types['.glb'],'Cache-Control':'private, no-store',
          'Cross-Origin-Resource-Policy':'same-origin','Content-Length':bytes.length,'X-Model-Bytes':bytes.length});
        return res.end(bytes);
      }
      if(p==='/api/android/updates'&&req.method==='GET')return json(res,200,await androidUpdates());
      if(p==='/api/pages'&&req.method==='GET'){
        const compressed=acceptsGzip(req.headers['accept-encoding']);
        const body=compressed?await(compressedPageManifest??=gzipStatic(publicPageManifest,{level:4})):publicPageManifest;
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Length':body.length,'Cache-Control':'no-store',
          Vary:'Accept-Encoding',...(compressed?{'Content-Encoding':'gzip'}:{})});
        return res.end(body);
      }
      if(p==='/api/weather/hourly'&&req.method==='GET'){
        if(!weatherForecast)return json(res,404,{error:'未配置逐时天气，可继续手填。'});
        const actor=family.session(req);
        if(!actor||(!family.local&&!actor.home)||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))
          return json(res,403,{error:'请从已授权的小屋查看天气。'});
        const city=u.searchParams.getAll('city'),date=u.searchParams.getAll('date');
        if(city.length!==1||date.length!==1)return json(res,400,{error:'请核对要查询的城市与日期。'});
        try{return json(res,200,await weatherForecast(city[0],date[0]));}
        catch(error){return json(res,error.status===400?400:503,{error:error.status===400?error.message:'暂未取得逐时预报，仍可手动填写天气。'});}
      }
      if(p.startsWith('/api/')&&!['GET','HEAD'].includes(req.method)){
        const allowed=publicOrigin||(req.socket.encrypted?'https://':'http://')+req.headers.host;
        if((req.headers.origin&&req.headers.origin!==allowed)||req.headers['sec-fetch-site']==='cross-site')return json(res,403,{error:'请从小屋页面发起操作'});
        if(!family.local&&req.headers.origin!==allowed)return json(res,403,{error:'请求来源不正确'});
      }
      if(exportData(p,u,req,res,json))return;
      if(p==='/api/garment-ai/status'&&req.method==='GET'){
        const actor=family.session(req);
        if(!actor||!family.local&&!actor.home)return json(res,403,{error:'请从小屋查看设置'});
        const scope=pref(actor.home);
        return json(res,200,{...ai.enabled(scope),intake:ai.intake(scope),revision:ai.revision(scope)});
      }
      if(p.startsWith('/api/cdn/')&&await cdn.handle(p,req,res,body,json))return;
      if(await ai.handle(p,req,res,body,json))return;
      if(await family.handle(p,req,res,body,json))return;
      if(await media.handle(p,req,res,body,json))return;
      if(await model.handle(p,req,res,body,json))return;
      if(await lookup.handle(p,req,res,body,json))return;
      let scope='', access;
      const bookConfirm=/^\/api\/books\/drafts\/([a-zA-Z0-9_-]{1,100})\/(confirm|receipt)$/.exec(p);
      const setMembers=/^\/api\/books\/sets\/([a-zA-Z0-9_-]{1,100})\/members$/.exec(p);
      if(bookConfirm||setMembers||p==='/api/records'||p.startsWith('/api/records/')){
        access=family.session(req);
        if(!family.local&&!access?.home)return json(res,access?403:401,{error:access?'请先建立或加入小屋':'请先登录'});
        scope=pref(access?.home);
        if(!['GET','HEAD'].includes(req.method)&&(!['admin','editor'].includes(access?.role)||p.startsWith('/api/records/settings/')&&access.role!=='admin'))return json(res,403,{error:'当前角色没有编辑权限'});
      }
      const childWriteScope=()=>{
        if(family.local)return req.headers['x-he-record-scope']==null;
        const current=family.session(req),expected=req.headers['x-he-record-scope'];
        return !!current?.home&&pref(current.home)===scope&&['admin','editor'].includes(current.role)&&
          (expected==null||expected===JSON.stringify([current.id,current.home,current.role]));
      };
      if(p==='/api/records/child/preferences'&&req.method==='GET'){
        if(!['admin','editor'].includes(access?.role)||!childWriteScope()||!family.local&&req.headers['x-he-record-scope']==null)
          return json(res,403,{error:'小屋或当前编辑身份已变更'});
        const row=stored(scope,'settings','home'),profile=childProfile(row),values=workingPreferences(row||{});
        delete values._rev;
        if(family.local)values.demo=row?.demo!==false;
        return json(res,200,{childId:profile.id,revision:profile.revision,values});
      }
      if(p==='/api/records/child/preferences'&&req.method==='POST'){
        const input=await body(req),fields=childPreferences(input,{local:family.local});
        if(!fields)return json(res,422,{error:'请核对城市、阅读预算和提醒数值。'});
        if(!childWriteScope())return json(res,403,{error:'小屋或当前编辑身份已变更，请重新打开偏好后核对。'});
        const existing=stored(scope,'settings','home'),profile=childProfile(existing);
        if(input.childId!==profile.id)return json(res,404,{error:'未找到当前孩子'});
        if(input.revision!==profile.revision)return json(res,409,{error:'设置已被更新，请刷新核对后再保存。'});
        const next={...existing,...fields,id:'home',_rev:profile.revision+1};
        put.run(scope+'settings','home',JSON.stringify(next),new Date().toISOString());
        return json(res,200,next);
      }
      if(p==='/api/records/child/profile'&&['GET','POST'].includes(req.method)){
        const prior=stored(scope,'settings','home'),profile=childProfile(prior);
        if(req.method==='GET'){
          const scopeHeader=req.headers['x-he-measurement-scope'];
          if(scopeHeader!=null&&(scopeHeader!==JSON.stringify([mode,access?.id,family.local?null:access?.home,profile.id])||!['admin','editor'].includes(access?.role)))
            return json(res,403,{error:'小屋、宝宝或编辑权限已变更'});
          return json(res,200,access?.role==='viewer'?{id:profile.id,nickname:profile.nickname}:profile);
        }
        const input=await body(req);
        if(!childWriteScope())return json(res,403,{error:'小屋或当前编辑身份已变更，请重新打开宝宝资料后核对。'});
        const latest=stored(scope,'settings','home'),before=childProfile(latest);
        if(input?.childId!==currentChildId(latest))return json(res,404,{error:'未找到当前孩子'});
        const correction=input.action==='measurement-revise',isMeasurement=input.action==='measurement'||correction;
        const measurement=isMeasurement?measurementInput(input):null;
        if(isMeasurement&&!measurement)return json(res,422,{error:'请核对日期和测量数值，至少填写一项'});
        if(measurement){
          const saved=before.history.find(x=>x.id===measurement.id);
          if(correction&&!saved)return json(res,404,{error:'没有找到这条测量，未修改任何记录'});
          if(saved&&JSON.stringify(saved)===JSON.stringify(measurement))return json(res,200,before);
          if(saved&&!correction)return json(res,409,{error:'这条测量已变化，请刷新后再试'});
        }
        if(!Number.isInteger(input.revision)||input.revision!==before.revision)return json(res,409,{error:'这份宝宝资料已更新，请刷新核对后再保存'});
        const fields=input.action==='profile'?profilePatch(input):null;
        if(input.action==='profile'&&!fields||!fields&&!measurement)return json(res,422,{error:'请核对昵称、出生月份和头像'});
        if(fields&&fields.birth!==before.birth&&before.history.some(x=>isoDate(x?.date)&&x.date.slice(0,7)<fields.birth))
          return json(res,422,{error:'有测量日期早于新出生月份，请先更正测量；未删除历史'});
        if(measurement&&(!correction&&before.history.length>=2000||before.birth&&measurement.date.slice(0,7)<before.birth))
          return json(res,422,{error:'测量日期不能早于出生月份，最多可保存 2000 条'});
        const base={...latest,id:'home',_rev:before.revision+1,childProfileManaged:true};
        const next=fields?{...base,...fields}:{...base,measurements:correction?before.history.map(x=>x.id===measurement.id?measurement:x):[measurement,...before.history]};
        put.run(scope+'settings','home',JSON.stringify(next),new Date().toISOString());
        return json(res,200,childProfile(next));
      }
      if(p==='/api/records/purchases/backfill'&&req.method==='POST'){
        if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'必须使用 JSON'});
        const input=await body(req),key=input?.intent;
        const rows=Array.isArray(input?.rows)&&input.rows.length<=priceBatchLimit?input.rows.map(backfillInput):null;
        if(!backfillId(key)||!rows?.length||rows.some(x=>!x)||new Set(rows.map(x=>backfillKey(x.kind,x.id))).size!==rows.length)
          return json(res,422,{error:'请核对所选条目、实付金额和购买日期。每次最多 '+priceBatchLimit+' 条。'});
        if(!childWriteScope())return json(res,403,{error:'登录账号、小屋或角色已变化，请重新加载。'});
        const signature=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
        const saved=backfillReceipt.get(scope,key);
        if(saved){
          if(signature!==saved.signature)return json(res,409,{error:'这次操作内容已变化，请刷新并核对待补记录。'});
          const ids=JSON.parse(saved.ids);
          return json(res,200,{ids,rows:ids.map(id=>stored(scope,'purchases',id)).filter(Boolean),created:saved.created,replayed:true});
        }
        const settings=homeSettings(scope),inv=(kind,id)=>purchaseInventory(scope,kind,id);
        const demo=family.local&&settings.demo!==false?demoPurchaseRows(todayInHouse()):[];
        const error=(code,message)=>{throw Object.assign(Error(message),{backfillStatus:code});};
        const at=new Date().toISOString(),results=[];let count=0;
        db.exec('BEGIN IMMEDIATE');
        try{
          const ownedSets=registeredSetMembers(exact.all(scope+'books').map(r=>JSON.parse(r.data)));
          for(const row of rows){
            const payment=row.gift===true||row.amount!==undefined;
            let next,old;
            if(row.kind==='purchases'){
              const live=stored(scope,'purchases',row.id);
              old=live||demo.find(x=>x.id===row.id);
              if(!old||old.deleted||old.archived||(live?live._rev??1:0)!==row.rev||
                 payment&&!priceGap(old)||row.date&&!dateGap(old))
                error(409,'所选购买已变化或已补齐，本批未保存。请读取最新记录。');
              next={...old,...(payment?{gift:!!row.gift,amount:row.amount??null,source:row.gift?'礼物':'购买'}:{}),...(row.date?{date:row.date}:{}),_rev:row.rev+1};
            }else{
              const item=inv(row.kind,row.id);
              if(!item||item.demo||item.deleted||item.archived||recordRevision(item)!==row.rev||
                 row.kind==='books'&&ownedSets.has(row.id))
                error(409,'所选物品已变化，或已归属套装，本批未保存。请重新核对。');
              const id='fill-'+createHash('sha256').update(key+'|'+backfillKey(row.kind,row.id)).digest('hex').slice(0,40);
              if(stored(scope,'purchases',id)||getPurchaseCreation.get(scope,id))error(409,'该购买已经处理，本批未保存。');
              next={id,_rev:1,name:item.name,category:purchaseKinds[row.kind],source:row.gift?'礼物':'购买',gift:!!row.gift,amount:row.amount??null,
                date:row.date||'',channel:'',notes:'',discountNote:'',beneficiary:'child',beneficiaryChildId:purchaseChildId(settings),
                lines:[{kind:row.kind,id:row.id,amount:row.amount??null}]};
              const issue=purchaseOrder(next,null,inv,settings);
              if(issue)error(422,issue);
              if(purchaseDuplicate(scope,next,id,inv,null))error(409,'已有对应的购买或套装记录，本批未保存。请核对原记录。');
              addPurchaseCreation.run(scope,id,signature);
              count++;
            }
            const issue=validatePurchase(next,old)||refundIssue(next);
            if(issue)error(422,issue);
            put.run(scope+'purchases',next.id,JSON.stringify(next),at);results.push(next);
          }
          saveBackfillReceipt.run(scope,key,signature,JSON.stringify(results.map(x=>x.id)),count);
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');if(e.backfillStatus)return json(res,e.backfillStatus,{error:e.message});throw e;}
        return json(res,200,{ids:results.map(x=>x.id),rows:results,created:count});
      }
      const refundRoute=/^\/api\/records\/purchases\/([a-zA-Z0-9_-]{1,100})\/refunds\/([a-zA-Z0-9_-]{1,64})$/.exec(p);
      if(refundRoute&&req.method==='GET'){
        const expected=JSON.stringify([mode,access?.id,family.local?null:access?.home]);
        if(req.headers['x-he-capture-scope']!==expected||!['admin','editor'].includes(access?.role))
          return json(res,403,{error:'小屋会话或编辑权限已变更'});
        const [,id,key]=refundRoute,row=stored(scope,'purchases',id);
        const purchase=row&&!row.deleted&&!row.archived?row:null;
        const refund=purchase?refundHistory(purchase).find(r=>r.key===key):null;
        return json(res,200,{purchase,found:!!refund,neverCreated:!!purchase&&!refund&&!getRefundCreation.get(scope,id,key)});
      }
      if(refundRoute&&['PUT','DELETE'].includes(req.method)){
        const [,id,key]=refundRoute,expected=req.headers['if-match'];
        if(!/^"\d+"$/.test(expected||''))return json(res,428,{error:'请先读取最新购买记录。'});
        const deleting=req.method==='DELETE';
        if(!deleting&&!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'必须使用 JSON'});
        const input=deleting?null:await body(req);
        if(!childWriteScope())return json(res,403,{error:'登录账号、小屋或角色已变化，请重新加载。'});
        const saved=stored(scope,'purchases',id);
        const old=saved||family.local&&homeSettings(scope).demo!==false&&demoPurchaseRows(todayInHouse()).find(x=>x.id===id);
        if(!old||old.deleted||old.archived)return json(res,404,{error:'这笔购买已不存在或归档。'});
        const rev=saved?(saved._rev||1):0,rows=refundHistory(old),current=rows.find(r=>r.key===key);
        let row,signature;
        if(!deleting){
          if(!input||!isCents(input.amount)||input.amount<=0||!isoDate(input.date)||typeof input.reason!=='string'||input.reason.length>200||
            input.lineId!==null&&(typeof input.lineId!=='string'||!/^(books|garments):[-\w]{1,100}$/.test(input.lineId)))
            return json(res,422,{error:'请输入有效的退款金额、实际日期和原因（最多 200 字）。'});
          if(input.lineId===null&&old.lines?.length&&current?.lineId!==null)
            return json(res,422,{error:'请选择已有实付分摊的购买行。'});
          row={key,lineId:input.lineId,amount:input.amount,date:input.date,reason:input.reason.trim()};
          signature=createHash('sha256').update(JSON.stringify(row)).digest('hex');
          if(input.intent==='new'){
            const receipt=getRefundCreation.get(scope,id,key);
            if(receipt){
              if(receipt.signature===signature&&current&&JSON.stringify(current)===JSON.stringify(row))return json(res,200,old);
              return json(res,409,{error:'这笔退款已处理，请核对历史，不会重复新增。'});
            }
            if(current||key==='legacy')return json(res,409,{error:'退款编号已使用，打开退款历史核对。'});
          }else if(input.intent!=='edit'||!current)return json(res,404,{error:'找不到要更正的退款。'});
        }
        if(expected!==`"${rev}"`)return json(res,409,{error:'购买或退款已在别处更新，重新读取后再核对。'});
        if(deleting&&!current)return json(res,404,{error:'这笔退款已不存在。'});
        if(!deleting&&!current&&rows.length>=refundLimit)return json(res,422,{error:'此订单已达到退款记录上限。'});
        const rest=rows.filter(r=>r.key!==key),next=deleting?rest:[...rest,row];
        const issue=refundIssue(old,next);
        if(issue)return json(res,422,{error:issue});
        const x={...old,refunds:next,_rev:rev+1};
        delete x.refund;delete x.refundDate;
        const write=()=>put.run(scope+'purchases',id,JSON.stringify(x),new Date().toISOString());
        if(!deleting&&input.intent==='new'){
          db.exec('BEGIN IMMEDIATE');
          try{write();addRefundCreation.run(scope,id,key,signature);db.exec('COMMIT');}
          catch(e){db.exec('ROLLBACK');throw e;}
        }else write();
        return json(res,200,x);
      }
      if(setMembers&&req.method==='PATCH'){
        const expected=req.headers['if-match'];
        if(typeof expected!=='string')return json(res,428,{error:'请先读取最新套装册目'});
        if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'必须使用 JSON'});
        const command=await body(req),id=setMembers[1],current=family.session(req);
        if(pref(current?.home)!==scope||!['admin','editor'].includes(current?.role))return json(res,403,{error:'小屋编辑权限已变更'});
        const demo=family.local&&JSON.parse(get.get(scope+'settings','home')?.data||'{}').demo!==false;
        const readBook=bid=>{const row=get.get(scope+'books',bid);return row?JSON.parse(row.data):demo?demoBook(bid):null;};
        db.exec('BEGIN IMMEDIATE');
        try{
          const set=readBook(id);
          if(!set||set.format!=='set'||set.archived||set.deleted)throw Object.assign(Error('没有可编辑的套装'),{code:404});
          const revision=set._rev??(set.demo?0:1);
          if(expected!=='"'+revision+'"')throw Object.assign(Error('另一页已修改套装，请读取最新册目再操作'),{code:409});
          const members=editSetMember(set,command,bid=>{const b=readBook(bid);return !set.demo&&b?.demo?null:b;});
          const next={...set,members,_rev:revision+1};
          put.run(scope+'books',id,JSON.stringify(next),new Date().toISOString());
          db.exec('COMMIT');
          return json(res,200,next);
        }catch(e){db.exec('ROLLBACK');throw e;}
      }
      if(bookConfirm&&req.method==='POST'){
        if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'必须使用 JSON'});
        const x=await body(req),id=bookConfirm[1];
        if(!x||typeof x!=='object'||Array.isArray(x)||!Number.isSafeInteger(x.revision)||x.revision<1)return json(res,400,{error:'请重新打开图书草稿'});
        const current=family.session(req),expected=req.headers['x-he-record-scope'];
        if(pref(current?.home)!==scope||!['admin','editor'].includes(current?.role)||
           expected!=null&&(family.local||!current.home||expected!==JSON.stringify([current.id,current.home,current.role])))
          return json(res,403,{error:'小屋编辑权限已变更'});
        const fail=(code,message,data={})=>{throw Object.assign(Error(message),{code,bookData:data});};
        const read=(k,i)=>{const row=get.get(scope+k,i);return row?JSON.parse(row.data):null;};
        if(!x.fields||typeof x.fields!=='object'||Array.isArray(x.fields))return json(res,400,{error:'请填写书目信息'});
        const fields=readBookEditor(x.fields),purchase=bookEditorPurchase(x.purchase,id.length<=80?id:createHash('sha256').update(id).digest('hex'),fields.name);
        if(purchase)purchase.bookId=id;
        const signature=createHash('sha256').update(JSON.stringify([x.revision,fields,x.members??[],purchase,...(x.useOriginal===true?['original']:[])])).digest('hex');
        const readConfirmation=()=>db.prepare('SELECT signature FROM book_confirmations WHERE scope=? AND id=?').get(scope,id);
        if(bookConfirm[2]==='receipt'){
          // Check the exact previous intent; this branch cannot enter the write transaction.
          const receipt=readConfirmation(),book=read('books',id);
          if(receipt?.signature!==signature||read('drafts',id)||!book||book.archived||book.deleted)
            return json(res,409,{error:'暂未核对到这次入库',reason:'unverified'});
          const paid=purchase&&read('purchases',purchase.id);
          return json(res,200,{book,purchase:paid?.bookId===id?paid:undefined,replayed:true});
        }
        let result;
        db.exec('BEGIN IMMEDIATE');
        try{
          const receipt=readConfirmation();
          const draft=read('drafts',id),already=read('books',id);
          if(receipt){
            if(receipt.signature!==signature||draft||!already||already.deleted)fail(409,'这个草稿已经确认，请从书架核对', {reason:'confirmed'});
            result={book:already,replayed:true};
          }else{
            if(!draft||draft.deleted||draft.archived||draft.kind!=='books'||(draft._rev??1)!==x.revision)
              fail(409,'草稿已在别处修改，请读回最新内容再确认',{reason:'revision'});
            if(already)fail(409,'已有同编号的图书，请先核对书架');
            if((draft.chosenFrom||draft.editionId||draft.wishlistId)&&fields.isbn!==isbnKey(draft.isbn))
              fail(422,'请先更正 ISBN 或补拍，再确认当前书目');
            const holdings=exact.all(scope+'books').map(r=>JSON.parse(r.data)).filter(b=>b.id!==id&&!b.archived&&!b.deleted);
            const members=bookEditorMembers(x.members,bid=>read('books',bid),fields,id);
            const duplicates=candidates(holdings,fields).filter(c=>c.rank>=2);
            if(duplicates.length){
              const token=createHash('sha256').update(JSON.stringify([scope,id,signature,members,duplicates.map(c=>[c.book.id,c.book._rev??1,c.type,c.member?.name||'']).sort()])).digest('hex');
              if(x.duplicate!==token)fail(409,'书架已有可能相同的图书',{reason:'duplicate',token,count:duplicates.length,name:duplicates[0].book.name});
            }
            const w=draft.wishlistId&&read('wishlist',draft.wishlistId);
            if(draft.wishlistId&&(!w||w.deleted||w.archived||w.ownedId&&w.ownedId!==id||w.status==='已购买'&&w.ownedId!==id))
              fail(409,'关联的想读记录已变更，未登记图书或支出。请先核对想读清单。',{reason:'wishlist'});
            if(purchase&&(read('purchases',purchase.id)||purchaseDuplicate(scope,purchase,purchase.id,(k,bid)=>bid===id&&k==='books'?{...fields,members}:read(k,bid))))fail(409,'这册或套装册目已有购买记录');
            if(purchase){const problem=validatePurchase(purchase,null);if(problem)fail(422,problem);}
            const photos=Object.fromEntries(bookMediaFields.filter(k=>typeof draft[k]==='string'&&draft[k]).map(k=>[k,draft[k]]));
            if(x.useOriginal===true){
              if(!draft.bookOriginal)fail(409,'原封面已变化，请刷新后重新核对');
              media.checkPhotos(scope,draft);
              photos.photo=draft.bookOriginal;
            }
            const book={...fields,...photos,...bookStates(null,{...fields,inventoryStatus:bookEditorInventory(null,fields)}),members,id,_rev:1};
            if(draft.editionId)book.editionId=draft.editionId;
            media.checkPhotos(scope,book);
            const at=new Date().toISOString(),write=(k,record)=>put.run(scope+k,record.id,JSON.stringify(record),at);
            write('books',book);
            let wish;
            if(w){wish={...w,ownedId:id,status:'已购买',_rev:(w._rev??1)+1};delete wish.deferred;write('wishlist',wish);}
            if(purchase){purchase._rev=1;write('purchases',purchase);}
            del.run(scope+'drafts',id);
            db.prepare('INSERT INTO book_confirmations(scope,id,signature) VALUES (?,?,?)').run(scope,id,signature);
            media.checkJobs(scope,'drafts',id);
            result={book,purchase,wish};
          }
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');if(e.bookData)return json(res,e.code,{error:e.message,...e.bookData});throw e;}
        return json(res,200,result);
      }
      if(p==='/api/records' && req.method==='GET'){
        const expectedScope=req.headers['x-he-record-scope'];
        if(expectedScope!=null&&(family.local||!access?.home||expectedScope!==JSON.stringify([access.id,access.home,access.role])))
          return json(res,409,{error:'登录账号、小屋或角色已变化，请重新加载。'});
        const joinScope=req.headers['x-he-invite-join-scope'];
        if(joinScope!=null&&(family.local||!access?.home||joinScope!==JSON.stringify([access.id,access.home])))
          return json(res,409,{error:'登录账号或小屋已变化，请重新核对邀请。'});
        const cleanupScope=req.headers['x-he-cleanup-scope'];
        if(cleanupScope!=null&&(access?.role!=='admin'||cleanupScope!==JSON.stringify([access?.id,family.local?null:access?.home])))
          return json(res,403,{error:'小屋会话或管理员权限已变更'});
        const persisted=all.all(scope+'%',scope);
        const records=persisted.reduce((o,row)=>{(o[row.kind.slice(scope.length)]??=[]).push(JSON.parse(row.data));return o;},{});
        if(records.garments)records.garments=records.garments.map(g=>model.project(scope,g));
        if(access?.role==='viewer')for(const k of ['drafts','purchases','settings','observations'])delete records[k];
        else if(records.drafts)records.draftLastSaved=Object.fromEntries(persisted.filter(row=>row.kind===scope+'drafts').map(row=>[row.id,row.updated]));
        if(!family.local&&access?.role!=='admin'){
          const child=homeSettings(scope);
          const preferences=access?.role==='editor'?workingPreferences(child):{};
          records.settings=[{id:'home',demo:false,household:access.name,nickname:child.nickname||'宝贝',...(child.childId?{childId:child.childId}:{}),...preferences}];
        }
        return json(res,200,records);
      }
      const m=/^\/api\/records\/([a-z]+)\/([a-zA-Z0-9_-]{1,100})$/.exec(p);
      if(m && kinds.has(m[1])){
        if(req.method==='GET'&&m[1]==='outfits'){
          const expected=JSON.stringify([mode,access?.id,family.local?null:access?.home]);
          if(req.headers['x-he-outfit-scope']!==expected||!['admin','editor'].includes(access?.role))
            return json(res,403,{error:'小屋会话或编辑权限已变更'});
          const token=outfitIntent(req);
          if(!token)return json(res,400,{error:'缺少本次搭配保存凭据'});
          const row=get.get(scope+'outfits',m[2]),receipt=getOutfitCreation.get(scope,m[2]);
          if(!row&&!receipt)return json(res,200,{outfit:null});
          if(receipt?.owner!==access.id||receipt?.token!==token||!liveOutfitReceipt(receipt,row))
            return json(res,409,{error:'这次保存无法核对，搭配可能已更改或删除，不会重新创建。请查看搭配收藏'});
          return json(res,200,{outfit:JSON.parse(row.data)});
        }
        if(req.method==='GET'&&['drafts','observations','garments','books','reading','editions','wear','weather','purchases','wishlist'].includes(m[1])){
          const expected=JSON.stringify([mode,access?.id,family.local?null:access?.home]);
          if(req.headers['x-he-capture-scope']!==expected||!['admin','editor'].includes(access?.role))
            return json(res,403,{error:'小屋会话或编辑权限已变更'});
          const row=get.get(scope+m[1],m[2]);
          if(m[1]==='garments'&&req.headers['x-he-garment-intent']!=null){
            const token=garmentIntent(req),receipt=getGarmentIntake.get(scope,m[2]);
            if(!token)return json(res,400,{error:'入库确认凭据无效'});
            if(!row&&!receipt)return json(res,200,{garment:null});
            if(!row||receipt?.owner!==access.id||receipt.token!==token||receipt.snapshot!==outfitDigest(row.data))
              return json(res,409,{error:'无法确认这次入库，衣物可能已变更。'});
          }
          const key={drafts:'draft',observations:'observation',garments:'garment',books:'book',reading:'reading',editions:'edition',wear:'wear',weather:'weather',purchases:'purchase',wishlist:'wishlist'}[m[1]];
          const record=row?JSON.parse(row.data):null;
          if(m[1]==='observations')return json(res,200,{observation:record,neverCreated:!row&&!getObservationCreation.get(scope,m[2])});
          if(m[1]==='reading')return json(res,200,{reading:record,neverCreated:!row&&!getReadingCreation.get(scope,m[2])});
          if(m[1]==='wear')return json(res,200,{wear:record,neverCreated:!row&&!getWearCreation.get(scope,m[2])});
          if(m[1]==='purchases')return json(res,200,{purchase:record,neverCreated:!row&&!getPurchaseCreation.get(scope,m[2])});
          if(m[1]==='drafts'&&row)res.setHeader('X-He-Draft-Saved-At',row.updated);
          return json(res,200,{[key]:record&&m[1]==='garments'?model.project(scope,record):record});
        }
        if(req.method==='DELETE'){
          const expectedScope=req.headers['x-he-record-scope'];
          if(expectedScope!=null&&(family.local||!access?.home||expectedScope!==JSON.stringify([access.id,access.home,access.role])))
            return json(res,403,{error:'登录账号、小屋或角色已变化，请重新加载。'});
          const expected=req.headers['if-match'];
          if(m[1]==='observations'){
            db.exec('BEGIN IMMEDIATE');
            try{
              const previous=get.get(scope+'observations',m[2]),revision=previous?(JSON.parse(previous.data)._rev||1):0;
              if(expected!=null&&expected!==`"${revision}"`){
                db.exec('ROLLBACK');return json(res,409,{error:'这条记录已在另一页面更新，请刷新后重试'});
              }
              // Remember the ID even for records first created before this feature.
              if(previous)rememberObservationCreation.run(scope,m[2]);
              del.run(scope+'observations',m[2]);
              db.exec('COMMIT');
            }catch(e){db.exec('ROLLBACK');throw e;}
            media.checkJobs(scope,'observations',m[2]);return json(res,200,{ok:true});
          }
          if(expected!=null){
            const previous=get.get(scope+m[1],m[2]),revision=previous?(JSON.parse(previous.data)._rev||1):0;
            if(expected!==`"${revision}"`)return json(res,409,{error:'这条记录已在另一页面更新，请刷新后重试'});
          }
          if(m[1]==='garments')invalidateGarmentIntake.run(scope,m[2]);
          del.run(scope+m[1],m[2]);if(m[1]==='garments')model.clear(scope,m[2]);media.checkJobs(scope,m[1],m[2]);return json(res,200,{ok:true});}
        const favoritePatch=m[1]==='outfits'&&req.method==='PATCH';
        if(req.method==='PUT'||favoritePatch){
          if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'必须使用 JSON'});
          const x=await body(req);if(!x||Array.isArray(x)||typeof x!=='object')return json(res,400,{error:'记录格式不正确'});
          if(!family.local){
            const current=family.session(req);
            if(pref(current?.home)!==scope||!['admin','editor'].includes(current?.role)||m[1]==='settings'&&current.role!=='admin')return json(res,403,{error:'家庭访问权限已变更，请重新打开页面'});
            const expected=req.headers['x-he-record-scope'];
            if(expected!=null&&expected!==JSON.stringify([current.id,current.home,current.role]))
              return json(res,403,{error:'登录账号、小屋或角色已变化，请重新加载。'});
          }
          if(m[1]==='garments'&&(Object.hasOwn(x,'previewJob')||Object.hasOwn(x,'previewDraftRev')))
            return json(res,200,publishGarment(req,scope,m[2],x));
          const previous=get.get(scope+m[1],m[2]);
          const revision=previous?(JSON.parse(previous.data)._rev||1):0;
          if(m[1]==='drafts'){
            const before=previous?JSON.parse(previous.data):null;
            const isClothing=kind=>kind==='garments'||kind==='garmentedit';
            const child=currentChildId(homeSettings(scope));
            if(isClothing(before?.kind)&&Object.hasOwn(before,'childId')){
              if(x.kind!==before.kind||before.childId!==child||Object.hasOwn(x,'childId')&&x.childId!==before.childId)
                return json(res,409,{error:'草稿属于另一位宝宝，未修改原草稿'});
              x.childId=before.childId;
            }else if(isClothing(x.kind)&&Object.hasOwn(x,'childId')){
              if(x.childId!==child)return json(res,409,{error:'宝宝资料已变化，未保存当前草稿'});
              if(before)delete x.childId; // Do not backfill a legacy draft from a later view.
            }
            if(x.kind==='garmentedit'&&Object.hasOwn(x,'childId')){
              const parent=typeof x.garmentId==='string'&&stored(scope,'garments',x.garmentId);
              if(!parent||parent.archived||parent.deleted||!garmentForChild(parent,child))
                return json(res,409,{error:'原衣物已有变化或已转交，未覆盖编辑草稿'});
            }
          }
          if(m[1]==='drafts'&&!previous&&x.kind==='books'&&x.wishlistId!=null){
            const savedWish=typeof x.wishlistId==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x.wishlistId)?get.get(scope+'wishlist',x.wishlistId):null;
            const w=savedWish?JSON.parse(savedWish.data):null;
            if(!w||w.deleted||w.archived||w.ownedId||w.status==='已购买'||w.deferred===true)return json(res,409,{error:'原收藏已更改，不能新建录入草稿'});
            if(exact.all(scope+'drafts').some(item=>{const d=JSON.parse(item.data);return d.kind==='books'&&d.wishlistId===x.wishlistId&&!d.deleted&&!d.archived;}))
              return json(res,409,{error:'已有这条收藏的录入草稿，请继续原草稿'});
          }
          if(m[1]==='drafts'&&x.catalogIntake===1){
            delete x.catalogIntake;
            if(!previous){
              const chosen=typeof x.editionId==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x.editionId)?get.get(scope+'editions',x.editionId):null;
              const e=chosen?JSON.parse(chosen.data):null;
              const linkedWish=x.wishlistId&&stored(scope,'wishlist',x.wishlistId);
              if(x.kind!=='books'||!e||e.deleted||e.archived||isbnKey(e.isbn)!==isbnKey(x.isbn)||e.name!==x.name)
                return json(res,409,{error:'馆外书目已变化，不能新建录入草稿'});
              if(x.wishlistId&&(!linkedWish||!catalogWishlistMatch(e,[linkedWish])))
                return json(res,409,{error:'馆外书目与关联收藏不匹配，未新建草稿'});
              if(e.photo)x.photo=e.photo;else delete x.photo;
              if(exact.all(scope+'drafts').some(item=>{const d=JSON.parse(item.data);return d.kind==='books'&&d.editionId===x.editionId&&!d.wishlistId&&!d.deleted&&!d.archived;}))
                return json(res,409,{error:'已有这条馆外书目的录入草稿，请继续原草稿'});
            }
          }
          const outfitForm=m[1]==='outfits'&&x.composer===1&&req.headers['if-match']==='"0"';
          const trackedOutfit=outfitForm&&x.outfitCreation===1;
          let outfitSignature,outfitToken;
          if(m[1]==='outfits'&&(trackedOutfit||!previous)){
            const receipt=getOutfitCreation.get(scope,m[2]);
            if(trackedOutfit){
              const expected=JSON.stringify([mode,access?.id,family.local?null:access?.home]);
              if(req.headers['x-he-outfit-scope']!==expected||!['admin','editor'].includes(access?.role))
                return json(res,403,{error:'小屋会话或编辑权限已变更'});
              outfitToken=outfitIntent(req);
              if(!outfitToken)return json(res,400,{error:'缺少本次搭配保存凭据'});
              const submitted=Object.keys(x).filter(k=>k!=='id'&&k!=='_rev').sort().map(k=>[k,x[k]]);
              outfitSignature=outfitDigest(JSON.stringify(submitted));
              if(receipt?.owner===access.id&&receipt.token===outfitToken&&receipt.signature===outfitSignature&&liveOutfitReceipt(receipt,previous))
                return json(res,200,JSON.parse(previous.data));
            }
            if(receipt)return json(res,409,{error:'这次保存已处理过，不会重新创建。请查看搭配收藏'});
          }
          const readingForm=m[1]==='reading'&&x.readingEntry===1;
          let readingValues, readingSignature, editionToCreate;
          if(readingForm){
            try{readingValues=readingInput(x);}catch(e){return json(res,422,{error:e.message});}
            if(x.growthTheme!=null&&x.growthTheme!==''&&x.growthTheme!=='inherit'&&!observationTheme(x.growthTheme))
              return json(res,422,{error:'请选择有效的成长主题'});
            const creating=req.headers['if-match']==='"0"';
            if(creating){
              readingSignature=createHash('sha256').update(JSON.stringify([readingValues,x.bookId||null,x.editionId||null,x.source||'',x.growthTheme??null,
                x.childId||null,x.editionName??'',x.editionIsbn??'',...Object.hasOwn(x,'viewedEdition')?[x.viewedEdition]:[]])).digest('hex');
              const receipt=getReadingCreation.get(scope,m[2]);
              if(receipt){
                if(receipt.signature===readingSignature&&previous&&revision===1)return json(res,200,JSON.parse(previous.data));
                return json(res,409,{error:'这次提交已处理过。请先查阅原记录，不会重复新增。'});
              }
            }
          }
          const purchaseForm=m[1]==='purchases'&&x.purchaseEntry===1;
          let purchaseSignature;
          if(purchaseForm){
            if(req.headers['if-match']==null)return json(res,428,{error:'请重新打开购买记录后再保存。'});
            if(req.headers['if-match']==='"0"'){
              purchaseSignature=createHash('sha256').update(JSON.stringify([x.name,x.category,x.source,x.amount,x.date,x.channel,x.notes,x.discountNote,
                x.beneficiary,x.beneficiaryChildId,Array.isArray(x.lines)?x.lines.map(l=>[l?.kind,l?.id,l?.amount]):null])).digest('hex');
              const receipt=getPurchaseCreation.get(scope,m[2]);
              if(receipt){
                if(receipt.signature===purchaseSignature&&previous&&revision===1)return json(res,200,JSON.parse(previous.data));
                return json(res,409,{error:'这笔提交已处理，请先核对原账目，不会重复新增。'});
              }
            }
          }
          const wearForm=m[1]==='wear'&&x.wearEntry===1;
          let wearSignature;
          if(m[1]==='wear'){
            const creating=wearForm&&req.headers['if-match']==='"0"';
            const receipt=(creating||!previous)&&getWearCreation.get(scope,m[2]);
            if(creating){
              // Bind the receipt to the account, household, record ID, and the exact submitted intent.
              const submitted=Object.keys(x).filter(k=>k!=='id'&&k!=='_rev').sort().map(k=>[k,x[k]]);
              wearSignature=createHash('sha256').update(JSON.stringify([access.id,submitted])).digest('hex');
              if(receipt?.signature===wearSignature&&revision===1)return json(res,200,JSON.parse(previous.data));
            }
            if(receipt)return json(res,409,{error:'这次提交已处理过，请从穿着列表核对原记录，不会重复新增'});
          }
          if(req.headers['if-match']!=null && req.headers['if-match']!==`"${revision}"`)return json(res,409,{error:'这条记录已在另一页面更新，请刷新后重试'});
          if(favoritePatch){
            if(!previous)return json(res,404,{error:'搭配已不存在'});
            const current=JSON.parse(previous.data);
            if(current.deleted||current.archived)return json(res,404,{error:'搭配已不在收藏列表'});
            if(req.headers['if-match']==null)return json(res,428,{error:'请刷新搭配后再修改收藏'});
            if(typeof x.favorite!=='boolean'||Object.keys(x).length!==1)return json(res,400,{error:'请指定是否收藏'});
            if(current.favorite===x.favorite)return json(res,200,current);
            const next={...current,id:m[2],favorite:x.favorite,_rev:revision+1};
            updateFavorite.run(JSON.stringify(next),scope+m[1],m[2]);
            return json(res,200,next);
          }
          if(m[1]==='weather'&&x.manualEntry===1){
            if(req.headers['if-match']==null)return json(res,428,{error:'请加载最新天气后重试'});
            const today=localWeatherDay(),previousWeather=previous?JSON.parse(previous.data):null;
            let w;
            try{w=weatherInput(x,today);}catch(e){return json(res,400,{error:e.message});}
            if(typeof x.date!=='string'||weatherKind(w,today)!==m[2])return json(res,400,{error:'请为当天或未来的计划填写对应天气'});
            const unchanged=previousWeather&&['date','city','temp','rain'].every(k=>previousWeather[k]===w[k]);
            const now=new Date().toISOString(),next={...w,id:m[2],kind:m[2]==='plan'?'assumption':'actual',updated:today,
                recordedAt:unchanged&&previousWeather.recordedAt||now,_rev:revision+1};
            put.run(scope+'weather',m[2],JSON.stringify(next),now);
            return json(res,200,next);
          }
          if(m[1]==='outfits'&&x.composer===1){
            const prior=previous?JSON.parse(previous.data):null;
            if(prior?.archived||prior?.deleted)return json(res,404,{error:'这套搭配已不在列表，不会覆盖旧记录'});
            if(req.headers['if-match']==null)return json(res,428,{error:'请刷新搭配后重试'});
            const record=(kind,id)=>{const hit=get.get(scope+kind,id);return hit?JSON.parse(hit.data):null;};
            const settings=record('settings','home'),demo=family.local&&settings?.demo!==false;
            const originalChild=currentChildId(settings),child=prior?(prior.childId||originalChild):childForNewRecord(settings,x);
            if(!prior&&!child)return json(res,409,{error:'宝宝资料已变化，请重新打开搭配后再保存。'});
            let weather;
            if(!prior&&x.weatherRev!=null){
              const weatherId=x.weatherId??'home';
              weather=['home','plan'].includes(weatherId)?record('weather',weatherId):null;
              if(!weather||(weather._rev??1)!==x.weatherRev||weatherKind(weather,localWeatherDay())!==weatherId)
                return json(res,422,{error:'天气条件已变化。清除天气关联后可手动保存，或重新从天气页选搭配'});
            }
            const result=composeOutfit(prior,x,id=>{
              const row=record('garments',id);
              const item=row&&!row.deleted?row:!row&&demo?demoGarment(id):null;
              return garmentForChild(item,child,originalChild)?item:null;
            },weather);
            if(!result.row)return json(res,result.status,{error:result.error});
            const next={...result.row,...(!prior?{childId:child}:{}),id:m[2],_rev:revision+1},serialized=JSON.stringify(next);
            if(trackedOutfit){
              db.exec('BEGIN');
              try{
                put.run(scope+m[1],m[2],serialized,new Date().toISOString());
                addOutfitCreation.run(scope,m[2],access.id,outfitToken,outfitSignature,outfitDigest(serialized));
                db.exec('COMMIT');
              }catch(e){db.exec('ROLLBACK');throw e;}
            }else put.run(scope+m[1],m[2],serialized,new Date().toISOString());
            return json(res,200,next);
          }
          if(m[1]==='settings'&&m[2]==='home'){
            const existing=previous?JSON.parse(previous.data):null;
            for(const key of ['measurements','childProfileManaged']){delete x[key];if(Object.hasOwn(existing||{},key))x[key]=existing[key];}
            if(existing?.childProfileManaged)for(const key of ['nickname','birth','avatarPreset','height','weight','childId']){
              delete x[key];if(Object.hasOwn(existing,key))x[key]=existing[key];
            }
            if(!family.local){x.household=access.name;x.demo=false;}
            else if(access.name&&typeof x.household==='string'&&x.household.trim()){
              x.household=x.household.trim().slice(0,40);
              db.prepare('UPDATE homes SET name=? WHERE id=?').run(x.household,access.id);
            }
          }
          let intakeToken;
          if(m[1]==='garments'){
            delete x.modelVersion;
            const old=previous?JSON.parse(previous.data):null;
            if(old){
              if(Object.hasOwn(old,'assignedChildId'))x.assignedChildId=old.assignedChildId;
              else delete x.assignedChildId;
            }
            if(req.headers['x-he-garment-intent']!=null){
              const expected=JSON.stringify([mode,access?.id,family.local?null:access?.home]);
              if(req.headers['x-he-capture-scope']!==expected||!['admin','editor'].includes(access?.role))
                return json(res,403,{error:'小屋会话或编辑权限已变更'});
              intakeToken=garmentIntent(req);
              if(req.headers['if-match']!=='"0"'||!intakeToken)return json(res,400,{error:'入库确认凭据无效'});
              if(getGarmentIntake.get(scope,m[2]))return json(res,409,{error:'本次入库已处理，请核对原衣物。'});
              const child=childForNewRecord(homeSettings(scope),x,'assignedChildId');
              if(!child)return json(res,409,{error:'宝宝资料已变化。草稿仍保留，请重新打开衣物录入后确认。'});
              const draft=stored(scope,'drafts',m[2]);
              if(draft?.kind==='garments'&&Object.hasOwn(draft,'childId')&&draft.childId!==child)
                return json(res,409,{error:'这份草稿属于另一位宝宝，未确认入库。'});
              x.assignedChildId=child;
            }
          }
          if(m[1]==='editions'){
            const name=typeof x.name==='string'?x.name.trim().slice(0,160):'',key=isbnKey(x.isbn);
            if(!name||x.isbn&&!key||key&&m[2]!=='edition-'+key)return json(res,400,{error:'书目缺少名称或有效 ISBN'});
            x.name=name;x.isbn=key;
            if(x.referencePrice!=null&&(!Number.isSafeInteger(x.referencePrice)||x.referencePrice<0||x.referencePrice>999999999))return json(res,400,{error:'参考价格格式不正确'});
            try{lookup.stamp(x,previous?JSON.parse(previous.data):null,access);}catch(e){return json(res,409,{error:e.message});}
          }
          if(m[1]==='reading'){
            const old=previous?JSON.parse(previous.data):null;
            delete x.readingEntry;
            if(readingForm){
              Object.assign(x,readingValues);
              if(x.growthTheme==='inherit')delete x.growthTheme;
              if(x.bookId&&x.editionId)return json(res,422,{error:'请选择自有副本或馆外书目，不可同时关联'});
              const canAddEdition=Object.values(readingSources).slice(1).includes(x.source)&&!x.editionId&&!x.bookId;
              if(canAddEdition){
                const title=typeof x.editionName==='string'?x.editionName.trim():'',raw=x.editionIsbn??'',isbn=isbnKey(raw);
                if(!title||title.length>160||typeof raw!=='string'||raw.trim()&&!isbn)return json(res,422,{error:'请填写馆外书名，ISBN 可以留空'});
                const id=isbn?'edition-'+isbn:'reading-edition-'+createHash('sha256').update(m[2]).digest('hex').slice(0,32);
                const existing=get.get(scope+'editions',id);
                if(!existing)editionToCreate={id,name:title,isbn,_rev:1,sourceLabel:'手动登记书目'};
                x.editionId=id;
              }
              if(!x.bookId&&!x.editionId)return json(res,422,{error:'请选择这次阅读的图书'});
              if(!x.editionId&&x.source&&x.source!==readingSources.owned)return json(res,422,{error:'馆外来源不可关联家中副本'});
            }
            delete x.editionName;delete x.editionIsbn;
            if(old&&!Object.hasOwn(x,'editionId')&&!Object.hasOwn(x,'bookId')){
              if(Object.hasOwn(old,'bookId'))x.bookId=old.bookId;
              if(Object.hasOwn(old,'editionId'))x.editionId=old.editionId;
              if(old.source&&!x.source)x.source=old.source;
            }
            const outside=!!x.editionId;
            const same=!!old&&(old.editionId||null)===(x.editionId||null)&&(outside||(old.bookId||null)===(x.bookId||null));
            if(old){if(Object.hasOwn(old,'childId'))x.childId=old.childId;else delete x.childId;}
            else if(readingForm){
              const child=childForNewRecord(homeSettings(scope),x);
              if(!child)
                return json(res,409,{error:'宝宝资料已变化，请重新打开共读记录后再保存。'});
              x.childId=child;
            }
            const kind=outside?'editions':'books', id=outside?x.editionId:x.bookId;
            const row=id&&get.get(scope+kind,String(id));
            const options=get.get(scope+'settings','home');
            const target=row?JSON.parse(row.data):outside?editionToCreate:family.local&&(!options||JSON.parse(options.data).demo!==false)?demoBook(id):null;
            if(outside&&!Object.values(readingSources).slice(1).includes(x.source))return json(res,409,{error:'请选择馆外共读来源'});
            if(!same&&(outside||readingForm||old)&&(!target||target.deleted||target.archived||target.format==='set'))
              return json(res,409,{error:'图书或书目已不可选，请返回后重新选择'});
            // Bind a new association to the exact version the current form displayed.
            // Unrelated edits to the source copy do not invalidate that version.
            const shown=x.viewedEdition;
            delete x.viewedEdition;
            if(readingForm&&!same&&target&&!editionToCreate&&shown!==undefined&&shown!==readingEditionKey(target))
              return json(res,409,{error:'所选图书版次已更新，未保存共读。请核对新版次后再保存。',reason:'reading-edition-changed',
                edition:{key:readingEditionKey(target),label:readingEditionLabel(target)}});
            const snap=same?old:target&&!target.deleted&&!target.archived&&target.format!=='set'?target:null;
            if(snap){for(const k of ['name','tag','isbn'])delete x[k];Object.assign(x,readingSnapshot(snap));}
            if(outside)x.bookId=null;
            if(readingForm||old)delete x.demo;
            if(editionToCreate||readingSignature){
              media.checkPhotos(scope,x);
              x.id=m[2];x._rev=revision+1;const at=new Date().toISOString();
              db.exec('BEGIN');
              try{
                if(editionToCreate)put.run(scope+'editions',editionToCreate.id,JSON.stringify(editionToCreate),at);
                put.run(scope+'reading',x.id,JSON.stringify(x),at);
                if(readingSignature)addReadingCreation.run(scope,x.id,readingSignature);
                db.exec('COMMIT');
              }catch(e){db.exec('ROLLBACK');throw e;}
              return json(res,200,x);
            }
          }
          if(m[1]==='wear'){
            const old=previous?JSON.parse(previous.data):null,form=wearForm;
            const record=(kind,id)=>{const hit=get.get(scope+kind,id);return hit?JSON.parse(hit.data):null;};
            const key=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
            const settings=record('settings','home'),originalChild=currentChildId(settings);
            const demo=family.local&&settings?.demo!==false;
            let wearer=old?.childId||originalChild;
            const getGarment=id=>{
              const g=record('garments',id);
              const available=g&&!g.deleted&&!g.archived?g:!g&&demo?demoGarment(id):null;
              return !form||garmentForChild(available,wearer,originalChild)?available:null;
            };
            if(old){
              for(const k of ['childId','garmentIds','items','sourceOutfitId','sourceOutfitName','laundryGarmentIds']){
                if(Object.hasOwn(old,k))x[k]=old[k];else delete x[k];
              }
              if(form&&req.headers['if-match']==null)return json(res,428,{error:'请刷新穿着记录后再修改'});
              if(form&&Object.hasOwn(x,'sourceOutfitId')&&!x.sourceOutfitId)delete x.sourceOutfitId;
            }else{
              delete x.laundryGarmentIds;
              if(form){
               const child=childForNewRecord(settings,x);
               if(!child)
                return json(res,409,{error:'宝宝资料已变化，请重新打开穿着记录后再保存。'});
               x.childId=wearer=child;
              }
              if(x.sourceOutfitId){
                const src=key(x.sourceOutfitId)&&record('outfits',x.sourceOutfitId);
                if(!src||src.archived||src.deleted)return json(res,409,{error:'来源搭配已不在当前小屋，请返回后重新选择'});
                if(form&&Object.hasOwn(src,'childId')&&src.childId!==wearer)
                  return json(res,409,{error:'这套搭配属于其他宝宝，请从当前宝宝的衣柜选择'});
                x.sourceOutfitName=String(src.name||'未命名搭配').slice(0,80);
              }else{delete x.sourceOutfitId;delete x.sourceOutfitName;}
            }
            if(form||!old&&x.sourceOutfitId){
              const d=x.date,utc=typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)?new Date(d+'T00:00:00Z'):null;
              if(typeof x.name!=='string'||!x.name.trim()||x.name.trim().length>80||!utc||!Number.isFinite(utc.valueOf())||utc.toISOString().slice(0,10)!==d)
                return json(res,422,{error:'请填写有效日期及穿着标题（80 字以内）'});
              const localDay=todayInHouse();
              if(d>localDay&&(!old||d!==old.date||x.laundry?.length))
                return json(res,422,{error:'穿着日期不能晚于今天（北京时间）；请核对日期后再保存或标记待洗'});
              x.name=x.name.trim();
              if(!old){
                const ids=x.garmentIds;
                if(!Array.isArray(ids)||ids.length<1||ids.length>24||ids.some(id=>!key(id))||new Set(ids).size!==ids.length)
                  return json(res,422,{error:'请选择本次实际穿过的衣物'});
                if(ids.map(getGarment).some(g=>!g||x.wearToday===true&&d===localDay&&!canWear(g)))
                  return json(res,409,{error:'衣物状态已变化，请核对当前衣柜后再记录'});
                x.items=fitSnapshot(ids,getGarment);
              }
            }
            const laundry=x.laundry,changes=[];
            if(form&&laundry!=null){
              const ids=new Set(Array.isArray(x.garmentIds)?x.garmentIds:[]);
              if(!Array.isArray(laundry)||laundry.length>24||laundry.some(row=>!row||!key(row.id)||!ids.has(row.id)||!Number.isInteger(row.revision))||new Set(laundry.map(row=>row.id)).size!==laundry.length)
                return json(res,422,{error:'待洗只可选择这条记录实际穿过的衣物'});
              for(const {id,revision:expected} of laundry){
                const stored=record('garments',id),garment=getGarment(id),version=stored?(stored._rev||1):0;
                if(stored&&!garmentForChild(stored,wearer,originalChild))
                  return json(res,409,{error:'衣物已转交给其他宝宝；旧穿着仍保留，未修改洗护。请取消勾选后保存'});
                if(!canMarkLaundry(garment)||version!==expected)return json(res,409,{error:'有衣物的洗护状态已变化，未保存任何修改；刷新并核对后重试'});
                if(garment.care!=='待洗')changes.push(updateReminderConditions(stored||garment,{...garment,id,care:'待洗',_rev:version+1}));
              }
              if(laundry.length)x.laundryGarmentIds=[...new Set([...(Array.isArray(old?.laundryGarmentIds)?old.laundryGarmentIds:[]),...laundry.map(x=>x.id)])];
            }
            delete x.wearEntry;delete x.wearToday;delete x.worn;delete x.laundry;
            if(changes.length||wearSignature){
              media.checkPhotos(scope,x);
              x.id=m[2];x._rev=revision+1;const at=new Date().toISOString();
              db.exec('BEGIN');
              try{
                for(const row of changes)put.run(scope+'garments',row.id,JSON.stringify(row),at);
                put.run(scope+'wear',x.id,JSON.stringify(x),at);
                if(wearSignature)addWearCreation.run(scope,x.id,wearSignature);
                db.exec('COMMIT');
              }catch(e){db.exec('ROLLBACK');throw e;}
              return json(res,200,x);
            }
          }
          if(m[1]==='purchases'){
            const old=previous?JSON.parse(previous.data):null, readItem=(kind,id)=>purchaseInventory(scope,kind,id);
            if(purchaseForm&&x.refundChange===true)return json(res,422,{error:'请在退款记录里更正退款。'});
            if(Array.isArray(old?.refunds)){
              if(x.refundChange===true||x.refund!=null||x.refundDate||Object.hasOwn(x,'refunds')&&JSON.stringify(x.refunds)!==JSON.stringify(old.refunds))
                return json(res,422,{error:'请在退款记录里更正或删除退款。'});
              x.refunds=old.refunds;
            }else if(Object.hasOwn(x,'refunds'))return json(res,422,{error:'请从购买详情添加退款。'});
            const paymentError=validatePurchase(x,old);
            if(paymentError)return json(res,422,{error:paymentError});
            if(purchaseForm){
              if(old?.deleted||old?.archived)return json(res,409,{error:'这笔购买已移除或归档，不能再保存。'});
              const error=purchaseOrder(x,old,readItem,homeSettings(scope));
              if(error)return json(res,422,{error});
            }else if(Array.isArray(old?.lines)){
              // Refund and older price entry points must not replace order links or beneficiary.
              for(const key of ['lines','bookId','garmentId','beneficiary','beneficiaryChildId','beneficiaryName','category','discountNote'])x[key]=old[key];
              if(x.gift!==old.gift||x.amount==null&&old.amount!=null||purchaseUnallocated(x)<0)
                return json(res,422,{error:'请在购买编辑中核对分摊与付款类型。'});
              x.source=x.gift?'礼物':x.amount==null?'价格未知':'购买';
            }else if(Object.hasOwn(x,'lines'))return json(res,422,{error:'请从购买编辑关联物品。'});
            if(refundHistory(old).length&&x.category!==old.category)return json(res,422,{error:'有退款的购买不能变更账本类别。'});
            if(Array.isArray(x.refunds)){
              const issue=refundIssue(x);
              if(issue)return json(res,422,{error:issue});
            }
            if(purchaseDuplicate(scope,x,m[2],readItem,old))return json(res,409,{error:'物品或套装册目已有购买记录，请先核对原账目。'});
            delete x.purchaseEntry;
            if(purchaseSignature){
              media.checkPhotos(scope,x);
              x.id=m[2];x._rev=revision+1;
              db.exec('BEGIN IMMEDIATE');
              try{put.run(scope+'purchases',x.id,JSON.stringify(x),new Date().toISOString());
                addPurchaseCreation.run(scope,x.id,purchaseSignature);db.exec('COMMIT');
              }catch(e){db.exec('ROLLBACK');throw e;}
              return json(res,200,x);
            }
          }
          if(m[1]==='observations'){
            const old=previous?JSON.parse(previous.data):null;
            if(old){if(Object.hasOwn(old,'childId'))x.childId=old.childId;else delete x.childId;}
            else if(req.headers['if-match']==='"0"'){
              const child=childForNewRecord(homeSettings(scope),x);
              if(!child)
                return json(res,409,{error:'宝宝资料已变化，请重新打开家长观察后再保存。'});
              x.childId=child;
            }
            const date=typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)?new Date(x.date+'T00:00:00Z'):null;
            if(typeof x.name!=='string'||!x.name.trim()||x.name.trim().length>100||!hasGrowthTheme(x.tag)||!date||!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==x.date||(x.evidence!=null&&(typeof x.evidence!=='string'||!Object.hasOwn(observationTypes,x.evidence))))
              return json(res,400,{error:'请确认观察的名称、日期、成长主题和类型'});
            if(x.observationFocus!=null&&x.observationFocus!==''){
              const focus=observationTheme(x.observationFocus);
              if(!focus?.observationFocus||focus.tag!==x.tag)
                return json(res,400,{error:'观察子主题不属于已选成长分类'});
            }else delete x.observationFocus;
            x.name=x.name.trim();
          }
          if(m[1]==='outfits'&&previous){
            const old=JSON.parse(previous.data);
            if(Object.hasOwn(old,'childId'))x.childId=old.childId;else delete x.childId;
          }
          media.checkPhotos(scope,x);
          x.id=m[2];x._rev=revision+1;
          if(m[1]==='garments'||m[1]==='books'){
            const before=previous?JSON.parse(previous.data):null;
            delete x.archivedOn;
            if(x.archived===true&&!x.deleted&&before&&!before.deleted){
              // Only a transition observed by this server has a known archive day.
              if(!before.archived)x.archivedOn=todayInHouse();
              else if(isoDate(before.archivedOn))x.archivedOn=before.archivedOn;
            }
          }
          if(m[1]==='garments')updateReminderConditions(previous?JSON.parse(previous.data):null,x);
          const snapshot=JSON.stringify(x),updated=new Date().toISOString();
          if(m[1]==='observations'){
            db.exec('BEGIN IMMEDIATE');
            try{
              const current=get.get(scope+'observations',m[2]),currentRevision=current?(JSON.parse(current.data)._rev||1):0;
              if(currentRevision!==revision||!current&&getObservationCreation.get(scope,m[2])){
                db.exec('ROLLBACK');return json(res,409,{error:'这条观察已经更改或删除，请先核对原记录。'});
              }
              put.run(scope+'observations',m[2],snapshot,updated);
              if(!current)rememberObservationCreation.run(scope,m[2]);
              db.exec('COMMIT');
            }catch(e){db.exec('ROLLBACK');throw e;}
          }else if(intakeToken){
            db.exec('BEGIN IMMEDIATE');
            try{
              put.run(scope+m[1],m[2],snapshot,updated);
              setGarmentIntake.run(scope,m[2],access.id,intakeToken,outfitDigest(snapshot));
              db.exec('COMMIT');
            }catch(e){db.exec('ROLLBACK');throw e;}
          }else put.run(scope+m[1],m[2],snapshot,updated);
          if(m[1]==='drafts')res.setHeader('X-He-Draft-Saved-At',updated);
          media.checkJobs(scope,m[1],m[2]);return json(res,200,m[1]==='garments'?model.project(scope,x):x);
        }
      }
      if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'方式不支持'});
      if(await coverResources(req,res,p))return;
      const prefixes={'/assets/':'public/assets','/app/':'app','/vendor/three/':'node_modules/three'};
      const pre=Object.keys(prefixes).find(k=>p.startsWith(k));
      let target, code=200;
      if(p==='/vendor/isbn-decoder.js'){target=join(root,'node_modules/@zxing/library/umd/index.min.js');}
      else if(/^\/vendor\/hashes\/(sha2|_md|_u64|utils)\.js$/.test(p))target=join(root,'node_modules/@noble/hashes',p.slice('/vendor/hashes/'.length));
      else if(p==='/vendor/isbn-decoder-license.txt'){target=join(root,'node_modules/@zxing/library/LICENSE');}
      else if(p.startsWith('/vendor/isbn-decoder'))return json(res,404,{error:'资源不存在'});
      else if(pre){
        const base=resolve(root,prefixes[pre]);target=resolve(base,p.slice(pre.length));
        if(!target.startsWith(base+sep) || !types[extname(target)] || (pre==='/app/'&&!['/app/intake-stage.mjs','/app/cdn.mjs','/app/garment-texture.mjs','/app/garment-ai-settings.mjs','/app/mobile.webmanifest','/app/isbn-worker.js','/app/isbn-decoder.mjs','/app/cover-similarity.mjs','/app/cover-ocr.mjs','/app/local-photo-input.mjs','/app/photo-container.mjs','/app/main-tab-resume.mjs','/app/mobile-keyboard.mjs','/app/asset-origin.mjs','/app/task-origin.mjs','/app/settings-origin.mjs'].includes(p)&& !/^\/app\/(?:main|views|store|stage|style|books|book-editor|book-history|wardrobe|advice|family-ui|media-ui|model-ui|model-spec|growth|ledger|price-backfill|child-profile|device-display|preferences|capture|outfits|outfit-editor|demo-garments|wear-ui)[.]/.test(p)))return json(res,404,{error:'资源不存在'});
      } else {
        if(p.startsWith('/api/'))return json(res,404,{error:'接口不存在'});
        target=join(root,'app/index.html');if(malformedBrowser||p!=='/'&&!routes.some(r=>r.rx.test(p)))code=404;
      }
      const mime=types[extname(target)]||(p==='/vendor/isbn-decoder-license.txt'?'text/plain; charset=utf-8':null);
      const st=await stat(target);if(!st.isFile())return json(res,404,{error:'文件不存在'});
      if(p.startsWith(assetDir)&&/^[a-z0-9-]+\.glb$/.test(p.slice(assetDir.length))){
        const gzip=acceptsGzip(req.headers['accept-encoding']);
        const key=st.mtimeMs+':'+st.size;
        let entry=modelBodies.get(target);
        if(entry?.key!==key){
          entry={key};modelBodies.set(target,entry);
          entry.data=readFile(target).then(bytes=>({bytes,hash:createHash('sha256').update(bytes).digest('hex')}))
            .catch(error=>{if(modelBodies.get(target)===entry)modelBodies.delete(target);throw error;});
        }
        const {bytes,hash}=await entry.data;
        const immutable=hash===baseHash&&u.searchParams.get('v')===hash;
        const tag='"'+hash+(gzip?'-gzip':'')+'"';
        const headers={'Cache-Control':immutable?'public, max-age=31536000, immutable':'public, max-age=3600',Vary:'Accept-Encoding',ETag:tag,'X-Model-Bytes':bytes.length};
        if(req.headers['if-none-match']===tag){res.writeHead(304,headers);return res.end();}
        const body=gzip?await(entry.compressed??=gzipStatic(bytes,{level:4}).catch(error=>{entry.compressed=null;throw error;})):bytes;
        res.writeHead(200,{...headers,'Content-Type':mime,'Content-Length':body.length,...(gzip?{'Content-Encoding':'gzip'}:{})});
        return res.end(req.method==='HEAD'?undefined:body);
      }
      const canCacheTestCode=staticCacheSeconds>0&&(pre==='/app/'||pre==='/vendor/three/');
      const localPage=personal&&target===join(root,'app/index.html')&&code===200;
      const cache=localPage?'private, no-store':pre==='/assets/'?'public, max-age=3600':canCacheTestCode?'public, max-age='+staticCacheSeconds:'no-cache';
      // Negotiate only public static text here. Private API and photo responses
      // have already been handled, and compressed/binary assets stay unchanged.
      const compressible=st.size>=1024&&st.size<=2*1024*1024&&staticText.has(extname(target));
      const compress=compressible&&acceptsGzip(req.headers['accept-encoding']);
      const validate=code===200&&(pre==='/app/'||pre==='/vendor/three/')&&staticText.has(extname(target));
      let staticBody=req.method==='HEAD'&&!compress&&!validate&&!localPage?null:await readFile(target);
      if(localPage)staticBody=Buffer.from(staticBody.toString().replace('<html ','<html data-local-avatar="'+portrait.hash+'" '));
      const stamp=validate?'"'+createHash('sha256').update(staticBody).digest('base64url')+(compress?'-gzip':'-identity')+'"':'';
      const headers={'Cache-Control':cache,...(compressible?{Vary:'Accept-Encoding'}:{}),...(stamp?{ETag:'W/'+stamp}:{})};
      if(stamp&&String(req.headers['if-none-match']||'').split(',').some(part=>{
        const tag=part.trim();
        return tag==='*'||tag.replace(/^W\//,'')===stamp;
      })){
        res.writeHead(304,headers);
        return res.end();
      }
      if(compress)staticBody=await gzipStatic(staticBody,{level:4});
      res.writeHead(code,{...headers,'Content-Type':mime,'Content-Length':staticBody?.length??st.size,
        ...(compress?{'Content-Encoding':'gzip'}:{})});
      res.end(req.method==='HEAD'?undefined:staticBody);
    } catch(e){if(!res.headersSent)json(res,typeof e.code==='number'?e.code:e.code==='ENOENT'?404:500,{error:typeof e.code==='number'?e.message:'未能加载内容'});else res.destroy();}
  });
  server.on('close',()=>{media.close();db.close();});
  return server;
}
function lanServer(handler){
  const lan=new BlockList();
  for(const [network,bits] of [['127.0.0.0',8],['10.0.0.0',8],['172.16.0.0',12],['192.168.0.0',16],['100.64.0.0',10],['169.254.0.0',16]])lan.addSubnet(network,bits);
  lan.addAddress('::1','ipv6');lan.addSubnet('fc00::',7,'ipv6');lan.addSubnet('fe80::',10,'ipv6');
  return createServer((req,res)=>{
    const peer=req.socket.remoteAddress;
    if(!peer||!lan.check(peer,isIPv6(peer)?'ipv6':'ipv4'))return res.writeHead(403).end();
    return handler(req,res);
  });
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const host=process.env.HOST||'127.0.0.1',mode=process.env.HE_DESK_MODE||'local';
  const publicOrigin=process.env.HE_DESK_PUBLIC_ORIGIN;
  if(publicOrigin&&(!/^https?:\/\//.test(publicOrigin)||new URL(publicOrigin).origin!==publicOrigin))throw Error('HE_DESK_PUBLIC_ORIGIN 必须是无尾斜杠的 HTTP 或 HTTPS 站点 origin');
  const secure=!!publicOrigin?.startsWith('https://');
  const app=await createApp({mode,publicOrigin,avatarFile:join(root,'assets/resources/character/atelier-v4/base.glb'),starterWardrobe:process.argv.includes('--starter-wardrobe'),catalogLookup:process.env.HE_DESK_CATALOG==='openlibrary'?makeCatalogLookup():null,secure,serverFactory:secure&&mode==='mail'?createServer:lanServer,deliver:mode==='mail'?sendmail(process.env.HE_DESK_SENDMAIL,process.env.HE_DESK_MAIL_FROM):null});
  const port=Number(process.env.PORT || 4173);
  app.listen(port,host,()=>console.log(`小鲸成长屋 · ${host}:${port} · ${mode}`));
}
