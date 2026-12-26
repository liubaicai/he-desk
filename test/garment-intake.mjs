import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {setImmediate as tick} from 'node:timers/promises';
import {mediaAPI} from '../app/media-server.mjs';

async function setup(t){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE records(kind,id,data,PRIMARY KEY(kind,id));
  CREATE TABLE memberships(user,home,role);
  INSERT INTO memberships VALUES ('parent','home','editor')`);
 const state={db,enabled:true,revision:'v1',role:'editor',calls:[],builds:[],enhancements:[],result:()=>({name:'蓝色上衣',category:'上装'})};
 const all=db.prepare('SELECT kind,id,data FROM records WHERE kind LIKE ? AND ? IS NOT NULL');
 const get=db.prepare('SELECT data FROM records WHERE kind=? AND id=?');
 const family={session:()=>({id:'parent',home:'home',role:state.role})};
 const ai={intake:()=>state.enabled,revision:()=>state.revision,enabled:()=>({vision:true,image:state.image!==false}),
  enhance:(s,r,t,options)=>state.enhancements.push(options),async recognize(scope,photos,options){
  state.calls.push({scope,photos,...options});return state.result();
 }};
 let media;
 const generate=async input=>{
  const {job:{scope,id},garment}=input;
  state.builds.push({...input,front:input.read('photo'),back:input.read('back')});
  await input.enhance?.({},[]);
  await state.beforeWrite?.();
  if(!input.active())return;
  const model={id,category:garment.category,texture:true};
  db.prepare('INSERT INTO garment_previews VALUES (?,?,?,?,?)').run(scope,id,Buffer.of(1),Buffer.of(2),JSON.stringify(model));
  return model;
 };
 state.restart=()=>{media?.close();state.media=media=mediaAPI(db,{family,get,all,ai,generate,delay:0});};
 state.restart();t.after(()=>{media.close();db.close();});
 const request=async(path,data)=>{
  let result;
  const upload=Buffer.isBuffer(data),req=Object.assign(upload?[data]:[],{method:data===undefined?'GET':'POST',headers:{'content-type':'application/octet-stream'}});
  await media.handle('/api/'+path,req,{},()=>data,(_,code,json)=>{assert.equal(code,200);result=json;});
  return result;
 };
 const previews={};
 const upload=async(slot,n)=>{
  const header=Buffer.alloc(4),jpg=k=>Buffer.from([255,216,255,k,255,217]);
  previews[slot]=jpg(n);header.writeUInt32BE(previews[slot].length);
  return (await request('media',Buffer.concat([header,previews[slot],jpg(n+100)]))).preview;
 };
 const draft={id:'draft',kind:'garments',name:'已有名字'};
 for(const [i,slot] of ['photo','back','label'].entries())draft[slot]=await upload(slot,i);
 const save=()=>db.prepare('INSERT OR REPLACE INTO records VALUES (?,?,?)').run('home:drafts',draft.id,JSON.stringify(draft));
 save();
 const submit=(options={})=>request('jobs',{kind:'drafts',type:'photo-check',target:draft.id,recognize:true,revision:state.revision,...options});
 const job=(id,action)=>request('jobs/'+id+(action?'/'+action:''),action?{}:undefined);
 const wait=async(id,status)=>{
  const deadline=Date.now()+1500;
  let detail;
  do{await tick();detail=await job(id);}while(detail.status!==status&&Date.now()<deadline);
  assert.equal(detail.status,status,detail.step);return detail;
 };
 return Object.assign(state,{request,job,wait,submit,previews,draft,save,stored:()=>JSON.parse(get.get('home:drafts','draft').data),
   finish:()=>{
    db.exec("UPDATE records SET kind='home:garments' WHERE kind='home:drafts'");
    media.checkJobs('home:','drafts',draft.id);
   },revoke:()=>db.exec("UPDATE memberships SET role='viewer'")});
}

test('saving the same garment closes the recognition task when the draft is removed',async t=>{
 const x=await setup(t),j=await x.submit();await x.wait(j.id,'needs_review');x.finish();
 const job=await x.job(j.id);assert.equal(job.status,'succeeded');assert.equal(job.suggestions,undefined);
});

test('only explicit authorized garment requests send previews, no book or legacy dispatch',async t=>{
 const x=await setup(t);
 const old=await x.submit({recognize:undefined,revision:undefined});
 assert.equal(old.recognize,false);
 assert.doesNotMatch((await x.wait(old.id,'needs_review')).step,/未接入/);
 await assert.rejects(x.submit({revision:undefined}),{code:409});
 await assert.rejects(x.submit({revision:'v0'}),{code:409});
 x.enabled=false;await assert.rejects(x.submit(),{code:409});x.enabled=true;
 x.role='viewer';await assert.rejects(x.submit(),{code:403});x.role='editor';
 x.draft.kind='books';x.save();await assert.rejects(x.submit(),{code:400});
 await x.submit({recognize:false});assert.equal(x.calls.length,0);
 x.draft.kind='garments';x.save();
 const j=await x.submit();assert.notEqual(old.id,j.id);assert.equal(j.recognize,true);
 assert.equal((await x.job(old.id)).status,'cancelled');
 assert.equal((await x.submit({regenerate:true})).id,j.id);
 const detail=await x.wait(j.id,'needs_review');assert.deepEqual(detail.suggestions,x.result());
 assert.equal(x.calls.length,1);assert.equal(x.calls[0].scope,'home:');assert.equal(x.calls[0].revision,'v1');
 assert.deepEqual(x.calls[0].photos,x.previews);assert.deepEqual(x.stored(),x.draft);
 x.restart();assert.deepEqual((await x.job(j.id)).suggestions,x.result());
 assert(!(await x.request('jobs')).some(job=>job.suggestions));
 assert.equal((await x.submit()).id,j.id);
 await x.job(j.id,'confirm');
 const again=await x.submit({regenerate:true});assert.notEqual(again.id,j.id);
 assert.equal((await x.job(j.id)).suggestions,undefined);
 await x.wait(again.id,'needs_review');assert.equal(x.calls.length,2);
 x.revision='v2';assert.equal((await x.job(again.id)).suggestions,undefined);
});

test('failed requests can retry safely and replacement invalidates old retry',async t=>{
 const x=await setup(t);x.result=()=>{throw Error('private key');};
 const first=await x.submit(),failed=await x.wait(first.id,'failed');
 assert.match(failed.step,/手动/);assert.doesNotMatch(failed.step,/private/);
 x.result=()=>({});await x.job(first.id,'retry');await x.wait(first.id,'failed');
 x.result=()=>({color:'蓝色'});const next=await x.submit();
 await assert.rejects(x.job(first.id,'retry'),{code:409});
 assert.deepEqual((await x.wait(next.id,'needs_review')).suggestions,x.result());
 assert.deepEqual(x.stored(),x.draft);
});

test('queued intake revalidates consent before dispatch',async t=>{
 const x=await setup(t);const j=await x.submit();x.enabled=false;
 await x.wait(j.id,'cancelled');assert.equal(x.calls.length,0);
});

for(const change of ['cancel','permission','revision','disable','replace','restart'])test('drop late intake after '+change,async t=>{
 const x=await setup(t),hold=Promise.withResolvers();x.result=()=>hold.promise;
 const j=await x.submit();await x.wait(j.id,'running');assert(x.calls[0].active());
 if(change==='cancel')await x.job(j.id,'cancel');
 if(change==='permission')x.revoke();
 if(change==='revision')x.revision='v2';
 if(change==='disable')x.enabled=false;
 if(change==='replace'){x.draft.photo=x.draft.back;x.save();}
 if(change==='restart')x.restart();
 assert(!x.calls[0].active());hold.resolve({name:'旧结果'});await tick();
 const row=await x.wait(j.id,change==='restart'?'failed':'cancelled');
 assert.equal(row.suggestions,undefined);assert.deepEqual(x.stored(),x.draft);
});

test('one front photo supports standalone generation with revision checks and inferred back',async t=>{
 const x=await setup(t);x.enabled=false;x.draft._rev=2;
 const opts={build:true,recognize:false,draftRev:2},front=x.draft.photo;
 delete x.draft.photo;x.save();await assert.rejects(x.submit(opts),{code:409});
 x.draft.photo=front;delete x.draft.back;delete x.draft.label;x.save();
 await assert.rejects(x.submit({...opts,revision:undefined}),{code:409});
 await assert.rejects(x.submit({...opts,draftRev:1}),{code:409});
 await assert.rejects(x.submit({...opts,recognize:true}),{code:409});
 const j=await x.submit(opts);assert.equal((await x.submit(opts)).id,j.id);
 const done=await x.wait(j.id,'needs_review');
 assert.equal(done.build,true);assert.equal(done.recognize,false);assert.equal(x.calls.length,0);
 assert.deepEqual(done.model,{id:j.id,category:'上装',texture:true});
 const [input]=x.builds;assert.equal(input.job.kind,'drafts');assert.equal(input.inferBack,true);
 assert.equal(x.enhancements[0].inferBack,true);assert.deepEqual(input.front,input.back);
 assert.equal((await x.request('jobs'))[0].model,undefined);
 x.restart();assert.deepEqual((await x.job(j.id)).model,done.model);
 assert.equal(x.media.reviewJob('other:',j.id),null);
 await assert.rejects(x.job(j.id,'confirm'),{code:409});
 await x.job(j.id,'cancel');assert.equal(x.media.reviewJob('home:',j.id),null);
 assert.equal(x.db.prepare('SELECT * FROM garment_previews').get(),undefined);
});

test('failed recognition stops before redraw, retry honors draft category and expires on config change',async t=>{
 const x=await setup(t);x.result=()=>{throw Error('private');};x.draft.category='裤子';x.save();
 const j=await x.submit({build:true}),failed=await x.wait(j.id,'failed');
 assert.match(failed.step,/未调用生图/);assert.doesNotMatch(failed.step,/private/);assert.equal(failed.suggestions,undefined);
 assert.equal(x.builds.length,0);assert.equal(x.enhancements.length,0);assert.equal(failed.model,undefined);
 x.result=()=>({category:'裙装'});await x.job(j.id,'retry');const done=await x.wait(j.id,'needs_review');
 assert.equal(x.enhancements[0].skipVision,true);
 assert.equal(done.model.category,'裤子');assert.equal(x.builds[0].inferBack,false);
 assert.notDeepEqual(x.builds[0].front,x.builds[0].back);
 x.revision='v2';assert.equal(x.media.reviewJob('home:',j.id),null);
 assert.equal((await x.job(j.id)).status,'cancelled');assert.equal(x.db.prepare('SELECT * FROM garment_previews').get(),undefined);
});

test('generation failure preserves recognized fields and retry reuses them',async t=>{
 const x=await setup(t);x.result=()=>({category:'裙装'});x.beforeWrite=()=>{throw Error('private');};
 const j=await x.submit({build:true}),failed=await x.wait(j.id,'failed');
 assert.match(failed.step,/手动/);assert.doesNotMatch(failed.step,/private/);assert.deepEqual(failed.suggestions,x.result());
 assert.equal(failed.model,undefined);x.beforeWrite=null;await x.job(j.id,'retry');
 const done=await x.wait(j.id,'needs_review');assert.equal(done.model.category,'裙装');assert.equal(x.calls.length,1);
 const next=await x.submit({build:true,regenerate:true});assert.notEqual(next.id,j.id);
 assert.equal((await x.job(j.id)).status,'cancelled');assert.equal(x.db.prepare('SELECT * FROM garment_previews WHERE id=?').get(j.id),undefined);
 await x.wait(next.id,'needs_review');x.draft.photo=x.draft.back;x.save();x.media.checkJobs('home:','drafts','draft');
 assert.equal(x.db.prepare('SELECT * FROM garment_previews').get(),undefined);
});

test('fabric hints survive redraw retry privately without changing garment fields or asking vision again',async t=>{
 const x=await setup(t),fields={name:'条纹上衣',category:'上装'},fabric={fabricMatch:'same',fabricPalette:['#123456','#ffffff']};
 x.result=()=>({...fields,...fabric});x.beforeWrite=()=>{throw Error('failed');};
 const j=await x.submit({build:true}),failed=await x.wait(j.id,'failed');
 const stored=()=>x.db.prepare('SELECT suggestions,fabric FROM garment_intake WHERE id=?').get(j.id);
 assert.deepEqual(failed.suggestions,fields);assert.deepEqual(JSON.parse(stored().suggestions),fields);
 assert.deepEqual(JSON.parse(stored().fabric),fabric);assert.deepEqual(x.stored(),x.draft);
 x.beforeWrite=null;x.restart();await x.job(j.id,'retry');const done=await x.wait(j.id,'needs_review');
 assert.equal(x.calls.length,1);assert.equal(x.enhancements.length,2);
 for(const input of x.builds){assert.equal(input.fabricMatch,'same');assert.equal(input.garment.fabricMatch,undefined);assert.equal(input.garment.fabricPalette,undefined);}
 for(const options of x.enhancements){assert.equal(options.fabricMatch,'same');assert.deepEqual(options.fabricPalette,fabric.fabricPalette);assert.ok(options.skipVision);}
 assert.doesNotMatch(JSON.stringify(done),/fabricMatch|fabricPalette|#123456/);
 x.media.finishIntake('home:',j.id);assert.equal(stored().fabric,null);
});

test('vision without image generation passes only the match to local processing and cancellation clears the hints',async t=>{
 const x=await setup(t);x.image=false;x.result=()=>({name:'拼色上装',fabricMatch:'different',fabricPalette:[]});
 const j=await x.submit({build:true}),done=await x.wait(j.id,'needs_review');
 assert.deepEqual(done.suggestions,{name:'拼色上装'});assert.equal(x.enhancements.length,0);
 assert.equal(x.builds[0].fabricMatch,'different');assert.equal(x.builds[0].fabricPalette,undefined);
 await x.job(j.id,'cancel');assert.equal(x.db.prepare('SELECT fabric FROM garment_intake WHERE id=?').get(j.id).fabric,null);
});

test('publishing clears temporary results and releases only unreferenced unpinned photos',async t=>{
 const x=await setup(t),j=await x.submit({build:true});await x.wait(j.id,'needs_review');
 const raw=x.media.reviewJob('home:',j.id),pins=JSON.parse(raw.pins);assert.equal(pins.length,3);
 const [first,second,third]=pins;
 x.db.prepare('INSERT INTO records VALUES (?,?,?)').run('home:garments','other',JSON.stringify({photo:x.draft.photo}));
 x.db.prepare(`INSERT INTO media_jobs SELECT scope,'other',creator,type,kind,target,fingerprint,base,?,'queued',step,updated FROM media_jobs WHERE id=?`).run(JSON.stringify([second]),j.id);
 x.db.exec("DELETE FROM records WHERE kind='home:drafts'");
 x.media.finishIntake('home:',j.id);x.media.releaseSources('home:',pins,j.id);
 assert.equal((await x.job(j.id)).status,'succeeded');assert.equal(x.media.reviewJob('home:',j.id),null);
 assert.equal(x.db.prepare('SELECT * FROM garment_previews').get(),undefined);
 assert.equal(x.db.prepare('SELECT suggestions FROM garment_intake WHERE id=?').get(j.id).suggestions,null);
 const photo=x.db.prepare('SELECT id FROM media WHERE id=?');
 assert(photo.get(first.id));assert(photo.get(second.id));assert(!photo.get(third.id));
});

test('generated transparent PNG previews and ordinary JPEG previews use their actual MIME types',async t=>{
 const x=await setup(t);
 const headers=async()=>{
  let type;
  await x.media.handle(x.draft.photo,{headers:{},method:'HEAD'},{writeHead:(_,h)=>{type=h['Content-Type'];},end(){}});
  return type;
 };
 assert.equal(await headers(),'image/jpeg');
 x.db.prepare('UPDATE media SET preview=?').run(Buffer.from('89504e470d0a1a0a','hex'));
 assert.equal(await headers(),'image/png');
});

test('late generation cannot publish after permissions are revoked',async t=>{
 const x=await setup(t),hold=Promise.withResolvers();x.beforeWrite=()=>hold.promise;
 const j=await x.submit({build:true});await x.wait(j.id,'running');
 assert.equal(x.builds.length,1);x.revoke();hold.resolve();
 const detail=await x.wait(j.id,'cancelled');assert.equal(detail.model,undefined);
 assert.equal(x.db.prepare('SELECT * FROM garment_previews').get(),undefined);
});

test('upgrade keeps recognition-only rows without scheduling a new build',async t=>{
 const x=await setup(t),j=await x.submit();await x.wait(j.id,'needs_review');
 x.db.exec('ALTER TABLE garment_intake DROP COLUMN recognize; ALTER TABLE garment_intake DROP COLUMN build');
 x.restart();const detail=await x.job(j.id);
 assert.equal(detail.build,false);assert.equal(detail.recognize,true);assert.deepEqual(detail.suggestions,x.result());
 assert.equal(x.builds.length,0);
});
