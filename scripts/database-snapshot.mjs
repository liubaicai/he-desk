import { createHash } from 'node:crypto';
import { chmod, link, mkdtemp, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const expected = ['records','homes','memberships','users','media','media_jobs','wardrobe_versions','wardrobe_active'];
const required = path => {
 if(!path||path===':memory:')throw Error('必须提供磁盘数据库路径');
 return resolve(path);
};
const readOnly = path => new DatabaseSync(path,{readOnly:true});
function schema(db){
 const names=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(x=>x.name));
 if(expected.some(n=>!names.has(n)))throw Error('数据库不符合此版小鲸成长屋结构');
}
export function inspectSnapshot(file){
 const db=readOnly(required(file));
 try{
  schema(db);
  const results=db.prepare('PRAGMA integrity_check').all();
  if(results.length!==1||Object.values(results[0])[0]!=='ok')throw Error('SQLite 完整性检查未通过');
  let originals=0;
  for(const x of db.prepare('SELECT original,preview,sha FROM media').iterate()){
   if(!x.original.length||!x.preview.length||createHash('sha256').update(x.original).digest('hex')!==x.sha)throw Error('检测到原图校验不符或预览缺失');
   originals++;
  }
  return {records:db.prepare('SELECT count(*) AS n FROM records').get().n,originals};
 }finally{db.close();}
}
export async function createSnapshot(source,destination){
 const src=required(source),dest=required(destination);
 if(src===dest)throw Error('快照路径不能是源数据库');
 if(!(await stat(src)).isFile())throw Error('源数据库必须是普通文件');
 const folder=await mkdtemp(join(dirname(dest),'.he-desk-snapshot-'));
 const tmp=join(folder,'snapshot.sqlite');
 try{
  await chmod(folder,0o700);
  const db=readOnly(src);
  try{
   schema(db);
   db.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000');
   db.prepare('VACUUM INTO ?').run(tmp);
  }finally{db.close();}
  await chmod(tmp,0o600);
  const result=inspectSnapshot(tmp);
  // Publish after validation. link is exclusive, so an existing file cannot be overwritten.
  await link(tmp,dest);
  return result;
 }finally{await rm(folder,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [mode,src,dest,...extra]=process.argv.slice(2);
  if(!src||extra.length||!(mode==='create'&&dest||mode==='inspect'&&!dest))throw Error('用法：npm run db:snapshot -- create <源数据库> <新快照文件> 或 inspect <快照文件>');
  const result=mode==='create'?await createSnapshot(src,dest):inspectSnapshot(src);
  console.log(JSON.stringify({checked:true,...result}));
 }catch(e){console.error(e.code==='EEXIST'?'目标文件已存在，未覆盖':e.message);process.exitCode=1;}
}
