import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../app/server.mjs';
import {sendmail} from '../app/family-server.mjs';

// Opt-in smoke test. Neither the configured transport nor real recipients are used.
if(process.platform==='win32'||/\s/.test(process.execPath))throw Error('Use a POSIX shell and a Node executable path without spaces for this sendmail fixture.');
const tmp=await mkdtemp(join(tmpdir(),'he-desk-sendmail-pipe-'));
const fixture=join(tmp,'sendmail-local'), spool=join(tmp,'spool'), failure=join(tmp,'fail');
const scripted=`#!${process.execPath}
const fs=require('node:fs');
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=='-i'||args[1]!=='-t')process.exit(64);
const data=fs.readFileSync(0,'utf8');
if(!/^From: noreply@example\.test\\nTo: (owner|editor|retry)@example\.test\\n/.test(data))process.exit(65);
fs.appendFileSync(${JSON.stringify(spool)},JSON.stringify(data)+'\\n',{mode:0o600});
if(fs.existsSync(${JSON.stringify(failure)}))process.exit(75);
`;
await writeFile(fixture,scripted,{mode:0o700});
let now=Date.parse('2026-12-10T13:00:00Z');
const origin='https://isolated.example.test';
const app=await createApp({file:':memory:',mode:'mail',publicOrigin:origin,secure:true,now:()=>now,deliver:sendmail(fixture,'noreply@example.test')});
await new Promise(r=>app.listen(0,'127.0.0.1',r));
const local='http://127.0.0.1:'+app.address().port;
const api='/api/family/';
const post=(path,body,cookie='')=>fetch(local+path,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
const read=(path,cookie='')=>fetch(local+path,{headers:{cookie}});
const mail=async()=>((await readFile(spool,'utf8')).trim().split('\n').map(JSON.parse));
const otp=message=>{const match=/验证码：(\d{6})/.exec(message);assert(match);return match[1];};
async function login(email){
 const r=await post(api+'code',{email});assert.equal(r.status,200);
 const received=(await mail()).at(-1);
 assert(received.startsWith('From: noreply@example.test\nTo: '+email+'\n'));
 assert(received.includes('Content-Type: text/plain; charset=UTF-8'));
 const verify=await post(api+'verify',{email,code:otp(received)});assert.equal(verify.status,200);
 const header=verify.headers.get('set-cookie');
 assert.match(header,/HttpOnly/);assert.match(header,/SameSite=Lax/);assert.match(header,/Secure/);
 return header.split(';')[0];
}
try{
 const owner=await login('owner@example.test');
 assert.equal((await post(api+'setup',{finish:true,name:'验证小屋',nickname:'合成孩子',birth:'2024-06'},owner)).status,200);
 const invitation=await post(api+'new-invite',{role:'viewer',email:'editor@example.test'},owner);
 assert.equal(invitation.status,200);
 const created=await invitation.json();
 assert.equal((await mail()).length,1); // invitation is a manual link, not an unsolicited message.
 const viewer=await login('editor@example.test');
 assert.equal((await post(api+'accept',{token:created.path.split('/').at(-1)},viewer)).status,200);
 const session=await (await read(api+'session',viewer)).json();
 assert.equal(session.account.role,'viewer');
 assert.equal((await post('/api/records/books/not-allowed',{name:'无权新增'},viewer)).status,403);
 assert.equal((await post(api+'code',{email:'owner@example.test'})).status,429);
 const validHeaders=(await mail()).length;
 assert.equal((await post(api+'code',{email:'owner@example.test\nCc:other@example.test'})).status,400);
 assert.equal((await mail()).length,validHeaders);
 await writeFile(failure,'synthetic nonzero exit');
 const failed=await post(api+'code',{email:'retry@example.test'});assert.equal(failed.status,503);
 const result=await failed.json();assert.equal(result.retryAfter,60);
 assert.equal((await post(api+'verify',{email:'retry@example.test',code:otp((await mail()).at(-1))})).status,400);
 await rm(failure);now+=61000;
 await login('retry@example.test');
 assert.equal((await mail()).length,4);
 console.log('Native process pipe, scoped invite, secure cookie flags, injection rejection, nonzero retry: PASS (local synthetic fixture, no outbound email)');
}finally{
 app.closeAllConnections();await new Promise(r=>app.close(r));
 await rm(tmp,{recursive:true,force:true});
}
