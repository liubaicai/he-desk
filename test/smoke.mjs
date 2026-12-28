import {makeWeatherForecast,forecastCities} from '../app/weather-hourly.mjs';
import {garmentSizeChoices} from '../app/cover-ocr.mjs';
import {assetRecordSource,recordPhotoAssetBack,avatarAssetOrigin,avatarAssetBack} from '../app/asset-origin.mjs';
import {categories,tryOnDetailLink,tryOnDetailReturn,wardrobeOriginURL,garmentSearchMatcher} from '../app/wardrobe.mjs';
import * as shelfLinks from '../app/books.mjs';
import {keyboardDockGap} from '../app/mobile-keyboard.mjs';
import {createMainTabResume,mainTabScope,mainTabURL} from '../app/main-tab-resume.mjs';
import {growthEvidence,growthNodeReturn,growthTimelineReturn,timelineFilters,timelineGroups} from '../app/growth.mjs';
import {editionReading,lastBookReaction,filterReading} from '../app/book-history.mjs';
import test from 'node:test';
import {chromiumBin} from './chromium-bin.mjs';
import {win32} from 'node:path';
import assert from 'node:assert/strict';
import {createApp} from '../app/server.mjs';
import {assetDir,baseRevision,baseHash,templateSpec,resolveModel} from '../app/model-spec.mjs';
import {transactionQuery,transactionReturn,purchaseTransactions} from '../app/ledger.mjs';
import {spend} from '../app/store.mjs';

test('local starter wardrobe covers every category and template without purchases or refill',async t=>{
 const app=await createApp({file:':memory:',starterWardrobe:true});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.address().port;
 const setup=await fetch(base+'/api/family/setup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'测试小屋',nickname:'宝宝',birth:'2024-01',finish:true})});
 assert.equal(setup.status,200);
 const records=async()=> (await fetch(base+'/api/records')).json();
 const {garments,purchases}=await records();
 assert.equal(purchases,undefined);
 assert.deepEqual(new Set(garments.map(g=>g.category)),new Set(categories));
 const models=garments.filter(g=>g.model).map(g=>resolveModel(g).model.template);
 assert.deepEqual(models.sort(),Object.keys(templateSpec).sort());
 for(const g of garments){
  assert(!g.demo&&!g.price&&g.care==='可穿');
  const photo=await fetch(base+g.photo);
  assert.equal(photo.status,200);assert.match(photo.headers.get('content-type'),/^image\//);
  await photo.arrayBuffer();
 }
 const first=garments[0];
 const removed=await fetch(base+'/api/records/garments/'+first.id,{method:'DELETE',headers:{'if-match':JSON.stringify(String(first._rev))}});
 assert.equal(removed.status,200);
 const remaining=(await records()).garments.filter(g=>!g.deleted);
 assert.equal(remaining.length,garments.length-1);
 assert(!remaining.some(g=>g.id===first.id));
});

test('wardrobe centimetre searches match the primary garment size without matching 190',()=>{
 const basic={name:'小熊外套',size:'90'},compound={name:'小熊外套',size:'90/52 A'},other={name:'小熊外套',size:'190cm'};
 for(const q of ['90cm','９０ ＣＭ','90 厘米','小熊 90cm']){
  const match=garmentSearchMatcher(q);
  assert(match(basic));assert(match(compound));assert(!match(other));
 }
 assert(!garmentSearchMatcher('外套 90 厘米')({name:'休闲裤',size:'90'}));
 assert(garmentSearchMatcher('90cm')({name:'90cm围巾'}));
 assert(!garmentSearchMatcher('90cm')({name:'190cm围巾'}));
 assert(garmentSearchMatcher('棉 外套')({name:'小熊外套',material:'棉'}));
});

test('label size candidates normalize height units and Chinese size suffixes but ignore unrelated measurements',()=>{
 assert.deepEqual(garmentSizeChoices(['90 CM','尺碼：９０厘米','ＳＩＺＥ：１００ ＣＭ','号型 110 / 56 A']),['90','100','110/56A']);
 assert.deepEqual(garmentSizeChoices(['８０ＣＭ','95厘米','尺码 12 M','SIZE XS']),['12M','XS','80','95']);
 assert.deepEqual(garmentSizeChoices(['码数：90码','碼數：１００','１１０碼','85 CM']),['90','100','110','85']);
 assert.deepEqual(garmentSizeChoices(['参考 95码','衣长 90码','码数 21码','90码 100码','洗涤 90码']),[]);
 assert.deepEqual(garmentSizeChoices(['胸围 90 CM','衣长 85厘米','建议身高 110厘米','90 CM × 50 CM','洗涤 60℃','成分 100%','编号 100','SIZE 45 CM']),[]);
});

test('the bundled V4 model embeds its textures and uses the wardrobe skeleton',async()=>{
 const {readFile}=await import('node:fs/promises');
 const bytes=await readFile(new URL('../assets/resources/character/atelier-v4/base.glb',import.meta.url));
 assert.equal(bytes.toString('ascii',0,4),'glTF');
 assert.equal(bytes.readUInt32LE(8),bytes.length);
 const model=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
 assert.equal(model.skins[0].joints.length,37);
 assert.deepEqual(model.animations.map(a=>a.name).sort(),['Idle','Wave']);
 assert(model.images.length>0&&model.images.every(img=>Number.isInteger(img.bufferView)&&!img.uri));
 assert(model.buffers.every(buffer=>!buffer.uri));
});

test('a local portrait is versioned, loopback-only and independent of public clothing assets',async t=>{
 const {createHash}=await import('node:crypto'),{readFile}=await import('node:fs/promises');
 // No real portrait is required for the transport test.
 const avatarFile=new URL('../public'+assetDir+'ankle-socks.glb',import.meta.url);
 const bytes=await readFile(avatarFile);
 const hash=createHash('sha256').update(bytes).digest('hex');
 const path='/api/local-avatar?v='+hash;
 async function serve(options){
  const app=await createApp({file:':memory:',avatarFile,...options});
  await new Promise(ok=>app.listen(0,'127.0.0.1',ok));
  t.after(()=>app.close());
  return 'http://127.0.0.1:'+app.address().port;
 }
 const origin=await serve({});
 const home=await fetch(origin+'/today');
 assert.equal(home.headers.get('cache-control'),'private, no-store');
 assert((await home.text()).includes('data-local-avatar="'+hash+'"'));
 const response=await fetch(origin+path);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(response.headers.get('cross-origin-resource-policy'),'same-origin');
 assert.equal(+response.headers.get('x-model-bytes'),bytes.length);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
 assert.equal((await fetch(origin+'/api/local-avatar?v='+baseHash)).status,404);
 const headers={'x-forwarded-for':'192.168.1.2'};
 assert.equal((await fetch(origin+path,{headers})).status,404);
 assert(!(await (await fetch(origin+'/',{headers})).text()).includes('data-local-avatar'));
 assert(!(await (await fetch(origin+'/api/android/updates')).text()).includes('local-avatar'));
 for(const options of [{avatarFile:new URL('missing-avatar.glb',import.meta.url)},{mode:'mail',deliver:()=>{}},{publicOrigin:'https://example.test'}]){
  const other=await serve(options);
  assert(!(await (await fetch(other+'/today')).text()).includes('data-local-avatar'));
  assert.equal((await fetch(other+path)).status,404);
 }
});

test('turnaround base and selectable templates match the shipped GLBs',async()=>{
 const {readFile,access}=await import('node:fs/promises'),{createHash}=await import('node:crypto');
 const {planOutfit}=await import('../public/assets/models/try-on/wardrobe-v1/wardrobe.mjs');
 const dir=new URL('../public'+assetDir,import.meta.url);
 const m=JSON.parse(await readFile(new URL('manifest.json',dir),'utf8'));
 assert.equal(createHash('sha256').update(await readFile(new URL(m.base,dir))).digest('hex'),baseHash);
 assert.equal(baseRevision,'atelier-v3@'+baseHash.slice(0,8));
 assert.equal(m.jointCount,37);
 assert.deepEqual(Object.keys(m.templates).sort(),Object.keys(templateSpec).sort());
 for(const [id,item] of Object.entries(m.templates)){
  assert.equal(item.slot,templateSpec[id].slot);
  assert.equal(new URL(item.file,dir).href.startsWith(dir.href),true);
  await access(new URL(item.file,dir));
 }
 assert.deepEqual(planOutfit(m,m.defaultOutfit).visible,['cardigan','floral-skirt','mary-jane']);
 assert.deepEqual(planOutfit(m,{...m.defaultOutfit,dress:'dress',socks:'knee-socks'}).visible,['dress','knee-socks','mary-jane']);
 for(const headwear of [null,'knit-beanie','daisy-hat']){
  const {hideBase,visible}=planOutfit(m,{...m.defaultOutfit,headwear,outer:'puffer'});
  assert.equal(hideBase.has('Head_Bow'),!!headwear);
  assert(!visible.includes('cardigan')&&visible.includes('puffer'));
 }
});

test('existing wardrobe reviews mount on the new rig without rewriting their source revision',async t=>{
 const {mkdtemp,readFile,rm}=await import('node:fs/promises'),{DatabaseSync}=await import('node:sqlite');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const tmp=await mkdtemp(join(tmpdir(),'he-desk-rig-')),file=join(tmp,'fixture.sqlite');
 let run;
 const app=await createApp({file,jobTimer:fn=>{run=fn;}});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const db=new DatabaseSync(file);
 t.after(async()=>{db.close();await new Promise(r=>app.close(r));await rm(tmp,{recursive:true,force:true});});
 const origin='http://127.0.0.1:'+app.address().port;
 const api=async(path,data,method='POST')=>{
  const res=await fetch(origin+path,data&&{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const body=await res.json();assert.equal(res.status,200,JSON.stringify(body));return body;
 };
 const jpg=await readFile(new URL('../docs/mobile-family-preview.jpg',import.meta.url)),size=Buffer.alloc(4);
 size.writeUInt32BE(jpg.length);
 const {preview}=await fetch(origin+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([size,jpg,jpg])}).then(r=>r.json());
 const legacy='wardrobe-v1@8490fd77',target='knit',path='/api/models/'+target;
 await api('/api/records/garments/'+target,{name:'针织上衣',category:'上装',photo:preview,back:preview},'PUT');
 const job=await api('/api/jobs',{type:'template-input',kind:'garments',target});
 db.prepare('UPDATE media_jobs SET base=? WHERE id=?').run(legacy,job.id);
 run();run();
 assert.equal((await api('/api/jobs/'+job.id)).inputsCurrent,true);
 const v=await api(path+'/prepare',{template:'long-sleeve',color:'#7299ca'});
 assert.equal(v.base,baseRevision);
 await api(path+'/activate',{version:v.id,reviewed:true,expected:null});
 const setBase=db.prepare('UPDATE wardrobe_versions SET base=? WHERE id=?');
 setBase.run(legacy,v.id);
 const garment=(await api('/api/records')).garments[0];
 assert.equal(garment.modelVersion.base,legacy);
 assert.equal(resolveModel(garment,{...v,base:'atelier-v3@1635b156'}).model.base,baseRevision);
 assert.equal(resolveModel(garment,{...v,base:'atelier-v3@2c2a2853'}).model.base,baseRevision);
 assert.equal(resolveModel(garment,{...v,base:'atelier-v3@89405d08'}).model.base,baseRevision);
 assert.equal(resolveModel(garment,{...v,base:'turnaround-v2@79878c2d'}).model.base,baseRevision);
 assert.deepEqual(resolveModel(garment).model,{version:v.id,template:v.template,color:v.color,base:baseRevision,garment:target});
 const unknown='wardrobe-v1@00000000';
 setBase.run(unknown,v.id);
 db.prepare('UPDATE media_jobs SET base=? WHERE id=?').run(unknown,job.id);
 assert.equal((await api(path)).checked,false);
 assert.equal((await api('/api/jobs/'+job.id)).inputsCurrent,false);
 assert(resolveModel((await api('/api/records')).garments[0]).issue);
 assert(resolveModel(garment,{...v,base:unknown}).issue);
});

test('66 URL contracts, record write/read/delete and manual-cost semantics', async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port;
 const request=(path,init)=>fetch(base+path,init);
 const routes=await request('/api/pages').then(r=>r.json());
 assert.equal(routes.pages.length,55);
 const paths=routes.pages.flatMap(p=>p.routes);
 assert.equal(paths.length,66);
 assert(paths.includes('/settings/garment-ai'));
 assert(!paths.includes('/settings/cdn'));
 assert.equal((await request('/settings/cdn')).status,404);
 assert.equal((await request('/avatar')).status,404);
 for(const p of paths)assert.equal((await request(p.replace(/:[a-z]+/ig,'demo-id'))).status,200,p);
 assert.equal((await request('/nonexistent')).status,404);
 assert.equal((await request('/app/server.mjs')).status,404);
 const input={name:'小外套',size:'90',care:'可穿'};
 const r=await request('/api/records/garments/test',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
 assert.equal(r.status,200);
 assert.deepEqual((await request('/api/records').then(r=>r.json())).garments[0],{...input,id:'test',_rev:1,_alertInventoryRevision:1,_alertFitRevision:1});
 assert.equal((await request('/api/records/garments/test',{method:'PUT',headers:{'content-type':'application/json','if-match':'"0"'},body:JSON.stringify(input)})).status,409);
 assert.equal((await request('/api/records/garments/test',{method:'DELETE'})).status,200);
 assert.deepEqual(await request('/api/records').then(r=>r.json()),{});
 const tx=[{amount:7000,date:'2026-12-08',refund:1500,refundDate:'2027-01-01',category:'衣物'}, {amount:2500,date:'',category:'图书'}, {amount:null,date:'2026-12-10',category:'图书'},{gift:true,amount:null,date:'2026-12-10',category:'图书'}];
 assert.equal(spend(tx,'month','2026-12-10').net,7000);
 assert.equal(spend(tx,'month','2027-01-01').net,-1500);
 assert.equal(spend(tx,'all').net,8000);
 assert.equal(spend(tx,'month','2026-12-10').unknown,1);
 const signed=spend([...tx,{amount:10000,date:'2027-01-03',category:'图书'}],'month','2027-01-10');
 assert.deepEqual([signed.clothes,signed.books,signed.net],[-1500,10000,8500]);
 const badGift=spend([{gift:true,amount:null,date:'2027-01-03',category:'衣物',refund:1500,refundDate:'2027-01-04'}],'month','2027-01-10');
 assert.deepEqual([badGift.net,badGift.invalid,badGift.gifts],[0,1,1]);
 const ref={name:'旧外套',category:'衣物',amount:7000,date:'2026-12-08',refund:1500,refundDate:'2027-01-01'};
 const put=body=>request('/api/records/purchases/refund-guard',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await put(ref)).status,200);
 for(const patch of [{gift:true,amount:null},{amount:null},{amount:1000},{refund:0},{refundDate:'2027-01-02'}])assert.equal((await put({...ref,...patch})).status,422);
 assert.deepEqual((await request('/api/records').then(r=>r.json())).purchases[0],{...ref,id:'refund-guard',_rev:1});
 const inherited=await put({name:'旧外套补备注',category:'衣物',amount:7000,date:'2026-12-08'});
 assert.equal(inherited.status,200);assert.equal((await inherited.json()).refund,1500);
 const corrected=await put({...ref,refundChange:true,refund:0});
 assert.equal(corrected.status,200);assert.equal((await corrected.json()).refundDate,'');
});

test('local book evidence, version keys and non-inflated recommendations', async ()=>{
 const {isbnKey,candidates,compareBooks,ownedPicks,bookCheckQuery,checkBookGroups,compareBookChoices,compareBookSelection,discoveryPicks,referenceCents}=await import('../app/books.mjs');
 assert.equal(isbnKey('0-14-032872-6'),'9780140328721');
 assert.equal(isbnKey('9780140328722'),'');
 const a={id:'a',name:'图书甲',author:'甲',isbn:'0-14-032872-6',tag:'认知',toc:'目录甲\n目录乙'};
 const b={id:'b',name:'图书甲',author:'甲',isbn:'9780140328721',tag:'认知',status:'借出',toc:'目录甲\n目录丙'};
 const c={id:'c',name:'已归档',isbn:a.isbn,archived:true};
 assert.equal(candidates([a,b],{isbn:b.isbn},{archive:[c]}).filter(x=>x.type==='同版 ISBN'&&x.held).length,2);
 assert.equal(candidates([a,b],{isbn:'9780140328722'}).length,0);
 const query=bookCheckQuery(new URLSearchParams({q:'0-14-032872-6'}));
 const groups=checkBookGroups([b,{id:'set',name:'小套装',format:'set',setCount:2,members:[{bookId:'b',name:b.name}]}],[c],[],query);
 assert.deepEqual([groups.exact.length,groups.members.length,groups.history.length,groups.unknown],[1,1,1,1]);
 const mismatched=bookCheckQuery(new URLSearchParams({isbn:'9787302164340'}),null,b);
 assert.equal(mismatched.name,'');assert.equal(mismatched.isbn,'9787302164340');

 assert.equal(candidates([{name:'套装',format:'set',members:[{name:'图书甲'}]}],{name:'图书甲'})[0].type,'套装册目');
 assert.deepEqual(compareBooks(a,b).common,['目录甲']);
 assert.equal(compareBooks(a,{id:'x'}).coverage,'只有一边有目录');
 const incomplete=compareBooks({...a,toc:'1. 森林的一天\n1、 森林的一天\n101次旅行'},{...b,toc:''});
 assert.deepEqual([incomplete.left,incomplete.common,incomplete.leftOnly],[['森林的一天','101次旅行'],[],[]]);
 const compared=compareBooks({...a,toc:'1. 森林的一天\n101次旅行\nC++'},{...b,toc:'森林的一天\nC'});
 assert.deepEqual(compared.common,['森林的一天']);assert.deepEqual(compared.leftOnly,['101次旅行','C++']);
 const choices=compareBookChoices([a],[],[{...a,name:'同编号馆外目录'}]);
 assert.equal(compareBookSelection(choices,'a'),null);assert.equal(compareBookSelection(choices,'catalog~a').book.name,'同编号馆外目录');

 assert.deepEqual(ownedPicks([a,b,c],[],{theme:'认知'}).map(x=>x.book.id),['a']);
 const other={id:'other',name:a.name,isbn:'9787302164340',tag:'认知'},standalone={id:'standalone',name:'另一册',tag:'认知'};
 const log=[{bookId:'b',isbn:b.isbn,childId:'kid',date:'2026-12-09'},{bookId:'other',isbn:other.isbn,childId:'other-child',date:'2026-12-12'},
  {editionId:'catalog',isbn:b.isbn,source:'图书馆',childId:'kid',date:'2026-12-11'},{bookId:'c',date:'2026-12-12',childId:'kid'}];
 const rotation={childId:'kid',asOf:'2026-12-12',archive:[c],editions:[{id:'catalog'}]};
 assert.deepEqual(ownedPicks([a,b,other,standalone,{...a,id:'excluded',exclude:true},{...b,id:'set',format:'set'}],log,rotation).map(p=>[p.book.id,p.copies.length,p.last]),
  [['standalone',1,''],['other',1,''],['a',1,'2026-12-11']]);
 assert.equal(ownedPicks([a,other],log.filter(x=>!x.editionId),{...rotation,archive:[b,c]})[1].last,'2026-12-09');
 assert.equal(ownedPicks([a],log.filter(x=>x.bookId==='c'),rotation)[0].last,'');
 assert.equal(referenceCents('30.05'),3005);
 assert.deepEqual(discoveryPicks([{...a,id:'catalog-a'},{id:'known',name:'测试',referencePrice:3005},{id:'costly',referencePrice:3100},{id:'unknown'},{id:'hidden',exclude:true}],[a],{budget:3005}).map(x=>x.id),['known','unknown']);
});

test('manual weather keeps unwearable clothes out; reminder follows the inventory', async ()=>{
 const {weatherInput,outfitAdvice,wardrobeAlerts}=await import('../app/advice.mjs');
 const day='2026-12-10', base={category:'上装',fit:'合身',care:'可穿'};
 const shirt={...base,id:'a',name:'长袖',weight:'适中'};
 const laundry={...base,id:'dirty',name:'卫衣',care:'待洗'};
 const pants={...base,id:'b',name:'长裤',category:'下装'};
 const shoes={...base,id:'c',name:'雨靴',category:'鞋袜'};
 const old={...base,id:'old',name:'偏小',fit:'偏小'};
 const w=weatherInput({city:'杭州',temp:13,rain:'light',space:'室外',minutes:60},day);
 assert.equal(w.source,'manual');
 assert.throws(()=>weatherInput({city:'杭州',temp:''},day));
 const plan=outfitAdvice([shirt,laundry,pants,shoes,old],w,{}, {'上装':'dirty'});
 assert.deepEqual(plan.rows.map(x=>x.item.id),['a','b','c']);
 assert.deepEqual(plan.missing,['外套']);assert.equal(plan.ready,false);
 const p={thresholds:{'上装':2}};
 const [warning]=wardrobeAlerts([shirt,laundry],p,[],day);
 assert.equal(warning.type,'temporary');
 const held={id:warning.id,fingerprint:warning.fingerprint,state:'snoozed',until:'2026-12-11'};
 assert.equal(wardrobeAlerts([shirt,laundry],p,[held],day)[0].state,'snoozed');
 const legacy={...held,fingerprint:JSON.stringify([4,...JSON.parse(warning.fingerprint.slice(3))])};
 const afterCity={...p,city:'杭州',_rev:5};
 assert.equal(wardrobeAlerts([shirt,laundry],afterCity,[held],day)[0].state,'snoozed');
 assert.equal(wardrobeAlerts([shirt,laundry],afterCity,[legacy],day)[0].state,'snoozed');
 assert.equal(wardrobeAlerts([shirt,laundry],{...afterCity,thresholds:{'上装':3}},[legacy],day)[0].state,'pending');
 assert.equal(wardrobeAlerts([shirt,{...laundry,_rev:2}],afterCity,[legacy],day)[0].state,'pending');
 assert.equal(wardrobeAlerts([shirt,laundry],p,[held],'2026-12-11')[0].state,'pending');
 assert.deepEqual(wardrobeAlerts([shirt,{...laundry,care:'可穿'}],p,[held],day),[]);
 assert.equal(wardrobeAlerts([shirt],p,[held],day)[0].type,'shortage');
 const foreign={...shirt,id:'foreign',assignedChildId:'other-child'},current={...p,childId:'current-child'};
 const childPlan=outfitAdvice([shirt,laundry,pants,shoes,foreign],w,current,{'上装':'foreign'});
 assert.deepEqual(childPlan.rows.map(x=>x.item.id),['a','b','c']);
 const childWarning=wardrobeAlerts([shirt,laundry,foreign],current,[held],day)[0];
 assert.equal(childWarning.state,'snoozed');
 assert.deepEqual(childWarning.items.map(x=>x.id),['dirty']);
 const {tryOnWardrobe}=await import('../app/wardrobe.mjs');
 const outfit={id:'foreign-fit',childId:'other-child'};
 const tryOn=tryOnWardrobe([shirt,foreign],id=>id===outfit.id?outfit:null,current.childId);
 assert.equal(tryOn.getGarment('a'),shirt);
 assert.equal(tryOn.getGarment('foreign'),undefined);
 assert.equal(tryOn.getOutfit(outfit.id),null);
});

test('M19 preserves shortage acknowledgement for non-fitting care and renews real occurrences',async t=>{
 const {wardrobeAlerts}=await import('../app/advice.mjs');
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port+'/api/records';
 const save=async(kind,id,x)=>{
  const r=await fetch(base+'/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json',...(x._rev?{'if-match':'"'+x._rev+'"'}:{})},body:JSON.stringify(x)});
  assert.equal(r.status,200,await r.clone().text());return r.json();
 };
 const prefs={thresholds:{'上装':2},fitReviewDays:14},day='2026-12-14';
 let a=await save('garments','a',{name:'合身上衣',category:'上装',fit:'合身',care:'可穿',fitCheckedAt:'2026-11-30'});
 let b=await save('garments','b',{name:'偏小上衣',category:'上装',fit:'偏小',care:'待洗'});
 const alert=(id,saved=[],date=day)=>wardrobeAlerts([a,b],prefs,saved,date).find(x=>x.id===id);
 const initial=alert('shortage-0'),due=alert('fit-0');
 const stored=await save('reminders',initial.id,{state:'done',fingerprint:'v2:'+JSON.stringify([2,'a:合身:可穿:1','b:偏小:待洗:1'])});
 const oldStored={...stored,fingerprint:JSON.stringify([4,2,'a:合身:可穿:1','b:偏小:待洗:1'])};
 const sizeAck={...due,state:'done'};
 b=await save('garments',b.id,{...b,care:'晾晒'});
 assert.equal(b._rev,2);
 for(const ack of [stored,oldStored]){
  const after=alert('shortage-0',[ack]);assert.equal(after.state,'done');
  assert.deepEqual([after.stats,after.items],[initial.stats,initial.items]);
 }
 a=await save('garments',a.id,{...a,care:'待洗'});
 assert.equal(alert('shortage-0',[stored]).state,'pending');
 assert.equal(alert('fit-0',[sizeAck]).state,'done');
 a=await save('garments',a.id,{...a,care:'可穿',fitCheckedAt:day});
 assert.equal(alert('shortage-0',[stored]).state,'pending');
 assert.equal(alert('fit-0',[sizeAck]),undefined);
 assert.equal(alert('fit-0',[sizeAck],'2026-12-28').state,'pending');
 b=await save('garments',b.id,{...b,fit:'合身'});
 assert.equal(alert('shortage-0',[stored]),undefined);
 const laundry=alert('temporary-0');
 assert.equal(laundry.kind,'laundry');
 const deferred={...laundry,state:'snoozed',until:'2026-12-15'};
 assert.equal(alert('temporary-0',[deferred]).state,'snoozed');
 assert.equal(alert('temporary-0',[deferred],'2026-12-15').state,'pending');
 b=await save('garments',b.id,{...b,care:'可穿'});
 assert.equal(alert('temporary-0',[deferred]),undefined);
 b=await save('garments',b.id,{...b,care:'待洗'});
 assert.equal(alert('temporary-0',[deferred]).state,'pending');
 b=await save('garments',b.id,{...b,fit:'偏小'});
 assert.equal(alert('shortage-0',[stored]).state,'pending');
});

