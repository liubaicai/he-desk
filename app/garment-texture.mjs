import * as T from 'three';
import {garmentFit,textureRoot} from './model-spec.mjs';

// The centre half of this private atlas holds the torso. The two outer
// quarters hold the sleeves, with their cuffs pointing down. The original
// transparent PNG remains unchanged for the wardrobe and review page.
function tailor(image){
 const canvas=document.createElement('canvas'),w=canvas.width=image.width,h=canvas.height=image.height;
 const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
 const pixels=ctx.getImageData(0,0,w,h).data;
 const top=new Int32Array(w).fill(h),bottom=new Int32Array(w).fill(-1);
 const left=new Int32Array(h).fill(w),right=new Int32Array(h).fill(-1);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[4*(y*w+x)+3]>160){
  top[x]=Math.min(top[x],y);bottom[x]=y;left[y]=Math.min(left[y],x);right[y]=x;
 }
 const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
 const rows=Array.from(left.keys()).filter(y=>right[y]-left[y]>w*.16);
 const cols=Array.from(top.keys()).filter(x=>bottom[x]-top[x]>h*.05);
 if(rows.length<Math.max(10,h*.25)||cols.length<w*.35)return null;
 const hem=rows.slice(Math.floor(rows.length*.81),Math.floor(rows.length*.94));
 const l=median(hem.map(y=>left[y])),r=median(hem.map(y=>right[y]));
 const start=cols[0],end=cols.at(-1);
 const span=end-start,mid=Math.round((start+end)/2);
 const horizontal=r-l>span*.22&&l-start>span*.08&&end-r>span*.08;
 if(!horizontal&&rows.every(y=>left[y]===start&&right[y]===end))return null;
 const atlas=document.createElement('canvas');atlas.width=1024;atlas.height=512;
 const out=atlas.getContext('2d');
 if(!horizontal){
  // Cuffs can touch the hem. Follow the central run and the two outer runs
  // separately. Where the arm meets the body, continue the lower side seam.
  const solid=(x,y)=>pixels[4*(y*w+x)+3]>160;
  const body=[],seams=[];
  for(const y of rows){
   if(!solid(mid,y))continue;
   let a=mid,b=mid;
   while(a>0&&solid(a-1,y))a--;
   while(b<w-1&&solid(b+1,y))b++;
   if(mid-a<span*.07||b-mid<span*.07)continue;
   body.push({y,a,b});
   if(y>rows[0]+rows.length*.5){
    if(a-left[y]>span*.05)seams.push(mid-a);
    if(right[y]-b>span*.05)seams.push(b-mid);
   }
  }
  if(body.length<rows.length*.55||!body.some(({a,b})=>Math.min(mid-a,b-mid)>span*.14))return null;
  const half=Math.min(span*.39,Math.max(span*.19,seams.length?median(seams):span*.30));
  const arms=[[],[]];
  for(const row of body){
   const {y}=row;
   for(const dir of [-1,1]){
    const outer=dir<0?left[y]:right[y],edge=dir<0?row.a:row.b;
    if((outer-mid)*dir<=half+span*.035)continue;
    let inner=outer;
    while((inner-edge)*dir>0&&solid(inner-dir,y))inner-=dir;
    if(inner===edge){
     inner=Math.round(mid+dir*half);
     if(dir<0)row.a=inner;else row.b=inner;
    }
    if(Math.abs(inner-outer)<span*.02)continue;
    arms[dir<0?0:1].push({y,a:Math.min(inner,outer),b:Math.max(inner,outer)});
   }
  }
  // Keep the centre line vertical even if the two sides are asymmetric.
  const data=out.createImageData(1024,512),src=new Uint32Array(pixels.buffer),dst=new Uint32Array(data.data.buffer);
  function paint(lines,offset,width){
   for(let y=0;y<512;y++){
    const row=lines[Math.round((lines.length-1)*(.01+.98*y/511))];
    for(let x=0;x<width;x++){
     const t=.02+.96*x/(width-1);
     const u=lines!==body?row.a+t*(row.b-row.a):mid+(2*t-1)*(t<.5?mid-row.a:row.b-mid);
     dst[y*1024+offset+x]=src[row.y*w+Math.round(u)]|0xff000000;
    }
   }
  }
  paint(body,256,512);
  for(const [i,arm] of arms.entries()){
   // Start at the first broad shoulder row. Keep narrow cuffs intact.
   const first=arm.findIndex(({a,b})=>b-a>=span*.09);
   if(first>0&&first<=arm.length/3)arm.splice(0,first);
   paint(arm.length?arm:body,i*768,256);
  }
  out.putImageData(data,0,0);
  return atlas;
 }
 // Follow the garment mask along each column. This removes empty space
 // above sloping shoulders and below sleeves without painting over prints.
 function strip(x){
  x=Math.round(x);
   if(bottom[x]-top[x]<h*.05)x=cols.reduce((best,i)=>Math.abs(i-x)<Math.abs(best-x)?i:best);
  const inset=Math.max(1,Math.round((bottom[x]-top[x])*.025));
  return [x,top[x]+inset,1,Math.max(1,bottom[x]-top[x]+1-2*inset)];
 }
 for(let i=0;i<512;i++){
  const t=i/511;
  out.drawImage(image,...strip(l+(r-l)*(.045+.91*t)),256+i,0,1,512);
  for(const side of [-1,1]){
   const seam=side<0?l:r,cuff=side<0?start:end;
   out.setTransform(0,1,-side,0,side<0?0:1024,i);
   out.drawImage(image,...strip(seam+(cuff-seam)*(.06+.89*t)),0,0,1,256);
   out.resetTransform();
  }
 }
 return atlas;
}

