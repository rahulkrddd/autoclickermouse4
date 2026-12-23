(()=>{
'use strict';
const grid=document.querySelector('#grid'),note=document.querySelector('#previewNote'),pager=document.querySelector('#previewPagination');
const assets=['bouquet','chocolate','teddy','candle'];
const image=i=>`/images/home-preview/${assets[i%assets.length]}.webp`;
const compact=new URLSearchParams(location.search).get('compact')==='1';
let context='card',renderedContext='',renderedCount=0;
if(compact)document.body.classList.add('preview-compact');
let draft=HomepageDesign.defaults,products=[],settings={storeOpen:true},total=0,sample=false;
const get=async path=>{const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Preview unavailable');return r.json();};
const targets={'.buy-action':'buy','.cart-action':'add','.home-card-photo img':'photo','.home-in-stock':'stock','.badge':'badge','.discount-badge':'discount','.card-price-row':'price','.heart':'wishlist','.card-description':'description','.product-name-clamp':'card'};
function prepareEditTargets(){
 for(const a of grid.querySelectorAll('a[href]'))a.removeAttribute('href');
 for(const [selector,field] of Object.entries(targets))for(const item of grid.querySelectorAll(selector)){
  item.dataset.previewEdit=field;
  if(item.tagName==='BUTTON'){item.disabled=false;item.removeAttribute('aria-disabled');item.type='button';}
  else{item.tabIndex=0;item.setAttribute('role','button');}
  item.setAttribute('aria-label',`Edit ${field==='photo'?'photo size and fit':field==='stock'?'in-stock label':field+' settings'}`);
 }
}
function openEditor(e){const target=e.target.closest('[data-preview-edit]');if(!target)return;e.preventDefault();window.parent.postMessage({type:'homepage-preview-edit',field:target.dataset.previewEdit},location.origin);}
grid.addEventListener('click',openEditor);
grid.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.tagName!=='BUTTON')openEditor(e);});
function compactProducts(){
 if(!compact)return products;
 if(context==='grid')return products.slice(0,draft.mobile);
 const candidate=context==='discount'?products.find(p=>p.oldPrice>p.price):context==='badge'?products.find(p=>p.badge):['buy','add','stock'].includes(context)?products.find(p=>Number(p.stock)>0):null;
 return (candidate?[candidate]:products.slice(0,1));
}
function drawCards(){const rows=compactProducts();renderedContext=context;renderedCount=rows.length;grid.innerHTML=rows.map(p=>HomepageCards.card(p,{publicSettings:settings,shopMoney,preview:true})).join('');prepareEditTargets();grid.querySelectorAll('img').forEach((img,i)=>{const fallback=()=>{const current=img.getAttribute('src');if(current==='/icons/store-product-box.svg')return;img.src=current===image(i)?'/icons/store-product-box.svg':image(i);};img.addEventListener('error',fallback);if(img.complete&&!img.naturalWidth)fallback();});}
function drawDesign(){
 HomepageCards.applyDesign(grid,draft);if(!compact)window.HomepageSections?.render(grid,draft);pager.hidden=compact||total<=8||draft?.mode==='infinite';pager.textContent=`Page 1 of ${Math.ceil(total/8)}`;
 if(!compact)return;
 document.body.dataset.context=context;
 const target=grid.querySelector(`[data-preview-edit="${context}"]`);
 const focused=target&&target.getClientRects().length>0;
 grid.querySelectorAll('.mini-focus').forEach(n=>n.classList.remove('mini-focus'));
 if(focused)target.classList.add('mini-focus');
 const showNote= !focused&&!['grid','card'].includes(context);
 note.textContent=showNote?'This element is hidden or unavailable on this card.':sample?'Sample products · preview only':'Store products · preview only';
 note.hidden=!showNote;
 if(focused&&!['buy','add','photo'].includes(context))window.scrollTo(0,window.scrollY+target.getBoundingClientRect().top-18);
 else window.scrollTo(0,0);
}
window.renderHomepageDraft=(value,focus)=>{
 draft=HomepageDesign.normalize(value);
 if(compact&&Object.values(targets).concat('grid','card').includes(focus))context=focus;
 if(compact&&(context!==renderedContext||compactProducts().length!==renderedCount))drawCards();
 drawDesign();
};
(async()=>{
 const [catalog,store]=await Promise.allSettled([get('/api/home-products?page=1'),get('/api/settings/public')]);
 if(store.status==='fulfilled'){settings=store.value;}
 const data=catalog.status==='fulfilled'?catalog.value:null;products=Array.isArray(data?.products)?data.products.slice(0,8):[];total=data?.total||0;
 if(!products.length){sample=true;const names=['Red Rose Bouquet','Chocolate Hamper','Soft Teddy Bear','Lavender Candle Gift Box'];products=Array.from({length:8},(_,i)=>({id:`preview-${i}`,slug:`preview-${i}`,name:names[i%4],image:image(i),price:[499,1299,799,599][i%4],currency:data?.currency||settings.defaultCurrency||'INR',stock:15,badge:i%4===0?'Featured':''}));}
 note.textContent=sample?'Sample products · preview only':'Store products · preview only';drawCards();drawDesign();
})();
})();
