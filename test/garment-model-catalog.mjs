import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {modelCatalog} from '../app/garment-model-catalog.mjs';

const gpt={id:'gpt-4o',name:'GPT 4o',cost:{input:0,output:10,cache_read:1},limit:{context:128000,input:100000,output:16384},
 modalities:{input:['text','image'],output:['text']},reasoning:false,temperature:true,tool_call:true,structured_output:false,status:'deprecated',description:'do not store'};
const catalog={openai:{name:'OpenAI',models:{'gpt-4o':gpt,shared:{id:'shared'},only:{id:'only'}}},
 anthropic:{name:'Anthropic',models:{'claude-sonnet-4-6':{id:'claude-sonnet-4-6'}}},
 google:{name:'Google',models:{'gemini-2.5-flash':{id:'gemini-2.5-flash'}}},
 other:{name:'Other',models:{'claude-sonnet-4-6':{id:'claude-sonnet-4-6'},'gemini-2.5-flash':{id:'gemini-2.5-flash'},'gpt-4o':{id:'gpt-4o'},shared:{id:'shared'}}},
 openrouter:{name:'OpenRouter',models:{'openai/gpt-4o':{id:'openai/gpt-4o',cost:{input:7}}}}};
const query=(model,format='openai',baseURL='https://private.example/v1')=>({model,format,baseURL,apiKey:'sk-private'});
function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const state={db,lookup:modelCatalog(db),now:1700000000000,respond:()=>Response.json(catalog)};
 t.mock.method(Date,'now',()=>state.now);
 state.calls=t.mock.method(globalThis,'fetch',async()=>state.respond()).mock;
 return state;
}

test('model catalog coalesces callers, persists only safe public fields and ignores query secrets',async t=>{
 const f=fixture(t);
 const [a,b,c]=await Promise.all([f.lookup(query('gpt-4o','responses')),f.lookup(query('my-private-model')),f.lookup(query('gpt-4o'))]);
 assert.equal(f.calls.callCount(),1);
 const [url,options]=f.calls.calls[0].arguments;
 assert.equal(url,'https://models.dev/api.json');
 assert.deepEqual(Object.keys(options).sort(),['credentials','redirect','signal']);
 assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert(options.signal instanceof AbortSignal);
 assert.deepEqual(b,{state:'fresh',updatedAt:f.now,info:null});
 assert.deepEqual(a,c);
 const {description,...safe}=gpt;
 assert.deepEqual(a.info,{provider:'OpenAI',...safe,cost:{input:0,output:10}});
 a.info.modalities.input.length=0;
 assert.deepEqual(await f.lookup(query('gpt-4o')),c);
 const persisted=f.db.prepare('SELECT data FROM garment_model_catalog').get().data;
 assert.doesNotMatch(persisted,/my-private-model|sk-private|private.example|do not store|cache_read/);
 f.now+=86400000-1;
 assert.deepEqual(await modelCatalog(f.db)(query('gpt-4o')),c);
 assert.equal(f.calls.callCount(),1);
});

test('model catalog prefers exact official and gateway matches, preserves ambiguity and versions',async t=>{
 const {lookup}=fixture(t);
 for(const [model,provider,format,url] of [
  ['gpt-4o','OpenAI','responses'],['claude-sonnet-4-6','Anthropic','anthropic'],['models/gemini-2.5-flash','Google','gemini'],
  ['openai/gpt-4o','OpenRouter','openai','https://openrouter.ai/api/v1'],['proxy/openai/gpt-4o','OpenAI'],
  ['proxy/other/shared','Other'],['shared','OpenAI','openai','https://api.openai.com/v1'],['proxy/only','OpenAI']
 ])assert.equal((await lookup(query(model,format,url))).info?.provider,provider,model);
 for(const model of ['shared','proxy/shared','gpt-4o-latest','claude-sonnet','gpt-4','toString','__proto__'])assert.equal((await lookup(query(model))).info,null);
 assert.equal((await lookup(query('shared','openai','https://api.openai.com.example.org'))).info,null);
});

test('catalog serves stale data after failed refresh, retries after backoff and atomically replaces the cached record',async t=>{
 const f=fixture(t),q=query('gpt-4o'),first=await f.lookup(q);
 f.now+=86400000;
 f.respond=()=>Response.json({broken:{models:{bad:{}}}});
 const stale={...first,state:'stale'};
 assert.deepEqual(await f.lookup(q),stale);
 assert.deepEqual(await f.lookup(q),stale);
 assert.equal(f.calls.callCount(),2);
 f.now+=60000;
 f.respond=()=>Response.json({openai:{models:{'gpt-4o':{id:'gpt-4o',name:'New'}}}});
 const next=await f.lookup(q);
 assert.equal(next.state,'fresh');assert.equal(next.info.name,'New');assert.equal(next.updatedAt,f.now);
 assert.equal(f.calls.callCount(),3);
 assert.deepEqual(await modelCatalog(f.db)(q),next);
});

test('cold failures are bounded, deduplicated and never overwrite a cache with junk',async t=>{
 const f=fixture(t),q=query('gpt-4o');
 f.db.exec("INSERT INTO garment_model_catalog VALUES(1,1,'not json')");
 for(const respond of [()=>{throw Error('offline');},()=>new Response('',{status:503}),()=>new Response('wrong'),()=>Response.json(catalog,{headers:{'content-length':String(20*1024*1024)}})]){
  f.respond=respond;
  const before=f.calls.callCount();
  for(let i=0;i<2;i++)assert.deepEqual(await f.lookup(q),{state:'unavailable',updatedAt:null,info:null});
  assert.equal(f.calls.callCount(),before+1);
  f.now+=60000;
 }
 f.respond=()=>Response.json(catalog);
 assert.equal((await f.lookup(q)).state,'fresh');
});

test('catalog excludes invalid names, unsafe model IDs, untrusted types and out-of-range values',async t=>{
 const f=fixture(t);
 f.respond=()=>Response.json({other:{name:'<script>',models:{
  good:{id:'good',name:'x'.repeat(300),modalities:{input:['video','video','unknown',{},'pdf'],output:'text'},
   limit:{context:-1,input:1.5,output:'4'},cost:{input:-5,output:1e20},reasoning:'true',status:'evil'},
  bad:{id:'different'},'a\nb':{name:'bad'},['x'.repeat(300)]:{name:'bad'}
 }}});
 assert.deepEqual((await f.lookup(query('good'))).info,{provider:'other',id:'good',name:'good',modalities:{input:['video','pdf']}});
 for(const id of ['bad','a\nb','x'.repeat(300)])assert.equal((await f.lookup(query(id))).info,null);
});
