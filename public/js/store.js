let products=[],publicSettings=null,homePage=1,homeLimit=8,onlyWish=sessionStorage.getItem(`acm:${window.__SITE_ID__}:wishlistFilter`)==='true';const off=p=>p.oldPrice>p.price?Math.round((p.oldPrice-p.price)*100/p.oldPrice):0;const availableVariants=p=>((p.variationEnabled?p.variants:[])||[]).filter(v=>v.active!==false&&Math.max(0,Number(v.stock)||0)>0);const storefrontView=p=>{if(Math.max(0,Number(p.stock)||0)>0)return {...p,__variantId:''};const v=availableVariants(p)[0];if(!v)return {...p,__variantId:''};return {...p,...v,id:p.id,slug:p.slug,name:p.name,shortDescription:p.shortDescription,description:p.description,category:p.category,tags:p.tags,badge:p.badge,image:v.imageUrl||v.images?.[0]||p.image,__variantId:v.variantId}};const storefrontStock=p=>Math.max(0,Number(storefrontView(p).stock)||0);let announcementTimer=null;function renderFeaturedAnnouncement(){
  const lines=String(publicSettings?.maintenanceMessage||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const message=lines[0]||'';
  let banner=document.getElementById('featuredAnnouncement');
  if(announcementTimer){clearInterval(announcementTimer);announcementTimer=null}
  if(!message){banner?.remove();return}
  if(!banner){banner=document.createElement('section');banner.id='featuredAnnouncement';banner.className='featured-announcement';banner.setAttribute('role','status');banner.setAttribute('aria-live','polite');banner.innerHTML='<div class="featured-announcement-inner"><span class="featured-announcement-icon" aria-hidden="true">🎁</span><div class="featured-announcement-copy"><small>Featured announcement</small><strong id="featuredAnnouncementText"></strong></div></div>';
  
	const hero=document.querySelector('.hero');
	if(hero){
		hero.parentNode.insertBefore(
			banner,
			hero
		);
	}
	else{
		document.body.prepend(banner);
		}
}
  banner.classList.toggle('store-closed',publicSettings?.storeOpen===false);const label=banner.querySelector('small');if(label)label.textContent=publicSettings?.storeOpen===false?'Important store update':'Featured announcement';const target=banner.querySelector('#featuredAnnouncementText');let index=0;target.textContent=message;banner.hidden=false;
  if(lines.length>1)announcementTimer=setInterval(()=>{index=(index+1)%lines.length;target.classList.remove('is-changing');void target.offsetWidth;target.textContent=lines[index];target.classList.add('is-changing')},3500)
}
function escapeHtml(value){
    return String(value ?? '')
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;')
        .replace(/'/g,'&#39;');
}

const offerParams=new URLSearchParams(location.search);
let pendingCategory=(offerParams.get('category')||'').trim();
const offerCoupon=(offerParams.get('coupon')||'').trim();
let couponProductIds=offerCoupon?new Set():null;
let visibleCatalogPages=1;
if(pendingCategory||offerCoupon)onlyWish=false;

async function loadOfferScope(){
 if(!offerCoupon)return;
 document.querySelectorAll('[data-coupon-scope-notice]').forEach(node=>node.remove());
 const notice=document.createElement('p'),message=document.createElement('span'),clear=document.createElement('a');notice.dataset.couponScopeNotice='';
 notice.setAttribute('role','status');notice.append(message,' ',clear);
 const url=new URL(location.href);url.searchParams.delete('coupon');
 clear.href=url.pathname+url.search+url.hash;clear.textContent='Browse without offer filter';
 $('#grid').before(notice);
 message.textContent='Loading offer products…';
 try{
   const response=await fetch('/api/offers/coupon-scope?'+new URLSearchParams({code:offerCoupon}),{cache:'no-store'});
   if(!response.ok){message.textContent=response.status===404?'This offer coupon is no longer available.':'Offer products could not be loaded. Refresh to retry.';return;}
   const scope=await response.json();
   if(typeof scope.unrestricted!=='boolean'||!Array.isArray(scope.productIds))throw Error('Invalid scope');
   couponProductIds=scope.unrestricted?null:new Set(scope.productIds.map(String));
   message.textContent=scope.unrestricted?'This offer covers the full catalog.':(couponProductIds.size?'Showing products covered by this offer.':'No products are currently available for this offer.');
   homePage=1;render();
 }catch{message.textContent='Offer products could not be loaded. Refresh to retry.';}
}

function applyStoreData(data){
  if(!data || typeof data!=='object'){
    return;
  }

  if(Array.isArray(data.products)){
    products=data.products;products.forEach(product=>window.publicDataCache?.snapshot(product));
  }

  if(data.settings && typeof data.settings==='object'){
    publicSettings=data.settings;
  }

  renderFeaturedAnnouncement();

  const categorySelect=$('#category');

  if(categorySelect){
    const currentCategory=categorySelect.value;

    const categories=[
      ...new Set(
        products
          .map(product=>String(product.category||'').trim())
          .filter(Boolean)
      )
    ].sort((a,b)=>a.localeCompare(b));

    categorySelect.innerHTML=
      '<option value="">All categories</option>'+
      categories
        .map(category=>`<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)
        .join('');

    if(pendingCategory&&categories.includes(pendingCategory)){
      categorySelect.value=pendingCategory;
      pendingCategory='';
    }else if(categories.includes(currentCategory)){
      categorySelect.value=currentCategory;
    }
  }

  const requestedSearch=
    new URLSearchParams(window.location.search).get('q')||'';

  const searchInput=$('#globalSearch');

  if(searchInput && requestedSearch && !searchInput.value.trim()){
    searchInput.value=requestedSearch;
  }

  homePage=1;

  render();
  syncWishlistFilter();
  placeWishlistFilter();
}
function homeOffline(){return navigator.onLine===false||window.StoreOffline?.offline();}
let homeLoadRun=0;
let offlineRender=0;
async function offlineCatalog(){
 const grid=$('#grid'),saved=window.StoreSavedCatalog;if(!grid)return;
 const ticket=++offlineRender;
 document.documentElement.setAttribute('data-store-home-offline','');
 const build=(tag,className,text)=>{const node=document.createElement(tag);node.className=className;if(text)node.textContent=text;return node;};
 const msg=build('p','store-offline-catalog','Offline · Checking saved product photos…');msg.setAttribute('role','status');grid.replaceChildren(msg);
 const current=()=>ticket===offlineRender&&homeOffline();
 const cached=saved?.home()??null,rows=cached??(await saved?.menu())??[];
 if(!current())return;
 const available=rows;let cursor=0,count=0;
 const more=build('button','store-saved-more','Show more saved products');more.type='button';
 async function draw(){
  more.disabled=true;let added=0;
  while(current()&&added<homeLimit&&cursor<available.length){
   const batch=available.slice(cursor,cursor+Math.min(4,homeLimit-added));cursor+=batch.length;
   const photos=await Promise.all(batch.map(p=>saved.productImage(p.slug)));
   if(!current())return;
   for(let i=0;i<batch.length;i++){
    const img=photos[i];if(!img)continue;
    const p=batch[i],card=build('article','card product-card store-saved-product'),link=build('a','card-link');link.href='/product/'+encodeURIComponent(p.slug);link.dataset.onlineRequired='';link.dataset.savedProduct=p.slug;
    const media=build('span','store-saved-product-media');media.setAttribute('aria-hidden','true');img.alt='';media.append(img);
    const content=build('div','pad card-content');content.append(build('h3','product-name-clamp',p.name));if(p.category)content.append(build('p','muted',p.category));link.append(media,content);card.append(link);grid.insertBefore(card,more);added++;count++;
   }
  }
  if(!current())return;
  msg.textContent=count?'Offline · Saved products. Connect to the internet to open product details.':'No product photos are saved offline. Connect to the internet to load products.';
  more.hidden=cursor>=available.length;more.disabled=false;
 }
 more.hidden=true;more.addEventListener('click',draw);grid.append(more);await draw();
}
let previewTimer,homePreviewSlugs=[];
function warmHomePreviews(items){
 if(items)homePreviewSlugs=items.map(p=>p.slug);
 clearTimeout(previewTimer);
 if(homeOffline()||!navigator.serviceWorker?.controller||!homePreviewSlugs.length)return;
 previewTimer=setTimeout(async()=>{
  const saved=window.StoreSavedCatalog;if(!saved||homeOffline())return;
  const menu=await saved.menu();if(homeOffline())return;
  const allowed=new Set(homePreviewSlugs);
  for(const p of menu||[])if(allowed.has(p.slug)&&p.thumbnailUrl)void saved.warm(p.thumbnailUrl);
 },250);
}
navigator.serviceWorker?.addEventListener('controllerchange',()=>warmHomePreviews());
window.addEventListener('store-cache-updated',e=>{if(e.detail==='/api/app/catalog-menu')warmHomePreviews();});
window.addEventListener('store-connectivity',()=>{if(homeOffline()){homeLoadRun++;offlineCatalog();}else{void load();void loadOfferScope();}});
async function load(){
 if(homeOffline()){offlineCatalog();return;}
 const run=++homeLoadRun,valid=()=>run===homeLoadRun&&!homeOffline();
 const cache=window.publicDataCache;
 const productJob=window.loadStoreCatalog('/api/products?fresh=1',rows=>{if(valid())applyStoreData({products:rows});}).then(rows=>{if(!valid())return;cache.write('catalog',rows);rows.forEach(cache.snapshot);applyStoreData({products:rows})}).catch(error=>{if(run!==homeLoadRun)return;if(error.offline||error instanceof TypeError){window.StoreOffline?.failed();offlineCatalog();return;}if(!valid())return;applyStoreData({products:[]});const msg=document.createElement('p');msg.setAttribute('role','status');msg.textContent=error.message||'Products could not be loaded. Please refresh to retry.';$('#grid').replaceChildren(msg)});
 const settingsJob=cache.json('/api/settings/public').then(value=>{cache.write('settings',value);applyStoreData({settings:value})}).catch(()=>{});
 await Promise.allSettled([productJob,settingsJob]);
}function render(){if(homeOffline()){offlineCatalog();return;}document.documentElement.removeAttribute('data-store-home-offline');let q=($('#globalSearch')?.value||'').toLowerCase(),c=$('#category').value,w=wish().map(x=>x.id),a=products.filter(p=>(p.name+' '+(p.shortDescription||p.description||'')+' '+(p.category||'')+' '+(p.tags||[]).join(' ')).toLowerCase().includes(q)&&(!c||String(p.category||'').trim()===c)&&(!couponProductIds||couponProductIds.has(String(p._id)))&&(!onlyWish||w.includes(p.id)));if($('#sort').value==='featured')a.sort((x,y)=>Number(y.featured)-Number(x.featured));if($('#sort').value==='low')a.sort((x,y)=>x.price-y.price);if($('#sort').value==='high')a.sort((x,y)=>y.price-x.price);const total=a.length,totalPages=Math.max(1,Math.ceil(total/homeLimit));visibleCatalogPages=totalPages;homePage=Math.min(Math.max(1,homePage),totalPages);const start=total?(homePage-1)*homeLimit:0,end=Math.min(start+homeLimit,total),pageItems=a.slice(start,end);warmHomePreviews(pageItems);$('#grid').innerHTML=pageItems.map(p=>{const v=storefrontView(p);return `<article class="card product-card">${off(p)?`<span class="discount-badge">${off(p)}% OFF</span>`:''}<button type="button" aria-label="Wishlist" class="heart ${w.includes(p.id)?'on':''}" onclick="heart(event,'${p.id}')">${w.includes(p.id)?'♥':'♡'}</button><a class="card-link" href="/product/${p.slug}${v.__variantId?`?variant=${encodeURIComponent(v.__variantId)}`:''}"><img src="${v.image}" alt="${p.name}"><div class="pad card-content"><span class="badge">${p.badge}</span><h3 class="product-name-clamp">${p.name}</h3><p class="muted card-description">${p.shortDescription||p.description||''}</p><p class="card-price-row"><span class="price">${shopMoney(v.price,v.currency||p.currency||publicSettings?.defaultCurrency)}</span> <span class="old">${Number(v.oldPrice)>Number(v.price)?shopMoney(v.oldPrice,v.currency||p.currency||publicSettings?.defaultCurrency):''}</span></p>${Number(v.stock)<=0?'<p class="stock-status out-of-stock">Out of Stock</p>':`<p class="stock-status">${Number(v.stock)<10?`${v.stock} in stock`:'Available'}</p>`}</div></a><div class="pad product-actions"><button class="cart-action" ${Number(v.stock)<=0||(p.addToCartEnabled===false||publicSettings?.storeOpen===false)?'disabled aria-disabled="true"':''} onclick="quick(event,'${p.id}','${v.__variantId||'__base__'}')"><span class="cart-icon">＋</span><span>Add</span></button><button class="buy-action" ${Number(v.stock)<=0||(p.buyNowEnabled===false||publicSettings?.storeOpen===false)?'disabled aria-disabled="true"':''} onclick="buy(event,'${p.id}','${v.__variantId||'__base__'}')">Buy Now</button></div></article>`}).join('')||'<div class="empty-state">No matching products found.</div>';const showing=$('#homeShowing'),label=$('#homePageLabel'),prev=$('#homePrev'),next=$('#homeNext');if(showing)showing.textContent=`Showing ${total?start+1:0}-${end} of ${total} products`;if(label)label.textContent=`Page ${homePage} of ${totalPages}`;if(prev)prev.disabled=homePage<=1;if(next)next.disabled=homePage>=totalPages;const pager=$('#homePagination');if(pager)pager.hidden=totalPages<=1}window.quick=(e,id,variantId='__base__')=>{if(publicSettings?.storeOpen===false)return toast(publicSettings.maintenanceMessage||'The store is temporarily closed. Please try again later.');e.preventDefault();e.stopPropagation();const p=products.find(x=>x.id===id),variant=variantId&&variantId!=='__base__'?(p?.variants||[]).find(v=>String(v.variantId)===String(variantId)):null,target=variant||p;if(!p||Math.max(0,Number(target?.stock)||0)<=0)return toast('This product is out of stock');addCart(p,1,variant)};window.buy=(e,id,variantId='__base__')=>{if(publicSettings?.storeOpen===false)return toast(publicSettings.maintenanceMessage||'The store is temporarily closed. Please try again later.');e.preventDefault();e.stopPropagation();const p=products.find(x=>x.id===id),variant=variantId&&variantId!=='__base__'?(p?.variants||[]).find(v=>String(v.variantId)===String(variantId)):null,target=variant||p;if(!p||Math.max(0,Number(target?.stock)||0)<=0)return toast('This product is out of stock');if(p.buyNowEnabled===false)return toast('Buy Now is disabled for this product');openDirectCheckout([{productId:id,variantId:variant?.variantId||'__base__',quantity:1}])};let wishTapLocked=false;window.heart=(e,id)=>{e.preventDefault();e.stopPropagation();if(wishTapLocked)return;wishTapLocked=true;setTimeout(()=>wishTapLocked=false,350);const p=products.find(x=>String(x.id)===String(id)),btn=e.currentTarget,currentlySaved=wish().some(x=>String(x.id)===String(id)),added=setWishState(p,!currentlySaved);btn.classList.toggle('on',added);btn.textContent=added?'♥':'♡';btn.setAttribute('aria-label',added?'Remove from wishlist':'Add to wishlist');toast(added?'Added to wishlist':'Removed from wishlist')};function placeWishlistFilter(){const b=$('#wishlistFilter'),nav=document.querySelector('.nav'),toolbar=document.querySelector('main .toolbar');if(!b||!nav||!toolbar)return;if(matchMedia('(max-width:700px)').matches){if(b.parentElement!==nav)nav.insertBefore(b,nav.querySelector('.navlinks'))}else if(b.parentElement!==toolbar){toolbar.appendChild(b)}}const wishMedia=matchMedia('(max-width:700px)');wishMedia.addEventListener?.('change',placeWishlistFilter);window.addEventListener('resize',placeWishlistFilter);$('#category').onchange=()=>{pendingCategory='';render()};$('#sort').onchange=render;$('#globalSearch').oninput=render;function syncWishlistFilter(){const b=$('#wishlistFilter');if(!b)return;b.classList.toggle('active',onlyWish);b.setAttribute('aria-pressed',String(onlyWish))}$('#wishlistFilter').onclick=e=>{e.preventDefault();e.stopPropagation();onlyWish=!onlyWish;sessionStorage.setItem(`acm:${window.__SITE_ID__}:wishlistFilter`,String(onlyWish));syncWishlistFilter();render()};syncWishlistFilter();placeWishlistFilter();load();if(!homeOffline())loadOfferScope();
/* Home featured pagination */
const homePrev=$('#homePrev'),homeNext=$('#homeNext');if(homePrev)homePrev.onclick=()=>{if(homePage>1){homePage--;render();document.querySelector('#grid')?.scrollIntoView({behavior:'smooth',block:'start'})}};if(homeNext)homeNext.onclick=()=>{const pages=visibleCatalogPages;if(homePage<pages){homePage++;render();document.querySelector('#grid')?.scrollIntoView({behavior:'smooth',block:'start'})}};['globalSearch','category','sort'].forEach(id=>{const el=$('#'+id);if(!el)return;el.addEventListener(id==='globalSearch'?'input':'change',()=>{homePage=1},{capture:true})});
// Banner actions use the existing product filtering, with no checkout changes.
window.applyBannerFilter=function(action,target){
  const search=document.getElementById('globalSearch'),category=document.getElementById('category');
  if(!search||!category)return;
  onlyWish=false;sessionStorage.setItem(`acm:${window.__SITE_ID__}:wishlistFilter`,'false');syncWishlistFilter();
  pendingCategory='';
  search.value=action==='search'?String(target||''):'';
  category.value=action==='category'?String(target||''):'';
  homePage=1;render();
  const url=new URL(location.href);if(action==='search'&&target)url.searchParams.set('q',target);else url.searchParams.delete('q');history.replaceState(null,'',url);
  document.querySelector('#grid')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
};
