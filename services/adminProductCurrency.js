'use strict';
const {currency,toMinor}=require('./payment/currency/money');
const has=(o,k)=>Object.hasOwn(o,k);
function forEditor(body,siteCurrency,existing){
 const current=currency(siteCurrency),out={...body};
 if(body.currency&&currency(body.currency)!==current)throw Object.assign(Error('Store currency changed. Reopen the product editor and review the price.'),{status:409});
 const source=existing?currency(existing.currency||'INR'):current;
 if(existing&&source!==current&&String(body.repriceInStoreCurrency)!=='true'){
  Object.assign(out,{currency:source,price:existing.price,oldPrice:existing.oldPrice});
 }else{
  if(!has(body,'price')||String(body.price??'').trim()==='')throw Object.assign(Error('Enter a product price in '+current+'.'),{status:400});
  toMinor(body.price,current);if(String(body.oldPrice??'').trim()!=='')toMinor(body.oldPrice,current);
  out.currency=current;
 }
 if(Array.isArray(body.variants)){
  const previous=new Map((existing?.variants||[]).map(v=>[String(v.variantId),v]));
  out.variants=body.variants.map(v=>{const old=previous.get(String(v.variantId));return forEditor(v,current,old?{price:old.price,oldPrice:old.oldPrice,currency:old.currency||source}:null);});
 }
 return out;
}
async function displayPrices(rows,config){
 const {lines}=require('./commerce/catalogCurrency');
 const groups=new Map(),result=new Map();
 for(const row of rows){const code=row.currency||'INR';if(!groups.has(code))groups.set(code,[]);groups.get(code).push(row);}
 await Promise.all([...groups.values()].map(async group=>{try{const priced=await lines(group.map(p=>({p})),config);for(const {p} of priced.items)result.set(String(p._id),{displayCurrency:p.currency,displayPrice:p.price,displayOldPrice:p.oldPrice});}catch{for(const p of group)result.set(String(p._id),{displayCurrency:config.baseCurrency,displayPrice:null,displayOldPrice:null});}}));
 return result;
}
module.exports={forEditor,displayPrices};