test('verified email, family boundaries, scoped invitations and account ownership',async t=>{
 const sent=new Map();let clock=Date.parse('2026-12-10T13:00:00Z');
 const app=await createApp({file:':memory:',mode:'mail',now:()=>clock,deliver:(address,code)=>sent.set(address,code)});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port;
 async function get(path,cookie=''){return fetch(base+path,{headers:{cookie}});}
 async function post(path,payload,cookie='',method='POST',origin=base){
  return fetch(base+path,{method,headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(payload)});
 }
 const api='/api/family/', record='/api/records',ownerAddress='owner@example.test',guestAddress='guest@example.test',otherAddress='other@example.test';
 async function login(email){
  assert.equal((await post(api+'code',{email})).status,200);
  const r=await post(api+'verify',{email,code:sent.get(email)});assert.equal(r.status,200);
  assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Lax/);
  assert.equal((await post(api+'verify',{email,code:sent.get(email)})).status,400);
  return r.headers.get('set-cookie').split(';')[0];
 }
 assert.equal((await get(record)).status,401);
 assert.equal((await post(api+'code',{email:ownerAddress},'','POST','https://other.example')).status,403);
 const owner=await login(ownerAddress);
 assert.equal((await post(api+'code',{email:ownerAddress})).status,429);
 assert.equal((await get(record,owner)).status,403);
 assert.equal((await post(api+'setup',{name:'测试之家'},owner)).status,200);
 assert.equal((await (await get(api+'session',owner)).json()).draft.name,'测试之家');
 assert.equal((await post(api+'setup',{finish:true,nickname:'宝宝',birth:'2027-05'},owner)).status,400);
 const setup=await post(api+'setup',{finish:true,nickname:'宝宝',birth:'2024-05',city:'杭州'},owner);
 assert.equal(setup.status,200,await setup.text());
 assert.equal((await post(record+'/garments/same',{name:'家庭一号'},owner,'PUT')).status,200);
 assert.equal((await post(record+'/purchases/p1',{amount:4200},owner,'PUT')).status,200);
 const other=await login(otherAddress);
 assert.equal((await post(api+'setup',{finish:true,name:'别的小屋',nickname:'另一个宝宝',birth:'2024-06'},other)).status,200);
 assert.equal((await post(record+'/garments/same',{name:'家庭二号'},other,'PUT')).status,200);
 assert.equal((await (await get(record,other)).json()).garments[0].name,'家庭二号');
 assert.equal((await (await get(record,owner)).json()).garments[0].name,'家庭一号');
 const {readFile}=await import('node:fs/promises');
 const jpg=await readFile(new URL('../docs/mobile-family-preview.jpg',import.meta.url));
 const png=await readFile(new URL('../public/assets/models/try-on/wardrobe-v1/swatch-floral.png',import.meta.url));
 const header=Buffer.alloc(4);header.writeUInt32BE(jpg.length);
 const bytes=Buffer.concat([header,jpg,png]);
 const upload=await fetch(base+'/api/media',{method:'POST',headers:{cookie:owner,origin:base,'content-type':'application/octet-stream'},body:bytes});
 assert.equal(upload.status,200);
 const asset=await upload.json();
 assert.equal((await get(asset.preview,other)).status,404);
 assert.equal((await get(asset.preview.replace('preview','source'),owner)).status,200);
 assert.equal((await post(record+'/garments/same',{name:'家庭一号',photo:asset.preview},owner,'PUT')).status,200);
 assert.equal((await post(record+'/garments/same',{name:'越权关联',photo:asset.preview},other,'PUT')).status,409);
 const inline='data:image/png;base64,dGVzdA==';
 const exportPath='/api/export';
 assert.equal((await post(exportPath,{})).status,401);
 assert.equal((await post(exportPath,{},owner,'POST','https://other.example')).status,403);
 assert.equal((await post(record+'/books/p2',{name:'=1+1',date:'2024-05-01',photo:inline,extra:{old:inline,ref:asset.preview}},owner,'PUT')).status,200);
 const reply=await post(exportPath+'?assets=list',{},owner);
 const exportText=await reply.text(), report=JSON.parse(exportText);
 assert.equal(reply.headers.get('cache-control'),'private, no-store');
 assert.match(reply.headers.get('content-disposition'),/attachment/);
 assert.equal(report.restorable,false);
 assert.equal(report.assetManifest.length,1);
 assert.equal(report.assetManifest[0].id,asset.preview.split('/')[3]);
 for(const secret of ['base64','/api/media','家庭二号',ownerAddress,'he_session','宝宝'])assert(!exportText.includes(secret),secret);
 const zipReply=await post(exportPath+'?assets=media',{},owner);
 assert.equal(zipReply.status,200);assert.equal(zipReply.headers.get('content-type'),'application/zip');
 assert.equal(zipReply.headers.get('cache-control'),'private, no-store');
 const zip=Buffer.from(await zipReply.arrayBuffer()), membersZip=new Map();
 let z=0;
 while(zip.readUInt32LE(z)===0x04034b50){
  const bytes=zip.readUInt32LE(z+18),name=zip.readUInt16LE(z+26),extra=zip.readUInt16LE(z+28);
  const off=z+30+name+extra;
  membersZip.set(zip.toString('utf8',z+30,z+30+name),zip.subarray(off,off+bytes));z=off+bytes;
 }
 assert.equal(zip.readUInt32LE(z),0x02014b50);
 assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
 const packageReport=JSON.parse(membersZip.get('records.json'));assert.equal(packageReport.restorable,false);
 assert.equal(packageReport.assetManifest.length,1);assert.equal(packageReport.assetManifest[0].id,asset.preview.split('/')[3]);
 const paths=packageReport.assetManifest[0].files;
 assert.deepEqual(membersZip.get(paths.source),Buffer.from(await (await get(asset.preview.replace('preview','source'),owner)).arrayBuffer()));
 assert.deepEqual(membersZip.get(paths.preview),Buffer.from(await (await get(asset.preview,owner)).arrayBuffer()));
 assert.equal(membersZip.size,4);
 const unrelatedZip=Buffer.from(await (await post(exportPath+'?assets=media',{},other)).arrayBuffer());
 assert(!unrelatedZip.includes(Buffer.from(paths.source)));
 const isolated=await (await post(exportPath+'?assets=list',{},other)).json();
 assert.equal(isolated.records.garments[0].name,'家庭二号');
 assert.deepEqual(isolated.assetManifest,[]);
 const csv=await (await post(exportPath+'?format=csv&from=2024-05-01&to=2024-05-01',{},owner)).text();
 assert.match(csv,/"'=1\+1"/);assert(!csv.includes('家庭一号'));
 assert.equal((await post(exportPath+'?from=2024-02-30',{},owner)).status,400);

 const issued=await (await post(api+'new-invite',{role:'viewer',email:guestAddress},owner)).json();
 const key=issued.path.split('/').pop(), lookup=api+'invite/'+key;
 assert.equal((await (await get(lookup)).json()).status,'valid');
 assert.equal((await (await get(lookup,other)).json()).status,'other');
 const mismatchAddr='wrong@example.test',mismatch=await login(mismatchAddr);
 assert.equal((await (await get(lookup,mismatch)).json()).status,'mismatch');
 assert.equal((await post(api+'accept',{token:key},mismatch)).status,409);
 const guest=await login(guestAddress);
 assert.equal((await post(api+'accept',{token:key},guest)).status,200);
 assert.equal((await (await get(lookup,mismatch)).json()).status,'used');
 const guestData=await (await get(record,guest)).json();
 assert.equal(guestData.garments[0].name,'家庭一号');assert.equal(guestData.purchases,undefined);
 assert.equal((await get(asset.preview,guest)).status,200);
 assert.equal((await get(asset.preview.replace('preview','source'),guest)).status,404);
 assert.equal((await get('/api/media',guest)).status,403);
 assert.equal((await post(exportPath,{},guest)).status,403);
 assert.equal((await post(exportPath+'?assets=media',{},guest)).status,403);
 assert.equal((await post(exportPath+'?scope=transactions&format=csv',{},guest)).status,403);
 assert.equal((await post(record+'/garments/same',{name:'不能改'},guest,'PUT')).status,403);
 const mine=await (await get(api+'session',guest)).json(), members=await (await get(api+'members',guest)).json();
 assert.equal(members.members.length,1);
 assert.equal((await post(api+'member',{id:mine.account.id,role:'editor'},owner)).status,200);
 assert.equal((await post(record+'/garments/same',{name:'编辑可改'},guest,'PUT')).status,200);
 const child='/api/records/child/profile',original=await (await get(child,guest)).json();
 assert.equal((await post(record+'/settings/home',{household:'越权'},guest,'PUT')).status,403);
 const m39={action:'measurement',measurementId:'m39-original-id',childId:original.id,revision:original.revision,date:'2026-12-01',height:'85.3'};
 const saved39=await post(child,m39,guest);
 assert.equal(saved39.status,200,await saved39.clone().text());
 assert.deepEqual((await saved39.json()).history,[{id:'m39-original-id',date:'2026-12-01',height:85.3}]);
 assert.equal((await post(child,m39,guest)).status,200);
 assert.equal((await post(child,{...m39,height:'86'},guest)).status,409);
 assert.equal((await post(child,{...m39,childId:'other-child'},guest)).status,404);
 const patch39={action:'profile',childId:original.id,nickname:'小鲸宝',birth:'2024-05',avatarPreset:'whale',revision:original.revision};
 assert.equal((await post(child,patch39,guest)).status,409);
 const before39=await (await get(child,owner)).json();
 assert.equal((await post(child,{...patch39,revision:before39.revision,household:'越权'},guest)).status,200);
 const after39=await (await get(record,owner)).json();
 assert.equal(after39.settings[0].household,'测试之家');assert.equal(after39.settings[0].city,'杭州');
 assert.equal(after39.settings[0].nickname,'小鲸宝');assert.equal(after39.settings[0].measurements.length,1);
 const correction39={...m39,action:'measurement-revise',revision:after39.settings[0]._rev,date:'2026-11-30',height:'84.7'};
 const corrected39=await post(child,correction39,guest);assert.equal(corrected39.status,200);
 const revised39=await corrected39.json();
 assert.deepEqual(revised39.history,[{id:'m39-original-id',date:'2026-11-30',height:84.7}]);
 assert.equal((await post(child,correction39,guest)).status,200); // an identical retry does not append
 assert.equal((await post(child,{...correction39,height:'82'},guest)).status,409); // stale different edit
 assert.equal((await post(child,{...correction39,revision:revised39.revision,measurementId:'m39-missing-id'},guest)).status,404);
 const inconsistent39=await post(child,{...patch39,birth:'2026-12',revision:revised39.revision},guest);
 assert.equal(inconsistent39.status,422);assert.match((await inconsistent39.json()).error,/测量日期早于新出生月份/);
 assert.deepEqual(await(await get(child,guest)).json(),revised39);
 const unrelated=await post(record+'/settings/home',{...after39.settings[0],city:'苏州',nickname:'旧页面的昵称',measurements:[]},owner,'PUT');
 assert.equal(unrelated.status,200);
 const preserved=await unrelated.json();assert.equal(preserved.city,'苏州');assert.equal(preserved.nickname,'小鲸宝');assert.equal(preserved.measurements.length,1);
 const prefs=record+'/child/preferences';
 const prefs43={childId:original.id,revision:preserved._rev,city:'苏州',activity:'户外散步',layerFeeling:'适中',readingLanguage:'中文',readingTheme:'认知',readingBudget:'88.50',threshold_0:'0',fitReviewDays:'7',household:'不允许改名',birth:'2000-01'};
 assert.equal((await post(prefs,{...prefs43,threshold_0:'-1'},guest)).status,422);
 const set43=await post(prefs,prefs43,guest);assert.equal(set43.status,200);
 const result43=await set43.json();
 assert.equal(result43.household,'测试之家');assert.equal(result43.birth,'2024-05');assert.equal(result43.measurements.length,1);
 assert.deepEqual([result43.readingBudget,result43.fitReviewDays,result43.thresholds],[88.5,7,{}]);
 assert.equal((await post(prefs,prefs43,guest)).status,409);
 const editorScope=JSON.stringify([mine.account.id,mine.account.home,'editor']);
 const readPrefs=(cookie,scope)=>fetch(base+prefs,{headers:{cookie,'x-he-record-scope':scope}});
 const checked43=await readPrefs(guest,editorScope);assert.equal(checked43.status,200);
 assert.deepEqual(await checked43.json(),{childId:original.id,revision:result43._rev,values:{
  city:'苏州',activity:'户外散步',layerFeeling:'适中',readingLanguage:'中文',readingTheme:'认知',readingBudget:88.5,fitReviewDays:7,thresholds:{}}});
 assert.equal((await get(prefs,guest)).status,403);
 assert.equal((await readPrefs(other,editorScope)).status,403);

 assert.deepEqual((await (await get(child,other)).json()).history,[]);
 assert.equal((await post(api+'member',{id:mine.account.id,role:'viewer'},owner)).status,200);
 assert.deepEqual(await (await get(child,guest)).json(),{id:original.id,nickname:'小鲸宝'});
 assert.equal((await post(child,m39,guest)).status,403);
 assert.equal((await post(prefs,prefs43,guest)).status,403);
 assert.equal((await readPrefs(guest,editorScope)).status,403);

 assert.equal((await post(exportPath,{},guest)).status,403);
 assert.equal((await post(api+'member',{id:mine.account.id,role:'remove'},owner)).status,200);
 assert.equal((await get(record,guest)).status,403);
 assert.equal((await post(api+'leave',{},owner)).status,409);
 const pending=await (await post(api+'new-invite',{role:'editor',days:'1'},owner)).json();
 const invitations=await (await get(api+'members',owner)).json();
 assert.equal((await post(api+'revoke-invite',{id:invitations.invites[0].id},owner)).status,200);
 assert.equal((await (await get(api+'invite/'+pending.path.split('/').pop())).json()).status,'revoked');
 const expired=await (await post(api+'new-invite',{role:'viewer',days:'1'},owner)).json();
 clock+=86500000;
 assert.equal((await (await get(api+'invite/'+expired.path.split('/').pop())).json()).status,'expired');
 assert.equal((await post(api+'code',{purpose:'confirm'},guest)).status,200);
 const old=sent.get(guestAddress);
 const next='new@example.test';
 assert.equal((await post(api+'code',{purpose:'change',email:next},guest)).status,200);
 assert.equal((await post(api+'change-email',{email:next,code:old,newCode:sent.get(next)},guest)).status,200);
 assert.equal((await (await get(api+'session',guest)).json()).account.email,next);
 clock+=61000;
 assert.equal((await post(api+'code',{purpose:'confirm'},guest)).status,200);
 assert.equal((await post(api+'delete-account',{code:sent.get(next)},guest)).status,200);
 assert.equal((await (await get(api+'session',guest)).json()).account,null);
 assert.equal((await (await get(record,owner)).json()).garments[0].name,'编辑可改');
 // A report date selects the associated authorized photos, rather than photos uploaded during that period.
 const pngTwo=Buffer.concat([png,Buffer.from([0])]);
 const newPhoto=await fetch(base+'/api/media',{method:'POST',headers:{cookie:owner,origin:base,'content-type':'application/octet-stream'},body:Buffer.concat([header,jpg,pngTwo])});
 assert.equal(newPhoto.status,200);const m45ExtraAsset=await newPhoto.json();
 assert.notEqual(m45ExtraAsset.id,asset.id);
 for(const [name,date,id,refs] of [['所选历史照片','2024-05-01','scope-a',{photo:asset.preview,back:asset.preview,notes:m45ExtraAsset.preview,metadata:{photo:m45ExtraAsset.preview}}],['范围外照片','2024-05-02','scope-b',{photo:m45ExtraAsset.preview}]]){
  assert.equal((await post(record+'/garments/'+id,{...refs,name,date},owner,'PUT')).status,200);
 }
 const ranged=await (await post(exportPath+'?assets=list&from=2024-05-01&to=2024-05-01',{},owner)).json();
 assert.equal(ranged.records.garments.length,1);
 assert.deepEqual(ranged.assetManifest.map(x=>x.id),[asset.id]);
 const allPhotos=await (await post(exportPath+'?assets=list',{},owner)).json();
 assert.deepEqual(allPhotos.assetManifest.map(x=>x.id).sort(),[asset.id,m45ExtraAsset.id].sort());
 const uploadDay=allPhotos.assetManifest.find(x=>x.id===m45ExtraAsset.id).created.slice(0,10);
 const empty=await (await post(exportPath+'?assets=list&from='+uploadDay+'&to='+uploadDay,{},owner)).json();
 assert.equal(empty.count,0);assert.deepEqual(empty.assetManifest,[]);
 const scopedZip=await post(exportPath+'?assets=media&from=2024-05-01&to=2024-05-01',{},owner);
 assert.equal(scopedZip.status,200);
 const scopedNames=Buffer.from(await scopedZip.arrayBuffer());
 assert(scopedNames.includes(Buffer.from(paths.source))&&scopedNames.includes(Buffer.from(paths.preview)));
 assert(!scopedNames.includes(Buffer.from('photos/'+m45ExtraAsset.id)));
 const zeroZip=await post(exportPath+'?assets=media&from='+uploadDay+'&to='+uploadDay,{},owner);
 assert.equal(zeroZip.status,200);
 const zeroNames=Buffer.from(await zeroZip.arrayBuffer());
 assert(!zeroNames.includes(Buffer.from('photos/')));
 const snapshot45={name:'日历范围内的旧穿着照片',date:'2024-05-03',garmentIds:['scope-b'],items:[{id:'scope-b',photo:m45ExtraAsset.preview}]};
 assert.equal((await post(record+'/wear/scope-photo-snapshot',snapshot45,owner,'PUT')).status,200);
 const snapshotScope=await (await post(exportPath+'?assets=list&from=2024-05-03&to=2024-05-03',{},owner)).json();
 assert.deepEqual(snapshotScope.assetManifest.map(x=>x.id),[m45ExtraAsset.id]);

 assert.equal((await post(api+'logout',{},owner)).status,200);
 assert.equal((await get(record,owner)).status,401);
});

