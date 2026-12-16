import {persistedChildOwner,rewriteChildOwner} from './child-ownership-fields.mjs';
// In-memory rehearsal only; not a migration or live route, and must not take client identity at face value.
import {createHash} from 'node:crypto';

const id=/^[a-zA-Z0-9_-]{1,100}$/;
const childKinds=new Set(['garments','outfits','wear','reading','observations','reminders','drafts']);
const legacyEligible=(kind,row)=>kind!=='drafts'||row.kind==='garments'||row.kind==='garmentedit';
const hash=value=>createHash('sha256').update(value).digest('hex');

export function rehearsalLegacyChildClaim(db,choice){
 const get=db.prepare('SELECT data FROM records WHERE kind=? AND id=?');
 const replace=db.prepare('UPDATE records SET data=? WHERE kind=? AND id=? AND data=?');
 const profile=db.prepare('SELECT data FROM records WHERE kind=? AND id=?');
 function checked(session,request){
  if(session?.role!=='admin'||!request||!childKinds.has(request.kind)||typeof request.id!=='string'||!id.test(request.id)||
     typeof request.confirmedInitial!=='string'||!id.test(request.confirmedInitial)||request.reviewed!==true||
     !choice.matches(session,request.confirmedInitial,request.selectionRevision))return null;
  const setting=profile.get(session.home+':settings','home'),kind=session.home+':'+request.kind,row=get.get(kind,request.id);
  let source,home;
  try{home=JSON.parse(setting?.data||'null');source=JSON.parse(row?.data||'null');}catch{return null;}
  if(home?.childId!==request.confirmedInitial||!source||source.id!==request.id||
     source.deleted||source.archived||persistedChildOwner(request.kind,source)!==undefined||!legacyEligible(request.kind,source))return null;
  const revision=source._rev??1;
  if(!Number.isSafeInteger(revision)||revision<1||revision>=Number.MAX_SAFE_INTEGER)return null;
  const digest=hash(JSON.stringify([session.home,session.session,session.id,kind,source.id,request.confirmedInitial,request.selectionRevision,row.data]));
  return {kind,row,source,digest,revision};
 }
 function preview(session,request){
  const x=checked(session,request);
  return x?{id:x.source.id,kind:request.kind,revision:x.revision,digest:x.digest}:null;
 }
 function claim(session,request,expected){
  if(!expected||typeof expected.digest!=='string')return null;
  db.exec('BEGIN IMMEDIATE');
  try{
   const x=checked(session,request);
   const agrees=x&&expected.digest===x.digest&&expected.revision===x.revision&&expected.id===x.source.id&&expected.kind===request.kind;
   if(!agrees){db.exec('ROLLBACK');return null;}
   const result={...rewriteChildOwner(request.kind,x.source,undefined,request.confirmedInitial),_rev:x.revision+1};
   if(replace.run(JSON.stringify(result),x.kind,result.id,x.row.data).changes!==1)throw Error('stale fixture row');
   db.exec('COMMIT');return {id:result.id,revision:result._rev};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {preview,claim};
}
