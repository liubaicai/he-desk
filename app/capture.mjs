import {wardrobeOriginURL} from './wardrobe.mjs';

export const garmentSlots=[['photo','正面'],['back','背面'],['label','标签']];
export function captureSlot(input,kind){
 const slot=input.get('slot');
 return kind==='garments'&&garmentSlots.some(([key])=>key===slot)?slot:'photo';
}
export function captureURL(input,{draftId,update,slot}={}){
 const url=new URL(wardrobeOriginURL('/wardrobe/items/new',input),'https://wardrobe.invalid');
 for(const [k,v] of Object.entries({draftId,update,slot}))if(v)url.searchParams.set(k,v);
 return url.pathname+url.search;
}
export function captureTarget(input,kind,lookup){
 const draft=input.getAll('draftId'),edit=input.getAll('update');
 if(draft.length+edit.length===0)return {mode:'new'};
 if(draft.length+edit.length!==1||!String(draft[0]??edit[0]).trim()||edit.length&&kind!=='garments')return {mode:'missing'};
 if(draft.length){
  const row=lookup('drafts',draft[0]);
  return row?.kind===kind?{mode:'draft',row}:{mode:'missing',existing:kind==='garments'&&lookup('garments',draft[0])};
 }
 const row=lookup('garments',edit[0]);
 return row?{mode:'edit',row}:{mode:'missing'};
}
