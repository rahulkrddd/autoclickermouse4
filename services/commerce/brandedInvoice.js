'use strict';
const {PDFDocument,StandardFonts,rgb}=require('pdf-lib'),M=require('./integerMoney'),money=require('../payment/currency/money'),format=require('./invoiceMoney');
const titles={gst:'GST TAX INVOICE',vat:'VAT INVOICE',sales:'SALES INVOICE','bill-of-supply':'BILL OF SUPPLY',commercial:'COMMERCIAL INVOICE',standard:'INVOICE'};
const accent=rgb(.57,.17,.34),ink=rgb(.13,.15,.22),muted=rgb(.32,.35,.42),pale=rgb(.98,.95,.97),rule=rgb(.88,.86,.89);
async function pdf(inv){
 const d=await PDFDocument.create(),regular=await d.embedFont(StandardFonts.Helvetica),bold=await d.embedFont(StandardFonts.HelveticaBold);
 const l=inv.layoutSnapshot,s=inv.sellerSnapshot||{},c=inv.customerSnapshot||{},snap=inv.taxSnapshot||{},code=inv.currency,title=titles[l.type]||'INVOICE';
 const taxName=l.country==='US'?'Sales tax':l.type==='gst'?'GST':l.type==='vat'?'VAT':'Tax';
 const showTax=(snap.registered===true||Number(inv.tax)>0)&&l.type!=='bill-of-supply';
 const amt=(n,k=code)=>(n<0?'-':'')+format(money.decimal(Math.abs(n),k),k),minor=n=>M.minor(n??0,code),when=date=>l.storeTime?require('../../public/js/site-time').format(date,'date',l.storeTime):new Intl.DateTimeFormat(({IN:'en-IN',GB:'en-GB',US:'en-US'})[l.country]||'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:({IN:'Asia/Kolkata',GB:'Europe/London'})[l.country]||'UTC'}).format(new Date(date));
 const safe=value=>Array.from(String(value??'').replace(/[\r\n\t]/g,' ').normalize('NFKC'),ch=>{try{regular.encodeText(ch);return ch;}catch{return '?';}}).join('');
 let page,y,logo;try{if(l.logo)logo=await d.embedPng(Buffer.from(l.logo,'base64'));}catch{}
 const US=l.country==='US',W=US?612:595,H=US?792:842,L=42,R=W-42;
 const measure=(v,n,f)=>f.widthOfTextAtSize(v,n);
 function tx(value,x,at,size=10,opts={}){const v=safe(value);if(!v)return;const font=opts.bold?bold:regular;page.drawText(v,{x:opts.right?x-measure(v,size,font):x,y:at,size,font,color:opts.color||ink});}
 function wrap(value,width,size,f=regular){const out=[];for(const para of String(value??'').split(/\r?\n/)){let line='';for(const word of safe(para).split(/\s+/)){if(!word)continue;const attempt=line?line+' '+word:word;if(measure(attempt,size,f)<=width){line=attempt;continue;}if(line){out.push(line);line='';}for(const ch of word){if(line&&measure(line+ch,size,f)>width){out.push(line);line='';}line+=ch;}}if(line)out.push(line);}return out;}
 function hline(at){page.drawLine({start:{x:L,y:at},end:{x:R,y:at},thickness:.65,color:rule});}
 function pageStart(first=false){page=d.addPage([W,H]);page.drawRectangle({x:0,y:H-6,width:W,height:6,color:accent});y=H-47;if(first){if(logo){const z=logo.scaleToFit(118,36);page.drawImage(logo,{x:L,y:y-z.height+10,...z});y-=40;}tx(title,R,H-47,23,{bold:true,right:true,color:accent});tx(inv.invoiceNumber,R,H-67,11,{bold:true,right:true});y=Math.min(y,H-90);}else{tx(title,L,y,13,{bold:true,color:accent});tx(inv.invoiceNumber,R,y,10,{right:true});y-=26;}}
 function ensure(space){if(y-space<53)pageStart();}
 function para(value,{size=10,strong=false,width=R-L,color=ink}={}){for(const line of wrap(value,width,size,strong?bold:regular)){ensure(size+4);tx(line,L,y,size,{bold:strong,color});y-=size+4;}}
 function metadata(){const a=[['ISSUED',when(inv.invoiceDate)],['ORDER',inv.publicOrderId],['CURRENCY',code]];if(l.supplyDate)a.push(['SUPPLY DATE',when(l.supplyDate)]);const step=(R-L)/a.length;page.drawRectangle({x:L,y:y-35,width:R-L,height:44,color:pale});a.forEach(([label,v],i)=>{tx(label,L+10+step*i,y-4,8,{bold:true,color:accent});const lines=wrap(v,step-18,9,bold);tx(lines[0],L+10+step*i,y-19,9,{bold:true});if(lines[1])tx(lines[1],L+10+step*i,y-30,9,{bold:true});});y-=61;}
 function address(o){let name=o.country;try{name=new Intl.DisplayNames(['en'],{type:'region'}).of(name)||name;}catch{}return [o.address||[o.line1,o.line2].filter(Boolean).join(', '),[o.city,o.district,o.state&&o.state!==o.stateCode?o.state:null,o.stateCode,o.pincode||o.postalCode].filter(Boolean).join(', '),name].filter(Boolean);}
 const printTaxId=Boolean(s.taxId)&&(snap.registered||l.type==='commercial');
 const seller=[s.legalName,s.tradeName&&s.tradeName!==s.legalName?s.tradeName:null,...address(s),printTaxId?s.taxIdLabel+': '+s.taxId:null,s.businessId?'Business registration: '+s.businessId:null,s.pan?'PAN: '+s.pan:null,s.supportEmail,s.supportMobile];
 const buyer=[c.name,...address(c),l.buyerTaxId?(l.country==='IN'?'GSTIN / UIN':l.country==='GB'?'VAT registration':'Tax registration')+': '+l.buyerTaxId:null,c.email,c.mobile];
 pageStart(true);metadata();
 const columns=[['SUPPLIER',seller],['BILL TO',buyer]],half=(R-L-26)/2;
 let addresses=columns.map(([,data])=>data.filter(Boolean).flatMap(v=>wrap(v,half,10)));ensure(Math.max(...addresses.map(v=>v.length))*14+18);const top=y;
 columns.forEach(([label],i)=>tx(label,L+i*(half+26),top,9,{bold:true,color:accent}));y-=17;
 while(addresses.some(a=>a.length)){ensure(14);addresses.forEach((a,i)=>tx(a.shift(),L+i*(half+26),y,10));y-=14;}
 y-=7;if(l.type==='gst')para('Place of supply: '+(require('./taxReportData').place(snap)||'Not recorded')+(l.legacy?'':'  |  Reverse charge: No'),{color:muted,size:9});
 const p=inv.fulfilmentSnapshot?.pickup;
 if(inv.fulfilmentSnapshot?.deliveryMode==='pickup'&&p){const val=typeof p==='string'?p:[p.name,...address(p.address&&typeof p.address==='object'?{...p.address,address:p.address.line1}:p)].filter(Boolean).join(', ');if(val)para('Pickup: '+val,{color:muted,size:9});}
 else if(inv.fulfilmentSnapshot?.deliveryMode!=='pickup'){const delivery=c.deliveryAddress||c;const ship=typeof delivery==='string'?delivery:address(delivery).join(', ');if(ship)para('Ship to: '+ship,{color:muted,size:9});}
 y-=10;const right=[R-226,R-165,R-88,R-6],desc=right[0]-L-30;
 function tableHead(){ensure(27);page.drawRectangle({x:L,y:y-17,width:R-L,height:25,color:accent});const opts={bold:true,color:rgb(1,1,1)};tx('ITEM / DESCRIPTION',L+8,y-8,8,opts);['QTY','NET',showTax?taxName.toUpperCase():'','TOTAL'].forEach((v,i)=>tx(v,right[i],y-8,8,{...opts,right:true}));y-=33;}
 tableHead();let lineTax=0,lineTotals=0;
 for(const item of inv.itemSnapshots||[]){const native=item.unitPriceMinor??minor(item.unitPrice),rate=Number(item.taxRate)||0,net=item.taxableValueMinor??minor(item.taxableValue),tax=item.taxAmountMinor??minor(item.taxAmount),sum=item.lineTotalMinor??minor(item.lineTotal),discount=item.lineDiscountMinor??minor(item.discount);
 const isInclusive=snap.priceMode==='inclusive',unit=isInclusive?M.net(native,rate):native;
 const name=wrap(item.name,desc,10,bold),meta=wrap([item.sku?'SKU '+item.sku:null,item.hsnCode&&l.country==='IN'?'HSN/SAC '+item.hsnCode:null,item.variantCode?'Variant '+item.variantCode:null,...['Color','Size','Material','Style'].map(k=>item['variant'+k]?k+': '+item['variant'+k]:null),(item.variantAttributes||[]).map(v=>[v.attributeName,v.attributeValue].filter(Boolean).join(': ')).filter(Boolean).join(', '),`Unit net ${amt(unit)}`,discount?'Discount '+amt(discount):null].filter(Boolean).join(' | '),desc,8);
 const n=String(item.quantity),h=(name.length+meta.length)*13+12;if(y-h<53){pageStart();tableHead();}
 [n,amt(net),showTax?amt(tax):'',amt(sum)].forEach((v,i)=>tx(v,right[i],y,9,{right:true,bold:i===3}));if(showTax&&snap.registered)tx(rate+'%',right[2],y-12,8,{right:true,color:muted});
 for(const v of name){if(y<62){pageStart();tableHead();}tx(v,L+8,y,10,{bold:true});y-=13;}for(const v of meta){if(y<62){pageStart();tableHead();}tx(v,L+8,y,8,{color:muted});y-=13;}y-=3;hline(y);y-=17;lineTax=M.add(lineTax,tax);lineTotals=M.add(lineTotals,sum);
 }
 const gross=inv.grandTotalMinor??minor(inv.grandTotal),tax=minor(inv.tax),ship=minor(inv.shipping);
 function total(label,amount,larger=false){ensure(25);tx(label,R-118,y,larger?12:9,{right:true,bold:larger,color:larger?accent:ink});tx(amount,R,y,larger?13:10,{right:true,bold:true,color:larger?accent:ink});y-=larger?24:17;}
 ensure(126);const shipTax=Math.max(0,tax-lineTax);total('Items net (after discounts)',amt(lineTotals-lineTax));total('Shipping excluding tax',amt(ship-shipTax));if(showTax)total(taxName,amt(tax));const adjustment=gross-(lineTotals+ship);if(adjustment)total('Difference to recorded total',amt(adjustment));hline(y+4);y-=12;total('Invoice total',amt(gross),true);
 if(l.type==='gst')for(const part of snap.components||[])para(`${part.name}: ${amt(part.amountMinor,snap.currency||code)}`,{size:9});
 if(l.type==='vat'&&Number.isSafeInteger(snap.baseTaxAmountMinor))para('VAT chargeable in sterling: '+amt(snap.baseTaxAmountMinor,'GBP'),{size:10,strong:true});
 if(inv.fxSnapshot?.from&&inv.fxSnapshot.from!==inv.fxSnapshot.to)para(`Recorded exchange rate: 1 ${inv.fxSnapshot.from} = ${inv.fxSnapshot.rate} ${inv.fxSnapshot.to} | ${inv.fxSnapshot.asOf||''}`,{size:9,color:muted});
 para([inv.paymentMethod?'Payment: '+inv.paymentMethod:null,inv.paymentStatus?'Status at issue: '+inv.paymentStatus:null,inv.safePaymentReference?'Reference ending '+inv.safePaymentReference:null].filter(Boolean).join(' | '),{size:9,color:muted});
 if(l.legacy&&Number(inv.amountCollected)>0)para('Amount collected: '+amt(minor(inv.amountCollected)),{size:9});
 if(l.legacy&&Number(inv.adjustmentAmount))para('Handover adjustment: '+amt(minor(inv.adjustmentAmount))+(inv.adjustmentReason?' | '+inv.adjustmentReason:''),{size:9});
 if(inv.amountInWords)para('Amount in words: '+inv.amountInWords,{size:9});
 if(inv.roundOff)para('Recorded round-off: '+amt(minor(inv.roundOff)),{size:9});
 const statusLines=require('./invoiceStatus').lines(inv.currentStatus);if(statusLines.length){ensure(65);y-=8;statusLines.forEach((line,i)=>para(line,{strong:i===0,size:9}));}
 if(inv.terms){ensure(39);y-=8;para('Terms',{strong:true});para(inv.terms,{size:9});}
 const pages=d.getPages();for(const [i,p] of pages.entries()){page=p;hline(37);tx(inv.invoiceNumber,L,24,8,{color:muted});tx(`Page ${i+1} of ${pages.length}`,R,24,8,{right:true,color:muted});}
 d.setTitle(title+' '+inv.invoiceNumber);return Buffer.from(await d.save());
}
module.exports={pdf};
