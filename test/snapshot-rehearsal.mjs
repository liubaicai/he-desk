// Optional operator rehearsal. Uses only temporary synthetic data, never HE_DESK_DB.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import { createHash } from 'node:crypto';
import {constants} from 'node:fs';
import {copyFile,mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../app/server.mjs';
import {createSnapshot,inspectSnapshot,preflightSnapshot} from '../scripts/database-snapshot.mjs';
if(process.argv.length!==2)throw Error('合成演练不接收数据库路径；所有文件由脚本在临时目录新建。');
const folder=await mkdtemp(join(tmpdir(),'he-desk-snapshot-check-'));
const active=join(folder,'active.sqlite'),snapshot=join(folder,'verified.sqlite');
const current=join(folder,'current-protection.sqlite'),restored=join(folder,'only-isolated.sqlite');
const hash=async file=>createHash('sha256').update(await readFile(file)).digest('hex');
const json=async (base,path)=>{const r=await fetch(base+path);assert.equal(r.status,200);return r.json();};
const close=server=>new Promise((resolve,reject)=>server.close(error=>error&&error.code!=='ERR_SERVER_NOT_RUNNING'?reject(error):resolve()));
let app;
// Snapshot copies must not automatically restart work during this synthetic rehearsal.
const parkedJobs=()=>undefined;
try{
 app=await createApp({file:active,mode:'local',deliver:null,catalogLookup:null,jobTimer:parkedJobs});
 await once(app.listen(0,'127.0.0.1'),'listening');
 const base='http://127.0.0.1:'+app.address().port;
 // Repository artwork, not a household photo.
 const original=await readFile(new URL('../public/assets/models/try-on/wardrobe-v1/swatch-floral.png',import.meta.url));
 const preview=await readFile(new URL('../docs/mobile-family-preview.jpg',import.meta.url));
 const len=Buffer.alloc(4);len.writeUInt32BE(preview.length);
 const uploaded=await fetch(base+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([len,preview,original])});
 assert.equal(uploaded.status,200);
 const asset=await uploaded.json();
 const r=await fetch(base+'/api/records/garments/wal-fixture',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({name:'仅测试快照',photo:asset.preview})});
 assert.equal(r.status,200);
 const enqueued=await fetch(base+'/api/jobs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'photo-check',kind:'garments',target:'wal-fixture'})});
 assert.equal(enqueued.status,200);
 const job=await enqueued.json(),jobPath='/api/jobs/'+job.id;
 assert.equal(job.status,'queued');
 assert((await stat(active+'-wal')).size>32);
 const manifest=await createSnapshot(active,snapshot);
 assert.deepEqual(manifest,{records:1,originals:1});
 assert.deepEqual(inspectSnapshot(snapshot),manifest);
 await assert.rejects(createSnapshot(active,snapshot),{code:'EEXIST'});
 const reader=new DatabaseSync(snapshot,{readOnly:true});
 try{
  const img=reader.prepare('SELECT * FROM media').get();
  const record=JSON.parse(reader.prepare('SELECT data FROM records').get().data);
  assert.equal(record.photo,asset.preview);
  assert.equal(img.id,asset.preview.split('/')[3]);
  assert.equal(createHash('sha256').update(original).digest('hex'),img.sha);
  assert.deepEqual(Buffer.from(img.original),original);
  assert.deepEqual(Buffer.from(img.preview),preview);
 }finally{reader.close();}

 // Advance only the pretend source after making the old snapshot; confirm preflight notices both differences.
 for(const [id,body] of [['wal-fixture',{name:'合成资料后来的修改',photo:asset.preview}],['after-snapshot',{name:'快照之后新录入的合成衣物'}]]){
  const changed=await fetch(base+'/api/records/garments/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal(changed.status,200);
 }
 const currentRecords=await json(base,'/api/records');
 assert.equal(currentRecords.garments.length,2);
 await createSnapshot(active,current);
 const protectedHash=await hash(current),candidateHash=await hash(snapshot);
 const plan=await preflightSnapshot(current,snapshot);
 assert.equal(plan.readOnly,true);
 assert.equal(plan.reviewRequired,true);
 assert.equal(plan.counts.currentRecordsMissingInCandidate,1);
 assert.equal(plan.counts.sharedRecordsChanged,1);
 assert.equal(plan.linkChecks.candidate.recordsWithMissingMedia,0);
 assert.equal(plan.counts.candidateJobsNeedingReview,1);
 assert.equal(await hash(current),protectedHash);assert.equal(await hash(snapshot),candidateHash);

 // No destination argument or environment variable is accepted. Open the exclusive copy only.
 await copyFile(snapshot,restored,constants.COPYFILE_EXCL);
 await assert.rejects(copyFile(snapshot,restored,constants.COPYFILE_EXCL),{code:'EEXIST'});
 const isolated=await createApp({file:restored,mode:'local',deliver:null,catalogLookup:null,jobTimer:parkedJobs});
 try{
  await once(isolated.listen(0,'127.0.0.1'),'listening');
  const sandbox='http://127.0.0.1:'+isolated.address().port;
  const restoredRows=await json(sandbox,'/api/records');
  assert.equal(restoredRows.garments.length,1);
  assert.deepEqual([restoredRows.garments[0].id,restoredRows.garments[0].name,restoredRows.garments[0].photo],['wal-fixture','仅测试快照',asset.preview]);
  for(const [path,bytes] of [[asset.preview,preview],[asset.preview.replace('/preview','/source'),original]]){
   const response=await fetch(sandbox+path);
   assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
  }
  const stageWrite=await fetch(sandbox+'/api/records/garments/isolation-marker',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({name:'只有隔离副本有此行'})});
  assert.equal(stageWrite.status,200);
  assert.equal((await json(sandbox,'/api/records')).garments.length,2);
  assert.deepEqual(await json(base,'/api/records'),currentRecords);
 }finally{await close(isolated);}
 assert.equal(await hash(current),protectedHash);assert.equal(await hash(snapshot),candidateHash);
 console.log('PASS: synthetic WAL backup → read-only differences → exclusive app recovery copy; linked original and preview bytes match, protected snapshots and source unchanged.');

 // Demonstrate that a later cleanup must be applied to an isolated restore before it can be considered usable.
 const remove=(site,photos)=>fetch(site+'/api/media/batch-remove',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({photos})});
 const photoPaths=[asset.preview,asset.preview.replace('/preview','/source')];
 const activeMedia=await json(base,'/api/media'),activePhoto=activeMedia.find(row=>row.id===asset.id);
 assert.ok(activePhoto);
 assert.equal((await remove(base,[{id:asset.id,version:activePhoto.version}])).status,200);
 const afterRemoval=await json(base,'/api/records');
 assert.equal((await json(base,jobPath)).status,'cancelled');
 for(const path of photoPaths)assert.equal((await fetch(base+path)).status,404);
 const afterFile=join(folder,'after-cleanup.sqlite'),replayFile=join(folder,'only-cleanup-rehearsal.sqlite');
 await createSnapshot(active,afterFile);
 const afterHash=await hash(afterFile),cleanupPlan=await preflightSnapshot(afterFile,snapshot);
 assert.equal(cleanupPlan.counts.candidateMediaAbsentFromCurrent,1);
 assert(cleanupPlan.findings.some(x=>x.code==='candidate-jobs'));
 assert.equal(cleanupPlan.reviewRequired,true);
 await copyFile(snapshot,replayFile,constants.COPYFILE_EXCL);
 const replay=await createApp({file:replayFile,mode:'local',deliver:null,catalogLookup:null,jobTimer:parkedJobs});
 try{
  await once(replay.listen(0,'127.0.0.1'),'listening');
  const site='http://127.0.0.1:'+replay.address().port;
  const oldRows=await json(site,'/api/records');
  assert.equal((await json(site,jobPath)).status,'queued');
  for(const path of photoPaths)assert.equal((await fetch(site+path)).status,200);
  const photo=(await json(site,'/api/media')).find(row=>row.id===asset.id);assert.ok(photo);
  const stale=await remove(site,[{id:photo.id,version:'stale-rehearsal-only'}]);
  assert.equal(stale.status,409);
  assert.deepEqual(await json(site,'/api/records'),oldRows);
  for(const path of photoPaths)assert.equal((await fetch(site+path)).status,200);
  const removed=await remove(site,[{id:photo.id,version:photo.version}]);
  assert.equal(removed.status,200);assert.deepEqual(await removed.json(),{removed:1});
  const stopped=await json(site,jobPath);
  assert.equal(stopped.status,'cancelled');assert.equal(stopped.inputsCurrent,false);
  for(const path of photoPaths)assert.equal((await fetch(site+path)).status,404);
  const {garments}=await json(site,'/api/records');
  assert.equal(garments.length,1);assert.equal(garments[0].id,'wal-fixture');
  assert.equal(garments[0].name,'仅测试快照');assert.equal(garments[0].photo,null);
 }finally{await close(replay);}
 assert.equal(await hash(snapshot),candidateHash);
 assert.equal(await hash(current),protectedHash);
 assert.equal(await hash(afterFile),afterHash);
 assert.deepEqual(await json(base,'/api/records'),afterRemoval);
 console.log('PASS: a clean source warns that old backup would reintroduce photo; explicit matched cleanup on a disposable copy removes originals/previews without touching source or sealed snapshots.');

}finally{
 try{if(app)await close(app);}finally{await rm(folder,{recursive:true,force:true});}
}
