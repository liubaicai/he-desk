import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {chromiumBin} from './chromium-bin.mjs';
import {resolveModel,baseRevision,textureRoot} from '../app/model-spec.mjs';

const v={template:'long-sleeve',id:'v1',base:baseRevision,color:'#00ff00',available:true,texture:true,fit:{width:20,length:-2},front:'https://example.org/file'};
const g={id:'g1',category:'上装',modelVersion:v};
test('only local photo references and bounded numeric fit pass through resolution',()=>{
 assert.deepEqual(resolveModel(g).model,{garment:'g1',version:'v1',template:v.template,color:v.color,base:v.base,texture:true,fit:{width:1.1,length:.9}});
 for(const id of ['..','a/b','%2f','//example.org','?v=1',null]){
  assert(resolveModel(g,{...v,id}).issue);
  assert.throws(()=>textureRoot(id,v.id));
 }
 assert(!('texture' in resolveModel(g,{...v,texture:v.front}).model));
});

// Run in a real WebGL context. Use asymmetric swatches and a clear strip to
// distinguish the two photographs, projection orientation and fabric fallback.
async function exercise(model){
 const errors=[];console.error=(...args)=>errors.push(args.join(' '));
 const {createStage}=await import('/app/stage.mjs');
 const el=document.querySelector('section'),original=window.fetch,urls=[];
 const png=async color=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,128,128);
  ctx.clearRect(32,0,20,128);
  return new Promise(resolve=>canvas.toBlob(resolve));
 };
  const front=await png('#ff0000'),back=await png('#0000ff');
  const coat=async color=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
   const ctx=canvas.getContext('2d');ctx.fillStyle=color;
   ctx.fillRect(37,4,54,120);ctx.fillRect(2,20,124,30);
   return new Promise(resolve=>canvas.toBlob(resolve));
  };
  const coatFront=await coat('#ff0000'),coatBack=await coat('#0000ff');
  // The studio pose has cuffs beside the hem, a narrow collar, and transparent
  // wedges between the sleeves and body. Sleeve colours differ from the torso.
  async function studio(back,joined=false){
   const image=document.createElement('canvas');image.width=image.height=256;
   const ctx=image.getContext('2d');
   ctx.fillStyle=back?'#00ffff':'#ff00ff';
   for(const sign of [-1,1]){
    ctx.save();ctx.translate(128,0);ctx.scale(sign,1);
    ctx.beginPath();ctx.moveTo(42,65);ctx.lineTo(79,82);ctx.lineTo(117,202);
    ctx.lineTo(joined?56:80,212);ctx.lineTo(50,122);ctx.fill();ctx.restore();
   }
   ctx.fillStyle=back?'#0000ff':'#ff0000';
   ctx.beginPath();ctx.moveTo(96,44);ctx.lineTo(160,44);ctx.lineTo(164,64);
   ctx.lineTo(184,74);ctx.lineTo(196,214);ctx.lineTo(60,214);
   ctx.lineTo(72,74);ctx.lineTo(92,64);ctx.fill();
   return new Promise(resolve=>image.toBlob(resolve));
  }
  const studioFront=await studio(false),studioBack=await studio(true),joinedBack=await studio(true,true);
  // Grey studio pose with a dark fold only along the inner sleeve edges.
  const neutral=document.createElement('canvas');neutral.width=neutral.height=256;
  const cloth=neutral.getContext('2d');cloth.fillStyle='#a2a2a2';
  cloth.fillRect(65,20,126,220);cloth.fillRect(16,45,224,30);
  cloth.fillRect(16,45,40,185);cloth.fillRect(200,45,40,185);
  cloth.fillStyle='#262626';cloth.fillRect(48,85,8,120);cloth.fillRect(200,85,8,120);
  const folded=await new Promise(resolve=>neutral.toBlob(resolve));
  async function pants(back,joined){
   const c=document.createElement('canvas');c.width=320;c.height=400;
   const ctx=c.getContext('2d'),mid=back?140:182,top=back?44:22,cut=back?170:145,gap=joined?0:back?35:14;
   ctx.beginPath();ctx.moveTo(mid-60,top);ctx.lineTo(mid+60,top);
   ctx.lineTo(mid+90,cut);ctx.lineTo(mid+96,370);ctx.lineTo(mid+gap,370);
   ctx.lineTo(mid,cut);ctx.lineTo(mid-gap,360);ctx.lineTo(mid-90,360);ctx.lineTo(mid-85,cut);ctx.closePath();
   ctx.clip();ctx.fillStyle=back?'#0000ff':'#ff0000';ctx.fillRect(0,0,320,400);
   ctx.fillStyle=back?'#00ffff':'#ff00ff';ctx.fillRect(0,cut,mid,400-cut);
   return new Promise(resolve=>c.toBlob(resolve));
  }
 const bitmaps=[],decode=window.createImageBitmap.bind(window);
 window.createImageBitmap=async(...args)=>{
  const image=await decode(...args);
  if(image.width===128&&image.height===128&&args.length===1)bitmaps.push(image);
  return image;
 };
 window.fetch=async (url,options)=>{
  if(typeof url!=='string'||!url.startsWith('/api/models/'))return original(url,options);
  urls.push(url);
  if(options.redirect!=='error'||options.mode!=='same-origin')throw Error('unsafe request');
  if(url.endsWith('missing/back'))return new Response(null,{status:404});
  if(url.includes('/folded/'))return new Response(folded);
  if(url.includes('/pants-'))return new Response(await pants(url.endsWith('/back'),url.includes('pants-touching')));
  if(url.includes('/studio/'))return new Response(url.endsWith('front')?studioFront:studioBack);
  if(url.includes('/joined/'))return new Response(url.endsWith('front')?studioFront:joinedBack);
  if(url.includes('/coat/'))return new Response(url.endsWith('front')?coatFront:coatBack);
  return new Response(url.endsWith('front')!==url.includes('/swapped/')?front:back);
 };
 model.fit={width:1.1,length:1.1};
 const stage=await createStage(el,[model],{fixed:true});
 const canvas=el.querySelector('canvas'),gl=canvas.getContext('webgl2');
 function sample(angle,measure=false){
  stage.angle(angle);stage.isolate(true);
  const pixels=new Uint8Array(canvas.width*canvas.height*4);
  gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  if(measure){
   const gray=[];
   for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>220)gray.push(pixels[i+1]);
   gray.sort((a,b)=>a-b);
   return {level:gray[gray.length>>1],dark:gray.filter(n=>n<80).length/gray.length};
  }
  const counts={red:0,blue:0,left:0,right:0,area:0,frontSleeve:0,backSleeve:0,wrongLeg:0};
  for(let i=0;i<pixels.length;i+=4){
   const [r,g,b,a]=pixels.subarray(i,i+4);
   if(a<128)continue;
   counts.area++;
   if(r>150&&g<80&&b<80)counts.red++;
   if(b>150&&r<80&&g<80)counts.blue++;
   if(r>130&&b>130&&g<80)counts.frontSleeve++;
    if(g>130&&b>130&&r<80)counts.backSleeve++;
    if(b>130&&Math.max(r,g)>130&&(i/4)%canvas.width>=canvas.width/2)counts.wrongLeg++;
   if(g>150&&r<80&&b<80)counts[(i/4)%canvas.width<canvas.width/2?'left':'right']++;
  }
  return counts;
 }
 const first=sample(0),reverse=sample(180),side=sample(90);
 let rejected=false;
 try{await stage.change([{...model,version:'missing'}]);}catch{rejected=true;}
 const afterFail=sample(0);
 await stage.change([{...model,version:'swapped'}]);
 const swapped=sample(0);
 await stage.change([{...model,fit:{width:.9,length:.9}}]);
 const narrow=sample(0);
 await stage.change([{...model,texture:false}]);
 const plain=sample(0);
 for(const template of ['short-sleeve','cardigan','puffer','skirt','floral-skirt','trousers','mary-jane','canvas-sneaker','knit-beanie','daisy-hat']){
  await stage.change([{...model,template}]);
  const a=sample(0),b=sample(180);
  if(errors.length||!a.red||!b.blue)throw Error('missing projection on '+template+JSON.stringify({a,b,first,reverse,errors:errors.slice(0,2)}));
 }
 // The flat sleeves stop high above the hem. A bounding-box projection
 // would show the green fallback fabric around the arms and lower torso.
 for(const template of ['puffer','long-sleeve','short-sleeve','cardigan']){
  await stage.change([{...model,template,version:'folded'}]);
  const sides=[sample(90,true),sample(-90,true)];
  if(sides.some(s=>!(s.dark<.02)))throw Error('inner fold on outside of '+template+JSON.stringify(sides));
  if(template==='puffer'){
   const levels=Array.from({length:24},(_,i)=>sample(i*15,true).level);
   if(!(Math.max(...levels)-Math.min(...levels)<=12))throw Error('uneven lighting '+levels);
  }
  await stage.change([{...model,template,version:'coat'}]);
  const a=sample(0),b=sample(180);
  if(!a.red||!b.blue||[a,b].some(s=>s.left+s.right>s.area*.015)||errors.length)
   throw Error('exposed base fabric '+template+JSON.stringify({a,b,errors:errors.slice(0,2)}));
  for(const version of ['studio','joined']){
   await stage.change([{...model,template,version}]);
   const front=sample(0),back=sample(180),views=[front,back,sample(90),sample(-90)];
   if(front.red<front.area*.25||back.blue<back.area*.25||front.frontSleeve<front.area*.07||back.backSleeve<back.area*.07||
      views.some(s=>s.left+s.right>s.area*.01)||views.slice(2).some(s=>Math.min(s.frontSleeve,s.backSleeve)<s.area*.04))
    throw Error(`incomplete ${version} wrap on ${template} `+JSON.stringify(views));
  }
 }
 for(const template of ['trousers','shorts'])for(const version of ['pants-separated','pants-touching']){
  await stage.change([{...model,template,version}]);
  const a=sample(0),b=sample(180),views=[a,b,sample(35),sample(90),sample(-90)];
  if(views.some(v=>v.area<500||v.left+v.right>v.area*.01)||a.frontSleeve<a.area*.035||b.backSleeve<b.area*.035||
     a.wrongLeg>a.area*.02||b.wrongLeg>b.area*.02||a.red<a.area*.25||b.blue<b.area*.25)
   throw Error(`incorrect leg projection ${template} ${version} `+JSON.stringify(views));
 }
 for(const template of ['dress','long-dress','shorts','knee-socks','ankle-socks']){
  await stage.change([{...model,template,version:'new-style'}]);
  const a=sample(0),b=sample(180);
  if(!a.red||!b.blue||errors.length)throw Error('failed photo projection '+template+JSON.stringify({a,b,errors:errors.slice(0,2)}));
 }
 const stale=stage.change([model]);
 await stage.change([{...model,version:'last',texture:false}]);await stale;
 const last=JSON.parse(el.dataset.mounted)[0];
 await stage.change([{...model,version:'hidden'},{...model,template:'puffer'}]);
 stage.dispose();
 const released=bitmaps.length>20&&bitmaps.every(bitmap=>bitmap.width===0);
 return {urls,first,reverse,side,rejected,afterFail,swapped,narrow,plain,last,released,clean:!el.dataset.mounted&&!el.querySelector('canvas')};
}

