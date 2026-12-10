import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createWardrobe,planOutfit} from '../public/assets/models/try-on/wardrobe-v1/wardrobe.mjs';
const m=JSON.parse(readFileSync(new URL('../public/assets/models/try-on/wardrobe-v1/manifest.json',import.meta.url)));
const ids=m.templates;
for(const top of ['short-sleeve','long-sleeve'])for(const bottom of ['skirt','trousers'])for(const outer of [null,'puffer']){
  const {visible,hideBase}=planOutfit(m,{top,bottom,outer});
  assert.deepEqual(visible,outer?[bottom,outer]:[top,bottom]);
  assert(hideBase.has('Base_Top')&&hideBase.has('Base_UpperArms'));
  assert.equal(hideBase.has('Base_ForeArms'),!!outer||top==='long-sleeve');
  assert.equal(hideBase.has('Body_OriginalCalves'),bottom==='trousers');
  assert.equal(hideBase.has('Base_Shorts'),bottom==='trousers');
}
assert.throws(()=>planOutfit(m,{top:'trousers'}));
assert.throws(()=>planOutfit(m,{shoes:'skirt'}));
assert.throws(()=>planOutfit(m,{headwear:'puffer'}));
for (const shoes of ['mary-jane','canvas-sneaker',null]) for (const headwear of ['knit-beanie',null]){
  const plan=planOutfit(m,{...m.defaultOutfit,shoes,headwear});
  assert.equal(plan.hideBase.has('Base_SockedFeet'),!!shoes);
  assert.equal(plan.visible.includes('knit-beanie'),!!headwear);
  assert(plan.visible.includes('short-sleeve')&&plan.visible.includes('skirt'));
}
// Exercise the integration contract without assuming a browser or GPU in CI.
const mat=(name)=>({name,clone(){return mat(name)},color:{set(v){this.val=v}}});
const matrix={elements:[1],clone(){return this}};
class Skeleton{constructor(bones,boneInverses){this.bones=bones;this.boneInverses=boneInverses}}
const skin=(prefix)=>new Skeleton(Array.from({length:20},(_,i)=>({name:`bone-${i}`,prefix})),Array(20).fill(matrix));
const msh=(n,s,metadata={})=>({name:n,isSkinnedMesh:true,skeleton:s,visible:true,userData:metadata,
 material:mat(n),bindMatrix:matrix,removeFromParent(){},bind(sk){this.skeleton=sk}});
const baseSkin=skin('base');
const top=msh('top_primitive',baseSkin,{wardrobePart:'Base_Top'});
const calf=msh('calf',baseSkin,{avatarPart:'Body_OriginalCalves'});
const feet=msh('feet',baseSkin,{avatarPart:'Base_SockedFeet'});
const socks=msh('socks',baseSkin,{avatarPart:'Body_Socks'});
const arms=msh('upper',baseSkin,{wardrobePart:'Base_UpperArms'});
const fore=msh('forearm',baseSkin,{avatarPart:'Base_ForeArms'});
const shorts=msh('shorts',baseSkin,{avatarPart:'Base_Shorts'});
const arr=[top,calf,feet,socks,arms,fore,shorts];
assert.throws(()=>createWardrobe({traverse:f=>arr.filter(o=>o!==fore).forEach(f)},m),/Missing base parts: Base_ForeArms/); const scene={traverse(f){arr.forEach(f)},add(o){arr.push(o)}};
const w=createWardrobe(scene,m);
const added={};
for(const [id,data] of Object.entries(ids)){
  const o=msh(data.fabric,skin(id));added[id]=o;
  w.add(id,{updateMatrixWorld(){},traverse(f){f(o)}});
  assert(o.skeleton.bones.every(b=>b.prefix==='base'));
}
w.setOutfit(m.defaultOutfit);assert(!top.visible&&calf.visible);
assert(added.skirt.visible&&!added.trousers.visible);
w.setOutfit({top:'long-sleeve',bottom:'trousers',outer:'puffer'});
assert(!added['long-sleeve'].visible&&added.puffer.visible&&!calf.visible);
w.setOutfit({top:'long-sleeve',bottom:'trousers',outer:null});
assert(added['long-sleeve'].visible&&!added.puffer.visible&&!fore.visible);
assert.throws(()=>w.setOutfit({top:'trousers'}));
assert(added['long-sleeve'].visible&&!added.puffer.visible);
w.setOutfit({...m.defaultOutfit,shoes:'canvas-sneaker',headwear:'knit-beanie'});
assert(added['canvas-sneaker'].visible&&!added['mary-jane'].visible&&!feet.visible&&socks.visible);
assert(added['knit-beanie'].visible);
w.setOutfit({...m.defaultOutfit,shoes:null,headwear:null});
assert(!added['canvas-sneaker'].visible&&!added['mary-jane'].visible&&feet.visible&&socks.visible);
assert(!added['knit-beanie'].visible);
const map={};w.setFabric('puffer',{color:'#ffffff',map});assert.equal(added.puffer.material.map,map);
console.log('PASS: outfit permutations, shoe and hat swaps, feet hide rules, adapter rebind and texture replacement');
