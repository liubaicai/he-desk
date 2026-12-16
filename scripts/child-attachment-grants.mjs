import {persistedChildOwner} from './child-ownership-fields.mjs';
// Isolated rehearsal. This never uploads bytes, edits app records or gets installed on a route.
const entity=/^[A-Za-z0-9_-]{1,100}$/;
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const targets=new Map([['garments','child'],['observations','child'],['reading','child'],['books','family']]);

export function rehearsalChildAttachmentGrants(db,choice){
 db.exec(`CREATE TABLE IF NOT EXISTS rehearsal_upload_origin(
  home TEXT NOT NULL, asset TEXT NOT NULL, session TEXT NOT NULL, actor TEXT NOT NULL,
  child TEXT NOT NULL, revision INTEGER NOT NULL, audience TEXT NOT NULL, PRIMARY KEY(home,asset));
 CREATE TABLE IF NOT EXISTS rehearsal_upload_grants(
  home TEXT NOT NULL, asset TEXT NOT NULL, session TEXT NOT NULL, actor TEXT NOT NULL,
  child TEXT NOT NULL, revision INTEGER NOT NULL, kind TEXT NOT NULL,
  target TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(home,asset))`);
 const fetch=db.prepare('SELECT data FROM records WHERE kind=? AND id=?');
 const media=db.prepare('SELECT creator FROM media WHERE scope=? AND id=?');
 // The authenticated uploader writes this immutable origin at capture time, before any attachment.
 const origin=db.prepare('SELECT session,actor,child,revision,audience FROM rehearsal_upload_origin WHERE home=? AND asset=?');
 const issueRow=db.prepare('INSERT INTO rehearsal_upload_grants(home,asset,session,actor,child,revision,kind,target) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(home,asset) DO NOTHING');
 const spend=db.prepare('UPDATE rehearsal_upload_grants SET used=1 WHERE home=? AND asset=? AND session=? AND actor=? AND child=? AND revision=? AND kind=? AND target=? AND used=0');
 function context(session,request){
  if(!['admin','editor'].includes(session?.role)||!request||typeof request.asset!=='string'||!uuid.test(request.asset)||
     typeof request.target!=='string'||!entity.test(request.target)||!targets.has(request.kind)||
     !choice.matches(session,request.child,request.revision))return null;
  const {home,id,session:device}=session,{asset,child,revision,kind,target}=request;
  const captured=origin.get(home,asset);
  if(!captured||captured.session!==device||captured.actor!==id||captured.child!==child||
     captured.revision!==revision||captured.audience!==targets.get(kind))return null;
  let destination;
  try{destination=JSON.parse(fetch.get(home+':'+kind,target)?.data||'null');}catch{return null;}
  if(!destination||destination.id!==target||destination.archived||destination.deleted||
     targets.get(kind)==='child'&&persistedChildOwner(kind,destination)!==child||
     media.get(home+':',asset)?.creator!==id)return null;
  return [home,asset,device,id,child,revision,kind,target];
 }
 function issue(session,request){
  const values=context(session,request);
  return !!values&&issueRow.run(...values).changes===1;
 }
 function consume(session,request){
  const values=context(session,request);
  return !!values&&spend.run(...values).changes===1;
 }
 return {issue,consume};
}
