import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditLegacyChildOwnership } from '../scripts/child-partition-audit.mjs';

const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT,updated TEXT,PRIMARY KEY(kind,id))');
const put=db.prepare('INSERT INTO records VALUES (?,?,?,?)');
const add=(scope,kind,id,body)=>put.run(scope?scope+':'+kind:kind,id,JSON.stringify(body),'2026-12-15');
add('','settings','home',{});
add('','gardens','unknown-kind',{}); // Unknown rows bar assumptions, not access to existing records.
add('','wear','legacy-wear',{name:'do not print'});
add('alpha','settings','home',{childId:'first-child',nickname:'do not print'});
add('alpha','garments','explicit',{assignedChildId:'first-child'});
add('alpha','reading','legacy-read',{bookId:'physical-book'});
add('alpha','drafts','legacy-garment',{kind:'garmentedit'});
add('alpha','drafts','book-draft',{kind:'books'});
add('alpha','books','physical-book',{name:'do not print'});
add('alpha','purchases','payment',{childId:'beneficiary-not-an-owner',amount:'99.00'});
add('beta','settings','home',{childId:'chosen-child'});
add('beta','outfits','other',{childId:'unmatched-child'});
add('beta','outfits','ambiguous-legacy',{});
add('gamma','observations','no-verified-profile',{childId:'known-by-name-only'});
add('delta','settings','home',{childId:null});
add('delta','reading','unknown-child',{});
put.run('beta:wear','malformed','{','2026-12-15');
const before=db.prepare('SELECT * FROM records ORDER BY kind,id').all();
const report=auditLegacyChildOwnership(db);
assert.deepEqual(report,{scope:'legacy-record-ownership-only',writesPerformed:false,counts:{
 families:5,validatedProfiles:3,sharedRecords:3,explicitCurrentChild:1,legacySingleChildCandidates:2,
 recordOwnershipNeedsReview:5,invalidRecords:2,unclassifiedRecords:1
}});
assert.doesNotMatch(JSON.stringify(report),/first-child|beneficiary|payment|do not print|2026-12/);
assert.deepEqual(db.prepare('SELECT * FROM records ORDER BY kind,id').all(),before);
assert.deepEqual(auditLegacyChildOwnership(db),report);
db.close();
const temp=mkdtempSync(join(tmpdir(),'he-desk-child-audit-'));
try{
 const file=join(temp,'copy.sqlite'),copy=new DatabaseSync(file);
 copy.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT,updated TEXT,PRIMARY KEY(kind,id))');
 const row=copy.prepare('INSERT INTO records VALUES (?,?,?,?)');
 for(const x of before)row.run(x.kind,x.id,x.data,x.updated);
 copy.close();
 const input=readFileSync(file),tool=fileURLToPath(new URL('../scripts/child-partition-audit.mjs',import.meta.url));
 const cli=spawnSync(process.execPath,[tool,file],{encoding:'utf8'});
 assert.equal(cli.status,0,cli.stderr);
 assert.deepEqual(JSON.parse(cli.stdout),report);
 assert.deepEqual(readFileSync(file),input);
 assert.deepEqual(readdirSync(temp),['copy.sqlite']);
 for(const suffix of ['-wal','-shm','-journal']){
  const sidecar=file+suffix;writeFileSync(sidecar,Buffer.from([0,1,2]));
  const refused=spawnSync(process.execPath,[tool,file],{encoding:'utf8'});
  assert.equal(refused.status,2);
  assert.equal(refused.stdout,'');
  assert.match(refused.stderr,/已封存的离线快照/);
  assert.deepEqual(readFileSync(file),input);
  assert.deepEqual(readFileSync(sidecar),Buffer.from([0,1,2]));
  rmSync(sidecar);
 }
}finally{rmSync(temp,{recursive:true,force:true});}
console.log('PASS legacy ownership read-only audit: compatible candidates, ambiguous owners, shared records and byte-identical input');
