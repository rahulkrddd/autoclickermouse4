'use strict';
const mongoose=require('mongoose'),Gift=require('../../models/GiftCard'),Setting=require('../../models/Setting'),Payment=require('../../models/Payment'),Order=require('../../models/Order'),Customer=require('../../models/Customer');
const R=require('./rules'),O=require('../payment/core/paymentOrchestrator'),P=require('../payment/core/sitePaymentConfig'),M=require('../payment/currency/money');
const configKey='giftCardSettingsV1';
function configScope(settings){const c=P.configuration(settings);return {baseCurrency:c.baseCurrency,country:c.country,key:configKey+':'+c.country+':'+c.baseCurrency};}
async function config(settings){
 const scope=configScope(settings),row=await Setting.findOne({key:scope.key}).lean(),legacy=row?.value?null:await Setting.findOne({key:configKey}).lean();
 const value=row?.value||(scope.baseCurrency==='INR'?legacy?.value:null)||(scope.country==='IN'&&scope.baseCurrency==='INR'?R.defaults:null);
 const meta={baseCurrency:scope.baseCurrency,country:scope.country,baseExponent:M.EXPONENTS[scope.baseCurrency]};
 return value?{...R.settings(value,scope.baseCurrency),...meta,configured:true}:{presets:[],min:null,max:null,tax:0,enabled:false,...meta,configured:false};
}
async function presetSources(settings){
 const target=configScope(settings),rows=await Setting.find({key:{$regex:'^giftCardSettingsV1:[A-Z]{2}:[A-Z]{3}$'}}).select('key').lean();
 return [...new Set([configKey+':IN:INR',...rows.map(x=>x.key)])].filter(key=>key!==target.key).map(key=>{const [,country,currency]=key.split(':');return {country,currency};});
}
async function previewPresets(settings,country,currency,getRate=require('../commerce/fxService').get){
 const target=await config(settings),cfg=P.configuration(settings);
 if(target.configured)throw Object.assign(Error('This market already has saved Gift Card settings.'),{status:409});
 if(!/^[A-Z]{2}$/.test(country)||!Object.hasOwn(M.EXPONENTS,currency))throw Object.assign(Error('Choose a valid source market.'),{status:400});
 const source=await config({...settings,paymentCountry:country,defaultCurrency:currency});
 if(!source.configured)throw Object.assign(Error('No Gift Card settings found for the source market.'),{status:404});
 const I=require('../commerce/integerMoney');let fx;
 try{fx=await getRate(currency,target.baseCurrency,cfg.env);if(fx.from!==currency||fx.to!==target.baseCurrency||I.rational(fx.rate).n<=0n)throw Error('Invalid rate');}catch{throw Object.assign(Error('Exchange rate unavailable. No Gift Card settings were changed.'),{status:503});}
 const convert=v=>Number(M.decimal(I.convert(R.minor(v,currency),currency,target.baseCurrency,fx.rate),target.baseCurrency));
 const presets=source.presets.map(convert).sort((a,b)=>a-b),min=convert(source.min),max=convert(source.max),tax=source.tax;
 let warning='';try{R.settings({presets,min,max,tax},target.baseCurrency);}catch(e){warning=e.message+' Adjust the preview before saving.';}
 return {presets,min,max,tax,country:target.country,baseCurrency:target.baseCurrency,sourceCurrency:currency,asOf:fx.asOf,warning};
}
const testPolicy=require('./paymentPolicy');
function paymentOptions(settings,target){const c=P.configuration(settings),currency=target||c.baseCurrency;if(!R.key('production'))return {mode:null,currency,gateways:[],currencies:[]};const currencies=P.checkoutCurrencies(settings).map(({code,gateways})=>({code,gateways:gateways.length?testPolicy.liveGateways(settings,code).filter(g=>gateways.includes(g)):[]}));return{mode:'production',currency,baseCurrency:c.baseCurrency,multiCurrencyEnabled:settings.multiCurrencyEnabled===true,defaultGateway:c.defaultGateway,country:c.country,gateways:currencies.find(x=>x.code===currency)?.gateways||[],currencies};}
function paymentReadiness(settings,giftConfig){const options=paymentOptions(settings),issues=[];
if(giftConfig.configured===false)issues.push('Save Gift Card amounts for this market before enabling sales.');else if(!giftConfig.enabled)issues.push('Enable Gift Cards in Storefront availability and save.');
if(!R.key('production'))issues.push('The existing store session secret is unavailable. Check the deployment configuration.');
if(!issues.length&&!options.currencies.some(x=>x.gateways.length))issues.push('No enabled live product gateway is eligible for the store currencies. Check the existing payment configuration and live credentials.');
return{ready:!issues.length,issues,currencies:options.currencies.filter(x=>x.gateways.length)};}
function couponCode(value){const code=String(value||'').trim().toUpperCase();if(code.length>64||/[\x00-\x1f]/.test(code))throw Error('Invalid coupon code');return code;}
async function price(settings,giftConfig,value,currency,{code='',mobile='',discountFor}={}){
 const options=paymentOptions(settings,currency);if(!options.gateways.length)throw Error('Gift Card online payment is not configured for this currency.');
 const cfg=P.configuration(settings),baseCurrency=cfg.baseCurrency,I=require('../commerce/integerMoney'),original=R.totals(value,giftConfig,baseCurrency),bill={...original,taxRate:giftConfig.tax};let coupon=null;
 code=couponCode(code);if(code){
  const face=Number(M.decimal(bill.face,baseCurrency));
  coupon=await discountFor(code,face,[{p:{_id:'system-digital-gift-card',price:face,currency:baseCurrency},q:1}],mobile);
  if(!R.couponEligible(coupon?.coupon))throw Error('This coupon is not enabled for Gift Card purchases.');
  bill.discount=M.toMinor(coupon.discount,baseCurrency);if(bill.discount<=0||bill.discount>=bill.face)throw Error('Gift Card coupons must leave a positive amount payable online.');
  bill.couponCode=coupon.code;bill.couponSnapshot=coupon.couponSnapshot;bill.tax=I.percent(bill.face-bill.discount,giftConfig.tax);bill.total=bill.face-bill.discount+bill.tax;
 }
 const fx=await require('../commerce/fxService').get(baseCurrency,options.currency,cfg.env),convert=n=>I.convert(n,baseCurrency,options.currency,fx.rate),chargeMinor=convert(bill.total),faceMinor=convert(bill.face),netMinor=convert(bill.face-(bill.discount||0));
 if(chargeMinor<testPolicy.minimumMinor(options.currency))throw Error('Gift Card amount is too small in this currency.');
 return{...options,baseCurrency,bill,fx,coupon,originalTotalMinor:original.total,chargeMinor,summary:{face:faceMinor,tax:chargeMinor-netMinor,shipping:0,total:chargeMinor,...(coupon?{discount:faceMinor-netMinor}:{})},charge:M.decimal(chargeMinor,options.currency),exponent:M.EXPONENTS[options.currency]};
}

