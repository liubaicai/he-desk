// Only the cabinet uses this small display copy. Keep the full photo for editing.
export function displayClosetPhoto({target:img}){
 if(!img.matches?.('.m08-rack [data-closet-photo]'))return;
 const thumb=img.parentElement,scale=Math.min(1,480/Math.max(img.naturalWidth,img.naturalHeight));
 const canvas=document.createElement('canvas');
 const w=canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
 const h=canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 let frame;
 try{ctx.drawImage(img,0,0,w,h);frame=ctx.getImageData(0,0,w,h);}catch{return;}
 const pixels=frame.data;
 // Old sample art was exported on white paper. Remove only connected paper
 // at the outside edge, never colour-key white details on a real garment.
 const sample=thumb.classList.contains('m08-sample-prop');
 if(sample&&pixels[3]===255){
  const stack=[];
  function visit(i){
   const k=i*4;
   if(pixels[k+3]&&Math.min(pixels[k],pixels[k+1],pixels[k+2])>=228){pixels[k+3]=0;stack.push(i);}
  }
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
  while(stack.length){
   const i=stack.pop();
   if(i%w)visit(i-1);if(i%w<w-1)visit(i+1);
   if(i>=w)visit(i-w);if(i<w*(h-1))visit(i+w);
  }
 }
 let left=w,top=h,right=-1,bottom=-1,clear=0;
 const columns=new Uint16Array(w),rows=new Uint16Array(h),lowerEdge=new Uint16Array(w);
 for(let i=0;i<w*h;i++){
  const k=i*4+3;
  if(!pixels[k]||sample&&pixels[k]<32){pixels[k]=0;clear++;continue;}
  if(sample)pixels[k]=Math.min(255,(pixels[k]-32)*4);
  if(pixels[k]>=128){
   const x=i%w,y=Math.floor(i/w);
   columns[x]++;rows[y]++;lowerEdge[x]=y+1;
  }
 }
 if(clear<w*h*.02)return;
 for(let x=0;x<w;x++)if(columns[x]>h*.025){left=Math.min(x,left);right=x;}
 for(let y=0;y<h;y++)if(rows[y]>w*.025){top=Math.min(y,top);bottom=y;}
 const width=right-left+1;
 // Ignore small detached mask specks above the collar.
 if(thumb.closest('.bay-hang'))while(top<bottom&&rows[top]<width*.08)top++;
 const height=bottom-top+1;
 if(width<4||height<4)return;
 ctx.putImageData(frame,0,0);
 const display=document.createElement('canvas');
 // For a flat lay with outstretched sleeves let the cuffs hang below the
 // shoulder, leaving the centre front and its print undistorted.
 const spread=thumb.closest('.bay-hang')&&width>height*1.48&&[.15,.85].every(p=>columns[left+Math.floor(width*p)]<height*.66);
 // Preserve the central 38% and compress only the outstretched sleeves.
 const sleeve=width*.31,shoulder=width/2-sleeve,fold=.63;
 display.width=spread?Math.round(2*(shoulder+sleeve*fold)):width;
 const drop=distance=>height*.31*(Math.max(0,distance-shoulder)/sleeve)**1.3;
 let extent=height;
 if(spread){
  for(let x=left;x<=right;x++){
   extent=Math.max(extent,lowerEdge[x]-top+drop(Math.abs(x-left-width/2)));
  }
 }
 display.height=Math.ceil(extent);
 const out=display.getContext('2d');if(!out)return;
 if(spread){
  for(let x=0;x<display.width;x++){
   const dx=x-display.width/2,edge=Math.max(0,Math.abs(dx)-shoulder);
   const offset=dx+Math.sign(dx)*edge*(1/fold-1);
   out.drawImage(canvas,left+width/2+offset,top,edge?1/fold:1,height,x,drop(Math.abs(offset)),1,height);
  }
 }else out.drawImage(canvas,-left,-top);
 display.setAttribute('aria-hidden','true');
 thumb.querySelector('canvas')?.remove();thumb.append(display);
 thumb.classList.add('cutout');
}
