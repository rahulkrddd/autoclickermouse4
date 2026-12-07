'use strict';
const policy=require('./sitePaymentConfig'),money=require('../currency/money'),{verified}=require('../gateways/http');
function get(name,payment){let env=policy.siteEnv();if(payment?.gatewayMode){if(name==='paypal')env.PAYPAL_ENV=payment.gatewayMode;if(name==='square')env.SQUARE_ENV=payment.gatewayMode;if(name==='cashfree')env.CASHFREE_ENV=payment.gatewayMode}if(payment?.squareLocationId)env.SQUARE_LOCATION_ID=payment.squareLocationId;
 if(['stripe','paypal','square'].includes(name))return new(require('../gateways/'+name+'Gateway'))(env);
 if(name==='cashfree'){const g=new(require('../cashfreeGateway'))(env);return{
  async create(p,urls){const c=p.gatewayPayload.customer,d=await g.createOrder({order_id:p.internalOrderId,order_amount:p.amount,order_currency:p.currency,customer_details:{customer_id:'c_'+c.mobile.replace(/\D/g,''),customer_phone:c.mobile,customer_name:c.name,customer_email:c.email||undefined},order_meta:{return_url:urls.success,notify_url:urls.base+'/webhooks/cashfree'},order_tags:{siteId:p.siteId,internalOrderId:p.internalOrderId}},p.internalOrderId);return{gatewayOrderId:d.gatewayOrderId,paymentSessionId:d.paymentSessionId,mode:env.CASHFREE_ENV||'sandbox'}},
  async verify(p){const o=await g.fetchOrder(p.gatewayOrderId),rows=await g.fetchPayments(p.gatewayOrderId),x=rows.find(x=>x.payment_status==='SUCCESS');if(!x)return null;if(o.order_id!==p.gatewayOrderId)throw Error('Cashfree order mismatch');if(x.payment_currency!==p.currency||money.toMinor(x.payment_amount,x.payment_currency)!==(p.amountMinor??money.toMinor(p.amount,p.currency)))throw Error('Cashfree captured amount mismatch');return verified(p,{paid:o.order_status==='PAID',currency:o.order_currency,amountMinor:money.toMinor(o.order_amount,o.order_currency),paymentId:String(x.cf_payment_id)})}
 }}
 if(name==='razorpay'){const g=new(require('../razorpayGateway'))(env);return{
  async create(p){const d=await g.createOrder({amount:p.amount,currency:p.currency,internalOrderId:p.internalOrderId,siteId:p.siteId});return{gatewayOrderId:d.gatewayOrderId,id:d.gatewayOrderId,amount:p.amountMinor,currency:p.currency,key:env.RAZORPAY_KEY_ID}},
  async verify(p){const rows=await g.client().orders.fetchPayments(p.gatewayOrderId),x=(rows.items||[]).find(x=>x.status==='captured');if(!x)return null;if(x.order_id!==p.gatewayOrderId)throw Error('Razorpay order mismatch');return verified(p,{paid:true,currency:x.currency,amountMinor:x.amount,paymentId:x.id})}
 }}throw Error('Unknown payment gateway')}
module.exports={get};
