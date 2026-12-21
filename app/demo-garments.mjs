// Read-only samples used in local demonstration mode.
export const demoGarmentPhoto = p => '/assets/samples/garments/sample-garment-'+p+'-thumb.webp';
export const demoGarments=[
 ['cardigan-blue','雾蓝针织开衫','上装','春秋',8900,'cardigan'],['dress-floral','奶油碎花裙','下装','春秋',9900,'floral-skirt'],['shoes-mary-jane','奶油玛丽珍鞋','鞋袜','四季',6900,'mary-jane'],['sweater-oat','奶油针织衫','上装','秋冬',12900,'long-sleeve'],['trousers-sage','鼠尾草休闲裤','下装','四季',7900,'trousers'],['jacket-beige','杏色外套','外套','秋冬',18000,'puffer'],['tshirt-peach','蜜桃短袖','上装','夏季',3900,'short-sleeve'],['hat-blue','雾蓝针织帽','帽子','秋冬',4900,'knit-beanie'],
 ].map(([id,name,category,season,price,model],i)=>({id:'demo-'+id,name,category,season,price,size:'90',care:i===5?'待洗':'可穿',fit:'合身',photo:demoGarmentPhoto(id),model,demo:true}));
export const demoGarment=id=>demoGarments.find(g=>g.id===id);

// Materialize ordinary, individually removable records only when creating a dev home.
export function starterGarments(){
 const items=demoGarments.map(({id,name,category,season,model})=>[id.slice(5),name,category,season,model]);
 items.push(
  ['skirt','豆沙粉 A 字裙','下装','春秋','skirt'],
  ['canvas-sneaker','海蓝帆布鞋','鞋袜','四季','canvas-sneaker'],
  ['daisy-hat','雏菊遮阳帽','帽子','夏季','daisy-hat'],
  ['dress','玫瑰短袖连衣裙','连体衣','夏季','dress'],
  ['long-dress','浅紫长袖连衣裙','连体衣','春秋','long-dress'],
  ['shorts','休闲短裤','下装','夏季','shorts'],
  ['knee-socks','双杠长筒袜','袜子','春秋','knee-socks'],
  ['ankle-socks','花边短袜','袜子','夏季','ankle-socks'],
  ['bodysuit-striped','条纹连体衣','连体衣','四季'],
  ['bib-whale','小鲸鱼围兜','其他','四季']
 );
 return items.map(([key,name,category,season,model])=>({
  id:'starter-'+key,name,category,season,photo:demoGarmentPhoto(key),
  ...(model?{model}:{}),fit:'合身',care:'可穿',notes:'预置衣物，可删除',_rev:1
 }));
}
