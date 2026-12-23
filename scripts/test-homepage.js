const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/js/store.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function home({saved=[],online=true}={}){
 const elements=new Map(),jobs=[],events={},seeded=[];
 const $=key=>{if(!elements.has(key))elements.set(key,{value:'',classList:{toggle(){}},style:{setProperty(){}},dataset:{},addEventListener(){},setAttribute(){},toggleAttribute(){},scrollIntoView(){}});return elements.get(key);};
 const location=new URL('http://localhost/');
 const window={__SITE_ID__:'test',addEventListener(k,f){events[k]=f;},HomeProductCache:{rows:()=>saved,seed:rows=>seeded.push(rows),get:()=>null}};
 const document={referrer:'',querySelector:()=>null};
 const fetch=url=>new Promise((resolve,reject)=>jobs.push({url,resolve,reject}));
 const navigator={onLine:online};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/homepage-cards.js'),'utf8'),{window});
 vm.runInNewContext(source,{window,document,location,navigator,fetch,URL,URLSearchParams,AbortController,sessionStorage:{getItem:()=>null},matchMedia:()=>({matches:false}),wish:()=>[],shopMoney:String,$,setTimeout,clearTimeout});
 return {$,jobs,events,seeded};
}
const product=i=>({id:String(i),slug:'p'+i,name:'Product '+i,stock:10,price:i,currency:'INR'});
const reply=(job,data)=>job.resolve({ok:true,json:async()=>({page:1,total:0,activeTotal:0,categories:[],products:[],...data})});
test('loading is not empty; empty only after the server confirms zero active products',async()=>{const h=home();assert.match(h.$('#homeCatalogStatus').textContent,/Loading products/);reply(h.jobs[0],{});await tick();assert.match(h.$('#homeCatalogStatus').textContent,/No products available/);});
test('saved cards render before network and remain on failed refresh',async()=>{const h=home({saved:[{card:product(1)}]});assert.match(h.$('#grid').innerHTML,/Product 1/);h.jobs[0].reject(Error('offline'));await tick();assert.match(h.$('#grid').innerHTML,/Product 1/);assert.match(h.$('#homeCatalogStatus').textContent,/Refresh failed/);});
test('infinite loading appends the next batch without saving it',async()=>{const h=home();reply(h.jobs[0],{products:[product(1)],total:9,activeTotal:9,hasMore:true,homepage:{mode:'infinite'}});await tick();h.$('#homeMore').onclick();assert.match(h.jobs[1].url,/page=2/);reply(h.jobs[1],{page:2,products:[product(9)],total:9,activeTotal:9,homepage:{mode:'infinite'}});await tick();assert.match(h.$('#grid').innerHTML,/Product 1/);assert.match(h.$('#grid').innerHTML,/Product 9/);assert.equal(h.seeded.length,1);});
test('offline cached detail renders original currency and no purchase action',()=>{const js=fs.readFileSync(require.resolve('../public/js/product-offline.js'),'utf8');const nodes={};const node=tag=>({tag,children:[],append(e){this.children.push(e);}});const document={getElementById:id=>nodes[id]??(nodes[id]=node(id)),createElement:node};vm.runInNewContext(js,{document,window:{HomeProductCache:{get:()=>({detail:{...product(9),description:'Saved description',variants:[],features:[]}})}},location:new URL('http://localhost/product/p9'),URLSearchParams,Intl,DOMParser:class{parseFromString(text){return {body:{textContent:text}};}}});assert.match(nodes.savedDetailStatus.textContent,/Showing saved details/);assert.equal(nodes.savedDetailContent.children[0].textContent,'Product 9');assert.ok(!nodes.savedDetailContent.children.some(n=>n.tag==='button'));});