test('phone photos retain camera trailers, normalize previews and reject broken inputs',async t=>{
 const {default:sharp}=await import('sharp');
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port;
 const photo=sharp({create:{width:100,height:80,channels:3,background:'pink'}});
 const jpg=await photo.jpeg().toBuffer(),webp=await photo.webp().toBuffer(),png=await photo.png().toBuffer();
 const upload=(src,preview)=>{
  const size=Buffer.alloc(4);size.writeUInt32BE(preview.length);
  return fetch(base+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([size,preview,src])});
 };
 for(const [still,preview,mime] of [[jpg,png,'image/jpeg'],[webp,webp,'image/webp'],[await photo.jpeg({progressive:true}).toBuffer(),jpg,'image/jpeg']]){
  const original=Buffer.concat([still,Buffer.from('ftypisom-camera-data')]);
  const response=await upload(original,preview);assert.equal(response.status,200);
  const result=await response.json();
  const src=await fetch(base+result.preview.replace('/preview','/source'));
  assert.equal(src.headers.get('content-type'),mime);
  assert.deepEqual(Buffer.from(await src.arrayBuffer()),original);
  const thumb=await fetch(base+result.preview);
  assert.equal((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).format,'jpeg');
  assert.equal((await (await upload(original,jpg)).json()).id,result.id);
 }
 for(const [src,preview,reason] of [[jpg.subarray(0,-2),jpg,/原图/],[webp.subarray(0,-2),jpg,/原图/],[jpg,Buffer.from('not a photo'),/预览/]]){
  const response=await upload(src,preview);assert.equal(response.status,415);assert.match((await response.json()).error,reason);
 }
 assert.equal((await (await fetch(base+'/api/media')).json()).length,3);
});

