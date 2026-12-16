import {persistedChildOwner,rewriteChildOwner} from './child-ownership-fields.mjs';
// Isolated transfer rehearsal only. Never connected to the app, routes or a family database.
const key=/^[A-Za-z0-9_-]{1,100}$/;

export function rehearsalChildTransfer(db,choice){
 db.exec(`CREATE TABLE IF NOT EXISTS rehearsal_child_transfer (
  home TEXT NOT NULL,intent TEXT NOT NULL,body TEXT NOT NULL,record TEXT NOT NULL,
  successor INTEGER NOT NULL,PRIMARY KEY(home,intent))`);
 const roster=db.prepare('SELECT child FROM rehearsal_children WHERE home=? AND child=?');
 const get=db.prepare('SELECT data FROM records WHERE kind=? AND id=?');
 const replace=db.prepare('UPDATE records SET data=? WHERE kind=? AND id=? AND data=?');
 const find=db.prepare('SELECT body,record,successor FROM rehearsal_child_transfer WHERE home=? AND intent=?');
 const receipt=db.prepare('INSERT INTO rehearsal_child_transfer VALUES (?,?,?,?,?)');
 const normalize=v=>typeof v==='string'&&key.test(v);
 return function transfer(session,request){
  if(!['admin','editor'].includes(session?.role)||!request||
     ![request.id,request.child,request.destination,request.intent].every(normalize)||
     !Number.isSafeInteger(request.expected)||request.expected<1||request.expected>=Number.MAX_SAFE_INTEGER||
     request.child===request.destination||!choice.matches(session,request.child,request.selectionRevision)||
     !roster.get(session.home,request.destination))return null;
  const {home,id:actor,session:device}=session,{id,child,destination,intent,expected,selectionRevision}=request;
  const body=JSON.stringify([actor,device,id,child,destination,expected,selectionRevision]);
  const kind=home+':garments';
  db.exec('BEGIN IMMEDIATE');
  try {
   if(!choice.matches(session,child,selectionRevision)||!roster.get(home,destination)){
    db.exec('ROLLBACK');return null;
   }
   const old=get.get(kind,id);
   const row=JSON.parse(old?.data||'null');
   let result=null;
   const previous=find.get(home,intent);
   if(previous){
    if(previous.body===body&&previous.record===id&&row&&!row.archived&&!row.deleted&&row.id===id&&
       persistedChildOwner('garments',row)===destination&&row._rev===previous.successor)
     result={id,childId:destination,revision:previous.successor,replayed:true};
   }else if(row?.id===id&&!row.archived&&!row.deleted&&persistedChildOwner('garments',row)===child&&row._rev===expected){
    const next={...rewriteChildOwner('garments',row,child,destination),_rev:expected+1};
    if(replace.run(JSON.stringify(next),kind,id,old.data).changes!==1)throw Error('stale fixture row');
    receipt.run(home,intent,body,id,next._rev);
    result={id,childId:persistedChildOwner('garments',next),revision:next._rev,replayed:false};
   }
   db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');throw e;}
 };
}
