const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));let orders=[],products=[],coupons=[],analytics={},settings={},pickups=[],logs=[];

/*
 * Global admin state
 * Important: These variables must be declared before load() is called.
 */
const ORDER_PAGE_SIZE_KEY = `acm:${window.__SITE_ID__}:admin:orderPageSize`; 

const savedOrderPageSize = Number(
  localStorage.getItem(ORDER_PAGE_SIZE_KEY)
);

let orderPager = {
  page: 1,
  limit: [5, 10, 20, 50, 100].includes(savedOrderPageSize)
    ? savedOrderPageSize
    : 5,
  totalRecords: 0,
  totalPages: 1,
  hasPrevious: false,
  hasNext: false
};

let productPager = {
  page: 1,
  limit:8,
  totalRecords: 0,
  totalPages: 1,
  hasPrevious: false,
  hasNext: false
};

let productView = [];
let adminProductQuery = '';

let productRequestSequence = 0;
let productRequestActive = false;


function show(h){const modal=$('#modal'),body=$('#modalBody');body.innerHTML=h;const heading=body.querySelector('h2,h3');$('#adminPopupTitle').textContent=heading?.textContent?.trim()||'Admin';if(heading)heading.classList.add('site-popup-source-title');body.scrollTop=0;modal.classList.add('open');SitePopup.open(modal,close)}function close(){if(window.CatalogMediaEditor&&!window.CatalogMediaEditor.canClose())return;const modal=$('#modal');if($('#modalBody').querySelector('.catalog-product-editor,.cm-manager'))$('#modalBody').replaceChildren();modal.classList.remove('open');SitePopup.release(modal)}$('#modal .close').onclick=close;async function api(url,opt={}){const r=await fetch(url,{cache:'no-store',...opt}),d=await r.json().catch(()=>({}));if(r.status===401){location.href='/';throw Error('Session expired')}if(!r.ok)throw Object.assign(Error(d.message||'Request failed'),d);return d}const json=(method,body)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
// Main admin tab activation is delegated to #adminTabs below.
function bindProductBulkActions(){const toggle=$('#bulkActionToggle'),panel=$('#productBulkTools'),backup=$('#productBackup'),upload=$('#productImport');if(!toggle||!panel||toggle.dataset.bound)return;toggle.dataset.bound='1';const setOpen=open=>{panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open))};toggle.onclick=()=>setOpen(panel.hidden);backup.onclick=()=>{$('#workingBackup')?.click()};upload.onclick=()=>{$('#workingImport')?.click()}}
load = async function(){

    const [o,a,p,c,s,pl,l] = await Promise.all([
        api('/admin/getOrders?page=1&limit=20'),
        api('/admin/analytics'),
        api('/admin/products-data'),
        api('/admin/coupons'),
        api('/admin/settings'),
        api('/admin/pickup-locations'),
        api('/admin/inventory-logs')
    ]);

orders = o.orders || [];

orderPager = {
  ...orderPager,
  ...(o.pagination || {})
};

    analytics = a;
	products = Array.isArray(p.products)?p.products:[];
	
	productPager = {
	...productPager,
	...(p.pagination || {})
	};
    coupons = c;
    settings = s;
    pickups = pl;
    logs = l;

    render();
};

function render(){renderDashboardStats();renderOrders();renderProducts();renderCoupons();renderPickups();renderSettings();renderLogs();renderEvents()}
function renderOrders(){const q=($('#search').value||'').toLowerCase(),sf=$('#statusFilter').value,a=orders.filter(o=>JSON.stringify(o).toLowerCase().includes(q)&&(!sf||o.current_status===sf));$('#ordersBody').innerHTML=a.map(o=>`<tr><td><button class="order-link" onclick="orderDetails('${esc(o.order_id)}')"><b>${esc(o.order_id)}</b><small>${esc(o.date)} · ${esc(o.time)}</small></button></td><td><button class="customer-link" onclick="customerHistory('${esc(o.mobile)}')">${esc(o.name)}<small>${esc(o.mobile)}</small></button></td><td>${shopMoney(Number(o.amount),o.currency||settings.defaultCurrency)} </td>

<td>
  <button
      class="status-badge"
      onclick="statusEdit('${esc(o.order_id)}')"
      type="button">
      ${esc(o.current_status)}
  </button>
</td>

<td>${esc(o.paymentMethod)} / ${esc(o.paymentStatus)}</td><td><button class="table-action" onclick="downloadInvoice('${esc(o.order_id)}')">Download Invoice</button></td><td><button class="table-action" onclick="editOrder('${esc(o.order_id)}')">Edit</button></td></tr>`).join('')||'<tr><td colspan="7" class="admin-empty">No orders.</td></tr>'}$('#search').oninput=$('#statusFilter').onchange=renderOrders;
const adminPickupAddress=p=>{if(!p)return 'Pickup address unavailable';if(typeof p==='string')return p;return [p.name,p.address,p.landmark,p.city,p.district,p.state,p.pincode].filter(Boolean).join(', ')||'Pickup address unavailable'};
const isDigitalGiftOrder=o=>o?.giftCardPurchase===true||o?.deliveryMode==='digital';
function showGiftAdminOrder(id,o,edit){
 const status=o.giftCardStatus||'Digital Gift Card',editable=['Active','Partially used','Inactive'].includes(status);
 const openEdit=()=>window.editIssuedGiftCard?.({orderNumber:id,status,suspended:status==='Inactive',editable},()=>loadOrders());
 if(edit&&editable)return openEdit();
 show(`<h2>Digital Gift Card</h2><p><b>${esc(id)}</b> &middot; ${esc(status)}</p><p>Payment: ${esc(o.paymentMethod||'')} / ${esc(o.paymentStatus||'')}</p><p>No courier, tracking or physical delivery applies.</p><p>Invoice is not available for Gift Card purchases.</p>${editable?'<button type="button" class="pill primary" id="manageDigitalCard">Edit Gift Card</button>':''}`);
 $('#manageDigitalCard')?.addEventListener('click',openEdit);
}
window.orderDetails=async(id,edit=false)=>{const o=await api('/admin/orders/'+encodeURIComponent(id));if(isDigitalGiftOrder(o)){const row=orders.find(x=>x.order_id===id)||o;return showGiftAdminOrder(id,row,edit);}const variation=x=>{const attrs=(x.variantAttributes||[]).map(a=>`${a.attributeName}: ${a.attributeValue}`),parts=[x.variantColor&&`Color: ${x.variantColor}`,x.variantSize&&`Size: ${x.variantSize}`,x.variantMaterial&&`Material: ${x.variantMaterial}`,x.variantStyle&&`Style: ${x.variantStyle}`,...attrs].filter(Boolean);return x.variantId?`<div class="admin-order-variation"><b>${esc(parts.join(' · ')||'Base product')}</b>${x.variantSku?`<br><small>SKU: ${esc(x.variantSku)}</small>`:''}</div>`:''};const itemRows=o.items.map((x,i)=>`<div class="order-item-row"><img src="${esc(x.image||'/images/product.svg')}" alt=""><div><b>${esc(x.name)}</b>${variation(x)}${o.itemFeedback?.[x.orderItemId]?`<p><b>Product feedback: ${esc(o.itemFeedback[x.orderItemId].overall)}/5</b><br>${esc(o.itemFeedback[x.orderItemId].text)}</p>`:''}<small>Qty ${x.quantity} · ${shopMoney(Number(x.price),o.currency)} </small></div><strong>${shopMoney(Number(x.lineTotal||x.price*x.quantity),o.currency)} </strong>${edit?`<input class="edit-qty" data-product="${esc(x.product_id)}" type="number" min="1" value="${x.quantity}">`:''}</div>`).join('');show(`<form id="unifiedOrderForm" data-order="${esc(id)}"><div class="modal-title-row"><div><small>ORDER DETAILS</small><h2>${esc(id)}</h2></div><span class="status-badge">${esc(o.current_status)}</span></div><div class="detail-grid"><section><h3>Order Information</h3>${kv('Order date',o.date+' '+o.time)}${edit?`<div class="field"><label>Payment Method</label><select id="e_paymentMethod">${['cod','razorpay','cashfree'].map(x=>`<option value="${x}" ${x===o.paymentMethod?'selected':''}>${x.toUpperCase()}</option>`).join('')}</select></div><div class="field"><label>Payment Status</label><select id="e_paymentStatus">${['created','pending','paid','failed','cancelled','refund_pending','refunded','partially_refunded'].map(x=>`<option value="${x}" ${x===o.paymentStatus?'selected':''}>${x.replaceAll('_',' ')}</option>`).join('')}</select></div>`:kv('Payment',o.paymentMethod+' / '+o.paymentStatus)}${kv('Coupon',o.coupon||'None')}${kv('Shipping',o.currency+' '+o.shippingCharge)}${kv('Tax',o.currency+' '+o.taxAmount)}${kv('Total',o.currency+' '+o.amount)}</section><section><h3>Customer Information</h3>${edit?field('e_name','Customer Name *',o.name)+field('e_mobile','Mobile *',o.mobile)+field('e_email','Email',o.email||'')+field('e_address','Address *',o.address,true)+field('e_pincode','Pincode *',o.pincode):kv('Name',o.name)+kv('Mobile',o.mobile)+kv('Email',o.email||'Not available')+kv('Address',o.address)+kv('Pincode',o.pincode)}</section><section><h3>Tracking & Status</h3><div class="field"><label>Order Status *</label><select id="e_status">${orderStatuses(o.deliveryMode==='pickup').map(x=>`<option ${x===o.current_status?'selected':''}>${x}</option>`).join('')}</select></div>${o.deliveryMode==='pickup'?'<input id="e_tracking" type="hidden" value="'+esc(o.tracking_details==='NA'?'':o.tracking_details||'')+'">':field('e_tracking','Tracking Details',o.tracking_details==='NA'?'':o.tracking_details)}<div id="editStatusFields"></div><p id="editStatusError" role="alert" hidden></p>${kv('Last updated',o.tracking_history?.at(-1)?.at?StoreTime.format(o.tracking_history.at(-1).at,'timestamp'):'Not available')}</section><section><h3>Notes</h3>${edit?field('e_note','Customer Notes',o.customerVisibleNote||'',true)+field('e_admin','Admin Notes',o.adminNote||'',true):kv('Customer Notes',o.customerVisibleNote||'None')+kv('Admin Notes',o.adminNote||'None')}<h3>Invoice</h3>${kv('Invoice Number',o.invoiceNumber||'Generated on request')}<button type="button" class="pill" onclick="downloadInvoice('${esc(id)}')">Download Invoice</button><button type="button" class="pill" onclick="issueReviewedInvoice('${esc(id)}')">Review invoice details</button></section></div><h3>Products</h3><div class="order-items">${itemRows}</div><div class="admin-delivery-detail"><b>Delivery method:</b> ${o.deliveryMode==='pickup'?'Self Pickup':'Home Delivery'}<br><b>${o.deliveryMode==='pickup'?'Pickup address':'Delivery address'}:</b> ${esc(o.deliveryMode==='pickup'?adminPickupAddress(o.pickupSnapshot):o.address||'')}</div><div class="modal-actions">${edit?'<button class="pill primary" type="submit">Save Changes</button><button class="pill" type="button" onclick="orderDetails(\''+esc(id)+'\')">Cancel</button>':'<button class="pill primary" type="button" onclick="orderDetails(\''+esc(id)+'\',true)">Edit Order</button>'}<button class="pill" type="button" id="updateStatus">Update Status</button><button class="pill" type="button" onclick="downloadInvoice('${esc(id)}')">Download Invoice</button><button class="pill" type="button" onclick="document.querySelector('#modal .close').click()">Close</button></div></form>`);const statusSelect=$('#e_status'),statusButton=$('#updateStatus'),statusError=$('#editStatusError');bindOrderStatusFields(o,statusSelect,$('#editStatusFields'));statusButton.onclick=async()=>{statusError.hidden=true;statusButton.disabled=true;try{const status=statusSelect.value;if(o.deliveryMode==='pickup'&&status===o.current_status)return;await api('/admin/updateOrderStatus',json('POST',orderStatusPayload(id,status,o.deliveryMode==='pickup'?'':$('#e_tracking').value)));await loadOrders(orderPager.page);await orderDetails(id)}catch(error){statusError.textContent=error.message||'Unable to update order status';statusError.hidden=false;}finally{statusButton.disabled=false;}};if(edit)$('#unifiedOrderForm').onsubmit=async e=>{e.preventDefault();const items=[...document.querySelectorAll('.edit-qty')].map(x=>({productId:x.dataset.product,quantity:+x.value}));const trackingDetails=$('#e_tracking').value;await api('/admin/orders/'+encodeURIComponent(id),json('PATCH',{customer:{name:$('#e_name').value,mobile:$('#e_mobile').value,email:$('#e_email').value,address:$('#e_address').value,pincode:$('#e_pincode').value},paymentMethod:$('#e_paymentMethod').value,paymentStatus:$('#e_paymentStatus').value,trackingDetails,customerVisibleNote:$('#e_note').value,adminNote:$('#e_admin').value,items}));if(o.deliveryMode==='delivery'&&o.current_status==='Order Placed'&&trackingDetails.trim()){await api('/admin/updateOrderStatus',json('POST',{orderId:id,status:'Order Placed',trackingDetails}))}setDirty(false);await loadOrders(orderPager.page);await orderDetails(id)}};
function kv(k,v){return `<p class="kv"><span>${esc(k)}</span><b>${esc(v)}</b></p>`}
window.customerHistory=async mobile=>{const d=await api('/admin/customers/'+encodeURIComponent(mobile)+'/history'),c=d.customer;show(`<h2>Customer History</h2><div class="detail-grid"><section>${kv('Customer',c.name)}${kv('Mobile',c.mobile)}${kv('Email',c.email||'Not available')}</section><section>${kv('Total Orders',c.totalOrders)}${kv('Total Revenue','INR '+Number(c.totalRevenue).toFixed(2))}${kv('First Order',StoreTime.format(c.firstOrderDate,'date'))}${kv('Last Order',StoreTime.format(c.lastOrderDate,'date'))}</section></div><h3>Order History</h3><div class="history-list">${d.orders.map(o=>`<button class="history-order" onclick="orderDetails('${esc(o.order_id)}')"><b>${esc(o.order_id)}</b><span>${esc(o.date)} · ${esc(o.current_status)} · ${esc(o.paymentStatus)} · ${shopMoney(Number(o.amount),o.currency)} </span></button>`).join('')}</div>`)};
window.issueReviewedInvoice=id=>{show(`<h2>Review invoice details</h2><p>Enter the actual supply date where required. Add a buyer tax registration ID only if it applies. Already issued invoices are not overwritten.</p><form id="invoiceReviewForm"><label>Actual supply date <input type="date" id="invoiceSupplyDate"></label><label>Buyer tax registration ID <input id="invoiceBuyerId" maxlength="40"></label><label><input type="checkbox" required> I have verified the invoice details.</label><button type="submit" class="pill primary">Issue and download invoice</button><p role="status" id="invoiceReviewStatus"></p></form>`);$('#invoiceReviewForm').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{await api('/admin/orders/'+encodeURIComponent(id)+'/invoice/backfill',json('POST',{supplyDate:$('#invoiceSupplyDate').value,buyerTaxId:$('#invoiceBuyerId').value}));close();await downloadInvoice(id);}catch(error){$('#invoiceReviewStatus').textContent=error.message;}finally{button.disabled=false;}}};

window.fixInvoiceCompliance=async id=>{try{const d=await api('/admin/orders/'+encodeURIComponent(id)+'/invoice/compliance');if(d.code==='HISTORICAL_TAX_REVIEW_REQUIRED'||d.historicalStatus==='unknown'){show(`<h2>Historical Tax Review Required</h2><p>Order <b>${esc(id)}</b></p><p>Historical tax status is unavailable. This order cannot be silently converted to the current tax regime.</p><p class="admin-warning">Use a dedicated registration-transition or revised-document review process.</p><button type="button" class="pill" onclick="close()">Close</button>`);return}if(d.invoiceIssued){adminToast('A final invoice already exists. Use a correction or revised-document workflow.','error');return}const rows=(d.suggestions||[]).map((x,i)=>`<section class="settings-card"><h3>${esc(x.product)}</h3><p>Order line ${x.orderLine}${x.sku?' · SKU '+esc(x.sku):''}</p><p>Historical ${esc(x.field)}: <b>Missing</b></p><p>Current product value: <b>${esc(x.currentProductValue||'Not available')}</b></p><label>${esc(x.field)} <input data-repair-value="${i}" maxlength="20" value="${esc(x.currentProductValue||'')}"></label><label>Source <select data-repair-source="${i}"><option value="manual">Manual verified entry</option>${x.canUseCurrent?'<option value="current-product">Use current product value (confirmed)</option>':''}</select></label><input type="hidden" data-line-id="${i}" value="${esc(x.orderLineId||'')}"><input type="hidden" data-line-number="${i}" value="${x.orderLine}"></section>`).join('');show(`<form id="invoiceComplianceForm"><h2>Fix Invoice Data</h2><p>Only non-financial compliance metadata will be updated. Prices, tax, discounts, shipping, currency and totals remain unchanged.</p>${rows||'<p>No repairable order-line field was found.</p>'}<label>Reason <input id="invoiceRepairReason" maxlength="300" required placeholder="Reason for historical compliance repair"></label>${rows?'<button class="pill primary" type="submit">Save Compliance Data</button>':''}<p id="invoiceRepairStatus" role="status"></p></form>`);const f=$('#invoiceComplianceForm');if(rows)f.onsubmit=async e=>{e.preventDefault();const repairs=d.suggestions.map((x,i)=>({field:x.field==='HSN/SAC'?'hsnCode':'sacCode',orderLineId:f.querySelector(`[data-line-id="${i}"]`).value,orderLine:x.orderLine,sku:x.sku||'',productCode:x.productCode||'',productId:x.productId||'',value:f.querySelector(`[data-repair-value="${i}"]`).value,source:f.querySelector(`[data-repair-source="${i}"]`).value}));const b=e.submitter;b.disabled=true;try{const r=await api('/admin/orders/'+encodeURIComponent(id)+'/invoice/compliance/repair',json('POST',{repairs,reason:$('#invoiceRepairReason').value}));if(!r.validation?.valid)throw Error('Saved, but invoice still needs review.');close();adminToast('Compliance metadata saved. Generating invoice…');await downloadInvoice(id)}catch(err){$('#invoiceRepairStatus').textContent=err.message}finally{b.disabled=false}}}catch(e){adminToast(e.message,'error')}};
window.downloadInvoice=async id=>{const button=document.activeElement?.closest?.('button');if(button)button.disabled=true;try{const r=await fetch('/admin/orders/'+encodeURIComponent(id)+'/invoice');if(!r.ok){const d=await r.json().catch(()=>({}));if(d.code==='INVOICE_REVIEW_REQUIRED'&&/actual supply date/i.test(d.message)){issueReviewedInvoice(id);$('#invoiceReviewStatus').textContent=d.message;return;}if(['INVOICE_REVIEW_REQUIRED','HISTORICAL_TAX_REVIEW_REQUIRED'].includes(d.code)){await fixInvoiceCompliance(id);return;}const details=Array.isArray(d.missing)&&d.missing.length?' Missing: '+d.missing.map(x=>x.message||x.field).join(' '):'';throw Error((d.message||'Unable to download invoice')+details)}const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(r.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/i)?.[1]||('invoice-'+id+'.pdf'));document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);adminToast('Invoice downloaded successfully')}catch(e){adminToast(e.message,'error')}finally{if(button)button.disabled=false}};
window.showGiftInvoiceUnavailable=()=>show('<h2>Invoice Unavailable</h2><p>Invoice unavailable for Gift Cards</p><button type="button" class="pill primary" onclick="document.querySelector(\'#modal .close\').click()">OK</button>');
const orderStatuses=pickup=>pickup
    ? ['Order Placed','Order Confirmed','Ready for Pickup','Handover to Customer','Cancelled/Rejected','Returned']
    : ['Order Placed','Order Confirmed','Packed','Shipped','Out for Delivery','Delivered','Cancelled/Rejected','Returned'];
function bindOrderStatusFields(o,select,container){
  const renderControlled=()=>{
    const status=select.value;
    const isPaid=o.paymentStatus==='paid';
    const onlinePaid=o.paymentMethod!=='cod'&&isPaid;
    const paymentLabel=(o.paymentMethod==='cod'?'COD':String(o.paymentMethod||'').toUpperCase())+' / '+(isPaid?'Paid':String(o.paymentStatus||'pending').replaceAll('_',' '));
    const due=isPaid?0:Number(o.amount||0),currency=o.currency||settings.defaultCurrency;
    let html='';
    if(status==='Handover to Customer'){
      const collectedDefault=Number(o.handoverAmountCollected||(o.paymentMethod==='cod'&&!isPaid?Number(o.amount||0):0)).toFixed(2);
      html='<div class="field"><label for="handoverAt">Handover Date/Time (store timezone)</label><input id="handoverAt" type="datetime-local" value="'+esc(StoreTime.local(o.handoverAt||new Date()))+'" '+(select.id==='os'?'required':'')+'></div><button type="button" class="pill" id="toggleHandoverMore" aria-expanded="false">More Options</button><div id="handoverMoreOptions" hidden><div class="field"><label>Order Total</label><div>'+shopMoney(o.amount||0,currency)+'</div></div><div class="field"><label>Payment</label><div>'+esc(paymentLabel)+'</div></div><div class="field"><label>Amount Due</label><div>'+shopMoney(due,currency)+'</div></div>'+(o.paymentMethod==='cod'?'<div class="field"><label>Amount Collected</label><input id="amountCollected" type="number" min="0" step="0.01" value="'+collectedDefault+'" '+(isPaid||select.id!=='os'?'':'required')+'></div><div class="field"><label>Adjustment Reason (required if different)</label><input id="adjustmentReason" value="'+esc(o.handoverAdjustmentReason||'')+'"></div>':'')+'<div class="field"><label>Admin Note (optional)</label><textarea id="adminNote">'+esc(o.handoverAdminNote||'')+'</textarea></div></div>';
    }else if(status==='Delivered'&&o.paymentMethod==='cod'&&o.paymentStatus!=='paid'){
      html='<button type="button" class="pill" id="toggleDeliveryMore" aria-expanded="false">More Options</button><div id="deliveryMoreOptions" hidden><div class="field"><label><input id="codCollected" type="checkbox" checked '+(select.id==='os'?'required':'')+'> COD collected</label></div><div class="field"><label>Amount Collected</label><input id="amountCollected" type="number" min="0" step="0.01" value="'+Number(o.amount||0).toFixed(2)+'" '+(select.id==='os'?'required':'')+'></div><div class="field"><label>Adjustment Reason (required if different)</label><input id="adjustmentReason" value="'+esc(o.handoverAdjustmentReason||'')+'"></div></div>';
    }else if(status==='Returned'){
      html='<div class="field"><label>Refund Amount (0 = Refund Pending)</label><input id="refundAmount" type="number" min="0" max="'+Number(o.amount||0)+'" step="0.01" value="0"></div><div class="field"><label>Refund Reason</label><input id="refundReason"></div>';
    }
    container.innerHTML=html;const bindMore=(buttonId,panelId)=>{const more=$(buttonId),panel=$(panelId);if(more&&panel)more.onclick=()=>{const opening=panel.hidden;panel.hidden=!opening;more.setAttribute('aria-expanded',String(opening));more.textContent=opening?'Hide More Options':'More Options'}};bindMore('#toggleHandoverMore','#handoverMoreOptions');bindMore('#toggleDeliveryMore','#deliveryMoreOptions');
  };
  select.onchange=renderControlled;
  renderControlled();
}
function orderStatusPayload(id,status,trackingDetails){
  const handover=$('#handoverAt');
  if(handover&&!handover.value)throw Error('Enter the handover date and time.');
  return {orderId:id,status,trackingDetails,amountCollected:$('#amountCollected')?Number($('#amountCollected').value):undefined,adjustmentReason:$('#adjustmentReason')?.value||'',adminNote:$('#adminNote')?.value||'',handoverAt:$('#handoverAt')?.value?StoreTime.atLocal($('#handoverAt').value).toISOString():undefined,codCollected:Boolean($('#codCollected')?.checked),refundAmount:$('#refundAmount')?Number($('#refundAmount').value):undefined,refundReason:$('#refundReason')?.value||''};
}
window.statusEdit=id=>{
  const o=orders.find(x=>x.order_id===id);
  if(!o)return;
  if(isDigitalGiftOrder(o))return showGiftAdminOrder(id,o,false);
  const pickup=o.deliveryMode==='pickup';
  const statuses=orderStatuses(pickup);
  const pickupAddress=[o.pickupSnapshot?.name,o.pickupSnapshot?.address,o.pickupSnapshot?.landmark,o.pickupSnapshot?.city,o.pickupSnapshot?.district,o.pickupSnapshot?.state,o.pickupSnapshot?.pincode].filter(Boolean).join(', ');
  const pickupInfo=pickup?'<div class="field"><label>Pickup Location</label><div>'+esc(pickupAddress||'Unavailable')+'</div></div><div class="field"><label>Pickup Contact</label><div>'+esc(o.pickupSnapshot?.contactNumber||'Unavailable')+'</div></div>':'';
  const tracking='';
  show('<form id="statusForm"><h2>Update Status</h2><p><b>'+(pickup?'Self Pickup':'Home Delivery')+'</b> · '+esc(o.paymentMethod)+' / '+esc(o.paymentStatus)+'</p>'+pickupInfo+'<div class="field"><label>Status</label><select id="os">'+statuses.map(x=>'<option '+(x===o.current_status?'selected':'')+'>'+x+'</option>').join('')+'</select></div>'+(!pickup?'<div class="field"><label>Courier / AWB / Tracking URL</label><input id="ot" value="'+esc(o.tracking_details==='NA'?'':o.tracking_details)+'"></div>':'')+'<div id="controlledFields"></div>'+tracking+'<button class="pill primary">Save</button></form>');
  bindOrderStatusFields(o,$('#os'),$('#controlledFields'));
  $('#statusForm').onsubmit=async e=>{
    e.preventDefault();
    const status=$('#os').value;
    try{
      const payload=orderStatusPayload(id,status,$('#ot')?.value||'');
      const d=await api('/admin/updateOrderStatus',json('POST',payload));
      const row=orders.find(x=>x.order_id===id);if(row){row.current_status=d.status||status;row.tracking_details=d.trackingDetails||payload.trackingDetails||row.tracking_details;if(d.paymentStatus)row.paymentStatus=d.paymentStatus}renderOrders();close();await loadOrders(orderPager.page);
      if(d.invoiceNumber)show('<h2>Order Confirmed</h2><p>Invoice <b>'+esc(d.invoiceNumber)+'</b> generated.</p><button class="pill primary" onclick="downloadInvoice(\''+esc(id)+'\')">Download Invoice</button>');
    }catch(x){show('<h2>Unable to update</h2><p>'+esc(x.message)+'</p>')}
  };
};
window.editOrder=id=>orderDetails(id,true);
function field(id,label,value='',area=false,type='text',required=false){const mark=required?' <span class="required-mark" aria-hidden="true">*</span>':'';const req=required?' required aria-required="true"':'';return`<div class="field"><label for="${id}">${label}${mark}</label>${area?`<textarea id="${id}"${req}>${esc(value)}</textarea>`:`<input id="${id}" type="${type}" value="${esc(value)}"${req}>`}</div>`}
$('#newManualOrder').onclick=()=>{show(`<form id="manualForm"><h2>Create Manual Order</h2><div class="form-grid">${field('m_name','Name')}${field('m_mobile','Mobile')}${field('m_email','Email')}${field('m_pincode','Pincode')}${field('m_address','Address','',true)}<div class="field"><label>Delivery mode</label><select id="m_delivery"><option value="delivery">Home delivery</option><option value="pickup">Self pickup</option></select></div><div class="field"><label>Payment method</label>
<select id="m_payment">
<option>manual</option>
<option>cash</option>
${settings.codEnabled ? '<option>cod</option>' : ''}
<option>bank_transfer</option>
<option>razorpay_reference</option>
</select></div>${field('m_shipping','Shipping charge','','false','number')}</div><h3>Products</h3><div id="manualLines"></div><button type="button" class="pill" id="addManualLine">Add Product</button><button class="pill primary">Create Order</button></form>`);const add=()=>$('#manualLines').insertAdjacentHTML('beforeend',`<div class="manual-line"><select class="ml-product">${products.filter(p=>p.active).map(p=>`<option value="${esc(p.id)}">${esc(p.name)} | ${esc(p.sku||p.id)} | ${shopMoney(p.price,p.currency||settings?.defaultCurrency)} | Stock ${p.stock}</option>`).join('')}</select><input class="ml-qty" type="number" min="1" value="1"><button type="button" class="table-delete" onclick="this.parentElement.remove()">Remove</button></div>`);$('#addManualLine').onclick=add;add();$('#manualForm').onsubmit=async e=>{e.preventDefault();const items=[...document.querySelectorAll('.manual-line')].map(x=>({productId:x.querySelector('.ml-product').value,quantity:+x.querySelector('.ml-qty').value}));try{const d=await api('/admin/orders/manual',json('POST',{customer:{name:$('#m_name').value,mobile:$('#m_mobile').value,email:$('#m_email').value,address:$('#m_address').value,pincode:$('#m_pincode').value},items,deliveryMode:$('#m_delivery').value,paymentMethod:$('#m_payment').value,shippingCharge:$('#m_shipping').value===''?undefined:+$('#m_shipping').value,idempotencyKey:crypto.randomUUID()}));close();await load();show(`<h2>Order Created</h2><p>${esc(d.order.order_id)}</p>`)}catch(x){alert(x.message)}}};

