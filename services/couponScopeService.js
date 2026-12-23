'use strict';
const M=require('./commerce/integerMoney');
function eligible(coupon,lines){const products=(coupon.applicableProductIds||[]).map(String),categories=(coupon.applicableCategoryIds||[]).map(String);return lines.filter(x=>(!products.length||products.includes(String(x.p._id)))&&(!categories.length||categories.includes(String(x.p.category||''))))}
function discount(coupon,lines){const selected=eligible(coupon,lines),currency=lines[0]?.p?.currency||'INR';if(!selected.length)throw Error('This coupon is not applicable to the selected products.');const subtotal=M.add(...selected.map(x=>M.mul(M.minor(x.p.price,currency),Number(x.q))));let amount=coupon.type==='percent'?M.percent(subtotal,coupon.value):M.minor(coupon.value,currency);if(coupon.maxDiscount!=null)amount=Math.min(amount,M.minor(coupon.maxDiscount,currency));return{discount:M.major(Math.min(subtotal,amount),currency),eligibleIds:selected.map(x=>String(x.p._id))}}
module.exports={eligible,discount};
