import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=path=>import(process.argv[2]?pathToFileURL(resolve(process.argv[2],path)).href:new URL('../'+path,import.meta.url));
const {createApp}=await load('app/server.mjs');
const server=await createApp({file:':memory:',mode:'local'});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let coat;
try{
 const res=await fetch(origin+'/api/records/garments/api-coat',{method:'PUT',headers:{
  'content-type':'application/json','if-match':'"0"','x-he-capture-scope':'["local","local-device",null]',
  'x-he-garment-intent':randomUUID()
 },body:JSON.stringify({id:'api-coat',_rev:0,name:'合成入库外套',category:'上装',care:'可穿',assignedChildId:'home'})});
 assert.equal(res.status,200,await res.clone().text());
 const records=await fetch(origin+'/api/records').then(res=>res.json());
 coat=records.garments.find(row=>row.id==='api-coat');
 assert.equal(coat.assignedChildId,'home');
 assert.equal(Object.hasOwn(coat,'childId'),false);
}finally{await new Promise(resolve=>server.close(resolve));}
const {auditLegacyChildOwnership}=await load('scripts/child-partition-audit.mjs');
const {rehearsalChildProjection}=await load('scripts/child-record-projection.mjs');
const {rehearsalChildSessionChoice}=await load('scripts/child-session-choice.mjs');
const {rehearsalLegacyChildClaim}=await load('scripts/child-legacy-claim-rehearsal.mjs');
const {rehearsalChildTransfer}=await load('scripts/child-transfer-rehearsal.mjs');
const db=new DatabaseSync(':memory:');
try{
 db.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT,updated TEXT,PRIMARY KEY(kind,id))');
 const put=(kind,row)=>db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?,?)').run(kind,row.id,JSON.stringify(row),'2026-12-16');
 const rows=()=>db.prepare('SELECT * FROM records ORDER BY kind,id').all().map(row=>({...row}));
 put('house:settings',{id:'home',childId:'home'});
 put('house:garments',coat);
 put('house:garments',{id:'legacy',name:'合成未分配外套',_rev:1});
 put('house:books',{id:'shared-book',name:'合成书本'});
 put('house:purchases',{id:'shared-order',garmentId:coat.id,amount:8340});
 put('house:wear',{id:'past-wear',childId:'home',items:[{id:coat.id,name:coat.name}]});
 put('house:drafts',{id:'garment-draft',kind:'garments',childId:'home'});
 assert.equal(auditLegacyChildOwnership(db).counts.explicitCurrentChild,3,'real intake owner must count as explicitly known');
 assert.equal(auditLegacyChildOwnership(db).counts.legacySingleChildCandidates,1);
 put('house:garments',{id:'null',assignedChildId:null,_rev:1});
 put('house:garments',{id:'wrong-field',childId:'home',_rev:1});
 put('house:garments',{id:'conflict',assignedChildId:'home',childId:'new',_rev:1});
 assert.equal(auditLegacyChildOwnership(db).counts.recordOwnershipNeedsReview,4,'three ambiguities plus unreviewed legacy');
 const choice=rehearsalChildSessionChoice(db),claim=rehearsalLegacyChildClaim(db,choice),transfer=rehearsalChildTransfer(db,choice);
 for(const kid of ['home','new'])db.prepare('INSERT INTO rehearsal_children VALUES(?,?)').run('house',kid);
 const session={id:'parent',session:'device',role:'admin',home:'house'};
 choice.choose(session,'home',0);
 const preview=id=>({id,kind:'garments',confirmedInitial:'home',selectionRevision:1,reviewed:true});
 for(const id of [coat.id,'null','wrong-field','conflict'])assert.equal(claim.preview(session,preview(id)),null);
 const initial=rows();
 const context={scope:'house',role:'admin',verifiedRoster:['home','new'],selectedChild:'home',legacyOwnershipAudited:true,legacyInitialChild:'home'};
 assert.deepEqual(new Set(rehearsalChildProjection(db,context).records.garments.map(row=>row.id)),new Set([coat.id,'legacy']));
 const originalReq={id:coat.id,child:'home',destination:'new',intent:'one',expected:coat._rev,selectionRevision:1};
 for(const id of ['legacy','null','wrong-field','conflict'])assert.equal(transfer(session,{...originalReq,id,expected:1}),null);
 assert.deepEqual(rows(),initial);
 const legacy=claim.preview(session,preview('legacy'));
 assert.deepEqual(claim.claim(session,preview('legacy'),legacy),{id:'legacy',revision:2});
 assert.deepEqual(transfer(session,originalReq),{id:coat.id,childId:'new',revision:coat._rev+1,replayed:false});
 assert.deepEqual(transfer(session,originalReq),{id:coat.id,childId:'new',revision:coat._rev+1,replayed:true});
 const expected=initial.map(row=>row.kind!=='house:garments'?row:
  row.id===coat.id?{...row,data:JSON.stringify({...coat,assignedChildId:'new',_rev:coat._rev+1})}:
  row.id==='legacy'?{...row,data:JSON.stringify({...JSON.parse(row.data),assignedChildId:'home',_rev:2})}:row);
 assert.deepEqual(rows(),expected);
 assert.deepEqual(rehearsalChildProjection(db,{...context,selectedChild:'new'}).records.garments.map(row=>row.id),[coat.id]);
}finally{db.close();}
console.log('PASS actual local in-memory intake shape round-trips through offline audit, projection, claim and transfer; no live data');
