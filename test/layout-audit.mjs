import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';

// Opt-in read-only check on the synthetic browser smoke path. Do not treat a
// first rendered state as phone, design, keyboard, modal, or flow acceptance.
export async function createLayoutAudit({command,evaluate}){
 const specs=JSON.parse(await readFile(new URL('../docs/mobile-pages.json',import.meta.url),'utf8')).pages;
 const routes=specs.flatMap(page=>page.routes.map(path=>({id:page.id,path,parts:path.split('/')})))
  .sort((a,b)=>a.path.includes(':')-b.path.includes(':'));
 const seen=new Map();
 const scale=process.env.HE_LAYOUT_AUDIT_SCALE==='large'?'large':null;
 const picturePath=process.env.HE_LAYOUT_AUDIT_SCREENSHOTS;
 const pictureDir=picturePath?resolve(picturePath):'';
 if(pictureDir)await mkdir(pictureDir,{recursive:true});
 const captures=new Set();
 async function capture(id,width){
  if(!pictureDir||width!==390||captures.has(id))return;
  await evaluate(`(async()=>{
   const visible=[...document.images].filter(img=>{const r=img.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.left<innerWidth&&r.right>0;});
   await Promise.race([Promise.allSettled([document.fonts?.ready,...visible.map(img=>img.decode())]),new Promise(done=>setTimeout(done,220))]);
   return true;
  })()`);
  const picture=await command('Page.captureScreenshot',{format:'jpeg',quality:81});
  await writeFile(join(pictureDir,id+'-390.jpg'),Buffer.from(picture.data,'base64'));
  captures.add(id);
 }
 const measure=()=>evaluate(`(()=>{
  const main=document.querySelector('main');
  const scroller=e=>{for(let p=e.parentElement;p&&p!==main;p=p.parentElement){
   if(['auto','scroll'].includes(getComputedStyle(p).overflowX)&&p.scrollWidth>p.clientWidth)return true;
  }return false;};
  const spill=[...main.querySelectorAll('a[href],button:not(:disabled),select,input:not([type=hidden]),summary')]
   .filter(e=>{const r=e.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&(r.left< -1||r.right>innerWidth+1)&&!scroller(e);})
   .map(e=>e.tagName);
  // A small box is a review lead, not a failure: some CSS hit areas extend
  // past the box, and inline links and genuinely obscured controls are skipped.
  const hit=(e,x,y)=>e.contains(document.elementFromPoint(x,y));
  const seen=new Set(),touch=[];
  for(const e of main.querySelectorAll('button:not(:disabled),a.btn[href],header a[href],summary')){
   const r=e.getBoundingClientRect();
   if(!r.width||!r.height||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||scroller(e))continue;
   if(r.width>=44&&r.height>=44)continue;
   const x=r.x+r.width/2,y=r.y+r.height/2;
   if(!hit(e,x,y))continue;
   if([[-21,-21],[-21,21],[21,-21],[21,21]].every(([dx,dy])=>hit(e,x+dx,y+dy)))continue;
   // Selectors are diagnostic hints without recording control values or hrefs.
   const selectorHint=e.localName+(e.classList[0]?'.'+e.classList[0]:'');
   if(seen.has(selectorHint))continue;seen.add(selectorHint);
   touch.push({control:selectorHint,width:Math.floor(r.width*10)/10,height:Math.floor(r.height*10)/10});
  }
  return {viewport:innerWidth,document:document.documentElement.scrollWidth,spillingControls:spill.length,touch};
 })()`);
 return {
  async sample(path){
   const parts=path.split('?')[0].split('/');
   const page=routes.find(x=>x.parts.length===parts.length&&x.parts.every((part,i)=>part.startsWith(':')||part===parts[i]));
   if(!page||seen.has(page.id))return;
   const [width,height,y]=await evaluate('[innerWidth,innerHeight,scrollY]');
   if(width!==320&&width!==390)return;
   const rootScale=scale?await evaluate('document.documentElement.getAttribute("data-scale")'):null;
   const next=width===320?390:320,results=[];
   try{
    if(scale)await evaluate('document.documentElement.setAttribute("data-scale","large")');
    results.push(await measure());
    await capture(page.id,width);
    await command('Emulation.setDeviceMetricsOverride',{width:next,height:next===320?720:844,deviceScaleFactor:1,mobile:true});
    results.push(await measure());await capture(page.id,next);
    await command('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
    results.push(await measure());
   }finally{
    if(scale)await evaluate(rootScale===null?'document.documentElement.removeAttribute("data-scale")':
     'document.documentElement.setAttribute("data-scale",'+JSON.stringify(rootScale)+')');
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    if(y)await evaluate('window.scrollTo(0,'+Number(y)+');void 0');
   }
   seen.set(page.id,{id:page.id,route:page.path,results});
  },
  report(){
   const measured=[...seen.values()].filter(p=>new Set(p.results.map(x=>x.viewport)).size===3);
   return {widths:[320,360,390],...(scale?{scale}:{}),measuredPages:measured.length,registeredPages:specs.length,...(pictureDir?{captureWidth:390,capturedPages:[...captures].sort()}:{}),
    notMeasured:specs.map(p=>p.id).filter(id=>!measured.some(m=>m.id===id)),
    overflow:measured.filter(p=>p.results.some(r=>r.document>r.viewport+1||r.spillingControls>0))
     .map(p=>({id:p.id,route:p.route,results:p.results.map(({touch,...r})=>r)})),
    compactControlCandidates:measured.flatMap(p=>p.results.filter(r=>r.touch.length).map(r=>({id:p.id,viewport:r.viewport,controls:r.touch})))};

  }
 };
}
