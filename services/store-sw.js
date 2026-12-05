'use strict';
const CACHE=__STORE_CACHE_NAME__,OFFLINE='/pwa/offline.html';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.add(OFFLINE)));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(CACHE.slice(0,CACHE.lastIndexOf('v')))&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('message',event=>{if(event.data==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',event=>{
 const r=event.request,url=new URL(r.url);
 // Never cache checkout, payment, account, orders, admin or API traffic.
 if(r.method!=='GET'||r.mode!=='navigate'||url.origin!==self.location.origin||!(url.pathname==='/'||url.pathname.startsWith('/product/'))||url.search)return;
 event.respondWith(fetch(r).catch(async()=>await caches.match(OFFLINE,{cacheName:CACHE})||Response.error()));
});
// Push is opt-in for this storefront. Never display private order data from an unverified subscription.
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{};}catch{return;}
 const title=String(data.title||'Store update').slice(0,80),body=String(data.body||'').slice(0,180);
 const url=typeof data.url==='string'&&data.url.startsWith('/')&&!data.url.startsWith('//')&&!data.url.includes('\\')?data.url:'/offers';
 event.waitUntil(self.registration.showNotification(title,{body,icon:'/pwa/icon-192.png',badge:'/pwa/icon-192.png',tag:String(data.tag||'store-update').slice(0,100),data:{url}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const url=event.notification.data?.url||'/offers';
 event.waitUntil((async()=>{const target=new URL(url,self.location.origin);if(target.origin!==self.location.origin)return;const windows=await clients.matchAll({type:'window',includeUncontrolled:true});const existing=windows.find(c=>new URL(c.url).origin===target.origin&&new URL(c.url).pathname===target.pathname);if(existing){await existing.focus();return;}await clients.openWindow(target.href);})());
});
