import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import sharp from 'sharp';
import {createApp} from '../app/server.mjs';

const isbn='9780306406157',otherISBN='9780140328721';
const jpeg=background=>sharp({create:{width:180,height:240,channels:3,background}}).jpeg().toBuffer();
const edited=await sharp(await jpeg('#b42a2a')).composite([{input:{create:{width:76,height:26,channels:3,background:'#ffeab1'}}}]).jpeg().toBuffer();
const target='book-intake',settings='/api/garment-ai/settings',draftPath='/api/records/drafts/'+target;

async function fixture(t,{failure,change,match=true,image=true}={}){
 const calls=[],images=[],recognitions=[],request=globalThis.fetch;
 const catalogLookup=async key=>{
  calls.push(['lookup',key]);
  return {isbn:match?isbn:otherISBN,name:'目录书名',publisher:'书目出版社',edition:'2023',author:'目录作者'};
 };
 const app=await createApp({file:':memory:',catalogLookup});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>app.close(resolve)));
 const base='http://127.0.0.1:'+app.address().port;
 const api=async(path,data,method='POST',status=200)=>{
  const response=await request(base+path,data&&{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const result=await response.json();
  assert.equal(response.status,status,`${path} ${JSON.stringify(result)}`);
  return result;
 };
 async function upload(color){
  const photo=await jpeg(color),size=Buffer.alloc(4);size.writeUInt32BE(photo.length);
  const response=await request(base+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([size,photo,photo])});
  const media=await response.json();assert.ok(response.ok&&media.preview,JSON.stringify(media));return media.preview;
 }
 const config={enabled:true,baseURL:'https://provider.invalid/v1',model:'book-test',apiKey:'dummy-key'};
 await api(settings,{vision:{...config,intake:false},image:{...config,enabled:image}});
 const flags=await api('/api/garment-ai/status');
 assert.equal(flags.vision,true);assert.equal(flags.intake,false);
 const draft=await api(draftPath,{kind:'books',name:'新图书',author:'家长填写',photo:await upload('#a02020'),copyrightPhoto:await upload('#20a020')},'PUT');
 const input={type:'photo-check',kind:'drafts',target,bookAI:true,revision:flags.revision,draftRev:draft._rev,lookup:true};
 const current=async()=> (await api('/api/records')).drafts.find(row=>row.id===target);
 // Keep the original fetch for local API requests. No actual supplier receives photos.
 let changed,changeError;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url===config.baseURL+'/chat/completions'){
   const content=JSON.parse(options.body).messages[0].content;
   recognitions.push(content[1].image_url.url);
   calls.push(['vision',content.filter(part=>part.type==='image_url').length]);
   if(failure==='vision')return new Response('private supplier error',{status:503});
   const fields={name:'识别书名',author:'识别作者',isbn,language:'中文',format:'single'};
   return Response.json({choices:[{message:{content:JSON.stringify(fields)}}]});
  }
  if(url===config.baseURL+'/images/edits'){
   calls.push(['image',options.body.get('image')?.type]);
   const source=Buffer.from(await options.body.get('image').arrayBuffer());
   images.push({source,prompt:options.body.get('prompt')});
   if(failure==='image'||failure==='once'&&images.length===1)return new Response('private supplier error',{status:502});
   // Change the input while the edit is outstanding, without relying on timing.
   try{
    if(change==='settings')changed=await api(settings,{vision:{enabled:false}});
    if(change==='draft')changed=await api(draftPath,{...draft,name:'家长后来改名'},'PUT');
   }catch(error){changeError=error;throw error;}
   const result=failure==='echo'?source:failure==='color'?await sharp(edited).negate().jpeg().toBuffer():failure==='broken'?edited.subarray(0,40):edited;
   return Response.json({data:[{b64_json:result.toString('base64')}]});
  }
  throw Error('unexpected external request');
 });
 async function settle(started){
  const deadline=Date.now()+5000;
  do{
   const job=await api('/api/jobs/'+started.id);
   if(changeError)throw changeError;
   if(!['queued','running','cancel_requested'].includes(job.status)){
    if(change)assert.ok(changed,'expected concurrent API change');
    assert.doesNotMatch(JSON.stringify(job),/private supplier error|dummy-key/);
    return job;
   }
   await delay(15);
  }while(Date.now()<deadline);
  assert.fail('book intake job did not settle');
 }
 const submit=async(overrides={})=>settle(await api('/api/jobs',{...input,...overrides}));
 const retry=async id=>settle(await api('/api/jobs/'+id+'/retry',{}));
 const run=async overrides=>(await submit(overrides)).status;
 return {api,run,submit,retry,draft,current,calls,images,recognitions,input,preview:path=>request(base+path)};
}

