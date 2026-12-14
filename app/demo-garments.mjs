// Read-only samples used in local demonstration mode.
export const demoGarmentPhoto = p => '/assets/samples/garments/sample-garment-'+p+'-thumb.webp';
export const demoGarments=[
 ['cardigan-blue','雾蓝针织开衫','上装','春秋',8900,'cardigan'],['dress-floral','奶油碎花裙','下装','春秋',9900,'floral-skirt'],['shoes-mary-jane','奶油玛丽珍鞋','鞋袜','四季',6900,'mary-jane'],['sweater-oat','奶油针织衫','上装','秋冬',12900,'long-sleeve'],['trousers-sage','鼠尾草休闲裤','下装','四季',7900,'trousers'],['jacket-beige','杏色外套','外套','秋冬',18000,'puffer'],['tshirt-peach','蜜桃短袖','上装','夏季',3900,'short-sleeve'],['hat-blue','雾蓝针织帽','帽子','秋冬',4900,'knit-beanie'],
 ].map(([id,name,category,season,price,model],i)=>({id:'demo-'+id,name,category,season,price,size:'90',care:i===5?'待洗':'可穿',fit:'合身',photo:demoGarmentPhoto(id),model,demo:true}));
export const demoGarment=id=>demoGarments.find(g=>g.id===id);
