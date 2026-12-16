import {privacyOriginPath} from './settings-origin.mjs';

const path='/settings/assets';
const types=['photo','avatar','garment3d'];
const owners=['garments','books','drafts','outfits','wear','reading','observations'];
const photoId=/^[-A-Za-z0-9_]{1,100}$/;
export const assetPhotoAnchor=id=>photoId.test(typeof id==='string'?id:'')?'asset-photo-'+id:'';
function one(params,key){const values=params.getAll(key);return values.length===1?values[0]:'';}

export function assetOrigin(url){
 if(url?.pathname!==path)return '';
 const q=new URLSearchParams(),type=one(url.searchParams,'type'),owner=one(url.searchParams,'ownerId'),kind=one(url.searchParams,'ownerKind');
 if(types.includes(type))q.set('type',type);
 if(/^[-A-Za-z0-9_]{1,100}$/.test(owner)){
  q.set('ownerId',owner);
  if(owners.includes(kind))q.set('ownerKind',kind);
 }
 if(privacyOriginPath(url.searchParams))q.set('fromPrivacy','1');
 const hash=/^#asset-photo-[-A-Za-z0-9_]{1,100}$/.test(url.hash)?url.hash:'';
 return path+(q.size?'?'+q:'')+hash;
}
export function assetBack(params){
 const from=one(params,'assetFrom');
 if(!/^\/settings\/assets(?:\?[^#]*)?(?:#asset-photo-[-A-Za-z0-9_]{1,100})?$/.test(from))return '';
 return assetOrigin(new URL(from,'http://localhost'));
}
export function avatarAssetOrigin(url){
 const source=assetOrigin(url);
 if(!source)return '';
 const canonical=new URL(source,'http://localhost'),type=canonical.searchParams.get('type');
 if(canonical.searchParams.has('ownerId')||(type&&type!=='avatar'))return '';
 canonical.hash='';
 return canonical.pathname+canonical.search;
}
export function avatarAssetBack(params){
 const source=assetBack(params);
 return source?avatarAssetOrigin(new URL(source,'http://localhost')):'';
}
export function photoAssetBack(params,previews){
 const from=assetBack(params),id=/#asset-photo-([-A-Za-z0-9_]{1,100})$/.exec(from)?.[1];
 if(!id||!previews.includes('/api/media/'+id+'/preview'))return '';
 const type=new URL(from,'http://localhost').searchParams.get('type');
 return !type||type==='photo'?from:'';
}
export const recordPhotoAssetBack=(params,record)=>photoAssetBack(params,[record?.photo]);
export function assetRecordSource(recordPath,url,assetId){
 const anchor=assetPhotoAnchor(assetId),source=anchor&&url?new URL(url):url;
 if(anchor&&source)source.hash=anchor;
 const from=assetOrigin(source);
 if(!from)return recordPath;
 const record=new URL(recordPath,'http://localhost');
 if(!/^\/(?:books|book-sets|wardrobe\/items|reading-logs|growth\/observations|wear-logs)\/[^/]+$/.test(record.pathname))return recordPath;
 record.searchParams.set('assetFrom',from);
 return record.pathname+record.search;
}

export function garmentAssetOrigin(url,id){
 const source=assetOrigin(url);
 if(!source||!photoId.test(typeof id==='string'?id:''))return '';
 const target=new URL(source,'http://localhost'),params=target.searchParams;
 const type=params.get('type'),owner=params.get('ownerId'),ownerKind=params.get('ownerKind');
 if(type&&type!=='garment3d'||owner&&(owner!==id||ownerKind&&ownerKind!=='garments'))return '';
 return target.pathname+target.search;
}
export function garmentAssetBack(params,id){
 const source=assetBack(params);
 return source&&source===one(params,'assetFrom')?garmentAssetOrigin(new URL(source,'http://localhost'),id):'';
}
