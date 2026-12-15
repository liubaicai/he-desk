import {networkInterfaces} from 'node:os';
import {isIPv4} from 'node:net';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer as createSecureServer, request as secureRequest} from 'node:https';
import {parseArgs} from 'node:util';
import {createApp} from '../app/server.mjs';
import {todayInHouse} from '../app/ledger.mjs';
import {growthThemes} from '../app/growth.mjs';

const {values:{lan,port='4173',cert,key,ca,help}}=parseArgs({options:{lan:{type:'string'},port:{type:'string'},cert:{type:'string'},key:{type:'string'},ca:{type:'string'},help:{type:'boolean',short:'h'}}});
if(help){
 console.log('npm run review:phone -- [--port 4173] [--lan 本机局域网 IPv4] [--cert 证书.pem --key 私钥.pem [--ca 签发CA.pem]]\n只用合成记录和内存数据库。默认仅绑定 127.0.0.1。');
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
const seedOverHTTPS=(url,origin,payload)=>new Promise((ok,no)=>{
 const request=secureRequest(url,{method:'PUT',ca:trust,rejectUnauthorized:true,headers:{'content-type':'application/json','content-length':Buffer.byteLength(payload),origin}},response=>{
  let text='';response.setEncoding('utf8');response.on('data',s=>text+=s);
  response.on('end',()=>ok({status:response.statusCode,text}));response.on('error',no);
 });
 request.setTimeout(8000,()=>request.destroy(Error('HTTPS 初始化超时。')));request.on('error',no);request.end(payload);
});
const day=todayInHouse(),month=day.slice(0,7);
const app=await createApp({file:':memory:',mode:'local',deliver:null,catalogLookup:null,secure:!!tls,serverFactory:tls?handler=>createSecureServer(tls,handler):undefined});
try{
 app.listen(Number(port),host);
 await once(app,'listening');
 const origin=(tls?'https://':'http://')+host+':'+app.address().port;
 const write=async(kind,id,fields)=>{
  const url=origin+'/api/records/'+kind+'/'+id,body=JSON.stringify(fields);
  if(tls){
   const {status,text}=await seedOverHTTPS(url,origin,body);
   if(status!==200)throw Error('不能初始化合成记录 '+id+'：'+status+' '+text);
  }else{
   const r=await fetch(url,{method:'PUT',headers:{'content-type':'application/json',origin},body});
   if(!r.ok)throw Error('不能初始化合成记录 '+id+'：'+r.status+' '+await r.text());
  }
 };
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
 console.log('仅用于验收：这个小屋没有真实家庭资料、外部投递或在线书目，退出后更改全部丢弃。');
 console.log('今日 '+origin+'/today');
 console.log('衣柜 '+origin+'/wardrobe');
 console.log('书架 '+origin+'/bookshelf');
 console.log('成长 '+origin+'/growth');
 console.log('账本 '+origin+'/spending?period=month&month='+month);
 if(lan)console.log('仅供同一可信私有网络临时使用，不要输入真实资料，不要配置公网转发。');
 if(lan&&!tls)console.log('当前是普通 HTTP，不能用于手机上的安全环境写入验收。');
 if(tls)console.log('手机也须信任证书且地址匹配；遇到证书警告请停止，不要绕过。');
 console.log('按 Ctrl+C 结束；重新启动会恢复合成初始数据。');
}catch(error){app.close();if(tls&&/CERT|VERIFY_LEAF|SELF_SIGNED/.test(String(error?.code)))throw Error('证书不受信任或地址不匹配。请检查 SAN，私有 CA 请提供 --ca。');throw error;}
