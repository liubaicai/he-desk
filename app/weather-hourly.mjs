import {forecastLiveTTL} from './advice.mjs';
// An explicit opt-in. Coordinates are rounded city centres, never device or household location.
const cities=Object.freeze({'北京':[39.9,116.4],'上海':[31.2,121.5],'广州':[23.1,113.3],'深圳':[22.5,114.1],
 '杭州':[30.3,120.2],'成都':[30.7,104.1],'南京':[32.1,118.8],'武汉':[30.6,114.3],'西安':[34.3,108.9],'重庆':[29.6,106.6],
 // Rounded public city centers: GeoNames places 1792947 (Tianjin) and 1886760 (Suzhou, Jiangsu).
 '天津':[39.1,117.2],'苏州':[31.3,120.6]});
export const forecastCities=Object.freeze(Object.keys(cities));
const endpoint='https://api.open-meteo.com/v1/forecast';
const zone='Asia/Shanghai';
const stampDay=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(ms);
const cap=65536, dayMs=86400000, staleTTL=6*60*60000, errorTTL=15000;
const issue=(status,message)=>Object.assign(Error(message),{status});
function requestKey(city,date,now){
 const name=typeof city==='string'?city.trim().replace(/市$/,''):'';
 if(!Object.hasOwn(cities,name))throw issue(400,'当前城市没有接入预报，仍可填写手动天气。');
 const current=stampDay(now),last=new Date(Date.parse(current+'T00:00:00Z')+6*dayMs).toISOString().slice(0,10);
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||
    new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date<current||date>last)
  throw issue(400,'仅能查询今天起七天内的逐时预报，其他日期可手填。');
 return [name,date];
}
async function responseJSON(response){
 if(!response.ok||!response.body)throw Error('forecast response error');
 const reader=response.body.getReader(),chunks=[];
 let length=0;
 try{
  for(;;){
   const {value,done}=await reader.read();if(done)break;
   length+=value.length;if(length>cap){await reader.cancel();throw Error('forecast response too large');}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function hoursFor(data,date){
 const units=data?.hourly_units,hourly=data?.hourly;
 if(data?.utc_offset_seconds!==28800||units?.temperature_2m!=='°C'||units?.precipitation_probability!=='%'||
    !Array.isArray(hourly?.time)||hourly.time.length>24||!Array.isArray(hourly.temperature_2m)||
    hourly.temperature_2m.length!==hourly.time.length||!Array.isArray(hourly.precipitation_probability)||
    hourly.precipitation_probability.length!==hourly.time.length)throw Error('invalid forecast response');
 const hours=new Map();
 for(const [i,time] of hourly.time.entries()){
  if(typeof time!=='string'||time.slice(0,10)!==date||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):00$/.test(time)||hours.has(time))
   throw Error('inconsistent forecast time');
  const t=hourly.temperature_2m[i],p=hourly.precipitation_probability[i];
  const candidate=Array.isArray(hourly.weather_code)&&hourly.weather_code.length===hourly.time.length?hourly.weather_code[i]:null;
  const code=Number.isInteger(candidate)&&candidate>=0&&candidate<=99?candidate:null;
  if(t!=null&&(!Number.isFinite(t)||t<-70||t>65)||p!=null&&(!Number.isInteger(p)||p<0||p>100))
   throw Error('invalid forecast value');
  hours.set(time,{time:time.slice(11),temp:t??null,rainChance:p??null,code});
 }
 const valid=[...hours.values()].filter(x=>x.temp!==null||x.rainChance!==null||x.code!==null).sort((a,b)=>a.time.localeCompare(b.time));
 if(!valid.length)throw Error('empty forecast response');
 return valid;
}
export function makeWeatherForecast({request=fetch,now=Date.now}={}){
 const cache=new Map(),pending=new Map(),failures=new Map();
 return async function forecast(city,requestedDay){
  const start=now(),[name,date]=requestKey(city,requestedDay,start),key=name+':'+date;
  for(const [k,v] of cache)if(start-v.at>staleTTL)cache.delete(k);
  for(const [k,v] of failures)if(start-v>=errorTTL)failures.delete(k);
  const existing=cache.get(key);
  if(existing&&start-existing.at<forecastLiveTTL)return {...existing.value,stale:false};
  const fallback=()=>{if(existing&&now()-existing.at<=staleTTL)return {...existing.value,stale:true};
   throw issue(503,'暂未取得逐时预报，仍可手动填写天气。');};
  if(failures.has(key))return fallback();
  if(pending.has(key))return pending.get(key);
  const [lat,lon]=cities[name];
  const query=new URLSearchParams({latitude:String(lat),longitude:String(lon),timezone:zone,
   start_date:date,end_date:date,hourly:'temperature_2m,precipitation_probability,weather_code'});
  const load=Promise.resolve().then(async()=>{
   try{
    const response=await request(endpoint+'?'+query,{signal:AbortSignal.timeout(3500),redirect:'error',credentials:'omit',cache:'no-store'});
    const hours=hoursFor(await responseJSON(response),date),at=now();
    const value={provider:'Open-Meteo',city:name,date,fetchedAt:new Date(at).toISOString(),hours};
    cache.set(key,{at,value});
    return {...value,stale:false};
   }catch{
    failures.set(key,now());return fallback();
   }finally{pending.delete(key);}
  });
  pending.set(key,load);
  return load;
 };
}