test('Book intake fills blanks, preserves manual values, edits the cover and confirms the updated draft',async t=>{
 const {api,submit,draft,current,calls,preview,input,images}=await fixture(t);
 await api('/api/jobs',{...input,draftRev:draft._rev+1},'POST',409);
 await api('/api/jobs',{...input,revision:'stale'},'POST',409);
 const job=await submit();assert.equal(job.status,'succeeded');assert.equal(job.coverStatus,'redrawn');
 assert.match(job.step,/已还原重绘封面/);assert.match(images[0].prompt,/识别书名.*识别作者.*书目出版社/);
 assert.doesNotMatch(images[0].prompt,/家长填写|2023|9780306406157/);
 assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg']]);
 const saved=await current();
 assert.equal(saved._rev,draft._rev+1);assert.equal(saved.author,draft.author);
 assert.equal(saved.name,'识别书名');assert.equal(saved.isbn,isbn);assert.equal(saved.language,'中文');
 assert.equal(saved.publisher,'书目出版社');assert.equal(saved.edition,'2023');
 assert.equal(saved.copyrightPhoto,draft.copyrightPhoto);assert.notEqual(saved.photo,draft.photo);
 const cover=await preview(saved.photo);assert.ok(cover.ok);
 const bytes=Buffer.from(await cover.arrayBuffer());assert.ok(bytes.length<=2*1024**2);
 assert.equal((await sharp(bytes).metadata()).format,'jpeg');
 const [red,,blue]=await sharp(bytes).resize(1,1).raw().toBuffer();assert.ok(red>blue+80);
 const [,green]=await sharp(bytes).extract({left:90,top:120,width:1,height:1}).raw().toBuffer();assert.ok(green>200,'edited cover art must be present');
 const {name,author,publisher,edition,language,format}=saved;
 const fields={name,author,publisher,edition,isbn,language,format};
 const path='/api/books/drafts/'+target+'/confirm';
 await api(path,{revision:draft._rev,fields},'POST',409);
 const {book}=await api(path,{revision:saved._rev,fields});
 assert.equal(book.photo,saved.photo);assert.equal(book.copyrightPhoto,draft.copyrightPhoto);
 assert.equal(book.publisher,saved.publisher);assert.equal(book.author,draft.author);assert.equal(book.isbn,isbn);
 const records=await api('/api/records');assert.equal(records.books.length,1);assert.equal(records.books[0].photo,saved.photo);
 assert.ok(!records.drafts?.some(row=>row.id===target));
});

test('Original photo can be chosen during review and is bound to the confirmation receipt',async t=>{
 const {api,run,draft,current}=await fixture(t);
 assert.equal(await run(),'succeeded');
 const saved=await current();assert.equal(saved.bookOriginal,draft.photo);
 const body={revision:saved._rev,fields:{name:saved.name,format:'single',isbn},useOriginal:true};
 const path='/api/books/drafts/'+target;
 const {book}=await api(path+'/confirm',body);assert.equal(book.photo,draft.photo);
 await api(path+'/receipt',{...body,useOriginal:false},'POST',409);
 assert.equal((await api(path+'/receipt',body)).book.photo,draft.photo);
});

test('Cover failure keeps the original photo and mismatched ISBN cannot supply publisher or edition',async t=>{
 const {submit,draft,current,calls}=await fixture(t,{failure:'image',match:false});
 const job=await submit();assert.equal(job.status,'failed');assert.equal(job.coverStatus,'failed');assert.match(job.step,/已保留书目和实拍/);
 assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg']]);
 const saved=await current();assert.equal(saved.photo,draft.photo);assert.equal(saved.name,'识别书名');
 assert.equal(saved.isbn,isbn);assert.ok(!saved.publisher&&!saved.edition);
});

for(const failure of ['echo','color','broken'])test(`Rejected ${failure} cover never publishes a new photo, but the draft is usable`,async t=>{
 const {api,submit,current,draft}=await fixture(t,{failure});
 const job=await submit();assert.equal(job.status,'failed');assert.equal(job.coverStatus,'failed');assert.equal(job.inputsCurrent,true);
 assert.match(job.step,{echo:/原样/,color:/颜色/,broken:/有效/}[failure]);
 const saved=await current();assert.equal(saved.photo,draft.photo);assert.equal(saved.isbn,isbn);assert.ok(!saved.bookOriginal);
 assert.equal((await api('/api/media')).length,2);
 const {book}=await api('/api/books/drafts/'+target+'/confirm',{revision:saved._rev,fields:{name:saved.name,format:'single',isbn}});
 assert.equal(book.photo,draft.photo);assert.equal(book.name,'识别书名');
});

