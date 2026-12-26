import sharp from 'sharp';

const issue=message=>Object.assign(Error(message),{publicMessage:message});

// Some image providers flatten the PNG onto a studio backdrop. Remove only the
// connected paper at the edges, so white prints and buttons survive intact.
function removeBackdrop(pixels,{width:w,height:h}){
 const edge=[];
 for(let x=0;x<w;x++)edge.push(x,(h-1)*w+x);
 for(let y=1;y<h-1;y++)edge.push(y*w,y*w+w-1);
 if(edge.filter(i=>pixels[i*4+3]<32).length>=edge.length/2)return;
 const median=values=>values.sort((a,b)=>a-b)[values.length>>1];
 const [r,g,b]=[0,1,2].map(k=>median(edge.map(i=>pixels[4*i+k])));
 const distance=i=>Math.max(Math.abs(pixels[4*i]-r),Math.abs(pixels[4*i+1]-g),Math.abs(pixels[4*i+2]-b));
 const tolerance=Math.min(36,Math.max(12,median(edge.map(distance))*2+9));
 const queue=new Uint32Array(w*h);
 let count=0;
 function visit(i){
  if(!pixels[i*4+3]||distance(i)>tolerance)return;
  pixels.fill(0,i*4,i*4+4);
  queue[count++]=i;
 }
 edge.forEach(visit);
 for(let n=0;n<count;n++){
  const i=queue[n];
  if(i%w)visit(i-1);
  if(i%w<w-1)visit(i+1);
  if(i>=w)visit(i-w);
  if(i<w*(h-1))visit(i+w);
 }
}

// Sleeves, pockets and prints move during restyling. Compare each foreground
// independently, with fractional coverage for fine fibres along the outline.
function measure({pixels,raw:{width,height}}){
 let left=width,right=-1,top=height,bottom=-1,area=0,red=0,interior=0,sum=0,square=0;
 const inset=Math.max(2,Math.floor(Math.min(width,height)/40)),stride=4*inset*width;
 const rgb=[0,0,0];
 for(let i=0;i<pixels.length;i+=4){
  const weight=pixels[i+3]/255;
  if(!weight)continue;
  const x=(i/4)%width,y=Math.floor(i/4/width);
  if(pixels[i+3]>=32){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  // Ignore edge halos for detail checks, but include the entire garment for colour.
  if(weight>=.5&&x>=inset&&x<width-inset&&y>=inset&&y<height-inset&&
     pixels[i-4*inset+3]>=128&&pixels[i+4*inset+3]>=128&&pixels[i-stride+3]>=128&&pixels[i+stride+3]>=128){
   const luma=(pixels[i]+pixels[i+1]*2+pixels[i+2])/4;
   interior++;sum+=luma;square+=luma*luma;
  }
  area+=weight;
  if(pixels[i]-Math.max(pixels[i+1],pixels[i+2])>45)red+=weight;
  for(let c=0;c<3;c++)rgb[c]+=pixels[i+c]*weight;
 }
 return {left,top,width:right-left+1,height:bottom-top+1,area,rgb:rgb.map(v=>v/area),
  red:red/area,mean:(rgb[0]+2*rgb[1]+rgb[2])/(4*area),variance:interior?square/interior-(sum/interior)**2:0};
}

// Compare just the occupied bounds, accounting for different margins and
// resolutions on the two independent requests. Include mirrored front prints.
export function repeatsFront(front,back,a=front.stats??measure(front),b=back.stats??measure(back)){
 if(a.width<=0||b.width<=0)return false;
 const w=Math.min(128,a.width,b.width),h=Math.min(128,a.height,b.height);
 let same=true,mirrored=true;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const ax=Math.floor((x+.5)*a.width/w),bx=Math.floor((x+.5)*b.width/w);
  const rowA=(a.top+Math.floor((y+.5)*a.height/h))*front.raw.width+a.left;
  const rowB=(b.top+Math.floor((y+.5)*b.height/h))*back.raw.width+b.left;
  for(let c=0;c<4;c++){
   const value=back.pixels[(rowB+bx)*4+c];
   if(front.pixels[(rowA+ax)*4+c]!==value)same=false;
   if(front.pixels[(rowA+a.width-1-ax)*4+c]!==value)mirrored=false;
  }
  if(!same&&!mirrored)return false;
 }
 return true;
}

export async function productPanel(image,source,side,template){
 const label=side==='front'?'正面':'背面';
 const {data:pixels,info:{width,height}}=await image.rotate().resize(1024,1024,{fit:'inside',withoutEnlargement:true})
  .toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const raw={width,height,channels:4};
 removeBackdrop(pixels,raw);
 for(let i=0;i<pixels.length;i+=4)if(!pixels[i+3])pixels.fill(0,i,i+3);
 const panel={pixels,raw},a=measure(source),b=measure(panel);
 if(a.width<=0||b.width<=0||b.area<width*height*.01||b.area>width*height*.99||b.area<b.width*b.height*.1||
    Math.min(b.width,b.height)<Math.min(32,a.width/2,a.height/2))
  throw issue(`${label}重绘图缺少完整的衣物轮廓，请核对生图结果。`);
 if(side!=='inferBack'&&repeatsFront(source,panel,a,b))throw issue(`${label}生图服务原样返回了实拍图，未完成重绘。请检查生图模型。`);
 const delta=b.rgb.map((v,i)=>v-a.rgb[i]);
 if(Math.max(...delta)-Math.min(...delta)>65||Math.abs(a.mean-b.mean)>70||b.red-a.red>.25)
  throw issue(`${label}重绘图与实拍颜色差异过大，未生成模型。请核对原图或更换生图模型。`);
 if(a.variance>20**2&&b.variance<a.variance*.04)throw issue(`${label}重绘图丢失了衣物细节，请更换生图模型或重新拍摄。`);
 if(['long-sleeve','cardigan','puffer'].includes(template)&&b.width>b.height*1.65)
  throw issue(`${label}长袖仍然横向摊开，请重试商品图重绘。`);

 // Trim excess studio space without stretching or reapplying the input mask.
 const pad=Math.ceil(Math.max(b.width,b.height)*.04);
 const left=Math.max(0,b.left-pad),top=Math.max(0,b.top-pad);
 const region={left,top,width:Math.min(width,b.left+b.width+pad)-left,height:Math.min(height,b.top+b.height+pad)-top};
 const png=await sharp(pixels,{raw}).extract(region).png().toBuffer();
 if(png.length>3*1024*1024)throw issue('商品图过大，请降低生图分辨率后重试。');
 return {...panel,stats:b,png};
}
