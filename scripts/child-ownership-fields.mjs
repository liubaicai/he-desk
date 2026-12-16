// Shared by offline rehearsals only. Garment intake persists assignedChildId;
// drafts and child history keep childId. Never infer from an unexpected marker.
const id=/^[A-Za-z0-9_-]{1,100}$/;
const valid=v=>typeof v==='string'&&id.test(v);
const field=kind=>kind==='garments'?'assignedChildId':'childId';
const sharedKinds=new Set(['books','editions','purchases','weather','wishlist']);
const ownedKinds=new Set(['garments','outfits','wear','reading','observations','reminders']);
export const isPotentialChildKind=kind=>kind==='drafts'||ownedKinds.has(kind);
export function rehearsalChildRecordScope(kind,row){
 if(kind==='drafts'){
  if(row?.kind==='books')return 'shared';
  if(row?.kind==='garments'||row?.kind==='garmentedit')return 'child';
 }
 return sharedKinds.has(kind)?'shared':ownedKinds.has(kind)?'child':'unsupported';
}
export function persistedChildOwner(kind,row){
 const owner=field(kind),other=owner==='childId'?'assignedChildId':'childId';
 if(!row||typeof row!=='object'||Array.isArray(row)||Object.hasOwn(row,other))return null;
 if(!Object.hasOwn(row,owner))return undefined;
 return valid(row[owner])?row[owner]:null;
}
// undefined means missing legacy ownership; null means invalid/ambiguous.
// Only audited claim (missing) or an exact existing source owner may write.
export function rewriteChildOwner(kind,row,expected,next){
 if(expected!==undefined&&!valid(expected)||!valid(next)||persistedChildOwner(kind,row)!==expected)return null;
 return {...row,[field(kind)]:next};
}