function renderProductsBase(){const list=products;$('#productList').innerHTML=list.map(p=>{const stock=Math.max(0,Number(p.stock)||0),reserved=Math.max(0,Number(p.reservedStock)||0),sc=stock===0?'admin-stock-out':stock<=5?'admin-stock-low':'admin-stock-good';return `<article class="card admin-product-card" data-active="${p.active!==false}"><div class="admin-product-image-wrap"><img class="admin-product-image" src="${esc(p.image||'/images/product.svg')}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='/images/product.svg'"><span class="admin-product-state ${p.active?'is-active':'is-inactive'}"><span class="admin-state-dot"></span>${p.active?'Active':'Inactive'}</span></div><div class="pad admin-product-content"><div class="admin-product-title-wrap"><h3>${esc(p.name)}</h3>${p.category?`<span class="admin-product-category">${esc(p.category)}</span>`:''}</div><div class="admin-product-price"><span class="admin-product-price-label">Selling price</span><strong>${p.displayCurrency?(p.displayPrice==null?'Price unavailable':shopMoney(p.displayPrice,p.displayCurrency)):shopMoney(p.price,p.currency||settings?.defaultCurrency)}</strong></div><div class="admin-product-stock-grid"><div class="admin-product-metric"><span>Available</span><strong>${stock}</strong></div><div class="admin-product-metric"><span>Reserved</span><strong>${reserved}</strong></div></div><div class="admin-product-stock-state ${sc}"><span class="admin-stock-dot"></span>${stock===0?'Out of stock':stock<=5?'Low stock':'In stock'}</div><div class="admin-product-limits"><div><span>Min quantity</span><strong>${Number(p.minOrderQty)||1}</strong></div><div><span>Max quantity</span><strong>${esc(p.maxOrderQty==null?'Stock limit':p.maxOrderQty)}</strong></div></div><div class="admin-product-actions"><button type="button" class="admin-product-action" onclick="productForm('${esc(p._id)}')">Edit</button><button type="button" class="admin-product-action" onclick="stockForm('${esc(p.id)}')">Stock</button><button type="button" class="admin-product-action" onclick="mediaForm('${esc(p.id)}')">Media</button><button type="button" class="admin-product-action admin-product-delete" onclick="deleteProduct('${esc(p.id)}','${esc(p.name)}')">Delete</button></div></div></article>`}).join('')||'<p class="admin-empty">No matching products found.</p>'}
function renderProducts(){return renderProductsBase()}
window.deleteProduct=async function(id,name){
  if(!confirm(`Permanently delete product "${name}"? This cannot be undone.`))return;
  try{
    await api('/admin/products/'+encodeURIComponent(id),{method:'DELETE'});
    const targetPage=products.length===1&&productPager.page>1?productPager.page-1:productPager.page;
    await loadProductPage(targetPage);
    adminToast('Product permanently deleted');
  }catch(error){adminToast(error.message||'Unable to delete product','error')}
};
$('#newProduct').onclick=()=>productForm();window.productForm=mongoId=>{
 const p=products.find(x=>String(x._id)===String(mongoId))||{},editing=Boolean(p._id),checks=[['active','Active'],['featured','Featured'],['buyNowEnabled','Buy Now'],['addToCartEnabled','Add to Cart'],['homeDeliveryAvailable','Home Delivery'],['selfPickupAvailable','Self Pickup'],['codAvailable','COD'],['freeShipping','Free Shipping']];
 const baseFields=()=>`<div class="form-grid">${[['sku','SKU'],['productCode','Product code'],['name','Name'],['category','Category'],['subCategory','Subcategory'],['price','Price'],['currency','Currency code (USD / GBP / INR)'],['stock','Initial stock'],['oldPrice','Old price'],['minOrderQty','Minimum quantity'],['maxOrderQty','Maximum quantity'],['badge','Badge'],['taxRate','Tax rate'],['hsnCode','HSN code'],['taxCode','TaxJar product tax code'],['weight','Weight'],['image','Primary image URL']].map(([k,l])=>field('p_'+k,l,p[k]??(k==='currency'?settings.defaultCurrency:''),['name','price'].includes(k),['price','stock','oldPrice','minOrderQty','maxOrderQty','taxRate','weight'].includes(k)?'number':'text')).join('')}</div>${field('p_tags','Tags, comma separated',(p.tags||[]).join(','))}${field('p_shortDescription','Short description',p.shortDescription||'')}${field('p_description','Description',p.description||'',true)}${field('p_features','Features, one per line',(p.features||[]).join('\n'),true)}${field('p_specs','Specifications JSON',JSON.stringify(p.specs||{},null,2),true)}<div class="check-grid">${checks.map(([k,l])=>`<label><input id="p_${k}" type="checkbox" ${p[k]!==false?'checked':''}> ${l}</label>`).join('')}</div>`;
 const makeVariantToken=(prefix)=>`${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
 const seededVariant=()=>{const variantId=makeVariantToken('VAR'),variantCode=makeVariantToken('VC');return {variantId,variantCode,sku:`SKU-${variantCode.slice(3)}`,barcode:`BC${Date.now()}${Math.floor(Math.random()*900+100)}`,color:'',size:'',material:'',style:'',price:p.price||0,oldPrice:p.oldPrice||0,currency:p.currency||settings.defaultCurrency,stock:p.stock||0,reservedStock:p.reservedStock||0,minOrderQty:p.minOrderQty||1,maxOrderQty:p.maxOrderQty||1,imageUrl:p.image||'',images:(p.gallery||[]).slice(),active:true,sortOrder:(p.variants||[]).length}};
 const variant=(v={},i=0)=>`<section class="variant-editor" data-variant><div class="variant-head"><strong>Variation ${i+1}</strong><button type="button" class="pill danger" data-remove-variant>Remove</button></div><div class="form-grid">${[['variantId','Variation ID'],['variantCode','Variation code'],['sku','Variation SKU'],['barcode','Barcode'],['color','Color'],['size','Size'],['material','Material'],['style','Style'],['price','Price'],['currency','Currency code (USD / GBP / INR)'],['oldPrice','Old price'],['currency','Currency'],['stock','Stock'],['reservedStock','Reserved stock'],['minOrderQty','Minimum quantity'],['maxOrderQty','Maximum quantity'],['imageUrl','Primary image URL'],['sortOrder','Sort order']].map(([k,l])=>{const html=field('',l,v[k]??(['currency'].includes(k)?p.currency||settings.defaultCurrency:['minOrderQty','maxOrderQty'].includes(k)?1:['price','oldPrice','stock','reservedStock','sortOrder'].includes(k)?0:''),false,['price','oldPrice','stock','reservedStock','minOrderQty','maxOrderQty','sortOrder'].includes(k)?'number':'text').replace('id=""',`data-v="${k}"`);return ['variantId','variantCode'].includes(k)?html.replace('<input ','<input readonly aria-readonly="true" class="variation-identity-locked" '):html}).join('')}</div><label><input type="checkbox" data-v="active" ${v.active!==false?'checked':''}> Active</label>${field('','Variation tags, comma separated',(v.tags||[]).join(',')).replace('id=""','data-v="tags"')}<div class="variant-image-tools"><div class="variant-image-preview">${v.imageUrl?`<img src="${esc(v.imageUrl)}" alt="Variation image">`:'<span>No variation image</span>'}</div><small>Edit the Primary image URL above. Existing variation image is pre-populated and previewed here.</small></div><div data-attrs>${(v.additionalAttributes||[]).map(a=>`<div class="variant-attribute"><input data-a="attributeName" placeholder="Attribute name" value="${esc(a.attributeName||'')}"><input data-a="attributeValue" placeholder="Attribute value" value="${esc(a.attributeValue||'')}"><button type="button" class="pill" data-remove-attribute>Remove</button></div>`).join('')}</div><button type="button" class="pill" data-add-attribute>Add Attribute</button></section>`;
 show(`<h2>${editing?'Edit':'Add'} Product</h2><form id="pf"><div class="product-editor-tabs" id="productEditorTabs"><button type="button" class="product-editor-tab active" data-tab="base">Base</button>${(p.variants||[]).map((v,i)=>`<button type="button" class="product-editor-tab" data-tab="v${i}">${esc(v.size||v.color||v.variantId||`Variation ${i+1}`)}</button>`).join('')}<button type="button" class="product-editor-add" id="addVariant" title="Add variation">+</button></div><div id="basePanel" class="product-editor-panel">${baseFields()}</div><div id="variantList">${(p.variants||[]).map(variant).join('')}</div><label class="variation-enable"><input id="p_variationEnabled" type="checkbox" ${(p.variationEnabled||(p.variants||[]).length)?'checked':''}> Enable product variations</label><p id="productFormMessage" class="admin-form-message" hidden></p><button id="saveProduct" class="pill primary">Save Product</button></form>`);
 const list=$('#variantList'),tabs=$('#productEditorTabs'),toggle=$('#p_variationEnabled');
 const activate=key=>{document.querySelectorAll('.product-editor-tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===key));$('#basePanel').hidden=key!=='base';[...list.children].forEach((x,i)=>x.hidden=key!==`v${i}`)};
 const rebuildTabs=(focus)=>{tabs.querySelectorAll('[data-tab^="v"]').forEach(x=>x.remove());[...list.children].forEach((row,i)=>{const input=row.querySelector('[data-v="size"]'),color=row.querySelector('[data-v="color"]');const t=document.createElement('button');t.type='button';t.className='product-editor-tab';t.dataset.tab=`v${i}`;t.textContent=input?.value||color?.value||`Variation ${i+1}`;tabs.insertBefore(t,$('#addVariant'))});bindTabs();activate(focus||'base')};
 const bindTabs=()=>tabs.querySelectorAll('[data-tab]').forEach(t=>t.onclick=()=>activate(t.dataset.tab));bindTabs();activate('base');
 $('#addVariant').onclick=()=>{const i=list.children.length;list.insertAdjacentHTML('beforeend',variant(seededVariant(),i));toggle.checked=true;rebuildTabs(`v${i}`)};
 list.onclick=e=>{if(e.target.matches('[data-remove-variant]')){const row=e.target.closest('[data-variant]');row.remove();rebuildTabs('base')}if(e.target.matches('[data-add-attribute]'))e.target.previousElementSibling.insertAdjacentHTML('beforeend','<div class="variant-attribute"><input data-a="attributeName" placeholder="Attribute name"><input data-a="attributeValue" placeholder="Attribute value"><button type="button" class="pill" data-remove-attribute>Remove</button></div>');if(e.target.matches('[data-remove-attribute]'))e.target.closest('.variant-attribute').remove()};
 list.addEventListener('input',e=>{if(e.target.matches('[data-v="size"],[data-v="color"]'))rebuildTabs(`v${[...list.children].indexOf(e.target.closest('[data-variant]'))}`)});
 let locked=false;$('#pf').onsubmit=async e=>{e.preventDefault();if(locked)return;const button=$('#saveProduct'),message=$('#productFormMessage');try{locked=true;button.disabled=true;button.textContent='Saving...';const body={};['sku','productCode','name','category','subCategory','price','stock','oldPrice','minOrderQty','maxOrderQty','badge','taxRate','hsnCode','taxCode','currency','weight','image','shortDescription','description'].forEach(k=>body[k]=$('#p_'+k).value);checks.forEach(([k])=>body[k]=$('#p_'+k).checked);body.tags=$('#p_tags').value.split(',').map(x=>x.trim()).filter(Boolean);body.features=$('#p_features').value.split('\n').map(x=>x.trim()).filter(Boolean);body.specs=JSON.parse($('#p_specs').value||'{}');body.variationEnabled=toggle.checked;body.variants=[...list.querySelectorAll('[data-variant]')].map(row=>{const get=k=>row.querySelector(`[data-v="${k}"]`),v={};for(const k of ['variantId','variantCode','sku','barcode','color','size','material','style','price','oldPrice','currency','stock','reservedStock','minOrderQty','maxOrderQty','imageUrl','sortOrder','tags'])v[k]=get(k)?.value||'';if(!v.variantId)v.variantId=makeVariantToken('VAR');if(!v.variantCode)v.variantCode=makeVariantToken('VC');if(!v.sku)v.sku=`SKU-${v.variantCode.slice(3)}`;if(!v.barcode)v.barcode=`BC${Date.now()}${Math.floor(Math.random()*900+100)}`;v.active=get('active')?.checked!==false;v.tags=String(v.tags).split(',').map(x=>x.trim()).filter(Boolean);v.additionalAttributes=[...row.querySelectorAll('.variant-attribute')].map(a=>({attributeName:a.querySelector('[data-a="attributeName"]').value,attributeValue:a.querySelector('[data-a="attributeValue"]').value})).filter(a=>a.attributeName&&a.attributeValue);return v});const d=await api(editing?'/admin/products/'+encodeURIComponent(p._id):'/admin/products',json(editing?'PATCH':'POST',body));if(d.product){upsertAdminRow(products,d.product,'id');renderProductsBase()}await loadProductPage(editing?productPager.page:1);close();alert(d.message)}catch(x){message.hidden=false;message.textContent=x.message;button.disabled=false;button.textContent='Save Product';locked=false}};
};
window.stockForm=id=>{
  const p=products.find(x=>x.id===id);
  const current=Number(p.stock||0)+Number(p.reservedStock||0);

  show(`
    <form id="sf">
      <h2>Adjust Stock</h2>

      <div class="stock-preview">
        <p>
          Current Stock
          <b>${current}</b>
        </p>

        <p>
          Adjustment
          <b id="pvChange">0</b>
        </p>

        <p>
          Expected New Stock
          <b id="pvNew">${current}</b>
        </p>

        <p>
          Difference
          <b id="pvDiff">0</b>
        </p>
      </div>

      ${field(
        'adjustBy',
        'Increase / Decrease By',
        '',
        false,
        'number'
      )}

      ${field(
        'setTotal',
        'Set Total Quantity',
        '',
        false,
        'number'
      )}

      <div class="field">
        <label>Reason *</label>

        <select id="sr">
          <option>admin_adjustment</option>
          <option>correction</option>
          <option>refund_restock</option>
        </select>
      </div>

      <button
        class="pill primary"
        id="confirmStock"
        disabled
      >
        Confirm Adjustment
      </button>
    </form>
  `);

  const adjustInput=$('#adjustBy');
  const totalInput=$('#setTotal');
  const confirmButton=$('#confirmStock');

  const setVisualState=activeInput=>{
    const adjustField=adjustInput.closest('.field');
    const totalField=totalInput.closest('.field');

    adjustField.classList.toggle(
      'stock-field-muted',
      activeInput==='total'
    );

    totalField.classList.toggle(
      'stock-field-muted',
      activeInput==='adjust'
    );
  };

  const resetPreview=()=>{
    $('#pvChange').textContent='0';
    $('#pvNew').textContent=String(current);
    $('#pvDiff').textContent='0';
    confirmButton.disabled=true;
    setVisualState(null);
  };

  const draw=()=>{
    const adjustmentValue=adjustInput.value.trim();
    const totalValue=totalInput.value.trim();

    /*
      Neither value was entered.
      Therefore stock must remain unchanged.
    */
    if(adjustmentValue==='' && totalValue===''){
      resetPreview();
      return;
    }

    let change=0;
    let next=current;
    let valid=false;

    if(adjustmentValue!==''){
      const adjustment=Number(adjustmentValue);

      change=adjustment;
      next=current+adjustment;

      valid=
        Number.isInteger(adjustment) &&
        adjustment!==0 &&
        next>=0;
		
	  if(adjustmentValue !== '' && next < 0){
	  $('#pvNew').textContent = 'INVALID';
	  $('#pvDiff').textContent = change;
	  confirmButton.disabled = true;
    return;
}

      setVisualState('adjust');
    }
	  else if(totalValue!==''){
	  const requestedTotal=Number(totalValue);
	  
	  next=requestedTotal;
	  change=requestedTotal-current;
	  
	  if(requestedTotal < 0){
	  	$('#pvNew').textContent='INVALID';
	  	$('#pvDiff').textContent=change;
	  	$('#pvChange').textContent=change;
	  	confirmButton.disabled=true;
	  	return;
	  }
	  
	  valid=
	  	Number.isInteger(requestedTotal) &&
	  	requestedTotal>=0;
	  
	  setVisualState('total');
	  }

    $('#pvChange').textContent=
      Number.isFinite(change)
        ? `${change>0?'+':''}${change}`
        : '-';

    $('#pvNew').textContent=
      Number.isFinite(next)
        ? String(next)
        : '-';

    $('#pvDiff').textContent=
      Number.isFinite(change)
        ? `${change>0?'+':''}${change}`
        : '-';

    confirmButton.disabled=!valid;
  };

  adjustInput.addEventListener('input',()=>{
    /*
      Adjustment field gets priority when the admin types here.
      Any value in Set Total Quantity is removed automatically.
    */
    if(adjustInput.value!==''){
      totalInput.value='';
    }

    draw();
  });

  totalInput.addEventListener('input',()=>{
    /*
      Total field gets priority when the admin types here.
      Any value in Increase / Decrease By is removed automatically.
    */
    if(totalInput.value!==''){
      adjustInput.value='';
    }

    draw();
  });

  $('#sf').onsubmit=async e=>{
	  
    e.preventDefault();

    const adjustmentValue=adjustInput.value.trim();
    const totalValue=totalInput.value.trim();

    /*
      If both inputs are empty, do not send any request and
      do not change inventory.
    */
    if(adjustmentValue==='' && totalValue===''){
      resetPreview();
      return;
    }

    const mode=totalValue!==''?'set':'adjust';

const quantity=
  mode==='set'
    ? Number(totalValue)
    : Number(adjustmentValue);

if(mode === 'adjust'){
    const futureStock = current + quantity;

    if(futureStock < 0){
        alert(
            `Stock cannot become negative.\n\nCurrent Stock: ${current}\nAdjustment: ${quantity}\nResulting Stock: ${futureStock}`
        );
        return;
    }
}

    /*
      Set Total Quantity = 0 is valid.
      Adjustment = 0 is treated as no change.
    */
if(
  !Number.isInteger(quantity) ||
  (mode === 'set' && quantity < 0) ||
  (mode === 'adjust' && quantity === 0)
){
  draw();
  return;
}

    const button=$('#confirmStock');
    button.disabled=true;

    try{
      await api(
        `/admin/products/${encodeURIComponent(id)}/stock-adjustment`,
        json('POST',{
          mode,
          quantity,
          reason:$('#sr').value,
          idempotencyKey:crypto.randomUUID()
        })
      );

      close();
      await load();
    }
    catch(error){
      button.disabled=false;

      show(`
        <h2>Unable to adjust stock</h2>
        <p>${esc(error.message)}</p>
      `);
    }
  };

  resetPreview();
};

window.mediaForm=id=>{const p=products.find(x=>x.id===id);show(`<h2>Product Images</h2><form id="primaryUpload"><label>Replace primary image</label><input id="primaryFile" type="file" accept="image/jpeg,image/png,image/webp" required><button class="pill primary">Upload</button></form><form id="galleryUpload"><label>Add gallery images</label><input id="galleryFiles" type="file" multiple accept="image/jpeg,image/png,image/webp" required>${field('galleryAlt','Alt text',p.name)}<button class="pill primary">Upload Gallery</button></form><div id="galleryManager">${(p.galleryDetailed||[]).map(x=>`<div class="gallery-admin"><img src="${esc(x.url)}"><input value="${esc(x.alt||'')}" onchange="updateAlt('${id}','${x._id}',this.value)"><button class="table-delete" onclick="removeGallery('${id}','${x._id}')">Remove</button></div>`).join('')}</div>`);$('#primaryUpload').onsubmit=async e=>{e.preventDefault();const f=new FormData();f.append('image',$('#primaryFile').files[0]);try{await api(`/admin/products/${id}/image`,{method:'POST',body:f});close();load()}catch(x){alert(x.message)}};$('#galleryUpload').onsubmit=async e=>{e.preventDefault();const f=new FormData();[...$('#galleryFiles').files].forEach(x=>f.append('images',x));f.append('alt',$('#galleryAlt').value);try{await api(`/admin/products/${id}/gallery`,{method:'POST',body:f});close();load()}catch(x){alert(x.message)}}};window.updateAlt=async(id,img,alt)=>{await api(`/admin/products/${id}/gallery/${img}`,json('PATCH',{alt}));load()};window.removeGallery=async(id,img)=>{await api(`/admin/products/${id}/gallery/${img}`,{method:'DELETE'});close();load()};
function renderCoupons(){
  $('#couponList').innerHTML=coupons.map(c=>`<article class="admin-list-card"><div><h3>${esc(c.code)}</h3><div class="admin-meta"><span>${c.type==='percent'?c.value+'%':shopMoney(c.value,c.currency||settings.defaultCurrency)}</span><span>Min ${shopMoney(c.minOrder,c.currency||settings?.defaultCurrency)}</span><span>Used ${c.usageCount||0}/${c.usageLimit??'∞'}</span><span class="${c.active?'state-on':'state-off'}">${c.active?'Active':'Inactive'}</span></div><div class="coupon-offer-actions"><button type="button" class="pill" onclick="featureCoupon('${esc(c.code)}')">Feature this coupon</button><button type="button" class="pill" onclick="offerCampaign('${esc(c.code)}')">Offer campaign</button></div></div><div><button class="pill" onclick="couponForm('${esc(c.code)}')">Edit</button><button class="pill danger" onclick="deleteCoupon('${esc(c.code)}')">Delete</button></div></article>`).join('')||'<p>No coupons.</p>'
}
$('#newCoupon').onclick=()=>couponForm();
function openCouponOffer(code,action){
 const message=CouponLifecycle.offerActionError(coupons.find(c=>c.code===code));
 if(message){adminToast(message,'error');return;}
 location.href=`/admin?adminTab=offers&offerAction=${action}&coupon=${encodeURIComponent(code)}`;
}
window.featureCoupon=code=>openCouponOffer(code,'feature');
window.offerCampaign=code=>openCouponOffer(code,'campaign');
function initCouponScope(form,coupon){
 const submit=form.querySelector('button.primary'),productInput=form.querySelector('#c_products'),catInput=form.querySelector('#c_categories');
 const notice=document.createElement('p');notice.setAttribute('role','status');form.querySelector('.coupon-scope-help').after(notice);
 submit.disabled=productInput.readOnly=catInput.readOnly=true;
 async function init(){
  notice.textContent='Loading coupon eligibility options…';
  try{
   const rows=await api('/admin/coupons/product-options');if(!Array.isArray(rows))throw Error('Invalid catalog');if(!form.isConnected)return;
   const product=fieldScope(productInput,'Eligible products','All products',rows.filter(p=>p._id).map(p=>({id:String(p._id),label:`${p.name||'Product'} · ${p.productCode||p.legacyId||p._id}${p.category?' · '+p.category:''}${p.active===false?' · Inactive':''}`,aliases:[p.productCode,p.legacyId,p._id].filter(Boolean).map(String)})),coupon.applicableProductIds);
   const categories=[...new Set([...rows.map(p=>p.category),...(coupon.applicableCategoryIds||[])].filter(Boolean))].sort();
   const category=fieldScope(catInput,'Eligible categories','All categories',categories.map(id=>({id,label:id,aliases:[id]})),coupon.applicableCategoryIds);
   form.couponScope={commit:()=>category.commit()&&product.commit()};submit.disabled=false;notice.remove();
  }catch{
   if(!form.isConnected)return;notice.textContent='Eligibility options could not be loaded. ';
   const retry=document.createElement('button');retry.type='button';retry.className='pill';retry.textContent='Retry';retry.onclick=init;notice.append(retry);
  }
 }
 function fieldScope(input,title,allLabel,items,initial=[]){
  input.readOnly=false;
  const wrap=input.closest('.field'),byAlias=new Map(),byId=new Map(items.map(item=>[item.id,item]));
  for(const item of items)for(const alias of new Set(item.aliases)){
   const ids=byAlias.get(alias)||new Set();ids.add(item.id);byAlias.set(alias,ids);
  }
  const resolve=value=>{const ids=byAlias.get(value);return ids?.size===1?[...ids][0]:null;};
  let selected=new Set(initial.map(x=>resolve(String(x))||String(x))),typing=false;
  const trigger=document.createElement('button'),toggle=document.createElement('button'),info=document.createElement('small');
  trigger.type=toggle.type='button';trigger.className='coupon-picker-trigger';trigger.setAttribute('aria-haspopup','dialog');toggle.className='coupon-type-toggle';
  info.className='coupon-scope-input-note';info.id=`${input.id}_scope_note`;info.setAttribute('aria-live','polite');
  input.setAttribute('aria-describedby',info.id);input.setAttribute('aria-label',`${title}, comma separated`);wrap.append(trigger,toggle,info);
  function view(){
   input.hidden=!typing;trigger.hidden=typing;toggle.textContent=typing?'Use picker':'I want to type';
   const label=selected.size?`${selected.size} selected`:allLabel;
   trigger.innerHTML=`<span>${label}</span><b>Choose</b>`;trigger.setAttribute('aria-label',`${title}: ${label}. Choose`);
   info.textContent=typing?(input===productInput?'Enter product codes or IDs, separated by commas.':'Enter category names, separated by commas.'):
    ([...selected].some(id=>!byId.has(id))?'A saved selection is unavailable. Use Choose to remove or replace it.':'');
  }
  function write(){input.value=[...selected].join(', ');input.removeAttribute('aria-invalid');view();}
  function commit(){
   const tokens=typing?input.value.split(',').map(s=>s.trim()).filter(Boolean):[...selected];
   const parsed=tokens.map(token=>typing?resolve(token):byId.has(token)?token:null),invalid=tokens.filter((_,i)=>!parsed[i]);
   if(invalid.length){
    info.textContent=`Unknown or ambiguous ${input===productInput?'product ID/code':'category'}: ${invalid.join(', ')}.`;
    if(typing){input.setAttribute('aria-invalid','true');input.focus();}else trigger.focus();return false;
   }
   selected=new Set(parsed);write();return true;
  }
  input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');view();});
  toggle.onclick=()=>{
   if(typing){if(!commit())return;typing=false;write();trigger.focus();}
   else{typing=true;input.value=[...selected].map(id=>byId.get(id)?.aliases.find(a=>resolve(a)===id)||id).join(', ');view();input.focus();}
  };
  trigger.onclick=()=>{
   const draft=new Set(selected),dialog=document.createElement('dialog');
   dialog.className='coupon-picker-dialog coupon-scope-dialog';dialog.setAttribute('aria-label',title);
   dialog.innerHTML=`<header><div><h3>${esc(title)}</h3><p>No selection means ${esc(allLabel)}. Product and category restrictions still work together.</p></div><button type="button" class="coupon-picker-close" aria-label="Close picker">×</button></header><label class="coupon-picker-all"><input type="checkbox" data-all> ${esc(allLabel)}</label><div class="coupon-picker-search"><input type="search" aria-label="Filter choices" placeholder="Filter choices"></div><div class="coupon-picker-list"></div><footer><button type="button" class="pill" data-cancel>Cancel</button><button type="button" class="pill primary" data-apply>Apply selection</button></footer>`;
   const find=key=>dialog.querySelector(key),all=find('[data-all]'),list=find('.coupon-picker-list'),search=find('input[type=search]');
   const options=[...items,...[...selected].filter(id=>!byId.has(id)).map(id=>({id,label:`${id} · Unavailable saved selection`}))];
   const sync=()=>{all.checked=draft.size===0;list.querySelectorAll('input').forEach(box=>box.checked=draft.has(box.value));};
   function paint(){
    const needle=search.value.trim().toLowerCase(),frag=document.createDocumentFragment();
    for(const item of options){
     if(needle&&!`${item.label} ${item.id}`.toLowerCase().includes(needle))continue;
     const label=document.createElement('label'),box=document.createElement('input'),text=document.createElement('span');
     box.type='checkbox';box.value=item.id;text.textContent=item.label;label.append(box,text);frag.append(label);
    }
    if(!frag.children.length){const empty=document.createElement('p');empty.textContent='No matching choices.';frag.append(empty);}
    list.replaceChildren(frag);sync();
   }
   list.onchange=e=>{const box=e.target;if(box.checked)draft.add(box.value);else draft.delete(box.value);sync();};
   all.onchange=()=>{if(all.checked)draft.clear();sync();};search.oninput=paint;
   const closePicker=()=>dialog.close();find('.coupon-picker-close').onclick=find('[data-cancel]').onclick=closePicker;
   find('[data-apply]').onclick=()=>{selected=draft;write();input.dispatchEvent(new Event('input',{bubbles:true}));closePicker();};
   dialog.addEventListener('close',()=>{dialog.remove();if(trigger.isConnected)trigger.focus();},{once:true});
   document.body.append(dialog);paint();dialog.showModal();
  };
  write();return {commit};
 }
 void init();
}

window.couponForm=code=>{const c=coupons.find(x=>x.code===code)||{};show(`<form id="cf"><h2>Coupon</h2><div class="form-grid">${field('c_code','Code',c.code||'')}<div class="field"><label>Type</label><select id="c_type"><option value="percent">Percent</option><option value="fixed" ${c.type==='fixed'?'selected':''}>Fixed</option></select></div>${field('c_value','Value',c.value||0,false,'number')}${field('c_min','Minimum order',c.minOrder||0,false,'number')}${field('c_max','Maximum discount',c.maxDiscount??'',false,'number')}${field('c_limit','Usage limit',c.usageLimit??'',false,'number')}${field('c_customer','Per customer limit',c.perCustomerLimit??'',false,'number')}<div class="coupon-gift-option"><label for="c_gift_cards"><input id="c_gift_cards" type="checkbox" aria-describedby="c_gift_help" ${c.allowGiftCards===true?'checked':''}> <span>Eligible for Gift Card</span></label><small id="c_gift_help">Allow this coupon when buying a Gift Card. Leave product and category restrictions blank.</small></div><p class="coupon-scope-help">Leave scope blank for all products. If both lists are filled, a product must match both. Discount applies only to eligible items.</p>${field('c_categories','Eligible category names (comma separated)',(c.applicableCategoryIds||[]).join(', '))}${field('c_products','Eligible product IDs or product codes (comma separated)',(c.applicableProductIds||[]).join(', '))}${field('c_start','Start date',c.startAt?StoreTime.local(c.startAt).slice(0,10):'',false,'date')}${field('c_start_time','Start time',c.startAt?StoreTime.local(c.startAt).slice(11,16):'00:00',false,'time')}${field('c_end','Expiry date',c.expiresAt?StoreTime.local(c.expiresAt).slice(0,10):'',false,'date')}${field('c_end_time','End time',c.expiresAt?StoreTime.local(c.expiresAt).slice(11,16):'23:59',false,'time')}</div><label><input id="c_active" type="checkbox" ${c.active!==false?'checked':''}> Active</label><button class="pill primary">Save</button></form>`);initCouponScope($('#cf'),c);$('#cf').onsubmit=async e=>{e.preventDefault();if(!e.currentTarget.couponScope?.commit())return;const saved=await api('/admin/coupons',json('POST',{code:$('#c_code').value,type:$('#c_type').value,value:+$('#c_value').value,minOrder:+$('#c_min').value,maxDiscount:$('#c_max').value===''?null:+$('#c_max').value,usageLimit:$('#c_limit').value===''?null:+$('#c_limit').value,allowGiftCards:$('#c_gift_cards').checked,perCustomerLimit:$('#c_customer').value===''?null:+$('#c_customer').value,applicableProductIds:$('#c_products').value.split(',').map(x=>x.trim()).filter(Boolean),applicableCategoryIds:$('#c_categories').value.split(',').map(x=>x.trim()).filter(Boolean),startAt:$('#c_start').value?StoreTime.atLocal(`${$('#c_start').value}T${$('#c_start_time').value||'00:00'}`).toISOString():null,expiresAt:$('#c_end').value?StoreTime.atLocal(`${$('#c_end').value}T${$('#c_end_time').value||'23:59'}`).toISOString():null,active:$('#c_active').checked}));upsertAdminRow(coupons,saved.coupon,'code');renderCoupons();close()}};window.deleteCoupon=async code=>{if(confirm(`Delete coupon ${code}? Connected featured references and Offer Cards will also be deleted.`)){await api('/admin/coupons/'+encodeURIComponent(code),{method:'DELETE'});coupons=coupons.filter(c=>c.code!==code);renderCoupons();adminToast('Coupon and connected offers deleted')}};
function pickupEditorAddress(p){
 return {...p.address,line1:$('#pl_line').value,city:$('#pl_city').value,state:$('#pl_state').value,pincode:$('#pl_pin').value,country:$('#pl_country').value.trim()};
}
function mountPickupNavigation(form,p){
 const card=document.createElement('section');card.className='pickup-pin-card';card.setAttribute('aria-labelledby','pickup-pin-title');
 card.innerHTML=`<div class="pickup-pin-heading"><div><h3 id="pickup-pin-title">Location pin</h3><span>Optional · helps customers reach the right entrance</span></div><span class="pickup-pin-badge" data-pin-badge></span></div>
 <p class="pickup-pin-help">Find your pickup point, or use a Maps pin link or coordinates. You can save the address without a pin.</p>
 <button class="pill" type="button" data-pin-google>Find on Google Maps</button>
 <details><summary>Paste a Maps pin link</summary><label>Google Maps pin link<input data-pin-link type="text" inputmode="url" maxlength="2048" placeholder="https://www.google.com/maps/…"></label><small>Paste a Google Maps Share link for the exact entrance. If the pin cannot be read automatically, open the link in Maps and confirm the pickup spot yourself.</small><button class="pill" type="button" data-pin-link-preview>Prepare link preview</button></details>
 <details data-pin-coordinates><summary>Enter coordinates</summary><label>Paste latitude, longitude<input type="text" data-pin-pair placeholder="Latitude, longitude"></label><div class="pickup-pin-coords"><label>Latitude<input data-pin-lat type="text" inputmode="decimal"></label><label>Longitude<input data-pin-lng type="text" inputmode="decimal"></label></div><button class="pill" type="button" data-pin-coord-preview>Prepare coordinates preview</button></details>
 <div class="pickup-pin-actions"><a class="pill" data-pin-preview target="_blank" rel="noopener noreferrer" hidden>Preview in Maps <span aria-hidden="true">↗</span></a><button class="pill primary" type="button" data-pin-confirm hidden disabled>Confirm pickup point</button><button class="pill" type="button" data-pin-remove hidden>Remove pin</button></div><p data-pin-status class="pickup-pin-status" role="status" aria-live="polite"></p>`;
 const saveButton=form.querySelector('button[type=submit]');
 saveButton.before(card);
 const get=s=>card.querySelector(s),badge=get('[data-pin-badge]'),status=get('[data-pin-status]'),preview=get('[data-pin-preview]'),confirm=get('[data-pin-confirm]'),remove=get('[data-pin-remove]');
 const norm=a=>JSON.stringify(a,(_k,v)=>typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase():v);
 const initialAddress=norm(pickupEditorAddress(p));let candidate=null,seq=0;
 function refresh(){
  const draft=form.pickupNavigation;
  badge.textContent=draft?(draft.method==='share_link'?'Maps link ready to save':'Pin ready to save'):draft===null?'Pin not set':p.navigation?.type?(p.navigation.status==='review_required'||norm(pickupEditorAddress(p))!==initialAddress?'Review required':p.navigation.type==='share_link'?'Maps link confirmed':'Pin confirmed'):'Pin not set';
  remove.hidden=!(draft||(draft!==null&&p.navigation?.type));
 }
 function reset(){++seq;candidate=null;preview.hidden=confirm.hidden=true;confirm.disabled=true;preview.removeAttribute('href');}
 function addressEdit(){reset();if(form.pickupNavigation!==null)delete form.pickupNavigation;refresh();status.textContent=p.navigation?.type&&norm(pickupEditorAddress(p))!==initialAddress?'Address changed. Confirm a pin again, or save without directions.':'';}
 for(const field of ['#pl_line','#pl_city','#pl_state','#pl_pin','#pl_country'])form.querySelector(field).addEventListener('input',addressEdit);
 card.addEventListener('input',()=>{reset();status.textContent='';});
 card.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input'))e.preventDefault();});
 async function prepare(input){
  reset();const current=seq;status.textContent='Preparing map preview…';
  try{
   const result=await api('/admin/pickup-locations/navigation-preview',json('POST',{...input,address:pickupEditorAddress(p)}));
   if(current!==seq||!form.isConnected)return;
   if(!result.url&&input.method==='link'){showCoordinateFallback();return;}
   if(!result.url){status.textContent=({address_required:'Enter the street address first.',no_exact_match:'No precise match found. Paste a pin link or enter coordinates.'})[result.status]||'Automatic lookup unavailable. Paste a Maps pin link or enter coordinates.';return;}
   const manual=result.status==='manual_share';
   candidate=input.method==='coordinates'?input:{method:manual?'share_link':input.method,token:result.token};
   preview.textContent=manual?'Open link in Maps':'Preview in Maps';
   confirm.textContent=manual?'Save this Maps link':'Confirm pickup point';
   preview.href=result.url;preview.hidden=confirm.hidden=false;confirm.disabled=manual;
   status.textContent=manual?'Open the link first. Save it only if it opens the correct pickup spot; otherwise paste a new link or enter coordinates.':(result.attribution?'Suggested by Google Maps. ':'')+'Check the entrance in Maps. If the pin is correct, select Confirm pickup point.';
  }catch(e){if(current===seq){if(input.method==='link')showCoordinateFallback();else status.textContent=input.method==='google'?'Automatic lookup unavailable. Paste a Maps pin link or enter coordinates.':e.message;}}
 }
 function showCoordinateFallback(){
  get('[data-pin-coordinates]').open=true;
  status.textContent='Could not find an exact destination in this link. Open the pin in Maps, copy its coordinates, and paste them below.';
  get('[data-pin-pair]').focus();
 }
 get('[data-pin-google]').onclick=()=>prepare({method:'google'});
 get('[data-pin-link-preview]').onclick=()=>prepare({method:'link',link:get('[data-pin-link]').value});
 get('[data-pin-pair]').addEventListener('input',e=>{const parts=e.target.value.split(',');if(parts.length===2){get('[data-pin-lat]').value=parts[0].trim();get('[data-pin-lng]').value=parts[1].trim();}});
 get('[data-pin-coord-preview]').onclick=()=>prepare({method:'coordinates',latitude:get('[data-pin-lat]').value,longitude:get('[data-pin-lng]').value});
 preview.addEventListener('click',()=>{if(candidate?.method==='share_link')confirm.disabled=false;});
 confirm.onclick=()=>{if(!candidate||confirm.disabled)return;const manual=candidate.method==='share_link';form.pickupNavigation=candidate;reset();refresh();status.textContent=manual?'Maps link confirmed. Select Save Location to publish it.':'Pickup point confirmed. Save Location to publish it.';saveButton.focus();};
 remove.onclick=()=>{form.pickupNavigation=null;reset();refresh();status.textContent='Pin will be removed when you save.';};
 refresh();
}
function renderPickups(){$('#pickupList').innerHTML=pickups.map(p=>`<article class="admin-list-card"><div><h3>${esc(p.name)}</h3><p>${esc([p.address?.line1,p.address?.city,p.address?.pincode].filter(Boolean).join(', '))}</p></div><button class="pill" onclick="pickupForm('${p._id}')">Edit</button></article>`).join('')||'<p>No pickup locations.</p>'}$('#newPickup').onclick=()=>pickupForm();window.pickupForm=id=>{const p=pickups.find(x=>x._id===id)||{};show(`<form id="plf"><h2>Pickup Location</h2>${field('pl_code','Code',p.code||'')}${field('pl_name','Name',p.name||'')}${field('pl_line','Address',p.address?.line1||'')}${field('pl_city','City',p.address?.city||'')}${field('pl_state','State',p.address?.state||'')}${field('pl_pin','Pincode',p.address?.pincode||'')}${field('pl_country','Country',p.address?.country||'India')}${field('pl_phone','Contact',p.contactNumber||'')}<label><input id="pl_active" type="checkbox" ${p.active!==false?'checked':''}> Active</label><label class="pickup-note-label">Pickup note <small>Optional</small><textarea id="pl_note" maxlength="240" rows="2" placeholder="e.g. Use the main gate">${esc(p.pickupNote||'')}</textarea></label><button class="pill primary" type="submit">Save Location</button></form>`);$('#plf').onsubmit=async e=>{e.preventDefault();const body={code:$('#pl_code').value,name:$('#pl_name').value,address:pickupEditorAddress(p),pickupNote:$('#pl_note').value,...(Object.hasOwn($('#plf'),'pickupNavigation')?{navigation:$('#plf').pickupNavigation}:{}),contactNumber:$('#pl_phone').value,active:$('#pl_active').checked};const saved=await api(id?'/admin/pickup-locations/'+id:'/admin/pickup-locations',json(id?'PUT':'POST',body));upsertAdminRow(pickups,saved,'_id');renderPickups();close();adminToast('Pickup location saved successfully')};mountPickupNavigation($('#plf'),p);};
function renderSettings(){const bool=['storeOpen','selfPickupEnabled','codEnabled','invoiceEnabled'],keys=['supportMobile','supportEmail','sellerLegalName','sellerTradeName','sellerAddress','sellerCity','sellerDistrict','sellerState','sellerStateCode','sellerPincode','sellerCountry','sellerPAN','sellerBusinessRegistrationId','sellerOtherTaxRegistrationId','defaultCurrency','defaultMaxOrderQty','activityRetentionDays','maintenanceMessage','shippingCharge','freeShippingThreshold','invoicePrefix','invoiceTerms'];$('#settingsForm').innerHTML=`<div class="check-grid">${bool.map(k=>`<label><input data-setting="${k}" type="checkbox" ${settings[k]?'checked':''}> ${k}</label>`).join('')}</div><div class="form-grid">${keys.map(k=>field('set_'+k,k,settings[k]??'',k==='sellerAddress'||k==='maintenanceMessage'||k==='invoiceTerms')).join('')}</div><button class="pill primary">Save Settings</button>`;$('#settingsForm').onsubmit=async e=>{e.preventDefault();const body={};bool.forEach(k=>body[k]=$(`[data-setting="${k}"]`).checked);keys.forEach(k=>body[k]=$('#set_'+k).value);settings=await api('/admin/settings',json('PUT',body));window.__STORE_TIME__=StoreTime.settings(settings);renderSettings();alert('Settings saved')}}
function renderLogs(){$('#inventoryBody').innerHTML=logs.map(x=>`<tr><td>${StoreTime.format(x.createdAt,'timestamp')}</td><td>${esc(x.legacyProductId)}</td><td>${x.previousStock}</td><td>${x.quantityChange}</td><td>${x.newStock}</td><td>${esc(x.reason)}</td><td>${esc(x.performedBy?.type)} / ${esc(x.performedBy?.id)}</td></tr>`).join('')}
function renderEvents(){$('#eventsBody').innerHTML=(analytics.events||[]).map(e=>`<tr><td><input class="event-select" aria-label="Select activity" type="checkbox" value="${e.id}"></td><td>${StoreTime.format(e.at,'timestamp')}</td><td>${esc(e.type)}</td><td>${esc(e.name||'Anonymous')}</td><td>${esc(e.mobile||'')}</td><td>${esc(e.productId||e.orderId||'')}</td><td>${esc(e.reason||'')}</td><td><button class="table-delete" onclick="deleteEvent('${e.id}')">Delete</button></td></tr>`).join('');document.querySelectorAll('.event-select').forEach(x=>x.onchange=()=>$('#deleteSelectedEvents').disabled=!document.querySelector('.event-select:checked'))}window.deleteEvent=async id=>{await api('/admin/events/'+id,{method:'DELETE'});load()};$('#deleteSelectedEvents').onclick=async()=>{const ids=[...document.querySelectorAll('.event-select:checked')].map(x=>x.value);if(ids.length&&confirm(`Delete ${ids.length} records?`)){await api('/admin/events/bulk-delete',json('POST',{ids}));load()}};$('#selectAllEvents').onchange=e=>{document.querySelectorAll('.event-select').forEach(x=>x.checked=e.target.checked);$('#deleteSelectedEvents').disabled=!e.target.checked};$('#logout').onclick=async()=>{await fetch('/admin/logout',{method:'POST'});location.href='/'};
let adminDirty=false;function setDirty(v){adminDirty=!!v}document.addEventListener('input',e=>{if(e.target.closest('#modal form,#settingsForm'))setDirty(true)});window.addEventListener('beforeunload',e=>{if(adminDirty){e.preventDefault();e.returnValue=''}});document.addEventListener('click',e=>{const nav=e.target.closest('a,[data-tab]');if(nav&&adminDirty&&!confirm('Are you sure you want to leave this page?\nUnsaved administrative changes may be lost.')){e.preventDefault();e.stopImmediatePropagation()}} ,true);
/* Controlled production upgrade */

async function loadOrders(page=orderPager.page){const q=new URLSearchParams({page:String(page),limit:String(orderPager.limit),search:($('#search')?.value||'').trim(),status:$('#statusFilter')?.value||''}),d=await api('/admin/getOrders?'+q);orders=Array.isArray(d.orders)?d.orders:[];orderPager=d.pagination||orderPager;renderOrders()}
load=async function(){const[o,a,p,c,s,pl,l]=await Promise.all([api('/admin/getOrders?page=1&limit=20'),api('/admin/analytics'),api('/admin/products-data'),api('/admin/coupons'),api('/admin/settings'),api('/admin/pickup-locations'),api('/admin/inventory-logs')]);orders=o.orders||[];

orderPager = {
  ...orderPager,
  ...(o.pagination || {})
};

analytics=a;products=Array.isArray(p.products)?p.products:[];

productPager = {
  ...productPager,
  ...(p.pagination || {})
};

coupons=c;settings=s;pickups=pl;logs=l;render()};
renderOrders=function(){const invoiceOn=settings.invoiceEnabled!==false;$('#ordersBody').innerHTML=orders.map(o=>`<tr><td><button class="order-link" onclick="orderDetails('${esc(o.order_id)}')"><b>${esc(o.order_id)}</b><small>${esc(o.date)} · ${esc(o.time)}</small></button></td><td><button class="customer-link" onclick="customerHistory('${esc(o.mobile)}')">${esc(o.name)}<small>${esc(o.mobile)}</small></button></td><td>${shopMoney(Number(o.amount),o.currency)} </td><td><button class="status-badge" onclick="statusEdit('${esc(o.order_id)}')">${esc(isDigitalGiftOrder(o)?o.giftCardStatus||'Digital Gift Card':o.current_status)}</button></td><td>${esc(o.paymentMethod)} / ${esc(o.paymentStatus)}</td>${invoiceOn?`<td>${isDigitalGiftOrder(o)?'<button type="button" class="table-action" aria-haspopup="dialog" onclick="showGiftInvoiceUnavailable()">Unavailable</button>':`<button class="table-action" onclick="downloadInvoice('${esc(o.order_id)}')">Download Invoice</button>`}</td>`:''}<td><button class="table-action" onclick="editOrder('${esc(o.order_id)}')">Edit</button></td></tr>`).join('')||`<tr><td colspan="${invoiceOn?7:6}" class="admin-empty">No matching orders found.</td></tr>`;const start=orderPager.totalRecords?(orderPager.page-1)*orderPager.limit+1:0,end=Math.min(orderPager.page*orderPager.limit,orderPager.totalRecords);$('#orderShowing').textContent=`Showing ${start}-${end} of ${orderPager.totalRecords} orders`;$('#orderPageLabel').textContent=`Page ${orderPager.page} of ${orderPager.totalPages||1}`;$('#orderPrev').disabled=!orderPager.hasPrevious;$('#orderNext').disabled=!orderPager.hasNext};
/* Legacy order control bindings removed: current HTML uses live search and inline clear controls below. */
var originalProducts=renderProducts;renderProducts=function(){const q=adminProductQuery.toLowerCase(),all=products,filtered=products.filter(p=>!q||[p.name,p.id,p.sku,p.productCode,p.slug,p.category,p.subCategory,(p.tags||[]).join(' '),p.active?'active':'inactive'].join(' ').toLowerCase().includes(q));products=filtered;originalProducts();products=all;if(!filtered.length)$('#productList').innerHTML='<p>No matching products found</p>'};/* Legacy product search buttons removed: current HTML uses live search and inline clear controls below. */
renderPickups=function(){$('#pickupList').innerHTML=pickups.map(p=>`<article class="admin-list-card"><div><span class="pickup-state ${p.active===true?'active':'inactive'}">${p.active===true?'ACTIVE':'INACTIVE'}</span><h3>${esc(p.name)}</h3><p>${esc([p.address?.line1,p.address?.city,p.address?.pincode].filter(Boolean).join(', '))}</p></div><button class="pill" onclick="pickupForm('${esc(p._id)}')">Edit</button></article>`).join('')||'<p>No pickup locations.</p>'};
renderLogs=function(){$('#inventoryBody').innerHTML=logs.map(x=>`<tr><td><input class="inventory-select" type="checkbox" value="${esc(x._id)}"></td><td>${StoreTime.format(x.createdAt,'timestamp')}</td><td>${esc(x.legacyProductId)}</td><td>${x.previousStock}</td><td>${x.quantityChange}</td><td>${x.newStock}</td><td>${esc(x.reason)}</td><td>${esc(x.performedBy?.type)} / ${esc(x.performedBy?.id)}</td><td><button class="table-delete" onclick="deleteInventoryLog('${esc(x._id)}')">Delete</button></td></tr>`).join('')||'<tr><td colspan="9">No inventory logs remain.</td></tr>';document.querySelectorAll('.inventory-select').forEach(x=>x.onchange=inventorySelection)};function inventorySelection(){const n=document.querySelectorAll('.inventory-select:checked').length;$('#inventorySelectedCount').textContent=`(${n})`;$('#deleteSelectedInventory').disabled=!n}window.deleteInventoryLog=async id=>{await api('/admin/inventory-logs/'+id,{method:'DELETE'});logs=await api('/admin/inventory-logs');renderLogs()};$('#selectAllInventory').onchange=e=>{document.querySelectorAll('.inventory-select').forEach(x=>x.checked=e.target.checked);inventorySelection()};$('#deleteSelectedInventory').onclick=async()=>{const ids=[...document.querySelectorAll('.inventory-select:checked')].map(x=>x.value);if(ids.length&&confirm(`Delete ${ids.length} inventory history records?`)){await api('/admin/inventory-logs/bulk-delete',json('POST',{ids}));logs=await api('/admin/inventory-logs');renderLogs()}};
const formSnapshots=new WeakMap();function serial(f){return JSON.stringify([...new FormData(f).entries()].sort())}document.addEventListener('focusin',e=>{const f=e.target.closest('form');if(f&&!formSnapshots.has(f))formSnapshots.set(f,serial(f))});setDirty=()=>{};window.onbeforeunload=e=>{if([...document.querySelectorAll('form')].some(f=>formSnapshots.has(f)&&serial(f)!==formSnapshots.get(f))){e.preventDefault();e.returnValue=''}};

/* Requested admin UX controls */

const debounce=(fn,ms=300)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}};
function setAreaLoading(selector,on,label='Loading data'){const area=$(selector);if(!area)return;area.classList.toggle('data-loading',on);let x=area.querySelector(':scope > .smart-loader');if(on&&!x){area.insertAdjacentHTML('afterbegin',`<div class="smart-loader" role="status"><span></span><b>${esc(label)}</b></div>`)}else if(!on&&x)x.remove()}
async function loadOrdersSmart(page=1){setAreaLoading('#orders',true,'Loading orders');try{await loadOrders(page)}finally{setAreaLoading('#orders',false)}}
$('#search').oninput=debounce(()=>loadOrdersSmart(1),280);
$('#orderInlineClear').onclick=()=>{if(!$('#search').value)return;$('#search').value='';loadOrdersSmart(1);$('#search').focus()};
$('#statusFilter').onchange=()=>{setOrdersContext($('#statusFilter').value);loadOrdersSmart(1)};
$('#orderPageSize').onchange=e=>{orderPager.limit=+e.target.value;loadOrdersSmart(1)};
$('#orderPrev').onclick=()=>loadOrdersSmart(orderPager.page-1);
$('#orderNext').onclick=()=>loadOrdersSmart(orderPager.page+1);

function updateProductPagination(){
  const total=Number(productPager.totalRecords)||0;
  const page=Number(productPager.page)||1;
  const limit=Number(productPager.limit)||8;
  const pages=Math.max(1,Number(productPager.totalPages)||1);
  const start=total?(page-1)*limit+1:0;
  const end=Math.min(page*limit,total);
  $('#productShowing').textContent=`Showing ${start}-${end} of ${total} products`;
  $('#productPageLabel').textContent=`Page ${page} of ${pages}`;
  $('#productPrev').disabled=productRequestActive||!productPager.hasPrevious;
  $('#productNext').disabled=productRequestActive||!productPager.hasNext;
}

async function loadProductPage(requestedPage=1){
  let page=Math.max(1,Number(requestedPage)||1);
  if(productPager.totalPages>0)page=Math.min(page,productPager.totalPages);
  const sequence=++productRequestSequence;
  productRequestActive=true;
  updateProductPagination();
  setAreaLoading('#products',true,'Loading products');
  try{
    const q=new URLSearchParams({
      page:String(page),
      limit:String(productPager.limit),
      search:($('#productSearch').value||'').trim()
    });
    const d=await api('/admin/products-data?'+q);
    if(sequence!==productRequestSequence)return;
    products=Array.isArray(d.products)?d.products:[];
    productPager=d.pagination||productPager;
    renderProductsBase();
  }catch(error){
    if(sequence===productRequestSequence)alert(error.message||'Unable to load products');
  }finally{
    if(sequence===productRequestSequence){
      productRequestActive=false;
      setAreaLoading('#products',false);
      updateProductPagination();
    }
  }
}

renderProducts=function(){
  renderProductsBase();
  updateProductPagination();
};
$('#productSearch').oninput=debounce(()=>loadProductPage(1),280);
$('#productInlineClear').onclick=()=>{
  $('#productSearch').value='';
  loadProductPage(1);
  $('#productSearch').focus();
};
$('#productPrev').onclick=()=>{
  if(productPager.hasPrevious)loadProductPage(productPager.page-1);
};
$('#productNext').onclick=()=>{
  if(productPager.hasNext)loadProductPage(productPager.page+1);
};
const _renderPickups=renderPickups;renderPickups=function(){_renderPickups();document.querySelectorAll('#pickupList .pickup-state').forEach(x=>x.setAttribute('aria-label','Pickup location status: '+x.textContent.trim()))};
function couponWindow(c){const now=new Date(),start=c.startAt?new Date(c.startAt):null,end=c.expiresAt?new Date(c.expiresAt):null;return(!start||now>=start)&&(!end||now<=end)}
const _renderCoupons=renderCoupons;renderCoupons=function(){_renderCoupons();document.querySelectorAll('#couponList .admin-list-card').forEach((card,i)=>{const c=coupons[i],valid=c&&couponWindow(c),state=card.querySelector('.state-on,.state-off');if(state){state.textContent=valid&&c.active?'Active':'Inactive';state.className=valid&&c.active?'state-on':'state-off'}if(c&&!valid)card.classList.add('coupon-outside-window')})};
const _couponForm=couponForm;couponForm=function(code){_couponForm(code);
 const active=$('#c_active'),start=$('#c_start'),end=$('#c_end');
 const sync=()=>{active.title=couponDateMessage({startAt:start.value?start.value+'T00:00:00.000Z':null,expiresAt:end.value?end.value+'T23:59:59.999Z':null});};
 start.onchange=end.onchange=sync;sync();
};
const _renderSettings=renderSettings;renderSettings=function(){_renderSettings();const f=$('#settingsForm');f.innerHTML=`<div class="settings-card"><div class="settings-card-head"><span>Store controls</span><small>Customer-facing switches</small></div>${f.querySelector('.check-grid').outerHTML}</div><div class="settings-card"><div class="settings-card-head"><span>Business configuration</span><small>Support, seller, shipping and invoice details</small></div>${f.querySelector('.form-grid').outerHTML}</div>`;f.onsubmit=async e=>{e.preventDefault();setAreaLoading('#settings',true,'Saving settings');try{const body={};['storeOpen','selfPickupEnabled','codEnabled','invoiceEnabled','razorpayEnabled','cashfreeEnabled','stripeEnabled','paypalEnabled','squareEnabled','checkoutShowState','checkoutShowCity'].forEach(k=>{const input=$(`[data-setting="${k}"]`);if(input)body[k]=input.checked});['supportMobile','supportEmail','sellerLegalName','sellerTradeName','sellerAddress','sellerCity','sellerDistrict','sellerState','sellerStateCode','sellerPincode','sellerCountry','sellerPAN','sellerBusinessRegistrationId','sellerOtherTaxRegistrationId','defaultCurrency','defaultMaxOrderQty','activityRetentionDays','maintenanceMessage','shippingCharge','freeShippingThreshold','invoicePrefix','invoiceTerms'].forEach(k=>body[k]=$('#set_'+k).value);for(const key of ['invoiceShowPan','invoiceExternalIssuance'])body[key]=Boolean($('#set_'+key)?.checked);body.invoiceDocumentMode=$('#set_invoiceDocumentMode')?.value||'auto';Object.assign(body,SettingsCards.values(f));Object.assign(body,window.StoreDateAdmin.values());const preferred=$('#set_defaultPaymentGateway');if(preferred?.value)body.defaultPaymentGateway=preferred.value;settings=await api('/admin/settings',json('PUT',body));window.__STORE_TIME__=StoreTime.settings(settings);renderSettings();renderOrders();renderProducts();renderCoupons();adminToast('Settings saved successfully')}catch(error){adminToast(error.message||'Unable to save settings','error')}finally{setAreaLoading('#settings',false)}}};
;(()=>{function toggle(input){input.closest('.admin-searchbox')?.classList.toggle('has-value',!!input.value)}const debounceFinal=(fn,ms=220)=>{let t;return()=>{clearTimeout(t);t=setTimeout(fn,ms)}};function initFinal(){const os=$('#search'),ps=$('#productSearch');toggle(os);toggle(ps);os.addEventListener('input',debounceFinal(()=>{toggle(os);loadOrdersSmart(1)},220));ps.addEventListener('input',debounceFinal(()=>{toggle(ps);loadProductPage(1)},180));$('#orderInlineClear').onclick=()=>{os.value='';toggle(os);loadOrdersSmart(1);os.focus()};$('#productInlineClear').onclick=()=>{ps.value='';toggle(ps);loadProductPage(1);ps.focus()};const rp=renderPickups;renderPickups=function(){rp();document.querySelectorAll('#pickupList .pickup-state').forEach(x=>x.setAttribute('aria-label','Pickup status '+x.textContent.trim()))};setTimeout(()=>{renderPickups();renderSettings();updateProductPagination()},0)}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFinal);else initFinal()})();
/* FINAL MOBILE ADMIN CORRECTIONS */
function finalRenderPickups(){
  const list=document.querySelector('#pickupList');
  if(!list)return;
  list.innerHTML=pickups.map(p=>{
    const enabled=p.active!==false;
    return `<article class="admin-list-card pickup-card" data-active="${enabled}">
      <div class="pickup-card-main">
        <span class="pickup-state ${enabled?'active':'inactive'}" aria-label="Pickup location status: ${enabled?'Active':'Inactive'}">${enabled?'ACTIVE':'INACTIVE'}</span>
        <span class="pickup-pin-badge" data-state="${p.navigation?.status==='confirmed'?'confirmed':'other'}">${p.navigation?.status==='confirmed'?(p.navigation.type==='share_link'?'Maps link confirmed':'Pin confirmed'):p.navigation?.status==='review_required'?'Review required':'Pin not set'}</span>
        <h3>${esc(p.name)}</h3>
        <p>${esc([p.address?.line1,p.address?.city,p.address?.pincode].filter(Boolean).join(', '))}</p>
      </div>
      <div class="pickup-actions"><button class="pill pickup-edit" type="button" onclick="pickupForm('${esc(p._id)}')">Edit</button><button class="pill danger" type="button" onclick="deletePickup('${esc(p._id)}','${esc(p.name)}')">Delete</button></div>
    </article>`;
  }).join('')||'<p class="admin-empty">No pickup locations.</p>';
}
renderPickups=finalRenderPickups;

let couponFilter='all',couponBoundaryTimer;
const couponStatusLabels={all:'All',active:'Active',scheduled:'Scheduled',inactive:'Inactive',expired:'Expired'};
const couponIcon=kind=>`<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${kind==='feature'?'m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z':'M3 9v6h4l12 4V5L7 9zm4 6 2 5m10-10 2-1m-2 5 2 1'}"/></svg>`;
function finalRenderCoupons(){
  const list=document.querySelector('#couponList');
  if(!list)return;
  const now=Date.now(),filters=$('#couponStatusFilters'),counts={all:coupons.length,active:0,scheduled:0,inactive:0,expired:0};
  const rows=coupons.map(c=>{const state=CouponLifecycle.status(c,now);counts[state]++;return {c,state};});
  const focusFilter=filters?.contains(document.activeElement);
  if(filters){filters.innerHTML=Object.entries(couponStatusLabels).map(([key,label])=>`<button type="button" class="coupon-filter-chip" data-coupon-status="${key}" aria-pressed="${couponFilter===key}">${label} <small>${counts[key]}</small></button>`).join('');filters.querySelectorAll('button').forEach(button=>button.onclick=()=>{couponFilter=button.dataset.couponStatus;renderCoupons()});if(focusFilter)filters.querySelector('[aria-pressed="true"]')?.focus();}
  clearTimeout(couponBoundaryTimer);
  const next=rows.reduce((edge,{c})=>c.active?[c.startAt,c.expiresAt].reduce((n,v)=>{const t=Date.parse(v);return t>now?Math.min(n,t):n;},edge):edge,Infinity);
  if(Number.isFinite(next))couponBoundaryTimer=setTimeout(renderCoupons,Math.min(2147483647,next-now+20));
  list.innerHTML=rows.filter(({state})=>couponFilter==='all'||state===couponFilter).map(({c,state})=>{
    const enabled=c.active===true,date=state==='scheduled'?c.startAt:state==='expired'?c.expiresAt:null;
    const when=date&&StoreTime.format(date),blocked=Boolean(CouponLifecycle.offerActionError(c,now));
    return `<article class="admin-list-card coupon-card ${enabled?'':'coupon-inactive'}" data-active="${enabled}">
      <div class="coupon-card-main"><div class="coupon-card-heading"><h3>${esc(c.code)}</h3>
        <button type="button" class="coupon-status-badge" data-coupon-status="${state}" data-state-kind="coupons" data-state-id="${esc(c.code)}" data-enabled="${enabled}" role="switch" aria-checked="${enabled}" aria-label="Enable coupon ${esc(c.code)}">${couponStatusLabels[state]}</button>
      </div><div class="admin-meta">
        <span>${c.type==='percent'?c.value+'%':shopMoney(c.value,c.currency||settings.defaultCurrency)}</span><span>Min ${shopMoney(c.minOrder,c.currency||settings?.defaultCurrency)}</span><span>Used ${c.usageCount||0}/${c.usageLimit??'∞'}</span>
      </div>${when?`<p class="coupon-status-date">${state==='scheduled'?'Starts':'Ended'} ${esc(when)}</p>`:''}</div>
      <div class="coupon-actions"><button class="pill coupon-feature-action" type="button" data-coupon-offer="feature" data-code="${esc(c.code)}" aria-disabled="${blocked}">${couponIcon('feature')} Feature this coupon</button><button class="pill coupon-campaign-action" type="button" data-coupon-offer="campaign" data-code="${esc(c.code)}" aria-disabled="${blocked}">${couponIcon('campaign')} Offer campaign</button><button class="pill" type="button" onclick="couponForm('${esc(c.code)}')">Edit</button><button class="pill danger" type="button" onclick="deleteCoupon('${esc(c.code)}')">Delete</button></div>
    </article>`;
  }).join('')||`<p class="admin-empty" role="status">${couponFilter==='all'?'No coupons.':`No ${couponFilter} coupons.`}</p>`;
  list.querySelectorAll('[data-coupon-offer]').forEach(button=>button.onclick=()=>openCouponOffer(button.dataset.code,button.dataset.couponOffer));
  bindStateButtons();
}
renderCoupons=finalRenderCoupons;

const finalRenderOrdersBase=renderOrders;
renderOrders=function(){
  finalRenderOrdersBase();
  document.querySelectorAll('#ordersBody tr').forEach(row=>{
    const labels=['Order','Customer','Total','Status','Payment','Invoice','Action'];
    [...row.children].forEach((cell,i)=>cell.dataset.label=labels[i]||'');
  });
};

const adminLoaded=new Set();
const adminLoading=new Map();
let adminBackgroundStarted=false;
function adminTabButton(tab){return document.querySelector(`[data-tab="${tab}"]`)}
function markAdminLoaded(tab){adminLoaded.add(tab);adminTabButton(tab)?.classList.add('tab-ready')}
async function ensureAdminTab(tab,{foreground=true}={}){
  if(adminLoaded.has(tab))return;
  if(adminLoading.has(tab)){
    if(!foreground)return adminLoading.get(tab);
    setAreaLoading('#'+tab,true,'Loading '+tab);
    try{return await adminLoading.get(tab)}finally{setAreaLoading('#'+tab,false)}
  }
  if(foreground)setAreaLoading('#'+tab,true,'Loading '+tab);
  const task=(async()=>{
    if(tab==='orders'){
      const d=await api('/admin/getOrders?page=1&limit='+orderPager.limit);
      orders=Array.isArray(d.orders)?d.orders:[];orderPager={...orderPager,...(d.pagination||{})};renderOrders();
    }else if(tab==='products'){
      await loadProductPage(1);
    }else if(tab==='redesign'){
      await window.loadAdminRedesign?.(); // Editors are loaded when their panels become visible.
      await loadVisibleRedesignPanels();
    }else if(tab==='coupons'){
      coupons=await api('/admin/coupons');renderCoupons();
    }else if(tab==='pickup'){
      pickups=await api('/admin/pickup-locations');renderPickups();
    }else if(tab==='settings'){
      settings=await api('/admin/settings');window.__STORE_TIME__=StoreTime.settings(settings);renderSettings();
    }else if(tab==='inventory'){
      {const [rows,summary]=await Promise.all([api('/admin/inventory-logs'),api('/admin/analytics?includeEvents=false')]);logs=rows;renderLogs();analytics={...analytics,...summary,events:analytics.events||[]};applyOverviewSummary(summary);}
    }else if(tab==='leads'){
      analytics=await api('/admin/analytics?includeEvents=true');
      applyOverviewSummary(analytics);
      renderEvents();
    }
    markAdminLoaded(tab);
  })().finally(()=>{adminLoading.delete(tab);if(foreground)setAreaLoading('#'+tab,false)});
  adminLoading.set(tab,task);return task;
}
// Redesign editors must initialize after their native details element becomes visible.
const redesignPanelLoads=new Map();
const redesignInitialized=new Set();
async function loadVisibleRedesignPanels(){
  const panels=[...document.querySelectorAll('#redesign [data-redesign-panel]')].filter(panel=>panel.open);
  await Promise.all(panels.map(async panel=>{
    const key=panel.dataset.redesignPanel;
    if(!['banners','products','hero'].includes(key))return;
    if(key==='products' && redesignInitialized.has(key)) { window.dispatchEvent(new Event('resize')); return; }
    if(redesignPanelLoads.has(key))return redesignPanelLoads.get(key);
    const load=key==='hero'?window.loadAdminHeroStudio:key==='banners'?window.loadAdminBanners:window.loadAdminHomepage;
    if(typeof load!=='function')throw new Error(key+' editor script is unavailable');
    const task=Promise.resolve().then(()=>load()).then(()=>{
      if(key==='products'){
        redesignInitialized.add(key);
        window.dispatchEvent(new Event('resize'));
        requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
      }
    }).catch(error=>{
      const target=panel.querySelector(key==='hero'?'[data-hs-status]':key==='banners'?'#bannerMessage':'.he-status');
      if(target)target.textContent=error.message||'Unable to load editor';
      console.error('Redesign '+key+' failed',error);
    }).finally(()=>redesignPanelLoads.delete(key));
    redesignPanelLoads.set(key,task);return task;
  }));
}
window.ensureRedesignEditorsVisible=loadVisibleRedesignPanels;
document.addEventListener('toggle',event=>{
  if(event.target.matches?.('#redesign [data-redesign-panel]') && event.target.open){
    loadVisibleRedesignPanels().catch(error=>console.error('Redesign panel load failed',error));
  }
},true);
function activateAdminTab(button){
  document.querySelectorAll('.tabpane').forEach(x=>x.classList.remove('on'));
  document.querySelectorAll('[data-tab]').forEach(x=>x.classList.remove('primary'));
  document.getElementById(button.dataset.tab).classList.add('on');button.classList.add('primary');document.getElementById('banners')?.classList.toggle('on',button.dataset.tab==='redesign');
  ensureAdminTab(button.dataset.tab,{foreground:true}).then(()=>{if(button.dataset.tab==='redesign')return loadVisibleRedesignPanels()}).catch(e=>show(`<h2>Unable to load</h2><p>${esc(e.message)}</p>`));
  loadOverviewSummary({force:true}).catch(()=>{});
}
// Admin tab clicks are handled by the delegated carousel handler below.
async function loadAdminBackground(){
  if(adminBackgroundStarted)return;adminBackgroundStarted=true;
  const queue=['products','coupons','pickup','settings','inventory','leads'];
  for(const tab of queue){
    if(!adminLoaded.has(tab)&&!adminLoading.has(tab)){
      try{await ensureAdminTab(tab,{foreground:false})}catch(error){console.error('Background admin load failed',tab,error)}
    }
    await new Promise(resolve=>setTimeout(resolve,60));
  }
}
load=async function(){
  document.body.classList.add('admin-initial-loading');
  renderDashboardStats();
  try{
    const overviewTask=loadOverviewSummary();
    await ensureAdminTab('orders',{foreground:true});
    await overviewTask;
    document.body.classList.remove('admin-initial-loading');
    setTimeout(loadAdminBackground,0);
  }finally{document.body.classList.remove('admin-initial-loading')}
};
/* Final admin interaction fixes */
window.adminToast=function adminToast(message,type='success'){document.querySelector('.admin-toast')?.remove();document.body.insertAdjacentHTML('beforeend',`<div class="admin-toast ${type}" role="status"><b>${type==='success'?'✓':'!'}</b><span>${esc(message)}</span></div>`);const t=document.querySelector('.admin-toast');requestAnimationFrame(()=>t.classList.add('show'));setTimeout(()=>{t?.classList.remove('show');setTimeout(()=>t?.remove(),220)},2600)}
async function toggleEntity(kind,id,next,button){
 const oldLabel=button.textContent,old=kind==='coupons'?button.dataset.enabled==='true':oldLabel.trim()==='Active';button.disabled=true;button.textContent=next?'Activating...':'Deactivating...';
 try{
  const d=await api(`/admin/${kind}/${encodeURIComponent(id)}/active`,json('PATCH',{active:next}));
  const rows=kind==='products'?products:kind==='coupons'?coupons:pickups;
  const key=kind==='products'?'id':kind==='coupons'?'code':'_id';
  const row=rows.find(v=>String(v[key])===String(id));if(row)Object.assign(row,d.coupon||{active:d.active});
  button.classList.toggle('is-active',d.active);button.classList.toggle('is-inactive',!d.active);button.textContent=d.active?'Active':'Inactive';
  if(kind==='products')renderProductsBase();else if(kind==='coupons')renderCoupons();else renderPickups();
  adminToast(d.message);
 }catch(e){
  button.classList.toggle('is-active',old);button.classList.toggle('is-inactive',!old);button.textContent=oldLabel;
  adminToast(e.message,'error');
  if(kind==='coupons'&&e.editCoupon){couponForm(id);showCouponDateError(e.message)}
 }finally{button.disabled=false}
}
function bindStateButtons(){document.querySelectorAll('[data-state-kind]').forEach(b=>{b.onclick=()=>toggleEntity(b.dataset.stateKind,b.dataset.stateId,b.dataset.stateKind==='coupons'?b.dataset.enabled!=='true':b.textContent.trim()!=='Active',b)})}
const stateProductRender=renderProductsBase;renderProductsBase=function(){stateProductRender();document.querySelectorAll('#productList .admin-product-state').forEach((b,i)=>{const x=products[i];if(!x)return;b.outerHTML=`<button type="button" class="admin-product-state state-toggle ${x.active?'is-active':'is-inactive'}" data-state-kind="products" data-state-id="${esc(x.id)}">${x.active?'Active':'Inactive'}</button>`});bindStateButtons()};

const statePickupRender=finalRenderPickups;finalRenderPickups=function(){statePickupRender();document.querySelectorAll('#pickupList .pickup-state').forEach((b,i)=>{const x=pickups[i];if(!x)return;b.outerHTML=`<button type="button" class="pickup-state state-toggle ${x.active?'active is-active':'inactive is-inactive'}" data-state-kind="pickup-locations" data-state-id="${esc(x._id)}">${x.active?'Active':'Inactive'}</button>`});bindStateButtons()};renderPickups=finalRenderPickups;
const couponFormOriginal=couponForm;couponForm=function(code){couponFormOriginal(code);const form=$('#cf'),submit=form.onsubmit;form.onsubmit=async e=>{try{await submit(e);adminToast(code?'Coupon updated successfully':'Coupon created successfully')}catch(err){adminToast(err.message,'error')}}};
let activityType='',activityQuery='';const activityRenderBase=renderEvents;renderEvents=function(){const all=analytics.events||[],q=activityQuery.toLowerCase();analytics.events=all.filter(e=>(!activityType||e.type===activityType)&&(!q||[e.type,e.metadata?.gateway,e.reason,e.name,e.mobile,e.productId,e.legacyProductId,e.orderId].join(' ').toLowerCase().includes(q)));activityRenderBase();analytics.events=all};
$('#activityTypeFilter').onchange=e=>{activityType=e.target.value;renderEvents()};$('#activitySearch').oninput=debounce(e=>{activityQuery=e.target.value;renderEvents()},220);
function applyInactiveVisibility(){[['productInactiveFilter','#productList'],['pickupInactiveFilter','#pickupList']].forEach(([id,root])=>{const showInactive=Boolean($('#'+id)?.checked);document.querySelectorAll(root+' article').forEach(card=>{const inactive=card.dataset.active==='false'||card.querySelector('.is-inactive,.state-off,.inactive');card.hidden=!showInactive&&Boolean(inactive);card.style.display=card.hidden?'none':''})})}['productInactiveFilter','pickupInactiveFilter'].forEach(id=>{$('#'+id).onchange=applyInactiveVisibility});const bindStateButtonsBase=bindStateButtons;bindStateButtons=function(){bindStateButtonsBase();applyInactiveVisibility()};
$('#deleteSelectedEvents').onclick=async()=>{const ids=[...document.querySelectorAll('.event-select:checked')].map(x=>x.value);if(!ids.length||!confirm(`Delete ${ids.length} records?`))return;try{const d=await api('/admin/events/bulk-delete',json('POST',{ids}));analytics.events=(analytics.events||[]).filter(e=>!ids.includes(String(e.id)));renderEvents();$('#selectAllEvents').checked=false;adminToast(`${d.deleted||ids.length} activity records deleted`)}catch(e){adminToast(e.message,'error')}};

function activityLabel(type){return type==='checkout_abandoned'?'Checkout abandoned':type==='payment_failed'?'Payment failed':type==='payment_received'?'Payment received':type==='cod_order_created'?'COD order created':type==='order_created'?'Order created':type==='payment_successful'?'Payment received':type}
window.activityDetails=function(id){const e=activityRecordCache.get(String(id))||(analytics.events||[]).find(x=>activityRecordId(x)===String(id));if(!e){adminToast('Activity record not available. Please reopen Customer Activity.','error');return;}const ids=[...(e.metadata?.productIds||[]),e.legacyProductId,e.productId].filter(Boolean);const names=(e.metadata?.productNames||[]).filter(Boolean);show(`<h2>Activity details</h2><div class="detail-grid"><section>${kv('Type',activityLabel(e.type))}${kv('Time',StoreTime.format(e.at,'timestamp'))}${kv('Name',e.name||'Not available')}${kv('Mobile',e.mobile||'Not available')}</section><section>${kv('Gateway',e.metadata?.gateway||'Not available')}${kv('Order',e.orderId||'Not available')}${kv('Reason',e.reason||'Not available')}${kv('Payment status',e.metadata?.paymentStatus||'Not available')}${kv('Amount',e.metadata?.grandTotal!=null?`${shopMoney(e.metadata.grandTotal,e.metadata.currency)}`:'Not available')}${kv('Products',e.metadata?.products?.length?e.metadata.products.map(x=>`${x.name} × ${x.quantity}`).join(', '):(names.length?names.join(', '):(ids.join(', ')||'Not available')))}</section></div>`)};
renderEvents=function(){const all=(analytics.events||[]).filter(e=>['checkout_abandoned','payment_failed','payment_successful','payment_received','cod_order_created','order_created'].includes(e.type)),q=activityQuery.toLowerCase(),view=all.filter(e=>(!activityType||e.type===activityType)&&(!q||[e.type,e.metadata?.gateway,e.reason,e.name,e.mobile,e.productId,e.legacyProductId,e.orderId,...(e.metadata?.productNames||[]),...(e.metadata?.productIds||[])].join(' ').toLowerCase().includes(q)));$('#eventsBody').innerHTML=view.map(e=>`<tr><td data-label="Select"><input class="event-select" aria-label="Select activity" type="checkbox" value="${esc(e.id)}"></td><td data-label="Time">${StoreTime.format(e.at,'timestamp')}</td><td data-label="Type"><span class="activity-type ${e.type}">${esc(activityLabel(e.type))}</span>${e.metadata?.gateway?`<small class="activity-gateway">${esc(e.metadata.gateway)}</small>`:''}</td><td data-label="Customer"><b>${esc(e.name||'Anonymous')}</b><small>${esc(e.mobile||'')}</small></td><td data-label="Mobile">${esc(e.mobile||'')}</td><td data-label="Product / Order">${(()=>{const ps=e.metadata?.products||[],names=e.metadata?.productNames||[];if(ps.length)return esc(ps[0].name)+(ps.length>1?` <b class="activity-more">+${ps.length-1}</b>`:'');return esc(names[0]||e.productId||e.legacyProductId||e.orderId||'')+(names.length>1?` <b class="activity-more">+${names.length-1}</b>`:'')})()}</td><td data-label="Reason">${esc(e.reason||'')}</td><td data-label="Action"><div class="row-actions activity-actions"><button class="table-action" onclick="activityDetails('${esc(e.id)}')">Details</button><button class="table-delete" onclick="deleteEvent('${esc(e.id)}')">Delete</button></div></td></tr>`).join('')||'<tr><td colspan="8" class="admin-empty">No customer payment or checkout activity.</td></tr>';const boxes=[...document.querySelectorAll('#eventsBody .event-select')],allBox=$('#selectAllEvents');function syncActivitySelection(){const selected=boxes.filter(x=>x.checked).length;$('#deleteSelectedEvents').disabled=selected===0;allBox.checked=boxes.length>0&&selected===boxes.length;allBox.indeterminate=selected>0&&selected<boxes.length;allBox.disabled=boxes.length===0}boxes.forEach(x=>x.onchange=syncActivitySelection);allBox.onchange=()=>{boxes.forEach(x=>x.checked=allBox.checked);syncActivitySelection()};syncActivitySelection()};
function activateStatsFilter(kind){const ordersButton=adminTabButton('orders'),productsButton=adminTabButton('products');if(kind==='products'){activateAdminTab(productsButton);return}const direct=['coupons','pickup','settings','inventory','leads'];if(direct.includes(kind)){activateAdminTab(adminTabButton(kind));return}activateAdminTab(ordersButton);const value=kind==='pending'?'Pending':kind==='delivered'?'Delivered':'';const filter=$('#statusFilter');if(value==='Pending'&&!filter.querySelector('option[value="Pending"]'))filter.insertAdjacentHTML('beforeend','<option value="Pending">Pending orders</option>');filter.value=value;setOrdersContext(value);loadOrdersSmart(1)}
function setOrdersContext(status=''){const title=$('#ordersSectionTitle'),desc=$('#ordersSectionDescription');if(!title||!desc)return;if(status==='Pending'){title.textContent='Pending orders';desc.textContent='Orders not yet Delivered, Handed Over, Cancelled/Rejected or Returned.'}else if(status==='Delivered'){title.textContent='Delivered orders';desc.textContent='Completed orders filtered by Delivered status.'}else{title.textContent='Orders';desc.textContent='Edit orders, confirm fulfilment and download invoices.'}}
function renderDashboardStats(){const root=$('#stats');if(!root)return;const value=(key,format=v=>v)=>overviewReady.has(key)?format(overviewValues[key]):null;const cards=[['orders','Orders',value('orders'),'All orders'],['revenue','Revenue',value('revenue',v=>shopMoney(v,'')),'All recorded order value'],['pending','Pending',value('pending'),'Open fulfilment queue'],['delivered','Delivered',value('delivered'),'Completed orders'],['products','Products',value('products'),'Manage catalogue'],['coupons','Coupons',value('coupons'),'Manage offers'],['pickup','Pickup',value('pickup'),'Manage locations'],['settings','Settings','Manage','Store controls'],['inventory','Inventory',value('inventory'),'Stock activity'],['leads','Activity',value('leads'),'Customer events']];root.innerHTML=cards.map(([kind,label,v,hint])=>`<button type="button" class="stat overview-stat ${v===null?'stat-loading':''}" data-stat-kind="${kind}"><span class="stat-icon">${kind==='orders'?'▤':kind==='revenue'?'¤':kind==='pending'?'◷':kind==='delivered'?'✓':'□'}</span><span class="stat-copy"><small>${label}</small>${v===null?'<span class="stat-card-loader" aria-label="Loading '+label+'"></span>':`<b>${v}</b>`}<em>${v===null?'Loading data...':hint}</em></span><span class="stat-arrow">›</span></button>`).join('');bindStatsCards()}
const overviewReady=new Set(['settings']);
const overviewValues={};
let overviewSummaryPromise=null;
async function loadOverviewSummary({force=false}={}){
  if(overviewSummaryPromise)return overviewSummaryPromise;
  overviewSummaryPromise=(async()=>{
    const summary=await api('/admin/analytics?includeEvents=false');
    analytics={...analytics,...summary,events:analytics.events||[]};
    applyOverviewSummary(summary);
    return summary;
  })().catch(error=>{
    console.error('Overview summary failed',error);
    throw error;
  }).finally(()=>{overviewSummaryPromise=null});
  return overviewSummaryPromise;
}
function applyOverviewSummary(d){Object.assign(overviewValues,{orders:d.orders||0,revenue:d.revenue||0,pending:d.pending||0,delivered:d.delivered||0,products:d.products||0,coupons:d.coupons||0,pickup:d.pickups||0,inventory:d.inventory||0,leads:d.activity||0});['orders','revenue','pending','delivered','products','coupons','pickup','inventory','leads'].forEach(x=>overviewReady.add(x));renderDashboardStats()}
function refreshOverviewCard(kind,value){overviewValues[kind]=Number(value)||0;overviewReady.add(kind);renderDashboardStats()}

function bindStatsCards(){const kinds=['orders','revenue','pending','delivered','products','coupons','pickup','settings','inventory','leads'];document.querySelectorAll('#stats .stat').forEach((card,i)=>{const kind=card.dataset.statKind||kinds[i];card.tabIndex=0;card.setAttribute('role','button');card.onclick=()=>activateStatsFilter(kind);card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click()}}})}
const renderStatsBase=render;render=function(){renderStatsBase();bindStatsCards()};
function initOverviewToggle(){const box=$('#adminOverview'),button=$('#overviewToggle');if(!box||!button)return;const apply=collapsed=>{box.classList.toggle('is-collapsed',collapsed);button.setAttribute('aria-expanded',String(!collapsed));button.querySelector('span').textContent=collapsed?'Show overview':'Hide overview';button.querySelector('b').textContent =
    collapsed
       ? '⊞'
       : '⊟';
	sessionStorage.setItem('adminOverviewCollapsed',String(collapsed))};button.onclick=()=>apply(!box.classList.contains('is-collapsed'));apply(sessionStorage.getItem('adminOverviewCollapsed')!=='false')}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initOverviewToggle);else initOverviewToggle();