// Pack each photo independently. The seat ends at the same height on both
// atlases, with the two legs below it in separate half-width strips.
function trouserAtlas(image,split){
 const canvas=document.createElement('canvas'),w=canvas.width=image.width,h=canvas.height=image.height;
 const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
 const pixels=ctx.getImageData(0,0,w,h).data,lines=[];
 for(let y=0;y<h;y++){
  const runs=[];
  for(let x=0;x<w;){
   if(pixels[4*(y*w+x)+3]<=160){x++;continue;}
   const a=x++;
   while(x<w&&pixels[4*(y*w+x)+3]>160)x++;
   if(x-a>=Math.max(3,w>>5))runs.push({a,b:x-1,y});
  }
  if(runs.length)lines.push(runs.sort((l,r)=>(r.b-r.a)-(l.b-l.a)).slice(0,2).sort((l,r)=>l.a-r.a));
 }
 if(lines.length<16)return null;
 const span=Math.max(...lines.map(r=>r.at(-1).b-r[0].a));
 const rows=lines.filter(r=>r.at(-1).b-r[0].a>=span*.18);
 const paired=r=>r.length===2&&r.every(({a,b})=>b-a>=span*.1);
 const widest=r=>r.length===1||r[0].b-r[0].a>=r[1].b-r[1].a?r[0]:r[1];
 let crotch=Math.round(rows.length*split);
 for(let i=Math.floor(rows.length/6);i<rows.length-2;i++){
  if(paired(rows[i])&&paired(rows[i+1])&&paired(rows[i+2])){crotch=i;break;}
 }
 const seat=rows.slice(0,crotch).map(widest).filter(({a,b})=>b-a>=span*.48);
 if(seat.length<3)return null;
 const mid=Math.floor((seat.at(-1).a+seat.at(-1).b)/2),legs=[[],[]];
 for(const r of rows.slice(crotch)){
  if(paired(r)){legs[0].push(r[0]);legs[1].push(r[1]);continue;}
  const run=widest(r);
  if(Math.min(mid-run.a,run.b-mid)>span*.1){
   legs[0].push({...run,b:mid});legs[1].push({...run,a:mid});
  }else legs[run.a+run.b<2*mid?0:1].push(run);
 }
 if(legs.some(r=>r.length<2))return null;
 canvas.width=512;canvas.height=1024;
 const data=ctx.createImageData(512,1024),src=new Uint32Array(pixels.buffer),dst=new Uint32Array(data.data.buffer);
 function paint(lines,x0,y0,width,height){
  for(let y=0;y<height;y++){
   const row=lines[Math.round((lines.length-1)*y/(height-1))];
   for(let x=0;x<width;x++)dst[(y+y0)*512+x0+x]=src[row.y*w+row.a+Math.round((row.b-row.a)*x/(width-1))]|0xff000000;
  }
 }
 const cut=Math.round(split*1024);
 paint(seat,0,0,512,cut);
 legs.forEach((leg,i)=>paint(leg,i*256,cut,256,1024-cut));
 ctx.putImageData(data,0,0);return canvas;
}

