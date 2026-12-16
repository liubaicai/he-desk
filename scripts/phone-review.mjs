import {networkInterfaces} from 'node:os';
import {createServer as createPlainServer} from 'node:http';
import {isIPv4} from 'node:net';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer as createSecureServer, request as secureRequest} from 'node:https';
import {parseArgs} from 'node:util';
import {createApp} from '../app/server.mjs';
import {todayInHouse} from '../app/ledger.mjs';
import {growthThemes} from '../app/growth.mjs';

const {values:{lan,port='4173',cert,key,ca,workflows=false,family=false,'photo-probe':photoProbe=false,help}}=parseArgs({options:{lan:{type:'string'},port:{type:'string'},cert:{type:'string'},key:{type:'string'},ca:{type:'string'},workflows:{type:'boolean'},family:{type:'boolean'},'photo-probe':{type:'boolean'},help:{type:'boolean',short:'h'}}});
if(help){
 console.log('npm run review:phone -- [--port 4173] [--lan 本机局域网 IPv4] [--cert 证书.pem --key 私钥.pem [--ca 签发CA.pem]] [--workflows] [--family] [--photo-probe]\n只用合成记录和内存数据库。默认仅绑定 127.0.0.1。');
 process.exit(0);
}
if(!/^\d{1,5}$/.test(port)||Number(port)>65535)throw Error('端口必须为 0 至 65535。');
function privateIPv4(ip){
 if(!isIPv4(ip))return false;
 const [a,b]=ip.split('.').map(Number);
 return a===10||a===172&&b>=16&&b<=31||a===192&&b===168;
}
if(lan!==undefined&&(!privateIPv4(lan)||!Object.values(networkInterfaces()).flat().some(n=>n?.address===lan&&!n.internal)))
 throw Error('--lan 仅接受此电脑已分配的私有 IPv4；不会绑定其他地址。');
