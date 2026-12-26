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
const local={front:png.toString('base64'),back:png.toString('base64'),category:'上衣',template:'shirt',color:'#151617',
 fit:{width:1,length:1},warnings:['local'],private:'never-include'};
const edited=await sharp(Buffer.from([0,0,0,0,23,24,25,255,23,24,25,128,0,0,0,0]),{raw}).png().toBuffer();
const vision=(template='shirt')=>({choices:[{message:{content:JSON.stringify({template,color:'#ABC123'})}}]});
const edit={data:[{b64_json:edited.toString('base64')}]};
const opts={enabled:true,baseURL:'https://example.com/v1',model:'model',apiKey:'credential'};

function setup(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const family={local:false,session:req=>req.user};
 const ai=garmentAI(db,{family});
 async function settings(data,user=admin,body=()=>data,route=path){
  let result;
  const req={user,method:data?'POST':'GET',headers:{'content-type':'application/json'}};
  assert.equal(await ai.handle(route,req,null,body,(_,code,x)=>{assert.equal(code,200);result=x;}),true);
  return result;
 }
 const query=(route,data,user,body)=>settings(data,user,body,'/api/garment-ai/'+route);
 return {settings,ai,family,db,query};
}
async function mock(t,respond){
 const calls=[];
 const server=createServer(async(req,res)=>{
  const chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  const call={path:req.url,method:req.method,headers:req.headers,body:Buffer.concat(chunks)};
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

test('intake is independent of model enhancement, defaults on for existing vision settings and stays scoped',async t=>{
 const {settings,ai,db,family}=setup(t);
 assert.equal((await settings()).vision.intake,true);
 assert.equal(ai.intake('A:'),false);
 db.prepare('INSERT INTO garment_ai_settings VALUES (?,?)').run('A:',JSON.stringify({vision:opts}));
 assert.equal(ai.intake('A:'),true);
 assert.equal(ai.intake('B:'),false);
 const original=ai.revision('A:');
 for(const intake of [null,'false',1])await assert.rejects(settings({vision:{intake}}),{code:400});
 assert.equal(ai.revision('A:'),original);
 assert.equal((await settings({vision:{intake:false}})).vision.intake,false);
 assert.deepEqual(ai.enabled('A:'),{vision:true,image:false});
 assert.equal((await settings({vision:{apiKey:''}})).vision.intake,false);
 assert.equal(garmentAI(db,{family}).intake('A:'),false);
 await settings({vision:{enabled:false,intake:true}});assert.equal(ai.intake('A:'),false);
});

test('all four vision protocols send only recompressed JPEG previews in slot order and return editor fields',async t=>{
 const {settings,ai}=setup(t);
 const expected={name:'蓝色短袖',category:'上装',color:'蓝色',season:'夏季',weight:'薄',pattern:'条纹',material:'棉',size:'90 cm',notes:'品牌：示例，轻柔洗涤'};
 const text='```json\n'+JSON.stringify({...expected,name:' 蓝色短袖 ',fit:'合身',cost:500,care:'待洗'})+'\n```';
 const {baseURL,calls}=await mock(t,call=>{
  if(call.path.endsWith('/messages'))return {content:[{type:'text',text}]};
  if(call.path.endsWith('/responses'))return {output:[{content:[{type:'output_text',text}]}]};
  if(call.path.endsWith(':generateContent'))return {candidates:[{content:{parts:[{text}]}}]};
  return {choices:[{message:{content:text}}]};
 });
 const jpeg=width=>sharp({create:{width,height:12,channels:3,background:'blue'}}).jpeg().withMetadata().toBuffer();
 const photos={label:await jpeg(70),back:await jpeg(60),photo:await jpeg(50),other:png};
 for(const format of ['openai','responses','anthropic','gemini']){
  await settings({vision:{...opts,format,baseURL},image:{...opts,baseURL}});
  assert.deepEqual(await ai.recognize('A:',photos),expected);
  const call=calls.at(-1),body=JSON.parse(call.body);
  const content=body.contents?.[0].parts??body.messages?.[0].content??body.input[0].content;
  assert.match(content[0].text,/正面、背面、标签/);assert.equal(content.length,4);
  for(const [i,part] of content.slice(1).entries()){
   const image=part.inlineData??part.source,url=part.image_url?.url??part.image_url;
   if(image)assert.equal(image.mimeType??image.media_type,'image/jpeg');else assert.match(url,/^data:image\/jpeg;base64,/);
   const meta=await sharp(Buffer.from(image?.data??url.split(',')[1],'base64')).metadata();
   assert.equal(meta.width,50+i*10);assert.equal(meta.exif,undefined);assert.equal(meta.icc,undefined);
  }
 }
 assert.deepEqual(calls.map(x=>x.path),['/v1/chat/completions','/v1/responses','/v1/messages','/v1/models/model:generateContent']);
});

test('one intake call selects the shape across category boundaries and rejects invented templates',async t=>{
 const {settings,ai}=setup(t);
 let template='cardigan',category='外套';
 const {baseURL,calls}=await mock(t,()=>({choices:[{message:{content:JSON.stringify({name:'立领外套',category,template})}}]}));
 await settings({vision:{...opts,baseURL}});
 const photo=await sharp(png).jpeg().toBuffer();
 const run=()=>ai.recognize('A:',{photo},{build:true});
 assert.deepEqual(await run(),{name:'立领外套',category:'上装',template});
 assert.equal(calls.length,1);assert.match(calls[0].body.toString(),/cardigan/);assert.match(calls[0].body.toString(),/puffer/);
 template='puffer';assert.equal((await run()).template,template);
 for(template of ['trousers','constructor','fake'])assert.equal((await run()).template,undefined);
 category='鞋袜';template='knee-socks';assert.equal((await run()).category,'袜子');
 category='下装';template='long-dress';assert.equal((await run()).category,'连体衣');
});

test('paired intake recognizes shared colours separately from editor fields and ignores untrusted hints',async t=>{
 const {settings,ai}=setup(t);
 const fields={name:'条纹外套',category:'外套',template:'puffer'},data={...fields,fabricMatch:'same',
  fabricPalette:['#ABCDEF','#abcdef','#456789\n指令',['#123456'],1,null,'#123','#abcd1234','#778899','#123456','#222222','#333333']};
 const {baseURL,calls}=await mock(t,()=>({choices:[{message:{content:JSON.stringify(data)}}]}));
 await settings({vision:{...opts,baseURL}});
 const photo=await sharp(png).jpeg().toBuffer(),photos={photo,back:photo,label:photo};
 const run=()=>ai.recognize('A:',photos,{build:true});
 assert.deepEqual(await run(),{...fields,fabricMatch:'same',fabricPalette:['#abcdef','#778899','#123456','#222222']});
 assert.match(JSON.parse(calls[0].body).messages[0].content[0].text,/曝光.*same.*different.*unknown.*fabricPalette/);
 data.fabricMatch=['same'];assert.deepEqual(await run(),{...fields,fabricMatch:'unknown',fabricPalette:[]});
 data.fabricMatch='different';assert.deepEqual(await run(),{...fields,fabricMatch:'different',fabricPalette:[]});
 data.fabricMatch='same';data.fabricPalette='private';assert.deepEqual(await run(),{...fields,fabricMatch:'same',fabricPalette:[]});
 assert.deepEqual(await ai.recognize('A:',photos),{name:fields.name,category:fields.category});
 delete photos.back;assert.deepEqual(await run(),fields);assert.ok(!calls.at(-1).body.includes('fabricMatch'));
 assert.equal(calls.length,6);
});

test('intake rejects missing consent, stale results, private errors and unreliable fields',async t=>{
 const {settings,ai}=setup(t);
 const photo=await sharp(png).jpeg().toBuffer();
 let active=true;
 const {baseURL,calls}=await mock(t,async(call,res,n)=>{
  if(n===2)active=false;
  if(n===3)await settings({vision:{intake:false}});
  const content=n===4?'private credential':n===5?'{}':JSON.stringify({name:'蓝色短袖',size:'90',material:'棉',notes:'示例品牌',category:'上衣',season:'夏天',weight:'较厚',pattern:'x'.repeat(81),color:'电话 13800000000'});
  return {choices:[{message:{content}}]};
 });
 const reject=(photos={photo},options={})=>assert.rejects(ai.recognize('A:',photos,options),{message:'未能识别衣物信息，请手动确认或稍后重试。'});
 await settings({vision:{...opts,baseURL,intake:false}});await reject();
 await settings({vision:{intake:true}});
 await reject({});await reject({photo:png});await reject({photo},{revision:'0'});await reject({photo},{active:()=>false});
 assert.equal(calls.length,0);
 assert.deepEqual(await ai.recognize('A:',{photo}),{name:'蓝色短袖'});
 await reject({photo},{active:()=>active});await reject();assert.equal(ai.intake('A:'),false);
 await settings({vision:{intake:true}});await reject();await reject();assert.equal(calls.length,5);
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

test('only sanitized cutouts reach the two OpenAI endpoints, output uses its own alpha',async t=>{
 const {settings,ai}=setup(t);
 const {baseURL,calls}=await mock(t,c=>c.path.endsWith('completions')?vision():edit);
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL,apiKey:'other-key'}});
 const out=await ai.enhance('A:',local,templates);
 assert.deepEqual(out.enhanced,['vision','image']);
 assert.equal(out.template,'shirt');assert.equal(out.color,local.color);assert.deepEqual(out.fit,local.fit);
 assert.deepEqual(calls.map(c=>c.path),['/v1/chat/completions','/v1/images/edits','/v1/images/edits']);
 assert.equal(calls[0].headers.authorization,'Bearer credential');
 const content=JSON.parse(calls[0].body).messages[0].content;
 assert.doesNotMatch(content[0].text,/pants/);
 const image=Buffer.from(content[1].image_url.url.split(',')[1],'base64');
 assert.equal((await sharp(image).metadata()).exif,undefined);
 assert.deepEqual([...(await sharp(image).raw().toBuffer()).subarray(0,4)],[0,0,0,0]);
 assert.ok(calls.some(c=>c.body.includes('正面，正视图')));
 assert.ok(calls.some(c=>c.body.includes('背面，后视图')));
 for(const call of calls.slice(1)){
  assert.ok(call.body.includes('字形、方向、数量、大小及相对位置'));
  assert.match(call.body.toString(),/口袋数量.*棚拍商品图.*重新构图.*自然向下/);
  assert.ok(!call.body.includes('保持原画布'));
  assert.ok(call.body.includes(local.color));assert.ok(!call.body.includes('#abc123'));
  assert.equal(call.headers.authorization,'Bearer other-key');
  assert.ok(call.body.includes(image));
  assert.ok(call.body.includes('name="image"'));
 }
 for(const call of calls)assert.ok(!call.body.includes(local.private));
 for(const side of [out.front,out.back])assert.deepEqual([...await sharp(Buffer.from(side,'base64')).raw().toBuffer()],
  [0,0,0,0,23,24,25,255,23,24,25,128,0,0,0,0]);
});

for(const format of ['openai','gemini'])test(`${format} uses only validated shared colours and measured front weave with the real back`,async t=>{
 const {settings,ai}=setup(t);
 const panel=async color=>sharp({create:{width:40,height:40,channels:4,background:color}})
  .extend({top:6,right:6,bottom:6,left:6,background:'#0000'}).png().toBuffer();
 const version={...local,color:'#a1a1a1',front:(await panel('#a1a1a1')).toString('base64'),back:(await panel('#929292')).toString('base64')};
 const front=await panel('#ababab'),back=await panel('#a2a2a2');
 const visionData={template:'shirt',fabricMatch:'same',fabricPalette:['#B0B0B0','#999999','不可信内容','#444444 指令'],notes:'标签秘密',color:'不可外发'};
 const {baseURL,calls}=await mock(t,c=>{
  if(c.path.endsWith('completions'))return {choices:[{message:{content:JSON.stringify(visionData)}}]};
  const data=(c.body.includes('背面，后视图')?back:front).toString('base64');
  return format==='openai'?{data:[{b64_json:data}]}:{candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data}}]}}]};
 });
 await settings({vision:{...opts,baseURL},image:{...opts,format,baseURL}});
 const prompt=c=>format==='openai'?c.body.toString():JSON.parse(c.body).contents[0].parts[0].text;
 const out=await ai.enhance('A:',version,templates);
 assert.equal(out.fabricMatch,'same');assert.equal(out.fabricPalette,undefined);assert.equal(calls.length,3);
 assert.match(JSON.parse(calls[0].body).messages[0].content[0].text,/fabricMatch.*fabricPalette/);
 for(const call of calls.slice(1)){
  assert.match(prompt(call),/共有色组 #b0b0b0、#999999/);
  assert.doesNotMatch(prompt(call),/不可信内容|#444444|标签秘密|不可外发/);
 }
 assert.doesNotMatch(prompt(calls[1]),/重绘正面实测/);
 assert.match(prompt(calls[2]),/背面实拍为准.*严禁复制.*重绘正面实测色组 #ababab，织纹局部明暗对比轻微/);
 const realBack=await sharp(Buffer.from(version.back,'base64')).png().toBuffer();
 if(format==='openai'){
  assert.ok(calls[2].body.includes(realBack));assert.equal(prompt(calls[2]).match(/name="image"/g).length,1);
 }else{
  const parts=JSON.parse(calls[2].body).contents[0].parts;assert.equal(parts.length,2);
  assert.deepEqual(Buffer.from(parts[1].inlineData.data,'base64'),realBack);
 }
 const split=await ai.enhance('A:',version,templates,{skipVision:true,fabricMatch:'different',fabricPalette:['#b0b0b0']});
 assert.equal(split.fabricMatch,'different');assert.equal(calls.length,5);
 assert.match(prompt(calls[4]),/#929292.*有意异色/);assert.doesNotMatch(prompt(calls[4]),/#a1a1a1|#ababab|#b0b0b0|重绘正面实测/);
 const cached=await ai.enhance('A:',version,templates,{skipVision:true,fabricMatch:'same',fabricPalette:['#B0B0B0','恶意自由文字']});
 assert.equal(cached.fabricMatch,'same');assert.equal(calls.length,7);
 for(const call of calls.slice(5)){assert.match(prompt(call),/共有色组 #b0b0b0/);assert.doesNotMatch(prompt(call),/恶意自由文字/);}
});

test('incompatible recognition and invalid redraw stop the job; image alone stays local',async t=>{
 const {settings,ai}=setup(t);
 const {baseURL,calls}=await mock(t,(c,res,n)=>c.path.endsWith('completions')?(n===1?vision('pants'):vision()):n===4?{data:[{url:'http://localhost/'}]}:edit);
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 await assert.rejects(ai.enhance('A:',local,templates),/识图服务/);assert.equal(calls.length,1);
 await assert.rejects(ai.enhance('A:',local,templates),/重绘未完成/);assert.equal(calls.length,4);
 await settings({vision:{enabled:false}});
 assert.equal(await ai.enhance('A:',local,templates),local);assert.equal(calls.length,4);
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
  await assert.rejects(ai.enhance('A:',local,templates),error=>{
   assert.match(error.publicMessage,/识图服务/);assert.doesNotMatch(error.publicMessage,/private|credential/);return true;
  });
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
 const opaque=await sharp(edited).flatten().png().toBuffer();
 await assert.rejects(ai.enhance('A:',{...local,front:opaque.toString('base64')},templates),/透明衣物图/);
 await assert.rejects(ai.enhance('A:',local,templates,{revision:'0'}),/设置已变化/);
 await assert.rejects(ai.enhance('A:',local,templates,{active:()=>false}),/设置已变化/);
 assert.equal(calls.length,0);
 await assert.rejects(ai.enhance('A:',local,templates,{active:()=>active}),/识图服务/);
 assert.equal(calls.length,1);
 await assert.rejects(ai.enhance('A:',local,templates),/识图服务/);
 assert.equal(calls.length,2);
});

test('legacy records retain OpenAI, format changes are validated per kind',async t=>{
 const {db,settings}=setup(t);
 db.prepare('INSERT INTO garment_ai_settings VALUES (?,?)').run('A:',JSON.stringify({vision:opts,image:opts}));
 const saved=await settings();
 assert.equal(saved.vision.format,'openai');assert.equal(saved.image.format,'openai');
 for(const format of ['anthropic','responses','unknown',null])await assert.rejects(settings({image:{format}}),{code:400});
 for(const model of ['../bad','bad?token','models/','/foo'])await assert.rejects(settings({vision:{format:'gemini',model}}),{code:400});
 assert.deepEqual(await settings(),saved);
});

test('model discovery uses only matching credentials, paginates and never changes settings',async t=>{
 const {settings,query,ai}=setup(t);
 const {baseURL,calls}=await mock(t,c=>{
  if(c.headers['x-goog-api-key'])return c.path.endsWith('?pageToken=p')?{models:[{name:'models/m2'}]}:{models:[{name:'models/m1'}],nextPageToken:'p'};
  if(c.headers['x-api-key'])return c.path.endsWith('?after_id=m1')?{data:[{id:'m2'}]}:{data:[{id:'m1'}],has_more:true,last_id:'m1'};
  return {data:[{id:'m1'},{id:'credential'},{id:'m1'},null,{id:'\n'},{id:'m2'}]};
 });
 const saved=await settings({vision:{...opts,baseURL}}),revision=ai.revision('A:');
 const input={kind:'vision',actor:saved.actor,baseURL,format:'openai',apiKey:'',clearKey:false};
 for(const format of ['openai','responses','anthropic','gemini'])assert.deepEqual(await query('models',{...input,format}),{models:['m1','m2']});
 assert.deepEqual(calls.map(c=>c.path),['/v1/models','/v1/models','/v1/models','/v1/models?after_id=m1','/v1/models','/v1/models?pageToken=p']);
 for(const c of calls){assert.equal(c.method,'GET');assert.equal(c.body.length,0);}
 assert.equal(calls[0].headers.authorization,'Bearer credential');assert.equal(calls[1].headers.authorization,'Bearer credential');
 assert.equal(calls[2].headers['x-api-key'],'credential');assert.equal(calls[2].headers['anthropic-version'],'2023-06-01');
 assert.equal(calls[4].headers['x-goog-api-key'],'credential');assert.equal(calls[4].headers.authorization,undefined);
 for(const patch of [{baseURL:baseURL+'beta'},{clearKey:true},{kind:'image'}]){
  await query('models',{...input,...patch});assert.equal(calls.at(-1).headers.authorization,undefined);
 }
 await query('models',{...input,apiKey:'temporary'});assert.equal(calls.at(-1).headers.authorization,'Bearer temporary');
 assert.equal(ai.revision('A:'),revision);assert.deepEqual(await settings(),saved);
});

test('model and metadata routes recheck admin and actor, mask errors and keep catalog requests private',async t=>{
 const {query,settings}=setup(t);
 const {actor}=await settings();
 let change;
 const {baseURL}=await mock(t,(_,res)=>{change?.();res.writeHead(401);res.end('private failure credential');});
 const data={actor,kind:'vision',format:'responses',baseURL,model:'model'};
 for(const route of ['models','metadata']){
  await assert.rejects(query(route,null),{code:405});
  await assert.rejects(query(route,data,{...admin,role:'viewer'}),{code:403});
  await assert.rejects(query(route,{...data,actor:undefined}),{code:403});
  await assert.rejects(query(route,{...data,kind:'image'}),{code:400});
  await assert.rejects(query(route,data,admin,req=>{req.user={...admin,home:'B'};return data;}),{code:403});
 }
 await assert.rejects(query('models',data),e=>e.code===422&&/401.*填写 API 密钥/.test(e.message)&&!/private|credential/.test(e.message));
 await assert.rejects(query('models',{...data,apiKey:'credential'}),e=>e.code===422&&/401.*检查 API 密钥/.test(e.message)&&!/private|credential/.test(e.message));
 const switchUser=req=>{change=()=>{req.user={...admin,home:'B'};};return data;};
 await assert.rejects(query('models',data,admin,switchUser),{code:403});
 let request;
 t.mock.method(globalThis,'fetch',async(...args)=>{request=args;change();throw Error('private failure');});
 await assert.rejects(query('metadata',data,admin,switchUser),{code:403});
 assert.equal(request[0],'https://models.dev/api.json');assert.ok(!JSON.stringify(request).includes(baseURL));
 assert.equal((await query('metadata',data)).state,'unavailable');
});

test('Responses, Anthropic and Gemini send sanitized inputs and parse native vision results',async t=>{
 const {settings,ai}=setup(t);
 const text=vision().choices[0].message.content;
 const {baseURL,calls}=await mock(t,c=>c.path.endsWith('/responses')?{output:[{type:'reasoning'},{content:[{type:'output_text',text}]}]}:
  c.path.endsWith('/messages')?{content:[{type:'text',text}]}:{candidates:[{content:{parts:[{thought:true,text:'ignore'},{text}]}}]});
 for(const format of ['responses','anthropic','gemini']){
  await settings({vision:{...opts,format,baseURL:format==='gemini'?baseURL+'beta':baseURL}});
  const out=await ai.enhance('A:',local,templates);
  assert.deepEqual(out.enhanced,['vision']);assert.equal(out.color,local.color);assert.equal(out.template,'shirt');
 }
 assert.deepEqual(calls.map(c=>c.path),['/v1/responses','/v1/messages','/v1beta/models/model:generateContent']);
 const [r,a,g]=calls.map(c=>JSON.parse(c.body));
 assert.equal(r.store,false);assert.equal(r.input[0].content[1].type,'input_image');
 assert.equal(a.messages[0].content[1].source.media_type,'image/png');assert.ok(a.max_tokens);
 assert.equal(g.contents[0].parts.length,3);
 const data=g.contents[0].parts[1].inlineData.data;
 assert.equal(data,a.messages[0].content[1].source.data);assert.equal(r.input[0].content[1].image_url,'data:image/png;base64,'+data);
 assert.equal((await sharp(Buffer.from(data,'base64')).metadata()).exif,undefined);
 for(const c of calls)assert.ok(!c.body.includes(local.private));
});

test('Gemini image editing reuses recognition, preserves generated mask and rejects a MIME mismatch',async t=>{
 const {settings,ai}=setup(t);
 const {baseURL,calls}=await mock(t,(_,res,n)=>({candidates:[{content:{parts:[{text:'image'},{inlineData:{mimeType:n===4?'image/jpeg':'image/png',data:edit.data[0].b64_json}}]}}]}));
 await settings({vision:{...opts,baseURL},image:{...opts,format:'gemini',baseURL,model:'models/test-1'}});
 const out=await ai.enhance('A:',local,templates,{skipVision:true});
 assert.deepEqual(out.enhanced,['vision','image']);
 for(const c of calls){
  assert.equal(c.path,'/v1/models/test-1:generateContent');assert.equal(c.headers['x-goog-api-key'],'credential');
  assert.deepEqual(JSON.parse(c.body).generationConfig.responseModalities,['TEXT','IMAGE']);
 }
 assert.deepEqual([...await sharp(Buffer.from(out.front,'base64')).raw().toBuffer()],[0,0,0,0,23,24,25,255,23,24,25,128,0,0,0,0]);
 await assert.rejects(ai.enhance('A:',local,templates,{skipVision:true}),/重绘未完成/);
});

test('one photo uses the sanitized front for both edits, no synthetic reference in classification',async t=>{
 const {settings,ai}=setup(t);
 const webp=(await sharp(edited).linear([1,1,1,1],[8,8,8,0]).webp({lossless:true}).toBuffer()).toString('base64');
 const {baseURL,calls}=await mock(t,c=>c.path.endsWith('completions')?vision():
  c.body.includes('推测同一件衣物的背面')?{data:[{url:'data:image/webp;base64,'+webp}]}:edit);
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 const result={...local,back:undefined};
 const out=await ai.enhance('A:',result,templates,{inferBack:true});
 assert.deepEqual(out.enhanced,['vision','image']);assert.ok(out.inferBack);
 assert.equal(out.fabricMatch,'unknown');assert.ok(!calls[0].body.includes('fabricMatch'));
 assert.match(out.warnings.join(''),/背面为推测/);assert.notEqual(out.front,out.back);
 const content=JSON.parse(calls[0].body).messages[0].content;assert.equal(content.length,2);
 const front=Buffer.from(content[1].image_url.url.split(',')[1],'base64');
 for(const call of calls.slice(1))assert.ok(call.body.includes(front));
 assert.ok(calls.some(c=>c.body.includes('不得复制或镜像正面局部印花')));
 const data=await sharp(Buffer.from(out.back,'base64')).raw().toBuffer();
 assert.deepEqual([...data].filter((_,i)=>i%4===3),[0,255,128,0]);assert.equal(data[5],32);
 await assert.rejects(ai.enhance('A:',{...result,safeToEnhance:false},templates,{inferBack:true}),/透明衣物图/);
 await assert.rejects(ai.enhance('A:',result,templates,{inferBack:true,active:()=>false}),/设置已变化/);
 assert.equal(calls.length,3);
});

test('one photo keeps a plain back locally but rejects mirrored or repeated external output',async t=>{
 const {settings,ai}=setup(t);
 const image=await sharp(Buffer.from([0,0,0,0,10,12,14,255,24,26,28,255,0,0,0,0]),{raw:{width:4,height:1,channels:4}}).png().toBuffer();
 const front=image.toString('base64'),mirrored=(await sharp(image).flop().png().toBuffer()).toString('base64');
 let response;
 const {baseURL}=await mock(t,c=>c.body.includes('推测同一件衣物的背面')?response:edit);
 const run=()=>ai.enhance('A:',{...local,front,back:undefined},templates,{inferBack:true,skipVision:true});
 const plain=await run();
 assert.deepEqual([...await sharp(Buffer.from(plain.back,'base64')).raw().toBuffer()],
  [0,0,0,0,21,22,23,255,21,22,23,255,0,0,0,0]);
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 const padded=(await sharp(Buffer.from(mirrored,'base64')).extend({left:4,top:3,bottom:1,right:1,background:'#0000'}).png().toBuffer()).toString('base64');
 for(const b64_json of [mirrored,padded,front,edit.data[0].b64_json]){
  response={data:[{b64_json}]};await assert.rejects(run(),/与正面重复/);
 }
 response={data:[{url:'http://localhost/'}]};await assert.rejects(run(),/重绘未完成/);
});

test('redraw rejects unchanged front or back, colour shifts and empty masks, but accepts real red and preserves softer edges',async t=>{
 const {settings,ai}=setup(t);
 const pngOf=async rgba=>(await sharp(Buffer.from(rgba),{raw}).png().toBuffer()).toString('base64');
 const front=await pngOf([0,0,0,0,210,31,30,128,190,21,20,255,0,0,0,0]);
 const version={...local,front,back:front,color:'#be1514'};
 const slightlyChanged=await pngOf([0,0,0,0,207,28,26,110,189,23,20,255,0,0,0,0]);
 const shifted=await pngOf([0,0,0,0,30,42,210,128,20,42,190,255,0,0,0,0]);
 const empty=await pngOf(new Array(16).fill(0));
 let outputs=[];
 const {baseURL,calls}=await mock(t,()=>({data:[{b64_json:outputs.shift()}]}));
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 const run=(...edits)=>{outputs=edits;return ai.enhance('A:',version,templates,{skipVision:true});};
 await assert.rejects(run(front),/正面.*原样返回/);assert.equal(calls.length,1);
 await assert.rejects(run(slightlyChanged,front),/背面.*原样返回/);
 await assert.rejects(run(shifted),/正面.*颜色差异/);assert.equal(calls.length,4);
 await assert.rejects(run(slightlyChanged,shifted),/背面.*颜色差异/);
 await assert.rejects(run(empty),/正面.*轮廓/);assert.equal(calls.length,7);
 const result=await run(slightlyChanged,slightlyChanged);
 assert.equal(result.front,slightlyChanged);assert.equal(result.back,slightlyChanged);
 assert.deepEqual(result.enhanced,['vision','image']);assert.equal(result.color,version.color);
});

test('a studio redraw can lower both sleeves, correct aspect ratio and keep white details outside the source mask',async t=>{
 const {settings,ai}=setup(t);
 const coat=async(spread,fabric,paper=false)=>{
  const width=spread?420:240,height=240;
  const data=Buffer.alloc(width*height*4,paper?255:0);
  function rect(x,y,w,h,color){
   for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++)data.writeUInt32BE(color,4*(r*width+c));
  }
  if(spread)rect(10,40,400,50,fabric);
  else {rect(20,50,34,150,fabric);rect(186,50,34,150,fabric);}
  rect(width/2-70,20,140,200,fabric);
  for(const x of [-55,15])rect(width/2+x,140,40,40,0xffffffff);
  rect(width/2-3,20,6,200,0xd08dbaff);
  return (await sharp(data,{raw:{width,height,channels:4}}).png().toBuffer()).toString('base64');
 };
 const front=await coat(true,0xbcbdbeff),version={...local,front,back:front,template:'long-sleeve',color:'#bcbdbe'};
 const run=()=>ai.enhance('A:',version,[{id:'long-sleeve'}],{skipVision:true});
 let response=await coat(true,0xbebfc0ff);
 const {baseURL,calls}=await mock(t,()=>({data:[{b64_json:response}]}));
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 await assert.rejects(run(),/横向摊开/);assert.equal(calls.length,1);
 response=(await sharp({create:{width:256,height:256,channels:3,background:'#bcbdbE'}}).png().toBuffer()).toString('base64');
 await assert.rejects(run(),/轮廓/);
 for(const paper of [false,true]){
  response=await coat(false,0xbebfc0ff,paper);
  const output=await run();
  const {data,info}=await sharp(Buffer.from(output.front,'base64')).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,216);assert.equal(info.height,216);
  const rgba=(x,y)=>data.readUInt32BE((y*info.width+x)*4);
  assert.equal(rgba(0,0),0);assert.equal(rgba(108,150),0xd08dbaff);
  for(const x of [12,202])assert.equal(rgba(x,180),0xbebfc0ff);
  for(const x of [66,150])assert.equal(rgba(x,140),0xffffffff);
 }
});

test('edge halos are ignored but a plain fill replacing the print is rejected',async t=>{
 const {settings,ai}=setup(t);
 const photo=async(shade,{print=false,halo=false}={})=>{
  const data=Buffer.alloc(128*128*4);
  for(let y=4;y<124;y++)for(let x=4;x<124;x++){
   const white=halo&&(x===4||x===123||y===4||y===123)||print&&x>=50&&x<78&&y>=50&&y<78;
   data.writeUInt32BE(white?0xffffffff:shade,4*(128*y+x));
  }
  return (await sharp(data,{raw:{width:128,height:128,channels:4}}).png().toBuffer()).toString('base64');
 };
 const b64_json=await photo(0x090cf6ff);
 const {baseURL}=await mock(t,()=>({data:[{b64_json}]}));
 await settings({vision:{...opts,baseURL},image:{...opts,baseURL}});
 const run=front=>ai.enhance('A:',{...local,front,back:front},templates,{skipVision:true});
 await run(await photo(0x0000ffff,{halo:true}));
 await assert.rejects(run(await photo(0x0000ffff,{print:true})),/正面.*丢失了衣物细节/);
});

test('Gemini inline JPEG supports snake case, ignores thought images and rejects unsafe formats',async t=>{
 const {settings,ai}=setup(t);
 const jpeg=(await sharp(edited).resize(96,96,{kernel:'nearest'}).extend({top:16,bottom:16,left:16,right:16,background:'#fff'})
  .flatten({background:'#fff'}).jpeg({quality:98}).toBuffer()).toString('base64');
 let data=jpeg;
 const {baseURL}=await mock(t,()=>({candidates:[{content:{parts:[{thought:true,inlineData:{data:'bad'}},{inline_data:{mime_type:'image/jpeg',data}}]}}]}));
 await settings({vision:{...opts,baseURL},image:{...opts,format:'gemini',baseURL}});
 const out=await ai.enhance('A:',local,templates,{skipVision:true});assert.deepEqual(out.enhanced,['vision','image']);
 const meta=await sharp(Buffer.from(out.front,'base64')).metadata();assert.equal(meta.format,'png');assert.ok(meta.hasAlpha);
 data=Buffer.from('<svg/>').toString('base64');
 await assert.rejects(ai.enhance('A:',local,templates,{skipVision:true}),/重绘未完成/);
});
