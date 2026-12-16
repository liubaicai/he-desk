const key=id=>'he-desk:display:'+String(id||'local');
const fieldKey=(id,name)=>key(id)+':'+name;
export const normalizeDisplay=x=>({displayScale:x?.displayScale==='large'?'large':'normal',motion:x?.motion==='reduce'?'reduce':'normal'});

export function readDeviceDisplay(id,fallback){
 let legacy=fallback;
 try{const saved=localStorage.getItem(key(id));if(saved)legacy=JSON.parse(saved);}catch{}
 const out=normalizeDisplay(legacy);
 // Follow the device for a fresh profile, but never overwrite a saved choice.
 if(legacy?.motion!=='reduce'&&legacy?.motion!=='normal'&&
    typeof globalThis.matchMedia==='function'&&globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches)
  out.motion='reduce';
 try{
  const scale=localStorage.getItem(fieldKey(id,'displayScale')),motion=localStorage.getItem(fieldKey(id,'motion'));
  if(scale==='large'||scale==='normal')out.displayScale=scale;
  if(motion==='reduce'||motion==='normal')out.motion=motion;
 }catch{}
 return out;
}
function writeDisplayFields(id,fields){
 try{for(const [name,value] of fields)localStorage.setItem(fieldKey(id,name),value);}catch{return false;}
 return true;
}
export function saveDeviceDisplay(id,value){return writeDisplayFields(id,Object.entries(normalizeDisplay(value)));}

// Separate keys ensure concurrent tabs cannot replace each other's untouched field.
export function saveDeviceDisplayEdits(id,initial,submitted){
 const start=normalizeDisplay(initial),next=normalizeDisplay(submitted);
 return writeDisplayFields(id,Object.entries(next).filter(([name,value])=>value!==start[name]));
}
