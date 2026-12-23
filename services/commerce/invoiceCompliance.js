'use strict';
const text=v=>String(v??'').trim();
const aliases={INDIA:'IN','UNITED STATES':'US',USA:'US','UNITED KINGDOM':'GB',UK:'GB'};
const country=v=>aliases[text(v).toUpperCase()]||text(v).toUpperCase();
function classify(order){const s=order?.taxSnapshot;if(!s||typeof s.registered!=='boolean')return {status:'unknown',code:'HISTORICAL_TAX_REVIEW_REQUIRED'};return {status:s.registered?'registered':'not_registered',countryCode:country(s.country||s.seller?.country||order.customerSnapshot?.country),snapshot:s};}
function documentType(c){if(c.status!=='registered')return 'commercial-invoice';return ({IN:'gst-invoice',GB:'vat-invoice',US:'sales-tax-invoice',CA:'tax-invoice',AU:'gst-invoice',NZ:'gst-invoice',SG:'gst-invoice'})[c.countryCode]||'tax-invoice';}
function validate({order,seller,items}){const c=classify(order),type=documentType(c);if(c.status==='unknown')return {valid:false,code:c.code,historicalStatus:'unknown',countryCode:country(order?.taxSnapshot?.country||order?.customerSnapshot?.country),documentType:type,missing:[{field:'historicalTaxStatus',message:'Historical tax status is unavailable for this order. Review the order before issuing an invoice.'}]};if(c.status==='not_registered')return {valid:true,historicalStatus:c.status,countryCode:c.countryCode,documentType:type,missing:[]};const missing=[];if(c.countryCode==='IN'){
 if(!/^[0-9A-Z]{15}$/.test(text(seller.taxId)))missing.push({field:'GSTIN',source:'historicalSellerSnapshot',message:!seller.taxId?'Historical seller GSTIN is missing.':'Historical seller GSTIN is invalid.'});
 if(!text(seller.stateCode))missing.push({field:'sellerStateCode',source:'historicalSellerSnapshot',message:'Historical supplier GST state code is missing.'});
 if(!/^[1-9][0-9]{5}$/.test(text(seller.pincode)))missing.push({field:'sellerPincode',source:'historicalSellerSnapshot',message:'Historical supplier PIN must be a valid 6-digit Indian PIN.'});
 items.forEach((i,n)=>{if(!text(i.hsnCode))missing.push({field:'HSN/SAC',orderLine:n+1,orderLineId:text(i._id),product:text(i.name)||`Order item ${n+1}`,sku:text(i.sku)||undefined,productCode:text(i.productCode)||undefined,message:`HSN/SAC is missing for this historical order line.`})});
 }
 if(['GB'].includes(c.countryCode)&&!text(seller.taxId))missing.push({field:'VAT registration number',source:'historicalSellerSnapshot',message:'Historical seller VAT registration number is missing.'});
 return {valid:missing.length===0,code:missing.length?'INVOICE_REVIEW_REQUIRED':null,historicalStatus:c.status,countryCode:c.countryCode,documentType:type,missing};}
module.exports={classify,documentType,validate,country};