// The rig stores the sleeves and torso in the same indexed primitive.
// Split by connected triangles, not by X, since the shoulders overlap.
function panelUV(geometry,name,bounds,split){
 if(geometry.hasAttribute('panelUv'))return;
 const pos=geometry.attributes.position,index=geometry.index.array;
 const parent=Int32Array.from({length:pos.count},(_,i)=>i);
 function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
 for(let i=0;i<index.length;i+=3){
  const first=root(index[i]);parent[root(index[i+1])]=first;parent[root(index[i+2])]=first;
 }
 const groups=new Map(),uv=new T.BufferAttribute(new Float32Array(pos.count*3),3);
 for(let i=0;i<pos.count;i++){
  const k=root(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);
 }
 for(const group of groups.values()){
  const xs=group.map(i=>pos.getX(i)),ys=group.map(i=>pos.getY(i));
  if(split){
   // Thighs can cross X=0. Identify each tube by its centre, then ease
   // from the shared seat projection into the separate leg at the crotch.
   const center=(Math.min(...xs)+Math.max(...xs))*.5;
   const side=Math.abs(center)<.01?0:Math.sign(center);
   for(const id of group){
    const u=geometry.attributes.uv.getX(id),arc=u<.25?-4*u:u<.75?4*u-2:4-4*u;
    const y=(bounds.origin.y-pos.getY(id))/bounds.size.y;
    const x=.5+.48*Math.atan2(pos.getX(id),Math.abs(pos.getZ(id)))*2/Math.PI;
    const t=side?T.MathUtils.smoothstep(y,split*.6,split):0;
    uv.setXYZ(id,T.MathUtils.lerp(x,.5+side*.25+arc*.24,t),T.MathUtils.clamp(y,.006,.994),1-4*Math.abs(u-.5));
   }
   continue;
  }
  const side=Math.min(...xs)>0?1:Math.max(...xs)<0?-1:0;
  const collar=!side&&Math.max(...ys)-Math.min(...ys)<.08;
  // Atelier's U runs around each tube, V follows its length. Fold at the
  // two side seams; use the local half-turn to pick the photo even on a bent arm.
  const forward=!side&&!collar&&(name==='Dune'||name==='Cables');
  for(const id of group){
   if(name==='Garter'||name==='Pocket'){
    uv.setXYZ(id,.5+.49*Math.atan2(pos.getX(id),pos.getZ(id))/Math.PI,(.73-pos.getY(id))/.35,1);
    continue;
   }
   const u=geometry.attributes.uv.getX(id),v=geometry.attributes.uv.getY(id);
   const arc=u<.25?4*u:u<.75?2-4*u:4*u-4;
   // The outer arm is at U=.75 (arc=-1). Keep the darker underarm at U=.25.
   const x=arc*(side?-side:forward?1:-1),z=(4*Math.abs(u-.5)-1)*(forward?1:-1);
   const y=collar?.008+.125*v:forward&&name==='Dune'?.115+.877*v:.008+.984*v;
   uv.setXYZ(id,side?.5+side*.375+x*.119:.5+x*.244,y,z);
  }
 }
 geometry.setAttribute('panelUv',uv);
}

