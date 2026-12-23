(()=>{
let products=[],publicSettings=null,homePage=1,homeLimit=8,onlyWish=sessionStorage.getItem(`acm:${window.__SITE_ID__}:wishlistFilter`)==='true';let announcementTimer=null;function renderFeaturedAnnouncement(){
  const lines=String(publicSettings?.maintenanceMessage||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const message=lines[0]||'';
  let banner=document.getElementById('featuredAnnouncement');
  if(announcementTimer){clearInterval(announcementTimer);announcementTimer=null}
  if(!message){banner?.remove();return}
  if(!banner){banner=document.createElement('section');banner.id='featuredAnnouncement';banner.className='featured-announcement';banner.setAttribute('role','status');banner.setAttribute('aria-live','polite');banner.innerHTML='<div class="featured-announcement-inner"><span class="featured-announcement-icon" aria-hidden="true">🎁</span><div class="featured-announcement-copy"><small>Featured announcement</small><strong id="featuredAnnouncementText"></strong></div></div>';
  
	const hero=document.querySelector('[data-home-hero], .hero');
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
let entryCategory=pendingCategory;
let offerCoupon=(offerParams.get('coupon')||'').trim();
let fromOffers=offerParams.get('catalogSource')==='offers';
try{const ref=new URL(document.referrer);fromOffers ||= ref.origin===location.origin && /^\/(offers(?:\.html)?|review(?:\.html)?|reviews)\/?$/.test(ref.pathname);}catch{}
let couponProductIds=offerCoupon?new Set():null;
let scopeMessage='';
if(pendingCategory||offerCoupon)onlyWish=false;

// A catalog scope notice is shown for offer, banner, and manual search filters.
// Only active product filters count; sort and wishlist are not changed here.
function syncCatalogScope(){
 const notice=$('#homeScopeNotice'),message=$('#homeScopeMessage');
 if(!notice||!message)return;
 const search=$('#globalSearch')?.value.trim()||'';
 const category=$('#category')?.value||entryCategory;
 const offerActive=couponProductIds!==null||Boolean(offerCoupon);
 const restricted=offerActive||Boolean(category)||Boolean(search);
 const offerOrigin=fromOffers&&(offerActive||Boolean(entryCategory));
 const label=offerOrigin?'Offer products only':'Selected products only';
 notice.hidden=!restricted;
 message.textContent=restricted?(offerOrigin&&scopeMessage?scopeMessage:label):'';
}
function clearCatalogScope(){
 const url=new URL(location.href),category=$('#category'),search=$('#globalSearch');
 // Clear only the catalog product filters, not wishlist, sort, or unrelated preferences.
 if(search)search.value='';
 if(category)category.value='';
 for(const key of ['q','category','coupon','catalogSource'])url.searchParams.delete(key);
 history.replaceState(history.state,'',url);
 pendingCategory='';entryCategory='';offerCoupon='';couponProductIds=null;scopeMessage='';fromOffers=false;
 homePage=1;syncCatalogScope();render();
}
$('#homeScopeClear')?.addEventListener('click',clearCatalogScope);
function detachEntryCategory(){
 pendingCategory='';if(!entryCategory)return;
 entryCategory='';const url=new URL(location.href);url.searchParams.delete('category');
 if(!offerCoupon)url.searchParams.delete('catalogSource');
 history.replaceState(history.state,'',url);syncCatalogScope();
}
function readCachedHomepageDesign(){
 const fallback=window.HomepageDesign?.defaults||null;
 try{
  const cached=window.publicDataCache?.read('homepageDesign');
  return cached&&window.HomepageDesign?.normalize?window.HomepageDesign.normalize(cached):fallback;
 }catch{return fallback;}
}
function homeOffline(){return navigator.onLine===false||window.StoreOffline?.offline();}
let generation=0, rowFrame=0, visibleCount=0, checkingSaved=false, previousCards=[];
let request, timer, catalogState='loading', homeTotal=0, activeTotal=null, moreAvailable=false, homeDesign=readCachedHomepageDesign(), savedView=true, loading=false, failedPage=0;
const grid=$('#grid'), status=$('#homeCatalogStatus'), moreWrap=$('#homeMoreWrap'), moreButton=$('#homeMore');
function criteria(){return {q:$('#globalSearch')?.value.trim()||'',category:$('#category').value||entryCategory,sort:$('#sort').value,offer:offerCoupon,wishlist:onlyWish?'1':'',ids:onlyWish?wish().map(x=>x.id).join(','):''};}
function rowSize(){
 const cols=getComputedStyle(grid).gridTemplateColumns;
 return cols&&cols!=='none'?Math.min(8,Math.max(1,cols.trim().split(/\s+/).length)):(matchMedia('(max-width:1000px)').matches?2:4);
}
function reveal(){
 cancelAnimationFrame(rowFrame);
 const nextCount=()=>Math.min(products.length,visibleCount+rowSize());
 const canReveal=()=>visibleCount<products.length&&(!checkingSaved||products.length-visibleCount>=rowSize());
 if(!visibleCount&&canReveal())visibleCount=nextCount();
 paint();
 function next(){if(canReveal())rowFrame=requestAnimationFrame(()=>{visibleCount=nextCount();paint();next();});}
 next();
}
function showSaved(){
 const token=++generation;cancelAnimationFrame(rowFrame);savedView=true;visibleCount=0;products=[];
 const f=criteria(),snapshot=window.HomeCatalogSnapshot?.read();
 if(snapshot?.design)homeDesign=window.HomepageDesign.normalize(snapshot.design);
 const candidates=(snapshot?.products||[]).filter(p=>p&&p.id&&p.slug&&p.name&&!f.offer&&(!f.category||p.category===f.category)&&(!f.wishlist||f.ids.split(',').includes(String(p.id)))&&(!f.q||[p.name,p.shortDescription,p.category].join(' ').toLowerCase().includes(f.q.toLowerCase())));
 if(f.sort==='low'||f.sort==='high')candidates.sort((a,b)=>(f.sort==='low'?1:-1)*(a.price-b.price));
 checkingSaved=candidates.length>0;paint();
 const results=new Array(candidates.length);let cursor=0;
 candidates.forEach((p,index)=>window.HomeCatalogSnapshot.available(p).then(item=>{
  if(token!==generation)return;
  results[index]=item;const start=cursor;
  while(cursor<results.length&&results[cursor]!==undefined){if(results[cursor])products.push(results[cursor]);cursor++;}
  checkingSaved=cursor<results.length;
  if(cursor!==start)reveal();
 }));
}
function applyDesign(){window.HomepageCards.applyDesign(grid,homeDesign);window.HomepageSections?.render(grid,homeDesign);}
applyDesign();
async function getHome(page=1,append=false){
 if(homeOffline()){loading=false;catalogState='offline';showSaved();return;}
 request?.abort();const controller=new AbortController();request=controller;loading=true;failedPage=0;
 if(!append)catalogState='loading';paint();
 const f=criteria(),params=new URLSearchParams({page,...f});
 try{
  const response=await fetch('/api/home-products?'+params,{signal:controller.signal,cache:'no-store'});
  if(!response.ok)throw Error('Catalog unavailable');
  const data=await response.json();if(request!==controller)return;
  if(!Array.isArray(data.products)||!Number.isInteger(data.activeTotal))throw Error('Invalid catalog response');
  // Persist the same validated theme used for fresh products, for the next cached/offline render.
  if(data.homepage){
   try{
    const valid=window.HomepageDesign.normalize(data.homepage);
    homeDesign=valid;
    window.publicDataCache?.write('homepageDesign',valid);
   }catch{homeDesign=readCachedHomepageDesign();}
  }
  applyDesign();
  const select=$('#category'),current=f.category;
  select.innerHTML='<option value="">All categories</option>'+[...new Set([...(data.categories||[]),current].filter(Boolean))].map(x=>`<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');select.value=current;
  homePage=data.page;homeTotal=data.total;activeTotal=data.activeTotal;moreAvailable=data.hasMore;
  products=append?[...products,...data.products.filter(p=>!products.some(x=>x.id===p.id))]:data.products;
  ++generation;checkingSaved=false;
  visibleCount=append?visibleCount:0;savedView=false;catalogState='ready';reveal();
  if(page===1&&!f.q&&!f.category&&!f.offer&&!f.wishlist&&f.sort==='featured'){
   window.HomeProductCache?.seed(data.products.filter(p=>!p.priceUnavailable));
   void window.HomeCatalogSnapshot?.save(data.products,homeDesign);
  }
 }catch(error){if(request!==controller||error.name==='AbortError')return;failedPage=page;catalogState=homeOffline()?'offline':'failed';if(homeOffline())showSaved();}
 finally{if(request===controller){loading=false;paint();}}
}
function render(){syncCatalogScope();clearTimeout(timer);request?.abort();request=null;homePage=1;catalogState=homeOffline()?'offline':'loading';loading=!homeOffline();showSaved();if(!homeOffline())timer=setTimeout(()=>getHome(),180);}
function load(){clearTimeout(timer);request?.abort();request=null;loading=false;catalogState=homeOffline()?'offline':'loading';showSaved();if(!homeOffline())getHome();}
// Keep the original footer reachable once the first catalog batch is in view.
let footerFrame=0;
let footerSpace;
function syncInfiniteFooter(){
 if(footerFrame)return;
 footerFrame=requestAnimationFrame(()=>{
  footerFrame=0;
  const homeFooter=document.querySelector("body > footer.store-footer, body > footer.footer");
  if(!homeFooter)return;
  const firstBatchEnd=homeDesign?.mode==='infinite'&&visibleCount>=homeLimit?grid.children[homeLimit-1]:null;
  const reached=firstBatchEnd&&firstBatchEnd.getBoundingClientRect().bottom<=window.innerHeight-homeFooter.offsetHeight;
  if(!footerSpace){footerSpace=document.createElement("div");footerSpace.setAttribute("aria-hidden","true");homeFooter.after(footerSpace);}
  homeFooter.classList.toggle("home-infinite-footer",Boolean(reached));
  footerSpace.style.height=reached?homeFooter.offsetHeight+"px":"0px";
 });
}
window.addEventListener('scroll',syncInfiniteFooter,{passive:true});
window.addEventListener('resize',syncInfiniteFooter,{passive:true});
function paint(){
 applyDesign();
 const w=wish().map(x=>x.id),pageItems=products.slice(0,visibleCount),total=homeTotal,totalPages=Math.max(1,Math.ceil(total/homeLimit));
 const start=(homePage-1)*homeLimit,end=Math.min(start+products.length,total);
 const cards=pageItems.map(p=>window.HomepageCards.card(p,{savedView:false,w,publicSettings:savedView||homeOffline()?null:publicSettings,shopMoney}));
 if(previousCards.length<=cards.length&&previousCards.every((html,i)=>html===cards[i])){
  if(cards.length>previousCards.length)grid.insertAdjacentHTML('beforeend',cards.slice(previousCards.length).join(''));
  if(cards.length&&!previousCards.length)grid.querySelector('.empty-state')?.remove();
  if(!cards.length&&grid.firstChild)grid.replaceChildren();
 }else grid.innerHTML=cards.join('');
 previousCards=cards;
 syncInfiniteFooter();

 const msg=checkingSaved||visibleCount<products.length?(visibleCount?'Loading more products…':'Checking saved product images…'):(loading||catalogState==='loading')?(products.length?'Refreshing products…':'Loading products…'):catalogState==='offline'?(products.length?'Offline · Showing last saved prices and stock':'No products with saved images are available for this view. Reconnect and open Home to save products.'):catalogState==='failed'?(products.length?'Showing available products. Refresh failed.':'Products could not be loaded.'):products.length?'':activeTotal===0?'No products available.':'No matching products.';
 status.textContent=msg;status.hidden=!msg;
 const infinite=homeDesign?.mode==='infinite';
 $('#homePagination').hidden=savedView||infinite||totalPages<=1;
 $('#homeShowing').textContent=`Showing ${total?start+1:0}-${end} of ${total} products`;
 $('#homePageLabel').textContent=`Page ${homePage} of ${totalPages}`;
 $('#homePrev').disabled=loading||homePage<=1;$('#homeNext').disabled=loading||homePage>=totalPages;
 moreWrap.hidden=!(catalogState==='failed'||(!savedView&&infinite&&moreAvailable));
 moreButton.disabled=loading;moreButton.textContent=catalogState==='failed'?'Retry products':'Load more products';
}
const goPage=page=>{getHome(page);grid.scrollIntoView({block:'start'});};
$('#homePrev').onclick=()=>goPage(homePage-1);$('#homeNext').onclick=()=>goPage(homePage+1);
moreButton.onclick=()=>{const page=failedPage||homePage+1;getHome(page,!savedView&&homeDesign?.mode==='infinite'&&page>homePage);};
if('IntersectionObserver' in window)new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!loading&&!savedView&&catalogState==='ready'&&homeDesign?.mode==='infinite'&&moreAvailable)getHome(homePage+1,true);},{rootMargin:'240px'}).observe(moreWrap);
window.quick=(e,id,variantId='__base__')=>{if(savedView||homeOffline()||!publicSettings)return;if(publicSettings?.storeOpen===false)return toast(publicSettings.maintenanceMessage||'The store is temporarily closed. Please try again later.');e.preventDefault();e.stopPropagation();const p=products.find(x=>x.id===id),variant=variantId&&variantId!=='__base__'?(p?.variants||[]).find(v=>String(v.variantId)===String(variantId)):null,target=variant||p;if(!p||Math.max(0,Number(target?.stock)||0)<=0)return toast('This product is out of stock');addCart(p,1,variant)};window.buy=(e,id,variantId='__base__')=>{if(savedView||homeOffline()||!publicSettings)return;if(publicSettings?.storeOpen===false)return toast(publicSettings.maintenanceMessage||'The store is temporarily closed. Please try again later.');e.preventDefault();e.stopPropagation();const p=products.find(x=>x.id===id),variant=variantId&&variantId!=='__base__'?(p?.variants||[]).find(v=>String(v.variantId)===String(variantId)):null,target=variant||p;if(!p||Math.max(0,Number(target?.stock)||0)<=0)return toast('This product is out of stock');if(p.buyNowEnabled===false)return toast('Buy Now is disabled for this product');openDirectCheckout([{productId:id,variantId:variant?.variantId||'__base__',quantity:1}])};let wishTapLocked=false;window.heart=(e,id)=>{e.preventDefault();e.stopPropagation();if(wishTapLocked)return;wishTapLocked=true;setTimeout(()=>wishTapLocked=false,350);const p=products.find(x=>String(x.id)===String(id)),btn=e.currentTarget,currentlySaved=wish().some(x=>String(x.id)===String(id)),added=setWishState(p,!currentlySaved);btn.classList.toggle('on',added);btn.textContent=added?'♥':'♡';btn.setAttribute('aria-label',added?'Remove from wishlist':'Add to wishlist');toast(added?'Added to wishlist':'Removed from wishlist')};function placeWishlistFilter(){const b=$('#wishlistFilter'),nav=document.querySelector('.nav'),toolbar=document.querySelector('main .toolbar');if(!b||!nav||!toolbar)return;if(matchMedia('(max-width:700px)').matches){if(b.parentElement!==nav)nav.insertBefore(b,nav.querySelector('.navlinks'))}else if(b.parentElement!==toolbar){toolbar.appendChild(b)}}const wishMedia=matchMedia('(max-width:700px)');wishMedia.addEventListener?.('change',placeWishlistFilter);window.addEventListener('resize',placeWishlistFilter);$('#category').onchange=()=>{detachEntryCategory();render()};$('#sort').onchange=render;$('#globalSearch').oninput=render;function syncWishlistFilter(){const b=$('#wishlistFilter');if(!b)return;b.classList.toggle('active',onlyWish);b.setAttribute('aria-pressed',String(onlyWish))}$('#wishlistFilter').onclick=e=>{e.preventDefault();e.stopPropagation();onlyWish=!onlyWish;sessionStorage.setItem(`acm:${window.__SITE_ID__}:wishlistFilter`,String(onlyWish));syncWishlistFilter();render()};
$('#globalSearch').value=offerParams.get('q')||'';
if(offerParams.get('offline-page')==='1')$('#offlinePageNotice').hidden=false;
syncWishlistFilter();placeWishlistFilter();syncCatalogScope();load();
window.addEventListener('store-connectivity',load);
if(!window.StoreOffline){window.addEventListener('online',load);window.addEventListener('offline',load);}
const homeSettings=window.publicDataCache;
function applyHomeSettings(value){if(value&&typeof value==='object'){publicSettings=value;renderFeaturedAnnouncement();paint();}}
applyHomeSettings(homeSettings?.read('settings'));
if(!homeOffline())homeSettings?.json('/api/settings/public').then(value=>{homeSettings.write('settings',value);applyHomeSettings(value);}).catch(()=>{});
// Banner actions use the existing product filtering, with no checkout changes.
window.applyBannerFilter=function(action,target){
  const search=document.getElementById('globalSearch'),category=document.getElementById('category');
  if(!search||!category)return;
  onlyWish=false;sessionStorage.setItem(`acm:${window.__SITE_ID__}:wishlistFilter`,'false');syncWishlistFilter();
  detachEntryCategory();
  search.value=action==='search'?String(target||''):'';
  category.value=action==='category'?String(target||''):'';
  homePage=1;syncCatalogScope();render();
  const url=new URL(location.href);if(action==='search'&&target)url.searchParams.set('q',target);else url.searchParams.delete('q');history.replaceState(null,'',url);
  document.querySelector('#grid')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
};

})();