test('Retry only resends the original cover, and resubmitting an edited draft pins the original for both providers',async t=>{
 const {submit,retry,current,calls,draft,images,recognitions}=await fixture(t,{failure:'once'});
 const failed=await submit();assert.equal(failed.status,'failed');
 const done=await retry(failed.id);assert.equal(done.status,'succeeded');assert.equal(done.coverStatus,'redrawn');
 assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg'],['image','image/jpeg']]);
 const saved=await current();assert.equal(saved.bookOriginal,draft.photo);assert.notEqual(saved.photo,draft.photo);
 const next=await submit({draftRev:saved._rev});assert.equal(next.status,'succeeded');
 assert.equal(next.pins.find(p=>p.slot==='photo').preview,draft.photo);
 assert.deepEqual(images,[images[0],images[0],images[0]]);assert.deepEqual(recognitions,[recognitions[0],recognitions[0]]);
 assert.equal((await current()).bookOriginal,draft.photo);
});

test('Revoking vision prevents queued retries and image-only jobs from sending anything',async t=>{
 const {api,submit,current,calls,input}=await fixture(t,{failure:'once'});
 const failed=await submit();assert.equal(failed.status,'failed');
 await api(settings,{vision:{enabled:false}});
 await api('/api/jobs/'+failed.id+'/retry',{},'POST',409);
 const {revision}=await api('/api/garment-ai/status');
 await api('/api/jobs',{...input,revision,draftRev:(await current())._rev},'POST',409);
 assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg']]);
});

test('A copyright page alone can supply metadata but cannot be used as a cover',async t=>{
 const {api,submit,draft,current,calls}=await fixture(t);
 const updated=await api(draftPath,{...draft,photo:null},'PUT');
 const job=await submit({draftRev:updated._rev});assert.equal(job.status,'succeeded');assert.equal(job.coverStatus,'skipped');
 assert.match(job.step,/未提供正封面/);assert.deepEqual(calls,[['vision',1],['lookup',isbn]]);
 const saved=await current();assert.ok(!saved.photo);assert.equal(saved.copyrightPhoto,draft.copyrightPhoto);
});

test('Changes after a failed redraw invalidate its retry and cached recognition',async t=>{
 const {api,submit,current,calls}=await fixture(t,{failure:'once'});
 const job=await submit();assert.equal(job.status,'failed');
 await api(draftPath,{...await current(),name:'家长改名'},'PUT');
 await api('/api/jobs/'+job.id+'/retry',{},'POST',409);
 const stale=await api('/api/jobs/'+job.id);assert.equal(stale.inputsCurrent,false);assert.ok(!stale.suggestions);
 assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg']]);
});

test('Vision alone works with catalog lookup explicitly disabled',async t=>{
 const {submit,draft,current,calls}=await fixture(t,{image:false});
 const job=await submit({lookup:false});assert.equal(job.status,'succeeded');assert.equal(job.coverStatus,'skipped');assert.deepEqual(calls,[['vision',2]]);
 const saved=await current();assert.equal(saved.photo,draft.photo);assert.equal(saved.isbn,isbn);assert.ok(!saved.publisher);
});

test('Vision failure leaves the draft unchanged without triggering lookup or cover generation',async t=>{
 const {run,current,calls}=await fixture(t,{failure:'vision'}),before=await current();
 assert.equal(await run(),'failed');assert.deepEqual(calls,[['vision',2]]);assert.deepEqual(await current(),before);
});

for(const change of ['settings','draft'])test(`Changing ${change} during the cover edit cancels book intake without publishing stale data`,async t=>{
 const {api,run,current,calls,draft}=await fixture(t,{change});
 assert.equal(await run(),'cancelled');assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg']]);
 const saved=await current();assert.equal(saved.photo,draft.photo);assert.ok(!saved.publisher&&!saved.isbn);
 assert.equal(saved.name,change==='draft'?'家长后来改名':draft.name);
 assert.equal(saved._rev,draft._rev+Number(change==='draft'));
 assert.equal((await api('/api/media')).length,2);
});
