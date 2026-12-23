(()=>{
'use strict';
const toggles=['price','oldPrice','discount','badge','description','stock','wishlist','add','buy','alignCards'];
const colors=['card','text','priceColor','badgeColor','badgeText','discountColor','discountText','addColor','addText','buyColor','buyText','cardBorder','addBorder','buyBorder','stockColor','stockText'];
const surfaces={card:'card',badge:'badgeColor',discount:'discountColor',add:'addColor',buy:'buyColor'};
const directions=[0,45,90,135,180,225,270,315];
const defaults=Object.freeze({mode:'pagination',preset:'default',badgeWidth:'full',stockMode:'auto',sections:Object.freeze([]),gradients:Object.freeze({}),desktop:4,mobile:2,ratio:'theme',fit:'theme',gap:null,radius:null,addRadius:null,buyRadius:null,...Object.fromEntries(toggles.map(k=>[k,true])),...Object.fromEntries(colors.map(k=>[k,'']))});
function normalize(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Object.assign(Error('Invalid Homepage settings.'),{status:400});
 const d={...defaults};
 const gift=raw.giftVideo&&typeof raw.giftVideo==='object'?raw.giftVideo:{};
 d.giftVideo={enabled:gift.enabled===true,clip:['Golden-Gift','Purple-Hearts','Green-Celebration','Gift-Envelope'].includes(gift.clip)?gift.clip:'Golden-Gift',position:['hero-before','hero-after','banner-before','banner-after','products-before','products-after'].includes(gift.position)?gift.position:'banner-after'};
 d.sections=Array.isArray(raw.sections)?raw.sections.slice(0,12).map(item=>{
  if(!item||typeof item!=='object')return null;
  const kind=['text','announcement','custom','minimal','festive','shipping','coupon','gift','benefits','countdown','categories','image-text','seasonal'].includes(item.kind)?item.kind:'text';
  const safeText=(value,max)=>String(value??'').replace(/[\x00-\x1f<>]/g,'').trim().slice(0,max);
  const validColor=value=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value)?value.toLowerCase():null;
  const title=safeText(item.title,80),text=safeText(item.text,240);
  if(!title||!text)return null;
  return {id:/^[a-zA-Z0-9_-]{1,48}$/.test(item.id)?item.id:'section-'+String(title.length)+'-'+String(text.length),kind,title,text,background:validColor(item.background)||'#fce8f0',color:validColor(item.color)||'#351e2c',position:item.position==='after'?'after':'before',enabled:item.enabled!==false,
   theme:['default','rose','midnight','botanical','pop','custom'].includes(item.theme)?item.theme:'custom',
   gradient:item.gradient===true,gradientEnd:validColor(item.gradientEnd)||'#a33569',angle:[0,45,90,135,180,225,270,315].includes(Number(item.angle))?Number(item.angle):90,
   align:['left','center','right'].includes(item.align)?item.align:'center',height:['auto','compact','medium','large'].includes(item.height)?item.height:'auto',
   border:Math.max(0,Math.min(8,Number(item.border)||0)),radius:Math.max(0,Math.min(40,Number(item.radius)||12)),
   buttonX:Math.max(-60,Math.min(60,Number(item.buttonX)||0)),buttonY:Math.max(-40,Math.min(40,Number(item.buttonY)||0)),
   mobileButtonX:Math.max(-40,Math.min(40,Number(item.mobileButtonX)||0)),mobileButtonY:Math.max(-32,Math.min(32,Number(item.mobileButtonY)||0)),
   button:safeText(item.button,36),link:(typeof item.link==='string'&&(/^\/(?!\/)[^\s]*$/.test(item.link)||/^https:\/\/[^\s]+$/i.test(item.link)))?item.link:'',
   image:(typeof item.image==='string'&&(/^\/(?!\/)[^\s]*$/.test(item.image)||/^https:\/\/[^\s]+$/i.test(item.image)))?item.image:'',
   animation:['none','fade','slide','shimmer','marquee','pulse'].includes(item.animation)?item.animation:'none',
   speed:['slow','normal','fast'].includes(item.speed)?item.speed:'normal',repeat:item.repeat===true,mobileAnimation:item.mobileAnimation===true,
   device:['all','desktop','mobile'].includes(item.device)?item.device:'all',
   start:typeof item.start==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(item.start)?item.start:'',
   end:typeof item.end==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(item.end)?item.end:''};
 }).filter(Boolean):[];
 if(['default','rose','midnight','botanical','pop','custom'].includes(raw.preset))d.preset=raw.preset;
 if(['full','compact'].includes(raw.badgeWidth))d.badgeWidth=raw.badgeWidth;
 if(['pagination','infinite'].includes(raw.mode))d.mode=raw.mode;
 if(['theme','contain','cover'].includes(raw.fit))d.fit=raw.fit;
 if(['theme','1 / 1','4 / 3','3 / 4'].includes(raw.ratio))d.ratio=raw.ratio;
 for(const [k,min,max] of [['desktop',2,8],['mobile',1,3],['gap',0,32],['radius',0,28],['addRadius',0,28],['buyRadius',0,28]])if(Number.isInteger(raw[k])&&raw[k]>=min&&raw[k]<=max)d[k]=raw[k];
 for(const k of toggles)if(typeof raw[k]==='boolean')d[k]=raw[k];
 for(const k of colors)if(typeof raw[k]==='string'&&/^#[a-f0-9]{6}$/i.test(raw[k]))d[k]=raw[k].toLowerCase();
 d.gradients={};
 for(const [surface,key] of Object.entries(surfaces)){
  const g=raw.gradients?.[surface];
  if(d[key]&&g&&typeof g.end==='string'&&/^#[a-f0-9]{6}$/i.test(g.end)&&directions.includes(g.angle))d.gradients[surface]={end:g.end.toLowerCase(),angle:g.angle};
 }
 return d;
}
const design={defaults,normalize,surfaces,directions};
if(typeof module==='object'&&module.exports)module.exports=design;else window.HomepageDesign=design;
})();
