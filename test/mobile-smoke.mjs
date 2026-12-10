import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../app/server.mjs';
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const root=await mkdtemp(join(tmpdir(),'he-desk-smoke-'));
const app=await createApp({file:':memory:'});
await new Promise(r=>app.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.address().port;
const opt=['--headless=new','--disable-dev-shm-usage','--remote-debugging-port=0','--disable-background-networking','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--user-data-dir='+root];
if(process.platform==='linux'&&process.env.CHROME_SANDBOX!=='1')opt.push('--no-sandbox');
const browser=spawn(process.env.CHROME_BIN||'chromium',[...opt,'about:blank'],{stdio:'ignore'});
let launchError;browser.on('error',e=>{launchError=e;});
let ws;const t0=Date.now();
const deadline=()=>Date.now()-t0>115000;
try{
 let endpoint;
 while(!endpoint&&!deadline()){
  if(launchError)throw launchError;
  try{const port=(await readFile(join(root,'DevToolsActivePort'),'utf8')).split('\n')[0];const list=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());endpoint=list.find(x=>x.type==='page')?.webSocketDebuggerUrl;}
  catch{await nap(160);}
 }
 assert(endpoint,'Chromium did not start');
 ws=new WebSocket(endpoint);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true});});
 let id=0;const pending=new Map(),errors=[],bad=[];
 ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.id&&pending.has(x.id)){const [ok,no]=pending.get(x.id);pending.delete(x.id);x.error?no(new Error(x.error.message)):ok(x.result);}else if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.exception?.description||x.params.exceptionDetails.text);else if(x.method==='Network.responseReceived'&&x.params.response.status>=400)bad.push(x.params.response.url);});
 const c=(method,params={})=>new Promise((ok,no)=>{const i=++id;pending.set(i,[ok,no]);ws.send(JSON.stringify({id:i,method,params}));setTimeout(()=>{if(pending.delete(i))no(Error('CDP timeout: '+method));},12000).unref();});
 const js=async e=>{const x=await c('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(x.exceptionDetails)throw Error(x.exceptionDetails.exception?.description||x.exceptionDetails.text);return x.result.value;};
 const wait=async(expr,n=6000)=>{const end=Date.now()+n;while(Date.now()<end){try{if(await js(expr))return;}catch{}await nap(80);}throw Error('Missing expected state: '+expr+(await js('document.body?.innerText?.slice(0,360)').catch(()=>'')));};
 const open=async(p,expected)=>{await c('Page.navigate',{url:origin+p});await wait(`location.pathname===${JSON.stringify(p.split('?')[0])}&&!!document.querySelector('main')&&document.querySelector('main').textContent.includes(${JSON.stringify(expected)})`);};
 const click=sel=>js(`document.querySelector(${JSON.stringify(sel)}).click()`);
 const fill=(sel,v)=>js(`document.querySelector(${JSON.stringify(sel)}).value=${JSON.stringify(v)}`);
 const submit=()=>js("document.querySelector('main form').requestSubmit()");
 await c('Page.enable');await c('Runtime.enable');await c('Network.enable');
 await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const pages=[['/today','今日穿搭','today'],['/bookshelf','宝贝书架','bookshelf'],['/growth','成长树','growth'],['/spending','花费账本','spending'],['/wardrobe','宝贝的衣柜','wardrobe'],['/try-on','我的衣柜','try-on']];
 const snap=async name=>{if(!process.env.SCREENSHOTS)return;await mkdir(process.env.SCREENSHOTS,{recursive:true});const s=await c('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.SCREENSHOTS,name+'.png'),Buffer.from(s.data,'base64'));};
 for(const [p,x,n] of pages){await open(p,x);await wait('document.images.length>1');await nap(120);assert(await js('document.documentElement.scrollWidth<=innerWidth'),'horizontal overflow: '+p);await snap(n);}
 await click('[data-action=open-stage]');await wait('document.querySelector("#stage-label").textContent.includes("可旋转")',22000);
 assert(await js('!!document.querySelector("#tryon-stage canvas")&&getComputedStyle(document.querySelector(".fallback-stage")).display==="none"'));await click('[data-action=stage-angle][data-value="180"]');await snap('try-on-3d');
 await open('/wardrobe/items/new','录入一件衣服');await click('[data-action=capture-manual]');
 await wait('!!document.querySelector("form[data-form=garment]")');
 await fill('[name=name]','测试小外套');await fill('[name=size]','90');await submit();
 await wait('document.querySelector("main").textContent.includes("测试小外套")');
 await open('/wardrobe/items','衣物管理');await wait('document.querySelector("main").textContent.includes("测试小外套")');
 await open('/books/new','录入一本书');await click('[data-action=capture-manual]');await wait('document.querySelector("form[data-form=book]")');
 await fill('[name=name]','测试绘本');await submit();await wait('location.pathname.startsWith("/books/")&&!!document.querySelector("a[href*=reading-logs]")');
 const bookId=await js('location.pathname.split("/").pop()');await open('/reading-logs/new?bookId='+bookId,'记录这次共读');await submit();
 await wait('location.pathname==="/reading-logs"&&document.querySelector("main").textContent.includes("测试绘本")');
 await open('/spending/purchases/new','记录一笔购买');await fill('[name=name]','测试账单');await fill('[name=amount]','36.50');await submit();
 await wait('document.querySelector("main").textContent.includes("测试账单")');
 const cleanDraft={name:'动物朋友',kind:'books',created:'2026-12-10'};
 await fetch(origin+'/api/records/drafts/smoke-draft',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(cleanDraft)});
 await open('/books/drafts/smoke-draft/matches?q=动物朋友','确认书目版本');await wait('!!document.querySelector(".book-choice.selected")');await snap('books-matches');
 await click('[data-action=select-edition]');await wait('document.querySelector("form[data-form=book] [name=name]")?.value==="动物朋友"');
 await open('/book-sets/demo-forest-music','套装详情');await snap('book-set');
 await click('a[href$="?mode=edit"]');await wait('!!document.querySelector("[data-form=set-member]")');await fill('[name=name]','新册目');await submit();
 await wait('document.querySelector("main").textContent.includes("新册目")');
 await open('/books/compare?left=demo-animal-friends&right=demo-color-kitten','图书内容比较');await wait('document.querySelector("main").textContent.includes("相同之处")');await snap('books-compare');
 await click('[data-action=wishlist-book]');await wait('document.querySelector("#notice").textContent.includes("加入想读")');
 await open('/books/wishlist','想读清单');await wait('document.querySelector("main").textContent.includes("颜色小猫")');await snap('books-wishlist');
 await click('[data-action=wishlist-intake]');await wait('document.querySelector("form[data-form=book] [name=name]")?.value==="颜色小猫"');
 await open('/books/recommendations','为宝宝找本好书');await wait('!!document.querySelector("[data-action=exclude-pick]")');await snap('books-recommendations');
 await open('/books/recommendations?mode=discover','没有已接入的外部书目');
 assert.deepEqual(errors,[]);
 assert.deepEqual(bad.filter(x=>x.includes('/assets/')||x.includes('/vendor/')),[]);
 console.log(`PASS 390×844: five main areas, real GLB rotation, garment→inventory, book→reading, purchase, local edition/set/comparison/wishlist; ${((Date.now()-t0)/1000).toFixed(1)} s`);
}finally{
 ws?.close();browser.kill();app.close();
 await nap(120);await rm(root,{force:true,recursive:true}).catch(()=>{});
}
