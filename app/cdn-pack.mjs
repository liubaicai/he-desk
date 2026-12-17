import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {mkdir,readFile,readdir,realpath,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {assetDir,baseHash,templateSpec} from './model-spec.mjs';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const imageDirs=['backgrounds','decorations','icons','furniture','illustrations','ui'];
const stage='/app/stage.mjs';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

// Deployments can contain user uploads. Never traverse the whole public tree,
// descend into subdirectories, or follow a link in a public asset path.
async function checked(path){
 if(await realpath(path)!==path)throw Error('CDN 不允许符号链接 '+path);
 return path;
}
async function publicFile(url){
 const file=await checked(join(root,'public',url));
 return readFile(file,{flag:constants.O_RDONLY|(constants.O_NOFOLLOW??0)});
}

async function bundleStage(){
 const {build}=await import('esbuild');
 const licenses=await Promise.all(['three','@noble/hashes'].map(name=>readFile(join(root,'node_modules',name,'LICENSE'),'utf8')));
 const wardrobe='/assets/models/try-on/wardrobe-v1/wardrobe.mjs';
 const {outputFiles}=await build({
  absWorkingDir:root,entryPoints:[stage.slice(1)],bundle:true,write:false,
  platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'inline',
  banner:{js:'/*!\n'+licenses.join('\n').replaceAll('\r\n','\n')+'\n*/'},
  plugins:[{name:'local-stage-imports',setup(builder){
   builder.onResolve({filter:/^\//},async({path})=>{
    if(path===wardrobe)return {path:await checked(join(root,'public',path))};
    if(path==='/vendor/hashes/sha2.js')return {path:fileURLToPath(import.meta.resolve('@noble/hashes/sha2.js'))};
   });
  }}]
 });
 if(outputFiles.length!==1)throw Error('3D 渲染模块必须为单独的 ESM 文件');
 return outputFiles[0].contents;
}

async function buildPack(){
 const files=Object.create(null);
 function add(url,bytes){
  const hash=sha256(bytes),path=url.slice(1).replace(/\.[^.]+$/,ext=>'.'+hash+ext);
  files[url]=Object.freeze({path,hash,size:bytes.length});
 }
 const module=await bundleStage();
 add(stage,module);
 for(const name of ['manifest.json','base.glb',...Object.keys(templateSpec).map(id=>id+'.glb')]){
  const url=assetDir+name;
  add(url,await publicFile(url));
 }
 if(files[assetDir+'base.glb'].hash!==baseHash)throw Error('CDN 底模版本不一致');
 for(const dir of imageDirs){
  const path=await checked(join(root,'public/assets',dir));
  const entries=await readdir(path,{withFileTypes:true});
  for(const item of entries){
   if(!item.isFile()||!/^[a-z0-9_-]+\.(?:svg|webp|png|jpe?g|avif)$/i.test(item.name))continue;
   const url='/assets/'+dir+'/'+item.name;
   add(url,await publicFile(url));
  }
 }
 // Retain just the index and module until an administrator requests the ZIP.
 // If deployment files changed, never serve new bytes under the old hash.
 async function archive(){
  const {zip}=await import('fflate');
  const entries=Object.create(null);
  for(const [url,{hash,path}] of Object.entries(files)){
   const data=url===stage?module:await publicFile(url);
   if(sha256(data)!==hash)throw Error('CDN 资源已更新，请重启服务后重新导出');
   entries[path]=[data,{level:/\.(?:mjs|svg|json|glb)$/.test(path)?4:0}];
  }
  const bytes=await promisify(zip)(entries,{mtime:new Date(2000,0,1)});
  return Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 }
 let archivePromise;
 return Object.freeze({files:Object.freeze(files),zip:()=>archivePromise??=archive().catch(error=>{archivePromise=null;throw error;})});
}

let pending;
export async function cdnPack(){
 return pending??=buildPack().catch(error=>{pending=null;throw error;});
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const pack=await cdnPack();
 const bytes=await pack.zip();
 const target=join(root,'dist','he-desk-cdn.zip');
 await mkdir(dirname(target),{recursive:true});
 await writeFile(target,bytes);
 console.log(`已导出 ${Object.keys(pack.files).length} 个公开资源，${bytes.length} 字节，${target}`);
}
