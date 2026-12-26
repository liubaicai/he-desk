import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import sharp from 'sharp';
import {createApp} from '../app/server.mjs';
import {processGarment} from '../app/garment-process.mjs';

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
test('new checked PNGs are calibrated exactly once, after image checks, with the joint verdict', {skip:installed?false:'npm run setup:garment-ai'},async()=>{
 const sample=await sharp('public/assets/samples/garments/sample-garment-cardigan-blue.png').flatten({background:'#fff'}).jpeg().toBuffer();
 const panel=v=>sharp({create:{width:128,height:128,channels:4,background:{r:v,g:v,b:v,alpha:1}}})
  .extend({top:5,bottom:5,left:5,right:5,background:'#0000'}).png().toBuffer();
 const face=await panel(175),rear=await panel(134);
 for(const match of ['same','different']){
  const result=await processGarment({garment:{category:'上装',name:'开衫'},active:()=>true,read:()=>sample,progress:()=>{},
   enhance:async base=>({...base,front:face.toString('base64'),back:rear.toString('base64'),enhanced:['vision','image'],fabricMatch:match})});
  assert.equal(result.details.fabricMatch,match);assert.equal(result.details.fabricCalibrated,true);
  assert.deepEqual(result.front,face);
  const raw=png=>sharp(png).raw().toBuffer();
  assert.deepEqual(await raw(result.back),await raw(match==='same'?face:rear));
 }
});

test('CPU garment pipeline, review, opt-in enhancement, cancellation and source invalidation',{skip:installed?false:'npm run setup:garment-ai'},async t=>{
 const calls=[],redraws=[];
 let badFront=false;
 const mock=createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  calls.push(req.url);
  if(!req.url.endsWith('/edits'))return res.end(JSON.stringify({choices:[{message:{content:'{"template":"cardigan","color":"#ff0000"}'}}]}));
  const form=await new Response(Buffer.concat(chunks),{headers:{'content-type':req.headers['content-type']}}).formData();
  const image=sharp(await form.get('image').arrayBuffer());
  const redraw=await (badFront?image.tint('#ff0000'):image.linear([1,1,1,1],[2,3,4,0])).png().toBuffer();
  redraws.push(redraw);
  res.end(JSON.stringify({data:[{b64_json:redraw.toString('base64')}]}));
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
 await api('garment-ai/settings',{image:settings});
 const imageOnly=await run();assert.deepEqual(imageOnly.enhanced,[]);assert.deepEqual(calls,[]);
 assert.match(imageOnly.warnings.join(''),/未调用生图/);
 await api('garment-ai/settings',{vision:{...settings,intake:false},image:settings});
 const enhanced=await run();assert.deepEqual(enhanced.enhanced,['vision','image']);assert.equal(enhanced.color,local.color);
 assert.deepEqual(calls,['/v1/chat/completions','/v1/images/edits','/v1/images/edits']);
 const steps=(await api('jobs/'+enhanced.id)).events.map(e=>e.step).join(' ');
 assert.match(steps,/正在识别去背景.*重绘并核对正面.*重绘并核对背面.*透明重绘图生成 3D/);
 const texture=await sharp(await (await fetch(base+'/api/models/knit/texture/'+enhanced.id+'/front')).arrayBuffer()).raw().toBuffer();
 const expected=await sharp(redraws[0]).raw().toBuffer();
 for(let i=0;i<expected.length;i+=4)if(!expected[i+3])expected.fill(0,i,i+3);
 assert(texture.equals(expected));
 badFront=true;
 const rejected=await api('jobs',{...payload,regenerate:true});
 let result;
 for(let n=0;n<200;n++){
  result=await api('jobs/'+rejected.id);if(!['running','queued'].includes(result.status))break;
  await delay(100);
 }
 assert.equal(result.status,'failed',result.step);assert.match(result.step,/正面.*颜色差异/);
 assert.deepEqual(calls.slice(3),['/v1/chat/completions','/v1/images/edits']);
 assert.equal((await api('models/knit')).versions.some(v=>v.id===rejected.id),false);
 assert.equal((await api('models/knit')).active,local.id);
 const job=await api('jobs',{...payload,regenerate:true});await api('jobs/'+job.id+'/cancel',{});
 assert.equal((await api('jobs/'+job.id)).status,'cancelled');
 await api('records/garments/knit',{...item,back:item.photo},'PUT');
 assert.equal((await fetch(url+'front')).status,404);assert.equal(calls.length,5);
});
