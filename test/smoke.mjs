import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../app/server.mjs';
import {spend} from '../app/store.mjs';

test('66 URL contracts, record write/read/delete and manual-cost semantics', async t=>{
 const app=await createApp({file:':memory:'});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.close(r)));
 const base='http://127.0.0.1:'+app.address().port;
 const request=(path,init)=>fetch(base+path,init);
 const routes=await request('/api/pages').then(r=>r.json());
 assert.equal(routes.pages.length,55);
 const paths=routes.pages.flatMap(p=>p.routes);
 assert.equal(paths.length,66);
 for(const p of paths)assert.equal((await request(p.replace(/:[a-z]+/ig,'demo-id'))).status,200,p);
 assert.equal((await request('/nonexistent')).status,404);
 assert.equal((await request('/app/server.mjs')).status,404);
 const input={name:'小外套',size:'90',care:'可穿'};
 const r=await request('/api/records/garments/test',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
 assert.equal(r.status,200);
 assert.deepEqual((await request('/api/records').then(r=>r.json())).garments[0],{...input,id:'test',_rev:1});
 assert.equal((await request('/api/records/garments/test',{method:'PUT',headers:{'content-type':'application/json','if-match':'"0"'},body:JSON.stringify(input)})).status,409);
 assert.equal((await request('/api/records/garments/test',{method:'DELETE'})).status,200);
 assert.deepEqual(await request('/api/records').then(r=>r.json()),{});
 const tx=[{amount:7000,date:'2026-12-08',refund:1500,refundDate:'2027-01-01',category:'衣物'}, {amount:2500,date:'',category:'图书'}, {amount:null,date:'2026-12-10',category:'图书'},{gift:true,amount:null,date:'2026-12-10',category:'图书'}];
 assert.equal(spend(tx,'month','2026-12-10').net,7000);
 assert.equal(spend(tx,'month','2027-01-01').net,-1500);
 assert.equal(spend(tx,'all').net,8000);
 assert.equal(spend(tx,'month','2026-12-10').unknown,1);
});

test('local book evidence, version keys and non-inflated recommendations', async ()=>{
 const {isbnKey,candidates,compareBooks,ownedPicks}=await import('../app/books.mjs');
 assert.equal(isbnKey('0-14-032872-6'),'9780140328721');
 assert.equal(isbnKey('9780140328722'),'');
 const a={id:'a',name:'图书甲',author:'甲',isbn:'0-14-032872-6',tag:'认知',toc:'目录甲\n目录乙'};
 const b={id:'b',name:'图书甲',author:'甲',isbn:'9780140328721',tag:'认知',status:'借出',toc:'目录甲\n目录丙'};
 const c={id:'c',name:'已归档',isbn:a.isbn,archived:true};
 assert.equal(candidates([a,b],{isbn:b.isbn},{archive:[c]}).filter(x=>x.type==='同版 ISBN'&&x.held).length,2);
 assert.equal(candidates([a,b],{isbn:'9780140328722'}).length,0);
 assert.equal(candidates([{name:'套装',format:'set',members:[{name:'图书甲'}]}],{name:'图书甲'})[0].type,'套装册目');
 assert.deepEqual(compareBooks(a,b).common,['目录甲']);
 assert.equal(compareBooks(a,{id:'x'}).coverage,'只有一边有目录');
 assert.deepEqual(ownedPicks([a,b,c],[],{theme:'认知'}).map(x=>x.book.id),['a']);
});
