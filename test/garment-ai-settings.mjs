import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import sharp from 'sharp';
import {garmentAI} from '../app/garment-ai-server.mjs';

const path='/api/garment-ai/settings';
const admin={id:'a',home:'A',role:'admin'};
const templates=[{id:'shirt',label:'短袖',category:'上衣'},{id:'pants',label:'长裤',category:'下装'}];
const raw={width:2,height:2,channels:4};
const pixels=[90,91,92,0,11,12,13,128,21,22,23,255,31,32,33,0];
const png=await sharp(Buffer.from(pixels),{raw}).png().withMetadata().toBuffer();
const local={front:png.toString('base64'),back:png.toString('base64'),category:'上衣',template:'top',color:'#abcdef',
 fit:{width:1,length:1},warnings:['local'],private:'never-include'};
const edited=await sharp({create:{width:4,height:4,channels:3,background:'#ff0000'}}).png().toBuffer();
const vision=(template='shirt')=>({choices:[{message:{content:JSON.stringify({template,color:'#ABC123'})}}]});
const edit={data:[{b64_json:edited.toString('base64')}]};
const opts={enabled:true,baseURL:'https://example.com/v1',model:'model',apiKey:'credential'};

function setup(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const family={local:false,session:req=>req.user};
 const ai=garmentAI(db,{family});
 async function settings(data,user=admin,body=()=>data){
  let result;
  const req={user,method:data?'POST':'GET',headers:{'content-type':'application/json'}};
  assert.equal(await ai.handle(path,req,null,body,(_,code,x)=>{assert.equal(code,200);result=x;}),true);
  return result;
 }
 return {settings,ai,family,db};
}
async function mock(t,respond){
 const calls=[];
 const server=createServer(async(req,res)=>{
  const chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  const call={path:req.url,headers:req.headers,body:Buffer.concat(chunks)};
  calls.push(call);
  res.setHeader('content-type','application/json');
  const data=await respond(call,res,calls.length);
  if(data)res.end(JSON.stringify(data));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>{server.closeAllConnections();server.close();});
 return {calls,baseURL:`http://127.0.0.1:${server.address().port}/v1`};
}

test('local default, admin checks, household isolation, persistence and key changes',async t=>{
 const {settings,ai,family,db}=setup(t);
 assert.deepEqual(ai.enabled('A:'),{vision:false,image:false});
 assert.equal(await ai.enhance('A:',local,templates),local);
 assert.equal(ai.revision('A:'),'0');
 await assert.rejects(settings(null,null),{code:401});
 for(const user of [{...admin,role:'viewer'},{...admin,role:'editor'},{...admin,home:''}]){
  await assert.rejects(settings(null,user),{code:403});
  await assert.rejects(settings({vision:opts},user),{code:403});
 }
 await assert.rejects(settings({},admin,req=>{req.user={...admin,home:'B'};return {vision:opts};}),{code:403});
 const saved=await settings({vision:opts});
 assert.ok(saved.vision.hasKey);
 assert.doesNotMatch(JSON.stringify([saved,await settings()]),/credential|apiKey/);
 assert.notEqual(ai.revision('A:'),'0');
 assert.equal(ai.revision('B:'),'0');
 assert.deepEqual(garmentAI(db,{family}).enabled('A:'),{vision:true,image:false});
 assert.equal((await settings(null,{...admin,home:'B'})).vision.hasKey,false);
 await assert.rejects(settings({actor:saved.actor,vision:opts},{...admin,home:'B'}),{code:403});
 assert.equal((await settings({vision:{apiKey:''}})).vision.hasKey,true);
 assert.equal((await settings({vision:{baseURL:'https://example.com/v2'}})).vision.hasKey,false);
 await settings({vision:opts});
 assert.equal((await settings({vision:{clearKey:true}})).vision.hasKey,false);
 family.local=true;
 await settings({image:opts},{...admin,home:''});
 assert.deepEqual(ai.enabled(''),{vision:false,image:true});
});

test('invalid settings cannot partially overwrite either service',async t=>{
 const {settings,ai}=setup(t);
 for(const baseURL of ['data:foo','https://key@host','https://host/v1?key=x','http://10.example.org','http://169.254.169.254','https://a#x','http://']){
  await assert.rejects(settings({vision:opts,image:{...opts,baseURL}}),{code:400});
 }
 await assert.rejects(settings({vision:{...opts,apiKey:'key\r\n'}}),{code:400});
 assert.equal(ai.revision('A:'),'0');
 await settings({image:{...opts,baseURL:'http://192.168.0.5:9999/v1/'}});
 assert.equal((await settings()).image.baseURL,'http://192.168.0.5:9999/v1');
});

test('only sanitized cutouts reach the two OpenAI endpoints, output retains exact local alpha',async t=>{
 const {settings,ai}=setup(t);
 const {baseURL,calls}=await mock(t,c=>c.path.endsWith('completions')?vision():edit);
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL,apiKey:'other-key'}});
 const out=await ai.enhance('A:',local,templates);
 assert.deepEqual(out.enhanced,['vision','image']);
 assert.equal(out.template,'shirt');assert.equal(out.color,'#abc123');assert.deepEqual(out.fit,local.fit);
 assert.deepEqual(calls.map(c=>c.path),['/v1/chat/completions','/v1/images/edits','/v1/images/edits']);
 assert.equal(calls[0].headers.authorization,'Bearer credential');
 const content=JSON.parse(calls[0].body).messages[0].content;
 assert.doesNotMatch(content[0].text,/pants/);
 const image=Buffer.from(content[1].image_url.url.split(',')[1],'base64');
 assert.equal((await sharp(image).metadata()).exif,undefined);
 assert.deepEqual([...(await sharp(image).raw().toBuffer()).subarray(0,4)],[0,0,0,0]);
 for(const call of calls.slice(1)){
  assert.equal(call.headers.authorization,'Bearer other-key');
  assert.ok(call.body.includes(image));
  assert.ok(call.body.includes('name="image"'));
 }
 for(const call of calls)assert.ok(!call.body.includes(local.private));
 for(const side of [out.front,out.back])assert.deepEqual([...await sharp(Buffer.from(side,'base64')).raw().toBuffer()],
  [0,0,0,0,255,0,0,128,255,0,0,255,0,0,0,0]);
});