async function loadPhoto(url,signal,panels,split){
 const response=await fetch(url,{mode:'same-origin',redirect:'error',cache:'no-store',signal});
 if(!response.ok||!/^image\/png(?:;|$)/i.test(response.headers.get('content-type')))throw Error('衣物贴图下载失败');
 const image=await createImageBitmap(await response.blob());
 let atlas;
 try{atlas=split?trouserAtlas(image,split):panels&&tailor(image);}catch(e){image.close();throw e;}
 const texture=new T.Texture(atlas||image);
 texture.userData.panels=!!atlas;
 texture.colorSpace=T.SRGBColorSpace;
 texture.flipY=false; // Bitmap origin and projection both start at the top left.
 texture.needsUpdate=true;
 texture.addEventListener('dispose',()=>image.close());
 return texture;
}

// All atelier meshes share bind coordinates. Include sleeves and pockets in
// one projection, excluding separate buttons, collars, soles and other trim.
export function fabricBounds(meshes,spec){
 const names=new Set([spec.fabric,...spec.fabricParts??[]]);
 const box=new T.Box3();
 for(const mesh of meshes){
  if(![mesh.material].flat().some(mat=>names.has(mat.name)))continue;
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  box.union(mesh.geometry.boundingBox);
 }
 const size=box.getSize(new T.Vector3());
 if(!(size.x>0&&size.y>0&&size.z>0))throw Error('衣物缺少有效的布料范围');
 return {names,origin:new T.Vector3(box.min.x,box.max.y,box.getCenter(new T.Vector3()).z),size};
}

// Move trim with the fabric. Keep shoulders, waist, hat band and soles fixed.
// Attenuate changes near cuffs and allow only outward growth at snug joints.
function fitShader(slot){
 // A single photographed sock and a side-by-side pair have unrelated aspect
 // ratios. Keep both knitted tubes registered to the calves and shoes.
 if(slot==='socks')return '';
 if(slot==='dress')return `
  float skirt = smoothstep(0.45,1.0,photoCoord.y);
  transformed.x *= 1.0 + photoFit.x*0.5*skirt;
  transformed.y -= photoFit.y*photoSize.y*0.32*skirt;`;
 if(slot==='headwear')return `
  float crown = smoothstep(0.1,0.85,1.0-photoCoord.y);
  transformed.x *= 1.0 + max(0.0,photoFit.x)*0.36*crown;
  transformed.y += max(0.0,photoFit.y)*photoSize.y*0.48*crown;`;
 if(slot==='shoes')return `
  transformed.x += (position.x-sign(position.x)*0.065)*photoFit.x*0.32;
  transformed.z += (position.z+0.045)*photoFit.y*0.24;`;
 if(slot==='bottom')return `
  float hem = smoothstep(0.18,0.95,photoCoord.y);
  float leg = photoSize.y > 0.35 ? sign(position.x)*0.064 : 0.0;
  transformed.x += (position.x-leg)*photoFit.x*hem*(leg==0.0 ? 0.78 : 0.3);
  transformed.y -= photoFit.y*photoSize.y*hem*(leg==0.0 ? 0.72 : 0.26);`;
 return `
  float torso = 1.0-smoothstep(0.136,0.20,abs(position.x));
  float drape = smoothstep(0.08,0.74,photoCoord.y)*torso;
  transformed.x *= 1.0 + photoFit.x*0.45*drape;
  transformed.y -= photoFit.y*photoSize.y*0.44*drape*photoCoord.y;`;
}

