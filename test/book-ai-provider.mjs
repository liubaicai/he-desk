import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import sharp from 'sharp';
import {garmentAI} from '../app/garment-ai-server.mjs';

const image=(width,height)=>sharp({create:{width,height,channels:3,background:'#236595'}});
const photo=await image(180,240).jpeg().withExif({IFD0:{Artist:'private'}}).toBuffer();
const artwork=(width,height)=>image(width,height).composite([{input:{create:{width:width/3,height:height/10,channels:3,background:'#efac4d'}}}]);
const png=await artwork(1500,2000).png().toBuffer();
const visionResult=fields=>Response.json({choices:[{message:{content:JSON.stringify(fields)}}]});
const editResult=bytes=>Response.json({data:[{b64_json:bytes.toString('base64')}]});
async function setup(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const ai=garmentAI(db,{family:{local:true,session:()=>({role:'admin',id:'parent'})}});
 const config={enabled:true,model:'test',baseURL:'https://example.invalid/v1',apiKey:'test-key'};
 const save=body=>ai.handle('/api/garment-ai/settings',{method:'POST',headers:{'content-type':'application/json'}},{},async()=>body,()=>{});
 await save({vision:{...config,intake:false}});
 const calls=[];
 const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected request');});
 const respond=fn=>mock.mock.mockImplementation(async(url,options)=>{calls.push({url,...options});return fn();});
 return {ai,save,config,calls,respond};
}

test('Book recognition is independent from garment intake and only sends four sanitized book slots',async t=>{
 const {ai,calls,respond}=await setup(t);
 assert.equal(ai.intake(''),false);
 respond(()=>visionResult({name:'  湖畔\n 小屋 ',author:'作者',translator:'译者',publisher:'出版',edition:'第二版',isbn:'0-306-40615-2',tag:'https://invalid',language:'中文',medium:'精装',format:'set',setCount:'3',minMonths:0,maxMonths:36,toc:'第一章',summary:'小故事',notes:'私有',price:88,photo:'bad'}));
 assert.deepEqual(await ai.recognizeBook('',{boxPhoto:photo,photo,copyrightPhoto:photo,tocPhoto:photo,back:photo,label:photo}),{name:'湖畔 小屋',author:'作者',translator:'译者',publisher:'出版',edition:'第二版',isbn:'9780306406157',language:'中文',medium:'精装',format:'set',setCount:3,minMonths:0,maxMonths:36,toc:'第一章',summary:'小故事'});
 assert.equal(calls.length,1);assert.equal(calls[0].url,'https://example.invalid/v1/chat/completions');
 const [prompt,...images]=JSON.parse(calls[0].body).messages[0].content;
 assert.match(prompt.text,/封面、版权页、目录、套装外盒/);assert.equal(images.length,4);
 for(const part of images){
  const info=await sharp(Buffer.from(part.image_url.url.split(',')[1],'base64')).metadata();
  assert.equal(info.format,'jpeg');assert.equal(info.exif,undefined);
 }
 respond(()=>visionResult({name:'书',author:'<script>',isbn:'9780306406158',publisher:'a'.repeat(161),minMonths:98,maxMonths:1,format:'single',setCount:2,language:'未知'}));
 assert.deepEqual(await ai.recognizeBook('',{copyrightPhoto:photo}),{name:'书',format:'single'});
 respond(()=>visionResult({isbn:'123',author:['bad'],minMonths:-1}));
 await assert.rejects(ai.recognizeBook('',{photo}),/未能识别图书/);
});

test('Book cover uses reference edits, removes metadata and bounds JPEG dimensions, size and ratio',async t=>{
 const {ai,save,config,calls,respond}=await setup(t);
 await save({image:config});
 respond(()=>editResult(png));
 const result=await ai.generateCover('',photo,{name:'湖畔小屋',author:'作者',notes:'private',summary:'不要外发'});
 assert.ok(Buffer.isBuffer(result)&&result.length<=2*1024**2);
 const info=await sharp(result).metadata();
 assert.equal(info.format,'jpeg');assert.equal(info.exif,undefined);assert.equal(info.width,1200);assert.equal(info.height,1600);
 assert.equal(calls.length,1);const [request]=calls;
 assert.equal(request.url,'https://example.invalid/v1/images/edits');assert.equal(request.redirect,'error');
 assert.equal(request.body.get('image').type,'image/jpeg');
 assert.equal((await sharp(Buffer.from(await request.body.get('image').arrayBuffer())).metadata()).exif,undefined);
 const prompt=request.body.get('prompt');
 assert.match(prompt,/还原重绘.*正封面.*占满矩形.*环境背景.*原色.*插画.*文字.*湖畔小屋/);
 assert.doesNotMatch(prompt,/private|不要外发/);
 // A square book photographed in portrait orientation must not gain white bands.
 respond(async()=>editResult(await artwork(180,180).jpeg().toBuffer()));
 const square=await ai.generateCover('',photo,{name:'绘本'});
 const {width,height}=await sharp(square).metadata();assert.equal(width,180);assert.equal(height,180);
 const [r,,b]=await sharp(square).extract({left:0,top:0,width:1,height:1}).raw().toBuffer();
 assert.ok(b>r+70);
});

