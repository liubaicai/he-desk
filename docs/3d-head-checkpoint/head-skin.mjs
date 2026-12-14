/** Isolated prototype. The donor head uses the original immutable rig and compatible body. */
export function bindCandidateHead(T,avatar,donor) {
 const head=avatar.getObjectByName('head'), neck=avatar.getObjectByName('neck');
 let source, reference;
 donor.traverse(o=>{if(o.isMesh&&o.name.startsWith('Licensed_head'))source=o;});
 avatar.traverse(o=>{if(o.isSkinnedMesh&&!reference)reference=o;});
 if(!source||!reference||!head||!neck)throw Error('No donor shape or exact legacy bone');
 const h=reference.skeleton.bones.indexOf(head),n=reference.skeleton.bones.indexOf(neck);
 if(h<0||n<0)throw Error('Original skin does not contain head / neck');
 const rest=source.geometry.attributes.position;
 const skinIndices=new Uint16Array(rest.count*4),weights=new Float32Array(rest.count*4);
 let blended=0, fullyNeck=0;
 for(let i=0;i<rest.count;i++){
  let t=T.MathUtils.smoothstep(rest.getY(i),-.061,.267);
  weights[i*4]=t;weights[i*4+1]=1-t;skinIndices[i*4]=h;skinIndices[i*4+1]=n;
  if(t>0&&t<1)blended++;
  if(t===0)fullyNeck++;
 }
 if(!blended||!fullyNeck)throw Error('Neck rows were not built');
 avatar.updateWorldMatrix(true,true);
 donor.position.set(0,.711,-.002);donor.scale.set(.193,.171,.169);
 donor.updateWorldMatrix(true,true);
 const meshToAvatar=avatar.matrixWorld.clone().invert().multiply(source.matrixWorld);
 const matrix=new T.Matrix3().setFromMatrix4(meshToAvatar),nMatrix=new T.Matrix3().getNormalMatrix(meshToAvatar);
 const geom=source.geometry.clone().applyMatrix4(meshToAvatar);
 // GLTF morphs are deltas. BufferGeometry.applyMatrix4 normalized each
 // base normal; divide the transformed deltas by that SAME length so they
 // retain their correct weight before the GPU sums and normalizes them.

 const v=new T.Vector3(), normal=source.geometry.attributes.normal;
 const sizes=new Float32Array(normal.count);
 for(let i=0;i<normal.count;i++)sizes[i]=v.fromBufferAttribute(normal,i).applyMatrix3(nMatrix).length()||1;
 for(const [k,M] of [['position',matrix],['normal',nMatrix]]){
  for(const a of geom.morphAttributes[k]||[]){
   for(let i=0;i<a.count;i++){
    v.fromBufferAttribute(a,i).applyMatrix3(M);
    if(k==='normal')v.divideScalar(sizes[i]);
    a.setXYZ(i,v.x,v.y,v.z);
   }
  }
 }
 geom.setAttribute('skinIndex',new T.BufferAttribute(skinIndices,4));
 geom.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
 const skin=new T.SkinnedMesh(geom,source.material);
 skin.name='StandaloneHeadSkin';
 skin.frustumCulled=false;if(source.morphTargetInfluences){if(!geom.morphTargetsRelative)throw Error('Expected relative GLTF morphs');skin.morphTargetDictionary={...source.morphTargetDictionary};skin.morphTargetInfluences=[...source.morphTargetInfluences];}
 source.removeFromParent();avatar.add(skin);skin.updateWorldMatrix(true,false);
 skin.bind(reference.skeleton,reference.bindMatrix.clone());
 head.attach(donor);
 const originalFace=avatar.getObjectByName('Body_Face'),originalCore=avatar.getObjectByName('Body_Core');
 function legacyVisible(){
  if(originalFace?.visible)return true;
  let vis=false;
  originalCore?.traverse(o=>{for(const m of [o.material].flat())if(m&&(m.name.includes('Hair curl')||m.name.endsWith('.001'))&&o.visible&&m.visible)vis=true;});
  return vis;
 }
 function hideLegacy(){
  if(originalFace)originalFace.visible=false;
  originalCore?.traverse(o=>{for(const m of [o.material].flat())if(m&&(m.name.includes('Hair curl')||m.name.endsWith('.001')))m.visible=false;});
 }
 hideLegacy();
 return {skin,head,neck,blended,fullyNeck,hideLegacy,legacyVisible};
}
