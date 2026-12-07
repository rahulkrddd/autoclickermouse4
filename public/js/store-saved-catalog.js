(()=>{
'use strict';
const endpoint='/api/app/catalog-menu';let reading;
const thumbnail=value=>typeof value==='string'&&/^\/api\/app\/menu-thumb\/[^/?#]+\/[a-f0-9]{20}$/.test(value)?value:'';
function normalize(rows){
 if(!Array.isArray(rows))return null;
 const seen=new Set(),result=[];
 for(const row of rows){
  const slug=typeof row?.slug==='string'?row.slug.trim():'';
  if(!slug||slug==='.'||slug==='..'||slug.length>240||/[\/\\\x00-\x1f]/.test(slug)||seen.has(slug))continue;
  seen.add(slug);result.push({slug,name:String(row.name||slug).slice(0,240),category:String(row.category||'').trim().slice(0,180),thumbnailUrl:thumbnail(row.thumbnailUrl)});
 }return result;
}
function home(){
 const site=window.__SITE_ID__;
 if(typeof site!=='string'||!site.trim())return null;
 try{if(window.publicDataCache)return normalize(window.publicDataCache.read('catalog'));
  const item=JSON.parse(localStorage.getItem('acm:public:v1:'+site+':catalog')||'null');
  return item&&Date.now()-item.at<7*86400000?normalize(item.data):null;
 }catch{return null;}
}
function menu(){
 if(!navigator.serviceWorker?.controller)return Promise.resolve(null);
 if(!reading)reading=fetch(endpoint,{cache:'no-store',headers:{'X-Store-Read-Cache':'1'}}).then(r=>r.ok?r.json():null).then(normalize).catch(()=>null).finally(()=>{reading=null;});
 return reading;
}
function combine(rows,menuRows){
 if(rows===null)return menuRows;
 const pics=new Map((menuRows||[]).map(row=>[row.slug,row.thumbnailUrl]));
 return rows.map(row=>({...row,thumbnailUrl:pics.get(row.slug)||row.thumbnailUrl}));
}
async function cachedImage(url){
 if(!navigator.serviceWorker?.controller||!safePreview(url))return null;
 try{
  const r=await fetch(url,{headers:{'X-Store-Read-Cache':'1'},signal:AbortSignal.timeout(2500)});
  if(!r.ok||!r.headers.get('Content-Type')?.startsWith('image/webp'))return null;
  const blob=await r.blob();if(!blob.size||blob.size>750000)return null;
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
  const img=new Image();img.decoding='async';img.src=data;
  await img.decode();return img.naturalWidth?img:null;
 }catch{return null;}
}
const safePreview=url=>typeof url==='string'&&/^\/api\/app\/(?:menu-thumb\/[^/?#]+\/[a-f0-9]{20}(?:\?size=home)?|banner-preview\/[^/?#]+\/(?:mobile|desktop)\/[a-f0-9]{20})$/.test(url);
const warming=new Map(), warmed=new Set();let queue=Promise.resolve();
function warm(url){
 if(!safePreview(url)||!navigator.serviceWorker?.controller||navigator.onLine===false||warmed.has(url))return Promise.resolve();
 if(warming.has(url))return warming.get(url);
 if(warming.size>=20)return Promise.resolve();
 const job=queue.then(async()=>{if(navigator.onLine===false)return;try{
  const r=await fetch(url,{signal:AbortSignal.timeout(24000)});
  if(r.ok&&r.headers.get('Content-Type')?.startsWith('image/webp')){await r.blob();warmed.add(url);if(url.startsWith('/api/app/menu-thumb/'))window.dispatchEvent(new Event('store-product-photo-saved'));if(warmed.size>70)warmed.delete(warmed.values().next().value);}
 }catch{}}).finally(()=>warming.delete(url));
 queue=job;warming.set(url,job);return job;
}
const productImage=slug=>typeof slug==='string'&&slug&&slug.length<=240?cachedImage('/api/app/menu-thumb/'+encodeURIComponent(slug)+'/00000000000000000000'):Promise.resolve(null);
window.StoreSavedCatalog={home,menu,combine,cachedImage,productImage,warm};
})();
