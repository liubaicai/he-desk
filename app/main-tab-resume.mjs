// Session-memory only, never localStorage. Do not retain subpage queries or tokens.
const fields=Object.freeze({
 '/today':['pick'],
 '/wardrobe':['q','category','season','fit','care','size','sort','bay','wearable','page'],
 '/bookshelf':['q','tag','theme','format','readingStatus','inventoryStatus','status','sort','page'],
 '/growth':[],
 '/spending':['period','month','year','category']
});
export function mainTabScope(session,childId='home'){
 const a=session?.account;
 if(session?.mode==='local')return JSON.stringify(['local',childId]);
 return a?.id&&a?.home?JSON.stringify(['mail',a.id,a.home,a.role,childId]):'';
}
export function mainTabURL(url){
 const path=url?.pathname;
 if(!Object.hasOwn(fields,path))return null;
 const query=new URLSearchParams();
 for(const field of fields[path]){
  const values=url.searchParams.getAll(field);
  for(const v of values.slice(0,field==='pick'?6:1))if(v&&v.length<=140)query.append(field,v);
 }
 const hash=path==='/today'&&url.hash==='#today-outfit'?url.hash:'';
 return path+(query.size?'?'+query:'')+hash;
}
export function createMainTabResume(){
 let scope='';
 const views=new Map();
 return {
  use(key){if(key!==scope){views.clear();scope=key;}return !!scope;},
  remember(url,scrollY){
   if(!scope)return;
   const href=mainTabURL(url);if(href==null)return;
   views.set(url.pathname,{href,y:Number.isFinite(scrollY)?Math.min(100000,Math.max(0,Math.round(scrollY))):0});
  },
  recalled(path){return scope?views.get(path):undefined;}
 };
}
