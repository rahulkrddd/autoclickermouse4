let m='';let a=[],i=0,orderSettings={},rating={shipping:0,packaging:0,product:0};const star=k=>`<div class="feedback-stars" data-k="${k}">${[1,2,3,4,5].map(n=>`<button data-n="${n}">★</button>`).join('')}</div>`;
function esc(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}function dismissOrderPopup(){const root=$('#orderModal');if(root){root.remove();SitePopup.release(root)}}
function modal(title,body,actions=''){dismissOrderPopup();document.body.insertAdjacentHTML('beforeend',`<div class="modal open site-popup" id="orderModal" role="dialog" aria-modal="true" aria-labelledby="orderModalTitle" tabindex="-1"><div class="panel site-popup-panel"><header class="site-popup-head"><h2 id="orderModalTitle">${esc(title)}</h2><button class="close" type="button" aria-label="Close">×</button></header><div class="site-popup-body">${body}</div><div class="actions site-popup-foot">${actions}<button class="pill" type="button" data-close>Close</button><a class="pill primary" href="/">Continue Shopping</a></div></div></div>`);const root=$('#orderModal');root.querySelector('.close').onclick=dismissOrderPopup;root.querySelector('[data-close]').onclick=dismissOrderPopup;SitePopup.open(root,dismissOrderPopup)}
function orderVariantDetail(x){const attrs=(x.variantAttributes||[]).map(a=>`${a.attributeName}: ${a.attributeValue}`),parts=[x.variantColor&&`Color: ${x.variantColor}`,x.variantSize&&`Size: ${x.variantSize}`,x.variantMaterial&&`Material: ${x.variantMaterial}`,x.variantStyle&&`Style: ${x.variantStyle}`,...attrs].filter(Boolean);return (parts.length||x.variantId&&x.variantId!=='__base__')?`<div class="order-variation-detail"><b>${esc(parts.join(' · ')||x.variantCode||'Selected variation')}</b>${x.variantSku?`<br><small>SKU: ${esc(x.variantSku)}</small>`:''}</div>`:''}
/* Legacy regression label: Included GST. */
async function downloadCustomerInvoice(orderId,button){if(button)button.disabled=true;try{const r=await fetch(`/my-orders/${encodeURIComponent(orderId)}/invoice?mobileNumber=${encodeURIComponent(m)}`);if(!r.ok){const data=await r.json().catch(()=>({}));throw Error(data.message||'Unable to download invoice');}const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`invoice-${orderId}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}catch(e){toast(e.message||'Unable to download invoice',false,'error',12000)}finally{if(button)button.disabled=false}}
function applyOrdersCache(d,msg=''){if(!d||!Array.isArray(d.orders))return;orderSettings=d.settings||{};a=d.orders.map(o=>({...o,displayCurrency:o.currency||orderSettings.defaultCurrency}));syncOrderControls();if(orderRoute.kind==='list'||orderRoute.kind==='detail')paintOrdersRoute(msg)}const lookup=$('#order-lookup-layer'),lookupForm=lookup.querySelector('form'),lookupPhone=$('#lookup-mobile'),lookupStatus=lookup.querySelector('[role=status]'),numberKey=acmKey('mobileNumber');
const normalizeMobile=value=>{const n=String(value||'').trim().replace(/[\s().-]/g,'');return /^\+?[1-9]\d{6,14}$/.test(n)?n:'';};
function rememberNumber(v){try{if(v)localStorage.setItem(numberKey,v);else localStorage.removeItem(numberKey);}catch{}}
function syncOrderControls(){const ready=Boolean(m&&a.length)||giftSessionVisible;$('#logout').hidden=$('[data-co-logout]').hidden=!ready;}
function findOrders(message='',value=''){syncOrderControls();lookupPhone.value=value;lookupStatus.textContent=message;lookup.hidden=false;document.body.classList.add('order-lookup-open');if(!$('#view').querySelector('[data-open-order-lookup]'))$('#view').innerHTML='<section class="orders-lookup-entry"><h1>My Orders</h1><button type="button" class="pill primary" data-open-order-lookup>Find My Orders</button></section>';lookupPhone.focus({preventScroll:true});}
function closeLookup(){lookup.hidden=true;document.body.classList.remove('order-lookup-open');}

lookupForm.addEventListener('submit',e=>{e.preventDefault();if(lookupForm.querySelector('[type=submit]').disabled)return;const n=normalizeMobile(lookupPhone.value);if(!n){lookupStatus.textContent='Enter a valid mobile number.';lookupPhone.focus();return;}m=n;load();});
async function load(msg=''){
 if(!m)return findOrders();ordersLoadState='loading';let freshPreview=null;const phone=m,key='my-orders:'+phone,generation=++loadGeneration,current=()=>generation===loadGeneration&&m===phone&&seenRevision===revision(),button=lookupForm.querySelector('[type=submit]');button.disabled=true;
 if(!lookup.hidden)lookupStatus.textContent='Finding your orders…';else if(orderRoute.kind==='profile')paintProfilePage();else if(!a.length)$('#view').textContent='Finding your orders…';
 const apply=(d,fresh)=>{if(!current()||!Array.isArray(d?.orders)||!d.orders.length)return;if(fresh){ordersLoadState='fresh';profilePreview=freshPreview;}rememberNumber(phone);closeLookup();applyOrdersCache(d,msg);if(orderRoute.kind==='profile')paintProfilePage();window.dispatchEvent(new Event('store-customer-orders-ready'));};
 const job=swrJSON(key,async()=>{const r=await fetch('/my-orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mobileNumber:phone,includeProfilePreview:true}),cache:'no-store'}),d=await r.json().catch(()=>({}));if(!r.ok||!Array.isArray(d.orders)||!d.orders.length)throw Object.assign(Error(d.message||'No orders found for this mobile number.'),{status:r.ok?404:r.status});const settings=await fetch('/api/settings/public').then(v=>v.ok?v.json():{}).catch(()=>({}));freshPreview=d.profilePreview||null;return {orders:d.orders,settings};},{scope:'session',canWrite:current,onCached:d=>apply(d,false),onFresh:d=>apply(d,true)});
 try{await job.fresh;}catch(e){
  if(!current())return;const rejected=[400,401,403,404].includes(e.status);ordersLoadState=rejected?'fresh':'error';
  if(rejected){profilePreview=null;rememberNumber('');window.swrInvalidate?.(key,'session');a=[];i=0;m='';syncOrderControls();}
  if(orderRoute.kind==='detail'){if(!a.some(o=>String(o.order_id)===orderRoute.id)||rejected){closeLookup();paintOrdersRoute();}}
  else if(orderRoute.kind==='profile')paintProfilePage();
  else if(orderRoute.kind==='list'&&(rejected||!a.length)){m='';findOrders(e.message||'Unable to load orders. Try again.',phone);}
 }finally{if(generation===loadGeneration)button.disabled=false;}
}
function info(l,v){return `<div class="info-item"><small>${l}</small><strong>${esc(v||'Not available')}</strong></div>`}
function pickupAddress(p){if(!p)return 'Pickup address unavailable';if(typeof p==='string')return p.trim()||'Pickup address unavailable';const a=p.address&&typeof p.address==='object'?p.address:{};const addressText=typeof p.address==='string'?p.address:[a.line1,a.line2].filter(Boolean).join(', ');return [p.name,addressText,p.landmark||a.landmark,p.city||a.city,p.district||a.district,p.state||a.state,p.pincode||a.pincode,p.country||a.country].map(x=>String(x||'').trim()).filter(Boolean).join(', ')||'Pickup address unavailable'}
function pickupAdjustmentRow(o){const value=Number(o.handoverAdjustment||0);if(Math.abs(value)<=0.009)return '';const currency=esc(o.displayCurrency||o.currency||orderSettings.defaultCurrency);return '<p><b>Adjustment:</b> '+(value>=0?'+':'')+currency+' '+value.toFixed(2)+'</p>'}

function billingBreakdown(o){
 const items=o.items||[],snap=o.taxSnapshot||{},country=String(snap.country||snap.destination?.country||'').toUpperCase(),label=String(snap.label||'Tax'),priceMode=String(snap.priceMode||'').toLowerCase();
 const taxable=items.reduce((n,x)=>n+Number(x.taxableValue||0),0),tax=Number(o.taxAmount||0),discount=Number(o.discount||0),shipping=Number(o.shippingCharge||0);
 const discountedProduct=taxable+tax,originalProduct=discountedProduct+discount;
 const inclusive=priceMode==='inclusive';
 const originalLabel=country==='IN'&&inclusive?'Original product price <small>(GST inclusive)</small>':inclusive?`Original product price <small>(${esc(label)} inclusive)</small>`:'Original product price';
 const netLabel=country==='IN'?'Taxable value':/VAT/i.test(label)?'Net amount':'Taxable amount';
 const taxLabel=country==='IN'?'GST amount':esc(label||'Tax');
 return `<p>${originalLabel} <b>${shopMoney(originalProduct,o.currency)}</b></p><p>Coupon discount${o.coupon?' ('+esc(o.coupon)+')':''} <b>-${shopMoney(discount,o.currency)}</b></p><p><strong>Discounted product total</strong> <b>${shopMoney(discountedProduct,o.currency)}</b></p><p>${netLabel} <b>${shopMoney(taxable,o.currency)}</b></p><p>${taxLabel} <b>${shopMoney(tax,o.currency)}</b></p><p>Shipping <b>${shopMoney(shipping,o.currency)}</b></p><p class="grand">Grand total <b>${shopMoney(Number(o.amount||0),o.currency)}</b></p>`;
}
function render(message=''){syncOrderControls();if(!a[i])return;const o=a[i];if(o.giftCardPurchase||o.deliveryMode==='digital'){void openGiftOrder(o.order_id,o);return;}const map=o.deliveryMode==='pickup'?{'Order Placed':25,'Order Confirmed':50,'Ready for Pickup':75,'Handover to Customer':100,'Cancelled/Rejected':100,Returned:100}:{'Order Placed':20,'Order Confirmed':35,Packed:50,Shipped:70,'Out for Delivery':88,Delivered:100,'Cancelled/Rejected':100,Returned:100},qty=(o.items||[]).reduce((n,x)=>n+(+x.quantity||0),0),items=(o.items||[]).map(x=>`<button class="ordered-product" data-product="${esc(x.product_id)}" data-variant="${esc(x.variantId||'__base__')}"><span><b>${esc(x.name)}</b>${orderVariantDetail(x)}<small>Qty ${x.quantity} × ${shopMoney(Number((x.taxableValue||0)/Math.max(1,Number(x.quantity)||1)),o.currency)}  excl. GST · GST ${Number(x.taxRate||0).toFixed(2)}%</small></span><strong>${shopMoney(Number(x.taxableValue||0),o.currency)} </strong></button>`).join('');rating=o.feedback!=='NA'?{shipping:+o.feedback[0],packaging:+o.feedback[1],product:+o.feedback[2]}:{shipping:0,packaging:0,product:0};$('#view').innerHTML=`<section class="buyer-welcome"><small>WELCOME BACK</small><h1>Welcome, <span>${esc(o.name)}</span></h1><p>Review purchases, tracking, current reorder eligibility and invoice availability.</p></section><section class="order order-detail"><div class="order-heading"><div><small>ORDER ${i+1} OF ${a.length}</small><h2>${esc(o.order_id)}</h2></div><span class="status-chip">${esc(o.current_status)}</span></div><div class="ordered-products">${items}</div><div class="progress"><div style="width:${map[o.current_status]||25}%"></div></div><div class="info-grid">${info('PURCHASED ON',`${o.date} · ${o.time}`)}${info('PAYMENT METHOD',o.paymentMethod)}${info('PAYMENT STATUS',o.paymentStatus)}${info('DELIVERY METHOD',o.deliveryMode==='pickup'?'Self Pickup':'Home Delivery')}${info('LATEST UPDATE',o.latest_update?.at?StoreTime.format(o.latest_update.at,'timestamp'):'Not available')}${o.deliveryMode==='pickup'?'':info('PINCODE',o.pincode)}</div><div class="order-totals">${billingBreakdown(o)}</div>

${o.deliveryMode==='pickup'&&(o.readyForPickupAt||o.handoverAt||o.current_status==='Handover to Customer')?`<div class="address-card pickup-fulfillment-details"><small>PICKUP FULFILMENT DETAILS</small>${o.readyForPickupAt?`<p><b>Ready Date:</b> ${esc(StoreTime.format(o.readyForPickupAt,'timestamp'))}</p>`:''}${o.handoverAt?`<p><b>Handover Date/Time:</b> ${esc(StoreTime.format(o.handoverAt,'timestamp'))}</p>`:''}<p><b>Order Total:</b> ${shopMoney(Number(o.amount||0),o.displayCurrency||o.currency||orderSettings.defaultCurrency)} </p>${o.paymentMethod==='cod'?`<p><b>Amount Collected:</b> ${shopMoney(Number(o.handoverAmountCollected||0),o.displayCurrency||o.currency||orderSettings.defaultCurrency)} </p>${pickupAdjustmentRow(o)}${o.handoverAdjustmentReason?`<p><b>Adjustment Reason:</b> ${esc(o.handoverAdjustmentReason)}</p>`:''}`:('<p><b>Amount to collect:</b> '+esc(o.displayCurrency||o.currency||orderSettings.defaultCurrency)+' 0.00</p>')}${o.handoverAdminNote?`<p><b>Handover Note:</b> ${esc(o.handoverAdminNote)}</p>`:''}</div>`:''}
<div class="address-card">
  <small>${o.deliveryMode==='pickup'?'PICKUP':'DELIVERY ADDRESS'}</small>
  ${
    o.deliveryMode==='pickup'
      ? `
        <strong class="pickup-address-title">PICKUP ADDRESS</strong>

        <p class="address-card-value">${
          esc(
            [
              o.pickupSnapshot?.name,
              o.pickupSnapshot?.address,
              o.pickupSnapshot?.landmark,
              o.pickupSnapshot?.city,
              o.pickupSnapshot?.district,
              o.pickupSnapshot?.state,
              o.pickupSnapshot?.pincode,
              o.pickupSnapshot?.country
            ]
            .map(x => String(x || '').trim())
            .filter(Boolean)
            .join(', ') || 'Pickup address unavailable'
          )
        }</p>

        ${
          o.pickupSnapshot?.contactNumber
            ? `<p class="pickup-contact"><b>Mobile:</b> ${esc(o.pickupSnapshot.contactNumber)}</p>`
            : ''
        }
      `
      : `
        <p class="address-card-value">${esc(o.address || 'Address unavailable')}</p>${[o.city,o.state].filter(Boolean).length?`<p>${esc([o.city,o.state].filter(Boolean).join(', '))}</p>`:''}
      `
  }
</div>

<section class="tracking-card"><h3>Tracking</h3>${trackingView(o)}<p><b>Current status:</b> ${esc(o.current_status)}</p></section><div class="actions"><button class="pill primary" id="reorder">Reorder</button>${orderSettings.invoiceEnabled!==false?'<button class="pill" id="invoiceBtn">Invoice</button>':''}</div></section><section class="order feedback-card"><h2>Feedback & Review</h2><div class="ratingline"><b>Shipping</b>${star('shipping')}</div><div class="ratingline"><b>Packaging</b>${star('packaging')}</div><div class="ratingline"><b>Quality</b>${star('product')}</div><div class="field"><label>Review product<select id="feedbackItem">${(o.items||[]).map(x=>`<option value="${esc(x.orderItemId)}">${esc(x.name)}${x.variantSize?' - '+esc(x.variantSize):''}</option>`).join('')}</select></label><textarea id="text">${esc(o.review_text==='NA'?'':o.review_text||'')}</textarea></div><div id="feedbackMsg" class="feedback-message ${message?'show':''}">${esc(message)}</div><button class="pill primary" id="submit">Submit Feedback</button></section>`;const select=$('#feedbackItem');if(select){select.onchange=()=>{const r=o.itemFeedback?.[select.value];rating=r?{shipping:r.shipping||0,packaging:r.packaging||0,product:r.product||0}:{shipping:0,packaging:0,product:0};$('#text').value=r?.text||'';paint()};select.onchange()}paint();document.querySelectorAll('.ordered-product').forEach(b=>b.onclick=()=>openProduct(o,b.dataset.product,b.dataset.variant||'__base__'));document.querySelectorAll('.feedback-stars button').forEach(b=>b.onclick=()=>{rating[b.parentElement.dataset.k]=+b.dataset.n;paint()});$('#submit').onclick=submit;$('#reorder').onclick=()=>doReorder(o);if($('#invoiceBtn'))$('#invoiceBtn').onclick=e=>downloadCustomerInvoice(o.order_id,e.currentTarget);syncOrderControls()}
function trackingView(o){if(o&&o.deliveryMode==='pickup')return '';const v=String(o.tracking_details||'').trim();if(!v||v.toUpperCase()==='NA')return '<p>Tracking details not available</p>';try{const u=new URL(v);if(['http:','https:'].includes(u.protocol))return `<p><a class="pill" href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">Track shipment</a></p>`}catch(e){}return `<p>${esc(v)}</p>`}
async function openProduct(o,id,variantId='__base__'){const r=await fetch(`/my-orders/${encodeURIComponent(o.order_id)}/product/${encodeURIComponent(id)}?mobileNumber=${encodeURIComponent(m)}`),d=await r.json();if(r.ok&&d.available)location.href='/product/'+encodeURIComponent(d.slug)+(variantId&&variantId!=='__base__'?`?variant=${encodeURIComponent(variantId)}`:'');else modal('Product no longer available',`<p>This product is part of your previous order, but it is not currently available in the store.</p><p><b>${esc((o.items||[]).find(x=>x.product_id===id)?.name)}</b></p>`)}
async function doReorder(o){const r=await fetch(`/my-orders/${encodeURIComponent(o.order_id)}/reorder-eligibility`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mobileNumber:m,deliveryMode:o.deliveryMode,paymentMethod:o.paymentMethod})});const d=await r.json(),unavailable=(d.items||[]).filter(x=>x.reasons?.length);if(!r.ok||unavailable.length){const rows=unavailable.map(x=>`<li><b>${esc(x.historicalName)}</b><ul>${x.reasons.map(y=>`<li>${esc(y.message)}</li>`).join('')}</ul></li>`).join('');return modal('Reorder is not available',`<p>One or more items cannot be reordered:</p><ul>${rows||'<li>Eligibility could not be verified.</li>'}</ul>`)}const changed=(d.items||[]).filter(x=>x.changed);if(changed.length){if(changed.length===1&&changed[0].currentProduct?.slug){location.href='/product/'+encodeURIComponent(changed[0].currentProduct.slug)+(changed[0].variantId&&changed[0].variantId!=='__base__'?`?variant=${encodeURIComponent(changed[0].variantId)}`:'');return}const links=changed.map(x=>`<li><a class="pill" href="/product/${encodeURIComponent(x.currentProduct.slug)}${x.variantId&&x.variantId!=='__base__'?`?variant=${encodeURIComponent(x.variantId)}`:''}">View ${esc(x.currentProduct.name)}</a></li>`).join('');return modal('Product details have changed',`<p>Please review the current product details before checkout.</p><ul>${links}</ul>`)}if(!d.eligible)return modal('Reorder is not available','<p>Eligibility could not be verified.</p>');openDirectCheckout(d.items.map(x=>({productId:x.currentProduct.id,variantId:x.variantId||'__base__',quantity:x.quantity})),{name:o.name,mobile:o.mobile,address:o.address,pincode:o.pincode})}
function paint(){document.querySelectorAll('.feedback-stars').forEach(s=>s.querySelectorAll('button').forEach(b=>b.classList.toggle('on',+b.dataset.n<=rating[s.dataset.k])))}async function submit(){const o=a[i],r=await fetch('/my-orders/submit-feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderId:o.order_id,orderItemId:document.querySelector('#feedbackItem')?.value,feedbackToken:o.feedbackToken,mobileNumber:m,...rating,feedback:$('#text').value})}),d=await r.json();r.ok?load(d.message):modal('Feedback unavailable',`<p>${esc(d.message)}</p>`)}const logoutKey=acmKey('ordersLogoutRevision');
const revision=()=>{try{return localStorage.getItem(logoutKey)||'';}catch{return '';}};
let seenRevision=revision(),loadGeneration=0;
function resetOrders(){
 loadGeneration++;m='';a=[];i=0;orderSettings={};ordersLoadState='idle';giftSessionVisible=false;profilePreview=null;listMemory=emptyOrderList();orderRoute={kind:'list'};history.replaceState(null,'','/my-orders');closeAccountDialogs();dismissOrderPopup();$('#co-subnav').hidden=true;setOrderNav();$('#view').replaceChildren();lookupForm.querySelector('[type=submit]').disabled=false;findOrders();
}
function purgeOrdersStorage(){
 const prefix=`acm:swr:v2:${window.__SITE_ID__}:my-orders:`;
 for(const get of [()=>localStorage,()=>sessionStorage]){try{const store=get();store.removeItem(numberKey);store.removeItem(numberKey+':handoff');store.removeItem('mobileNumber');for(let k=store.length-1;k>=0;k--){const key=store.key(k);if(key?.startsWith(prefix))store.removeItem(key);}}catch{}}
}
async function logoutOrders(){if(orderLogoutBusy)return;orderLogoutBusy=true;const buttons=[$('#logout'),$('[data-co-logout]')];buttons.forEach(b=>b.disabled=true);try{await window.GiftPinUI?.post('/api/gift-cards/pin/logout',{});}catch(e){alert('Secure logout failed. Please retry.');return;}finally{orderLogoutBusy=false;buttons.forEach(b=>b.disabled=false);}resetOrders();purgeOrdersStorage();try{localStorage.setItem(logoutKey,String(Date.now())+':'+Math.random());}catch{}seenRevision=revision();}
function checkLogout(){const latest=revision();if(latest===seenRevision)return;seenRevision=latest;resetOrders();try{const prefix=`acm:swr:v2:${window.__SITE_ID__}:my-orders:`;sessionStorage.removeItem(numberKey);sessionStorage.removeItem(numberKey+':handoff');for(let k=sessionStorage.length-1;k>=0;k--){const key=sessionStorage.key(k);if(key?.startsWith(prefix))sessionStorage.removeItem(key);}}catch{}}
window.addEventListener('storage',e=>{if(e.key===logoutKey)checkLogout();});window.addEventListener('pageshow',checkLogout);
function giftMoney(minor,code){const f=new Intl.NumberFormat(undefined,{style:'currency',currency:code||'INR'});return f.format(minor/10**f.resolvedOptions().maximumFractionDigits);}
function giftDate(value){return value?new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'';}
function paintGiftOrder(host,number,d,o){
 const value=d?giftMoney(d.faceMinor,d.currency):shopMoney(Number(o?.items?.[0]?.price??o?.amount??0),o?.currency),balance=d?giftMoney(d.balanceMinor,d.currency):null;
 const paid=d?giftMoney(d.chargedMinor,d.chargedCurrency):shopMoney(Number(o?.amount||0),o?.currency),state=d?.state||o?.giftCardStatus||'Status unavailable',name=d?.customerName||o?.name||'',note=d?.note||o?.customerVisibleNote||'';
 const major=d?d.faceMinor/10**new Intl.NumberFormat(undefined,{style:'currency',currency:d.currency}).resolvedOptions().maximumFractionDigits:Number(o?.items?.[0]?.price??0);
 const currency=d?.currency||o?.currency||'',buy=major>0?'/giftcard?amount='+encodeURIComponent(major)+'&currency='+encodeURIComponent(currency):'/giftcard';
 host.innerHTML=`<section class="buyer-welcome"><small>WELCOME BACK</small><h1>${name?`Welcome, <span>${esc(name)}</span>`:'Your Gift Card'}</h1><p>Review your Gift Card status, balance and expiry.</p></section><article class="order order-detail gc-order"><header class="gc-order-head"><div><p class="gc-order-eyebrow">GIFT CARD ORDER</p><h2>Digital Gift Card</h2><p>Order ${esc(number)}${d?.createdAt?' &middot; '+esc(giftDate(d.createdAt)):''}</p></div><span class="gc-order-badge">${esc(state+(d?.mode==='sandbox'?' (test)':''))}</span></header>${note?`<p class="gc-order-note"><b>Note:</b> ${esc(note)}</p>`:''}<div class="gc-order-grid"><section class="gc-order-card"><p class="gc-order-eyebrow">DIGITAL GIFT CARD</p><strong>${esc(value)}</strong><p>Use the same code again while a balance remains.</p>${balance!==null?`<div class="gc-order-balance"><span>Remaining balance</span><b>${esc(balance)}</b></div>${d.availableMinor<d.balanceMinor&&['Active','Partially used'].includes(d.state)?`<p>Available now: ${esc(giftMoney(d.availableMinor,d.currency))}. A pending checkout is holding the difference.</p>`:''}`:''}</section><section class="gc-order-info"><h3>Order summary</h3><dl><div><dt>Payment status</dt><dd>${esc(d?(d.paymentStatus==='paid'?'Paid':'Refunded'):(o?.payment_status||'See order details'))}</dd></div><div><dt>Total paid</dt><dd>${esc(paid)}</dd></div>${d?`${d.discountMinor?`<div><dt>Coupon discount</dt><dd>${esc(giftMoney(d.discountMinor,d.currency))}</dd></div>`:''}<div><dt>Tax</dt><dd>${esc(giftMoney(d.taxMinor||0,d.currency))}</dd></div><div><dt>Valid until</dt><dd>${esc(giftDate(d.expiresAt))}</dd></div>`:''}<div><dt>Delivery</dt><dd>Digital &middot; no shipping</dd></div></dl></section></div><section class="gc-order-code"><h3>Gift Card code</h3>${d?.code?'<div class="gc-order-copy"><code></code><button class="pill" type="button" data-gc-copy>Copy code</button></div><p role="status" data-gc-copy-status></p>':`<p>${d?'The code is not available for this card.':'For security, open this order in the browser session used to pay to see the code and live balance.'}</p>`}</section><div class="actions gc-order-actions"><a class="pill primary" href="${esc(buy)}">Reorder Gift Card</a>${d?.code&&d.mode==='production'?'<button type="button" class="pill" data-gc-share>Share Gift Voucher</button>':''}${!d?'<button type="button" class="pill" data-gc-unlock>Unlock Gift Cards</button>':''}<a class="pill" href="/">Continue shopping</a></div></article>`;
 if(d?.pinGroupId)void window.GiftPinUI?.pinPanel(host,d.pinGroupId);host.querySelector('[data-gc-share]')?.addEventListener('click',()=>shareGiftOrder(number));host.querySelector('[data-gc-unlock]')?.addEventListener('click',()=>window.GiftPinUI?.unlock(number));
 if(d?.code){host.querySelector('code').textContent=d.code;host.querySelector('[data-gc-copy]').onclick=async()=>{const status=host.querySelector('[data-gc-copy-status]');try{await navigator.clipboard.writeText(d.code);status.textContent='Gift Card code copied.';}catch{status.textContent='Select the code above to copy it.';}};}
}
function shareGiftOrder(number){
 const opener=document.activeElement,dialog=document.createElement('dialog');
 dialog.className='gc-share-dialog';dialog.setAttribute('aria-labelledby','gc-share-title');
 dialog.innerHTML=`<div class="gc-share-head"><h2 id="gc-share-title">Share Gift Card</h2><button type="button" class="gc-share-close" aria-label="Close share dialog" autofocus>&times;</button></div><p>Anyone with this link can see and use the Gift Card code. Share it only with your intended recipient.</p><div data-ready hidden><label>Recipient link <input data-url type="text" readonly autocomplete="off"></label></div><div data-legacy hidden><p>Your existing link still works. Paste it below to reuse it without changing the link.</p><label>Existing recipient link <input data-old type="text" autocomplete="off" spellcheck="false"></label></div><div class="gc-share-controls gc-share-equal"><button type="button" data-create hidden class="gc-share-button">Create share link</button><button type="button" data-restore hidden class="gc-share-button">Use existing link</button><button type="button" data-send hidden class="gc-share-button">Share link</button><button type="button" data-copy hidden class="gc-share-button secondary">Copy link</button><button type="button" data-revoke hidden class="gc-share-button secondary">Revoke link</button></div><p role="status" data-status></p>`;
 document.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();opener?.focus();},{once:true});dialog.showModal();
 const q=s=>dialog.querySelector(s),status=q('[data-status]'),input=q('[data-url]'),buttons=[...dialog.querySelectorAll('.gc-share-controls button')];
 q('.gc-share-close').onclick=()=>dialog.close();
 function render(d){
  const active=d.state==='active'&&/^\/giftcard\/receive#[A-Za-z0-9_-]{43}$/.test(d.path),legacy=d.state==='legacy';
  input.value=active?new URL(d.path,location.origin).href:'';
  q('[data-ready]').hidden=!active;q('[data-legacy]').hidden=!legacy;
  q('[data-create]').hidden=active||legacy;q('[data-restore]').hidden=!legacy;
  q('[data-send]').hidden=!active||typeof navigator.share!=='function';q('[data-copy]').hidden=!active;q('[data-revoke]').hidden=!active&&!legacy;
 }
 async function change(action,oldToken){
  buttons.forEach(b=>b.disabled=true);status.textContent=action==='status'?'Checking link...':'Updating link...';
  try{
   const csrf=await fetch('/api/security/csrf',{cache:'no-store'});if(!csrf.ok)throw Error('Could not open a secure session.');
   const {token}=await csrf.json(),r=await fetch('/api/gift-cards/order/'+encodeURIComponent(number)+'/share',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':token},body:JSON.stringify({action,token:oldToken})});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.message||'This Gift Card is not available to share in this session.');
   render(d);if(d.revoked)q('[data-old]').value='';
   status.textContent=d.revoked?'Link revoked. A code already copied can still be used.':d.state==='active'?'This link stays the same until you revoke it.':'';
  }catch(e){status.textContent=e.message;}finally{buttons.forEach(b=>b.disabled=false);}
 }
 q('[data-create]').onclick=()=>void change('create');
 q('[data-restore]').onclick=()=>{try{const u=new URL(q('[data-old]').value.trim(),location.origin);if(u.origin!==location.origin||u.pathname!=='/giftcard/receive'||!/^#[A-Za-z0-9_-]{43}$/.test(u.hash))throw Error();void change('restore',u.hash.slice(1));}catch{status.textContent='Paste the full recipient link from this store.';}};
 q('[data-revoke]').onclick=()=>{if(window.confirm('Revoke this share link? A Gift Card code already copied will still work.'))void change('revoke');};
 q('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(input.value);status.textContent='Link copied.';}catch{input.focus();input.select();status.textContent='Copy the selected link.';}};
 q('[data-send]').onclick=async()=>{try{await navigator.share({title:'A Gift Card for you',text:'Open this link to see your Gift Card and copy the code.',url:input.value});}catch(e){if(e.name!=='AbortError')status.textContent='Sharing is unavailable. Use Copy link instead.';}};
 void change('status');
}
async function openGiftOrder(number,o){
 const view=$('#view'),host=document.createElement('div');view.replaceChildren(host);
 if(o)paintGiftOrder(host,number,null,o);else{closeLookup();syncOrderControls();host.textContent='Opening your Gift Card order...';}
 try{
  const access=await fetch('/api/gift-cards/order/'+encodeURIComponent(number)+'/access',{cache:'no-store',credentials:'same-origin'});
  if(!access.ok)throw Error('Unable to check Gift Card access.');
  const state=await access.json();
  if(state.authorized&&host.isConnected){giftSessionVisible=true;syncOrderControls();}
  if(!state.authorized){if(host.isConnected){if(!o){host.textContent='This Gift Card is locked. Enter its 6-digit PIN to continue.';const button=document.createElement('button');button.type='button';button.className='pill primary';button.textContent='Unlock Gift Cards';button.onclick=()=>window.GiftPinUI?.unlock(number);host.append(button);}window.GiftPinUI?.unlock(number);}return;}
  const r=await fetch('/api/gift-cards/order/'+encodeURIComponent(number),{cache:'no-store',credentials:'same-origin'});
  if(!r.ok)throw Error('Gift Card details unavailable.');const d=await r.json();if(host.isConnected&&d.orderNumber===number)paintGiftOrder(host,number,d,o);
 }
 catch{if(host.isConnected&&!o){host.textContent='This Gift Card order is locked in this session. ';const unlock=document.createElement('button');unlock.type='button';unlock.className='pill primary';unlock.textContent='Unlock Gift Cards';unlock.onclick=()=>window.GiftPinUI?.unlock(number);host.append(unlock);const link=document.createElement('a');link.href='/my-orders';link.textContent='Open My Orders';host.append(link);}}
}
// View state is kept in memory, never in the order cache or URL search terms.
const emptyOrderList=()=>({query:'',filter:'all',gifts:false,scroll:0,focusId:''});
let listMemory=emptyOrderList(),orderRoute={kind:'list'},ordersLoadState='idle',giftSessionVisible=false,orderLogoutBusy=false;
let profilePreview=null;
const drawer=$('#co-drawer'),menu=$('#co-menu');
const orderFilters=[['all','All orders'],['active','Active'],['completed','Completed'],['cancelled','Cancelled']];
const giftPurchase=o=>o.giftCardPurchase===true||o.deliveryMode==='digital';
function orderCategory(o){
 const status=String(o.current_status||'').trim().toLowerCase();
 if(['cancelled/rejected','cancelled','rejected'].includes(status))return 'cancelled';
 if(['returned','refunded'].includes(status)||String(o.paymentStatus).toLowerCase()==='refunded')return 'other';
 if(giftPurchase(o)&&String(o.paymentStatus).toLowerCase()==='paid')return 'completed';
 if(['delivered','handover to customer','completed'].includes(status))return 'completed';
 if(['order placed','order confirmed','packed','shipped','out for delivery','ready for pickup','processing','payment pending'].includes(status))return 'active';
 return 'other';
}
function readOrderRoute(){
 const p=new URLSearchParams(location.search),gift=p.get('giftOrder'),id=p.get('orderId');
 if(gift&&/^[A-Za-z0-9_-]{1,48}$/.test(gift))return {kind:'gift',id:gift};
 if(p.has('orderId'))return {kind:'detail',id:id||''};
 if(p.get('view')==='gift-cards')return {kind:'gifts'};
 if(p.get('view')==='profile')return {kind:'profile'};
 return {kind:'list'};
}
function setOrderNav(){
 const gifts=['gifts','gift'].includes(orderRoute.kind);
 const active=orderRoute.kind==='profile'?'data-co-profile':gifts?'data-co-gifts':'data-co-list';
 document.querySelectorAll('[data-co-list],[data-co-gifts],[data-co-profile]').forEach(link=>{
  if(link.hasAttribute(active))link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 });
 $('#co-subnav').hidden=orderRoute.kind==='list';syncOrderControls();
}
function orderImage(x){
 for(const source of [x?.variantImageUrl,x?.image]){if(!source)continue;try{const url=new URL(source,location.origin);if(['http:','https:'].includes(url.protocol))return url.href;}catch{}}
 return '/images/product.svg';
}
function orderSummary(o){
 const items=Array.isArray(o.items)?o.items:[],x=items[0],gift=giftPurchase(o),id=String(o.order_id||''),category=orderCategory(o);
 const attrs=[x?.variantColor,x?.variantSize,x?.variantMaterial].filter(Boolean).join(' / ');
 const date=o.created_at?StoreTime.format(o.created_at,'timestamp'):[o.date,o.time].filter(Boolean).join(' ');
 const amount=shopMoney(o.amount,o.currency||orderSettings.defaultCurrency)||'Not available';
 const status=o.current_status||(gift&&o.paymentStatus==='paid'?'Paid':'Status unavailable');
 const url='/my-orders?'+new URLSearchParams({[gift?'giftOrder':'orderId']:id});
 return `<tr class="co-open-row"><td class="co-id"><a class="co-order-link" href="${esc(url)}" data-co-detail="${esc(id)}" aria-label="View details for order ${esc(id)}">#${esc(id)}</a></td><td class="co-product"><div class="co-item">${gift?'<span class="co-thumb co-gift-thumb" aria-hidden="true">&#127873;</span>':`<img class="co-thumb" src="${esc(orderImage(x))}" alt="" width="64" height="64" loading="lazy" decoding="async">`}<div><strong>${esc(gift?'Digital Gift Card':x?.name||'Order items')}</strong>${attrs&&!gift?`<small>${esc(attrs)}</small>`:''}${items.length>1?`<small>+${items.length-1} more</small>`:''}</div></div></td><td class="co-status"><span class="co-badge co-${category}">${esc(status)}</span></td><td class="co-date">${esc(date||'Not available')}</td><td class="co-total">${esc(amount)}</td></tr>`;
}
function updateOrderRows(){
 const q=listMemory.query.trim().toLowerCase();
 const rows=a.filter(o=>(!listMemory.gifts||giftPurchase(o))&&(listMemory.filter==='all'||orderCategory(o)===listMemory.filter)&&(!q||String(o.order_id||'').toLowerCase().includes(q)||(o.items||[]).some(x=>String(x.name||'').toLowerCase().includes(q))||(giftPurchase(o)&&'digital gift card'.includes(q))));
 $('#co-rows').innerHTML=rows.map(orderSummary).join('');
 $('#co-order-table').hidden=!rows.length;$('#co-no-results').hidden=Boolean(rows.length);
 $('#co-count').textContent=`Showing ${rows.length} of ${a.length} ${a.length===1?'order':'orders'}`;
 document.querySelectorAll('[data-co-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.coFilter===listMemory.filter)));
 $('[data-co-gift-clear]').hidden=!listMemory.gifts;
}
function paintOrderList(msg){
 if(!$('#co-order-table')){
  $('#view').innerHTML=`<section class="co-list"><h1 id="co-list-title" tabindex="-1">My Orders</h1><p class="co-subtitle">Track and manage your purchases.</p><div class="co-tools"><label class="co-search"><span aria-hidden="true">&#9906;</span><input id="co-search" type="search" maxlength="120" autocomplete="off" aria-label="Search by order ID or product name" placeholder="Search by order ID or product name"></label><div class="co-filters" role="group" aria-label="Order status">${orderFilters.map(([id,label])=>`<button type="button" data-co-filter="${id}">${label}</button>`).join('')}</div></div><button type="button" class="co-chip" data-co-gift-clear hidden>Gift Card orders &times;</button><p class="co-note" id="co-list-note" role="status" hidden></p><table class="co-table" id="co-order-table" aria-label="Orders"><thead><tr>${['Order','Product','Status','Date & Time','Total'].map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody id="co-rows"></tbody></table><div class="co-message" id="co-no-results" hidden><p>No orders match your search or filters.</p><button class="co-primary" type="button" data-co-clear>Clear search and filters</button></div><p class="co-count" id="co-count" role="status"></p></section>`;
  $('#co-search').value=listMemory.query;
 }
 if(msg){$('#co-list-note').textContent=msg;$('#co-list-note').hidden=false;}
 updateOrderRows();
}
function orderMessage(text,retry=false){$('#view').innerHTML=`<section class="co-message"><h1>My Orders</h1><p role="status">${esc(text)}</p>${retry?'<button type="button" class="co-primary" data-co-retry>Try again</button>':''}</section>`;}
function paintOrdersRoute(msg=''){
 if(orderRoute.kind==='list'){
  if(a.length){closeLookup();paintOrderList(msg);}else if(!m){findOrders();}else{orderMessage('Finding your orders...');}
  return;
 }
 if(orderRoute.kind!=='detail')return;
 const index=orderRoute.id?a.findIndex(o=>String(o.order_id)===orderRoute.id):-1;
 if(index>=0){closeLookup();i=index;render(msg);return;}
 if(ordersLoadState==='fresh'){orderMessage('This order is not available in this lookup.');return;}
 if(ordersLoadState==='error'){orderMessage('Unable to load this order. Check your connection and try again.',true);return;}
 if(!m){findOrders();return;}
 orderMessage('Opening your order...');
}
function restoreOrderList(){
 requestAnimationFrame(()=>{if(orderRoute.kind!=='list')return;const button=[...document.querySelectorAll('[data-co-detail]')].find(el=>el.dataset.coDetail===listMemory.focusId);(button||$('#co-list-title'))?.focus({preventScroll:true});window.scrollTo(0,listMemory.scroll);});
}
function paintProfilePage(){
 const fields=[['Customer name','name'],['Mobile number','mobile'],['Email address','email'],['Delivery address','deliveryAddress']];
 let content;
 if(!m){content='<p>Find your orders to see a preview of your customer details.</p><a class="co-primary" href="/my-orders" data-co-list>Find My Orders</a>';}
 else if(ordersLoadState==='loading'||ordersLoadState==='idle'){content='<p role="status">Loading profile preview...</p>';}
 else if(ordersLoadState==='error'){content='<p role="status">Unable to load your profile preview. Check your connection and try again.</p><button class="co-primary" type="button" data-co-retry>Try again</button>';}
 else if(!profilePreview){content='<p>No profile preview is available for this order lookup.</p>';}
 else{content=`<dl class="co-profile-fields">${fields.map(([label,key])=>`<div><dt>${label}</dt><dd>${esc(profilePreview[key]||'Not available')}</dd></div>`).join('')}</dl><p class="co-profile-notice">Details are based on your two most recent orders, or one if that is all you have. Personal information is masked until mobile verification is available.</p>`;}
 $('#view').innerHTML=`<section class="co-profile-page" aria-labelledby="co-profile-title"><h1 id="co-profile-title">My Profile</h1><p class="co-subtitle">Read-only customer details from your recent orders.</p><div class="co-profile-panel"><h2>Customer details</h2>${content}</div></section>`;
}
function showOrderRoute(restore=false){
 setOrderNav();
 if(orderRoute.kind==='profile'){
  closeLookup();paintProfilePage();
  if(m&&ordersLoadState==='idle')void load();
  return;
 }
 if(orderRoute.kind==='gift'){const order=a.find(o=>String(o.order_id)===orderRoute.id&&giftPurchase(o));void openGiftOrder(orderRoute.id,order);return;}
 if(orderRoute.kind==='gifts'){
  closeLookup();const host=document.createElement('div');$('#view').replaceChildren(host);
  void window.GiftPinUI.showCards(host).then(authorized=>{if(authorized&&host.isConnected){giftSessionVisible=true;syncOrderControls();}});return;
 }
 paintOrdersRoute();
 if(orderRoute.kind==='list'&&restore)restoreOrderList();
 if(!a.length&&m&&ordersLoadState!=='loading'&&!(orderRoute.kind==='detail'&&ordersLoadState==='fresh'))void load();
}
function navigateOrders(url,{restore=false,reset=false,gifts=false}={}){
 if(reset)listMemory=emptyOrderList();if(gifts)listMemory.gifts=true;
 if(location.pathname+location.search!==url)history.pushState(null,'',url);
 orderRoute=readOrderRoute();$('#view').replaceChildren();dismissOrderPopup();showOrderRoute(restore);
 if(!restore){window.scrollTo(0,0);$('#co-subnav:not([hidden]) a')?.focus({preventScroll:true});}
}
function closeAccountDialogs(){if(drawer.open)drawer.close();}
function startOrdersUI(){
 orderRoute=readOrderRoute();showOrderRoute();
 menu.addEventListener('click',()=>{drawer.showModal();menu.setAttribute('aria-expanded','true');});
 drawer.addEventListener('close',()=>{menu.setAttribute('aria-expanded','false');if(document.activeElement===document.body)menu.focus();});
 drawer.addEventListener('click',e=>{if(e.target!==drawer)return;const r=drawer.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)drawer.close();});
 $('#logout').addEventListener('click',logoutOrders);$('[data-co-logout]').addEventListener('click',logoutOrders);
 document.addEventListener('error',e=>{const img=e.target;if(img.matches?.('.co-thumb[src]')&&!img.src.endsWith('/images/product.svg'))img.src='/images/product.svg';},true);
 document.addEventListener('input',e=>{if(e.target.id==='co-search'){listMemory.query=e.target.value;updateOrderRows();}});
 document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  let t=e.target.closest('a,button');
  if(!t&&!e.target.closest('input,select,textarea,label,summary,[role=button],[role=link],[contenteditable]')&&!window.getSelection()?.toString()){
   t=e.target.closest('#co-rows .co-open-row')?.querySelector('[data-co-detail]');
  }
  if(!t)return;
  if(t.hasAttribute('data-co-close')){t.closest('dialog').close();return;}
  if(t.matches('[data-co-list],[data-co-back],[data-co-gifts],[data-co-gift-orders],[data-co-detail],[data-co-profile]')){
   e.preventDefault();if(drawer.open)drawer.close();
   if(t.hasAttribute('data-co-detail')){listMemory.scroll=window.scrollY;listMemory.focusId=t.dataset.coDetail;}
   navigateOrders(t.getAttribute('href'),{restore:t.hasAttribute('data-co-back'),reset:t.matches('[data-co-list],[data-co-gift-orders]'),gifts:t.hasAttribute('data-co-gift-orders')});return;
  }
  if(t.hasAttribute('data-co-filter')){listMemory.filter=t.dataset.coFilter;updateOrderRows();}
  if(t.hasAttribute('data-co-gift-clear')){listMemory.gifts=false;updateOrderRows();}
  if(t.hasAttribute('data-co-clear')){listMemory=emptyOrderList();$('#co-search').value='';updateOrderRows();$('#co-search').focus();}
  if(t.hasAttribute('data-co-retry')){if(m){if(orderRoute.kind!=='profile')orderMessage('Opening your order...');void load();}else findOrders();}
 });
 window.addEventListener('popstate',()=>{closeAccountDialogs();dismissOrderPopup();orderRoute=readOrderRoute();$('#view').replaceChildren();showOrderRoute(orderRoute.kind==='list');});
}

const u=new URL(location.href),legacy=normalizeMobile(u.searchParams.get('mobileNumber'));if(u.searchParams.has('mobileNumber')){u.searchParams.delete('mobileNumber');history.replaceState(history.state,'',u.pathname+u.search+u.hash);}m=legacy;try{m=m||normalizeMobile(localStorage.getItem(numberKey));}catch{}try{const raw=sessionStorage.getItem(numberKey+':handoff');sessionStorage.removeItem(numberKey+':handoff');sessionStorage.removeItem(numberKey);const handoff=raw?JSON.parse(raw):null;if(handoff?.revision===seenRevision)m=m||normalizeMobile(handoff.number);}catch{}startOrdersUI();
