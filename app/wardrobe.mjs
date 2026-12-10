export const categories=['上装','下装','连体衣','外套','鞋袜','帽子','其他'];
export const careStates=['可穿','待洗','晾晒','收纳'];
export const fitStates=['合身','偏小','待复查','待长大'];
export const seasons=['春秋','夏季','秋冬','四季'];
export const garmentSort=[['latest','最近更新'],['name','按名称'],['size','按尺码']];
export const garmentFilters=['q','category','season','fit','care','size','sort'];
export function wardrobeQuery(rows,input) {
 const f=Object.fromEntries(garmentFilters.map(k=>[k,String(input.get(k)??'').trim()]));
 const q=f.q.toLowerCase();
 const matches=rows.filter(g=>!g.archived&&['category','season','fit','care','size'].every(k=>!f[k]||String(g[k]??'')===f[k])&&
  (!q||[g.name,g.size,g.category,g.pattern,g.material,g.color].some(x=>String(x??'').toLowerCase().includes(q))));
 if(f.sort==='name'||f.sort==='size'){
  const k=f.sort;matches.sort((a,b)=>String(a[k]??'').localeCompare(String(b[k]??''),'zh-CN',{numeric:true}));
 }
 return {f,matches,wearable:matches.filter(canWear).length,wash:matches.filter(g=>g.care==='待洗').length};
}
export function canWear(g){return !!g&&!g.archived&&g.care==='可穿'&&g.fit==='合身'&&(!g.lifecycle||g.lifecycle==='在用');}
export function wearReason(g){
 if(!g||g.archived)return '已归档或缺少记录';
 if(g.lifecycle&&g.lifecycle!=='在用')return g.lifecycle;
 if(g.care!=='可穿')return g.care||'洗护状态待核实';
 return g.fit==='合身'?'':g.fit||'合身状态待确认';
}
export function fitSnapshot(ids,get){
 return [...new Set(ids)].map(get).filter(Boolean).map(g=>({id:g.id,name:g.name,category:g.category,photo:g.photo||''}));
}
export const ownedSlots={上装:'top',下装:'bottom',连体衣:'onepiece',外套:'outer',鞋袜:'shoes',帽子:'headwear'};
export function outfitSlots(items){
 const seen=new Set(),slot=[];
 for(const g of items){
  const key=ownedSlots[g?.category];if(!key||!canWear(g))return {error:'有物品不能用于本次搭配'};
  if(seen.has(key))return {error:'同一个槽位只能选一件'};
  seen.add(key);slot.push(key);
 }
 return seen.has('onepiece')&&(seen.has('top')||seen.has('bottom'))?{replace:true,slot}:{slot};
}