/* Ensure these final renderers are used after all original declarations. */
load().catch(e=>show(`<h2>Admin error</h2><p>${esc(e.message)}</p>`));

/* FINAL WORKING SETTINGS DATA ACTIONS */
const gatewayToolNames={razorpay:'Razorpay',cashfree:'Cashfree',stripe:'Stripe',paypal:'PayPal',square:'Square'};
const countryCurrencies={IN:'INR',US:'USD',GB:'GBP',AU:'AUD',CA:'CAD',DE:'EUR',DK:'DKK',AE:'AED',CH:'CHF',CZ:'CZK',ES:'EUR',FR:'EUR',HK:'HKD',IE:'EUR',JP:'JPY',NO:'NOK',NZ:'NZD',PL:'PLN',SE:'SEK',SG:'SGD'};
function gatewayPairSupported(name,country,currency){
 if(name==='cashfree'||name==='razorpay')return country==='IN'&&currency==='INR';
 if(name==='square')return ['US','GB','CA','AU','JP','IE','FR','ES'].includes(country)&&countryCurrencies[country]===currency;
 if(name==='paypal')return ['USD','GBP','EUR','CAD','AUD','NZD','SGD','HKD','CHF','SEK','NOK','DKK','PLN','CZK','JPY'].includes(currency);
 return true;
}
function workingPaymentGatewayTools(){
 const f=$('#settingsForm');
 if(!f||f.querySelector('#workingPaymentGatewayTools'))return;
 const bar=f.querySelector('.settings-savebar');
 const countryField=f.querySelector('#set_sellerCountry');
 const currencyField=f.querySelector('#set_defaultCurrency');
 if (!countryField || !currencyField) return;
 const savedCountry=/^[A-Z]{2}$/.test(settings.paymentCountry||'')?settings.paymentCountry:'IN';
 const priorCurrency=settings.defaultCurrency||countryCurrencies[savedCountry];
 const display=new Intl.DisplayNames(['en'],{type:'region'}),codes=['IN','US',...Object.keys(countryCurrencies).filter(c=>c!=='IN'&&c!=='US').sort((a,b)=>display.of(a).localeCompare(display.of(b)))];
 if(!codes.includes(savedCountry))codes.push(savedCountry);
 const country=document.createElement('select'),currency=document.createElement('select');country.id='set_sellerCountry';currency.id='set_defaultCurrency';country.required=currency.required=true;
 codes.forEach(c=>country.add(new Option(display.of(c),c)));country.value=savedCountry;
 countryField.replaceWith(country);window.StoreDateAdmin.settings(f,bar,country,settings);currencyField.replaceWith(currency);
 f.insertAdjacentHTML('beforeend',`<section class="settings-card" id="workingPaymentGatewayTools"><div class="settings-card-head"><span>Payment gateway tools</span><small>Choose the gateways for this store. Server credentials are still required.</small></div><div class="check-grid settings-option-grid">${Object.entries(gatewayToolNames).map(([n,label])=>`<label class="settings-option-card"><input data-setting="${n}Enabled" type="checkbox" ${settings[n+'Enabled']===true?'checked':''}><span class="settings-option-copy"><strong>${label}</strong><small id="gateway-eligibility-${n}" class="settings-option-help gateway-status-info"></small></span></label>`).join('')}</div></section><section class="settings-card"><div class="settings-card-head"><span>Checkout options</span><small>Manage checkout fields</small></div><div class="check-grid settings-option-grid"><label class="settings-option-card"><input data-setting="checkoutShowState" type="checkbox" ${settings.checkoutShowState?'checked':''}><span class="settings-option-copy"><strong>State / Province / Region</strong><small class="settings-option-help">Show this field at checkout.</small></span></label><label class="settings-option-card"><input data-setting="checkoutShowCity" type="checkbox" ${settings.checkoutShowCity?'checked':''}><span class="settings-option-copy"><strong>City</strong><small class="settings-option-help">Show this field at checkout.</small></span></label></div><div class="settings-info-box" role="note"><span class="settings-info-icon" aria-hidden="true">i</span><span>Required address data may still be resolved securely from the postal code for delivery or tax.</span></div></section>`);
 const gatewayLabel=document.createElement('label');gatewayLabel.textContent='Preferred gateway';const preferred=document.createElement('select');preferred.id='set_defaultPaymentGateway';for(const [key,label] of Object.entries(gatewayToolNames))preferred.add(new Option(label,key));preferred.value=settings.defaultPaymentGateway||'cashfree';gatewayLabel.append(preferred);f.querySelector('#workingPaymentGatewayTools').append(gatewayLabel);


 const other=f.querySelector('#set_sellerOtherTaxRegistrationId')?.closest('.field');if(other?.querySelector('label'))other.querySelector('label').textContent='Other-country tax registration ID (optional)';
 const reg=f.querySelector('#set_sellerBusinessRegistrationId')?.closest('.field')?.querySelector('label');if(reg)reg.textContent='Business registration number (optional)';
 const panel=document.createElement('section');panel.className='settings-card';panel.innerHTML=`<div class="settings-card-head"><span>Invoice settings</span><small>Tax registration for UK / US is managed in Payments → Currency. The PDF uses the original order currency and tax.</small></div><div class="check-grid settings-option-grid"><label class="settings-option-card"><input id="set_invoiceExternalIssuance" type="checkbox" ${settings.invoiceExternalIssuance?'checked':''}><span class="settings-option-copy"><strong>Use external statutory invoicing</strong><small class="settings-option-help">Turn this on when invoices are issued by an external accounting or invoicing system. This website will not issue its own invoice PDF.</small></span></label><label id="panOption" class="settings-option-card"><input id="set_invoiceShowPan" type="checkbox" ${settings.invoiceShowPan?'checked':''}><span class="settings-option-copy"><strong>Print PAN on India invoices</strong><small class="settings-option-help">Show the seller PAN on invoice PDFs issued for India orders.</small></span></label></div><label>Document type<select id="set_invoiceDocumentMode"><option value="auto">Automatic by seller country and recorded tax</option><option value="in-bill-of-supply">India: Bill of Supply (eligible zero-tax sales only)</option></select></label><p class="muted" id="invoiceHelp"></p>`;
 f.append(panel);
 const mode=panel.querySelector('#set_invoiceDocumentMode');mode.value=settings.invoiceDocumentMode||'auto';
 const regionTaxNote=document.createElement('p');regionTaxNote.className='muted';regionTaxNote.setAttribute('role','status');panel.append(regionTaxNote);
 const refreshInvoice=()=>{const india=country.value==='IN';const taxLabel=country.value==='US'?'Sales tax registration ID':country.value==='GB'?'VAT registration number':'';regionTaxNote.textContent=taxLabel?taxLabel+': manage in Payments → Currency → Tax profile. India GSTIN and PAN are not used here.':'';if(other)other.hidden=['IN','GB','US'].includes(country.value);const pan=f.querySelector('#set_sellerPAN')?.closest('.field');if(pan){pan.hidden=!india;pan.style.setProperty('display',india?'':'none','important');}panel.querySelector('#panOption').hidden=!india;mode.options[1].disabled=!india;if(!india)mode.value='auto';panel.querySelector('#invoiceHelp').textContent=india?'Invoice prefix: 1–4 characters, e.g. INV. Confirm GST setup and any IRN/QR obligation before issuing.':'Invoice prefix starts every new invoice number. For statutory reporting, confirm the local requirements before issuing.';};
 country.addEventListener('change',refreshInvoice);refreshInvoice();
 function refreshGateways(){for(const n of Object.keys(gatewayToolNames)){const input=f.querySelector(`[data-setting="${n}Enabled"]`),ok=gatewayPairSupported(n,country.value,currency.value);input.disabled=false;f.querySelector('#gateway-eligibility-'+n).textContent=ok?'Preference saved; runtime availability also requires valid credentials':'Preference can be saved; checkout will hide it when unavailable for '+currency.value;}}
 function setCurrency(keep){const mapped=countryCurrencies[country.value];const options=keep?[...new Set([priorCurrency,mapped].filter(Boolean))]:[mapped].filter(Boolean);currency.replaceChildren(...options.map(c=>new Option(c,c)));refreshGateways();}
 setCurrency(true);country.addEventListener('change',()=>{setCurrency(false);currency.classList.add('currency-highlight');currency.focus();});currency.addEventListener('change',refreshGateways);
}
function workingAdminDataTools(){const f=$('#toolsDatabaseContent');if(!f||f.querySelector('#workingDataTools'))return;f.insertAdjacentHTML('beforeend',`<section class="settings-card" id="workingDataTools"><div class="settings-card-head"><span>Database tools</span><small>Download every database field and safely ADD, UPDATE, DELETE or SKIP each Excel row.</small></div><div class="data-tool-grid"><button class="pill" type="button" id="workingBackup">Download Excel backup</button><button class="pill primary" type="button" id="workingImport">Bulk upload Excel</button><input id="workingExcelFile" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden><button class="pill danger" type="button" id="workingReset">Reset entire website</button></div><p id="workingDataStatus" class="muted"></p></section>`);
 const busy=(button,on,text)=>{button.disabled=on;button.classList.toggle('smart-action-loading',on);if(text)$('#workingDataStatus').textContent=text};
 $('#workingBackup').onclick=async()=>{const b=$('#workingBackup');busy(b,true,'Preparing Excel backup...');try{const r=await fetch('/admin/data/backup.xlsx');if(!r.ok)throw Error((await r.json()).message||'Backup failed');const blob=await r.blob(),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='backup.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);adminToast('Excel backup downloaded')}catch(e){adminToast(e.message,'error')}finally{busy(b,false,'')}};
 $('#workingImport').onclick=()=>$('#workingExcelFile').click();
 $('#workingExcelFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;const b=$('#workingImport'),fd=new FormData();fd.append('backup',file);busy(b,true,`Uploading ${file.name}...`);try{const preview=await api('/admin/data/import?dryRun=1',{method:'POST',body:fd});if(!confirm(`Validated: ${preview.result.added} add, ${preview.result.updated} update, ${preview.result.deleted} delete. Commit all changes atomically?`))return;const d=await api('/admin/data/import',{method:'POST',body:fd});const x=d.result;$('#workingDataStatus').textContent=`Completed: ${x.added} added, ${x.updated} updated, ${x.deleted} deleted, ${x.skipped} skipped. ${x.imagesDeleted||0} image object(s) deleted, ${x.imageCleanupFailed||0} image cleanup failure(s). ${x.errors.length} row error(s).`;adminToast('Excel database upload completed');adminLoaded.clear();await load()}catch(err){adminToast(err.message,'error');$('#workingDataStatus').textContent=err.message}finally{busy(b,false);e.target.value=''}};
 $('#workingReset').onclick=()=>{show(`<form id="workingResetForm"><h2>Reset entire website</h2><p class="reset-warning"><b>Permanent deletion:</b> Products, orders, coupons, customers, payments, inventory, activities, pickups, reviews, invoices, settings and wishlists will be deleted. This cannot be undone.</p>${field('workingResetPassword','Enter admin password','',false,'password',true)}<label class="reset-confirm"><input id="workingResetCheck" type="checkbox" required> I understand that all website data will be permanently deleted.</label><p id="workingResetError" class="coupon-error" hidden></p><button id="workingResetSubmit" class="pill danger" type="submit">Delete everything</button></form>`);const form=$('#workingResetForm');form.onsubmit=async e=>{e.preventDefault();const button=$('#workingResetSubmit'),error=$('#workingResetError');error.hidden=true;button.disabled=true;button.textContent='Deleting...';try{await api('/admin/data/reset',json('POST',{password:$('#workingResetPassword').value}));close();adminToast('Website data permanently reset');adminLoaded.clear();orders=[];products=[];coupons=[];pickups=[];logs=[];analytics={events:[]};await load()}catch(x){error.hidden=false;error.textContent=x.message;button.disabled=false;button.textContent='Delete everything'}}};
}
const workingSettingsBase=renderSettings;renderSettings=function(){workingSettingsBase();workingAdminDataTools();SettingsCards.mount($('#settingsForm'),settings);workingPaymentGatewayTools()};setTimeout(workingAdminDataTools,0);
/* Supabase product image workflow */
function validClientImage(file){return file&&['image/jpeg','image/png','image/webp'].includes(file.type)&&file.size>0&&file.size<=20*1024*1024}
function imagePreviewMarkup(file,label,index,group){const url=URL.createObjectURL(file);return `<div class="media-preview" data-group="${group}" data-index="${index}"><b>${esc(label)}</b><button type="button" class="media-preview-open" data-preview="${url}"><img src="${url}" alt="${esc(file.name)}"></button><small>${esc(file.name)}</small><button type="button" class="table-delete media-remove">Remove</button></div>`}
function openImageLightbox(urls,index=0,alts=[]){let at=index;document.querySelector('#imageLightbox .lightbox-close')?.click();document.body.insertAdjacentHTML('beforeend',`<div class="image-lightbox open" id="imageLightbox" role="dialog" aria-modal="true" aria-label="Product image preview" tabindex="-1"><button class="lightbox-close" aria-label="Close">×</button><button class="lightbox-nav lightbox-prev" aria-label="Previous">‹</button><img alt=""><button class="lightbox-nav lightbox-next" aria-label="Next">›</button><b class="lightbox-counter"></b></div>`);const box=$('#imageLightbox'),paint=()=>{box.querySelector('img').src=urls[at];box.querySelector('img').alt=alts[at]||'Product image';box.querySelector('.lightbox-counter').textContent=`${at+1} / ${urls.length}`},closeBox=()=>{box.remove();document.removeEventListener('keydown',keys);SitePopup.release(box)},keys=e=>{if(e.key==='ArrowLeft'){at=(at-1+urls.length)%urls.length;paint()}if(e.key==='ArrowRight'){at=(at+1)%urls.length;paint()}};box.querySelector('.lightbox-close').onclick=closeBox;box.querySelector('.lightbox-prev').onclick=()=>{at=(at-1+urls.length)%urls.length;paint()};box.querySelector('.lightbox-next').onclick=()=>{at=(at+1)%urls.length;paint()};box.onclick=e=>{if(e.target===box)closeBox()};document.addEventListener('keydown',keys);paint();SitePopup.open(box,closeBox,{focusTarget:box.querySelector('.lightbox-close')})}
window.openImageLightbox=openImageLightbox;
window.productForm=mongoId=>{const p=products.find(x=>String(x._id)===String(mongoId))||{},editing=Boolean(p._id),checks=[['active','Active'],['featured','Featured'],['buyNowEnabled','Buy Now'],['addToCartEnabled','Add to Cart'],['homeDeliveryAvailable','Home Delivery'],['selfPickupAvailable','Self Pickup'],['codAvailable','COD'],['freeShipping','Free Shipping']];show(`<form id="pf"><h2>${editing?'Edit':'Create'} Product</h2><div id="productFormMessage" class="notice" hidden></div><div class="form-grid">${[['sku','SKU'],['productCode','Product code'],['name','Name'],['category','Category'],['subCategory','Subcategory'],['price','Price'],['currency','Currency code (USD / GBP / INR)'],['stock','Initial stock'],['oldPrice','Old price'],['minOrderQty','Minimum quantity'],['maxOrderQty','Maximum quantity'],['badge','Badge'],['taxRate','Tax rate'],['hsnCode','HSN code'],['taxCode','TaxJar product tax code'],['weight','Weight']].map(([k,l])=>field('p_'+k,l,p[k]??(k==='id'?p.id||'':k==='stock'?0:''),false,['price','stock','oldPrice','minOrderQty','maxOrderQty','taxRate','weight'].includes(k)?'number':'text',!editing&&['name','price'].includes(k))).join('')}</div>${field('p_shortDescription','Short description',p.shortDescription||'',true)}${field('p_description','Description',p.description||'',true)}${field('p_tags','Tags, comma separated',(p.tags||[]).join(','))}${field('p_features','Features, one per line',(p.features||[]).join('\n'),true)}${field('p_specs','Specifications JSON',JSON.stringify(p.specs||{},null,2),true)}<section class="product-media-fields"><h3>Product images</h3>${editing?`<div class="edit-existing-images"><h4>Existing product images (${[p.primaryImage?.url||p.image,...(p.galleryDetailed||[]).map(x=>x.url)].filter(Boolean).length} / 4)</h4><div class="media-preview-grid">${[p.primaryImage?.url||p.image,...(p.galleryDetailed||[]).map(x=>x.url)].filter(Boolean).map((url,i)=>`<article class="media-preview"><b>${i===0?'Primary':`Gallery ${i}`}</b><button type="button" class="media-preview-open" data-preview="${esc(url)}"><img src="${esc(url)}" alt="${esc(p.name||'Product image')}" onerror="this.onerror=null;this.src='/images/product.svg'"></button>${i===0?'<small>Use replacement control below</small>':'<small>Delete from Product Images manager</small>'}</article>`).join('')}</div></div>`:''}${editing&&p.image?`<div class="existing-media"><b>Current primary</b><button type="button" class="media-preview-open" data-preview="${esc(p.image)}"><img src="${esc(p.image)}" alt="${esc(p.name)}"></button></div>`:''}<div class="field"><label>${editing?'Replace primary image':'Primary image *'}</label><input id="p_primaryImage" type="file" accept="image/jpeg,image/png,image/webp" ${editing?'':'required'}></div><div class="field"><label>Add gallery images (maximum 3, total maximum 4)</label><input id="p_galleryImages" type="file" multiple accept="image/jpeg,image/png,image/webp"></div>${field('p_imageAlt','Image alt text',p.name||'')}<div id="selectedMediaPreviews" class="media-preview-grid"></div></section><div class="check-grid">${checks.map(([k,l])=>`<label><input id="p_${k}" type="checkbox" ${p[k]!==false&&(p[k]===true||['active','buyNowEnabled','addToCartEnabled','homeDeliveryAvailable'].includes(k))?'checked':''}> ${l}</label>`).join('')}</div><button id="saveProduct" class="pill primary">Save Product</button></form>`);let primaryFile=null,galleryFiles=[];const draw=()=>{$('#selectedMediaPreviews').innerHTML=(primaryFile?[imagePreviewMarkup(primaryFile,'Primary',0,'primary')]:[]).concat(galleryFiles.map((f,i)=>imagePreviewMarkup(f,`Gallery ${i+1}`,i,'gallery'))).join('');document.querySelectorAll('.media-preview-open').forEach(b=>b.onclick=()=>openImageLightbox([b.dataset.preview],0));document.querySelectorAll('.media-remove').forEach(b=>b.onclick=()=>{const root=b.closest('.media-preview');if(root.dataset.group==='primary'){primaryFile=null;$('#p_primaryImage').value=''}else{galleryFiles.splice(+root.dataset.index,1);$('#p_galleryImages').value=''}draw()})};$('#p_primaryImage').onchange=e=>{const f=e.target.files[0];if(f&&!validClientImage(f)){e.target.value='';return adminToast('Primary image must be JPEG, PNG or WebP and 20 MB or smaller','error')}primaryFile=f||null;draw()};$('#p_galleryImages').onchange=e=>{const incoming=[...e.target.files],previous=[...galleryFiles],existingGallery=(p.galleryDetailed||[]).length,slots=Math.max(0,3-existingGallery);if(incoming.some(f=>!validClientImage(f))){const dt=new DataTransfer();previous.forEach(f=>dt.items.add(f));e.target.files=dt.files;return adminToast('Every gallery image must be JPEG, PNG or WebP and 20 MB or smaller','error')}const map=new Map(previous.map(f=>[`${f.name}:${f.size}:${f.lastModified}:${f.type}`,f]));incoming.forEach(f=>map.set(`${f.name}:${f.size}:${f.lastModified}:${f.type}`,f));const merged=[...map.values()];if(merged.length>slots){const dt=new DataTransfer();previous.forEach(f=>dt.items.add(f));e.target.files=dt.files;draw();return adminToast(`You can upload maximum ${slots} new gallery image(s). Existing images are preserved. Total maximum is 4 images.`,`error`)}galleryFiles=merged;const dt=new DataTransfer();galleryFiles.forEach(f=>dt.items.add(f));e.target.files=dt.files;draw()};document.querySelectorAll('.existing-media .media-preview-open').forEach(b=>b.onclick=()=>openImageLightbox([b.dataset.preview],0));let locked=false;$('#pf').onsubmit=async e=>{e.preventDefault();if(locked)return;const button=$('#saveProduct'),message=$('#productFormMessage');try{if(!editing&&!primaryFile)throw Error('Primary product image is required');locked=true;button.disabled=true;button.textContent='Saving...';const fd=new FormData();for(const k of ['sku','productCode','name','category','subCategory','price','stock','oldPrice','minOrderQty','maxOrderQty','badge','taxRate','hsnCode','taxCode','currency','weight','shortDescription','description','imageAlt'])fd.append(k,$('#p_'+k)?.value||'');checks.forEach(([k])=>fd.append(k,String($('#p_'+k).checked)));fd.append('tags',JSON.stringify($('#p_tags').value.split(',').map(x=>x.trim()).filter(Boolean)));fd.append('features',JSON.stringify($('#p_features').value.split('\n').map(x=>x.trim()).filter(Boolean)));fd.append('specs',JSON.stringify(JSON.parse($('#p_specs').value||'{}')));if(primaryFile)fd.append('primaryImage',primaryFile);galleryFiles.forEach(f=>fd.append('galleryImages',f));const d=await api(editing?'/admin/products/'+encodeURIComponent(p._id):'/admin/products',{method:editing?'PATCH':'POST',body:fd});swrInvalidate?.('public-products','local');if(editing)swrInvalidate?.('product:'+p.slug,'local');await loadProductPage(editing?productPager.page:1);close();adminToast(d.message)}catch(x){message.hidden=false;message.textContent=x.message;button.disabled=false;button.textContent='Save Product';locked=false}}};
window.mediaForm=id=>{const p=products.find(x=>x.id===id),images=[p.primaryImage,...(p.galleryDetailed||[])].filter(x=>x?.url),urls=images.map(x=>x.url),alts=images.map(x=>x.alt||p.name);show(`<h2>Product Images</h2><div class="media-preview-grid">${images.map((x,i)=>`<div class="media-preview"><b>${i===0?'Primary':`Gallery ${i}`}</b><button type="button" class="media-preview-open" data-index="${i}"><img src="${esc(x.url)}" alt="${esc(x.alt||p.name)}" onerror="this.onerror=null;this.src='/images/product.svg'"></button>${i?`<input value="${esc(x.alt||'')}" onchange="updateAlt('${id}','${x._id}',this.value)"><button class="table-delete" onclick="removeGallery('${id}','${x._id}')">Remove</button>`:''}</div>`).join('')}</div><form id="primaryUpload"><label>Replace primary image</label><input id="primaryFile" type="file" accept="image/jpeg,image/png,image/webp" required><button class="pill primary">Upload</button></form><form id="galleryUpload"><label>Add gallery images</label><input id="galleryFiles" type="file" multiple accept="image/jpeg,image/png,image/webp" required>${field('galleryAlt','Alt text',p.name)}<button class="pill primary">Upload Gallery</button></form>`);document.querySelectorAll('.media-preview-open').forEach(b=>b.onclick=()=>openImageLightbox(urls,+b.dataset.index,alts));const submit=async(form,route,fd)=>{const b=form.querySelector('button');b.disabled=true;try{await api(route,{method:'POST',body:fd});swrInvalidate?.('public-products','local');swrInvalidate?.('product:'+p.slug,'local');close();await loadProductPage(productPager.page);adminToast('Product images updated')}catch(e){adminToast(e.message,'error');b.disabled=false}};$('#primaryUpload').onsubmit=e=>{e.preventDefault();const f=$('#primaryFile').files[0];if(!validClientImage(f))return adminToast('Invalid image','error');const fd=new FormData();fd.append('image',f);fd.append('alt',p.name);submit(e.currentTarget,`/admin/products/${id}/image`,fd)};$('#galleryUpload').onsubmit=e=>{e.preventDefault();const fs=[...$('#galleryFiles').files];if(fs.some(f=>!validClientImage(f))||images.length+fs.length>4)return adminToast('Maximum 4 valid images, each up to 20 MB','error');const fd=new FormData();fs.forEach(f=>fd.append('images',f));fd.append('alt',$('#galleryAlt').value);submit(e.currentTarget,`/admin/products/${id}/gallery`,fd)}};
/* FINAL IMAGE QUEUE AND INDEPENDENT IMAGE MANAGER FIX */
const acmGalleryQueues=new WeakMap();
function acmFileKey(file){return `${file.name}:${file.size}:${file.lastModified}:${file.type}`}
function acmSetImageSelection(input,files){const transfer=new DataTransfer();files.forEach(file=>transfer.items.add(file));input.files=transfer.files;acmGalleryQueues.set(input,files)}
// Gallery queues are handled locally by each form so rejected selections never clear accepted files.

window.mediaForm=id=>{const p=products.find(x=>x.id===id);if(!p)return adminToast('Product not found','error');const primary=p.primaryImage?.url?p.primaryImage:null,gallery=p.galleryDetailed||[],images=[primary,...gallery].filter(Boolean),urls=images.map(x=>x.url),alts=images.map(x=>x.alt||p.name),remaining=Math.max(0,3-gallery.length);show(`<div class="image-manager"><div class="image-manager-head"><div><small>PRODUCT MEDIA</small><h2>${esc(p.name)}</h2><p>1 primary + maximum 3 gallery images. Total maximum 4.</p></div><span class="image-count">${images.length} / 4 images</span></div><section class="image-manager-section"><h3>Current images</h3><div class="media-preview-grid">${images.map((x,i)=>`<article class="media-preview image-manager-card"><span class="image-type ${i===0?'primary-type':'gallery-type'}">${i===0?'Primary':`Gallery ${i}`}</span><button type="button" class="media-preview-open" data-index="${i}"><img src="${esc(x.url)}" alt="${esc(x.alt||p.name)}" onerror="this.onerror=null;this.src='/images/product.svg'"></button>${i===0?'<small>Replace using the form below</small>':`<input class="image-alt-input" value="${esc(x.alt||'')}" aria-label="Gallery image alt text"><div class="image-card-actions"><button type="button" class="pill save-image-alt" data-image="${x._id}">Save alt</button><button type="button" class="table-delete remove-existing-gallery" data-image="${x._id}">Delete</button></div>`}</article>`).join('')}</div></section><div class="image-manager-forms"><form id="primaryUpload" class="image-upload-card"><h3>Replace primary</h3><p>Gallery images remain unchanged.</p><input id="primaryFile" type="file" accept="image/jpeg,image/png,image/webp" required><div id="managerPrimaryPreview" class="media-preview-grid compact"></div><div id="managerPrimaryStatus" class="compression-status"></div><button class="pill primary">Replace primary</button></form><form id="galleryUpload" class="image-upload-card"><h3>Add gallery images</h3><p>You can add ${remaining} more image(s). Select together or one by one.</p><input id="galleryFiles" data-product-id="${esc(id)}" data-existing-gallery="${gallery.length}" type="file" multiple accept="image/jpeg,image/png,image/webp" ${remaining?'required':'disabled'}>${field('galleryAlt','Alt text',p.name)}<div id="managerQueuedPreviews" class="media-preview-grid compact"></div><div id="managerGalleryStatus" class="compression-status"></div><button class="pill primary" ${remaining?'':'disabled'}>Upload gallery</button></form></div></div>`);
 document.querySelectorAll('.media-preview-open').forEach(button=>button.onclick=()=>openImageLightbox(urls,Number(button.dataset.index),alts));
 const primaryInput=$('#primaryFile'),primaryPreview=$('#managerPrimaryPreview'),primaryStatus=$('#managerPrimaryStatus'),galleryInput=$('#galleryFiles'),preview=$('#managerQueuedPreviews'),galleryStatus=$('#managerGalleryStatus');let compressedPrimary=null;
 const drawPrimary=()=>{primaryPreview.innerHTML=compressedPrimary?imagePreviewMarkup(compressedPrimary,'Primary',0,'manager-primary').replace('</small>',`</small><small>${Math.ceil(compressedPrimary.size/1024)} KB</small>`):'';primaryPreview.querySelector('.media-preview-open')?.addEventListener('click',e=>openImageLightbox([e.currentTarget.dataset.preview],0,[compressedPrimary.name]));primaryPreview.querySelector('.media-remove')?.addEventListener('click',()=>{compressedPrimary=null;primaryInput.value='';primaryStatus.textContent='';drawPrimary()})};
 primaryInput.onchange=async()=>{const raw=primaryInput.files[0];compressedPrimary=null;primaryPreview.innerHTML='';primaryStatus.textContent='';if(!raw)return;if(!validClientImage(raw)){primaryInput.value='';return adminToast('Select a JPEG, PNG or WebP image up to 20 MB','error')}try{primaryStatus.textContent='Optimizing image...';compressedPrimary=await compressProductImage(raw);const transfer=new DataTransfer();transfer.items.add(compressedPrimary);primaryInput.files=transfer.files;drawPrimary();primaryStatus.textContent=`Ready to upload: ${Math.ceil(compressedPrimary.size/1024)} KB`}catch(e){primaryInput.value='';primaryStatus.textContent='';adminToast(e.message,'error')}};
 const drawQueued=()=>{const queued=acmGalleryQueues.get(galleryInput)||[];preview.innerHTML=queued.map((file,index)=>imagePreviewMarkup(file,`New gallery ${index+1}`,index,'manager-gallery').replace('</small>',`</small><small>${Math.ceil(file.size/1024)} KB</small>`)).join('');preview.querySelectorAll('.media-preview-open').forEach(button=>button.onclick=()=>openImageLightbox([button.dataset.preview],0));preview.querySelectorAll('.media-remove').forEach(button=>button.onclick=()=>{const files=[...(acmGalleryQueues.get(galleryInput)||[])];files.splice(Number(button.closest('.media-preview').dataset.index),1);acmSetImageSelection(galleryInput,files);galleryStatus.textContent=files.length?`${files.length} image(s) ready. Every image is 200 KB or smaller.`:'';drawQueued()})};
 galleryInput.onchange=async()=>{const incoming=[...galleryInput.files],previous=[...(acmGalleryQueues.get(galleryInput)||[])];if(!incoming.length){drawQueued();return}if(incoming.some(file=>!validClientImage(file))){acmSetImageSelection(galleryInput,previous);drawQueued();return adminToast('Every gallery image must be JPEG, PNG or WebP and 20 MB or smaller','error')}const rawMap=new Map(previous.map(file=>[acmFileKey(file),file]));incoming.forEach(file=>rawMap.set(acmFileKey(file),file));if(rawMap.size>remaining){acmSetImageSelection(galleryInput,previous);drawQueued();return adminToast(`You can select only ${remaining} more gallery image(s)`,'error')}try{galleryInput.disabled=true;galleryStatus.textContent='Optimizing images...';const compressed=[];for(const file of rawMap.values())compressed.push(previous.includes(file)?file:await compressProductImage(file));acmSetImageSelection(galleryInput,compressed);drawQueued();galleryStatus.textContent=`${compressed.length} image(s) ready. Every image is 200 KB or smaller.`}catch(e){acmSetImageSelection(galleryInput,previous);drawQueued();galleryStatus.textContent=previous.length?`${previous.length} image(s) ready. Every image is 200 KB or smaller.`:'';adminToast(e.message,'error')}finally{galleryInput.disabled=!remaining}};
 const submit=async(form,route,fd,success)=>{const b=form.querySelector('button[type="submit"],button.pill.primary');b.disabled=true;b.textContent='Uploading...';try{await api(route,{method:'POST',body:fd});swrInvalidate?.('public-products','local');swrInvalidate?.('product:'+p.slug,'local');await loadProductPage(productPager.page);adminToast(success);mediaForm(id)}catch(e){adminToast(e.message,'error');b.disabled=false;b.textContent=form.id==='primaryUpload'?'Replace primary':'Upload gallery'}};
 $('#primaryUpload').onsubmit=e=>{e.preventDefault();if(!compressedPrimary||compressedPrimary.size>PRODUCT_IMAGE_TARGET)return adminToast('Select an image that can be compressed to 200 KB or smaller','error');const fd=new FormData();fd.append('image',compressedPrimary);fd.append('alt',p.name);submit(e.currentTarget,`/admin/products/${id}/image`,fd,'Primary image replaced')};
 $('#galleryUpload').onsubmit=e=>{e.preventDefault();const fs=[...(acmGalleryQueues.get(galleryInput)||[])];if(!fs.length)return adminToast('Select at least one gallery image','error');if(fs.some(file=>file.size>PRODUCT_IMAGE_TARGET)||1+gallery.length+fs.length>4)return adminToast('A product can have only 1 primary and maximum 3 gallery images, each 200 KB or smaller','error');const fd=new FormData();fs.forEach(file=>fd.append('images',file));fd.append('alt',$('#galleryAlt').value);submit(e.currentTarget,`/admin/products/${id}/gallery`,fd,'Gallery images uploaded')};
 document.querySelectorAll('.save-image-alt').forEach(button=>button.onclick=async()=>{const input=button.closest('.media-preview').querySelector('.image-alt-input');button.disabled=true;try{await api(`/admin/products/${id}/gallery/${button.dataset.image}`,json('PATCH',{alt:input.value}));adminToast('Alt text updated')}catch(e){adminToast(e.message,'error')}finally{button.disabled=false}});
 document.querySelectorAll('.remove-existing-gallery').forEach(button=>button.onclick=async()=>{if(!confirm('Delete this gallery image?'))return;button.disabled=true;try{await api(`/admin/products/${id}/gallery/${button.dataset.image}`,{method:'DELETE'});swrInvalidate?.('public-products','local');swrInvalidate?.('product:'+p.slug,'local');await loadProductPage(productPager.page);adminToast('Gallery image deleted');mediaForm(id)}catch(e){adminToast(e.message,'error');button.disabled=false}})
};
/* Final scoped overview synchronization and page-size preference */

$('#orderPageSize').value=String(orderPager.limit);
$('#orderPageSize').onchange=e=>{orderPager.limit=Number(e.target.value);localStorage.setItem(ORDER_PAGE_SIZE_KEY,String(orderPager.limit));loadOrdersSmart(1)};
const showRevenueProducts=()=>{const rows=analytics.revenueProducts||[];show(`<div class="modal-title-row"><div><small>PRODUCT EARNINGS</small><h2>Revenue by product</h2></div><b>${shopMoney(Number(analytics.revenue||0),'')}</b></div><div class="tablewrap"><table><thead><tr><th>Product</th><th>Units</th><th>Paid</th><th>Unpaid</th><th>Total</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.name||x._id||'Unknown product')}</td><td>${Number(x.qty||0)}</td><td>${shopMoney(Number(x.paidRevenue||0),'')}</td><td>${shopMoney(Number(x.unpaidRevenue||0),'')}</td><td>${shopMoney(Number(x.revenue||0),'')}</td></tr>`).join('')||'<tr><td colspan="5" class="admin-empty">No product earnings.</td></tr>'}</tbody></table></div>`)};
const activateStatsFilterBase=activateStatsFilter;activateStatsFilter=kind=>kind==='revenue'?showRevenueProducts():activateStatsFilterBase(kind);
/* Scoped simplified product editor: specifications + unified images */
const PRODUCT_IMAGE_TARGET=200000;
const specHints=['Color','Size','Material','Weight','Dimensions','Brand','Model','Compatibility','Warranty','Country of Origin'];
async function compressProductImage(file){
 if(file.size<=PRODUCT_IMAGE_TARGET)return file;
 const bitmap=await createImageBitmap(file);let scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
 for(let attempt=0;attempt<9;attempt++){
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d',{alpha:true}).drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.86,.76,.66,.56,.46,.36]){const blob=await new Promise(r=>canvas.toBlob(r,'image/webp',quality));if(blob&&blob.size<=PRODUCT_IMAGE_TARGET){bitmap.close?.();return new File([blob],file.name.replace(/\.[^.]+$/,'.webp'),{type:'image/webp',lastModified:Date.now()})}}
  scale*=.82;
 }
 bitmap.close?.();throw new Error(`${file.name} could not be compressed below 200 KB`);
}
function specRowsHtml(specs={}){const rows=Object.entries(specs);if(!rows.length)rows.push(['','']);return rows.slice(0,15).map(([k,v])=>`<div class="spec-row"><input class="spec-key" maxlength="60" placeholder="Specification (e.g. Color)" value="${esc(k)}"><input class="spec-value" maxlength="200" placeholder="Value" value="${esc(v)}"><button type="button" class="table-delete remove-spec">Remove</button></div>`).join('')}
function readSpecRows(){const out={};document.querySelectorAll('#specRows .spec-row').forEach(r=>{const k=r.querySelector('.spec-key').value.trim(),v=r.querySelector('.spec-value').value.trim();if(k&&v)out[k]=v});return out}
function bindSpecBuilder(){
 const root=$('#specRows'),add=(k='',v='')=>{if(root.children.length>=15)return adminToast('Maximum 15 specifications allowed','error');root.insertAdjacentHTML('beforeend',specRowsHtml({[k]:v}));bindRemovers()};
 const bindRemovers=()=>root.querySelectorAll('.remove-spec').forEach(b=>b.onclick=()=>{if(root.children.length===1){b.parentElement.querySelectorAll('input').forEach(i=>i.value='')}else b.parentElement.remove()});
 $('#addSpec').onclick=()=>add();document.querySelectorAll('.spec-suggestion').forEach(b=>b.onclick=()=>add(b.dataset.key,''));bindRemovers();
}
window.productForm=mongoId=>{
 const p=products.find(x=>String(x._id)===String(mongoId))||{},editing=Boolean(p._id),checks=[['active','Active'],['featured','Featured'],['buyNowEnabled','Buy Now'],['addToCartEnabled','Add to Cart'],['homeDeliveryAvailable','Home Delivery'],['selfPickupAvailable','Self Pickup'],['codAvailable','COD'],['freeShipping','Free Shipping']];
 const existing=[...(p.image?[{url:p.image,alt:p.primaryImage?.alt||p.name,primary:true}]:[]),...(p.galleryDetailed||[]).map(x=>({...x,primary:false}))];
 show(`<form id="pf" class="product-editor"><h2>${editing?'Edit':'Add'} Product</h2><div id="productFormMessage" class="notice" hidden></div>
 <section class="product-editor-section"><h3>Basic information</h3><div class="form-grid">${[['sku','SKU'],['productCode','Product code'],['name','Name'],['category','Category'],['subCategory','Subcategory'],['price','Price'],['currency','Currency code (USD / GBP / INR)'],['stock','Initial stock'],['oldPrice','Old price'],['minOrderQty','Minimum quantity'],['maxOrderQty','Maximum quantity'],['badge','Badge'],['taxRate','Tax rate'],['hsnCode','HSN code'],['taxCode','TaxJar product tax code'],['weight','Weight']].map(([k,l])=>field('p_'+k,l,p[k]??(k==='id'?p.id||'':k==='stock'?0:''),false,['price','stock','oldPrice','minOrderQty','maxOrderQty','taxRate','weight'].includes(k)?'number':'text',!editing&&['name','price'].includes(k))).join('')}</div></section>
 <section class="product-editor-section"><h3>Product details</h3>${field('p_shortDescription','Short description',p.shortDescription||'',true)}${field('p_description','Description',p.description||'',true)}${field('p_tags','Tags, comma separated',(p.tags||[]).join(', '))}${field('p_features','Features, one per line',(p.features||[]).join('\n'),true)}</section>
 <section class="product-editor-section"><h3>Specifications <small>(maximum 15)</small></h3><div class="spec-suggestions">${specHints.map(x=>`<button type="button" class="spec-suggestion" data-key="${x}">+ ${x}</button>`).join('')}</div><div id="specRows" class="spec-builder">${specRowsHtml(p.specs||{})}</div><button id="addSpec" type="button" class="pill">+ Add specification</button></section>
 <section class="product-editor-section product-image-picker"><h3>Product images</h3><p class="image-help">Select up to 4 images together. Click any preview to make it primary. Images larger than 200 KB are compressed in your browser before upload.</p><input id="productImages" type="file" multiple accept="image/jpeg,image/png,image/webp"><div id="compressionStatus" class="compression-status"></div><div id="imagePreviews" class="media-preview-grid">${existing.map((x,i)=>`<div class="media-preview ${x.primary?'is-primary':''}" data-existing-index="${i}"><img src="${esc(x.url)}" alt="${esc(x.alt||p.name||'Product image')}">${x.primary?'<span class="primary-tick">✓</span>':''}${!x.primary&&editing&&x._id?`<button type="button" class="pill make-existing-primary" data-image="${x._id}">Make primary</button>`:''}</div>`).join('')}</div>${field('p_imageAlt','Image alt text',p.primaryImage?.alt||p.name||'')}<p class="image-help">Alt text is retained because it improves accessibility for screen-reader users and provides useful image context.</p></section>
 <section class="product-editor-section"><h3>Availability</h3><div class="check-grid">${checks.map(([k,l])=>`<label><input id="p_${k}" type="checkbox" ${p[k]!==false&&(p[k]===true||['active','buyNowEnabled','addToCartEnabled','homeDeliveryAvailable'].includes(k))?'checked':''}> ${l}</label>`).join('')}</div></section><div class="product-editor-actions"><button id="saveProduct" class="pill primary">Save Product</button></div></form>`);
 bindSpecBuilder();
 let selected=[],primaryIndex=0;const input=$('#productImages'),preview=$('#imagePreviews'),status=$('#compressionStatus');
 input.onchange=async()=>{try{const raw=[...input.files];const allowed=Math.max(0,4-existing.length);if(raw.length>4||editing&&raw.length>allowed)throw new Error(editing?`You can add only ${allowed} more image(s). Remove existing images from Manage Images first if needed.`:'Maximum 4 images allowed');status.textContent='Optimizing images...';selected=[];for(const f of raw){if(!/^image\/(jpeg|png|webp)$/.test(f.type))throw new Error('Only JPEG, PNG and WebP images are allowed');selected.push(await compressProductImage(f))}primaryIndex=0;renderSelected();status.textContent=selected.length?`${selected.length} image(s) ready. Every image is 200 KB or smaller.`:''}catch(e){selected=[];input.value='';status.textContent='';adminToast(e.message,'error')}};
 function renderSelected(){preview.querySelectorAll('[data-new]').forEach(x=>x.remove());selected.forEach((f,i)=>{const u=URL.createObjectURL(f);preview.insertAdjacentHTML('beforeend',`<button type="button" class="media-preview ${i===primaryIndex?'is-primary':''}" data-new="${i}"><img src="${u}" alt="Selected product image">${i===primaryIndex?'<span class="primary-tick">✓</span>':''}<small>${Math.ceil(f.size/1024)} KB</small></button>`)});preview.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>{primaryIndex=Number(b.dataset.new);renderSelected()})}
 document.querySelectorAll('.make-existing-primary').forEach(b=>b.onclick=async()=>{try{b.disabled=true;await api(`/admin/products/${p.id}/gallery/${b.dataset.image}/primary`,{method:'POST'});adminToast('Primary image changed');await loadProductPage(productPager.page);productForm(p._id)}catch(e){adminToast(e.message,'error');b.disabled=false}});
 let locked=false;$('#pf').onsubmit=async e=>{e.preventDefault();if(locked)return;const button=$('#saveProduct'),message=$('#productFormMessage');try{locked=true;button.disabled=true;button.textContent='Saving...';const fd=new FormData();['sku','productCode','name','category','subCategory','price','stock','oldPrice','minOrderQty','maxOrderQty','badge','taxRate','hsnCode','taxCode','currency','weight','shortDescription','description','imageAlt'].forEach(k=>fd.append(k,$('#p_'+k)?.value||''));checks.forEach(([k])=>fd.append(k,String($('#p_'+k).checked)));fd.append('tags',JSON.stringify($('#p_tags').value.split(',').map(x=>x.trim()).filter(Boolean)));fd.append('features',JSON.stringify($('#p_features').value.split('\n').map(x=>x.trim()).filter(Boolean)));fd.append('specs',JSON.stringify(readSpecRows()));if(selected.length){fd.append('primaryImage',selected[primaryIndex]);selected.forEach((f,i)=>{if(i!==primaryIndex)fd.append('galleryImages',f)})}const d=await api(editing?'/admin/products/'+encodeURIComponent(p._id):'/admin/products',{method:editing?'PATCH':'POST',body:fd});await loadProductPage(editing?productPager.page:1);close();adminToast(d.message||'Product saved')}catch(x){message.hidden=false;message.textContent=x.message;button.disabled=false;button.textContent='Save Product';locked=false}};
};window.productForm=mongoId=>{
 const p=products.find(x=>String(x._id)===String(mongoId))||{},editing=Boolean(p._id),checks=[['active','Active'],['featured','Featured'],['buyNowEnabled','Buy Now'],['addToCartEnabled','Add to Cart'],['homeDeliveryAvailable','Home Delivery'],['selfPickupAvailable','Self Pickup'],['codAvailable','COD'],['freeShipping','Free Shipping']];
 const variant=(v={})=>`<section class="variant-editor" data-variant><div class="variant-head"><strong>Product variation</strong><button type="button" class="pill danger" data-remove-variant>Remove Variant</button></div><div class="form-grid">${[['variantId','Variant ID'],['variantCode','Variant Code'],['sku','Variant SKU'],['barcode','Barcode'],['color','Color'],['size','Size'],['material','Material'],['style','Style'],['price','Price'],['currency','Currency code (USD / GBP / INR)'],['oldPrice','Old Price'],['currency','Currency'],['stock','Stock'],['reservedStock','Reserved Stock'],['minOrderQty','Minimum Qty'],['maxOrderQty','Maximum Qty'],['imageUrl','Primary Image URL'],['sortOrder','Sort Order']].map(([k,l])=>{const html=field('',l,v[k]??(['currency'].includes(k)?p.currency||settings.defaultCurrency:['minOrderQty','maxOrderQty'].includes(k)?1:['price','oldPrice','stock','reservedStock','sortOrder'].includes(k)?0:''),false,['price','oldPrice','stock','reservedStock','minOrderQty','maxOrderQty','sortOrder'].includes(k)?'number':'text').replace('id=""',`data-v="${k}"`);return ['variantId','variantCode'].includes(k)?html.replace('<input ','<input readonly aria-readonly="true" class="variation-identity-locked" '):html}).join('')}</div><label><input type="checkbox" data-v="active" ${v.active!==false?'checked':''}> Active</label>${field('','Variant tags, comma separated',(v.tags||[]).join(',')).replace('id=""','data-v="tags"')}<div data-attrs>${(v.additionalAttributes||[]).map(a=>`<div class="variant-attribute"><input data-a="attributeName" placeholder="Attribute name" value="${esc(a.attributeName||'')}"><input data-a="attributeValue" placeholder="Attribute value" value="${esc(a.attributeValue||'')}"><button type="button" class="pill" data-remove-attribute>Remove</button></div>`).join('')}</div><button type="button" class="pill" data-add-attribute>Add Attribute</button></section>`;
 show(`<form id="pf"><h2>${editing?'Edit':'Create'} Product</h2><div id="productFormMessage" class="notice" hidden></div><div class="form-grid">${[['sku','SKU'],['productCode','Product code'],['name','Name'],['category','Category'],['subCategory','Subcategory'],['price','Price'],['currency','Currency code (USD / GBP / INR)'],['stock','Initial stock'],['oldPrice','Old price'],['minOrderQty','Minimum quantity'],['maxOrderQty','Maximum quantity'],['badge','Badge'],['taxRate','Tax rate'],['hsnCode','HSN code'],['taxCode','TaxJar product tax code'],['weight','Weight'],['image','Primary image URL']].map(([k,l])=>field('p_'+k,l,p[k]??(k==='stock'?0:''),false,['price','stock','oldPrice','minOrderQty','maxOrderQty','taxRate','weight'].includes(k)?'number':'text',!editing&&['name','price'].includes(k))).join('')}</div>${field('p_shortDescription','Short description',p.shortDescription||'',true)}${field('p_description','Description',p.description||'',true)}${field('p_tags','Tags, comma separated',(p.tags||[]).join(','))}${field('p_features','Features, one per line',(p.features||[]).join('\n'),true)}${field('p_specs','Specifications JSON',JSON.stringify(p.specs||p.specifications||{},null,2),true)}<div class="check-grid">${checks.map(([k,l])=>`<label><input id="p_${k}" type="checkbox" ${p[k]!==false&&(p[k]===true||['active','buyNowEnabled','addToCartEnabled','homeDeliveryAvailable'].includes(k))?'checked':''}> ${l}</label>`).join('')}</div><section class="variations-panel"><label class="variation-toggle"><input id="p_variationEnabled" type="checkbox" ${p.variationEnabled?'checked':''}> <strong>Enable Product Variations</strong></label><div id="variationFields"><p class="muted">हर variation का price, stock, SKU, tags और image अलग रखा जाएगा।</p><div id="variantList">${(p.variants||[]).map(variant).join('')}</div><button type="button" id="addVariant" class="pill">Add Variant</button></div></section><button id="saveProduct" class="pill primary">Save Product</button></form>`);
 const list=$('#variantList'),toggle=$('#p_variationEnabled'),sync=()=>{$('#variationFields').hidden=!toggle.checked};toggle.onchange=sync;sync();
 $('#addVariant').onclick=()=>{list.insertAdjacentHTML('beforeend',variant({variantId:`VAR-${Date.now()}`}))};
 list.onclick=e=>{if(e.target.matches('[data-remove-variant]')){if(confirm('Remove this variation?'))e.target.closest('[data-variant]').remove()}if(e.target.matches('[data-add-attribute]'))e.target.previousElementSibling.insertAdjacentHTML('beforeend','<div class="variant-attribute"><input data-a="attributeName" placeholder="Attribute name"><input data-a="attributeValue" placeholder="Attribute value"><button type="button" class="pill" data-remove-attribute>Remove</button></div>');if(e.target.matches('[data-remove-attribute]'))e.target.closest('.variant-attribute').remove()};
 let locked=false;$('#pf').onsubmit=async e=>{e.preventDefault();if(locked)return;const button=$('#saveProduct'),message=$('#productFormMessage');try{locked=true;button.disabled=true;button.textContent='Saving...';const body={};['sku','productCode','name','category','subCategory','price','stock','oldPrice','minOrderQty','maxOrderQty','badge','taxRate','hsnCode','taxCode','currency','weight','image','shortDescription','description'].forEach(k=>body[k]=$('#p_'+k).value);checks.forEach(([k])=>body[k]=$('#p_'+k).checked);body.tags=$('#p_tags').value.split(',').map(x=>x.trim()).filter(Boolean);body.features=$('#p_features').value.split('\n').map(x=>x.trim()).filter(Boolean);body.specs=JSON.parse($('#p_specs').value||'{}');body.variationEnabled=toggle.checked;body.variants=[...list.querySelectorAll('[data-variant]')].map(row=>{const get=k=>row.querySelector(`[data-v="${k}"]`),v={};for(const k of ['variantId','variantCode','sku','barcode','color','size','material','style','price','oldPrice','currency','stock','reservedStock','minOrderQty','maxOrderQty','imageUrl','sortOrder','tags'])v[k]=get(k)?.value||'';v.active=get('active')?.checked!==false;v.tags=String(v.tags).split(',').map(x=>x.trim()).filter(Boolean);v.additionalAttributes=[...row.querySelectorAll('.variant-attribute')].map(a=>({attributeName:a.querySelector('[data-a="attributeName"]').value,attributeValue:a.querySelector('[data-a="attributeValue"]').value})).filter(a=>a.attributeName&&a.attributeValue);return v});const d=await api(editing?'/admin/products/'+encodeURIComponent(p._id):'/admin/products',json(editing?'PATCH':'POST',body));if(d.product){upsertAdminRow(products,d.product,'id');renderProductsBase()}await loadProductPage(editing?productPager.page:1);close();alert(d.message)}catch(x){message.hidden=false;message.textContent=x.message;button.disabled=false;button.textContent='Save Product';locked=false}};
};


// Product Images: include a dedicated, read-only variation image overview.
window.mediaForm=id=>{
 const p=products.find(x=>x.id===id||String(x._id)===String(id));
 if(!p)return adminToast('Product not found','error');
 const base=[...(p.primaryImage?.url?[{url:p.primaryImage.url,alt:p.primaryImage.alt||p.name,primary:true}]:[]),...(p.galleryDetailed||[]).filter(x=>x?.url).map(x=>({...x,primary:false}))];
 const variants=(p.variants||[]);
 const variantCards=variants.length?variants.map(v=>{const url=v.imageUrl||(v.images||[])[0]||'';const title=[v.color,v.size,v.material,v.style].filter(Boolean).join(' / ')||v.variantId;return `<article class="variant-media-card"><div class="variant-media-preview">${url?`<img src="${esc(url)}" alt="${esc(title)}">`:'<span>No variant image</span>'}</div><div><strong>${esc(title)}</strong><small>${esc(v.sku||v.variantId)}</small><small>${v.active===false?'Inactive':'Active'} · Stock ${Number(v.stock||0)}</small></div></article>`}).join(''):'<p class="muted">This is a simple product. No variation images are configured.</p>';
 show(`<h2>Product Images</h2><section class="product-editor-section"><h3>Base product images</h3><div class="admin-media-grid">${base.map(x=>`<article><img src="${esc(x.url)}" alt="${esc(x.alt||p.name)}"><small>${x.primary?'Primary image':'Gallery image'}</small></article>`).join('')||'<p class="muted">No base product image.</p>'}</div></section><section class="product-editor-section"><div class="variant-media-heading"><div><h3>Variation Images</h3><p class="muted">Each variation uses its own image URL. Edit the product to change variation images, price, stock or SKU.</p></div><button type="button" id="editVariationImages" class="pill primary">Edit Variations</button></div><div class="variant-media-grid">${variantCards}</div></section><section class="product-editor-section"><h3>Upload base product images</h3><form id="primaryUpload"><label>Replace primary image</label><input id="primaryFile" type="file" accept="image/jpeg,image/png,image/webp" required><button class="pill primary">Upload</button></form><form id="galleryUpload"><label>Add gallery images</label><input id="galleryFiles" type="file" multiple accept="image/jpeg,image/png,image/webp" required><button class="pill primary">Upload</button></form></section>`);
 $('#editVariationImages').onclick=()=>productForm(p._id);
 $('#primaryUpload').onsubmit=async e=>{e.preventDefault();const fd=new FormData();fd.append('image',$('#primaryFile').files[0]);try{await api(`/admin/products/${encodeURIComponent(p.id)}/primary-image`,{method:'POST',body:fd});await loadProductPage(productPager.page);mediaForm(p.id)}catch(err){adminToast(err.message,'error')}};
 $('#galleryUpload').onsubmit=async e=>{e.preventDefault();const fd=new FormData();[...$('#galleryFiles').files].forEach(f=>fd.append('images',f));try{await api(`/admin/products/${encodeURIComponent(p.id)}/gallery`,{method:'POST',body:fd});await loadProductPage(productPager.page);mediaForm(p.id)}catch(err){adminToast(err.message,'error')}};
};
const originalProductMediaForm=window.mediaForm;
window.mediaForm=id=>{
 const p=products.find(x=>x.id===id||String(x._id)===String(id));
 if(!p)return adminToast('Product not found','error');
 const variants=p.variants||[];
 show(`<div class="image-manager"><h2>Product Media</h2><div class="product-media-tabs"><button type="button" class="product-editor-tab active" id="manageBaseMedia">Base</button>${variants.map((v,i)=>`<button type="button" class="product-editor-tab" data-media-variant="${i}">${esc(v.size||v.color||`Variation ${i+1}`)}</button>`).join('')}</div><section class="image-manager-section"><h3>Base product images</h3><p>Manage base primary image and gallery separately.</p><button type="button" class="pill primary" id="openBaseMedia">Open Base Images</button></section><section class="image-manager-section"><h3>Variation Images</h3><div class="variation-media-grid">${variants.map((v,i)=>`<article class="variation-media-card"><button type="button" class="variation-media-select" data-media-variant="${i}"><div class="variation-media-thumb">${v.imageUrl?`<img src="${esc(v.imageUrl)}" alt="${esc(v.size||v.color||v.variantId)}">`:'<span>No image</span>'}</div><strong>${esc(v.size||v.color||v.variantId||`Variation ${i+1}`)}</strong><small>${esc([v.color,v.size].filter(Boolean).join(' / '))}</small></button></article>`).join('')||'<p>No variations added.</p>'}</div></section><div id="variationMediaEditor"></div></div>`);
 $('#openBaseMedia').onclick=()=>originalProductMediaForm(id);
 const edit=i=>{const v=variants[i];if(!v)return;$('#variationMediaEditor').innerHTML=`<section class="image-manager-section"><h3>${esc(v.size||v.color||v.variantId)} images</h3><div class="variation-image-preview">${v.imageUrl?`<img src="${esc(v.imageUrl)}" alt="Variation image">`:'<span>No primary image</span>'}</div><p>Variation Images are pre-populated below. Use Edit Product to replace the primary URL or gallery without changing Base images.</p><button type="button" class="pill primary" id="editVariationProduct">Edit this variation</button></section>`;$('#editVariationProduct').onclick=()=>productForm(p._id)};
 document.querySelectorAll('[data-media-variant]').forEach(b=>b.onclick=()=>edit(Number(b.dataset.mediaVariant)));
};


// Final authoritative tabbed variation editor.
const catalogRow=(kind,v)=>`<div class="catalog-spec-row">${kind==='feature'?`<input data-catalog-feature maxlength="160" aria-label="Feature" placeholder="Gift-ready packaging" value="${esc(v||'')}">`:`<input data-catalog-key aria-label="Specification" placeholder="e.g. Color" value="${esc(v?.[0]||'')}"><input data-catalog-value aria-label="Value" placeholder="e.g. White" value="${esc(v?.[1]||'')}">`}<button type="button" class="pill" data-catalog-remove>Remove</button></div>`;
const catalogRows=(kind,values)=>`<div data-catalog-rows="${kind}"><div>${(values.length?values:[null]).map(v=>catalogRow(kind,v)).join('')}</div><button type="button" class="pill" data-catalog-add>+ Add ${kind==='spec'?'specification':'feature'}</button></div>`;
function catalogWireRows(form,state){form.addEventListener('click',e=>{const b=e.target.closest('[data-catalog-add],[data-catalog-remove]');if(!b)return;state.dirty=true;if(b.hasAttribute('data-catalog-remove'))return b.parentElement.remove();const wrap=b.closest('[data-catalog-rows]');wrap.firstElementChild.insertAdjacentHTML('beforeend',catalogRow(wrap.dataset.catalogRows));wrap.firstElementChild.lastElementChild.querySelector('input').focus();});}
function catalogSpecs(form){if(form.querySelector('[data-use-spec-json]').checked){const obj=JSON.parse($('#p_specs').value||'{}');if(!obj||Array.isArray(obj)||typeof obj!=='object'||Object.values(obj).some(v=>typeof v!=='string'))throw Error('Use a JSON object with text values');return obj;}const pairs=[],keys=new Set();for(const row of form.querySelectorAll('[data-catalog-rows=spec] .catalog-spec-row')){const k=row.querySelector('[data-catalog-key]').value.trim(),v=row.querySelector('[data-catalog-value]').value.trim();if(!k&&!v)continue;if(!k||!v||keys.has(k.toLowerCase()))throw Error('Each specification needs a unique name and a value');keys.add(k.toLowerCase());pairs.push([k,v]);}return Object.fromEntries(pairs);}
window.productForm=async mongoId=>{
 let cfg;try{cfg=await api('/admin/settings')}catch(e){return adminToast(e.message||'Unable to load store currency','error')}
 const code=cfg.defaultCurrency;if(!/^[A-Z]{3}$/.test(code||''))return adminToast('Set the store currency in Settings first.','error');
 const p=products.find(x=>String(x._id)===String(mongoId))||{},editing=Boolean(p._id),checks=[['active','Active'],['featured','Featured'],['buyNowEnabled','Buy Now'],['addToCartEnabled','Add to Cart'],['homeDeliveryAvailable','Home Delivery'],['selfPickupAvailable','Self Pickup'],['codAvailable','COD'],['freeShipping','Free Shipping']];
 let mediaView;try{mediaView=editing?await CatalogMediaEditor.get(p.id):{revision:'',variants:[]}}catch(e){return adminToast(e.message,'error')}
 const foreign=v=>Boolean(v.currency)&&v.currency!==code;
 const priceValue=(v,k)=>foreign(v)?(v.displayCurrency===code?(k==='price'?v.displayPrice:v.displayOldPrice)??'':''):v[k]??'';
 const reprice=v=>foreign(v)?`<label class="notice"><input type="checkbox" data-reprice> Keep saved ${esc(v.currency)} price unless checked: set a new price in ${esc(code)}</label>`:'';
 const baseFields=()=>`<div class="form-grid">${[['sku','SKU'],['productCode','Product code'],['name','Name'],['category','Category'],['subCategory','Subcategory'],['price','Selling price'],['oldPrice','Old price (MRP)'],['currency','Currency code (from Settings)'],['stock','Stock'],['minOrderQty','Minimum quantity'],['maxOrderQty','Maximum quantity'],['badge','Badge'],['taxRate','Tax rate'],['hsnCode','HSN code'],['taxCode','TaxJar product tax code'],['weight','Weight']].map(([k,l])=>k==='currency'?field('p_currency',l,code).replace('<input ','<input readonly '):field('p_'+k,l,['price','oldPrice'].includes(k)?priceValue(p,k):k==='stock'?Number(p.stock||0)+Number(p.reservedStock||0):p[k]??'',false,['price','stock','oldPrice','minOrderQty','maxOrderQty','taxRate','weight'].includes(k)?'number':'text',['name','price'].includes(k))).join('')}</div><div id="baseReprice">${reprice(p)}</div>${field('p_tags','Tags, comma separated',(p.tags||[]).join(','))}${field('p_shortDescription','Short description',p.shortDescription||'')}${field('p_description','Description',p.description||'',true)}<section class="cm-workspace"><h3>Features</h3>${catalogRows('feature',p.features||[])}</section><section class="cm-workspace"><h3>Specifications</h3>${catalogRows('spec',Object.entries(p.specs||{}))}<details><summary>Advanced JSON</summary><label><input type="checkbox" data-use-spec-json> Use raw JSON instead</label>${field('p_specs','Specifications JSON',JSON.stringify(p.specs||{},null,2),true)}</details></section><div data-cm-base></div><div class="check-grid">${checks.map(([k,l])=>`<label><input id="p_${k}" type="checkbox" ${p[k]!==false?'checked':''}> ${l}</label>`).join('')}</div>`;
 const makeVariantToken=(prefix)=>`${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
 const seededVariant=()=>{const variantId=makeVariantToken('VAR'),variantCode=makeVariantToken('VC');return {variantId,variantCode,sku:`SKU-${variantCode.slice(3)}`,barcode:`BC${Date.now()}${Math.floor(Math.random()*900+100)}`,color:'',size:'',material:'',style:'',price:priceValue(p,'price')||0,oldPrice:priceValue(p,'oldPrice')||0,currency:code,stock:p.stock||0,reservedStock:p.reservedStock||0,minOrderQty:p.minOrderQty||1,maxOrderQty:p.maxOrderQty||1,imageUrl:p.image||'',images:(p.gallery||[]).slice(),active:true,sortOrder:(p.variants||[]).length}};
 const variant=(v={},i=0)=>`<section class="variant-editor" data-variant><div class="variant-head"><strong>Variation ${i+1}</strong><button type="button" class="pill danger" data-remove-variant>Remove variation</button></div><div class="form-grid">${[['variantId','Variation ID'],['variantCode','Variation code'],['sku','Variation SKU'],['barcode','Barcode'],['color','Color'],['size','Size'],['material','Material'],['style','Style'],['price','Selling price'],['oldPrice','Old price (MRP)'],['currency','Currency code (from Settings)'],['stock','Stock'],['reservedStock','Reserved stock'],['minOrderQty','Minimum quantity'],['maxOrderQty','Maximum quantity'],['sortOrder','Sort order']].map(([k,l])=>{const html=field('',(['variantId','price'].includes(k)?l+' <span class="required-mark">*</span>':l),k==='currency'?code:['price','oldPrice'].includes(k)?priceValue(v,k):v[k]??(['minOrderQty','maxOrderQty'].includes(k)?1:['price','oldPrice','stock','reservedStock','sortOrder'].includes(k)?0:''),false,['price','oldPrice','stock','reservedStock','minOrderQty','maxOrderQty','sortOrder'].includes(k)?'number':'text').replace('id=""',`data-v="${k}"${['price','oldPrice'].includes(k)?' step="any"':''}`);return ['variantId','variantCode','currency'].includes(k)?html.replace('<input ','<input readonly aria-readonly="true" class="variation-identity-locked" '):html}).join('')}</div>${reprice(v)}<label><input type="checkbox" data-v="active" ${v.active!==false?'checked':''}> Active</label>${field('','Variation tags, comma separated',(v.tags||[]).join(',')).replace('id=""','data-v="tags"')}<div data-cm-variant></div><div data-attrs>${(v.additionalAttributes||[]).map(a=>`<div class="variant-attribute"><input data-a="attributeName" placeholder="Attribute name" value="${esc(a.attributeName||'')}"><input data-a="attributeValue" placeholder="Attribute value" value="${esc(a.attributeValue||'')}"><button type="button" class="pill" data-remove-attribute>Remove</button></div>`).join('')}</div><button type="button" class="pill" data-add-attribute>Add Attribute</button></section>`;
 show(`<h2>${editing?'Edit':'Add'} Product</h2><form id="pf" class="catalog-product-editor" novalidate><p class="catalog-intro">Fields marked * are required. Media changes apply when you save the product.</p><div class="product-editor-tabs" id="productEditorTabs"><button type="button" class="product-editor-tab active" data-tab="base">Base</button>${(p.variants||[]).map((v,i)=>`<button type="button" class="product-editor-tab" data-tab="v${i}">${esc(_variantLabelV3(v,i))}</button>`).join('')}<button type="button" class="product-editor-add" id="addVariant" title="Add variation">+</button></div><div id="basePanel" class="product-editor-panel">${baseFields()}</div><div id="variantList">${(p.variants||[]).map(variant).join('')}</div><label class="variation-enable"><input id="p_variationEnabled" type="checkbox" ${p.variationEnabled?'checked':''}> Enable product variations</label><small>Turning this off hides variations without deleting them.</small><p id="productFormMessage" class="admin-form-message" hidden></p><div class="catalog-save"><button id="saveProduct" class="pill primary">Save Product</button></div></form>`);
 const removedVariantIds=new Set(),editor=CatalogMediaEditor.mount($('#pf'),mediaView);catalogWireRows($('#pf'),editor.state);const list=$('#variantList'),tabs=$('#productEditorTabs'),toggle=$('#p_variationEnabled');
 const activate=key=>{document.querySelectorAll('.product-editor-tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===key));$('#basePanel').hidden=key!=='base';[...list.children].forEach((x,i)=>x.hidden=key!==`v${i}`)};
 const rebuildTabs=(focus)=>{tabs.querySelectorAll('[data-tab^="v"]').forEach(x=>x.remove());[...list.children].forEach((row,i)=>{const input=row.querySelector('[data-v="size"]'),color=row.querySelector('[data-v="color"]');const t=document.createElement('button');t.type='button';t.className='product-editor-tab';t.dataset.tab=`v${i}`;t.textContent=_variantLabelV3({size:input?.value,color:color?.value,material:row.querySelector('[data-v=material]')?.value,style:row.querySelector('[data-v=style]')?.value,variantCode:row.querySelector('[data-v=variantCode]')?.value},i);tabs.insertBefore(t,$('#addVariant'))});bindTabs();activate(focus||'base')};
 const bindTabs=()=>tabs.querySelectorAll('[data-tab]').forEach(t=>t.onclick=()=>activate(t.dataset.tab));bindTabs();activate('base');
 $('#addVariant').onclick=()=>{const i=list.children.length;list.insertAdjacentHTML('beforeend',variant(seededVariant(),i));toggle.checked=true;editor.state.dirty=true;editor.sync();rebuildTabs(`v${i}`)};
 list.onclick=e=>{if(e.target.matches('[data-add-attribute],[data-remove-attribute]'))editor.state.dirty=true;if(e.target.matches('[data-remove-variant]')){const row=e.target.closest('[data-variant]'),id=row.querySelector('[data-v=variantId]').value;if(!confirm('Remove this variation? Saved images are removed only after Save Product succeeds.'))return;removedVariantIds.add(id);editor.remove(id);row.remove();if(!list.children.length)toggle.checked=false;rebuildTabs('base')}if(e.target.matches('[data-add-attribute]'))e.target.previousElementSibling.insertAdjacentHTML('beforeend','<div class="variant-attribute"><input data-a="attributeName" placeholder="Attribute name"><input data-a="attributeValue" placeholder="Attribute value"><button type="button" class="pill" data-remove-attribute>Remove</button></div>');if(e.target.matches('[data-remove-attribute]'))e.target.closest('.variant-attribute').remove()};
 list.addEventListener('input',e=>{if(e.target.matches('[data-v="size"],[data-v="color"]'))rebuildTabs(`v${[...list.children].indexOf(e.target.closest('[data-variant]'))}`)});
 function syncReprice(scope){const box=scope.querySelector('[data-reprice]');for(const input of (scope.id==='baseReprice'?[$('#p_price'),$('#p_oldPrice')]:[...scope.querySelectorAll('[data-v="price"],[data-v="oldPrice"]')])){input.step='any';if(box)input.readOnly=!box.checked;}}
 syncReprice($('#baseReprice'));for(const row of list.querySelectorAll('[data-variant]'))syncReprice(row);
 $('#pf').addEventListener('change',e=>{if(e.target.matches('[data-reprice]'))syncReprice(e.target.closest('[data-variant],#baseReprice'));});
 let locked=false;$('#pf').onsubmit=async e=>{e.preventDefault();if(locked)return;const button=$('#saveProduct'),message=$('#productFormMessage');try{locked=true;button.disabled=true;button.textContent='Saving...';const body={productEditorMode:'site-currency',repriceInStoreCurrency:$('#baseReprice [data-reprice]')?.checked===true};['sku','productCode','name','category','subCategory','price','stock','oldPrice','minOrderQty','maxOrderQty','badge','taxRate','hsnCode','taxCode','currency','weight','shortDescription','description'].forEach(k=>body[k]=$('#p_'+k).value);checks.forEach(([k])=>body[k]=$('#p_'+k).checked);body.tags=$('#p_tags').value.split(',').map(x=>x.trim()).filter(Boolean);body.features=[...$('#pf').querySelectorAll('[data-catalog-feature]')].map(e=>e.value.trim()).filter(Boolean);body.specs=catalogSpecs($('#pf'));body.removedVariantIds=[...removedVariantIds];body.variationEnabled=toggle.checked;body.variants=[...list.querySelectorAll('[data-variant]')].map(row=>{const get=k=>row.querySelector(`[data-v="${k}"]`),v={};for(const k of ['variantId','variantCode','sku','barcode','color','size','material','style','price','oldPrice','currency','stock','reservedStock','minOrderQty','maxOrderQty','imageUrl','sortOrder','tags'])v[k]=get(k)?.value||'';v.repriceInStoreCurrency=row.querySelector('[data-reprice]')?.checked===true;v.active=get('active')?.checked!==false;v.tags=String(v.tags).split(',').map(x=>x.trim()).filter(Boolean);v.additionalAttributes=[...row.querySelectorAll('.variant-attribute')].map(a=>({attributeName:a.querySelector('[data-a="attributeName"]').value,attributeValue:a.querySelector('[data-a="attributeValue"]').value})).filter(a=>a.attributeName&&a.attributeValue);return v});if(!body.name.trim()||(!foreign(p)||body.repriceInStoreCurrency)&&!body.price.trim()){activate('base');throw Error('Product name and selling price are required');}if(!editing&&!editor.state.base.primary?.file&&!editor.state.base.primary?.url?.trim()){activate('base');throw Error('Upload a primary image or enter an HTTPS URL');}editor.state.saving=true;const d=await api(editing?'/admin/product-studio/'+encodeURIComponent(p._id):'/admin/product-studio',{method:editing?'PATCH':'POST',body:editor.pack(body)});editor.state.saving=false;editor.state.dirty=false;close();void loadProductPage(editing?productPager.page:1).catch(()=>{});adminToast(d.cleanupPending?'Product saved. Old image cleanup will retry.':d.message)}catch(x){editor.state.saving=false;message.hidden=false;message.setAttribute('role','alert');message.textContent=x.message;message.scrollIntoView({block:'nearest'});button.disabled=false;button.textContent='Save Product';locked=false}};
};

// Final authoritative Product Media entry point: Base Images + Variation Images.
const finalProductMediaForm=window.mediaForm;
window.mediaForm=id=>finalProductMediaForm(id); // Variation Images




/* ADMIN PRODUCT STOCK + IMAGE VARIATION SELECTOR V3 */
const _baseMediaManagerV3=window.mediaForm;
const _variantLabelV3=(v,i)=>[v.color,v.size,v.material,v.style].filter(Boolean).join(' / ')||v.variantCode||v.variantId||`Variation ${i+1}`;
window.stockForm=id=>{
 const p=products.find(x=>String(x.id)===String(id));if(!p)return;
 const options=[{id:'__base__',name:'Base',stock:Number(p.stock||0)},...(p.variants||[]).map((v,i)=>({id:v.variantId,name:_variantLabelV3(v,i),stock:Number(v.stock||0)}))];let selected=options[0];
 show(`<form id="sf"><h2>Adjust Stock</h2><div class="product-editor-tabs">${options.map((o,i)=>`<button type="button" class="product-editor-tab ${i===0?'active':''}" data-stock-variant="${esc(o.id)}">${esc(o.name)}</button>`).join('')}</div><div class="stock-preview"><p>Selected <b id="stockSelectedName">${esc(selected.name)}</b></p><p>Current Stock <b id="stockCurrent">${selected.stock}</b></p><p>Adjustment <b id="pvChange">0</b></p><p>Expected New Stock <b id="pvNew">${selected.stock}</b></p><p>Difference <b id="pvDiff">0</b></p></div>${field('adjustBy','Increase / Decrease By','',false,'number')}${field('setTotal','Set Total Quantity','',false,'number')}<div class="field"><label>Reason *</label><select id="sr"><option>admin_adjustment</option><option>correction</option><option>refund_restock</option></select></div><button class="pill primary" id="confirmStock" disabled>Confirm Adjustment</button></form>`);
 const a=$('#adjustBy'),t=$('#setTotal'),btn=$('#confirmStock');
 const reset=()=>{a.value='';t.value='';$('#pvChange').textContent='0';$('#pvNew').textContent=String(selected.stock);$('#pvDiff').textContent='0';btn.disabled=true;$('#stockCurrent').textContent=String(selected.stock);$('#stockSelectedName').textContent=selected.name};
 const draw=()=>{let change=0,next=selected.stock,valid=false;if(a.value.trim()!==''){change=Number(a.value);next=selected.stock+change;valid=Number.isInteger(change)&&change!==0&&next>=0}else if(t.value.trim()!==''){next=Number(t.value);change=next-selected.stock;valid=Number.isInteger(next)&&next>=0&&change!==0}$('#pvChange').textContent=String(Number.isFinite(change)?change:0);$('#pvNew').textContent=String(Number.isFinite(next)?next:selected.stock);$('#pvDiff').textContent=String(Number.isFinite(change)?change:0);btn.disabled=!valid};
 a.oninput=()=>{if(a.value!=='')t.value='';draw()};t.oninput=()=>{if(t.value!=='')a.value='';draw()};
 document.querySelectorAll('[data-stock-variant]').forEach(b=>b.onclick=()=>{selected=options.find(o=>o.id===b.dataset.stockVariant);document.querySelectorAll('[data-stock-variant]').forEach(x=>x.classList.toggle('active',x===b));reset()});
 $('#sf').onsubmit=async e=>{e.preventDefault();const mode=t.value.trim()!==''?'set':'adjust',quantity=Number(mode==='set'?t.value:a.value);try{await api(`/admin/products/${encodeURIComponent(id)}/stock-adjustment`,json('POST',{mode,quantity,reason:$('#sr').value,variantId:selected.id}));close();await loadProductPage(productPager.page);adminToast('Stock adjusted successfully')}catch(x){adminToast(x.message,'error')}};
};
window.mediaForm=id=>{
 const p=products.find(x=>String(x.id)===String(id));if(!p)return;
 const normalize=(raw,primaryUrl,alt)=>{const entries=(raw||[]).map((x,i)=>typeof x==='string'?{url:x,alt:alt||'',primary:x===primaryUrl,sortOrder:i}:({...x,url:x.url||x.path||'',primary:Boolean(x.primary),sortOrder:x.sortOrder??i})).filter(x=>x.url),byUrl=new Map();for(const img of entries){const key=String(img.url).trim();if(!key)continue;const existing=byUrl.get(key);if(!existing)byUrl.set(key,img);else byUrl.set(key,{...existing,...img,_id:existing._id||img._id,alt:img.alt||existing.alt,primary:existing.primary||img.primary})}if(primaryUrl&&!byUrl.has(primaryUrl))byUrl.set(primaryUrl,{url:primaryUrl,alt:alt||'',primary:true,sortOrder:0});const list=[...byUrl.values()];let primary=list.find(x=>x.url===primaryUrl)||list.find(x=>x.primary)||list[0];list.forEach(x=>x.primary=x===primary);return list.sort((a,b)=>Number(b.primary)-Number(a.primary)||Number(a.sortOrder||0)-Number(b.sortOrder||0))};
 const options=[{id:'__base__',name:'BASE',kind:'base',images:normalize([...(p.primaryImage?.url?[p.primaryImage]:[]),...(p.galleryDetailed||[])],p.image||p.primaryImage?.url,p.primaryImage?.alt||p.name)},...(p.variants||[]).map((v,i)=>({id:v.variantId,name:`VARIATION-${i+1}`,label:_variantLabelV3(v,i),kind:'variant',images:normalize(v.images,v.imageUrl,[p.name,v.color,v.size].filter(Boolean).join(' - '))}))];
 let selected=options[0];
 show(`<div class="variation-media-v3 unified-media-manager"><h2>Product Images</h2><div class="product-editor-tabs media-selector-tabs">${options.map((o,i)=>`<button type="button" class="product-editor-tab ${i===0?'active':''}" data-media-variant="${esc(o.id)}">${esc(o.name)}</button>`).join('')}</div><div id="unifiedMediaContent"></div></div>`);
 const endpoint=(suffix='')=>selected.kind==='base'?`/admin/products/${encodeURIComponent(id)}${suffix}`:`/admin/products/${encodeURIComponent(id)}/variants/${encodeURIComponent(selected.id)}${suffix}`;
 const render=()=>{const images=selected.images||[],primary=images.find(x=>x.primary)||images[0],gallery=images.filter(x=>x!==primary);$('#unifiedMediaContent').innerHTML=`<section class="image-manager-section unified-media-section"><h3>${esc(selected.name)}${selected.label?` <small>${esc(selected.label)}</small>`:''}</h3><div class="media-section-heading"><div><h4>Current Images</h4><p>${images.length} unique image${images.length===1?'':'s'} in this selection</p></div><span>${primary?'1 Primary':'No Primary'} · ${gallery.length} Gallery</span></div><div class="admin-media-grid">${images.map((img,i)=>`<article class="admin-media-card ${img===primary?'is-primary':'is-gallery'}"><div class="media-image-stage"><span class="media-role-badge">${img===primary?'PRIMARY':'GALLERY '+(gallery.indexOf(img)+1)}</span><img src="${esc(img.url)}" alt="${esc(img.alt||selected.label||p.name)}"></div><div class="media-card-body"><strong class="media-role-title">${img===primary?'Primary image':'Gallery image '+(gallery.indexOf(img)+1)}</strong><label>Alt Text</label><input class="media-alt-input" data-image-index="${i}" value="${esc(img.alt||'')}"><div class="media-card-actions"><button type="button" class="pill save-media-alt" data-image-index="${i}">Save Alt</button>${img!==primary?`<button type="button" class="pill danger delete-media-image" data-image-index="${i}">Delete</button>`:''}</div></article>`).join('')||'<p class="muted">No images uploaded.</p>'}</div><form id="replacePrimaryForm"><label>Replace Primary</label><input id="replacePrimaryFile" type="file" accept="image/jpeg,image/png,image/webp" required><button class="pill primary">Upload</button></form><form id="addGalleryForm"><label>Add Gallery Images</label><input id="addGalleryFiles" type="file" multiple accept="image/jpeg,image/png,image/webp" required><button class="pill primary">Upload</button></form></section>`;
 $('#replacePrimaryForm').onsubmit=async e=>{e.preventDefault();const file=$('#replacePrimaryFile').files[0];if(!file)return;const f=new FormData();f.append('image',file);try{await api(endpoint('/image'),{method:'POST',body:f});await refresh()}catch(x){adminToast(x.message,'error')}};
 $('#addGalleryForm').onsubmit=async e=>{e.preventDefault();const files=[...$('#addGalleryFiles').files];if(!files.length)return;const f=new FormData();files.forEach(x=>f.append('images',x));try{await api(endpoint('/gallery'),{method:'POST',body:f});await refresh()}catch(x){adminToast(x.message,'error')}};
 document.querySelectorAll('.save-media-alt').forEach(b=>b.onclick=async()=>{const img=selected.images[Number(b.dataset.imageIndex)],input=document.querySelector(`.media-alt-input[data-image-index="${b.dataset.imageIndex}"]`);try{await api(endpoint(`/images/${encodeURIComponent(img._id||'primary')}/alt`),json('PATCH',{alt:input.value}));await refresh()}catch(x){adminToast(x.message,'error')}});
 document.querySelectorAll('.delete-media-image').forEach(b=>b.onclick=async()=>{const img=selected.images[Number(b.dataset.imageIndex)];if(!confirm('Delete this gallery image?'))return;try{await api(endpoint(`/gallery/${encodeURIComponent(img._id)}`),{method:'DELETE'});await refresh()}catch(x){adminToast(x.message,'error')}})};
 const refresh=async()=>{await loadProductPage(productPager.page);const fresh=products.find(x=>String(x.id)===String(id));if(!fresh){close();return}window.mediaForm(id);adminToast('Images updated successfully')};
 document.querySelectorAll('[data-media-variant]').forEach(b=>b.onclick=()=>{selected=options.find(o=>o.id===b.dataset.mediaVariant);document.querySelectorAll('[data-media-variant]').forEach(x=>x.classList.toggle('active',x===b));render()});render();
};

/* Scoped four-issue release: render authoritative saved records immediately. */
function upsertAdminRow(rows,row,key){
 if(!row)throw Error('Save response did not include the saved record');
 const index=rows.findIndex(x=>String(x[key])===String(row[key]));
 if(index<0)rows.unshift(row);else rows[index]=row;
}
function couponDateMessage(c){return CouponLifecycle.activationError(c);}
function showCouponDateError(message){
 const form=$('#cf');if(!form)return;
 let notice=form.querySelector('.coupon-date-error');
 if(!notice){notice=document.createElement('p');notice.className='coupon-date-error';notice.setAttribute('role','alert');form.prepend(notice)}
 notice.textContent=message;
 (message.includes('start date is in the future')?$('#c_start'):$('#c_end'))?.focus();
}
const immediateCouponForm=couponForm;
couponForm=function(code){immediateCouponForm(code);const form=$('#cf'),submit=form.onsubmit;let saving=false;
 form.onsubmit=async e=>{e.preventDefault();if(saving)return;
 let message='';
 try{const read=(date,time,fallback)=>$(date).value?StoreTime.atLocal(`${$(date).value}T${$(time).value||fallback}`):null;
 message=couponDateMessage({active:$('#c_active').checked,startAt:read('#c_start','#c_start_time','00:00'),expiresAt:read('#c_end','#c_end_time','23:59')});}
 catch(error){message=error.message;}
 if(message){showCouponDateError(message);adminToast(message,'error');return}
 const button=form.querySelector('button[type="submit"],button.primary');saving=true;button.disabled=true;
 try{await submit(e)}catch(error){adminToast(error.message,'error')}finally{saving=false;button.disabled=false}
 };
};
const immediatePickupForm=pickupForm;
pickupForm=function(id){immediatePickupForm(id);const form=$('#plf'),submit=form.onsubmit;let saving=false;
 form.onsubmit=async e=>{e.preventDefault();if(saving)return;saving=true;const button=form.querySelector('button[type=submit]');button.disabled=true;
 try{await submit(e)}catch(error){adminToast(error.message,'error')}finally{saving=false;button.disabled=false}
 };
};

/* Targeted Activity details and Activity/Inventory deletion fixes. */
const activityRecordCache=new Map(),deletedActivityIds=new Set(),deletedInventoryIds=new Set(),pendingRecordDeletes=new Set();
function activityRecordId(record){return String(record.id||record.eventId||record._id||'')}
const renderActivityRecords=renderEvents;
renderEvents=function(){
 analytics.events=(analytics.events||[]).filter(record=>!deletedActivityIds.has(activityRecordId(record))).map(record=>({...record,id:activityRecordId(record)}));
 activityRecordCache.clear();analytics.events.forEach(record=>activityRecordCache.set(record.id,record));
 renderActivityRecords();
};
const renderInventoryRecords=renderLogs;
renderLogs=function(){
 logs=(logs||[]).filter(record=>!deletedInventoryIds.has(String(record._id)));
 renderInventoryRecords();
 const all=$('#selectAllInventory'),boxes=[...document.querySelectorAll('#inventoryBody .inventory-select')];
 const sync=()=>{const n=boxes.filter(box=>box.checked).length;all.checked=boxes.length>0&&n===boxes.length;all.indeterminate=n>0&&n<boxes.length;all.disabled=!boxes.length;inventorySelection()};
 boxes.forEach(box=>box.onchange=sync);all.onchange=()=>{boxes.forEach(box=>box.checked=all.checked);sync()};sync();
};
function removeActivityRecords(ids){
 ids.forEach(id=>{deletedActivityIds.add(String(id));activityRecordCache.delete(String(id))});
 analytics.events=(analytics.events||[]).filter(record=>!deletedActivityIds.has(activityRecordId(record)));
 renderEvents();
}
function removeInventoryRecords(ids){
 ids.forEach(id=>deletedInventoryIds.add(String(id)));
 logs=(logs||[]).filter(record=>!deletedInventoryIds.has(String(record._id)));
 renderLogs();
}
window.deleteEvent=async function(id){
 id=String(id);if(deletedActivityIds.has(id)){removeActivityRecords([id]);return}const key='activity:'+id;if(pendingRecordDeletes.has(key))return;
 pendingRecordDeletes.add(key);
 try{await api('/admin/events/'+encodeURIComponent(id),{method:'DELETE'});removeActivityRecords([id]);adminToast('Record deleted')}
 catch(error){adminToast(error.message||'Unable to delete record','error')}
 finally{pendingRecordDeletes.delete(key)}
};
window.deleteInventoryLog=async function(id){
 id=String(id);if(deletedInventoryIds.has(id)){removeInventoryRecords([id]);return}const key='inventory:'+id;if(pendingRecordDeletes.has(key))return;
 
 pendingRecordDeletes.add(key);
 try{await api('/admin/inventory-logs/'+encodeURIComponent(id),{method:'DELETE'});removeInventoryRecords([id]);adminToast('Record deleted')}
 catch(error){adminToast(error.message||'Unable to delete record','error')}
 finally{pendingRecordDeletes.delete(key)}
};
$('#deleteSelectedEvents').onclick=async function(){
 const ids=[...document.querySelectorAll('#eventsBody .event-select:checked')].map(box=>box.value),key='activity:bulk';
 if(!ids.length||pendingRecordDeletes.has(key)||!confirm(`Delete ${ids.length} records?`))return;
 pendingRecordDeletes.add(key);this.disabled=true;
 try{await api('/admin/events/bulk-delete',json('POST',{ids}));removeActivityRecords(ids);adminToast('Record deleted')}
 catch(error){this.disabled=false;adminToast(error.message||'Unable to delete records','error')}
 finally{pendingRecordDeletes.delete(key)}
};
$('#deleteSelectedInventory').onclick=async function(){
 const ids=[...document.querySelectorAll('#inventoryBody .inventory-select:checked')].map(box=>box.value),key='inventory:bulk';
 if(!ids.length||pendingRecordDeletes.has(key)||!confirm(`Delete ${ids.length} inventory history records?`))return;
 pendingRecordDeletes.add(key);this.disabled=true;
 try{await api('/admin/inventory-logs/bulk-delete',json('POST',{ids}));removeInventoryRecords(ids);adminToast('Record deleted')}
 catch(error){this.disabled=false;adminToast(error.message||'Unable to delete records','error')}
 finally{pendingRecordDeletes.delete(key)}
};
/* One canonical set of controls, with visual buffers for circular scrolling. */
(function initAdminTabsCarousel(){
 const track=document.getElementById('adminTabs');if(!track)return;
 const tabs=[...track.querySelectorAll(':scope > [data-tab]')],motion=matchMedia('(prefers-reduced-motion: reduce)');
 const originals=new Map(tabs.map(tab=>[tab.dataset.tab,tab]));tabs.forEach(tab=>tab.type='button');
 let cycle=0,base=0,copies=[],timer=0,frame=0,drag=null,suppress=false,hover=false;
 const blocked=()=>drag||hover||track.contains(document.activeElement)||document.hidden||motion.matches;
 function schedule(delay=5500){clearTimeout(timer);if(cycle&&!blocked())timer=setTimeout(advance,delay);}
 function pause(){cancelAnimationFrame(frame);frame=0;schedule();}
 function sync(){copies.forEach(b=>b.classList.toggle('primary',originals.get(b.dataset.tabCopy).classList.contains('primary')));}
 function wrap(){
  if(!cycle||(!drag&&track.querySelector('[data-tab]:focus-visible')))return 0;
  const current=track.scrollLeft,low=base-cycle/2;
  const next=low+((current-low)%cycle+cycle)%cycle;
  if(Math.abs(current-next)<=1)return 0;
  track.scrollLeft=next;const delta=track.scrollLeft-current;if(drag)drag.left+=delta;return delta;
 }
 function copySet(){return tabs.map(tab=>{
  const b=tab.cloneNode(true);delete b.dataset.tab;b.removeAttribute('id');b.dataset.tabCopy=tab.dataset.tab;b.tabIndex=-1;b.setAttribute('aria-hidden','true');copies.push(b);return b;
 });}
 function layout(){
  const offset=cycle?((track.scrollLeft-base)%cycle+cycle)%cycle:track.scrollLeft;
  copies.forEach(b=>b.remove());copies=[];cycle=0;base=0;
  if(track.clientWidth&&track.scrollWidth>track.clientWidth+1){
   const before=copySet(),after=copySet();track.prepend(...before);track.append(...after);
   base=tabs[0].offsetLeft-before[0].offsetLeft;cycle=after[0].offsetLeft-tabs[0].offsetLeft;
   track.scrollLeft=base+Math.min(offset,cycle-1);wrap();sync();
  }else track.scrollLeft=0;
  pause();
 }
 function advance(){
  if(blocked()||!cycle)return;
  const current=track.scrollLeft,left=track.getBoundingClientRect().left+parseFloat(getComputedStyle(track).paddingLeft);
  const next=[...track.children].find(tab=>tab.getBoundingClientRect().left>left+2);
  if(!next){schedule();return;}
  const distance=next.getBoundingClientRect().left-left;let start,rebase=0;
  function step(now){
   if(blocked()){pause();return;}
   start??=now;const t=Math.min(1,(now-start)/480);
   track.scrollLeft=current+distance*(0.5-0.5*Math.cos(Math.PI*t))+rebase;rebase+=wrap();
   if(t<1)frame=requestAnimationFrame(step);else{frame=0;schedule(3000);}
  }
  frame=requestAnimationFrame(step);
 }
 track.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;suppress=false;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:track.scrollLeft,moving:false};pause();});
 track.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moving){if(Math.abs(dx)<=6||(e.pointerType!=='mouse'&&Math.abs(dy)>Math.abs(dx)))return;suppress=drag.moving=true;track.setPointerCapture?.(e.pointerId);}
  e.preventDefault();track.scrollLeft=drag.left-dx;wrap();
 });
 const release=e=>{if(drag?.id!==e.pointerId)return;drag=null;pause();};
 for(const name of ['pointerup','pointercancel'])window.addEventListener(name,release);
 track.addEventListener('lostpointercapture',e=>{if(e.target===track)release(e);});
 track.addEventListener('scroll',wrap,{passive:true});track.addEventListener('wheel',pause,{passive:true});
 track.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;pause();}});
 track.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hover=false;pause();}});
 track.addEventListener('focusin',pause);track.addEventListener('focusout',()=>requestAnimationFrame(pause));
 track.addEventListener('click',e=>{
  if(suppress&&e.detail!==0){suppress=false;e.preventDefault();e.stopImmediatePropagation();return;}
  const b=e.target.closest('[data-tab-copy]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();originals.get(b.dataset.tabCopy)?.click();
 },true);
 track.addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b?.parentElement!==track)return;e.preventDefault();pause();activateAdminTab(b);sync();});
 document.addEventListener('visibilitychange',pause);motion.addEventListener?.('change',pause);
 window.addEventListener('blur',()=>{drag=null;hover=false;pause();});
 new ResizeObserver(layout).observe(track);document.fonts?.ready.then(layout);layout();
})();

