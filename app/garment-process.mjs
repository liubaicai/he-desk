import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {templateSpec,isColor} from './model-spec.mjs';
import {alignFabric} from './fabric-colors.mjs';

const dir=fileURLToPath(new URL('../scripts/garment-ai/',import.meta.url));
const templates=Object.entries(templateSpec).map(([id,{category,label}])=>({id,category,label}));
const issue=message=>Object.assign(Error(message),{publicMessage:message});

async function normalized(bytes){
 // Bound decoded memory, honour phone rotation, discard EXIF and GPS before inference.
 try{
  const image=sharp(bytes,{limitInputPixels:64_000_000});
  if(!['jpeg','webp','png'].includes((await image.metadata()).format))throw Error();
  return (await image.rotate().resize(1536,1536,{fit:'inside',withoutEnlargement:true}).png().toBuffer()).toString('base64');
 }catch{throw issue('照片无法解码或过大，请补拍清楚的正背面照片。');}
}
function infer(input,signal){
 return new Promise((resolve,reject)=>{
  const worker=execFile(dir+'.venv/bin/python',[dir+'process.py'],{signal,timeout:120000,maxBuffer:4*1024*1024,
   env:{PATH:process.env.PATH,HOME:process.env.HOME,LANG:'C.UTF-8',OMP_NUM_THREADS:'4',OPENBLAS_NUM_THREADS:'1'}},(error,stdout)=>{
   if(error)return reject(issue(error.code==='ENOENT'?'尚未安装本地衣物处理服务，请运行 npm run setup:garment-ai。':'本地处理未完成，请检查照片或本地模型后重试。'));
   try{resolve(JSON.parse(stdout));}catch{reject(issue('本地模型输出异常，请检查安装。'));}
  });
  worker.stdin.on('error',()=>{}); // The exit callback handles early worker failures.
  worker.stdin.end(JSON.stringify(input));
 });
}
// Never publish the duplicate input used by the two-view local classifier as a back print.
export async function withPlainBack(result){
 if(!isColor(result.color)||typeof result.front!=='string'||result.front.length>4*1024*1024)throw Error();
 const image=sharp(Buffer.from(result.front,'base64'),{limitInputPixels:2048**2});
 const {format,width,height,hasAlpha,pages}=await image.metadata();
 if(format!=='png'||!hasAlpha||pages>1||width>2048||height>2048)throw Error();
 const alpha=await image.extractChannel('alpha').raw().toBuffer();
 const rgb=Buffer.from(result.color.slice(1),'hex'),pixels=Buffer.alloc(width*height*4);
 for(let i=0;i<alpha.length;i++)if(alpha[i]){
  pixels[i*4]=rgb[0];pixels[i*4+1]=rgb[1];pixels[i*4+2]=rgb[2];pixels[i*4+3]=alpha[i];
 }
 const back=await sharp(pixels,{raw:{width,height,channels:4}}).png().toBuffer();
 return {...result,back:back.toString('base64'),inferBack:true,
  warnings:[...result.warnings,'仅有正面照片，背面为推测，图案和细节可能不准确。请核对或补拍背面。']};
}
// Call only on the checked PNGs, never on photos or on unchecked model output.
export async function calibratedBack(front,back,match){
 if(match==='different')return back;
 const decode=bytes=>sharp(bytes,{limitInputPixels:2048**2}).toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const [a,b]=await Promise.all([decode(front),decode(back)]);
 if(!alignFabric(a.data,b.data,match))return back;
 const png=await sharp(b.data,{raw:b.info}).png().toBuffer();
 return png.length<=4*1024*1024?png:back;
}
export async function processGarment({read,garment,signal,active,enhance,progress,inferBack=false,selectedTemplate,imageOnly=false,fabricMatch}){
 const compatible=templates.filter(t=>t.category===garment.category);
 if(!compatible.length)throw issue('该类别暂时没有适配的 3D 版型，可继续用二维试穿。');
 const front=await normalized(read('photo')),back=inferBack?front:await normalized(read('back'));
 if(!active())return;
 progress('正在本地抠图、识别版型并提取正背纹理');
 let result=await infer({front,back,category:garment.category,name:garment.name,templates},signal);
 if(!active())return;
 if(inferBack)result=await withPlainBack(result);
 if(!active())return;
 const recognized=compatible.some(t=>t.id===selectedTemplate);
 if(recognized)result.template=selectedTemplate;
 if(imageOnly)result.warnings.push('未开启识图，仅在家庭服务本地建模，未调用生图服务。');
 else if(enhance){
  if(!result.safeToEnhance)throw issue('无法可靠分离衣物背景，未外发贴图。请换用对比明显的纯色背景重拍。');
  result=await enhance(result,compatible);
 }
 if(!active())return;
 if(recognized)result.enhanced=[...new Set(['vision',...result.enhanced||[]])];
 const {color,template,fit,category,warnings,enhanced=[]}=result;
 if(!compatible.some(t=>t.id===template)||!isColor(color)||![fit?.width,fit?.length].every(x=>Number.isFinite(x)&&x>=.9&&x<=1.1))throw issue('未能匹配当前类别，请核对衣物类别或手动配置模板。');
 progress(enhanced.includes('image')?'正在用已核对的透明重绘图生成 3D 贴图':'正在用本地抠图生成 3D 贴图');
 const texture=async value=>{
  const bytes=Buffer.from(value,'base64');
  const {format,hasAlpha}=await sharp(bytes,{limitInputPixels:2048**2}).metadata();
  if(format!=='png'||!hasAlpha||bytes.length>4*1024*1024)throw issue('纹理无效，请重试。');
  return bytes;
 };
 const face=await texture(result.front),rear=await texture(result.back);
 const match=result.fabricMatch??fabricMatch;
 const details={fit,category,warnings,enhanced,fabricCalibrated:true};
 if(inferBack)details.inferBack=true;
 if(match==='different'||match==='same')details.fabricMatch=match;
 const aligned=inferBack&&!enhanced.includes('image')?rear:await calibratedBack(face,rear,match);
 return {color,template,front:face,back:aligned,details};
}
