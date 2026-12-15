import {wardrobeOriginURL,wardrobeDraftSource} from './wardrobe.mjs';

export const garmentSlots=[['photo','正面'],['back','背面'],['label','标签']];
export const bookSlots=[['photo','封面'],['copyrightPhoto','版权页'],['tocPhoto','目录'],['boxPhoto','套装外盒']];
export function bookExtrasStatus(source={},pending={}){
 const keys=bookSlots.slice(1).map(([key])=>key);
 const count=keys.filter(key=>source[key]||pending[key]).length;
 const unsaved=keys.filter(key=>pending[key]).length;
 if(!count)return '';
 return unsaved?'已附 '+count+' / '+keys.length+' · '+unsaved+' 张待保存':'已保存 '+count+' / '+keys.length+' 张';
}
export const captureSlots=kind=>kind==='books'?bookSlots:garmentSlots;
export function captureSlot(input,kind){
 const slot=input.get('slot');
 return captureSlots(kind).some(([key])=>key===slot)?slot:'photo';
}
export function captureURL(input,{draftId,update,slot,editor}={}){
 const url=new URL(wardrobeOriginURL('/wardrobe/items/new',input),'https://wardrobe.invalid');
 for(const [k,v] of Object.entries({draftId,update,slot,editor:editor?1:null}))if(v)url.searchParams.set(k,v);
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

export const garmentEditorURL=(inventory,id,input)=>wardrobeOriginURL((inventory?'/wardrobe/items/':'/wardrobe/drafts/')+encodeURIComponent(id)+(inventory?'/edit':'/review'),input);
export const garmentEditDraftId=id=>id.length<=90?'m11-edit-'+id:null;
export function garmentEditDraftSource(input,garmentId){
 const candidate=input.getAll('draftEdit'),id=typeof garmentId==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(garmentId)?garmentEditDraftId(garmentId):null;
 return id&&wardrobeDraftSource(input)&&candidate.length===1&&candidate[0]===id?id:null;
}
export const isGarmentEditDraft=(draft,id)=>!!draft&&!draft.archived&&!draft.deleted&&draft.kind==='garmentedit'&&
 typeof id==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(id)&&draft.garmentId===id&&draft.id===garmentEditDraftId(id);

export const garmentEditorFields=['name','category','color','size','season','material','weight','fit','care','lengthCm','chestCm','sleeveCm','pattern','notes','cost'];
export function garmentEditorInput(input){
 const x=Object.fromEntries(garmentEditorFields.filter(k=>Object.hasOwn(input,k)).map(k=>[k,String(input[k]).trim()]));
 if(Object.hasOwn(x,'cost')){x.price=x.cost===''?null:Math.round(Number(x.cost)*100);delete x.cost;}
 for(const k of ['lengthCm','chestCm','sleeveCm'])if(Object.hasOwn(x,k))x[k]=x[k]===''?null:Number(x[k]);
 return x;
}
export function garmentEditorPatch(input,base){
 return Object.fromEntries(Object.entries(input).filter(([k,v])=>(v??'')!==(base?.[k]??'')));
}
