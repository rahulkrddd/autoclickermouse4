(()=>{
'use strict';
const status=document.getElementById('savedDetailStatus'),host=document.getElementById('savedDetailContent');
let slug;try{slug=decodeURIComponent(location.pathname.split('/').filter(Boolean).at(-1)||'')}catch{}
const entry=window.HomeProductCache?.get(slug),p=entry?.detail;
if(!p||!Array.isArray(p.variants)||!Array.isArray(p.features)){
 const home=new URL('/?offline-page=1',location.origin);
 try{const ref=new URL(document.referrer);if(ref.origin===location.origin&&ref.searchParams.get('app-launch')==='1')home.searchParams.set('app-launch','1');}catch{}
 if(new URLSearchParams(location.search).get('app-launch')==='1')home.searchParams.set('app-launch','1');
 status.textContent='This page is not available offline. Returning to Home.';
 location.replace(home.href);return;
}
const add=(tag,text,parent=host)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
const money=(n,c)=>{if(!Number.isFinite(n))return '';try{return new Intl.NumberFormat(undefined,{style:'currency',currency:c}).format(n)}catch{return ''}};
status.textContent='Offline · Showing saved details. Purchase is available when you reconnect.';
document.title=p.name+' · Saved product';add('h1',p.name);
if(/^data:image\/webp;base64,/.test(entry.photo||'')){const img=add('img','');img.src=entry.photo;img.alt=p.name;}
const selected=new URLSearchParams(location.search).get('variant');const v=p.variants.find(x=>x.id===selected);
const price=money(v?.price??p.price,v?.currency||p.currency);if(price)add('p','Last saved price: '+price+' '+(v?.currency||p.currency));
if(p.description){const parsed=new DOMParser().parseFromString(p.description,'text/html');add('p',parsed.body.textContent);}
if(p.features.length){add('h2','Features');const list=add('ul','');p.features.forEach(x=>add('li',x,list));}
if(p.variants.length){add('h2','Options');const list=add('ul','');p.variants.forEach(x=>add('li',x.name+(money(x.price,x.currency)?' · '+money(x.price,x.currency):''),list));}
})();