test('private sources, stable job input and cancellation/cleanup',async t=>{
 const {readFile}=await import('node:fs/promises');
 const app=await createApp({file:':memory:',jobDelay:180});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port;
 const request=(p,init)=>fetch(base+p,init);
 const send=(p,input,method='POST')=>request(p,{method,headers:{'content-type':'application/json'},body:JSON.stringify(input)});
 const jpg=await readFile(new URL('../docs/mobile-family-preview.jpg',import.meta.url));
 const source=await readFile(new URL('../public/assets/models/try-on/wardrobe-v1/swatch-floral.png',import.meta.url));
 const size=Buffer.alloc(4);size.writeUInt32BE(jpg.length);
 const upload=(src=source)=>request('/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([size,jpg,src])});
 assert.equal((await upload(Buffer.from('<svg></svg>'))).status,415);
 const p=await (await upload()).json(),x=await (await upload()).json();assert.equal(p.id,x.id);
 const sourcePath=p.preview.replace('preview','source');
 const src=await request(sourcePath),thumb=await request(p.preview);
 assert.equal(src.headers.get('content-type'),'image/png');
 assert.match(src.headers.get('content-disposition'),/^attachment/);
 assert.deepEqual(Buffer.from(await src.arrayBuffer()),source);
 assert.deepEqual(Buffer.from(await thumb.arrayBuffer()),jpg);
 const record='/api/records/garments/fixture';
 const post=await send(record,{name:'换装测试',photo:p.preview,back:p.preview},'PUT');assert.equal(post.status,200);
 const all=await (await request('/api/records')).json();
 assert.equal(all.garments[0].photo,p.preview);assert(!JSON.stringify(all).includes(source.toString('base64')));
 const input={type:'template-input',kind:'garments',target:'fixture'};
 const started=await (await send('/api/jobs',input)).json(), duplicate=await (await send('/api/jobs',input)).json();
 assert.equal(started.id,duplicate.id);assert.equal(started.base,baseRevision);
 assert.equal(started.targetAvailable,true);assert.equal(started.inputsCurrent,true);
 assert.deepEqual(started.pins.map(x=>x.sha),[p.sha,p.sha]);
 const j='/api/jobs/'+started.id, inspect=async path=>(await (await request(path)).json()).status;
 assert.equal((await (await send(j+'/cancel',{})).json()).status,'cancel_requested');
 await new Promise(r=>setTimeout(r,420));
 assert.equal(await inspect(j),'cancelled');
 const stopped=await (await request(j)).json();assert.equal(stopped.targetAvailable,true);assert.equal(stopped.inputsCurrent,false);
 const retry=await (await send('/api/jobs',input)).json(), rj='/api/jobs/'+retry.id;
 assert.notEqual(retry.id,started.id);
 const list=await (await request('/api/media')).json();
 assert.equal(list[0].owners[0].id,'fixture');
 assert.equal((await send('/api/media/'+p.id+'/remove',{version:'outdated'})).status,409);
 assert.equal((await send('/api/media/'+p.id+'/remove',{version:list[0].version})).status,200);
 await new Promise(r=>setTimeout(r,420));
 assert.equal(await inspect(rj),'cancelled');
 assert.equal((await send(rj+'/confirm',{})).status,409);
 assert.equal((await request(sourcePath)).status,404);
 const singleDetached=(await (await request('/api/records')).json()).garments[0];
 assert.equal(singleDetached.photo,null);
 assert.equal(singleDetached._rev,all.garments[0]._rev+1);
 assert.deepEqual([singleDetached._alertInventoryRevision,singleDetached._alertFitRevision],[all.garments[0]._alertInventoryRevision,all.garments[0]._alertFitRevision]);
 assert.equal((await send(record,{name:'过时链接',photo:p.preview},'PUT')).status,409);
 const first46=await (await upload()).json(), second46=await (await upload(Buffer.concat([source,Buffer.from([0])]))).json();
 assert.notEqual(first46.id,second46.id);
 assert.equal((await send(record,{name:'批量清理',photo:first46.preview,back:second46.preview,notes:first46.preview},'PUT')).status,200);
 const noteOnly={name:'只含链接文字的观察',date:'2026-12-08',tag:'感官',evidence:'observed',notes:first46.preview};
 assert.equal((await send('/api/records/observations/note-only-photo',noteOnly,'PUT')).status,200);
 const noteBefore46=(await (await request('/api/records')).json()).observations.find(x=>x.id==='note-only-photo');
 const wearSnapshot={name:'旧穿着照片',date:'2026-12-08',garmentIds:['fixture'],items:[{id:'fixture',name:'旧衣物',photo:first46.preview,notes:second46.preview}]};
 assert.equal((await send('/api/records/wear/snapshot-photo',wearSnapshot,'PUT')).status,200);
 const coverDraft={kind:'books',name:'旧版本封面',editionSelection:{id:'catalog-fixture',cover:second46.preview},notes:first46.preview};
 assert.equal((await send('/api/records/drafts/edition-photo',coverDraft,'PUT')).status,200);
 const assets46=await (await request('/api/media')).json();
 assert(!assets46.some(({owners})=>owners.some(owner=>owner.id==='note-only-photo')));
 assert(assets46.find(x=>x.id===first46.id).owners.some(owner=>owner.id==='snapshot-photo'));
 assert(assets46.find(x=>x.id===second46.id).owners.some(owner=>owner.id==='edition-photo'));
 const media46=assets46.map(({id,version})=>({id,version}));
 assert.equal(media46.length,2);
 const stale46=[media46[0],{...media46[1],version:'older'}];
 assert.equal((await send('/api/media/batch-remove',{photos:stale46})).status,409);
 assert.equal((await request(first46.preview)).status,200);assert.equal((await request(second46.preview)).status,200);
 const affected=await (await send('/api/jobs',input)).json();
 assert(affected.id);
 assert.equal((await send('/api/media/batch-remove',{photos:media46})).status,409);
 assert.equal((await request(first46.preview)).status,200);
 assert.equal((await request(second46.preview)).status,200);
 const reviewed=await (await request('/api/media')).json();
 assert(reviewed.every(row=>row.cleanupTasks.length===1&&row.cleanupTasks[0].id===affected.id));
 const cleared46=await send('/api/media/batch-remove',{photos:reviewed.map(({id,version})=>({id,version}))});
 assert.equal(cleared46.status,200);assert.equal((await cleared46.json()).removed,2);
 assert.equal(await inspect('/api/jobs/'+affected.id),'cancelled');
 const detached46=await (await request('/api/records')).json(),record46=detached46.garments[0];
 assert.deepEqual([record46.photo,record46.back,record46.notes],[null,null,first46.preview]);
 assert.deepEqual(detached46.observations.find(x=>x.id==='note-only-photo'),noteBefore46);
 assert.deepEqual(detached46.wear.find(x=>x.id==='snapshot-photo').items,[{...wearSnapshot.items[0],photo:null}]);
 const draft46=detached46.drafts.find(x=>x.id==='edition-photo');
 assert.deepEqual([draft46.editionSelection.cover,draft46.notes],[null,first46.preview]);
 assert.deepEqual([record46._alertInventoryRevision,record46._alertFitRevision],[all.garments[0]._alertInventoryRevision,all.garments[0]._alertFitRevision]);
 assert.equal((await request(first46.preview)).status,404);assert.equal((await request(second46.preview)).status,404);

});

test('ISBN requires exact edition evidence; a catalog or library log is not ownership',async t=>{
 const {isbnKey,candidates,editionSelection,editionPatch}=await import('../app/books.mjs');
 const {makeCatalogLookup}=await import('../app/catalog-server.mjs');
 const want='9787533276812',standard='9787533256739';
 assert.equal(isbnKey('9790000000001'),'');
 assert.equal(isbnKey('9791090636071'),'9791090636071');
 assert.equal(isbnKey('7533256735'),standard);
 const q={name:'好饿的毛毛虫',isbn:want};
 const copies=[{id:'standard',name:q.name,isbn:standard},{id:'same-name',name:q.name,isbn:'9787511633590',author:'杨胡平'}];
 const hits=candidates(copies,q);
 assert.equal(hits.length,2);
 assert.equal(editionSelection(hits,want,'standard'),null);
 assert.throws(()=>editionPatch(q,copies[0],standard),/已核验/);
 const exact={id:'exact',name:q.name,isbn:want,author:'Eric Carle'};
 assert.equal(editionSelection(candidates([...copies,exact],q),want,'standard').book.id,'exact');
 let seen;
 const fake=(isbnForResponse)=>makeCatalogLookup(async(url,options)=>{
  seen=url;assert.equal(options.redirect,'error');
  return Response.json({['ISBN:'+want]:{title:q.name,identifiers:{isbn_13:[isbnForResponse]},url:'https://openlibrary.org/books/OL123M',authors:[{name:'Eric Carle'}]}});
 });
 assert.equal(await fake(standard)(want),null);
 const app=await createApp({file:':memory:',catalogLookup:fake(want)});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.close(r)));
 const root='http://127.0.0.1:'+app.address().port;
 const send=(p,d,method='POST')=>fetch(root+p,{method,headers:{'content-type':'application/json'},body:JSON.stringify(d)});
 const found=await (await send('/api/catalog/lookup',{isbn:want,family:'ignored'})).json();
 assert.equal(seen.origin,'https://openlibrary.org');
 assert.equal(seen.searchParams.get('bibkeys'),'ISBN:'+want);
 assert.equal(seen.searchParams.has('family'),false);
 assert.equal(found.status,'found');assert.equal(found.book.isbn,want);
 const id='edition-'+want;
 assert.equal((await send('/api/records/reading/fixture',{editionId:id,source:'图书馆'},'PUT')).status,409);
 const alternate='edition-'+standard,path='/api/records/editions/';
 const bad=await send(path+alternate,{...found.book,isbn:standard,evidenceToken:found.evidenceToken},'PUT');
 assert.equal(bad.status,409);assert.match((await bad.json()).error,/凭据/);
 const manual=await (await send(path+alternate,{...found.book,isbn:standard,catalogEvidence:{isbn:standard,provider:'openlibrary'},provenance:'Open Library（ISBN 已匹配）'},'PUT')).json();
 assert.equal(manual.catalogEvidence,undefined);assert.equal(manual.sourceUrl,undefined);assert.equal(manual.provenance,'');
 const scoped=await (await send(path+id,{...found.book,name:'手动修正标题',tag:'认知',referencePrice:2550,evidenceToken:found.evidenceToken},'PUT')).json();
 assert.equal(scoped.catalogEvidence.isbn,want);assert.equal(scoped.catalogEvidence.provider,'openlibrary');
 assert.deepEqual(scoped.catalogEvidence.manualFields,['name']);assert.deepEqual(scoped.catalogEvidence.fields.name,q.name);
 assert.equal(scoped.sourceUrl,'https://openlibrary.org/books/OL123M');assert.equal(scoped.evidenceToken,undefined);
 const afterEdit=await (await send(path+id,{...scoped,toc:'目录手动添加',catalogEvidence:{isbn:want,provider:'openlibrary',fields:{}}},'PUT')).json();
 assert.deepEqual(afterEdit.catalogEvidence,scoped.catalogEvidence);assert.equal(afterEdit.referencePrice,2550);
 assert.equal((await send('/api/records/reading/fixture',{editionId:id,bookId:'forged',source:'图书馆',minutes:null,progress:'读了一会儿'},'PUT')).status,200);
 const data=await (await fetch(root+'/api/records')).json();
 assert.equal(data.reading.length,1);assert.equal(data.reading[0].bookId,null);assert.equal(data.reading[0].tag,'认知');assert.equal(data.reading[0].minutes,null);
 assert.equal(data.books,undefined);assert.equal(data.purchases,undefined);
});

