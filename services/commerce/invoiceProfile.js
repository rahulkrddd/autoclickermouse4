'use strict';
const text=v=>String(v??'').trim();
const aliases={INDIA:'IN','UNITED STATES':'US',USA:'US','UNITED KINGDOM':'GB',UK:'GB'};
function country(v){const t=text(v).toUpperCase();return aliases[t]||t;}
const fields={legalName:'sellerLegalName',tradeName:'sellerTradeName',address:'sellerAddress',city:'sellerCity',district:'sellerDistrict',state:'sellerState',stateCode:'sellerStateCode',pincode:'sellerPincode',supportMobile:'supportMobile',supportEmail:'supportEmail',pan:'sellerPAN',businessId:'sellerBusinessRegistrationId'};
function seller(settings,snap){const result=Object.fromEntries(Object.entries(fields).map(([key,setting])=>[key,text(settings[setting])]));
 const old=snap?.seller||{};for(const key of Object.keys(fields)){if(old[key]!==undefined&&old[key]!==null)result[key]=text(old[key]);}
 if(old.name&&!old.legalName&&snap?.version===1)result.legalName=text(old.name);
 result.country=country(snap?.country||old.country||settings.paymentCountry||settings.sellerCountry);
 result.taxId=text(snap?.registrationNumber??old.registrationNumber??(settings.taxProfile?.country===result.country?settings.taxProfile.registrationNumber:null)??settings.sellerOtherTaxRegistrationId);
 if(result.country==='IN')result.gstin=result.taxId;else delete result.pan;
 result.taxIdLabel=({IN:'GSTIN',GB:'VAT registration number',US:'Sales tax registration ID'})[result.country]||'Tax registration ID';
 return result;
}
function numbering(prefix,code,date){const v=text(prefix)||'INV';if(!/^[A-Za-z0-9][A-Za-z0-9/-]{0,19}$/.test(v))throw review('Use an invoice prefix starting with a letter or number (letters, digits, hyphen or slash only).');
 if(code==='IN'&&v.length>4)throw review('Use at most 4 characters for the India invoice prefix.');
 const y=new Date(date);if(!Number.isFinite(+y))throw review('Invalid invoice issue date.');
 let period=String(y.getUTCFullYear());if(code==='IN'){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'numeric'}).formatToParts(y).map(p=>[p.type,p.value]));const start=+parts.year-(+parts.month<4?1:0);period=String(start).slice(-2)+String(start+1).slice(-2);}
 return {key:code==='IN'?'invoice-fy-'+period:'invoice-'+period,number(seq){const n=v+'-'+period+'-'+String(seq).padStart(6,'0');if(code==='IN'&&n.length>16)throw review('Indian invoice number exceeds 16 characters.');return n;}};
}
function review(message){return Object.assign(Error(message),{code:'INVOICE_REVIEW_REQUIRED',status:409});}
function prepare(settings,order,items,date){const snap=order.taxSnapshot||{},s=seller(settings,order.taxSnapshot),c=order.customerSnapshot||{},cc=s.country;
 const compliance=require('./invoiceCompliance').validate({order,seller:s,items});if(!compliance.valid){const e=review(compliance.missing[0]?.message||'Historical invoice review required.');e.code=compliance.code;e.missing=compliance.missing;e.country=compliance.countryCode;e.documentType=compliance.documentType;e.historicalStatus=compliance.historicalStatus;throw e;}
 const buyerTaxId=text(c.taxRegistrationId||c.gstin||c.vatNumber);
 const mode=snap.seller?.invoiceDocumentMode??settings.invoiceDocumentMode??'auto';
 const taxable=Number(order.taxAmount||0)>0||items.some(i=>Number(i.taxAmountMinor??i.taxAmount??0)>0),reg=snap.registered===true;
 // Optional ordinary invoice fields are omitted when missing.
 if(!/^[A-Z]{2}$/.test(cc))throw review('Complete the seller country in Business configuration.');
 if(!text(order.currency)||!items.length||!c.name||!c.address)throw review('Order requires a currency, line items and customer name and address.');
 if(!['auto','in-bill-of-supply'].includes(mode))throw review('Unsupported invoice document type.');
 if((snap.destination?.country||c.country)&&country(snap.destination?.country||c.country)!==cc)throw review('Cross-border invoice requires manual review.');

 let type=cc==='US'?'sales':(['GB','IN'].includes(cc)?'standard':'commercial');
 if(mode==='in-bill-of-supply'&&cc==='IN'&&reg&&!taxable){
  if(order.currency!=='INR'||!s.taxId)throw review('Bill of Supply requires an eligible India order with no GST charged, INR and recorded GSTIN.');
  type='bill-of-supply';
 }else if(cc==='IN'&&reg)type='gst';else if(cc==='GB'&&reg)type='vat';
 // A recorded GST charge takes precedence over a Bill of Supply preference.
 // Do not alter the original tax snapshot, GST amount, currency or seller registration.
 // Non-registered sellers remain on the non-GST invoice path, and the existing
 // taxable-without-registration validation below continues to require review.
 if((reg||taxable)&&(!(s.legalName||s.tradeName)||!s.address||!s.city))throw review('Complete the supplier name and address before issuing a registered tax document.');
 if(type==='gst'||type==='bill-of-supply'){
  const missing=[];
  if(!/^[0-9A-Z]{15}$/.test(s.taxId))missing.push({field:'GSTIN',message:!s.taxId?'Seller GSTIN is missing.':'Seller GSTIN is invalid. A valid GSTIN must contain 15 letters/numbers.'});
  if(!s.stateCode)missing.push({field:'sellerStateCode',message:'Supplier GST state code is missing.'});
  if(!s.pincode)missing.push({field:'sellerPincode',message:'Supplier PIN code is missing.'});else if(!/^[1-9][0-9]{5}$/.test(s.pincode))missing.push({field:'sellerPincode',message:'Supplier PIN code must be a valid 6-digit Indian PIN.'});
  items.forEach((item,index)=>{if(!text(item.hsnCode))missing.push({field:'HSN/SAC',orderLine:index+1,product:text(item.name)||`Order item ${index+1}`,sku:text(item.sku)||undefined,productCode:text(item.productCode)||undefined,message:`HSN/SAC is missing for \"${text(item.name)||`Order item ${index+1}`}\".`})});
  if(missing.length){const error=review(`GST invoice cannot be generated. ${missing.length} required field${missing.length===1?' is':'s are'} missing or invalid.`);error.missing=missing;throw error;}
  if(type==='gst'&&(!Array.isArray(snap.components)||!snap.components.length||!snap.destination?.state||order.currency!=='INR'))throw review('GST template requires a saved place of supply and charge currency INR.');
  if(snap.reverseCharge===true)throw review('Reverse-charge GST invoices require manual handling.');
  if(snap.eInvoiceRequired===true||settings.invoiceExternalIssuance===true)throw review('Issue the tax document through the approved e-invoice system.');
 }
 if(type==='vat'&&(!s.taxId||snap.currency!=='GBP'||!Number.isSafeInteger(snap.baseTaxAmountMinor)||!order.supplyAt&&!order.handoverAt))throw review('VAT invoice requires VAT number, recorded sterling VAT and an actual supply date.');
 if(taxable&&(!reg||!['IN','GB','US'].includes(cc)))throw review('Unsupported or unverified recorded tax; review the invoice outside this template.');
 if(settings.invoiceExternalIssuance===true)throw review('This site uses external statutory invoicing.');
 if(order.currency!==settings.defaultCurrency&&!snap.country)throw review('Legacy order currency differs from current store currency; review before issuing.');
 if(cc==='US'&&reg&&(!s.stateCode||!s.pincode||!snap.destination?.state))throw review('US Sales Invoice requires seller state/ZIP and recorded tax destination state.');
 return {seller:s,type,country:cc,supplyDate:order.supplyAt||order.handoverAt||null,prefix:numbering(settings.invoicePrefix,cc,date),buyerTaxId};
}
function manualDetails(body,now=new Date()){
 const date=text(body.supplyDate),buyerTaxId=text(body.buyerTaxId).toUpperCase();
 const parsed=date?new Date(date+'T00:00:00.000Z'):null;
 if(parsed&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==date||date>now.toISOString().slice(0,10)))throw review('Use a valid actual supply date, not a future date.');
 if(buyerTaxId&&!/^[A-Z0-9 /-]{3,40}$/.test(buyerTaxId))throw review('Check the buyer tax registration number.');
 return {supplyDate:parsed,buyerTaxId};
}
function settingsValues(k,v){if(k==='invoiceExternalIssuance'||k==='invoiceShowPan')return v===true;if(k==='invoiceDocumentMode'&&!['auto','in-bill-of-supply'].includes(v))throw review('Choose a supported invoice document type.');return text(v);}
module.exports={seller,numbering,prepare,manualDetails,settingsValues,review};
