import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {createApp} from '../app/server.mjs';
import {baseRevision} from '../app/model-spec.mjs';

// Seed the worker's completed result so publishing tests need neither Python nor an AI service.
async function fixture(t,slots=['photo','back','label']){
 const dir=await mkdtemp(join(tmpdir(),'he-publish-')),file=join(dir,'test.sqlite');
 const server=await createApp({file}),db=new DatabaseSync(file);
 t.after(async()=>{await new Promise(ok=>server.close(ok));db.close();await rm(dir,{recursive:true,force:true});});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const request=(path,opts)=>fetch('http://127.0.0.1:'+server.address().port+path,opts);
 const {revision}=await (await request('/api/garment-ai/status')).json();
 const previewJob=randomUUID(),id='coat',at=new Date().toISOString(),owner='local-device';
 const photos={},pins=[];
 for(const slot of slots){
  const key=randomUUID(),bytes=Buffer.from('private-'+slot),sha=createHash('sha256').update(bytes).digest('hex');
  db.prepare('INSERT INTO media VALUES (?,?,?,?,?,?,?,?)').run('',key,owner,'image/jpeg',bytes,bytes,sha,at);
  photos[slot]=`/api/media/${key}/preview`;pins.push({slot,id:key,sha});
 }
 const draft={id,kind:'garments',childId:'home',_rev:3,...photos};
 db.prepare('INSERT INTO records VALUES (?,?,?,?)').run('drafts',id,JSON.stringify(draft),at);
 db.prepare('INSERT INTO media_jobs VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run('',previewJob,owner,'photo-check','drafts',id,'fp',baseRevision,JSON.stringify(pins),'needs_review','待核对',at);
 db.prepare('INSERT INTO garment_intake(scope,id,revision,build,recognize) VALUES (?,?,?,1,0)').run('',previewJob,revision);
 const png=r=>sharp({create:{width:5,height:5,channels:4,background:{r,g:55,b:99,alpha:0.4}}}).png().toBuffer();
 const front=await png(5),back=await png(100);
 const model={id:previewJob,template:'short-sleeve',color:'#123456',base:baseRevision,texture:true,fit:{length:1,width:1},category:'上装',warnings:[],enhanced:[],available:true};
 if(!photos.back)model.inferBack=true;
 db.prepare('INSERT INTO garment_previews VALUES (?,?,?,?,?)').run('',previewJob,front,back,JSON.stringify(model));
 const path='/api/records/garments/'+id,texture=`/api/models/${id}/texture/${previewJob}/`;
 const headers={'content-type':'application/json','if-match':'"0"','x-he-capture-scope':'["local","local-device",null]','x-he-garment-intent':randomUUID()};
 const payload={name:'毛衣',assignedChildId:'home',...photos,previewJob,previewDraftRev:3};
 const publish=(extra={},changes={})=>request(path,{method:'PUT',headers:{...headers,...changes},body:JSON.stringify({...payload,...extra})});
 return {db,publish,request,path,headers,texture,front,back,photos,previewJob,pins};
}

test('a pending preview can be approved after a compatible base upgrade only',async t=>{
 const {db,publish}=await fixture(t);
 const change=base=>db.prepare("UPDATE garment_previews SET details=json_set(details,'$.base',?)").run(base);
 change('atelier-v3@00000000');
 assert.equal((await publish()).status,409);
 change('atelier-v3@716e0fd4');
 const result=await publish();
 assert.equal(result.status,200);
 assert.equal((await result.json()).modelVersion.base,baseRevision);
});

test('reviewed textures and transparent media survive removal of private originals, with an idempotent receipt',async t=>{
 const {db,publish,request,path,headers,texture,front,back,photos,previewJob}=await fixture(t);
 assert.equal((await request(texture+'front',{headers:{'sec-fetch-site':'cross-site'}})).status,404);
 assert.equal((await request(texture.replace('coat','wrong')+'front')).status,404);
 assert.deepEqual(Buffer.from(await (await request(texture+'front')).arrayBuffer()),front);
 const accepted=await publish();assert.equal(accepted.status,200,await accepted.clone().text());
 const g=await accepted.json();assert.equal(g.category,'上装');assert.equal(g.modelVersion.id,previewJob);
 assert.equal(g.modelVersion.status,'approved');assert.equal(g.modelVersion.available,true);
 for(const key of ['previewJob','previewDraftRev','label'])assert(!Object.hasOwn(g,key));
 for(const [slot,bytes] of [['photo',front],['back',back]]){
  assert.notEqual(g[slot],photos[slot]);
  for(const url of [g[slot],g[slot].replace('/preview','/source'),texture+(slot==='photo'?'front':'back')]){
   const res=await request(url);assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/png');
   assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes);
  }
 }
 for(const url of Object.values(photos))assert.equal((await request(url)).status,404);
 assert.equal(db.prepare("SELECT status FROM media_jobs").get().status,'succeeded');
 assert.equal(db.prepare("SELECT * FROM records WHERE kind='drafts'").get(),undefined);
 assert.equal(db.prepare('SELECT * FROM garment_previews').get(),undefined);
 assert.deepEqual(await (await publish()).json(),g);
 assert.deepEqual((await (await request(path,{headers})).json()).garment,g);
 assert.equal((await publish({name:'不同的内容'})).status,409);
 assert.equal((await publish({},{'x-he-garment-intent':randomUUID()})).status,409);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM media').get().n,2);
});

