'use strict';
const catalogCurrency=require('./catalogCurrency');
const {currency}=require('../payment/currency/money');
function required(coupon){
 const raw=String(coupon?.currency||'').trim().toUpperCase();
 if(!raw)throw Object.assign(Error(`Coupon ${coupon?.code||''} has no currency. Re-save it in Admin before use.`),{status:409,code:'COUPON_CURRENCY_MISSING'});
 return currency(raw);
}
async function convert(coupon,targetCurrency,opts={}){
 const sourceCurrency=required(coupon),target=currency(targetCurrency),raw=coupon.toObject?coupon.toObject():{...coupon};
 const ctx=catalogCurrency.context({baseCurrency:target,env:opts.env||process.env},{...(opts.rates?{rates:opts.rates}:{}),...(opts.getRate?{getRate:opts.getRate}:{})});
 const money=async value=>value==null?value:(await ctx.price({price:Number(value),currency:sourceCurrency},sourceCurrency)).price;
 const resolved={...raw,sourceCurrency,currency:target,value:raw.type==='percent'?Number(raw.value):await money(raw.value),minOrder:await money(raw.minOrder||0),maxDiscount:raw.maxDiscount==null?null:await money(raw.maxDiscount)};
 resolved.fxSnapshot=sourceCurrency===target?null:ctx.snapshots[sourceCurrency]||null;
 return resolved;
}
function snapshot(original,resolved,discountApplied){return{code:original.code,type:original.type,sourceCurrency:original.currency,originalValue:original.value,originalMinOrder:original.minOrder,originalMaxDiscount:original.maxDiscount,currency:resolved.currency,resolvedValue:resolved.value,resolvedMinOrder:resolved.minOrder,resolvedMaxDiscount:resolved.maxDiscount,discountApplied,fxSnapshot:resolved.fxSnapshot||null}}
module.exports={required,convert,snapshot};
