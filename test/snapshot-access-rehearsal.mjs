// Optional operator rehearsal: two generated sessions and an invitation, only in a temporary fake household.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {copyFile,mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createApp} from '../app/server.mjs';
import {createSnapshot,preflightSnapshot} from '../scripts/database-snapshot.mjs';
if(process.argv.length!==2)throw Error('合成演练不接收数据库路径。');
const folder=await mkdtemp(join(tmpdir(),'he-desk-restore-access-'));
const active=join(folder,'active.sqlite'),old=join(folder,'old.sqlite'),current=join(folder,'current.sqlite'),clone=join(folder,'only-isolated.sqlite');
let clock=Date.now();
const servers=[],codes=new Map(),email='test-owner@example.test';
async function serve(file,deliver=null){
 const app=await createApp({file,mode:'mail',deliver,catalogLookup:null,now:()=>clock});servers.push(app);
 await once(app.listen(0,'127.0.0.1'),'listening');
 return 'http://127.0.0.1:'+app.address().port;
}
const call=(base,path,cookie,body)=>fetch(base+path,{method:body==null?'GET':'POST',headers:{origin:base,...(cookie?{cookie}:{}),...(body==null?{}:{'content-type':'application/json'})},...(body==null?{}:{body:JSON.stringify(body)})});
const hash=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
const read=async(base,path,cookie)=>{const r=await call(base,path,cookie);assert.equal(r.status,200);return r.json();};
async function session(base){
 assert.equal((await call(base,'/api/family/code',null,{email})).status,200);
 const r=await call(base,'/api/family/verify',null,{email,code:codes.get(email),consent:true});
 assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];
}
try{
 const base=await serve(active,async(to,code)=>codes.set(to,code));
 const keeper=await session(base);
 assert.equal((await call(base,'/api/family/setup',keeper,{finish:true,name:'合成小屋',nickname:'合成宝宝',birth:'2025-01'})).status,200);
 clock+=61000;
 const retired=await session(base),invite=(await call(base,'/api/family/new-invite',keeper,{role:'viewer',days:'1'}));
 assert.equal(invite.status,200);
 const {id,path}=await invite.json(),inviteAPI='/api/family'+path,sessionAPI='/api/family/session';
 assert.ok((await read(base,sessionAPI,retired)).account?.home);
 assert.equal((await read(base,inviteAPI,null)).status,'valid');
 await createSnapshot(active,old);
 assert.equal((await call(base,'/api/family/logout',retired,{})).status,200);
 assert.equal((await call(base,'/api/family/revoke-invite',keeper,{id})).status,200);
 assert.equal((await read(base,sessionAPI,retired)).account,null);
 assert.equal((await read(base,inviteAPI,null)).status,'revoked');
 await createSnapshot(active,current);
 const [hOld,hCurrent]=await Promise.all([hash(old),hash(current)]);
 const before=await preflightSnapshot(current,old,{at:clock});
 assert.equal(before.counts.activeCandidateSessionsAbsentFromCurrent,1);
 assert.equal(before.counts.pendingCandidateInvitesAbsentFromCurrent,1);
 assert(before.findings.some(x=>x.code==='candidate-only-access'));
 await copyFile(old,clone,constants.COPYFILE_EXCL);
 const disposable=await serve(clone);
 assert.ok((await read(disposable,sessionAPI,retired)).account?.home);
 assert.equal((await read(disposable,inviteAPI,null)).status,'valid');
 assert.equal((await call(disposable,'/api/family/logout',retired,{})).status,200);
 assert.equal((await call(disposable,'/api/family/revoke-invite',keeper,{id})).status,200);
 assert.equal((await read(disposable,sessionAPI,retired)).account,null);
 assert.equal((await read(disposable,inviteAPI,null)).status,'revoked');
 assert.ok((await read(disposable,sessionAPI,keeper)).account?.home);
 assert.equal((await read(base,sessionAPI,retired)).account,null);
 assert.equal((await read(base,inviteAPI,null)).status,'revoked');
 assert.deepEqual(await Promise.all([hash(old),hash(current)]),[hOld,hCurrent]);
 console.log('PASS: old synthetic session and invitation are flagged, then revoked only on a disposable copy; current administrator and sealed snapshots remain unchanged.');
}finally{
 try{for(const app of servers)await new Promise((resolve,reject)=>app.close(e=>e&&e.code!=='ERR_SERVER_NOT_RUNNING'?reject(e):resolve()));}
 finally{await rm(folder,{recursive:true,force:true});}
}
