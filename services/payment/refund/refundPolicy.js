'use strict';
const M=require('../../commerce/integerMoney');
function remaining(p){const total=p.amountMinor??M.minor(p.amount,p.currency),refunded=p.refundedMinor??M.minor(p.refundAmount||0,p.currency),reserved=p.refundReservedMinor||0;return Math.max(0,total-refunded-reserved)}
function validateRequest(p,amount){if(!Number.isSafeInteger(amount)||amount<=0)throw Error('Refund must be a positive minor-unit integer');if(!p||!p.paymentId||(!p.captureVerifiedAt&&p.status!=='paid'))throw Error('Only server-verified captured payments can be refunded');if(amount>remaining(p))throw Error('Refund exceeds remaining refundable balance');if(!p.orderId&&amount!==remaining(p))throw Error('Unfulfilled payments require a full remaining refund')}
module.exports={remaining,validateRequest};
