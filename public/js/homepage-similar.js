(()=>{
'use strict';
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=channels=>'#'+channels.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
const blend=(color,amount)=>hex(rgb(color).map(n=>n+(amount<0?0-n:255-n)*Math.abs(amount)));
const luma=color=>rgb(color).map(n=>{const x=n/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luma(a),y=luma(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const chooseText=(preferred,...backgrounds)=>[preferred,'#ffffff','#15121a'].filter(Boolean).map(c=>[c,Math.min(...backgrounds.map(bg=>contrast(c,bg)))]).sort((a,b)=>(b[1]>=4.5)-(a[1]>=4.5)||(a[0]===preferred?-1:b[0]===preferred?1:b[1]-a[1]))[0][0];
const fallback={card:'#ffffff',badgeColor:'#c44f7a',discountColor:'#c44f7a',addColor:'#ffffff',buyColor:'#ffd814'};
const variants=[['Soft tint',.18,45],['Rich shade',-.18,135],['Muted wash',.32,90],['Deep accent',-.32,180],['Silk gradient',.08,225],['Bold gradient',-.08,315]];
function generate(raw,batch,design){
 const base=design.normalize(raw),round=Math.max(0,Number.isSafeInteger(batch)?batch:0);
 const drift=((round%24)+1)*.004;
 return variants.map(([name,delta,angle],i)=>{
  const d={...base,preset:'custom',gradients:{}};
  for(const [surface,key] of Object.entries(design.surfaces)){
   const start=base[key]||fallback[key],previous=base.gradients[surface];
   const change=delta+(delta<0?-drift:drift);
   d[key]=blend(start,change);
   if(previous||i>=4){const end=previous?.end||start;d.gradients[surface]={end:blend(end,delta+(delta<0?-.13:.13)),angle:(angle+45*(round%8))%360};}
   const textKey={card:'text',badge:'badgeText',discount:'discountText',add:'addText',buy:'buyText'}[surface];
   d[textKey]=chooseText(base[textKey],d[key],d.gradients[surface]?.end||d[key]);
  }
  d.priceColor=chooseText(base.priceColor,d.card,d.gradients.card?.end||d.card);
  return {name,design:design.normalize(d)};
 });
}
if(typeof module==='object'&&module.exports)module.exports={generate};else window.HomepageSimilar={generate};
})();
