'use strict';
const scope=require('./couponScopeService');
const money=require('./commerce/couponCurrency');
const normalizeCode=value=>typeof value==='string'?value.trim().toUpperCase():'';
function windowFor(start,end){
 const from=start==null||start===''?-Infinity:new Date(start).getTime();
 const until=end==null||end===''?Infinity:new Date(end).getTime();
 return !Number.isNaN(from)&&!Number.isNaN(until)&&from<until?{from,until}:null;
}
const current=(w,now)=>w&&w.from<=now&&now<w.until;
const priority=card=>Number.isFinite(Number(card.priority))?Number(card.priority):0;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const validAmount=(n,positive=false)=>typeof n==='number'&&Number.isFinite(n)&&(positive?n>0:n>=0);
async function discover({siteId,product,loadPage,loadCoupons,catalogConfig,convert=money.convert,clock=Date.now}){
 if(!product?._id||product.active!==true||String(product.siteId)!==siteId)return [];
 const page=await loadPage(siteId);
 if(page?.enabled!==true||String(page.siteId)!==siteId||!Array.isArray(page.offers))return [];
 const now=clock();
 const cards=page.offers.filter(o=>o?.active===true&&normalizeCode(o.couponCode)&&current(windowFor(o.startsAt,o.endsAt),now))
  .sort((a,b)=>priority(b)-priority(a)||compare(normalizeCode(a.couponCode),normalizeCode(b.couponCode))||compare(String(a._id||''),String(b._id||'')));
 const codes=[...new Set(cards.map(o=>normalizeCode(o.couponCode)))];
 if(!codes.length)return [];
 const coupons=await loadCoupons(siteId,codes),byCode=new Map();
 for(const c of coupons){const code=normalizeCode(c?.code);if(c&&String(c.siteId)===siteId&&codes.includes(code))byCode.set(code,c);}
 const seen=new Set(), candidates=[];
 for(const offer of cards){
  const code=normalizeCode(offer.couponCode),coupon=byCode.get(code);
  if(seen.has(code)||coupon?.active!==true||!['fixed','percent'].includes(coupon.type))continue;
  const cw=windowFor(coupon.startAt,coupon.expiresAt);
  if(!current(cw,now)||!validAmount(coupon.value,true)||(coupon.type==='percent'&&coupon.value>100)||
   (coupon.minOrder!=null&&!validAmount(coupon.minOrder))||(coupon.maxDiscount!=null&&!validAmount(coupon.maxDiscount)))continue;
  if(!Array.isArray(coupon.applicableProductIds)||!Array.isArray(coupon.applicableCategoryIds))continue;
  if(!scope.eligible(coupon,[{p:product}]).length)continue;
  seen.add(code);candidates.push({coupon,code,until:Math.min(cw.until,windowFor(offer.startsAt,offer.endsAt).until)});
 }
 if(!candidates.length)return [];
 const cfg=await catalogConfig();
 const rows=await Promise.all(candidates.map(async({coupon,code,until})=>{
  try{
   const resolved=await convert(coupon,cfg.baseCurrency,{env:cfg.env});
   if(!validAmount(resolved.value,true)||!validAmount(resolved.minOrder)||
    (resolved.maxDiscount!=null&&!validAmount(resolved.maxDiscount)))return null;
   const fmt=new Intl.NumberFormat(undefined,{style:'currency',currency:resolved.currency,currencyDisplay:'narrowSymbol'});
   const terms=[];
   if(resolved.minOrder>0)terms.push(`Min. order ${fmt.format(resolved.minOrder)}`);
   if(resolved.maxDiscount!=null)terms.push(`Max. discount ${fmt.format(resolved.maxDiscount)}`);
   terms.push('Eligible orders only');
   return {id:code,headline:`Up to ${coupon.type==='percent'?`${resolved.value}%`:fmt.format(resolved.value)} off`,termsText:terms.join(' \u00b7 '),couponCode:code,offerUrl:'/offers',expiresAt:Number.isFinite(until)?until:null};
  }catch{return null;}
 }));
 const finished=clock();
 return rows.filter(row=>row&&(row.expiresAt==null||finished<row.expiresAt));
}
module.exports={discover};
