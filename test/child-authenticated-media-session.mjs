import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {rehearsalSessionRecords} from '../scripts/child-record-projection.mjs';
import {familyAPI} from '../app/family-server.mjs';
import {rehearsalChildSessionChoice} from '../scripts/child-session-choice.mjs';
import {rehearsalSessionMedia} from '../scripts/child-media-projection.mjs';

// Test-only bridge across the actual authenticated session and the isolated
// child-scope rehearsal. No routes, photo bytes, network or persistent data.
const db=new DatabaseSync(':memory:');
try{
 db.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT,updated TEXT,PRIMARY KEY(kind,id)); CREATE TABLE media(scope TEXT,id TEXT,creator TEXT,PRIMARY KEY(scope,id));');
 const codes=new Map();
 let now=Date.UTC(2026,11,16,7);
 const family=familyAPI(db,{mode:'mail',now:()=>now,deliver:(email,code)=>codes.set(email,code),setHome:()=>{}});
 const choices=rehearsalChildSessionChoice(db);
 const request=(cookie,method='GET',extra={})=>({method,headers:{cookie,'content-type':'application/json',...extra}});
 async function api(path,payload,cookie='',extra={}){
  const headers=new Map();let code,result;
  try{
   await family.handle('/api/family/'+path,request(cookie,payload?'POST':'GET',extra),{setHeader:(k,v)=>headers.set(k.toLowerCase(),v)},
    async()=>payload,(_res,status,data)=>{code=status;result=data;});
  }catch(e){code=e.status??500;result=null;}
  return {code,result,cookie:headers.get('set-cookie')?.split(';')[0]};
 }
 async function login(email){
  now+=61000;
  assert.equal((await api('code',{email})).code,200);
  const out=await api('verify',{email,code:codes.get(email)});
  assert.equal(out.code,200);assert(out.cookie?.startsWith('he_session='));return out.cookie;
 }
 async function setUp(cookie,name){
  assert.equal((await api('setup',{name,nickname:'合成宝宝',birth:'2024-06',finish:true},cookie)).code,200);
 }
 const parent='session-fixture-parent@example.test',one=await login(parent);
 await setUp(one,'合成一号小屋');
 const two=await login(parent),outside=await login('session-fixture-separate@example.test');
 await setUp(outside,'合成二号小屋');
 const a=family.session(request(one)),b=family.session(request(two)),c=family.session(request(outside));
 assert.equal(a.home,b.home);assert.notEqual(a.session,b.session);assert.notEqual(a.home,c.home);
 const kid=db.prepare('INSERT INTO rehearsal_children VALUES (?,?)');
 kid.run(a.home,'first');kid.run(a.home,'second');kid.run(c.home,'first');
 assert.deepEqual(choices.choose(a,'first',0),{child:'first',revision:1});
 assert.deepEqual(choices.choose(b,'second',0),{child:'second',revision:1});
 assert.deepEqual(choices.choose(c,'first',0),{child:'first',revision:1});
 const asset='20000000-0000-4000-8000-000000000037';
 const assetB='20000000-0000-4000-8000-000000000038';
 const media=db.prepare('INSERT INTO media VALUES (?,?,?)'),row=db.prepare('INSERT INTO records VALUES (?,?,?,?)');
 for(const [who,child,id,tag] of [[a,'first',asset,'first private clothing'],[b,'second',assetB,'second private clothing'],[c,'first',asset,'other private clothing']]){
  media.run(who.home+':',id,who.id);
  row.run(who.home+':garments','coat-'+child,JSON.stringify({id:'coat-'+child,name:tag,assignedChildId:child,photo:'/api/media/'+id+'/preview'}),'fixed');
 }
 function preview(cookie,child,id,extra={},revision=1){
  const req=request(cookie,'GET',extra);
  const freshSession=family.session(req);
  return rehearsalSessionMedia(db,choices,freshSession,{child,revision,id,variant:'preview'});
 }
 for(const [home,suffix] of [[a.home,'ha'],[c.home,'hc']]){
  row.run(home+':books','shared-book',JSON.stringify({id:'shared-book',name:'shared-'+suffix}),'fixed');
  row.run(home+':purchases','shared-receipt',JSON.stringify({id:'shared-receipt',amount:1450}),'fixed');
 }
 function recordView(cookie,child,revision=1,extra={}){
  const req=request(cookie,'GET',extra),freshSession=family.session(req);
  return rehearsalSessionRecords(db,choices,freshSession,{child,revision});
 }
 const view1=recordView(one,'first'),view2=recordView(two,'second'),viewOther=recordView(outside,'first');
 assert.deepEqual(view1.records.garments.map(x=>x.name),['first private clothing']);
 assert.deepEqual(view2.records.garments.map(x=>x.name),['second private clothing']);
 assert.deepEqual(viewOther.records.garments.map(x=>x.name),['other private clothing']);
 assert.deepEqual(view1.records.books,view2.records.books);
 assert.deepEqual(view1.records.purchases,view2.records.purchases);
 assert.notDeepEqual(view1.records.books,viewOther.records.books);
 assert.equal(recordView(one,'second'),null);
 assert.equal(recordView(two,'first'),null);
 assert.equal(recordView(outside,'second'),null);
 assert.equal(recordView(one,'first',0),null);
 const stableRecords=db.prepare('SELECT * FROM records ORDER BY kind,id').all();
 assert(preview(one,'first',asset));
 assert(!preview(one,'second',assetB));
 assert(preview(two,'second',assetB));
 assert(!preview(two,'first',asset));
 assert(preview(outside,'first',asset));
 assert(!preview(outside,'second',assetB));
 const revoked=await api('revoke-devices',{currentId:a.session,deviceIds:[b.session]},one);
 assert.equal(revoked.code,200);
 assert(!family.session(request(two)));
 assert.equal(recordView(two,'second',1,{'x-he-actor':a.id,'x-he-home':a.home,'x-he-role':'admin'}),null);
 assert.deepEqual(recordView(one,'first'),view1);
 assert.deepEqual(recordView(outside,'first'),viewOther);
 assert(preview(one,'first',asset));
 assert(preview(outside,'first',asset));
 assert.deepEqual(choices.choose(a,'second',1),{child:'second',revision:2});
 assert.equal(recordView(one,'first',1),null);
 assert.equal(recordView(one,'second',1),null);
 assert.deepEqual(recordView(one,'second',2),view2);
 assert.deepEqual(recordView(outside,'first'),viewOther);


 assert(!preview(two,'second',assetB,{'x-he-actor':a.id,'x-he-home':a.home,'x-he-role':'admin'}));
 assert(!preview(one,'first',asset));
 assert(!preview(one,'second',assetB));
 assert(preview(one,'second',assetB,{},2));
 assert(!preview(one,'first',asset,{},2));
 assert.deepEqual(db.prepare('SELECT * FROM records ORDER BY kind,id').all(),stableRecords);
 // Same cookie is resolved again after membership changes; the selected child
 // cannot be used to keep the permissions that an earlier view had.
 const guestEmail='session-fixture-viewer@example.test';
 const invite=await api('new-invite',{role:'viewer',email:guestEmail},one);
 assert.equal(invite.code,200);
 const guest=await login(guestEmail);
 const key=invite.result.path.split('/').pop();
 assert.equal((await api('accept',{token:key},guest)).code,200);
 const guestSession=()=>family.session(request(guest));
 const guestId=guestSession().id;
 assert.equal(guestSession().role,'viewer');
 assert.deepEqual(choices.choose(guestSession(),'first',0),{child:'first',revision:1});
 row.run(a.home+':observations','p-notes',JSON.stringify({id:'p-notes',childId:'first',name:'first parent private observation'}),'fixed');
 row.run(a.home+':observations','p-sibling',JSON.stringify({id:'p-sibling',childId:'second',name:'second parent private observation'}),'fixed');
 row.run(a.home+':drafts','p-draft',JSON.stringify({id:'p-draft',childId:'first',kind:'garments'}),'fixed');
 function checkViewer(){
  const v=recordView(guest,'first');
  assert.deepEqual(v.records.garments.map(x=>x.name),['first private clothing']);
  for(const kind of ['purchases','observations','drafts'])assert.equal(v.records[kind],undefined);
  assert(preview(guest,'first',asset));
  assert(!rehearsalSessionMedia(db,choices,guestSession(),{child:'first',revision:1,id:asset,variant:'source'}));
  assert.equal(recordView(guest,'second',1,{'x-he-role':'admin'}),null);
 }
 checkViewer();
 assert.equal((await api('member',{id:guestId,role:'editor'},one)).code,200);
 assert.equal(guestSession().role,'editor');
 const edited=recordView(guest,'first');
 assert.deepEqual(edited.records.observations.map(x=>x.id),['p-notes']);
 assert.deepEqual(edited.records.drafts.map(x=>x.id),['p-draft']);
 assert.equal(edited.records.purchases.length,1);
 assert.equal((await api('member',{id:guestId,role:'viewer'},one)).code,200);
 assert.equal(guestSession().role,'viewer');
 checkViewer();
 console.log('PASS real session-cookie lookup, role changes, and device revocation before isolated child-record and media selection; no routes, bytes or app data touched');
}finally{db.close();}
