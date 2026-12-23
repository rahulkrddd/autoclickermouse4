let p,si=0,productSettings={},selectedVariant=null;const off=x=>x.oldPrice>x.price?Math.round((x.oldPrice-x.price)*100/x.oldPrice):0;const esc=x=>String(x??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
const stars=n=>`<span class="detail-stars" aria-label="${Number(n).toFixed(1)} out of 5">${[1,2,3,4,5].map(x=>x<=Math.round(n)?'★':'☆').join('')}</span>`;
function formattedDescription(value){const lines=String(value||'').replace(/\r/g,'').split(/\n+/).map(x=>x.trim()).filter(Boolean);if(!lines.length)return '<p>No description available.</p>';let html='',list=[];const flush=()=>{if(list.length){html+=`<ul>${list.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;list=[]}};for(const line of lines){if(/^[-*•]\s+/.test(line)){list.push(line.replace(/^[-*•]\s+/,''));continue}flush();if(/^#{1,3}\s+/.test(line))html+=`<h4>${esc(line.replace(/^#{1,3}\s+/,''))}</h4>`;else html+=`<p>${esc(line)}</p>`}flush();return html}
const shippingProducts=new Map();let cartLookup,cartCheckComplete=false,cartOnly=false;
const detailCart=()=>typeof cart==='function'?cart():[];
const variantKey=id=>String(id||'__base__');
const currentView=()=>selectedVariant&&!selectedVariant.__base?{...p,...selectedVariant}:p;
function detailLimits(v){const stock=Math.max(0,Math.floor(Number(v.stock)||0)),min=Math.max(1,Math.ceil(Number(v.minOrderQty)||1)),max=v.maxOrderQty==null?stock:Math.max(0,Math.min(stock,Math.floor(Number(v.maxOrderQty)||0)));return {stock,min,max};}
function refreshShippingCart(){
 const hasUnknown=()=>detailCart().some(x=>x?.id!=null&&String(x.id)!==String(p.id)&&!shippingProducts.has(String(x.id)));
 if(!p||cartLookup||!hasUnknown())return;
 cartCheckComplete=false;
 cartLookup=(async()=>{for(let page=1;page<=100;page++){
  const result=await publicDataCache.json(`/api/products?paged=1&limit=100&page=${page}&fresh=1`),rows=Array.isArray(result)?result:result.products;
  if(!Array.isArray(rows))throw Error('Invalid catalog');
  for(const row of rows)if(row?.id!=null)shippingProducts.set(String(row.id),row);
  if(rows.length<100||page>=Number(result.totalPages)){cartCheckComplete=true;break;}
  if(!hasUnknown())break;
 }})().catch(()=>{}).finally(()=>{cartLookup=null;updateShipping();});
}
function shippingEstimate(view,qty,code,factor,cartSnapshotOnly=false){
 const lines=new Map();const put=(id,variant,q)=>{const key=JSON.stringify([String(id),variantKey(variant)]);lines.set(key,{id:String(id),variant:variantKey(variant),qty:(lines.get(key)?.qty||0)+q});};
 for(const row of detailCart()){const q=Number(row?.quantity);if(row?.id!=null&&Number.isSafeInteger(q)&&q>0)put(row.id,row.variantId,q);}
 const includeSelection=!cartSnapshotOnly&&!cartOnly&&p.addToCartEnabled!==false&&qty>0;
 const currentOnly=!cartSnapshotOnly&&lines.size===0&&!includeSelection&&!cartOnly&&p.buyNowEnabled!==false&&qty>0;
 if(includeSelection||currentOnly)put(p.id,selectedVariant?.variantId,qty);
 let subtotal=0,freeItem=false,unresolved=false;
 for(const line of lines.values()){
  const base=line.id===String(p.id)?p:shippingProducts.get(line.id);
  if(!base){unresolved||=!cartCheckComplete;continue;}
  const variant=line.variant==='__base__'?null:(base.variants||[]).find(v=>String(v.variantId)===line.variant&&v.active!==false);
  if(line.variant!=='__base__'&&!variant)continue;
  const item=variant?{...base,...variant}:base,{min,max}=detailLimits(item),count=Math.min(line.qty,max);
  if(count<min||item.homeDeliveryAvailable===false)continue;
  freeItem||=item.freeShipping===true;
  const amount=Math.round((Number(item.price)+Number.EPSILON)*factor)*count;
  if(String(item.currency||'').toUpperCase()!==code||item.price==null||amount<0||!Number.isSafeInteger(amount)||!Number.isSafeInteger(subtotal+amount)){unresolved=true;continue;}
  subtotal+=amount;
 }
 return {subtotal,freeItem,unresolved,includeSelection,currentOnly};
}
const pdTruck='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5.5h12v11h-12zm12 4h4l3 3.5v3.5h-7"/><circle cx="6.5" cy="17.5" r="2" fill="white"/><circle cx="17.5" cy="17.5" r="2" fill="white"/></svg>';
function shippingBlock(){
 const view=currentView(),qty=Number($('#qty')?.value||0),code=String(productSettings.defaultCurrency||'').toUpperCase();
 if(view.homeDeliveryAvailable===false||productSettings.storeOpen===false)return '';
 const card=(title,body,free=false,progress=null)=>`<div class="pd-shipping ${free?'pd-shipping-free':''}"><span class="pd-ship-icon">${pdTruck}</span><div class="pd-ship-copy"><div class="pd-ship-title">${free?'<span class="pd-free-badge"><span aria-hidden="true">✓</span> Free Shipping</span>':title}</div>${body}${progress===null?'':`<progress max="100" value="${progress}" aria-label="Progress towards free shipping"></progress>`}</div></div>`;
 const charge=Number(productSettings.shippingCharge),threshold=Number(productSettings.freeShippingThreshold);
 if(productSettings.shippingCharge==null||!Number.isFinite(charge)||charge<0||!(/^[A-Z]{3}$/.test(code)))return view.freeShipping===true&&qty>0?card('','<p>This product qualifies for free delivery.</p>',true):card('Delivery','<p>Shipping details are confirmed at checkout.</p>');
 if(charge===0)return card('','<p>No standard delivery charge.</p>',true);
 const factor=10**new Intl.NumberFormat('en',{style:'currency',currency:code}).resolvedOptions().maximumFractionDigits;
 const target=Math.round((threshold+Number.EPSILON)*factor),money=n=>shopMoney(n/factor,code);
 const e=shippingEstimate(view,qty,code,factor),hasCart=detailCart().some(x=>x?.id!=null);
 const actual=shippingEstimate(view,qty,code,factor,true);
 const validTarget=Number.isSafeInteger(target)&&target>0;
 const terms=validTarget?`<p>Free shipping on orders of ${money(target)} or more.</p>`:'';
 const actualQualified=actual.freeItem||(validTarget&&actual.subtotal>=target);
 const projectedQualified=e.freeItem||(validTarget&&e.subtotal>=target);
 if(actualQualified){
  const total=actual.unresolved?'':`<p class="pd-ship-amounts"><span>Your cart total: <b>${money(actual.subtotal)}</b></span></p>`;
  return card('',`<p><strong>Congratulations! You’ve unlocked free shipping.</strong></p>${total}${terms}`,true,e.freeItem?null:100);
 }
 if(e.includeSelection&&!actual.unresolved&&projectedQualified)return card('', '<p><strong>Add this item to your cart to unlock free shipping.</strong></p>',true,e.freeItem?null:100);
 if(projectedQualified)return card('', '<p>Free shipping is available for this selection. Confirm at checkout.</p>',true,e.freeItem?null:100);
 if(!validTarget)return card('Delivery',`<p>Standard shipping ${shopMoney(charge,code)}. Final options at checkout.</p>`);
 if(e.unresolved)return card('Delivery benefit',`${terms}<p>${cartLookup?'Checking current cart…':'Cart total is confirmed at checkout.'}</p>`);
 const totalLabel=e.includeSelection?'Your cart total after adding this item':e.currentOnly?'Selected item total':'Your cart total';
 return card('Free shipping offer',`<p><strong>You’re just ${money(target-e.subtotal)} away from free shipping!</strong></p><p class="pd-ship-amounts"><span>${totalLabel}: <b>${money(e.subtotal)}</b></span></p>${terms}`,false,Math.min(99,Math.floor(e.subtotal/target*100)));
}
function updateShipping(){const node=$('#detailShipping');if(node&&p){const html=shippingBlock();if(node.innerHTML!==html)node.innerHTML=html;}}
function syncCartShipping(){refreshShippingCart();updateShipping();}
window.addEventListener('storage',e=>{if(e.key===null||typeof acmKey==='function'&&e.key===acmKey('cart'))syncCartShipping();});
window.addEventListener('pageshow',syncCartShipping);
function descriptionHtml(){const currency=productSettings.defaultCurrency||p.currency;return formattedDescription(String(p.description||'').replace(/(?:₹\s*|\bINR\s+)[0-9][0-9,]*(?:\.[0-9]+)?(?:\s+price\b)?/gi,value=>currency&&currency!=='INR'?'listed price':value));}
function detailSections(){const features=(Array.isArray(p.features)?p.features:[]).filter(Boolean),specs=Object.entries(CatalogGallery.optionDetails(p.specs,selectedVariant?.__base?null:selectedVariant)),hasStory=Boolean(p.description||features.length);if(!hasStory&&!specs.length)return '';return `<section class="pd-panel pd-details" aria-labelledby="pdDetailsTitle"><p class="pd-kicker">THE DETAILS</p><h2 id="pdDetailsTitle">About this product</h2><div class="pd-detail-grid ${hasStory&&specs.length?'pd-detail-split':''}">${hasStory?`<div class="pd-story">${p.description?`<div class="pd-description">${descriptionHtml()}</div>`:''}${features.length?`<h3>Highlights</h3><ul>${features.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}</div>`:''}${specs.length?`<div class="pd-spec-panel"><h3>Specifications</h3><dl>${specs.map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></div>`:''}</div></section>`;}
function ratingLink(){const count=Number(p.reviewSummary?.count),average=Number(p.reviewSummary?.average);return count>0&&Number.isFinite(average)?`<a class="pd-rating" href="#customer-reviews">${stars(average)} <strong>${average.toFixed(1)}</strong> ${count} ${count===1?'review':'reviews'}</a>`:'';}
function reviewsBlock(){const summary=p.reviewSummary,rows=Array.isArray(p.reviews)?p.reviews:[];return `<section class="pd-panel" id="customer-reviews"><h2>Customer reviews</h2>${!summary?'<p role="status">Loading reviews…</p>':!summary.count?'<p>No customer reviews yet.</p>':`<div class="pd-review-grid">${rows.slice(0,3).map(x=>`<article class="detail-review"><div>${stars(x.rating)} </div><b>${esc(x.name)}</b><p>${esc(x.text||'Rated this product')}</p></article>`).join('')||'<p>No written reviews available.</p>'}</div>`}</section>`;}
const pdIcon=(shape)=>`<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
const pdCash=pdIcon('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6 12h1m10 0h1"/>');
const pdStore=pdIcon('<path d="m3 9 2-5h14l2 5M3 9h18v1a2 2 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0A2.25 2.25 0 0 1 3 10Zm2 3v8h14v-8m-9 8v-5h4v5"/>');

function pdPickupHours(value){
 const text=v=>typeof v==='string'?v.trim():'';
 const range=v=>text(v)||(Array.isArray(v)?v.map(range).filter(Boolean).join(', '):v&&typeof v==='object'?(v.closed===true?'Closed':[text(v.open||v.start),text(v.close||v.end)].filter(Boolean).join(' to ')):'');
 if(typeof value==='string'||Array.isArray(value))return range(value)?`<p><strong>Pickup hours:</strong> ${esc(range(value))}</p>`:'';
 if(!value||typeof value!=='object')return '';
 const single=range(value);if(single)return `<p><strong>Pickup hours:</strong> ${esc(single)}</p>`;
 const rows=Object.entries(value).map(([day,h])=>[day,range(h)]).filter(([,h])=>h);
 return rows.length?`<div><strong>Pickup hours</strong>${rows.map(([day,h])=>`<p>${esc(day[0].toUpperCase()+day.slice(1))}: ${esc(h)}</p>`).join('')}</div>`:'';
}
function pdPickupDirections(value){
 try{const u=new URL(value);return u.origin==='https://www.google.com'&&u.pathname==='/maps/dir/'&&u.searchParams.get('api')==='1'&&u.searchParams.has('destination')?u.href:'';}catch{return '';}
}
function pdPickupShareLink(value){
 try{const u=new URL(value);return u.origin==='https://maps.app.goo.gl'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/[A-Za-z0-9_-]{1,128}\/?$/.test(u.pathname)?u.href:'';}catch{return '';}
}
async function loadDetailPickup(panel,productId){
 if(panel.dataset.loading==='true'||panel.dataset.loaded==='true')return;
 panel.dataset.loading='true';panel.innerHTML='<p role="status">Loading pickup locations…</p>';
 try{
  const response=await fetch('/api/pickup-locations',{cache:'no-store'});
  if(!response.ok)throw Error('Pickup locations unavailable');
  const rows=await response.json();if(!Array.isArray(rows))throw Error('Invalid pickup locations');
  if(!panel.isConnected)return;
  const locations=rows.filter(row=>row&&row.active!==false&&(!Array.isArray(row.availableProductIds)||!row.availableProductIds.length||row.availableProductIds.some(id=>String(id?._id??id)===String(productId)))).map(row=>{
   const a=row.address||{},values=[a.line1,a.line2,a.city,a.district,a.state,a.pincode,a.country].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim());
   return {name:row.name,address:row.displayAddress||[...new Set(values)].join(', '),hours:pdPickupHours(row.openingHours),note:row.pickupNote,directions:pdPickupDirections(row.directionsUrl),mapLink:pdPickupShareLink(row.mapsLinkUrl)};
  }).filter(row=>row.address);
  panel.dataset.loaded='true';
  if(!locations.length){panel.innerHTML='<p>No pickup address is currently listed for this product.</p>';return;}
  panel.innerHTML=`${locations.map(row=>`<article class="pd-pickup-location">${row.name?`<h4>${esc(row.name)}</h4>`:''}<address>${esc(row.address)}</address>${row.hours}${row.note?`<p class="pd-pickup-note"><strong>Pickup note:</strong> ${esc(row.note)}</p>`:''}<div class="pd-pickup-actions">${row.directions?`<a class="pd-pickup-directions" href="${esc(row.directions)}" target="_blank" rel="noopener noreferrer">Get directions <span aria-hidden="true">↗</span></a>`:row.mapLink?`<a class="pd-pickup-directions" href="${esc(row.mapLink)}" target="_blank" rel="noopener noreferrer">Open in Google Maps <span aria-hidden="true">↗</span></a>`:''}<button type="button" data-pd-copy>Copy address</button></div><p class="pd-copy-status" role="status"></p></article>`).join('')}<p>Choose your pickup location at checkout.</p>`;
  [...panel.querySelectorAll('[data-pd-copy]')].forEach((button,i)=>button.onclick=async()=>{
   const status=button.closest('article').querySelector('.pd-copy-status');
   try{await navigator.clipboard.writeText(locations[i].address);status.textContent='Address copied.';}
   catch{
    const address=button.closest('article').querySelector('address');
    const selection=window.getSelection();if(selection){const range=document.createRange();range.selectNodeContents(address);selection.removeAllRanges();selection.addRange(range);}
    status.textContent='Could not copy automatically. Select and copy the address above.';
   }
  });
 }catch{if(panel.isConnected){panel.innerHTML='<p role="status">Couldn’t load pickup locations.</p><button type="button" class="pd-pickup-retry">Try again</button>';panel.querySelector('button').onclick=()=>loadDetailPickup(panel,productId);}}
 finally{delete panel.dataset.loading;}
}
function openDetailService(key,trigger,productId){
 if(document.querySelector('#pdServiceDialog[open]'))return;
 const pickup=key==='pickup',dialog=document.createElement('dialog');
 dialog.id='pdServiceDialog';dialog.className='pd-service-dialog'+(pickup?' pd-pickup-dialog':'');
 dialog.setAttribute('aria-labelledby','pdServiceDialogTitle');
 dialog.innerHTML=`<div class="pd-service-dialog-head"><span class="pd-service-icon">${pickup?pdStore:pdCash}</span><h2 id="pdServiceDialogTitle">${pickup?'Pickup details':'Cash on Delivery'}</h2><button type="button" class="pd-service-close" aria-label="Close details" autofocus>×</button></div><div class="pd-service-body">${pickup?'':'<p>Pay when your order arrives. Cash on Delivery availability is confirmed at checkout.</p>'}</div>`;
 const close=dialog.querySelector('.pd-service-close');
 close.onclick=()=>dialog.close();
 let backdropPress=false;
 dialog.addEventListener('pointerdown',e=>{backdropPress=e.target===dialog;});
 dialog.addEventListener('click',e=>{if(backdropPress&&e.target===dialog)dialog.close();backdropPress=false;});
 dialog.addEventListener('close',()=>{dialog.remove();const opener=trigger.isConnected?trigger:document.querySelector(`[data-pd-service="${key}"]`);(opener||$('#buy'))?.focus({preventScroll:true});},{once:true});
 document.body.append(dialog);window.SitePopup?.closeSearch();dialog.showModal();close.focus({preventScroll:true});
 if(pickup)loadDetailPickup(dialog.querySelector('.pd-service-body'),productId);
}
function updateServices(){
 const node=$('#detailFulfillmentBadges');if(!node||!p)return;
 const view=currentView(),{min,max}=detailLimits(view),options=[];
 if(max>=min&&productSettings.storeOpen!==false){
  if(productSettings.codEnabled===true&&view.codAvailable===true&&view.homeDeliveryAvailable!==false)options.push(['cod',pdCash,'Cash on Delivery','Pay when delivered']);
  if(productSettings.selfPickupEnabled===true&&view.selfPickupAvailable===true)options.push(['pickup',pdStore,'Store pickup','View pickup address']);
 }
 const signature=JSON.stringify([p.id,options.map(([key])=>key)]);
 if(node.dataset.options===signature)return;
 node.dataset.options=signature;node.hidden=!options.length;
 node.innerHTML=options.length?`<h2 id="pdServicesTitle">Delivery &amp; pickup options</h2><ul>${options.map(([key,icon,title,note])=>`<li><button type="button" class="pd-service-trigger" data-pd-service="${key}" aria-haspopup="dialog"><span class="pd-service-icon">${icon}</span><span><strong>${title}</strong><small>${note}</small></span><span class="pd-service-arrow" aria-hidden="true">›</span></button></li>`).join('')}</ul>`:'';
 const productId=p.id;
 node.querySelectorAll('[data-pd-service]').forEach(button=>{button.onclick=()=>openDetailService(button.dataset.pdService,button,productId);});
}
function productMedia(){
 const list=v=>Array.isArray(v)?v:[];
 function image(raw){const src=(typeof raw==='string'?raw:raw?.url||'').trim();if(!src)return null;try{const url=new URL(src,location.href);if(!['http:','https:'].includes(url.protocol)||['/images/coming-soon.svg','/images/product.svg','/images/catalog-video.svg'].includes(url.pathname))return null;url.hash='';return {kind:'image',src,key:url.href,alt:raw?.alt||raw?.altText||''};}catch{return null;}}
 const base=[p.primaryImage,p.image,...list(p.gallery),...list(p.galleryDetailed)].map(image).filter(Boolean);
 const variant=p.variationEnabled&&selectedVariant&&!selectedVariant.__base?selectedVariant:null;
 let candidates=base;
 if(variant){
  const owned=list(variant.images).map(image).filter(Boolean),lead=image(variant.imageUrl);
  // The public API may use the base primary as imageUrl when no variant primary exists.
  const inherited=lead&&base.some(item=>item.key===lead.key)&&!owned.some(item=>item.key===lead.key);
  const custom=[...(!inherited&&lead?[lead]:[]),...owned];candidates=custom.length?custom:variant.mediaOverride&&list(variant.productVideos).length?[]:base;
 }
 const unique=new Map();for(const item of candidates){if(!unique.has(item.key))unique.set(item.key,item);else if(item.alt&&!unique.get(item.key).alt)unique.get(item.key).alt=item.alt;}
 const media=[...unique.values()];
 return CatalogGallery.sequence(media,variant?.mediaOverride?variant.productVideos:variant?.productVideos?.length?variant.productVideos:p.productVideos);
}
const pdDesktop=window.matchMedia('(min-width: 781px)');
function placeProductOptions(){
 const root=$('#product'),options=root?.querySelector('.variant-selector');
 const target=root?.querySelector(pdDesktop.matches?'.pd-variant-desktop':'.pd-variant-mobile');
 if(!options||!target||options.parentElement===target)return;
 const focused=options.contains(document.activeElement)?document.activeElement:null;
 target.append(options);focused?.focus({preventScroll:true});
}
pdDesktop.addEventListener('change',placeProductOptions);
function revealMediaThumb(button){
 if(!button)return;
 const list=button.parentElement, item=button.getBoundingClientRect(), rail=list.getBoundingClientRect();
 if(item.top<rail.top+3)list.scrollTop-=rail.top+3-item.top;
 else if(item.bottom>rail.bottom-3)list.scrollTop+=item.bottom-rail.bottom+3;
}
function optionImage(v){
 const raw=v.variantId==='__base__'?(v.image||v.primaryImage):(Array.isArray(v.images)?v.images[0]:null);
 const src=typeof raw==='string'?raw:raw?.url;
 if(!src)return '';
 try{return ['http:','https:'].includes(new URL(src,location.href).protocol)?src:'';}catch{return '';}
}
const pdOfferIcons={ticket:'<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zm10 1v2m0 1v2m0 1v2"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5V4H4v12h1"/>',check:'<path d="m5 12 4 4L19 6"/>'};
const pdOfferIcon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${pdOfferIcons[name]}</svg>`;
const pdOfferState={rows:[],timer:0,version:0,url:null,expanded:false};
function clearProductOffers(){
 pdOfferState.version++;pdOfferState.url=null;pdOfferState.rows=[];pdOfferState.expanded=false;
 clearTimeout(pdOfferState.timer);
}
function renderProductOffers(){
 const slot=$('#product .pd-offers-slot');if(!slot)return;
 clearTimeout(pdOfferState.timer);
 const now=Date.now();
 pdOfferState.rows=pdOfferState.rows.filter(row=>row.expiresAt==null||row.expiresAt>now);
 const rows=pdOfferState.rows;
 slot.hidden=!rows.length;if(!rows.length){slot.replaceChildren();return;}
 const count=rows.length;
 const markup=row=>`<li class="pd-offer-row"><div class="pd-offer-text"><strong>${esc(row.headline)}</strong><small>${esc(row.termsText)}</small></div><div class="pd-offer-code"><code>${esc(row.couponCode)}</code><button type="button" class="pd-offer-copy" aria-label="Copy code ${esc(row.couponCode)}" title="Copy code">${pdOfferIcon('copy')}</button></div></li>`;
 slot.innerHTML=`<section class="pd-offers" aria-labelledby="pdOffersTitle"><div class="pd-offer-head"><h2 id="pdOffersTitle">${pdOfferIcon('ticket')} Available offers <span>${count}</span></h2>${count>2?`<button type="button" class="pd-offer-more" aria-controls="pdMoreOffers" aria-expanded="${pdOfferState.expanded}">${pdOfferState.expanded?'Show less ↑':`View all ${count} →`}</button>`:''}</div><ul>${rows.slice(0,2).map(markup).join('')}</ul>${count>2?`<ul id="pdMoreOffers" ${pdOfferState.expanded?'':'hidden'}>${rows.slice(2).map(markup).join('')}</ul>`:''}<div class="pd-offer-footer"><a href="/offers">Offer details <span aria-hidden="true">&#8599;</span></a><small>Eligibility confirmed at checkout.</small></div><p class="pd-offer-status" role="status" aria-live="polite"></p></section>`;
 const more=slot.querySelector('.pd-offer-more');
 if(more)more.onclick=()=>{pdOfferState.expanded=!pdOfferState.expanded;slot.querySelector('#pdMoreOffers').hidden=!pdOfferState.expanded;more.setAttribute('aria-expanded',String(pdOfferState.expanded));more.textContent=pdOfferState.expanded?'Show less ↑':`View all ${count} →`;};
 slot.querySelectorAll('.pd-offer-copy').forEach((button,index)=>{
  let reset;
  button.onclick=async()=>{
   const status=slot.querySelector('.pd-offer-status');
   try{
    await navigator.clipboard.writeText(rows[index].couponCode);
    if(!button.isConnected)return;
    button.innerHTML=pdOfferIcon('check');status.textContent='Code copied.';
    clearTimeout(reset);reset=setTimeout(()=>{if(button.isConnected){button.innerHTML=pdOfferIcon('copy');status.textContent='';}},1600);
   }catch{if(button.isConnected)status.textContent='Could not copy. Select the coupon code manually.';}
  };
 });
 const next=Math.min(...rows.map(row=>row.expiresAt??Infinity));
 if(Number.isFinite(next))pdOfferState.timer=setTimeout(renderProductOffers,Math.min(2147483647,Math.max(1,next-now)));
}
async function loadProductOffers(url){
 const product=p, version=++pdOfferState.version;
 pdOfferState.url=url;
 try{
  const response=await fetch(url+'/offers',{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('Offer lookup failed');
  const data=await response.json();
  if(version!==pdOfferState.version||productUnavailable||p?.id!==product?.id||p?.slug!==product?.slug)return;
  pdOfferState.rows=Array.isArray(data.offers)?data.offers.filter(o=>typeof o?.couponCode==='string'&&typeof o.headline==='string'&&typeof o.termsText==='string'&&(o.expiresAt===null||Number.isFinite(o.expiresAt))):[];
 }catch{
  if(version!==pdOfferState.version||productUnavailable||p?.id!==product?.id||p?.slug!==product?.slug)return;
  pdOfferState.rows=[];
 }
 renderProductOffers();
}
window.addEventListener('pageshow',event=>{if(event.persisted&&pdOfferState.url){renderProductOffers();loadProductOffers(pdOfferState.url);}});
function draw(){
 const variants=p.variationEnabled?(p.variants||[]).filter(v=>v.active!==false):[];
 if(p.variationEnabled&&!selectedVariant){const requested=new URLSearchParams(location.search).get('variant');selectedVariant=variants.find(v=>String(v.variantId)===requested)||(Number(p.stock)>0?{variantId:'__base__',__base:true}:variants.find(v=>detailLimits(v).max>=detailLimits(v).min))||{variantId:'__base__',__base:true};}
 const view=currentView(),media=productMedia();si=Math.max(0,Math.min(si,media.length-1));
 const {stock,min,max}=detailLimits(view),available=max>=min,oldQty=Number($('#qty')?.value)||min,qty=available?Math.max(min,Math.min(max,oldQty)):0;
 const currency=view.currency||p.currency||productSettings.defaultCurrency;
 const labels=CatalogGallery.variationLabels(p.specs,variants);
 const choices=[{...p,variantId:'__base__',label:labels[0]},...variants.map((v,i)=>({...v,label:labels[i+1]}))];
 const variantHtml=p.variationEnabled?`<div class="variant-selector variation-pills"><div class="pd-option-heading"><strong>Choose an option</strong><small>${choices.length} ${choices.length===1?'option':'options'}</small></div><div class="variation-pill-list" role="group" aria-label="Product options">${choices.map(v=>`<button type="button" class="variation-pill ${selectedVariant?.variantId===v.variantId?'active':''}" data-variant-id="${esc(v.variantId)}" aria-pressed="${selectedVariant?.variantId===v.variantId}" data-out-of-stock="${detailLimits(v).max<detailLimits(v).min}" aria-label="${esc(v.label)}${detailLimits(v).max<detailLimits(v).min?' (Out of stock)':''}">${optionImage(v)?`<img class="pd-option-image" src="${esc(optionImage(v))}" alt="" loading="lazy">`:''}<span class="pd-option-text"><b>${esc(v.label)}</b><small>${shopMoney(v.price,v.currency||currency)}</small>${detailLimits(v).max<detailLimits(v).min?'<small class="pd-option-stock">Out of stock</small>':''}</span>${selectedVariant?.variantId===v.variantId?'<span class="pd-option-check" aria-hidden="true">&#10003;</span>':''}</button>`).join('')}</div>${!available&&choices.some(v=>detailLimits(v).max>=detailLimits(v).min)?'<p class="pd-option-guidance">Select an available option to purchase.</p>':''}</div>`:'';
 const controls=media.length>1;
 const thumbs=controls?`<div class="pd-thumb-list" role="group" aria-label="Choose product media">${media.map((item,i)=>`<button type="button" class="pd-thumb ${item.kind==='video'?'pd-thumb-video':''}" aria-label="${item.kind==='video'?'Show video':'Show image'} ${i+1} of ${media.length}" aria-pressed="${i===si}" data-pd-slide="${i}"><img src="${esc(item.src)}" alt="">${item.kind==='video'?'<span aria-hidden="true">▶</span>':''}</button>`).join('')}</div>`:'';
 $('#product').innerHTML=`<section class="product pd-hero" aria-labelledby="pdTitle"><div class="pd-media-column"><div class="pd-gallery ${controls?'pd-gallery-multi':''}">${thumbs}<div class="pd-stage"><button type="button" class="heart detail-heart" id="wish" aria-label="Wishlist">♡</button><button type="button" class="pd-zoom" aria-label="Zoom in on product image"><img id="detailMainImage" fetchpriority="high" src="${esc(media[si].src)}" alt="${esc(media[si].alt||p.name)}"><span class="pd-stage-play" aria-hidden="true" hidden>▶</span></button>${controls?'<button type="button" class="pd-arrow pd-prev" aria-label="Previous product media">‹</button><button type="button" class="pd-arrow pd-next" aria-label="Next product media">›</button><span class="pd-image-count" aria-live="polite"></span>':''}</div></div><div class="pd-variant-desktop"></div></div><div class="product-info pd-buybox">${p.badge?`<span class="pd-product-badge">${esc(p.badge)}</span>`:''}<h1 id="pdTitle">${esc(p.name)}</h1><div id="pdRating">${ratingLink()}</div><div class="pd-price"><span>${shopMoney(view.price,currency)}</span>${Number(view.oldPrice)>Number(view.price)?`<del>${shopMoney(view.oldPrice,currency)}</del>${off(view)>0?`<small>Save ${off(view)}%</small>`:''}`:''}</div><p class="pd-stock ${!available?'pd-unavailable':''}">${!stock?'Out of stock':!available?'Unavailable in the required quantity':stock<10?`${stock} in stock`:'In stock'}</p><div class="pd-variant-mobile">${variantHtml}</div><div class="pd-offers-slot" hidden></div><div class="pd-purchase"><div class="field qty-field"><label for="qty">Quantity</label><select id="qty" ${available?'':'disabled'}>${Array.from({length:Math.max(0,max-min+1)},(_,i)=>i+min).map(x=>`<option value="${x}" ${x===qty?'selected':''}>${x}</option>`).join('')}</select></div><div class="product-actions"><button type="button" class="cart-action" id="add" ${!available||productSettings.storeOpen===false||p.addToCartEnabled===false?'disabled':''}>Add to Cart</button><button type="button" class="buy-action" id="buy" ${!available||productSettings.storeOpen===false||p.buyNowEnabled===false?'disabled':''}>Buy Now <span aria-hidden="true">→</span></button></div></div><section id="detailFulfillmentBadges" class="pd-services" aria-labelledby="pdServicesTitle" hidden></section><div id="detailShipping" aria-live="polite"></div></div></section>${detailSections()}<div id="productReviews">${reviewsBlock()}</div>`;
 placeProductOptions();renderProductOffers();
 const controlsInline=CatalogGallery.bindInline({stage:$('.pd-stage'),zoom:$('.pd-zoom'),image:$('#detailMainImage'),buttons:[...document.querySelectorAll('#product [data-pd-slide]')],media,index:si,name:p.name,onSelect:i=>{si=i;},reveal:revealMediaThumb});
 $('.pd-prev')?.addEventListener('click',()=>controlsInline.step(-1));
 $('.pd-next')?.addEventListener('click',()=>controlsInline.step(1));
 $('.pd-gallery')?.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();controlsInline.step(e.key==='ArrowRight'?1:-1);});
 const options=[...document.querySelectorAll('#product .variant-selector [data-variant-id]')];options.forEach((button,i)=>button.onclick=()=>{selectedVariant=i?variants[i-1]:{variantId:'__base__',__base:true};const url=new URL(location.href);if(i)url.searchParams.set('variant',selectedVariant.variantId);else url.searchParams.delete('variant');history.replaceState(null,'',url);si=0;cartOnly=false;draw();document.querySelectorAll('#product .variant-selector [data-variant-id]')[i]?.focus({preventScroll:true});});
 $('#qty').onchange=()=>{cartOnly=false;updateShipping();};
 $('#add').onclick=()=>{if(productSettings.storeOpen===false)return toast(productSettings.maintenanceMessage||'The store is temporarily closed. Please try again later.');if(addCart(p,Number($('#qty').value),selectedVariant)){cartOnly=true;syncCartShipping();}};
 $('#buy').onclick=()=>{if(productSettings.storeOpen===false)return toast(productSettings.maintenanceMessage||'The store is temporarily closed. Please try again later.');openDirectCheckout([{productId:p.id,variantId:selectedVariant?.variantId||'',quantity:Number($('#qty').value)}]);};
 const wishButton=$('#wish');const paintWish=on=>{wishButton.classList.toggle('on',on);wishButton.textContent=on?'♥':'♡';wishButton.setAttribute('aria-pressed',String(on));};
 paintWish(wish().some(x=>String(x.id)===String(p.id)));wishButton.onclick=()=>{const added=toggleWish(p);paintWish(added);toast(added?'Added to wishlist':'Removed from wishlist');};
 updateServices();updateShipping();
}
function syncStoreControl(){
 const closed=productSettings.storeOpen===false,add=$('#add'),buy=$('#buy');
 if(add){add.disabled=closed||p?.addToCartEnabled===false||!Number($('#qty')?.value);add.title=closed?(productSettings.maintenanceMessage||'The store is temporarily closed.'):'';}
 if(buy){buy.disabled=closed||p?.buyNowEnabled===false||!Number($('#qty')?.value);buy.title=closed?(productSettings.maintenanceMessage||'The store is temporarily closed.'):'';}
}
let productUnavailable=false;
function persistProduct(){if(p?.id&&window.HomeProductCache?.save(p)&&!window.HomeProductCache.get(p.slug)?.photo)void window.HomeProductCache.photo(p.slug);}
function renderRelated(){const related=Array.isArray(p?.related)?p.related.filter(x=>x?.slug):[];$('#relatedSection').hidden=!related.length;$('#related').innerHTML=related.map(x=>`<article class="pd-related"><a href="/product/${encodeURIComponent(x.slug)}"><img loading="lazy" src="${esc(x.image||'/images/coming-soon.svg')}" alt=""><div><h3>${esc(x.name)}</h3><b>${shopMoney(x.price,x.currency||productSettings.defaultCurrency)}</b></div></a></article>`).join('');related.forEach(publicDataCache.snapshot);}
function applyProduct(data){
 if(productUnavailable||!data?.id)return;
 const oldVariant=selectedVariant?.variantId,oldScroll=window.scrollY;
 p={...(p?.slug===data.slug?p:{}),...data};
 if(!p.variationEnabled)selectedVariant=null;
 else if(oldVariant&&oldVariant!=='__base__'){
  const updated=(p.variants||[]).find(v=>String(v.variantId)===String(oldVariant)&&v.active!==false);
  selectedVariant=updated||{variantId:'__base__',__base:true};
  if(!updated)toast('The selected option is no longer available. Please choose again.');
 }
 draw();
 renderRelated();persistProduct();
 if(oldScroll&&window.scrollY!==oldScroll)window.scrollTo(0,oldScroll);
}
function productGone(slug){clearProductOffers();productUnavailable=true;p=null;window.HomeProductCache?.remove(slug);publicDataCache.remove('product:'+slug);publicDataCache.remove('snapshot:'+slug);try{swrInvalidate('product:'+slug,'local')}catch{}const catalog=publicDataCache.read('catalog');if(Array.isArray(catalog))publicDataCache.write('catalog',catalog.filter(x=>x.slug!==slug));$('#product').innerHTML='<section role="status"><h1>Product unavailable</h1><p>This product is no longer available.</p><a href="/">Back to store</a></section>';$('#relatedSection').hidden=true}
async function load(){
 const cache=window.publicDataCache;productSettings=cache.read('settings')||{};const slug=decodeURIComponent(location.pathname.split('/').pop()),url='/api/products/'+encodeURIComponent(slug);
 let bootstrap;try{bootstrap=JSON.parse(document.getElementById('product-bootstrap')?.textContent||'null')}catch{}
 if(bootstrap?.slug===slug&&bootstrap.storeCurrency===bootstrap.currency)applyProduct(bootstrap);
 const cachedSettings=cache.read('settings');if(cachedSettings)productSettings=cachedSettings;
 const settingsJob=cache.json('/api/settings/public').then(value=>{productSettings=value;cache.write('settings',value);if(p&&!productUnavailable){syncStoreControl();updateServices();updateShipping();const desc=$('.pd-description');if(desc)desc.innerHTML=descriptionHtml();renderRelated();}}).catch(()=>{});
 const coreJob=cache.json(url+'?core=1&fresh=1').then(data=>{if(!data?.id)throw Error('Invalid product');applyProduct(data);if(p?.id)track('product_view',{productId:p.id});syncCartShipping();return data}).catch(error=>{
  if(error.status===404||error.status===410)productGone(slug);
  else if(!p)$('#product').innerHTML='<section role="status"><h1>Unable to load product</h1><p>Please refresh to retry.</p></section>';
  else {let note=document.getElementById('productRefreshStatus');if(!note){note=document.createElement('p');note.id='productRefreshStatus';note.setAttribute('role','status');$('#product').prepend(note)}note.textContent='Showing saved details. Latest information could not be loaded.'}
 });
 // Ancillary data never blocks the product, settings or purchasing UI.
 const extras=coreJob.then(data=>{if(!p||productUnavailable)return;return Promise.allSettled([
  data?loadProductOffers(url):null,
  cache.json(url+'/reviews?fresh=1').then(data=>{if(!p||productUnavailable)return;Object.assign(p,data);const target=$('#productReviews');if(target)target.innerHTML=reviewsBlock();if($('#pdRating'))$('#pdRating').innerHTML=ratingLink();persistProduct()}).catch(()=>{if(p&&!p.reviewSummary&&$('#productReviews'))$('#productReviews').innerHTML='<section class="pd-panel" id="customer-reviews" role="status"><h2>Customer reviews</h2><p>Reviews could not be loaded.</p></section>'}),
  cache.json(url+'/related?fresh=1').then(data=>{if(!p||productUnavailable)return;p.related=Array.isArray(data.related)?data.related:[];renderRelated();persistProduct()})
 ])});
 await Promise.allSettled([coreJob,settingsJob,extras]);
}
load();

// Show the selection hint on arrival without delaying product loading.
if(new URLSearchParams(location.search).get('chooseVariation')==='1'){toast('Please choose a variation',false,'info');const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('chooseVariation');history.replaceState(history.state,'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);}
