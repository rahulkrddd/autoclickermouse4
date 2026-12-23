'use strict';
const policy=require('../payment/core/sitePaymentConfig');
function isLiveGateway(name,env){
 if(name==='stripe')return /^(sk|rk)_live_/.test(String(env.STRIPE_SECRET_KEY||''));
 if(name==='razorpay')return /^rzp_live_/.test(String(env.RAZORPAY_KEY_ID||''));
 return ['cashfree','paypal','square'].includes(name)&&String(env[name.toUpperCase()+'_ENV']||'')==='production';
}
function isTestGateway(name,env){
 if(name==='cashfree')return String(env.CASHFREE_ENV||'sandbox').toLowerCase()==='sandbox';
 if(name==='razorpay')return /^rzp_test_/.test(String(env.RAZORPAY_KEY_ID||''));
 return false;
}
function sandboxAllowed(env,dbName){return env.NODE_ENV!=='production'&&env.GIFT_CARD_SANDBOX==='1'&&/(?:_test|_sandbox)$/i.test(dbName||'');}
function liveGateways(settings,currency,env=process.env){const cfg=policy.configuration(settings,env),view=policy.publicConfig(settings,env,currency);return policy.NAMES.filter(name=>view[name]?.enabled&&isLiveGateway(name,cfg.env));}
function minimumMinor(currency){return currency==='INR'?100:1;}
module.exports={isLiveGateway,isTestGateway,sandboxAllowed,liveGateways,minimumMinor};
