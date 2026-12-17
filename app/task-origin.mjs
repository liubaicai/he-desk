import {assetBack} from './asset-origin.mjs';
import {privacyOriginPath} from './settings-origin.mjs';

export const taskStatusFilters=['','active','queued','running','needs_review','failed','done','succeeded','cancelled','cancel_requested'];
export const taskTypeFilters=['','photo-check','template-input','garment-ai'];
export const safeTaskChoice=(all,s)=>all.includes(s)?s:'';
export function homePendingBack(params){
 const origins=params.getAll('fromToday');
 return origins.length===1&&origins[0]==='pending'?'/today#today-pending':'';
}
export function taskListURL(u){
 const q=new URLSearchParams(),status=safeTaskChoice(taskStatusFilters,u.searchParams.get('status')),type=safeTaskChoice(taskTypeFilters,u.searchParams.get('type'));
 if(status)q.set('status',status);if(type)q.set('type',type);
 const from=assetBack(u.searchParams);if(from)q.set('assetFrom',from);else if(privacyOriginPath(u.searchParams))q.set('fromPrivacy','1');else if(homePendingBack(u.searchParams))q.set('fromToday','pending');
 return '/tasks'+(q.size?'?'+q:'');
}
export function taskIntakeReturn(params){
 const vals=params.getAll('captureTasks');
 if(vals.length!==1||vals[0].length>1500||!/^\/tasks(?:\?[^#]*)?$/.test(vals[0]))return '';
 return taskListURL(new URL(vals[0],'https://local.invalid'));
}
