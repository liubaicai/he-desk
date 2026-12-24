import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import sharp from 'sharp';
import {createApp} from '../app/server.mjs';

const isbn='9780306406157',otherISBN='9780140328721';
const jpeg=background=>sharp({create:{width:180,height:240,channels:3,background}}).jpeg().toBuffer();
const edited=await jpeg('#0d4d9f');
const target='book-intake',settings='/api/garment-ai/settings',draftPath='/api/records/drafts/'+target;

async function fixture(t,{failure,change,match=true,image=true}={}){
 const calls=[],request=globalThis.fetch;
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
   calls.push(['vision',content.filter(part=>part.type==='image_url').length]);
   if(failure==='vision')return new Response('private supplier error',{status:503});
   const fields={name:'识别书名',author:'识别作者',isbn,language:'中文',format:'single'};
   return Response.json({choices:[{message:{content:JSON.stringify(fields)}}]});
  }
  if(url===config.baseURL+'/images/edits'){
   calls.push(['image',options.body.get('image')?.type]);
   if(failure==='image')return new Response('private supplier error',{status:502});
   // Change the input while the edit is outstanding, without relying on timing.
   try{
    if(change==='settings')changed=await api(settings,{vision:{enabled:false}});
    if(change==='draft')changed=await api(draftPath,{...draft,name:'家长后来改名'},'PUT');
   }catch(error){changeError=error;throw error;}
   return Response.json({data:[{b64_json:edited.toString('base64')}]});
  }
  throw Error('unexpected external request');
 });
 async function run(overrides={}){
  const started=await api('/api/jobs',{...input,...overrides});
  const deadline=Date.now()+5000;
  do{
   const job=await api('/api/jobs/'+started.id);
   if(changeError)throw changeError;
   if(!['queued','running','cancel_requested'].includes(job.status)){
    if(change)assert.ok(changed,'expected concurrent API change');
    assert.doesNotMatch(JSON.stringify(job),/private supplier error|dummy-key/);
    return job.status;
   }
   await delay(15);
  }while(Date.now()<deadline);
  assert.fail('book intake job did not settle');
 }
 return {api,run,draft,current,calls,input,preview:path=>request(base+path)};
}

test('Book intake fills blanks, preserves manual values, edits the cover and confirms the updated draft',async t=>{
 const {api,run,draft,current,calls,preview,input}=await fixture(t);
 await api('/api/jobs',{...input,draftRev:draft._rev+1},'POST',409);
 await api('/api/jobs',{...input,revision:'stale'},'POST',409);
 assert.equal(await run(),'succeeded');
 assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg']]);
 const saved=await current();
 assert.equal(saved._rev,draft._rev+1);assert.equal(saved.author,draft.author);
 assert.equal(saved.name,'识别书名');assert.equal(saved.isbn,isbn);assert.equal(saved.language,'中文');
 assert.equal(saved.publisher,'书目出版社');assert.equal(saved.edition,'2023');
 assert.equal(saved.copyrightPhoto,draft.copyrightPhoto);assert.notEqual(saved.photo,draft.photo);
 const cover=await preview(saved.photo);assert.ok(cover.ok);
 const bytes=Buffer.from(await cover.arrayBuffer());assert.ok(bytes.length<=2*1024**2);
 assert.equal((await sharp(bytes).metadata()).format,'jpeg');
 const [red,,blue]=await sharp(bytes).resize(1,1).raw().toBuffer();assert.ok(blue>red,'the generated blue cover must replace the red photo');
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
 const {run,draft,current,calls}=await fixture(t,{failure:'image',match:false});
 assert.equal(await run(),'succeeded');assert.deepEqual(calls,[['vision',2],['lookup',isbn],['image','image/jpeg']]);
 const saved=await current();assert.equal(saved.photo,draft.photo);assert.equal(saved.name,'识别书名');
 assert.equal(saved.isbn,isbn);assert.ok(!saved.publisher&&!saved.edition);
});

test('Vision alone works with catalog lookup explicitly disabled',async t=>{
 const {run,draft,current,calls}=await fixture(t,{image:false});
 assert.equal(await run({lookup:false}),'succeeded');assert.deepEqual(calls,[['vision',2]]);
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
