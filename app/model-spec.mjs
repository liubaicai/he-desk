// Template IDs describe bundled geometry; version IDs describe reviewed per-item settings.
export const assetDir='/assets/models/try-on/wardrobe-v1/';
export const baseHash='8490fd77bb1fb70451290d25a9ce87c927d40a1fbe4061ee38bed43566c8b7a1';
export const baseRevision='wardrobe-v1@'+baseHash.slice(0,8);
export const templateSpec={
 'short-sleeve':{label:'短袖',slot:'top',category:'上装'},
 'long-sleeve':{label:'长袖',slot:'top',category:'上装'},
 skirt:{label:'A 字裙',slot:'bottom',category:'下装'},
 trousers:{label:'长裤',slot:'bottom',category:'下装'},
 puffer:{label:'厚外套',slot:'outer',category:'外套'},
 'mary-jane':{label:'玛丽珍鞋',slot:'shoes',category:'鞋袜'},
 'canvas-sneaker':{label:'帆布鞋',slot:'shoes',category:'鞋袜'},
 'knit-beanie':{label:'针织帽',slot:'headwear',category:'帽子'}
};
export const isColor=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
export const getTemplate=id=>Object.hasOwn(templateSpec,id)?templateSpec[id]:null;
export function resolveModel(g,explicit){
 const v=explicit||g?.modelVersion;
 if(v){
  const t=getTemplate(v.template);
  if(!t||v.base!==baseRevision||t.category!==g.category||!isColor(v.color)||!v.available)return {issue:v.issue||'衣物版本与当前底模不兼容'};
  return {model:{version:v.id,template:v.template,base:v.base,color:v.color,garment:g.id}};
 }
 const t=getTemplate(g?.model);
 if(t&&t.category===g.category)return {model:{template:g.model,base:baseRevision,garment:g.id}};
 return {issue:'尚未启用可用的 3D 模板'};
}
