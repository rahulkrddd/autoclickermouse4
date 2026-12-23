'use strict';
const fs=require('node:fs'),path=require('node:path'),icons=require('../services/pwaIcons');
module.exports=(app,seo,siteId)=>{
 const cache=new Map();
 app.get('/app',async(q,s)=>{const cfg=await seo.current();s.set('Cache-Control','no-store').type('html').send(require('../services/storeAppPage').html(cfg));});
 app.get('/manifest.webmanifest',async(q,s)=>{
  const cfg=await seo.current(),name=cfg.siteName||'Store',entry=await icons.source(siteId);
  const list=[192,512].map(n=>({src:`/pwa/icon-${n}.png?v=${entry?.version||'generic-2'}`,sizes:`${n}x${n}`,type:'image/png',purpose:'any'}));
  if(!entry&&/^https:\/\//.test(cfg.logo||''))list.push({src:cfg.logo,sizes:'any',purpose:'any'});
  s.set('Cache-Control','no-cache').type('application/manifest+json').send(JSON.stringify({id:`/?app=${siteId}`,name,short_name:Array.from(name).slice(0,18).join(''),start_url:'/?app-launch=1',scope:'/',display:'standalone',prefer_related_applications:false,related_applications:[{platform:'webapp',url:'/manifest.webmanifest',id:`/?app=${siteId}`}],theme_color:'#c44f7a',background_color:'#ffffff',icons:list}));
 });
 app.get('/pwa/icon-:size.png',async(q,s)=>{
  const size=Number(q.params.size);if(![192,512].includes(size))return s.sendStatus(404);const local=await icons.source(siteId),cfg=await seo.current().catch(()=>null),logo=/^https:\/\//.test(cfg?.logo||'')?cfg.logo:'';const entry=logo?{url:logo,fallback:local}:local,version=logo?logo+':'+(local?.version||''):local?local.file+':'+local.version:'fallback';let data=cache.get(size);
  if(!data||data.version!==version||(logo&&Date.now()-data.at>120000)){data={version,at:Date.now(),buffer:icons.render(size,entry)};cache.set(size,data);data.buffer.catch(()=>{if(cache.get(size)===data)cache.delete(size);});}
  return s.set('Cache-Control','no-cache').type('image/png').send(await data.buffer);
 });
 app.get('/store-sw.js',(q,s)=>s.set('Cache-Control','no-cache').type('application/javascript').send(fs.readFileSync(path.resolve(__dirname,'../services/store-sw.js'),'utf8').replace('__STORE_CACHE_NAME__',JSON.stringify(`store-${siteId}-offline-v22`)).replace('__STORE_OFFLINE_HTML__',()=>JSON.stringify(fs.readFileSync(path.resolve(__dirname,'../public/pwa/offline.html'),'utf8')))));
};
