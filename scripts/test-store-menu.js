'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const {apply}=require('../services/storeChrome'),{row}=require('../services/storeMenuMedia');
test('store HTML places collapsed Products after Home and keeps utility links',()=>{
 const html=apply('<head></head><body></body>',{siteName:'A & B'}, {path:'/'});
 const drawer=html.split('<dialog id="store-app-menu"')[1].split('</dialog>')[0];
 assert.match(drawer,/A &amp; B/);assert.match(drawer,/data-store-brand/);
 assert.match(drawer,/<span>Home<\/span>[\s\S]*<details data-app-products>[\s\S]*<span>Products<\/span>[\s\S]*<span>Offers<\/span>[\s\S]*<span>Cart<\/span>[\s\S]*<span>My Orders<\/span>/);
 assert.doesNotMatch(drawer,/>Reviews<|>All products<|<details data-app-products open>/);assert.match(drawer,/Check for updates/);assert.match(drawer,/href="\/app#uninstall"/);
});
test('menu payload contains metadata only and changes thumbnail link with replacement',()=>{
 const p={name:'Gift',slug:'a b',category:' Art ',primaryImage:{url:'https://example.net/original.webp'},price:3};
 const a=row(p);assert.deepEqual(Object.keys(a),['name','slug','category','thumbnailUrl']);assert.equal(a.category,'Art');assert.match(a.thumbnailUrl,/^\/api\/app\/menu-thumb\/a%20b\/[a-f0-9]{20}$/);
 assert.notEqual(a.thumbnailUrl,row({...p,primaryImage:{url:'https://example.net/another.webp'}}).thumbnailUrl);
 assert.equal(row({...p,primaryImage:{url:'javascript:bad'}}).thumbnailUrl,null);
});
function worker({initial={},online=false}={}){
 const handlers={},db=new Map(Object.entries(initial));let calls=0;
 function cache(name){if(!db.has(name))db.set(name,new Map());const entries=db.get(name);return {match:async k=>entries.get(k)?.clone(),put:async(k,v)=>entries.set(k,v.clone()),keys:async()=>[...entries.keys()],delete:async k=>entries.delete(k)};}
 const caches={open:async n=>cache(n),keys:async()=>[...db.keys()],delete:async n=>db.delete(n),match:async(k,o)=>cache(o.cacheName).match(k)};
 const self={clients:{claim:async()=>{}},location:{origin:'https://shop.example'},addEventListener:(name,fn)=>handlers[name]=fn};
 vm.runInNewContext(fs.readFileSync(require.resolve('../services/store-sw.js'),'utf8'),{self,caches,__STORE_CACHE_NAME__:'store-a-offline-v14',Response,URL,AbortSignal,fetch:async()=>{calls++;if(!online)throw Error('offline');return new Response('webp',{headers:{'Content-Type':'image/webp'}});}});
 return {db,async activate(){let done;handlers.activate({waitUntil:p=>done=p});await done;},get calls(){return calls;},async request(path,{destination='',mode='',headers={}}={}){let response;handlers.fetch({request:{url:self.location.origin+path,method:'GET',destination,mode,headers:new Headers(headers)},respondWith:p=>response=p,waitUntil(){}});return response;}};
}
test('catalog cache-only miss is immediate; a saved list is readable offline',async()=>{
 const key='/api/app/catalog-menu',headers={'X-Store-Read-Cache':'1'},w=worker();
 assert.equal((await w.request(key,{headers})).status,503);assert.equal(w.calls,0);
 w.db.get('store-a-offline-v14').set(key,new Response('[{"slug":"gift"}]'));
 assert.deepEqual(await (await w.request(key,{headers})).json(),[{slug:'gift'}]);assert.equal(w.calls,0);
});
test('worker caches only requested valid thumbnail on its own store cache',async()=>{
 const w=worker({online:true}),key='/api/app/menu-thumb/gift/0123456789abcdef0123';
 assert.equal((await w.request(key,{destination:'image'})).status,200);
 assert.equal((await w.request(key,{destination:'image'})).status,200);assert.equal(w.calls,1);
 assert(w.db.get('store-a-offline-v6-thumbs-shared').has('/api/app/menu-thumb/gift/00000000000000000000'));assert.equal(await w.request(key+'?x=1',{destination:'image'}),undefined);
});

