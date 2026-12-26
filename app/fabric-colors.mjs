// D65 sRGB. Keep in sync with Android FabricColors. Work on opaque cloth only,
// not the matte, and measure the two views independently of pose and crop.
const linear=Array.from({length:256},(_,i)=>{
 const x=i/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
});
function lab([r,g,b]){
 r=linear[r];g=linear[g];b=linear[b];
 const f=t=>t>216/24389?Math.cbrt(t):(24389/27*t+16)/116;
 const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047);
 const y=f(.2126729*r+.7151522*g+.072175*b);
 const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883);
 return [116*y-16,500*(x-y),200*(y-z)];
}

// CIEDE2000, unit parametric factors. Hue angles here are in degrees.
export function deltaE00([l,a,b],[L,A,B]){
 const rad=Math.PI/180,cos=x=>Math.cos(x*rad);
 const ratio=c=>Math.sqrt(c**7/(c**7+25**7));
 const scale=1+.5*(1-ratio((Math.hypot(a,b)+Math.hypot(A,B))/2));
 const c=Math.hypot(a*scale,b),C=Math.hypot(A*scale,B),mean=(c+C)/2;
 const hue=(x,y)=>(Math.atan2(y,x*scale)/rad+360)%360;
 const h=hue(a,b),H=hue(A,B),wrap=Math.abs(H-h)>180;
 const dh=c*C===0?0:H-h+(wrap?(H>h?-360:360):0);
 const m=c*C===0?h+H:(h+H+(wrap?(h+H<360?360:-360):0))/2;
 const t=1-.17*cos(m-30)+.24*cos(2*m)+.32*cos(3*m+6)-.20*cos(4*m-63);
 const k=((l+L)/2-50)**2;
 const dl=(L-l)/(1+.015*k/Math.sqrt(20+k)),dc=(C-c)/(1+.045*mean);
 const dH=2*Math.sqrt(c*C)*Math.sin(dh*rad/2)/(1+.015*mean*t);
 const rt=-2*ratio(mean)*Math.sin(60*rad*Math.exp(-(((m-275)/25)**2)));
 return Math.sqrt(dl*dl+dc*dc+dH*dH+rt*dc*dH);
}

function groups(data){
 const bins=new Map();let count=0;
 // Stratified sample with jitter so a fixed stride cannot miss alternating stripes.
 const n=data.length/4,samples=Math.min(n,32768);
 for(let i=0;i<samples;i++){
  const p=4*Math.floor((i+((i*40503)%65536)/65536)*n/samples);
  if(data[p+3]<224)continue;
  const r=data[p],g=data[p+1],b=data[p+2],key=(r>>4)*256+(g>>4)*16+(b>>4);
  let bin=bins.get(key);
  if(!bin)bins.set(key,bin={n:0,r:0,g:0,b:0});
  bin.n++;bin.r+=r;bin.g+=g;bin.b+=b;count++;
 }
 if(count<32)return [];
 const mean=bin=>[bin.r,bin.g,bin.b].map(v=>Math.round(v/bin.n));
 const peaks=[...bins.values()].sort((a,b)=>b.n-a.n).map(bin=>({...bin,lab:lab(mean(bin))}));
 const out=[];
 // Merge noisy flecks of a weave, allowing more variation in lightness than hue.
 for(const peak of peaks){
  if(!peak.n)continue;
  const group={n:0,r:0,g:0,b:0},[l,a,b]=peak.lab;
  for(const bin of peaks){
   if(!bin.n)continue;
   const [L,A,B]=bin.lab;
   if((.6*(l-L))**2+(a-A)**2+(b-B)**2>11**2)continue;
   group.n+=bin.n;group.r+=bin.r;group.g+=bin.g;group.b+=bin.b;bin.n=0;
  }
  const rgb=mean(group);
  if(group.n>=count*.08)out.push({rgb,lab:lab(rgb),share:group.n/count});
  if(out.length===4)break;
 }
 return out.sort((a,b)=>b.share-a.share);
}
export function fabricPalette(data){
 return groups(data).map(g=>'#'+g.rgb.map(x=>x.toString(16).padStart(2,'0')).join(''));
}

// A shared colour must be a significant, mutually nearest match on both sides.
// Leave unrelated patches and similar colours with ambiguous matches alone.
function matches(front,back,match){
 const pairs=[];
 if(match==='different')return pairs;
 const f=groups(front),b=groups(back);
 const distance=(x,y)=>deltaE00(x.lab,y.lab);
 for(const x of b){
  const [y,second]=[...f].sort((p,q)=>distance(x,p)-distance(x,q));
  if(!y)continue;
  const d=distance(x,y);
  if(d<=3||d>(match==='same'?20:10)||Math.min(x.share,y.share)<.12||Math.abs(x.share-y.share)>.35)continue;
  if(second&&distance(x,second)<d+2||b.some(other=>other!==x&&distance(other,y)<d+2))continue;
  const diff=y.rgb.map((v,i)=>v-x.rgb[i]);
  // Exposure changes can be large. A strong shift of hue is more likely design.
  if(Math.max(...diff)-Math.min(...diff)>(match==='same'?40:25))continue;
  // A short falloff combined with a large shift would reverse a tonal ramp.
  const fade=Math.max(36,1.5*Math.max(...diff.map(Math.abs)));
  pairs.push({base:x.rgb,diff,fade});
 }
 return pairs;
}

// Translate the centre of each cloth colour. Taper by brightness and tint so
// dark folds, fine texture, prints and all alpha values survive the correction.
export function alignFabric(front,back,match='unknown'){
 const pairs=matches(front,back,match);
 if(!pairs.length)return false;
 const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
 for(let p=0;p<back.length;p+=4){
  if(!back[p+3])continue;
  let weight=0,dr=0,dg=0,db=0;
  for(const {base,diff,fade} of pairs){
   const r=back[p]-base[0],g=back[p+1]-base[1],b=back[p+2]-base[2];
   const brightness=(r+2*g+b)/4,tint=Math.max(r,g,b)-Math.min(r,g,b);
   const w=Math.min(1,1-(Math.abs(brightness)-24)/fade,1.5*(1-tint*tint/625));
   if(w<=0)continue;
   weight+=w;dr+=w*diff[0];dg+=w*diff[1];db+=w*diff[2];
  }
  if(!weight)continue;
  const divisor=Math.max(1,weight);
  back[p]=clamp(back[p]+dr/divisor);back[p+1]=clamp(back[p+1]+dg/divisor);back[p+2]=clamp(back[p+2]+db/divisor);
 }
 return true;
}
