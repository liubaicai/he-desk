const slots=['photo','back','label','copyrightPhoto','tocPhoto','boxPhoto'];

// A persisted preview belongs to a record only in its documented photo slots.
export function mapRecordPhotos(kind,row,visit){
 if(!row||typeof row!=='object'||Array.isArray(row))return row;
 const mapFields=(object,keys,parent)=>{
  if(!object||typeof object!=='object'||Array.isArray(object))return object;
  let next=object;
  for(const key of keys){
   if(typeof object[key]!=='string')continue;
   const value=visit(object[key],key,parent);
   if(value!==object[key]){
    if(next===object)next={...object};
    next[key]=value;
   }
  }
  return next;
 };
 let next=mapFields(row,slots,'record');
 if(['outfits','wear'].includes(kind)&&Array.isArray(row.items)){
  const items=row.items.map(item=>mapFields(item,slots,'snapshot'));
  if(items.some((item,index)=>item!==row.items[index]))next={...next,items};
 }
 if(kind==='drafts'&&row.kind==='books'){
  next=mapFields(next,['bookOriginal'],'record');
  const editionSelection=mapFields(row.editionSelection,['cover'],'edition');
  if(editionSelection!==row.editionSelection)next={...next,editionSelection};
 }
 return next;
}
