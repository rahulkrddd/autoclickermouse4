'use strict';
async function request(url,options={}){const response=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error('Payment provider request failed. Check payment status before retrying.'),{status:502,providerStatus:response.status,providerCode:data.error?.code||data.name||data.errors?.[0]?.code});return data}
function same(a,b){const crypto=require('crypto'),x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function verified(p,v){const money=require('../currency/money');const expected=p.amountMinor??money.toMinor(p.amount,p.currency);if(!v.paid)return null;if(v.currency!==p.currency||v.amountMinor!==expected||!v.paymentId)throw Object.assign(Error('Payment amount or currency mismatch; admin review required'),{status:409});return v}
module.exports={request,same,verified};
