'use strict';
const money=require('../currency/money');
const NAMES=['stripe','paypal','square','razorpay','cashfree'];
const SQUARE={US:'USD',GB:'GBP',CA:'CAD',AU:'AUD',JP:'JPY',IE:'EUR',FR:'EUR',ES:'EUR'};
const PAYPAL=new Set(['USD','GBP','EUR','CAD','AUD','NZD','SGD','HKD','CHF','SEK','NOK','DKK','PLN','CZK','JPY']);
function siteEnv(env=process.env,id=env.SITE_ID){const prefix=String(id||'').toUpperCase().replace(/[^A-Z0-9]/g,'_')+'__';const out={...env};for(const [k,v]of Object.entries(env))if(k.startsWith(prefix))out[k.slice(prefix.length)]=v;return out}
function configuration(settings={},env=process.env){env=siteEnv(env);const country=String(settings.paymentCountry||env.PAYMENT_COUNTRY||'IN').toUpperCase(),baseCurrency=money.currency(settings.defaultCurrency||env.PAYMENT_CURRENCY||'INR');if(!/^[A-Z]{2}$/.test(country))throw Error('Merchant country must be an ISO two-letter code');return{siteId:env.SITE_ID,country,baseCurrency,defaultGateway:settings.defaultPaymentGateway||env.DEFAULT_ONLINE_PAYMENT_GATEWAY||'cashfree',env}}
const STRIPE=new Set(Object.keys(money.EXPONENTS));
function gatewaySupportsCurrency(name,currency,cfg){
 if(name==='razorpay'||name==='cashfree')return currency==='INR';
 if(name==='stripe')return STRIPE.has(currency);
 if(name==='paypal')return PAYPAL.has(currency);
 if(name==='square')return SQUARE[cfg.country]===currency;
 return false;
}
function currencyOrder(currency){
 if(currency==='INR')return ['razorpay','cashfree','stripe','paypal','square'];
 return ['stripe','paypal','square','razorpay','cashfree'];
}
function reason(name,cfg,settings={}){
 const e=cfg.env;if(!NAMES.includes(name))return'Unsupported gateway';
 const flag=settings[name+'Enabled'];
 if(flag===false||(flag!==true&&String(e[name.toUpperCase()+'_ENABLED']||(name==='cashfree'||name==='razorpay'?'true':'false'))!=='true'))return'Disabled';
 if(!gatewaySupportsCurrency(name,cfg.baseCurrency,cfg))return name==='square'?'Square requires the seller location currency':`${name} does not support ${cfg.baseCurrency} in this integration`;
 const keys={stripe:['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET'],paypal:['PAYPAL_CLIENT_ID','PAYPAL_CLIENT_SECRET','PAYPAL_WEBHOOK_ID'],square:['SQUARE_ACCESS_TOKEN','SQUARE_LOCATION_ID','SQUARE_WEBHOOK_SIGNATURE_KEY'],razorpay:['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET'],cashfree:['CASHFREE_APP_ID','CASHFREE_SECRET_KEY']};
 if(keys[name].some(k=>!String(e[k]||'').trim()||/^REPLACE_WITH_/i.test(String(e[k]).trim())))return'Credentials or webhook configuration missing';
 return null;
}
const regionalCurrencies={IN:['EUR','AED'],US:['CAD','EUR'],GB:['EUR','CAD'],CA:['EUR'],AU:['NZD','SGD'],NZ:['AUD','EUR'],SG:['AUD','JPY'],HK:['JPY','SGD'],JP:['EUR','AUD'],AE:['EUR','INR']};
function checkoutCurrencies(settings,env=process.env){
 const c=configuration(settings,env),enabled=settings.multiCurrencyEnabled===true,allowed=new Set([c.baseCurrency,...(enabled&&Array.isArray(settings.allowedCurrencies)?settings.allowedCurrencies:[])]);
 const extra=[...new Set([...(regionalCurrencies[c.country]||['EUR','CHF']),...allowed])].filter(code=>allowed.has(code)&&![c.baseCurrency,'USD','GBP'].includes(code)).slice(0,2);
 return [...new Set([c.baseCurrency,'USD','GBP',...extra])].map(code=>{
  const gateways=allowed.has(code)&&Object.hasOwn(money.EXPONENTS,code)?currencyOrder(code).filter(name=>!reason(name,{...c,baseCurrency:code},settings)):[];
  return {code,gateways,reason:gateways.length?null:allowed.has(code)?'No online gateway configured':'Not enabled for this store'};
 });
}
function publicConfig(settings={},env=process.env,targetCurrency){const c=configuration(settings,env);if(targetCurrency)c.baseCurrency=money.currency(targetCurrency);const out={siteId:c.siteId,country:c.country,currency:c.baseCurrency,multiCurrencyEnabled:settings.multiCurrencyEnabled===true,allowedCurrencies:settings.multiCurrencyEnabled===true?[...new Set([settings.defaultCurrency||'INR',...(settings.allowedCurrencies||[])])]:[settings.defaultCurrency||'INR']};for(const n of NAMES){const why=reason(n,c,settings);out[n]={enabled:!why,reason:why||undefined};if(n==='cashfree')out[n].mode=c.env.CASHFREE_ENV||'sandbox'}if(!targetCurrency)out.checkoutCurrencies=checkoutCurrencies(settings,env);out.defaultGateway=out[c.defaultGateway]?.enabled?c.defaultGateway:currencyOrder(c.baseCurrency).find(n=>out[n].enabled)||null;return out}
function assertGateway(name,settings,env,targetCurrency){const c=configuration(settings,env),check={...c,baseCurrency:targetCurrency||c.baseCurrency},why=reason(name,check,settings);if(why)throw Object.assign(Error(name+': '+why),{status:409});return c}
module.exports={NAMES,SQUARE,PAYPAL,STRIPE,siteEnv,configuration,gatewaySupportsCurrency,currencyOrder,reason,publicConfig,assertGateway,checkoutCurrencies};
