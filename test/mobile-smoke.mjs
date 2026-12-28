import {injectCover} from './cover-image.mjs';
import {injectBarcode} from './isbn-image.mjs';
import {chromiumBin} from './chromium-bin.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {unzipSync} from 'fflate';
import {mkdtemp,readFile,readdir,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../app/server.mjs';
import {assetDir,baseRevision,baseHash} from '../app/model-spec.mjs';
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const root=await mkdtemp(join(tmpdir(),'he-desk-smoke-'));
// Freeze only immutable code files for this browser run; records and URLs stay live.
const fixtureForecast=async(city,date)=>({city,date,provider:'Open-Meteo',fetchedAt:new Date().toISOString(),stale:false,hours:Array.from({length:24},(_,i)=>({time:String(i).padStart(2,'0')+':00',temp:city==='上海'?25:0,code:city==='上海'?0:61,rainChance:city==='上海'?0:90}))});
const fixtureApp=options=>createApp({weatherForecast:fixtureForecast,...options,staticCacheSeconds:600});
let finishCancelledFixture;
const auxiliaryApps=[];
const app=await fixtureApp({file:':memory:',jobDelay:450,jobTimer:(run,delay,row)=>{
 if(row.target!=='m13-cancel-draft')return setTimeout(run,delay);
 const held=setTimeout(run,60000);
 finishCancelledFixture=()=>{clearTimeout(held);run();};
 return held;
}});
await new Promise(r=>app.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.address().port;
const shelfApp=await fixtureApp({file:':memory:'});
await new Promise(r=>shelfApp.listen(0,'127.0.0.1',r));
const shelfOrigin='http://127.0.0.1:'+shelfApp.address().port;
const readingApp=await fixtureApp({file:':memory:'});
await new Promise(r=>readingApp.listen(0,'127.0.0.1',r));
const readingOrigin='http://127.0.0.1:'+readingApp.address().port;
const growthApp=await fixtureApp({file:':memory:'});
await new Promise(r=>growthApp.listen(0,'127.0.0.1',r));
const growthOrigin='http://127.0.0.1:'+growthApp.address().port;
const reminderApp=await createApp({file:":memory:",weatherForecast:fixtureForecast});
await new Promise(r=>reminderApp.listen(0,"127.0.0.1",r));
const reminderOrigin="http://127.0.0.1:"+reminderApp.address().port;
const codes=new Map();let familyOffset=0,failDelivery=true;
const family=await fixtureApp({file:':memory:',mode:'mail',now:()=>Date.now()+familyOffset,deliver:(email,code)=>{if(email==='retry@example.test'&&failDelivery){failDelivery=false;throw Error('isolated mail fixture');}codes.set(email,code);}});
await new Promise(r=>family.listen(0,'127.0.0.1',r));
const familyOrigin='http://127.0.0.1:'+family.address().port;
const opt=['--headless=new','--disable-dev-shm-usage','--remote-debugging-port=0','--disable-background-networking','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--user-data-dir='+root];
if(process.platform==='linux'&&process.env.CHROME_SANDBOX!=='1')opt.push('--no-sandbox');
const executable=chromiumBin();
const browser=spawn(executable,[...opt,'about:blank'],{stdio:'ignore'});
let launchError,exited;browser.once('error',e=>{launchError=e;});
browser.once('exit',(code,signal)=>{exited={code,signal};});
let ws;const t0=Date.now();
const deadline=()=>Date.now()-t0>115000;
try{
 let endpoint;
 while(!endpoint&&!deadline()){
  if(launchError){
   if(launchError.code==='ENOENT')throw Error('未找到可运行的 Chromium；请把 CHROME_BIN 设为 Chrome、Edge 或 Chromium 可执行文件的完整路径。',{cause:launchError});
   throw launchError;
  }
  if(exited)throw Error('浏览器在启动验收前退出（'+(exited.signal??exited.code??'未知')+'）。请核对 CHROME_BIN 指向可用的 Chrome、Edge 或 Chromium。');
  try{const port=(await readFile(join(root,'DevToolsActivePort'),'utf8')).split('\n')[0];const list=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());endpoint=list.find(x=>x.type==='page')?.webSocketDebuggerUrl;}
  catch{await nap(160);}
 }
 assert(endpoint,'Chromium did not start');
 ws=new WebSocket(endpoint);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true});});
 let id=0;const pending=new Map(),errors=[],bad=[],requests=[];
 ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.id&&pending.has(x.id)){const [ok,no]=pending.get(x.id);pending.delete(x.id);x.error?no(new Error(x.error.message)):ok(x.result);}else if(x.method==='Network.requestWillBeSent')requests.push(x.params.request.url);else if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.exception?.description||x.params.exceptionDetails.text);else if(x.method==='Network.responseReceived'&&x.params.response.status>=400)bad.push(x.params.response.url);});
 const c=(method,params={})=>new Promise((ok,no)=>{const i=++id;pending.set(i,[ok,no]);ws.send(JSON.stringify({id:i,method,params}));setTimeout(()=>{if(pending.delete(i))no(Error('CDP timeout: '+method));},12000).unref();});
 const js=async e=>{const x=await c('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(x.exceptionDetails)throw Error(x.exceptionDetails.exception?.description||x.exceptionDetails.text);return x.result.value;};
 const wait=async(expr,n=6000)=>{const end=Date.now()+n;while(Date.now()<end){try{if(await js(expr))return;}catch{}await nap(80);}throw Error('Missing expected state: '+expr+' @ '+(await js('location.pathname+location.search').catch(()=>''))+'\n'+(await js('document.body?.innerText?.slice(0,360)').catch(()=>'')));};
 const layoutAudit=process.env.HE_LAYOUT_AUDIT==='1'?await (await import('./layout-audit.mjs')).createLayoutAudit({command:c,evaluate:js}):null;
 const open=async(p,expected,host=origin)=>{await c('Page.navigate',{url:host+p});await wait(`location.pathname===${JSON.stringify(p.split('?')[0])}&&!!document.querySelector('main')&&document.querySelector('main').textContent.includes(${JSON.stringify(expected)})`,12000);
  assert(await js(`document.querySelectorAll('.page-bar').length===1&&!!document.querySelector('.page-bar .page-account[href="/settings"] img')&&document.querySelectorAll('#app>nav [data-main-tab]').length===5&&!!document.querySelector(document.querySelector('main.today-main')?'.page-bar .brand':'.page-bar .page-back + h1')`),'Shared navigation missing at '+p);
  if(layoutAudit)await layoutAudit.sample(p);
 };
 const garmentDraftPhotoLink=(id,slot)=>js(`(()=>{
  const row=document.getElementById(${JSON.stringify('draft-row-'+id)});
  const u=[...(row?.querySelectorAll('a[href]')||[])].map(a=>new URL(a.href)).find(a=>a.pathname==='/wardrobe/items/new'&&a.searchParams.get('draftId')===${JSON.stringify(id)});
  if(!u)throw Error('No retake link for the just-saved garment draft');
  u.searchParams.set('slot',${JSON.stringify(slot)});return u.pathname+u.search;
 })()`);
 const click=sel=>js(`document.querySelector(${JSON.stringify(sel)}).click()`);
 const fill=(sel,v)=>js(`document.querySelector(${JSON.stringify(sel)}).value=${JSON.stringify(v)}`);
 const submit=()=>js("document.querySelector('main form').requestSubmit()");
 await c('Page.enable');await c('Runtime.enable');await c('Network.enable');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const beijingDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
 const putHome=async(kind,id,value)=>{
  const r=await fetch(origin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(value)});
  assert.equal(r.status,200,await r.text());
 };
 await putHome('weather','home',{date:beijingDay,city:'杭州',temp:18,space:'室外',rain:'no',activity:'日常',minutes:60});
 const pages=[['/today','今日穿搭','today'],['/bookshelf','宝贝书架','bookshelf'],['/growth','成长树','growth'],['/spending','花费账本','spending'],['/wardrobe','合身可穿','wardrobe'],['/try-on','我的衣柜','try-on']];
 const shouldSnap=name=>process.env.SCREENSHOTS&&(!process.env.SCREENSHOT_PREFIX||name.startsWith(process.env.SCREENSHOT_PREFIX));
 const snap=async name=>{if(!shouldSnap(name))return;await mkdir(process.env.SCREENSHOTS,{recursive:true});const s=await c('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.SCREENSHOTS,name+'.png'),Buffer.from(s.data,'base64'));};
 for(const width of [390,320])if(shouldSnap('m01b-home-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await open('/today','今日穿搭');
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m01b-home-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 if(shouldSnap('m05b-ledger-390')||shouldSnap('m05b-ledger-320')){
  for(const width of [390,320])if(shouldSnap('m05b-ledger-'+width)){
   const height=width===390?844:720;
   await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
   await open('/spending','花费账本');
   await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
   assert(await js('document.documentElement.scrollWidth===innerWidth'));
   await nap(85);await snap('m05b-ledger-'+width);
  }
  await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 }
 if(shouldSnap('m01c-home-390')||shouldSnap('m01c-home-320'))for(const width of [390,320]){
 const height=width===390?844:720;await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await open('/today','今日穿搭');
 await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
 assert(await js('document.documentElement.scrollWidth===innerWidth&&!!document.querySelector(".today-icon-shirt")&&!!document.querySelector(".today-icon-bell")'));await nap(85);await snap('m01c-home-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 for(const [p,x,n] of pages){await open(p,x);await wait('document.images.length>1');await nap(120);assert(await js('document.documentElement.scrollWidth<=innerWidth'),'horizontal overflow: '+p);if(n==='spending')assert.equal(await js('[...document.querySelectorAll("[data-m05-share]")].reduce((s,e)=>s+Number(e.dataset.m05Share),0)'),100);await snap(n);}
 const installMeta=await c('Page.getAppManifest');
 assert.equal(installMeta.url,origin+'/app/mobile.webmanifest');assert.deepEqual(installMeta.errors,[]);
 const homeManifest=JSON.parse(installMeta.data);
 assert.deepEqual([homeManifest.id,homeManifest.name,homeManifest.lang,homeManifest.start_url,homeManifest.scope,homeManifest.display],['/','小鲸成长屋','zh-CN','/today','/','standalone']);
 assert.equal((await fetch(installMeta.url)).headers.get('content-type'),'application/manifest+json; charset=utf-8');
 const installSizes=await js(`Promise.all(${JSON.stringify(homeManifest.icons.map(i=>i.src))}.map(async url=>{
  const r=await fetch(url),bmp=await createImageBitmap(await r.blob());
  const size=[bmp.width,bmp.height,r.headers.get('content-type')];bmp.close();return size;
 }))`);
 assert.deepEqual(installSizes,[[192,192,'image/png'],[512,512,'image/png']]);
 assert(await js('document.querySelector("link[rel=apple-touch-icon]").href.endsWith("/assets/brand/mobile-install-192.png")&&navigator.serviceWorker.controller===null'));
 await wait('!!document.querySelector(".room-stage today-avatar.live canvas")',22000);
 const pickHair=id=>js(`(()=>{const s=document.querySelector('.avatar-hair select');s.value=${JSON.stringify(id)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 const pickHat=id=>js(`(()=>{const s=document.querySelector('.today-replace option[value="帽子:"]').parentElement;s.value=${JSON.stringify('帽子:'+id)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 assert.deepEqual(await js('[...document.querySelector(".avatar-hair select").options].map(o=>[o.value,o.text])'),[['short','原生短发'],['bob','齐刘海'],['twins','双马尾'],['buns','双丸子']]);
 assert.equal(await js('document.querySelector("today-avatar").dataset.hair'),'short');
 assert(!requests.some(url=>url.includes(assetDir+'hair-')));
 await js(`window.hairRoom=document.querySelector('today-avatar');window.hairLook=hairRoom.dataset.mounted;window.hairCanvas=hairRoom.querySelector('canvas');true`);
 await pickHair('twins');await wait('hairRoom.dataset.hair==="twins"',12000);
 await pickHat('demo-hat-blue');await wait(`hairRoom.dataset.hair==='short'&&hairRoom.querySelector('.avatar-hair [role=status]').textContent.includes('摘帽恢复')`,12000);
 await pickHair('buns');assert.equal(await js('hairRoom.dataset.hair'),'short');
 assert(!requests.some(url=>url.includes(assetDir+'hair-buns.glb')));
 await pickHat('');await wait('hairRoom.dataset.hair==="buns"',12000);
 assert(await js('hairRoom.querySelector("canvas")===hairCanvas&&hairRoom.dataset.mounted===hairLook'));
 // Stall a garment during a cold load. Keep the selected pieces visible,
 // cancel the old request on retry and never mount two renderers.
 const injection=await c('Page.addScriptToEvaluateOnNewDocument',{source:`{
  const original=window.fetch;
  window.fetch=(url,init)=>{
   if(!window.stalled&&String(url).endsWith('.glb')){
    window.stalled=true;
    return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>{window.wasAborted=true;reject(init.signal.reason);},{once:true}));
   }
   return original(url,init);
  };
 }`});
 await c('Page.reload');
 await wait('window.stalled&&!!document.querySelector(".room-preview>*")&&!!document.querySelector("today-avatar button:not([hidden])")',18000);
 await c('Page.removeScriptToEvaluateOnNewDocument',injection);
 await click('today-avatar button');
 await wait('window.wasAborted&&document.querySelectorAll("today-avatar.live canvas").length===1&&!document.querySelector(".room-preview")',22000);
 await wait('document.querySelector("today-avatar").dataset.hair==="buns"',12000);
 await pickHair('short');
 // Serve the actual export on another origin, then deliberately corrupt it.
 // The fixture never contacts a third party or a real household.
 {
  const settings=origin+'/api/cdn/settings',defaults=await fetch(settings).then(r=>r.json());
  const save=async config=>assert.equal((await fetch(settings,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(config)})).status,200);
  const assets=unzipSync(new Uint8Array(await (await fetch(origin+'/api/cdn/package')).arrayBuffer()));
  const seen=[];let corrupt=false;
  const edge=createServer((req,res)=>{
   const path=req.url.slice('/edge/'.length);
   seen.push({path,cookie:req.headers.cookie,ref:req.headers.referer});
   res.writeHead(200,{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
   res.end(corrupt?'wrong version':assets[path]);
  });
  await new Promise(ok=>edge.listen(0,'127.0.0.1',ok));
  try{
   await save({...defaults,enabled:true,strategy:'cdn',lanFirst:false,baseURL:'http://127.0.0.1:'+edge.address().port+'/edge'});
   for(const badContent of [false,true]){
    corrupt=badContent;seen.length=0;
    const before=requests.length;
    await open('/try-on?cdnTest='+Number(corrupt),'我的衣柜');
    await wait('location.search==="?cdnTest='+Number(corrupt)+'"&&!!document.querySelector("today-avatar.live canvas")',22000);
    assert(seen.some(x=>x.path.includes('base.'+baseHash)));
    assert(seen.some(x=>x.path.startsWith('app/stage.')));
    assert(seen.every(x=>assets[x.path]&&!x.cookie&&!x.ref));
    assert.equal(requests.slice(before).includes(origin+assetDir+'base.glb?v='+baseHash),corrupt);
    assert.equal(requests.slice(before).includes(origin+'/app/stage.mjs'),corrupt);
   }
  }finally{edge.close();await save(defaults);}
 }
 await open('/try-on?view=flat','我的衣柜');
 await click('[data-action=open-stage]');await wait('document.querySelector("#stage-label").textContent.includes("可旋转")',22000);
 assert(await js('!!document.querySelector("#tryon-stage canvas")&&getComputedStyle(document.querySelector(".fallback-stage")).display==="none"&&getComputedStyle(document.querySelector(".try-flat")).display==="none"'));
 await c('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 assert(await js('document.querySelector(".try-set[aria-current=true] .try-current-check")&&document.querySelector(".try-actions svg")'));
 const azimuth=()=>js('Number(document.querySelector("#tryon-stage").dataset.azimuth)');
 const initialAngle=await azimuth();
 assert.equal(await js('document.querySelector("#tryon-stage").dataset.faceSource'),'embedded');
 assert(requests.includes(origin+assetDir+'base.glb?v='+baseHash));
 assert(!requests.some(url=>url.includes('face-concept-m02.jpg')));
 assert.deepEqual(await js('JSON.parse(document.querySelector("#tryon-stage").dataset.mounted).map(x=>x.template)'),['cardigan','floral-skirt','mary-jane']);
 const canvas=await js('(()=>{const r=document.querySelector("#tryon-stage canvas").getBoundingClientRect();return {x:Math.round(r.left+r.width*.44),y:Math.round(r.top+r.height*.42)}})()');
 await c('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[canvas]});
 await c('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:canvas.x+42,y:canvas.y}]});
 await c('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:canvas.x+105,y:canvas.y}]});
 await c('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert(Math.abs(await azimuth()-initialAngle)>8,'horizontal touch drag must change actual azimuth');
 await click('[data-action=stage-angle][data-value="0"]');await nap(120);
 assert(Math.abs(await azimuth())<=2,'front preset must settle without residual drift');
 await snap('try-on-front');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await wait('innerWidth===320&&document.querySelector("#tryon-stage canvas").clientWidth===320');
 const [stageBox,canvasBox,dockBox,labelBox]=await js('[...["#tryon-stage","#tryon-stage canvas",".try-angle-dock","#stage-label"]].map(s=>document.querySelector(s).getBoundingClientRect().toJSON())');
 assert(canvasBox.height<stageBox.height&&labelBox.right<=stageBox.right&&labelBox.bottom<dockBox.top);
 await snap('try-on-front-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await wait('innerWidth===390&&document.querySelector("#tryon-stage canvas").clientWidth===390');
 await click('[data-action=stage-angle][data-value="180"]');await nap(100);
 assert(Math.abs(Math.abs(await azimuth())-180)<=2);
 await snap('try-on-3d');

 // A verified base can be reused regardless of isSecureContext.
 await js(`history.pushState({internal:true},"","/try-on?avatarVersionId=${encodeURIComponent(baseRevision)}");window.dispatchEvent(new PopStateEvent("popstate"))`);
 const baseRequests=()=>js('performance.getEntriesByType("resource").filter(x=>x.name.includes("base.glb")).length');
 const baseBefore=await baseRequests();
 await js('void Object.defineProperty(window,"isSecureContext",{configurable:true,value:false})');
 await click('[data-action=open-stage]');
 await wait('!!document.querySelector("#tryon-stage.live canvas")');
 assert.equal(await baseRequests(),baseBefore);
 await open('/wardrobe/items/new','录入一件衣服');await click('[data-action=capture-manual]');
 await wait('!!document.querySelector("form[data-form=garment]")');
 await fill('[name=name]','测试小外套');await fill('[name=size]','90');await submit();
 await wait('document.querySelector("main").textContent.includes("测试小外套")');
 const unknownId=await js('location.pathname.split("/").pop()'),unknown=(await (await fetch(origin+'/api/records')).json()).garments.find(g=>g.id===unknownId);
 assert.deepEqual([unknown.category,unknown.season,unknown.fit,unknown.care],['','','','']);
 await open('/try-on?garmentId='+unknownId,'只保留当前可穿的单品');
 await open('/wardrobe/items','衣物管理');await wait('document.querySelector("main").textContent.includes("测试小外套")');
 // M21: sample art is not data, photo slots survive resume, scan-only images never upload.
 await open('/books/new','录入一本书');
 await wait('document.querySelector(".m21-frame img")?.naturalWidth>0');await snap('m21-capture-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m21-capture-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await putHome('drafts','m21-resume',{kind:'books',name:'继承的旧书名',isbn:'9787302164340',chosenFrom:'old-local-id',
  author:'我手填的作者',publisher:'继承的出版社',notes:'我的备注',photo:'/assets/samples/books/sample-book-moon-boat-thumb.webp',
  editionSelection:{id:'old-local-id',isbn:'9787302164340',fields:{name:'继承的旧书名',author:'旧作者',publisher:'继承的出版社'},cover:'/assets/samples/books/sample-book-moon-boat-thumb.webp'}});
 await open('/books/new?draftId=m21-resume','录入一本书');
 await js(`window.BarcodeDetector=class {static async getSupportedFormats(){return ['ean_13']}async detect(){return [
  {format:'ean_13',rawValue:'9787533256739'},{format:'ean_13',rawValue:'9787533256739'},
  {format:'ean_13',rawValue:'9787302164340'},{format:'ean_13',rawValue:'9790000000001'},
  {format:'ean_13',rawValue:'12345'},{format:'qr_code',rawValue:'9787533276812'}]}}; 0`);
 const pickM21=(sel,tone)=>js(`(async()=>{const cv=document.createElement('canvas');cv.width=380;cv.height=222;const ctx=cv.getContext('2d');
 ctx.fillStyle='${tone}';ctx.fillRect(0,0,380,222);const blob=await new Promise(r=>cv.toBlob(r,'image/png'));
 const d=new DataTransfer();d.items.add(new File([blob],'synthetic.png',{type:'image/png'}));const el=document.querySelector('${sel}');
 el.files=d.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 const scanOnly=requests.filter(x=>x.endsWith('/api/media')).length;
 await click('[data-value=isbn]');await wait('!document.querySelector("[data-isbn-sources]").hidden');
 await pickM21('[data-isbn-photo]','#ffdba0');await wait('document.querySelectorAll("[data-isbn-results] button").length===2');await snap('m21-scan-390');
 assert.equal(await js('document.querySelector(".m21-isbn [name=isbn]").value'),'9787302164340');
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,scanOnly);
 await click('[data-isbn-results] button');await click('.m21-isbn button[type=submit]');await wait('location.pathname==="/books/drafts/m21-resume/matches"');
 const readM21=async()=> (await (await fetch(origin+'/api/records')).json()).drafts.find(x=>x.id==='m21-resume');
 let m21=await readM21();assert.equal(m21.isbn,'9787533256739');assert.equal(m21.author,'我手填的作者');assert.equal(m21.notes,'我的备注');
 assert(!m21.chosenFrom&&!m21.photo&&!m21.publisher&&m21.name!=='继承的旧书名');
 await open('/books/new?draftId=m21-resume&slot=copyrightPhoto','补充资料');await pickM21('[data-photo]','#dcc4ff');
 await wait('document.querySelector(".m21-photo-status").textContent.includes("待保存")');
 await click('[data-value=tocPhoto]');await pickM21('[data-photo]','#d8ffbc');
 await wait('document.querySelector(".m21-photo-status").textContent.includes("待保存")');
 const m21PendingSrc=await js('document.querySelector(".m21-frame img").src');
 const m21BeforePreview=await readM21();
 const m21BeforeInvalid=requests.filter(x=>x.endsWith('/api/media')).length;
 await js(`(()=>{const el=document.querySelector('[data-photo]:not([capture])'),f=new DataTransfer();
  el.files=f.files;el.dispatchEvent(new Event('change',{bubbles:true}));
  f.items.add(new File(['synthetic unsupported format'],'misleading.jpg',{type:'image/heif'}));
  el.files=f.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('document.querySelector(".m21-photo-status.is-error")?.textContent.includes("暂不支持 HEIC / HEIF")');
 assert(await js('document.querySelector(".m21-photo-status").textContent.includes("手动输入")'));
 assert.equal(await js('document.querySelector(".m21-frame img").src'),m21PendingSrc);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,m21BeforeInvalid);
 await click('[data-action=m21-zoom]');await wait('!!document.querySelector("dialog[open] figure img")');
 assert.equal(await js('document.querySelector("dialog figure img").src'),m21PendingSrc);
 assert.match(m21PendingSrc,/^blob:/);assert.deepEqual(await readM21(),m21BeforePreview);
 await js('document.querySelector("dialog").close()');
 const lostCaptureReceipt=(id='')=>js(`(()=>{const real=window.fetch;window.fetch=async (url,options={})=>{
  if(options.method==='PUT'&&String(url).startsWith('/api/records/drafts/'+${JSON.stringify(id)})){
   window.fetch=real;const res=await real(url,options);if(res.ok){window.lostCaptureDraft=await res.json();throw new TypeError('synthetic lost capture receipt');}return res;
  }return real(url,options);
 };})()`);
 const mediaBeforeAck21=requests.filter(x=>x.endsWith('/api/media')).length;
 await lostCaptureReceipt('m21-resume');await click('[data-action=capture-save]');
 await wait('location.pathname==="/drafts"');m21=await readM21();
 assert.deepEqual(m21,await js('window.lostCaptureDraft'));
 assert.equal(m21._rev,m21BeforePreview._rev+1);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,mediaBeforeAck21+2);
 assert.deepEqual([m21.isbn,m21.author,m21.notes],['9787533256739','我手填的作者','我的备注']);
 assert(m21.copyrightPhoto?.startsWith('/api/media/')&&m21.tocPhoto?.startsWith('/api/media/'));assert.notEqual(m21.copyrightPhoto,m21.tocPhoto);assert(!m21.photo);
 await open('/books/new?draftId=m21-resume&slot=tocPhoto','补充资料');
 await wait('document.querySelector(".m21-frame img")?.naturalWidth>0');
 await click('[data-action=m21-zoom]');await wait('!!document.querySelector("dialog[open] figure img")');
 assert.equal(await js('new URL(document.querySelector("dialog figure img").src).pathname'),m21.tocPhoto);
 await js('document.querySelector("dialog").close()');
 await js('window.savedISBNWorker=window.Worker;window.Worker=undefined;window.BarcodeDetector=undefined');await click('[data-value=isbn]');
 await wait('document.querySelector("[data-isbn-status]").textContent.includes("不支持扫码")');
 await js('window.Worker=window.savedISBNWorker');
 await fill('.m21-isbn [name=isbn]','123');await click('.m21-isbn button[type=submit]');
 await wait('document.querySelector("[data-isbn-status]").textContent.includes("校验不通过")');
 assert.equal((await readM21()).isbn,'9787533256739');
 await open('/books/new','录入一本书');await click('[data-action=capture-manual]');await wait('document.querySelector("form[data-form=book]")');
 const placeholderDraft=await js('document.querySelector("form[data-form=book]").dataset.id');
 assert(await js('document.querySelector("form[data-form=book] [name=name]").validity.valueMissing'));
 await submit();
 assert((await js('location.pathname')).includes('/drafts/'+placeholderDraft+'/review'));
 assert(!((await (await fetch(origin+'/api/records')).json()).books||[]).some(x=>x.id===placeholderDraft));
 await fill('[name=name]','新图书');await click('.m23-draft');
 await wait('document.querySelector(".m23-status").textContent.includes("草稿已保存")');
 assert.equal(await js('document.querySelector("form[data-form=book] [name=name]").value'),'新图书');
 await fill('[name=name]','测试绘本');await submit();await wait('location.pathname.startsWith("/books/")&&!!document.querySelector("a[href*=reading-logs]")');
 const bookId=await js('location.pathname.split("/").pop()');await open('/reading-logs/new?bookId='+bookId,'记录这次共读');await submit();
 await wait('location.pathname==="/reading-logs"&&document.querySelector("main").textContent.includes("测试绘本")');
 await open('/spending/purchases/new','记录一笔购买');await fill('[name=name]','测试账单');await fill('[name=amount]','36.50');await submit();
 await wait('document.querySelector("main").textContent.includes("测试账单")');
 // M23: matched-state previews and cross-tab revision recovery without losing edited fields.
 const m23='m23-editor-proof',m23Cover='/assets/samples/books/sample-book-ocean-whale-thumb.webp';
 // Keep admitted artwork local to the bundle for the later network-isolated cover search.
 await putHome('drafts','m23-compare',{kind:'books',name:'月亮小船',photo:m23Cover,bookOriginal:m21.copyrightPhoto});
 await open('/books/drafts/m23-compare/review','上架使用重绘封面');
 await wait('document.querySelectorAll(".m23-compare img").length===2');
 assert.equal(await js('new URL(document.querySelector("img.m23-cover").src).pathname'),m23Cover);
 await click('[data-action=m23-zoom][data-value=bookOriginal]');
 await wait('!!document.querySelector("dialog[open] figure img")');
 assert.equal(await js('new URL(document.querySelector("dialog figure img").src).pathname'),m21.copyrightPhoto);
 await js('document.querySelector("dialog").close()');
 await click('[name=useOriginal]');
 assert.equal(await js('new URL(document.querySelector("img.m23-cover").src).pathname'),m21.copyrightPhoto);
 await click('[name=useOriginal]');await submit();await wait('location.pathname==="/books/m23-compare"');
 assert.equal((await (await fetch(origin+'/api/records')).json()).books.find(x=>x.id==='m23-compare').photo,m23Cover);
 await putHome('drafts',m23,{kind:'books',name:'小鲸去散步',author:'示例作者',language:'中文',medium:'精装绘本',photo:m23Cover});
 const m23URL='/books/drafts/'+m23+'/review';
 await open(m23URL,'确认图书信息');
 await wait('document.querySelector(".m23-cover")?.naturalWidth>0');
 await snap('book-editor-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await snap('book-editor-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.equal(await js('document.querySelectorAll(".m23-group[open]").length'),0);
 await fill('#m23-editor [name=name]','试穿小鲸测试书');
 await putHome('drafts',m23,{kind:'books',name:'小鲸去散步',author:'另一页的新作者',language:'中文',medium:'精装绘本',tocPhoto:m23Cover,photo:m23Cover});
 await submit();await wait('!document.querySelector("[data-m23-refresh]")?.hidden');
 await click('[data-m23-refresh]');
 await wait('document.querySelector(".m23-status")?.textContent.includes("已读回最新版本")');
 assert.equal(await js('document.querySelector("[name=name]").value'),'试穿小鲸测试书');
 assert.equal(await js('document.querySelector("[name=author]").value'),'另一页的新作者');
 await click('.m23-draft');
 await wait('document.querySelector(".m23-status")?.textContent.includes("草稿已保存")');
 assert.equal((await fetch(origin+'/api/records').then(r=>r.json())).drafts.find(x=>x.id===m23).tocPhoto,m23Cover);
 await submit();await wait('location.pathname==="/books/"+'+JSON.stringify(m23));
 // M24: physical location/price stay specific, while dated reading history follows the exact edition.
 const a24='m24-at-home',b24='m24-lent',c24='m24-other-edition',v24='9780140328721',name24='小鲸去散步';
 const m24Context='?from=books&theme=认知&sort=name&page=2';
 const m24Entry=(k,day,mood,extra={})=>({name:name24,bookId:k,date:'2026-12-'+day,mood,source:'自有',...extra});
 await putHome('books',a24,{name:name24,isbn:v24,author:'示例作者',edition:'简体精装',tag:'认知',photo:m23Cover,position:'书架第一层',provenance:'演示资料',toc:'出发\n海边故事'});
 await putHome('books',b24,{name:name24,isbn:'0-14-032872-6',inventoryStatus:'借出',position:'第二册'});
 await putHome('books',c24,{name:name24,isbn:'9787533204709',editionId:'edition-'+v24,sourceLabel:'原馆藏登记'});
 await putHome('purchases','m24-receipt',{bookId:a24,name:name24,category:'图书',amount:3600,date:'2026-12-03'});
 await putHome('editions','edition-'+v24,{isbn:v24,name:name24});
 for(const [id,k,day,mood,extra] of [
  ['m24-1',a24,'03','喜欢',{}],['m24-2',b24,'05','喜欢',{}],['m24-3',b24,'06','很喜欢',{parentReview:'喜欢指着海浪讲故事',tag:'情绪'}],
  ['m24-4',a24,'04','喜欢',{}],['m24-5',null,'02','喜欢',{editionId:'edition-'+v24,source:'图书馆'}],['m24-6',a24,'01','不喜欢',{}],
  ['m24-other',c24,'07','不喜欢',{}]
 ]){
  await putHome('reading',id,m24Entry(k,day,mood,extra));
 }
 await open('/books/'+a24+m24Context,'已经一起读了');
 await wait('document.querySelector(".m24-cover")?.naturalWidth>0');
 const summary24=()=>js('document.querySelector(".m24-reading").textContent.replace(/\\s+/g," ")');
 assert.match(await summary24(),/6 次.*很喜欢.*喜欢指着海浪讲故事/);
 assert.match(await js('document.querySelector(".m24-stock").textContent'),/在家.*书架第一层[\s\S]*36\.00/);
 await snap('book-detail-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('book-detail-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m24-quick a[href^="/reading-logs"]');
 await wait('location.pathname==="/reading-logs"&&document.querySelectorAll("main .item").length===6');
 assert.match(await js('document.querySelector("main .m29-day time").dateTime'),/12-06/);
 assert(await js('[...document.querySelectorAll("main .item")].some(a=>a.innerText.includes("图书馆"))'));
 await click('.m29-head a');await wait('location.pathname==="/books/m24-at-home"&&location.search.includes("page=2")');
 await open('/books/'+b24,'借出');
 assert.match(await summary24(),/6 次.*很喜欢/);
 assert.doesNotMatch(await js('document.querySelector(".m24-stock").textContent'),/36\.00/);
 await open('/books/'+c24,'已经一起读了');
 assert.match(await summary24(),/1 次.*不喜欢/);
 assert(await js('document.querySelector(".m24-fold summary").textContent.includes("待核实")'));
 await click('.m24-fold summary');
 assert(await js('document.querySelector(".m24-fold").textContent.includes("关联目录与这册 ISBN 无法核对")&&document.querySelector(".m24-fold").textContent.includes("原来源备注：原馆藏登记")&&!document.querySelector(".m24-fold a[target=_blank]")'));

 const archived24={name:name24,isbn:v24,archived:true,photo:m23Cover,position:'归档记录'};
 await putHome('books',a24,archived24);
 await open('/books/'+a24,'已归档');assert.match(await summary24(),/6 次/);
 assert.equal(await js('!!document.querySelector("form[data-form=book-custody],.m24-bottom .primary")'),false);
 await js(`document.querySelector('[data-action=delete][data-value="books:m24-at-home"]').closest('details').open=true;window.confirm=()=>true`);
 await click('[data-action=delete][data-value="books:m24-at-home"]');await wait('location.pathname==="/bookshelf"');
 await open('/books/'+b24,'借出');assert.match(await summary24(),/6 次/);
 const stored24=await fetch(origin+'/api/records').then(r=>r.json());assert(stored24.purchases.some(x=>x.id==='m24-receipt')&&stored24.reading.some(x=>x.id==='m24-1'));
 // M29: copy identity, mutually independent filters, and a matched three-day design sample.
 const putM29=async(kind,id,value)=>{
  const r=await fetch(readingOrigin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(value)});
  assert.equal(r.status,200,await r.text());
 };
 await putM29('settings','home',{demo:false});
 const y29=new Date(beijingDay+'T00:00:00Z'),old29=new Date(y29);y29.setUTCDate(y29.getUTCDate()-1);old29.setUTCDate(old29.getUTCDate()-4);
 const day29=x=>x.toISOString().slice(0,10);
 const cover29='/assets/samples/books/sample-book-four-seasons-thumb.webp',plant29='/assets/samples/books/sample-book-flower-garden-thumb.webp';
 await putM29('books','m29-bear',{name:'小熊的四季',photo:cover29,tag:'自然观察'});
 await putM29('books','m29-seed',{name:'小种子',photo:plant29,tag:'自然观察'});
 for(const [key,book,d,progress,mood,minutes] of [
  ['today','bear',beijingDay,'读了一会儿','喜欢',null],['yesterday','bear',day29(y29),'读完了','很喜欢',12],['earlier','seed',day29(old29),'读了一会儿','暂不确定',null]
 ])await putM29('reading','m29-'+key,{bookId:'m29-'+book,date:d,progress,mood,minutes,caregiver:'妈妈陪读'});
 const m29='/reading-logs';
 const m29Back='/books/m29-bear?from=shelf&theme='+encodeURIComponent('认知');
 await open(m29+'?'+new URLSearchParams({bookId:'m29-bear',returnTo:m29Back}),'只看这册',readingOrigin);
 await click('.m29-picker:nth-child(2) summary');await click('.m29-picker:nth-child(2) button');
 assert.equal(await js('document.querySelector(".m29-head a").getAttribute("href")'),m29Back);
 await open(m29,'我们的共读时光',readingOrigin);await wait('[...document.querySelectorAll(".m29-cover")].slice(0,3).every(x=>x.naturalWidth>0)&&document.querySelectorAll(".m29-item").length===3');
 await snap('reading-history-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('reading-history-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m29-picker:nth-child(2) summary');await fill('[name=readingScope]','bookId~m29-bear');await click('.m29-picker:nth-child(2) button');
 assert.equal(await js('document.querySelectorAll(".m29-item").length'),2);
 assert.doesNotMatch(await js('document.querySelector(".m29-timeline").textContent'),/0分钟/);
 await click('.m29-picker:nth-child(3) summary');await fill('[name=caregiver]','妈妈陪读');await click('.m29-picker:nth-child(3) button');
 await click('.m29-picker:first-child summary');await fill('[name=reaction]','很喜欢');await click('.m29-picker:first-child button');
 assert.equal(await js('document.querySelectorAll(".m29-item").length'),1);assert.match(await js('document.querySelector(".m29-item").textContent'),/12分钟/);
 await click('.m29-entry');await wait('location.pathname==="/reading-logs/m29-yesterday"&&!!document.querySelector(".m30-readout")');
 await click('a[href*="mode=edit"]');await wait('!!document.querySelector("form[data-form=reading]")');
 await fill('[name=notes]','保留筛选');await submit();await wait('location.pathname==="/reading-logs"&&location.search.includes("m29-bear")&&new URLSearchParams(location.search).get("reaction")==="很喜欢"&&location.hash==="#m29-reading-m29-yesterday"');
 await open(m29+'?'+new URLSearchParams({bookId:'m29-bear',returnTo:m29Back,from:'2026-02-31'}),'筛选条件无法匹配',readingOrigin);
 await click('.m29-main .empty a');
 await wait('document.querySelectorAll(".m29-item").length===2');
 assert.equal(await js('document.querySelector(".m29-head a").getAttribute("href")'),m29Back);
 await putM29('editions','edition-'+v24,{isbn:v24,name:'其他版本'});
 await open('/reading-logs?bookId=m29-bear&editionId=edition-'+v24,'筛选条件无法匹配',readingOrigin);
 assert(!await js('!!document.querySelector(".m29-footer a")'));await click('.m29-main .empty a');await wait('location.search===""');
 await putM29('books','m29-changed',{name:'读过的旧版本',isbn:'9780140328721',photo:cover29});
 await putM29('reading','m29-changed-read',{bookId:'m29-changed',date:beijingDay,mood:'喜欢'});
 await putM29('books','m29-changed',{name:'当前另一版',isbn:'9780141182803',photo:plant29});
 await open('/reading-logs','读过的旧版本',readingOrigin);
 assert(await js('(() => {const row=document.querySelector(".m29-entry[href*=m29-changed-read]").closest(".m29-item");return row.textContent.includes("历史版本")&&!row.querySelector("a.m29-artwork")&&!row.querySelector("img.m29-cover");})()'));
 await click('.m29-entry[href*=m29-changed-read]');
 await wait('location.pathname==="/reading-logs/m29-changed-read"&&!!document.querySelector(".m30-readout")');
 for(const [kind,id] of [['reading','m29-changed-read'],['books','m29-changed']])assert.equal((await fetch(readingOrigin+'/api/records/'+kind+'/'+id,{method:'DELETE'})).status,200);
 // M30: do not invent optional values; a dropped success response reads back the actual committed log.
 await putM29('reading','m30-visual',{bookId:'m29-bear',date:'2026-12-08',progress:'读了一会儿'});
 const m30Edit='/reading-logs/m30-visual?mode=edit';
 await open(m30Edit,'小熊的四季',readingOrigin);await wait('document.querySelector(".m30-cover")?.naturalWidth>0');
 assert.equal(await js('document.querySelector("[name=progress]:checked").value'),'读了一会儿');
 assert.equal(await js('!!document.querySelector("[name=mood]:checked")'),false);
 await snap('reading-entry-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('reading-entry-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const clean30=(await (await fetch(readingOrigin+'/api/records')).json()).reading.find(x=>x.id==='m30-visual');
 await fill('[name=notes]','先不要丢掉这句话');
 await js('window.confirm=()=>false');
 await click('.m30-bottom a');assert(await js('location.search.includes("mode=edit")&&document.querySelector("[name=notes]").value==="先不要丢掉这句话"'));
 await js('window.confirm=()=>true');
 await click('.m30-bottom a');await wait('location.search.includes("mode=view")&&!!document.querySelector(".m30-readout")');
 assert.deepEqual((await (await fetch(readingOrigin+'/api/records')).json()).reading.find(x=>x.id==='m30-visual'),clean30);
 await open('/reading-logs/new?source=other','记录这次共读',readingOrigin);
 assert.equal(await js('!!document.querySelector("[name=progress]:checked,[name=mood]:checked")'),false);
 await fill('[name=editionName]','从朋友那读的书');
 await fill('[name=notes]','只记这次共读');
 await js(`(()=>{const real=window.fetch;window.m30Writes=[];window.fetch=async(input,init)=>{
  const isWrite=typeof input==='string'&&input.startsWith('/api/records/reading/')&&init?.method==='PUT';
  if(isWrite)window.m30Writes.push({url:input,method:init.method,headers:Object.fromEntries(new Headers(init.headers)),body:init.body});
  const r=await real(input,init);
  if(isWrite&&r.ok&&window.m30Writes.length===1){
   await r.text();await new Promise(resolve=>{window.m30ReleaseLostReceipt=resolve;});throw new TypeError('synthetic dropped save receipt');}return r;};})()`);
 await submit();await wait('typeof window.m30ReleaseLostReceipt==="function"');
 assert(await js('document.querySelector("[data-form=reading]").getAttribute("aria-busy")==="true"&&document.querySelector("[name=notes]").disabled'));
 const state30=()=>fetch(readingOrigin+'/api/records').then(r=>r.json());
 const committed30=(await state30()).reading.filter(r=>r.name==='从朋友那读的书');assert.equal(committed30.length,1);
 await js('window.m30ReleaseLostReceipt();window.m30ReleaseLostReceipt=null;void 0');
 await wait('location.pathname==="/reading-logs"&&document.querySelector("main").textContent.includes("从朋友那读的书")');
 const writes30=await js('window.m30Writes');assert.equal(writes30.length,1);
 // An explicit identical retry is still idempotent at the server.
 const {url:retryURL30,...retry30}=writes30[0];
 const replay30=await fetch(readingOrigin+retryURL30,retry30);
 assert.equal(replay30.status,200);assert.deepEqual(await replay30.json(),committed30[0]);
 const data30=await state30(),after30=data30.reading.filter(r=>r.name==='从朋友那读的书');
 assert.deepEqual(after30,committed30);assert.equal(after30[0].source,'其他');
 assert.deepEqual([after30[0].bookId,after30[0].progress,after30[0].mood,after30[0].minutes],[null,'','',null]);
 assert.equal(data30.editions.filter(e=>e.id===after30[0].editionId).length,1);
 assert.equal(data30.books.length,2);assert.equal(data30.purchases,undefined);
 const readCopy30={name:'原版共读待核对',format:'single',isbn:'9787533204709'};
 await putM29('books','m30-edition-race',readCopy30);
 await open('/reading-logs/new?bookId=m30-edition-race','原版共读待核对',readingOrigin);
 await wait('document.querySelector("[data-m30-edition-summary]")?.textContent.includes("9787533204709")');
 await fill('[name=notes]','版次冲突时保留的笔记');
 await putM29('books','m30-edition-race',{...readCopy30,isbn:'9787533276812'});
 await submit();
 await wait('!document.querySelector("[data-action=m30-accept-edition]")?.hidden&&document.querySelector("[data-m30-status]")?.textContent.includes("9787533276812")');
 assert.equal((await state30()).reading.some(x=>x.bookId==='m30-edition-race'),false);
 assert(await js('document.querySelector("[name=notes]").value==="版次冲突时保留的笔记"'));
 await submit();
 await wait('document.querySelector("[data-m30-status]")?.textContent.includes("请先核对")');
 assert.equal((await state30()).reading.some(x=>x.bookId==='m30-edition-race'),false);
 await click('[data-action=m30-accept-edition]');
 await wait('document.querySelector("[data-m30-status]")?.textContent.includes("已确认新版次")');
 assert.equal((await state30()).reading.some(x=>x.bookId==='m30-edition-race'),false);
 await submit();await wait('location.pathname==="/reading-logs"');
 const reviewed30=(await state30()).reading.filter(x=>x.bookId==='m30-edition-race');
 assert.deepEqual(reviewed30.map(x=>[x.isbn,x.notes]),[['9787533276812','版次冲突时保留的笔记']]);
 const cleanDraft={name:'动物朋友',kind:'books',created:'2026-12-10'};
 await fetch(origin+'/api/records/drafts/smoke-draft',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(cleanDraft)});
 await open('/books/drafts/smoke-draft/matches?q=动物朋友','确认书目版本');await wait('!!document.querySelector(".book-choice.selected")');await snap('books-matches');
 await click('[data-action=select-edition]');await wait('document.querySelector("form[data-form=book] [name=name]")?.value==="动物朋友"');
 // M22: replacement/rejection do not inherit stale fields; comparison returns to exact draft and choice.
 const v22='9787533204709',name22='小鲸去散步',a22='m22-copy-a',b22='m22-copy-b',draft22='m22-review';
 const cover22='/assets/samples/books/sample-book-ocean-whale-thumb.webp';
 await putHome('books',a22,{name:name22,isbn:v22,author:'示例作者',publisher:'示例出版社',translator:'旧版译者',edition:'简体精装',toc:'旧版目录',photo:cover22,format:'single'});
 await putHome('books',b22,{name:name22,isbn:v22,author:'第二册记录',edition:'简体平装',format:'single',inventoryStatus:'借出'});
 await putHome('books','m22-history',{name:name22,isbn:v22,archived:true,format:'single'});
 await putHome('drafts',draft22,{kind:'books',name:name22,isbn:v22,isbnSource:'entered',author:'家长已手填',notes:'家长备注',copyrightPhoto:cover22});
 // Inherited cover is intentionally not called a captured photo.
 const review22='/books/drafts/'+draft22+'/matches?q='+encodeURIComponent(name22);
 const pick22=id=>review22+'&pick='+encodeURIComponent('owned~'+id);
 const read22=async()=>{const r=await (await fetch(origin+'/api/records')).json();return {d:r.drafts.find(x=>x.id===draft22),created:r.books.some(b=>b.id===draft22),spent:(r.purchases||[]).some(b=>b.bookId===draft22)};};
 await open(pick22(a22),'确认书目版本');
 const beforeISBN22=await read22();
 const physicalA22=(await (await fetch(origin+'/api/records')).json()).books.find(x=>x.id===a22);
 await putHome('books',a22,{...physicalA22,isbn:'9787533276812'});
 await click('[data-action=select-edition]');
 await wait('location.pathname.endsWith("/matches")&&document.querySelector("#notice").textContent.includes("候选书目已不可用")&&!document.querySelector("[data-action=select-edition]")');
 assert.deepEqual(await read22(),beforeISBN22);
 assert.equal((await read22()).d.isbn,v22);
 await putHome('books',a22,physicalA22);
 await open(pick22(a22),'确认书目版本');await click('[data-action=select-edition]');
 await wait('location.pathname==="/books/drafts/m22-review/review"');assert.equal((await read22()).d.translator,'旧版译者');
 await open(pick22(a22),'候选版本封面');await wait('document.querySelector(".m22-draft-cover>img")?.naturalWidth>0');
 assert.equal(await js('document.querySelector("main").textContent.includes("你拍摄的封面")'),false);
 await snap('m22-matches-390');await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m22-matches-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.book-choice[href*=m22-copy-b]');await wait('document.querySelector(".selected").href.includes("m22-copy-b")');
 await click('.m22-tail a[href^="/books/check"]');await wait('location.pathname==="/books/check"');
 await click('a[href^="/books/compare?"]');await wait('location.pathname==="/books/compare"'); 
 assert(await js('new URLSearchParams(location.search).get("left")!=="m22-history"'));
 await click('a[href^="/books/check?"]');await wait('location.pathname==="/books/check"');
 await click('a[href^="/books/drafts/m22-review/matches"]');await wait('location.pathname==="/books/drafts/m22-review/matches"');
 assert.equal(await js('new URLSearchParams(location.search).get("pick")'),'owned~m22-copy-b');
 const beforeStale22=await read22();
 const physical22=(await (await fetch(origin+'/api/records')).json()).books.find(x=>x.id===b22);
 await putHome('books',b22,{...physical22,edition:'已更正 · 简体平装'});
 await click('[data-action=select-edition]');
 await wait('location.pathname.endsWith("/matches")&&document.querySelector("#notice").textContent.includes("候选书目已更新")&&document.querySelector(".selected").textContent.includes("已更正")');
 assert.deepEqual(await read22(),beforeStale22);
 await click('[data-action=select-edition]');await wait('location.pathname==="/books/drafts/m22-review/review"');
 let ver22=await read22();assert.equal(ver22.d.chosenFrom,b22);assert.equal(ver22.d.edition,'已更正 · 简体平装');assert(!ver22.d.translator&&!ver22.d.publisher&&!ver22.d.toc&&!ver22.d.photo);
 assert.deepEqual([ver22.d.author,ver22.d.notes,ver22.d.copyrightPhoto],['家长已手填','家长备注',cover22]);
 await open(pick22(b22),'确认书目版本');await click('[data-action=reject-edition]');
 await wait('location.pathname==="/books/drafts/m22-review/review"');
 ver22=await read22();assert(!ver22.d.chosenFrom&&!ver22.d.editionSelection&&!ver22.d.edition);assert.equal(ver22.d.isbn,v22);assert(!ver22.created&&!ver22.spent);
 await open('/book-sets/demo-forest-music','套装详情');await snap('book-set');
 await click('a[href$="?mode=edit"]');await wait('!!document.querySelector("[data-form=set-member]")');await fill('[name=name]','新册目');await submit();
 await wait('document.querySelector("main").textContent.includes("新册目")');
 // M25: proof of matched layout and revision-bound position operations.
 const art25=x=>'/assets/samples/books/sample-book-'+x+'-thumb.webp';
 const a25='m25-bear',b25='m25-rabbit',c25='m25-deer',s25='m25-proof',op25='m25-position';
 const set25=(members,setCount=4)=>({name:'森林朋友套装',format:'set',tag:'认知',photo:art25('forest-music'),setCount,members,notes:'原备注'});
 await putHome('books',a25,{name:'小熊的早晨',photo:art25('four-seasons'),readingStatus:'常读'});
 await putHome('books',b25,{name:'小兔去旅行',photo:art25('bunny-brushing'),readingStatus:'未读',isbn:'9780140328721'});
 await putHome('books',c25,{name:'小鹿的新朋友',photo:art25('animal-friends')});
 await putHome('books','m25-rabbit-copy',{name:'小兔去旅行',photo:art25('bunny-brushing'),isbn:'9780140328721'});
 await putHome('reading','m25-other-copy-reading',{bookId:'m25-rabbit-copy',isbn:'9780140328721',date:'2026-12-05',mood:'喜欢'});
 await putHome('reading','m25-reading',{bookId:c25,name:'小鹿的新朋友',date:'2026-12-06',mood:'很喜欢'});
 await putHome('books',s25,set25([{bookId:a25,name:'小熊的早晨'},{bookId:b25,name:'小兔去旅行'},{bookId:c25,name:'小鹿的新朋友'}]));
 await putHome('purchases','m25-payment',{bookId:s25,name:'森林朋友套装',category:'图书',date:'2026-12-02',amount:12800});
 await open('/book-sets/'+s25+'?from=books&theme=认知&page=2','待补1册');
 await wait('[...document.querySelectorAll(".m25-rail img")].every(i=>i.naturalWidth>0)');
 assert.match(await js('document.querySelector(".m25-price").innerText'),/¥128\.00/);
 assert.match(await js(`document.querySelector('[data-member-index="2"]').innerText`),/读过\s+本册共读 1 次/);
 const rabbitBadge25=await js(`document.querySelector('[data-member-index="1"] .m25-badges').innerText`);
 assert.match(rabbitBadge25,/未读/);assert.doesNotMatch(rabbitBadge25,/读过|次共读|共读 .* 次/);
 await snap('m25-set-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m25-set-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m25-row[href*="m25-bear"]');await wait('location.pathname==="/books/m25-bear"');
 await click('.m24-head a[aria-label="返回"]');await wait('location.pathname==="/book-sets/m25-proof"&&location.search.includes("page=2")&&location.hash==="#set-book-m25-bear"&&!!document.querySelector(".m25-member.m25-returned .m25-row[href*=m25-bear]")');
 await wait('document.querySelector(".m25-member.m25-returned").getBoundingClientRect().top < innerHeight');
 const initial25=set25([{bookId:a25,name:'小熊的早晨'},{name:'小兔去旅行',summary:'应在第二册'}],2);
 await putHome('books',op25,initial25);
 const opURL='/book-sets/'+op25+'?from=books&theme=认知&mode=edit';
 await open(opURL,'套装册目已满');
 await click('.m25-row[href*="m25-bear"]');await wait('location.pathname==="/books/m25-bear"&&new URLSearchParams(location.search).get("setMode")==="edit"');
 await click('.m24-head a[aria-label="返回"]');await wait('location.pathname==="/book-sets/m25-position"&&location.hash==="#set-book-m25-bear"&&new URLSearchParams(location.search).get("mode")==="edit"&&!!document.querySelector(".m25-member.m25-returned .m25-row")');

 await click('[data-member-index="1"] a[href*="slot=1"]');
 await wait('!!document.querySelector("form[data-form=set-member]")');
 await fill('select[name=bookId]',b25);await submit();
 await wait('!location.search.includes("slot=")&&document.querySelectorAll(".m25-member .m25-row[href]").length===2');
 const load25=()=>fetch(origin+'/api/records').then(r=>r.json());
 let state25=await load25();
 assert.deepEqual(state25.books.find(b=>b.id===op25).members,[initial25.members[0],{...initial25.members[1],bookId:b25}]);
 const stale25={...initial25,name:'并发更新后的套装',notes:'新版备注',members:[{name:'另一册已移到首位',summary:'新位置'},{...initial25.members[1],bookId:b25}]};
 await putHome('books',op25,stale25);
 await js('window.confirm=()=>true');await click('[data-member-index="1"] [data-action=m25-detach]');
 await wait('document.querySelector(".m25-feedback").innerText.includes("本次未保存")');
 assert.deepEqual((await load25()).books.find(b=>b.id===op25).members,stale25.members);
 await click('[data-action=m25-refresh]');
 await wait('document.querySelector(".m25-caption h2").textContent==="并发更新后的套装"');
 await click('[data-member-index="1"] [data-action=m25-detach]');
 await wait('document.querySelector("[data-member-index]")&&document.querySelectorAll("[data-action=m25-detach]").length===0');
 state25=await load25();assert.deepEqual(state25.books.find(b=>b.id===op25).members,[stale25.members[0],{...initial25.members[1],bookId:null}]);
 assert.equal(state25.books.find(b=>b.id===op25).notes,'新版备注');
 await click('[data-member-index="1"] [data-action=m25-remove]');
 await wait('document.querySelectorAll("[data-member-index]").length===1');
 state25=await load25();assert(state25.books.some(b=>b.id===b25)&&state25.reading.some(r=>r.id==='m25-reading'));
 assert.deepEqual(state25.purchases.filter(p=>p.bookId===s25||p.bookId===op25).map(p=>p.amount),[12800]);
 await open('/books/compare?left=demo-animal-friends&right=demo-color-kitten','图书内容比较');await wait('document.querySelector("main").textContent.includes("相同之处")');await snap('books-compare');
 await click('[data-action=wishlist-book]');await wait('document.querySelector("#notice").textContent.includes("加入想读")');
 await open('/books/wishlist','想读清单');await wait('document.querySelector("main").textContent.includes("颜色小猫")');await snap('books-wishlist');
 await click('[data-action=wishlist-intake]');await wait('document.querySelector("form[data-form=book] [name=name]")?.value==="颜色小猫"');
 await open('/books/recommendations','为宝宝找本好书');await wait('!!document.querySelector("[data-action=exclude-pick]")');await snap('books-recommendations');
 await open('/books/recommendations?mode=discover','还没有符合条件的馆外书目');
 const isbn='9787533276812',title='好饿的毛毛虫',putBook=(kind,id,value)=>fetch(origin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(value)});
 await putBook('books','fixture-standard',{name:title,isbn:'9787533256739',author:'Eric Carle'});
 await putBook('books','fixture-same-title',{name:title,isbn:'9787511633590',author:'杨胡平'});
 await putBook('drafts','fixture-isbn',{name:title,isbn,kind:'books'});
 await open('/books/drafts/fixture-isbn/matches?q='+encodeURIComponent(title)+'&pick=fixture-standard&isbn=9787533256739','已核验 ISBN：'+isbn);
 assert.equal(await js('document.querySelectorAll(".evidence-only").length'),2);
 assert.equal(await js('!!document.querySelector("[data-action=select-edition]")'),false);
 await snap('catalog-isbn-protected');
 const discovery='/books/recommendations?mode=discover&isbn='+isbn;
 await open(discovery,'手动登记馆外书目');
 const lookupBefore=requests.filter(x=>x===origin+'/api/catalog/lookup').length;
 await js('document.querySelector("form[data-form=catalog-lookup]").requestSubmit()');
 await wait('!!document.querySelector(".m28-exact")&&location.search.includes("checked=1")');
 assert.equal(requests.filter(x=>x===origin+'/api/catalog/lookup').length,lookupBefore);
 assert(await js('!document.querySelector(".m28-lookup button[value=outside]")&&document.querySelector(".m28-lookup").textContent.includes("未配置外部目录")'));
 const readingBefore=await (await fetch(origin+'/api/records')).json();
 await fill('form[data-form=catalog-add] [name=name]',title+'（立体版）');
 await fill('form[data-form=catalog-add] [name=author]','Eric Carle');
 await fill('form[data-form=catalog-add] [name=tag]','认知');
 await fill('form[data-form=catalog-add] [name=provenance]','图书馆版权页（测试）');
 await fill('form[data-form=catalog-add] [name=toc]','认识水果');
 await js('document.querySelector("form[data-form=catalog-add]").requestSubmit()');
 await wait('location.pathname==="/catalog/books/edition-'+isbn+'"');

 assert.match(await js('document.querySelector(".m54-band").textContent'),/未计入家庭库存与账本/);
 assert(!await js('document.querySelector(".m54-overlap a")'));
 await putBook('books','m54-exact-temporary',{name:'合成同版藏书',isbn});
 await open('/catalog/books/edition-'+isbn,'本机已有同 ISBN 版次记录');
 assert(await js('document.querySelector(".m54-overlap").textContent.includes("本机已有同 ISBN 版次记录")&&!!document.querySelector(".m54-overlap a")'));
 assert.equal((await fetch(origin+'/api/records/books/m54-exact-temporary',{method:'DELETE'})).status,200);
 await open('/catalog/books/edition-'+isbn,'书目详情');
 assert.match(await js('document.querySelector(".m54-source").textContent'),/价格未核实/);
 await click('.m54-summary summary');assert.match(await js('document.querySelector(".m54-summary[open]").textContent'),/认识水果/);
 await click('.m54-summary summary');
 if(shouldSnap('m54-catalog-390')||shouldSnap('m54-catalog-320')){
  await putBook('editions','m54-sound',{name:'声音的小旅行',summary:'一起听雨声、鸟鸣和生活里的声音。',tag:'语言',toc:'探索声音\n一起听雨',photo:'/assets/samples/books/sample-book-forest-music-thumb.webp'});
  await open('/catalog/books/m54-sound','声音的小旅行');
 }
 for(const width of [390,320])if(shouldSnap('m54-catalog-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m54-catalog-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const m54ReadingOrigin='/catalog/books/edition-'+isbn+'?'+new URLSearchParams({fromLocalISBN:isbn,fromRecommendation:'mode=discover&language=%E4%B8%AD%E6%96%87&months=31&budget=80'});
 await open(m54ReadingOrigin,'书目详情');
 await snap('catalog-detail');
 await click('a[href*="/reading-logs/new?editionId="]');await wait('!!document.querySelector("[data-form=reading]")');
 await js('(()=>{const el=document.querySelector("[name=sourceKey]");el.value="library";el.dispatchEvent(new Event("change",{bubbles:true}))})()');await click('.m30-progress input[value="读了一会儿"]');await snap('catalog-library-reading');await submit();
 await wait('location.pathname==="/reading-logs"&&document.querySelector("main").textContent.includes("图书馆")');
 assert.equal(await js('document.querySelector(".m29-head a")?.getAttribute("href")'),m54ReadingOrigin);
 await snap('catalog-library-history');
 const afterRead=await (await fetch(origin+'/api/records')).json();
 assert.equal(afterRead.reading.length,(readingBefore.reading||[]).length+1);
 const log=afterRead.reading.find(x=>x.editionId==='edition-'+isbn);
 assert.equal(log.minutes,null);assert.equal(log.bookId,null);assert.equal(log.source,'图书馆');assert.equal(log.progress,'读了一会儿');
 assert.deepEqual(afterRead.books,readingBefore.books);assert.deepEqual(afterRead.purchases,readingBefore.purchases);
 await open('/growth/nodes/'+encodeURIComponent('认知'),'图书馆');await snap('catalog-library-growth');
 // M26: matched fixture, incomplete sets, historical copies and ISBN-only handoff.
 const b26='demo-four-seasons',isbn26='9787302164340',tag26='四季主题',cover26='/assets/samples/books/sample-book-four-seasons-thumb.webp';
 const match26={name:'小熊的四季',author:'林小暖 文 / 叶舟 图',publisher:'草苗童书',edition:'2022年1月第1版',medium:'精装',tag:tag26,format:'single'};
 const save26=(id,x)=>putHome('books','m26-'+id,x);
 await Promise.all([
  putHome('books',b26,{...match26,isbn:isbn26,photo:cover26,inventoryStatus:'借出'}),
  save26('soft',{...match26,isbn:'9780140328721',edition:'平装版'}),
  save26('sensory',{...match26,isbn:'9787533256739',edition:'触摸版'}),
  save26('history',{...match26,isbn:isbn26,archived:true}),
  save26('set',{name:'四季绘本套装',format:'set',setCount:3,members:[{name:match26.name}]}),
  ...['一起去听雨','冬日动物朋友','春天的花园'].map((name,n)=>save26('topic-'+n,{name,tag:tag26,format:'single'})),
  putHome('drafts','m26-draft',{kind:'books',...match26,isbn:isbn26})
 ]);
 const before26=await fetch(origin+'/api/records').then(r=>r.json());
 const scan26Before=requests.filter(x=>x.endsWith('/api/media')).length;
 await open('/bookshelf','宝贝书架');
 await js(`window.BarcodeDetector=class {static async getSupportedFormats(){return ['ean_13']}async detect(){
  if(window.isbnRetake==='empty')return [];
  if(window.isbnRetake==='slow')return new Promise(r=>window.finishISBNSlow=()=>r([{format:'ean_13',rawValue:'9780140328721'}]));
  return [{format:'ean_13',rawValue:${JSON.stringify(isbn26)}}];
 }}; 0`);
 await click('[data-action=book-check-scan]');await wait('!document.querySelector("[data-isbn-sources]").hidden');
 await pickM21('[data-isbn-photo]','#f5d9c0');
 await wait('document.querySelector(".m21-isbn [name=isbn]").value==='+JSON.stringify(isbn26));
 for(const width of [390,320])if(shouldSnap('m03b-isbn-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m03b-isbn-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js('window.isbnRetake="empty"');await pickM21('[data-isbn-photo]','#e3b4b0');
 await wait('document.querySelector("[data-isbn-status]").textContent.includes("没扫到有效 ISBN")');
 assert.equal(await js('document.querySelector(".m21-isbn [name=isbn]").value'),'');
 await click('.m21-isbn button[type=submit]');
 assert.equal(await js('location.pathname'),'/bookshelf');
 for(const width of [390,320])if(shouldSnap('m21hot-retake-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m21hot-retake-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js('window.isbnRetake="slow"');await pickM21('[data-isbn-photo]','#c5dbea');
 await wait('typeof window.finishISBNSlow==="function"');
 await fill('.m21-isbn [name=isbn]',isbn26);
 await js('document.querySelector(".m21-isbn [name=isbn]").dispatchEvent(new Event("input",{bubbles:true}));window.finishISBNSlow();void 0');
 await nap(85);
 assert.equal(await js('document.querySelector(".m21-isbn [name=isbn]").value'),isbn26);
 await click('.m21-isbn button[type=submit]');
 await wait('location.pathname==="/books/check"&&document.querySelector(".m26-stock")?.textContent.includes("已有 1 册")');
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,scan26Before);
 const scan26After=await fetch(origin+'/api/records').then(r=>r.json());
 assert.deepEqual(scan26After.drafts,before26.drafts);assert.deepEqual(scan26After.books,before26.books);assert.deepEqual(scan26After.purchases,before26.purchases);
 await open('/books/check?draftId=m26-draft&q='+encodeURIComponent(match26.name),'同版已有');
 await js('window.BarcodeDetector=undefined');await click('[data-action=book-check-scan]');
 await wait('!document.querySelector("[data-isbn-sources]").hidden&&document.querySelector("[data-isbn-status]").textContent.includes("在此设备")');
 const offlineScanRequests=requests.length;
 await js(injectBarcode('9780140328721',{rotate:true}));
 await wait('document.querySelector(".m21-isbn [name=isbn]").value==="9780140328721"',9000);
 assert(!requests.slice(offlineScanRequests).some(x=>!x.startsWith(origin)||new URL(x).pathname.startsWith('/api/')));
 for(const width of [390,320])if(shouldSnap('m03c-offline-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await snap('m03c-offline-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 const isbnBundle=await fetch(origin+'/vendor/isbn-decoder.js',{method:'HEAD'});
 assert.equal(isbnBundle.status,200);assert.match(isbnBundle.headers.get('content-type'),/javascript/);
 const isbnLicense=await fetch(origin+'/vendor/isbn-decoder-license.txt');
 assert.equal(isbnLicense.status,200);assert.match(await isbnLicense.text(),/Apache License/);
 assert.equal((await fetch(origin+'/vendor/isbn-decoder/package.json')).status,404);

 await click('.m21-isbn button[type=submit]');
 await wait('document.querySelector(".m26-warning")?.textContent.includes("与当前号码不同")');

 await open('/books/check?q=9780140328721','同版已有');
 const queryNew26='9780141182803';
 await save26('latest',{name:'另一设备刚登记',isbn:queryNew26,format:'single'});
 await c('Network.setBlockedURLs',{urls:[origin+'/api/records']});
 await fill('.m26-query [name=q]',queryNew26);await submit();
 await wait('document.querySelector("[data-m26-sync]").textContent.includes("不能判断是否重复")&&document.querySelector("[data-m26-results]").hidden');
 assert.equal(await js('document.querySelector(".m26-query [name=q]").value'),queryNew26);
 assert(!await js('document.querySelector(".m26-match")?.checkVisibility()'));
 await c('Network.setBlockedURLs',{urls:[]});
 await js(`(()=>{const original=window.fetch;window.fetch=function(input,...args){
  if(input!=='/api/records')return original.call(this,input,...args);
  window.fetch=original;return new Promise(resolve=>window.finishReview26=()=>resolve(original.call(this,input,...args)));
 };})()`);
 await fill('.m26-query [name=q]','9780140328721');await submit();
 await wait('typeof window.finishReview26==="function"');
 await fill('.m26-query [name=q]',queryNew26);await js('window.finishReview26();void 0');
 await wait('document.querySelector("[data-m26-sync]").textContent.includes("已保留新输入")');
 assert.equal(await js('document.querySelector(".m26-query [name=q]").value'),queryNew26);
 await submit();await wait('document.querySelector(".m26-match")?.textContent.includes("另一设备刚登记")');
 assert.equal((await fetch(origin+'/api/records/books/m26-latest',{method:'DELETE'})).status,200);
 const query26='/books/check?draftId=m26-draft&q='+encodeURIComponent(match26.name);
 await open(query26,'同版已有');
 assert.match(await js('document.querySelector(".m26-stock").textContent'),/已有 1 册.*含借出/);
 assert.match(await js('document.querySelector(".m26-warning").textContent'),/查重可能不完整/);
 assert.match(await js('Array.from(document.querySelectorAll(".m26-fold summary")).map(x=>x.textContent).join("|")'),/同作品不同版.*2.*套装包含.*1.*主题相近.*3.*曾经拥有.*1/);
 await wait('document.querySelector(".m26-cover").naturalWidth>0&&[...document.querySelectorAll(".m26-shelf-decor img")].every(i=>i.complete&&i.naturalWidth>0)');
 assert(await js('innerWidth===390&&document.documentElement.scrollWidth===390'));await snap('m26-duplicate-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await wait('innerWidth===320&&innerHeight===720');
 assert(await js('document.documentElement.scrollWidth===320'));
 assert(await js('(() => {const cells=[...document.querySelector(".m26-query").children].map(x=>x.getBoundingClientRect());return cells.length===3&&cells.every(x=>Math.abs(x.top-cells[0].top)<2&&x.right<=innerWidth&&x.height>=42);})()'));
 await snap('m26-duplicate-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m26-fold summary');assert(await js('!!document.querySelector(".m26-fold[open]")'));
 await click('.m26-stock a');await wait('location.pathname==="/books/demo-four-seasons"');
 await click('.m24-head a:first-child');await wait('location.pathname==="/books/check"&&new URLSearchParams(location.search).get("draftId")==="m26-draft"');await click('.m26-primary');await wait('location.pathname==="/books/drafts/m26-draft/review"');
 await open('/books/check?q=978-7-302-16434-1','ISBN 校验不通过');
 assert(!await js("!!document.querySelector("+JSON.stringify('main a[href^="/books/wishlist"]')+")"));
 await open('/books/check?q=9780140328721&isbn='+isbn26,'当前号码不同');
 assert(!await js('!!document.querySelector(".m26-match")'));
 await open('/books/check?q='+isbn,'当前本机数据里没查到');
 await click('main a[href^="/books/wishlist?"]');await wait('document.querySelector("[data-form=wishlist-new] [name=isbn]")?.value==='+JSON.stringify(isbn));
 assert.equal(await js('document.querySelector("[data-form=wishlist-new] [name=name]").value'),'');
 await fill('[data-form=wishlist-new] [name=name]','查重后手动填写');
 await js('document.querySelector("[data-form=wishlist-new]").requestSubmit()');await wait('document.querySelector("main").textContent.includes("查重后手动填写")');
 const after26=await fetch(origin+'/api/records').then(r=>r.json());
 assert.equal(after26.wishlist.find(w=>w.name==='查重后手动填写').isbn,isbn);
 assert.deepEqual(after26.books,before26.books);assert.deepEqual(after26.purchases,before26.purchases);
 assert.deepEqual(after26.drafts,before26.drafts);
 const coverCase='/assets/samples/books/sample-book-puppy-sharing-thumb.webp';
 await putHome('books','m26-cover-unique',{name:'离线封面对照',photo:coverCase});
 await putHome('books','m26-cover-negative',{name:'另一张封面',photo:'/assets/samples/books/sample-book-snow-bear-thumb.webp'});
 await open('/books/check','买前查重');await click('[data-action=book-check-cover]');
 const coverRequests=requests.length,coverRowsBefore=await fetch(origin+'/api/records').then(r=>r.json());
 // Capture the network boundary after the explicit fixture snapshot, before choosing the file.
 const fromCoverSelect=requests.length;
 await js(`(()=>{const data=new DataTransfer();data.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'],'not-raster.jpg',{type:'image/jpeg'}));const file=document.querySelector('[data-cover-file]');file.files=data.files;file.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('document.querySelector("[data-cover-status]").textContent.includes("内容不一致")');
 assert.equal(requests.length,fromCoverSelect);

 await js(injectCover(coverCase,{angle:4}));
 await wait('document.querySelector("[data-cover-result] a")?.textContent.includes("离线封面对照")',10000);
 assert(!requests.slice(fromCoverSelect).some(x=>!x.startsWith(origin)||new URL(x).pathname.startsWith('/api/')));
 assert(await js('document.querySelector("[data-cover-status]").textContent.includes("不代表同版")&&location.pathname==="/books/check"&&!document.querySelector(".m26-match")'));
 assert.deepEqual(await fetch(origin+'/api/records').then(r=>r.json()),coverRowsBefore);
 assert(requests.length>coverRequests);
 for(const width of [390,320])if(shouldSnap('m26c-cover-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await snap('m26c-cover-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js(injectCover(coverCase,{blank:true}));await wait('document.querySelector("[data-cover-status]").textContent.includes("不代表没有")&&!document.querySelector("[data-cover-result] a")');
 await js('document.querySelector("dialog").close()');
 await putHome('books','m26-cover-ambig',{name:'不同版但封面一样',photo:coverCase,isbn:'9780140328721'});
 await open('/books/check','买前查重');
 await click('[data-action=book-check-cover]');await js(injectCover(coverCase,{angle:4}));
 await wait('document.querySelector("[data-cover-status]").textContent.includes("无法区分")&&!document.querySelector("[data-cover-result] a")');
 for(const temp of ['m26-cover-unique','m26-cover-negative','m26-cover-ambig'])assert.equal((await fetch(origin+'/api/records/books/'+temp,{method:'DELETE'})).status,200);
 await open('/catalog/books/edition-'+isbn,'书目详情');await click('a[href*="/books/compare?left="]');
 await wait('!!document.querySelector("[data-form=compare]")');await fill('[name=right]','fixture-standard');await submit();
 await wait('document.querySelector("main").textContent.includes("馆外候选")&&document.querySelector("main").textContent.includes("相同之处")');
 // M27: distinguish source identities, missing/known TOC, and stale catalog edits.
 const a27='m27-bear',b27='edition-9780140328721';
 const first27={name:'小熊的四季',format:'single',tag:'四季',language:'中文',medium:'精装',summary:'以小熊的一年生活为线索，展现春夏秋冬的变化与日常趣事。',photo:'/assets/samples/books/sample-book-four-seasons-thumb.webp'};
 const second27={name:'森林里的四季',isbn:'9780140328721',tag:'四季',language:'中文',medium:'平装',summary:'从森林生态的视角，介绍四季的气候变化、动植物的季节性特征与自然现象。',photo:'/assets/samples/books/sample-book-animal-friends-thumb.webp'};
 await Promise.all([putHome('books',a27,first27),putHome('books',b27,{name:'同编号藏书（不能误选）'}),putHome('editions',b27,second27)]);
 const comparison='/books/compare?left=owned~'+a27+'&right=catalog~'+b27+'&q=%E5%B0%8F%E7%86%8A';
 await open('/books/compare?left='+a27+'&right='+b27,'请选择两条不同的图书记录');
 await open(comparison,'两本都没录入目录');
 assert(!await js('!!document.querySelector(".m27-edition-proof")'));
 assert.deepEqual(await js('[...document.querySelectorAll(".m27-book")].map(x=>[x.querySelector("h2").textContent,x.querySelector(".m27-ownership").textContent])'),
   [['《小熊的四季》','家中 · 在家'],['《森林里的四季》','馆外候选']]);
 assert.deepEqual(await js('[...document.querySelectorAll(".m27-source-links a")].map(x=>x.pathname)'),['/books/'+a27,'/catalog/books/'+b27]);
 assert.match(await js('document.querySelector(".m27-origin").textContent'),/已录入的简介、主题、目录及版次信息/);
 assert.equal(await js('document.querySelectorAll(".m27-meta h2")[1].textContent'),"《森林里的四季》");
 await wait('[...document.querySelectorAll(".m27-cover")].every(x=>x.naturalWidth>0)');
 await snap('m27-compare-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m27-compare-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await putHome('books',a27,{...first27,toc:'1. 森林的一天\n回家\n回家\n101次旅行'});
 await open(comparison,'只有一本录入目录，不判断互补');
 assert(!await js('document.querySelector(".m27-diff").textContent.includes("森林的一天")'));
 await click('.m27-fold:nth-of-type(2) summary');
 await wait('document.querySelectorAll(".m27-toc-columns li").length===3');
 await click('[data-action=m27-toc][data-value^="catalog~"]');
 await fill('#sheet [name=toc]','森林的一天\n第二本额外章节');
 await putHome('editions',b27,{...second27,publisher:'另一页刚更新的出版社',toc:'另一页刚录入的目录'});
 await js('document.querySelector("[data-form=m27-toc]").requestSubmit()');
 await wait('!document.querySelector("[data-action=m27-toc-refresh]").hidden');
 assert(await js('document.querySelector("[data-form=m27-toc] [type=submit]").disabled'));
 await click('[data-action=m27-toc-refresh]');
 await wait('document.querySelector("[data-m27-toc-status]").textContent.includes("另一页刚录入的目录")');
 assert.equal(await js('document.querySelector("#sheet [name=toc]").value'),'森林的一天\n第二本额外章节');
 await js('document.querySelector("[data-form=m27-toc]").requestSubmit()');
 await wait('document.querySelector(".m27-diff").textContent.includes("不代表另一本没有该内容")');
 assert.match(await js('document.querySelector(".m27-same").textContent'),/同名目录项：森林的一天.*同名不代表内容相同/);
 assert.match(await js('document.querySelector(".m27-diff").textContent'),/101次旅行.*第二本额外章节/s);
 const row27=(await fetch(origin+'/api/records').then(r=>r.json())).editions.find(x=>x.id===b27);
 assert.equal(row27.publisher,'另一页刚更新的出版社');assert.equal(row27.isbn,second27.isbn);
 await click('.m27-actions [data-action=catalog-wish]');
 await wait('document.querySelector("#notice").textContent.includes("不会入库")');
 await click('.m27-actions a');await wait('location.pathname==="/books/check"&&new URLSearchParams(location.search).get("q")==="小熊"');
 const after27=await fetch(origin+'/api/records').then(r=>r.json());
 assert.deepEqual(after27.purchases,after26.purchases);
 assert.deepEqual(after27.reading,after26.reading);
 assert.equal(after27.books.find(x=>x.id===b27).name,'同编号藏书（不能误选）');
 const comparisonProof27=left=>'/books/compare?left=owned~'+left+'&right=catalog~'+b27;
 await putHome('books','m27-normalized-isbn',{name:'同版的实物副本',isbn:'0-14-032872-6'});
 await open(comparisonProof27('m27-normalized-isbn'),'ISBN 一致');
 assert(await js('document.querySelector(".m27-edition-proof").textContent.includes("同一版本")'));
 await putHome('books','m27-normalized-isbn',{name:'另一个版本的实物',isbn:'9780141182803'});
 await open(comparisonProof27('m27-normalized-isbn'),'版本不同，不代表内容一定不同');
 assert.equal((await fetch(origin+'/api/records/books/m27-normalized-isbn',{method:'DELETE'})).status,200);

 // M28: budget/age/language filters are independent of explicit exact ISBN lookup.
 const m28id='m28-seeds',m28cover='/assets/samples/books/sample-book-flower-garden-thumb.webp';
 await putHome('editions','m28-forest',{name:'森林里的邻居',photo:'/assets/samples/books/sample-book-forest-music-thumb.webp',tag:'认知',language:'中文',minMonths:24,maxMonths:48});
 await putHome('editions',m28id,{name:'花园里的种子',photo:m28cover,tag:'认知',language:'中文',minMonths:24,maxMonths:48});
 await putHome('editions','m28-costly',{name:'超出参考预算的书',tag:'认知',language:'中文',minMonths:24,maxMonths:48,referencePrice:8980});
 const m28Set='m28-synthetic-isbn-set';
 await putHome('books',m28Set,{name:'本机 ISBN 套装',format:'set',setCount:2,isbn});
 const discover28='/books/recommendations?mode=discover&tag='+encodeURIComponent('认知')+'&language='+encodeURIComponent('中文')+'&months=36&budget=50&isbn='+isbn;
 await open(discover28,'花园里的种子');
 assert(!await js('document.querySelector("main").textContent.includes("超出参考预算的书")'));
 assert(!await js('document.querySelector(".m28-exact")!==null'));
 await wait('document.querySelector(".m28-hero [data-shelf-photo]")?.naturalWidth>0');
 await snap('m28-discover-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m28-discover-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const beforeM28LookupHero=await js('document.querySelector(".m28-hero h2").textContent');
 await click('.m28-lookup button[value=local]');
 await wait('document.querySelector(".m28-exact")?.textContent.includes("立体版")');
 const m28Calls=requests.filter(x=>x.endsWith('/api/catalog/lookup')).length;
 await c('Network.setBlockedURLs',{urls:[origin+'/api/records']});
 await click('.m28-lookup button[value=local]');
 await wait('document.querySelector("[data-m28-local-status]").textContent.includes("不能判断是否有同版")&&document.querySelector(".m28-exact").hidden');
 assert.equal(await js('document.querySelector(".m28-lookup [name=isbn]").value'),isbn);
 assert.equal(await js('document.querySelector(".m28-hero h2").textContent'),beforeM28LookupHero);
 await c('Network.setBlockedURLs',{urls:[]});
 await click('.m28-lookup button[value=local]');
 await wait('document.querySelector(".m28-exact")?.textContent.includes("立体版")&&!document.querySelector(".m28-exact").hidden');
 assert.equal(requests.filter(x=>x.endsWith('/api/catalog/lookup')).length,m28Calls);

 await js('document.querySelector("form[data-form=recommend]").requestSubmit()');
 await wait('document.querySelector(".m28-exact")?.textContent.includes("立体版")&&new URLSearchParams(location.search).get("isbn")==="'+isbn+'"');
 const beforeM28SetReturn=await js('location.search');
 await click('.m28-exact a[href^="/book-sets/'+m28Set+'?"]');
 await wait('location.pathname==="/book-sets/'+m28Set+'"&&!!document.querySelector(".m25-head")');
 await click('.m25-head a[aria-label="返回本机 ISBN 查询"]');
 await wait('location.hash==="#m28-lookup"&&document.querySelector(".m28-exact")?.textContent.includes("本机 ISBN 套装")');
 assert.deepEqual(new URLSearchParams(await js('location.search')),new URLSearchParams(beforeM28SetReturn));
 const beforeM28Clear=await js('Object.fromEntries([...new URLSearchParams(location.search)].filter(([k])=>k!=="isbn"&&k!=="checked"))');
 const beforeM28ClearRecords=await fetch(origin+'/api/records').then(r=>r.json());
 await click('.m28-lookup a[href$="#m28-lookup"]');
 await wait('!document.querySelector(".m28-exact")&&!document.querySelector(".m28-lookup [name=isbn]").value');
 assert.deepEqual(await js('Object.fromEntries(new URLSearchParams(location.search))'),beforeM28Clear);
 assert.equal(await js('document.querySelector(".m28-hero h2").textContent'),beforeM28LookupHero);
 assert.deepEqual(await fetch(origin+'/api/records').then(r=>r.json()),beforeM28ClearRecords);
 assert.equal(requests.filter(x=>x.endsWith('/api/catalog/lookup')).length,m28Calls);
 await click('[data-action=catalog-wish][data-value='+m28id+']');
 await wait('document.querySelector("#notice").textContent.includes("不会入库")');
 await click('[data-action=m28-exclude][data-value="catalog~'+m28id+'"]');
 await wait(`![...document.querySelectorAll('[data-action=m28-exclude]')].some(b=>b.dataset.value==='catalog~${m28id}')`);
 await click('.m28-manual:has([data-action=m28-restore]) summary');
 await click('[data-action=m28-restore][data-value="catalog~'+m28id+'"]');
 await wait('document.querySelector(".m28-hero h2")?.textContent.includes("花园里的种子")');
 const after28=await fetch(origin+'/api/records').then(r=>r.json());
 assert.deepEqual(after28.books.filter(x=>x.id!==m28Set),after27.books);assert.deepEqual(after28.purchases,after27.purchases);assert.deepEqual(after28.reading,after27.reading);
 assert(after28.wishlist.some(x=>x.name==='花园里的种子'&&x.status==='想读'));
 await open('/wardrobe/items?category=上装','衣物管理');
 await click('a[href*="batch=1"]');await wait('!!document.querySelector("[data-form=garment-batch]")');
 await js('document.querySelectorAll("input[name=selected]")[0].click()');
 await fill('[name=operation]','待洗');await snap('wardrobe-batch');await js('document.querySelector("[data-form=garment-batch]").requestSubmit()');
 await wait('document.querySelector("#notice").textContent.includes("已更新 1 件")');
 await open('/wardrobe/items/new','录入一件衣服');
 const sample=JSON.stringify(origin+'/assets/samples/garments/sample-garment-cardigan-blue-thumb.webp');
 await js(`(async()=>{
  const normal=window.createImageBitmap;
  window.createImageBitmap=f=>f.name==='slow.webp'?new Promise(resolve=>{window.finishOld=()=>normal(f).then(x=>{resolve(x);window.oldDecoded=true;});}):normal(f);
  window.chooseTestPhoto=(element,b,name,type=b.type)=>{const dt=new DataTransfer();dt.items.add(new File([b],name,{type}));element.files=dt.files;element.dispatchEvent(new Event('change',{bubbles:true}));};
  const a=await (await fetch('/assets/samples/garments/sample-garment-sweater-oat-thumb.webp')).blob(), b=await (await fetch(${sample})).blob();
  const input=document.querySelector('[data-photo]');
  chooseTestPhoto(input,a,'slow.webp');chooseTestPhoto(input,b,'front.webp');
 })()`);
 await wait('document.querySelector("#photo-frame img")?.src.startsWith("blob:")');
 const lastFront=await js('document.querySelector("#photo-frame img").src');
 await js('finishOld()');await wait('window.oldDecoded');
 await js('chooseTestPhoto(document.querySelector("[data-photo]"),new Blob(["not an image"]),"failed.webp","image/webp")');
 await wait('document.querySelector(".m10-photo-state.is-error")?.textContent.includes("不能打开这张照片")');
 assert(await js(`(()=>{const text=document.querySelector('.m10-photo-state').textContent;return text.includes('保留上一张')&&text.includes('手动录入')&&!text.includes('decoded');})()`));
 assert.equal(await js('document.querySelector("#photo-frame img").src'),lastFront);
 const zoomWrites=requests.filter(x=>x.endsWith('/api/media')).length;
 await click('[data-action=m10-zoom]');
 await wait('document.querySelector(".m10-zoom-photo img")?.naturalWidth>0');
 assert.equal(await js('document.querySelector(".m10-zoom-photo img").src'),lastFront);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,zoomWrites);
 for(const width of [390,320])if(shouldSnap('m10b-zoom-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m10b-zoom-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('#sheet [data-action=close]');

 const m10MediaBeforeAck=requests.filter(x=>x.endsWith('/api/media')).length;
 await lostCaptureReceipt();await click('[data-action=capture-save]');
 await wait('location.pathname==="/drafts"&&document.querySelector("main").textContent.includes("1 张照片")');await snap('wardrobe-draft');
 const m10Commit=await js('window.lostCaptureDraft');
 const m10AfterAck=await fetch(origin+'/api/records').then(r=>r.json());
 assert.deepEqual(m10AfterAck.drafts.filter(x=>x.id===m10Commit.id),[m10Commit]);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,m10MediaBeforeAck+1);
 assert.equal((await fetch(origin+'/api/records/drafts/'+m10Commit.id)).status,403);
 assert.equal((await fetch(origin+'/api/records/drafts/'+m10Commit.id,{headers:{'x-he-capture-scope':JSON.stringify(['local','other-account',null])}})).status,403);
 const frontDraft=await garmentDraftPhotoLink(m10Commit.id,'photo');
 await open(frontDraft,'录入一件衣服');await wait('document.querySelector("#photo-frame img")?.complete');await snap('wardrobe-resume');await snap('m10-front');
 const firstPhoto=await js('document.querySelector("#photo-frame img").getAttribute("src")');
 assert.deepEqual(Buffer.from(await (await fetch(origin+firstPhoto.replace('/preview','/source'))).arrayBuffer()),Buffer.from(await (await fetch(JSON.parse(sample))).arrayBuffer()));
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));await snap('m10-front-narrow');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('[data-action=capture-slot][data-value=label]');
 await js(`(async()=>{const cv=document.createElement('canvas');cv.width=1618;cv.height=1400;const g=cv.getContext('2d');g.fillStyle='#fbdfaa';g.fillRect(0,0,cv.width,cv.height);g.fillStyle='#3c302a';g.font='104px sans-serif';g.fillText('SYNTHETIC TAG 90cm',70,610);const b=await new Promise(r=>cv.toBlob(r,'image/png'));const dt=new DataTransfer();dt.items.add(new File([b],'tag.png',{type:b.type}));const el=document.querySelector('[data-photo]');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('document.querySelector("#photo-frame img")?.src.startsWith("blob:")');
 await js(`(()=>{const real=window.fetch;window.fetch=async (url,options={})=>{
  if(options.method==='PUT'&&String(url).startsWith('/api/records/drafts/')){
   window.fetch=real;const res=await real(url,options);if(res.ok){
    window.lostCaptureDraft=await res.json();await new Promise(resolve=>{window.finishDroppedCapture=resolve;});
    throw new TypeError('synthetic lost capture receipt with subsequent independent edit');
   }return res;
  }return real(url,options);
 };})()`);
 await click('[data-action=capture-save]');await wait('typeof window.finishDroppedCapture==="function"');
 const m10Prior=await js('window.lostCaptureDraft');assert.equal(m10Prior.id,m10Commit.id);
 await putHome('drafts',m10Prior.id,{...m10Prior,notes:'另一页已补备注'});
 await js('window.finishDroppedCapture();void 0');await wait('document.querySelector("[data-m10-status]").textContent.includes("未覆盖")');
 const m10UploadsAfterConflict=requests.filter(x=>x.endsWith('/api/media')).length;
 assert.match(await js('document.querySelector("#photo-frame img").src'),/^blob:/);
 await click('[data-action=capture-save]');await wait('document.querySelector("[data-m10-status]").textContent.includes("未覆盖")');
 assert.equal(await js('location.pathname'),'/wardrobe/items/new');
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,m10UploadsAfterConflict);
 const m10Later=(await fetch(origin+'/api/records').then(r=>r.json())).drafts.find(x=>x.id===m10Prior.id);
 assert.deepEqual(m10Later,{...m10Prior,_rev:m10Prior._rev+1,notes:'另一页已补备注'});
 await open('/drafts','2 张照片');
 const draftLink=await garmentDraftPhotoLink(m10Later.id,'label');
 await open(draftLink,'录入一件衣服');
 const dims=await js(`(async()=>{const x=document.querySelector("#photo-frame img").getAttribute("src");return await Promise.all([x,x.replace('/preview','/source')].map(async p=>{const f=await fetch(p);return (await createImageBitmap(await f.blob())).width}))})()`);
 assert.deepEqual(dims,[1080,1618]);
 // Photo checking and building are independent manual actions.
 await wait('document.querySelector("[data-action=capture-build]:not([hidden])")?.textContent==="在小屋生成基础贴图"');
 assert(await js('!document.querySelector("[data-auto-build],[data-auto-status]")'));
 await click('[data-action=capture-review]');await wait('location.pathname.startsWith("/tasks/")&&document.querySelector("main").textContent.includes("待确认")',7000);
 const task=await js('location.pathname');await snap('media-task');
 await open('/tasks?status=needs_review&type=photo-check','照片核对');
 await wait('document.querySelector("[data-m47-synced]").textContent.includes("最近同步")');
 assert(await js('document.querySelector(".m47-filters [aria-current=page]").textContent.includes("待确认")'));
 for(const width of [390,320])if(shouldSnap('m47-tasks-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m47-tasks-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const taskAnchor47=await js('document.querySelector(".m47-task").id');
 await click('.m47-task');await wait('location.pathname.startsWith("/tasks/")&&!!document.querySelector(".m13-source")');
 assert.equal(await js('document.querySelector(".m13-back").getAttribute("href")'),'/tasks?status=needs_review&type=photo-check#'+taskAnchor47);
 await click('.m13-back');await wait('location.pathname==="/tasks"&&location.search.includes("photo-check")&&location.hash==="#'+taskAnchor47+'"&&!!document.querySelector(".m47-returned")');
 assert(await js('document.querySelector(".m47-returned").id==='+JSON.stringify(taskAnchor47)+'&&document.querySelector(".m47-returned").getBoundingClientRect().top<innerHeight'));
 await snap('media-tasks');
 await open('/tasks?status=failed&type=photo-check','这里没有对应的任务');
 assert(await js('!document.querySelector(".m47-task")'));
 await open('/settings/assets','原图与预览分开保存');await click('[data-action=media-asset]');await wait('document.querySelector("dialog").textContent.includes("删除会影响")');await snap('media-assets');
 await open('/settings/assets?type=all&manage=1','查看清理范围');
 assert(await js('document.querySelector(".m46-tabs [aria-current=page]").textContent==="全部"'));
 assert(await js('document.querySelector("[data-m46-count]").textContent.includes("0 / 12")&&document.querySelector(".m46-cleanup [type=submit]").disabled'));
 await click('.m46-photos input[name=asset]');
 assert(await js('document.querySelector("[data-m46-count]").textContent.includes("1 / 12")&&!document.querySelector(".m46-cleanup [type=submit]").disabled'));
 await click('.m46-photos input[name=asset]');
 assert(await js('document.querySelector(".m46-cleanup [type=submit]").disabled'));
 await click('.m46-photos input[name=asset]');
 for(const width of [390,320])if(shouldSnap('m46-assets-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m46-assets-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js('document.querySelector("[data-form=media-cleanup-review]").requestSubmit()');
 await wait('document.querySelector("dialog").open&&document.querySelector("dialog").textContent.includes("将删除 1 份原图和预览")');
 assert(await js('!!document.querySelector("dialog form input[name=confirmed][required]")'));
 await click('#sheet [data-action=close]');

 // A synthetic image has a real, explicitly confirmed cleanup while its response is lost.
 const cleanupJpeg=Buffer.from((await js(`(()=>{const c=document.createElement('canvas');c.width=47;c.height=35;const x=c.getContext('2d');x.fillStyle='#558899';x.fillRect(0,0,47,35);return c.toDataURL('image/jpeg');})()`)).split(',')[1],'base64');
 const cleanupHeader=Buffer.alloc(4);cleanupHeader.writeUInt32BE(cleanupJpeg.length);
 const cleanupUpload=await fetch(origin+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([cleanupHeader,cleanupJpeg,cleanupJpeg])});
 assert.equal(cleanupUpload.status,200);
 const cleanupPhoto=await cleanupUpload.json(),cleanupRecord=origin+'/api/records/garments/cleanup-photo-fixture';
 const cleanupRow={name:'合成清理验证',category:'上装',fit:'合身',care:'可穿',photo:cleanupPhoto.preview};
 assert.equal((await fetch(cleanupRecord,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(cleanupRow)})).status,200);
 for(const path of ['/api/media','/api/records'])assert.equal((await fetch(origin+path,{headers:{'x-he-cleanup-scope':JSON.stringify(['unrelated-account','unrelated-household'])}})).status,403);
 await open('/settings/assets?manage=1','合成清理验证');
 const cleanupCheckbox='.m46-photos input[value="'+cleanupPhoto.id+'"]';
 await click(cleanupCheckbox);await click('[data-form=media-cleanup-review] [type=submit]');
 await wait('document.querySelector("dialog").open&&!!document.querySelector("dialog [name=confirmed]")');
 assert(await js('document.querySelector("dialog").textContent.includes("合成清理验证")'));
 await js(`(()=>{const real=window.fetch.bind(window);window.m46Calls=0;window.fetch=async(url,opts)=>{
  if(url==='/api/media/batch-remove'&&opts?.method==='POST'){
   window.m46Calls++;const response=await real(url,opts);window.m46Receipt={status:response.status,result:await response.json()};throw new TypeError('synthetic lost cleanup receipt');
  }return real(url,opts);
 };})()`);
 await click('dialog [name=confirmed]');await click('dialog [type=submit]');
 await wait('document.querySelector("#notice").textContent.includes("所选照片已不在列表，未再次提交清理")');
 assert.equal(await js('window.m46Calls'),1);
 assert.deepEqual(await js('window.m46Receipt'),{status:200,result:{removed:1}});
 assert(await js('!document.querySelector('+JSON.stringify(cleanupCheckbox)+')'));
 const checked=await js('import("/app/store.mjs").then(s=>s.one("garments","cleanup-photo-fixture"))');
 assert.deepEqual([checked.name,checked.photo,checked._rev],['合成清理验证',null,2]);
 for(const url of [cleanupPhoto.preview,cleanupPhoto.preview.replace('/preview','/source')])assert.equal((await fetch(origin+url)).status,404);
 assert.equal((await fetch(cleanupRecord,{method:'DELETE',headers:{'if-match':'"2"'}})).status,200);

 await open(task,'请手动确认');await click('a[href*="/wardrobe/drafts/"]');await wait('!!document.querySelector("[data-form=garment]")');
 await fill('[name=name]','续拍卫衣');await fill('[name=category]','上装');await fill('[name=season]','春秋');
 await fill('[name=fit]','合身');await fill('[name=care]','可穿');await js('document.querySelector("[data-form=garment]").requestSubmit()');
 await wait('document.querySelector("h1").textContent.includes("衣物详情")&&document.querySelector("main").textContent.includes("续拍卫衣")');
 const wornId=await js('location.pathname.split("/").pop()');
 await open('/wear-logs/new?ids='+wornId,'记录今天的穿着');await js('document.querySelector("input[name=laundry]").click()');await snap('wardrobe-wear');
 await js(`(()=>{
  const real=window.fetch.bind(window);
  window.fetch=(url,opts)=>typeof url==='string'&&url.startsWith('/api/records/wear/')&&opts?.method==='PUT'?
   new Promise(resolve=>{window.m17Release=()=>{window.fetch=real;resolve(real(url,opts));};}):real(url,opts);
 })()`);
 await submit();await wait('typeof window.m17Release==="function"');
 assert(await js('document.querySelector("[data-form=wear]").getAttribute("aria-busy")==="true"&&document.querySelector("[name=notes]").disabled&&document.querySelector("[name=laundry]").disabled'));
 await js('window.m17Release();window.m17Release=null;void 0');
 await wait('location.pathname==="/wear-logs"');
 await open('/wardrobe/items/'+wornId,'衣物详情');await wait('document.querySelector("main").textContent.includes("待洗")');
 const washable=(await (await fetch(origin+'/api/records')).json()).garments.find(g=>g.id===wornId);
 await putHome('garments',wornId,{...washable,care:'可穿'});

 const m18Date=n=>new Date(Date.parse(beijingDay)+n*86400000).toISOString().slice(0,10);
 const m18Rows=async()=> (await (await fetch(origin+'/api/records')).json()).weather;
 const m18Change=(name,value)=>js(`(()=>{const e=document.querySelector('[name='+${JSON.stringify(name)}+']');e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(e.name==='city'?'input':'change',{bubbles:true}));})()`);
 await putHome('weather','home',{date:m18Date(-1),recordedAt:m18Date(-1)+'T01:00:00Z',city:'杭州',temp:6,space:'室外',rain:'heavy',activity:'日常',minutes:60});
 const m18Old=(await m18Rows())[0];
 await open('/weather','历史／缓存条件');
 assert.equal(await js('document.querySelector("[name=temp]").value'),'');
 assert.equal(await js('document.querySelector("[name=rain]").value'),'unknown');
 await fill('[name=minutes]','90');await submit();
 assert.deepEqual((await m18Rows())[0],m18Old);
 await open('/today','今日穿搭');
 assert(!await js('document.querySelector(".today-weather").textContent.includes("历史")'));
 await open('/weather?example=1','演示天气来源');
 assert.equal(await js('document.querySelectorAll(".m18-hours>div").length'),4);
 assert(await js('document.querySelector(".m18-fields").disabled&&!document.querySelector(".weather-suggestion")'));
 await nap(150);await snap('weather-example-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await open('/weather?example=1','演示天气来源');assert(await js('document.documentElement.scrollWidth<=innerWidth'));
 await nap(150);await snap('weather-example-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/weather','天气与出行');
 await snap('weather-cache-390');
 await click('[data-action=weather-city]');assert(await js('document.activeElement.name==="city"'));
 await m18Change('city','杭州');await fill('[name=temp]','16');await fill('[name=rain]','light');
 await m18Change('date',m18Date(1));assert.equal(await js('document.querySelector("[name=temp]").value'),'');
 await fill('[name=temp]','25');await m18Change('date',beijingDay);
 assert.equal(await js('document.querySelector("[name=temp]").value'),'');
 assert.equal(await js('document.querySelector("[name=rain]").value'),'unknown');
 await fill('[name=temp]','16');await fill('[name=rain]','light');
 await js(`(()=>{
  const real=window.fetch.bind(window);
  window.fetch=(url,opts)=>url==='/api/records/weather/home'&&opts?.method==='PUT'?
   new Promise(resolve=>{window.m18Fail=()=>{
    window.fetch=real;resolve(new Response(JSON.stringify({error:'合成天气回执暂不可用'}),{status:503,headers:{'content-type':'application/json'}}));
   };}):real(url,opts);
 })()`);
 await submit();await wait('typeof window.m18Fail==="function"');
 assert(await js('document.querySelector("[data-form=weather]").getAttribute("aria-busy")==="true"&&document.querySelector("[name=temp]").disabled&&document.querySelector("[data-m18-status]").textContent.includes("正在保存")'));
 await click('[data-m18-mode=plan]');assert(await js('!location.search.includes("plan=1")'));
 await js('window.m18Fail();window.m18Fail=null;void 0');
 await wait('!document.querySelector("[data-form=weather]").hasAttribute("aria-busy")&&document.querySelector("[data-m18-status]").textContent.includes("本页输入仍保留")');
 assert(await js('!document.querySelector("[name=temp]").disabled&&document.querySelector("[name=temp]").value==="16"&&document.querySelector("[name=rain]").value==="light"'));
 assert.deepEqual((await m18Rows())[0],m18Old);
 await submit();
 await wait('document.querySelector("main").textContent.includes("从衣柜选这套")&&document.querySelector("main").textContent.includes("手动输入")');await snap('weather-suggestion');await js('document.querySelector(".weather-suggestion").scrollIntoView({block:"start"})');await snap('weather-choices');
 await click('.m18-outing [name=space][value="室内"]');
 assert(await js(`(()=>{const f=document.querySelector('.m18-form'),s=document.querySelector('.weather-suggestion');
  return !s.hidden&&s.querySelector('[data-m18-saved-advice]').textContent.includes('旧建议')&&!s.querySelector('[data-m18-saved-advice]').hidden&&
   [...s.querySelectorAll('.m18-advice-action')].every(n=>!n.getClientRects().length)&&f.elements.temp.value==='16'&&f.elements.rain.value==='light';})()`));
 await click('.weather-suggestion a[href*=source]');
 assert.equal(await js('location.pathname'),'/weather');
 await click('.m18-outing [name=space][value="室外"]');
 assert(await js("document.querySelector('[data-m18-saved-advice]').hidden&&!document.querySelector('.weather-suggestion a[href*=source]').hidden"));
 await click('[data-action=weather-pick][data-value="上装"]');await wait('document.querySelector("dialog").open');
 await click('[data-action=weather-choice]');await wait('location.search.includes("pick=")&&!document.querySelector("dialog").open');
 await click('a[href*="source=weather"]');await wait('!!document.querySelector("form[data-form=outfit]")');await fill('[name=name]','手填天气试搭');await submit();
 await wait('document.querySelector("main").textContent.includes("原搭配条件")');
 const m18Actual=(await m18Rows()).find(x=>x.id==='home');
 assert.equal(m18Actual.date,beijingDay);assert.equal(m18Actual.temp,16);assert.equal(m18Actual.source,'manual');
 await open('/weather','手动输入');
 for(const width of [390,320])if(shouldSnap('m18b-weather-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight&&i.getBoundingClientRect().bottom>0).every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m18b-weather-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await m18Change('period','afternoon');
 assert(await js('!document.querySelector("[name=temp]").value&&document.querySelector("[name=rain]").value==="unknown"&&document.querySelector("[data-m18-status]").textContent.includes("时段")&&document.querySelector(".weather-suggestion").hidden'));
 await js('document.querySelector("[data-form=weather]").requestSubmit()');
 assert.deepEqual((await m18Rows()).find(x=>x.id==='home'),m18Actual);
 await snap('m18c-period-reset-390');
 await fill('.m18-form [name=temp]','33');await js('window.m18OriginalConfirm=window.confirm;window.confirm=()=>false;void 0');
 await click('[data-m18-mode=today]');
 assert.equal(await js('document.querySelector(".m18-form [name=temp]").value'),'33');
 await click('[data-m18-mode=plan]');
 assert.equal(await js('new URLSearchParams(location.search).get("plan")'),null);
 assert.equal(await js('document.querySelector(".m18-form [name=temp]").value'),'33');
 assert.deepEqual((await m18Rows()).find(x=>x.id==='home'),m18Actual);
 await js('window.confirm=()=>true');await click('[data-m18-mode=plan]');await wait('location.search.includes("plan=1")&&document.querySelector("[data-m18-mode=plan][aria-current=page]")');
 await js('window.confirm=window.m18OriginalConfirm;delete window.m18OriginalConfirm;void 0');
 await m18Change('period','evening');await fill('[name=temp]','24');await fill('[name=rain]','no');await submit();
 await wait('location.search.includes("plan=1")&&!!document.querySelector(".weather-suggestion")');
 assert(await js('!document.querySelector(".weather-suggestion a[href*=wear-logs]")'));
 assert.deepEqual((await m18Rows()).find(x=>x.id==='home'),m18Actual);
 const m18Plan=(await m18Rows()).find(x=>x.id==='plan');
 assert.equal(m18Plan.date,m18Date(1));assert.equal(m18Plan.kind,'assumption');assert.equal(m18Plan.period,'evening');
 assert(await js('document.querySelector(".m18-hero").textContent.includes("晚上")'));
 const m18Link=await js('document.querySelector(".weather-suggestion a[href*=source]").getAttribute("href")');
 await putHome('weather','plan',{...m18Plan,temp:26});
 await open(m18Link,'天气推荐来源将在保存时一起记录');
 await fill('[name=name]','不应绑定新天气');await submit();
 await wait('document.querySelector("[data-m15-status]")?.textContent.includes("天气条件已变化")');
 await open('/weather?plan=1','未来计划假设');await click('.weather-suggestion a[href*=source]');
 await wait('!!document.querySelector("form[data-form=outfit]")');await fill('[name=name]','未来出行试搭');await submit();
 await wait('document.querySelector(".m16-weather")?.textContent.includes("计划假设")');
 await open('/today','今日穿搭');await wait('document.querySelector(".today-weather").textContent.includes("0℃")');
 await click('.today-weather');await wait('document.querySelectorAll(".now-hours li").length===24 && !!document.querySelector(".now-outfit")');
 assert(await js('document.querySelector(".now-outfit").textContent.includes("防水")'));
 const m19Put=async(kind,id,row)=>{
  const r=await fetch(reminderOrigin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(row)});
  assert.equal(r.status,200,await r.text());
 };
 const m19Read=async()=>await fetch(reminderOrigin+'/api/records').then(r=>r.json());
 const m19Fit={category:'上装',fit:'合身',care:'可穿',name:'已到期条纹上衣',fitCheckedAt:m18Date(-70)};
 const m19Sock={category:'鞋袜',fit:'合身',care:'可穿',name:'可穿袜'};
 await Promise.all([
  m19Put('settings','home',{demo:false,thresholds:{'鞋袜':3,'外套':1},fitReviewDays:60}),
  m19Put('garments','m19-fit-due',m19Fit),
  m19Put('garments','m19-fit-tag',{...m19Fit,fit:'待复查',fitCheckedAt:beijingDay,name:'手动待复查上衣'}),
  m19Put('garments','m19-fit-new',{...m19Fit,fitCheckedAt:beijingDay,name:'刚核实上衣'}),
  ...['可穿','可穿','待洗','晾晒','晾晒'].map((care,i)=>m19Put('garments','m19-sock-'+i,{...m19Sock,care,name:'合成袜 '+i})),
  m19Put('garments','m19-archive',{...m19Sock,archived:true,care:'待洗',name:'归档不应出现'}),
 ]);
 const m19Link=k=>'[data-alert-id='+k+'] .m19-related';
 const m19Open=k=>click('[data-alert-id='+k+']>summary');
 await open('/reminders','暂时不够穿',reminderOrigin);
 await wait('document.querySelectorAll("[data-alert-card]").length===3');
 await nap(125);await snap('reminders-m19-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await open('/reminders','暂时不够穿',reminderOrigin);assert(await js('document.documentElement.scrollWidth<=innerWidth'));
 await nap(125);await snap('reminders-m19-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/reminders?type=size&status=open','上装尺码待复查',reminderOrigin);
 assert.equal(await js('document.querySelectorAll("[data-alert-card]").length'),1);
 await click(m19Link('fit-0'));await wait('location.pathname==="/wardrobe/items"&&!!document.querySelector("[data-alert-scope]")');
 const rowLabels=()=>js('Array.from(document.querySelectorAll(".m09-row h3"),x=>x.textContent).sort()');
 assert.deepEqual(await rowLabels(),['已到期条纹上衣','手动待复查上衣'].sort());
 await click('.m09-title a[aria-label=返回提醒中心]');await wait('location.pathname==="/reminders"&&new URL(location.href).searchParams.get("status")==="open"&&new URL(location.href).searchParams.get("type")==="size"');
 if(!await js('!!document.querySelector("[data-alert-id=fit-0][open]")'))await m19Open('fit-0');
 await wait('!!document.querySelector("[data-alert-id=fit-0][open]")&&document.querySelector(".m19-done").dataset.value==="fit-0"');
 await click('.m19-done');
 await wait('!document.querySelector("[data-alert-id=fit-0]")&&document.querySelector("#notice").textContent.includes("已标记")');
 const completedM19=await m19Read();
 assert.equal(completedM19.garments.find(g=>g.id==='m19-fit-due').fit,'合身');
 assert.equal(completedM19.reminders.find(g=>g.id==='fit-0').state,'done');
 await open('/reminders?status=done','上装尺码待复查',reminderOrigin);
 assert.equal(await js('document.querySelector("[data-alert-id=fit-0]").dataset.alertState'),'done');
 await click('[data-action=alert-clear]');await wait('document.querySelector("[data-alert-card]")==null');
 await open('/reminders?type=laundry&status=pending','暂时不够穿',reminderOrigin);
 await click(m19Link('temporary-4'));await wait('!!document.querySelector("[data-alert-scope]")');
 assert.deepEqual(await rowLabels(),['合成袜 2','合成袜 3','合成袜 4']);
 await click('.m09-title a.primary');await wait('!!document.querySelector("[data-form=garment-batch]")');
 assert.equal(await js('document.querySelectorAll("[name=selected]").length'),3);
 await click('.m09-title a[aria-label=返回提醒中心]');
 await wait('location.pathname==="/reminders"&&new URL(location.href).searchParams.get("status")==="open"&&new URL(location.href).searchParams.get("type")==="laundry"');
 await snap('m19d-return-filter-390');
 await open('/reminders?type=laundry','暂时不够穿',reminderOrigin);
 await click('[data-action=alert-snooze]');await wait('document.querySelector("dialog[open] .m19-postpone")');
 for(const width of [390,320])if(shouldSnap('m19b-snooze-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m19b-snooze-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 assert.equal(((await m19Read()).reminders||[]).length,0);
 await click('[data-action=alert-snooze-confirm][data-value$=":3"]');await wait('document.querySelector("[data-alert-card]")?.dataset.alertState==="snoozed"');
 const m19Snoozed=(await m19Read()).reminders.find(x=>x.id==='temporary-4');
 assert.equal(m19Snoozed.until,m18Date(3));
 await open('/weather','天气与出行',reminderOrigin);
 await click('[data-action=weather-city]');await m18Change('city','合成小屋城市');
 await fill('[name=temp]','19');await fill('[name=rain]','no');await submit();
 await wait('(()=>{const h=document.querySelector(".m18-hero");return h?.textContent.includes("合成小屋城市")&&h.textContent.includes("非实时预报")&&h.querySelector(".m18-temp strong")?.textContent.trim()==="19°C"})()');
 assert.equal((await m19Read()).settings.find(x=>x.id==='home').city,'合成小屋城市');
 await open('/reminders?status=snoozed','暂时不够穿',reminderOrigin);
 assert.equal(await js('document.querySelector("[data-alert-id=temporary-4]").dataset.alertState'),'snoozed');
 assert.deepEqual((await m19Read()).reminders.find(x=>x.id==='temporary-4'),m19Snoozed);
 await snap('m19c-snooze-preserved-390');
 await open('/wardrobe/items/m19-sock-3/edit','确认这件衣服',reminderOrigin);
 await fill('#m11-editor [name=notes]','只补一个备注，不改合身或洗护');
 await click('#m11-editor .m11-confirm');
 await wait('location.pathname==="/wardrobe/items/m19-sock-3"');
 const sameCondition=(await m19Read()).garments.find(x=>x.id==='m19-sock-3');
 assert.equal(sameCondition.notes,'只补一个备注，不改合身或洗护');
 assert.equal(sameCondition.care,'晾晒');
 await open('/reminders?status=snoozed','暂时不够穿',reminderOrigin);
 assert(await js('document.querySelector("[data-alert-id=temporary-4]").dataset.alertState==="snoozed"'));
 assert.deepEqual((await m19Read()).reminders.find(x=>x.id==='temporary-4'),m19Snoozed);

 await click('[data-action=alert-clear]');await wait('document.querySelector("[data-alert-card]")==null');
 await open('/reminders?type=laundry','暂时不够穿',reminderOrigin);
 await m19Put('garments','m19-sock-3',{...m19Sock,name:'洗好一件',care:'可穿'});
 await click('[data-action=alert-snooze]');await click('[data-action=alert-snooze-confirm][data-value$=":1"]');await wait('document.querySelector("[data-alert-card]")==null');
 assert.equal(((await m19Read()).reminders||[]).length,0);
 await open('/wardrobe/items?alert=temporary-4&batch=1','这个提醒已解决',reminderOrigin);
 assert.deepEqual(await rowLabels(),[]);
 await m19Put('garments','m19-sock-3',{...m19Sock,name:'恢复原起点',care:'晾晒'});
 await open('/reminders?type=laundry','暂时不够穿',reminderOrigin);
 await click('.m19-done');await wait('document.querySelector("[data-alert-card]")?.dataset.alertState==="done"');
 await m19Put('garments','m19-sock-3',{...m19Sock,name:'洗好一件',care:'可穿'});
 await open('/reminders?type=laundry','当前没有这类提醒',reminderOrigin);
 await m19Put('garments','m19-sock-3',{...m19Sock,name:'恢复原起点',care:'晾晒'});
 await open('/reminders?type=laundry&status=open','暂时不够穿',reminderOrigin);
 assert.equal(await js('document.querySelector("[data-alert-card]").dataset.alertState'),'pending');
 // M20: distinct physical copies, expanded set, and transparent statuses.
 const art20=n=>'/assets/samples/books/sample-book-'+n+'-thumb.webp';
 const a20={name:'小鲸去散步',author:'蓝鲸作者',tag:'语言',isbn:'9787302164340',readingStatus:'常读',inventoryStatus:'在家',photo:art20('ocean-whale')};
 const b20={name:'晚安小月亮',author:'月亮作者',tag:'语言',isbn:'9787302164340',readingStatus:'未读',inventoryStatus:'借出',photo:art20('moon-boat')};
 for(const [id,row] of [['m20-archive',{name:'曾经一本',archived:true}],['m20-child',{name:'真实关联单册',tag:'认知'}],['m20-set',{name:'森林朋友套装',tag:'认知',format:'set',setCount:4,photo:art20('forest-music'),members:[{bookId:'m20-child'},{bookId:'m20-child'},{bookId:'m20-archive'},{name:'只登记的册目'}]}],['m20-b',b20],['m20-a',a20]]){
  await m19Put('books',id,row);await nap(4);
 }
 await open('/books','图书管理',reminderOrigin);
 await wait('document.querySelectorAll("[data-book-row]").length===3');
 assert(await js('document.querySelector(".m20-help").textContent.includes("3 册已登记 · 1 套装")'));
 assert.equal(await js('document.querySelector("[data-book-row=m20-child]")'),null);
 await nap(140);await snap('books-m20-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await open('/books','森林朋友套装',reminderOrigin);
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await nap(140);await snap('books-m20-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m20-members summary');
 assert.equal(await js('document.querySelectorAll(".m20-members li").length'),3);
 assert(await js('document.querySelector(".m20-members").textContent.includes("曾经持有")'));
 await fill('[name=q]','978-7-302-16434-0');await submit();await wait('document.querySelectorAll("[data-book-row]").length===2');
 await open('/books?theme=语言&inventoryStatus=借出','晚安小月亮',reminderOrigin);
 await click('[data-book-row=m20-b] .m20-row');await wait('!!document.querySelector("[data-form=book-custody]")');
 await click('.m24-head a:first-child');await wait('location.pathname==="/books"&&location.hash==="#book-row-m20-b"&&!!document.getElementById(location.hash.slice(1))');
 assert(await js('(()=>{const r=document.getElementById(location.hash.slice(1)).getBoundingClientRect();return r.top<innerHeight&&r.bottom>0})()'));
 await click('[data-book-row=m20-b] .m20-row');await wait('!!document.querySelector("[data-form=book-custody]")');
 await js('document.querySelector("[data-form=book-custody]").closest("details").open=true');await fill('[name=loanNote]','已取回');await submit();await wait('document.querySelector("[data-form=book-custody] h2")?.textContent==="登记借出"');
 const read20=async id=>(await m19Read()).books.find(b=>b.id===id);
 assert.equal((await read20('m20-b')).readingStatus,'未读');
 assert.equal((await read20('m20-b')).returnNote,'已取回');
 await click('a[href^="/books?theme="]');await wait('location.search.includes("inventoryStatus=") && document.querySelector("main").textContent.includes("没有匹配")');
 await open('/books?theme=语言&batch=1','批量操作',reminderOrigin);
 assert(await js('document.querySelector("[data-form=book-batch] button[type=submit]").disabled'));
 await click('[name=selectedBook][value=m20-a]');await click('[name=selectedBook][value=m20-b]');
 assert(await js('document.querySelector("[data-book-selection]").textContent==="已选 2 项 · 本页"'));
 await m19Put('books','m20-a',{...a20,notes:'另一浏览器的新备注'});
 await fill('[name=bookOperation]','store');await js('document.querySelector("[data-form=book-batch]").requestSubmit()');await wait('document.querySelector("dialog").textContent.includes("1 本未更新")');
 assert.equal((await read20('m20-a')).notes,'另一浏览器的新备注');
 const successfulBook20=await read20('m20-b');
 assert.equal(successfulBook20.inventoryStatus,'暂收起');
 assert.equal(successfulBook20.readingStatus,'未读');
 assert.deepEqual(await js('[...document.querySelectorAll("[name=selectedBook]:checked")].map(x=>x.value)'),['m20-a']);
 assert.equal(await js('document.querySelector("[name=bookOperation]").value'),'store');
 assert.equal(await js('document.querySelector("[data-book-selection]").textContent'),'已选 1 项 · 本页');
 await snap('m20c-book-batch-retry-390');
 await click('dialog [data-action=close]');
 await click('[data-form=book-batch] button[type=submit]');
 await wait('document.querySelector("[data-book-selection]").textContent==="已选 0 项 · 本页"');
 assert.equal((await read20('m20-a')).inventoryStatus,'暂收起');
 assert.equal((await read20('m20-a')).notes,'另一浏览器的新备注');
 assert.equal((await read20('m20-b'))._rev,successfulBook20._rev);
 await open('/books?inventoryStatus=暂收起&batch=1','晚安小月亮',reminderOrigin);
 await js('window.confirm=()=>true');await click('[name=selectedBook][value=m20-b]');await fill('[name=bookOperation]','archive');await js('document.querySelector("[data-form=book-batch]").requestSubmit()');
 await wait('!document.querySelector("[data-book-row=m20-b]")&&!!document.querySelector("[data-book-row=m20-a]")');
 await open('/books?inventoryStatus=曾经持有','晚安小月亮',reminderOrigin);
 assert.equal((await read20('m20-b')).archived,true);
 await open('/settings/preferences','偏好与提醒');await js('document.querySelector("#inventory").open=true');await snap('inventory-preferences');
 await fill('[name=city]','杭州');await fill('[name=activity]','户外散步');await fill('[name=readingLanguage]','中文');await fill('[name=readingTheme]','认知');
 await fill('[name=threshold_0]','');
 await submit();await wait('location.pathname==="/settings"');
 await open('/settings/preferences?tab=outfit','穿衣与天气');
 assert(await js('document.querySelector("#weather-profile").open&&!document.querySelector("#inventory").open&&document.querySelector("[name=city]").value==="杭州"&&document.querySelector("[name=threshold_0]").value===""'));
 for(const width of [390,320])if(shouldSnap('m43-preferences-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m43-preferences-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/settings/preferences?tab=display','显示与无障碍');
 const sharedPrefsCalls43=requests.filter(u=>u.endsWith('/api/records/child/preferences')).length;
 await fill('[name=displayScale]','large');
 await js('document.querySelector("[name=displayScale]").dispatchEvent(new Event("change",{bubbles:true}));window.confirm=()=>false;void 0');
 await click('.m43-head a');assert(await js('location.pathname==="/settings/preferences"&&document.documentElement.dataset.scale==="large"'));
 await submit();await wait('location.pathname==="/settings"&&document.documentElement.dataset.scale==="large"');
 assert.equal(requests.filter(u=>u.endsWith('/api/records/child/preferences')).length,sharedPrefsCalls43);
 await open('/settings/preferences?tab=display','显示与无障碍');
 // Keep this form stale while a second writer on the same device stores the other display field.
 await js(`(async()=>{const account=(await (await fetch('/api/family/session')).json()).account;
  const m=await import('/app/device-display.mjs');m.saveDeviceDisplay(account.id,{displayScale:'large',motion:'reduce'});})()`);
 await fill('[name=displayScale]','normal');await submit();
 await wait('location.pathname==="/settings"&&document.documentElement.dataset.scale==="normal"&&document.documentElement.dataset.motion==="reduce"');
 assert.equal(requests.filter(u=>u.endsWith('/api/records/child/preferences')).length,sharedPrefsCalls43);
 await js(`(async()=>{const account=(await (await fetch('/api/family/session')).json()).account;
  const m=await import('/app/device-display.mjs');m.saveDeviceDisplay(account.id,{displayScale:'normal',motion:'normal'});})()`);
 await open('/settings/privacy','当前服务商：未配置');
 assert(await js('document.querySelectorAll(".m44-grants input[role=switch]").length===3&&[...document.querySelectorAll(".m44-grants input")].every(x=>x.disabled&&!x.checked)'));
 await click('.m44-grant details summary');
 assert(await js('document.querySelector(".m44-grant details").open&&document.querySelector(".m44-grant dl").textContent.includes("未配置")'));
 await click('.m44-grant details summary');
 const manualPrivacyUploads=requests.filter(x=>x.endsWith('/api/media')).length;
 await click('.m44-grant:nth-child(2) summary');await click('.m44-grant:nth-child(2) .m44-alternate');
 await wait('location.pathname==="/books/new"&&!!document.querySelector("[data-action=capture-slot][data-value=isbn]")');
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,manualPrivacyUploads);
 await open('/settings/privacy','当前服务商：未配置');
 for(const width of [390,320])if(shouldSnap('m44-privacy-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m44-privacy-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 // A legacy inventory row can still carry the old draft kind. The edit detour must update that row.
 await putHome('garments',wornId,{...washable,care:'可穿',kind:'garments'});
 await putHome('purchases','m10-linked',{garmentId:wornId,name:'原购买备注',category:'衣物',amount:null,gift:true,date:'2024-04-01'});
 const beforeRetake=await (await fetch(origin+'/api/records')).json();
 await open('/wardrobe/items/new?draftId='+wornId,'这件衣物或草稿已不存在');
 assert.equal(await js('document.querySelectorAll("[data-photo]").length'),0);
 await open('/wardrobe/items/'+wornId+'/edit?from=list&season=春秋&page=2&side=back','确认这件衣服');
 assert(await js('Array.from(document.querySelectorAll(".m11-fold summary")).some(x=>x.textContent.includes("购买信息")&&x.textContent.includes("礼物"))'));
 await fill('[name=material]','合成纯棉草稿');
 await click('a[data-editor-retake][href*="slot=back"]');await wait('document.querySelector("h1").textContent==="给衣物补拍"');
 assert.equal(await js('document.querySelector(".m10-steps [aria-pressed=true]").dataset.value'),'back');
 const backPhoto=JSON.stringify(origin+'/assets/samples/garments/sample-garment-cardigan-blue-back-thumb.webp');
 await js(`(async()=>{const b=await (await fetch(${backPhoto})).blob();const dt=new DataTransfer();dt.items.add(new File([b],'back.webp',{type:b.type}));const el=document.querySelector('[data-photo]');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('document.querySelector("#photo-frame img")?.src.startsWith("blob:")');
 const retakeMediaWrites=requests.filter(x=>x.endsWith('/api/media')).length;
 await js(`(()=>{const real=window.fetch.bind(window);window.retakeWrites=0;window.fetch=async(url,opts)=>{
  if(url===${JSON.stringify('/api/records/garments/'+wornId)}&&opts?.method==='PUT'){
   window.retakeWrites++;if(window.retakeWrites===1){
    const result=await real(url,opts);window.retakeCommitted=result.ok?await result.json():null;
    await new Promise(r=>window.releaseRetake=r);throw new TypeError('synthetic lost inventory retake receipt');
   }
  }return real(url,opts);
 };})()`);
 await click('[data-action=capture-review]');
 await wait('typeof window.releaseRetake==="function"');
 assert(await js(`[...document.querySelectorAll('.m10-main [data-photo],.m10-main [data-action=capture-slot],[data-action=capture-review]')].every(x=>x.disabled)`));
 const pendingBack=await js('document.querySelector("#photo-frame img").src');
 await js(`(()=>{const cv=document.createElement('canvas');cv.width=20;cv.height=20;const d=new DataTransfer();
  d.items.add(new File(['synthetic late file'],'late-pick.webp',{type:'image/webp'}));const el=document.querySelector('[data-photo]');
  el.files=d.files;el.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('[data-value=label][data-action=capture-slot]').click();
 })()`);
 assert.equal(await js('document.querySelector("#photo-frame img").src'),pendingBack);
 assert.equal(await js('document.querySelector(".m10-steps [aria-pressed=true]").dataset.value'),'back');
 await js('window.releaseRetake();void 0');
 await wait('!!document.querySelector("[data-form=garment]")');
 assert.equal(await js('window.retakeWrites'),1);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,retakeMediaWrites+1);
 assert.equal(await js('new URLSearchParams(location.search).get("page")'),'2');
 assert.equal(await js('new URLSearchParams(location.search).get("side")'),'back');
 const afterRetake=await (await fetch(origin+'/api/records')).json(),original=afterRetake.garments.find(g=>g.id===wornId);
 assert.equal(original.photo,firstPhoto);assert(original.back?.startsWith('/api/media/'));
 assert.deepEqual(original,await js('window.retakeCommitted'));
 assert.equal(original._rev,beforeRetake.garments.find(g=>g.id===wornId)._rev+1);
 assert.equal(afterRetake.garments.length,beforeRetake.garments.length);
 assert.deepEqual(afterRetake.drafts,beforeRetake.drafts);
 assert.deepEqual(afterRetake.purchases,beforeRetake.purchases);
 assert.equal(await js('document.querySelector("[name=material]").value'),'合成纯棉草稿');
 const m11ZoomWrites=requests.filter(x=>x.endsWith('/api/media')).length;
 await click('[data-action=m11-zoom][data-value=back]');
 await wait('document.querySelector(".m10-zoom-photo img")?.naturalWidth>0');
 assert.equal(await js('document.querySelector(".m10-zoom-photo img").getAttribute("src")'),original.back);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,m11ZoomWrites);
 for(const width of [390,320])if(shouldSnap('m11b-editor-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m11b-editor-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await click('#sheet [data-action=close]');
 assert.equal(await js('document.querySelector("[name=material]").value'),'合成纯棉草稿');

 await click('button[form=m11-editor][value=draft]');await wait('document.querySelector(".m11-editor-status").textContent.includes("草稿已保存")');
 await open('/wardrobe/items/'+wornId+'/edit?from=list&season=春秋&page=2&side=back','确认这件衣服');
 assert.equal(await js('document.querySelector("[name=material]").value'),'合成纯棉草稿');
 const persisted=(await (await fetch(origin+'/api/records')).json());
 assert.equal(persisted.garments.find(g=>g.id===wornId).material,original.material);
 assert.deepEqual(persisted.purchases,beforeRetake.purchases);
 await putHome('garments',wornId,{...original,pattern:'另一页已补充'});
 await submit();await wait('!!document.querySelector("[data-action=m11-review]")');
 const afterConflict=(await (await fetch(origin+'/api/records')).json()).garments.find(g=>g.id===wornId);
 assert.equal(afterConflict.pattern,'另一页已补充');
 assert.equal(afterConflict.material,original.material);
 assert.equal(await js('document.querySelector("[name=material]").value'),'合成纯棉草稿');
 await click('[data-action=m11-review]');await wait('document.querySelector(".m11-editor-status").textContent.includes("已载入最新记录")');
 assert.equal(await js('document.querySelector("[name=pattern]").value'),'另一页已补充');
 await submit();await wait('document.querySelector("h1").textContent==="衣物详情"');
 const afterReview=(await (await fetch(origin+'/api/records')).json());
 assert.equal(afterReview.garments.find(g=>g.id===wornId).material,'合成纯棉草稿');
 assert.equal(afterReview.garments.find(g=>g.id===wornId).pattern,'另一页已补充');
 assert.equal(afterReview.garments.find(g=>g.id===wornId).back,original.back);
 assert.deepEqual(afterReview.drafts,beforeRetake.drafts);
 assert.deepEqual(afterReview.purchases,beforeRetake.purchases);
 await open('/wardrobe/items/'+wornId+'/edit?from=list&season=春秋&page=2&side=back','确认这件衣服');
 await js('document.querySelector("button[value=purchase]").closest("details").open=true');
 await click('button[value=purchase]');await wait('location.pathname==="/spending/purchases/m10-linked/edit"');
 assert.equal(await js('document.querySelector("[name=source]").value'),'礼物');
 await submit();await wait('!!document.querySelector("#m11-editor")');
 assert.equal(await js('new URLSearchParams(location.search).get("page")'),'2');
 const linkedRows=(await (await fetch(origin+'/api/records')).json()).purchases.filter(p=>p.garmentId===wornId);
 assert.equal(linkedRows.length,1);assert.equal(linkedRows[0].id,'m10-linked');assert.equal(linkedRows[0].gift,true);assert.equal(linkedRows[0].amount,null);
 // Detail actions use the visible revision, keep the selected angle and don't touch the ledger.
 const frontM12='/assets/samples/garments/sample-garment-cardigan-blue.webp';
 const rearM12='/assets/samples/garments/sample-garment-cardigan-blue-back.webp';
 const detailM12='/wardrobe/items/m12-smoke',originM12='?from=list&season=春秋&page=2';
 const leafM12={name:'雾蓝针织开衫',photo:frontM12,size:'90',care:'可穿',fit:'合身',category:'上装',season:'春秋',model:'long-sleeve'};
 await putHome('garments','m12-smoke',leafM12);
 await putHome('purchases','m12-gift',{garmentId:'m12-smoke',name:'试验礼物',category:'衣物',amount:null,gift:true,date:'2024-11-06'});
 await putHome('wear','m12-wear',{garmentIds:['m12-smoke'],date:'2024-11-06'});
 await putHome('outfits','m12-outfit',{garmentIds:['m12-smoke'],name:'试验搭配'});
 await open(detailM12+originM12,'雾蓝针织开衫');
 const detailReadable=()=>wait('[...document.querySelectorAll(".m12-product .m12-photo-zoom:not(:disabled)>img")].some(i=>i.complete&&i.naturalWidth>0)');
 await detailReadable();await snap('m12-front-390');
 await js('document.querySelector("[data-action=m12-zoom]").focus()');
 await click('[data-action=m12-zoom]');
 await wait('document.querySelector("#sheet").open&&!!document.querySelector("#sheet .m10-zoom-photo img")');
 assert.equal(await js('document.querySelector("#sheet .m10-zoom-photo img").getAttribute("src")'),frontM12);
 await click('#sheet [data-action=close]');
 await wait('!document.querySelector("#sheet").open&&document.activeElement.matches("[data-action=m12-zoom]")');
 await click('.m12-toggle a:last-child');await wait('!!document.querySelector(".m12-no-photo a[href*=slot]")');
 assert.equal(await js('new URLSearchParams(location.search).get("page")'),'2');
 assert.equal(await js('document.querySelector(".m12-purchase strong").textContent'),'礼物');
 assert(!await js('document.querySelector(".m12-model b").textContent.includes("已就绪")'));
 const m12State=async()=> (await (await fetch(origin+'/api/records')).json());
 const m12Before=await m12State();
 await putHome('garments','m12-smoke',{...leafM12,back:rearM12});
 await click('.m12-care-change');await wait('document.querySelector("#notice").textContent.includes("请核对后重新操作")');
 assert.equal((await m12State()).garments.find(g=>g.id==='m12-smoke').care,'可穿');
 await detailReadable();
 assert.equal(await js('document.querySelector(".m12-toggle [aria-current=true]").textContent'),'背面');
 assert.equal(await js('document.querySelector(".m12-product img").getAttribute("src")'),rearM12);
 await click('.m12-care-change');await wait('document.querySelector(".m12-care strong").textContent==="待洗"');
 const afterCare=(await m12State()).garments.find(g=>g.id==='m12-smoke');assert.equal(afterCare.back,rearM12);
 await click('[data-action=m12-undo-care]');await wait('document.querySelector(".m12-care strong").textContent==="可穿"');
 const undoneCare=(await m12State()).garments.find(g=>g.id==='m12-smoke');
 assert.deepEqual(undoneCare,{...afterCare,_rev:afterCare._rev+1,_alertInventoryRevision:afterCare._rev+1,care:'可穿'});
 assert(!await js('!!document.querySelector("[data-action=m12-undo-care]")'));
 await click('.m12-care-change');await wait('!!document.querySelector("[data-action=m12-undo-care]")');
 const pendingUndo=(await m12State()).garments.find(g=>g.id==='m12-smoke');
 await putHome('garments','m12-smoke',{...pendingUndo,notes:'另一页刚保存的洗护备注'});
 await click('[data-action=m12-undo-care]');
 await wait('document.querySelector(".m12-management p").textContent.includes("另一页刚保存的洗护备注")&&!document.querySelector("[data-action=m12-undo-care]")');
 assert.deepEqual((await m12State()).garments.find(g=>g.id==='m12-smoke'),{...pendingUndo,_rev:pendingUndo._rev+1,notes:'另一页刚保存的洗护备注'});
 await click('.m12-care-change');await wait('!!document.querySelector("[data-action=m12-undo-care]")');
 const beforeExpiredUndo=(await m12State()).garments.find(g=>g.id==='m12-smoke');
 await js('window.m12Now=Date.now;Date.now=()=>window.m12Now()+16000');
 await click('[data-action=m12-undo-care]');await wait('document.querySelector("#notice").textContent.includes("不能撤销")');
 await js('Date.now=window.m12Now');
 assert.deepEqual((await m12State()).garments.find(g=>g.id==='m12-smoke'),beforeExpiredUndo);
 await click('.m12-care-change');await wait('!!document.querySelector("[data-action=m12-undo-care]")');
 await click('.m12-toggle a:first-child');await wait('document.querySelector(".m12-toggle [aria-current=true]").textContent==="正面"');
 assert(!await js('!!document.querySelector("[data-action=m12-undo-care]")'));
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await open(detailM12+originM12+'&side=back','雾蓝针织开衫');await detailReadable();assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m12-back-320');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m12-more summary');await click('[data-action=m12-status]');
 await click('[data-action=m12-set-status][data-value$=":已退货"]');
 await wait('document.querySelector(".m12-ident small").textContent==="已退货"');
 assert.deepEqual((await m12State()).purchases,m12Before.purchases);
 await click('.m12-more summary');await click('[data-action=archive]');
 await wait('location.pathname==="/wardrobe/items"&&new URLSearchParams(location.search).get("page")==="2"');
 await open(detailM12+originM12,'这件衣物已归档');
 await click('main a[href="/archive"]');await wait('!!document.querySelector("[data-action=m48-review][data-value$=m12-smoke]")');
 await click('[data-action=m48-review][data-value$=m12-smoke]');await click('dialog [name=reviewed]');await js('document.querySelector("dialog form").requestSubmit()');await wait('!document.querySelector("[data-action=m48-review][data-value$=m12-smoke]")');
 const m12After=await m12State();assert.deepEqual(m12After.purchases,m12Before.purchases);
 assert.deepEqual(m12After.wear,m12Before.wear);assert.deepEqual(m12After.outfits,m12Before.outfits);
 const restoredM12=m12After.garments.find(g=>g.id==='m12-smoke');
 assert.equal(restoredM12.archived,false);assert.equal(restoredM12.back,rearM12);assert.equal(restoredM12.lifecycle,'已退货');
 await putHome('garments','m12-paid',{...leafM12,name:'合成付费衣物'});
 await putHome('purchases','m12-real-pay',{garmentId:'m12-paid',name:'合成实付',category:'衣物',amount:9888,gift:false,date:'2024-11-06'});
 await open('/wardrobe/items/m12-paid','合成付费衣物');
 assert.match(await js('document.querySelector(".m12-payment").textContent'),/实付 ¥98.88/);
 for(const width of [390,320])if(shouldSnap('m12hot-paid-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight&&i.getBoundingClientRect().bottom>0).every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m12hot-paid-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await putHome('garments','m12-unpriced',{...leafM12,name:'合成未知价格衣物'});
 await putHome('purchases','m12-unknown-pay',{garmentId:'m12-unpriced',name:'合成价格未知',category:'衣物',amount:null,gift:false,date:'2024-11-06'});
 await open('/wardrobe/items/m12-unpriced','价格待补');
 assert(!await js('document.querySelector(".m12-payment").textContent.includes("实付")'));
 // Cancelling local processing never deletes the same-ID garment draft.
 const cancelDraft='m13-cancel-draft',draftPath='/api/records/drafts/'+cancelDraft;
 await putHome('drafts',cancelDraft,{name:'保留草稿的合成衣物',kind:'garments',photo:firstPhoto});
 const launchCancel=await fetch(origin+'/api/jobs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'photo-check',kind:'drafts',target:cancelDraft})});
 assert.equal(launchCancel.status,200);
 const cancelJob=await launchCancel.json(),cancelPath='/tasks/'+cancelJob.id;
 assert.equal(cancelJob.targetAvailable,true);assert.equal(cancelJob.inputsCurrent,true);
 await open(cancelPath,'照片核对');
 await click('[data-action=media-cancel]');await wait('document.querySelector(".m13-banner .media-pill")?.textContent==="正在取消"');
 assert.equal(await js('document.querySelector(".m13-primary").textContent.trim()'),'继续手动填写');
 assert(!await js('!!document.querySelector("[data-action=media-confirm]")'));
 finishCancelledFixture();
 await wait('document.querySelector(".m13-banner .media-pill")?.textContent==="已取消"');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m13-cancelled-320');
 await click('.m13-title .m13-all');await wait('location.pathname==="/tasks"&&!!document.querySelector('+JSON.stringify('main a[href^="'+cancelPath+'?"]')+')');
 await click('main a[href^="'+cancelPath+'?"]');await wait('document.querySelector(".m13-banner .media-pill")?.textContent==="已取消"');
 await click('.m13-primary');await wait('location.pathname==="/wardrobe/drafts/m13-cancel-draft/review"');
 assert.equal(await js('document.querySelector(".m11-photo img").getAttribute("src")'),firstPhoto);
 await open(cancelPath,'已取消');
 assert.equal((await fetch(origin+draftPath,{method:'DELETE'})).status,200);
 await wait('document.querySelector("main").textContent.includes("原记录已不可用")&&!document.querySelector(".m13-primary")');
 const removedJob=await (await fetch(origin+'/api/jobs/'+cancelJob.id)).json();
 assert.equal(removedJob.targetAvailable,false);assert.equal(removedJob.inputsCurrent,false);assert.equal(removedJob.status,'cancelled');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 // Submit a real template lookup but hold its browser response until after leaving details.
 await open('/wardrobe/items/'+wornId+'?side=back','衣物详情');
 await js(`(()=>{const f=window.fetch.bind(window);window.fetch=async (p,o)=>{
  if(p!=='/api/jobs'||o?.method!=='POST')return f(p,o);
  window.fetch=f;const response=await f(p,o);
  window.m12Held=(await response.clone().json()).id;
  await new Promise(r=>window.m12Release=r);return response;
 };})()`);
 await click('.m12-more summary');await click('[data-action=media-template]');
 await wait('typeof window.m12Release==="function"&&!!window.m12Held');
 const heldJob=await js('window.m12Held');
 await js(`(()=>{const a=document.createElement("a");a.href="/bookshelf";document.body.appendChild(a);a.click();a.remove();window.m12Release();})()`);
 await wait('document.querySelector("main").textContent.includes("宝贝书架")');
 await nap(120);assert.equal(await js('location.pathname'),'/bookshelf');
 const heldCheck=await fetch(origin+'/api/jobs/'+heldJob);assert.equal(heldCheck.status,200);

 const modelPath='/wardrobe/items/'+wornId+'/model', tryPath='/try-on?garmentId='+wornId;
 await open('/tasks/'+heldJob,'等待模板验收');
 await wait('document.querySelector("[data-m13-synced]")?.textContent.includes("最近同步")');
 const doneBefore13=await fetch(origin+'/api/jobs/'+heldJob).then(r=>r.json());
 await click('.m13-sync button');
 await wait('document.querySelector("[data-m13-synced]")?.textContent.includes("最近同步")');
 const doneAfter13=await fetch(origin+'/api/jobs/'+heldJob).then(r=>r.json());
 assert.equal(doneAfter13.id,doneBefore13.id);assert.equal(doneAfter13.status,doneBefore13.status);

 await wait('[...document.querySelectorAll(".m13-pins img")].length===3&&[...document.querySelectorAll(".m13-pins img")].every(i=>i.complete&&i.naturalWidth>0)');
 assert.equal(await js('document.querySelector(".m13-banner .media-pill").textContent'),'待确认');
 assert(!await js('document.querySelector("main").textContent.includes("%")'));
 await snap('m13-template-390');
 for(const width of [390,320])if(shouldSnap('m13b-task-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight).every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m13b-task-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await click('a[href$="model?mode=configure"]');await wait('document.querySelector("main").textContent.includes("已核对当前两张原图")');
 const getModel=async()=>(await (await fetch(origin+'/api/models/'+wornId)).json());
 const fillVariant=async(color)=>{
  await fill('[name=template]','long-sleeve');await fill('[name=color]',color);await submit();
  await wait('!!document.querySelector("[data-form=model-activate]")');
  return js('new URL(location.href).searchParams.get("versionId")');
 };
 const mounted=()=>js('JSON.parse(document.querySelector("#tryon-stage").dataset.mounted||"[]")');
 const draw=async(id,color)=>{
  await wait('!!document.querySelector("#tryon-stage")?.dataset.mounted',18500);
  const x=(await mounted())[0];assert.equal(x.version,id);assert.equal(x.template,'long-sleeve');assert.equal(x.color,color);assert.equal(x.base,baseRevision);assert(x.meshes>0);
 };
 const approve=async()=>{
  await click('[name=reviewed]');await submit();
  await wait('location.search.includes("mode=view")&&!!document.querySelector("a[href*=try-on]")');
 };
 const a=await fillVariant('#386e95');
 await draw(a,'#386e95');await approve();
 assert.equal((await getModel()).active,a);
 await open(modelPath+'?mode=configure','选择版型和布料颜色');
 const b=await fillVariant('#b35d84');
 assert.notEqual(a,b);assert.equal((await getModel()).active,a);
 await draw(b,'#b35d84');
 assert.equal(await js('document.querySelector(".m55-reference").querySelectorAll("figure").length'),2);
 assert.match(await js('document.querySelector(".m55-check").textContent'),/正面、侧面和背面/);
 for(const width of [390,320])if(shouldSnap('m55-model-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await js('window.scrollTo(0,0)');await nap(85);await snap('m55-model-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js('document.querySelector("#tryon-stage").scrollIntoView({block:"center"})');await nap(130);await snap('model-front');
 await click('[data-action=stage-angle][data-value="90"]');assert(await js('document.querySelector("[data-m55-angle]").textContent.includes("侧面")'));await nap(130);await snap('model-side');
 await click('[data-action=stage-angle][data-value="180"]');await nap(130);await snap('model-back');
 await click('[data-action=stage-isolate]');await wait('document.querySelector("#tryon-stage").dataset.presentation==="garment"');await snap('model-garment');
 assert.equal((await getModel()).active,a);
 const stale=await fetch(origin+'/api/models/'+wornId+'/activate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:b,reviewed:true,expected:null})});assert.equal(stale.status,409);
 await approve();assert.equal((await getModel()).active,b);
 // The exact GLBs already rotated or were checked in the review canvas.
 // On repeated entries verify the approved version handed to the same renderer.
 const planned=()=>js('JSON.parse(document.querySelector("#tryon-stage").dataset.models)');
 await open(tryPath,'我的衣柜');
 assert.deepEqual((await planned()).map(x=>[x.version,x.color,x.base]),[[b,'#b35d84',baseRevision]]);
 const stored=(await (await fetch(origin+'/api/records')).json()).garments.find(g=>g.id===wornId);
 const writePhoto=(photo)=>fetch(origin+'/api/records/garments/'+wornId,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({...stored,photo})});
 assert.equal((await writePhoto(null)).status,200);
 await open(tryPath,'原图已清理或替换');assert.equal(await js('!!document.querySelector("#tryon-stage canvas")'),false);await snap('model-fallback');
 assert.equal((await writePhoto(stored.photo)).status,200);
 await open(modelPath+'?mode=view&versionId='+a,'历史版本');await draw(a,'#386e95');await approve();
 assert.equal((await getModel()).active,a);
 await open(tryPath,'我的衣柜');
 assert.deepEqual((await planned()).map(x=>[x.version,x.color,x.base]),[[a,'#386e95',baseRevision]]);
 if(shouldSnap('model-active-restored')){await draw(a,'#386e95');await snap('model-active-restored');}
 const downloads=join(root,'downloads');await mkdir(downloads);
 await c('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
 await open('/settings/data','导出家庭数据');
 const restoreDetails=await js('[...document.querySelectorAll(".data-range summary")].find(x=>x.textContent.includes("查看恢复流程"))?.textContent');
 assert.equal(restoreDetails,'查看恢复流程');
 await js('[...document.querySelectorAll(".data-range summary")].find(x=>x.textContent.includes("查看恢复流程")).click()');
 assert(await js('[...document.querySelectorAll(".data-range[open]")].some(x=>x.textContent.includes("只读预检")&&x.textContent.includes("没有一键恢复"))'));
 await snap('m45c-preflight-390');
 if(shouldSnap('m45c-preflight-320')){
  await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth===320&&innerHeight===720');assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await snap('m45c-preflight-320');await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 }
 await fill('[name=assets]','list');await submit();
 await wait('document.querySelector("[data-export-status]").textContent.includes("已发起 JSON 下载")');
 const filename='小鲸成长屋-记录-'+new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())+'.json';
 let exported;
 for(let i=0;!exported&&i<40;i++){
  try{exported=JSON.parse(await readFile(join(downloads,filename),'utf8'));}catch{await nap(70);}
 }
 assert(exported?.records?.books?.some(x=>x.name==='测试绘本'),'downloaded app export missing recorded book');
 assert(exported.assetManifest.length>0);
 assert(!JSON.stringify(exported).includes('/api/media/'));
 await snap('data-export');
 await fill('[name=assets]','media');await submit();
 await wait('document.querySelector("[data-export-status]").textContent.includes("已发起 ZIP 下载")');
 const filename45='小鲸成长屋-照片与记录-'+new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())+'.zip';
 let zip45;
 for(let i=0;i<40&&!zip45;i++){try{zip45=await readFile(join(downloads,filename45));}catch{await nap(70);}}
 assert(zip45?.readUInt32LE(0)===0x04034b50);
 assert(await js('!document.querySelector("[data-action=m45-repeat]").hidden&&document.querySelector("[data-action=m45-repeat]").textContent.includes("ZIP")'));
 const priorExport45=requests.filter(x=>new URL(x).pathname==='/api/export').length;
 await click('.m45-head a[aria-label="返回设置"]');await wait(`location.pathname==="/settings"&&!!document.querySelector('a[href="/settings/data"]')`);
 await click('a[href="/settings/data"]');await wait('location.pathname==="/settings/data"&&document.querySelector("[data-export-status]").textContent.includes("本次会话中曾发起 ZIP 下载")');
 assert(await js('!document.querySelector("[data-m45-recent]").hidden&&!document.querySelector("[data-action=m45-repeat]").hidden'));
 assert.equal(requests.filter(x=>new URL(x).pathname==='/api/export').length,priorExport45);
 await click('[name=format][value=csv]');await fill('[name=from]','2026-01-02');
 await js('document.querySelector("[name=from]").dispatchEvent(new Event("change",{bubbles:true}));void 0');
 assert(await js('document.querySelector("[data-m45-scope]").textContent.includes("2026-01-02")&&document.querySelector("[data-m45-scope]").textContent.includes("CSV 报表，不含照片")'));
 assert.equal(requests.filter(x=>new URL(x).pathname==='/api/export').length,priorExport45);
 await click('[data-action=m45-repeat]');
 await wait('document.querySelector("[data-export-status]").textContent.includes("已发起 ZIP 下载")');
 const repeated45=new URL(requests.filter(x=>new URL(x).pathname==='/api/export').at(-1));
 assert.equal(repeated45.searchParams.get('assets'),'media');assert.equal(repeated45.searchParams.get('from'),'');
 await click('[name=format][value=json]');await fill('[name=assets]','media');
 await js('document.querySelector("[name=from]").dispatchEvent(new Event("change",{bubbles:true}));void 0');
 assert(await js('document.querySelector("[data-m45-scope]").textContent.includes("只含所选记录关联的照片")'));
 await fill('[name=from]','');
 await js('document.querySelector("[name=from]").dispatchEvent(new Event("change",{bubbles:true}));void 0');
 if(shouldSnap('m45-export-390'))await js('document.querySelector(".data-card:last-child details").open=true');
 for(const width of [390,320])if(shouldSnap('m45-export-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m45-export-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('[name=format][value=csv]');
 assert(await js("document.querySelector('[name=assets]').disabled"));

 // M01 actual home alert group: distinguish coats needing washing from coats already drying.
 const laundryApp01=await fixtureApp({file:':memory:'});await new Promise(r=>laundryApp01.listen(0,'127.0.0.1',r));auxiliaryApps.push(laundryApp01);
 const laundryOrigin01='http://127.0.0.1:'+laundryApp01.address().port;
 const putLaundry01=async(k,id,value)=>{
  const r=await fetch(laundryOrigin01+'/api/records/'+k+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(value)});assert.equal(r.status,200);
 };
 await putLaundry01('settings','home',{demo:false,thresholds:{外套:2}});
 const wetCoat01={name:'合成晾晒外套',category:'外套',fit:'合身',care:'晾晒'};
 await putLaundry01('garments','wash-01',{name:'合成待洗外套',category:'外套',fit:'合身',care:'待洗'});
 await putLaundry01('garments','dry-01',wetCoat01);
 await putLaundry01('garments','fit-01',{name:'合成尺码待核衣物',category:'上装',fit:'待复查',care:'可穿'});
 await open('/today','1 件外套正在晾晒',laundryOrigin01);
 assert(await js('document.querySelector(".today-reminder-copy").textContent==="1 件外套待洗 · 1 件外套正在晾晒 · 1 件尺码待确认"'));
 await click('.today-remind');await wait('location.pathname==="/reminders"&&location.search==="?status=open"&&document.querySelector(".m19-card.kind-laundry .m19-sub")?.textContent==="外套 · 待洗或晾晒 2 件"');
 assert(await js('document.querySelector(".m19-card.kind-laundry .m19-items summary").textContent==="相关衣物 2 件"'));
 await click('[data-action=alert-handled]');await wait('!document.querySelector(".m19-card.kind-laundry")&&!!document.querySelector(".m19-card.kind-size[data-alert-state=pending]")');
 await open('/today','1 件尺码待确认',laundryOrigin01);
 assert(await js('document.querySelector(".today-reminder-copy").textContent==="1 件尺码待确认"'));
 await click('.today-remind');await wait('location.pathname==="/reminders"&&location.search==="?status=open"&&document.querySelectorAll(".m19-card[data-alert-state=pending]").length===1');
 assert(!await js('!!document.querySelector(".m19-card[data-alert-state=done]")'));
 await click('.m19-card.kind-size .m19-related');await wait('location.pathname==="/wardrobe/items"&&new URL(location.href).searchParams.get("remindStatus")==="open"');
 await click('.m09-title a[aria-label="返回提醒中心"]');await wait('location.pathname==="/reminders"&&location.search==="?status=open"');
 await click('.m19-tabs a[href="/reminders"]');await wait('location.pathname==="/reminders"&&!location.search&&!!document.querySelector(".m19-card[data-alert-state=done]")&&!!document.querySelector(".m19-card[data-alert-state=pending]")');
 await putLaundry01('garments','dry-01',{...wetCoat01,care:'待洗'});
 await open('/today','2 件外套待洗',laundryOrigin01);
 assert(await js('document.querySelector(".today-remind").getAttribute("aria-label").includes("2 件外套待洗 · 1 件尺码待确认")'));
 // The same exact Home/shelf recommendation must not prefill a copy another client lent.
 const quickBook01={name:'合成共读建议书',format:'single',inventoryStatus:'在家',isbn:'9780140328721'};
 await putLaundry01('books','quick-book-01',quickBook01);
 await putLaundry01('reading','quick-book-log-01',{bookId:'quick-book-01',date:'2026-10-08',source:'自有'});
 for(const [path,button] of [['/today','.today-read-btn'],['/bookshelf','.m03-reading a']]){
  await putLaundry01('books','quick-book-01',quickBook01);
  await open(path,quickBook01.name,laundryOrigin01);
  await putLaundry01('books','quick-book-01',{...quickBook01,inventoryStatus:'借出'});
  await click(button);await wait('location.pathname==='+JSON.stringify(path)+'&&document.querySelector("#notice").textContent.includes("书架状态已更新")');
  assert(await js('new URL(document.querySelector('+JSON.stringify(button)+').href).searchParams.get("bookId")!=="quick-book-01"'));
 }
 await putLaundry01('books','quick-book-01',quickBook01);
 await open('/today',quickBook01.name,laundryOrigin01);
 await js(`(()=>{const real=window.fetch;window.fetch=(input,opts)=>{
  if(input==='/api/records'){window.fetch=real;return Promise.resolve(new Response('{}',{status:503}));}
  return real(input,opts);
 };})()`);
 await click('.today-read-btn');await wait('location.pathname==="/today"&&document.querySelector("#notice").textContent.includes("没能读取书架状态")');
 await click('.today-read-btn');await wait('location.pathname==="/reading-logs/new"&&document.querySelector(".m30-book h2").textContent.includes("合成共读建议书")');
 const unchangedQuick=await fetch(laundryOrigin01+'/api/records').then(r=>r.json());
 assert.equal(unchangedQuick.reading.length,1);
 await putLaundry01('books','quick-book-01',{...quickBook01,inventoryStatus:'借出'});
 await open('/reading-logs/new?bookId=quick-book-01','记录这次共读',laundryOrigin01);
 assert(await js('document.querySelector(".m30-book h2").textContent.includes("合成共读建议书")'));

 // Today's weather selection carries into the live fitting room and wear form.
 await putHome('settings','home',{demo:false,household:'仅测试小屋'});
 await putHome('weather','home',{date:beijingDay,city:'杭州',temp:12,space:'室内',rain:'no',activity:'日常',minutes:60});
 const wearReady={care:'可穿',fit:'合身',season:'四季'};
 await putHome('garments','home-warm',{...wearReady,name:'厚上衣',category:'上装',weight:'厚',model:'long-sleeve'});
 await putHome('garments','home-light',{...wearReady,name:'薄上衣',category:'上装',weight:'薄',model:'short-sleeve'});
 await putHome('garments','home-bottom',{...wearReady,name:'配套下装',category:'下装',weight:'厚',model:'trousers'});
 await putHome('reading','home-linked',{name:'测试绘本',bookId:bookId,date:beijingDay});
 await putHome('reading','home-other',{name:'已离开书架的书',bookId:'missing-book',date:beijingDay});
 await putHome('drafts','home-task-link',{kind:'garments',name:'首页只计一次的衣物草稿',photo:firstPhoto});
 const homeJobsBefore=await fetch(origin+'/api/jobs').then(r=>r.json());
 const homeTask=await fetch(origin+'/api/jobs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'photo-check',kind:'drafts',target:'home-task-link'})});
 assert.ok(homeTask.ok);
 assert.equal((await fetch(origin+'/bad%E0%A4%')).status,404);
 assert.equal((await fetch(origin+'/api/bad%E0%A4%')).status,400);
 await open('/bad%E0%A4%','这个页面暂时找不到了');
 await open('/books/%2F','这个页面暂时找不到了');
 await open('/today','按今天手填天气选搭');
 await wait('document.querySelector("[data-home-pending]").dataset.synced==="yes"');
 const refsHome=await fetch(origin+'/api/records').then(r=>r.json());
 const draftsHome=new Set(refsHome.drafts.map(x=>x.id));
 const priorUnlinked=homeJobsBefore.filter(j=>['queued','running','needs_review','cancel_requested','failed'].includes(j.status)&&!(j.kind==='drafts'&&draftsHome.has(j.target))).length;
 assert.equal(await js('document.querySelector("[data-home-count]").textContent'),'录入待办 '+(draftsHome.size+priorUnlinked)+' 项');
 assert(!await js('!!document.querySelector("#today-outfit,.today-replace")'));
 await click('.today-add summary');
 assert.deepEqual(await js('[...document.querySelectorAll(".today-add[open] a")].map(a=>a.pathname)'),['/wardrobe/items/new','/books/new']);
 await click('.today-add summary');

 await wait('document.querySelector(".today-garment")?.dataset.garmentId==="home-warm"');
 assert.match(await js('document.querySelector(".today-book-copy").innerText'),/测试绘本[\s\S]*已共读 2 次/);
 assert.match(await js('document.querySelector(".today-hero img").getAttribute("src")'),/bg-nursery-room-mobile/);
 const exactRoomRatio=()=>js('(()=>{const node=document.querySelector(".today-hero img");if(!node?.naturalWidth)return false;const r=node.getBoundingClientRect();return Math.abs(r.height-r.width*node.naturalHeight/node.naturalWidth)<=1&&getComputedStyle(node).objectFit==="contain";})()');
 await wait('document.querySelector(".today-hero img")?.naturalWidth>0');
 assert(await exactRoomRatio());
 if(shouldSnap('m01f-home-room-390'))await snap('m01f-home-room-390');
 await click('.today-look');await wait('location.pathname==="/try-on"&&document.querySelector(".room-head h1")?.textContent==="试穿"');
 const pickToday=async value=>js(`(()=>{const v=${JSON.stringify(value)},s=[...document.querySelectorAll('.today-replace select')].find(node=>[...node.options].some(o=>o.value===v));s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('document.querySelector("today-avatar")?.dataset.mounted?.includes("long-sleeve")',12000);
 await js('window.initialTodayCanvas=document.querySelector("today-avatar canvas");true');
 await pickToday('上装:home-light');
 await wait('document.querySelector(".today-garment")?.dataset.garmentId==="home-light"');
 const picked=await js('Array.from(document.querySelectorAll(".today-garment"),a=>a.dataset.garmentId)');
 assert.deepEqual(picked,['home-light','home-bottom']);
 const href=q=>js(`document.querySelector(${JSON.stringify(q)}).getAttribute('href')`);
 const wearHref=await href('.today-outfit-actions a[href^="/wear-logs/new"]');
 assert.match(await href('.today-outfit-actions a[href^="/outfits/new"]'),/home-light%2Chome-bottom/);
 await wait('document.querySelector("today-avatar")?.dataset.mounted?.includes("short-sleeve")');
 assert(await js('window.initialTodayCanvas===document.querySelector("today-avatar canvas")'));
 await pickToday('上装:');
 await wait('document.querySelector("today-avatar").dataset.mounted?.includes("trousers") && !document.querySelector("today-avatar").dataset.mounted.includes("short-sleeve")');
 assert.deepEqual(await js('[...document.querySelectorAll(".today-garment")].map(a=>a.dataset.garmentId)'),['home-bottom']);
 await pickToday('下装:');
 await wait('document.querySelector("today-avatar").dataset.mounted==="[]"');
 assert(await js('window.initialTodayCanvas===document.querySelector("today-avatar canvas") && !document.querySelector(".today-outfit-actions a")'));
 await pickToday('上装:home-light');
 await wait('document.querySelector("today-avatar").dataset.mounted?.includes("short-sleeve")');
 assert.deepEqual(await js('[...document.querySelectorAll(".today-garment")].map(a=>a.dataset.garmentId)'),['home-light']);
 assert(!await js('!!document.querySelector(".today-outfit-actions a[href^=\\"/try-on\\"],.today-replace button,.today-variants")'));
 await open(wearHref,'记录今天的穿着');
 assert.deepEqual(await js('Array.from(document.querySelectorAll("input[name=worn]:checked"),x=>x.value)'),picked);
 await putHome('garments','home-coat',{...wearReady,name:'外层羽绒服',category:'外套',model:'puffer'});
 await putHome('garments','home-shoes',{...wearReady,name:'搭配鞋',category:'鞋袜',model:'mary-jane'});
 await putHome('garments','home-no-fit',{...wearReady,name:'不合身短袖',category:'上装',fit:'偏小',model:'short-sleeve'});
 await putHome('garments','home-onepiece',{...wearReady,name:'二维连体衣',category:'连体衣'});
 await putHome('garments','home-preview',{name:'未确认状态的外套',category:'外套',model:'puffer',fit:'',care:''});
 await open('/try-on','选择单品');
 assert(!await js('document.querySelector(".today-replace").textContent.includes("二维连体衣")'));
 await pickToday('外套:home-preview');
 await wait('document.querySelector("today-avatar")?.dataset.mounted?.includes("puffer") && !!document.querySelector(".room-panel [data-garment-id=home-preview]")',15000);
 assert(!await js('!!document.querySelector(".today-outfit-actions a")'));
 await putHome('garments','home-preview',{...(await fetch(origin+'/api/records').then(r=>r.json())).garments.find(g=>g.id==='home-preview'),care:'待洗'});
 await putHome('garments','home-dress',{...wearReady,name:'三维连衣裙',category:'连体衣',model:'dress'});
 const tryHomePhoto=await js(`(()=>{const c=document.createElement('canvas');c.width=160;c.height=120;const x=c.getContext('2d');x.fillStyle='#e9edf4';x.fillRect(0,0,160,120);x.fillStyle='#146b9a';x.beginPath();x.moveTo(48,21);x.lineTo(115,21);x.lineTo(125,106);x.lineTo(89,106);x.lineTo(79,57);x.lineTo(67,106);x.lineTo(35,106);x.closePath();x.fill();x.fillStyle='#e8b64e';x.fillRect(49,24,64,5);return c.toDataURL('image/png')})()`);
 const tryHomeRead=()=>fetch(origin+'/api/records').then(r=>r.json());
 const tryHomeBottom=(await tryHomeRead()).garments.find(g=>g.id==='home-bottom');
 await putHome('garments','home-bottom',{...tryHomeBottom,photo:tryHomePhoto});
 await putHome('garments','try-wash-active',{...wearReady,name:'合成试穿仍待洗',category:'上装',care:'待洗'});
 await putHome('garments','try-wash-retired',{...wearReady,name:'合成试穿曾待洗',category:'上装',care:'待洗',lifecycle:'已出售'});
 const activeWashTry=(await tryHomeRead()).garments.filter(g=>!g.deleted&&!g.archived&&!['已送人','已出售','已退货'].includes(g.lifecycle)&&g.care==='待洗').length;
 await open('/try-on?ids=home-light,home-bottom,home-shoes&avatarVersionId=unavailable','指定的宝宝形象版本不可用');
 await wait('document.querySelector("[data-flat-id=home-bottom] img")?.naturalWidth===160');
 const tryPhotoLook=()=>js('(()=>{const flat=document.querySelector("[data-flat-id=home-bottom] img"),card=document.querySelector(".try-set.selected img.try-photo-neutral");if(!flat||!card)return null;return [flat,card].map(i=>{const s=getComputedStyle(i);return [s.mixBlendMode,s.objectFit]})})()');
 assert.deepEqual(await tryPhotoLook(),[['normal','contain'],['normal','contain']]);
 assert.equal(await js('[...document.querySelectorAll(".try-tray a")].find(a=>new URL(a.href).searchParams.get("care")==="待洗")?.querySelector(".grow")?.textContent.trim()'),`衣柜有 ${activeWashTry} 件待洗`);
 assert.deepEqual(await js('[...document.querySelectorAll("[data-flat-id]")].map(a=>a.dataset.flatId)'),['home-light','home-bottom','home-shoes']);
 assert.equal(await js('!!document.querySelector("#tryon-stage canvas")'),false);
 for(const width of [390,320])if(shouldSnap('m02f-flat-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('document.querySelector("#tryon-stage>.fallback-stage")?.naturalWidth>0&&document.querySelector("[data-flat-id=home-bottom] img")?.naturalWidth===160&&document.querySelector(".try-set.selected img.try-photo-neutral")?.naturalWidth===160');
  assert.deepEqual(await js('[innerWidth,innerHeight,document.documentElement.scrollWidth]'),[width,height,width],'2D viewport and layout widths');
  await nap(85);await snap('m02f-flat-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.try-flat-items [data-flat-id=home-light]');
 await wait('location.pathname==="/wardrobe/items/home-light"&&document.querySelector(".m12-title a")?.getAttribute("aria-label")==="返回原试穿"');
 await click('.m12-title a:first-child');
 await wait('location.pathname==="/try-on"&&new URL(location.href).searchParams.get("avatarVersionId")==="unavailable"&&!!document.querySelector(".try-flat-items")');
 assert.deepEqual(await js('[...document.querySelectorAll("[data-flat-id]")].map(a=>a.dataset.flatId)'),['home-light','home-bottom','home-shoes']);
 assert(await js('!document.querySelector("#tryon-stage canvas")&&!new URL(location.href).searchParams.has("view")'));
 await snap('m02e-detail-return-390');

 const outfitIds=()=>js('Array.from(document.querySelectorAll(".scene-list a"),a=>a.pathname.split("/").pop())');
 const swap=async id=>{
  await click('[data-action=pick-garment]');await wait('document.querySelector("dialog").open');
  assert(await js(`!document.querySelector('dialog [data-value="home-no-fit"],dialog [data-value="home-onepiece"]')`));
  await click('[data-action=try-swap][data-value="'+id+'"]');
  await wait('!document.querySelector("dialog").open');
 };
 await swap('home-warm');
 assert.deepEqual(await outfitIds(),['home-warm','home-bottom','home-shoes']);
 assert(await js('new URL(location.href).searchParams.get("avatarVersionId")==="unavailable"&&!document.querySelector("[data-action=open-stage]")'));
 await swap('home-coat');
 await click(`a[href*="avatarVersionId=${encodeURIComponent(baseRevision)}"]`);await wait('!!document.querySelector("[data-action=open-stage]")');
 await click('[data-action=open-stage]');await wait('!!document.querySelector("#tryon-stage").dataset.mounted',19000);
 const layered=['home-warm','home-bottom','home-shoes','home-coat'];
 assert.deepEqual(await outfitIds(),layered);
 assert.deepEqual((await mounted()).map(x=>x.template).sort(),['mary-jane','puffer','trousers']);
 await open(await href('.try-actions a[href^="/wear-logs/new"]'),'记录今天的穿着');
 assert.deepEqual(await js('Array.from(document.querySelectorAll("input[name=worn]:checked"),x=>x.value)'),layered);
 await open('/try-on?ids='+layered.join(','),'今日推荐');
 await js('window.confirm=()=>true');
 await swap('home-dress');
 assert.deepEqual(await outfitIds(),['home-shoes','home-coat','home-dress']);
 await open('/try-on?ids=home-shoes,home-coat,home-onepiece','今日推荐');
 assert.deepEqual(await outfitIds(),['home-shoes','home-coat','home-onepiece']);
 assert(await js('!document.querySelector("[data-action=open-stage]")'));
 await snap('try-on-2d-only');
 await open('/try-on?ids=home-shoes&garmentId=home-warm','只可指定一组搭配来源');
 assert.deepEqual(await outfitIds(),[]);

 await putHome('weather','home',{date:'2024-01-01',city:'杭州',temp:12,space:'室内'});
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await open('/today','未用旧天气');
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 assert(await js('document.querySelectorAll("nav a[aria-current=page]").length===1 && document.querySelector("nav a[aria-current=page]").textContent==="今日"'));
 assert(await js('Array.from(document.querySelectorAll("nav a")).every(e=>e.clientWidth>=44&&e.clientHeight>=44)'));
 assert(await js('getComputedStyle(document.querySelector("nav a.on .nav-mark")).backgroundColor!==getComputedStyle(document.querySelector("nav a:not(.on) .nav-mark")).backgroundColor'));
 await wait('document.querySelector(".today-hero img")?.naturalWidth>0');
 assert(await exactRoomRatio());
 await snap('m01f-home-room-320');
 await snap('today-narrow');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 // M08: same scoped query goes from cabinet to list to detail, with no hidden batch selection.
 const putWardrobe=async(kind,id,value)=>{
  const r=await fetch(shelfOrigin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(value)});
  assert.equal(r.status,200,await r.text());
 };
 await putWardrobe('settings','home',{demo:false});
 await open('/wardrobe','衣柜里还没有衣服',shelfOrigin);
 assert.equal(await js('document.querySelector(".m08-actions .primary").pathname'),'/wardrobe/items/new');
 assert.equal(await js('new URL(document.querySelector(".m08-actions .primary").href).searchParams.get("from")'),'cabinet');
 const gear=(name,file,category,season='春秋',other={})=>({name,photo:file?'/assets/samples/garments/sample-garment-'+file+'-thumb.webp':'',category,season,fit:'合身',care:'可穿',...other});
 const cabinetBroken='/assets/samples/garments/m08-missing-test.webp';
 const neutralCabinetPhoto=await js(`(()=>{const c=document.createElement('canvas');c.width=160;c.height=120;const x=c.getContext('2d');
   x.fillStyle='#e9edf4';x.fillRect(0,0,160,120);x.fillStyle='#146b9a';x.beginPath();x.moveTo(48,21);x.lineTo(115,21);x.lineTo(125,106);x.lineTo(89,106);x.lineTo(79,57);x.lineTo(67,106);x.lineTo(35,106);x.closePath();x.fill();
   x.fillStyle='#e8b64e';x.fillRect(49,24,64,5);return c.toDataURL('image/png')})()`);
 for(const [id,g] of [
  ['striped',gear('条纹衫','bodysuit-striped','连体衣')],['sweater',gear('小鲸毛衣','sweater-oat','上装')],
  ['jacket',gear('奶油外套','jacket-beige','外套','秋冬')],['fold-a',gear('叠放牛仔',null,'下装','春秋',{photo:neutralCabinetPhoto})],
  ['fold-b',gear('叠放裤子','trousers-sage','下装','春秋',{care:'待洗'})],['fold-c',gear('叠放粉裤','leggings-pink','下装')],
  ['fold-d',gear('叠放碎花','dress-floral','下装','夏季')],['shoes',gear('奶油鞋','shoes-mary-jane','鞋袜')],
  ['socks',gear('奶油袜','socks-cream','鞋袜')],['quiet',gear('收起的衫','','上装','春秋',{lifecycle:'备用'})]
 ])await putWardrobe('garments','cabinet-'+id,g);
 await open('/wardrobe','合身可穿',shelfOrigin);
 await wait('Array.from(document.querySelectorAll(".m08-rack img")).filter(i=>i.getBoundingClientRect().top<innerHeight).every(i=>i.complete)');
 assert.equal(await js('document.querySelectorAll("[data-bay=fold] [data-garment-id]").length'),4);
 assert.equal(await js('document.querySelectorAll("[data-bay=shoe] [data-garment-id]").length'),2);
 const sourceDrawer=await js(`(()=>{const e=document.querySelector('[data-bay=shoe] .m08-drawer-front');return [e.getAttribute('aria-hidden'),e.querySelector('image').getAttribute('href'),e.getBoundingClientRect().width>0];})()`);
 assert.deepEqual(sourceDrawer,['true','/assets/furniture/furniture-wardrobe-mobile.webp',true]);
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await wait('innerWidth===320&&document.documentElement.scrollWidth===320');
 assert(await js(`document.querySelectorAll('[data-bay=shoe] [data-garment-id]').length===2&&document.querySelector('.m08-drawer-front').getBoundingClientRect().right<=innerWidth`));
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 assert.equal(await js('document.querySelector("[data-wardrobe-count=wear] b").textContent'),'8');
 assert.equal(await js('document.querySelector("[data-wardrobe-count=wash] b").textContent'),'1');
 const neutralClosetStyle=()=>js('(()=>{const img=document.querySelector(".m08-neutral-photo img");if(!img||!img.complete||!img.naturalWidth)return null;const s=getComputedStyle(img);return [s.mixBlendMode,s.filter,s.objectFit,img.naturalWidth,img.naturalHeight]})()');
 assert.deepEqual(await neutralClosetStyle(),['normal','none','contain',160,120]);
 assert(await js('getComputedStyle(document.querySelector(".m08-sample-prop img")).mixBlendMode==="normal"'));
 assert(await js('getComputedStyle(document.querySelector(".m08-rack .m08-neutral-photo")).backgroundColor==="rgba(0, 0, 0, 0)"'));
 // An inventory rebuild keeps its source photo. Display only the approved version on the rail.
 assert.deepEqual(await js(`(async()=>{
  const {one}=await import('/app/store.mjs'),{baseRevision}=await import('/app/model-spec.mjs');
  const {view,garmentSrc}=await import('/app/views.mjs'),{displayClosetPhoto}=await import('/app/wardrobe.display.mjs');
  const g=one('garments','cabinet-jacket'),original=g.photo,old=g.modelVersion;
  const host=document.createElement('div');
  try{
   g.modelVersion={template:'puffer',id:'checked',texture:true,color:'#bdbdc0',base:baseRevision,available:true};
   const t=document.createElement('template');t.innerHTML=view({page:{id:'M08'},canEdit:true,url:new URL(location.href)});
   const img=t.content.querySelector('[data-garment-id=cabinet-jacket] .m08-texture img');
   const front=img.getAttribute('src'),source=document.createElement('canvas');source.width=source.height=40;
   const c=source.getContext('2d');c.fillStyle='#bdbdc0';c.fillRect(5,5,30,30);c.clearRect(6,6,1,1);c.fillStyle='#d88bb646';c.fillRect(6,6,1,1);
   img.src=source.toDataURL();img.loading='eager';host.hidden=true;host.append(img.closest('.m08-bay'));document.body.append(host);
   await img.decode();displayClosetPhoto({target:img});const cutout=img.parentNode.querySelector('canvas');
   const alpha=cutout.getContext('2d').getImageData(1,1,1,1).data[3];
   g.modelVersion.id='changed';const back=garmentSrc(g,true);g.modelVersion.available=false;
   return [front,back,garmentSrc(g)===original,alpha,getComputedStyle(cutout).opacity];
  }finally{host.remove();if(old)g.modelVersion=old;else delete g.modelVersion;}
 })()`),['/api/models/cabinet-jacket/texture/checked/front','/api/models/cabinet-jacket/texture/changed/back',true,70,'0.94']);
 for(const width of [390,320])if(shouldSnap('m08d-cabinet-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.querySelectorAll(".m08-cabinet img")].filter(i=>i.getBoundingClientRect().top<innerHeight).every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m08d-cabinet-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await snap('m08-cabinet');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('m08-cabinet-narrow');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await putWardrobe('garments','cabinet-broken',gear('失效照片',null,'帽子','冬季',{photo:cabinetBroken}));
 await open('/wardrobe/items?q=叠放牛仔','叠放牛仔',shelfOrigin);
 await wait('document.querySelector(".m08-neutral-photo img")?.naturalWidth===160');
 assert.deepEqual(await neutralClosetStyle(),['normal','none','contain',160,120]);
 await snap('m08d-management-color-390');
 await open('/wardrobe?category=帽子','帽子',shelfOrigin);
 await wait('!!document.querySelector("[data-garment-id=cabinet-broken] .m08-thumb:not(.has-image) .m08-fallback")');
 assert(bad.includes(shelfOrigin+cabinetBroken),'fixture must exercise a real missing image response');
 for(let i=0;i<17;i++)await putWardrobe('garments','cabinet-extra-'+i,gear('加量衣物 '+i,'','上装','春秋',{care:'待洗'}));
 await open('/wardrobe?season=春秋','合身可穿',shelfOrigin);
 assert.equal(await js('document.querySelectorAll("[data-bay=hang] [data-garment-id]").length'),6);
 assert(await js('!!document.querySelector("[data-bay=hang] .m08-garment .m08-thumb:not(.has-image) .m08-fallback")'));
 await click('.m08-find summary');await fill('.m08-find input','加量衣物 2');await click('.m08-find button');
 await wait('location.pathname==="/wardrobe"&&new URLSearchParams(location.search).get("q")==="加量衣物 2"&&document.querySelectorAll(".m08-garment").length===1');
 assert(await js('new URLSearchParams(location.search).get("season")==="春秋"'));
 await click('.m08-find a');await wait('!new URLSearchParams(location.search).has("q")&&!!document.querySelector("[data-bay=hang] .m08-more")');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await wait('innerWidth===320');
 assert(await js(`(()=>{const b=document.querySelector('.bay-hang .m08-more'),r=b.getBoundingClientRect();const garment=b.closest('.m08-bay').querySelector('.m08-garment').getBoundingClientRect();
 return r.width>=63&&r.height>=32&&r.right<=garment.left&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()`));
 await click('[data-bay=hang] .m08-more');
 await wait('location.pathname==="/wardrobe/items"&&new URLSearchParams(location.search).get("bay")==="hang"');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.equal(await js('new URLSearchParams(location.search).get("season")'),'春秋');
 assert.equal(await js('document.querySelectorAll("main a.item").length'),16);
 await click('.m08-pager a:last-child');await wait('new URLSearchParams(location.search).get("page")==="2"');
 assert.equal(await js('document.querySelectorAll("main a.item").length'),4);
 await click('main a.item');await wait('!!document.querySelector(".m12-title a:first-child")');
 await click('.m12-title a:first-child');await wait('location.pathname==="/wardrobe/items"&&new URLSearchParams(location.search).get("page")==="2"');
 await wait('location.hash.startsWith("#wardrobe-row-")&&!!document.getElementById(location.hash.slice(1))');
 assert(await js('(()=>{const r=document.getElementById(location.hash.slice(1)).getBoundingClientRect();return r.top<innerHeight&&r.bottom>0})()'));
 for(const width of [390,320])if(shouldSnap('m09b-return-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m09b-return-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await click('main a.item');await wait('!!document.querySelector(".m12-title a:first-child")');
 await click('a[href*="side=back"]');await wait('new URLSearchParams(location.search).get("side")==="back"');
 await click('a[href*="/edit?"]');await wait('!!document.querySelector("[data-form=garment]")');
 await fill('[name=name]','改名后的衣物');await submit();
 await wait('!!document.querySelector(".m12-title a:first-child")&&new URLSearchParams(location.search).get("side")==="back"');
 assert.equal(await js('new URLSearchParams(location.search).get("season")'),'春秋');
 await click('.m12-title a:first-child');await wait('location.pathname==="/wardrobe/items"&&new URLSearchParams(location.search).get("page")==="2"');
 await click('a.notice[href^="/wardrobe?"]');await wait('location.pathname==="/wardrobe"&&new URLSearchParams(location.search).get("bay")==="hang"');
 await click('[data-wardrobe-count=wear]');await wait('new URLSearchParams(location.search).get("wearable")==="1"');
 assert.equal(await js('document.querySelectorAll("main a.item").length'),2);
 const photoFixture=[
  ['m09-rose',gear('杏粉外套','jacket-beige','外套','春秋',{size:'90',care:'待洗'})],
  ['m09-blue',gear('同款针织衫','cardigan-blue','上装','春秋',{size:'90'})],
  ['m09-cream',gear('同款针织衫','sweater-oat','上装','春秋',{size:'90'})]
 ];
 for(const [id,g] of photoFixture)await putWardrobe('garments',id,g);
 await open('/wardrobe/items?season=春秋&size=90&batch=1','衣物管理',shelfOrigin);
 await click('input[value=m09-cream]');await click('input[value=m09-blue]');
 await wait('!!document.querySelector(".m09-row img")&&Array.from(document.querySelectorAll(".m09-row img")).every(i=>i.complete)');
 await snap('m09-list');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('m09-list-narrow');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await putWardrobe('garments','m09-blue',{...photoFixture[1][1],care:'晾晒'});
 await click('.m09-quick button[value=待洗]');await wait('document.querySelector("dialog[open]")?.textContent.includes("成功 1 件；需核对 1 件")');
 assert.deepEqual(await js('Array.from(document.querySelectorAll("input[name=selected]:checked"),x=>x.value)'),['m09-blue']);
 assert(await js('document.querySelector("input[value=m09-blue]").closest("label").textContent.includes("晾晒")'));
 assert.equal(await js('new URLSearchParams(location.search).get("size")'),'90');
 await js('document.querySelector("dialog").close()');await click('.m09-quick button[value=待洗]');
 await wait('document.querySelector("#notice").textContent.includes("已更新 1 件")');
 const {garments:batchRows}=await (await fetch(shelfOrigin+'/api/records')).json();
 for(const id of ['m09-blue','m09-cream']){const rec=batchRows.find(x=>x.id===id);assert.equal(rec.care,'待洗');assert.equal(rec._rev,id==='m09-blue'?3:2);}
 // Finish a real draft PUT after leaving the capture view and prove it does not take over navigation.
 await open('/wardrobe/items/new','录入一件衣服',shelfOrigin);
 await js(`(()=>{const prior=window.fetch;window.fetch=async function(input,init){
  if(String(input).startsWith('/api/records/drafts/')&&init?.method==='PUT'){
   window.capturePut=true;const response=await prior(input,init);
   return new Promise(resolve=>{window.releaseCapture=()=>{resolve(response);};});
  }
  return prior(input,init);
 };})()`);
 await click('[data-action=capture-save]');await wait('!!window.releaseCapture');
 assert(await js('document.querySelector("[data-photo]").disabled'));
 await js(`history.pushState({internal:true},'','/wardrobe/items');window.dispatchEvent(new PopStateEvent('popstate'));window.releaseCapture();`);
 await wait('document.querySelector("h1")?.textContent==="衣物管理"');await nap(130);
 assert.equal(await js('location.pathname'),'/wardrobe/items');
 assert.equal((await (await fetch(shelfOrigin+'/api/records')).json()).drafts.length,1);
 // Simulate enabled image services without sending any photos outside the test server.
 await open('/wardrobe/items','衣物管理',shelfOrigin);
 await js(`(()=>{const prior=window.fetch;window.captureJobs=[];window.fetch=async(input,init)=>{
  if(input==='/api/garment-ai/status')return Response.json({vision:true,image:true,intake:true,revision:'manual'});
  if(input==='/api/jobs'&&init?.method==='POST'){
   window.captureJobs.push(JSON.parse(init.body));return new Promise(()=>{});
  }
  return prior(input,init);
 };history.pushState({internal:true},'','/wardrobe/items/new');window.dispatchEvent(new PopStateEvent('popstate'));})()`);
 await wait('document.querySelector("[data-intake-disclosure]")?.textContent.includes("识图会发送")');
 const beforeManualCapture=requests.filter(x=>x.endsWith('/api/media')).length;
 await js(`(async()=>{const blob=await (await fetch('/assets/samples/garments/sample-garment-cardigan-blue-thumb.webp')).blob();
  const dt=new DataTransfer();dt.items.add(new File([blob],'front.webp',{type:blob.type}));
  const el=document.querySelector('[data-photo]:not([capture])');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('document.querySelector("[data-action=capture-build]:not([hidden])")?.textContent==="识别重绘并生成 3D"');
 await nap(4400);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,beforeManualCapture);
 assert.deepEqual(await js('window.captureJobs'),[]);
 await click('[data-action=capture-build]');
 await wait('window.captureJobs.length===1');
 assert.deepEqual(await js('window.captureJobs.map(j=>[j.type,j.build,j.recognize,j.revision])'),[['photo-check',true,true,'manual']]);
 await open('/auth/login','当前是本机模式');

 await click('a[href="/onboarding"]');await wait('location.pathname==="/onboarding"');
 await open('/onboarding?step=family','给小屋起个名字');await snap('m07-family');
 await js('history.pushState({}, "", "/onboarding?step=preferences");window.dispatchEvent(new PopStateEvent("popstate"))');
 await wait('location.search==="?step=family"');
 await fill('[name=name]','小鲸的家');await submit();await wait('location.search.includes("step=child")');
 await fill('[name=nickname]','小鲸');await fill('[name=birth]','2024-06');
 await click('[data-action=family-draft]');await wait('document.querySelector(".m07-status").textContent.includes("草稿已保存")');
 await open('/onboarding','让小屋更顺手');
 assert.match(await js('document.querySelector(".m07-hint").textContent'),/已恢复上次保存/);
 assert(await js('document.querySelector(".m07-steps [aria-current]").textContent.includes("偏好")'));
 for(const width of [390,320])if(shouldSnap('m07b-resume-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m07b-resume-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});


 await open('/onboarding?step=child','先认识一下小宝贝');
 assert.equal(await js('document.querySelector("[name=nickname]").value'),'小鲸');
 assert.equal(await js('document.querySelector("[name=birth]").value'),'2024-06');
 assert.equal(await js('document.querySelector("[data-m07-month]").textContent'),'2024年06月');
 assert(await js('!document.querySelector(".m07-measure").open&&document.querySelector(".m07-steps [aria-current]").textContent.includes("宝贝")'));
 await snap('m07-child');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('m07-child-narrow');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('[data-action=family-avatar]');await click('[data-action=family-avatar-select][data-value=whale]');
 assert(await js('document.querySelector("#m07-avatar-img").src.endsWith("prop-whale-plush.webp")&&!document.querySelector(".family-M07 input[type=file]")'));
 await click('[data-action=family-back]');await wait('location.search.includes("step=family")');
 assert.equal(await js('document.querySelector("[name=name]").value'),'小鲸的家');
 await submit();await wait('location.search.includes("step=child")');
 assert(await js('document.querySelector("[name=nickname]").value==="小鲸"&&document.querySelector("[name=avatarPreset]").value==="whale"'));
 await click('.m07-measure summary');await fill('[name=height]','82.5');await click('.m07-next-note');
 await wait('location.search.includes("preferences")');await snap('m07-preferences');
 await fill('[name=city]','杭州');await js('document.querySelector("[name=city]").dispatchEvent(new Event("input",{bubbles:true}))');
 await js('history.back()');await wait('location.search.includes("step=child")');
 assert.equal(await js('document.querySelector("[name=height]").value'),'82.5');
 await js('history.forward()');await wait('location.search.includes("preferences")');
 assert.equal(await js('document.querySelector("[name=city]").value'),'杭州');
 await fill('[name=displayScale]','large');await fill('[name=motion]','reduce');
 await js(`(()=>{const prior=window.fetch;window.fetch=(input,init)=>{
  if(String(input)==='/api/family/setup'&&JSON.parse(init.body).finish)return new Promise(resolve=>{
   window.finishSetupFailure=()=>{window.fetch=prior;resolve(new Response(JSON.stringify({error:'测试未写入'}),{status:503}));};
  });
  return prior(input,init);
 };document.querySelector('[name=city]').focus();})()`);
 await submit();await wait('!!window.finishSetupFailure');
 assert(await js('[...document.querySelectorAll(".family-M07 input:not([type=hidden]),.family-M07 select")].every(el=>el.disabled)'));
 await c('Input.insertText',{text:'错'});assert.equal(await js('document.querySelector("[name=city]").value'),'杭州');
 await js('window.finishSetupFailure()');
 await wait('document.querySelector(".m07-status").textContent.includes("可以重试")');
 assert(await js('document.querySelector("[name=city]").value==="杭州"&&!document.querySelector("[name=city]").disabled&&document.querySelector("[name=displayScale]").value==="large"&&document.querySelector("[name=motion]").value==="reduce"'));
 const beforeConfirmedSetup=requests.filter(x=>x===origin+'/api/family/setup').length;
 await js(`(()=>{const prior=window.fetch;let committed=false;
 window.fetch=async(input,init)=>{
  if(String(input)==='/api/family/setup'&&JSON.parse(init.body).finish){const result=await prior(input,init);committed=result.ok;return result;}
  if(committed&&String(input)==='/api/records'){committed=false;return new Response(JSON.stringify({error:'测试未读到资料'}),{status:503});}
  return prior(input,init);
 };})()`);
 await submit();
 await wait('location.pathname==="/today"&&document.querySelector("[data-m07-confirmed]")?.textContent.includes("小屋已建立")');
 assert(!await js('!!document.querySelector("[data-form=family-setup]")'));
 assert.equal((await fetch(origin+'/api/records').then(r=>r.json())).settings.find(x=>x.id==='home').city,'杭州');
 await click('[data-action=m51-retry]');
 await wait('document.querySelector(".today-head a[aria-label=设置] img")?.src.endsWith("prop-whale-plush.webp")');
 assert.equal(requests.filter(x=>x===origin+'/api/family/setup').length,beforeConfirmedSetup+1);
 assert(await js('document.documentElement.dataset.scale==="large"&&document.documentElement.dataset.motion==="reduce"'));
 const homeSettings=(await fetch(origin+'/api/records').then(r=>r.json())).settings.find(x=>x.id==='home');
 assert.deepEqual([homeSettings.household,homeSettings.nickname,homeSettings.birth,homeSettings.city,homeSettings.height,homeSettings.weight,homeSettings.avatarPreset],['小鲸的家','小鲸','2024-06','杭州','82.5','','whale']);
 await open('/settings/family','小鲸的家');
 await click('.m41-rename summary');await fill('.m41-rename input[name=name]','本机小鲸之家');
 await js('document.querySelector(".m41-rename form").requestSubmit()');await wait('document.querySelector(".m41-home h1").textContent==="本机小鲸之家"');
 await open('/settings','本机小鲸之家',origin);

 // Exercise both selectors without contacting a model provider or the public catalog.
 await js(`(()=>{
  const original=window.fetch;
  window.fetch=async (url,init)=>{
   if(url==='/api/garment-ai/models'){
    const {format,kind,apiKey}=JSON.parse(init.body);
    if(!apiKey)window.prematureDiscovery=true;
    return Response.json({models:[format+'-'+kind,'other']});
   }
   if(url==='/api/garment-ai/metadata'){
    const data=JSON.parse(init.body);
    if('apiKey' in data)throw Error('unexpected key');
    return Response.json({state:'fresh',updatedAt:Date.now(),info:data.model==='other'?null:
     {name:data.model,provider:'demo',limit:{context:8192},modalities:{input:['image'],output:['text']}}});
   }
   return original(url,init);
  };
 })()`);
 await click('a[href="/settings/garment-ai"]');
 await wait('!!document.querySelector("[data-ai-kind=vision]:not([hidden])")');
 for(const [kind,format] of [['vision','responses'],['image','gemini']]){
  const selector=`[data-ai-kind=${kind}]`,form=`document.querySelector('${selector}')`;
  await fill(selector+' [name=baseURL]','https://example.test/v1');
  await fill(selector+' [name=format]',format);
  await js(`${form}.elements.format.dispatchEvent(new Event('change'))`);
  await wait(`${form}.querySelector('[data-model-status]').textContent.includes('填好密钥')`);
  assert(!await js('window.prematureDiscovery'));
  await fill(selector+' [name=apiKey]','demo-key');
  await js(`${form}.elements.apiKey.dispatchEvent(new Event('change'))`);
  await wait(`${form}.elements.available.options.length===3`);
  await js(`${form}.elements.available.selectedIndex=1;${form}.elements.available.dispatchEvent(new Event('change'))`);
  await wait(`${form}.querySelector('[data-model-info]').textContent.includes('tokens')`);
  assert.equal(await js(`${form}.elements.model.value`),format+'-'+kind);
  assert.equal(await js(`${form}.textContent.includes('请核对能力')`),kind==='image');
  await js(`${form}.elements.model.value='other';${form}.elements.model.dispatchEvent(new Event('input'))`);
  await wait(`${form}.textContent.includes('未找到明确匹配')`);
 }

 const installRequests=requests.length;
 await c('Page.navigate',{url:familyOrigin+homeManifest.start_url});
 await wait('location.pathname==="/auth/login"&&new URLSearchParams(location.search).get("returnTo")==="/today"');
 assert(!requests.slice(installRequests).includes(familyOrigin+'/api/records'));
 await open('/help?article=install#install','怎么把小屋放到手机桌面？',familyOrigin);
 assert(await js('document.querySelector("#install").open&&document.querySelector("#install").textContent.includes("不支持离线编辑")'));
 const helpRequests50=requests.length;
 await open('/help','使用帮助',familyOrigin);
 assert(!requests.slice(helpRequests50).includes(familyOrigin+'/api/records'));
 assert(await js('document.querySelector("#photo").open&&document.querySelectorAll("#photo figure").length===2'));
 for(const width of [390,320])if(shouldSnap('m50-help-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m50-help-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/help?q=退款','套装图书怎么记账？',familyOrigin);
 assert(await js('document.querySelectorAll(".m50-item").length===1&&document.querySelector("#spending").open'));
 await open('/help?q='+encodeURIComponent('３Ｄ  换衣服'),'3D 试穿说明',familyOrigin);
 assert(await js('document.querySelectorAll(".m50-item").length===1&&document.querySelector("#try-on").open'));
 await click('.m50-clear');await wait('location.search===""&&!!document.querySelector("#photo").open');
 await open('/help?article=privacy','隐私政策',familyOrigin);assert(await js('document.querySelector("#privacy").open'));
 await open('/help?article=feedback','复制诊断摘要',familyOrigin);
 await js('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:()=>Promise.reject(new Error("clipboard unavailable"))}})');
 await click('[data-action=m50-copy]');await wait('!!document.querySelector("#m50-copy-area")');
 const summary50=await js('document.querySelector("#m50-copy-area").value');
 assert.match(summary50,/应用版本：0\.1\.0/);assert(!/@|https?:|\/api\//.test(summary50));
 await click('#sheet [data-action=close]');
 assert(!requests.slice(helpRequests50).includes(familyOrigin+'/api/records'));
 await open('/auth/login','欢迎回到小鲸成长屋',familyOrigin);
 assert.equal(codes.size,0);assert(!requests.includes(familyOrigin+'/api/records'));
 await snap('family-login');
 const address='parent@example.test';
 const email=async value=>{await fill('[name=email]',value);await js(`document.querySelector('[name=email]').dispatchEvent(new Event('input',{bubbles:true}))`);};
 const loginStatus=(message)=>wait(`document.querySelector(".family-code-status").textContent.includes(${JSON.stringify(message)})`);
 const sent=()=>loginStatus('验证码已发送');
 const advance=async ms=>{familyOffset=ms;await js(`window.m06Clock??=Date.now.bind(Date);Date.now=()=>window.m06Clock()+${ms}`);};
 await click('[data-value=privacy]');await wait('document.querySelector("#sheet").open&&document.querySelector("#sheet").innerText.includes("隐私政策")');
 await click('#sheet [data-action=close]');
 await click('[data-value=terms]');await wait('document.querySelector("#sheet").open&&document.querySelector("#sheet").innerText.includes("服务条款")');
 await click('#sheet [data-action=close]');
 await email('retry@example.test');await click('[data-action=family-code]');await loginStatus('没能发送验证码');
 assert(await js('document.querySelector("[data-value=recover]").disabled'));
 await advance(61_000);await wait('!document.querySelector("[data-value=recover]").disabled');
 await click('[data-value=recover]');await sent();
 await email(address);await click('[data-action=family-code]');await sent();
 await click('[name=consent]');
 assert(await js('document.querySelector("[data-action=family-code]").textContent.includes("秒后重发")'));
 assert(await js(`(async()=>{const s=getComputedStyle(document.querySelector('.family-M06'));const image=new Image();image.src=s.backgroundImage.slice(5,-2);await image.decode();return image.src.endsWith('/bg-login-original-footer.webp')&&image.naturalWidth===941&&image.naturalHeight===272;})()`));
 await snap('family-login-sent');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('family-login-narrow');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await fill('[name=code]',codes.get(address));await email('change@example.test');
 assert.equal(await js('document.querySelector("[name=code]").value'),'');await loginStatus('请输入邮箱');
 await email(address);await sent();
 await fill('[name=code]',codes.get(address)==='000000'?'111111':'000000');await submit();await loginStatus('验证码不正确');
 await advance(662_000);await fill('[name=code]',codes.get(address));await submit();await loginStatus('验证码已过期或未发送');
 await wait('!document.querySelector("[data-value=recover]").disabled');
 await click('[data-value=recover]');await sent();
 await fill('[name=code]',codes.get(address));await click('[name=consent]');await submit();
 assert(await js('location.pathname==="/auth/login"&&!document.querySelector("[name=consent]").validity.valid'));
 await click('[name=consent]');await submit();await wait('location.pathname==="/onboarding"');
 await fill('[name=name]','小鲸之家');await submit();await wait('location.search.includes("step=child")');
 await fill('[name=nickname]','小鲸');await fill('[name=birth]','2024-06');await submit();
 await wait('location.search.includes("preferences")');await submit();await wait('location.pathname==="/today"');
 await open('/settings','数据管理',familyOrigin);
 assert(await js('document.querySelector(".m38-mark-photo").getBoundingClientRect().width>=20'));
 assert(await js('document.querySelector(".m38-house").textContent.includes("小鲸之家")&&document.querySelector(".m38-house").textContent.includes("管理员")&&document.querySelector(".m38-child strong").textContent==="小鲸"'));
 assert(await js('["/settings/data","/settings/assets","/tasks","/drafts","/help"].every(path=>[...document.querySelectorAll(".m38-rows a")].some(a=>a.pathname===path))&&!document.querySelector(".m38-more").open'));
 for(const width of [390,320])if(shouldSnap('m38-settings-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m38-settings-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m38-more summary');
 assert(await js('document.querySelector(".m38-more").open&&!![...document.querySelectorAll(".m38-more a")].some(a=>a.pathname==="/settings/account")'));
 await open('/settings/children/home','宝宝资料',familyOrigin);
 await click('#m39-add summary');
 await fill('#m39-add input[name=date]','2026-12-01');
 await fill('#m39-add input[name=height]','96');
 await fill('#m39-add input[name=weight]','14');
 await fill('#m39-add input[name=shoulder]','22.5');
 await fill('#m39-add input[name=chest]','48');
 await fill('#m39-add input[name=foot]','13.5');
 await fill('#m39-profile input[name=nickname]','尚未提交的昵称');await fill('#m39-profile input[name=birth]','2023-12');
 await js(`(()=>{
  const real=window.fetch.bind(window);
  window.m39Writes=0;
  window.fetch=(url,opts)=>url==='/api/records/child/profile'&&opts?.method==='POST'?
   new Promise((resolve,reject)=>{window.m39ReleaseMeasurement=async()=>{window.fetch=real;try{window.m39Writes++;const r=await real(url,opts);window.m39Committed=r.ok?await r.json():null;throw new TypeError('synthetic lost measurement receipt');}catch(e){reject(e);}};}):real(url,opts);
 })()`);
 await js('document.querySelector("#m39-add form").requestSubmit()');
 await wait('typeof window.m39ReleaseMeasurement==="function"');
 assert(await js('document.querySelector("#m39-add form").getAttribute("aria-busy")==="true"&&document.querySelector("#m39-add [name=height]").disabled&&!document.querySelector("#m39-profile [name=nickname]").disabled'));
 await js('document.querySelector("#m39-profile [name=nickname]").focus();document.querySelector("#m39-profile [name=nickname]").select();void 0');
 await c('Input.insertText',{text:'小鲸宝'});
 await js('window.m39ReleaseMeasurement();window.m39ReleaseMeasurement=null;void 0');
 await wait('!!document.querySelector(".m39-history-row")');
 assert.deepEqual(await js('[window.m39Writes,window.m39Committed.history.length,window.m39Committed.history[0].height]'),[1,1,96]);
 assert(await js('document.activeElement===document.querySelector("#m39-profile input[name=nickname]")&&document.activeElement.value==="小鲸宝"&&document.querySelector("#m39-profile [name=birth]").value==="2023-12"'));

 await fill('#m39-profile select[name=avatarPreset]','');
 await submit();await wait('location.pathname==="/settings"&&document.querySelector(".m38-child strong")?.textContent==="小鲸宝"');
 await open('/settings/children/home','最近测量',familyOrigin);
 assert(await js('document.querySelector(".m39-values .measure-height strong").textContent==="96"'));
 for(const width of [390,320])if(shouldSnap('m39-profile-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m39-profile-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('#m39-add summary');
 await fill('#m39-add input[name=date]','2026-12-06');await fill('#m39-add input[name=foot]','14.5');
 await js('document.querySelector("#m39-add form").requestSubmit()');
 await wait('document.querySelectorAll(".m39-history-row").length===2&&document.querySelector(".m39-measure h2").textContent.includes("12月6日")');
 assert(await js('document.querySelector(".m39-measure .measure-height strong").textContent==="96"&&document.querySelector(".m39-measure .measure-height time").dateTime==="2026-12-01"&&document.querySelector(".m39-fold .measure-foot strong").textContent==="14.5"'));
 assert(await js('!document.querySelector(".m39-history-row:first-of-type .measure-height")'));
 await click('.m39-history-row .m39-revise');await wait('document.querySelector("dialog[open] .m39-revision-panel [name=foot]").value==="14.5"');
 await fill('.m39-revision-panel [name=foot]','14.7');
 for(const width of [390,320])if(shouldSnap('m39c-revision-'+width)){
  const height=width===390?844:720;await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);assert(await js('document.documentElement.scrollWidth===innerWidth'));await snap('m39c-revision-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js(`(()=>{const real=window.fetch.bind(window);window.m39CorrectionWrites=0;window.fetch=async(url,opts)=>{
  if(url==='/api/records/child/profile'&&opts?.method==='POST'){
   window.fetch=real;window.m39CorrectionWrites++;const r=await real(url,opts);window.m39Corrected=r.ok?await r.json():null;throw new TypeError('synthetic lost measurement correction receipt');
  }return real(url,opts);
 };document.querySelector('.m39-revision-panel').requestSubmit();})()`);
 await wait('!document.querySelector("dialog").open&&document.querySelectorAll(".m39-history-row").length===2&&document.querySelector(".m39-history-row .measure-foot strong").textContent==="14.7"');
 assert(await js('document.querySelector(".m39-measure .measure-height strong").textContent==="96"&&document.querySelector(".m39-measure .measure-height time").dateTime==="2026-12-01"'));
 assert.deepEqual(await js('[window.m39CorrectionWrites,window.m39Corrected.history.length,window.m39Corrected.history.find(x=>x.date==="2026-12-06").foot]'),[1,2,14.7]);

 assert(await js(`!document.querySelector('a[href^="/avatar"]')`));
 await open('/settings','宝宝资料',familyOrigin);
 assert(await js(`!document.querySelector('[href="/avatar"], [href="/settings/cdn"], [href^="/api/cdn/"], [data-cdn], [data-garment-ai]')`));
 assert(await js(`!!document.querySelector('.m38-rows a[href="/settings/garment-ai"]')`));
 const adminCookie=(await c('Network.getCookies',{urls:[familyOrigin]})).cookies.find(x=>x.name==='he_session');
 const api41=async(path,payload,cookie)=>{
  const r=await fetch(familyOrigin+'/api/family/'+path,{method:'POST',headers:{'content-type':'application/json',origin:familyOrigin,...(cookie?{cookie}:{})},body:JSON.stringify(payload)});
  assert.equal(r.status,200,await r.clone().text());return r;
 };
 const adminHeader=adminCookie.name+'='+adminCookie.value;
 const memberSessions38=new Map();
 const ledgerRoleAmount=3841, ledgerRoleTitle='合成角色账本对照', ledgerRoleMonth='2025-05', ledgerRoleUrl='/spending?period=month&month='+ledgerRoleMonth;
 const ledgerRoleSeed=await fetch(familyOrigin+'/api/records/purchases/role-payment',{method:'PUT',headers:{'content-type':'application/json',origin:familyOrigin,cookie:adminHeader},body:JSON.stringify({name:ledgerRoleTitle,date:'2025-05-09',category:'衣物',amount:ledgerRoleAmount})});
 assert.equal(ledgerRoleSeed.status,200);
 const roleDraft52='合成角色草稿对照';
 const roleDraftResp52=await fetch(familyOrigin+'/api/records/drafts/role-visible-draft',{method:'PUT',headers:{'content-type':'application/json',origin:familyOrigin,cookie:adminHeader},body:JSON.stringify({name:roleDraft52,kind:'books'})});
 assert.equal(roleDraftResp52.status,200);
 await open('/drafts?type=book',roleDraft52,familyOrigin);
 assert(await js('!!document.querySelector(".m52-rows .m52-row, .m52-row")&&document.querySelector(".m52-foot").textContent.includes("可在资产管理核对")'));
 await open(ledgerRoleUrl,'净投入',familyOrigin);
 assert.equal(await js('document.querySelector("[data-net]").dataset.net'),String(ledgerRoleAmount));
 await api41('nickname',{nickname:'妈妈'},adminHeader);
 for(const [memberRole,memberName,email] of [['editor','爸爸','m41-editor@example.test'],['viewer','奶奶','m41-viewer@example.test']]){
  const d=await (await api41('new-invite',{role:memberRole,days:'1'},adminHeader)).json();
  await api41('code',{email});const signed=await api41('verify',{email,code:codes.get(email)});
  const cookie=signed.headers.get('set-cookie').split(';')[0];
  memberSessions38.set(memberRole,cookie);
  await api41('nickname',{nickname:memberName},cookie);await api41('accept',{token:d.path.split('/').pop()},cookie);
 }
 const editorHeader38=memberSessions38.get('editor');
 const showFamilySession38=async cookie=>assert((await c('Network.setCookie',{url:familyOrigin,path:'/',name:'he_session',value:cookie.slice('he_session='.length),httpOnly:true,sameSite:'Lax'})).success);
 await showFamilySession38(editorHeader38);
 await open('/drafts?type=book',roleDraft52,familyOrigin);
 assert(await js('!!document.querySelector(".m52-actions [data-action=delete-draft]")&&document.querySelector(".m52-foot").textContent.includes("由家庭管理员")'));
 await open('/spending/transactions?period=month&month='+ledgerRoleMonth,ledgerRoleTitle,familyOrigin);
 assert(await js('!document.querySelector("[data-ledger-restricted]")'));
 await open('/settings','编辑成员',familyOrigin);
 assert(await js('["/drafts","/tasks","/help","/settings/account"].every(path=>[...document.querySelectorAll(".m38-rows a")].some(a=>a.pathname===path))&&["/settings/data","/settings/assets"].every(path=>![...document.querySelectorAll(".m38-rows a")].some(a=>a.pathname===path))'));
 assert.equal((await fetch(familyOrigin+'/api/media',{headers:{cookie:editorHeader38}})).status,403);
 await showFamilySession38(adminHeader);
 await open('/settings/family','邀请新成员',familyOrigin);
 await js(`(()=>{const real=window.fetch.bind(window);window.m41Requests=0;
  window.fetch=(url,opts)=>url==='/api/family/new-invite'&&opts?.method==='POST'?
   new Promise(resolve=>{window.m41Requests++;window.m41Release=()=>{window.fetch=real;resolve(real(url,opts));};}):real(url,opts);
  const f=document.querySelector('[data-form=family-invite]');f.requestSubmit();f.querySelector('[value=viewer]').click();f.requestSubmit();
 })()`);
 await wait('typeof window.m41Release==="function"');
 assert(await js(`(()=>{const f=document.querySelector('[data-form=family-invite]');return f.getAttribute('aria-busy')==='true'&&f.querySelector('[type=submit]').disabled&&f.querySelector('input:checked').value==='editor'&&f.querySelector('[role=status]').textContent.includes('正在生成')&&!!document.querySelector('.m41-head a[href="/settings"]');})()`));
 assert.equal(await js('window.m41Requests'),1);
 await js('window.m41Release();void 0');
 await wait('!!document.querySelector("#family-share")');
 assert.deepEqual((await fetch(familyOrigin+'/api/family/members',{headers:{cookie:adminHeader}}).then(r=>r.json())).invites.map(x=>x.role),['editor']);
 const pendingBeforeCopy41=await js('document.querySelector("[data-action=family-revoke]").dataset.value');
 await api41('revoke-invite',{id:pendingBeforeCopy41},adminHeader);
 await click('[data-action=family-copy]');
 await wait('!document.querySelector("#family-share")&&document.querySelector("#notice").textContent.includes("没有复制")');
 await open('/settings/family','邀请新成员',familyOrigin);await click('input[name=role][value=viewer]');await fill('select[name=days]','1');await js('document.querySelector("[data-form=family-invite]").requestSubmit()');await wait('!!document.querySelector("#family-share")');
 const invite=await js('new URL(document.querySelector("#family-share").value).pathname');
 await wait('document.querySelector(".m41-share-result").textContent.includes("有效至")');

 await open('/settings/family','待接受邀请（1）',familyOrigin);await snap('family-members');
 assert(await js('document.querySelectorAll(".m41-role").length===3&&document.querySelector(".m41-role.is-admin").textContent==="管理员"&&document.querySelector(".m41-role.is-editor").textContent==="编辑"&&document.querySelector(".m41-role.is-viewer").textContent==="只读"'));
 for(const width of [390,320])if(shouldSnap('m41-members-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m41-members-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await advance(20*60_000);await api41('code',{email:address});
 const otherDevice49=(await api41('verify',{email:address,code:codes.get(address)})).headers.get('set-cookie').split(';')[0];
 await open('/settings/account','登录设备',familyOrigin);
 await wait('document.querySelectorAll(".m49-device").length===2');
 await js(`(()=>{const real=window.fetch.bind(window);let fail=true;window.fetch=(u,...o)=>u==='/api/family/devices'&&fail?(fail=false,Promise.resolve(new Response('{"error":"fixture temporary outage"}',{status:503}))):real(u,...o);})()`);
 await click('.m49-head a');await wait('location.pathname==="/settings"');
 await click('.m38-house');await wait('!!document.querySelector(".m49-identity")&&[...document.querySelectorAll(".m49-hint")].some(e=>e.textContent.includes("并不表示没有其他会话"))');
 assert(await js('!document.body.textContent.includes("没有其他有效会话")&&!document.querySelector("[data-action=family-devices]")'));
 await click('.m49-hint a[href="/settings/account"]');await wait('document.querySelectorAll(".m49-device").length===2');

 assert(await js('document.querySelector(".m49-verified").textContent==="已验证"'));
 for(const width of [390,320])if(shouldSnap('m49-account-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m49-account-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js('window.confirm=()=>false');await click('[data-action=family-devices]');
 assert.equal((await fetch(familyOrigin+'/api/family/session',{headers:{cookie:otherDevice49}}).then(r=>r.json())).account.role,'admin');
 await js('window.confirm=()=>true');await click('[data-action=family-devices]');
 await wait('document.querySelectorAll(".m49-device").length===1');
 assert.equal((await fetch(familyOrigin+'/api/family/session',{headers:{cookie:otherDevice49}}).then(r=>r.json())).account,null);
 assert.equal((await fetch(familyOrigin+'/api/family/session',{headers:{cookie:adminHeader}}).then(r=>r.json())).account.role,'admin');
 await click('.m49-delete summary');assert(await js('document.querySelector(".m49-delete a.m49-link")?.textContent.includes("家庭成员与管理权")'));await click('[data-action=family-security][data-value=delete-account]');
 await wait('document.querySelector("dialog").open&&document.querySelector("dialog").textContent.includes("注销本人账号")');
 await click('#sheet [data-action=close]');await snap('family-account');
 const revoked42=await (await api41('new-invite',{role:'editor',days:'1'},adminHeader)).json();
 const pending42=await fetch(familyOrigin+'/api/family/members',{headers:{cookie:adminHeader}}).then(r=>r.json());
 await api41('revoke-invite',{id:pending42.invites.find(v=>v.role==='editor').id},adminHeader);
 await c('Network.clearBrowserCookies');
 const beforeInvite42=requests.length;await open(invite,'先登录家长账号',familyOrigin);assert(!requests.slice(beforeInvite42).includes(familyOrigin+'/api/records'));await click('a[href^="/auth/login?returnTo="]');await wait('location.pathname==="/auth/login"');
 const guest='viewer@example.test';await fill('[name=email]',guest);await click('[data-action=family-code]');await wait('document.querySelector(".family-code-status").textContent.includes("验证码已发送")');
 for(const width of [390,320])if(shouldSnap('m06b-sent-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m06b-sent-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await js(`(()=>{const t=new DataTransfer();const code=${JSON.stringify(codes.get(guest))};t.setData('text/plain',code.slice(0,3)+' '+code.slice(3));document.querySelector('[name=code]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,bubbles:true,cancelable:true}));})()`);
 assert.equal(await js('document.querySelector("[name=code]").value'),codes.get(guest));
 await click('[name=consent]');await submit();
 await wait('!!document.querySelector("[data-action=family-accept]")');await snap('family-invite');
 const inviteGuest42=(await c('Network.getCookies',{urls:[familyOrigin]})).cookies.find(x=>x.name==='he_session');
 await api41('nickname',{nickname:'奶奶'},inviteGuest42.name+'='+inviteGuest42.value);
 const beforeSigned42=requests.length;
 await open(invite,'确认加入家庭',familyOrigin);
 assert(!requests.slice(beforeSigned42).includes(familyOrigin+'/api/records'));
 assert(await js('document.querySelector(".m42-account strong").textContent==="奶奶" && document.querySelector(".m42-info b").textContent==="只读"'));
 for(const width of [390,320])if(shouldSnap('m42-invite-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m42-invite-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await c('Network.setBlockedURLs',{urls:[familyOrigin+'/api/records']});
 await click('[data-action=family-accept]');
 await wait('document.querySelector("main").textContent.includes("已经加入家庭，暂时没能载入")&&!!document.querySelector("[data-action=m51-retry]")');
 assert(!await js('!!document.querySelector("[data-action=family-accept]")'));
 await c('Network.setBlockedURLs',{urls:[]});
 await click('[data-action=m51-retry]');await wait('location.pathname==="/today"');

 await c('Page.navigate',{url:familyOrigin+'/auth/login?returnTo='+encodeURIComponent('/help?article=accounts#privacy')});
 await wait('location.pathname==="/help"&&location.hash==="#privacy"');
 await c('Page.navigate',{url:familyOrigin+'/auth/login?returnTo='+encodeURIComponent('/books/%2F')});
 await wait('location.pathname==="/today"');
 await c('Page.navigate',{url:familyOrigin+invite});await wait('location.pathname==="/today"&&!!document.querySelector("main")');
 await open(revoked42.path,'这份邀请已经撤销',familyOrigin);
 assert(await js('!document.querySelector("[data-action=family-accept]")'));

 await open('/settings','数据管理',familyOrigin);
 assert(await js('document.querySelector(".m38-house").textContent.includes("查看成员")&&["/settings/data","/settings/assets","/drafts"].every(path=>![...document.querySelectorAll(".m38-rows a")].some(a=>a.pathname===path))&&["/tasks","/help","/settings/account","/settings/preferences"].every(path=>[...document.querySelectorAll(".m38-rows a")].some(a=>a.pathname===path))'));
 await click('.m38-rows a[href="/tasks"]');await wait('location.pathname==="/tasks"&&document.querySelector("main").textContent.includes("任务中心")&&!!document.querySelector("[data-m47-synced]")');
 assert(await js('document.querySelector(".m47-empty a")?.pathname==="/wardrobe"&&!document.querySelector(".m47-empty").textContent.includes("拍照录入")'));
 await click('.m47-empty a');await wait('location.pathname==="/wardrobe"');
 const chip47=Buffer.from((await js(`(()=>{const cv=document.createElement('canvas');cv.width=cv.height=32;cv.getContext('2d').fillRect(0,0,32,32);return cv.toDataURL('image/jpeg');})()`)).split(',')[1],'base64');
 const header47=Buffer.alloc(4);header47.writeUInt32BE(chip47.length);
 const media47=await fetch(familyOrigin+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream',origin:familyOrigin,cookie:adminHeader},body:Buffer.concat([header47,chip47,chip47])});
 assert.equal(media47.status,200);const {preview:preview47}=await media47.json();
 const garment47=await fetch(familyOrigin+'/api/records/garments/viewer-task',{method:'PUT',headers:{'content-type':'application/json',origin:familyOrigin,cookie:adminHeader},body:JSON.stringify({name:'合成待核对衣物',category:'上装',photo:preview47})});
 assert.equal(garment47.status,200);
 const submit47=await fetch(familyOrigin+'/api/jobs',{method:'POST',headers:{'content-type':'application/json',origin:familyOrigin,cookie:adminHeader},body:JSON.stringify({type:'photo-check',kind:'garments',target:'viewer-task'})});
 assert.equal(submit47.status,200);const task47=(await submit47.json()).id;
 await open('/tasks','任务中心',familyOrigin);
 const taskLink47='.m47-task[href^="/tasks/'+task47+'?"]';
 await wait('document.querySelector('+JSON.stringify(taskLink47)+')?.textContent.includes("待确认")',9000);
 assert(await js('document.querySelector('+JSON.stringify(taskLink47)+').textContent.includes("查看详情")&&!document.querySelector('+JSON.stringify(taskLink47)+').textContent.includes("去确认")'));
 await click(taskLink47);await wait('location.pathname==="/tasks/'+task47+'"&&document.querySelector("main").textContent.includes("待确认")');
 assert(await js('!document.querySelector("[data-action=media-confirm],[data-action=media-retry],[data-action=media-cancel]")'));
 await showFamilySession38(adminHeader);await open('/tasks','任务中心',familyOrigin);
 await wait('document.querySelector('+JSON.stringify(taskLink47)+')?.textContent.includes("去确认")');
 await showFamilySession38(inviteGuest42.name+'='+inviteGuest42.value);
 const deniedLedger='当前角色不能查看家庭账本';
 const viewerLedgerState=await fetch(familyOrigin+'/api/records',{headers:{cookie:inviteGuest42.name+'='+inviteGuest42.value}}).then(r=>r.json());
 assert.equal(viewerLedgerState.purchases,undefined);
 assert.equal(viewerLedgerState.drafts,undefined);
 assert.equal(viewerLedgerState.draftLastSaved,undefined);
 await open('/drafts?type=book','当前角色不能查看录入草稿',familyOrigin);
 assert(await js('!document.querySelector(".m52-count,.m52-row,.m52-new,.m52-foot")&&!document.querySelector("main").textContent.includes('+JSON.stringify(roleDraft52)+')'));
 await click('main a[href="/wardrobe"]');await wait('location.pathname==="/wardrobe"');
 await open('/today','今日穿搭',familyOrigin);
 await click('nav [data-main-tab="/spending"]');
 await wait('location.pathname==="/spending"&&!!document.querySelector("[data-ledger-restricted]")');
 assert(await js('!document.querySelector("[data-net]")&&document.querySelector("main").textContent.includes("不能查看家庭账本")'));
 for(const path of ['/spending/transactions','/spending/purchases/new','/spending/purchases/role-payment','/spending/missing-prices']){
  await open(path,deniedLedger,familyOrigin);
  assert(await js('!!document.querySelector("[data-ledger-restricted]")&&!document.querySelector("main").textContent.includes('+JSON.stringify(ledgerRoleTitle)+')'));
 }

 await open('/settings/family','仅家庭管理员可查看完整成员及管理邀请。',familyOrigin);
 assert(await js('document.querySelectorAll(".m41-person").length===1&&!document.querySelector(".m41-invite")'));
 const copyViewerSeed=await fetch(familyOrigin+'/api/records/garments/copy-viewer-garment',{method:'PUT',headers:{'content-type':'application/json',origin:familyOrigin,cookie:adminHeader},body:JSON.stringify({name:'合成只读外套',category:'上装'})});
 assert.equal(copyViewerSeed.status,200,await copyViewerSeed.text());
 await open('/wardrobe/items/copy-viewer-garment','合成只读外套',familyOrigin);
 assert(!await js('!!document.querySelector("[data-action=m12-copy-garment]")'));
 const declinedCopy=await fetch(familyOrigin+'/api/records/drafts/viewer-copy-check',{method:'PUT',headers:{'content-type':'application/json',origin:familyOrigin,cookie:inviteGuest42.name+'='+inviteGuest42.value},body:JSON.stringify({name:'合成只读外套',kind:'garments'})});
 assert.equal(declinedCopy.status,403);assert.equal((await declinedCopy.json()).error,'当前角色没有编辑权限');
 const viewerRequests43=requests.length;
 await open('/settings/preferences?tab=display','显示与无障碍',familyOrigin);
 assert(await js('document.querySelector("#display").open&&!document.querySelector("#weather-profile")'));
 await fill('[name=displayScale]','large');await js('document.querySelector("[name=displayScale]").dispatchEvent(new Event("change",{bubbles:true}))');
 assert(await js('document.documentElement.dataset.scale==="large"'));
 await submit();await wait('location.pathname==="/settings"');
 await open('/settings/preferences?tab=display','显示与无障碍',familyOrigin);
 assert(await js('document.querySelector("[name=displayScale]").value==="large"&&document.documentElement.dataset.scale==="large"'));
 assert(!requests.slice(viewerRequests43).includes(familyOrigin+'/api/records/child/preferences'));
 await open('/settings/family','仅家庭管理员可查看完整成员及管理邀请。',familyOrigin);
 assert.equal(await js('document.documentElement.dataset.scale'),'large');

 await open('/settings/privacy','暂无云端处理授权',familyOrigin);
 assert(await js('![...document.querySelectorAll(".m44-actions a")].some(a=>a.pathname==="/settings/assets")'));
 await open('/settings/assets','此页面仅向家庭管理员开放。',familyOrigin);
 for(const p of ['/settings/account','/settings/family',invite]){
  const r=await fetch(familyOrigin+p);assert.equal(r.status,200);
 }
 // The existing fake invite recipient switches to a new household in the same JS document.
 await open('/bookshelf?theme=语言&q=旧小屋筛选','宝贝书架',familyOrigin);
 const tabOldHousehold=await js('fetch("/api/family/session").then(r=>r.json()).then(x=>x.account)');
 assert.equal(tabOldHousehold.role,'viewer');
 await js('window.tabResumeDocument=true;window.confirm=()=>true;void 0');
 await click('nav [data-main-tab="/growth"]');await wait('location.pathname==="/growth"');
 await click('a[aria-label="设置"]');await wait('location.pathname==="/settings"');
 await click('a[href="/settings/family"]');await wait('!!document.querySelector("[data-action=family-leave]")');
 await click('[data-action=family-leave]');await wait('location.pathname==="/onboarding"');
 await fill('[name=name]','新建的合成小屋');await submit();await wait('location.search.includes("step=child")');
 await fill('[name=nickname]','另一个合成孩子');await fill('[name=birth]','2024-06');await submit();
 await wait('location.search.includes("preferences")');await submit();await wait('location.pathname==="/today"');
 const tabNewHousehold=await js('fetch("/api/family/session").then(r=>r.json()).then(x=>x.account)');
 assert.equal(tabNewHousehold.id,tabOldHousehold.id);
 assert.notEqual(tabNewHousehold.home,tabOldHousehold.home);assert.equal(tabNewHousehold.role,'admin');
 assert(await js('window.tabResumeDocument===true'));
 await click('nav [data-main-tab="/bookshelf"]');await wait('location.pathname==="/bookshelf"&&location.search===""');
 assert.equal(await js('document.querySelector(".m03-search [name=q]").value'),'');
 // M03: no demo books, then seven real holdings and distinct older/newer reading logs.
 const putShelf=async(kind,id,value)=>{
  const r=await fetch(shelfOrigin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(value)});
  assert.equal(r.status,200,await r.text());
 };
 await putShelf('settings','home',{demo:false,nickname:'书架测试'});
 await open('/bookshelf','书架现在还空着',shelfOrigin);
 assert(await js('[...document.querySelectorAll("main a")].some(a=>a.pathname==="/books/new"&&new URL(a.href).searchParams.get("fromShelf")==="1")'));
 const unknownPhoto='/assets/samples/books/m03-smoke-intentionally-missing.webp';
 for(let n=7;n>=1;n--){
  await putShelf('books','shelf-'+n,{name:'书架验收第 '+n+' 本',tag:'认知',status:n===1?'借出':'常读',...(n===2?{photo:unknownPhoto,isbn:'9787533256739'}:n===3?{photo:m23Cover}:{})});
  await nap(3); // Persisted listing sorts by most recent update.
 }
 await putShelf('reading','shelf-log-1',{bookId:'shelf-1',name:'借出的一本',date:'2026-01-08',minutes:5,mood:'喜欢'});
 await putShelf('reading','shelf-log-2',{bookId:'shelf-2',name:'目前家里的一本',date:'2026-01-06',minutes:5,mood:'喜欢'});
 await open('/bookshelf?theme=艺术','没找到匹配的图书',shelfOrigin);
 assert(await js(`(()=>{
  const f=document.querySelector('.m03-filters'),chips=[...f.querySelectorAll('a')],active=f.querySelector('[aria-current=true]'),rect=f.getBoundingClientRect(),inside=active.getBoundingClientRect();
  return chips.every(a=>a.offsetTop===chips[0].offsetTop)&&f.scrollWidth>f.clientWidth&&inside.left>=rect.left&&inside.right<=rect.right&&active.textContent==='艺术';
 })()`));

 await open('/bookshelf?tag=认知&q=书架验收','宝贝书架',shelfOrigin);
 await wait('document.querySelectorAll(".m03-book").length===6');
 await wait('!document.querySelector(`#shelf-book-shelf-2 img[data-shelf-photo]`)');
 assert(bad.includes(shelfOrigin+unknownPhoto),'failed-cover fixture must encounter an actual resource error');
 assert.equal(await js('document.querySelector(`#shelf-book-shelf-2 .m03-cover-title`).textContent.trim()'),'书架验收第 2 本');
 assert(await js('(()=>{const book=document.querySelector("#shelf-book-shelf-3");return getComputedStyle(book.querySelector("img[data-shelf-photo]")).objectFit==="contain"&&getComputedStyle(book.querySelector(".m03-cover-title")).opacity==="0"})()'));
 assert(await js('!!document.querySelector(".m03-book").querySelector(".loan")'));
 assert.equal(await js('new URL(document.querySelector(".m03-reading a").href).searchParams.get("bookId")'),'shelf-2');
 assert.equal(await js('new URL(document.querySelector(".m03-reading a").href).searchParams.get("fromShelf")'),'1');
 assert(await js('document.querySelector(".m03-read-info").textContent.includes("已共读 1 次")'));
 assert(await js('document.querySelector("#shelf-book-shelf-2 .m03-state.liked").textContent==="喜欢"&&document.querySelector(".m03-reading-like").textContent==="喜欢"'));
 await click('.m03-pager a');await wait('new URL(location.href).searchParams.get("page")==="2" && document.querySelectorAll(".m03-book").length===1');
 assert.equal(await js('document.querySelector(".m03-book").pathname'),'/books/shelf-7');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:560,deviceScaleFactor:1,mobile:true});
 await wait('innerWidth===320&&innerHeight===560');
 await js('scrollTo(0,150);void 0');await wait('scrollY>24');
 const shelfScroll=await js('scrollY');
 await click('nav [data-main-tab="/spending"]');await wait('location.pathname==="/spending"');
 await click('.m05-cats a[href*="category=%E8%A1%A3"]');await wait('new URL(location.href).searchParams.get("category")==="衣物"');
 await click('nav [data-main-tab="/bookshelf"]');
 await wait('location.pathname==="/bookshelf"&&new URL(location.href).searchParams.get("page")==="2"&&new URL(location.href).searchParams.get("q")==="书架验收"&&Math.abs(scrollY-'+shelfScroll+')<3');
 assert(await js('new URL(location.href).searchParams.get("theme")==="认知"||new URL(location.href).searchParams.get("tag")==="认知"'));
 await snap('m01d-tab-resume-320');
 await click('nav [data-main-tab="/spending"]');
 await wait('location.pathname==="/spending"&&new URL(location.href).searchParams.get("category")==="衣物"');
 await click('nav [data-main-tab="/bookshelf"]');await wait('new URL(location.href).searchParams.get("page")==="2"');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await click('.m03-book');await wait('location.pathname==="/books/shelf-7"');
 assert(await js('new URL(document.querySelector(".m24-head a").href).searchParams.get("page")==="2"'));
 await click('.m24-head a:first-child');
 await wait('location.pathname==="/bookshelf"&&new URL(location.href).searchParams.get("q")==="书架验收"&&new URL(location.href).searchParams.get("theme")==="认知"&&new URL(location.href).searchParams.get("page")==="2"&&location.hash==="#shelf-book-shelf-7"');
 assert(await js('document.querySelector(".m03-book.m03-returned").getBoundingClientRect().top<innerHeight&&document.querySelector(".m03-book.m03-returned").getBoundingClientRect().bottom>0'));
 await snap('m03e-explicit-back-390');
 await click('.m03-book');await wait('location.pathname==="/books/shelf-7"');
 await js('history.back(); void 0');await wait('location.pathname==="/bookshelf" && new URL(location.href).searchParams.get("page")==="2" && document.querySelectorAll(".m03-book").length===1');
 await fill('[name=q]','978-7-5332-5673-9');await submit();
 await wait('!new URL(location.href).searchParams.has("page") && document.querySelectorAll(".m03-book").length===1 && !!document.querySelector(`#shelf-book-shelf-2`)');
 await fill('[name=q]','不存在的书名');await submit();
 await wait('document.querySelector("main").textContent.includes("没找到匹配的图书")');
 assert(await js('!document.querySelector("main").textContent.includes("书架现在还空着")'));
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await open('/bookshelf?tag=认知','宝贝书架',shelfOrigin);
 await wait('document.querySelectorAll(".m03-book").length===6');
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('bookshelf-narrow');
 await putShelf('books','shelf-return-set',{name:'合成套装回程',format:'set',setCount:2,tag:'认知'});
 await open('/bookshelf?theme='+encodeURIComponent('认知')+'&q='+encodeURIComponent('合成套装回程'),'合成套装回程',shelfOrigin);
 await click('.m03-book');await wait('location.pathname==="/book-sets/shelf-return-set"');
 await click('.m25-head a:first-child');
 await wait('location.pathname==="/bookshelf"&&location.hash==="#shelf-book-shelf-return-set"&&new URL(location.href).searchParams.get("q")==="合成套装回程"');
 assert(await js('document.querySelector(".m03-book.m03-returned").getBoundingClientRect().top<innerHeight'));
 await snap('m03e-explicit-back-320');
 assert.equal((await fetch(shelfOrigin+'/api/records/books/shelf-return-set',{method:'DELETE'})).status,200);

 // M04: one real category inferred across an independent observation and repeat library readings.
 const putGrowth=async(kind,id,value)=>{
  const r=await fetch(growthOrigin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(value)});
  assert.equal(r.status,200,await r.text());
 };
 await putGrowth('settings','home',{demo:false,nickname:'合成数据',avatarPreset:'whale'});
 await open('/growth','一起记录第一个成长瞬间',growthOrigin);
 assert.equal(await js('document.querySelectorAll(".m04-node[data-lit=yes]").length'),0);
 assert(await js('document.querySelector(".page-account .avatar").src.endsWith("prop-whale-plush.webp")'));
 assert.equal(await js('document.querySelector(".m04-tree-spark")'),null);
 assert(await js('document.documentElement.scrollWidth===innerWidth && [...document.querySelectorAll(".m04-node")].every(n=>n.getBoundingClientRect().height>=44)'));
 await open('/growth/observations/new?nodeId=bad','记下一点小成长',growthOrigin);
 assert.equal(await js('document.querySelector("[name=tag]").value'),'');
 await open('/growth','宝贝的成长树',growthOrigin);
 await click('.m04-node[data-node="感官"]');await wait('location.pathname.startsWith("/growth/nodes/") && document.querySelector("main").textContent.includes("尚待探索")');
 await click('a[href*="/growth/observations/new?nodeId"]');await wait('document.querySelector("form[data-form=observation]")');
 assert.equal(await js('document.querySelector("[name=tag]").value'),'感官');
 await fill('[name=name]','发现叶子变黄');
 await fill('[name=date]','2026-12-07');await fill('[name=notes]','散步时，孩子指着路边的树说：「树叶变黄了，好像秋天要过去了。」');await click('[name=evidence][value=tried]');
 await js(`['date','notes'].forEach(n=>document.querySelector('[data-form=observation] [name='+n+']').dispatchEvent(new Event('input',{bubbles:true})))`);
 assert(await js('document.querySelector("[data-m32-date]").textContent==="2026年12月7日" && document.querySelector("[data-m32-count]").textContent===document.querySelector("[name=notes]").value.length+" / 200"'));
 await js(`(async()=>{const cv=document.createElement('canvas');cv.width=210;cv.height=180;const c=cv.getContext('2d');const g=c.createLinearGradient(0,0,185,175);g.addColorStop(0,'#ded097');g.addColorStop(.53,'#7f804c');g.addColorStop(1,'#5e693d');c.fillStyle=g;c.fillRect(0,0,210,180);c.strokeStyle='#785539';c.lineWidth=4;c.beginPath();c.moveTo(2,29);c.bezierCurveTo(83,34,135,55,210,27);c.stroke();for(const [x,y,theta,col] of [[44,75,-.49,'#dcb343'],[109,96,.2,'#efc964'],[165,70,.45,'#dba949']]){c.save();c.translate(x,y);c.rotate(theta);c.fillStyle=col;c.beginPath();c.moveTo(0,-43);c.bezierCurveTo(26,-20,39,17,0,52);c.bezierCurveTo(-37,20,-22,-12,0,-43);c.fill();c.strokeStyle='#8e6e34';c.lineWidth=1.1;c.beginPath();c.moveTo(0,-50);c.lineTo(0,50);for(let k=-20;k<=32;k+=13){c.moveTo(0,k);c.lineTo(15,k-10);c.moveTo(0,k+5);c.lineTo(-15,k-4);}c.stroke();c.restore();}const b=await new Promise(r=>cv.toBlob(r,'image/png'));const d=new DataTransfer();d.items.add(new File([b],'synthetic-leaf.png',{type:'image/png'}));const el=document.querySelector('[data-photo]');el.files=d.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('document.querySelector("#photo-frame img")?.src.startsWith("blob:")');
 const pendingObservationPhoto=await js('document.querySelector("#photo-frame img").src');
 const pendingObservationUploads=requests.filter(x=>x.endsWith('/api/media')).length;
 await click('[data-action=m32-zoom][data-value=edit]');
 await wait('!!document.querySelector("dialog[open] figure img")');
 assert.equal(await js('document.querySelector("dialog figure img").src'),pendingObservationPhoto);
 await js('document.querySelector("dialog").close()');
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,pendingObservationUploads);

 await js(`(()=>{const real=window.fetch.bind(window);window.fetch=(url,opts)=>{
  if(url==='/api/media'&&opts.method==='POST')return new Promise(resolve=>{window.m32Media=()=>resolve(real(url,opts));});
  if(url.startsWith('/api/records/observations/')&&opts.method==='PUT')return new Promise((resolve,reject)=>{window.m32Write=async()=>{window.fetch=real;try{const response=await real(url,opts);window.m32Receipt=await response.json();throw new TypeError('synthetic lost observation receipt');}catch(error){reject(error);}};});
  return real(url,opts);};})()`);
 await submit();await wait('typeof window.m32Media==="function"');
 assert(await js(`[...document.querySelectorAll('[data-form=observation] input,[data-form=observation] textarea,[data-form=observation] select,[data-form=observation] button')].filter(b=>b.dataset.action!=='m32-refresh'||!b.hidden).every(b=>b.disabled)`));
 await js(`(async()=>{const cv=document.createElement('canvas');cv.width=400;cv.height=200;const b=await new Promise(r=>cv.toBlob(r,'image/png'));const d=new DataTransfer();d.items.add(new File([b],'synthetic-replacement.png',{type:'image/png'}));const el=document.querySelector('[data-photo]');el.files=d.files;el.dispatchEvent(new Event('change',{bubbles:true}));window.m32Media();})()`);
 await wait('typeof window.m32Write==="function"');
 assert(await js('document.querySelector("[data-photo]").disabled'));
 await js('window.m32Write();window.m32Write=null;void 0');
 await wait('document.querySelector("[data-m32-status]")?.textContent.includes("未能收到保存回执")');
 const exactObservation=await js('window.m32Receipt');
 assert.match(exactObservation.photo,/^\/api\/media\//);
 assert.equal(exactObservation._rev,1);
 assert(await js('document.querySelector("[data-form=observation] [type=submit]").disabled'));
 await click('[data-action=m32-refresh]');
 await wait('location.pathname.startsWith("/growth/nodes/") && document.querySelector("main").textContent.includes("发现叶子变黄")');
 assert.deepEqual((await fetch(growthOrigin+'/api/records').then(r=>r.json())).observations,[exactObservation]);
 assert.equal(requests.filter(x=>x.endsWith('/api/media')).length,pendingObservationUploads+1);
 assert(await js('document.querySelector(".growth-badges").textContent.includes("尝试过")'));
 await open('/growth','发现叶子变黄',growthOrigin);
 assert.equal(await js('document.querySelector(".m04-source").textContent.trim()'),'查看观察');
 assert.equal(await js('new URL(document.querySelector(".m04-card .actions a").href).searchParams.get("nodeId")'),'感官');
 await click('.m04-source');await wait('location.pathname.startsWith("/growth/observations/")&&document.querySelector("main").textContent.includes("发现叶子变黄")');
 const edId='edition-growth-library';
 await putGrowth('editions',edId,{name:'小熊的四季',tag:'感官',photo:'/assets/samples/books/sample-book-four-seasons-thumb.webp'});
 for(const [n,d] of [[1,'2026-12-06'],[2,'2026-12-08']]){
  await putGrowth('reading','growth-reading-'+n,{editionId:edId,source:'图书馆',date:d,minutes:7,notes:'和孩子一起共读，认识四季中植物的变化。'});
 }
 await open('/growth','小熊的四季',growthOrigin);
 assert.equal(await js('document.querySelector("[data-growth-count]").textContent'),'1');
 assert(await js('document.querySelector(".m04-recent").textContent.includes("2026-12-08")'));
 assert.equal(await js('document.querySelector(".m04-source").pathname'),'/reading-logs/growth-reading-2');
 assert(await js('document.querySelector(".m04-companion").textContent.includes("同类家长观察")&&document.querySelector(".m04-companion").textContent.includes("发现叶子变黄")'));
 assert(await js('document.querySelector(".m04-companion").pathname.startsWith("/growth/observations/")&&new URL(document.querySelector(".m04-companion").href).searchParams.get("fromGrowth")==="tree"'));
 for(const width of [390,320])if(shouldSnap('m04d-growth-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  assert(await js('(()=>{const nodes=[...document.querySelectorAll(".m04-node")],boxes=nodes.map(x=>x.getBoundingClientRect());return nodes.length===6&&boxes.every((a,i)=>a.height>=44&&a.left>=0&&a.right<=innerWidth&&boxes.every((b,j)=>i===j||a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));})()'));
  assert(await js(`(()=>{const nodes=[...document.querySelectorAll('.m04-node')];return nodes.length===6&&nodes.every(a=>{
   const r=a.querySelector('.m04-node-art').getBoundingClientRect();
   return [.28,.48,.72].every(y=>a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height*y)));
  });})()`));

  await nap(85);await snap('m04d-growth-'+width);
 }
 await click('.m04-companion');
 await wait('location.pathname.startsWith("/growth/observations/")&&!!document.querySelector(".m32-read")&&document.querySelector("main").textContent.includes("发现叶子变黄")');
 await click('.m32-head a[aria-label=返回来源]');
 await wait('location.pathname==="/growth"&&document.querySelector(".m04-card").textContent.includes("小熊的四季")');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 await snap('growth-narrow');
 await click('.m04-recent');await wait('location.pathname==="/growth/timeline"');
 const m33Ids='[...document.querySelectorAll("[data-m33-id]")].map(a=>a.dataset.m33Kind==="reading"?a.dataset.m33Id:"observation")';
 assert.deepEqual(await js(m33Ids),['growth-reading-2','observation','growth-reading-1']);
 await click('.m33-month summary');await fill('[name=month]','2026-12');await submit();
 await wait('location.search.includes("month=2026-12") && document.querySelector(".m33-observed .m33-thumb")?.naturalWidth===210');
 const activeMonth='location.pathname==="/growth/timeline" && location.search.includes("month=2026-12")';
 for(const width of (shouldSnap('m33-timeline-390')?[390,320]:[320])){
  if(shouldSnap('m33-timeline-390'))await c('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:720,deviceScaleFactor:1,mobile:true});
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await snap('m33-timeline-'+width);
 }
 await click('.m33-topics summary');
 await click('.m33-topic-options a[href*="tag=%E6%84%9F%E5%AE%98"]');await wait(activeMonth+' && new URL(location.href).searchParams.get("tag")==="感官"');
 await click('.m33-related-book');
 await wait('location.pathname==='+JSON.stringify('/catalog/books/'+edId)+'&&document.querySelector(".m54-head a")?.getAttribute("aria-label")==="返回成长回忆"');
 await click('.m54-head a');
 await wait(activeMonth+' && new URL(location.href).searchParams.get("tag")==="感官"&&location.hash==="#growth-reading-growth-reading-2"');
 const observationAnchor33=await js('document.querySelector(".m33-observed").id');
 await click('.m33-observed .m33-badge');await wait('!!document.querySelector(".m32-read")');
 const observationViewPath=await js('location.pathname');
 const observationViewQuery=await js('Object.fromEntries([...new URLSearchParams(location.search)].filter(([key])=>key!=="mode"))');
 await click('.m32-read-meta a');
 await wait('location.pathname.startsWith("/growth/nodes/")&&!!document.querySelector(".m31-head a[aria-label=返回家长观察]")');
 await click('.m31-head a[aria-label=返回家长观察]');
 await wait('location.pathname==='+JSON.stringify(observationViewPath)+'&&!!document.querySelector(".m32-read")');
 assert.deepEqual(await js('Object.fromEntries(new URLSearchParams(location.search))'),observationViewQuery);
 await click('.m32-head a');await wait(activeMonth+' && new URL(location.href).searchParams.get("tag")==="感官"&&location.hash==="#'+observationAnchor33+'"');
 assert(await js('document.querySelector(".m33-returned").id==='+JSON.stringify(observationAnchor33)+'&&document.querySelector(".m33-returned").getBoundingClientRect().top<innerHeight'));
 await click('[data-m33-id="growth-reading-1"] .m33-detail');await wait('location.pathname==="/reading-logs/growth-reading-1"');
 await click('.m30-head a');await wait(activeMonth+'&&location.hash==="#growth-reading-growth-reading-1"&&!!document.querySelector(".m33-returned[data-m33-id=growth-reading-1]")');
 await click('.m33-reading .m33-related-node');await wait('location.pathname.startsWith("/growth/nodes/")');
 await click('[data-m31-evidence="growth-reading-1"] a');
 await wait('location.pathname==="/reading-logs/growth-reading-1"&&!!document.querySelector(".m30-readout")');
 await click('.m30-head a');await wait('location.pathname.startsWith("/growth/nodes/")&&location.search.includes("fromGrowth=timeline")&&location.search.includes("month=2026-12")');
 await click('.m31-add');await wait('!!document.querySelector("form[data-form=observation]")');
 await click('.m32-head a');await wait('location.pathname.startsWith("/growth/nodes/")&&location.search.includes("fromGrowth=timeline")');
 await click('.m31-head a');await wait(activeMonth+' && new URL(location.href).searchParams.get("tag")==="感官"');
 await click('a.m33-type[href*="type=observation"]');await wait('location.search.includes("type=observation") && document.querySelector("main").textContent.includes("发现叶子变黄")');
 assert.deepEqual(await js(m33Ids),['observation']);
 await click('.m33-add');await wait('!!document.querySelector("form[data-form=observation]")');
 assert.equal(await js('document.querySelector("#m32-tag").value'),'感官');
 await click('.m32-head a');await wait(activeMonth+' && location.search.includes("type=observation")');
 await click('.m33-month summary');await fill('[name=month]','2026-02');await submit();
 await wait('document.querySelector("main").textContent.includes("没有符合筛选的成长记录")');
 const sensoryPath='/growth/nodes/'+encodeURIComponent('感官');
 await open(sensoryPath,'阅读证据',growthOrigin);
 assert.deepEqual(await js('[...document.querySelectorAll("[data-m31-evidence]")].map(a=>a.dataset.m31Evidence.startsWith("growth-reading")?a.dataset.m31Evidence:"observation")'),['growth-reading-2','observation','growth-reading-1']);
 assert(await js('document.querySelector(".growth-badges").textContent.includes("尝试过") && document.querySelector(".growth-badges").textContent.includes("接触过")'));
 const sensoryRelatedBook=new URL(await js('document.querySelector("a.m31-books").getAttribute("href")'),growthOrigin);
 assert.equal(sensoryRelatedBook.pathname,'/catalog/books/'+edId);
 assert.equal(sensoryRelatedBook.searchParams.get('nodeId'),'感官');
 await js(`(()=>{const original=window.fetch.bind(window);window.fetch=(input,...args)=>{if(input==="/api/records"){window.fetch=original;return Promise.resolve(new Response(null,{status:503}));}return original(input,...args);};})()`);
 await click('[data-action=m31-refresh]');await wait('document.querySelector("[data-m31-status]").textContent.includes("仍显示上次")');
 assert.equal(await js('document.querySelectorAll("[data-m31-evidence]").length'),3);
 await click('[data-action=m31-refresh]');await wait('document.querySelector("[data-m31-status]").textContent.includes("已重新核对")');
 await click('[data-m31-evidence="growth-reading-1"] a');
 await wait('location.search.includes("mode=view")&&!!document.querySelector(".m30-readout")');
 await click('.m30-head a');await wait('location.pathname==='+JSON.stringify(sensoryPath));
 await click('[data-m31-evidence="growth-reading-1"] a');await wait(`!!document.querySelector('a[href*="mode=edit"]')`);
 await click('a[href*="mode=edit"]');await wait('!!document.querySelector("[data-action=delete]")');
 await js('window.confirm=()=>true');await click('[data-action=delete]');
 await wait('location.pathname==='+JSON.stringify(sensoryPath)+'&&document.querySelectorAll("[data-m31-evidence]").length===2');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await wait('[...document.querySelectorAll(".m31-thumb img,.m31-thumb")].filter(x=>x.tagName==="IMG").every(i=>i.complete&&i.naturalWidth>0)');
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 if(shouldSnap('m31-detail-390'))await wait('!document.querySelector("#notice").classList.contains("show")');
 await snap('m31-detail-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('m31-detail-320');
 await open('/growth/timeline?month=2026-12&tag='+encodeURIComponent('感官'),'小熊的四季',growthOrigin);
 await click('[data-m33-id="growth-reading-2"] .m33-detail');
 await wait('location.search.includes("mode=view") && !!document.querySelector(".m30-readout")');
 await click('a[href*="mode=edit"]');await wait('!!document.querySelector("[data-action=delete]")');
 await js('window.confirm=()=>true');await click('[data-action=delete]');
 await wait(activeMonth+' && new URL(location.href).searchParams.get("tag")==="感官" && document.querySelectorAll("[data-m33-id]").length===1');
 assert.deepEqual(await js(m33Ids),['observation']);
 await open('/growth/nodes/'+encodeURIComponent('感官'),'发现叶子变黄',growthOrigin);
 assert(await js('document.querySelector(".growth-badges").textContent.includes("尝试过")&&!document.querySelector(".growth-badges").textContent.includes("接触过")'));
 const observationLink='a[href^="/growth/observations/"]:not([href*="/new"])';
 await click(observationLink);await wait('document.querySelector(".m04-observation-photo")?.naturalWidth===210');
 await click('a[href*="mode=edit"]');await wait('document.querySelector("form[data-form=observation]")');
 assert.equal(await js('document.querySelector("[name=evidence]:checked").value'),'tried');
 await wait('document.querySelector("#photo-frame img")?.naturalWidth===210');
 if(shouldSnap('m32-edit-390'))await wait('!document.querySelector("#notice").classList.contains("show")');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('m32-edit-390');
 await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('m32-edit-320');
 assert(await js('document.querySelector("[data-action=m32-refresh]").hidden && getComputedStyle(document.querySelector("[data-action=m32-refresh]")).display==="none"'));
 const observed=(await fetch(growthOrigin+'/api/records').then(r=>r.json())).observations[0];
 await putGrowth('observations',observed.id,{...observed,notes:'另一页面补充：是金黄色的叶子。'});
 await click('[name=evidence][value=observed]');await submit();
 await wait('document.querySelector("[data-m32-status]")?.textContent.includes("观察有新版本")');
 assert.equal(await js('document.querySelector("[name=evidence]:checked").value'),'observed');
 await click('[data-action=m32-refresh]');await wait('document.querySelector("[name=notes]").value.includes("金黄色")');
 assert.equal(await js('document.querySelector("[name=evidence]:checked").value'),'observed');
 await submit();
 await wait('location.pathname.startsWith("/growth/nodes/")&&document.querySelector(".growth-badges")?.textContent.includes("家长观察")');
 await click(observationLink);await wait('document.querySelector(".m04-observation-photo")?.naturalWidth===210');
 if(shouldSnap('m32-view-320'))await wait('!document.querySelector("#notice").classList.contains("show")');
 await snap('m32-view-320');
 await click('a[href*="mode=edit"]');
 await click('[name=removePhoto]');await wait('document.querySelector("#photo-frame")?.textContent.includes("将移除照片")');
 await js(`(()=>{const real=window.fetch.bind(window);window.fetch=async(url,opts)=>{
  if(url.startsWith('/api/records/observations/')&&opts?.method==='PUT'){window.fetch=real;const response=await real(url,opts);window.m32EditReceipt=await response.json();throw new TypeError('synthetic lost observation edit receipt');}
  return real(url,opts);
 };})()`);
 await submit();await wait('document.querySelector("[data-m32-status]")?.textContent.includes("未能收到保存回执")');
 await click('[data-action=m32-refresh]');await wait('location.pathname.startsWith("/growth/nodes/")');
 const afterRemove=(await fetch(growthOrigin+'/api/records').then(r=>r.json())).observations[0];
 assert.equal(afterRemove.photo,'');assert.match(afterRemove.notes,/金黄色/);
 assert.deepEqual(afterRemove,await js('window.m32EditReceipt'));
 await click(observationLink);await wait('!!document.querySelector("[data-action=m32-delete]")');
 assert(await js('!document.querySelector(".m04-observation-photo")'));
 await js('window.confirm=()=>true');await click('[data-action=m32-delete]');await wait('location.pathname.startsWith("/growth/nodes/") && document.querySelector("main").textContent.includes("尚待探索")');
 if(shouldSnap('m31-empty-320'))await wait('!document.querySelector("#notice").classList.contains("show")');
 await snap('m31-empty-320');
 const grew=await fetch(growthOrigin+'/api/records').then(r=>r.json());
 assert.deepEqual([grew.books,grew.purchases,grew.reading,grew.observations],[undefined,undefined,undefined,undefined]);
 // M05: receipt-date refunds, actual category filters, date-sorted purchases and safe edits.
 await putGrowth('purchases','ledger-new',{name:'当月新书',category:'图书',amount:10000,date:'2026-01-16'});
 await putGrowth('purchases','ledger-old',{name:'以前的外套',category:'衣物',amount:7000,date:'2025-12-01',refund:1500,refundDate:'2026-01-07'});
 await putGrowth('purchases','ledger-gift',{name:'较早的赠书',category:'图书',gift:true,amount:null,date:'2026-01-02'});
 await open('/spending?month=2026-01','花费账本',growthOrigin);
 assert.equal(await js('document.querySelector("[data-net]").dataset.net'),'8500');
 assert.equal(await js('document.querySelector("[data-ledger-chart]").dataset.ledgerChart'),'signed');
 assert.equal(await js('document.querySelectorAll("[data-m05-share],.m05-ring-share").length'),0);
 assert(await js('document.querySelector(".m05-recent .m05-row h3").textContent==="当月新书"'));
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await snap('spending-signed');
 await click('.m05-cats a[href*="category=%E8%A1%A3"]');
 await wait('document.querySelector("[data-net]").dataset.net==="-1500" && location.search.includes("month=2026-01")');
 await click('.m05-period summary');
 await fill('.m05-period [name=month]','2026-02');await click('.m05-period button');
 await wait('document.querySelector("[data-net]").dataset.net==="0" && location.search.includes("month=2026-02")');
 assert.equal(await js('document.querySelector("[data-ledger-chart]").dataset.ledgerChart'),'zero');
 await open('/spending/transactions?month=2026-01&period=month','购买与退款',growthOrigin);
 assert(await js('document.querySelector(".m34-refund")?.textContent.includes("以前的外套")'));
 await open('/spending/purchases/ledger-old/edit','记录一笔购买',growthOrigin);
 await fill("[name=source]","礼物");await submit();
 await wait('document.querySelector("#notice").textContent.includes("已有退款") && location.pathname.endsWith("/edit")');
 const unchanged=(await fetch(growthOrigin+'/api/records').then(r=>r.json())).purchases.find(x=>x.id==='ledger-old');
 assert.deepEqual([unchanged.amount,unchanged.refund,unchanged.refundDate],[7000,1500,'2026-01-07']);
 // M35: open matching linked set; an excessive allocation never saves.
 await putGrowth('books','m35-set',{name:'小熊绘本套装',format:'set',setCount:4,photo:'/assets/samples/books/sample-book-snow-bear-thumb.webp'});
 await putGrowth('books','m35-extra',{name:'补充绘本',photo:'/assets/samples/books/sample-book-rainy-walk-thumb.webp'});
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/spending/purchases/new?bookId=m35-set','记录一笔购买',growthOrigin);
 await fill('[name=amount]','180.00');await fill('[name=date]','2026-12-03');
 await js("document.querySelector('[name=amount]').dispatchEvent(new Event('input',{bubbles:true}))");
 assert.equal(await js('document.querySelector("[data-m35-title]").textContent'),'小熊绘本套装 · 共4册');
 await wait('innerWidth===390 && innerHeight===844');
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m35-editor-390');
 if(shouldSnap('m35-editor-320')){
  await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth===320 && innerHeight===720');await nap(90);
  assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m35-editor-320');
  await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 }
 await click('[data-m35-pick]');await fill('[name=search]','补充');
 await js("document.querySelector('[name=search]').dispatchEvent(new Event('input',{bubbles:true}))");
 await click('[name=linked][value="books:m35-extra"]');await click('[data-m35-close]');
 await click('.m35-fold:nth-of-type(2) summary');
 await fill('[name=lineCents][data-key="books:m35-set"]','131');
 await js('window.confirm=()=>false');
 await click('.m35-head a');assert(await js('location.pathname.endsWith("/new")&&document.querySelector("[name=amount]").value==="180.00"'));
 await click('[data-m35-pick]');
 await fill('[name=category]','衣物');
 await js('document.querySelector("#m35-editor [name=category]").dispatchEvent(new Event("change",{bubbles:true}));void 0');
 assert.equal(await js('document.querySelector("#m35-editor [name=category]").value'),'图书');
 assert.equal(await js('document.querySelectorAll("#m35-editor [name=linked]:checked").length'),2);
 assert.equal(await js('[...document.querySelectorAll("[name=lineCents]")].find(x=>x.dataset.key==="books:m35-set").value'),'131');
 await click('[data-m35-close]');

 const badAllocationSelector='[name=lineCents][data-key="books:m35-set"]';
 const beforeInvalidM35=(await fetch(growthOrigin+'/api/records').then(r=>r.json())).purchases;
 await fill(badAllocationSelector,'12,5');
 await js(`document.querySelector(${JSON.stringify(badAllocationSelector)}).dispatchEvent(new Event('input',{bubbles:true}))`);
 assert(await js('document.querySelector("[data-m35-unallocated]").textContent.includes("格式不正确")'));
 await submit();
 await wait(`document.activeElement.matches(${JSON.stringify(badAllocationSelector)})&&document.activeElement.getAttribute('aria-invalid')==='true'&&document.activeElement.value==='12,5'&&document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent.includes('小熊绘本套装')`);
 assert.deepEqual((await fetch(growthOrigin+'/api/records').then(r=>r.json())).purchases,beforeInvalidM35);
 await fill(badAllocationSelector,'181');await submit();
 await wait('document.querySelector("[data-m35-status]").textContent.includes("超过实付")');
 await fill('[name=lineCents][data-key="books:m35-set"]','130');await fill('[name=lineCents][data-key="books:m35-extra"]','29');
 await js(`(()=>{
  const real=window.fetch.bind(window);
  window.fetch=(url,opts)=>{
   if(typeof url==='string'&&url.startsWith('/api/records/purchases/')&&opts?.method==='PUT'){
    return new Promise(resolve=>{window.m35FailResponse=()=>{
     window.fetch=real;resolve(new Response(JSON.stringify({error:'合成回执暂时不可用'}),{status:503,headers:{'content-type':'application/json'}}));};});
   }
   return real(url,opts);
  };
 })()`);
 await submit();await wait('typeof window.m35FailResponse==="function"');
 assert(await js(`(()=>{const f=document.querySelector('#m35-editor');return f.getAttribute('aria-busy')==='true'&&[...f.elements].every(c=>!('disabled'in c)||c.disabled)&&f.querySelector('[data-m35-status]').textContent.includes('正在保存');})()`));
 await js('window.m35FailResponse();window.m35FailResponse=null;void 0');
 await wait('!document.querySelector("#m35-editor").hasAttribute("aria-busy")&&document.querySelector("[data-m35-status]").textContent.includes("回执暂时不可用")');
 assert(await js('!document.querySelector("[name=amount]").disabled&&document.querySelector("[name=amount]").value==="180.00"'));
 assert(await js(`document.querySelector(${JSON.stringify(badAllocationSelector)}).value==='130'&&!document.querySelector(${JSON.stringify(badAllocationSelector)}).disabled`));
 assert.deepEqual((await fetch(growthOrigin+'/api/records').then(r=>r.json())).purchases,beforeInvalidM35);
 await submit();await wait('location.pathname.startsWith("/spending/purchases/")&&!location.pathname.endsWith("/new")&&document.querySelector("main").textContent.includes("待分摊")');
 const m35entry=(await fetch(growthOrigin+'/api/records').then(r=>r.json())).purchases.find(x=>x.bookId==='m35-set');
 assert.deepEqual([m35entry.amount,m35entry.date,m35entry.lines.map(x=>x.amount),m35entry.beneficiary],[18000,'2026-12-03',[13000,2900],'shared']);
 await open('/spending?month=2026-12&category='+encodeURIComponent('图书'),'待分摊',growthOrigin);
 assert(await js('document.querySelector(".m05-unallocated")?.dataset.cents==="2100"&&document.querySelector("[data-net]")?.dataset.net==="18000"'));
 await click('.m05-unallocated summary');
 for(const width of [390,320])if(shouldSnap('m05c-allocation-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await js('document.querySelector(".m05-unallocated").scrollIntoView({block:"center"})');await nap(85);await snap('m05c-allocation-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('.m05-unallocated a');await wait('location.pathname==="/spending/purchases/'+m35entry.id+'"');
 await open('/spending?month=2026-12&category='+encodeURIComponent('衣物'),'花费账本',growthOrigin);
 assert(await js('!document.querySelector(".m05-unallocated")'));
 // Keep the M34 reporting fixture independent of the M35 synthetic order.
 assert.equal((await fetch(growthOrigin+'/api/records/purchases/'+m35entry.id,{method:'DELETE'})).status,200);
 // M36 visible summary and legacy row, add and correct one actual new refund.
 const cover36='/assets/samples/books/sample-book-snow-bear-thumb.webp';
 await putGrowth('purchases','m36-order',{name:'小熊绘本套装',category:'图书',bookId:'m35-set',photo:cover36,amount:18000,date:'2026-12-03',refund:4000,refundDate:'2026-12-08'});
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/spending/purchases/m36-order','购买详情',growthOrigin);
 await wait('innerWidth===390 && innerHeight===844 && document.querySelector("[data-m36-net]").dataset.m36Net==="14000"');
 assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m36-detail-390');
 if(shouldSnap('m36-detail-320')){
  await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth===320 && innerHeight===720');await nap(85);
  assert(await js('document.documentElement.scrollWidth<=innerWidth'));await snap('m36-detail-320');
  await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 }
 await click('.m36-add');await wait('location.search.includes("refund-new")&&!!document.querySelector("[data-form=refund]")');
 assert.equal(await js('document.querySelector("[name=refundDate]").value'),'');
 await fill('[name=refund]','10');await fill('[name=refundDate]','2027-01-02');await fill('[name=reason]','退差价');
 const staleRefund36=(await (await fetch(growthOrigin+'/api/records')).json()).purchases.find(x=>x.id==='m36-order');
 await putGrowth('purchases','m36-order',{...staleRefund36,channel:'并发补齐渠道'});
 await js(`(()=>{
  const real=window.fetch.bind(window);
  window.fetch=(url,opts)=>typeof url==='string'&&url.startsWith('/api/records/purchases/m36-order/refunds/')&&opts?.method==='PUT'?
   new Promise(resolve=>{window.m36ReleaseConflict=()=>{window.fetch=real;resolve(real(url,opts));};}):real(url,opts);
 })()`);
 await submit();await wait('typeof window.m36ReleaseConflict==="function"');
 assert(await js(`(()=>{const f=document.querySelector('[data-form=refund]');return f.getAttribute('aria-busy')==='true'&&[...f.elements].every(c=>!('disabled' in c)||c.disabled)&&f.querySelector('[data-m36-panel-status]').textContent.includes('正在保存');})()`));
 await js('window.m36ReleaseConflict();window.m36ReleaseConflict=null;void 0');
 await wait('!!document.querySelector("[data-m36-reload=refund]")');
 assert(await js('!document.querySelector("[data-form=refund]").hasAttribute("aria-busy")&&!document.querySelector("[name=refund]").disabled&&document.querySelector("[name=refund]").value==="10"'));

 await click('[data-m36-reload=refund]');
 await wait('document.querySelector("[data-m36-panel-status]").textContent.includes("已更新可退金额")');
 assert.deepEqual(await js('["refund","refundDate","reason"].map(k=>document.querySelector("[data-form=refund]").elements[k].value)'),['10','2027-01-02','退差价']);
 assert.equal((await (await fetch(growthOrigin+'/api/records')).json()).purchases.find(x=>x.id==='m36-order').refund,4000);
 await submit();
 await wait('document.querySelector("[data-m36-net]").dataset.m36Net==="13000"&&document.querySelector(".m34-refund-focus time").dateTime==="2027-01-02"');
 assert.deepEqual((await fetch(growthOrigin+'/api/records').then(x=>x.json())).purchases.find(x=>x.id==='m36-order').refunds.map(r=>r.amount),[4000,1000]);

 await click('.m34-refund-focus .m36-correct');await wait('location.search.includes("panel=refund")');
 await fill('[name=refund]','15');await submit();await wait('document.querySelector("[data-m36-net]").dataset.m36Net==="12500"');
 const m36Read=async()=> (await fetch(growthOrigin+'/api/records').then(r=>r.json())).purchases.find(x=>x.id==='m36-order');
 assert.deepEqual((await m36Read()).refunds.map(r=>r.amount),[4000,1500]);
 await js('window.confirm=()=>true');await click('.m34-refund-focus .m36-void');await wait('document.querySelector("[data-m36-net]").dataset.m36Net==="14000"');
 assert.deepEqual((await m36Read()).refunds.map(r=>r.key),['legacy']);
 assert.equal((await fetch(growthOrigin+'/api/records/purchases/m36-order',{method:'DELETE'})).status,200);
 // M37: show two representative price cards, skip one, and save selected cents without a second order.
 const m37App=await fixtureApp({file:':memory:'});await new Promise(r=>m37App.listen(0,'127.0.0.1',r));auxiliaryApps.push(m37App);
 const m37Origin='http://127.0.0.1:'+m37App.address().port;
 const m37put=async(k,id,x)=>{const rr=await fetch(m37Origin+'/api/records/'+k+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(x)});assert.equal(rr.status,200);return rr.json();};
 await m37put('settings','home',{demo:false});
 await m37put('books','m37-child',{name:'套装内单册'});
 await m37put('books','m37-set',{name:'小熊绘本套装',format:'set',members:[{name:'套装内单册',bookId:'m37-child'}],photo:cover36});
 await m37put('garments','m37-coat',{name:'棉质外套',category:'上装',photo:'/assets/samples/garments/sample-garment-jacket-beige-thumb.webp'});
 await m37put('purchases','m37-set-price',{name:'《小熊绘本套装》',category:'图书',bookId:'m37-set',amount:null,date:'2026-12-02'});
 await nap(3);
 await m37put('purchases','m37-coat-price',{name:'棉质外套',category:'衣物',garmentId:'m37-coat',amount:null,date:'2026-12-02'});
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/spending/missing-prices','补充价格',m37Origin);
 await wait('innerWidth===390&&innerHeight===844&&document.querySelectorAll(".m37-row").length===2');
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 assert(await js('document.querySelector(".m37-set").textContent.includes("进入主记录")'));
 assert(!await js('!!document.querySelector("[data-m37-id=m37-child]")'));
 await wait('[...document.querySelectorAll("img.m37-thumb")].every(i=>i.complete&&i.naturalWidth>0)');
 await snap('m37-prices-390');
 if(shouldSnap('m37-prices-320')){
  await c('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth===320&&innerHeight===720');await nap(85);
  assert(await js('document.documentElement.scrollWidth===innerWidth'));await snap('m37-prices-320');
  await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 }
 const original37=await fetch(m37Origin+'/api/records').then(r=>r.json());
 await fill('[data-m37-id=m37-set-price] [data-m37-amount]','12');
 await fill('[data-m37-id=m37-coat-price] [data-m37-amount]','0');
 await js('[...document.querySelectorAll("[data-m37-pick]")].forEach(x=>x.checked=true)');
 await m37put('purchases','m37-set-price',{...original37.purchases.find(p=>p.id==='m37-set-price'),channel:'刚同步的新渠道'});
 await submit();await wait('!!document.querySelector("[data-m36-reload=price]")');
 assert((await fetch(m37Origin+'/api/records').then(r=>r.json())).purchases.every(p=>p.amount===null));
 await click('[data-m36-reload=price]');await wait('document.querySelector("[data-m37-status]").textContent.includes("1 条已变化")');
 assert(await js('document.querySelector("[data-m37-id=m37-coat-price] [data-m37-pick]").checked&&document.querySelector("[data-m37-id=m37-coat-price] [data-m37-amount]").value==="0"&&!document.querySelector("[data-m37-id=m37-set-price] [data-m37-pick]").checked&&!document.querySelector("[data-m37-id=m37-set-price] [data-m37-amount]").value'));
 await fill('[data-m37-id=m37-coat-price] [data-m37-amount]','0');
 await click('[data-m37-id=m37-coat-price] [data-action=m37-skip]');
 await click('[data-m37-id=m37-coat-price] [data-m37-pick]');
 await fill('[data-m37-id=m37-set-price] [data-m37-amount]','40.00');
 assert(await js('!document.querySelector("[data-m37-id=m37-set-price] [data-m37-pick]").checked'));
 await js(`(()=>{
  const real=window.fetch.bind(window);
  window.fetch=(url,opts)=>url==='/api/records/purchases/backfill'&&opts?.method==='POST'?
   new Promise(resolve=>{window.m37Release=()=>{window.fetch=real;resolve(real(url,opts));};}):real(url,opts);
 })()`);
 await submit();await wait('typeof window.m37Release==="function"');
 assert(await js('document.querySelector("[data-form=m37]").getAttribute("aria-busy")==="true"&&document.querySelector("[data-m37-id=m37-set-price] [data-m37-amount]").disabled'));
 await js('window.m37Release();window.m37Release=null;void 0');
 await wait('!document.querySelector("[data-m37-id=m37-coat-price]")');
 assert(await js('!document.querySelector("[data-m37-id=m37-set-price] [data-m37-pick]").checked&&document.querySelector("[data-m37-id=m37-set-price] [data-m37-amount]").value==="40.00"&&document.querySelector("[data-m37-status]").textContent.includes("保留 1 条")'));
 const m37book=await fetch(m37Origin+'/api/records').then(x=>x.json());
 assert.deepEqual(m37book.purchases.slice().sort((a,b)=>a.id.localeCompare(b.id)).map(x=>[x.id,x.amount]),[['m37-coat-price',0],['m37-set-price',null]]);
 await open('/book-sets/m37-set','小熊绘本套装',m37Origin);
 await open('/books/m37-child','套装购买',m37Origin);
 await m37put('books','m37-gift',{name:'新入库的礼物'});
 await open('/spending/missing-prices','没有购买记录',m37Origin);
 await click('[data-m37-id=m37-gift] [data-m37-pick]');
 await click('[data-m37-id=m37-gift] [data-action=m37-gift]');
 assert(await js('document.querySelector("[data-m37-id=m37-gift] [data-m37-amount]").disabled'));
 await js('window.confirm=()=>false');await submit();
 assert.equal((await fetch(m37Origin+'/api/records').then(x=>x.json())).purchases.length,2);
 await js('window.confirm=()=>true');await submit();
 await wait('!!document.querySelector(".m37-row[data-m37-kind=purchases]")&&!document.querySelector("[data-m37-id=m37-gift]")');
 const gift37=(await fetch(m37Origin+'/api/records').then(x=>x.json())).purchases.find(x=>x.bookId==='m37-gift');
 assert.deepEqual([gift37.gift,gift37.amount,gift37.date],[true,null,'']);
 // M23/D06: money can be confirmed without inventing a payment date; M37 later updates the same order.
 const undated23='m23-unknown-payment-date',undatedTitle23='小鲸的购物收据';
 await m37put('drafts',undated23,{kind:'books',name:undatedTitle23});
 await open('/books/drafts/'+undated23+'/review','确认图书信息',m37Origin);
 await js(`(()=>{const el=document.querySelector('[name=purchaseSource]');el.closest('details').open=true;el.value='paid';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await fill('[name=purchaseAmount]','12.35');
 assert(await js('document.querySelector("[name=purchaseDate]").value===""&&document.querySelector(".m23-purchase-fields").textContent.includes("先计入累计")'));
 await submit();await wait('location.pathname==="/books/'+undated23+'"');
 const readM23Purchases=()=>fetch(m37Origin+'/api/records').then(r=>r.json()).then(r=>r.purchases.filter(p=>p.bookId===undated23));
 const initial23=(await readM23Purchases()).at(0);
 assert.deepEqual([initial23.amount,initial23.date,initial23.gift],[1235,'',false]);
 await open('/spending?period=all','累计',m37Origin);assert.equal(await js('document.querySelector("[data-net]").dataset.net'),'1235');
 const month23='/spending?period=month&month=2025-04';
 await open(month23,'净投入',m37Origin);assert.equal(await js('document.querySelector("[data-net]").dataset.net'),'0');
 await open('/spending/missing-prices','购买日期待补',m37Origin);
 const row23='[data-m37-id='+initial23.id+']';
 await js(`(()=>{const el=document.querySelector(${JSON.stringify(row23+' [data-m37-pick]')});if(!el.checked)el.click();})()`);
 await fill(row23+' [data-m37-date]','2025-04-03');await submit();
 await wait('!document.querySelector('+JSON.stringify(row23)+')');
 const dated23=await readM23Purchases();
 assert.deepEqual(dated23.map(p=>[p.id,p.amount,p.date]),[[initial23.id,1235,'2025-04-03']]);
 await open(month23,'净投入',m37Origin);assert.equal(await js('document.querySelector("[data-net]").dataset.net'),'1235');
 // M34: December cash flow contains the refund, not its November payment.
 const cover34='/assets/samples/books/sample-book-forest-music-thumb.webp';
 await putGrowth('books','m34-archived-book',{name:'小熊绘本套装',archived:true,photo:cover34});
 await putGrowth('purchases','m34-old',{name:'小熊绘本套装',category:'图书',bookId:'m34-archived-book',channel:'淘宝',amount:10000,date:'2026-11-29',refund:2500,refundDate:'2026-12-08'});
 await putGrowth('purchases','m34-new',{name:'小熊绘本套装',category:'图书',channel:'京东',photo:cover34,amount:1600,date:'2026-12-03'});
 await putGrowth('purchases','m34-unknown',{name:'棉质外套',category:'衣物',photo:'/assets/samples/garments/sample-garment-cardigan-blue-thumb.webp',date:'2026-12-02'});
 const spending34='/spending?period=month&month=2026-12&category='+encodeURIComponent('图书');
 const intact34='(()=>{const q=new URL(location.href).searchParams;return location.pathname==="/spending"&&q.get("period")==="month"&&q.get("month")==="2026-12"&&q.get("category")==="图书"&&document.querySelector(".m05-hero strong").dataset.net==="-900";})()';
 await open(spending34,'花费账本',growthOrigin);
 assert(await js(intact34));
 await click('.m05-section a');
 await wait('location.pathname==="/spending/transactions"&&document.querySelector("[data-m34-net]").dataset.m34Net==="-900"');
 await click('.m34-types a[href*="type=refund"]');
 await wait('location.search.includes("type=refund")&&document.querySelector("[data-m34-net]").dataset.m34Net==="-2500"');
 await click('.m34-head a');
 await wait(intact34);
 await click('.m05-meta a[href*="kind=gift"]');
 await wait('location.pathname==="/spending/transactions"&&!!document.querySelector(".m34-head")');
 assert(await js('new URL(location.href).searchParams.get("period")==="all"&&new URL(location.href).searchParams.get("kind")==="gift"'));
 await click('.m34-head a');
 await wait(intact34);
 await snap('m05d-origin-390');
 const dec34='/spending/transactions?from=2026-12-01&to=2026-12-31';
 await open(dec34,'购买与退款',growthOrigin);
 const amounts34='[...document.querySelectorAll("[data-m34-event]")].map(a=>[a.dataset.m34Event,a.dataset.m34Amount])';
 assert.deepEqual(await js(amounts34),[['m34-old:refund','-2500'],['m34-new:payment','1600'],['m34-unknown:unknown','']]);
 assert.equal(await js('document.querySelector("[data-m34-net]").dataset.m34Net'),'-900');
 await wait('[...document.querySelectorAll(".m34-thumb")].filter(i=>i.tagName==="IMG").every(i=>i.complete&&i.naturalWidth>0)');
 if(shouldSnap('m34-dec-390')){
  for(const width of [390,320]){
   await c('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:720,deviceScaleFactor:1,mobile:true});
   assert(await js('document.documentElement.scrollWidth===innerWidth'));
   await snap('m34-dec-'+width);
  }
 }
 assert(await js('document.documentElement.scrollWidth===innerWidth'));
 await click('.m34-refund');await wait('document.querySelector(".m34-refund-focus time")?.dateTime==="2026-12-08"');
 await click('.m34-return');await wait('location.pathname==="/spending/transactions" && location.search.includes("from=2026-12-01")');
 await click('.m34-types a[href*="type=refund"]');await wait('location.search.includes("type=refund")');
 assert.deepEqual(await js(amounts34),[['m34-old:refund','-2500']]);
 await fill('#m34-q','淘宝');await js('document.querySelector(".m34-search").requestSubmit()');
 await click('.m34-cats a[href*="category=%E5%9B%BE"]');
 await wait('new URL(location.href).searchParams.get("q")==="淘宝" && new URL(location.href).searchParams.get("category")==="图书"');
 assert.deepEqual(await js(amounts34),[['m34-old:refund','-2500']]);
 const ledgerFilesBefore=new Set(await readdir(downloads));
 await click('[data-action=m34-export]');
 let signedCSV='';
 for(let i=0;i<36&&!signedCSV;i++){
  const fresh=(await readdir(downloads)).find(name=>!ledgerFilesBefore.has(name)&&/^小鲸成长屋-流水-\d{4}-\d{2}-\d{2}\.csv$/.test(name));
  if(fresh)try{signedCSV=await readFile(join(downloads,fresh),'utf8');}catch{}
  if(!signedCSV)await nap(80);
 }
 assert(signedCSV,'m34 must download a new dated CSV even when the suite crosses midnight');
 assert(signedCSV.includes('"m34-old:refund","m34-old","2026-12-08","退款","图书","小熊绘本套装","淘宝","-2500"')&&!signedCSV.includes('m34-new:payment'),'m34 CSV must follow the active signed filter');
 const beforeM34Clear=await js('Object.fromEntries([...new URLSearchParams(location.search)].filter(([k])=>k!=="q"))');
 const beforeM34ClearData=await fetch(growthOrigin+'/api/records').then(r=>r.json());
 await click('.m34-clear-search');
 await wait('!!document.querySelector("#m34-q")&&!document.querySelector("#m34-q").value');
 assert.deepEqual(await js('Object.fromEntries(new URLSearchParams(location.search))'),beforeM34Clear);
 assert.deepEqual(await js(amounts34),[['m34-old:refund','-2500']]);
 assert.deepEqual(await fetch(growthOrigin+'/api/records').then(r=>r.json()),beforeM34ClearData);
 await fill('#m34-q','淘宝');await js('document.querySelector(".m34-search").requestSubmit()');
 await wait('new URLSearchParams(location.search).get("q")==="淘宝"');
 await click('.m34-range summary');await fill('input[name=month]','2026-11');
 await click('.m34-date-form button[value=month]');await wait('new URL(location.href).searchParams.get("from")==="2026-11-01" && document.querySelector(".m34-empty")');
 await click('.m34-types a[href*="type=payment"]');await wait('location.search.includes("type=payment")');
 assert.deepEqual(await js(amounts34),[['m34-old:payment','10000']]);
 const live34=(await (await fetch(growthOrigin+'/api/records')).json()).purchases.find(x=>x.id==='m34-old');
 await putGrowth('purchases','m34-old',{...live34,amount:11000});
 await fill('#m34-q','未提交的查找');
 await c('Network.setBlockedURLs',{urls:[growthOrigin+'/api/records']});
 await click('[data-action=m34-refresh]');
 await wait('document.querySelector("[data-m34-refresh-status]").textContent.includes("仍显示上次结果")');
 assert.deepEqual(await js(amounts34),[['m34-old:payment','10000']]);
 await c('Network.setBlockedURLs',{urls:[]});
 await click('[data-action=m34-refresh]');
 await wait('document.querySelector("[data-m34-refresh-status]").textContent.includes("已更新")&&document.querySelector("[data-m34-net]").dataset.m34Net==="11000"');
 assert.equal(await js('document.querySelector("#m34-q").value'),'未提交的查找');
 assert.equal(await js('new URLSearchParams(location.search).get("q")'),'淘宝');

 // M14: dress rail shows saved history, while today uses only currently wearable items.
 const m14Put=async(kind,id,record)=>{
  const r=await fetch(growthOrigin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(record)});
  assert.equal(r.status,200);return r.json();
 };
 const m14Read=()=>fetch(growthOrigin+'/api/records').then(r=>r.json());
 const img14=name=>'/assets/samples/garments/sample-garment-'+name+'-thumb.webp';
 const garment14=(name,category,slug,more={})=>({name,category,fit:'合身',care:'可穿',season:'春秋',photo:img14(slug),model:({上装:'cardigan',下装:'trousers',外套:'puffer',鞋袜:'mary-jane'})[category],...more});
 const top14=await m14Put('garments','m14-top',garment14('雾蓝针织上衣','上装','cardigan-blue'));
 const bottom14=await m14Put('garments','m14-bottom',garment14('浅色休闲裤','下装','trousers-sage'));
 const shoe14=await m14Put('garments','m14-shoes',garment14('奶油软底鞋','鞋袜','shoes-mary-jane'));
 const coat14=await m14Put('garments','m14-coat',garment14('奶杏外套','外套','jacket-beige',{care:'待洗'}));
 const otherCoat14=await m14Put('garments','m14-spare',garment14('可穿备用外套','外套','raincoat-yellow'));
 const look=(name,rows,extra={})=>({name,season:'春秋',garmentIds:rows.map(x=>x.id),items:rows.map(({id,name,category,photo})=>({id,name,category,photo})),...extra});
 const weather14=await m14Put('outfits','m14-weather',look('暖暖出门',[coat14,bottom14,shoe14],{weather:{city:'杭州',date:beijingDay,temp:16}}));
 const park14=await m14Put('outfits','m14-park',look('公园散步',[top14,bottom14,shoe14],{favorite:true,scene:'户外'}));
 const cards14='document.querySelectorAll(".m14-card")';
 const parkCard14='[data-outfit=m14-park]',weatherCard14='[data-outfit=m14-weather]';
 const bySeason14='/outfits?season='+encodeURIComponent('春秋');
 const m14Width=async(w,h)=>c('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:true});
 await m14Width(390,844);await open(bySeason14,'公园散步',growthOrigin);
 await wait('document.querySelectorAll(".m14-stage img").length>=10 && [...document.querySelectorAll(".m14-stage img")].every(x=>x.complete&&x.naturalWidth)');
 assert.equal(await js(cards14+'.length'),2);
 assert(await js('document.documentElement.scrollWidth===innerWidth && document.querySelector(".m14-warning").textContent.includes("1件待洗")'));
 await snap('outfits-390');
 await m14Width(320,720);await wait('innerWidth===320 && document.documentElement.scrollWidth===320');
 await snap('outfits-320');
 await open('/wardrobe','去试穿',growthOrigin);await click('.m08-actions a[href^="/try-on"]');
 await wait('!!document.querySelector(".room-stage today-avatar.live canvas")');
 await click('[data-room-set=m14-park]');await wait('document.querySelector("[data-room-set=m14-park]")?.getAttribute("aria-pressed")==="true"');
 assert.deepEqual(await js('[...document.querySelectorAll(".today-garment")].map(a=>a.dataset.garmentId)'),park14.garmentIds);
 await click('.room-title a[href="/outfits"]');await wait('location.pathname==="/outfits" && '+cards14+'.length===2');
 await click('.m14-tabs a[href*="source=weather"]');
 await wait(cards14+'.length===1 && !!document.querySelector("[data-outfit=m14-weather]")');
 await click(weatherCard14+' .m14-cta');
 await wait('location.pathname==="/try-on"&&!!document.querySelector("dialog[open]")&&document.querySelector("dialog").textContent.includes("可穿备用外套")');
 assert.equal(await js('!!document.querySelector("[data-action=try-swap][data-value=m14-coat]")'),false);
 await click('[data-action=try-swap][data-value=m14-spare]');
 await wait('new URLSearchParams(location.search).get("ids")?.includes("m14-spare")');
 const picked14=new URLSearchParams(await js('location.search')).get('ids').split(',');
 assert.deepEqual(new Set(picked14),new Set(['m14-bottom','m14-shoes','m14-spare']));
 assert.deepEqual((await m14Read()).outfits.find(x=>x.id==='m14-weather'),weather14);
 await open(bySeason14,'公园散步',growthOrigin);
 await click(parkCard14+' .m14-cta');
 await wait('location.pathname==="/try-on" && !!document.querySelector("[data-room-set=m14-park][aria-pressed=true]")');
 assert(await js('!document.querySelector("dialog[open]") && document.querySelector(".today-replace").textContent.includes("浅色休闲裤")'));
 await open(bySeason14,'公园散步',growthOrigin);
 await click(parkCard14+' h2 a');await wait('location.pathname==="/outfits/m14-park"');
 const url14=await js('location.href');
 assert(await js('new URLSearchParams(location.search).get("outfitList")?.includes("season=")'));
 await js('window.m14BeforeReload=true;history.replaceState(null,"",location.href);void 0');
 await c('Page.navigate',{url:url14});await wait('!window.m14BeforeReload&&document.querySelector(".m16-back")?.getAttribute("href")?.includes("season=")');
 await click('.m16-head a[href*="/edit"]');await wait('location.pathname==="/outfits/m14-park/edit"&&!!document.querySelector("#m15-editor")');
 await submit();await wait('location.pathname==="/outfits/m14-park"&&new URLSearchParams(location.search).get("outfitList")?.includes("season=")');


 await click('.m16-back');await wait('new URLSearchParams(location.search).get("season")==="春秋" && location.hash==="#m14-outfit-m14-park" && !!document.getElementById("m14-outfit-m14-park")');
 await click('.m14-tabs a[href*="source=manual"]');await wait(cards14+'.length===1 && !!document.querySelector("[data-outfit=m14-park]")');
 await fill('.m14-search [name=q]','户外');await click('.m14-search button');
 await wait('new URLSearchParams(location.search).get("q")==="户外" && '+cards14+'.length===1');
 const beforeM14Clear=await m14Read();
 const beforeM14ClearQuery=await js('Object.fromEntries([...new URLSearchParams(location.search)].filter(([k])=>k!=="q"))');
 await click('.m14-clear-search');await wait('!!document.querySelector(".m14-search [name=q]")&&!document.querySelector(".m14-search [name=q]").value');
 assert.deepEqual(await js('Object.fromEntries(new URLSearchParams(location.search))'),beforeM14ClearQuery);
 assert.deepEqual(await m14Read(),beforeM14Clear);
 await fill('.m14-search [name=q]','户外');await click('.m14-search button');
 await wait('new URLSearchParams(location.search).get("q")==="户外" && '+cards14+'.length===1');
 await js('(()=>{const s=document.querySelector("[data-m14-season]");s.value="夏季";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 await wait('new URLSearchParams(location.search).get("season")==="夏季" && document.querySelector(".m14-list").textContent.includes("没有符合条件")');
 await open(bySeason14+'&favorite=1','公园散步',growthOrigin);
 assert.equal(await js(cards14+'.length'),1);
 // Save from another tab after this view loads. The stale click must not restore older contents.
 const edit14=await m14Put('outfits','m14-park',{...park14,notes:'另一页刚修改，保留温度与成员'});
 await click(parkCard14+' .m14-heart');await wait('document.querySelector("#notice").textContent.includes("请核对后再点收藏")');
 assert.deepEqual((await m14Read()).outfits.find(x=>x.id==='m14-park'),edit14);
 await click(parkCard14+' .m14-heart');await wait(cards14+'.length===0');
 const unmarked14=(await m14Read()).outfits.find(x=>x.id==='m14-park');
 assert.deepEqual(unmarked14,{...edit14,favorite:false,_rev:edit14._rev+1});
 await open('/outfits/m14-park/edit','编辑搭配',growthOrigin);
 await fill('form[data-form=outfit] [name=name]','未保存的本页名称');
 const outsideFavorite14=await fetch(growthOrigin+'/api/records/outfits/m14-park',{method:'PATCH',
  headers:{'content-type':'application/json','if-match':'"'+unmarked14._rev+'"'},body:JSON.stringify({favorite:true})});
 assert.equal(outsideFavorite14.status,200);
 await submit();
 await wait('document.querySelector("[data-m15-status]").textContent.includes("另一页面更新")');
 assert.equal(await js('document.querySelector("form[data-form=outfit] [name=name]").value'),'未保存的本页名称');
 assert.deepEqual((await m14Read()).outfits.find(x=>x.id==='m14-park'),{...unmarked14,favorite:true,_rev:unmarked14._rev+1});
 await open(bySeason14,'暖暖出门',growthOrigin);
 await click(weatherCard14+' .m14-heart');await wait('document.querySelector("[data-outfit=m14-weather] .m14-heart").getAttribute("aria-pressed")==="true"');
 assert.deepEqual((await m14Read()).outfits.find(x=>x.id==='m14-weather'),{...weather14,favorite:true,_rev:weather14._rev+1});
 // Archive and delete source records, retaining saved thumbnails but never reusing either for today's try-on.
 await m14Put('garments','m14-bottom',{...bottom14,archived:true});
 const erase14=await fetch(growthOrigin+'/api/records/garments/m14-shoes',{method:'DELETE'});assert.equal(erase14.status,200);
 await open('/outfits?garmentId=m14-bottom','1件已归档',growthOrigin);
 assert(await js('document.querySelector("[data-garment=m14-bottom].m14-history img")?.src.includes("trousers-sage") && !!document.querySelector("[data-garment=m14-shoes].m14-history img")'));
 assert(await js('document.querySelector(".m14-warning").textContent.includes("1件缺件")'));
 await click(parkCard14+' .m14-cta');await wait('location.pathname==="/try-on" && !!document.querySelector("dialog[open]")');
 assert(await js('document.querySelector(".try-set.selected").getAttribute("aria-label").endsWith("雾蓝针织上衣")'));
 assert.equal(await js('!!document.querySelector("[data-action=try-swap][data-value=m14-bottom],[data-action=try-swap][data-value=m14-shoes]")'),false);
 // M15: preserve an existing composition even if every source garment is now unavailable.
 const s15=await m14Put('garments','m15-shirt',garment14('雾蓝卫衣','上装','cardigan-blue'));
 const p15=await m14Put('garments','m15-pants',garment14('米白长裤','下装','trousers-sage'));
 const q15=await m14Put('garments','m15-shoes',garment14('米白运动鞋','鞋袜','shoes-mary-jane'));
 const newP15=await m14Put('garments','m15-race',garment14('并发测试裤子','下装','leggings-pink'));
 const spare15=await m14Put('garments','m15-available',garment14('薄棉备用裤','下装','trousers-sage'));
 const romper15=await m14Put('garments','m15-romper',garment14('春秋连体衣','连体衣','bodysuit-striped'));
 const base15=await m14Put('outfits','m15-park',look('公园散步',[s15,p15,q15],{scene:'户外',notes:'旧备注',favorite:true,source:'weather',weather:{city:'杭州',date:beijingDay,temp:16,rain:'no'}}));
 const wear15=await m14Put('wear','m15-history',{name:'之前已穿过',date:beijingDay,garmentIds:base15.garmentIds,items:base15.items});
 const read15=async()=>(await m14Read()).outfits.find(x=>x.id==='m15-park');
 const edit15='/outfits/m15-park/edit';
 const save15=(mode='save')=>js(`document.querySelector('#m15-editor').requestSubmit(document.querySelector('#m15-editor button[value="${mode}"]'))`);
 const find15=async text=>js(`(()=>{const q=document.querySelector('[data-m15-search]');q.value=${JSON.stringify(text)};q.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 const pick15=async(slot,id)=>{
  await click('[data-action=m15-pick][data-value='+slot+']');
  await wait('!!document.querySelector("dialog[open] [data-m15-search]")');
  if(id)await click('[data-action=m15-select][data-value='+id+']');
 };
 await m14Width(390,844);await open(edit15,'编辑搭配',growthOrigin);
 await wait('document.querySelectorAll(".m15-tray img").length===3 && [...document.querySelectorAll(".m15-tray img")].every(i=>i.complete&&i.naturalWidth)');
 assert(await js('document.documentElement.scrollWidth===innerWidth && document.querySelector(".m15-tray-tag").textContent.includes("当前可穿")'));
 await snap('outfit-editor-390');
 await m14Width(320,720);await wait('innerWidth===320 && document.documentElement.scrollWidth===320');
 await snap('outfit-editor-320');
 await js(`(()=>{const vv=window.visualViewport;document.querySelector('#m15-editor [name=name]').focus();
 for(const [k,v] of Object.entries({height:innerHeight-240,offsetTop:37,scale:1}))Object.defineProperty(vv,k,{configurable:true,value:v});vv.dispatchEvent(new Event('resize'));})()`);
 await wait('getComputedStyle(document.documentElement).getPropertyValue("--keyboard-dock-gap").trim()==="203px"');
 assert(await js('Math.abs(document.querySelector(".m15-bottom").getBoundingClientRect().bottom-(innerHeight-203))<3'));
 await js(`(()=>{const vv=window.visualViewport;Object.defineProperty(vv,'scale',{configurable:true,value:1.4});vv.dispatchEvent(new Event('resize'));})()`);
 await wait('!getComputedStyle(document.documentElement).getPropertyValue("--keyboard-dock-gap").trim()');
 await js(`(()=>{const vv=window.visualViewport;for(const k of ['height','offsetTop','scale'])delete vv[k];document.activeElement.blur();vv.dispatchEvent(new Event('resize'));})()`);
 await pick15('bottom');await find15('薄棉');
 assert.equal(await js('document.querySelectorAll(".m15-pick-row:not([hidden])").length'),1);
 await find15('不会出现的搜索');await wait('!document.querySelector("[data-m15-no-match]").hidden');
 await click('dialog [data-action=close]');
 assert.deepEqual(await read15(),base15);
 await m14Put('garments','m15-shirt',{...s15,care:'待洗'});
 await m14Put('garments','m15-pants',{...p15,archived:true});
 assert.equal((await fetch(growthOrigin+'/api/records/garments/m15-shoes',{method:'DELETE'})).status,200);
 await open(edit15,'已归档',growthOrigin);
 assert(await js('document.querySelector(".m15-tray-tag").textContent.includes("3 件不可穿")'));
 assert(await js('document.querySelector(".m15-tray [data-m15-thumb=m15-shoes] img").src.includes("shoes-mary-jane")'));
 await click('[data-action=m15-remove][data-value=m15-shoes]');
 await wait('!document.querySelector(".m15-tray [data-m15-thumb=m15-shoes]")');
 await click('[data-action=m15-undo]');
 await wait('!!document.querySelector(".m15-tray [data-m15-thumb=m15-shoes] img")');
 await fill('#m15-editor [name=name]','只改搭配名称');await save15();
 await wait('location.pathname==="/outfits/m15-park" && document.querySelector("main").textContent.includes("只改搭配名称")');
 const renamed15=await read15();
 assert.deepEqual(renamed15,{...base15,name:'只改搭配名称',_rev:base15._rev+1});
 await open(edit15,'编辑搭配',growthOrigin);
 await fill('#m15-editor [name=name]','编辑时保留输入');
 await pick15('bottom','m15-race');
 await wait('!!document.querySelector("[data-piece=m15-race]")');
 await m14Put('garments','m15-race',{...newP15,care:'晾晒'});
 await save15();
 await wait('document.querySelector("[data-m15-status]").textContent.includes("状态已变化")');
 assert.deepEqual(await read15(),renamed15);
 assert.equal(await js('document.querySelector("#m15-editor [name=name]").value'),'编辑时保留输入');
 await pick15('bottom','m15-available');await wait('!!document.querySelector("[data-piece=m15-available]")');
 await click('[data-m15-more] summary');await pick15('onepiece','m15-romper');
 await wait('document.querySelector("dialog h2").textContent==="确认替换衣物"');
 assert(await js('document.querySelector("dialog").textContent.includes("雾蓝卫衣") && document.querySelector("dialog").textContent.includes("薄棉备用裤")'));
 await click('[data-action=m15-cancel-choice]');
 await wait('!!document.querySelector("dialog[open] [data-m15-search]")');
 assert(await js('!!document.querySelector("[data-piece=m15-shirt]") && !!document.querySelector("[data-piece=m15-available]")'));
 await click('[data-action=m15-select][data-value=m15-romper]');await wait('document.querySelector("dialog h2").textContent==="确认替换衣物"');
 await click('[data-action=m15-confirm-choice]');await wait('!!document.querySelector("[data-piece=m15-romper]")');
 assert(await js('!!document.querySelector("[data-piece=m15-shoes]") && !document.querySelector("[data-piece=m15-shirt]")'));
 await open(edit15,'编辑搭配',growthOrigin);
 await fill('#m15-editor [name=name]','只替换裤子');
 await pick15('bottom','m15-available');await wait('!!document.querySelector("[data-piece=m15-available]")');
 await save15('try');await wait('location.pathname==="/try-on"&&!!document.querySelector(".try-set.selected")');
 assert(await js('document.querySelector(".try-set.selected").getAttribute("aria-label").endsWith("薄棉备用裤")'));
 const chosen15=await read15();
 assert.deepEqual(chosen15.garmentIds,['m15-shirt','m15-available','m15-shoes']);
 assert.deepEqual([chosen15.items[0],chosen15.items[2],chosen15.weather,chosen15.favorite], [base15.items[0],base15.items[2],base15.weather,true]);
 assert.deepEqual((await m14Read()).wear.find(x=>x.id==='m15-history'),wear15);
 // M16: detail distinguishes the saved look, current wearable pieces and exact recorded source.
 const s16=await m14Put('garments','m16-shirt',garment14('雾蓝卫衣','上装','cardigan-blue',{weight:'薄款',material:'舒适百搭'}));
 const p16=await m14Put('garments','m16-pants',garment14('米白长裤','下装','trousers-sage',{material:'柔软 · 便于活动'}));
 const q16=await m14Put('garments','m16-shoes',garment14('运动小鞋','鞋袜','shoes-mary-jane',{material:'轻便 · 防滑'}));
 const alt16=await m14Put('garments','m16-spare',garment14('运动备用裤','下装','leggings-pink'));
 const props16={scene:'轻松户外',notes:'薄卫衣搭配长裤，活动时方便增减。',source:'weather',weather:{city:'北京',date:'2026-12-08',recordedAt:'2026-12-08T01:00:00Z',temp:20,source:'demo'}};
 const a16=await m14Put('outfits','m16-park',look('公园散步',[s16,p16,q16],props16));
 const b16=await m14Put('outfits','m16-other',look('另外一套同单品',[s16,p16,q16]));
 for(let i=1;i<=6;i++)await m14Put('wear','m16-past-'+i,{name:'以前穿过 '+i,date:'2026-12-0'+i,garmentIds:a16.garmentIds,sourceOutfitId:a16.id,sourceOutfitName:'无效的客户端名称'});
 await m14Width(390,844);await open('/outfits/m16-park','穿过 6次',growthOrigin);
 assert(await js('document.querySelector(".m16-weather").textContent.includes("09:00")&&document.querySelector(".m16-weather").textContent.includes("历史条件")'));
 await wait('document.querySelectorAll(".m16-item img").length===3 && [...document.querySelectorAll(".m16-hero img,.m16-item img")].every(i=>i.complete&&i.naturalWidth)');
 assert(await js('document.documentElement.scrollWidth===innerWidth && document.querySelector(".m16-actions").getBoundingClientRect().bottom < innerHeight'));
 await snap('outfit-detail-390');
 await click('[data-m16-action=try]');
 await wait('location.pathname==="/try-on" && !!document.querySelector(".room-stage today-avatar.live canvas") && !!document.querySelector("[data-room-set=m16-park][aria-pressed=true]")');
 assert.deepEqual(await js('[...document.querySelectorAll(".room-panel .today-garment")].map(a=>a.dataset.garmentId)'),a16.garmentIds);
 await pickToday('下装:');await wait('document.querySelectorAll(".room-panel .today-garment").length===2');
 await click('.room-head .back');await wait('location.pathname==="/outfits/m16-park" && !!document.querySelector(".m16-actions")');
 await m14Width(320,720);await wait('innerWidth===320 && document.documentElement.scrollWidth===320');
 assert(await js('document.querySelector(".m16-actions").getBoundingClientRect().bottom < innerHeight'));
 await snap('outfit-detail-320');
 await click('a.m16-item');await wait('location.pathname.startsWith("/wardrobe/items/")&&document.querySelector(".m12-title a[aria-label=返回搭配详情]")');
 await click('.m12-toggle a:last-child');await wait('new URLSearchParams(location.search).get("side")==="back"&&new URLSearchParams(location.search).get("outfitId")==="m16-park"');

 await click('.m12-title a:first-child');await wait('location.pathname==="/outfits/m16-park"&&document.querySelector(".m16-composition")');

 await click('.m16-fav');await wait('document.querySelector(".m16-fav").getAttribute("aria-pressed")==="true"');
 const fresh16=(await m14Read()).outfits.find(r=>r.id===a16.id);
 assert.deepEqual(fresh16,{...a16,favorite:true,_rev:a16._rev+1});
 // Simulate another tab marking trousers unwearable after the detail rendered.
 await m14Put('garments',p16.id,{...p16,care:'待洗'});
 await click('[data-m16-action=wear]');
 await wait('!!document.querySelector(".m16-alternatives") && document.querySelector("#notice").textContent.includes("再记录")');
 assert(await js('document.querySelector("[data-m16-piece=m16-pants]").textContent.includes("待洗")&&document.querySelector(".m16-alternatives").textContent.includes("运动备用裤")'));
 await snap('outfit-detail-unavailable-320');
 await click('[data-m16-action=wear]');await wait('location.pathname==="/wear-logs/new"');
 assert.deepEqual(await js('[...document.querySelectorAll("input[name=worn]:checked")].map(g=>g.value)'),[s16.id,q16.id]);
 assert.equal(await js('new URLSearchParams(location.search).get("outfitId")'),a16.id);
 await open('/outfits/m16-park','待洗',growthOrigin);await click('[data-m16-action=try]');
 await wait('location.pathname==="/try-on" && document.querySelector(".room-panel")?.textContent.includes("待洗")');
 assert.deepEqual(await js('[...document.querySelectorAll(".room-panel .today-garment")].map(a=>a.dataset.garmentId)'),[s16.id,q16.id]);
 await pickToday('下装:m16-spare');await wait('new URLSearchParams(location.search).get("fromOutfit")==="m16-park"');
 await click('.today-outfit-actions a[href^="/wear-logs/new"]');await wait('location.pathname==="/wear-logs/new"');
 assert.deepEqual(await js('[...document.querySelectorAll("input[name=worn]:checked")].map(g=>g.value)'),[s16.id,alt16.id,q16.id]);
 await fill('[name=name]','换裤后实际穿着');await click('input[name=laundry][value=m16-spare]');await submit();
 await wait('location.pathname==="/wear-logs"&&document.querySelector("main").textContent.includes("换裤后实际穿着")');
 const logged=(await m14Read()).wear.find(x=>x.name==='换裤后实际穿着');
 assert.deepEqual([logged.sourceOutfitId,logged.sourceOutfitName,logged.garmentIds,logged.items.map(g=>g.name)],[a16.id,'公园散步',[s16.id,alt16.id,q16.id],['雾蓝卫衣','运动备用裤','运动小鞋']]);
 await open('/wear-logs?outfitId='+b16.id,'还没有关联的穿着记录',growthOrigin);
 await open('/wear-logs?garmentId='+p16.id+'&outfitId='+a16.id,'以前穿过',growthOrigin);
 assert.equal(await js('document.querySelector("main").textContent.includes("换裤后实际穿着")'),false);
 await m14Put('outfits',a16.id,{...fresh16,name:'后来改名',garmentIds:[q16.id]});
 await open('/wear-logs/'+logged.id+'?outfitId='+a16.id,'搭配来源：公园散步',growthOrigin);
 assert(await js('document.querySelector(".m17-source").textContent.includes("当前名称：后来改名")'));
 await click('.m17-source-link');await wait('location.pathname==="/outfits/m16-park"&&document.querySelector(".m16-options").textContent.includes("后来改名")');
 await open('/wear-logs/'+logged.id+'?outfitId='+a16.id,'搭配来源：公园散步',growthOrigin);
 await m14Put('garments',alt16.id,{...alt16,care:'可穿'});
 await click('a[href*="mode=edit"]');await wait('!!document.querySelector("[name=notes]")');
 await fill('[name=notes]','只改旧备注');await submit();
 await wait('location.pathname==="/wear-logs"');
 const revised16=(await m14Read()).wear.find(x=>x.id===logged.id);
 assert.deepEqual([revised16.garmentIds,revised16.items,revised16.sourceOutfitId,revised16.sourceOutfitName,revised16.notes],[logged.garmentIds,logged.items,a16.id,'公园散步','只改旧备注']);
 assert.equal((await m14Read()).garments.find(x=>x.id===alt16.id).care,'可穿');
 assert.equal((await fetch(growthOrigin+'/api/records/outfits/'+a16.id,{method:'DELETE'})).status,200);
 await open('/wear-logs?outfitId='+a16.id,'搭配来源：公园散步',growthOrigin);
 assert(await js('!document.querySelector(".m17-source-link")&&document.querySelector(".m17-source").textContent.includes("原搭配已不在收藏")'));
 assert(await js('document.querySelector("main").textContent.includes("换裤后实际穿着") && ![...document.querySelectorAll("main a")].some(a=>a.href.includes("/wear-logs/new"))'));
 const noSource16=await fetch(growthOrigin+'/api/records/wear/m16-missing-source',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({name:'无效来源',sourceOutfitId:a16.id,garmentIds:[s16.id],date:beijingDay})});
 assert.equal(noSource16.status,409);
 const late16=await fetch(growthOrigin+'/api/records/wear/m16-late',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({name:'录入时衣物状态已变',sourceOutfitId:b16.id,garmentIds:[p16.id],date:beijingDay,wearEntry:1,wearToday:true})});
 assert.equal(late16.status,409);
 assert(!(await m14Read()).wear.some(r=>['m16-late','m16-missing-source'].includes(r.id)));
 await open('/outfits/m16-other','待洗',growthOrigin);
 await m14Put('garments',s16.id,{...s16,care:'待洗'});
 await m14Put('garments',q16.id,{...q16,lifecycle:'已退货'});
 await click('[data-m16-action=wear]');
 await wait('!!document.querySelector(".m16-wear-action:disabled")&&document.querySelector(".m16-alternatives").textContent.includes("目前没有")');
 // M17: timeline, deliberate laundry over corrections, and stale writes are independent.
 const top17=await m14Put('garments','m17-top',garment14('卫衣','上装','cardigan-blue'));
 const pants17=await m14Put('garments','m17-pants',garment14('长裤','下装','trousers-sage'));
 const shoes17=await m14Put('garments','m17-shoes',garment14('鞋袜','鞋袜','shoes-mary-jane'));
 const park17=await m14Put('wear','m17-park',{...look('公园散步',[top17,pants17,shoes17]),date:'2026-12-08',scene:'户外 · 公园',feedback:'刚刚好'});
 await m14Put('wear','m17-indoor',{...look('室内游戏',[top17]),date:'2026-12-06',scene:'室内'});
 const path17='/wear-logs/m17-park?garmentId=m17-top',only17='/wear-logs?garmentId=m17-top';
 await m14Width(390,844);await open(path17,'公园散步',growthOrigin);
 assert.equal(await js('document.querySelectorAll(".m17-tick").length'),2);
 assert.equal(await js('document.querySelector("[aria-current=true]").dataset.m17Row'),'m17-park');
 assert(await js('!document.querySelector("main form")'));
 await click('[data-m17-row=m17-indoor]');await wait('location.pathname==="/wear-logs/m17-indoor" && document.querySelector(".m17-tick.active a").dataset.m17Row==="m17-indoor"');
 await click('[data-m17-row=m17-park]');await click('a[href*="mode=edit"]');
 await wait('!!document.querySelector("main form") && document.querySelector("input[name=feedback]:checked").value==="刚刚好"');
 assert.equal(await js('document.querySelectorAll("input[name=laundry]:checked").length'),0);
 await click('[name=laundry][value=m17-top]');
 await wait('[...document.querySelectorAll(".m17-card img,.m17-timeline img")].every(i=>i.complete&&i.naturalWidth)');
 assert(await js('document.documentElement.scrollWidth===innerWidth && document.querySelector(".m17-save").getBoundingClientRect().bottom < innerHeight'));
 await snap('wear-log-390');
 await m14Width(320,720);await wait('innerWidth===320 && document.documentElement.scrollWidth===320');
 assert(await js('document.querySelector(".m17-save").getBoundingClientRect().bottom < innerHeight'));
 await snap('wear-log-320');
 await submit();await wait('location.pathname==="/wear-logs"');
 const read17=async id=>(await m14Read()).wear.find(r=>r.id===id);
 const care17=async id=>(await m14Read()).garments.find(r=>r.id===id)?.care;
 const washed17=await read17(park17.id);
 assert.deepEqual(washed17.laundryGarmentIds,[top17.id]);
 assert.deepEqual([await care17(top17.id),await care17(pants17.id),await care17(shoes17.id)],['待洗','可穿','可穿']);
 await m14Put('garments',top17.id,{...top17,care:'可穿'});
 await open(path17+'&mode=edit','曾标待洗',growthOrigin);
 assert.equal(await js('document.querySelectorAll("input[name=laundry]:checked").length'),0);
 await fill('[name=notes]','改旧备注别重放');await click('input[name=feedback][value=有点冷]');await submit();
 await wait('location.pathname==="/wear-logs"');
 const corrected17=await read17(park17.id);
 assert.equal(corrected17.feedback,'有点冷');assert.deepEqual(corrected17.items,park17.items);assert.equal(await care17(top17.id),'可穿');
 // A stale two-garment wash request cannot partially update the other garment or save the log.
 await open(path17+'&mode=edit','编辑记录',growthOrigin);
 await click('[name=laundry][value=m17-top]');await click('[name=laundry][value=m17-pants]');
 await fill('[name=notes]','冲突时保留我的输入');
 await m14Put('garments',pants17.id,{...pants17,care:'晾晒'});
 await submit();await wait('document.querySelector("[data-m17-status]").textContent.includes("未保存任何修改")');
 assert.deepEqual(await read17(park17.id),corrected17);
 assert.deepEqual([await care17(top17.id),await care17(pants17.id)],['可穿','晾晒']);
 assert.equal(await js('document.querySelector("[name=notes]").value'),'冲突时保留我的输入');
 // New mode does not select a historical row; unselecting a worn piece cancels its pending wash.
 await open(only17,'室内游戏',growthOrigin);await click('.m17-new');
 await wait('location.pathname==="/wear-logs/new"&&!document.querySelector(".m17-timeline")');
 await click('[name=laundry][value=m17-top]');await click('[name=worn][value=m17-top]');
 assert(await js('document.querySelector("[name=laundry][value=m17-top]").disabled && !document.querySelector("[name=laundry][value=m17-top]").checked'));
 await click('[name=worn][value=m17-pants]');await click('[name=worn][value=m17-top]');await click('[name=laundry][value=m17-top]');
 await fill('[name=date]','2026-12-01');await fill('[name=name]','补记过往实际衣物');
 // Drop only the response after the real clothing and wear transaction has committed.
 await js(`(()=>{const prior=window.fetch;window.fetch=async(input,options={})=>{
  if(options.method==='PUT'&&String(input).startsWith('/api/records/wear/')){
   window.fetch=prior;const r=await prior(input,options);
   if(r.ok){window.m17Dropped={input,options};throw new TypeError('synthetic lost wear receipt');}return r;
  }return prior(input,options);
 };})()`);
 await submit();await wait('document.querySelector("[data-m17-status]").textContent.includes("未收到保存确认")');
 assert(await js('document.querySelector("[name=name]").value==="补记过往实际衣物" && document.querySelector("[name=laundry][value=m17-top]").checked'));
 const first17=(await m14Read()).wear.find(x=>x.name==='补记过往实际衣物');
 assert.deepEqual(new Set(first17.garmentIds),new Set([top17.id,pants17.id]));assert.deepEqual(first17.laundryGarmentIds,[top17.id]);
 assert.equal(await care17(top17.id),'待洗');assert.equal(await care17(pants17.id),'晾晒');
 const lost17=await js('window.m17Dropped'),wearRequest17=JSON.parse(lost17.options.body);
 // Replay the submitted HTTP data, not the browser-owned AbortSignal serialized by CDP.
 const {signal:browserWearSignal17,...replayWear17}=lost17.options;
 const realWear17=(options=replayWear17)=>fetch(growthOrigin+lost17.input,options);
 assert.equal((await realWear17({...replayWear17,body:JSON.stringify({...wearRequest17,name:'改过的同一次提交'})})).status,409);
 // A later laundry change must not be overwritten by recovery of the old receipt.
 const laterTop17=await m14Put('garments',top17.id,{...top17,care:'可穿'});
 await submit();await wait('location.pathname==="/wear-logs"');
 const list17=await m14Read();
 assert.deepEqual(list17.wear.filter(x=>x.name==='补记过往实际衣物'),[first17]);
 assert.equal(list17.garments.find(x=>x.id===top17.id)._rev,laterTop17._rev);
 assert.equal(await care17(top17.id),'可穿');
 const revised17=await m14Put('wear',first17.id,{...first17,notes:'后来明确更正'});
 assert.equal((await realWear17()).status,409);assert.deepEqual(await read17(first17.id),revised17);
 assert.equal((await realWear17({method:'DELETE'})).status,200);
 assert.equal((await realWear17()).status,409);assert(!await read17(first17.id));
 await open(path17,'公园散步',growthOrigin);await js('window.confirm=()=>true');await click('.m17-delete');
 await wait('location.pathname==="/wear-logs" && document.querySelector("main").textContent.includes("室内游戏")');
 assert(!await read17(park17.id));assert.equal(await care17(top17.id),'可穿');
 const gift48={name:'小花裙',category:'下装',archived:true,archiveReason:'gifted',fit:'偏小',care:'可穿',size:'80',photo:'/assets/samples/garments/sample-garment-dress-floral-thumb.webp'};
 await putHome('garments','m48-gift',gift48);
 await putHome('garments','m48-small',{name:'未归档的偏小衣物',category:'上装',fit:'偏小'});
 await putHome('garments','m48-retired',{name:'80码连体衣',category:'连体衣',archived:true,fit:'偏小',care:'可穿',photo:'/assets/samples/garments/sample-garment-bodysuit-striped-thumb.webp'});
 await putHome('books','m48-book',{name:'小手摸一摸',archived:true,photo:'/assets/samples/books/sample-book-touch-sheep-thumb.webp'});
 await putHome('purchases','m48-linked',{name:'小花裙',garmentId:'m48-gift',category:'衣物',amount:4100,date:'2026-12-01'});
 await open('/archive','成长收藏箱');
 assert(await js('document.querySelectorAll(".m48-row").length>=3&&!document.querySelector("main").textContent.includes("未归档的偏小衣物")'));
 for(const width of [390,320])if(shouldSnap('m48-archive-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m48-archive-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/archive?type=garments&reason=gifted&q=小花裙','小花裙');
 assert.equal(await js('document.querySelectorAll(".m48-row").length'),1);
 await click('.m48-item-title');await wait('!!document.querySelector(".m48-read-only")');
 assert(await js('document.querySelector(".m12-title a").getAttribute("href").includes("reason=gifted")'));
 await click('.m12-title a');await wait('location.pathname==="/archive"&&location.hash==="#archive-garments-m48-gift"&&!!document.querySelector(".m48-returned [data-action=m48-review]")');
 assert(await js('document.querySelector(".m48-returned").getBoundingClientRect().top<innerHeight'));


 await click('[data-action=m48-review]');await putHome('garments','m48-gift',{...gift48,notes:'另一设备更新'});
 await click('dialog [name=reviewed]');await js('document.querySelector("dialog form").requestSubmit()');
 await wait('!document.querySelector("dialog").open&&document.querySelector("#notice").textContent.includes("收藏记录已变化")');
 let rec48=await fetch(origin+'/api/records').then(r=>r.json());
 assert.equal(rec48.garments.find(x=>x.id==='m48-gift').archived,true);
 await click('[data-action=m48-review]');await click('dialog [name=reviewed]');
 await js('document.querySelector("dialog form").requestSubmit()');await wait('!document.querySelector(".m48-row")');
 rec48=await fetch(origin+'/api/records').then(r=>r.json());
 const restored48=rec48.garments.find(x=>x.id==='m48-gift');
 assert.deepEqual([restored48.archived,restored48.fit,restored48.care,restored48.notes],[false,'待复查','收纳','另一设备更新']);
 assert.equal(rec48.purchases.find(x=>x.id==='m48-linked').amount,4100);
 const sold48={name:'合成已售外套',category:'外套',fit:'合身',fitCheckedAt:'2026-12-10',care:'可穿',size:'90',photo:'/assets/samples/garments/sample-garment-cardigan-blue-thumb.webp'};
 await putHome('garments','m48-sale',sold48);
 await putHome('purchases','m48-sale-purchase',{name:sold48.name,garmentId:'m48-sale',category:'衣物',amount:5900,date:'2026-12-01'});
 await putHome('wear','m48-sale-wear',{name:'合成历史穿着',garmentIds:['m48-sale'],date:'2026-12-03'});
 const read48=async()=>fetch(origin+'/api/records').then(r=>r.json()),beforeSale48=await read48();
 await open('/wardrobe/items/m48-sale',sold48.name);
 await click('.m12-more summary');await click('[data-action=m12-status]');await click('[data-action=m12-set-status][data-value$=":已出售"]');
 await wait('document.querySelector(".m12-ident small")?.textContent==="已出售"');
 assert(!await js('[...document.querySelectorAll(".m12-actions a")].some(a=>a.pathname==="/try-on")'));
 await click('.m12-actions a[href^="/archive"]');
 await wait('location.pathname==="/archive"&&location.hash==="#archive-garments-m48-sale"&&!!document.querySelector(".m48-returned")');
 assert.equal(await js('document.querySelector(".m48-returned .m48-tag").textContent'),'已出售');
 assert.equal(await js('document.querySelector(".m48-returned [data-action=m48-review]")'),null);
 assert(await js('document.querySelector(".m48-returned").textContent.includes("曾穿着 1 次")'));
 await snap('m48c-sold-history-390');
 await open('/archive?type=garments&reason=sold&q=合成已售',sold48.name);
 await click('.m48-item-title');
 await wait('location.pathname==="/wardrobe/items/m48-sale"&&document.querySelector(".m12-title a").ariaLabel==="返回收藏箱"');
 await click('.m12-title a');
 await wait('location.pathname==="/archive"&&location.hash==="#archive-garments-m48-sale"&&new URL(location.href).searchParams.get("q")==="合成已售"');
 await click('.m48-returned .m48-item-title');
 await wait('location.pathname==="/wardrobe/items/m48-sale"');
 await js('[...document.querySelectorAll(".m12-title a")].find(a=>a.pathname.endsWith("/edit")).click()');
 await wait('location.pathname==="/wardrobe/items/m48-sale/edit"&&new URL(location.href).searchParams.get("reason")==="sold"&&!!document.querySelector("#m11-editor [name=notes]")');
 await click('#m11-editor [data-editor-retake]');
 await wait('location.pathname==="/wardrobe/items/new"&&new URL(location.href).searchParams.get("reason")==="sold"&&!!document.querySelector(".m10-back")');
 await click('.m10-back');
 await wait('location.pathname==="/wardrobe/items/m48-sale/edit"&&new URL(location.href).searchParams.get("reason")==="sold"');
 await js('document.querySelector("#m11-editor [name=notes]").closest("details").querySelector("summary").click()');
 await fill('#m11-editor [name=notes]','合成出售历史备注');
 await click('#m11-editor .m11-confirm');
 await wait('location.pathname==="/wardrobe/items/m48-sale"&&new URL(location.href).searchParams.get("from")==="archive"');
 await click('.m12-title a:first-child');
 await wait('location.pathname==="/archive"&&location.hash==="#archive-garments-m48-sale"&&new URL(location.href).searchParams.get("q")==="合成已售"');
 assert.equal((await read48()).garments.find(x=>x.id==='m48-sale').notes,'合成出售历史备注');
 await snap('m12d-edit-return-390');
 await click('.m48-returned .m48-item-title');
 await wait('location.pathname==="/wardrobe/items/m48-sale"');
 await click('.m12-more summary');await click('[data-action=m12-status]');await click('[data-action=m12-set-status][data-value$=":在用"]');
 await wait('document.querySelector(".m12-care strong")?.textContent==="收纳"');
 const afterSale48=await read48(),reactivated48=afterSale48.garments.find(x=>x.id==='m48-sale');
 assert.deepEqual([reactivated48.lifecycle,reactivated48.fit,reactivated48.fitCheckedAt,reactivated48.care],['在用','待复查',null,'收纳']);
 assert.deepEqual(afterSale48.purchases,beforeSale48.purchases);assert.deepEqual(afterSale48.wear,beforeSale48.wear);
 await click('.m12-title a');
 await wait('location.pathname==="/archive"&&!location.hash&&!document.querySelector(".m48-row")');
 await putHome('garments','m08c-returned',{name:'合成已退货待洗',category:'上装',fit:'合身',care:'待洗',lifecycle:'已退货'});
 await open('/wardrobe?q=合成已退货待洗','没有符合条件的衣物');
 assert(!await js('document.querySelector("[data-garment-id=m08c-returned]")'));
 assert(await js('document.querySelector("[data-wardrobe-count=wash] b").textContent==="0"'));
 await click('.m08-retired');await wait('location.pathname==="/archive"');
 await click('.m48-reasons a[href*="reason=returned"]');
 await wait('!!document.querySelector("#archive-garments-m08c-returned")');
 await snap('m08c-returned-history-390');
 await open('/wardrobe/items?q=合成已退货待洗&care=待洗','没有符合条件的衣物');
 assert(!await js('document.querySelector("#garment-row-m08c-returned")'));
 await open('/wardrobe?q=合成已售外套','去试穿');
 await wait('!!document.querySelector("[data-garment-id=m48-sale]")');
 assert(await js('document.querySelector("[data-garment-id=m48-sale]")'));
 await open('/archive?type=books','小手摸一摸');
 const beforeBookRestore48=await read48();
 await click('[data-action=m48-review][data-value="books:m48-book"]');
 await wait('document.querySelector("dialog [name=inventoryStatus]").value==="在家"');
 await click('dialog [name=reviewed]');await js('document.querySelector("dialog form").requestSubmit()');
 await wait('!document.querySelector("#archive-books-m48-book")');
 const afterBookRestore48=await read48();
 assert.deepEqual(afterBookRestore48.books.filter(x=>x.id==='m48-book').map(x=>[x.archived,x.inventoryStatus]),[[false,'在家']]);
 assert.deepEqual(afterBookRestore48.purchases,beforeBookRestore48.purchases);assert.deepEqual(afterBookRestore48.reading,beforeBookRestore48.reading);
 const tonightApp=await fixtureApp({file:':memory:'});
 await new Promise(r=>tonightApp.listen(0,'127.0.0.1',r));auxiliaryApps.push(tonightApp);
 const tonightOrigin='http://127.0.0.1:'+tonightApp.address().port;
 const tonightPut=async(kind,id,data)=> {
  const response=await fetch(tonightOrigin+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  assert.equal(response.status,200,await response.text());
 };
 await tonightPut('settings','home',{demo:false,nickname:'合成共读小屋',childId:'tonight-child'});
 await tonightPut('garments','tonight-former',{name:'合成已出售的衣服',lifecycle:'已出售',fit:'合身',care:'可穿',category:'上装'});
 for(const [key,data] of [['excluded',{name:'不推荐的合成单册',exclude:true}],['set',{name:'馆藏合成套装',format:'set'}],['loan',{name:'借出的合成单册',inventoryStatus:'借出'}]]){
  await tonightPut('books','tonight-'+key,data);
  await tonightPut('reading','tonight-log-'+key,{bookId:'tonight-'+key,source:'自有',date:beijingDay,childId:'tonight-child'});
 }
 await open('/today','暂时没有可推荐的单册',tonightOrigin);
 assert(await js('document.querySelector(".today-empty").textContent.includes("目前没有在用衣物")&&document.querySelector(".today-empty a").pathname==="/wardrobe/items/new"'));
 assert(await js('document.querySelector(".today-read-btn").pathname==="/bookshelf"'));
 const goodTonight={name:'家中可读的合成单册',isbn:'9787533276812',photo:'/assets/samples/books/sample-book-animal-friends-thumb.webp'};
 await tonightPut('books','tonight-valid',{...goodTonight,isbn:'9787533256739'});
 const tonightOwned={bookId:'tonight-valid',source:'自有',date:beijingDay,childId:'tonight-child'};
 await tonightPut('reading','tonight-log-changed',tonightOwned);
 await tonightPut('books','tonight-valid',goodTonight);
 await tonightPut('reading','tonight-log-same',tonightOwned);
 await tonightPut('reading','tonight-log-other-child',{...tonightOwned,childId:'different-child'});
 await tonightPut('editions','edition-'+goodTonight.isbn,{name:'合成馆外同版',isbn:goodTonight.isbn});
 await tonightPut('reading','tonight-log-library',{editionId:'edition-'+goodTonight.isbn,source:'图书馆',date:beijingDay,childId:'tonight-child'});
 await open('/today',goodTonight.name,tonightOrigin);
 assert.equal(await js('document.querySelector(".today-book-copy small b").textContent'),'1');
 assert.equal(await js('new URL(document.querySelector(".today-read-btn").href).searchParams.get("bookId")'),'tonight-valid');
 await snap('m01e-home-read-390');
 await click('.today-read-btn');
 await wait('location.pathname==="/reading-logs/new"&&document.querySelector("main").textContent.includes("家中可读的合成单册")');
 await open('/bookshelf','继续一起读',tonightOrigin);
 assert(await js('document.querySelector(".m03-read-info").textContent.includes("家中可读的合成单册")'));
 assert.equal(await js('document.querySelector(".m03-read-info small b").textContent'),'1');
 await tonightPut('books','tonight-record-set',{name:'合成可补录套装',format:'set',setCount:2,members:[{bookId:'tonight-valid'},{name:'合成仅登记册目'}]});
 await open('/books/tonight-record-set/edit','编辑图书信息',tonightOrigin);
 await js('document.querySelector(".m23-historical").closest("details").querySelector("summary").click()');
 assert.deepEqual(await js('[...document.querySelectorAll(".m23-historical a")].map(a=>new URL(a.href).searchParams.get("bookId"))'),['tonight-valid']);
 await fill('#m23-editor [name=author]','尚未保存的合成作者');
 await js('window.bookExitOld=window.confirm;window.bookExitCalls=0;window.confirm=()=>{window.bookExitCalls++;return false;}');
 await click('.m23-historical a');
 assert(await js('location.pathname==="/books/tonight-record-set/edit"&&window.bookExitCalls===1&&document.querySelector("#m23-editor [name=author]").value==="尚未保存的合成作者"'));
 await js('window.confirm=()=>true');
 await click('.m23-historical a');
 await wait('location.pathname==="/reading-logs/new"&&new URL(location.href).searchParams.get("bookId")==="tonight-valid"&&document.querySelector("main").textContent.includes("家中可读的合成单册")');
 await snap('m23c-historical-member-390');
 await click('.m30-head a');
 await wait('location.pathname==="/books/tonight-record-set/edit"&&!!document.querySelector(".m23-historical")');
 await js('window.confirm=window.bookExitOld;delete window.bookExitOld;delete window.bookExitCalls;document.querySelector(".m23-historical").closest("details").querySelector("summary").click()');
 await click('.m23-historical a');
 await wait('location.pathname==="/reading-logs/new"&&!!document.querySelector(".m30-save")');
 await fill('[name=notes]','从套装补录的合成共读');
 await click('.m30-save');
 await wait('location.pathname==="/books/tonight-record-set/edit"');
 const fromSet=(await fetch(tonightOrigin+'/api/records').then(r=>r.json())).reading.find(x=>x.notes==='从套装补录的合成共读');
 assert.deepEqual([fromSet.bookId,fromSet.source,fromSet.childId],['tonight-valid','自有','tonight-child']);
 const syntheticRender=await c('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
  if(location.origin!==${JSON.stringify(origin)}||location.pathname!=='/today')return;
  const desc=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');let first=true;
  Object.defineProperty(Element.prototype,'innerHTML',{...desc,set(value){
   if(first&&this.id==='app'&&String(value).includes('today-main')){first=false;throw Error('synthetic render check');}
   return desc.set.call(this,value);
  }});
 })()`});
 await open('/today','小屋已连上，但打开这页时出了问题');
 assert(!await js('document.querySelector("main").textContent.includes("暂时连不上小屋")'));
 for(const width of [390,320])if(shouldSnap('m51b-render-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m51b-render-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await c('Page.removeScriptToEvaluateOnNewDocument',{identifier:syntheticRender.identifier});
 await click('[data-action=m51-retry]');await wait('location.pathname==="/today"&&!!document.querySelector(".today-title")');
 await open('/not-found?returnTo=/help','这个页面暂时找不到了。');
 assert(await js('[...document.querySelectorAll(".m51-actions a")].some(a=>a.pathname==="/help")'));
 for(const width of [390,320])if(shouldSnap('m51-missing-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m51-missing-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/offline?'+new URLSearchParams([['returnTo','/help?article=privacy#privacy'],['returnTo','/bookshelf']]),'暂时连不上小屋');
 assert(await js('!document.querySelector(".m51-actions a[data-native]")&&document.querySelector("[data-action=m51-retry]").dataset.value==="today"'));
 await open('/offline?returnTo='+encodeURIComponent('//outside.example'), '暂时连不上小屋');
 assert(await js('!document.querySelector("[data-native]")&&!!document.querySelector("[data-action=m51-retry]")'));
 await open('/forbidden','此页面仅向家庭管理员开放。');
 assert(await js('document.querySelector(".m51-hero h1").textContent==="现在无法访问"'));
 await c('Network.setBlockedURLs',{urls:[origin+'/api/pages']});
 await c('Page.navigate',{url:origin+'/settings'});
 await wait('location.pathname==="/settings"&&document.querySelector(".m51-hero h1")?.textContent==="暂时连不上小屋"');
 await c('Network.setBlockedURLs',{urls:[]});
 await click('[data-action=m51-retry]');await wait('location.pathname==="/settings"&&!!document.querySelector(".m38-family")');
 const d52={name:'蓝色开衫',kind:'garments',photo:'/assets/samples/garments/sample-garment-cardigan-blue-thumb.webp',back:'/assets/samples/garments/sample-garment-cardigan-blue-back-thumb.webp',updated:'2026-12-14'};
 await putHome('drafts','m52-shirt',d52);
 await putHome('drafts','m52-book',{name:'动物朋友',kind:'books',isbn:'9787533276812',photo:'/assets/samples/books/sample-book-animal-friends-thumb.webp',updated:'2026-12-14'});
 await putHome('drafts','m52-retake',{name:'小花裙',kind:'garments',photo:'/assets/samples/garments/sample-garment-dress-floral-thumb.webp',updated:'2026-12-14'});
 await open('/drafts','录入草稿箱');
 assert(await js('document.querySelector("main").textContent.includes("待补背面")&&document.querySelector("main").textContent.includes("待选择版本")'));
 for(const width of [390,320])if(shouldSnap('m52-drafts-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m52-drafts-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/drafts?type=book','动物朋友');
 assert(await js('document.querySelector(".m52-count").textContent.startsWith("图书 ")'));
 assert(await js('[...document.querySelectorAll(".m52-row time")].every(e=>Number.isFinite(Date.parse(e.dateTime))&&e.title==="北京时间")'));
 assert(await js('!document.querySelector("main").textContent.includes("蓝色开衫")&&[...document.querySelectorAll(".m52-row a")].some(a=>a.pathname.endsWith("/matches"))'));
 await open('/drafts?type=book&fromToday=pending','动物朋友');
 const beforeBookDraftReturn52=(await fetch(origin+'/api/records').then(r=>r.json())).drafts.find(x=>x.id==='m52-book');
 await click('#draft-row-m52-book .m52-actions a.primary');
 await wait('location.pathname==="/books/drafts/m52-book/matches"&&!!document.querySelector(".m22-back")');
 await click('.m22-back');
 await wait('location.pathname==="/drafts"&&new URLSearchParams(location.search).get("fromToday")==="pending"&&location.hash==="#draft-row-m52-book"');
 assert.deepEqual((await fetch(origin+'/api/records').then(r=>r.json())).drafts.find(x=>x.id==='m52-book'),beforeBookDraftReturn52);
 await open('/drafts?type=garment','蓝色开衫');
 await putHome('drafts','m52-shirt',{...d52,name:'另一页刚改的蓝色开衫'});
 await js('window.confirm=()=>true');await click('#draft-row-m52-shirt .m52-row-menu summary');await click('[data-action=delete-draft][data-value=m52-shirt]');
 await wait('document.querySelector("#notice").textContent.includes("草稿已变化")&&document.querySelector("main").textContent.includes("另一页刚改的蓝色开衫")');
 await js("document.querySelector('#draft-row-m52-shirt .m52-row-menu').open=true");
 await click('[data-action=delete-draft][data-value=m52-shirt]');
 await wait('!document.querySelector("[data-action=delete-draft][data-value=m52-shirt]")');
 const m52records=await fetch(origin+'/api/records').then(r=>r.json());
 assert(!m52records.drafts.some(x=>x.id==='m52-shirt')&&!m52records.garments.some(x=>x.id==='m52-shirt'));
 // A stale wishlist page must not turn a subsequently purchased item back into a wish.
 const sameWishTitle='旧页不能覆盖收藏',sameWishIsbn='9780306406157';
 const sameWishId='wish-'+Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sameWishIsbn))).toString('hex').slice(0,24);
 await putHome('books','m53-saved-copy',{name:sameWishTitle,isbn:sameWishIsbn});
 await open('/books/wishlist','想读清单');
 await js('void Object.defineProperty(crypto,"subtle",{configurable:true,value:undefined})');
 const submitSameWish=async notes=>{
  await click('.m53-add summary');await fill('[data-form=wishlist-new] [name=name]',sameWishTitle);
  await fill('[data-form=wishlist-new] [name=isbn]',sameWishIsbn);await fill('[data-form=wishlist-new] [name=notes]',notes);
  await click('[data-form=wishlist-new] button[type=submit]');
 };
 await submitSameWish('旧备注');await wait('document.querySelector("#notice").textContent==="已加入想读"');
 const wishCounts=await fetch(origin+'/api/records').then(r=>r.json());
 assert.deepEqual(wishCounts.wishlist.filter(w=>w.id===sameWishId).map(x=>[x.status,x.notes,x._rev]),[['想读','旧备注',1]]);
 await js('delete crypto.subtle');
 await submitSameWish('同页重复输入');await wait('document.querySelector("#notice").textContent.includes("原记录保留")');
 const repeatedWish=await fetch(origin+'/api/records').then(r=>r.json());
 assert.deepEqual(repeatedWish.wishlist.filter(w=>w.id===sameWishId).map(x=>[x.status,x.notes,x._rev]),[['想读','旧备注',1]]);
 await putHome('wishlist',sameWishId,{name:sameWishTitle,isbn:sameWishIsbn,notes:'另一页保存的新备注',status:'已购买',ownedId:'m53-saved-copy'});
 await submitSameWish('旧页又提交');
 await wait('[...document.querySelectorAll(".m53-row")].some(row=>row.querySelector("h2").textContent==="旧页不能覆盖收藏"&&row.querySelector(".m53-paid")?.textContent==="已购买"&&row.querySelector(".m53-note")?.textContent==="另一页保存的新备注"&&[...row.querySelectorAll("a")].some(a=>a.pathname==="/books/m53-saved-copy"))');
 await wait('document.querySelector("#notice").textContent.includes("原记录保留")');
 const wishVerified=await fetch(origin+'/api/records').then(r=>r.json());
 const sameWishRows=wishVerified.wishlist.filter(w=>w.id===sameWishId);
 assert.deepEqual(sameWishRows.map(x=>[x.status,x.ownedId,x.notes,x._rev]),[['已购买','m53-saved-copy','另一页保存的新备注',2]]);
 assert.deepEqual([wishVerified.books.length,wishVerified.purchases?.length??0],[wishCounts.books.length,wishCounts.purchases?.length??0]);
 await putHome('wishlist','m53-want',{name:'声音的小旅行',tag:'语言',status:'想读',isbn:'0-14-143951-3',notes:'想和宝宝一起听声音。',photo:'/assets/samples/books/sample-book-train-adventure-thumb.webp'});
 await putHome('books','m53-existing-isbn',{name:'已有声音的小旅行',isbn:'9780141439518'});
 await putHome('wishlist','m53-similar',{name:'森林里的小邻居',tag:'认知',status:'想读',notes:'家里有主题相近的书。',photo:'/assets/samples/books/sample-book-animal-friends-thumb.webp'});
 await putHome('books','m53-owned',{name:'晚安月亮船',tag:'语言',photo:'/assets/samples/books/sample-book-moon-boat-thumb.webp'});
 await putHome('wishlist','m53-bought',{name:'晚安月亮船',tag:'语言',status:'已购买',ownedId:'m53-owned',photo:'/assets/samples/books/sample-book-moon-boat-thumb.webp'});
 await open('/books/wishlist','声音的小旅行');
 for(const width of [390,320])if(shouldSnap('m53-wishlist-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await nap(85);await snap('m53-wishlist-'+width);
 }
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const before53=await fetch(origin+'/api/records').then(r=>r.json());
 await open('/books/wishlist?status='+encodeURIComponent('想读')+'&q='+encodeURIComponent('声音'),'声音的小旅行');
 assert.equal(await js('document.querySelectorAll(".m53-row").length'),1);
 assert(await js('document.querySelector(".m53-row .m53-paid")?.textContent==="已有同 ISBN 藏书"&&[...document.querySelectorAll(".m53-row a")].some(a=>a.pathname==="/books/m53-existing-isbn")&&!!document.querySelector(".m53-row [data-action=wishlist-intake]")'));
 await click('[data-action=m53-notes][data-value=m53-want]');await fill('dialog [name=notes]','等下次去图书馆');
 await js('document.querySelector("dialog form").requestSubmit()');await wait('document.querySelector(".m53-note")?.textContent==="等下次去图书馆"');
 const after53=await fetch(origin+'/api/records').then(r=>r.json());
 assert.deepEqual(after53.books,before53.books);assert.deepEqual(after53.purchases,before53.purchases);
 await open('/books/wishlist?status='+encodeURIComponent('已购买'),'晚安月亮船');
 assert(await js('!document.querySelector("[data-action=wishlist-intake]")&&[...document.querySelectorAll(".m53-row a")].some(a=>a.pathname==="/books/m53-owned")'));
 await m37put('settings','home',{demo:false,household:'家里的小阁楼',nickname:'小鲸本机'});
 await open('/settings','家里的小阁楼',m37Origin);
 assert(await js('document.querySelector(".m38-house strong").textContent==="家里的小阁楼"&&document.querySelector(".m38-house small").textContent.includes("独立模式")&&document.querySelector(".m38-child strong").textContent==="小鲸本机"'));
 assert(await js('["/settings/data","/settings/assets","/drafts","/tasks","/help"].every(path=>[...document.querySelectorAll(".m38-rows a")].some(a=>a.pathname===path))'));
 for(const width of [390,320])if(shouldSnap('m38-local-'+width)){
  const height=width===390?844:720;
  await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth==='+width+'&&innerHeight==='+height+'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)');
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
  await snap('m38-local-'+width);
 }
 // Unbroken but valid imported names must not trigger the mobile "zoom to fit" fallback.
 const longBookTitle='BOOKORITEM'.repeat(15),longGarmentName='BOOKORITEM'.repeat(11);
 await m37put('books','viewport-long-book',{name:longBookTitle,format:'single',inventoryStatus:'在家',isbn:'9787533276812'});
 await m37put('garments','viewport-long-coat',{name:longGarmentName,category:'上装',fit:'合身',care:'可穿',season:'春秋',size:'90'});
 await m37put('garments','viewport-pants',{name:'合成裤子',category:'下装',fit:'合身',care:'可穿'});
 await m37put('garments','viewport-new-coat',{name:'ALT'+longGarmentName,category:'上装',model:'long-sleeve',fit:'合身',care:'可穿',season:'春秋',size:'90'});
 await m37put('weather','home',{date:beijingDay,city:'杭州',temp:18,space:'室外',rain:'no',activity:'日常',minutes:60});
 await m37put('garments','viewport-archived',{name:longGarmentName,category:'上装',fit:'合身',care:'可穿',archived:true});
 const archiveReviewBefore=await fetch(m37Origin+'/api/records').then(r=>r.json());

 for(const width of [320,390]){
  await c('Emulation.setDeviceMetricsOverride',{width,height:width===320?720:844,deviceScaleFactor:1,mobile:true});
  const fitViewport='innerWidth==='+width+'&&document.documentElement.scrollWidth==='+width;
  await open('/bookshelf',longBookTitle,m37Origin);
  assert(await js(fitViewport+'&&document.querySelector(".m03-book[href*=viewport-long-book]").getBoundingClientRect().right<=innerWidth'));
  await open('/try-on?ids=viewport-long-coat,viewport-pants&avatarVersionId=unavailable','指定的宝宝形象版本不可用',m37Origin);
  assert(await js(fitViewport+'&&document.querySelector("[data-flat-id=viewport-long-coat] b").textContent==='+JSON.stringify(longGarmentName)));
  await click('[data-action=pick-garment]');
  const pickerAX=(await c('Accessibility.getFullAXTree')).nodes.filter(n=>n.role?.value==='dialog'&&!n.ignored);
  assert.deepEqual(pickerAX.map(n=>n.name?.value),['换一件']);
  const swapPickerButton=await js(`(()=>{
   const d=document.querySelector('dialog[open]'),b=d.querySelector('[data-value=viewport-new-coat]');
   b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const box=d.getBoundingClientRect();
   return {x,y,fit:d.scrollWidth<=d.clientWidth+1&&r.left>=box.left&&r.right<=box.right&&document.elementFromPoint(x,y)?.closest('button')===b};
  })()`);
  assert(swapPickerButton.fit,'The long replacement name must fit inside and remain tappable in the picker');
  await js('window.confirm=()=>true');
  await c('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:swapPickerButton.x,y:swapPickerButton.y}]});
  await c('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await wait('!!document.querySelector("[data-flat-id=viewport-new-coat]")&&!!document.querySelector("[data-flat-id=viewport-pants]")&&!document.querySelector("[data-flat-id=viewport-long-coat]")');
  await open('/weather','从衣柜选这套',m37Origin);
  assert(await js(fitViewport+'&&document.querySelector(".weather-suggestion .item b").textContent.includes('+JSON.stringify(longGarmentName)+')'));
  await click('[data-action=weather-pick][data-value=上装]');
  const weatherReplacement=await js(`(()=>{
   const d=document.querySelector('dialog[open]'),b=d.querySelector('[data-action=weather-choice]');
   const r=b.getBoundingClientRect(),box=d.getBoundingClientRect();
   return {key:b.dataset.value,fit:d.scrollWidth<=d.clientWidth+1&&r.left>=box.left&&r.right<=box.right};
  })()`);
  assert(weatherReplacement.fit);
  await click('[data-action=weather-choice]');
  await wait('!document.querySelector("dialog[open]")&&location.search.includes("pick=")');
  const weatherWear=new URL(await js('document.querySelector(".weather-suggestion a[href*=wear-logs]").href')).searchParams.get('ids').split(',');
  assert.deepEqual(weatherWear.sort(),[weatherReplacement.key.split(':')[1],'viewport-pants'].sort());
  await open('/archive','成长收藏箱',m37Origin);
  await click('[data-action=m48-review][data-value="garments:viewport-archived"]');
  const reviewAX=(await c('Accessibility.getFullAXTree')).nodes.filter(n=>n.role?.value==='dialog'&&!n.ignored);
  assert.deepEqual(reviewAX.map(n=>n.name?.value),['恢复 '+longGarmentName]);

  assert(await js(`(()=>{
    const d=document.querySelector('dialog[open]'),button=d.querySelector('[type=submit]');
    const r=button.getBoundingClientRect(),box=d.getBoundingClientRect();
    return d.scrollLeft===0&&d.scrollWidth<=d.clientWidth+1&&r.left>=box.left&&r.right<=box.right&&
     !d.querySelector('[name=reviewed]').checked;
  })()`));
  await click('dialog [data-action=close]');
  await wait('!document.querySelector("dialog[open]")&&!!document.querySelector("#archive-garments-viewport-archived")');



 }
 const archiveReviewAfter=await fetch(m37Origin+'/api/records').then(r=>r.json());
 assert.deepEqual(archiveReviewAfter,archiveReviewBefore);
 // Same-day growth evidence with long imported labels must fit in true app large-text mode.
 await m37put('editions','edition-viewport-growth',{name:longBookTitle,tag:'感官'});
 await m37put('reading','viewport-reading',{editionId:'edition-viewport-growth',source:'图书馆',date:beijingDay,minutes:7,notes:'合成共读'});
 await m37put('observations','viewport-observation',{name:'LONGOBSERVATION'.repeat(5),tag:'感官',date:beijingDay,notes:'合成观察'});
 await open('/settings/preferences?tab=display#display','显示与无障碍',m37Origin);
 await fill('[name=displayScale]','large');await submit();
 await wait('location.pathname==="/settings"&&document.documentElement.dataset.scale==="large"');
 for(const width of [320,390]){
  await c('Emulation.setDeviceMetricsOverride',{width,height:width===320?720:844,deviceScaleFactor:1,mobile:true});
  await open('/growth','宝贝的成长树',m37Origin);
  const links=await js(`[...document.querySelectorAll('.m04-source,.m04-companion')].map(a=>[a.pathname,a.getBoundingClientRect().right])`);
  assert(await js('document.documentElement.dataset.scale==="large"&&innerWidth==='+width+'&&document.documentElement.scrollWidth==='+width));
  assert.equal(links.length,2);
  assert(links.every(x=>x[1]<=width));
  assert.deepEqual(new Set(links.map(x=>x[0])),new Set(['/reading-logs/viewport-reading','/growth/observations/viewport-observation']));
 }

 await m37put('purchases','ring-clothes',{name:'合成图表衣物',category:'衣物',amount:32600,date:'2025-02-02',refund:4000,refundDate:'2025-02-08'});
 await m37put('purchases','ring-books',{name:'合成图表图书',category:'图书',amount:20000,date:'2025-02-04'});
 for(const width of [320,390]){
  await c('Emulation.setDeviceMetricsOverride',{width,height:width===320?720:844,deviceScaleFactor:1,mobile:true});
  await open('/spending?month=2025-02','花费账本',m37Origin);
  const shares=await js(`({net:document.querySelector('[data-net]').dataset.net,
   inside:[...document.querySelectorAll('.m05-ring-share')].map(x=>x.textContent),
   legend:[...document.querySelectorAll('[data-m05-share]')].map(x=>x.textContent),
   scroll:document.documentElement.scrollWidth})`);
  assert.deepEqual(shares,{net:'48600',inside:['59%','41%'],legend:['59%','41%'],scroll:width});
  await wait('document.querySelector(".m05-whale")?.naturalWidth===494');
  assert(await js(`(()=>{
   const art=document.querySelector('.m05-whale'),r=art.getBoundingClientRect(),hero=art.closest('.m05-hero').getBoundingClientRect(),css=getComputedStyle(art);
   return r.top>=hero.top&&r.bottom<=hero.bottom+.5&&r.right<=hero.right+.5&&css.objectFit==='contain'&&css.pointerEvents==='none';
  })()`));
 }

 await m37put('garments','pending-edit-coat',{name:'合成编辑的衣物',category:'上装',fit:'合身',care:'可穿'});
 await m37put('books','pending-edit-book',{name:'合成编辑的绘本',format:'single',inventoryStatus:'在家',isbn:'9787506365437'});
 const editorCases=[
  ['/wardrobe/items/pending-edit-coat/edit','确认这件衣服','garment','garments','pending-edit-coat'],
  ['/books/pending-edit-book/edit','编辑图书信息','book','books','pending-edit-book']
 ];
 for(const [url,heading,kind,recordKind,recordId] of editorCases){
  await open(url,heading,m37Origin);
  const form='[data-form='+kind+']',endpoint='/api/records/'+recordKind+'/'+recordId;
  await fill(form+' [name=notes]','这次明确提交的编辑备注');
  await js(`(()=>{
   const real=window.fetch.bind(window);
   window.fetch=(url,opts)=>url===${JSON.stringify(endpoint)}&&opts?.method==='PUT'?
    new Promise(resolve=>{window.editorRelease=()=>{window.fetch=real;resolve(real(url,opts));};}):real(url,opts);
  })()`);
  await js('document.querySelector('+JSON.stringify(form)+').requestSubmit()');
  await wait('typeof window.editorRelease==="function"');
  assert(await js(`(()=>{const f=document.querySelector(${JSON.stringify(form)});return f.getAttribute('aria-busy')==='true'&&f.elements.notes.disabled&&f.elements.notes.value==='这次明确提交的编辑备注';})()`));
  if(kind==='garment'){await click('[data-editor-retake]');assert(await js('location.pathname.endsWith("/edit")'));}
  await js('window.editorRelease();window.editorRelease=null;void 0');
  await wait('!document.querySelector('+JSON.stringify(form)+')');
  const matches=(await fetch(m37Origin+'/api/records').then(r=>r.json()))[recordKind].filter(x=>x.id===recordId);
  assert.deepEqual(matches.map(x=>x.notes),['这次明确提交的编辑备注']);
 }
 await open('/settings/preferences?tab=display','显示与无障碍',m37Origin);
 await fill('[name=city]','重庆');await fill('[name=displayScale]','normal');await fill('[name=motion]','reduce');
 await js(`(()=>{
  const real=window.fetch.bind(window);
  window.fetch=(url,opts)=>url==='/api/records/child/preferences'&&opts?.method==='POST'?
   new Promise(resolve=>{
    window.m43Payload=JSON.parse(opts.body);
    window.m43Fail=()=>{window.fetch=real;resolve(new Response(JSON.stringify({error:'合成共享偏好回执失败'}),{status:503,headers:{'content-type':'application/json'}}));};
   }):real(url,opts);
 })()`);
 await submit();await wait('typeof window.m43Fail==="function"');
 assert(await js('window.m43Payload.city==="重庆"&&!Object.hasOwn(window.m43Payload,"displayScale")&&!Object.hasOwn(window.m43Payload,"motion")'));
 assert(await js('document.querySelector("[data-form=preferences]").getAttribute("aria-busy")==="true"&&document.querySelector("[name=displayScale]").disabled'));
 await js('window.m43Fail();window.m43Fail=null;void 0');
 await wait('!document.querySelector("[data-form=preferences]").hasAttribute("aria-busy")&&document.querySelector("[data-m43-save-status]").textContent.includes("当前填写仍保留")');
 assert(await js('document.querySelector("[name=city]").value==="重庆"&&document.querySelector("[name=displayScale]").value==="normal"&&!document.querySelector("[name=displayScale]").disabled'));
 await submit();
 await wait('location.pathname==="/settings"&&document.documentElement.dataset.scale==="normal"&&document.documentElement.dataset.motion==="reduce"');
 assert.equal((await fetch(m37Origin+'/api/records').then(r=>r.json())).settings.find(x=>x.id==='home').city,'重庆');
 // Same-style garments are physical duplicates only after explicit confirmation; lost acknowledgement reuses the draft.
 const copySourceId='m12-copy-origin',copySourceName='雾蓝两件同款';
 await putHome('garments',copySourceId,{name:copySourceName,category:'上装',size:'90',season:'春秋',material:'纯棉',photo:'/assets/samples/garments/sample-garment-cardigan-blue.webp',pattern:'条纹',notes:'原物备注',fit:'合身',care:'可穿',price:5900});
 await putHome('purchases','m12-copy-purchase',{garmentId:copySourceId,name:'原物交易',category:'衣物',amount:5900,date:'2024-11-06'});
 await putHome('wear','m12-copy-wear',{garmentIds:[copySourceId],date:'2024-11-06'});
 await open('/wardrobe/items/'+copySourceId+'?from=list&season=春秋&page=2',copySourceName);
 const copyBefore=await fetch(origin+'/api/records').then(r=>r.json());
 await js(`(()=>{const prior=window.fetch.bind(window);window.fetch=async(input,opts)=>{
  if(String(input).startsWith('/api/records/drafts/')&&opts?.method==='PUT'&&JSON.parse(opts.body).copiedFromGarment==='m12-copy-origin'){
   const r=await prior(input,opts);window.fetch=prior;if(r.ok)throw Error('synthetic lost copy acknowledgement');return r;
  }
  return prior(input,opts);
 };})()`);
 await click('.m12-more summary');await click('[data-action=m12-copy-garment]');
 await wait('document.querySelector("#notice").textContent.includes("未收到副本草稿确认")');
 const copyUnconfirmed=await fetch(origin+'/api/records').then(r=>r.json());
 const draftCopies=copyUnconfirmed.drafts.filter(x=>x.copiedFromGarment===copySourceId);
 assert.equal(draftCopies.length,1);const copyDraftId=draftCopies[0].id;assert.notEqual(copyDraftId,copySourceId);
 assert.deepEqual([draftCopies[0].name,draftCopies[0].size,draftCopies[0].material,draftCopies[0].pattern],[copySourceName,'90','纯棉','条纹']);
 assert.ok(['photo','fit','care','price','notes','model'].every(k=>!Object.hasOwn(draftCopies[0],k)));
 assert.deepEqual([copyUnconfirmed.garments,copyUnconfirmed.purchases,copyUnconfirmed.wear],[copyBefore.garments,copyBefore.purchases,copyBefore.wear]);
 await click('[data-action=m12-copy-garment]');
 await wait('location.pathname==="/wardrobe/drafts/'+copyDraftId+'/review"&&document.querySelector("main").textContent.includes("确认后才入库")');
 assert((await fetch(origin+'/api/records').then(r=>r.json())).drafts.filter(x=>x.copiedFromGarment===copySourceId).length===1);
 await open('/wardrobe/items/'+copySourceId+'?from=list&season=春秋&page=2',copySourceName);
 await click('.m12-more summary');await click('[data-action=m12-copy-garment]');
 await wait('location.pathname==="/wardrobe/drafts/'+copyDraftId+'/review"&&document.querySelector("main").textContent.includes("确认后才入库")');
 assert((await fetch(origin+'/api/records').then(r=>r.json())).drafts.filter(x=>x.copiedFromGarment===copySourceId).length===1);
 await click('#m11-editor .m11-confirm');
 await wait('location.pathname==="/wardrobe/items/'+copyDraftId+'"&&document.querySelector("main h1")?.textContent==="衣物详情"');
 assert.equal(await js('new URLSearchParams(location.search).get("page")'),'2');
 assert.equal(await js('new URLSearchParams(location.search).get("season")'),'春秋');
 const copyAfter=await fetch(origin+'/api/records').then(r=>r.json());
 assert.equal(copyAfter.garments.length,copyBefore.garments.length+1);
 const addedCopy=copyAfter.garments.find(x=>x.id===copyDraftId);
 assert.equal(addedCopy.name,copySourceName);assert.ok(!addedCopy.photo&&!addedCopy.care&&!addedCopy.fit&&addedCopy.price==null);
 assert.deepEqual(copyAfter.garments.find(x=>x.id===copySourceId),copyBefore.garments.find(x=>x.id===copySourceId));
 assert.deepEqual([copyAfter.purchases,copyAfter.wear,copyAfter.drafts],[copyBefore.purchases,copyBefore.wear,copyBefore.drafts]);
 // Inline changes only use wearable items and never save an outfit or wear log implicitly.
 const variantApp=await fixtureApp({file:':memory:'});auxiliaryApps.push(variantApp);
 await new Promise(r=>variantApp.listen(0,'127.0.0.1',r));
 const variantHost='http://127.0.0.1:'+variantApp.address().port;
 const variantPut=async(kind,id,row)=>{const r=await fetch(variantHost+'/api/records/'+kind+'/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(row)});assert.equal(r.status,200,await r.text());};
 const usableVariant={fit:'合身',care:'可穿',season:'四季'};
 await variantPut('settings','home',{demo:false,household:'合成搭配小屋'});
 await variantPut('weather','home',{date:beijingDay,city:'杭州',temp:12,space:'室内',rain:'no',activity:'日常',minutes:60});
 const vTop={...usableVariant,category:'上装',name:'当天厚上衣',weight:'厚',model:'long-sleeve'};
 const vBottom={...usableVariant,category:'下装',name:'当天厚长裤',weight:'厚',model:'trousers'};
 for(const [id,row] of [['variant-top',vTop],['variant-alt',{...vTop,name:'替换薄上衣',weight:'薄'}],['variant-extra',{...vTop,name:'替换特别长的上衣名称'.repeat(5),weight:'适中'}],['variant-bad',{...vTop,fit:'偏小',name:'不可穿的上衣'}],['variant-bottom',vBottom],['variant-bottom-alt',{...vBottom,name:'替换薄长裤',weight:'薄'}]])await variantPut('garments',id,row);
 await open('/today','按今天手填天气选搭',variantHost);
 assert(!await js('!!document.querySelector("#today-outfit")'));
 assert.equal(await js('document.querySelector(".today-look").textContent'),'更换穿搭');
 await click('.today-look');await wait('!!document.querySelector(".room-panel")');
 assert(!await js('[...document.querySelectorAll(".today-replace option")].some(o=>o.value.includes("variant-bad"))'));
 for(const width of [320,390]){
  await c('Emulation.setDeviceMetricsOverride',{width,height:width===320?720:844,deviceScaleFactor:1,mobile:true});
  assert(await js('document.documentElement.scrollWidth===innerWidth'));
 }
 await pickToday('上装:variant-alt');
 await wait('new URL(location.href).searchParams.getAll("pick").includes("上装:variant-alt")');
 const appliedVariant=['variant-alt','variant-bottom'];
 assert.deepEqual(await js('[...document.querySelectorAll(".today-garment")].map(a=>a.dataset.garmentId)'),appliedVariant);
 const variantAction=selector=>js('document.querySelector('+JSON.stringify(selector)+').getAttribute("href")');
 const chosenWear=await variantAction('.today-outfit-actions a[href^="/wear-logs/new"]');
 const chosenFavorite=await variantAction('.today-outfit-actions a[href^="/outfits/new"]');
 await open(chosenWear,'记录今天的穿着',variantHost);
 assert.deepEqual(await js('[...document.querySelectorAll("input[name=worn]:checked")].map(x=>x.value)'),appliedVariant);
 await open(chosenFavorite,'新建搭配',variantHost);
 assert.deepEqual(await js('[...document.querySelectorAll("[data-action=m15-remove]")].map(x=>x.dataset.value)'),appliedVariant);
 const pickedBottom='variant-bottom-alt';
 await open('/today','按今天手填天气选搭',variantHost);
 await click('.today-look');await wait('!!document.querySelector(".room-panel")');
 await js(`(()=>{const prior=window.fetch.bind(window);window.fetch=(url,options)=>{
  if(url==='/api/records'){window.fetch=prior;return Promise.resolve(new Response('{}',{status:503}));}
  return prior(url,options);
 };})()`);
 await pickToday('下装:'+pickedBottom);
 await wait('document.querySelector("#notice").textContent.includes("没有换搭配")');
 assert(await js('!new URL(location.href).searchParams.getAll("pick").includes("下装:variant-bottom-alt")'));
 await variantPut('garments',pickedBottom,{...vBottom,care:'待洗'});
 await pickToday('下装:'+pickedBottom);
 await wait('document.querySelector(".room-panel").textContent.includes("之前选的单品已不可用")');
 assert(!((await js('[...document.querySelectorAll(".today-garment")].map(a=>a.dataset.garmentId)')).includes(pickedBottom)));
 assert(await js('document.querySelector(".room-panel").textContent.includes("之前选的单品已不可用")'));
 await variantPut('garments','variant-bottom',{...vBottom,care:'待洗'});
 await open('/today','还缺',variantHost);
 assert(!await js('!!document.querySelector(".today-variant-option")'));
 const untouchedVariants=await fetch(variantHost+'/api/records').then(r=>r.json());
 assert(!untouchedVariants.outfits?.length&&!untouchedVariants.wear?.length);
 // HTTP browsers expose getRandomValues but not randomUUID.
 await variantPut('garments','variant-bottom',vBottom);
 await open(chosenFavorite,'新建搭配',variantHost);
 await js('void Object.defineProperty(crypto,"randomUUID",{configurable:true,value:undefined})');
 await fill('#m15-editor [name=name]','内网搭配');await save15();
 await wait('location.pathname.startsWith("/outfits/")&&location.pathname!=="/outfits/new"');
 const lanOutfit=(await fetch(variantHost+'/api/records').then(r=>r.json())).outfits.find(x=>x.name==='内网搭配');
 assert.match(lanOutfit.id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.deepEqual(lanOutfit.garmentIds,appliedVariant);
 // Save the current try-on look directly as an outfit without leaving /try-on.
 await open('/try-on?pick='+encodeURIComponent('上装:variant-alt')+'&pick='+encodeURIComponent('下装:variant-bottom'),'选择单品',variantHost);
 await wait('!!document.querySelector(".room-stage today-avatar.live canvas")',12000);
 await js('window.quickSaveCanvas=document.querySelector(".room-stage today-avatar canvas");true');
 await click('[data-action=room-save-outfit]');
 await wait('!!document.querySelector("dialog[open] form[data-form=room-save-outfit]")');
 assert(await js('document.querySelector("form[data-form=room-save-outfit] [name=name]").value.trim().length>0'));
 await fill('form[data-form=room-save-outfit] [name=name]','试穿直接保存');
 await js('document.querySelector("form[data-form=room-save-outfit]").requestSubmit()');
 await wait('!document.querySelector("dialog[open]") && location.pathname==="/try-on" && document.querySelector(".room-sets [aria-pressed=true]")?.textContent.includes("试穿直接保存")');
 assert(await js('window.quickSaveCanvas===document.querySelector(".room-stage today-avatar canvas")'));
 const quickSavedOutfit=(await fetch(variantHost+'/api/records').then(r=>r.json())).outfits.find(x=>x.name==='试穿直接保存');
 assert.deepEqual(quickSavedOutfit?.garmentIds,appliedVariant);
 // M24 ordinary borrowing state can be reversed explicitly only at its exact successor revision.
 const custodyId='book-custody-undo',custodyName='合成借还测试',custodyPath='/books/'+custodyId;
 await putHome('books',custodyId,{name:custodyName,inventoryStatus:'在家',readingStatus:'常读',loanNote:'之前的借阅备注',returnNote:'之前的归还备注',loanedAt:'2025-09-20',returnedAt:'2025-10-04'});
 await putHome('reading','custody-retained-reading',{name:custodyName,bookId:custodyId,date:beijingDay,source:'自有'});
 await putHome('purchases','custody-retained-purchase',{bookId:custodyId,name:custodyName,category:'图书',amount:5600,date:beijingDay});
 const custodyRecords=()=>fetch(origin+'/api/records').then(r=>r.json());
 const custodyBook=async()=> (await custodyRecords()).books.find(b=>b.id===custodyId);
 const custodyBefore=await custodyRecords(),custodyInitial=await custodyBook();
 await open(custodyPath,custodyName);
 const submitCustody=async value=>{
  await js('document.querySelector("[data-form=book-custody]").closest("details").querySelector("summary").click()');
  await fill('[data-form=book-custody] [name=loanNote]',value);
  await click('[data-form=book-custody] button[type=submit]');
  await wait('!!document.querySelector("[data-action=m24-undo-custody]")');
 };
 await submitCustody('这次借阅手填备注');
 const markedLent=await custodyBook();assert.deepEqual([markedLent.inventoryStatus,markedLent.loanNote,markedLent._rev],['借出','这次借阅手填备注',custodyInitial._rev+1]);
 await click('[data-action=m24-undo-custody]');await wait('document.querySelector("#notice").textContent.includes("已撤销这次借阅变更")');
 assert.deepEqual(await custodyBook(),{...custodyInitial,_rev:markedLent._rev+1});
 await submitCustody('撤销前有另一页编辑的借阅');
 const conflictCustody=await custodyBook();
 await putHome('books',custodyId,{...conflictCustody,notes:'另一页补了图书书目备注'});
 await click('[data-action=m24-undo-custody]');await wait('document.querySelector("#notice").textContent.includes("已在另一页更新，没有撤销")');
 const stillLent=await custodyBook();assert.deepEqual(stillLent,{...conflictCustody,_rev:conflictCustody._rev+1,notes:'另一页补了图书书目备注'});
 await submitCustody('显式登记归还');
 const markedHome=await custodyBook();assert.deepEqual([markedHome.inventoryStatus,markedHome.returnNote],['在家','显式登记归还']);
 await click('[data-action=m24-undo-custody]');await wait('document.querySelector("#notice").textContent.includes("已撤销这次借阅变更")');
 assert.deepEqual(await custodyBook(),{...stillLent,_rev:markedHome._rev+1});
 const custodyAfter=await custodyRecords();
 assert.deepEqual([custodyAfter.reading,custodyAfter.purchases],[custodyBefore.reading,custodyBefore.purchases]);
 if(process.env.HE_NATIVE_OCR==='1'){
  // Separate, opt-in check of the actual vendored worker and model binaries, without household photos.
  const seen=[],first=requests.length,track=req=>seen.push([req.method,req.url]);
  app.on('request',track);
  try{
   await open('/help?article=privacy','隐私政策');
   for(const label of [true,false]){
    const outcome=await js(`(async()=>{
     const worker=await import('/app/cover-ocr.mjs');
     const sample=document.createElement('canvas');sample.width=1024;sample.height=540;
     const draw=sample.getContext('2d',{alpha:false});draw.fillStyle='#fffdf5';draw.fillRect(0,0,1024,540);
     draw.fillStyle='#181716';draw.font='bold 104px Arial,sans-serif';
     draw.fillText(${JSON.stringify(label?'SIZE: 90 CM':'The Little Whale')},72,215);
     draw.font='bold 52px Arial,sans-serif';draw.fillText(${JSON.stringify(label?'CHEST: 102 CM':'A goodnight story')},77,355);
     const blob=await new Promise(resolve=>sample.toBlob(resolve,'image/png'));
     const recognize=${label} ? worker.readLocalGarmentSizes : worker.readLocalCoverWords;
     return await recognize(new File([blob],'synthetic.png',{type:'image/png'}),AbortSignal.timeout(9500));
    })()`);
    if(label)assert.deepEqual(outcome,['90']);
    else assert(outcome.some(text=>/the little whale/i.test(text)));
   }
   for(const file of ['worker.js','models/PP-OCRv6_tiny_det.tar','models/PP-OCRv6_tiny_rec.tar','ort/ort-wasm-simd-threaded.jsep.wasm'])
    assert(seen.some(([,url])=>url==='/vendor/cover-ocr/v1/'+file),file);
   assert(!seen.some(([method,url])=>!['GET','HEAD'].includes(method)||url.includes('/api/media')||url.includes('/api/catalog/lookup')));
   assert(!requests.slice(first).some(url=>url.startsWith('http')&&new URL(url).origin!==origin));
   console.log('PASS native local cover/label OCR: synthetic images, same-origin worker and models, no upload or lookup');
  }finally{app.off('request',track);}
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(bad.filter(x=>![shelfOrigin+unknownPhoto,shelfOrigin+cabinetBroken].includes(x)&&(x.includes('/assets/')||x.includes('/vendor/'))),[]);
 if(layoutAudit)console.log('双宽度布局抽查 '+JSON.stringify(layoutAudit.report()));
 console.log(`PASS 390×844: five main areas, real GLB rotation, garment→inventory, book→reading, purchase, local edition/set/comparison/wishlist, batch care, latest photo, unconfirmed inventory, same-ID retake keeps input, editor revision review and linked gift, manual weather/reminders, three-step setup with draft and avatar, email family flows, photo source/preview, tasks, styled 3D versions, exact ISBN guard, library reading without stock or spend, a downloaded private report, same outfit IDs, slot-specific try-on swap, layered wear, touch rotation and safe 2D fallback, shelf pagination/ISBN/cover fallback/owned reading, growth evidence/observation/filters, signed ledger and refund edit protection, cabinet sections, filter-safe editing, partial batch recovery, and outfit filters/favorite conflict/history, safe outfit editing and replacement, and outfit detail with exact wear history, and full wear timeline/explicit laundry; ${((Date.now()-t0)/1000).toFixed(1)} s`);
}finally{
 ws?.close();browser.kill();app.close();family.close();shelfApp.close();growthApp.close();reminderApp.close();readingApp.close();for(const a of auxiliaryApps)a.close();
 await nap(120);await rm(root,{force:true,recursive:true}).catch(()=>{});
}
