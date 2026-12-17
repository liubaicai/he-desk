import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {cdnAPI} from '../app/cdn-server.mjs';

const admin={id:'a',home:'A',role:'admin'};
const actor=JSON.stringify(['a','A']);
const defaults={enabled:false,baseURL:'',models:true,images:true,engine:true,strategy:'auto',lanFirst:true};
const config={...defaults,enabled:true,baseURL:'https://cdn.example.org/assets',engine:false,strategy:'cdn'};

function setup(t,{local=false,publicOrigin,acceptsGzip}={}){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const family={local,session:req=>req.user};
 const options={family,publicOrigin,acceptsGzip};
 const api=cdnAPI(db,options);
 async function call(route,{user=admin,data,method=data===undefined?'GET':'POST',headers={},body=()=>data,handler=api}={}){
  const req={method,user,headers:{host:'home.test','content-type':'application/json; charset=utf-8',...headers}};
  let result;
  const res={writeHead(code,headers){assert.equal(code,200);result={headers};},end(bytes){result.bytes=bytes;}};
  const handled=await handler.handle('/api/cdn/'+route,req,res,body,(_,code,value)=>{assert.equal(code,200);result=value;});
  assert.equal(handled,true);
  return result;
 }
 return {call,api,reopen:()=>cdnAPI(db,options)};
}

test('CDN settings are opt-in, persistent and scoped to the household',async t=>{
 const {call,reopen}=setup(t);
 assert.deepEqual(await call('settings'),{actor,...defaults});
 assert.deepEqual(await call('status'),{enabled:false});
 const saved=await call('settings',{data:{actor,...config,baseURL:' https://CDN.example.org/assets/// '}});
 assert.deepEqual(saved,{actor,...config});
 assert.deepEqual(await call('settings',{handler:reopen()}),saved);
 for(const role of ['admin','editor','viewer'])assert.deepEqual(await call('status',{user:{...admin,role}}),config);
 const other={...admin,home:'B'};
 assert.deepEqual(await call('settings',{user:other}),{actor:JSON.stringify(['a','B']),...defaults});
 assert.deepEqual(await call('status',{user:other}),{enabled:false});
 assert.deepEqual(await call('settings',{data:{actor,enabled:false}}),{...saved,enabled:false});
 assert.deepEqual(await call('status'),{enabled:false});
 const local=setup(t,{local:true}),user={...admin,home:''};
 const localSettings=await local.call('settings',{user});
 assert.deepEqual(await local.call('settings',{user,data:{actor:localSettings.actor,...config}}),{actor:localSettings.actor,...config});
});

test('CDN roles, membership, HTTP verbs, content type and same-origin checks',async t=>{
 const {call,api}=setup(t);
 assert.equal(await api.handle('/api/another',{}),false);
 for(const route of ['settings','status','files','package']){
  await assert.rejects(call(route,{user:null}),{code:401});
  await assert.rejects(call(route,{user:{...admin,home:''}}),{code:403});
  await assert.rejects(call(route,{method:'DELETE'}),{code:405});
  for(const headers of [{'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'},{origin:'http://other.test'},{origin:'null'}]){
   await assert.rejects(call(route,{headers}),{code:403});
  }
 }
 for(const role of ['viewer','editor']){
  const user={...admin,role};
  await assert.rejects(call('settings',{user}),{code:403});
  await assert.rejects(call('settings',{user,data:{actor,...config}}),{code:403});
  await assert.rejects(call('package',{user}),{code:403});
 }
 const data={actor,...config};
 await assert.rejects(call('settings',{data,headers:{'content-type':'text/plain'}}),{code:415});
 await assert.rejects(call('settings',{data,headers:{origin:'https://other.test'}}),{code:403});
 const proxy=setup(t,{publicOrigin:'https://house.test'});
 assert.deepEqual(await proxy.call('settings',{data,headers:{origin:'https://house.test'}}),data);
});

