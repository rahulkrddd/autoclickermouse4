'use strict';
const CACHE=__STORE_CACHE_NAME__,OFFLINE='/pwa/offline.html';
const ORIGIN=self.location.origin;
const PAGES=['/','/offers','/policies','/contact-us','/app'];
const JSON_PATHS=['/api/offers','/api/app/catalog-menu','/api/site-content/policies','/api/banners'];
const CORE=['/js/home-banners.js?v=offline-photos-1','/js/store-saved-catalog.js?v=4','/js/store.js?v=offline-home-4','/js/swr-cache.js?v=mg1k3-fast-1','/site-context.js','/icons/store-product-box.svg','/js/store-pwa-offline.js?v=9','/css/store-pwa-offline.css?v=5','/css/store-chrome.css?v=menu-2','/js/store-pwa.js?v=menu-2','/pwa/icon-192.png'];
// Keep compatible thumbnails across menu-only upgrades.
const THUMBS=CACHE.replace(/v\d+$/,'v6')+'-thumbs';
const PRODUCT_PHOTOS=THUMBS+'-shared', PHOTO_LIMIT=64;
const productPath=/^\/api\/app\/menu-thumb\/([^/?#]+)\/([a-f0-9]{20})$/;
const photoKey=slug=>'/api/app/menu-thumb/'+slug+'/00000000000000000000';
const photoJobs=new Map();
const photoMeta=(response,version)=>new Response(response.body,{headers:{'Content-Type':'image/webp','Cache-Control':'no-store','X-Store-Photo-Version':version}});
async function migratePhotos(){
 const dest=await caches.open(PRODUCT_PHOTOS);let count=(await dest.keys()).length;
 for(const legacy of [THUMBS+'-home',THUMBS]){
  if(!(await caches.keys()).includes(legacy))continue;
  const old=await caches.open(legacy);
  for(const entry of (await old.keys()).reverse()){
   if(count>=PHOTO_LIMIT)break;
   const url=new URL(entry.url||entry,ORIGIN),parts=url.pathname.match(productPath);if(!parts)continue;
   const key=photoKey(parts[1]);if(await dest.match(key))continue;
   const photo=await old.match(entry);if(!photo?.ok||!photo.headers.get('Content-Type')?.startsWith('image/webp'))continue;
   // Legacy 96px photos remain available offline; online requests upgrade them in place.
   await dest.put(key,photoMeta(photo,legacy===THUMBS+'-home'?parts[2]:''));count++;
  }
 }
}
async function productPhoto(parts,cacheOnly){
 const [,slug,version]=parts,key=photoKey(slug),cache=await caches.open(PRODUCT_PHOTOS),hit=await cache.match(key);
 if(cacheOnly)return hit||new Response(null,{status:404});
 if(hit?.headers.get('X-Store-Photo-Version')===version)return hit;
 const active=photoJobs.get(key);
 if(active){await active.catch(()=>{});return productPhoto(parts,false);}
 const job=(async()=>{
  const response=await fetch('/api/app/menu-thumb/'+slug+'/'+version+'?size=home',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(22000)});
  if(!response.ok||!response.headers.get('Content-Type')?.startsWith('image/webp'))return hit||response;
  const photo=photoMeta(response,version);
  try{await cache.put(key,photo.clone());const keys=await cache.keys();await Promise.all(keys.filter(k=>new URL(k.url||k,ORIGIN).pathname!==key).slice(0,Math.max(0,keys.length-PHOTO_LIMIT)).map(k=>cache.delete(k)));}catch{}
  return photo;
 })().catch(()=>hit||Response.error()).finally(()=>photoJobs.delete(key));
 photoJobs.set(key,job);return job;
}
const inflight=new Map();
let warmedAt=0,warming;
function local(value,base=ORIGIN){try{const u=new URL(String(value).replace(/&amp;/g,'&'),base);return u.origin===ORIGIN?u:null;}catch{return null;}}
function asset(u){return u&&(/^\/(css|js|images|svg|icons|logo)\/[a-z0-9_./-]+\.(css|js|svg|png|jpe?g|webp|gif|ico|woff2?)$/i.test(u.pathname)||['/redesign.js','/site-context.js','/favicon.ico','/pwa/icon-192.png','/pwa/icon-512.png','/manifest.webmanifest'].includes(u.pathname));}
function refresh(key,kind){
 if(inflight.has(key))return inflight.get(key);
 const job=(async()=>{
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),7500);
  try{
   const response=await fetch(key,{credentials:'omit',cache:'no-store',redirect:'error',signal:abort.signal,headers:kind==='page'?{Accept:'text/html'}:kind==='json'?{Accept:'application/json'}:{}});
   const type=response.headers.get('Content-Type')||'';
   if(!response.ok||(kind==='page'&&!type.includes('text/html'))||(kind==='json'&&!type.includes('application/json'))||(kind==='asset'&&type.includes('text/html')))return response;
   const cache=await caches.open(CACHE);
   const prev=await cache.match(key),version=response.headers.get('ETag');
   let changed=!prev||!version||prev.headers.get('ETag')!==version;
   if(changed&&prev&&(kind==='json'||key==='/contact-us'))changed=(await prev.text())!==(await response.clone().text());
   if(changed)try{await cache.put(key,response.clone());}catch{changed=false;}
   if(changed&&(kind==='json'||key==='/contact-us')){
    const clients=await self.clients.matchAll({type:'window'});for(const client of clients)client.postMessage({type:'store-cache-updated',path:key});
   }
   return response;
  }finally{clearTimeout(timer);}
 })().finally(()=>inflight.delete(key));
 inflight.set(key,job);return job;
}
async function warm(){
 if(warming)return warming;
 if(Date.now()-warmedAt<120000)return;
 warming=(async()=>{
  const paths=new Set(CORE);let n=0;
  async function prepare(key,depth=0){
   if(depth>4||n++>100)return;
   const response=await refresh(key,'asset').catch(()=>null);if(!response?.ok||!key.split('?')[0].endsWith('.css'))return;
   const base=new URL(key,ORIGIN),css=await response.clone().text();
   await Promise.all([...css.matchAll(/@import\s+(?:url\(\s*)?["']?([^"'\s;)]+)/gi)].map(m=>local(m[1],base)).filter(asset).map(u=>add(u.pathname+u.search,depth+1)));
  }
  function add(key,depth){if(paths.has(key))return;paths.add(key);return prepare(key,depth);}
  await Promise.allSettled([
   ...CORE.map(key=>prepare(key)),...JSON_PATHS.map(key=>refresh(key,'json')),
   ...PAGES.map(async key=>{
    const response=await refresh(key,'page');if(!response.ok)return;
    const html=await response.clone().text();
    const urls=[...html.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)].map(m=>local(m[1])).filter(asset);
    await Promise.allSettled(urls.map(u=>add(u.pathname+u.search,0)));
   })
  ]);
  warmedAt=Date.now();
 })().finally(()=>warming=null);
 return warming;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);await cache.add(OFFLINE);await warm();
 // Keep the installed version active if the replacement cannot start offline.
 if(!(await cache.match('/'))||!(await Promise.all(CORE.map(key=>cache.match(key)))).every(Boolean))throw Error('Offline storefront core not ready');
 const catalog='/api/app/catalog-menu';
 if(!await cache.match(catalog))for(const version of ['v13','v12','v11','v10','v9','v8','v7','v6','v5']){
  const saved=await caches.match(catalog,{cacheName:CACHE.replace(/v\d+$/,version)});
  if(saved){await cache.put(catalog,saved);break;}
 }
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const prefix=CACHE.replace(/v\d+$/,'');
 let migrated=false;try{await migratePhotos();migrated=true;}catch{}
 await Promise.all((await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==CACHE&&![PRODUCT_PHOTOS,THUMBS+'-banners',...(!migrated?[THUMBS,THUMBS+'-home']:[])].includes(key)).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
 if(event.data==='WARM_STOREFRONT')event.waitUntil(warm());
});
async function offline(){return await caches.match(OFFLINE,{cacheName:CACHE})||new Response('No internet connection. Reconnect and try again.',{status:503,headers:{'Content-Type':'text/plain'}});}
function pageKey(u){
 const alias={'/index.html':'/','/offers.html':'/offers','/policies.html':'/policies'};
 const path=u.pathname.replace(/\/$/,'')||'/',key=alias[path]||path;
 return PAGES.includes(key)&&[...u.searchParams.keys()].every(k=>key==='/'&&['app-launch','category','q','offerCoupon','coupon','couponScope','app'].includes(k))?key:null;
}
function background(event,key,kind){
 const req=event.request;
 const cached=caches.match(key,{cacheName:CACHE});
 const cacheRead=req.headers.get('X-Store-Read-Cache')==='1';
 const job=cached.then(hit=>cacheRead&&(hit||key==='/api/app/catalog-menu')?hit:refresh(key,kind)).catch(()=>null);
 event.waitUntil(job.then(()=>{}));
 event.respondWith((async()=>{
  const hit=await cached;if(hit)return hit;
  const result=await job;
  return result?.clone()||(kind==='page'?offline():kind==='json'?new Response(JSON.stringify({message:'Internet connection is not available.'}),{status:503,headers:{'Content-Type':'application/json','X-Store-Offline':'1'}}):Response.error());
 })());
}
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==ORIGIN)return;
 if(r.mode==='navigate'){
  const key=pageKey(u);if(key){background(event,key,'page');return;}
  if(/^\/(?:admin(?:\/|$)|api(?:\/|$)|webhooks(?:\/|$))/.test(u.pathname))return;
  event.respondWith(fetch(r,{cache:'no-store'}).catch(offline));return;
 }
 if(!u.search&&u.pathname==='/contact-us'&&(r.headers.get('X-Store-Read-Cache')==='1'||r.headers.get('X-Store-Refresh')==='1')){background(event,u.pathname,'page');return;}
 if(!u.search&&JSON_PATHS.includes(u.pathname)){background(event,u.pathname,'json');return;}
 const productPreview=u.pathname.match(productPath),bannerPreview=/^\/api\/app\/banner-preview\/[^/?#]+\/(?:mobile|desktop)\/[a-f0-9]{20}$/.test(u.pathname);
 if(r.destination==='image'||r.destination===''){
  if(productPreview&&(!u.search||u.search==='?size=home')){
   event.respondWith(productPhoto(productPreview,r.headers.get('X-Store-Read-Cache')==='1').catch(()=>Response.error()));return;
  }
 }
 if((r.destination==='image'||r.destination==='')&&bannerPreview&&!u.search){
  const bucket=THUMBS+'-banners',key=u.pathname,max=12;
  const job=(async()=>{const cache=await caches.open(bucket),hit=await cache.match(key);if(hit)return hit;
   if(r.headers.get('X-Store-Read-Cache')==='1')return new Response(null,{status:404});
   const response=await fetch(key,{credentials:'omit',signal:AbortSignal.timeout(22000)});
   if(response.ok&&response.headers.get('Content-Type')?.startsWith('image/webp'))try{await cache.put(key,response.clone());const keys=await cache.keys();await Promise.all(keys.slice(0,Math.max(0,keys.length-max)).map(key=>cache.delete(key)));}catch{}
   return response;
  })().catch(()=>Response.error());event.respondWith(job);return;
 }
 if(asset(u)&&u.search.length<=120&&['script','style','image','font','manifest'].includes(r.destination)){
  // Assets are cached only from the public shell or from a controlled storefront page.
  const ref=local(r.referrer);if(ref&&/\/admin(?:\.html|\/|$)/.test(ref.pathname))return;
  if(r.destination==='image'&&!/^(\/logo\/|\/svg\/|\/icons\/|\/pwa\/)/.test(u.pathname))return;
  const key=u.pathname+u.search;
  const hit=caches.match(key,{cacheName:CACHE});
  const net=hit.then(value=>value||refresh(key,'asset')).catch(()=>null);
  event.waitUntil(net.then(()=>{}));event.respondWith(net.then(value=>value?.clone()||Response.error()));return;
 }
 if(/^\/api\/products(?:\/|$)/.test(u.pathname))event.respondWith(fetch(r,{cache:'no-store'}).catch(()=>new Response(JSON.stringify({message:'Internet connection is not available.'}),{status:503,headers:{'Content-Type':'application/json','X-Store-Offline':'1'}})));
});
// Log bounded reason codes only; never send raw push payloads or browser keys.
const pushLog=reason=>fetch('/api/push/client-error',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason})}).catch(()=>{});
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let data;try{data=event.data?.json();if(!data||typeof data.title!=='string')throw Error();}catch{await pushLog('service_worker_payload_invalid');return;}
 const url=typeof data.url==='string'&&data.url.startsWith('/')&&!data.url.startsWith('//')&&!data.url.includes('\\')?data.url:'/offers';
 try{await self.registration.showNotification(data.title.slice(0,80),{body:String(data.body||'').slice(0,180),icon:'/pwa/icon-192.png',badge:'/pwa/icon-192.png',tag:String(data.tag||'store-update').slice(0,100),data:{url}});}catch{await pushLog('service_worker_display_failed');}
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();event.waitUntil((async()=>{
 const target=new URL(event.notification.data?.url||'/offers',self.location.origin);if(target.origin!==self.location.origin)return;
 const windows=await clients.matchAll({type:'window',includeUncontrolled:true}),existing=windows.find(c=>c.url===target.href);if(existing){await existing.focus();return;}await clients.openWindow(target.href);
 })().catch(()=>pushLog('service_worker_click_failed')));
});