test('Echoes, colour swaps, empty, transparent, tiny and malformed covers are rejected',async t=>{
 const {ai,save,config,respond}=await setup(t);
 await save({image:config});
 for(const [bytes,pattern] of [
  [photo,/原样/],[await sharp(photo).resize(360,480).png().toBuffer(),/原样/],
  [await artwork(180,240).recomb([[0,0,1],[0,1,0],[1,0,0]]).png().toBuffer(),/颜色/],
  [await image(180,240).negate().png().toBuffer(),/空白/],
  [await sharp(await artwork(180,240).jpeg().toBuffer()).ensureAlpha(.35).png().toBuffer(),/不完整/],
  [await image(20,20).png().toBuffer(),/尺寸/],[png.subarray(0,80),/有效/]
 ]){
  respond(()=>editResult(bytes));
  await assert.rejects(ai.generateCover('',photo,{name:'绘本'}),pattern);
 }
});

test('Gemini book APIs accept JPEG reference and inline image response',async t=>{
 const {ai,save,config,calls,respond}=await setup(t);
 await save({image:{...config,format:'gemini'},vision:{format:'gemini'}});
 const reply=part=>Response.json({candidates:[{content:{parts:[part]}}]});
 respond(()=>reply({text:'{"name":"绘本"}'}));
 const fields=await ai.recognizeBook('',{photo});assert.deepEqual(fields,{name:'绘本'});
 const jpeg=await artwork(180,240).jpeg().withExif({IFD0:{Artist:'private'}}).toBuffer();
 respond(()=>reply({inline_data:{data:jpeg.toString('base64'),mime_type:'image/jpeg'}}));
 const result=await ai.generateCover('',photo,fields);
 const metadata=await sharp(result).metadata();assert.equal(metadata.width,180);assert.equal(metadata.height,240);assert.equal(metadata.exif,undefined);
 for(const call of calls){
  assert.equal(call.headers['x-goog-api-key'],'test-key');assert.equal(call.url,'https://example.invalid/v1/models/test:generateContent');
  assert.equal(JSON.parse(call.body).contents[0].parts[1].inlineData.mimeType,'image/jpeg');
 }
});

test('Disabled, invalid, stale and revoked book requests cannot publish results',async t=>{
 const {ai,save,config,calls,respond}=await setup(t);
 const revision=ai.revision(''),fields={name:'绘本'};
 await assert.rejects(ai.generateCover('',photo,fields));
 await save({image:config});
 await assert.rejects(ai.generateCover('',photo,{}));
 for(const opt of [{revision},{active:()=>false}]){
  await assert.rejects(ai.recognizeBook('',{photo},opt));await assert.rejects(ai.generateCover('',photo,fields,opt));
 }
 await assert.rejects(ai.recognizeBook('other:',{photo}));await assert.rejects(ai.recognizeBook('',{}));
 for(const invalid of [png,Buffer.alloc(2*1024**2+1),photo.subarray(0,18)]){
  await assert.rejects(ai.recognizeBook('',{photo:invalid}));await assert.rejects(ai.generateCover('',invalid,fields));
 }
 assert.equal(calls.length,0);
 respond(async()=>{await save({vision:{enabled:false}});return visionResult({name:'书'});});
 await assert.rejects(ai.recognizeBook('',{photo}));
 await assert.rejects(ai.generateCover('',photo,fields));assert.equal(calls.length,1);
 await save({vision:{enabled:true}});
 let active=true;respond(()=>{active=false;return editResult(png);});
 await assert.rejects(ai.generateCover('',photo,fields,{active:()=>active}));
 respond(()=>Response.json({data:[{url:'https://example.invalid/download'}]}));
 await assert.rejects(ai.generateCover('',photo,fields));
 respond(async()=>editResult(await image(4097,12).png().toBuffer()));
 await assert.rejects(ai.generateCover('',photo,fields));
 assert.equal(calls.length,4);
});