/* Product bulk action menu */
bindProductBulkActions();
window.addEventListener('DOMContentLoaded',()=>{const p=new URLSearchParams(location.search),tab=p.get('adminTab'),couponAction=p.get('couponAction');if(tab)document.querySelector(`#adminTabs [data-tab="${tab}"]`)?.click();if(couponAction==='new'||sessionStorage.getItem('openNewCoupon')==='1'){sessionStorage.removeItem('openNewCoupon');p.delete('couponAction');p.delete('adminTab');history.replaceState({},'',location.pathname+(p.toString()?'?'+p.toString():''));const open=async()=>{try{await ensureAdminTab('coupons');document.querySelector('[data-tab="coupons"]')?.click();couponForm()}catch(e){adminToast(e.message||'Add Coupon form could not be opened.','error')}};setTimeout(open,80)}});

/* Per-card Settings saves: independent dirty tracking without discarding edits in other cards. */
(()=>{
 const dirtyCards=new Set();
 const originalSetDirty=setDirty;
 let initialized=false;
 const cardName=card=>card?.dataset.settingsAccordion||'Settings';
 const toast=(message,type='success')=>window.adminToast?.(message,type);
 function syncGlobalDirty(){originalSetDirty(dirtyCards.size>0)}
 function setCardDirty(card,on,{notify=false}={}){
   if(!card)return;
   const name=cardName(card),status=card.querySelector('.settings-section-status'),button=card.querySelector('.settings-section-save-button');
   if(on){
     const first=!dirtyCards.has(card);dirtyCards.add(card);card.classList.add('has-unsaved');
     if(status)status.textContent='Unsaved changes';if(button)button.disabled=false;
     if(first&&notify)toast(`${name} has unsaved changes.`,'error');
   }else{
     dirtyCards.delete(card);card.classList.remove('has-unsaved','save-error');
     if(status)status.textContent='No unsaved changes';if(button)button.disabled=true;
   }
   syncGlobalDirty();
 }
 function controlKey(el){
   if(el.dataset.setting)return el.dataset.setting;
   if(el.id?.startsWith('set_'))return el.id.slice(4);
   return null;
 }
 function scalarValue(el){return el.type==='checkbox'?el.checked:el.value}
 function collectCard(card){
   const body={};
   card.querySelectorAll('input,select,textarea').forEach(el=>{const key=controlKey(el);if(key)body[key]=scalarValue(el)});
   if(cardName(card)==='Social Media'){
     const logo=card.querySelector('#set_storeLogoUrl');if(logo){const raw=logo.value.trim();if(raw&&!StoreSocial.url(raw)){logo.closest('.setting-accordion-panel')?.dispatchEvent(new Event('setting-open'));throw Error('Enter a valid HTTPS logo URL.')}body.storeLogoUrl=raw}
     const social=card.matches('#store-social')?card:card.querySelector('#store-social');if(social){const v=Object.fromEntries([...social.querySelectorAll('[data-social-key]')].map(x=>[x.dataset.socialKey,x.value]));v.custom=[...social.querySelectorAll('.social-config-row')].map(row=>({label:row.querySelector('[data-custom-name]').value,url:row.querySelector('[data-custom-url]').value}));body.storeSocialLinks=StoreSocial.normalize(v)}
   }
   return body;
 }
 async function saveCard(card,button){
   const name=cardName(card),panel=card.querySelector('.setting-accordion-panel');
   const invalid=[...panel.querySelectorAll('input,select,textarea')].find(x=>!x.checkValidity());
   if(invalid){panel.dispatchEvent(new Event('setting-open'));invalid.reportValidity();invalid.focus();toast(`Please correct ${name} before saving.`,'error');return}
   let body;try{body=collectCard(card)}catch(error){panel.dispatchEvent(new Event('setting-open'));toast(error.message||`Unable to validate ${name}.`,'error');return}
   if(!Object.keys(body).length){toast(`There are no editable settings in ${name}.`,'error');return}
   const status=card.querySelector('.settings-section-status'),old=button.textContent;button.disabled=true;button.textContent='Saving...';if(status)status.textContent='Saving changes...';
   try{
     const saved=await api('/admin/settings',json('PUT',body));settings=saved;window.__STORE_TIME__=StoreTime.settings(settings);
     setCardDirty(card,false);button.textContent='Saved ✓';if(status)status.textContent='Saved';
     toast(`${name} saved successfully.`,'success');
     if(name==='Store date and time')window.__STORE_TIME__=StoreTime.settings(settings);
     setTimeout(()=>{if(document.body.contains(button)&&!dirtyCards.has(card)){button.textContent=old;button.disabled=true;const st=card.querySelector('.settings-section-status');if(st)st.textContent='No unsaved changes'}},1400);
   }catch(error){card.classList.add('save-error');dirtyCards.add(card);syncGlobalDirty();button.disabled=false;button.textContent=old;if(status)status.textContent='Unsaved changes';toast(error.message||`Unable to save ${name}. Your changes are still available.`,'error')}
 }
 function wire(){
   const form=$('#settingsForm');if(!form)return;
   const legacy=form.querySelector('.settings-savebar');if(legacy)legacy.hidden=true;
   // Cards are inserted at different times by SettingsCards and gateway/date modules.
   // One delegated listener on the persistent form handles all current and future cards.
   form.querySelectorAll('.settings-section-save-button').forEach(button=>{button.dataset.wired='1';});
   if(!initialized){
     initialized=true;
     form.addEventListener('click',e=>{
       const button=e.target.closest('.settings-section-save-button');
       if(!button||!form.contains(button)||button.disabled)return;
       const card=button.closest('.setting-accordion');
       if(!card)return;
       e.preventDefault();
       saveCard(card,button).catch(error=>toast(error.message||'Unable to save settings.','error'));
     });
     // Keep diagnostic wiring markers current when settings panels are appended later.
     new MutationObserver(()=>{
       form.querySelectorAll('.settings-section-save-button').forEach(button=>{button.dataset.wired='1';});
     }).observe(form,{childList:true,subtree:true});
     form.addEventListener('input',e=>{const card=e.target.closest('.setting-accordion');if(card)setCardDirty(card,true,{notify:true})},true);
     form.addEventListener('change',e=>{const card=e.target.closest('.setting-accordion');if(card)setCardDirty(card,true,{notify:true})},true);
     form.addEventListener('click',e=>{const toggle=e.target.closest('.setting-accordion-toggle');if(!toggle)return;const card=toggle.closest('.setting-accordion');if(card?.classList.contains('has-unsaved')&&toggle.getAttribute('aria-expanded')==='true')toast(`Changes in ${cardName(card)} have not been saved yet.`,'error')},true);
     // Neutralize the old form-wide dirty listener for Settings; card state is now authoritative.
     document.addEventListener('input',e=>{if(e.target.closest('#settingsForm'))syncGlobalDirty()},true);
   }
 }
 const baseRender=renderSettings;
 renderSettings=function(){
   const hadDirty=dirtyCards.size>0;
   // Full renders are only expected after loading/explicit global flows. Never silently call this from a card save.
   if(hadDirty)dirtyCards.clear();
   baseRender();wire();syncGlobalDirty();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(wire,0));else setTimeout(wire,0);
})();
// Coupon monetary fields use the currency captured by the server on save.
window.addEventListener('click',e=>{if(!e.target.closest('[onclick*="couponForm"],#couponList button'))return;setTimeout(()=>{const form=document.querySelector('#cf');if(!form||form.querySelector('.coupon-currency-note'))return;const current=String(window.settings?.defaultCurrency||'').toUpperCase(),code=form.querySelector('#c_code')?.value,coupon=(window.coupons||[]).find(x=>x.code===code),saved=String(coupon?.currency||'').toUpperCase();const note=document.createElement('p');note.className='coupon-scope-help coupon-currency-note';note.textContent=saved&&saved!==current?`This coupon is saved in ${saved}. Saving now stores all entered monetary values in ${current}.`:`Monetary values will be saved in ${current||'the current store currency'}.`;form.querySelector('.form-grid')?.prepend(note);for(const [id,label] of [['c_min','Minimum order'],['c_max','Maximum discount']]){const el=form.querySelector('#'+id);const l=el?.closest('.field')?.querySelector('label');if(l)l.textContent=`${label} (${current})`;}const value=form.querySelector('#c_value'),vl=value?.closest('.field')?.querySelector('label');if(vl)vl.textContent=form.querySelector('#c_type')?.value==='percent'?'Discount percentage (%)':`Discount value (${current})`;},0)});
