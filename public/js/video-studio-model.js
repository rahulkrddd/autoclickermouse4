(function(root,factory){if(typeof module==='object')module.exports=factory();else root.VideoStudioModel=factory();})(globalThis,()=>{
'use strict';
const slots={'hero-before':'Above Hero','hero-after':'Below Hero','banner-before':'Above Banner','banner-after':'Below Banner','products-before':'Above Product View','products-after':'Below Product View'};
const pages={'/gift-card':'Gift Card','/offers':'Offers','/FAQs':'FAQs','/policies':'Policies','/contact-us':'Contact Us','/':'Homepage'};
const defaults={desktop:{height:320,video:[57,5,39,90],title:[5,27,48,25],cta:[5,58,48,19]},phone:{height:360,video:[15,3,70,62],title:[6,67,88,15],cta:[6,83,88,14]}};
for(const d of Object.values(defaults)){d.caption=[10,82,80,14];d.heading=[5,3,90,12];d.subtitle=[5,16,90,10];}
const text=(v,n)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,n):'';
const num=(v,d,min,max)=>Number.isFinite(v)?Math.min(max,Math.max(min,Math.round(v))):d;
const color=(v,d)=>/^#[0-9a-f]{6}$/i.test(v)?v:d;
function media(v,poster=false){const s=text(v,400);return /^(video|Video)\//.test(s)&&s.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[\\%?#:]/.test(p)&&!p.startsWith('.'))&&(poster?/\.(webp|png|jpe?g|avif)$/i:/\.(webm|mp4)$/i).test(s)?s:'';}
function mediaUrl(v){return '/'+v.split('/').map(encodeURIComponent).join('/');}
function custom(v){const s=text(v,400);if(!s||/[\\\s]/.test(s))return '';try{if(s.startsWith('/')&&!s.startsWith('//')){const u=new URL(s,'https://store.invalid');return u.origin==='https://store.invalid'&&!/^\/(admin|api)(\/|$)/i.test(u.pathname)?s:'';}const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function layout(raw,device){const d=defaults[device],r=raw||{},out={height:num(r.height,d.height,180,1200)};for(const k of ['video','title','cta','caption','heading','subtitle']){const a=Array.isArray(r[k])?r[k]:[],w=num(a[2],d[k][2],10,100),h=num(a[3],d[k][3],8,100);out[k]=[num(a[0],Math.min(d[k][0],100-w),0,100-w),num(a[1],Math.min(d[k][1],100-h),0,100-h),w,h];}return out;}
function block(r={},i=0){const t=r.target||{},type=['category','product','page','custom'].includes(t.type)?t.type:'none',v=text(t.value,400);return {id:/^[a-z0-9-]{1,60}$/i.test(r.id)?r.id:'video-'+i,enabled:r.enabled!==false,clip:media(r.clip),poster:media(r.poster,true),slot:Object.hasOwn(slots,r.slot)?r.slot:'banner-before',title:text(r.title,90),caption:r.caption===undefined?text(r.title,90):text(r.caption,120),captionPosition:r.captionPosition==='overlay'?'overlay':'below',cta:text(r.cta,45),target:{type,value:type==='custom'?custom(v):type==='page'?(Object.hasOwn(pages,v)?v:''):v},device:['desktop','phone'].includes(r.device)?r.device:'all',autoplay:r.autoplay!==false,loop:r.loop!==false,fit:r.fit==='cover'?'cover':'contain',background:['solid','gradient'].includes(r.background)?r.background:'transparent',color:color(r.color,'#fff2f8'),color2:color(r.color2,'#ead9ff'),ink:color(r.ink,'#38243a'),padding:num(r.padding,12,0,40),radius:num(r.radius,16,0,40),width:num(r.width,1000,320,1600),desktop:layout(r.desktop,'desktop'),phone:layout(r.phone,'phone')};}
function normalize(v){const ids=new Set();return (Array.isArray(v)?v:[]).slice(0,12).filter(x=>x&&typeof x==='object').map(block).filter(x=>!ids.has(x.id)&&ids.add(x.id));}
function href(t){return !t?.value?'':t.type==='category'?'/?category='+encodeURIComponent(t.value)+'#grid':t.type==='product'?'/product/'+encodeURIComponent(t.value):t.type==='page'||t.type==='custom'?t.value:'';}
const layouts={clean:'01 Clean Grid',framed:'02 Framed Tiles',edge:'03 Edge-to-Edge',island:'04 Soft Island',caption:'05 Caption Cards',swipe:'06 Swipe Peek',mosaic:'07 Featured Mosaic',cinema:'08 Wide Cinema',pairs:'09 Two Pairs',staggered:'10 Staggered',promo:'Promo Strip',freeform:'Freeform Canvas'};
const themes={peach:['Peach Luxe','#fff5e8','#ffd9c6','#fff9ed','#542043'],ivory:['Ivory Gold','#fffdf4','#f2e3b8','#d3ac62','#4b351b'],lavender:['Lavender Soft','#f8efff','#e9d8fa','#dac1ee','#432555'],emerald:['Emerald Festive','#e7f5eb','#c0e0cb','#80a68b','#173d30'],rose:['Rose Blush','#fff0f4','#f5d2de','#e3a8bf','#612440'],midnight:['Midnight','#202038','#36314e','#665b83','#ffffff'],custom:['Custom','#fff5e8','#ffd9c6','#fff9ed','#542043']};
function section(r={},i=0){const theme=Object.hasOwn(themes,r.theme)?r.theme:'peach',p=themes[theme];const clips=normalize(r.clips).map(b=>{const src=r.clips.find(x=>x?.id===b.id);return {...b,legacyId:/^[a-z0-9-]{1,60}$/i.test(src?.legacyId||'')?src.legacyId:''};});return {id:/^[a-z0-9-]{1,60}$/i.test(r.id||'')?r.id:'section-'+i,name:text(r.name,80)||'Video section',title:text(r.title,90),subtitle:text(r.subtitle,150),slot:Object.hasOwn(slots,r.slot)?r.slot:'banner-before',enabled:r.enabled!==false,device:['desktop','phone'].includes(r.device)?r.device:'all',layout:Object.hasOwn(layouts,r.layout)?r.layout:'clean',frame:['none','section','tile','both'].includes(r.frame)?r.frame:'section',theme,background:['transparent','solid','gradient'].includes(r.background)?r.background:'gradient',color:color(r.color,p[1]),color2:color(r.color2,p[2]),border:color(r.border,p[3]),ink:color(r.ink,p[4]),borderWidth:num(r.borderWidth,2,0,8),radius:num(r.radius,18,0,40),padding:num(r.padding,12,0,40),gap:num(r.gap,12,0,32),width:num(r.width,1080,320,1600),widthMode:r.widthMode==='custom'?'custom':'full',desktopSize:num(r.desktopSize,200,80,360),phoneSize:num(r.phoneSize,160,64,240),shadow:['none','soft','strong'].includes(r.shadow)?r.shadow:'soft',rotate:r.rotate===true,canvasDesktop:layout(r.canvasDesktop,'desktop'),canvasPhone:layout(r.canvasPhone,'phone'),clips};}
function sections(v){const ids=new Set();return (Array.isArray(v)?v:[]).slice(0,12).filter(x=>x&&typeof x==='object').map(section).filter(x=>!ids.has(x.id)&&ids.add(x.id));}
const visible=(b,d)=>b.enabled&&(b.device==='all'||b.device===d);
function categoryKey(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');}
function matching(folder,categories,mappings={}){const mapped=Object.hasOwn(mappings,folder)?mappings[folder]:'';if(mapped&&categories.includes(mapped))return [mapped];const key=categoryKey(folder.split('/').pop());return key?categories.filter(c=>categoryKey(c)===key):[];}
// Curated, ordered looks. Keep content and playback outside the patch.
const variations=[
 ['clean','peach','section','gradient',12,18,12,2,'soft',1],
 ['framed','ivory','both','solid',10,16,12,2,'soft',1],
 ['edge','midnight','section','solid',0,16,0,1,'none',2],
 ['island','lavender','section','gradient',12,22,10,2,'soft',1],
 ['caption','rose','tile','solid',10,14,12,1,'none',1],
 ['swipe','emerald','section','gradient',10,18,10,2,'soft',3],
 ['mosaic','ivory','section','gradient',12,20,12,2,'soft',3],
 ['cinema','midnight','section','gradient',10,14,10,1,'soft',1],
 ['pairs','lavender','section','gradient',10,18,12,2,'none',3],
 ['staggered','rose','tile','gradient',12,18,12,1,'soft',2]
];
function autoTarget(folder,categories,mappings,page){if(Object.hasOwn(pages,page||''))return {type:'page',value:page};const found=matching(folder,categories,mappings);return found.length===1?{type:'category',value:found[0]}:{type:'none',value:''};}
function nextVariation(group,mode='both',device='desktop'){
 if(mode==='size'){const values=device==='phone'?[112,144,176]:[132,164,200,232],key=device==='phone'?'phoneSize':'desktopSize';const n=values.find(x=>x>group[key])||values[0];return {name:'Tile size '+n+' px',patch:{[key]:n}};}
 if(mode==='color'){const keys=Object.keys(themes).filter(k=>k!=='custom'),theme=keys[(keys.indexOf(group.theme)+1)%keys.length];const [name,color,color2,border,ink]=themes[theme];return {name,patch:{theme,color,color2,border,ink}};}
 const count=(group.clips||[]).filter(b=>visible(b,device)&&b.clip).length;
 const start=variations.findIndex(v=>v[0]===group.layout&&v[1]===group.theme);
 for(let i=1;i<=variations.length;i++){
  const [layout,theme,frame,background,gap,radius,padding,borderWidth,shadow,minClips]=variations[(start+i)%variations.length];
  if(layout===group.layout||theme===group.theme||minClips>Math.max(1,count)||(count<3&&['edge','cinema','staggered'].includes(layout)))continue;
  const [name,color,color2,border,ink]=themes[theme];
  return {name:layouts[layout].replace(/^\d+ /,'')+' / '+name,patch:{layout,theme,frame,background,gap,radius,padding,borderWidth,shadow,color,color2,border,ink}};
 }
 return null;
}
return {slots,pages,defaults,media,mediaUrl,block,normalize,href,layouts,themes,section,sections,visible,matching,autoTarget,nextVariation};
});