test('catalog renderer omits All products and opens thumbnails only inside expanded categories',()=>{
 const js=fs.readFileSync(require.resolve('../public/js/store-pwa-offline.js'),'utf8');
 assert.doesNotMatch(js,/All products/);
 assert.match(js,/details\.open=previous\?\.open\?\?false/);
 assert.match(js,/details\[open\] img\[data-src\]/);
 assert.match(js,/content\.addEventListener\('toggle',wireImages,true\)/);
});


test('Products and category summaries inherit the drawer font',()=>{
 const css=fs.readFileSync(require.resolve('../public/css/store-pwa-offline.css'),'utf8');
 const rule=css.match(/\[data-app-products\] summary\{([^}]*)\}/)?.[1];
 assert.match(rule,/\bfont:inherit\b/);
 assert.doesNotMatch(rule,/font-weight:/);
});

test('saved Home catalog is site scoped and projects only safe preview metadata',()=>{
 const requested=[],window={__SITE_ID__:'site-a'};
 const rows=[{slug:'gift',name:'Gift',category:' Art ',price:5,stock:1,thumbnailUrl:'https://remote.test/photo'},{slug:'gift'},{slug:'..'}];
 const localStorage={getItem(key){requested.push(key);return JSON.stringify({at:Date.now(),data:rows});}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/store-saved-catalog.js'),'utf8'),{window,localStorage});
 const got=JSON.parse(JSON.stringify(window.StoreSavedCatalog.home()));
 assert.deepEqual(requested,['acm:public:v1:site-a:catalog']);
 assert.deepEqual(got,[{slug:'gift',name:'Gift',category:'Art',thumbnailUrl:''}]);
 window.__SITE_ID__=undefined;assert.equal(window.StoreSavedCatalog.home(),null);
});
test('Home fallback requests a cached menu only and blends thumbnails without replacing product list',async()=>{
 const window={},requests=[];const thumb='/api/app/menu-thumb/gift/0123456789abcdef0123';
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/store-saved-catalog.js'),'utf8'),{window,navigator:{serviceWorker:{controller:{}}},fetch:async(url,options)=>{requests.push([url,options.headers['X-Store-Read-Cache']]);return new Response(JSON.stringify([{slug:'gift',thumbnailUrl:thumb},{slug:'other'}]));}});
 const api=window.StoreSavedCatalog,menu=await api.menu();assert.deepEqual(requests,[['/api/app/catalog-menu','1']]);
 assert.equal(api.combine([{slug:'gift',name:'Home gift'}],menu)[0].thumbnailUrl,thumb);
 assert.equal(api.combine([{slug:'gift'}],menu).length,1);assert.equal(api.combine(null,menu).length,2);
});
test('clicking a saved product offline stops navigation and opens connection dialog',()=>{
 const listeners={},controls={};let opened=0,prevented=0,navigated=0;
 const document={readyState:'loading',addEventListener:(type,fn)=>{listeners[type]=fn;},body:{append(){}},createElement:()=>({className:'',setAttribute(){},querySelector(key){return controls[key]??={};},showModal(){opened++;}})};
 const location={pathname:'/',search:'',assign(){navigated++;}};
 const window={addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/store-pwa-offline.js'),'utf8'),{window,document,location,navigator:{onLine:false},matchMedia:()=>({matches:false}),URL,URLSearchParams,Set});
 const node={matches:()=>true,hasAttribute:name=>name==='data-saved-product',href:'/product/gift'};
 listeners.click({button:0,target:{closest:()=>node},preventDefault(){prevented++;},stopImmediatePropagation(){}});
 assert.equal(prevented,1);assert.equal(opened,1);assert.equal(navigated,0);
});


test('online product navigation is not blocked by a failed probe or stale offline flag',()=>{
 const listeners={},doc={readyState:'loading',addEventListener:(type,fn)=>{listeners[type]=fn;}};
 const window={addEventListener(){},dispatchEvent(){}},location={pathname:'/',search:''};let requests=0,prevented=0;
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/store-pwa-offline.js'),'utf8'),{window,document:doc,location,navigator:{onLine:true},matchMedia:()=>({matches:true}),fetch(){requests++;throw Error('probe unavailable');},URL,URLSearchParams,Set,Event,setTimeout:()=>1});
 window.StoreOffline.failed();assert.equal(window.StoreOffline.offline(),true);
 const node={matches:()=>true,hasAttribute:name=>name==='data-saved-product',href:'/product/gift'};
 listeners.click({button:0,target:{closest:()=>node},preventDefault(){prevented++;},stopImmediatePropagation(){}});
 assert.equal(prevented,0);assert.equal(requests,0);
});
test('a reachable host with a missing probe route clears stale connectivity state',async()=>{
 const window={addEventListener(){},dispatchEvent(){}},document={readyState:'loading',addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/store-pwa-offline.js'),'utf8'),{window,document,location:{pathname:'/',search:''},navigator:{onLine:true},matchMedia:()=>({matches:true}),fetch:async()=>new Response('',{status:404}),AbortController,URL,URLSearchParams,Set,Event,setTimeout:()=>1,clearTimeout(){}});
 window.StoreOffline.failed();assert.equal(window.StoreOffline.offline(),true);
 assert.equal(await window.StoreOffline.check(),true);assert.equal(window.StoreOffline.offline(),false);
});


test('every product row gets an inline icon independent of photo or SVG file requests',()=>{
 const js=fs.readFileSync(require.resolve('../public/js/store-pwa-offline.js'),'utf8');
 const make=(ns,tag)=>({ns,tag,attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v;},append(el){this.children.push(el);}});
 const icon=vm.runInNewContext(js.slice(js.indexOf('function productMenuIcon(){'),js.indexOf('function start(){'))+'\nproductMenuIcon();',{document:{createElementNS:make}});
 assert.equal(icon.tag,'svg');assert.equal(icon.attributes.width,'22');assert.equal(icon.children[0].tag,'path');
 assert.match(js,/tile\.append\(productMenuIcon\(\)\);\s*const img/);
 const css=fs.readFileSync(require.resolve('../public/css/store-pwa-offline.css'),'utf8');
 assert.match(css,/\.app-menu-thumb img\[data-thumb-ready\]\{opacity:1\}/);
 assert.doesNotMatch(css,/\.app-menu-thumb::before/);
});

test('photo selection prefers a saved primary thumbnail then attempts gallery on failure',async()=>{
 const media=require('../services/storeMenuMedia');
 const product={slug:'gift',primaryImage:{thumbnailUrl:'/images/small.webp',url:'/images/main.webp'},gallery:[{url:'/images/second.webp'}]};
 const urls=media.sources(product),attempts=[];
 assert.deepEqual(urls,['/images/small.webp','/images/main.webp','/images/second.webp']);
 const result=await media.firstPhoto(urls,96,async(url,size)=>{assert.equal(size,96);attempts.push(url);if(url!==urls[2])throw Error('broken');return 'usable';});
 assert.equal(result,'usable');assert.deepEqual(attempts,urls);
 await assert.rejects(media.firstPhoto(urls,96,async()=>{throw Error('broken');}));
});
test('offline preview cache misses do not hit the network; Home and banner bytes are cached separately',async()=>{
 const w=worker({online:true}),headers={'X-Store-Read-Cache':'1'},home='/api/app/menu-thumb/gift/0123456789abcdef0123?size=home',banner='/api/app/banner-preview/sale/desktop/0123456789abcdef0123';
 for(const url of [home,banner]){
  const before=w.calls;assert.equal((await w.request(url,{headers})).status,404);assert.equal(w.calls,before);
  assert.equal((await w.request(url)).status,200);
  assert.equal((await w.request(url,{headers})).status,200);assert.equal(w.calls,before+1);
 }
 assert(w.db.get('store-a-offline-v6-thumbs-shared').has('/api/app/menu-thumb/gift/00000000000000000000'));assert(w.db.get('store-a-offline-v6-thumbs-banners').has(banner));
});
test('offline Home inserts only cards with decoded preview photos by product slug',async()=>{
 const js=fs.readFileSync(require.resolve('../public/js/store.js'),'utf8');
 function node(tag){return {tag,dataset:{},children:[],setAttribute(){},addEventListener(){},append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;},insertBefore(el,before){this.children.splice(this.children.indexOf(before),0,el);}};}
 const grid=node('grid'),rows=[{slug:'good',name:'Good',thumbnailUrl:'/good'},{slug:'bad',name:'Bad',thumbnailUrl:'/bad'},{slug:'none',name:'None'}],checks=[];
 const saved={home:()=>rows,menu:async()=>null,combine:r=>r,productImage:async key=>{checks.push(key);return key==='good'?node('img'):null;}};
 const start=js.indexOf('async function offlineCatalog(){'),end=js.indexOf('let previewTimer',start);
 await vm.runInNewContext('let offlineRender=0;'+js.slice(start,end)+'\nofflineCatalog();',{$:()=>grid,window:{StoreSavedCatalog:saved},document:{createElement:node,documentElement:node('html')},homeOffline:()=>true,homeLimit:8});
 assert.deepEqual(grid.children.filter(n=>n.tag==='article').map(n=>n.children[0].href),['/product/good']);
 assert.deepEqual(checks,['good','bad','none']);
});


test('upgrade keeps the legacy Home photo, drops duplicate product buckets, and works without the old image URL',async()=>{
 const asset=(value)=>new Response(value,{headers:{'Content-Type':'image/webp'}});
 const legacy='/api/app/menu-thumb/gift/0123456789abcdef0123';
 const key='/api/app/menu-thumb/gift/00000000000000000000';
 const w=worker({initial:{'store-a-offline-v6-thumbs-home':new Map([[legacy+'?size=home',asset('home-photo')]]),'store-a-offline-v6-thumbs':new Map([[legacy,asset('menu-copy')]])}});
 await w.activate();
 const headers={'X-Store-Read-Cache':'1'};
 assert.equal(await (await w.request(key,{headers})).text(),'home-photo');
 assert.equal(await (await w.request('/api/app/menu-thumb/gift/ffffffffffffffffffff',{headers})).text(),'home-photo');
 assert.equal(w.calls,0);assert.equal(w.db.get('store-a-offline-v6-thumbs-shared').size,1);
 assert(!w.db.has('store-a-offline-v6-thumbs-home'));assert(!w.db.has('store-a-offline-v6-thumbs'));
});
test('Home and menu reuse a single download and replace a newer photo in place',async()=>{
 const w=worker({online:true}),key='/api/app/menu-thumb/gift/0123456789abcdef0123';
 await Promise.all([w.request(key+'?size=home'),w.request(key,{destination:'image'})]);
 assert.equal(w.calls,1);
 await w.request('/api/app/menu-thumb/gift/ffffffffffffffffffff');
 assert.equal(w.calls,2);assert.equal(w.db.get('store-a-offline-v6-thumbs-shared').size,1);
});


test('expanded drawer observes the visible tile and paints the same cached image offline',async()=>{
 const js=fs.readFileSync(require.resolve('../public/js/store-pwa-offline.js'),'utf8');
 let callback,observed,slug;
 const img={dataset:{productSlug:'gift',src:''},isConnected:true};
 const tile={querySelector:()=>img};img.parentElement=tile;
 class IntersectionObserver{constructor(fn){callback=fn;}observe(target){observed=target;}unobserve(){}disconnect(){}}
 const window={IntersectionObserver,StoreSavedCatalog:{productImage:async key=>{slug=key;return {src:'data:image/webp;base64,photo'};}}};
 const start=js.indexOf('  let observer;'),end=js.indexOf('  async function load(cacheOnly',start);
 vm.runInNewContext(js.slice(start,end)+'\nwireImages();',{window,IntersectionObserver,drawer:{open:true},group:{open:true},content:{querySelectorAll:()=>[img]},offline:()=>true});
 assert.equal(observed,tile);callback([{target:tile,isIntersecting:true}]);await new Promise(setImmediate);
 assert.equal(slug,'gift');assert.equal(img.src,'data:image/webp;base64,photo');
});
