'use strict';
const CACHE=__STORE_CACHE_NAME__,OFFLINE='/pwa/offline.html';
const ORIGIN=self.location.origin, FALLBACK_HTML=__STORE_OFFLINE_HTML__;
const HOME_IMAGES=CACHE.replace(/v\d+$/,'v21')+'-catalog-images';
const PAGES=['/','/offers','/policies','/contact-us','/app'];
const JSON_PATHS=['/api/offers','/api/app/catalog-menu','/api/site-content/policies','/api/banners'];
const PRODUCT_SHELL='/pwa/product-offline.html';
const CORE=['/js/video-studio-sections.js?v=3','/css/video-studio.css?v=4','/js/video-studio-model.js?v=4','/js/video-studio-render.js?v=3','/js/video-studio-home.js?v=3','/js/homepage-sections.js?v=video-studio-1','/js/home-product-cache.js?v=1','/js/product-offline.js?v=2','/css/homepage-editor.css?v=1','/css/homepage-editor.css?v=7','/css/homepage-editor.css?v=price-row-1','/js/homepage-design.js?v=4','/js/homepage-sections.js?v=1','/js/homepage-cards.js?v=6','/js/home-banners.js?v=offline-photos-1','/js/store-saved-catalog.js?v=4','/js/store.js?v=offline-shell-v11','/js/home-catalog-snapshot.js?v=2','/js/swr-cache.js?v=mg1k3-fast-1','/site-context.js','/icons/store-product-box.svg','/js/store-pwa-offline.js?v=11','/css/store-pwa-offline.css?v=5','/css/store-chrome.css?v=menu-2','/js/store-pwa.js?v=install-fallback-3','/pwa/icon-192.png'];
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
function asset(u){return u&&(/^\/(css|js|images|svg|icons|logo)\/[a-z0-9_./-]+\.(css|js|svg|png|jpe?g|webp|gif|ico|woff2?)$/i.test(u.pathname)||['/redesign.js','/WEBSITE_DESIGN.js','/site-context.js','/favicon.ico','/pwa/icon-192.png','/pwa/icon-512.png','/manifest.webmanifest'].includes(u.pathname));}
const keyOf=u=>u.pathname+u.search;
const styleKey=k=>/\.css(?:\?|$)/i.test(k);
const scriptKey=k=>/\.js(?:\?|$)/i.test(k);
function assetOK(response,key){
 const type=response?.headers.get('Content-Type')||'';
 return !!response?.ok && (styleKey(key)?/text\/css/i.test(type):scriptKey(key)?/(?:javascript|ecmascript)/i.test(type):!type.includes('text/html'));
}
function dependencies(text,key,css){
 const pattern=css?/@import\s+(?:url\(\s*)?["']?([^"'\s;)]+)/gi:/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi;
 return [...new Set([...text.matchAll(pattern)].map(m=>local(m[1],new URL(key,ORIGIN))).filter(Boolean).map(keyOf).filter(k=>styleKey(k)||(!css&&scriptKey(k))))];
}
async function shellReady(response,key,repair=false){
 if(!response?.ok||!response.headers.get('Content-Type')?.includes('text/html'))return false;
 const cache=await caches.open(CACHE),seen=new Set();
 async function check(path){
  if(seen.has(path))return true;
  if(seen.size>=160||!asset(local(path)))return false;
  seen.add(path);
  let hit=await cache.match(path);
  if(!assetOK(hit,path)&&repair){await refresh(path,'asset').catch(()=>null);hit=await cache.match(path);}
  if(!assetOK(hit,path))return false;
  if(!styleKey(path))return true;
  const imports=dependencies(await hit.text(),path,true);
  return (await Promise.all(imports.map(check))).every(Boolean);
 }
 const refs=dependencies(await response.clone().text(),key,false);
 return refs.length>0&&(await Promise.all(refs.map(check))).every(Boolean);
}
function refresh(key,kind){
 if(inflight.has(key))return inflight.get(key);
 const job=(async()=>{
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),7500);
  try{
   const response=await fetch(key,{credentials:'omit',cache:'no-store',redirect:'error',signal:abort.signal,headers:kind==='page'?{Accept:'text/html'}:kind==='json'?{Accept:'application/json'}:{}});
   const type=response.headers.get('Content-Type')||'';
   if(!response.ok||(kind==='page'&&!type.includes('text/html'))||(kind==='json'&&!type.includes('application/json'))||(kind==='asset'&&!assetOK(response,key)))return response;
   const cache=await caches.open(CACHE);
   if(kind==='page'&&!await shellReady(response,key,true))return response;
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
   refresh(PRODUCT_SHELL,'page'),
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
 const cache=await caches.open(CACHE);
 // The Home document and its exact CSS/JS are the only launch prerequisites.
 // Do not wait for secondary pages, menu APIs, icons or optional warm-up.
 await refresh('/','page').catch(()=>null);
 if(!await shellReady(await cache.match('/'),'/'))throw Error('Offline storefront Home not ready');
 const catalog='/api/app/catalog-menu';
 if(!await cache.match(catalog))for(const version of ['v13','v12','v11','v10','v9','v8','v7','v6','v5']){
  const saved=await caches.match(catalog,{cacheName:CACHE.replace(/v\d+$/,version)});
  if(saved){await cache.put(catalog,saved);break;}
 }
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const prefix=CACHE.replace(/v\d+$/,'');
 let migrated=false;try{await migratePhotos();migrated=true;}catch{}
 await Promise.all((await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==CACHE&&![HOME_IMAGES,PRODUCT_PHOTOS,THUMBS+'-banners',...(!migrated?[THUMBS,THUMBS+'-home']:[])].includes(key)).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
 if(event.data==='WARM_STOREFRONT')event.waitUntil(warm());
});
function offline(){return new Response(FALLBACK_HTML,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});}
async function savedPage(key){
 const hit=await caches.match(key,{cacheName:CACHE});
 return await shellReady(hit,key).catch(()=>false)?hit:null;
}
async function homeFallback(u,referrer){
 if(!await savedPage('/'))return offline();
 const target=new URL('/?offline-page=1',ORIGIN),ref=local(referrer);
 if(u.searchParams.get('app-launch')==='1'||ref?.searchParams.get('app-launch')==='1')target.searchParams.set('app-launch','1');
 return Response.redirect(target.href,302);
}
function navigateCached(event,key){
 const cached=savedPage(key).catch(()=>null);
 const fresh=refresh(key,'page').catch(()=>null);
 event.waitUntil(fresh.then(()=>{}));
 event.respondWith((async()=>{
  // Prefer a fresh published Hero on Home without delaying a usable offline shell indefinitely.
  const hit=await cached;
  if(hit&&key!=='/')return hit;
  if(hit){
   let timer;
   const live=await Promise.race([fresh,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1000);})]);
   clearTimeout(timer);
   return live?.ok&&live.headers.get('Content-Type')?.includes('text/html')?live.clone():hit;
  }
  const response=await fresh;if(response?.ok&&await shellReady(response,key).catch(()=>false))return response.clone();
  return key==='/'?offline():homeFallback(new URL(event.request.url),event.request.referrer);
 })());
}
function pageKey(u){
 const alias={'/index.html':'/','/offers.html':'/offers','/policies.html':'/policies'};
 const path=u.pathname.replace(/\/$/,'')||'/',key=alias[path]||path;
 // Home query parameters are read by the client; the public HTML shell is the same.
 if(key==='/')return key;
 if(key==='/app'&&[...u.searchParams.keys()].every(k=>k==='check'))return key;
 return PAGES.includes(key)&&!u.search?key:null;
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
  const key=pageKey(u);if(key){navigateCached(event,key);return;}
  if(/^\/(?:admin(?:\.html|\/|$)|api(?:\/|$)|webhooks(?:\/|$))/.test(u.pathname))return;
  const product=/^\/product\/[^/]+\/?$/.test(u.pathname);
  event.respondWith((async()=>{
   const live=await fetch(r,{cache:'no-store',signal:AbortSignal.timeout(7500)}).catch(()=>null);
   if(live&&![502,503,504].includes(live.status))return live;
   if(product){const shell=await savedPage(PRODUCT_SHELL).catch(()=>null);if(shell)return shell;}
   if(u.pathname==='/'||u.pathname==='/index.html')return offline();
   return homeFallback(u,r.referrer);
  })());return;
 }
 if(r.destination==='image'&&u.pathname==='/pwa/saved-catalog-image'){
  event.respondWith(caches.match(u.href,{cacheName:HOME_IMAGES}).then(hit=>hit||Response.error()).catch(()=>Response.error()));return;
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
  const net=hit.then(value=>assetOK(value,key)?value:refresh(key,'asset')).catch(()=>null);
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
