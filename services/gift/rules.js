'use strict';
const crypto=require('node:crypto'),M=require('../payment/currency/money');
const defaults=Object.freeze({presets:Object.freeze([10,50,100,500,1000,5000]),min:10,max:5000,tax:0,enabled:true});
function minor(value,code='INR'){const s=String(value??'');if(!/^\d{1,6}(\.\d{1,2})?$/.test(s))throw Error('Enter a valid amount with at most two decimal places.');return M.toMinor(s,code);}
function settings(input,code='INR'){if(input.enabled!==undefined&&typeof input.enabled!=='boolean')throw Error('Gift Card availability must be true or false.');if(!Array.isArray(input.presets)||input.presets.length<2||input.presets.length>20)throw Error('Provide 2 to 20 preset amounts.');const p=input.presets.map(v=>minor(v,code)),lo=minor(input.min,code),hi=minor(input.max,code),tax=minor(input.tax);if(new Set(p).size!==p.length||p.some(x=>x<10**M.EXPONENTS[code])||lo<10**M.EXPONENTS[code]||hi<lo||tax>10000)throw Error('Check unique presets, amount range and tax (0 to 100%).');return{presets:p.map(x=>Number(M.decimal(x,code))),min:Number(M.decimal(lo,code)),max:Number(M.decimal(hi,code)),tax:tax/100,enabled:input.enabled!==false};}
function totals(value,c,code=c.baseCurrency||'INR'){const face=minor(value,code);if(!c.presets.some(x=>minor(x,code)===face)&&(face<minor(c.min,code)||face>minor(c.max,code)))throw Error('Choose a preset or enter an amount in the allowed range.');const tax=Math.floor((face*minor(c.tax)+5000)/10000);return{face,tax,total:face+tax};}
function expiry(at){const d=new Date(at),m=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()+1);if(d.getUTCMonth()!==m)d.setUTCDate(0);return d;}
function hexKey(value){const v=String(value||'').trim();return /^[0-9a-f]{64}$/i.test(v)?Buffer.from(v,'hex'):null;}
function key(mode='sandbox',site=process.env.SITE_ID){
 if(mode!=='production')return hexKey(process.env.GIFT_CARD_TEST_KEY);
 const secret=String(process.env.SESSION_SECRET||'');
 const scope=String(site||'').trim().toLowerCase();
 if(secret.length<32||!scope)return null;
 return Buffer.from(crypto.hkdfSync('sha256',secret,'mannas-gift-card-v7',scope,32));
}
function legacyKey(){return hexKey(require('../payment/core/sitePaymentConfig').siteEnv().GIFT_CARD_SECRET);}
function open(card){
 const mode=card.mode||'sandbox',primary=key(mode,card.siteId);
 if(primary){try{return unseal(card,primary);}catch(err){if(mode!=='production')throw err;}}
 const legacy=mode==='production'?legacyKey():null;
 if(legacy)return unseal(card,legacy);
 throw Error('Gift Card code is unavailable.');
}
function seal(site,id,k=key()){const code=Array.from({length:24},()=>crypto.randomInt(10)).join(''),iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',k,iv);c.setAAD(Buffer.from(site+':'+id));return{codeHash:crypto.createHmac('sha256',k).update(site+':'+code).digest('hex'),last4:code.slice(-4),ciphertext:Buffer.concat([iv,c.update(code,'utf8'),c.final(),c.getAuthTag()]).toString('base64')};}
function unseal(card,k=key()){const b=Buffer.from(card.ciphertext,'base64'),d=crypto.createDecipheriv('aes-256-gcm',k,b.subarray(0,12));d.setAAD(Buffer.from(card.siteId+':'+card.orderId));d.setAuthTag(b.subarray(-16));return Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString('utf8');}
function couponEligible(coupon){return coupon?.allowGiftCards===true&&!coupon.applicableProductIds?.length&&!coupon.applicableCategoryIds?.length;}
module.exports={couponEligible,defaults,minor,settings,totals,expiry,key,legacyKey,seal,unseal,open};