test('homepage design saves mobile 3 and desktop 8, photo sizing and independent button styles',()=>{
 const {normalize}=require('../services/homepageSettings');
 const design=normalize({desktop:8,mobile:3,ratio:'3 / 4',fit:'cover',addColor:'#112233',buyColor:'#aabbcc',addBorder:'#abcdef',buyBorder:'#012345',addRadius:0,buyRadius:16});
 assert.equal(design.desktop,8);assert.equal(design.mobile,3);assert.equal(design.fit,'cover');
 const window={},attributes=new Set(),styles={};vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/homepage-cards.js'),'utf8'),{window});
 const grid={dataset:{},toggleAttribute(k,v){if(v)attributes.add(k);else attributes.delete(k);},style:{setProperty(k,v){styles[k]=v;}}};
 window.HomepageCards.applyDesign(grid,design);
 assert.equal(grid.dataset.photoFit,'cover');assert.equal(styles['--home-ratio'],'3 / 4');assert.equal(styles['--home-mobile'],'3');assert.equal(styles['--home-desktop'],'8');
 assert.equal(styles['--home-addRadius'],'0px');assert.equal(styles['--home-buyRadius'],'16px');assert.notEqual(styles['--home-add'],styles['--home-buy']);
 assert.ok(attributes.has('data-layout-ratio'));assert.ok(attributes.has('data-color-buy-border'));
 window.HomepageCards.applyDesign(grid,null);assert.ok(!attributes.has('data-home-style'));
 assert.equal(normalize({desktop:9,mobile:4,fit:'stretch'}).fit,'theme');assert.equal(normalize({desktop:9,mobile:4}).mobile,2);
});
test('preview and storefront share photo frames and card controls but preview has no action handlers',()=>{
 const window={};vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/homepage-cards.js'),'utf8'),{window});
 const data={id:'p1',slug:'rose',name:'Rose',price:100,stock:10,image:'/rose.jpg',currency:'INR'};
 const opts={shopMoney:String,publicSettings:{storeOpen:true}};
 const preview=window.HomepageCards.card(data,{...opts,preview:true}),live=window.HomepageCards.card(data,opts);
 assert.match(preview,/home-card-photo/);assert.match(preview,/cart-action/);assert.match(preview,/buy-action/);assert.doesNotMatch(preview,/onclick=/);assert.match(live,/onclick=/);
 const css=fs.readFileSync(require.resolve('../public/css/homepage-editor.css'),'utf8');assert.match(css,/aspect-ratio:var\(--home-ratio\)/);assert.match(css,/object-fit:cover/);assert.match(css,/object-fit:contain/);
});

test('homepage saved styles control both badge types and alignment independently',()=>{
 const {normalize}=require('../services/homepageSettings');
 const design=normalize({card:'#f3d4e0',badgeColor:'#000000',badgeText:'#ff0088',discountColor:'#bb0033',discountText:'#ffffff',alignCards:false});
 const window={},attributes=new Set(),styles={};vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/homepage-cards.js'),'utf8'),{window});
 const grid={dataset:{},toggleAttribute(k,v){if(v)attributes.add(k);else attributes.delete(k);},style:{setProperty(k,v){styles[k]=v;}}};
 window.HomepageCards.applyDesign(grid,design);
 assert.equal(styles['--home-card'],'#f3d4e0');assert.equal(styles['--home-badge'],'#000000');assert.equal(styles['--home-discount'],'#bb0033');
 assert.ok(!attributes.has('data-home-align'));
 window.HomepageCards.applyDesign(grid,normalize({}));assert.ok(attributes.has('data-home-align'));assert.ok(!attributes.has('data-color-badge'));
 const css=fs.readFileSync(require.resolve('../public/css/homepage-editor.css'),'utf8');
 assert.match(css,/background:var\(--home-card\)!important/);assert.match(css,/-webkit-text-fill-color:var\(--home-badge-text\)!important/);assert.match(css,/\.old:empty\{visibility:hidden\}/);
 const markup=window.HomepageCards.card({id:'1',slug:'rose',name:'Rose',price:100,stock:10},{shopMoney:String});
 assert.match(markup,/home-live-card/);assert.match(markup,/<span class="old"><\/span>/);
});

