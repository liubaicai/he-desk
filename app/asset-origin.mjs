const path='/settings/assets';
const types=['photo','avatar','garment3d'];
const owners=['garments','books','drafts','outfits','wear','reading','observations'];
function one(params,key){const values=params.getAll(key);return values.length===1?values[0]:'';}

export function assetOrigin(url){
 if(url?.pathname!==path)return '';
 const q=new URLSearchParams(),type=one(url.searchParams,'type'),owner=one(url.searchParams,'ownerId'),kind=one(url.searchParams,'ownerKind');
 if(types.includes(type))q.set('type',type);
 if(/^[-A-Za-z0-9_]{1,100}$/.test(owner)){
  q.set('ownerId',owner);
  if(owners.includes(kind))q.set('ownerKind',kind);
 }
 return path+(q.size?'?'+q:'');
}
export function assetBack(params){
 const from=one(params,'assetFrom');
 if(!/^\/settings\/assets(?:\?[^#]*)?$/.test(from))return '';
 return assetOrigin(new URL(from,'http://localhost'));
}
export function assetRecordSource(recordPath,url){
 const from=assetOrigin(url);
 if(!from)return recordPath;
 const record=new URL(recordPath,'http://localhost');
 if(!/^\/(?:books|book-sets|wardrobe\/items)\/[^/]+$/.test(record.pathname))return recordPath;
 record.searchParams.set('assetFrom',from);
 return record.pathname+record.search;
}
