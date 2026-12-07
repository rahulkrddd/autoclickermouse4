'use strict';
const time=require('../../public/js/site-time');
const states={'01':'Jammu and Kashmir','02':'Himachal Pradesh','03':'Punjab','04':'Chandigarh','05':'Uttarakhand','06':'Haryana','07':'Delhi','08':'Rajasthan','09':'Uttar Pradesh','10':'Bihar','11':'Sikkim','12':'Arunachal Pradesh','13':'Nagaland','14':'Manipur','15':'Mizoram','16':'Tripura','17':'Meghalaya','18':'Assam','19':'West Bengal','20':'Jharkhand','21':'Odisha','22':'Chhattisgarh','23':'Madhya Pradesh','24':'Gujarat','26':'Dadra and Nagar Haveli and Daman and Diu','27':'Maharashtra','29':'Karnataka','30':'Goa','31':'Lakshadweep','32':'Kerala','33':'Tamil Nadu','34':'Puducherry','35':'Andaman and Nicobar Islands','36':'Telangana','37':'Andhra Pradesh','38':'Ladakh'};
function place(snap={}){const d=snap.destination||{},state=String(d.state||'');if(!state)return '';return [snap.country==='IN'&&states[state]?`${states[state]} (${state})`:state,d.country||snap.country].filter(Boolean).join(', ');}
const safeCell=value=>typeof value==='number'&&Number.isFinite(value)?String(value):'"'+String(value??'').replace(/^[\s\uFEFF]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
function period(q,cfg){
 const fail=message=>{throw Object.assign(Error(message),{status:400});};
 const date=(s)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))fail('Select a valid date range.');const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)fail('Select a valid date range.');return +d;};
 const day=86400000,iso=x=>new Date(x).toISOString().slice(0,10);
 const today=time.parts(new Date(),cfg.zone).slice(0,10);
 let from=q.from||iso(date(today)-29*day),to=q.to||today;
 if(q.year){if(!/^20\d{2}$/.test(q.year))fail('Choose a four-digit financial year starting year.');const y=+q.year;from=cfg.country==='IN'?`${y}-04-01`:`${y}-01-01`;to=cfg.country==='IN'?`${y+1}-03-31`:`${y}-12-31`;}
 const a=date(from),b=date(to);if(b<a||b-a>366*day)fail('Use a date range of at most 367 days.');
 // Find the start of the store day, including transitions exactly at midnight.
 const boundary=x=>{let lo=x-36*3600000,hi=x+36*3600000;const key=iso(x);while(hi-lo>1){const m=Math.floor((lo+hi)/2);if(time.parts(m,cfg.zone).slice(0,10)<key)lo=m;else hi=m;}return new Date(hi);};
 return {from,to,start:boundary(a),end:boundary(b+day)};
}
function build(invoices,orders,refunds,site,cfg){
 const sales=[['Site','Invoice','Order','Issue date','Delivery','Payment method','Payment at issue','Current payment','Document status','State','Place of supply','Currency','Subtotal','Discount','Shipping','Tax','Total','Tax record status']];
 const hsns=[['Site','Currency','HSN / SAC','Tax rate %','Quantity','Taxable value','Line tax']];
 const gst=[['Site','Country','Currency','Tax component','Amount']];
 const groups=[['Site','Currency','Breakdown','Group','Invoices','Recorded tax','Invoice total']];
 const refund=[['Site','Refund reference','Invoice','Order','Refund date','Currency','Refund amount','Refund status','Credit note review']];
 const H=new Map(),G=new Map(),B=new Map();
 const add=(map,labels,nums)=>{const key=JSON.stringify(labels),r=map.get(key)||[...labels,...nums.map(()=>0)];nums.forEach((n,i)=>r[i+labels.length]+=Number.isFinite(n)?n:0);map.set(key,r);};
 for(const i of invoices){
  const snap=i.taxSnapshot||{},currency=i.currency||'INR',order=orders.get(String(i.orderId))||{},mode=i.fulfilmentSnapshot?.deliveryMode||order.deliveryMode||'unrecorded';
  const issueZone=i.layoutSnapshot?.storeTime?.zone||cfg.zone;
  const state=snap.destination?.state||'',sum=Number(i.grandTotal)||0,tax=Number(i.tax)||0;
  const classification=snap.registered===undefined?'Unclassified / historical':tax>0?'Tax charged':snap.registered?'No tax charged (classification not inferred)':'Unregistered';
  sales.push([site,i.invoiceNumber,i.publicOrderId,time.parts(i.invoiceDate,issueZone).slice(0,10),mode,i.paymentMethod,i.paymentStatus,order.paymentStatus,i.status,state,place(snap),currency,Number(i.subtotal)||0,Number(i.discount)||0,Number(i.shipping)||0,tax,sum,classification]);
  if(i.status==='void')continue;
  for(const l of i.itemSnapshots||[])add(H,[site,currency,l.hsnCode||'Unrecorded',Number(l.taxRate)||0],[Number(l.quantity)||0,Number(l.taxableValue)||0,Number(l.taxAmount)||0]);
  for(const c of snap.components||[])if(Number.isSafeInteger(c.amountMinor)){
   const code=snap.currency||i.baseCurrency||currency;const money=require('../payment/currency/money');add(G,[site,snap.country||'',code,c.name],[Number(money.decimal(c.amountMinor,code))]);
  }
  for(const [type,value] of [['State',state||'Unrecorded'],['Payment method',i.paymentMethod||'Unrecorded'],['Tax treatment',classification],['Overall','All issued invoices']])add(B,[site,currency,type,value],[1,tax,sum]);
 }
 for(const r of refunds)refund.push([site,r.refundKey,r.invoiceNumber,r.orderNumber,time.parts(r.accountedAt||r.createdAt,cfg.zone).slice(0,10),r.currency,r.amount,r.status,r.status==='succeeded'?'Review tax credit separately':'Not a settled refund']);
 const rounded=(rows,start,currencyIndex)=>Array.from(rows.values(),r=>r.map((v,i)=>i>=start?Number(v.toFixed(require('../payment/currency/money').EXPONENTS[r[currencyIndex]]??2)):v));hsns.push(...rounded(H,5,1));gst.push(...rounded(G,4,2));groups.push(...rounded(B,5,1));return {'Sales register':sales,'HSN summary':hsns,'Tax components':gst,'Sales breakdown':groups,'Refund review':refund};
}
module.exports={place,period,build,safeCell};