test('homepage gradients validate stops and direction; reset removes gradient and restores full badge',()=>{
 const {normalize,defaults}=require('../services/homepageSettings');
 const d=normalize({preset:'rose',badgeWidth:'compact',card:'#fff1f7',buyColor:'#a12760',gradients:{card:{end:'#F4DCE9',angle:135},buy:{end:'url(https://example.com)',angle:135},badge:{end:'#000000',angle:999}}});
 assert.deepEqual(d.gradients,{card:{end:'#f4dce9',angle:135}});
 const window={},attrs=new Set(),styles={};vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/homepage-cards.js'),'utf8'),{window});
 const grid={dataset:{},toggleAttribute(k,v){if(v)attrs.add(k);else attrs.delete(k);},style:{setProperty(k,v){styles[k]=v;}}};
 window.HomepageCards.applyDesign(grid,d);assert.equal(grid.dataset.badgeWidth,'compact');assert.equal(styles['--home-card-gradient'],'linear-gradient(135deg, #fff1f7, #f4dce9)');
 window.HomepageCards.applyDesign(grid,normalize(defaults));assert.equal(grid.dataset.badgeWidth,'full');assert.equal(styles['--home-card-gradient'],'');assert.ok(!attrs.has('data-gradient-card'));assert.ok(!attrs.has('data-color-card'));
});
test('admin theme selection previews a draft; save and reset send the same normalized design shown in preview',async()=>{
 const HomepageDesign=require('../services/homepageSettings'),source=fs.readFileSync(require.resolve('../public/js/admin-homepage.js'),'utf8');
 const nodes=new Map(),fields=new Map(),drafts=[],writes=[],handlers={};
 const node=(key,map=nodes)=>{if(!map.has(key))map.set(key,{value:'',checked:false,style:{},dataset:{},add(){},setAttribute(){},addEventListener(){},insertAdjacentHTML(){},hasAttribute(){return false;}});return map.get(key);};
 const form=node('form');form.elements={namedItem:k=>node(k,fields),*[Symbol.iterator](){yield* fields.values();}};form.reportValidity=()=>true;
 const frame=node('[data-preview-frame]');frame.contentWindow={renderHomepageDraft:d=>drafts.push(JSON.parse(JSON.stringify(d)))};
 const root={querySelector:node,querySelectorAll:()=>[],addEventListener:(k,fn)=>handlers[k]=fn};
 const window={confirm:()=>true,addEventListener:(k,fn)=>handlers[k]=fn};
 const panel=node('[data-similar-options]');panel.addEventListener=(k,fn)=>handlers.similar=fn;root.dataset={};
 vm.runInNewContext(source,{HomepageDesign,HomepageSimilar:require('../public/js/homepage-similar'),location:{origin:'http://localhost'},requestAnimationFrame:fn=>fn(),window,document:{querySelector:()=>root},matchMedia:()=>({matches:false}),Option:class{},api:async(path,opt)=>{if(opt){const d=JSON.parse(opt.body).homepageDesign;writes.push(d);return {homepageDesign:HomepageDesign.normalize(d)};}return {homepageDesign:{mode:'infinite'}};}});
 await window.loadAdminHomepage();
 for(const key of ['rose','midnight','botanical','pop','default']){handlers.click({target:{closest:()=>({dataset:{preset:key}})}});assert.equal(drafts.at(-1).preset,key);assert.equal(drafts.at(-1).mode,'infinite');}
 handlers.click({target:{closest:()=>({dataset:{preset:'midnight'}})}});assert.equal(writes.length,0);assert.equal(drafts.at(-1).card,'#18213b');
 const before=drafts.at(-1), generate=node('[data-generate-similar]').onclick;
 generate();const first=panel.innerHTML;generate();assert.notEqual(panel.innerHTML,first);
 assert.equal((panel.innerHTML.match(/data-similar=/g)||[]).length,6);
 assert.deepEqual(drafts.at(-1),before);assert.equal(writes.length,0);
 handlers.similar({target:{closest:()=>({dataset:{similar:'0'}})}});
 assert.notDeepEqual(drafts.at(-1),before);generate();
 node('[data-restore-similar]').onclick();assert.deepEqual(drafts.at(-1),before);
 const button=node('[data-style-mode][data-surface="buy"][aria-pressed="true"]'),section={open:false};let focused=false;
 button.closest=()=>section;button.scrollIntoView=()=>{};button.focus=()=>{focused=true;};
 const message={origin:'http://localhost',source:frame.contentWindow,data:{type:'homepage-preview-edit',field:'buy'}};
 handlers.message({...message,source:{}});assert.equal(focused,false);
 handlers.message(message);assert.equal(focused,true);assert.equal(section.open,true);
 const save=()=>form.onsubmit({preventDefault(){}});await save();assert.deepEqual(writes.at(-1),drafts.at(-1));
 node('[data-reset]').onclick();assert.equal(writes.length,1);assert.equal(drafts.at(-1).preset,'default');assert.equal(drafts.at(-1).badgeWidth,'full');assert.deepEqual(drafts.at(-1).gradients,{});
 await save();assert.deepEqual(writes.at(-1),HomepageDesign.normalize({}));assert.deepEqual(writes.at(-1),drafts.at(-1));
});

