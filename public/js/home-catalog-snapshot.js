(()=>{
'use strict';
const site=window.__SITE_ID__;
if(!site)return;
const key=`acm:home-catalog:shell-v2:${site}`,legacy=`acm:home-catalog:shell-v1:${site}`,bucket=`store-${site}-offline-v21-catalog-images`,limit=8;
let revision=0;
function source(value){
 try{if(typeof value!=='string'||!value.trim()||value.length>2400)return '';const u=new URL(value,location.origin);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!/(?:placeholder|no-image|product-box)(?:[./_-]|$)/i.test(u.pathname)?u.href:'';}catch{return '';}
}
function imageKey(src){return new URL('/pwa/saved-catalog-image?src='+encodeURIComponent(src),location.origin).href;}
const validPhoto=value=>typeof value==='string'&&value.length<=240030&&/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
function readKey(name){try{const x=JSON.parse(localStorage.getItem(name)||'null');return x&&Array.isArray(x.products)&&x.products.length<=limit&&x.design&&typeof x.design==='object'?x:null;}catch{return null;}}
function read(){return readKey(key)||readKey(legacy);}
function project(p){
 if(!p||!['string','number'].includes(typeof p.id)||!String(p.id)||typeof p.slug!=='string'||!p.slug||typeof p.name!=='string'||!p.name||p.priceUnavailable)return null;
 const v=window.HomepageCards.storefrontView(p),src=source(v.image);
 if(!src||v.price==null||v.stock==null||!Number.isFinite(Number(v.price))||!Number.isFinite(Number(v.stock)))return null;
 const item={id:String(p.id),slug:p.slug,name:p.name,price:Number(v.price),stock:Number(v.stock),oldPrice:Number(v.oldPrice)||0,image:src,sourceImage:v.image,__savedVariantId:v.__variantId||'',__savedDiscount:Number(p.oldPrice)>Number(p.price)?Math.round((p.oldPrice-p.price)*100/p.oldPrice):0,currency:v.currency||p.currency||'',addToCartEnabled:false,buyNowEnabled:false};
 for(const field of ['category','badge','shortDescription','description'])item[field]=String(p[field]||'').slice(0,1200);
 return item;
}
function decode(src){return new Promise(resolve=>{
 const img=new Image(),finish=ok=>{clearTimeout(timer);img.onload=img.onerror=null;resolve(ok);};
 const timer=setTimeout(()=>finish(false),1800);
 img.onload=()=>finish(img.naturalWidth>0&&img.naturalHeight>0);img.onerror=()=>finish(false);img.src=src;
});}
async function download(p){
 try{
  const query=new URLSearchParams({image:p.sourceImage,variant:p.__savedVariantId});
  const res=await fetch('/api/home-catalog-photo/'+encodeURIComponent(p.slug)+'?'+query,{cache:'no-store',signal:AbortSignal.timeout(8500)});
  if(!res.ok||!res.headers.get('Content-Type')?.startsWith('image/webp'))return null;
  const blob=await res.blob();if(!blob.size||blob.size>180000)return null;
  const photo=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(blob);});
  return validPhoto(photo)&&await decode(photo)?photo:null;
 }catch{return null;}
}
async function save(products,design){
 const current=++revision,items=products.slice(0,limit).map(project).filter(Boolean),previous=readKey(key);
 const old=new Map((previous?.products||[]).filter(p=>validPhoto(p.photo)).map(p=>[JSON.stringify([p.id,p.slug,p.image,p.__savedVariantId]),p.photo]));
 const rows=await Promise.all(items.map(async p=>{
  const photo=old.get(JSON.stringify([p.id,p.slug,p.image,p.__savedVariantId]))||await download(p);
  return photo?{...p,photo}:null;
 }));
 if(current!==revision)return;
 const ready=rows.filter(Boolean);
 // Do not publish a transiently incomplete refresh over a better saved catalog.
 if(products.length&&(!ready.length||(ready.length<items.length&&ready.length<old.size)))return;
 try{localStorage.setItem(key,JSON.stringify({products:ready,design,savedAt:Date.now()}));}catch{}
}
async function available(p){
 if(validPhoto(p?.photo))return await decode(p.photo)?{...p,image:p.photo}:null;
 // v21 recovery uses only an exact cached image URL, never a slug-only thumbnail.
 const src=source(p?.image);if(!src||!navigator.serviceWorker?.controller)return null;
 try{
  const path=imageKey(src);if(!await caches.match(path,{cacheName:bucket}))return null;
  return await decode(path)?{...p,image:path}:null;
 }catch{return null;}
}
window.HomeCatalogSnapshot={read,save,available};
})();
