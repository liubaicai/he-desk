import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {unzipSync} from 'fflate';
import {cdnPack} from '../app/cdn-pack.mjs';
import {assetDir,baseHash,templateSpec} from '../app/model-spec.mjs';

test('CDN ZIP contains only public content-addressed assets and one self-contained stage module',async()=>{
 const [pack,other]=await Promise.all([cdnPack(),cdnPack()]);
 assert.equal(pack,other);
 const {files,zip}=pack;
 const [bytes,second]=await Promise.all([zip(),zip()]);
 assert(Buffer.isBuffer(bytes));
 assert.equal(bytes,second);
 const contents=unzipSync(bytes);
 assert.equal(Object.keys(contents).length,Object.keys(files).length);
 const get=url=>Buffer.from(contents[files[url].path]);
 const manifest=JSON.parse(get(assetDir+'manifest.json'));
 assert.equal(files[assetDir+manifest.base].hash,baseHash);
 assert.deepEqual(Object.keys(manifest.templates).sort(),Object.keys(templateSpec).sort());
 const allowed=new Set(['/app/stage.mjs',assetDir+'manifest.json',assetDir+manifest.base]);
 for(const style of ['bob','twins','buns'])allowed.add(assetDir+'hair-'+style+'.glb');
 for(const {file} of Object.values(manifest.templates))allowed.add(assetDir+file);
 for(const url of allowed)assert(files[url],url);
 for(const dir of ['backgrounds','decorations','icons','furniture','illustrations','ui']){
  assert(Object.keys(files).some(url=>url.startsWith('/assets/'+dir+'/')),dir);
 }
 for(const [url,{path,hash,size}] of Object.entries(files)){
  if(!allowed.has(url))assert.match(url,/^\/assets\/(?:backgrounds|decorations|icons|furniture|illustrations|ui)\/[a-z0-9_-]+\.(?:png|svg|webp|jpe?g|avif)$/i);
  assert.match(hash,/^[0-9a-f]{64}$/);
  assert.equal(path,url.slice(1).replace(/\.[^.]+$/,ext=>'.'+hash+ext));
  const data=contents[path];
  assert.equal(data.length,size);
  assert.equal(createHash('sha256').update(data).digest('hex'),hash);
  if(url.endsWith('.glb')){
   const view=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
   const gltf=JSON.parse(view.subarray(20,20+view.readUInt32LE(12)));
   assert([...gltf.buffers,...(gltf.images??[])].every(resource=>!resource.uri),url);
  }
 }
 const stage=get('/app/stage.mjs');
 assert.match(stage.toString(),/three\.js authors/);
 assert.doesNotMatch(stage.toString(),/\/vendor\/hashes\/|\/wardrobe-v1\/wardrobe\.mjs|\bimport\s*\(/);
 const library=await import('data:text/javascript;base64,'+stage.toString('base64'));
 assert.equal(typeof library.createStage,'function');
 assert.equal(typeof library.createTodayAvatar,'function');
});
