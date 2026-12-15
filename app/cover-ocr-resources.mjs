import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { gzip, gunzip } from 'node:zlib';

const prefix='/vendor/cover-ocr/v1/';
const workerFile='node_modules/@paddleocr/paddleocr-js/dist/assets/worker-entry-C9UNuyOJ.js';
const assets=new Map([
 ['worker.js',[workerFile,'text/javascript',false,true]],
 ['ort/ort-wasm-simd-threaded.jsep.mjs',['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs','text/javascript',false]],
 ['ort/ort-wasm-simd-threaded.jsep.wasm',['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm','application/wasm',false]],
 ['models/PP-OCRv6_tiny_det.tar',['vendor-data/cover-ocr/PP-OCRv6_tiny_det.tar.gz','application/x-tar',true]],
 ['models/PP-OCRv6_tiny_rec.tar',['vendor-data/cover-ocr/PP-OCRv6_tiny_rec.tar.gz','application/x-tar',true]],
 ['license.txt',['vendor-data/cover-ocr/LICENSE.txt','text/plain; charset=utf-8',false]],
 ...['ONNXRUNTIME-LICENSE','ONNXRUNTIME-NOTICES','BOOST-LICENSE','JS-YAML-LICENSE','OPENCV-LICENSE'].map(n=>
  ['licenses/'+n+'.txt',['vendor-data/cover-ocr/'+n+'.txt','text/plain; charset=utf-8',false]])
]);
const compress=promisify(gzip),expand=promisify(gunzip);
export function coverOCRResources(root,acceptsGzip){
 const cached=new Map();
 return async(req,res,path)=>{
  if(!path.startsWith(prefix))return false;
  const f=assets.get(path.slice(prefix.length));
  if(!f){res.writeHead(404).end();return true;}
  const [relative,type,precompressed,worker]=f,wantsGzip=acceptsGzip(req.headers['accept-encoding']),key=relative+'|'+wantsGzip;
  let pending=cached.get(key);
  if(!pending){
   pending=readFile(resolve(root,relative)).then(bytes=>precompressed===wantsGzip?bytes:wantsGzip?compress(bytes,{level:5}):expand(bytes));
   if(wantsGzip){cached.set(key,pending);pending.catch(()=>cached.delete(key));}
  }
  const body=await pending;
  res.writeHead(200,{'Content-Type':type,'Content-Length':body.length,'Vary':'Accept-Encoding','Cache-Control':'public, max-age=31536000, immutable',
   ...(wantsGzip?{'Content-Encoding':'gzip'}:{}),
   ...(worker?{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'"}:{})});
  res.end(req.method==='HEAD'?undefined:body);
  return true;
 };
}
