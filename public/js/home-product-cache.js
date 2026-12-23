(()=>{
'use strict';
const limit=8,site=window.__SITE_ID__;
if(!site)return;
const key=`acm:home-products:v1:${site}`,legacy=`acm:public:v1:${site}:`;
const slugOk=s=>typeof s==='string'&&s.length>0&&s.length<=240;
const text=(v,n)=>String(v??'').slice(0,n);
function rows(){try{const x=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(x)?x.filter(e=>slugOk(e?.card?.slug)).slice(-limit):[]}catch{return[]}}
function write(entries){try{localStorage.setItem(key,JSON.stringify(entries.slice(-limit)));return true}catch{return false}}
function card(p){const o={};for(const k of ['id','_id','slug','name','category','shortDescription','description','image','badge','currency','storeCurrency'])o[k]=text(p[k],k==='description'?500:1000);for(const k of ['price','oldPrice','stock'])o[k]=p[k]==null?null:Number(p[k]);for(const k of ['featured','active','priceUnavailable','addToCartEnabled','buyNowEnabled'])if(typeof p[k]==='boolean')o[k]=p[k];return o;}
function seed(items){const list=rows();for(const p of items.slice(0,limit)){if(!slugOk(p?.slug))continue;const i=list.findIndex(e=>e.card.slug===p.slug);if(i>=0)list[i]={...list[i],card:card(p)};else if(list.length<limit)list.push({card:card(p)});}write(list);}
function save(p){if(!slugOk(p?.slug)||!p.id||!p.name||p.priceUnavailable)return false;
 const list=rows(),old=list.find(e=>e.card.slug===p.slug);
 const detail={...card(p),description:text(p.description||p.shortDescription,16000),variants:(Array.isArray(p.variants)?p.variants:[]).slice(0,100).filter(v=>v.active!==false).map(v=>({id:text(v.variantId,120),name:text(v.name||v.label||v.title||Object.values(v.attributes||{}).join(' / ')||v.variantId,240),price:Number(v.price),currency:text(v.currency||p.currency,3)})),features:(Array.isArray(p.features)?p.features:[]).slice(0,30).map(v=>text(v,500))};
 return write([...list.filter(e=>e.card.slug!==p.slug),{card:card(p),detail,photo:old?.photo||''}]);
}
function remove(slug){write(rows().filter(e=>e.card.slug!==slug));}
const pendingPhotos=new Set();
async function photo(slug){if(!rows().some(e=>e.card.slug===slug)||pendingPhotos.has(slug))return;pendingPhotos.add(slug);try{const response=await fetch('/api/home-product-photo/'+encodeURIComponent(slug),{cache:'no-store'});if(!response.ok)return;const blob=await response.blob();if(blob.type!=='image/webp'||blob.size>220000)return;const data=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(blob)});const list=rows(),entry=list.find(e=>e.card.slug===slug);if(entry){entry.photo=data;write(list);}}catch{}finally{pendingPhotos.delete(slug);}}
try{if(!localStorage.getItem(key)){const old=JSON.parse(localStorage.getItem(legacy+'catalog')||'null');if(Array.isArray(old?.data))seed(old.data);}for(const k of Object.keys(localStorage))if(k===legacy+'catalog'||k.startsWith(legacy+'product:')||k.startsWith(legacy+'snapshot:')||k.startsWith(`acm:swr:v2:${site}:product:`))localStorage.removeItem(k);}catch{}
window.HomeProductCache={rows,seed,save,remove,photo,get:slug=>rows().find(e=>e.card.slug===slug)};
})();
