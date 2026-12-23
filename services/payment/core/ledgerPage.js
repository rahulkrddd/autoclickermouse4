'use strict';
async function ledgerPage(Payment,query){
 const requested=Number(query.limit),limit=[5,10,20,50,100].includes(requested)?requested:5;
 const total=await Payment.countDocuments({}),totalPages=Math.max(1,Math.ceil(total/limit));
 const n=Number(query.page),page=Number.isSafeInteger(n)&&n>0?Math.min(n,totalPages):1;
 const rows=await Payment.find({}).sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).select('internalOrderId gateway gatewayOrderId paymentId amount currency amountMinor status fulfillmentState createdAt refundAmount merchantCountry').lean();
 return {rows,page,limit,total,totalPages};
}
module.exports=ledgerPage;