test('CDN settings reject stale forms and recheck authorization after reading JSON',async t=>{
 const {call}=setup(t);
 await assert.rejects(call('settings',{data:config}),{code:403});
 for(const user of [{...admin,id:'b'},{...admin,home:'B'},{...admin,role:'viewer'}]){
  const data={actor,...config};
  await assert.rejects(call('settings',{user,data}),{code:403});
  await assert.rejects(call('settings',{data,body:req=>{req.user=user;return data;}}),{code:403});
 }
 assert.deepEqual(await call('settings'),{actor,...defaults});
});

test('CDN accepts HTTPS or explicit loopback HTTP and rejects invalid settings atomically',async t=>{
 const {call}=setup(t);
 const save=patch=>call('settings',{data:{actor,...patch}});
 await assert.rejects(save({enabled:true}),{code:400});
 for(const baseURL of ['http://127.0.0.1:4000/test','http://localhost:8080','https://cdn.example.org']){
  const saved=await save({baseURL,enabled:true,strategy:'local'});
  assert.equal(saved.baseURL,baseURL);
 }
 const before=await call('settings');
 for(const baseURL of [null,'','/a','ftp://example.org','javascript:alert(1)','http://192.168.0.1','http://localhost.example.org',
  'http://127.1','http://2130706433','http://[::1]','https://user:pass@cdn.org','https://@cdn.org','https://cdn.org?#',
  'https://cdn.org?','https://cdn.org#','https://cdn.org\n','https://cdn.org\\example','https:///cdn.org','https://cdn.org/'+ 'a'.repeat(512)]){
  await assert.rejects(save({baseURL,images:false}),{code:400});
 }
 for(const patch of [{},{strategy:'random'},{enabled:'false'},{models:1},{engine:[]},{images:null},{lanFirst:0},{extra:true}]){
  await assert.rejects(save(patch),{code:400});
 }
 assert.deepEqual(await call('settings'),before);
});

test('CDN serves the public file list to members and an uncached ZIP only to admins',async t=>{
 // Exercise the HTTP contract independently of the separate full asset build tests.
 const source=`export async function cdnPack(){return {files:['base.glb'],zip:async()=>Buffer.from('PK')}}`;
 const hooks=registerHooks({resolve(name,ctx,next){
  if(name==='./cdn-pack.mjs')return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(source)};
  return next(name,ctx);
 }});
 t.after(()=>hooks.deregister());
 const {call}=setup(t,{acceptsGzip:value=>value==='gzip'});
 for(const role of ['viewer','editor','admin']){
  const plain=await call('files',{user:{...admin,role},headers:{'accept-encoding':'gzip;q=0'}});
  assert.deepEqual(JSON.parse(plain.bytes),['base.glb']);
  assert.equal(plain.headers['Content-Encoding'],undefined);
  assert.match(plain.headers['Cache-Control'],/^private/);
  assert.equal(plain.headers.Vary,'Accept-Encoding');
 }
 const request={headers:{'accept-encoding':'gzip'}};
 const [a,b]=await Promise.all([call('files',request),call('files',request)]);
 assert.equal(a.bytes,b.bytes);
 assert.equal(a.headers['Content-Encoding'],'gzip');
 assert.equal(a.headers['Content-Length'],a.bytes.length);
 assert.equal(a.headers.Vary,'Accept-Encoding');
 assert.match(a.headers['Cache-Control'],/^private/);
 assert.deepEqual(JSON.parse(gunzipSync(a.bytes)),['base.glb']);
 assert.equal((await setup(t).call('files',request)).headers['Content-Encoding'],undefined);
 const {bytes,headers}=await call('package');
 assert.equal(headers['Content-Type'],'application/zip');
 assert.equal(headers['Content-Length'],bytes.length);
 assert.match(headers['Content-Disposition'],/^attachment;.*\.zip/);
 assert.equal(headers['Cache-Control'],'no-store');
 assert.equal(bytes.toString(),'PK');
});
