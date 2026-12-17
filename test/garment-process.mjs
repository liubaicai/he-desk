import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import sharp from 'sharp';
import {createApp} from '../app/server.mjs';

export async function fixture(base){
 const api=async(path,data,method=data?'POST':'GET')=>{
  const res=await fetch(base+'/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const value=await res.json();assert.equal(res.status,200,JSON.stringify(value).slice(0,200));return value;
 };
 async function upload(side){
  const img=sharp('public/assets/samples/garments/sample-garment-cardigan-blue'+side+'.png').flatten({background:'#fff'});
  const src=await img.jpeg().toBuffer(),preview=await img.resize(160).jpeg().toBuffer();
  const header=Buffer.alloc(4);header.writeUInt32BE(preview.length);
  const response=await fetch(base+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([header,preview,src])});
  assert.equal(response.status,200);return (await response.json()).preview;
 }
 const item={name:'蓝开衫',category:'上装',care:'可穿',fit:'合身',photo:await upload(''),back:await upload('-back')};
 await api('records/garments/knit',item,'PUT');return {api,item};
}
const installed=existsSync('scripts/garment-ai/.venv/bin/python');
test('CPU garment pipeline, review, opt-in enhancement, cancellation and source invalidation',{skip:installed?false:'npm run setup:garment-ai'},async t=>{
 const calls=[],swatch=await sharp({create:{width:64,height:64,channels:3,background:'#227733'}}).png().toBuffer();
 const mock=createServer(async(req,res)=>{
  for await(const chunk of req)void chunk;
  calls.push(req.url);
  res.end(JSON.stringify(req.url.endsWith('/edits')?{data:[{b64_json:swatch.toString('base64')}]}:{choices:[{message:{content:'{"template":"cardigan","color":"#227733"}'}}]}));
 });
 const listen=async server=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));return 'http://127.0.0.1:'+server.address().port;};
 const base=await listen(await createApp({file:':memory:'})),baseURL=await listen(mock)+'/v1';
 const {api,item}=await fixture(base),payload={type:'garment-ai',kind:'garments',target:'knit'};
 const run=async()=>{
  const job=await api('jobs',payload);assert.equal((await api('jobs',payload)).id,job.id);
  for(let n=0;n<200;n++){
   const live=await api('jobs/'+job.id);
   if(!['running','queued'].includes(live.status)){assert.equal(live.status,'needs_review',live.step);break;}
   await delay(100);
  }
  const m=await api('models/knit'),v=m.versions.find(x=>x.id===job.id);
  assert(v?.texture&&v.available);assert.equal(v.status,'candidate');assert.equal(v.template,'cardigan');
  return v;
 };
 const local=await run();assert.deepEqual(local.enhanced,[]);assert.deepEqual(calls,[]);
 const url=base+'/api/models/knit/texture/'+local.id+'/';
 for(const side of ['front','back']){
  const res=await fetch(url+side);assert.equal(res.status,200);assert.match(res.headers.get('cache-control'),/no-store/);
  assert((await sharp(await res.arrayBuffer()).metadata()).hasAlpha);
 }
 assert.equal((await api('models/knit')).active,null);
 await api('models/knit/activate',{reviewed:true,expected:null,version:local.id});
 assert((await api('records')).garments.find(x=>x.id==='knit').modelVersion.texture);
 const settings={enabled:true,baseURL,model:'test'};
 await api('garment-ai/settings',{vision:settings,image:settings});
 const enhanced=await run();assert.deepEqual(enhanced.enhanced,['vision','image']);assert.equal(enhanced.color,'#227733');
 assert.deepEqual(calls,['/v1/chat/completions','/v1/images/edits','/v1/images/edits']);
 assert.equal((await api('models/knit')).active,local.id);
 const job=await api('jobs',{...payload,regenerate:true});await api('jobs/'+job.id+'/cancel',{});
 assert.equal((await api('jobs/'+job.id)).status,'cancelled');
 await api('records/garments/knit',{...item,back:item.photo},'PUT');
 assert.equal((await fetch(url+'front')).status,404);assert.equal(calls.length,3);
});
