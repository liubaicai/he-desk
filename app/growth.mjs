import {childReading} from './book-history.mjs';
import {isoDate} from './ledger.mjs';
export const growthThemes=['语言','认知','情绪','感官','生活','艺术'];
export const observationTypes={tried:'尝试过',observed:'观察到'};
export const hasGrowthTheme=tag=>growthThemes.includes(tag);
export const observationLabel=type=>Object.hasOwn(observationTypes,type)?observationTypes[type]:'家长观察';
export const growthNode=tag=>'/growth/nodes/'+encodeURIComponent(tag);
export const growthNodeReturn=url=>{
 const values=url.searchParams.getAll('nodeId');
 return values.length===1&&hasGrowthTheme(values[0])?growthNode(values[0]):'';
};
export const growthBack=url=>{
 const node=growthNodeReturn(url);
 if(node)return node;
 const q=new URLSearchParams();
 for(const k of ['month','type','tag']){
  const x=url.searchParams.get(k);
  if(k==='month'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x)||k==='type'&&['reading','observation'].includes(x)||k==='tag'&&hasGrowthTheme(x))q.set(k,x);
 }
 return '/growth/timeline'+(q.size?'?'+q:'');
};
export const evidenceDate=(a,b)=>(isoDate(b.date)?b.date:'').localeCompare(isoDate(a.date)?a.date:'')||String(a.id).localeCompare(String(b.id));
export function growthEvidence(reading,observations,books=[],childId){
 const byBook=new Map(books.map(b=>[b.id,b]));
 const events=[...childReading(reading,childId).map(r=>({...r,kind:'reading',
   tag:Object.hasOwn(r,'growthTheme')?r.growthTheme:Object.hasOwn(r,'tag')?r.tag:byBook.get(r.bookId)?.tag||''})),
  ...childReading(observations,childId).map(o=>({...o,kind:'observation'}))].sort(evidenceDate);
 const nodes=growthThemes.map(tag=>{
  const sources=events.filter(x=>x.tag===tag);
  const read=sources.filter(x=>x.kind==='reading'),observed=sources.filter(x=>x.kind==='observation');
  const labels=[...(read.length?['接触过']:[]),...(observed.some(x=>x.evidence==='tried')?['尝试过']:[]),
   ...(observed.some(x=>x.evidence!=='tried')?['家长观察']:[])];
  return {tag,read,observed,sources,labels,active:!!sources.length};
 });
 return {events,nodes,activeCount:nodes.filter(x=>x.active).length,readingCount:events.filter(x=>x.kind==='reading').length,observationCount:events.filter(x=>x.kind==='observation').length};
}
