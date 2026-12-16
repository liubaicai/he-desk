import {persistedChildOwner} from './child-ownership-fields.mjs';
import { DatabaseSync } from 'node:sqlite';
import { existsSync,realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const keyPattern=/^[-a-zA-Z0-9_]{1,100}$/;
const shared=new Set(['books','editions','purchases','weather','wishlist']);
const childOwned=new Set(['garments','outfits','wear','reading','observations','reminders']);

function classify(row){
 const cut=row.kind.lastIndexOf(':');
 const family=cut<0?'':row.kind.slice(0,cut);
 if(cut>=0&&!keyPattern.test(family))return {mode:'unclassified'};
 const kind=row.kind.slice(cut+1);
 let data;
 try{data=JSON.parse(row.data);}catch{return {mode:'invalidRecord',family};}
 if(!data||typeof data!=='object'||Array.isArray(data))return {mode:'invalidRecord',family};
 if(kind==='settings'&&row.id==='home')return {
  mode:'profile',family,child:Object.hasOwn(data,'childId')?data.childId:'home'
 };
 if(shared.has(kind)||kind==='drafts'&&data.kind==='books')return {mode:'shared',family};
 if(childOwned.has(kind)||kind==='drafts'&&['garments','garmentedit'].includes(data.kind))return {
  mode:'child',family,child:persistedChildOwner(kind,data)
 };
 return {mode:'unclassified',family};
}

// Observes only the actual legacy records table. The output never contains scope keys,
// child identifiers, record IDs, measurements, raw data or paths.
export function auditLegacyChildOwnership(db){
 const rows=db.prepare('SELECT kind,id,data FROM records ORDER BY kind,id');
 const families=new Map();
 const counts={families:0,validatedProfiles:0,sharedRecords:0,explicitCurrentChild:0,
  legacySingleChildCandidates:0,recordOwnershipNeedsReview:0,invalidRecords:0,unclassifiedRecords:0};
 for(const row of rows.iterate()){
  const x=classify(row);
  let family;
  if(x.family!==undefined){
   family=families.get(x.family);
   if(!family){family={profile:null,implicit:0,explicit:new Map(),unsafe:false};families.set(x.family,family);}
  }
  switch(x.mode){
   case 'profile':
    if(typeof x.child==='string'&&keyPattern.test(x.child)){family.profile=x.child;counts.validatedProfiles++;}
    else{family.unsafe=true;counts.invalidRecords++;}
    break;
   case 'shared':counts.sharedRecords++;break;
   case 'unclassified':counts.unclassifiedRecords++;if(family)family.unsafe=true;break;
   case 'invalidRecord':counts.invalidRecords++;family.unsafe=true;break;
   case 'child':
    if(x.child===undefined)family.implicit++;
    else{
     const id=typeof x.child==='string'&&keyPattern.test(x.child)?x.child:null;
     family.explicit.set(id,(family.explicit.get(id)||0)+1);
    }
    break;
  }
 }
 counts.families=families.size;
 for(const family of families.values()){
  for(const [id,amount] of family.explicit){
   if(id&&id===family.profile)counts.explicitCurrentChild+=amount;
   else{family.unsafe=true;counts.recordOwnershipNeedsReview+=amount;}
  }
  if(family.profile&&!family.unsafe)counts.legacySingleChildCandidates+=family.implicit;
  else counts.recordOwnershipNeedsReview+=family.implicit;
 }
 return {scope:'legacy-record-ownership-only',writesPerformed:false,counts};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const file=process.argv[2];
 if(!file||process.argv.length!==3||file===':memory:'){
  console.error('用法：node scripts/child-partition-audit.mjs <受保护的离线 SQLite 副本>');
  process.exitCode=2;
 }else{
  let db;
  try{
   const snapshot=realpathSync(resolve(file));
   if(['-wal','-shm','-journal'].some(suffix=>existsSync(snapshot+suffix))){
    console.error('这个文件仍有 SQLite 日志旁文件，请使用已封存的离线快照，不要直接核对运行中的数据库。');
    process.exitCode=2;
   }else{
    db=new DatabaseSync(snapshot,{readOnly:true});
    db.exec('PRAGMA query_only=ON; BEGIN');
    console.log(JSON.stringify(auditLegacyChildOwnership(db),null,2));
    db.exec('ROLLBACK');
   }
  }catch{console.error('不能读取指定副本的旧版记录表。没有更改资料。');process.exitCode=1;}
  finally{db?.close();}
 }
}
