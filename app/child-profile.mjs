// Validation and projection for the current child's settings (not household settings).
import {isoDate,todayInHouse} from './ledger.mjs';
export const measurementKeys=['height','weight','shoulder','chest','foot'];
const ranges={height:[20,230],weight:[0.4,250],shoulder:[4,90],chest:[15,200],foot:[3,45]};
export const childDimensions=[['身高','厘米'],['体重','公斤'],['肩宽','厘米'],['胸围','厘米'],['脚长','厘米']];
export const currentChildId=record=>record?.childId||'home';
// Legacy clients may omit childId; modern forms bind it to the profile they displayed.
export function childForNewRecord(profile,record,field='childId'){
 const id=currentChildId(profile);
 return typeof id==='string'&&/^[-A-Za-z0-9_]{1,100}$/.test(id)&&(!Object.hasOwn(record,field)||record[field]===id)?id:null;
}
export function childProfile(record){
 return {id:currentChildId(record),revision:record?record._rev??1:0,nickname:record?.nickname||'',birth:record?.birth||'',avatarPreset:record?.avatarPreset||'',height:record?.height||'',weight:record?.weight||'',history:Array.isArray(record?.measurements)?record.measurements:[]};
}
export function profilePatch(input,today=todayInHouse()){
 const nickname=typeof input?.nickname==='string'?input.nickname.trim():'';
 const birth=input?.birth,avatarPreset=input?.avatarPreset;
 if(!nickname||[...nickname].length>24||typeof birth!=='string'||!/^(?:19|20|21)\d\d-(?:0[1-9]|1[0-2])$/.test(birth)||birth>today.slice(0,7)||!['','toddler','whale'].includes(avatarPreset))return null;
 return {nickname,birth,avatarPreset};
}
export function measurementInput(input,today=todayInHouse()){
 if(!isoDate(input?.date)||input.date>today||typeof input?.measurementId!=='string'||!(/^[0-9a-z_-]{12,64}$/i).test(input.measurementId))return null;
 const values={};
 for(const key of measurementKeys){
  const raw=input[key];if(raw===''||raw===null||raw===undefined)continue;
  if(!['string','number'].includes(typeof raw)||!/^\d{1,3}(?:\.\d)?$/.test(String(raw)))return null;
  const value=Number(raw),[min,max]=ranges[key];if(value<min||value>max)return null;
  values[key]=value;
 }
 return Object.keys(values).length?{id:input.measurementId,date:input.date,...values}:null;
}
