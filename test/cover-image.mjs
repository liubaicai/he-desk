// Draw a photographed-style cropped/rotated rendition of a repository sample, no family media.
export const injectCover=(path,{blank=false,angle=6}={})=>`(async()=>{
 const cv=document.createElement('canvas');cv.width=320;cv.height=390;
 const g=cv.getContext('2d');g.fillStyle='#d2c3a9';g.fillRect(0,0,cv.width,cv.height);
 if(!${blank}){
  const image=await createImageBitmap(await(await fetch(${JSON.stringify(path)})).blob());
  g.translate(cv.width/2,cv.height/2);g.rotate(${angle}*Math.PI/180);g.drawImage(image,-144,-177,288,354);image.close();
 }
 const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.72)),data=new DataTransfer();
 data.items.add(new File([blob],'synthetic-cover.jpg',{type:'image/jpeg'}));
 const input=document.querySelector('[data-cover-file]');input.files=data.files;
 input.dispatchEvent(new Event('change',{bubbles:true}));
})()`;
