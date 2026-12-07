'use strict';
const router=require('express').Router();
const {siteId}=require('../config/site');
const {auth}=require('../services/adminAuthService');
const Settings=require('../services/settingsService'),Invoice=require('../models/Invoice'),Order=require('../models/Order'),Payment=require('../models/Payment'),Refund=require('../models/Refund');
const Data=require('../services/commerce/taxReportData'),clock=require('../public/js/site-time'),money=require('../services/payment/currency/money');
const limited=2500;
function stop(message,status=400){throw Object.assign(Error(message),{status});}
const guarded=fn=>async(q,s,next)=>{try{if(q.session.adminRole==='viewer')stop('Seller reports require an administrator or operator role.',403);await fn(q,s);}catch(e){next(e);}};
const validState=v=>typeof v==='string'&&/^[A-Z0-9-]{1,8}$/.test(v||'');
function filter(q){
 const f={};
 for(const [key,allowed] of Object.entries({invoice:['issued','void'],type:['online','cod','pickup'],payment:['created','pending','paid','failed','cancelled','refund_pending','refunded','partially_refunded'],tax:['charged','zero','unclassified']}))if(q[key]){if(!allowed.includes(q[key]))stop('Invalid report filter.');f[key]=q[key];}
 if(q.state){if(!validState(q.state))stop('Invalid state code.');f.state=q.state;}
 return f;
}
function matches(i,o,f){const mode=i.fulfilmentSnapshot?.deliveryMode||o?.deliveryMode,method=String(i.paymentMethod||o?.paymentMethod||'').toLowerCase();const cat=mode==='pickup'?'pickup':/cod|cash.on.delivery/.test(method)?'cod':'online';return (!f.type||cat===f.type)&&(!f.payment||(o?.paymentStatus||i.paymentStatus)===f.payment)&&(!f.tax||f.tax===(!i.taxSnapshot||i.taxSnapshot.registered===undefined?'unclassified':i.tax>0?'charged':'zero'));}
async function pdf(title,details){
 const {PDFDocument,StandardFonts}=require('pdf-lib');const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 let page,y;function begin(){page=doc.addPage([595,842]);y=799;page.drawText(title,{x:40,y,size:17,font:bold});y-=30;}begin();
 function text(s){return [...String(s??'').replace(/[\r\n\t]/g,' ')].map(c=>{try{font.encodeText(c);return c;}catch{return '?';}}).join('');}
 for(const [i,d] of details.entries()){let line='';for(const word of text(d).match(/.{1,85}(?:\s|$)|.{1,85}/g)||['']){if(y<44)begin();line=word;page.drawText(line,{x:40,y,size:9,font});y-=13;}if(i<5)y-=4;}
 return Buffer.from(await doc.save());
}
async function refundRows(period,f,filtered){
 const query={$or:[{accountedAt:{$gte:period.start,$lt:period.end}},{accountedAt:null,createdAt:{$gte:period.start,$lt:period.end}}]};
 const rows=await Refund.find(query).select('refundKey paymentRef currency amountMinor status createdAt accountedAt').sort({createdAt:1}).limit(limited+1).lean();if(rows.length>limited)stop('Too many refunds; use a shorter date range.',422);
 const ps=await Payment.find({_id:{$in:rows.map(r=>r.paymentRef)}}).select('orderId').lean();
 const ids=ps.map(p=>p.orderId).filter(Boolean),orders=await Order.find({_id:{$in:ids}}).select('orderId deliveryMode paymentMethod paymentStatus').lean(),invs=await Invoice.find({orderId:{$in:ids}}).select('orderId invoiceNumber status tax taxSnapshot.destination.state taxSnapshot.registered fulfilmentSnapshot.deliveryMode paymentMethod').lean();
 const map=a=>new Map(a.map(r=>[String(r._id),r])),byP=map(ps),byO=map(orders),byI=new Map(invs.map(i=>[String(i.orderId),i]));
 return rows.flatMap(r=>{const id=String(byP.get(String(r.paymentRef))?.orderId||''),o=byO.get(id),i=byI.get(id);if((filtered&&!o&&!i)||(f.invoice&&i?.status!==f.invoice)||(f.state&&i?.taxSnapshot?.destination?.state!==f.state)||!matches(i||{},o,f))return [];return [{...r,invoiceNumber:i?.invoiceNumber||'',orderNumber:o?.orderId||'',amount:Number(money.decimal(r.amountMinor,r.currency))}];});
}
router.get('/admin/tax-reports',auth,guarded(async(q,s)=>{
 const cfg=clock.settings(await Settings.all()),period=Data.period(q.query,cfg),f=filter(q.query),format=q.query.format||'xlsx';
 if(!['csv','xlsx','pdf'].includes(format))stop('Unsupported report format.');
 const query={invoiceDate:{$gte:period.start,$lt:period.end},...(f.invoice?{status:f.invoice}:{}),...(f.state?{'taxSnapshot.destination.state':f.state}:{})};
 let i=await Invoice.find(query).select('-customerSnapshot -sellerSnapshot -layoutSnapshot.logo -generationKey').sort({invoiceDate:1,_id:1}).limit(limited+1).lean();
 if(i.length>limited)stop('Too many invoices; use a shorter date range.',422);
 const os=await Order.find({_id:{$in:i.map(x=>x.orderId)}}).select('deliveryMode paymentStatus paymentMethod').lean(),orders=new Map(os.map(o=>[String(o._id),o]));
 i=i.filter(x=>matches(x,orders.get(String(x.orderId)),f));
 const report=Data.build(i,orders,await refundRows(period,f,Object.keys(f).length>0),siteId,cfg),name=`tax-${siteId}-${period.from}-${period.to}`,section=q.query.section||'Sales register';
 if(!Object.hasOwn(report,section))stop('Unknown report section.');
 s.set('Cache-Control','private, no-store');
 if(format==='csv')return s.attachment(name+'.csv').type('text/csv').send('\ufeff'+report[section].map(row=>row.map(Data.safeCell).join(',')).join('\r\n'));
 if(format==='pdf'){
  const body=[`Site: ${siteId} | ${period.from} to ${period.to} | ${cfg.zone}`,`Invoices matching filters: ${i.length}`,`Refund records: ${report['Refund review'].length-1}`,'Currencies are not combined. Voids are excluded from totals.','Seller reconciliation only. Not a filing or statutory credit note.'];
  for(const row of report['Sales breakdown'].slice(1).filter(r=>r[2]==='Overall'))body.push(`${row[1]} | ${row[4]} issued invoices | Tax ${row[5]} | Total ${row[6]}`);
  for(const row of report['Tax components'].slice(1))body.push(`${row[1]} | ${row[2]} | ${row[3]}: ${row[4]}`);
  const bytes=await pdf('Seller tax summary',body);return s.attachment(name+'.pdf').type('application/pdf').send(bytes);
 }
 const workbook=new(require('exceljs').Workbook)();const info=workbook.addWorksheet('Report details');info.addRows([['Site',siteId],['From',period.from],['To',period.to],['Report timezone',cfg.zone],['Note','Voids excluded from totals; refunds are separate. Not a filing or statutory credit note.']]);info.getColumn(2).width=74;
 for(const [title,rows] of Object.entries(report)){const sheet=workbook.addWorksheet(title,{views:[{state:'frozen',ySplit:1}]});sheet.addRows(rows);sheet.columns.forEach(col=>{col.width=22;});sheet.getRow(1).font={bold:true};sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:rows[0].length}};}
 const bytes=await workbook.xlsx.writeBuffer();s.attachment(name+'.xlsx').send(Buffer.from(bytes));
}));
router.get('/admin/orders/:orderId/refund-advice',auth,guarded(async(q,s)=>{
 const order=await Order.findOne({orderId:q.params.orderId}).select('orderId paymentStatus').lean();if(!order)stop('Order not found.',404);
 const ps=await Payment.find({orderId:order._id}).select('_id').lean();const rs=await Refund.find({paymentRef:{$in:ps.map(p=>p._id)},status:'succeeded'}).select('refundKey amountMinor currency accountedAt createdAt').sort({createdAt:1}).lean();if(!rs.length)stop('No settled gateway refund is recorded for this order.',404);
 const inv=await Invoice.findOne({orderId:order._id}).select('invoiceNumber').lean(),cfg=clock.settings(await Settings.all());
 const bytes=await pdf('Refund advice / credit note review',[`Site: ${siteId}`,`Order: ${order.orderId} | Invoice: ${inv?.invoiceNumber||'Not recorded'}`,'Payment confirmation only. Not a statutory GST credit note.','Seller should verify eligibility, allocation and document issuance separately.',...rs.map(r=>`${clock.format(r.accountedAt||r.createdAt,'date',cfg)} | ${r.currency} ${money.decimal(r.amountMinor,r.currency)} | ${r.refundKey}`)]);
 s.set('Cache-Control','private, no-store').attachment('refund-advice.pdf').type('application/pdf').send(bytes);
}));
module.exports=router;
