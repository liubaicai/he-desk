// Operator rehearsal: private synthetic snapshots only. No current deployment database or restore.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {copyFile,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../app/server.mjs';
import {preflightSnapshot} from '../scripts/database-snapshot.mjs';

const folder=await mkdtemp(join(tmpdir(),'he-desk-snapshot-preflight-'));
const active=join(folder,'当前保护 #%.sqlite'),old=join(folder,'候选备份 #%.sqlite');
const at=1800000000000,baseline='fixture-shared-home',photoScope=baseline+':',changed='synthetic change',now='2026-12-14';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fresh=async(path)=>{
 const app=await createApp({file:path});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 await new Promise((resolve,reject)=>app.close(e=>e?reject(e):resolve()));
};
const add=(db,table,items)=>db.prepare('INSERT INTO '+table+' VALUES ('+items.map(()=>'?').join(',')+')').run(...items);
const photo=(db,id,text,preview='synthetic image preview')=>{
 const original=Buffer.from(text);
 add(db,'media',[photoScope,id,'fixture-editor','image/jpeg',original,Buffer.from(preview),sha(original),now]);
};
try{
 await Promise.all([fresh(active),fresh(old)]);
 for(const [path,isOlder] of [[active,false],[old,true]]){
  const db=new DatabaseSync(path);
  try{
   add(db,'homes',[baseline,'fixture common']);
   add(db,'homes',[isOlder?'fixture removed family':'fixture new family','fixture temporary']);
   add(db,'users',['fixture-member','member@example.test','synthetic alias']);
   add(db,'users',[isOlder?'fixture-removed-user':'fixture-new-user',isOlder?'removed@example.test':'new@example.test','test']);
   add(db,'memberships',['fixture-member',baseline,isOlder?'editor':'viewer']);
   add(db,'memberships',[isOlder?'fixture-removed-user':'fixture-new-user',baseline,'viewer']);
   add(db,'records',[photoScope+'reading','retained',JSON.stringify({notes:isOlder?'older':changed}),now]);
   add(db,'records',[photoScope+'garments','do-not-export-reappearing-garment',JSON.stringify({name:'synthetic garment',deleted:!isOlder,archived:isOlder}),now]);
   add(db,'records',[photoScope+'observations','do-not-export-already-deleted',JSON.stringify({deleted:1}),now]);
   add(db,'records',[photoScope+'books','archived-is-not-deleted',JSON.stringify({archived:!isOlder}),now]);
   add(db,'records',[(isOlder?'fixture removed family:':photoScope)+'reading','same-id-other-household',JSON.stringify({deleted:!isOlder}),now]);
   const crossScopeUUID='77c00000-0000-4000-8000-000000000001';
   add(db,'records',[photoScope+'reading',isOlder?'candidate-only':'current-only',JSON.stringify({name:'fixture',...(isOlder?{covers:[{photo:'/api/media/'+crossScopeUUID+'/preview'}],source:'/api/media/'+crossScopeUUID+'/source'}:{})}),now]);
   if(isOlder){
    const foreignScope='fixture removed family:',original=Buffer.from('different family photo bytes');
    add(db,'media',[foreignScope,crossScopeUUID,'foreign-editor','image/jpeg',original,Buffer.from('preview'),sha(original),now]);
    add(db,'wardrobe_active',[photoScope,'garment-missing-version','missing-version']);
    add(db,'wardrobe_active',[photoScope,'garment-bad-pins','active-version']);
    add(db,'wardrobe_versions',[photoScope,'garment-bad-pins','active-version','test','top','#112233','base',JSON.stringify([{slot:'photo',id:crossScopeUUID,sha:sha(original)},{slot:'back',id:crossScopeUUID,sha:sha(original)}]),'test-digest','approved',now]);
   }

   photo(db,'same-media','same synthetic original',isOlder?'older preview':'current preview');
   photo(db,isOlder?'previously-removed':'current-only-photo','different synthetic fixture '+isOlder);
   add(db,'sessions',[isOlder?'previously-revoked':'current-session','do-not-export-'+isOlder,'fixture-member',at-100,at+1000,'test browser']);
   add(db,'sessions',['expired','do-not-export-expired','fixture-member',at-1000,at-500,'test browser']);
   add(db,'invites',['previously-revoked','do-not-export-invite',baseline,'fixture-member','viewer',at+1000,null,Number(!isOlder)]);
   add(db,'media_jobs',[photoScope,'job-from-old','fixture-member','photo-check','drafts','fixture-draft','fixture-fingerprint',null,'[]',isOlder?'queued':'cancelled','fixture',now]);
  }finally{db.close();}
 }
 const oldBytes=sha(await readFile(old)),currentBytes=sha(await readFile(active));
 const report=await preflightSnapshot(active,old,{at});
 assert.equal(report.familyIDs,'different-family-id-sets');
 assert.equal(report.reviewRequired,true);assert.equal(report.readOnly,true);
 assert.deepEqual(report.findings.map(x=>x.code),['family-identity-mismatch','account-membership-differences','record-differences','candidate-revives-marked-deleted-records','candidate-only-media','media-differences','candidate-links-incomplete','candidate-only-access','candidate-jobs']);
 assert.match(report.findings.find(x=>x.code==='candidate-only-media').message,/可能包括已清理/);

 assert.deepEqual(report.counts,{
  currentRecords:6,candidateRecords:6,currentMedia:2,candidateMedia:3,
  familyOnlyCurrent:1,familyOnlyCandidate:1,accountOnlyCurrent:1,accountOnlyCandidate:1,
  memberOnlyCurrent:1,memberOnlyCandidate:1,memberRolesDifferent:1,
  currentRecordsMissingInCandidate:2,candidateRecordsAbsentFromCurrent:2,sharedRecordsChanged:3,
  candidateCouldReviveMarkedDeletedRecords:1,
  currentMediaMissingInCandidate:1,candidateMediaAbsentFromCurrent:2,sharedMediaBytesDiffer:1,
  activeCandidateSessionsAbsentFromCurrent:1,pendingCandidateInvitesAbsentFromCurrent:1,candidateJobsNeedingReview:1
 });
 assert.deepEqual(report.linkChecks,{
  current:{recordsWithMissingMedia:0,activeModelVersionMissing:0,activeModelsWithInvalidPins:0,activeJobsWithInvalidPins:0},
  candidate:{recordsWithMissingMedia:1,activeModelVersionMissing:1,activeModelsWithInvalidPins:1,activeJobsWithInvalidPins:1}
 });
 assert(!/example\.test|token|do-not-export|synthetic alias|fixture-shared-home|previously-removed/.test(JSON.stringify(report)));
 const cli=fileURLToPath(new URL('../scripts/database-snapshot.mjs',import.meta.url));
 const command=spawnSync(process.execPath,[cli,'preflight',active,old],{encoding:'utf8'});
 assert.equal(command.status,0,command.stderr);
 assert.equal(JSON.parse(command.stdout).reviewRequired,true);
 assert.equal(JSON.parse(command.stdout).counts.candidateCouldReviveMarkedDeletedRecords,1);
 assert(!command.stdout.includes('候选备份')&&!command.stdout.includes('example.test'));
 assert.notEqual(spawnSync(process.execPath,[cli,'restore',active,old],{encoding:'utf8'}).status,0);
 assert.equal(sha(await readFile(old)),oldBytes);assert.equal(sha(await readFile(active)),currentBytes);
 await assert.rejects(preflightSnapshot(active,active,{at}),/两个不同/);
 const working=join(folder,'do-not-open-live.sqlite');await copyFile(active,working);
 const handle=new DatabaseSync(working);
 try{
  handle.exec("PRAGMA journal_mode=WAL; CREATE TABLE active_fixture (id INTEGER); INSERT INTO active_fixture VALUES (7)");
  await assert.rejects(preflightSnapshot(working,old,{at}),/日志或共享文件/);
 }finally{handle.close();}
 for(const suffix of ['-journal','-shm']){
  await writeFile(old+suffix,'synthetic sidecar');
  await assert.rejects(preflightSnapshot(active,old,{at}),/日志或共享文件/);
  await rm(old+suffix);
 }
 const incompatible=join(folder,'incompatible.sqlite');await copyFile(old,incompatible);
 const version=new DatabaseSync(incompatible);try{version.exec('PRAGMA user_version=1');}finally{version.close();}
 await assert.rejects(preflightSnapshot(active,incompatible,{at}),/结构或版本不同/);
 const sameColumns=join(folder,'same-columns-different-definition.sqlite');await copyFile(old,sameColumns);
 const indexed=new DatabaseSync(sameColumns);try{indexed.exec('CREATE INDEX fixture_test_records_id ON records(id)');}finally{indexed.close();}
 const indexedHash=sha(await readFile(sameColumns));
 await assert.rejects(preflightSnapshot(active,sameColumns,{at}),/结构或版本不同/);
 assert.equal(sha(await readFile(sameColumns)),indexedHash);
 assert.equal(sha(await readFile(active)),currentBytes);

 const isolated=join(folder,'local-only.sqlite'),same=join(folder,'another-local-only.sqlite');
 await fresh(isolated);await copyFile(isolated,same);
 const standalone=await preflightSnapshot(isolated,same,{at});
 assert.equal(standalone.familyIDs,'standalone-identity-unverified');
 assert.equal(standalone.reviewRequired,true);
 assert.deepEqual(standalone.findings.map(x=>x.code),['standalone-unverified']);
 console.log('PASS: snapshot-only preflight detects potentially restored photos, changed scope, old access/jobs, and schema mismatch; reports counts and static guidance only and cannot change either file.');
}finally{
 await rm(folder,{recursive:true,force:true});
}
