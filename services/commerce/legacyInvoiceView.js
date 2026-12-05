'use strict';
// Presentation only: use archived invoice data, never new store settings or tax calculations.
module.exports=function legacyInvoiceView(invoice){
 const inv=invoice.toObject?invoice.toObject():invoice,snap=inv.taxSnapshot||{},seller={...(inv.sellerSnapshot||{})};
 const aliases={INDIA:'IN','UNITED STATES':'US','UNITED KINGDOM':'GB',UK:'GB',USA:'US'};
 const code=String(snap.country||seller.country||'').trim().toUpperCase(),country=aliases[code]||code;
 const registered=snap.registered===true;
 const type=registered&&country==='IN'?'gst':registered&&country==='GB'?'vat':country==='US'?'sales':'standard';
 // Legacy GST snapshots did not record reverse charge; do not add a declaration.
 seller.legalName=seller.legalName||snap.seller?.legalName||snap.seller?.name||seller.name;
 seller.address=seller.address||snap.seller?.address;seller.country=country;
 seller.taxId=registered?(snap.registrationNumber||seller.taxId||(country==='IN'?seller.gstin:'')):'';
 seller.taxIdLabel=({IN:'GSTIN',GB:'VAT registration number',US:'Sales tax registration ID'})[country]||'Tax registration ID';
 return {...inv,sellerSnapshot:seller,layoutSnapshot:{legacy:true,country,type,supplyDate:inv.handoverAt||null,buyerTaxId:inv.customerSnapshot?.taxRegistrationId||inv.customerSnapshot?.gstin||inv.customerSnapshot?.vatNumber}};
};
