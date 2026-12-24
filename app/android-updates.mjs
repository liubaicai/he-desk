import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {readFile,readdir,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assetDir,templateSpec} from './model-spec.mjs';

const root=fileURLToPath(new URL('../public', import.meta.url));
const directories=['backgrounds','brand','decorations','furniture','icons','illustrations','placeholders','textures','ui'];
const modelFiles=['manifest.json','base.glb',...Object.keys(templateSpec).map(id=>id+'.glb')];

export function androidRelease(env){
  const versionCode=Number(env.HE_ANDROID_VERSION_CODE);
  if(!Number.isInteger(versionCode)||versionCode<1||versionCode>2100000000)return null;
  let url;
  try{url=new URL(env.HE_ANDROID_URL);}catch{return null;}
  if(url.protocol!=='https:'||url.username||url.password)return null;
  const versionName=env.HE_ANDROID_VERSION_NAME?.trim()||String(versionCode);
  return {versionCode,versionName,url:url.href,notes:env.HE_ANDROID_NOTES?.trim()||''};
}

// Read only the active rig and direct children of known public art directories.
// In particular, never index JS, earlier rigs, family media or generated textures.
export async function publicAndroidFiles(base=root){
  const files=[];
  async function add(path){
    const target=join(base,path);
    if(await realpath(target)!==target)throw Error('公共资源路径包含符号链接');
    const bytes=await readFile(target,{flag:constants.O_RDONLY|constants.O_NOFOLLOW});
    const sha256=createHash('sha256').update(bytes).digest('hex');
    files.push(Object.freeze({path,size:bytes.length,sha256}));
  }
  for(const file of modelFiles)await add(assetDir+file);
  for(const dir of directories){
    const folder=join(base,'assets',dir);
    if(await realpath(folder)!==folder)throw Error('公共资源目录包含符号链接');
    for(const entry of await readdir(folder,{withFileTypes:true})){
      if(entry.isFile()&&/^[a-zA-Z0-9_-]+\.(svg|webp|png|jpg)$/.test(entry.name))await add(`/assets/${dir}/${entry.name}`);
    }
  }
  return Object.freeze(files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0));
}

// Assets are deployed with the server. Share the first scan across requests.
let pending;
export async function androidUpdates(){
  pending??=publicAndroidFiles().catch(error=>{pending=undefined;throw error;});
  return {app:androidRelease(process.env),files:await pending};
}
