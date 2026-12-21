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
 const rows=Array.from(left.keys()).filter(y=>right[y]-left[y]>w*.2);
 const cols=Array.from(top.keys()).filter(x=>bottom[x]-top[x]>h*.09);
 if(rows.length<h*.4||cols.length<w*.65)return null;
 const hem=rows.slice(Math.floor(rows.length*.81),Math.floor(rows.length*.94));
 const l=median(hem.map(y=>left[y])),r=median(hem.map(y=>right[y]));
 const start=cols[0],end=cols.at(-1);
 if(r-l<w*.22||l-start<w*.08||end-r<w*.08)return null;
 const atlas=document.createElement('canvas');atlas.width=1024;atlas.height=512;
 const out=atlas.getContext('2d');
 // Follow the garment mask along each column. This removes empty space
 // above sloping shoulders and below sleeves without painting over prints.
 function strip(x){
  x=Math.round(x);
  if(bottom[x]-top[x]<h*.09)x=cols.reduce((best,i)=>Math.abs(i-x)<Math.abs(best-x)?i:best);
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

// The rig stores the sleeves and torso in the same indexed primitive.
// Split by connected triangles, not by X, since the shoulders overlap.
function panelUV(geometry){
 if(geometry.hasAttribute('panelUv'))return;
 const pos=geometry.attributes.position,index=geometry.index.array;
 const parent=Int32Array.from({length:pos.count},(_,i)=>i);
 function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
 for(let i=0;i<index.length;i+=3){
  const first=root(index[i]);parent[root(index[i+1])]=first;parent[root(index[i+2])]=first;
 }
 const groups=new Map(),uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
 for(let i=0;i<pos.count;i++){
  const k=root(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);
 }
 for(const group of groups.values()){
  const xs=group.map(i=>pos.getX(i)),ys=group.map(i=>pos.getY(i));
  const side=Math.min(...xs)>0?1:Math.max(...xs)<0?-1:0;
  const collar=!side&&Math.max(...ys)-Math.min(...ys)<.08;
  // Project along and across the angled upper arm in bind space.
  const u=xs.map((x,i)=>side?x-.4*side*ys[i]:x);
  const v=ys.map((y,i)=>side?.4*side*xs[i]-y:-y);
  const x0=Math.min(...u),y0=Math.min(...v),width=Math.max(...u)-x0,height=Math.max(...v)-y0;
  group.forEach((id,i)=>{
   const x=(u[i]-x0)/(width||1),y=(v[i]-y0)/(height||1);
   uv.setXY(id,side?(side<0?.01:.76)+.23*x:collar?.40+.20*x:.26+.48*x,collar?.01+.085*y:.01+.98*y);
  });
 }
 geometry.setAttribute('panelUv',uv);
}

async function loadPhoto(url,signal,panels){
 const response=await fetch(url,{mode:'same-origin',redirect:'error',cache:'no-store',signal});
 if(!response.ok||!/^image\/png(?:;|$)/i.test(response.headers.get('content-type')))throw Error('衣物贴图下载失败');
 const image=await createImageBitmap(await response.blob());
 let atlas;
 try{atlas=panels&&tailor(image);}catch(e){image.close();throw e;}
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
   shader.vertexShader=`${panels?'attribute vec2 panelUv; varying vec2 panelCoord;':''}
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
    ${panels?'varying vec2 panelCoord;':''}
   varying vec3 photoCoord;
   `+shader.fragmentShader.replace('#include <map_fragment>',`
    vec4 frontSample = texture2D(photoFront,${front.userData.panels?'panelCoord':'photoCoord.xy'});
    vec2 backCoord = ${back.userData.panels?'panelCoord':'photoCoord.xy'};
    vec4 backSample = texture2D(photoBack,vec2(1.0-backCoord.x,backCoord.y));
    vec3 frontColor = mix(diffuseColor.rgb,frontSample.rgb,frontSample.a);
    vec3 backColor = mix(diffuseColor.rgb,backSample.rgb,backSample.a);
    diffuseColor.rgb = mix(backColor,frontColor,smoothstep(-0.07,0.07,photoCoord.z));`);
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
  const panels=['puffer','long-sleeve','short-sleeve','cardigan'].includes(model.template)&&parts.every(p=>p.geometry.index);
  const results=await Promise.allSettled(['front','back'].map(side=>loadPhoto(root+side,signal,panels)));
  for(const result of results)if(result.status==='fulfilled')resources.push(result.value);
  const failure=results.find(x=>x.status==='rejected');
  if(failure)throw failure.reason;
  signal.throwIfAborted();
  const [front,back]=resources;
  const bounds=fabricBounds(parts,spec);
  const materials=parts.map(({material,geometry})=>{
   const clone=m=>{
    if(bounds.names.has(m.name)&&(front.userData.panels||back.userData.panels))panelUV(geometry);
    const next=project(m,model.color,bounds,spec.slot,fit,front,back);
    if(model.template==='puffer'&&m.name==='Ecru'&&front.userData.panels)next.visible=false;
    resources.push(next);return next;
   };
   return Array.isArray(material)?material.map(clone):clone(material);
  });
  return {materials,dispose};
 }catch(error){dispose();throw error;}
}
