import {canWear,categories,reminderConditionRevision,garmentForChild} from './wardrobe.mjs';
export const defaultThresholds={'上装':2,'下装':2,'鞋袜':2};
export const times=[['morning','上午'],['afternoon','下午'],['evening','晚上'],['all','任意时段']];
export const conditions=[['no','无雨'],['light','小雨'],['heavy','明显降雨'],['unknown','不确定']];
export const forecastLiveTTL=20*60_000;
export const forecastTemperatureFresh=(at,now=Date.now())=>{
 const age=now-at;
 return Number.isFinite(age)&&age>=-60_000&&age<forecastLiveTTL;
};
const hourlyWeatherGroups=[
 [[0,1],'晴','sun'],[[2,3],'多云或阴','cloud'],[[45,48],'有雾','fog'],[[51,53,55],'毛毛雨','rain'],
 [[56,57,66,67],'冻雨','rain'],[[61,63,65,80,81,82],'有雨','rain'],
 [[71,73,75,77,85,86],'有雪','snow'],[[95,96,97,99],'雷暴','storm']
];
export function hourlyWeatherLabel(code){
 const match=Number.isInteger(code)&&hourlyWeatherGroups.find(row=>row[0].includes(code));
 return match?[match[1],match[2]]:['天气未提供','unknown'];
}
export const activeKinds=['日常','户外散步','公园玩耍','出游'];
const plainDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s??'')&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const shiftDay=(s,n)=>new Date(new Date(s+'T00:00:00Z').valueOf()+n*86400000).toISOString().slice(0,10);
export function weatherInput(o,today){
 const temp=o.temp===''||o.temp==null?NaN:Number(o.temp), minutes=Number(o.minutes||60);
 const city=String(o.city||'').trim().slice(0,40),date=plainDate(o.date)?o.date:today;
 if(o.date!=null&&!plainDate(o.date))throw Error('请选择有效的出行日期');
 if(!city||!Number.isFinite(temp)||temp<-70||temp>65)throw Error('请填写城市和有效温度');
 if(!Number.isInteger(minutes)||minutes<10||minutes>720)throw Error('活动时长须在 10 到 720 分钟之间');
 const value=(v,has,otherwise)=>has.includes(v)?v:otherwise;
 return {city,temp,date,period:value(o.period,times.map(x=>x[0]),'all'),space:value(o.space,['室内','室外'],'室外'),
   minutes,activity:value(o.activity,activeKinds,'日常'),rain:value(o.rain,conditions.map(x=>x[0]),'unknown'),source:'manual'};
}
export const localWeatherDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
export function weatherKind(w,today){
 const date=w?.date||w?.updated;
 return plainDate(date)?date>today?'plan':date===today?'home':null:null;
}
export function outfitAdvice(garments,weather,settings={},replacements={}){
 if(weather?.temp==null||weather.temp===''||!Number.isFinite(Number(weather.temp)))return null;
 const t=Number(weather.temp),outside=weather.space==='室外',rain=outside&&['light','heavy'].includes(weather.rain);
 const base=t<=16?'厚':t>=24?'薄':'适中',feels=settings.layerFeeling||'适中';
 const target=feels==='偏冷'&&base==='薄'?'适中':feels==='偏热'&&base==='厚'?'适中':base;
 const layer=outside&&(rain||t<=17||(weather.minutes>=120&&t<=20));
 const child=settings.childId||'home',grouped={};
 function options(cat){
  if(grouped[cat])return grouped[cat];
  const score=g=>{
   let s=0;
   if(g.weight===target)s+=4;
   if(g.season==='四季'||g.season==='春秋'&&t>10&&t<25||g.season==='夏季'&&t>=23||g.season==='秋冬'&&t<=17)s+=2;
   if(rain&&/雨|防水/.test([g.name,g.material,g.notes].filter(Boolean).join(' ')))s+=cat==='外套'||cat==='鞋袜'?8:1;
   return s;
  };
  return grouped[cat]=garments.filter(x=>x.category===cat&&canWear(x)&&garmentForChild(x,child)).sort((a,b)=>score(b)-score(a)||String(a.name).localeCompare(String(b.name),'zh-CN'));
 }
 const top=options('上装'),bottom=options('下装'),one=options('连体衣');
 const required=(top.length&&bottom.length)||!one.length?['上装','下装']:['连体衣'];
 const wanted=[...required,...(layer?['外套']:[]),...(outside?['鞋袜']:[])];
 const missing=[],rows=[];
 for(const cat of wanted){
  const available=options(cat), item=available.find(g=>g.id===replacements[cat])||available[0];
  if(!item){missing.push(cat);continue;}
  rows.push({category:cat,item,alternatives:available.filter(x=>x.id!==item.id)});
 }
 const reasons=[(outside?'室外':'室内')+' · '+weather.activity+' · '+weather.minutes+' 分钟',
   '按'+weather.temp+'°C 和家庭体感偏好，优先'+target+'款',
   layer?(rain?'手填有降雨，先核对外套和鞋袜是否真的防水':'考虑准备一件外套，方便增减'):'当前不额外叠加外套'];
 if(rows.some(x=>!x.item.season))reasons.push('有衣物未确认季节，出门前请核对。');
 if(rows.some(x=>!x.item.weight))reasons.push('有衣物未填写厚薄，出门前可以看一眼实际衣料。');
 return {rows,missing,reasons,ready:missing.length===0&&rows.length>0};
}
export function cleanThresholds(value){
 return Object.fromEntries(categories.flatMap(k=>{
  const v=value?.[k];return v==null||v===''||!Number.isInteger(Number(v))||+v<1||+v>99?[]:[[k,+v]];
 }));
}
const shortageCondition=entry=>{
 const bits=entry.split(':');
 if(bits.length===4&&bits[1]!=='合身')bits[2]='';
 return bits.join(':');
};
function sameReminderCondition(value,fingerprint,shortage){
 if(value===fingerprint)return true;
 if(typeof value!=='string')return false;
 const v2=value.startsWith('v2:');
 if(!v2&&!value.startsWith('['))return false;
 // Older keys included unrelated settings revision and non-fitting pieces' care status.
 try{
  const prior=JSON.parse(v2?value.slice(3):value);
  if(!Array.isArray(prior)||!v2&&!Number.isInteger(prior[0]))return false;
  const signature=v2?prior:prior.slice(1);
  if(shortage&&typeof signature[0]==='number'&&signature.slice(1).every(x=>typeof x==='string'))
   return 'v2:'+JSON.stringify([signature[0],...signature.slice(1).map(shortageCondition).sort()])===fingerprint;
  return 'v2:'+JSON.stringify(signature)===fingerprint;
 }catch{return false;}
}
export function wardrobeAlerts(garments,prefs={},saved=[],today){
 const thresholds=cleanThresholds(prefs.thresholds??defaultThresholds),reviewDays=Number(prefs.fitReviewDays||0),alerts=[];
 const child=prefs.childId||'home';
 const live=garments.filter(g=>!g.archived&&!g.deleted&&garmentForChild(g,child)&&(!g.lifecycle||g.lifecycle==='在用'));
 const previous=new Map(saved.map(x=>[x.id,x]));
 const affected=(g,care)=>[g.id,g.fit||'',care?g.care||'':'',reminderConditionRevision(g,true)].join(':');
 function add(a,signature){
  const fingerprint='v2:'+JSON.stringify(signature);
  const ack=previous.get(a.id);
  const current=sameReminderCondition(ack?.fingerprint,fingerprint,a.type==='shortage')&&(ack.state==='done'||ack.state==='snoozed'&&ack.until>today);
  alerts.push({...a,fingerprint,state:current?ack.state:'pending',until:current&&ack.state==='snoozed'?ack.until:null});
 }
 for(const category of categories){
  const rows=live.filter(g=>g.category===category),target=thresholds[category]||0;
  const fit=rows.filter(g=>g.fit==='合身'),ready=fit.filter(canWear);
  const dirty=fit.filter(g=>g.care==='待洗'||g.care==='晾晒');
  if(target&&ready.length<target){
   const temporary=fit.length>=target;
   const id=(temporary?'temporary':'shortage')+'-'+categories.indexOf(category);
   const washImpact=temporary&&ready.length+dirty.length>=target;
   const affectedRows=temporary?(washImpact?dirty:fit.filter(g=>!canWear(g))):rows;
   const action='/wardrobe/items?alert='+id;
   add({id,category,type:temporary?'temporary':'shortage',title:temporary?category+'暂时不够穿':category+'库存不足',
     kind:washImpact?'laundry':'stock',stats:{fit:fit.length,ready:ready.length,dirty:dirty.length,target,washImpact},
     summary:'合身 '+fit.length+' 件 · 可穿 '+ready.length+' 件 · 最低 '+target+' 件',
     explanation:temporary?(washImpact?'部分合身衣物待洗或晾晒，洗护完成后会重新计算。':'部分合身衣物当前不可穿，请检查洗护或收纳状态。'):'即使合身衣物都洗好，数量还是低于你设置的最低值。先清点衣柜，不会自动购买。',
     action,label:'查看相关衣物',items:affectedRows.map(g=>({id:g.id,name:g.name}))},
     [target,...rows.map(g=>affected(g,temporary||g.fit==='合身')).sort()]);
  }
  const due=rows.filter(g=>g.fit==='待复查'||reviewDays>0&&plainDate(g.fitCheckedAt)&&shiftDay(g.fitCheckedAt,reviewDays)<=today);
  if(due.length)add({id:'fit-'+categories.indexOf(category),category,type:'fit',title:category+'尺码待复查',
   kind:'size',reviewDays,summary:due.length+' 件需要确认尺码',explanation:'来自「待复查」标记或上次核实日期。不根据孩子年龄自动猜尺码。',
   action:'/wardrobe/items?alert=fit-'+categories.indexOf(category),label:'检查相关衣物',
   items:due.map(g=>({id:g.id,name:g.name}))},[reviewDays,...due.map(g=>g.id+':'+g.fit+':'+(g.fitCheckedAt||'')+':'+reminderConditionRevision(g,false)).sort()]);
 }
 return alerts.sort((a,b)=>['temporary','fit','shortage'].indexOf(a.type)-['temporary','fit','shortage'].indexOf(b.type));
}
export const tomorrow=s=>shiftDay(s,1);
export const postponeReminder=(s,n)=>[1,3,7].includes(n)?shiftDay(s,n):null;
