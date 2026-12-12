import {ledgerSum} from './ledger.mjs';
export const A='/assets/';
export const tx = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const day = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
export const uid = () => crypto.randomUUID();
export const bookPic = p => A+'samples/books/sample-book-'+p+'-thumb.webp';
export const garmentPic = p => A+'samples/garments/sample-garment-'+p+'-thumb.webp';
const today=day();
const seeded = {
 garments:[
 ['cardigan-blue','雾蓝针织开衫','上装','春秋',8900,'long-sleeve'],['dress-floral','奶油碎花裙','下装','春秋',9900,'skirt'],['shoes-mary-jane','奶油玛丽珍鞋','鞋袜','四季',6900,'mary-jane'],['sweater-oat','奶油针织衫','上装','秋冬',12900,'long-sleeve'],['trousers-sage','鼠尾草休闲裤','下装','四季',7900,'trousers'],['jacket-beige','杏色外套','外套','秋冬',18000,'puffer'],['tshirt-peach','蜜桃短袖','上装','夏季',3900,'short-sleeve'],['hat-blue','雾蓝针织帽','帽子','秋冬',4900,'knit-beanie'],
 ].map(([id,name,category,season,price,model],i)=>({id:'demo-'+id,name,category,season,price,size:'90',care:i===5?'待洗':'可穿',fit:'合身',photo:garmentPic(id),model,demo:true})),
 books:[
 ['animal-friends','动物朋友','认知'],['moon-boat','晚安小月亮','语言'],['color-kitten','颜色小猫','艺术'],['touch-sheep','小手摸一摸','感官'],['feelings','我的情绪书','情绪'],['rainy-walk','雨天散步','感官'],['bunny-brushing','小手刷一刷','生活'],['forest-music','森林朋友套装','认知'],['ocean-whale','小鲸去散步','语言'],['four-seasons','小熊的四季','认知'],['train-adventure','声音的小旅行','感官'],
 ].map(([id,name,tag],i)=>({id:'demo-'+id,name,tag,photo:bookPic(id),status:i<2?'常读':'未读',demo:true,...(id==='forest-music'?{format:'set',members:[{bookId:'demo-animal-friends',name:'动物朋友'},{bookId:'demo-bunny-brushing',name:'小手刷一刷'},{name:'森林音乐会'}],setCount:4}:{}),language:'中文'})),
 reading:[{id:'demo-read',bookId:'demo-animal-friends',name:'动物朋友',date:today,minutes:12,mood:'很喜欢',notes:'一起找藏在森林里的小动物。',demo:true}],
 purchases:[{id:'demo-purchase-1',name:'雾蓝毛开衫',category:'衣物',amount:8900,date:today,demo:true},{id:'demo-purchase-2',name:'动物绘本套装',category:'图书',amount:12000,date:today,demo:true},{id:'demo-purchase-3',name:'保暖外套',category:'衣物',amount:18000,refund:4000,refundDate:today,date:today,demo:true}],
};
let live={};
export const state={
 get settings(){return live.settings?.find(x=>x.id==='home')??{demo:true,nickname:'宝贝',household:'小鲸成长屋',city:''};},
 get weather(){return live.weather?.[0];},
 get list(){return live;}
};
export function list(kind,{archive=false}={}){
 const saved=live[kind]||[];
 const ids=new Set(saved.map(x=>x.id));
 const seed=state.settings.demo===false?[]:(seeded[kind]||[]).filter(x=>!ids.has(x.id));
 return [...saved,...seed].filter(x=>!x.deleted && (archive?!!x.archived:!x.archived));
}
export const one=(kind,id)=>list(kind).find(x=>x.id===id);
async function readRecords(){const r=await fetch('/api/records');if(!r.ok)throw Error('没能载入小屋资料');return r.json();}
export async function init(allow=true){live={};if(allow)live=await readRecords();}
export async function refreshGarments(){const current=live,records=await readRecords();if(live!==current)throw Error('小屋已切换');live.garments=records.garments||[];}
export async function refreshEditorRows(){const current=live,records=await readRecords();if(live!==current)throw Error('小屋已切换');for(const k of ['garments','drafts','purchases'])live[k]=records[k]||[];}
export async function refreshOutfits(){
 const current=live,records=await readRecords();
 if(live!==current)throw Error('小屋已切换');
 for(const k of ['outfits','garments'])live[k]=records[k]||[];
}
export async function setOutfitFavorite(row,favorite){
 const current=live;
 const r=await fetch('/api/records/outfits/'+encodeURIComponent(row.id),{method:'PATCH',headers:{'content-type':'application/json','if-match':'"'+(row._rev??1)+'"'},body:JSON.stringify({favorite})});
 if(!r.ok){const result=await r.json().catch(()=>null);throw Object.assign(Error(result?.error||'没有收到收藏确认'),{status:r.status});}
 const record=await r.json();
 if(live!==current)throw Error('小屋已切换');
 if(live.outfits?.some(x=>x.id===row.id))live.outfits=live.outfits.map(x=>x.id===row.id&&(x._rev??1)<=(record._rev??1)?record:x);
 return record;
}
export async function save(kind,x,{optimistic=false}={}){
 x={...x,id:x.id||uid()};
 const r=await fetch('/api/records/'+kind+'/'+encodeURIComponent(x.id),{method:'PUT',headers:{'content-type':'application/json',...(optimistic?{'if-match':'"'+(x._rev??(x.id&&live[kind]?.some(r=>r.id===x.id)?1:0))+'"'}:{})},body:JSON.stringify(x)});
 if(!r.ok){const error=await r.json().catch(()=>null);throw Object.assign(Error(error?.error||'没有收到保存确认'),{status:r.status});}
 const record=await r.json();
 live[kind]=[record,...(live[kind]||[]).filter(v=>v.id!==x.id)];
 return record;
}
export async function remove(kind,x,{optimistic=false}={}){if(x.demo)return save(kind,{...x,deleted:true},{optimistic});const r=await fetch('/api/records/'+kind+'/'+encodeURIComponent(x.id),{method:'DELETE',headers:optimistic?{'if-match':'"'+(x._rev??1)+'"'}:{}});if(!r.ok){const error=await r.json().catch(()=>null);throw Object.assign(Error(error?.error||'删除失败'),{status:r.status});}live[kind]=(live[kind]||[]).filter(y=>y.id!==x.id);}
export function pic(url){return /^(?:\/assets\/|data:image\/(?:jpeg|webp|png);base64,|\/api\/media\/[0-9a-f-]{36}\/preview$)/.test(url||'')?tx(url):'';}
export const yuan=n=>n==null?'价格待补':'¥'+(n/100).toLocaleString('zh-CN',{maximumFractionDigits:2});
export const spend=(records,period,asof=day())=>ledgerSum(records,period,asof);