test('M23 confirms the current draft, optional purchase and intended wishlist once',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises'),{DatabaseSync}=await import('node:sqlite'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const tmp=await mkdtemp(join(tmpdir(),'he-desk-books-')),file=join(tmp,'fixture.sqlite');
 const app=await createApp({file});await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const injector=new DatabaseSync(file);t.after(async()=>{injector.close();await new Promise(r=>app.close(r));await rm(tmp,{recursive:true,force:true});});
 const url='http://127.0.0.1:'+app.address().port,headers={'content-type':'application/json'};
 const put=(p,x)=>fetch(url+'/api/records/'+p,{method:'PUT',headers,body:JSON.stringify(x)});
 const submit=(id,x)=>fetch(url+'/api/books/drafts/'+id+'/confirm',{method:'POST',headers,body:JSON.stringify(x)});
 const records=()=>fetch(url+'/api/records').then(r=>r.json());
 await put('books/existing',{name:'已登记单册',format:'single',inventoryStatus:'借出'});
 await put('wishlist/w',{name:'测试套装',status:'想读'});
 const d={kind:'books',name:'测试套装',wishlistId:'w',photo:'/assets/samples/books/sample-book-ocean-whale-thumb.webp'};
 await put('drafts/d',d);await put('drafts/d',{...d,tocPhoto:d.photo});
 const x={revision:1,fields:{name:d.name,format:'set',setCount:'2'},members:[{bookId:'existing'},{name:'新增册目'}],purchase:{source:'paid',amount:'28.15',date:'2026-12-12'}};
 assert.equal((await submit('d',x)).status,409);
 assert.equal((await records()).drafts[0].tocPhoto,d.photo);
 injector.exec("CREATE TRIGGER fixture_wish_failure BEFORE UPDATE ON records WHEN NEW.kind='wishlist' BEGIN SELECT RAISE(ABORT,'synthetic linked-write failure'); END");
 x.revision=2;
 assert.equal((await submit('d',x)).status,500);
 let state=await records();assert.equal(state.books.length,1);assert(!state.purchases);assert.equal(state.drafts[0]._rev,2);assert.equal(state.wishlist[0].status,'想读');
 injector.exec("DROP TRIGGER fixture_wish_failure");
 const out=await submit('d',x);assert.equal(out.status,200);const data=await out.json();
 assert.equal(data.book.tocPhoto,d.photo);assert.equal(data.book.members[0].bookId,'existing');assert.equal(data.book.members[1].bookId,null);assert.equal(data.purchase.amount,2815);assert.equal(data.wish.ownedId,'d');
 const replay=await submit('d',x);assert.equal(replay.status,200);assert.equal((await replay.json()).replayed,true);
 assert.equal((await submit('d',{...x,fields:{...x.fields,name:'不同意图'}})).status,409);
 state=await records();assert.equal(state.books.length,2);assert.equal(state.purchases.length,1);assert(!state.drafts);assert.equal(state.books.find(b=>b.id==='existing').inventoryStatus,'借出');
 await put('drafts/copy',{kind:'books',name:d.name});const copy={revision:1,fields:{name:d.name,format:'single'}};
 const conflict=await submit('copy',copy);assert.equal(conflict.status,409);const dupe=await conflict.json();assert.equal(dupe.reason,'duplicate');
 const editionDiff={...copy,fields:{...copy.fields,edition:'新修订版'},duplicate:dupe.token};
 const editionRetry=await submit('copy',editionDiff);assert.equal(editionRetry.status,409);
 assert.notEqual((await editionRetry.json()).token,dupe.token);
 const memberIntent={revision:1,fields:{name:d.name,format:'set',setCount:2},members:[{name:'甲'},{name:'乙'}]};
 const firstOrder=await submit('copy',memberIntent);assert.equal(firstOrder.status,409);const orderToken=(await firstOrder.json()).token;
 const reordered=await submit('copy',{...memberIntent,members:[...memberIntent.members].reverse(),duplicate:orderToken});
 assert.equal(reordered.status,409);assert.notEqual((await reordered.json()).token,orderToken);
 assert.equal((await records()).books.length,2);
 const copyResult=await submit('copy',{...copy,duplicate:dupe.token});assert.equal(copyResult.status,200);assert.equal((await records()).purchases.length,1);
});

test('M24 uses dated exact edition and child, never a newer ISBN or another child',()=>{
 const isbn='9780140328721',other='9787533204709',a={id:'a',isbn},b={id:'b',isbn,archived:true},c={id:'c',isbn:other},d={id:'d'};
 const row=(id,bookId,date,mood,extra={})=>({id,bookId,date,mood,childId:'child-a',...extra});
 const logs=[
  row('older','a','2026-12-01','不喜欢'),
  row('archived','b','2026-12-05','很喜欢',{isbn}),
  row('archived-unknown','b','2026-12-08','不喜欢'),
  row('same-day','a','2026-12-05','喜欢'),
  row('snapshot','c','2026-12-04','喜欢',{isbn}),
  row('corrected','a','2026-12-06','不喜欢',{isbn:other}),
  row('wrong','c','2026-12-07','不喜欢'),
  row('other-child','a','2026-12-10','不喜欢',{childId:'child-b'}),
  row('legacy','a','2026-12-09','很喜欢',{childId:null}),
  row('undated','a','2026-02-30','不喜欢'),
  row('only-own','d','2026-12-01','喜欢'),
  row('same-day','a','2026-12-05','喜欢'),
 ];
 const opts={books:[a,b,c,d],childId:'child-a'};
 const exact=editionReading(a,logs,opts);
 assert.deepEqual(exact.map(x=>x.id),['archived','same-day','snapshot','older','undated']);
 assert.deepEqual(lastBookReaction(exact),{date:'2026-12-05',moods:['很喜欢','喜欢']});
 assert.deepEqual(editionReading(a,logs,{...opts,childId:'child-b'}).map(x=>x.id),['other-child']);
 assert.deepEqual(editionReading(d,logs,opts).map(x=>x.id),['only-own']);
});

test('M25 only edits one set position against the current revision and existing copy',async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port, h={'content-type':'application/json'};
 const put=(k,id,data)=>fetch(base+'/api/records/'+k+'/'+id,{method:'PUT',headers:h,body:JSON.stringify(data)});
 const member=(rev,body)=>fetch(base+'/api/books/sets/set/members',{method:'PATCH',headers:{...h,...(rev!=null?{'if-match':'"'+rev+'"'}:{})},body:JSON.stringify(body)});
 const own={name:'原套装',format:'set',setCount:2,notes:'未更改',members:[{name:'第一册',bookId:'a'},{name:'第二册',summary:'保留原简介'}]};
 for(const [id,name,extra] of [['a','第一册',{}],['b','同名之外的版本',{}],['old','第二册',{archived:true}],['another-set','另一套',{format:'set'}]]){
  assert.equal((await put('books',id,{name,...extra})).status,200);
 }
 assert.equal((await put('books','set',own)).status,200);
 assert.equal((await put('purchases','receipt',{name:'整套账目',category:'图书',amount:12800,date:'2026-12-06',bookId:'set'})).status,200);
 assert.equal((await member(null,{op:'remove',index:0})).status,428);
 assert.equal((await member(1,{op:'add',name:'第三册'})).status,422);
 assert.equal((await member(1,{op:'link',index:1,bookId:'old',copyRevision:1})).status,409);
 assert.equal((await member(1,{op:'link',index:1,bookId:'another-set',copyRevision:1})).status,409);
 const request={op:'link',index:1,bookId:'b',copyRevision:1};
 assert.equal((await member(1,request)).status,422);
 const link=await member(1,{...request,confirmedMismatch:true});assert.equal(link.status,200);
 const linked=await link.json();assert.deepEqual(linked.members[1],{...own.members[1],bookId:'b'});
 assert.equal((await member(1,{op:'remove',index:0})).status,409);
 const detach=await member(2,{op:'detach',index:1});assert.equal(detach.status,200);
 assert.deepEqual((await detach.json()).members[1],{...own.members[1],bookId:null});
 const data=await fetch(base+'/api/records').then(r=>r.json());
 assert.equal(data.books.find(x=>x.id==='set').notes,'未更改');
 assert(data.books.some(x=>x.id==='b')&&data.purchases.some(x=>x.id==='receipt'&&x.amount===12800));
});

test('M29 preserves blank historical identity and separates matching physical copies from editions',async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));
 const root='http://127.0.0.1:'+app.address().port+'/api/records';
 const send=(kind,id,body)=>fetch(root+'/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 const get=()=>fetch(root).then(r=>r.json());
 const isbn='9780140328721',other='9787533204709';
 const save=async(...args)=>{const r=await send(...args);assert.equal(r.status,200);return r.json();};
 const base={name:'同名绘本'}, row={bookId:'a',date:'2026-12-12',caregiver:'爸爸',mood:'喜欢'};
 await save('books','a',base);
 await save('reading','legacy',{...row,isbn:'',notes:'旧记录'});
 await save('books','a',{...base,tag:'认知',isbn});
 await save('books','b',{...base,isbn,inventoryStatus:'借出'});
 await save('books','c',{...base,isbn:other});
 const outside='edition-'+isbn,otherEdition='edition-'+other;
 await save('editions',outside,{...base,isbn});
 await save('editions',otherEdition,{...base,isbn:other});
 const legacy=await save('reading','legacy',{...row,readingEntry:1,isbn,tag:'认知',notes:'只改备注'});
 assert.equal(legacy.isbn,undefined);assert.equal(legacy.tag,undefined);assert.equal(legacy.notes,'只改备注');
 await save('reading','verified',{...row,readingEntry:1,date:'2026-12-11',mood:'很喜欢'});
 await save('reading','other-copy',{...row,bookId:'b',caregiver:'妈妈',readingEntry:1});
 await save('reading','outside',{editionId:outside,source:'借阅',date:'2026-12-10'});
 await save('books','a',{...base,isbn:other});
 const known=await save('reading','verified',{...row,readingEntry:1,isbn:other,date:'2026-12-11',mood:'很喜欢'});
 assert.equal(known.isbn,isbn);
 const records=await get(),params=q=>new URLSearchParams(q);
 const selection=q=>filterReading(records.reading,params(q),records);
 const ids=q=>selection(q).rows.map(x=>x.id);
 assert.deepEqual(ids({bookId:'a'}),['legacy','verified']);
 assert.deepEqual(ids({editionId:outside}),['other-copy','verified','outside']);
 assert.deepEqual(ids({bookId:'a',editionId:otherEdition,from:'2026-12-11',to:'2026-12-12',caregiver:'爸爸',reaction:'很喜欢'}),['verified']);
 assert(selection({bookId:'a',editionId:outside}).invalid);
 assert(selection({from:'2026-02-30'}).invalid);
 assert(selection({from:'2026-12-12',to:'2026-12-11'}).invalid);
 assert.deepEqual(ids({editionId:otherEdition}),[]);
 assert.equal(records.books.length,3);assert.equal(records.purchases,undefined);
});

test('M30 creates one outside log on replay, cannot resurrect it, and keeps growth and inventory independent',async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));
 const root='http://127.0.0.1:'+app.address().port+'/api/records';
 const send=(kind,id,data,rev,method='PUT')=>fetch(root+'/'+kind+'/'+id,{method,headers:{'content-type':'application/json',...(rev!=null?{'if-match':'"'+rev+'"'}:{})},...(method==='PUT'?{body:JSON.stringify(data)}:{})});
 const read=()=>fetch(root).then(r=>r.json());
 const draft={readingEntry:1,source:'其他',editionId:null,bookId:null,editionName:'小种子',editionIsbn:'',
  date:'2026-12-08',minutes:null,caregiver:'妈妈',parentReview:'读得开心',pages:'4—10',characters:'小种子',notes:'看见叶子',growthTheme:'感官'};
 assert.equal((await send('reading','fixture',{...draft,minutes:0},0)).status,422);
 assert.deepEqual(await read(),{});
 const saved=await (await send('reading','fixture',draft,0)).json();
 const replay=await (await send('reading','fixture',draft,0)).json();
 assert.deepEqual(replay,saved);assert.equal(saved._rev,1);
 assert.deepEqual([saved.progress,saved.mood,saved.minutes,saved.pages],['','',null,'4—10']);
 assert.equal((await send('reading','fixture',{...draft,notes:'另一次内容'},0)).status,409);
 const current=await read();assert.equal(current.editions.length,1);assert.equal(current.reading.length,1);assert(!current.books&&!current.purchases);
 const edition=current.editions[0];assert.equal(saved.editionId,edition.id);
 assert.equal((await send('observations','independent',{name:'摸树叶',date:draft.date,tag:'感官',evidence:'observed'})).status,200);
 const {growthEvidence}=await import('../app/growth.mjs');
 const node=x=>growthEvidence(x.reading||[],x.observations||[],[]).nodes.find(n=>n.tag==='感官');
 assert.deepEqual(node(await read()).labels,['接触过','家长观察']);
 const patch={...saved,readingEntry:1,growthTheme:'',editionId:edition.id,notes:'只改备注'};
 assert.equal((await send('reading','fixture',patch,0)).status,409);
 assert.equal((await send('reading','fixture',patch,1)).status,200);
 assert.deepEqual(node(await read()).labels,['家长观察']);
 assert.equal((await send('reading','fixture',null,1,'DELETE')).status,409);
 assert.equal((await send('reading','fixture',null,2,'DELETE')).status,200);
 assert.equal((await send('reading','fixture',draft,0)).status,409);
 const after=await read();assert.equal(after.reading,undefined);assert.equal(after.editions.length,1);
 assert.deepEqual(node(after).labels,['家长观察']);assert(!after.books&&!after.purchases);
});

