// Only this fixed public URL leaves the process. Household endpoints, model
// names and credentials are never sent to the catalog or used as cache keys.
const source='https://models.dev/api.json';
const lifetime=24*60*60*1000,backoff=60*1000,maxBytes=16*1024*1024;
const formats=new Set(['openai','responses','anthropic','gemini']);
const families=[[/^(?:gpt-|chatgpt-|o[134](?:-|$))/,'openai'],[/^claude-/,'anthropic'],[/^gemini-/,'google'],[/^grok-/,'xai'],[/^deepseek-/,'deepseek']];
const official=new Map(Object.entries({
 'api.openai.com':'openai','api.anthropic.com':'anthropic','generativelanguage.googleapis.com':'google',
 'aiplatform.googleapis.com':'google-vertex','api.deepseek.com':'deepseek','api.x.ai':'xai',
 'openrouter.ai':'openrouter','api.groq.com':'groq','api.mistral.ai':'mistral',
 'dashscope.aliyuncs.com':'alibaba-cn','dashscope-intl.aliyuncs.com':'alibaba',
 'api.moonshot.cn':'moonshotai-cn','api.moonshot.ai':'moonshotai',
 'api.siliconflow.cn':'siliconflow-cn','api.siliconflow.com':'siliconflow',
 'api.minimax.io':'minimax','api.minimax.cn':'minimax-cn','api.z.ai':'zai',
 'open.bigmodel.cn':'zhipuai','ark.cn-beijing.volces.com':'volcengine'
}));
function hostProvider(baseURL){
 let url;
 try{url=new URL(baseURL);}catch{return;}
 const id=official.get(url.hostname);
 if(/\.openai\.azure\.com$/.test(url.hostname))return 'azure';
 if(/^[a-z0-9-]+-aiplatform\.googleapis\.com$/.test(url.hostname))return 'google-vertex';
 if(['zai','zhipuai','volcengine'].includes(id)&&url.pathname.startsWith('/api/coding/'))return id+'-coding-plan';
 return id;
}
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const clean=(x,n)=>typeof x==='string'&&x.length<=n&&x.trim()&&!/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(x)?x.trim():'';
const modalities=new Set(['text','image','audio','video','pdf']);
function metadata(id,row){
 const info={id,name:clean(row.name,200)||id};
 for(const field of ['reasoning','temperature','tool_call','structured_output'])if(typeof row[field]==='boolean')info[field]=row[field];
 if(['alpha','beta','deprecated','stable','active'].includes(row.status))info.status=row.status;
 for(const key of ['input','output']){
  const values=row.modalities?.[key];
  if(Array.isArray(values))(info.modalities??={})[key]=[...new Set(values.filter(x=>modalities.has(x)))];
  const cost=row.cost?.[key];
  if(Number.isFinite(cost)&&cost>=0&&cost<=1e9)(info.cost??={})[key]=cost;
 }
 for(const key of ['context','input','output']){
  const tokens=row.limit?.[key];
  if(Number.isSafeInteger(tokens)&&tokens>0)(info.limit??={})[key]=tokens;
 }
 return info;
}
function parseCatalog(data){
 if(!record(data))throw Error('无效的公共模型目录');
 const providers=Object.create(null),unique=new Map();
 for(const [key,entry] of Object.entries(data)){
  if(!/^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(key)||!record(entry?.models)||entry.id!==undefined&&entry.id!==key)continue;
  const models=Object.create(null);
  for(const [id,row] of Object.entries(entry.models)){
   if(!record(row)||!clean(id,256)||id.trim()!==id||row.id!==undefined&&row.id!==id)continue;
   if(!row.id&&!clean(row.name,200)&&!record(row.modalities)&&!record(row.limit)&&!record(row.cost))continue;
   models[id]=metadata(id,row);
   unique.set(id,unique.has(id)?null:key);
  }
  if(Object.keys(models).length)providers[key]={name:clean(entry.name,120)||key,models};
 }
 if(!unique.size)throw Error('公共模型目录为空');
 return {providers,unique};
}
function match({providers,unique},{format,baseURL,model}){
 if(!formats.has(format))return null;
 let id=clean(model,256);
 if(format==='gemini')id=id.replace(/^models\//,'');
 const host=hostProvider(baseURL);
 const found=(provider,name)=>{
  const entry=providers[provider],row=entry?.models[name];
  return row?{provider:entry.name,...structuredClone(row)}:null;
 };
 // A gateway may publish its own prices for a fully qualified ID. Respect
 // that exact match before unwrapping proxy/vendor prefixes. Never fuzzy
 // match version suffixes, or break ties based on provider iteration order.
 for(let depth=0;id&&depth<5;depth++){
  if(host&&providers[host]?.models[id])return found(host,id);
  const slash=id.indexOf('/');
  if(slash>0){
   const prefix=id.slice(0,slash).toLowerCase(),rest=id.slice(slash+1);
   if(providers[prefix]?.models[rest])return found(prefix,rest);
  }
  const vendor=families.find(([pattern])=>pattern.test(id))?.[1];
  if(vendor&&providers[vendor]?.models[id])return found(vendor,id);
  if(unique.has(id))return unique.get(id)?found(unique.get(id),id):null;
  if(slash<=0)break;
  id=id.slice(slash+1);
 }
 return null;
}
async function fetchCatalog(){
 const response=await fetch(source,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8000)});
 if(!response.ok||!response.body||Number(response.headers.get('content-length'))>maxBytes){
  await response.body?.cancel();throw Error('公共模型目录不可用');
 }
 const chunks=[];let count=0;
 for await(const chunk of response.body){
  count+=chunk.length;
  if(count>maxBytes)throw Error('公共模型目录过大');
  chunks.push(chunk);
 }
 return parseCatalog(JSON.parse(Buffer.concat(chunks,count)));
}
export function modelCatalog(db){
 db.exec('CREATE TABLE IF NOT EXISTS garment_model_catalog(id INTEGER PRIMARY KEY CHECK(id=1),updated INTEGER NOT NULL,data TEXT NOT NULL)');
 const get=db.prepare('SELECT updated,data FROM garment_model_catalog WHERE id=1');
 const put=db.prepare('INSERT OR REPLACE INTO garment_model_catalog(id,updated,data) VALUES(1,?,?)');
 let loaded=false,catalog,updatedAt=null,pending,retryAfter=0;
 function restore(){
  loaded=true;
  const row=get.get();
  if(!row||row.updated<=0||row.updated>Date.now())return;
  try{catalog=parseCatalog(JSON.parse(row.data));updatedAt=row.updated;}catch{/* A corrupt cache is a cold miss. */}
 }
 async function refresh(){
  try{
   const next=await fetchCatalog(),now=Date.now();
   put.run(now,JSON.stringify(next.providers));
   catalog=next;updatedAt=now;retryAfter=0;
  }catch{retryAfter=Date.now()+backoff;}
 }
 const fresh=()=>catalog&&updatedAt<=Date.now()&&Date.now()-updatedAt<lifetime;
 return async function lookup(query){
  if(!loaded)restore();
  if(!fresh()&&Date.now()>=retryAfter)await(pending??=refresh().finally(()=>{pending=null;}));
  return {state:fresh()?'fresh':catalog?'stale':'unavailable',updatedAt,info:catalog?match(catalog,query):null};
 };
}