let readiness;
async function ready(){if(!readiness)readiness=(async()=>{const h=await mongoose.connection.db.admin().command({hello:1});if(!h.setName&&h.msg!=='isdbgrid')throw Error('Gift Card payments require MongoDB transaction support.');await Gift.createIndexes();const indexes=await Payment.collection.indexes();for(const field of ['internalOrderId','gatewayOrderId','paymentId'])if(!indexes.some(i=>i.unique&&Object.keys(i.key).length===3&&i.key.siteId===1&&i.key.gateway===1&&i.key[field]===1))throw Error('Gift Card payments require the existing unique Payment indexes.');})().catch(e=>{readiness=null;throw e;});return readiness;}
async function create(q,ctx){const settings=await ctx.settingsService.all(),giftConfig=await config(settings);if(!giftConfig.enabled)throw Error('Gift Card temporarily unavailable.');const b=q.body||{},baseCurrency=giftConfig.baseCurrency;if((b.baseCurrency&&b.baseCurrency!==baseCurrency)||(b.marketCountry&&b.marketCountry!==giftConfig.country))throw Error('Gift Card store country or currency changed. Reload and review the total.');const gateway=String(b.gateway||''),currency=String(b.currency||baseCurrency).toUpperCase(),options=paymentOptions(settings,currency);if(!options.gateways.includes(gateway))throw Error('Gift Card online payment is not configured for this store.');
if(b.consent!==true)throw Error('Confirm checkout consent before paying.');
if(b.items||b.deliveryMode||b.shippingCharge||b.giftCard)throw Error('Gift Card checkout accepts online payment only.');
const key=String(b.idempotencyKey||'');if(!/^gift_[a-f0-9]{28}$/.test(key))throw Error('Invalid checkout reference.');
const merchant=P.configuration(settings),name=String(b.name||'').trim(),email=String(b.email||'').trim(),mobile=ctx.normalizeMobile(b.mobile);
if(name.length<2||name.length>100||/[<>\x00-\x1f]/.test(name)||email.length>150||!(merchant.country==='IN'?/^[6-9]\d{9}$/.test(mobile):require('../payment/core/customerValidation').validPhone(mobile))||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter your name, email and a valid mobile number.');
const customer={name,email,mobile,country:merchant.country},owner=O.digest(q.sessionID),amount=R.minor(b.amount,baseCurrency),code=couponCode(b.coupon),hash=O.digest({customer,amount,gateway,currency,baseCurrency,...(code?{coupon:code}:{})});
await ready();let pay=await Payment.findOne({gateway,internalOrderId:key});
if(!pay){const reviewed=await price(settings,giftConfig,b.amount,currency,{code,mobile,discountFor:ctx.couponDiscount}),bill=reviewed.bill;if(bill.total!==b.expectedMinor||reviewed.chargeMinor!==b.expectedChargeMinor)throw Error('Gift Card pricing changed. Reload the page and review the total.');O.urls(key,gateway);
const doc={gateway,gatewayMode:options.mode,gatewayOrderId:'pending_'+key,internalOrderId:key,ownerSessionHash:owner,requestHash:hash,...M.snapshot(reviewed.charge,currency),moneyVersion:2,baseCurrency,baseAmountMinor:bill.total,fxSnapshot:reviewed.fx,exchangeRate:reviewed.fx.rate,merchantCountry:merchant.country,squareLocationId:gateway==='square'?P.configuration(settings).env.SQUARE_LOCATION_ID:undefined,status:'created',giftCardPurchase:bill,gatewayPayload:{customer,items:[],shippingCharge:0,deliveryMode:'digital',...(code?{couponCode:code}:{})}};
try{pay=reviewed.coupon?await require('../checkoutReservationService').create(doc,[],bill,reviewed.coupon,null):await Payment.create(doc);}catch(e){if(e.code!==11000)throw e;pay=await Payment.findOne({gateway,internalOrderId:key});}}
if(!pay?.giftCardPurchase||pay.gatewayMode!==options.mode||pay.ownerSessionHash!==owner||(pay.baseCurrency||'INR')!==baseCurrency||pay.currency!==currency||(pay.requestHash!==hash&&(code||baseCurrency!=='INR'||![O.digest({customer,amount,gateway,currency}),...(currency==='INR'?[O.digest({customer,amount,gateway}),O.digest({customer,amount})]:[])].includes(pay.requestHash))))throw Error('Checkout reference already in use.');
if(pay.status==='paid'||['refund_review','refunded'].includes(pay.fulfillmentState))throw Error('This payment has already been processed. Check its status.');
q.session.paymentCheckouts=[...new Set([...(q.session.paymentCheckouts||[]),gateway+':'+key])].slice(-20);
await new Promise((resolve,reject)=>q.session.save(e=>e?reject(e):resolve()));
return O.createProvider(pay);
}
async function issue(pay,paymentId,session){const b=pay.giftCardPurchase,c=pay.gatewayPayload?.customer,baseCurrency=pay.baseCurrency||'INR',major=n=>Number(M.decimal(n,baseCurrency));if(!b||!c||!P.NAMES.includes(pay.gateway)||!['sandbox','production'].includes(pay.gatewayMode)||(pay.gatewayMode==='sandbox'&&!['cashfree','razorpay'].includes(pay.gateway))||pay.baseAmountMinor!==b.total||pay.amountMinor!==(pay.fxSnapshot?require('../commerce/integerMoney').convert(b.total,baseCurrency,pay.currency,pay.fxSnapshot.rate):b.total)||!pay.captureVerifiedAt||!R.key(pay.gatewayMode,pay.siteId))throw Error('Gift Card purchase verification mismatch');
if(b.couponCode){
 const Coupon=require('../../models/Coupon'),usage=require('../couponUsageService');
 if(pay.reservationState!=='held'||!pay.reservationExpiresAt||new Date(pay.reservationExpiresAt)<=new Date())throw Error('Gift Card coupon reservation expired. Captured payment requires refund review.');
 const coupon=await Coupon.findById(pay.checkoutQuote?.couponId).session(session);if(!coupon||coupon.code!==b.couponCode)throw Error('Gift Card coupon requires refund review.');
 const used=await usage.assertLimits(coupon,c.mobile,Order,session,pay._id);await usage.commitUsage(coupon,used,Coupon,session);pay.reservationState='consumed';
}
const now=new Date(),issuedAt=pay.captureVerifiedAt,orderId=await require('../orderIdService').unique(Order,session);
const customer=await Customer.findOneAndUpdate({mobile:c.mobile},{$set:{name:c.name,email:c.email,lastOrderAt:now},$setOnInsert:{firstOrderAt:now,customerCode:'CUS-'+c.mobile,status:'active'},$inc:{totalOrders:1,totalSpent:major(b.total)}},{upsert:true,new:true,session});
const [order]=await Order.create([{orderId,customerId:customer._id,customerSnapshot:c,items:[{legacyProductId:'system-digital-gift-card',name:pay.gatewayMode==='production'?'Digital Gift Card':'Digital Gift Card (Sandbox)',quantity:1,price:major(b.face),unitPriceMinor:b.face,lineGrossMinor:b.face,taxableValueMinor:b.face-(b.discount||0),lineDiscountMinor:b.discount||0,taxAmountMinor:b.tax,lineTotalMinor:b.total,lineSubtotal:major(b.face),taxableValue:major(b.face-(b.discount||0)),lineDiscount:major(b.discount||0),taxAmount:major(b.tax),lineTotal:major(b.total),taxRate:b.taxRate??b.tax*100/b.face}],subtotal:major(b.face),discount:major(b.discount||0),couponCode:b.couponCode||undefined,couponSnapshot:b.couponSnapshot,shippingCharge:0,taxAmount:major(b.tax),grandTotal:major(b.total),moneyVersion:2,subtotalMinor:b.face,discountMinor:b.discount||0,shippingTotalMinor:0,taxAmountMinor:b.tax,grandTotalMinor:b.total,baseCurrency,baseAmountMinor:b.total,currency:baseCurrency,paymentCurrency:pay.currency,paymentAmountMinor:pay.amountMinor,currencyExponent:M.EXPONENTS[baseCurrency],exchangeRate:pay.exchangeRate||'1',fxSnapshot:pay.fxSnapshot,deliveryMode:'digital',giftCardPurchase:true,paymentStatus:'paid',paymentMethod:pay.gateway,paymentId,orderStatus:'Delivered',trackingHistory:[{status:'Delivered',at:now}]}],{session});
const pinGroup=await require('./pinGroups').issueGroup(pay.ownerSessionHash,pay.siteId,session);
await Gift.create([{pinGroupId:pinGroup._id,orderId:order._id,paymentId:pay._id,faceMinor:b.face,balanceMinor:b.face,currency:baseCurrency,mode:pay.gatewayMode,issuedAt,expiresAt:R.expiry(issuedAt),...R.seal(pay.siteId,order._id,R.key(pay.gatewayMode,pay.siteId))}],{session});
pay.orderId=order._id;pay.status='paid';pay.fulfillmentState='complete';pay.fulfillmentError=undefined;pay.verifiedAt=now;pay.gatewayPayload=undefined;await pay.save({session});return order;
}
module.exports={configKey,configScope,config,presetSources,previewPresets,paymentOptions,paymentReadiness,price,create,issue};