test('M30 rejects a changed selected ISBN without writing, but retains historical edits and replay',async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));
 const root='http://127.0.0.1:'+app.address().port+'/api/records';
 const put=(kind,id,data,rev)=>fetch(root+'/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json',...(rev!=null?{'if-match':'"'+rev+'"'}:{})},body:JSON.stringify(data)});
 const read=()=>fetch(root).then(r=>r.json());
 const {readingEditionKey}=await import('../app/book-history.mjs');
 const old={name:'小鲸去散步',isbn:'9787533204709',format:'single'};
 const current={...old,isbn:'9787533276812'};
 const draft={readingEntry:1,date:'2026-12-14',source:'自有',bookId:'copy',editionId:null,notes:'输入仍保留',viewedEdition:readingEditionKey(old)};
 assert.equal((await put('books','copy',old)).status,200);
 // Editing the copy's storage position does not change the version that was shown.
 assert.equal((await put('books','copy',{...old,position:'另一层'},1)).status,200);
 const historic=await (await put('reading','previous',draft,0)).json();
 assert.equal(historic.isbn,old.isbn);assert.equal(historic.viewedEdition,undefined);
 assert.equal((await put('books','copy',current,2)).status,200);
 const before=await read();
 const rejected=await put('reading','new',draft,0);assert.equal(rejected.status,409);
 const conflict=await rejected.json();assert.equal(conflict.reason,'reading-edition-changed');
 assert.equal(conflict.edition.key,readingEditionKey(current));
 assert.deepEqual(await read(),before);
 const confirmed={...draft,viewedEdition:conflict.edition.key};
 const saved=await (await put('reading','new',confirmed,0)).json();
 assert.deepEqual([saved.isbn,saved.notes],[current.isbn,draft.notes]);
 assert.deepEqual(await (await put('reading','new',confirmed,0)).json(),saved);
 const edited=await (await put('reading','previous',{...historic,readingEntry:1,notes:'只改备注'},1)).json();
 assert.deepEqual([edited.isbn,edited.notes],[old.isbn,'只改备注']);
 const cat='edition-'+current.isbn;
 assert.equal((await put('editions',cat,current)).status,200);
 const outside={...draft,bookId:null,editionId:cat,source:'图书馆'};
 assert.equal((await put('reading','new',{...saved,...outside},1)).status,409);
 const switched=await (await put('reading','new',{...saved,...outside,viewedEdition:readingEditionKey(current)},1)).json();
 assert.deepEqual([switched.bookId,switched.editionId,switched.source],[null,cat,'图书馆']);
 const after=await read();assert.deepEqual(after.books,before.books);assert.equal(after.purchases,undefined);
});

test('M31 scopes evidence, separates statuses and preserves historical opt-out',()=>{
 const books=[{id:'b',tag:'感官'}], observations=[
  {id:'o1',tag:'感官',childId:'kid',evidence:'tried',date:'2026-12-07'},
  {id:'o2',tag:'感官',childId:'other',evidence:'observed',date:'2026-12-09'},
  {id:'o3',tag:'感官',childId:'kid',evidence:'observed',date:'2026-02-30'}
 ];
 const reading=[
  {id:'r1',tag:'认知',growthTheme:'感官',bookId:'b',childId:'kid',date:'2026-12-08'},
  {id:'r2',tag:'感官',growthTheme:'',bookId:'b',childId:'kid',date:'2026-12-09'},
  {id:'r3',tag:'',bookId:'b',childId:'kid',date:'2026-12-10'},
  {id:'r4',tag:'感官',bookId:'b',childId:'other',date:'2026-12-11'}
 ];
 const find=(r,o)=>growthEvidence(r,o,books,'kid').nodes.find(n=>n.tag==='感官');
 assert.deepEqual(find(reading,observations).sources.map(x=>x.id),['r1','o1','o3']);
 assert.deepEqual(find(reading,observations).labels,['接触过','尝试过','家长观察']);
 assert.deepEqual(find(reading.slice(1),[observations[0]]).labels,['尝试过']);
 assert.equal(find(reading.slice(1),[]).active,false);
 const link=x=>growthNodeReturn(new URL('https://local/reading-logs/r?'+x));
 assert.equal(link(new URLSearchParams({nodeId:'感官'})),'/growth/nodes/'+encodeURIComponent('感官'));
 assert.equal(link('nodeId=https://outside.example'),'');
 assert.equal(link(new URLSearchParams([['nodeId','感官'],['nodeId','认识']])),'');
});

test('M33 groups actual dates and scope, and can only return to its own filtered timeline',()=>{
 const books=[{id:'b',tag:'语言'}];
 const events=growthEvidence([{id:'r1',bookId:'b',childId:'A',date:'2026-12-21',growthTheme:'感官'},
  {id:'r2',bookId:'b',childId:'A',date:'2026-11-30'}, {id:'r3',bookId:'b',childId:'B',date:'2026-12-22'},
  {id:'legacy',childId:'A',date:'2026-12-99',growthTheme:'感官'}],
  [{id:'o1',childId:'A',date:'2026-12-22',tag:'感官'}],books,'A').events;
 const list=(q,observe=true)=>timelineGroups(events,new URLSearchParams(q),observe).map(([m,rs])=>[m,rs.map(x=>x.id)]);
 assert.deepEqual(list(''),[['2026-12',['o1','r1']],['2026-11',['r2']],['',['legacy']]]);
 assert.deepEqual(list('month=2026-12&tag=感官&type=reading'),[['2026-12',['r1']]]);
 assert.deepEqual(list('month=2026-12&type=observation',false),[]);
 assert.deepEqual([...timelineFilters(new URLSearchParams('month=2026-12&month=2026-11&type=all&tag=不认识'))],[]);
 const url=q=>new URL('/reading-logs/one?'+q,'https://example.test');
 assert.equal(growthTimelineReturn(url('fromGrowth=timeline&type=reading&month=2026-12&returnTo=https://other.test')),'/growth/timeline?month=2026-12&type=reading');
 assert.equal(growthTimelineReturn(url('fromGrowth=timeline&fromGrowth=unknown')),'');
});

test('M34 transaction CSV reconciles signed filtered rows without altering the M45 record archive',async t=>{
 const app=await createApp({file:':memory:'});await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));const base='http://127.0.0.1:'+app.address().port;
 const request=(path,init)=>fetch(base+path,init);
 const rows=[{id:'old',category:'图书',name:'小熊',channel:'淘宝',amount:10000,date:'2026-11-29',refund:2500,refundDate:'2026-12-02'},
  {id:'new',category:'图书',name:'=小熊',amount:1600,date:'2026-12-03'},
  {id:'zero',category:'图书',name:'零元书',amount:0,date:'2026-12-04'},
  {id:'gift',category:'衣物',name:'礼物',amount:null,gift:true,date:'2026-12-06'},
  {id:'missing',category:'衣物',name:'外套',date:'2026-12-05'}];
 const put=async(k,id,v)=>assert.equal((await request('/api/records/'+k+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(v)})).status,200);
 await put('settings','home',{demo:false});
 for(const r of rows)await put('purchases',r.id,r);
 const dec='from=2026-12-01&to=2026-12-31',q=s=>transactionQuery(new URLSearchParams(s),'2026-12-13');
 const grouped=purchaseTransactions(rows,q(dec));assert.deepEqual([grouped.paid,grouped.refund,grouped.net,grouped.unknown],[1600,2500,-900,1]);
 const csv=async(s)=>{const r=await request('/api/export?scope=transactions&format=csv&'+s,{method:'POST'});assert.equal(r.status,200);return {rows:r.headers.get('X-He-Desk-Records'),text:await r.text()};};
 const d=await csv(dec);assert.equal(d.rows,'5');
 assert(d.text.includes('"old:refund","old","2026-12-02","退款","图书","小熊","淘宝","-2500","实际"'));
 assert(!d.text.includes('"old:payment"'));
 assert(d.text.includes('"'+"'"+"=小熊"+'","","1600","实际"'));
 assert(d.text.includes('"零元书","","0","实际"')&&d.text.includes('"外套","","","实际"')&&d.text.includes('"礼物","","","实际"'));
 const r=await csv(dec+'&type=refund&category='+encodeURIComponent('图书')+'&q='+encodeURIComponent('淘宝'));assert.equal(r.rows,'1');assert.match(r.text,/-2500/);
 const nov=await csv('period=month&month=2026-11');assert.equal(nov.rows,'1');assert.match(nov.text,/10000/);assert.doesNotMatch(nov.text,/-2500/);
 const generic=await (await request('/api/export?'+dec,{method:'POST'})).json();
 assert.equal(generic.schema,'he-desk-records-v1');assert(!generic.records.purchases.some(x=>x.id==='old'));
 assert.equal((await request('/api/export?scope=transactions&format=csv&from=2026-12-31&to=2026-12-01',{method:'POST'})).status,400);
 assert.equal(transactionReturn(new URL('https://example.test/?fromLedger=1&'+dec+'&returnTo=https://outside.test')),'/spending/transactions?'+dec);
 assert.equal(transactionReturn(new URL('https://example.test/?fromLedger=1&fromLedger=x')),'');
});

test('M35 splits an order without double charging, blocking duplicate copies, stale edits and replay after deletion',async t=>{
 const app=await createApp({file:':memory:'});await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port;
 const put=(k,id,x,rev)=>fetch(base+'/api/records/'+k+'/'+id,{method:'PUT',headers:{'content-type':'application/json',...(rev==null?{}:{'if-match':'"'+rev+'"'})},body:JSON.stringify(x)});
 const add=(id,x,rev=0)=>put('purchases',id,x,rev);
 for(const [id,b] of [['set',{name:'小熊绘本套装',format:'set',members:[{bookId:'copy',name:'子册'}]}],['copy',{name:'子册'}],['solo',{name:'另一本'}]])assert.equal((await put('books',id,b)).status,200);
 assert.equal((await put('settings','home',{nickname:'小鲸',demo:false,childId:'whale-child'})).status,200);
 const order={purchaseEntry:1,name:'衣食住行绘本',category:'图书',source:'购买',gift:false,amount:18000,date:'',channel:'书店',notes:'',discountNote:'满减',beneficiary:'child',beneficiaryChildId:'whale-child',lines:[{kind:'books',id:'set',amount:12000},{kind:'books',id:'solo',amount:4000}]};
 const amounts=(...lines)=>({...order,lines:lines.map(([id,amount])=>({kind:'books',id,amount}))});
 assert.equal((await add('too-high',amounts(['solo',18001]))).status,422);
 assert.equal((await add('duplicate-row',amounts(['solo',0],['solo',0]))).status,422);
 assert.equal((await add('set-and-book',amounts(['set',null],['copy',null]))).status,409);
 const r=await add('order',order);assert.equal(r.status,200);const p=await r.json();
 assert.deepEqual([p.bookId,p.amount,p.date,p.beneficiaryName,p.lines[0].name,p.lines.length],['set',18000,'','小鲸','小熊绘本套装',2]);
 assert.equal((await add('order',order)).status,200);
 assert.equal((await add('new-order',amounts(['copy',null]))).status,409);
 assert.equal((await add('new-order',amounts(['solo',null]))).status,409);
 const edit=await add('order',{...order,channel:'新渠道'},1);assert.equal(edit.status,200);
 assert.equal((await add('order',order,1)).status,409);
 const qr=transactionQuery(new URLSearchParams({q:'另一本'}));
 const actual=(await fetch(base+'/api/records').then(r=>r.json())).purchases;
 assert.equal(actual.length,1);assert.deepEqual(purchaseTransactions(actual,qr).rows.map(r=>r.amount),[18000]);
 assert.equal((await fetch(base+'/api/records/purchases/order',{method:'DELETE',headers:{'if-match':'"2"'}})).status,200);
 assert.equal((await add('order',order)).status,409);
 for(const [id,source,amount,gift] of [['zero','购买',0,false],['unknown','价格未知',null,false],['gift','礼物',null,true]]){
  const res=await add(id,{...order,source,amount,gift,lines:[],beneficiary:'shared',beneficiaryChildId:null});
  assert.equal(res.status,200);assert.equal((await res.json()).amount,amount);
 }
});

