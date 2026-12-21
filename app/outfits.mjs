import {canWear,wearReason,ownedSlots,seasons,fitSnapshot,outfitListOrigin,garmentDetailOriginReturn} from './wardrobe.mjs';

export const editorSlots=[['top','上装'],['bottom','下装'],['shoes','鞋袜'],['onepiece','连体衣'],['outer','外套'],['headwear','帽子'],['socks','袜子']];
const keyOf=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
export {outfitListOrigin} from './wardrobe.mjs';
// Directly opened from a wardrobe item, distinct from an explicit collection origin.
export const outfitCreateGarmentOrigin=u=>u?.pathname==='/outfits/new'&&!outfitListOrigin(u)&&!u.searchParams.has('ids')
 ?garmentDetailOriginReturn(u.searchParams):'';
export const outfitSource=u=>{const v=outfitListOrigin(u);return v?'?outfitList='+encodeURIComponent(v):'';};
export const outfitIds=row=>Array.isArray(row?.garmentIds)?row.garmentIds:[];
export const sameOutfitIds=(a,b)=>a.length===b.length&&a.every((id,i)=>id===b[i]);
export const outfitFields=row=>Object.fromEntries(['name','season','scene','notes'].map(k=>[k,typeof row?.[k]==='string'?row[k]:'']));
const snapshots=row=>Array.isArray(row?.items)?row.items:[];
const savedPiece=(row,id)=>snapshots(row).find(x=>x?.id===id);
export const garmentSlot=g=>Object.hasOwn(ownedSlots,g?.category)?ownedSlots[g.category]:'';
export function outfitPieces(ids,prior,get,shadow=()=>null){
 const retained=new Set(outfitIds(prior));
 return ids.map(id=>{
  const old=retained.has(id)?savedPiece(prior,id):null,g=get(id),archived=shadow(id);
  const category=old?.category||g?.category||archived?.category;
  const why=g?(wearReason(g)||(!garmentSlot(g)?'未归入可搭配类别':'')):archived?'已归档':'缺少衣物记录';
  return {id,slot:garmentSlot({category})||'other',name:g?.name||old?.name||archived?.name||'未命名历史单品',
   photo:g?.photo||old?.photo||archived?.photo||'',historical:retained.has(id),why,season:g?.season};
 });
}
const clothesConflict=(a,b)=>a==='onepiece'&&['top','bottom'].includes(b)||b==='onepiece'&&['top','bottom'].includes(a);
export function chooseOutfitPiece(rows,garment){
 const slot=garmentSlot(garment);
 if(!slot||!canWear(garment))return null;
 if(rows.some(x=>x.id===garment.id))return {ids:rows.map(x=>x.id),replaced:[],conflict:false};
 const replaced=rows.filter(r=>r.slot===slot||clothesConflict(r.slot,slot));
 let added=false;
 const ids=rows.flatMap(r=>{
  if(!replaced.includes(r))return [r.id];
  if(added)return [];added=true;return [garment.id];
 });
 if(!added)ids.push(garment.id);
 return {ids,replaced,conflict:replaced.some(r=>clothesConflict(r.slot,slot))||replaced.length>1};
}

export function composeOutfit(prior,request,get,weather){
 const values=outfitFields(request),ids=request.garmentIds,oldIds=outfitIds(prior);
 values.name=values.name.trim();values.scene=values.scene.trim();values.notes=values.notes.trim();
 if(!values.name||values.name.length>80||values.scene.length>60||values.notes.length>600)
  return {status:400,error:'请填写搭配名称（80 字以内），场景最多 60 字，备注最多 600 字'};
 if(values.season&&!seasons.includes(values.season)&&values.season!==prior?.season)
  return {status:400,error:'请选择有效季节'};
 const unchanged=Array.isArray(ids)&&sameOutfitIds(ids,oldIds)&&!!prior;
 if(!Array.isArray(ids)||!ids.length&&!unchanged||!unchanged&&(ids.length>24||new Set(ids).size!==ids.length||ids.some(id=>!keyOf(id))))
  return {status:400,error:'请至少选一件衣物，再保存搭配'};
 if(unchanged)return {row:{...prior,...values}};
 const retained=new Set(oldIds),slots=[];
 for(const id of ids){
  const old=retained.has(id),snap=old&&savedPiece(prior,id),live=get(id);
  if(!old&&(!garmentSlot(live)||!canWear(live)||live.deleted))return {status:422,error:'新选衣物的状态已变化，当前不可穿；请移除或更换'};
  const slot=garmentSlot(snap)||garmentSlot(live);
  if(!old&&slots.some(x=>x.slot===slot||clothesConflict(x.slot,slot))||
    old&&slot&&slots.some(x=>!x.old&&(x.slot===slot||clothesConflict(x.slot,slot))))
   return {status:422,error:'新增衣物与已选槽位冲突，请核对后重选'};
  slots.push({slot,old});
 }
 const items=ids.flatMap(id=>{
  const old=retained.has(id);
  if(old)return snapshots(prior).filter(x=>x?.id===id); // Do not resnapshot an unchanged historical piece.
  return fitSnapshot([id],get);
 });
 return {row:{...prior,...values,garmentIds:ids,items,...(!prior&&weather?{weather,source:'weather'}:{})}};
}

// Saved origin is independent of the actual pieces selected after a try-on swap.
export function tryOnOrigin(params,get){
 const keys=['outfitId','fromOutfit'].filter(k=>params.has(k));
 if(keys.length!==1||params.getAll(keys[0]).length!==1)return '';
 const key=keys[0],id=params.get(key);
 if(key==='fromOutfit'?params.getAll('ids').length!==1||params.has('garmentId'):params.has('ids')||params.has('garmentId'))return '';
 return keyOf(id)&&get(id)?id:'';
}
export function wearPath({ids,source,garment,garmentFrom,create=false,today=false,archiveScope,outfitList}={}){
 const q=new URLSearchParams();
 if(source){
  q.set('outfitId',source);
  const listPath=outfitListOrigin({searchParams:new URLSearchParams(outfitList?{outfitList}:{})});
  if(listPath)q.set('outfitList',listPath);
 }
 if(garment)q.set('garmentId',garment);
 if(garment&&archiveScope)q.set('archiveScope',archiveScope);
 if(garment&&!source&&!archiveScope&&garmentFrom){
  const back=garmentDetailOriginReturn(new URLSearchParams({garmentId:garment,garmentFrom}));
  if(back)q.set('garmentFrom',back);
 }
 if(ids?.length)q.set('ids',ids.join(','));
 if(today)q.set('today','1');
 return '/wear-logs'+(create?'/new':'')+(q.size?'?'+q:'');
}