test('old texture previews and approved versions share display calibration without changing media or stored bytes',async t=>{
 const {db,publish,request,texture}=await fixture(t);
 const cloth=v=>sharp({create:{width:48,height:48,channels:4,background:{r:v,g:v,b:v,alpha:1}}}).png().toBuffer();
 const front=await cloth(175),back=await cloth(155);
 db.prepare('UPDATE garment_previews SET front=?,back=?').run(front,back);
 const check=async(url,v,headers)=>{
  const response=await request(url,{headers});assert.equal(response.status,200);
  const data=await sharp(await response.arrayBuffer()).raw().toBuffer();
  assert.deepEqual([...data.subarray(0,4)],[v,v,v,255]);
 };
 await check(texture+'back',175);
 const accepted=await publish();assert.equal(accepted.status,200);
 await check(texture+'back',175);await check((await accepted.json()).back,155);
 await check(texture+'back',155,{'x-he-texture':'stored'});
 assert.deepEqual(Buffer.from(db.prepare('SELECT back FROM wardrobe_textures').get().back),back);
 db.exec(`UPDATE wardrobe_textures SET details=json_set(details,'$.fabricCalibrated',1)`);
 await check(texture+'back',155);
});

test('stale, mismatched and incompatible confirmations preserve the draft; a late SQL failure rolls everything back',async t=>{
 const {db,publish,request,texture}=await fixture(t,['photo']);
 for(const patch of [{previewDraftRev:1},{previewJob:randomUUID()},{assignedChildId:'other'},{category:'其他'},{photo:null}])
  assert.equal((await publish(patch)).status,409);
 assert.equal((await publish({},{'x-he-capture-scope':'wrong'})).status,403);
 assert.equal((await publish({},{'x-he-garment-intent':''})).status,400);
 db.exec("CREATE TRIGGER fail_cleanup BEFORE DELETE ON media BEGIN SELECT RAISE(ABORT,'rollback'); END");
 assert.equal((await publish()).status,500);
 for(const table of ['wardrobe_versions','wardrobe_active','wardrobe_textures','garment_intake_receipts'])assert.equal(db.prepare(`SELECT * FROM ${table}`).get(),undefined);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM media').get().n,1);
 assert.equal(db.prepare('SELECT kind FROM records').get().kind,'drafts');
 assert.equal((await request(texture+'back')).status,200);
 db.exec('DROP TRIGGER fail_cleanup');
 const g=await (await publish({category:'外套'})).json();assert.equal(g.modelVersion.template,'puffer');assert(g.modelVersion.available);assert(g.back);
 assert.equal(g.modelVersion.inferBack,true);
});

test('preserve images shared with other records and active tasks',async t=>{
 const {db,publish,request,photos,pins}=await fixture(t);
 db.prepare('INSERT INTO records VALUES (?,?,?,?)').run('drafts','other',JSON.stringify({id:'other',kind:'garments',photo:photos.photo}),'now');
 db.prepare('INSERT INTO media_jobs VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run('',randomUUID(),'local-device','photo-check','drafts','other','other',null,JSON.stringify([pins[1]]),'running','busy','now');
 assert.equal((await publish()).status,200);
 assert.equal((await request(photos.photo)).status,200);assert.equal((await request(photos.back)).status,200);
 assert.equal((await request(photos.label)).status,404);
});