test('M36 keeps separate refund events, line caps, revision-safe correction, and no duplicate replay',async t=>{
 const app=await createApp({file:':memory:'});await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));const base='http://127.0.0.1:'+app.address().port;
 const api=(url,method,body,rev)=>fetch(base+url,{method,headers:{'content-type':'application/json',...(rev==null?{}:{'if-match':'"'+rev+'"'})},...(body?{body:JSON.stringify(body)}:{})});
 const put=(k,id,row,rev)=>api('/api/records/'+k+'/'+id,'PUT',row,rev);
 const path='/api/records/purchases/order';
 const add=(key,body,rev)=>api(path+'/refunds/'+key,'PUT',body,rev);
 const input=(lineId,amount,date,intent='new')=>({lineId,amount,date,intent,reason:'退货'});
 await put('settings','home',{demo:false});
 await put('books','a',{name:'小熊套装'});await put('books','b',{name:'另一本'});
 const order={purchaseEntry:1,name:'12 月绘本',category:'图书',source:'购买',gift:false,amount:18000,date:'2026-12-03',channel:'书店',notes:'',discountNote:'',beneficiary:'shared',beneficiaryChildId:null,lines:[{kind:'books',id:'a',amount:10000},{kind:'books',id:'b',amount:5000}]};
 assert.equal((await put('purchases','order',order,0)).status,200);
 const a=input('books:a',4000,'2026-12-08'),b=input('books:a',3500,'2027-01-03');
 assert.equal((await add('x',a)).status,428);
 assert.equal((await add('x',a,1)).status,200);
 assert.equal((await add('x',a,1)).status,200);
 assert.equal((await add('y',b,1)).status,409);
 assert.equal((await add('y',b,2)).status,200);
 assert.equal((await add('over',input('books:a',2501,'2027-01-04'),3)).status,422);
 assert.equal((await add('unassigned',input(null,100,'2027-01-04'),3)).status,422);
 assert.equal((await add('x',input('books:a',6500,'2026-12-08','edit'),3)).status,200);
 assert.equal((await add('x',input('books:a',6501,'2026-12-08','edit'),4)).status,422);
 assert.equal((await add('z',input('books:b',2200,'2027-01-09'),4)).status,200);
 const staleRemove=await api(path+'/refunds/y','DELETE',null,4);assert.equal(staleRemove.status,409);
 assert.equal((await put('purchases','order',{...order,lines:[{kind:'books',id:'a',amount:9999},order.lines[1]]},5)).status,422);
 assert.equal((await put('purchases','order',{...order,refunds:[]},5)).status,422);
 const rows=(await fetch(base+'/api/records').then(r=>r.json())).purchases;
 const stats=m=>purchaseTransactions(rows,transactionQuery(new URLSearchParams({period:'month',month:m})));
 assert.deepEqual(stats('2026-12').rows.map(r=>[r.id,r.amount]),[['order:refund:x',-6500],['order:payment',18000]]);
 assert.equal(stats('2027-01').net,-5700);
 const csv=await api('/api/export?scope=transactions&format=csv&period=month&month=2027-01','POST');
 const csvText=await csv.text();assert.match(csvText,/order:refund:z[^\n]*"-2200"/);assert.match(csvText,/order:refund:y[^\n]*"-3500"/);assert.doesNotMatch(csvText,/order:payment/);
 assert.equal((await api(path+'/refunds/y','DELETE',null,5)).status,200);
 assert.equal((await add('y',b,2)).status,409);
 assert.equal((await put('purchases','legacy',{name:'原账目',category:'衣物',amount:9000,date:'2026-11-25',refund:1000,refundDate:'2026-12-02'})).status,200);
 const legacy=await api('/api/records/purchases/legacy/refunds/extra','PUT', input(null,500,'2027-01-10'),1);assert.equal(legacy.status,200);
 const migrated=await legacy.json();assert.deepEqual(migrated.refunds.map(r=>r.key),['legacy','extra']);assert.equal(Object.hasOwn(migrated,'refund'),false);
 const tx=purchaseTransactions([migrated],transactionQuery(new URLSearchParams()));assert(tx.rows.some(r=>r.id==='legacy:refund'&&r.amount===-1000));
 assert.equal((await api(path,'DELETE',null,6)).status,200);
 const final=await fetch(base+'/api/records').then(r=>r.json());
 assert(final.books.some(b=>b.id==='a')&&final.books.some(b=>b.id==='b'));assert(!final.purchases.some(p=>p.id==='order'));
});

test('M37 only fills gaps, rolls back a stale batch and replays without duplicate charges',async t=>{
 const app=await createApp({file:':memory:'});await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));const base='http://127.0.0.1:'+app.address().port;
 const call=(path,method='GET',value,rev)=>fetch(base+'/api/records'+path,{method,headers:{'content-type':'application/json',...(rev==null?{}:{'if-match':'"'+rev+'"'})},...(value===undefined?{}:{body:JSON.stringify(value)})});
 const put=(kind,id,value,rev)=>call('/'+kind+'/'+id,'PUT',value,rev);
 const batch=(intent,rows)=>call('/purchases/backfill','POST',{intent,rows});
 const records=()=>call('').then(r=>r.json());
 const purchase=(id,amount)=>({purchaseEntry:1,name:id,category:'图书',source:amount==null?'价格未知':'购买',gift:false,amount,date:'',
  channel:'书店',notes:'保留购买备注',discountNote:'',beneficiary:'shared',beneficiaryChildId:null,lines:[{kind:'books',id,amount:null}]});
 const book=(id,p={})=>put('books',id,{name:id,...p});
 await put('settings','home',{demo:false});
 for(const id of ['member','new','gift','split'])assert.equal((await book(id)).status,200);
 assert.equal((await book('set',{format:'set',members:[{name:'成员',bookId:'member'}]})).status,200);
 assert.equal((await put('purchases','set-order',purchase('set',null),0)).status,200);
 assert.equal((await put('purchases','date-order',{...purchase('split',5000),lines:[]},0)).status,200);
 const refund=await call('/purchases/date-order/refunds/one','PUT',{intent:'new',lineId:null,amount:100,date:'2027-01-01',reason:'保留原退款'},1);assert.equal(refund.status,200);
 const existing={id:'set-order',rev:1,kind:'purchases',amount:4200};
 const date={id:'date-order',rev:2,kind:'purchases',date:'2027-01-02'};
 assert.equal((await batch('stale',[existing,{...date,rev:1}])).status,409);
 assert.equal((await records()).purchases.find(p=>p.id==='set-order').amount,null);
 const newRow=(id,x)=>({kind:'books',id,rev:1,confirmed:true,...x});
 assert.equal((await batch('child',[newRow('member',{amount:1})])).status,409);
 assert.equal((await batch('unconfirmed',[{...newRow('new',{amount:0}),confirmed:false}])).status,422);
 const pre=(await records()).purchases.find(p=>p.id==='date-order');
 const requests=[existing,date,newRow('new',{amount:0}),newRow('gift',{gift:true})];
 const result=await batch('commit',requests);assert.equal(result.status,200);const accepted=await result.json();
 assert.equal(accepted.created,2);
 const set=accepted.rows.find(p=>p.id==='set-order'),dated=accepted.rows.find(p=>p.id==='date-order'),zero=accepted.rows.find(p=>p.bookId==='new');
 assert.deepEqual([set.amount,set.date,set.lines[0].amount,set.notes,set.beneficiary],[4200,'',null,'保留购买备注','shared']);
 assert.deepEqual(dated.refunds,pre.refunds);assert.equal(dated.amount,5000);
 assert.deepEqual([zero.amount,zero.date,zero.lines[0].amount,zero.gift],[0,'',0,false]);
 assert(accepted.rows.some(x=>x.bookId==='gift'&&x.gift&&x.amount===null));
 const jan=transactionQuery(new URLSearchParams({period:'month',month:'2027-01'}));
 assert.equal(purchaseTransactions((await records()).purchases,jan).net,4900);
 assert.equal((await batch('commit',[existing])).status,409);
 assert.deepEqual((await batch('commit',requests).then(r=>r.json())).ids,accepted.ids);
 assert.equal((await batch('fresh-key',[newRow('new',{amount:0})])).status,409);
 assert.equal((await call('/purchases/'+zero.id,'DELETE',undefined,1)).status,200);
 const replay=await batch('commit',requests).then(r=>r.json());assert(replay.replayed&&!replay.rows.some(x=>x.id===zero.id));
 assert.equal((await records()).purchases.length,3);
});

test('main tab resume keeps only safe top-level filters within the exact authenticated scope',()=>{
 const root='https://synthetic.invalid';
 const person={mode:'mail',account:{id:'user-a',home:'home-a',role:'editor'}};
 const key=mainTabScope(person,'child-a'),differentChild=mainTabScope(person,'child-b');
 const state=createMainTabResume();assert(state.use(key));
 const shelf=new URL('/bookshelf?q=animal&tag=read&page=2&token=discard&draftId=discard#private',root);
 state.remember(shelf,129.6);
 assert.deepEqual(state.recalled('/bookshelf'),{href:'/bookshelf?q=animal&tag=read&page=2',y:130});
 const cat=new URL('/wardrobe/items/child-garment?from=private',root);
 state.remember(cat,12345);assert.equal(state.recalled('/wardrobe'),undefined);
 assert.equal(mainTabURL(new URL('/invite/never-remembered',root)),null);
 state.use(differentChild);assert.equal(state.recalled('/bookshelf'),undefined);
 for(const account of [
  {...person.account,home:'home-b'},
  {...person.account,role:'viewer'},
  {...person.account,id:'different-user'}
 ]){
  state.use(key);state.remember(shelf,12);
  assert.notEqual(mainTabScope({mode:'mail',account},'child-a'),key);
  state.use(mainTabScope({mode:'mail',account},'child-a'));
  assert.equal(state.recalled('/bookshelf'),undefined);
 }

 state.use(key);state.remember(shelf,70);
 state.use(mainTabScope({mode:'mail',account:null}));state.use(key);
 assert.equal(state.recalled('/bookshelf'),undefined);
});

test('mobile fixed action dock follows visual occlusion without moving for zoom, toolbars or a resized layout',()=>{
 const rect={layout:720,visible:480,offset:37,scale:1,editing:true};
 assert.equal(keyboardDockGap(rect),203);
 assert.equal(keyboardDockGap({...rect,scale:1.4}),0);
 assert.equal(keyboardDockGap({...rect,editing:false}),0);
 assert.equal(keyboardDockGap({...rect,layout:480,offset:0}),0);
 assert.equal(keyboardDockGap({...rect,visible:674,offset:0}),0);
});

test('a reading asset return keeps the exact current photo and the visible photo list',()=>{
 const assets=new URL('https://synthetic.invalid/settings/assets?type=photo&ownerId=reading-id&ownerKind=reading&manage=1&fromPrivacy=1');
 const correct='/settings/assets?type=photo&ownerId=reading-id&ownerKind=reading&fromPrivacy=1#asset-photo-synthetic-photo';
 const record=new URL(assetRecordSource('/reading-logs/reading-id?mode=view',assets,'synthetic-photo'),'https://synthetic.invalid');
 assert.equal(record.searchParams.get('mode'),'view');
 assert.equal(recordPhotoAssetBack(record.searchParams,{photo:'/api/media/synthetic-photo/preview'}),correct);
 assert.equal(recordPhotoAssetBack(record.searchParams,{photo:'/api/media/different-photo/preview'}),'');
 assert.equal(recordPhotoAssetBack(record.searchParams,{photo:'/api/media/synthetic-photo/source'}),'');
 assert.equal(recordPhotoAssetBack(record.searchParams,null),'');
 const wrongTab=new URLSearchParams(record.searchParams);wrongTab.set('assetFrom',correct.replace('type=photo','type=avatar'));
 assert.equal(recordPhotoAssetBack(wrongTab,{photo:'/api/media/synthetic-photo/preview'}),'');
 const observed=assetRecordSource('/growth/observations/observation-id',assets,'synthetic-photo');
 assert.equal(recordPhotoAssetBack(new URL(observed,assets).searchParams,{photo:'/api/media/synthetic-photo/preview'}),correct);
});

test('explicit shelf return keeps allowed filters and uses no nested redirect or private action parameters',()=>{
 const p=new URLSearchParams('tag=认知&q=合成图书&page=2&batch=1&token=discard');
 const u=new URL(shelfLinks.booksURL('/books/book-id',p,{from:'shelf',batch:''}),'https://synthetic.invalid');
 assert.equal(u.searchParams.get('from'),'shelf');
 assert.equal(u.searchParams.get('page'),'2');
 assert.equal(u.searchParams.has('token'),false);
 const out=new URL(shelfLinks.bookShelfReturn(u.searchParams,'book-id'),'https://synthetic.invalid');
 assert.equal(out.pathname,'/bookshelf');assert.equal(out.searchParams.get('theme'),'认知');
 assert.equal(out.hash,'#shelf-book-book-id');assert.equal(out.searchParams.has('batch'),false);
 assert.equal(shelfLinks.bookShelfReturn(new URLSearchParams('from=https://evil.invalid/'),'safe'),'');
 assert.equal(new URL(shelfLinks.bookShelfReturn(u.searchParams,'book-id',{anchor:false}),'https://synthetic.invalid').hash,'');
 const scope=new URLSearchParams({q:'书'.repeat(100),theme:'认知',page:'2'});
 const recommend=new URLSearchParams({mode:'discover',shelf:scope,tag:'自然探索'});
 const normalized=shelfLinks.recommendationReturnParams([String(recommend)],'discover');
 assert.equal(shelfLinks.recommendationShelfBack(normalized),'/bookshelf?'+scope+'#shelf-next');
 const nested=shelfLinks.catalogEvidenceContext(new URLSearchParams({fromCatalogEvidence:'edition-id',catalogStep:'check',fromRecommendation:normalized}));
 assert.equal(nested.discovery,String(normalized));
 for(const bad of ['https://other.invalid/','q=one&q=two','q=book&from=https://other.invalid','inventoryStatus=曾经持有']){
  const args=new URLSearchParams({mode:'discover',shelf:bad});
  assert.equal(shelfLinks.recommendationShelfBack(args),'/bookshelf');
  assert.equal(shelfLinks.recommendationReturnParams([String(args)],'discover'),null);
 }
});

