import {categories} from './wardrobe.mjs';
import {activeKinds,cleanThresholds} from './advice.mjs';
import {growthThemes} from './growth.mjs';
export const languages=['中文','英文','双语','其他'];
export const feelings=['偏冷','适中','偏热'];
export const preferenceTabs=['outfit','reading','reminders','display'];
export function childPreferences(data,{local=false}={}){
 if(!data||typeof data!=='object'||!feelings.includes(data.layerFeeling)||!activeKinds.includes(data.activity)||typeof data.city!=='string'||local&&!['yes','no'].includes(data.demo))return null;
 const city=data.city.trim(),number=(v,rx,max)=>{
  if(v==null||v==='')return null;
  const n=Number(v);
  return ['number','string'].includes(typeof v)&&rx.test(String(v))&&Number.isFinite(n)&&n>=0&&n<=max?n:NaN;
 };
 if(city.length>40||/[\u0000-\u001f]/.test(city)||!['',...languages].includes(data.readingLanguage)||!['',...growthThemes].includes(data.readingTheme))return null;
 const fitReviewDays=number(data.fitReviewDays,/^\d{1,3}$/,365);
 const readingBudget=number(data.readingBudget,/^\d{1,7}(?:\.\d{1,2})?$/,1000000);
 const thresholds=Object.fromEntries(categories.map((k,i)=>[k,number(data['threshold_'+i],/^\d{1,2}$/,99)]));
 if([fitReviewDays,readingBudget,...Object.values(thresholds)].some(Number.isNaN))return null;
 return {city,activity:data.activity,layerFeeling:data.layerFeeling,readingLanguage:data.readingLanguage,readingTheme:data.readingTheme,
  readingBudget,fitReviewDays:fitReviewDays??0,thresholds:cleanThresholds(thresholds),...(local?{demo:data.demo==='yes'}:{})};
}
