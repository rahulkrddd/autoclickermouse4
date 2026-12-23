(()=>{
'use strict';
const off=p=>p.__savedDiscount??(p.oldPrice>p.price?Math.round((p.oldPrice-p.price)*100/p.oldPrice):0);const availableVariants=p=>((p.variationEnabled?p.variants:[])||[]).filter(v=>v.active!==false&&Math.max(0,Number(v.stock)||0)>0);const storefrontView=p=>{if(Math.max(0,Number(p.stock)||0)>0)return {...p,__variantId:p.__savedVariantId||''};const v=availableVariants(p)[0];if(!v)return {...p,__variantId:p.__savedVariantId||''};return {...p,...v,id:p.id,slug:p.slug,name:p.name,shortDescription:p.shortDescription,description:p.description,category:p.category,tags:p.tags,badge:p.badge,image:v.imageUrl||v.images?.[0]||p.image,__variantId:v.variantId}};
function escapeHtml(value){
    return String(value ?? '')
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;')
        .replace(/'/g,'&#39;');
}

function applyDesign(grid,d){
 grid.toggleAttribute('data-home-style',Boolean(d));
 grid.toggleAttribute('data-home-align',d?.alignCards!==false);
 if(!d)return;
 grid.dataset.photoFit=d.fit||'theme';
 grid.dataset.badgeWidth=d.badgeWidth==='compact'?'compact':'full';
 grid.toggleAttribute('data-home-dense',d.desktop>=7);
 grid.toggleAttribute('data-home-mobile-dense',d.mobile>=3);
 const colors={card:'card',text:'text',priceColor:'price',badgeColor:'badge',badgeText:'badge-text',discountColor:'discount',discountText:'discount-text',addColor:'add',addText:'add-text',buyColor:'buy',buyText:'buy-text',cardBorder:'card-border',addBorder:'add-border',buyBorder:'buy-border',stockColor:'stock-bg',stockText:'stock-text'};
 for(const [k,v] of Object.entries(colors)){grid.style.setProperty('--home-'+v,d[k]||'');grid.toggleAttribute('data-color-'+v,Boolean(d[k]));}
 for(const [surface,key] of Object.entries({card:'card',badge:'badgeColor',discount:'discountColor',add:'addColor',buy:'buyColor'})){
  const g=d.gradients?.[surface],valid=g&&/^#[a-f0-9]{6}$/i.test(d[key]||'')&&/^#[a-f0-9]{6}$/i.test(g.end||'')&&[0,45,90,135,180,225,270,315].includes(g.angle);
  grid.style.setProperty('--home-'+surface+'-gradient',valid?`linear-gradient(${g.angle}deg, ${d[key]}, ${g.end})`:'');
  grid.toggleAttribute('data-gradient-'+surface,Boolean(valid));
 }
 for(const k of ['price','oldPrice','discount','badge','description','stock','wishlist','add','buy'])grid.toggleAttribute('data-hide-'+k.toLowerCase(),d[k]===false);
 for(const k of ['desktop','mobile','ratio','gap','radius','addRadius','buyRadius']){const v=d[k]==null||d[k]==='theme'?'':String(d[k])+(['gap','radius','addRadius','buyRadius'].includes(k)?'px':'');grid.style.setProperty('--home-'+k,v);grid.toggleAttribute('data-layout-'+k.toLowerCase(),Boolean(v));}
}
function card(p,{savedView=false,w=[],publicSettings=null,shopMoney,preview=false}={}){if(savedView){const img=escapeHtml(p.image||'');return `<article class="card product-card store-saved-product"><a class="card-link" href="/product/${encodeURIComponent(p.slug)}">${img?`<span class="home-card-photo"><img src="${img}" alt="" loading="lazy"></span>`:''}<div class="pad card-content"><h3>${escapeHtml(p.name)}</h3><p class="muted">${escapeHtml(p.category||'')}</p></div></a></article>`;}const v=storefrontView(p);const action=(fn,...args)=>preview?'':`onclick="${escapeHtml(`${fn}(event,${args.map(x=>JSON.stringify(String(x))).join(',')})`)}"`;if(p.priceUnavailable)return `<article class="card product-card"><span class="home-card-photo"><img loading="lazy" src="${escapeHtml(v.image)}" alt="${escapeHtml(p.name)}"></span><div class="pad card-content"><h3 class="product-name-clamp">${escapeHtml(p.name)}</h3><p role="status">${escapeHtml(p.storeCurrency)} price temporarily unavailable.</p><button type="button" class="cart-action" ${preview?'':'onclick="location.reload()"'}>Retry prices</button></div></article>`;return `<article class="card product-card home-live-card">${off(p)?`<span class="discount-badge">${off(p)}% OFF</span>`:''}<button type="button" aria-label="Wishlist" class="heart ${w.includes(p.id)?'on':''}" ${action('heart',p.id)}>${w.includes(p.id)?'♥':'♡'}</button><a class="card-link" href="/product/${encodeURIComponent(p.slug)}${v.__variantId?`?variant=${encodeURIComponent(v.__variantId)}`:''}"><span class="home-card-photo"><img loading="lazy" src="${escapeHtml(v.image)}" alt="${escapeHtml(p.name)}"></span><div class="pad card-content"><span class="badge">${escapeHtml(p.badge||'')}</span><h3 class="product-name-clamp">${escapeHtml(p.name)}</h3><p class="muted card-description">${escapeHtml(p.shortDescription||p.description||'')}</p><p class="card-price-row"><span class="price">${shopMoney(v.price,v.currency||p.currency||publicSettings?.defaultCurrency)}</span> <span class="old">${Number(v.oldPrice)>Number(v.price)?shopMoney(v.oldPrice,v.currency||p.currency||publicSettings?.defaultCurrency):''}</span></p>${Number(v.stock)<=0?'<p class="stock-status out-of-stock">Out of Stock</p>':`<p class="stock-status home-in-stock">${Number(v.stock)<10?`${escapeHtml(v.stock)} in stock`:'Available'}</p>`}</div></a><div class="pad product-actions"><button class="cart-action" ${Number(v.stock)<=0||(p.addToCartEnabled===false||!publicSettings||publicSettings.storeOpen===false)?'disabled aria-disabled="true"':''} ${action('quick',p.id,v.__variantId||'__base__')}><span class="cart-icon">＋</span><span>Add</span></button><button class="buy-action" ${Number(v.stock)<=0||(p.buyNowEnabled===false||!publicSettings||publicSettings.storeOpen===false)?'disabled aria-disabled="true"':''} ${action('buy',p.id,v.__variantId||'__base__')}>Buy Now</button></div></article>`}
window.HomepageCards={applyDesign,card,storefrontView};
})();