test('real GLBs project both sides, fit, restore and dispose', {timeout:60000},async t=>{
 const profile=await mkdtemp(join(tmpdir(),'garment-stage-'));
 const {promise,resolve,reject}=Promise.withResolvers();
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/result'){
   let data='';for await(const chunk of req)data+=chunk;
   res.end();resolve(JSON.parse(data));return;
  }
  if(path==='/'){
   res.setHeader('Content-Type','text/html');
   res.end(`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>canvas,section{width:384px;height:512px}</style><section><div class="fallback-stage"></div><span id="stage-label"></span></section>
   <script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/":"/three/"}}</script>
   <script type="module">const report=x=>fetch('/result',{method:'POST',body:JSON.stringify(x)});
   (${exercise})(${JSON.stringify(resolveModel(g).model)}).then(report,e=>report({error:String(e)+' '+e.stack}));</script>`);
   return;
  }
  const prefix=path.startsWith('/assets/models/')?'public':path.startsWith('/three/')?'node_modules':/^\/app\/(stage|model-spec|garment-texture)\.mjs$/.test(path)?'.':null;
  if(prefix)try{
   const bytes=await readFile(prefix+path);
   res.setHeader('Content-Type',path.endsWith('.glb')?'model/gltf-binary':path.endsWith('.json')?'application/json':'text/javascript');
   res.end(bytes);return;
  }catch{}
  res.writeHead(404);res.end();
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const browser=spawn(chromiumBin(),['--headless=new','--disable-background-networking','--no-proxy-server','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--user-data-dir='+profile,...(process.platform==='linux'?['--no-sandbox']:[]),'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
 const exited=new Promise(ok=>browser.once('close',ok));
 browser.once('error',reject);browser.once('exit',code=>reject(Error('Browser exited '+code)));
 t.after(async()=>{
  server.close();browser.kill();await exited;
  assert.equal(profile.startsWith(join(tmpdir(),'garment-stage-')),true);
  await rm(profile,{recursive:true,force:true,maxRetries:5});
 });
 const r=await promise;
 assert(!r.error,r.error);t.diagnostic(JSON.stringify(r.first)+' / '+JSON.stringify(r.reverse));
 assert.deepEqual(r.urls.slice(0,2),['/api/models/g1/texture/v1/front','/api/models/g1/texture/v1/back']);
 assert(r.first.red>1000&&r.first.blue<100&&r.reverse.blue>1000&&r.reverse.red<100);
 // A few pixels of the opposite side can be visible through the neck and cuffs.
 for(const view of [r.first,r.reverse])assert(view.left>1000&&view.left>50*view.right);
 assert(r.side.red>100&&r.side.blue>100);
 assert(r.rejected);assert.deepEqual(r.afterFail,r.first);
 assert(r.swapped.blue>1000&&r.swapped.red<100);
 assert(!r.urls.some(url=>url.includes('/hidden/')));assert(r.released);
 t.diagnostic(JSON.stringify({narrow:r.narrow,plain:r.plain,side:r.side}));
 assert(r.narrow.area<r.first.area);assert.equal(r.plain.red+r.plain.blue,0);
 assert.equal(r.last.version,'last');assert(!r.last.texture);assert(r.clean);
});
