// Template IDs describe bundled geometry; version IDs describe reviewed per-item settings.
const avatar='atelier-v3';
export const assetDir='/assets/models/try-on/'+avatar+'/';
export const baseHash='54721451cf2b19e9b4599fc99928c70f69405f55ef60206387b07239bfe65b17';
export const baseRevision=avatar+'@'+baseHash.slice(0,8);
export const hairStyles=Object.freeze({short:'原生短发',bob:'齐刘海',twins:'双马尾',buns:'双丸子'});
// Reuse only the reviewed template ID and colour. Every GLB comes from the new rig.
export const supportsGarmentBase=base=>[baseRevision,'atelier-v3@716e0fd4','atelier-v3@2c2a2853','atelier-v3@1635b156','atelier-v3@89405d08','turnaround-v2@79878c2d','wardrobe-v1@8490fd77'].includes(base);
export const templateSpec={
 'short-sleeve':{label:'短袖',slot:'top',category:'上装'},
 'long-sleeve':{label:'长袖',slot:'top',category:'上装'},
 cardigan:{label:'麻花开衫和花边内搭',slot:'top',category:'上装'},
 skirt:{label:'A 字裙',slot:'bottom',category:'下装'},
 'floral-skirt':{label:'碎花裙',slot:'bottom',category:'下装'},
 trousers:{label:'长裤',slot:'bottom',category:'下装'},
 shorts:{label:'短裤',slot:'bottom',category:'下装'},
 dress:{label:'短袖连衣裙',slot:'dress',category:'连体衣'},
 'long-dress':{label:'长袖连衣裙',slot:'dress',category:'连体衣'},
 'knee-socks':{label:'长筒袜',slot:'socks',category:'袜子'},
 'ankle-socks':{label:'短袜',slot:'socks',category:'袜子'},
 puffer:{label:'厚外套',slot:'outer',category:'外套'},
 'mary-jane':{label:'玛丽珍鞋',slot:'shoes',category:'鞋袜'},
 'canvas-sneaker':{label:'帆布鞋',slot:'shoes',category:'鞋袜'},
 'knit-beanie':{label:'针织帽',slot:'headwear',category:'帽子'},
 'daisy-hat':{label:'雏菊遮阳帽',slot:'headwear',category:'帽子'}
};
export const modelFiles=Object.freeze(['manifest.json','base.glb',
 ...Object.keys(templateSpec).map(id=>id+'.glb'),
 ...Object.keys(hairStyles).filter(id=>id!=='short').map(id=>'hair-'+id+'.glb')]);
export const isColor=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
export const getTemplate=id=>typeof id==='string'&&Object.hasOwn(templateSpec,id)?templateSpec[id]:null;
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
export function textureRoot(garment,version){
 if(!validId(garment)||!validId(version))throw Error('衣物或版本编号无效');
 return `/api/models/${garment}/texture/${version}/`;
}
export function garmentFit(fit){
 const ratio=x=>Number.isFinite(x)?Math.max(.9,Math.min(1.1,x)):1;
 return {width:ratio(fit?.width),length:ratio(fit?.length)};
}
export function resolveModel(g,explicit){
 const v=explicit||g?.modelVersion;
 if(v){
  const t=getTemplate(v.template);
  if(!t||!supportsGarmentBase(v.base)||t.category!==g.category||!isColor(v.color)||!v.available)return {issue:v.issue||'衣物版本与当前底模不兼容'};
  const model={version:v.id,template:v.template,base:baseRevision,color:v.color,garment:g.id};
  if(v.texture===true){
   if(!validId(g.id)||!validId(v.id))return {issue:'衣物或版本编号无效'};
   model.texture=true;model.fit=garmentFit(v.fit);
  }
  return {model};
 }
 const t=getTemplate(g?.model);
 if(t&&t.category===g.category)return {model:{template:g.model,base:baseRevision,garment:g.id}};
 return {issue:'尚未启用可用的 3D 模板'};
}
