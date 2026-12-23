'use strict';
const time=require('../../public/js/site-time');
function current(order,cfg){
 const o=order.orderStatus||'Not recorded';
 const state=/cancel|reject/i.test(o)?'Cancelled':/returned/i.test(o)?'Returned':(order.handoverAt&&order.deliveryMode==='pickup')||/picked up|handed over|handover/i.test(o)?'Handed over':/deliver(ed|y complete)/i.test(o)?'Delivered':/ready.*pick/i.test(o)?'Ready for pickup':/shipped|out for delivery/i.test(o)?o:/processing|prepar|packed/i.test(o)?'Preparing':'Not started';
 const dates=[order.updatedAt,order.tracking_history?.at(-1)?.at,order.handoverAt].filter(Boolean).map(v=>+new Date(v)).filter(Number.isFinite);
 return {order:o,payment:String(order.paymentStatus||'Not recorded').replace(/_/g,' '),fulfilment:state,method:order.deliveryMode==='pickup'?'Self Pickup':'Home Delivery',updated:dates.length?time.format(Math.max(...dates),'timestamp',cfg):'Not recorded'};
}
function lines(s){return s?['Current order status (not part of the tax amounts)','Order: '+s.order+' | Payment: '+s.payment,'Fulfilment: '+s.fulfilment+' | Method: '+s.method,'Last updated: '+s.updated]:[];}
module.exports={current,lines};