test('return from one garment restores only the original safe try-on set and does not silently use a default avatar',()=>{
 const detail=new URL(tryOnDetailLink('/wardrobe/items/a',[{id:'a'},{id:'b'}],'held-version',false,''),'https://synthetic.invalid');
 const back=new URL(tryOnDetailReturn(detail.searchParams,'a'),'https://synthetic.invalid');
 assert.equal(back.pathname,'/try-on');assert.equal(back.searchParams.get('ids'),'a,b');
 assert.equal(back.searchParams.get('avatarVersionId'),'held-version');assert(!back.searchParams.has('view'));
 assert.equal(tryOnDetailReturn(detail.searchParams,'not-in-set'),'');
 assert.equal(tryOnDetailReturn(new URLSearchParams('from=try-on&tryIds=a,a'),'a'),'');
 assert.equal(tryOnDetailReturn(new URLSearchParams('from=try-on&tryIds=a,https%3A%2F%2Fexample.invalid'),'a'),'');
 const invalid=new URL(tryOnDetailLink('/wardrobe/items/a',[{id:'a'}],'',false,''),'https://synthetic.invalid');
 assert.equal(new URL(tryOnDetailReturn(invalid.searchParams,'a'),'https://synthetic.invalid').searchParams.get('avatarVersionId'),'');
});

test('garment edit carries a canonical archive filter, never an external return URL',()=>{
 const q=new URLSearchParams({from:'archive',type:'garments',reason:'sold',q:'合成衣物',returnTo:'https://outside.invalid/'});
 const href=new URL(wardrobeOriginURL('/wardrobe/items/a/edit',q),'https://synthetic.invalid');
 assert.deepEqual(Object.fromEntries(href.searchParams),{q:'合成衣物',from:'archive',type:'garments',reason:'sold'});
 const malformed=new URLSearchParams('from=archive&type=books&reason=sold&reason=returned');
 assert.equal(wardrobeOriginURL('/wardrobe/items/a',malformed),'/wardrobe/items/a?from=archive');
});

test('historical reading returns only to the actual owning book or its verified set', async()=>{
 const {bookEditReadingReturn}=await import('../app/book-history.mjs');
 const rows=new Map([['set',{id:'set',format:'set',members:[{bookId:'copy'},{name:'no owned copy'}]}],['copy',{id:'copy'}],['other',{id:'other'}]]);
 const get=k=>rows.get(k),q=new URLSearchParams({from:'book-edit',editBookId:'set'});
 assert.equal(bookEditReadingReturn(q,'copy',get),'/books/set/edit');
 assert.equal(bookEditReadingReturn(q,'other',get),'');
 assert.equal(bookEditReadingReturn(new URLSearchParams({from:'book-edit',editBookId:'https://outside.invalid/'}),'copy',get),'');
 assert.equal(bookEditReadingReturn(new URLSearchParams({from:'book-edit',editBookId:'copy'}),'copy',get),'/books/copy/edit');
});

test('transaction drill-down preserves only canonical spending overview origin',async()=>{
 const {overviewTransactionsURL,overviewBackURL,transactionQuery,transactionPath,purchaseBookOrigin,purchaseGarmentOrigin,purchaseDetailURL}=await import('../app/ledger.mjs');
 const u=new URL(overviewTransactionsURL({period:'all',kind:'gift',category:'图书'},{period:'month',month:'2026-12',year:'2026',category:'图书'}),'https://fixture.invalid');
 const search=new URL(transactionPath({...transactionQuery(u.searchParams),type:'refund'}),u.origin);
 assert.equal(overviewBackURL(search.searchParams),'/spending?period=month&month=2026-12&year=2026&category=%E5%9B%BE%E4%B9%A6');
 assert.equal(overviewBackURL(new URLSearchParams({overviewPeriod:'month',overviewMonth:'https://outside.invalid/'})),'/spending');
 const item=new URLSearchParams({purchaseGarmentId:'striped',purchaseGarmentList:'from=list&size=90&size=110&side=back&next=https://outside.invalid/'});
 const exact=new URL(purchaseDetailURL('order',item),'https://fixture.invalid');
 assert.equal(purchaseGarmentOrigin(exact.searchParams)?.href,'/wardrobe/items/striped?from=list&side=back');
 item.append('purchaseGarmentId','different');
 assert.equal(purchaseGarmentOrigin(item),null);
 const book=new URLSearchParams({purchaseBookId:'copy',purchaseBookList:new URLSearchParams({readingCoverHistory:'https://outside.invalid/reading-logs',readingCoverRow:'row'})});
 assert.equal(purchaseBookOrigin(book)?.href,'/books/copy');
});

test('reminder inventory round trip retains only its actual local status/type filters',async()=>{
 const {reminderWardrobeLink,reminderWardrobeBack,wardrobeURL}=await import('../app/wardrobe.mjs');
 const url=new URL(reminderWardrobeLink('temporary-4','open','laundry'),'https://fixture.invalid');
 assert.equal(reminderWardrobeBack(url.searchParams),'/reminders?status=open&type=laundry');
 assert.equal(wardrobeURL('/wardrobe/items',url.searchParams,{batch:'1'}),'/wardrobe/items?alert=temporary-4&remindStatus=open&remindType=laundry&batch=1');
 assert.equal(reminderWardrobeBack(new URLSearchParams('alert=bogus&remindStatus=open&remindType=laundry&returnTo=https://outside.invalid')),'/reminders');
 assert.equal(reminderWardrobeBack(new URLSearchParams('alert=fit-0&remindType=size&remindType=laundry')),'/reminders');
});

test('static text and the public page manifest negotiate gzip without compressing private data',async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>app.close(resolve)));
 const origin='http://127.0.0.1:'+app.address().port;
 const get=(path,encoding)=>fetch(origin+path,{headers:{'accept-encoding':encoding}});
 const [zip,plain,records,pages,uncompressed]=await Promise.all([get('/app/style.css','gzip'),get('/app/style.css','gzip;q=0'),
  get('/api/records','gzip'),get('/api/pages','gzip'),get('/api/pages','gzip;q=0')]);
 for(const response of [zip,plain,records,pages,uncompressed])assert.equal(response.status,200);
 assert.equal(zip.headers.get('content-encoding'),'gzip');
 assert.equal(plain.headers.get('content-encoding'),null);
 assert.equal(plain.headers.get('vary'),'Accept-Encoding');
 assert.equal(records.headers.get('content-encoding'),null);
 assert.equal(records.headers.get('cache-control'),'no-store');
 const zippedTag=zip.headers.get('etag'),plainTag=plain.headers.get('etag');
 assert.match(zippedTag,/^W\/"[-a-zA-Z0-9_]+-gzip"$/);
 assert.match(plainTag,/^W\/"[-a-zA-Z0-9_]+-identity"$/);
 assert.notEqual(zippedTag,plainTag);
 const authorized=await fetch(origin+'/app/style.css',{headers:{'accept-encoding':'gzip','if-none-match':'"unrelated", '+zippedTag}});
 assert.equal(authorized.status,304);assert.equal(authorized.headers.get('etag'),zippedTag);
 assert.equal(authorized.headers.get('cache-control'),'no-cache');assert.equal(authorized.headers.get('vary'),'Accept-Encoding');
 assert.equal(await authorized.text(),'');
 const changed=await fetch(origin+'/app/style.css',{headers:{'accept-encoding':'gzip','if-none-match':'W/"synthetic-old-code-gzip"'}});
 assert.equal(changed.status,200);assert.equal(changed.headers.get('etag'),zippedTag);
 await changed.arrayBuffer();
 const cross=await fetch(origin+'/app/style.css',{headers:{'accept-encoding':'gzip;q=0','if-none-match':zippedTag}});
 assert.equal(cross.status,200);assert.equal(cross.headers.get('etag'),plainTag);
 const style=await plain.text();
 assert.equal(await cross.text(),style);assert.equal(await zip.text(),style);
 assert.equal(records.headers.get('etag'),null);assert.equal(pages.headers.get('etag'),null);
 assert.equal(pages.headers.get('content-encoding'),'gzip');
 assert.equal(uncompressed.headers.get('content-encoding'),null);
 assert.equal(pages.headers.get('cache-control'),'no-store');
 assert.equal(uncompressed.headers.get('vary'),'Accept-Encoding');
 assert(Number(pages.headers.get('content-length'))<Number(uncompressed.headers.get('content-length')));
 assert.deepEqual(await pages.json(),await uncompressed.json());
  await records.arrayBuffer();
 });

test('versioned 3D base keeps its digest and uses a compressed immutable cache',async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>app.close(resolve)));
 const base='http://127.0.0.1:'+app.address().port+assetDir+'base.glb';
 const url=base+'?v='+baseHash;
 const res=await fetch(url,{headers:{'accept-encoding':'gzip'}});
 assert.match(res.headers.get('cache-control'),/immutable/);
 assert.equal(res.headers.get('vary'),'Accept-Encoding');
 assert.equal(res.headers.get('content-encoding'),'gzip');
 const {createHash}=await import('node:crypto');
 const bytes=await res.arrayBuffer();
 assert.equal(bytes.byteLength,Number(res.headers.get('x-model-bytes')));
 assert(Number(res.headers.get('content-length'))<bytes.byteLength);
 assert.equal(createHash('sha256').update(new Uint8Array(bytes)).digest('hex'),baseHash);
 assert.equal((await fetch(url,{headers:{'accept-encoding':'gzip','if-none-match':res.headers.get('etag')}})).status,304);
 const plain=await fetch(base,{method:'HEAD',headers:{'accept-encoding':'identity'}});
 assert.doesNotMatch(plain.headers.get('cache-control'),/immutable/);
 assert.equal(plain.headers.get('content-encoding'),null);
 assert.equal(Number(plain.headers.get('content-length')),bytes.byteLength);
});

test('forecast is available by default and can be disabled without changing manual weather',async t=>{
 const previous=process.env.HE_DESK_WEATHER;
 t.after(()=>{if(previous===undefined)delete process.env.HE_DESK_WEATHER;else process.env.HE_DESK_WEATHER=previous;});
 for(const setting of [undefined,'off','openmeteo']){
  if(setting===undefined)delete process.env.HE_DESK_WEATHER;else process.env.HE_DESK_WEATHER=setting;
  const app=await createApp({file:':memory:'});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.address().port,enabled=setting!=='off';
  const pages=await fetch(base+'/api/pages').then(r=>r.json());
  assert.equal(pages.weatherForecast===true,enabled);
  assert.deepEqual(pages.forecastCities,enabled?forecastCities:undefined);
  // Reject an invalid date locally, without contacting a weather provider.
  assert.equal((await fetch(base+'/api/weather/hourly?city=北京&date=invalid')).status,enabled?400:404);
 }
});

test('forecast reuses fresh data and labels expired results on provider failure',async()=>{
 const day='2026-12-17';let now=Date.parse(day+'T00:00:00Z'),calls=0;
 const forecast=makeWeatherForecast({now:()=>now,request:async()=>{
  if(++calls>1)throw Error('offline');
  return Response.json({utc_offset_seconds:28800,hourly_units:{temperature_2m:'°C',precipitation_probability:'%'},
   hourly:{time:[day+'T10:00'],temperature_2m:[0],precipitation_probability:[0],weather_code:[0]}});
 }});
 const first=await forecast('北京',day);
 assert.equal(first.hours[0].temp,0);
 assert.deepEqual(await forecast('北京市',day),first);
 assert.equal(calls,1);
 now+=21*60000;
 assert.deepEqual(await forecast('北京',day),{...first,stale:true});
 await assert.rejects(forecast('天津',day),{status:503});
 now+=6*3600000;
 await assert.rejects(forecast('北京',day),{status:503});
});

test('optional weather requests use only rounded public centers for the preference cities',async()=>{
 const day='2026-12-17',sent=[];
 const forecast=makeWeatherForecast({now:()=>Date.parse(day+'T03:00:00Z'),request:async(url,options)=>{
  const uri=new URL(url);sent.push([...uri.searchParams]);
  assert.equal(uri.origin,'https://api.open-meteo.com');
  assert.equal(uri.pathname,'/v1/forecast');
  assert.equal(options.credentials,'omit');
  return Response.json({utc_offset_seconds:28800,hourly_units:{temperature_2m:'°C',precipitation_probability:'%'},
   hourly:{time:[day+'T10:00'],temperature_2m:[12],precipitation_probability:[30],weather_code:[2]}});
 }});
 for(const [input,name,latitude,longitude] of [['天津市','天津','39.1','117.2'],['苏州','苏州','31.3','120.6']]){
  assert(forecastCities.includes(name));
  const result=await forecast(input,day);
  assert.equal(result.city,name);
  assert.deepEqual(result.hours,[{time:'10:00',temp:12,rainChance:30,code:2}]);
  assert.deepEqual(Object.fromEntries(sent.at(-1)),{latitude,longitude,timezone:'Asia/Shanghai',
   start_date:day,end_date:day,hourly:'temperature_2m,precipitation_probability,weather_code'});
 }
 await assert.rejects(forecast('另一个城市',day),{status:400});
 assert.equal(sent.length,2);
});


test('avatar version preserves only its applicable assets origin',()=>{
 const path='/settings/assets?type=avatar&fromPrivacy=1';
 const origin=avatarAssetOrigin(new URL(path+'&manage=1#asset-photo-demo','https://fixture.test'));
 assert.equal(origin,path);
 const back=value=>avatarAssetBack(new URLSearchParams({assetFrom:value}));
 assert.equal(back(origin),path);
 assert.equal(back('/settings/assets?fromPrivacy=1'),'/settings/assets?fromPrivacy=1');
 for(const invalid of ['//fixture.test/settings/assets','/settings/assets?type=photo','/settings/assets?type=garment3d','/settings/assets?type=avatar&ownerId=other'])assert.equal(back(invalid),'');
});


test('the browser smoke command finds a conventional stable install or honors the explicit override',()=>{
 const root='C:/Program Files',edge=win32.join(root,'Microsoft','Edge','Application','msedge.exe');
 const windows={platform:'win32',env:{PROGRAMFILES:root},isFile:path=>path===edge};
 assert.equal(chromiumBin(windows),edge);
 assert.equal(chromiumBin({...windows,env:{...windows.env,CHROME_BIN:'C:/Test Chromium/browser.exe'}}),'C:/Test Chromium/browser.exe');
 assert.equal(chromiumBin({platform:'darwin',env:{},isFile:path=>path.includes('Chromium.app')}),'/Applications/Chromium.app/Contents/MacOS/Chromium');
 assert.equal(chromiumBin({platform:'linux',env:{},isFile:()=>false}),'chromium');
});
