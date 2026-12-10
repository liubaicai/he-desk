// Optional operator rehearsal. Uses only temporary synthetic data, never HE_DESK_DB.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../app/server.mjs';
import { createSnapshot, inspectSnapshot } from '../scripts/database-snapshot.mjs';
const folder=await mkdtemp(join(tmpdir(),'he-desk-snapshot-check-'));
const active=join(folder,'active.sqlite'),snapshot=join(folder,'verified.sqlite');
const app=await createApp({file:active});
try{
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.address().port;
 // Repository artwork, not a household photo.
 const original=await readFile(new URL('../public/assets/models/try-on/wardrobe-v1/swatch-floral.png',import.meta.url));
 const preview=await readFile(new URL('../docs/mobile-family-preview.jpg',import.meta.url));
 const len=Buffer.alloc(4);len.writeUInt32BE(preview.length);
 const uploaded=await fetch(base+'/api/media',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.concat([len,preview,original])});
 assert.equal(uploaded.status,200);
 const asset=await uploaded.json();
 const r=await fetch(base+'/api/records/garments/wal-fixture',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({name:'仅测试快照',photo:asset.preview})});
 assert.equal(r.status,200);
 assert((await stat(active+'-wal')).size>32);
 const manifest=await createSnapshot(active,snapshot);
 assert.deepEqual(manifest,{records:1,originals:1});
 assert.deepEqual(inspectSnapshot(snapshot),manifest);
 await assert.rejects(createSnapshot(active,snapshot),{code:'EEXIST'});
 const reader=new DatabaseSync(snapshot,{readOnly:true});
 try{
  const img=reader.prepare('SELECT * FROM media').get();
  const record=JSON.parse(reader.prepare('SELECT data FROM records').get().data);
  assert.equal(record.photo,asset.preview);
  assert.equal(img.id,asset.preview.split('/')[3]);
  assert.equal(createHash('sha256').update(original).digest('hex'),img.sha);
  assert.deepEqual(Buffer.from(img.original),original);
  assert.deepEqual(Buffer.from(img.preview),preview);
 }finally{reader.close();}
 console.log('PASS: live WAL snapshot, read-only inspection, identical source and preview bytes, original association, no overwrite.');
}finally{
 await new Promise(r=>app.close(r));
 await rm(folder,{recursive:true,force:true});
}