test('independent switches and safe fallback for incompatible template or invalid edit',async t=>{
 const {settings,ai}=setup(t);
 const {baseURL,calls}=await mock(t,(c,res,n)=>c.path.endsWith('completions')?(n===1?vision('pants'):vision()):n===6?{data:[{url:'http://localhost/'}]}:edit);
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 const out=await ai.enhance('A:',local,templates);
 assert.deepEqual(out.enhanced,['image']);assert.equal(out.template,local.template);
 const next=await ai.enhance('A:',local,templates);
 assert.deepEqual(next.enhanced,['vision']);assert.equal(next.front,local.front);assert.equal(next.back,local.back);
 await settings({vision:{enabled:false}});
 assert.deepEqual((await ai.enhance('A:',local,templates)).enhanced,['image']);
 assert.equal(calls.length,8);
});

test('no redirect, no response details, bounded streamed payload and timeout',async t=>{
 const {settings,ai}=setup(t);
 const {baseURL,calls}=await mock(t,(c,res,n)=>{
  if(n===1){res.writeHead(307,{location:'/leak'});res.end();}
  if(n===2){res.write(' '.repeat(65536));res.end(JSON.stringify(vision()));}
  if(n===3){res.writeHead(500);res.end('private error: credential');}
  if(n===4)res.write('{');
 });
 await settings({vision:{...opts,baseURL}});
 const timeout=AbortSignal.timeout;
 for(let i=1;i<=4;i++){
  if(i===4)t.mock.method(AbortSignal,'timeout',ms=>timeout(Math.min(ms,250)));
  const out=await ai.enhance('A:',local,templates);
  assert.deepEqual(out.enhanced,[]);assert.equal(out.warnings.length,2);
  assert.doesNotMatch(JSON.stringify(out.warnings),/private|credential/);
  assert.equal(calls.length,i);
 }
});

test('opaque, stale and cancelled tasks never trigger new sends',async t=>{
 const {settings,ai}=setup(t);
 let active=true;
 const {baseURL,calls}=await mock(t,async(c,res,n)=>{
  if(n===1)active=false;
  if(n===2)await settings({image:{enabled:false}});
  return vision();
 });
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 await ai.enhance('A:',{...local,front:edited.toString('base64')},templates);
 await ai.enhance('A:',local,templates,{revision:'0'});
 await ai.enhance('A:',local,templates,{active:()=>false});
 assert.equal(calls.length,0);
 await ai.enhance('A:',local,templates,{active:()=>active});
 assert.equal(calls.length,1);
 await ai.enhance('A:',local,templates);
 assert.equal(calls.length,2);
});
