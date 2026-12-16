import { createHash } from 'node:crypto';
import { chmod, link, mkdtemp, realpath, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const expected = ['records','homes','memberships','users','media','media_jobs','wardrobe_versions','wardrobe_active'];
const reviewTables=[...expected,'sessions','invites'];
const required = path => {
 if(!path||path===':memory:')throw Error('必须提供磁盘数据库路径');
 return resolve(path);
};
const readOnly = path => new DatabaseSync(path,{readOnly:true});
function schema(db){
 const names=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(x=>x.name));
 if(expected.some(n=>!names.has(n)))throw Error('数据库不符合此版小鲸成长屋结构');
}
function inspectOpen(db){
  schema(db);
  const results=db.prepare('PRAGMA integrity_check').all();
  if(results.length!==1||Object.values(results[0])[0]!=='ok')throw Error('SQLite 完整性检查未通过');
  let originals=0;
  for(const x of db.prepare('SELECT original,preview,sha FROM media').iterate()){
   if(!x.original.length||!x.preview.length||createHash('sha256').update(x.original).digest('hex')!==x.sha)throw Error('检测到原图校验不符或预览缺失');
   originals++;
  }
  return {records:db.prepare('SELECT count(*) AS n FROM records').get().n,originals};
}
export function inspectSnapshot(file){
 const db=readOnly(required(file));
 try{return inspectOpen(db);}finally{db.close();}
}
export async function createSnapshot(source,destination){
 const src=required(source),dest=required(destination);
 if(src===dest)throw Error('快照路径不能是源数据库');
 if(!(await stat(src)).isFile())throw Error('源数据库必须是普通文件');
 const folder=await mkdtemp(join(dirname(dest),'.he-desk-snapshot-'));
 const tmp=join(folder,'snapshot.sqlite');
 try{
  await chmod(folder,0o700);
  const db=readOnly(src);
  try{
   schema(db);
   db.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000');
   db.prepare('VACUUM INTO ?').run(tmp);
  }finally{db.close();}
  await chmod(tmp,0o600);
  const result=inspectSnapshot(tmp);
  // Publish after validation. link is exclusive, so an existing file cannot be overwritten.
  await link(tmp,dest);
  return result;
 }finally{await rm(folder,{recursive:true,force:true});}
}
const snapshotMediaURI=/^\/api\/media\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/(?:preview|source)$/;
const assetKey=(scope,id)=>JSON.stringify([scope,id]);
function linkedAssetProblems(db,assets){
 let recordsWithMissingMedia=0,activeModelVersionMissing=0,activeModelsWithInvalidPins=0,activeJobsWithInvalidPins=0;
 for(const row of db.prepare('SELECT kind,data FROM records').iterate()){
  const scope=row.kind.slice(0,row.kind.lastIndexOf(':')+1),stack=[JSON.parse(row.data)];
  let missing=false;
  while(stack.length&&!missing){
   const x=stack.pop();
   if(typeof x==='string'){
    const id=snapshotMediaURI.exec(x)?.[1];if(id&&!assets.has(assetKey(scope,id)))missing=true;
   }else if(x&&typeof x==='object')for(const item of Object.values(x))stack.push(item);
  }
  if(missing)recordsWithMissingMedia++;
 }
 const badPins=(scope,text,needsTwo=false)=>{
  let pins;try{pins=JSON.parse(text);}catch{return true;}
  if(!Array.isArray(pins)||!pins.length||needsTwo&&!['photo','back'].every(k=>pins.some(p=>p?.slot===k)))return true;
  return pins.some(p=>typeof p?.id!=='string'||typeof p.sha!=='string'||!assets.get(assetKey(scope,p.id))?.startsWith(p.sha+':'));
 };
 for(const row of db.prepare('SELECT a.scope,v.id,v.pins FROM wardrobe_active a LEFT JOIN wardrobe_versions v ON v.scope=a.scope AND v.garment=a.garment AND v.id=a.version').iterate()){
  if(!row.id)activeModelVersionMissing++;
  else if(badPins(row.scope,row.pins,true))activeModelsWithInvalidPins++;
 }
 for(const row of db.prepare("SELECT scope,pins,type FROM media_jobs WHERE status IN ('queued','running','cancel_requested','needs_review')").iterate())
  if(badPins(row.scope,row.pins,row.type==='template-input'))activeJobsWithInvalidPins++;
 return {recordsWithMissingMedia,activeModelVersionMissing,activeModelsWithInvalidPins,activeJobsWithInvalidPins};
}
function footprint(db,at){
 const totals=inspectOpen(db),keys=rows=>new Set(rows.map(row=>JSON.stringify(Object.values(row))));
 const fields=reviewTables.map(table=>db.prepare('PRAGMA table_info('+table+')').all());
 if(fields.some(rows=>rows.length===0))throw Error('候选或基准缺少恢复预检需要的结构');
 const expectedVersion=db.prepare('PRAGMA user_version').get().user_version;
 const applicationID=db.prepare('PRAGMA application_id').get().application_id;
 // Column listings alone miss differences in indexes, triggers, and constraints.
 // Compare stored definitions (not root page numbers or internal autoindexes).
 const definitions=db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_' ORDER BY type,name,tbl_name").all();

 const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
 const rows=(sql,...arg)=>db.prepare(sql).all(...arg);
 const keyed=(sql,idx,entry)=>{const out=new Map();for(const x of db.prepare(sql).iterate())out.set(JSON.stringify(idx(x)),entry(x));return out;};
 if(db.prepare('SELECT count(*) AS n FROM records WHERE NOT json_valid(data)').get().n)throw Error('记录结构含无效 JSON');
 const deletedRecords=new Set();
 const records=keyed('SELECT kind,id,data FROM records',r=>[r.kind,r.id],r=>{
  // "kind" includes the household scope in the existing records table.
  // Archive alone is never a deletion marker.
  if(JSON.parse(r.data)?.deleted)deletedRecords.add(JSON.stringify([r.kind,r.id]));
  return digest(r.data);
 });
 const assets=keyed('SELECT scope,id,sha,preview FROM media',r=>[r.scope,r.id],r=>r.sha+':'+digest(r.preview));
 return {
  totals,
  schema:digest(JSON.stringify([expectedVersion,applicationID,fields,definitions])),
  homes:keys(rows("SELECT id FROM homes WHERE id<>'local-device'")),
  users:keys(rows('SELECT id FROM users')),
  memberships:keyed('SELECT user,home,role FROM memberships',r=>[r.user,r.home],r=>r.role),
  records,deletedRecords,
  assets,links:linkedAssetProblems(db,assets),
  sessions:keys(rows('SELECT id,user FROM sessions WHERE expires>?',at)),
  invites:keys(rows('SELECT id,home FROM invites WHERE expires>? AND revoked=0 AND used_by IS NULL',at)),
  jobs:keys(rows("SELECT scope,id FROM media_jobs WHERE status IN ('queued','running','cancel_requested','needs_review')"))
 };
}
const only=(left,right)=>[...left.keys()].filter(k=>!right.has(k)).length;
const changed=(left,right)=>[...left.keys()].filter(k=>right.has(k)&&left.get(k)!==right.get(k)).length;
const immutableCopy=path=>{
 const uri=pathToFileURL(path);
 uri.searchParams.set('immutable','1');
 return readOnly(uri.href);
};
async function rejectJournals(path){
 for(const suffix of ['-wal','-shm','-journal']){
  try{await stat(path+suffix);}catch(error){if(error.code==='ENOENT')continue;throw error;}
  throw Error('快照旁存在 SQLite 日志或共享文件；请使用已独立封存的快照副本，不要直接检查活动数据库');
 }
}
function reportFindings(identity,counts,links){
 const findings=[];
 const add=(code,message)=>findings.push({code,message});
 if(identity==='different-family-id-sets')add('family-identity-mismatch','两个快照的家庭集合不同。先核对来源，不要直接替换当前数据库。');
 if(identity==='standalone-identity-unverified')add('standalone-unverified','独立模式不能通过家庭编号核实来源，须分别核对两个文件。');
 if(counts.accountOnlyCurrent||counts.accountOnlyCandidate||counts.memberOnlyCurrent||counts.memberOnlyCandidate||counts.memberRolesDifferent)
  add('account-membership-differences','账号、家庭成员或角色有差异。先核对当前权限，不把候选中的旧权限带回。');
 if(counts.currentRecordsMissingInCandidate||counts.candidateRecordsAbsentFromCurrent||counts.sharedRecordsChanged)
  add('record-differences','记录有增减或内容差异。保留当前保护快照，逐项核对不能丢失或恢复的记录。');
 if(counts.candidateCouldReviveMarkedDeletedRecords)
  add('candidate-revives-marked-deleted-records','候选把当前已标记删除的记录视为未删除。先核对并保留删除标记，不能直接启用这份候选。');
 if(counts.candidateMediaAbsentFromCurrent)
  add('candidate-only-media','候选含当前不在库的照片，可能包括已清理的内容。先核对清理清单，不要直接恢复这些原图。');
 if(counts.currentMediaMissingInCandidate||counts.sharedMediaBytesDiffer)
  add('media-differences','有当前照片缺失或照片字节不同。需要核对原图与预览，不把候选当成完整备份。');
 if(Object.values(links).some(Boolean))
  add('candidate-links-incomplete','候选有无法匹配的照片引用、模型版本或任务输入。先在隔离副本核对关联。');
 if(counts.activeCandidateSessionsAbsentFromCurrent||counts.pendingCandidateInvitesAbsentFromCurrent)
  add('candidate-only-access','候选含当前不再有效的会话或邀请。不能把这些旧入口恢复为可用。');
 if(counts.candidateJobsNeedingReview)
  add('candidate-jobs','候选中有未完成任务。先核对状态，不自动重新运行。');
 return findings;
}
export async function preflightSnapshot(current,candidate,{at=Date.now()}={}){
 const [currentFile,candidateFile]=await Promise.all([realpath(required(current)),realpath(required(candidate))]);
 if(!Number.isSafeInteger(at)||at<0)throw Error('恢复预检时间无效');
 const [a,b]=await Promise.all([stat(currentFile),stat(candidateFile)]);
 if(!a.isFile()||!b.isFile()||currentFile===candidateFile||(a.ino&&a.ino===b.ino&&a.dev===b.dev))throw Error('请输入两个不同的快照普通文件');
 await Promise.all([rejectJournals(currentFile),rejectJournals(candidateFile)]);
 const first=immutableCopy(currentFile);let second;
 try{
  second=immutableCopy(candidateFile);
  first.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN');
  second.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN');
  const before=footprint(first,at),old=footprint(second,at);
  if(before.schema!==old.schema)throw Error('快照数据库结构或版本不同；请先隔离核对版本');
  const counts={
   currentRecords:before.totals.records,candidateRecords:old.totals.records,
   currentMedia:before.totals.originals,candidateMedia:old.totals.originals,
   familyOnlyCurrent:only(before.homes,old.homes),familyOnlyCandidate:only(old.homes,before.homes),
   accountOnlyCurrent:only(before.users,old.users),accountOnlyCandidate:only(old.users,before.users),
   memberOnlyCurrent:only(before.memberships,old.memberships),memberOnlyCandidate:only(old.memberships,before.memberships),
   memberRolesDifferent:changed(before.memberships,old.memberships),
   currentRecordsMissingInCandidate:only(before.records,old.records),candidateRecordsAbsentFromCurrent:only(old.records,before.records),
   sharedRecordsChanged:changed(before.records,old.records),
   candidateCouldReviveMarkedDeletedRecords:[...before.deletedRecords].filter(key=>old.records.has(key)&&!old.deletedRecords.has(key)).length,
   currentMediaMissingInCandidate:only(before.assets,old.assets),candidateMediaAbsentFromCurrent:only(old.assets,before.assets),
   sharedMediaBytesDiffer:changed(before.assets,old.assets),
   activeCandidateSessionsAbsentFromCurrent:only(old.sessions,before.sessions),
   pendingCandidateInvitesAbsentFromCurrent:only(old.invites,before.invites),
   candidateJobsNeedingReview:old.jobs.size
  };
  const familyIDs=!before.homes.size&&!old.homes.size?'standalone-identity-unverified':
   counts.familyOnlyCurrent||counts.familyOnlyCandidate?'different-family-id-sets':'matching-ids-not-approval';
  return {readOnly:true,reviewRequired:true,familyIDs,counts,linkChecks:{current:before.links,candidate:old.links},findings:reportFindings(familyIDs,counts,old.links)};
 }finally{second?.close();first.close();}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [mode,src,dest,...extra]=process.argv.slice(2);
  if(!src||extra.length||!(['create','preflight'].includes(mode)&&dest||mode==='inspect'&&!dest))throw Error('用法：npm run db:snapshot -- create <源数据库> <新快照文件>；inspect <快照文件>；preflight <当前保护快照> <候选旧快照>');
  const result=mode==='create'?await createSnapshot(src,dest):mode==='preflight'?await preflightSnapshot(src,dest):inspectSnapshot(src);
  console.log(JSON.stringify({checked:true,...result}));
 }catch(e){console.error(e.code==='EEXIST'?'目标文件已存在，未覆盖':e.message);process.exitCode=1;}
}
