'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {prepare}=require('../services/commerce/invoiceProfile');
const seller={legalName:'Test Supplier',tradeName:'Test Shop',address:'Market Road',city:'Kurud',stateCode:'22',pincode:'493663',country:'IN',registrationNumber:'22AAAAA0000A1Z5',invoiceDocumentMode:'in-bill-of-supply'};
const settings={sellerLegalName:seller.legalName,sellerAddress:seller.address,sellerCity:seller.city,sellerStateCode:seller.stateCode,sellerPincode:seller.pincode,invoiceDocumentMode:'auto',invoicePrefix:'INV',defaultCurrency:'INR'};
function order({registered=true,tax=1,mode='in-bill-of-supply',country='IN',currency='INR'}={}){return {currency,taxAmount:tax,customerSnapshot:{name:'Customer',address:'Kurud',country},taxSnapshot:{version:2,country,registered,currency,baseTaxAmountMinor:Math.round(tax*100),components:tax>0?[{type:'CGST',amountMinor:Math.round(tax*50)},{type:'SGST',amountMinor:Math.round(tax*50)}]:[],destination:{country,state:country==='IN'?'Chhattisgarh':'England'},registrationNumber:registered?seller.registrationNumber:'',seller:{...seller,invoiceDocumentMode:mode}},grandTotal:87};}
const items=[{name:'Paintable Vehicle',sku:'SKU-1',hsnCode:'9503',taxAmountMinor:100}];
const date=new Date('2026-12-05T12:00:00Z');
function check(o,lines=items){return prepare(settings,o,lines,date);}
test('registered India seller with GST charged gets GST tax invoice even if snapshot requests Bill of Supply',()=>{const result=check(order());assert.equal(result.type,'gst');assert.equal(result.seller.taxId,seller.registrationNumber);});
test('registered India seller with no GST and Bill of Supply preference keeps Bill of Supply',()=>assert.equal(check(order({tax:0}),[{...items[0],taxAmountMinor:0}]).type,'bill-of-supply'));
test('registered India seller in automatic mode receives GST invoice',()=>assert.equal(check(order({mode:'auto'})).type,'gst'));
test('non-registered India seller with zero GST gets ordinary invoice without GSTIN requirement',()=>{const o=order({registered:false,tax:0});o.taxSnapshot.seller={...seller,invoiceDocumentMode:'in-bill-of-supply',registrationNumber:''};assert.equal(check(o,[{...items[0],taxAmountMinor:0}]).type,'standard');});
test('non-registered seller with GST charged remains blocked for review',()=>assert.throws(()=>check(order({registered:false})),/Unsupported or unverified recorded tax/));
test('recorded GST without historical seller GSTIN remains blocked, not silently converted',()=>{const o=order();o.taxSnapshot.registrationNumber='';o.taxSnapshot.seller.registrationNumber='';assert.throws(()=>check(o),/GSTIN/);});
test('registered seller outside India cannot be mislabeled Bill of Supply',()=>{const o=order({country:'GB',currency:'GBP',mode:'in-bill-of-supply'});o.taxSnapshot.registrationNumber='GB123456789';o.taxSnapshot.seller={...seller,country:'GB',registrationNumber:'GB123456789'};o.supplyAt=date;assert.equal(check(o).type,'vat');});
test('cross-border and missing HSN remain subject to original invoice compliance',()=>{const o=order();o.customerSnapshot.country='US';o.taxSnapshot.destination.country='US';assert.throws(()=>check(o),/Cross-border/);assert.throws(()=>check(order(),[{name:'Vehicle',taxAmountMinor:100}]),/HSN/);});
test('inconsistent order-level and line-level GST remains blocked by original snapshot checks',()=>assert.throws(()=>check(order({tax:0})),/GST template requires a saved place of supply/));
test('automatic GST invoice still requires saved tax components and place of supply',()=>assert.throws(()=>check(order({tax:0,mode:'auto'}),[{...items[0],taxAmountMinor:0}]),/GST template requires a saved place of supply/));
