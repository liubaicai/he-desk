// Run with node scripts/atelier/everyday.mjs. Inputs are the released Atelier v3 GLBs.
import {readFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {BufferGeometry, BufferAttribute} from 'three';

const file = id => new URL(`../../public/assets/models/try-on/atelier-v3/${id}.glb`, import.meta.url);
const attrs = {POSITION:3, NORMAL:3, TEXCOORD_0:2, JOINTS_0:4, WEIGHTS_0:4};
function load(id) {
  const bytes = readFileSync(file(id));
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, end));
  function view(index) {
    const v = doc.bufferViews[index];
    assert(!v.byteStride);
    const start = end + 8 + (v.byteOffset ?? 0);
    return bytes.subarray(start, start + v.byteLength);
  }
  function data(index) {
    const a = doc.accessors[index];
    assert(!a.byteOffset && !a.sparse);
    const b = view(a.bufferView);
    const Type = {5121:Uint8Array, 5123:Uint16Array, 5126:Float32Array}[a.componentType];
    return new Type(b.buffer, b.byteOffset, b.length / Type.BYTES_PER_ELEMENT);
  }
  function part(index = 0) {
    const p = doc.meshes[0].primitives[index];
    const result = {indices:data(p.indices)};
    for (const key in attrs) result[key] = data(p.attributes[key]);
    return result;
  }
  return {doc, view, part, bind:data(doc.skins[0].inverseBindMatrices),
    bones:doc.skins[0].joints.map(i => doc.nodes[i].name)};
}

// Retain complete rows of the original UV grids, including their skin weights.
function cut(mesh, keep) {
  const out = {indices:[]}, map = [];
  for (const key in attrs) out[key] = [];
  for (let i=0; i<mesh.POSITION.length/3; i++) {
    if (!keep(i, mesh.TEXCOORD_0[2*i+1])) continue;
    map[i] = out.POSITION.length/3;
    for (const [key,n] of Object.entries(attrs)) out[key].push(...mesh[key].subarray(i*n, i*n+n));
  }
  for (let i=0; i<mesh.indices.length; i+=3) {
    const tri = Array.from(mesh.indices.subarray(i,i+3), j => map[j]);
    if (tri.every(j => j !== undefined)) out.indices.push(...tri);
  }
  return out;
}

function normals(mesh) {
  const g = new BufferGeometry();
  g.setAttribute('position',new BufferAttribute(new Float32Array(mesh.POSITION),3));
  g.setIndex(mesh.indices);
  g.computeVertexNormals();
  mesh.NORMAL = g.attributes.normal.array;
  return mesh;
}

// A folded sash conceals both cut edges, with the same hip binding as the skirt waist.
function sash(hip) {
  const m = {POSITION:[], TEXCOORD_0:[], JOINTS_0:[], WEIGHTS_0:[], indices:[]};
  const rows = [[.104,.523],[.126,.523],[.131,.520],[.130,.510],[.133,.498],[.131,.495],[.106,.495]];
  for (const [j,[radius,y]] of rows.entries()) {
    for (let i=0; i<=128; i++) {
      const a = (i/128-.5)*Math.PI*2;
      m.POSITION.push(radius*Math.sin(a),y,.008+(radius-.018)*Math.cos(a));
      m.TEXCOORD_0.push(i/128,j/6);
      m.JOINTS_0.push(hip,0,0,0);
      m.WEIGHTS_0.push(1,0,0,0);
      const k = j*129+i;
      if (i && j) m.indices.push(k-130,k-1,k,k-130,k,k-129);
    }
  }
  return normals(m);
}

function dress(long) {
  const shirt = load(long ? 'long-sleeve' : 'short-sleeve');
  const skirt = load('skirt');
  assert.deepEqual(shirt.bones,skirt.bones);
  assert.deepEqual(shirt.bind,skirt.bind);
  // tailor.py exports the 72 x 27 bodice before the two sleeve grids.
  const bodyCount = 73*28;
  const bodice = cut(shirt.part(),(i,v) => i>=bodyCount || v<.78);
  for (let i=0; i<73*22; i++) {
    const k = i*3, p = bodice.POSITION;
    const tuck = Math.max(0,(.62-p[k+1])/.12);
    p[k] *= 1-.105*tuck;
    p[k+2] = .006+(p[k+2]-.006)*(1-.135*tuck);
  }
  const panel = skirt.part();
  for (let i=0; i<panel.POSITION.length; i+=3) {
    const p = panel.POSITION;
    const drop = .521-p[i+1];
    const flare = Math.min(1,drop/.064);
    p[i] *= 1+.057*flare;
    p[i+2] = .008+(p[i+2]-.012)*(1+.086*flare);
    if (long) p[i+1] -= drop*.25;
  }
  save(long?'long-dress':'dress',shirt,long?'Periwinkle':'Rose',long?[.42,.53,.85]:[.92,.36,.43],
    [[normals(bodice),0],[panel,0],[shirt.part(1),1],[sash(shirt.bones.indexOf('hips')),1]]);
}

