export const growthThemes=['语言','认知','情绪','感官','生活','艺术'];
export const observationTypes={tried:'尝试过',observed:'观察到'};
export const hasGrowthTheme=tag=>growthThemes.includes(tag);
export const observationLabel=type=>Object.hasOwn(observationTypes,type)?observationTypes[type]:'家长观察';
export const growthNode=tag=>'/growth/nodes/'+encodeURIComponent(tag);
export const growthBack=url=>{
 const node=url.searchParams.get('nodeId');
 if(hasGrowthTheme(node))return growthNode(node);
 const q=new URLSearchParams();
 for(const k of ['month','type','tag']){
  const x=url.searchParams.get(k);
  if(k==='month'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x)||k==='type'&&['reading','observation'].includes(x)||k==='tag'&&hasGrowthTheme(x))q.set(k,x);
 }
 return '/growth/timeline'+(q.size?'?'+q:'');
};
export const evidenceDate=(a,b)=>String(b.date||'').localeCompare(String(a.date||''));
export function growthEvidence(reading,observations,books=[]){
 const byBook=new Map(books.map(b=>[b.id,b]));
 const events=[...reading.map(r=>({...r,kind:'reading',tag:Object.hasOwn(r,'growthTheme')?r.growthTheme:r.tag||byBook.get(r.bookId)?.tag||''})),
  ...observations.map(o=>({...o,kind:'observation'}))].sort(evidenceDate);
 const nodes=growthThemes.map(tag=>{
  const sources=events.filter(x=>x.tag===tag);
  const read=sources.filter(x=>x.kind==='reading'),observed=sources.filter(x=>x.kind==='observation');
  const labels=[...(read.length?['接触过']:[]),...(observed.some(x=>x.evidence==='tried')?['尝试过']:[]),
   ...(observed.some(x=>x.evidence!=='tried')?['家长观察']:[])];
  return {tag,read,observed,labels,active:!!sources.length};
 });
 return {events,nodes,activeCount:nodes.filter(x=>x.active).length,readingCount:reading.length,observationCount:observations.length};
}
