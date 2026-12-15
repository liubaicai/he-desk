import {readFile} from 'node:fs/promises';

// Opt-in read-only check on the synthetic browser smoke path. Do not treat a
// first rendered state as phone, design, keyboard, modal, or flow acceptance.
export async function createLayoutAudit({command,evaluate}){
 const specs=JSON.parse(await readFile(new URL('../docs/mobile-pages.json',import.meta.url),'utf8')).pages;
 const routes=specs.flatMap(page=>page.routes.map(path=>({id:page.id,path,parts:path.split('/')})))
  .sort((a,b)=>a.path.includes(':')-b.path.includes(':'));
 const seen=new Map();
 const measure=()=>evaluate(`(()=>{
  const main=document.querySelector('main');
  const scroller=e=>{for(let p=e.parentElement;p&&p!==main;p=p.parentElement){
   if(['auto','scroll'].includes(getComputedStyle(p).overflowX)&&p.scrollWidth>p.clientWidth)return true;
  }return false;};
  const spill=[...main.querySelectorAll('a[href],button:not(:disabled),select,input:not([type=hidden]),summary')]
   .filter(e=>{const r=e.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&(r.left< -1||r.right>innerWidth+1)&&!scroller(e);})
   .map(e=>e.tagName);
  return {viewport:innerWidth,document:document.documentElement.scrollWidth,spillingControls:spill.length};
 })()`);
 return {
  async sample(path){
   const parts=path.split('?')[0].split('/');
   const page=routes.find(x=>x.parts.length===parts.length&&x.parts.every((part,i)=>part.startsWith(':')||part===parts[i]));
   if(!page||seen.has(page.id))return;
   const [width,height,y]=await evaluate('[innerWidth,innerHeight,scrollY]');
   if(width!==320&&width!==390)return;
   const next=width===320?390:320,results=[await measure()];
   try{
    await command('Emulation.setDeviceMetricsOverride',{width:next,height:next===320?720:844,deviceScaleFactor:1,mobile:true});
    results.push(await measure());
   }finally{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    if(y)await evaluate('window.scrollTo(0,'+Number(y)+');void 0');
   }
   seen.set(page.id,{id:page.id,route:page.path,results});
  },
  report(){
   const measured=[...seen.values()].filter(p=>new Set(p.results.map(x=>x.viewport)).size===2);
   return {widths:[320,390],measuredPages:measured.length,registeredPages:specs.length,
    notMeasured:specs.map(p=>p.id).filter(id=>!measured.some(m=>m.id===id)),
    overflow:measured.filter(p=>p.results.some(r=>r.document>r.viewport+1||r.spillingControls>0))};
  }
 };
}
