import sharp from 'sharp';
import {isIPv4} from 'node:net';
import {randomUUID} from 'node:crypto';

const kinds=['vision','image'];
const fault=(code,message)=>Object.assign(Error(message),{code});
const empty=()=>({enabled:false,baseURL:'',model:'',apiKey:''});
const invalid=()=>{throw fault(400,'请核对服务地址、模型名和密钥。');};
function endpoint(value){
 if(!value)return '';
 if(value.length>512||/[\s?#\\]/.test(value)||!/^https?:\/\//i.test(value))invalid();
 let url;
 try{url=new URL(value);}catch{invalid();}
 const host=url.hostname;
 const lan=isIPv4(host)?/^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host):
  /^(localhost|\[::1\]|\[f[cd][a-f0-9]{2}:.*\]|.+\.(local|lan|home\.arpa))$/.test(host);
 if(url.username||url.password||url.protocol==='http:'&&!lan||/^(169\.254\.|\[fe[89ab]|0\.)/.test(host))invalid();
 return url.href.replace(/\/+$/,'');
}
function update(previous,data){
 if(!data||typeof data!=='object'||Array.isArray(data))invalid();
 const {enabled=previous.enabled,baseURL=previous.baseURL,model=previous.model,apiKey='',clearKey=false}=data;
 if(typeof enabled!=='boolean'||typeof clearKey!=='boolean'||typeof baseURL!=='string'||typeof model!=='string'||typeof apiKey!=='string')invalid();
 const address=endpoint(baseURL.trim());
 if(model.length>160||/[\x00-\x1f\x7f]/.test(model)||!/^([!-~]{0,2048})$/.test(apiKey)||clearKey&&apiKey||enabled&&(!address||!model.trim()))invalid();
 // A replacement base URL must never inherit a stored credential, even on the same host.
 return {enabled,baseURL:address,model:model.trim(),apiKey:apiKey||(!clearKey&&address===previous.baseURL?previous.apiKey:'')};
}

const MiB=1024*1024;
async function request(config,path,body,limit,signal,current){
 const headers={accept:'application/json'};
 if(config.apiKey)headers.authorization='Bearer '+config.apiKey;
 if(typeof body==='string')headers['content-type']='application/json';
 if(!current())throw Error();
 const res=await fetch(config.baseURL+path,{method:'POST',headers,body,redirect:'error',signal});
 if(!res.ok||Number(res.headers.get('content-length'))>limit){
  await res.body?.cancel();throw Error();
 }
 let bytes=0;
 const chunks=[];
 for await(const chunk of res.body){
  bytes+=chunk.length;
  if(bytes>limit)throw Error();
  chunks.push(chunk);
 }
 return JSON.parse(Buffer.concat(chunks,bytes));
}
function decode(value,limit){
 if(typeof value!=='string'||!value||value.length>limit||value.length%4||/[^A-Za-z0-9+/=]/.test(value))throw Error();
 const data=Buffer.from(value,'base64');
 if(data.toString('base64')!==value)throw Error();
 return data;
}
async function cutout(value){
 const image=sharp(decode(value,4*MiB),{limitInputPixels:2048**2});
 const {format,hasAlpha,pages,width,height}=await image.metadata();
 if(format!=='png'||!hasAlpha||pages>1||width>2048||height>2048)throw Error();
 // Re-encode from pixels to remove metadata and any RGB hidden under the mask.
 const pixels=await image.toColourspace('srgb').ensureAlpha().raw().toBuffer();
 let clear=false,visible=false;
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i+3])visible=true;
  else {clear=true;pixels[i]=pixels[i+1]=pixels[i+2]=0;}
 }
 if(!clear||!visible)throw Error();
 const raw={width,height,channels:4};
 const png=await sharp(pixels,{raw}).png().toBuffer();
 if(png.length>3*MiB)throw Error();
 return {pixels,png,raw};
}
async function recognize(config,parts,templates,current){
 const choices=templates.map(({id,label})=>({id,label}));
 const content=[{type:'text',text:'根据衣物正背面选择最接近的模板和主色。只返回 JSON {"template":"模板id","color":"#rrggbb"}。模板列表 '+JSON.stringify(choices)},
  ...parts.map(({png})=>({type:'image_url',image_url:{url:'data:image/png;base64,'+png.toString('base64')}}))];
 const body=JSON.stringify({model:config.model,messages:[{role:'user',content}]});
 if(Buffer.byteLength(body)>9*MiB)throw Error();
 const result=await request(config,'/chat/completions',body,64*1024,AbortSignal.timeout(20000),current);
 const {template,color}=JSON.parse(result.choices[0].message.content.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''));
 if(!choices.some(x=>x.id===template)||typeof color!=='string'||!/^#[a-f0-9]{6}$/i.test(color))throw Error();
 return {template,color:color.toLowerCase()};
}
async function editSide(config,{pixels,png,raw},signal,current){
 const body=new FormData();
 body.set('model',config.model);
 body.set('prompt','仅去除衣物表面的阴影和皱褶，增强面料纹理。保持原图构图、轮廓、朝向、比例、颜色和图案，不添加其他物品、文字或人物。');
 body.set('image',new Blob([png],{type:'image/png'}),'garment.png');
 const response=await request(config,'/images/edits',body,12*MiB,signal,current);
 const bytes=decode(response.data[0].b64_json,12*MiB);
 if(!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw Error();
 const image=sharp(bytes,{limitInputPixels:4096**2});
 const meta=await image.metadata();
 if(meta.format!=='png'||meta.pages>1||meta.width>4096||meta.height>4096)throw Error();
 const edited=await image.resize(raw.width,raw.height,{fit:'fill'}).toColourspace('srgb').ensureAlpha().raw().toBuffer();
 let overlap=false;
 for(let i=0;i<pixels.length;i+=4){
  if(!pixels[i+3]||!edited[i+3])continue;
  overlap=true;
  pixels[i]=edited[i];pixels[i+1]=edited[i+1];pixels[i+2]=edited[i+2];
 }
 if(!overlap)throw Error();
 const output=await sharp(pixels,{raw}).png().toBuffer();
 if(output.length>3*MiB)throw Error();
 return output.toString('base64');
}

export function garmentAI(db,{family}){
 db.exec('CREATE TABLE IF NOT EXISTS garment_ai_settings(scope TEXT PRIMARY KEY, config TEXT NOT NULL)');
 const get=db.prepare('SELECT config FROM garment_ai_settings WHERE scope=?');
 const put=db.prepare('INSERT INTO garment_ai_settings VALUES (?,?) ON CONFLICT(scope) DO UPDATE SET config=excluded.config');
 const read=scope=>JSON.parse(get.get(scope)?.config||'null')??{vision:empty(),image:empty()};
 function admin(req){
  const user=family.session(req);
  if(!user)throw fault(401,'请先登录');
  if(user.role!=='admin'||!family.local&&!user.home)throw fault(403,'仅家庭管理员可设置衣物增强');
  return {scope:user.home?user.home+':':'',actor:JSON.stringify([user.id,user.home])};
 }
 async function handle(p,req,res,body,json){
  if(p!=='/api/garment-ai/settings')return false;
  const {scope,actor}=admin(req);
  if(req.method==='POST'){
   if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']))throw fault(415,'需要 JSON 设置');
   const data=await body(req);
   if(admin(req).actor!==actor||data?.actor!==undefined&&data.actor!==actor)throw fault(403,'当前小屋或账号已变化，请刷新。');
   if(!data||!kinds.some(k=>Object.hasOwn(data,k)))invalid();
   const config=read(scope);
   for(const k of kinds)if(Object.hasOwn(data,k))config[k]=update(config[k],data[k]);
   config.revision=randomUUID();
   put.run(scope,JSON.stringify(config));
  }else if(req.method!=='GET')throw fault(405,'操作不支持');
  const config=read(scope),result={actor};
  for(const k of kinds){
   const {enabled,baseURL,model,apiKey}=config[k];
   result[k]={enabled,baseURL,model,hasKey:!!apiKey};
  }
  json(res,200,result);return true;
 }
 function enabled(scope){
  const {vision,image}=read(scope);
  return {vision:vision.enabled,image:image.enabled};
 }
 const revision=scope=>read(scope).revision??'0';
 async function enhance(scope,result,templates,{active=()=>true,revision:expected=revision(scope)}={}){
  const config=read(scope);
  if(!config.vision.enabled&&!config.image.enabled)return result;
  const current=()=>active()&&revision(scope)===expected;
  const out={...result,warnings:[...result.warnings],enhanced:[]};
  let parts;
  try{parts=await Promise.all([cutout(result.front),cutout(result.back)]);}
  catch{out.warnings.push('无法核对透明衣物图，已跳过外部增强。');return out;}
  if(config.vision.enabled){
   try{
     const candidates=templates.filter(t=>t.category===result.category);
     Object.assign(out,await recognize(config.vision,parts,candidates.length?candidates:templates,current));
    out.enhanced.push('vision');
   }catch{out.warnings.push('识图服务未能确认款式和主色，已保留本地判断。');}
  }
  if(config.image.enabled){
   const controller=new AbortController();
   try{
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(90000)]);
    [out.front,out.back]=await Promise.all(parts.map(part=>editSide(config.image,part,signal,current)));
    out.enhanced.push('image');
   }catch{controller.abort();out.warnings.push('贴图增强未完成，已保留本地正背面贴图。');}
  }
  return out;
 }
 return {handle,enabled,enhance,revision};
}
