// Synthetic EAN-13 artwork made from the published module patterns, no decoder dependency.
const left=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
const right=left.map(code=>code.replace(/[01]/g,x=>x==='0'?'1':'0'));
const group=right.map(code=>[...code].reverse().join(''));
export function barcodeModules(isbn){
 if(!/^\d{13}$/.test(isbn))throw Error('Expected 13 fixture digits');
 const digits=[...isbn].map(Number);
 return '101'+digits.slice(1,7).map((d,i)=>parity[digits[0]][i]==='L'?left[d]:group[d]).join('')+
  '01010'+digits.slice(7).map(d=>right[d]).join('')+'101';
}
export const injectBarcode=(isbn,{rotate=false}={})=>`(async()=>{
 const bits=${JSON.stringify(barcodeModules(isbn))},source=document.createElement('canvas');
 source.width=490;source.height=230;
 const g=source.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,490,230);g.fillStyle='#121212';
 [...bits].forEach((bit,x)=>{if(bit==='1')g.fillRect(55+x*4,55,4,120)});
 const cv=${rotate}?(function(){const c=document.createElement('canvas');c.width=230;c.height=490;const ctx=c.getContext('2d');ctx.translate(230,0);ctx.rotate(Math.PI/2);ctx.drawImage(source,0,0);return c;})():source;
 const blob=await new Promise(r=>cv.toBlob(r,'image/png')),files=new DataTransfer();
 files.items.add(new File([blob],'synthetic-ean13.png',{type:'image/png'}));
 const input=document.querySelector('[data-isbn-photo]');input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));
})()`;
