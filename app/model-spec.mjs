// Template IDs describe bundled geometry; version IDs describe reviewed per-item settings.
const avatar='atelier-v3';
export const assetDir='/assets/models/try-on/'+avatar+'/';
export const baseHash='716e0fd4fbe97e8643f93347db654723163ce7e04dbd05cb5f0d216c7328210f';
export const baseRevision=avatar+'@'+baseHash.slice(0,8);
// Reuse only the reviewed template ID and colour. Every GLB comes from the new rig.
export const supportsGarmentBase=base=>[baseRevision,'atelier-v3@1635b156','atelier-v3@89405d08','turnaround-v2@79878c2d','wardrobe-v1@8490fd77'].includes(base);
export const templateSpec={
 'short-sleeve':{label:'短袖',slot:'top',category:'上装'},
 'long-sleeve':{label:'长袖',slot:'top',category:'上装'},
 cardigan:{label:'麻花开衫和花边内搭',slot:'top',category:'上装'},
 skirt:{label:'A 字裙',slot:'bottom',category:'下装'},
 'floral-skirt':{label:'碎花裙',slot:'bottom',category:'下装'},
 trousers:{label:'长裤',slot:'bottom',category:'下装'},
 puffer:{label:'厚外套',slot:'outer',category:'外套'},
 'mary-jane':{label:'玛丽珍鞋',slot:'shoes',category:'鞋袜'},
 'canvas-sneaker':{label:'帆布鞋',slot:'shoes',category:'鞋袜'},
 'knit-beanie':{label:'针织帽',slot:'headwear',category:'帽子'},
 'daisy-hat':{label:'雏菊遮阳帽',slot:'headwear',category:'帽子'}
};
export const isColor=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
export const getTemplate=id=>Object.hasOwn(templateSpec,id)?templateSpec[id]:null;
export function resolveModel(g,explicit){
 const v=explicit||g?.modelVersion;
 if(v){
  const t=getTemplate(v.template);
  if(!t||!supportsGarmentBase(v.base)||t.category!==g.category||!isColor(v.color)||!v.available)return {issue:v.issue||'衣物版本与当前底模不兼容'};
  return {model:{version:v.id,template:v.template,base:baseRevision,color:v.color,garment:g.id}};
 }
 const t=getTemplate(g?.model);
 if(t&&t.category===g.category)return {model:{template:g.model,base:baseRevision,garment:g.id}};
 return {issue:'尚未启用可用的 3D 模板'};
}
