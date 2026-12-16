import {persistedChildOwner} from './child-ownership-fields.mjs';
// Isolated rehearsal. Not installed on any route; edits only fixture rows when explicitly exercised.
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
 const update=db.prepare('UPDATE records SET data=? WHERE kind=? AND id=? AND data=?');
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
 // Prototype only: the approved primary preview and one-time grant are
 // committed together, or neither is changed. It does not touch media bytes.
 function attachPrimary(session,request,expected){
  if(!Number.isSafeInteger(expected)||expected<1||expected>=Number.MAX_SAFE_INTEGER)return false;
  db.exec('SAVEPOINT rehearsal_attach_primary');
  let success=false;
  try{
   const values=context(session,request);
   if(!values)return false;
   const [home,asset,,,,,kind,target]=values,key=home+':'+kind;
   const row=fetch.get(key,target),before=JSON.parse(row?.data||'null');
   const revision=before?._rev??1;
   if(!before||revision!==expected||spend.run(...values).changes!==1)return false;
   const next={...before,photo:'/api/media/'+asset+'/preview',_rev:expected+1};
   success=update.run(JSON.stringify(next),key,target,row.data).changes===1;
   return success;
  }catch{return false;}
  finally{
   if(!success)db.exec('ROLLBACK TO rehearsal_attach_primary');
   db.exec('RELEASE rehearsal_attach_primary');
  }
 }
 return {issue,consume,attachPrimary};
}
