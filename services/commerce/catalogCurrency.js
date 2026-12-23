'use strict';
const M=require('./integerMoney'),fx=require('./fxService'),{currency}=require('../payment/currency/money');
function sourceOf(row,fallback){return currency(row.currency||fallback||'INR')}
function context(config,{rates,getRate=fx.get}={}){
 const to=currency(config.baseCurrency),snapshots={},pending=new Map();
 async function rate(from){
  if(from===to)return null;
  if(!pending.has(from))pending.set(from,(async()=>{
   try{const r=rates?rates[from]:await getRate(from,to,config.env);if(!r||r.from!==from||r.to!==to||M.rational(r.rate).n<=0n)throw Error('Invalid catalog exchange rate');snapshots[from]=r;return r;}
   catch(cause){if(!rates){const message=String(cause?.message||''),reason=/stale/.test(message)?'stale-rate':/APP_ID/.test(message)?'missing-provider-credential':/pair unavailable/.test(message)?'pair-unavailable':/Invalid/.test(message)?'invalid-rate':/Unsupported FX/.test(message)?'unsupported-provider':cause?.name==='TimeoutError'?'timeout':cause?.name==='TypeError'?'network-or-response':'provider-failure';const configured=config.env?.FX_PROVIDER||'frankfurter';console.warn('Catalog FX unavailable',{from,to,provider:['frankfurter','openexchangerates'].includes(configured)?configured:'unsupported',reason});}throw Object.assign(Error(rates?'Catalog changed. Review a new price quote.':'Prices are temporarily unavailable in '+to+'. Please try again later.'),{status:rates?409:503});}
  })());
  return pending.get(from);
 }
 async function price(row,fallback){
  const from=sourceOf(row,fallback),r=await rate(from);
  if(row.price==null)throw Object.assign(Error('Catalog price unavailable'),{status:409});
  const amount=value=>M.major(r?M.convert(M.minor(value,from),from,to,r.rate):M.minor(value,from),to);
  return {...row,currency:to,price:amount(row.price),oldPrice:row.oldPrice==null?row.oldPrice:amount(row.oldPrice)};
 }
 return {to,price,snapshots};
}
function removeForeignCopy(value,to){
 return typeof value==='string'?value.replace(/(?:\u20b9\s*|\bINR\s+)(\d[\d,]*(?:\.\d+)?)(?:\s+price\b)?|\b\d[\d,]*(?:\.\d+)?\s+INR\b/gi,m=>to==='INR'?m:'the listed price'):value;
}
async function products(rows,config,opts){
 const c=context(config,opts);
 return Promise.all(rows.map(async row=>{
  try{const p=await c.price(row);
  return {...p,storeCurrency:c.to,shortDescription:removeForeignCopy(p.shortDescription,c.to),description:removeForeignCopy(p.description,c.to),features:Array.isArray(p.features)?p.features.map(v=>removeForeignCopy(v,c.to)):p.features,variants:await Promise.all((row.variants||[]).map(v=>c.price(v,row.currency)))};
  }catch(e){if(!opts?.allowUnavailable||e.status!==503)throw e;
   const unavailable=p=>({...p,price:null,oldPrice:null,currency:c.to,priceUnavailable:true,addToCartEnabled:false,buyNowEnabled:false});
   return {...unavailable(row),storeCurrency:c.to,shortDescription:removeForeignCopy(row.shortDescription,c.to),description:removeForeignCopy(row.description,c.to),features:Array.isArray(row.features)?row.features.map(v=>removeForeignCopy(v,c.to)):row.features,variants:(row.variants||[]).map(unavailable)};
  }
 }));
}
async function lines(rows,config,opts){
 const c=context(config,opts);
 const items=await Promise.all(rows.map(async x=>{
  const sourceCurrency=sourceOf(x.p,x.product?.currency),sourcePriceMinor=M.minor(x.p.price,sourceCurrency);
  return {...x,p:{...await c.price(x.p,x.product?.currency),sourceCurrency,sourcePriceMinor}};
 }));
 return {items,rates:c.snapshots};
}
function sameSource(actual,quoted){
 return quoted?.sourceCurrency==null||(actual.sourceCurrency===quoted.sourceCurrency&&actual.sourcePriceMinor===quoted.sourcePriceMinor);
}
module.exports={products,lines,sameSource,context};
