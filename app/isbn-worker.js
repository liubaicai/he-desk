/* Same-origin, locally installed Apache-2.0 ZXing; no remote fetch or image upload. */
importScripts('/vendor/isbn-decoder.js');
const {BarcodeFormat,BinaryBitmap,DecodeHintType,HybridBinarizer,MultiFormatReader,RGBLuminanceSource,NotFoundException,ChecksumException,FormatException}=self.ZXing;
const hints=new Map([[DecodeHintType.POSSIBLE_FORMATS,[BarcodeFormat.EAN_13]],[DecodeHintType.TRY_HARDER,true]]);
function decode(data,width,height){
 try{
  const source=new RGBLuminanceSource(data,width,height),reader=new MultiFormatReader();
  return reader.decode(new BinaryBitmap(new HybridBinarizer(source)),hints)?.getText()||null;
 }catch(error){
  if(error instanceof NotFoundException||error instanceof ChecksumException||error instanceof FormatException)return null;
  throw error;
 }
}
self.onmessage=({data:{width,height,buffer}})=>{
 try{
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>1440||height>1440||!(buffer instanceof ArrayBuffer)||buffer.byteLength!==4*width*height)throw Error();
  const rgba=new Uint8ClampedArray(buffer),lum=new Uint8ClampedArray(width*height);
  for(let i=0,o=0;i<rgba.length;i+=4,o++)lum[o]=(rgba[i]+rgba[i+1]*2+rgba[i+2])>>>2;
  let rawValue=decode(lum,width,height);
  if(!rawValue){
   const rotated=new Uint8ClampedArray(lum.length);
   for(let y=0;y<height;y++)for(let x=0;x<width;x++)rotated[x*height+height-1-y]=lum[y*width+x];
   rawValue=decode(rotated,height,width);
  }
  self.postMessage({result:rawValue?[{rawValue,format:'ean_13'}]:[]});
 }catch{self.postMessage({error:true});}
};
