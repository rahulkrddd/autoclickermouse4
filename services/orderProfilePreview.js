'use strict';

// Order lookup is not identity verification. Return only a masked preview.
const clean=value=>typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
const usable=value=>{const s=clean(value);return s&&!/^(?:n\/?a|none|null|unknown|not available|[-.]+)$/i.test(s)?s:'';};
const first=(rows,select)=>rows.map(select).find(Boolean)||'';
const validEmail=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const digits=value=>clean(value).replace(/\D/g,'');
const initial=value=>Array.from(value)[0]||'';
const region=value=>{const s=usable(value);return /^[\p{L}\p{M} .'-]{2,80}$/u.test(s)?s:'';};

function fromRecentOrders(orders){
 // The existing site-scoped lookup supplies newest-first orders.
 const recent=orders.slice(0,2);
 const snapshots=recent.map(order=>order.customerSnapshot||{});
 const name=first(snapshots,s=>usable(s.name));
 const mobile=first(snapshots,s=>{const n=digits(s.mobile);return n.length>=7&&n.length<=15?n:'';});
 const email=first(snapshots,s=>{const e=usable(s.email);return validEmail(e)?e:'';});
 const delivery=recent.find(order=>{
  const s=order.customerSnapshot||{};
  return !order.giftCardPurchase&&(!order.deliveryMode||order.deliveryMode==='delivery')&&usable(s.address)&&(usable(s.city)||usable(s.pincode));
 });
 const s=delivery?.customerSnapshot||{};
 // Never return the street, postal code, complete name, phone or email.
 const area=[...new Set([region(s.state),region(s.country)].filter(Boolean))].join(', ');
 return {
  name:name?name.split(' ').slice(0,3).map(part=>initial(part)+'.').join(' '):'',
  mobile:mobile?'\u2022\u2022\u2022\u2022 '+mobile.slice(-4):'',
  email:email?initial(email)+'\u2022\u2022\u2022@\u2022\u2022\u2022':'',
  deliveryAddress:delivery?(area?area+' (street address hidden)':'Street address hidden'):''
 };
}
module.exports={fromRecentOrders};
