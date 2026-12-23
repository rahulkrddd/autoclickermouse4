'use strict';
const isGiftOrder=o=>o?.giftCardPurchase===true||o?.deliveryMode==='digital';
function label(card,paymentStatus,now=new Date()){
 if(paymentStatus==='refunded'||card?.state==='refunded')return 'Refunded';
 if(card?.state==='refund_pending')return 'Refund pending';
 if(!card)return paymentStatus==='paid'?'Issuance pending':'Payment pending';
 if(new Date(card.expiresAt)<=now)return 'Expired';
 if(card.balanceMinor<=0)return 'Used';
 if(card.suspended===true)return 'Inactive';
 return card.balanceMinor<card.faceMinor?'Partially used':'Active';
}
function editable(card,now=new Date()){return card?.state==='active'&&new Date(card.expiresAt)>now&&card.balanceMinor>0;}
async function annotate(rows){
 const ids=rows.filter(isGiftOrder).map(o=>o._id);if(!ids.length)return rows;
 const cards=await require('../../models/GiftCard').find({orderId:{$in:ids}}).select('orderId state expiresAt balanceMinor faceMinor suspended').lean();
 const map=new Map(cards.map(c=>[String(c.orderId),c]));
 return rows.map(o=>isGiftOrder(o)?{...(o.toObject?o.toObject():o),giftCardStatus:label(map.get(String(o._id)),o.paymentStatus)}:o);
}
module.exports={isGiftOrder,label,editable,annotate};