const host=lan??'127.0.0.1';
if((cert!==undefined)!==(key!==undefined)||cert!==undefined&&(!cert||!key)||ca!==undefined&&(!ca||!cert))throw Error('HTTPS 需要同时指定 --cert 和 --key；--ca 仅用于 HTTPS。');
const tls=cert?{cert:await readFile(cert),key:await readFile(key),minVersion:'TLSv1.2'}:null;
const trust=ca?await readFile(ca):undefined;
const seedOverHTTPS=(url,origin,method,contentType,payload,cookie)=>new Promise((ok,no)=>{
 const request=secureRequest(url,{method,ca:trust,rejectUnauthorized:true,headers:{'content-type':contentType,'content-length':Buffer.byteLength(payload),origin,...(cookie?{cookie}:{})}},response=>{
  let text='';response.setEncoding('utf8');response.on('data',s=>text+=s);
  response.on('end',()=>ok({status:response.statusCode,text,setCookie:response.headers['set-cookie']?.[0]}));response.on('error',no);
 });
 request.setTimeout(8000,()=>request.destroy(Error('HTTPS 初始化超时。')));request.on('error',no);request.end(payload);
});
const day=todayInHouse(),month=day.slice(0,7);
const fixtureParent='review-parent@example.test',fixtureGuest='review-guest@example.test';
let initialCode=null,initializing=family;
const fixtureDelivery=family?(email,code)=>{
 if(email!==fixtureParent&&email!==fixtureGuest)throw Error('仅接受终端列出的合成邮箱，不发送真实邮件。');
 if(initializing){if(email===fixtureParent)initialCode=code;}
 else console.log('合成验证码（仅本次验收） '+email+' '+code);
}:null;
const probePath='/__phone-review/photo-check';
const probePages=photoProbe?new Map(await Promise.all([
 [probePath,'phone-photo-probe.html','text/html; charset=utf-8'],
 [probePath+'.mjs','phone-photo-probe.mjs','text/javascript; charset=utf-8']
].map(async ([path,file,type])=>[path,{type,body:await readFile(new URL('./'+file,import.meta.url))}]))):null;
function fixtureServer(handler){
 const dispatch=(req,res)=>{
  const item=probePages?.get(req.url?.split('?')[0]);
  if(!item)return handler(req,res);
  if(req.method!=='GET'&&req.method!=='HEAD'){
   res.writeHead(405,{allow:'GET, HEAD','cache-control':'no-store'});res.end();return;
  }
  res.writeHead(200,{'content-type':item.type,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':
   "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"});
  res.end(req.method==='HEAD'?undefined:item.body);
 };
 return tls?createSecureServer(tls,dispatch):createPlainServer(dispatch);
}
const app=await createApp({file:':memory:',mode:family?'mail':'local',deliver:fixtureDelivery,catalogLookup:null,secure:!!tls,serverFactory:tls||photoProbe?fixtureServer:undefined});
try{
 app.listen(Number(port),host);
 await once(app,'listening');
 const origin=(tls?'https://':'http://')+host+':'+app.address().port;
 let cookie='';
 const requestFixture=async(path,method,payload,contentType='application/json')=>{
  const url=origin+path;
  let result;
  if(tls)result=await seedOverHTTPS(url,origin,method,contentType,payload,cookie);
  else{
   const response=await fetch(url,{method,headers:{'content-type':contentType,origin,...(cookie?{cookie}:{})},body:payload,signal:AbortSignal.timeout(8000)});
   result={status:response.status,text:await response.text(),setCookie:response.headers.get('set-cookie')};
  }
  if(result.status!==200)throw Error('不能初始化合成记录 '+path+'：'+result.status+' '+result.text);
  return {value:JSON.parse(result.text),setCookie:result.setCookie};
 };
 const call=async(...args)=>(await requestFixture(...args)).value;
 let familyInvite='';
 if(family){
  await call('/api/family/code','POST',JSON.stringify({email:fixtureParent}));
  if(!initialCode)throw Error('未收到合成家长验证码。');
  const verified=await requestFixture('/api/family/verify','POST',JSON.stringify({email:fixtureParent,code:initialCode}));
  initialCode=null;
  cookie=verified.setCookie?.split(';')[0]||'';
  if(!cookie.startsWith('he_session='))throw Error('未建立合成家长会话。');
  await call('/api/family/setup','POST',JSON.stringify({name:'合成验收小屋',nickname:'验收宝宝',birth:'2023-12',finish:true}));
  const invite=await call('/api/family/new-invite','POST',JSON.stringify({role:'viewer',days:'1',email:fixtureGuest}));
  if(!/^\/invite\/[-\w]{43}$/.test(invite.path||''))throw Error('未创建合成邀请。');
  familyInvite=invite.path;
  initializing=false;
 }
 const write=(kind,id,fields)=>call('/api/records/'+kind+'/'+id,'PUT',JSON.stringify(fields));
 async function seedWorkflows(){
  const upload=async angle=>{
   const bytes=await readFile(new URL('../public/assets/samples/garments/sample-phone-review-'+angle+'.jpg',import.meta.url));
   const len=Buffer.alloc(4);len.writeUInt32BE(bytes.length);
   return call('/api/media','POST',Buffer.concat([len,bytes,bytes]),'application/octet-stream');
  };
  const front=await upload('front'),back=await upload('back');
  await write('garments','cardigan-blue',{name:'蓝色开衫',category:'上装',care:'可穿',fit:'合身',season:'春秋',size:'90',photo:front.preview,back:back.preview});
  await write('drafts','phone-review-garment',{kind:'garments',childId:'phone-review-child',name:'合成衣物草稿',category:'上装',created:day,photo:front.preview,back:back.preview});
  await write('drafts','phone-review-book',{kind:'books',name:'动物朋友',created:day});
  await write('books','phone-review-set',{name:'合成小小动物套装',format:'set',readingStatus:'在读',inventoryStatus:'在家',setCount:2,members:[{bookId:'animal-friends',name:'动物朋友'},{name:'第二册（只登记书名）'}]});
  const job=await call('/api/jobs','POST',JSON.stringify({type:'photo-check',kind:'drafts',target:'phone-review-garment'}));
  return [
   ['衣物草稿','/wardrobe/drafts/phone-review-garment/review'],
   ['图书草稿候选','/books/drafts/phone-review-book/matches'],
   ['套装册目','/book-sets/phone-review-set'],
   ['家长观察','/growth/observations/phone-review-observation-0'],
   ['衣物照片素材','/settings/assets?type=photo&ownerId=cardigan-blue&ownerKind=garments'],
   ['照片核对任务','/tasks/'+encodeURIComponent(job.id)],
  ];
 }
 const thumb=(type,id)=>'/assets/samples/'+type+'/sample-'+(type==='books'?'book':'garment')+'-'+id+'-thumb.webp';
 await write('settings','home',{demo:false,household:'合成验收小屋',nickname:'验收宝宝',childId:'phone-review-child'});
 await write('weather','home',{date:day,city:'杭州',temp:18,space:'室外',rain:'no',activity:'日常',minutes:60});
 const garments=[
  ['蓝色开衫','cardigan-blue','上装'],['小鲸毛衣','sweater-oat','上装'],['桃色短袖','tshirt-peach','上装'],
  ['米色外套','jacket-beige','外套','待洗'],['黄色雨衣','raincoat-yellow','外套','待洗'],
  ['鼠尾草长裤','trousers-sage','下装'],['粉色打底裤','leggings-pink','下装'],['印花裙','dress-floral','下装'],
  ['奶油鞋','shoes-mary-jane','鞋袜'],['奶油袜','socks-cream','鞋袜'],
 ];
 for(const [name,id,category,care='可穿'] of garments)
  await write('garments',id,{name,category,care,fit:'合身',season:'春秋',size:'90',photo:thumb('garments',id)});
 const books=[
  ['动物朋友','animal-friends'],['月亮船','moon-boat'],['彩色小猫','color-kitten'],
  ['我的情绪','feelings'],['轻轻摸摸','touch-sheep'],['小鲸去散步','ocean-whale'],
 ];
 for(const [i,[name,id]] of books.entries())
  await write('books',id,{name,tag:growthThemes[i],photo:thumb('books',id),inventoryStatus:'在家',readingStatus:'在读',format:'single'});
 for(let i=0;i<8;i++)
  await write('reading','phone-review-read-'+i,{bookId:books[i%books.length][1],date:day,minutes:7,mood:'很喜欢',childId:'phone-review-child'});
 for(const [i,tag] of growthThemes.entries())
  await write('observations','phone-review-observation-'+i,{name:'合成生活观察 · '+tag,date:day,tag,evidence:i%2?'tried':'observed',notes:'验收时用的合成文字。',childId:'phone-review-child'});
 for(const [id,name,category,amount,refund] of [
  ['p-cardigan','蓝色开衫','衣物',8900],['p-outerwear','保暖外套','衣物',18000,4000],['p-garments','较早的衣物','衣物',5700],
  ['p-books','动物绘本套装','图书',12000],['p-more-books','较早的绘本','图书',8000],
 ])await write('purchases',id,{name,category,amount,date:month+'-01',...(refund?{refund,refundDate:day}:{})});
 await write('purchases','p-unpriced',{name:'待补金额样品',category:'衣物',amount:null,date:''});
 await write('purchases','p-gift',{name:'合成礼物',category:'图书',amount:null,date:day,gift:true});
 const workflowLinks=workflows?await seedWorkflows():[];
 console.log('仅用于验收：这个小屋没有真实家庭资料、外部投递或在线书目，退出后更改全部丢弃。');
 console.log('今日 '+origin+'/today');
 if(photoProbe)console.log('照片格式检查（仅在手机本页读取，不上传） '+origin+probePath);
 console.log('衣柜 '+origin+'/wardrobe');
 console.log('书架 '+origin+'/bookshelf');
 console.log('成长 '+origin+'/growth');
 console.log('账本 '+origin+'/spending?period=month&month='+month);
 if(familyInvite){
  console.log('仅合成邮箱有效，验证码只在此终端显示，不发邮件。家长 '+fixtureParent+'；只读访客 '+fixtureGuest+'。');
  console.log('家长登录 '+origin+'/auth/login');
  console.log('家庭成员 '+origin+'/settings/family');
  console.log('合成邀请 '+origin+familyInvite);
 }
 if(workflowLinks.length){
  console.log('可选流程已准备：使用预置合成照片、草稿、套装和本地核对队列；不会启动云端处理。');
  for(const [name,path] of workflowLinks)console.log(name+' '+origin+path);
 }
 if(lan)console.log('仅供同一可信私有网络临时使用，不要输入真实资料，不要配置公网转发。');
 if(lan&&!tls)console.log('当前是普通 HTTP，不能用于手机上的安全环境写入验收。');
 if(tls)console.log('手机也须信任证书且地址匹配；遇到证书警告请停止，不要绕过。');
 console.log('按 Ctrl+C 结束；重新启动会恢复合成初始数据。');
}catch(error){app.close();if(tls&&/CERT|VERIFY_LEAF|SELF_SIGNED/.test(String(error?.code)))throw Error('证书不受信任或地址不匹配。请检查 SAN，私有 CA 请提供 --ca。');throw error;}
