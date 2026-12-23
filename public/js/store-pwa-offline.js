(()=>{
'use strict';
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.matches('[data-store-brand],.site-brand-logo,[data-offline-brand]'))e.target.hidden=true;},true);
const nav=navigator,sw=nav.serviceWorker,path=location.pathname.replace(/\/$/,'')||'/';
const pages=new Set(['/','/index.html','/offers','/offers.html','/policies','/policies.html','/contact-us','/app']);
const dataPaths=new Set(['/api/offers','/api/app/catalog-menu','/api/site-content/policies']);
const app=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||nav.standalone===true||new URLSearchParams(location.search).get('app-launch')==='1';
let unreachable=false,notice,reason,prior,recoveryTimer;
const liveApi=/^\/(?:api\/(?:products(?:\/|$)|payments(?:\/|$)|gift-cards(?:\/|$)|checkout(?:\/|$)|coupon(?:\/|$)|reviews(?:\/|$))|my-orders(?:\/|$)|createOrder(?:\/|$)|verifyPayment(?:\/|$))/;
const offline=()=>nav.onLine===false||unreachable;
function tell({retry,automatic=false,force=false}={}){
 if(!document.body||(!app()&&!force)||notice?.open)return;
 if(automatic&&reason===true)return;
 reason=true;prior=document.activeElement;
 notice??=document.createElement('dialog');
 notice.className='store-offline-dialog';notice.setAttribute('aria-labelledby','store-offline-title');notice.setAttribute('aria-describedby','store-offline-copy');
 notice.innerHTML='<h2 id="store-offline-title">No internet connection</h2><p id="store-offline-copy">Turn on Wi-Fi or mobile data, then try again.</p><div><button type="button" data-dismiss>Close</button><button type="button" data-retry>Try again</button></div>';
 const copy=notice.querySelector('#store-offline-copy');
 if(nav.onLine!==false){notice.querySelector('#store-offline-title').textContent='Cannot reach the store';copy.textContent='The store is not responding. Try again in a moment.';}
 const close=()=>notice.close();notice.querySelector('[data-dismiss]').onclick=close;
 notice.querySelector('[data-retry]').onclick=async e=>{
  const button=e.currentTarget,copy=notice.querySelector('p');button.disabled=true;
  try{
   if(!(await check())){copy.textContent=nav.onLine===false?'Still offline. Turn on Wi-Fi or mobile data, then try again.':'The store is not responding yet. Try again in a moment.';return;}
   close();if(retry)retry();
  }finally{button.disabled=false;}
 };
 notice.onclose=()=>{if(prior?.isConnected)prior.focus();};
 if(!notice.isConnected)document.body.append(notice);notice.showModal();
}
function setUnreachable(value){
 if(unreachable===value)return;unreachable=value;
 if(!value)reason=false;
 window.dispatchEvent(new Event('store-connectivity'));
}
let probing;
function check(){
 if(nav.onLine===false)return Promise.resolve(false);
 if(probing)return probing;
 probing=(async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3000);
  try{const response=await fetch('/api/app/connection',{cache:'no-store',credentials:'omit',signal:controller.signal});// An HTTP response is not a loss of connectivity, even if the probe route is unavailable.
   if(response.headers.get('X-Store-Offline')==='1')return false;
   setUnreachable(false);return true;}
  catch{return false;}finally{clearTimeout(timer);}
 })().finally(()=>probing=null);return probing;
}
const isHome=path==='/'||path==='/index.html';
function recover(){if(unreachable&&nav.onLine!==false)void check();}
function failed(){
 setUnreachable(true);if(!isHome)tell({automatic:true});
 if(nav.onLine!==false&&!recoveryTimer)recoveryTimer=setTimeout(()=>{recoveryTimer=null;recover();},6000);
}
window.addEventListener('focus',recover);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')recover();});
const warm=()=>{if(nav.onLine!==false)sw?.controller?.postMessage('WARM_STOREFRONT');};
window.StoreOffline={offline,show:tell,failed,check,warm};
window.addEventListener('offline',()=>window.dispatchEvent(new Event('store-connectivity')));
window.addEventListener('online',()=>{reason=false;const changed=unreachable;setUnreachable(false);if(!changed)window.dispatchEvent(new Event('store-connectivity'));warm();});
sw?.addEventListener('controllerchange',warm);
function notify(path){window.dispatchEvent(new CustomEvent('store-cache-updated',{detail:path}));}
sw?.addEventListener('message',e=>{if(e.source!==sw.controller||e.data?.type!=='store-cache-updated')return;const key=e.data.path;if(dataPaths.has(key)||key==='/contact-us')notify(key);});
function isOnlineAction(node){
 if(node.matches('[data-online-required],#ordersBtn,[data-footer-admin],#checkout,#buy,#co_apply,#co_pay,[onclick^="buy("],[data-buy-now],[data-order-lookup],#globalSearch'))return true;
 if(!node.matches('a[href]'))return false;
 const raw=node.getAttribute('href');if(!raw||raw.startsWith('#'))return false;
 const url=new URL(node.href,location.href);if(!['http:','https:'].includes(url.protocol))return url.protocol==='mailto:';
 if(url.origin!==location.origin)return true;
 if(/^\/product\/[^/]+\/?$/.test(url.pathname)){try{if(window.HomeProductCache?.get(decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1)))?.detail)return false;}catch{}}
 const target=url.pathname.replace(/\/$/,'')||'/';
 if(url.pathname===location.pathname&&url.search===location.search&&url.hash)return false;
 return !pages.has(target)||(target==='/'&&[...url.searchParams.keys()].some(k=>['category','q','offerCoupon','coupon'].includes(k)));
}
function stop(event){event.preventDefault();event.stopImmediatePropagation();}
document.addEventListener('click',event=>{
 if(event.defaultPrevented||event.button!==0)return;
 const node=event.target.closest('a[href],button,input,[data-online-required]');if(!node)return;
 if(offline()&&node.matches('a[href]')&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
  const target=new URL(node.href,location.href),match=target.pathname.match(/^\/product\/([^/]+)\/?$/);
  if(target.origin===location.origin&&match){
   let detail;try{detail=window.HomeProductCache?.get(decodeURIComponent(match[1]))?.detail;}catch{}
   if(!detail){
    stop(event);
    const notice=document.getElementById('offlinePageNotice');
    if(notice){notice.hidden=false;notice.scrollIntoView({block:'nearest'});}
    else{const home=new URL('/?offline-page=1',location.origin);if(new URLSearchParams(location.search).get('app-launch')==='1')home.searchParams.set('app-launch','1');location.assign(home.href);}
    return;
   }
  }
 }
 if(!isOnlineAction(node))return;
 const saved=node.hasAttribute('data-saved-product');if(!app()&&!saved)return;
 const link=node.matches('a[href]');
 // With a network interface active, use the actual navigation, not a blocking health probe.
 // The service worker handles a real navigation failure without labelling slow Wi-Fi offline.
 if(link&&nav.onLine!==false)return;
 if(offline()){
  stop(event);tell({force:saved,retry:link?()=>location.assign(node.href):undefined});
 }
},true);
document.addEventListener('submit',event=>{
 if(!app()||!offline()||!event.target.closest('form'))return;
 stop(event);tell();
},true);
function productMenuIcon(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 for(const [name,value] of Object.entries({viewBox:'0 0 24 24',width:'22',height:'22',focusable:'false','aria-hidden':'true',fill:'none',stroke:'#9c3a62','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round',class:'app-menu-product-icon'}))svg.setAttribute(name,value);
 const shape=document.createElementNS(ns,'path');shape.setAttribute('d','m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3ZM4 7.5 12 12l8-4.5M12 12v9M8 5.25l8 4.5');svg.append(shape);return svg;
}
function start(){
 if(!app())return;
 const original=window.fetch.bind(window);
 window.fetch=async (input,init)=>{
  let url;try{url=new URL(input instanceof Request?input.url:input,location.href);}catch{}
  const interactive=url?.origin===location.origin&&liveApi.test(url.pathname);
  try{
   const response=await original(input,init);
   if(interactive&&response.headers.get('X-Store-Offline')==='1')failed();
   return response;
  }catch(error){if(interactive&&error instanceof TypeError)failed();throw error;}
 };
 warm();
 const group=document.querySelector('[data-app-products]');
 if(group){
  const outlet=group.querySelector('[data-app-product-list]'),drawer=group.closest('dialog');
  const status=document.createElement('p');status.className='app-menu-catalog-status';status.setAttribute('role','status');
  const content=document.createElement('div');let signature=null,running=null,queued=false,last=0,hasSnapshot=false;
  outlet.replaceChildren(status,content);status.textContent='Loading product categories…';
  function updateStatus(){status.textContent=hasSnapshot?(offline()?'Offline · Last saved catalog':''):offline()?'Product list isn’t saved yet. Connect to the internet to load it.':'Product list is unavailable. Reopen the menu to try again.';}
  function render(rows){
   const next=JSON.stringify(rows);hasSnapshot=true;outlet.removeAttribute('aria-busy');updateStatus();if(next===signature)return;signature=next;
   const oldGroups=new Map([...content.querySelectorAll('details')].map(d=>[d.dataset.category,d]));
   const focused=content.contains(document.activeElement)?document.activeElement.dataset.menuIdentity:null,scroll=drawer?.scrollTop;
   const groups=new Map();for(const item of rows){if(typeof item?.slug!=='string'||!item.slug)continue;const category=String(item.category||'');if(!groups.has(category))groups.set(category,[]);groups.get(category).push(item);}
   function link(url,label,identity,live){const a=document.createElement('a');a.href=url;a.textContent=label;a.dataset.menuIdentity=identity;if(live)a.dataset.onlineRequired='';return a;}
   const list=document.createDocumentFragment();
   if(!groups.size){const empty=document.createElement('p');empty.className='app-menu-catalog-status';empty.textContent='No products are listed.';list.append(empty);}
   for(const [category,items] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
    const previous=oldGroups.get(category),key=JSON.stringify(items);
    if(previous?.dataset.snapshot===key){list.append(previous);continue;}
    const details=document.createElement('details'),summary=document.createElement('summary');details.dataset.category=category;details.dataset.snapshot=key;details.open=previous?.open??false;summary.textContent=`${category||'Uncategorized'} (${items.length})`;summary.dataset.menuIdentity='category:'+category;details.append(summary);
    if(category)details.append(link('/?'+new URLSearchParams({category}),`View all ${category}`,'all:'+category,true));
    for(const p of items){
     const a=link('/product/'+encodeURIComponent(p.slug),p.name||p.slug,'product:'+p.slug,true);a.className='app-menu-product';
     const title=document.createElement('span');title.textContent=a.textContent;
     const tile=document.createElement('span');tile.className='app-menu-thumb';tile.setAttribute('aria-hidden','true');tile.append(productMenuIcon());
     const img=document.createElement('img');img.width=36;img.height=36;img.alt='';img.decoding='async';img.dataset.productSlug=p.slug;
     img.dataset.src=typeof p.thumbnailUrl==='string'&&/^\/api\/app\/menu-thumb\/[^/?#]+\/[a-f0-9]{20}$/.test(p.thumbnailUrl)?p.thumbnailUrl:'';
     img.addEventListener('load',()=>{if(img.naturalWidth)img.dataset.thumbReady='';});
     img.addEventListener('error',()=>{delete img.dataset.thumbReady;img.removeAttribute('src');});tile.append(img);
     a.replaceChildren(tile,title);details.append(a);
    }list.append(details);
   }
   content.replaceChildren(list);if(focused)[...content.querySelectorAll('[data-menu-identity]')].find(x=>x.dataset.menuIdentity===focused)?.focus({preventScroll:true});if(drawer&&scroll!=null)drawer.scrollTop=scroll;
   if(drawer?.open)wireImages();
  }
  let observer;
  function wireImages(){
   observer?.disconnect();if(!drawer?.open||!group.open)return;
   const images=content.querySelectorAll('details[open] img[data-src]:not([src])');
   function loadPhoto(img){
    if(img.dataset.photoPending)return;
    img.dataset.photoPending='1';
    void (async()=>{
     try{
      const saved=window.StoreSavedCatalog,photo=await saved?.productImage(img.dataset.productSlug);
      if(!img.isConnected)return;
      if(photo){img.src=photo.src;if(!offline()&&img.dataset.src)void saved.warm(img.dataset.src);return;}
      if(!offline()&&img.dataset.src)img.src=img.dataset.src;
     }finally{delete img.dataset.photoPending;}
    })();
   }
   if(!('IntersectionObserver' in window)){for(const img of images)loadPhoto(img);return;}
   // Observe the visible tile: the image itself has display:none before src exists.
   observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){
    const img=entry.target.querySelector('img[data-src]:not([src])');
    observer.unobserve(entry.target);if(img)loadPhoto(img);
   }},{root:drawer,rootMargin:'96px 0px'});
   for(const img of images)if(img.parentElement)observer.observe(img.parentElement);
  }
  async function load(cacheOnly=false){
   if(running){if(cacheOnly)queued=true;return running;}
   running=(async()=>{try{
    const signal=AbortSignal.timeout(9000);let response=await fetch('/api/app/catalog-menu',{cache:'no-store',signal,headers:cacheOnly?{'X-Store-Read-Cache':'1'}:{}});
    if(cacheOnly&&!response.ok&&!offline()){if(!hasSnapshot)status.textContent='Loading product categories…';response=await fetch('/api/app/catalog-menu',{cache:'no-store',signal});}
    if(!response.ok)throw Error();const rows=await response.json();if(!Array.isArray(rows))throw Error();last=Date.now();render(rows);
   }catch{outlet.removeAttribute('aria-busy');updateStatus();}})();
   try{await running;}finally{running=null;if(queued){queued=false;void load(true);}}
  }
  const useSavedHome=()=>{if(!hasSnapshot&&offline()){const rows=window.StoreSavedCatalog?.home();if(rows?.length)render(rows);}};
  const prepare=()=>{useSavedHome();if(sw?.controller){void load(true);warm();}else if(!offline())void load();else updateStatus();};
  document.querySelector('[data-app-menu]')?.addEventListener('click',()=>{queueMicrotask(wireImages);if(!hasSnapshot||Date.now()-last>120000)prepare();});
  drawer?.addEventListener('close',()=>observer?.disconnect());
  group.addEventListener('toggle',wireImages);
  content.addEventListener('toggle',wireImages,true);
  window.addEventListener('store-cache-updated',e=>{if(e.detail==='/api/app/catalog-menu')void load(true);});
  window.addEventListener('store-connectivity',()=>{updateStatus();if(!offline()){if(drawer?.open)wireImages();prepare();}});
  window.addEventListener('store-product-photo-saved',()=>{if(drawer?.open)wireImages();});
  sw?.addEventListener('controllerchange',()=>{prepare();wireImages();});
  if(sw?.controller)prepare();else if(document.readyState==='complete')setTimeout(prepare,0);else window.addEventListener('load',prepare,{once:true});
 }
 if(path==='/contact-us'){
  async function update(){try{
   const response=await fetch('/contact-us',{cache:'no-store',headers:{'X-Store-Read-Cache':'1'}});if(!response.ok)return;
   const next=new DOMParser().parseFromString(await response.text(),'text/html').querySelector('main.contact-shell');
   const current=document.querySelector('main.contact-shell');if(!next||!current||current.innerHTML===next.innerHTML||current.contains(document.activeElement))return;
   current.replaceChildren(...next.childNodes);
  }catch{}}
  window.addEventListener('store-cache-updated',e=>{if(e.detail===path)void update();});
  void update();window.addEventListener('online',()=>{void fetch('/contact-us',{cache:'no-store',headers:{'X-Store-Refresh':'1'}}).catch(()=>{});});
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
