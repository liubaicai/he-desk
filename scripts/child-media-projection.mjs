// Rehearsal only. Never route served, and never reads image bytes or changes records.
import {rehearsalChildProjection} from './child-record-projection.mjs';

const assetId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const allowedFields={
 garments:['photo','back','label'],books:['photo','boxPhoto','copyrightPhoto','tocPhoto'],
 outfits:['photo'],wear:['photo'],reading:['photo'],observations:['photo'],
 drafts:['photo','back','label','boxPhoto','copyrightPhoto','tocPhoto']
};
const viewerRecords=new Set(['garments','books','outfits','wear','reading']);
const holds=(row,fields,ref)=>fields.some(f=>row[f]===ref);

// The caller must supply an independently authenticated context; a client-supplied
// child/scope must never feed this rehearsal in a production route.
export function rehearsalChildMedia(db,context,{id,variant,actor}={}){
 if(!context||typeof context!=='object'||Array.isArray(context)||typeof id!=='string'||!assetId.test(id)||!['preview','source'].includes(variant)||
    typeof actor!=='string'||!actor||actor.length>100)return false;
 const result=rehearsalChildProjection(db,context);
 if(!result||context.role==='viewer'&&variant==='source')return false;
 const scope=context.scope?context.scope+':':'';
 const meta=db.prepare('SELECT creator FROM media WHERE scope=? AND id=?').get(scope,id);
 if(!meta||variant==='source'&&context.role!=='admin'&&meta.creator!==actor)return false;
 const ref='/api/media/'+id+'/preview';
 for(const [kind,rows] of Object.entries(result.records)){
  if(!Object.hasOwn(allowedFields,kind)||context.role==='viewer'&&!viewerRecords.has(kind))continue;
  for(const row of rows){
   if(row.deleted)continue;
   // Historical snapshots may retain a preview after a garment transfer; they
   // do not grant access to the original file on their own.
   if(holds(row,allowedFields[kind],ref)&&(variant!=='source'||!row.archived))return true;
   if(variant==='preview'&&['outfits','wear'].includes(kind)&&Array.isArray(row.items)&&
      row.items.some(item=>item&&typeof item==='object'&&holds(item,['photo','back'],ref)))return true;
  }
 }
 return false;
}

// Connect the two isolated exercises without accepting identity or scope from the
// asset request. This is not an HTTP handler or a replacement for authentication.
export function rehearsalSessionMedia(db,choice,session,request={}){
 const {child,revision,id,variant}=request||{};
 if(!choice.matches(session,child,revision))return false;
 const verifiedRoster=db.prepare('SELECT child FROM rehearsal_children WHERE home=?').all(session.home).map(row=>row.child);
 return rehearsalChildMedia(db,{scope:session.home,role:session.role,verifiedRoster,selectedChild:child},{id,variant,actor:session.id});
}
