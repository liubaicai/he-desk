import * as T from 'three';
import {garmentFit,textureRoot} from './model-spec.mjs';

async function loadPhoto(url,signal){
 const response=await fetch(url,{mode:'same-origin',redirect:'error',cache:'no-store',signal});
 if(!response.ok||!/^image\/png(?:;|$)/i.test(response.headers.get('content-type')))throw Error('衣物贴图下载失败');
 const image=await createImageBitmap(await response.blob());
 const texture=new T.Texture(image);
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
 mat.customProgramCacheKey=()=>`garment-photo-1-${slot}-${fabric}`;
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   photoOrigin:{value:bounds.origin},photoSize:{value:bounds.size},
   photoFit:{value:new T.Vector2(fit.width-1,fit.length-1)},
   photoFront:{value:front},photoBack:{value:back}
  });
  shader.vertexShader=`uniform vec3 photoOrigin,photoSize;
   uniform vec2 photoFit;
   varying vec3 photoCoord;
   `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    photoCoord = (position-photoOrigin)/photoSize;
    photoCoord.y = -photoCoord.y;
    ${fitShader(slot)}`);
  // +Z faces the viewer. Reverse X for a photograph taken from behind.
  // Transparent cutout pixels reveal the chosen fabric colour, never skin.
  if(fabric)shader.fragmentShader=`uniform sampler2D photoFront,photoBack;
   varying vec3 photoCoord;
   `+shader.fragmentShader.replace('#include <map_fragment>',`
    vec4 frontSample = texture2D(photoFront,photoCoord.xy);
    vec4 backSample = texture2D(photoBack,vec2(1.0-photoCoord.x,photoCoord.y));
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
  const results=await Promise.allSettled(['front','back'].map(side=>loadPhoto(root+side,signal)));
  for(const result of results)if(result.status==='fulfilled')resources.push(result.value);
  const failure=results.find(x=>x.status==='rejected');
  if(failure)throw failure.reason;
  signal.throwIfAborted();
  const [front,back]=resources;
  const bounds=fabricBounds(parts,spec);
  const materials=parts.map(({material})=>{
   const clone=m=>{
    const next=project(m,model.color,bounds,spec.slot,fit,front,back);
    resources.push(next);return next;
   };
   return Array.isArray(material)?material.map(clone):clone(material);
  });
  return {materials,dispose};
 }catch(error){dispose();throw error;}
}