function shorts() {
  const trousers = load('trousers');
  const seat = 45*26;
  const pants = cut(trousers.part(),(i,v) => i<seat || v<.45);
  // Roll the last three leg rings out, then turn the lower edge back in.
  for (let i=seat; i<pants.POSITION.length/3; i++) {
    const row = Math.round(pants.TEXCOORD_0[2*i+1]*34);
    const p = pants.POSITION, k = 3*i;
    const r = [1.01,1.095,1.1,1.025][row-12] ?? 1;
    const center = Math.sign(p[k])*.064;
    p[k] = center+(p[k]-center)*r;
    p[k+2] = .005+(p[k+2]-.005)*r;
    if (row===15) p[k+1] += .007;
  }
  save('shorts',trousers,'Denim shorts',[.28,.47,.68],[[normals(pants),0]]);
}

// Repack only referenced buffers. The source rig and inverse bind matrices are unchanged.
function save(id,source,name,color,parts) {
  const {doc,bind,bones} = source;
  assert.equal(bones.length,37);
  const image = source.view(doc.images.at(-1).bufferView);
  const trim = doc.materials.at(-1);
  trim.emissiveTexture.index = 0;
  trim.pbrMetallicRoughness.baseColorTexture.index = 1;
  const fabric = structuredClone(trim);
  fabric.name = name;
  fabric.pbrMetallicRoughness.baseColorFactor = [...color,1];
  fabric.emissiveFactor = color.map(c=>c*.095);
  doc.materials = parts.length===1 ? [fabric] : [fabric,trim];
  doc.textures = doc.textures.slice(0,2);
  doc.images = [doc.images.at(-1)];
  doc.asset.generator = 'Atelier everyday';
  const node = doc.nodes.find(n=>n.mesh===0);
  node.name = doc.meshes[0].name = `Wear_${id}`;
  node.extras.garmentId = id;
  doc.bufferViews = [];
  doc.accessors = [];
  const chunks = [];
  let offset = 0;
  function append(data,target) {
    const bytes = Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    const pad = Buffer.alloc((-bytes.length)&3);
    chunks.push(bytes,pad);
    const index = doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target})-1;
    offset += bytes.length+pad.length;
    return index;
  }
  function accessor(key,values) {
    const width = attrs[key] ?? (key==='bind'?16:1);
    const componentType = key==='indices'?5123:key==='JOINTS_0'?5121:5126;
    const Type = {5121:Uint8Array,5123:Uint16Array,5126:Float32Array}[componentType];
    const data = new Type(values);
    assert(data.every(Number.isFinite));
    const target = key==='bind'?undefined:key==='indices'?34963:34962;
    const a = {bufferView:append(data,target),componentType,count:data.length/width,
      type:width===1?'SCALAR':width===16?'MAT4':`VEC${width}`};
    if (key==='POSITION') {
      const axes = [0,1,2].map(j=>data.filter((_,i)=>i%3===j));
      a.min = axes.map(axis=>Math.min(...axis));
      a.max = axes.map(axis=>Math.max(...axis));
    }
    return doc.accessors.push(a)-1;
  }
  doc.meshes[0].primitives = parts.map(([m,material])=>{
    const count = m.POSITION.length/3;
    assert(count<65535 && m.indices.every(i=>i>=0 && i<count));
    assert(m.JOINTS_0.every(j=>j>=0 && j<bones.length));
    const attributes = {};
    for (const [key,n] of Object.entries(attrs)) {
      assert.equal(m[key].length,count*n);
      attributes[key] = accessor(key,m[key]);
    }
    return {attributes,indices:accessor('indices',m.indices),material};
  });
  doc.images[0].bufferView = append(image);
  doc.skins[0].inverseBindMatrices = accessor('bind',bind);
  doc.buffers = [{byteLength:offset}];
  const json = Buffer.from(JSON.stringify(doc));
  const padded = Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
  const words = (...args)=>Buffer.from(new Uint32Array(args).buffer);
  const size = 28+padded.length+offset;
  writeFileSync(file(id),Buffer.concat([words(0x46546c67,2,size,padded.length,0x4e4f534a),padded,
    words(offset,0x004e4942),...chunks]));
  console.log(id,size,'bytes',parts.reduce((n,[m])=>n+m.indices.length/3,0),'triangles');
}

dress(false);
dress(true);
shorts();