test('similar palettes generate six distinct red-family variants without mutating the draft',()=>{
 const design=require('../services/homepageSettings');
 const similar=require('../public/js/homepage-similar');
 const base=design.normalize({card:'#bf3333',badgeColor:'#ac2020',buyColor:'#f04040',stockColor:'#ac2020',mobile:3});
 const snapshot=JSON.stringify(base), first=similar.generate(base,0,design),second=similar.generate(base,1,design);
 assert.equal(first.length,6);
 assert.equal(new Set(first.map(x=>JSON.stringify(x.design))).size,6);
 assert.notDeepEqual(first,second);
 assert.equal(JSON.stringify(base),snapshot);
 for(const {design:d} of [...first,...second]){
  assert.equal(d.stockColor,'#ac2020');assert.equal(d.mobile,3);
  for(const color of [d.card,d.badgeColor,d.buyColor]){
   assert.ok(parseInt(color.slice(1,3),16)>parseInt(color.slice(3,5),16));
   assert.equal(color.slice(3,5),color.slice(5,7));
  }
 }
});

test('stock color overrides round-trip and retired display modes use automatic labels',()=>{
 const design=require('../services/homepageSettings');
 const d=design.normalize({stockMode:'hidden',stockColor:'#AACCFF',stockText:'#122233'});
 assert.equal(d.stockMode,'auto');assert.equal(d.stockColor,'#aaccff');assert.equal(d.stockText,'#122233');
 assert.equal(design.normalize({stockColor:'red'}).stockColor,'');
 const css=fs.readFileSync(require.resolve('../public/css/homepage-editor.css'),'utf8');
 assert.match(css,/data-color-stock-bg[^\n]*home-in-stock:not\(\.out-of-stock\)/);
 assert.match(css,/data-color-stock-text[^\n]*home-in-stock:not\(\.out-of-stock\)/);
});

test('Redesign custom sections normalize safely and preserve existing homepage settings',()=>{
 const d=require('../services/homepageSettings');
 const original={mode:'infinite',stock:false,sections:[{id:'promo-1',kind:'announcement',title:'Free gifts',text:'<script>alert(1)</script>',background:'#FCE8F0',color:'#351e2c',position:'before',enabled:true},{id:'promo-2',kind:'custom',title:'Extra',text:'More gifts',position:'after',enabled:false}]};
 const result=d.normalize(original);
 assert.equal(result.mode,'infinite');assert.equal(result.stock,false);assert.equal(result.sections.length,2);
 assert.equal(result.sections[0].text.includes('<'),false);
 assert.equal(result.sections[0].background,'#fce8f0');assert.equal(result.sections[1].enabled,false);
 assert.deepEqual(d.normalize(result),result);
 const js=fs.readFileSync(require.resolve('../public/js/homepage-sections.js'),'utf8');
 assert.match(js,/escape\(x\.title\)/);assert.match(js,/escape\(x\.text\)/);
});
