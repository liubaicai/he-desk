import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdtemp,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {androidRelease,androidUpdates,publicAndroidFiles} from '../app/android-updates.mjs';
import {assetDir,baseHash,templateSpec} from '../app/model-spec.mjs';
import {createApp} from '../app/server.mjs';

test('only explicit secure Android releases can be advertised',()=>{
  const env={HE_ANDROID_VERSION_CODE:'12',HE_ANDROID_URL:'https://example.org/latest.apk'};
  assert.deepEqual(androidRelease(env),{versionCode:12,versionName:'12',url:env.HE_ANDROID_URL,notes:''});
  for(const HE_ANDROID_VERSION_CODE of ['','-1','1.5','2147483648'])assert.equal(androidRelease({...env,HE_ANDROID_VERSION_CODE}),null);
  for(const HE_ANDROID_URL of ['invalid','http://example.org','https://a:b@example.org','javascript:alert(1)'])assert.equal(androidRelease({...env,HE_ANDROID_URL}),null);
});

test('Android index contains only the current rig and public images with matching digests',async()=>{
  const [{files},second]=await Promise.all([androidUpdates(),androidUpdates()]);
  assert.equal(files,second.files);
  assert.equal(files.find(f=>f.path===assetDir+'base.glb').sha256,baseHash);
  const hair=['hair-bob.glb','hair-twins.glb','hair-buns.glb'];
  for(const name of hair)assert(files.some(f=>f.path===assetDir+name));
  assert.equal(files.filter(f=>f.path.startsWith(assetDir)).length,Object.keys(templateSpec).length+2+hair.length);
  assert.equal(new Set(files.map(f=>f.path)).size,files.length);
  assert.ok(files.some(f=>f.path.startsWith('/assets/icons/')));
  for(const {path,size,sha256} of files){
    if(!path.startsWith(assetDir))assert.match(path,/^\/assets\/(backgrounds|brand|decorations|furniture|icons|illustrations|placeholders|textures|ui)\/[a-zA-Z0-9_-]+\.(svg|webp|png|jpg)$/);
    const bytes=await readFile(new URL('../public'+path,import.meta.url));
    assert.ok(size>0&&size<=64*1024*1024);
    assert.equal(size,bytes.length);
    assert.equal(sha256,createHash('sha256').update(bytes).digest('hex'));
  }
});

test('linked asset directories cannot escape the public root',async t=>{
  const base=await mkdtemp(join(tmpdir(),'android-index-'));
  t.after(()=>rm(base,{recursive:true,force:true}));
  // Windows directory junctions exercise the same realpath check without
  // requiring an administrator account or developer mode.
  await symlink(new URL('../public/assets',import.meta.url),join(base,'assets'),process.platform==='win32'?'junction':'dir');
  await assert.rejects(publicAndroidFiles(base),/符号链接/);
});

test('Android can fetch the manifest and uncompressed public assets without a session',async t=>{
  const server=await createApp({file:':memory:'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const response=await fetch(origin+'/api/android/updates');
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control')||'',/no-store/);
  const {files}=await response.json();
  for(const suffix of ['.glb','.json','.svg','.webp','.png','.jpg']){
    const file=files.find(f=>f.path.endsWith(suffix));
    if(!file)continue;
    const body=await fetch(origin+file.path+'?v='+file.sha256,{headers:{'Accept-Encoding':'identity'}});
    assert.equal(body.status,200);
    assert.equal(Number(body.headers.get('content-length')),file.size);
    assert.equal(createHash('sha256').update(await body.bytes()).digest('hex'),file.sha256);
  }
});
