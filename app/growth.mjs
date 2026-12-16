import {childReading} from './book-history.mjs';
import {isoDate,validMonth} from './ledger.mjs';
export const growthThemes=['语言','认知','情绪','感官','生活','艺术'];
export const observationTypes={tried:'尝试过',observed:'观察到'};
export const hasGrowthTheme=tag=>growthThemes.includes(tag);
const observationFocusParents={'自然观察':'感官'};
export const observationChoices=[...growthThemes,...Object.keys(observationFocusParents)];
export function observationTheme(value){
 if(hasGrowthTheme(value))return {tag:value};
 if(typeof value==='string'&&Object.hasOwn(observationFocusParents,value))return {tag:observationFocusParents[value],observationFocus:value};
 return null;
}
export function observationThemeChoice(row){
 const focus=observationTheme(row?.observationFocus);
 return focus?.observationFocus&&focus.tag===row?.tag?focus.observationFocus:row?.tag||'';
}
export const observationLabel=type=>Object.hasOwn(observationTypes,type)?observationTypes[type]:'家长观察';
export const growthNode=(tag,focus)=>'/growth/nodes/'+encodeURIComponent(tag)+
  (typeof focus==='string'&&Object.hasOwn(observationFocusParents,focus)&&observationFocusParents[focus]===tag?'?'+new URLSearchParams({focus}):'');
export function observationNodeFocus(params,tag){
 const focus=params.getAll('focus');
 return focus.length===1&&Object.hasOwn(observationFocusParents,focus[0])&&observationFocusParents[focus[0]]===tag?focus[0]:'';
}
export const growthNodeParams=(url,tag)=>{
 const timeline=growthTimelineReturn(url),q=timeline?timelineFilters(url.searchParams):new URLSearchParams();
 if(timeline){
  q.set('fromGrowth','timeline');
  for(const [key,value] of timelineEvidenceParams(url.searchParams))q.set(key,value);
 }
 if(hasGrowthTheme(tag))q.set('nodeId',tag);
 const focus=observationNodeFocus(url.searchParams,tag);if(focus)q.set('focus',focus);
 return q;
};
export const growthNodeReturn=url=>{
 const values=url.searchParams.getAll('nodeId');
 if(values.length!==1||!hasGrowthTheme(values[0]))return '';
 const q=growthNodeParams(url,values[0]);q.delete('nodeId');return growthNode(values[0])+(q.size?'?'+q:'');
};
export function timelineFilters(params){
 const q=new URLSearchParams();
 for(const [k,valid] of [['month',validMonth],['type',x=>['reading','observation'].includes(x)],['tag',hasGrowthTheme]]){
  const values=params.getAll(k);
  if(values.length===1&&valid(values[0]))q.set(k,values[0]);
 }
 return q;
}
export const timelinePath=params=>{
 const q=timelineFilters(params);
 return '/growth/timeline'+(q.size?'?'+q:'');
};
const timelineEvidenceKind=id=>['reading','observation'].includes(id);
const timelineEvidenceId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(id);
export const timelineAnchor=(kind,id)=>timelineEvidenceKind(kind)&&timelineEvidenceId(id)?'growth-'+kind+'-'+id:'';
export const timelineEvidenceParams=params=>{
 const q=new URLSearchParams(),k=params.getAll('evidenceKind'),id=params.getAll('evidenceId');
 if(k.length===1&&id.length===1&&timelineAnchor(k[0],id[0])){q.set('evidenceKind',k[0]);q.set('evidenceId',id[0]);}
 return q;
};
export const growthTimelineReturn=url=>{
 const values=url.searchParams.getAll('fromGrowth');
 if(values.length!==1||values[0]!=='timeline')return '';
 const q=timelineEvidenceParams(url.searchParams),focus=timelineAnchor(q.get('evidenceKind'),q.get('evidenceId'));
 return timelinePath(url.searchParams)+(focus?'#'+focus:'');
};
// The fixed tree link is a source marker, not a user-provided return URL.
export const growthTreeReturn=url=>{
 const from=url.searchParams.getAll('fromGrowth');
 return from.length===1&&from[0]==='tree'?'/growth':'';
};
export const growthBack=url=>growthNodeReturn(url)||growthTimelineReturn(url)||growthTreeReturn(url)||timelinePath(url.searchParams);
export function timelineGroups(events,query,canObserve){
 const q=timelineFilters(query),type=q.get('type'),month=q.get('month'),tag=q.get('tag');
 const groups=new Map();
 for(const e of [...events].sort(evidenceDate)){
  const key=isoDate(e.date)?e.date.slice(0,7):'';
  if((e.kind!=='reading'&&!canObserve)||(type&&e.kind!==type)||(month&&month!==key)||(tag&&e.tag!==tag))continue;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(e);
 }
 return [...groups];
}
export function observationOutsideTimeline(row,params){
 return !!row&&!timelineGroups([{...row,kind:'observation'}],params,true).length;
}
export function sameDayObservationOrdinals(events){
 const rows=events.filter(e=>e.kind==='observation'&&isoDate(e.date)&&e.name);
 const key=e=>JSON.stringify([e.date,e.name,observationThemeChoice(e),e.evidence||'']);
 const counts=new Map(),seen=new Map(),out=new Map();
 for(const e of rows){const k=key(e);counts.set(k,(counts.get(k)||0)+1);}
 for(const e of rows){
  const k=key(e);if(counts.get(k)<2)continue;
  const n=(seen.get(k)||0)+1;seen.set(k,n);out.set(e.id,n);
 }
 return out;
}
export const evidenceDate=(a,b)=>(isoDate(b.date)?b.date:'').localeCompare(isoDate(a.date)?a.date:'')||String(a.id).localeCompare(String(b.id));
export function readingGrowthTheme(row,book){
 if(Object.hasOwn(row,'growthTheme'))return row.growthTheme;
 if(Object.hasOwn(row,'tag'))return row.tag;
 return book?.tag||'';
}
export function growthEvidence(reading,observations,books=[],childId){
 const byBook=new Map(books.map(b=>[b.id,b]));
 const events=[...childReading(reading,childId).map(r=>{
  const choice=readingGrowthTheme(r,byBook.get(r.bookId)),theme=observationTheme(choice);
  return {...r,kind:'reading',tag:theme?.tag||'',growthFocus:theme?.observationFocus||''};
 }),...childReading(observations,childId).map(o=>({...o,kind:'observation'}))].sort(evidenceDate);
 const nodes=growthThemes.map(tag=>{
  const sources=events.filter(x=>x.tag===tag);
  const read=sources.filter(x=>x.kind==='reading'),observed=sources.filter(x=>x.kind==='observation');
  const labels=[...(read.length?['接触过']:[]),...(observed.some(x=>x.evidence==='tried')?['尝试过']:[]),
   ...(observed.some(x=>x.evidence!=='tried')?['家长观察']:[])];
  return {tag,read,observed,sources,labels,active:!!sources.length};
 });
 return {events,nodes,activeCount:nodes.filter(x=>x.active).length,readingCount:events.filter(x=>x.kind==='reading').length,observationCount:events.filter(x=>x.kind==='observation').length};
}