function project(original,color,bounds,slot,fit,front,back){
 const mat=original.clone(),fabric=bounds.names.has(mat.name);
 if(fabric){
  // The GLBs bake their original print into both colour and emission.
  mat.map=null;mat.emissiveMap=null;mat.emissive.set(0);mat.color.set(color);
 }
 const panels=fabric&&(front.userData.panels||back.userData.panels);
 mat.customProgramCacheKey=()=>`garment-photo-2-${slot}-${fabric}-${front.userData.panels}-${back.userData.panels}`;
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   photoOrigin:{value:bounds.origin},photoSize:{value:bounds.size},
   photoFit:{value:new T.Vector2(fit.width-1,fit.length-1)},
   photoFront:{value:front},photoBack:{value:back}
  });
   shader.vertexShader=`${panels?'attribute vec3 panelUv; varying vec3 panelCoord;':''}
   uniform vec3 photoOrigin,photoSize;
   uniform vec2 photoFit;
   varying vec3 photoCoord;
   `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    photoCoord = (position-photoOrigin)/photoSize;
    photoCoord.y = -photoCoord.y;
    ${panels?'panelCoord = panelUv;':''}
    ${fitShader(slot)}`);
  // +Z faces the viewer. Reverse X for a photograph taken from behind.
  // Transparent cutout pixels reveal the chosen fabric colour, never skin.
   if(fabric)shader.fragmentShader=`uniform sampler2D photoFront,photoBack;
    ${panels?'varying vec3 panelCoord;':''}
   varying vec3 photoCoord;
   `+shader.fragmentShader.replace('#include <map_fragment>',`
    vec4 frontSample = texture2D(photoFront,${front.userData.panels?'panelCoord.xy':'photoCoord.xy'});
    vec2 backCoord = ${back.userData.panels?'panelCoord.xy':'photoCoord.xy'};
    vec4 backSample = texture2D(photoBack,vec2(1.0-backCoord.x,backCoord.y));
    vec3 frontColor = mix(diffuseColor.rgb,frontSample.rgb,frontSample.a);
    vec3 backColor = mix(diffuseColor.rgb,backSample.rgb,backSample.a);
    diffuseColor.rgb = mix(backColor,frontColor,smoothstep(-0.07,0.07,${panels?'panelCoord.z':'photoCoord.z'}));`);
 };
 return mat;
}

// Prepare privately so a missing side or a superseded change cannot alter
// any live material. Only the stage owns and disposes the original GLB maps.
export async function preparePhoto(model,parts,spec,signal){
 const root=textureRoot(model.garment,model.version),fit=garmentFit(model.fit);
 const resources=[];
 const dispose=()=>{for(const resource of resources.splice(0))resource.dispose();};
 try{
  const indexed=parts.every(p=>p.geometry.index);
  const panels=indexed&&['puffer','long-sleeve','short-sleeve','cardigan'].includes(model.template);
  const split=indexed&&(model.template==='trousers'?.45:model.template==='shorts'?.86:null);
  const results=await Promise.allSettled(['front','back'].map(side=>loadPhoto(root+side,signal,panels,split)));
  for(const result of results)if(result.status==='fulfilled')resources.push(result.value);
  const failure=results.find(x=>x.status==='rejected');
  if(failure)throw failure.reason;
  signal.throwIfAborted();
  const [front,back]=resources;
  const bounds=fabricBounds(parts,spec);
  const materials=parts.map(({material,geometry})=>{
   const clone=m=>{
    if(bounds.names.has(m.name)&&(front.userData.panels||back.userData.panels))panelUV(geometry,m.name,bounds,split);
    const next=project(m,model.color,bounds,spec.slot,fit,front,back);
    if(model.template==='puffer'&&m.name==='Ecru'&&front.userData.panels)next.visible=false;
    resources.push(next);return next;
   };
   return Array.isArray(material)?material.map(clone):clone(material);
  });
  return {materials,dispose};
 }catch(error){dispose();throw error;}
}
