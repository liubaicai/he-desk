const key=id=>'he-desk:display:'+String(id||'local');
export const normalizeDisplay=x=>({displayScale:x?.displayScale==='large'?'large':'normal',motion:x?.motion==='reduce'?'reduce':'normal'});
export function readDeviceDisplay(id,fallback){
 try {const saved=localStorage.getItem(key(id));if(saved)return normalizeDisplay(JSON.parse(saved));}catch{}
 return normalizeDisplay(fallback);
}
export function saveDeviceDisplay(id,value){
 const x=normalizeDisplay(value);
 try{localStorage.setItem(key(id),JSON.stringify(x));}catch{return false;}
 return true;
}
