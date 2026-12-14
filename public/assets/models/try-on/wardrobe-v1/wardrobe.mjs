/** Load using a Three.js GLTFLoader supplied by the application (no external imports). */
export function planOutfit(manifest, outfit) {
  for (const [slot,id] of Object.entries(outfit)) {
    if (!manifest.slots.includes(slot) || (id != null && manifest.templates[id]?.slot !== slot)) {
      throw new Error(`Wrong slot: ${slot} / ${id}`);
    }
  }
  const hiddenSlots = new Set();
  const visible = [];
  for (const slot of [...manifest.slots].reverse()) {
    const id = outfit[slot];
    if (id != null && !hiddenSlots.has(slot)) {
      visible.unshift(id);
      for (const hidden of manifest.templates[id].hideSlots ?? []) hiddenSlots.add(hidden);
    }
  }
  return {visible, hideBase: new Set(visible.flatMap(id => manifest.templates[id].hideBase))};
}
function compatible(a,b) {
  return a.elements.every((x,i) => Math.abs(x-b.elements[i]) < 0.0001);
}
export function createWardrobe(avatar, manifest) {
  const base = new Map();
  let ref;
  avatar.traverse(o => {
    if (!o.isSkinnedMesh) return;
    // Multiple primitives may be separated into child meshes by GLTFLoader.
    const key = o.userData.wardrobePart ? o.name : undefined;
    const part = o.userData.avatarPart ?? o.userData.wardrobePart
      ?? o.parent?.userData?.avatarPart ?? o.parent?.userData?.wardrobePart ?? key ?? o.name;
    if (!base.has(part)) base.set(part, []);
    base.get(part).push(o);
    ref ??= o;
  });
  if (!ref || ref.skeleton.bones.length !== manifest.jointCount) throw new Error('Wrong base rig');
  // A standalone preview has the same rig but no switchable wardrobe layers.
  const required = new Set(Object.values(manifest.templates).flatMap(item=>item.hideBase ?? []));
  const missing = [...required].filter(part=>!base.has(part));
  if (missing.length) throw new Error(`Missing base parts: ${missing.join(', ')}`);
  const src = new Map(ref.skeleton.bones.map((bone,i) => [bone.name,[bone,ref.skeleton.boneInverses[i]]]));
  const garments = new Map();
  let last = null;

  function add(id, garmentScene) {
    if (!manifest.templates[id] || garments.has(id)) throw new Error(`Unknown or duplicate template: ${id}`);
    const parts = [];
    garmentScene.updateMatrixWorld(true);
    garmentScene.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const boneRefs = mesh.skeleton.bones.map((bone,i) => {
        const match = src.get(bone.name);
        if (!match || !compatible(match[1],mesh.skeleton.boneInverses[i])) {
          throw new Error(`Rig mismatch on ${id}: ${bone.name}`);
        }
        return match;
      });
      if (boneRefs.length !== src.size) throw new Error(`Incomplete rig: ${id}`);
      parts.push([mesh,boneRefs]);
    });
    if (!parts.length) throw new Error(`No garment mesh: ${id}`);
    const added = [];
    for (const [mesh,boneRefs] of parts) {
      // Exported template scenes are at the same rig-local origin as base.glb.
      mesh.removeFromParent();
      avatar.add(mesh);
      const Skeleton = mesh.skeleton.constructor;
      const skin = new Skeleton(boneRefs.map(a=>a[0]),boneRefs.map(a=>a[1].clone()));
      mesh.bind(skin,ref.bindMatrix.clone());
      mesh.frustumCulled = false;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m=>m.clone()) : mesh.material.clone();
      mesh.visible = false;
      added.push(mesh);
    }
    garments.set(id,added);
    if (last) setOutfit(last);
  }
  function setOutfit(outfit) {
    const {visible,hideBase}=planOutfit(manifest,outfit);
    for (const id of visible) if (!garments.has(id)) throw new Error(`Template not loaded: ${id}`);
    for (const [part,meshes] of base) for (const mesh of meshes) mesh.visible=!hideBase.has(part);
    for (const [id,meshes] of garments) for (const mesh of meshes) mesh.visible=visible.includes(id);
    last={...outfit};
  }
  function setFabric(id,{color,map}={}) {
    const parts=garments.get(id);
    if (!parts) throw new Error(`Template not loaded: ${id}`);
    const {fabric:name,fabricParts=[]}=manifest.templates[id];
    let count=0;
    for (const mesh of parts) {
      for (const mat of [mesh.material].flat()) {
        if (mat.name!==name&&!fabricParts.includes(mat.name)) continue;
        if (color!==undefined) mat.color.set(color);
        if (map!==undefined) mat.map=map;
        mat.needsUpdate=true;count++;
      }
    }
    if (!count) throw new Error(`Missing fabric material: ${name}`);
  }
  return {add,setOutfit,setFabric};
}
