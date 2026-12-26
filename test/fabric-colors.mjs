import test from 'node:test';
import assert from 'node:assert/strict';
import {alignFabric,deltaE00,fabricPalette} from '../app/fabric-colors.mjs';

const pixels=fn=>Buffer.from(Array.from({length:1024},(_,i)=>[...fn(i),255].slice(0,4)).flat());
const grey=x=>[x,x,x];
test('CIEDE2000 reference pairs include neutral and hue wrap',()=>{
 for(const [a,b,d] of [
  [[50,2.6772,-79.7751],[50,0,-82.7485],2.0425],
  [[50,0,0],[50,-1,2],2.3669],
  [[50,2.49,-.001],[50,-2.49,.0011],7.2195]
 ]){
  assert(Math.abs(deltaE00(a,b)-d)<.0001);
  assert(Math.abs(deltaE00(b,a)-d)<.0001);
 }
});

test('align a fleece while preserving weave, trim, print, matte and front',()=>{
 const front=pixels(i=>i<100?[213,185,153]:grey(175+i%3-1)),original=Buffer.from(front);
 const back=pixels(i=>i<30?[238,105,75]:i<60?[42,83,15,0]:i<90?[155,155,155,76]:grey(155+i%3-1));
 assert.deepEqual(fabricPalette(front),['#afafaf','#d5b999']);
 assert(alignFabric(front,back));assert.deepEqual(front,original);
 assert.deepEqual(back,pixels(i=>i<30?[238,105,75]:i<60?[42,83,15,0]:i<90?[175,175,175,76]:grey(175+i%3-1)));
 assert(!alignFabric(front,back));
});

test('confirmed large offsets keep a smooth gradient from reversing or developing hard steps',()=>{
 const rear=pixels(i=>grey(i<180?50+i:140)),face=pixels(i=>grey(i<180?75+i:180));
 assert(alignFabric(face,rear,'same'));
 for(let i=1;i<180;i++){
  const step=rear[i*4]-rear[(i-1)*4];
  assert(step>=0&&step<=2);
 }
});

test('match both stripe colours and respect intended contrast and uncertainty',()=>{
 const front=pixels(i=>i%2?[84,134,181]:grey(248)),back=pixels(i=>i%2?[67,116,162]:[236,231,214]);
 assert(alignFabric(front,back));assert.deepEqual(back,front);
 for(const [v,match,apply] of [[173,'same',false],[155,'different',false],[134,'unknown',false],[134,'same',true],[40,'same',false]]){
  const face=pixels(()=>grey(175)),rear=pixels(()=>grey(v));
  assert.equal(alignFabric(face,rear,match),apply,`${match} / ${v}`);
  assert.deepEqual(rear,apply?face:pixels(()=>grey(v)));
 }
 assert(!alignFabric(pixels(()=>grey(175)),pixels(()=>[155,155,155,0])));
});
