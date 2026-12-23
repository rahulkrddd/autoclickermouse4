'use strict';
const Gift=require('../models/GiftCard'),Setting=require('../models/Setting'),Payment=require('../models/Payment'),Order=require('../models/Order');
const R=require('../services/gift/rules'),G=require('../services/gift/purchase'),O=require('../services/payment/core/paymentOrchestrator');
const noStore=(q,s,n)=>{s.set('Cache-Control','private, no-store');n();};
const shareHash=token=>require('node:crypto').createHash('sha256').update('gift-share-v1:'+token).digest('hex');
const S=require('../services/gift/status');
const PIN=require('../services/gift/pinGroups');
const Group=require('../models/GiftPinGroup');
const crypto=require('node:crypto'),{Buffer}=require('node:buffer');
const sharePattern=/^[A-Za-z0-9_-]{43}$/;
const sharePath=token=>'/giftcard/receive#'+token;
function shareKey(card){
 const key=R.key('production',card.siteId);
 if(!key)throw Error('Gift Card share key unavailable');
 return crypto.createHmac('sha256',key).update('gift-share-storage-v1').digest();
}
function sealShare(card,token){
 const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',shareKey(card),iv);
 c.setAAD(Buffer.from(String(card._id)));
 return Buffer.concat([iv,c.update(token,'utf8'),c.final(),c.getAuthTag()]).toString('base64url');
}
function openShare(card){
 const b=Buffer.from(card.shareCiphertext,'base64url'),d=crypto.createDecipheriv('aes-256-gcm',shareKey(card),b.subarray(0,12));
 d.setAAD(Buffer.from(String(card._id)));d.setAuthTag(b.subarray(-16));
 const token=Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString('utf8');
 if(!sharePattern.test(token)||shareHash(token)!==card.shareHash)throw Error('Gift Card share token invalid');
 return token;
}
function mount(app,ctx){
 app.get('/api/gift-cards/config',noStore,ctx.limit(60000,40),async(q,s,n)=>{try{const settings=await ctx.settingsService.all(),config=await G.config(settings),options=config.enabled?G.paymentOptions(settings):{gateways:[],mode:null};s.json({...config,...options,paymentEnabled:!!options.currencies?.some(x=>x.gateways.length)});}catch(e){n(e);}});
 app.get('/api/gift-cards/price',noStore,ctx.limit(60000,30),async(q,s)=>{try{const settings=await ctx.settingsService.all(),config=await G.config(settings);if(!config.enabled)return s.status(409).json({message:'Gift Card temporarily unavailable.'});const x=await G.price(settings,config,q.query.amount,String(q.query.currency||config.baseCurrency).toUpperCase());s.json({currency:x.currency,charge:x.charge,chargeMinor:x.chargeMinor,gateways:x.gateways,baseTotalMinor:x.bill.total,baseCurrency:x.baseCurrency,exponent:x.exponent,summary:x.summary});}catch(e){s.status(409).json({message:/^(Gift Card|Choose a preset|Enter |Exchange rate)/.test(e.message)?e.message:'Unable to review this payment amount.'});}});
 app.post('/api/gift-cards/price',noStore,ctx.limit(60000,30),async(q,s)=>{
  try{const settings=await ctx.settingsService.all(),config=await G.config(settings),b=q.body||{};if(!config.enabled)return s.status(409).json({message:'Gift Card temporarily unavailable.'});
   const x=await G.price(settings,config,b.amount,String(b.currency||config.baseCurrency).toUpperCase(),{code:b.coupon,mobile:ctx.normalizeMobile(b.mobile),discountFor:ctx.couponDiscount});
   s.json({currency:x.currency,charge:x.charge,chargeMinor:x.chargeMinor,gateways:x.gateways,baseTotalMinor:x.bill.total,originalTotalMinor:x.originalTotalMinor,baseCurrency:x.baseCurrency,exponent:x.exponent,summary:x.summary,coupon:x.bill.couponCode||''});
  }catch(e){s.status(409).json({message:/^(Gift Card|Choose a preset|Enter |Exchange rate|Invalid coupon|This coupon|This deal|Minimum order|You have reached)/.test(e.message)?e.message:'Unable to apply this coupon.'});}
 });
 app.post('/api/gift-cards/validate',noStore,ctx.limit(60000,20),async(q,s,n)=>{
  const code=typeof q.body?.code==='string'?q.body.code.trim():'';
  if(!/^\d{24}$/.test(code))return s.status(400).json({message:'Invalid Gift Card. Enter the 24-digit code.'});
  try{const settings=await ctx.settingsService.all(),scope=G.configScope(settings),card=await require('../services/gift/tender').inspect(require('../config/site').siteId,code,scope.baseCurrency);s.json({valid:true,availableMinor:card.availableMinor,currency:card.currency});}
  catch(e){if(e.status===409)return s.status(409).json({message:'Invalid Gift Card. Check the code, expiry and available balance.'});n(e);}
 });
 app.get('/api/gift-cards/groups',noStore,ctx.limit(60000,30),async(q,s,n)=>{try{
  const groups=await PIN.sessionGroups(q),ids=groups.map(g=>g._id);
  const cards=ids.length?await Gift.find({pinGroupId:{$in:ids}}).lean():[];
  const orders=await Order.find({_id:{$in:cards.map(c=>c.orderId)}}).select('orderId createdAt').lean();
  const names=new Map(orders.map(o=>[String(o._id),o]));
  s.json({groups:groups.map(g=>({id:String(g._id),pin:PIN.reveal(g)})),cards:cards.map(c=>({orderNumber:names.get(String(c.orderId))?.orderId,groupId:String(c.pinGroupId),faceMinor:c.faceMinor,balanceMinor:c.balanceMinor,currency:c.currency,expiresAt:c.expiresAt,state:c.state})).filter(x=>x.orderNumber)});
 }catch(e){n(e);}});
 app.post('/api/gift-cards/pin/unlock',noStore,ctx.limit(1800000,12),async(q,s)=>{try{
  const number=String(q.body?.orderNumber||'');if(!/^[A-Za-z0-9_-]{1,48}$/.test(number))return s.status(400).json({message:'Invalid Gift Card order.'});
  const order=await Order.findOne({orderId:number,giftCardPurchase:true}).select('_id').lean();if(!order)return s.status(404).json({message:'Gift Card order not found.'});
  await PIN.unlock(q,order._id,String(q.body?.pin||''));s.json({ok:true});
 }catch(e){s.status(e.status||500).json({message:e.status?e.message:'Unable to unlock Gift Card.'});}});
 app.post('/api/gift-cards/pin/change',noStore,ctx.limit(60000,8),async(q,s)=>{try{
  const id=String(q.body?.groupId||'');if(!/^[a-f0-9]{24}$/i.test(id))return s.status(400).json({message:'Invalid PIN group.'});
  if(q.body?.pin!==q.body?.confirm)return s.status(400).json({message:'PIN confirmation does not match.'});
  await PIN.change(q,id,String(q.body?.pin||''));s.json({ok:true});
 }catch(e){s.status(e.status||500).json({message:e.status?e.message:'Unable to change PIN.'});}});
 app.post('/api/gift-cards/pin/logout',noStore,ctx.limit(60000,8),async(q,s,n)=>{try{await PIN.logout(q);s.json({ok:true});}catch(e){n(e);}});
 app.get('/api/gift-cards/order/:number/access',noStore,ctx.limit(60000,30),async(q,s,n)=>{
  try{
   const number=String(q.params.number||'');if(!/^[A-Za-z0-9_-]{1,48}$/.test(number))return s.json({authorized:false});
   const order=await Order.findOne({orderId:number,giftCardPurchase:true}).select('_id').lean();if(!order)return s.json({authorized:false});
   const owner=await Payment.findOne({orderId:order._id,ownerSessionHash:O.digest(q.sessionID),giftCardPurchase:{$exists:true},status:{$in:['paid','refunded']}}).select('_id').lean();
   const payment=owner||await Payment.findOne({orderId:order._id,giftCardPurchase:{$exists:true},status:{$in:['paid','refunded']}}).select('_id').lean();if(!payment)return s.json({authorized:false});
   const card=await Gift.findOne({orderId:order._id,paymentId:payment._id}).select('pinGroupId').lean();if(!card)return s.json({authorized:false});
   const authorized=card.pinGroupId?await PIN.authorized(q,card.pinGroupId):!!owner;
   s.json({authorized:!!authorized});
  }catch(e){n(e);}
 });
 app.get('/api/gift-cards/order/:number',noStore,ctx.limit(60000,25),async(q,s,n)=>{
  try{const number=q.params.number;if(!/^[A-Za-z0-9_-]{1,48}$/.test(number))return s.sendStatus(404);
   const order=await Order.findOne({orderId:number,giftCardPurchase:true}).select('orderId createdAt customerSnapshot.name customerVisibleNote').lean();if(!order)return s.sendStatus(404);
   const own=await Payment.findOne({orderId:order._id,ownerSessionHash:O.digest(q.sessionID),giftCardPurchase:{$exists:true},status:{$in:['paid','refunded']}}).lean();
   const p=own||await Payment.findOne({orderId:order._id,giftCardPurchase:{$exists:true},status:{$in:['paid','refunded']}}).lean();if(!p)return s.sendStatus(404);
   const card=await Gift.findOne({orderId:order._id,paymentId:p._id}).select('+ciphertext').lean();if(!card)return s.sendStatus(404);
   if(card.pinGroupId?!(await PIN.authorized(q,card.pinGroupId)):!own)return s.sendStatus(404);
   const state=S.label(card,p.status);
   let code=null;if(['Active','Partially used'].includes(state)&&p.status==='paid'){try{code=R.open(card);}catch{}}
   s.json({orderNumber:order.orderId,createdAt:order.createdAt,customerName:order.customerSnapshot?.name||'',note:order.customerVisibleNote||'',state,paymentStatus:p.status,mode:card.mode||'sandbox',currency:card.currency,faceMinor:card.faceMinor,balanceMinor:card.balanceMinor,availableMinor:Math.max(0,card.balanceMinor-(card.reservedMinor||0)),taxMinor:p.giftCardPurchase.tax,discountMinor:p.giftCardPurchase.discount||0,chargedMinor:p.amountMinor,chargedCurrency:p.currency,expiresAt:card.expiresAt,code,pinGroupId:card.pinGroupId?String(card.pinGroupId):null});
  }catch(e){n(e);}
 });
 app.post('/api/gift-cards/order/:number/share',noStore,ctx.limit(60000,12),async(q,s,n)=>{
  try{const number=q.params.number;if(!/^[A-Za-z0-9_-]{1,48}$/.test(number))return s.sendStatus(404);
   const order=await Order.findOne({orderId:number,giftCardPurchase:true}).select('_id').lean();if(!order)return s.sendStatus(404);
   const ownPay=await Payment.findOne({orderId:order._id,ownerSessionHash:O.digest(q.sessionID),status:'paid',giftCardPurchase:{$exists:true}}).select('_id ownerSessionHash').lean();
   const pay=ownPay||await Payment.findOne({orderId:order._id,status:'paid',giftCardPurchase:{$exists:true}}).select('_id ownerSessionHash').lean();if(!pay)return s.sendStatus(404);
   const accessCard=await Gift.findOne({orderId:order._id,paymentId:pay._id}).select('pinGroupId').lean();
   if(accessCard?.pinGroupId?!(await PIN.authorized(q,accessCard.pinGroupId)):!ownPay)return s.sendStatus(404);
   const owner={orderId:order._id,paymentId:pay._id,mode:'production'};
   const action=q.body?.revoke===true?'revoke':q.body?.action||'create';
   if(action==='revoke'){
    const result=await Gift.updateOne(owner,{$unset:{shareHash:1,shareCiphertext:1}});
    if(!result.matchedCount)return s.sendStatus(404);
    return s.json({revoked:true});
   }
   if(!['status','create','restore'].includes(action))return s.sendStatus(400);
   const filter={...owner,state:'active',suspended:{$ne:true},balanceMinor:{$gt:0},expiresAt:{$gt:new Date()}};
   const load=()=>Gift.findOne(filter).select('+shareHash +shareCiphertext').lean();
   let card=await load();if(!card)return s.sendStatus(404);
   if(action==='restore'){
    const token=String(q.body?.token||'');
    if(!sharePattern.test(token)||shareHash(token)!==card.shareHash)return s.status(400).json({message:'This is not the active link for this Gift Card.'});
    if(!card.shareCiphertext){
     await Gift.updateOne({...filter,_id:card._id,shareHash:card.shareHash,shareCiphertext:{$exists:false}},{$set:{shareCiphertext:sealShare(card,token)}});
     card=await load();if(!card||card.shareHash!==shareHash(token))return s.sendStatus(409);
    }
   }else if(action==='create'&&!card.shareHash){
    const token=crypto.randomBytes(32).toString('base64url');
    await Gift.updateOne({...filter,_id:card._id,shareHash:{$exists:false}},{$set:{shareHash:shareHash(token),shareCiphertext:sealShare(card,token)}});
    card=await load();if(!card)return s.sendStatus(404);
   }
   if(!card.shareHash)return s.json({state:'none'});
   if(!card.shareCiphertext)return s.json({state:'legacy'});
   return s.json({state:'active',path:sharePath(openShare(card))});
  }catch(e){n(e);}
 });
 app.post('/api/gift-cards/shared',noStore,ctx.limit(60000,30),async(q,s,n)=>{
  try{const token=q.body?.token;if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return s.sendStatus(404);
   const card=await Gift.findOne({shareHash:shareHash(token),mode:'production',state:'active',suspended:{$ne:true},balanceMinor:{$gt:0},expiresAt:{$gt:new Date()}}).select('+ciphertext').lean();if(!card)return s.sendStatus(404);
   const code=R.open(card);s.json({code,currency:card.currency,faceMinor:card.faceMinor,balanceMinor:card.balanceMinor,availableMinor:Math.max(0,card.balanceMinor-(card.reservedMinor||0)),expiresAt:card.expiresAt});
  }catch(e){n(e);}
 });
 app.post('/api/gift-cards/purchase',noStore,ctx.limit(60000,10),ctx.storePolicy.requireOpen,async(q,s)=>{try{s.json(await G.create(q,ctx));}catch(e){const known=/^(Gift Card|Choose a preset|Enter |Confirm checkout consent|Invalid checkout|Checkout reference|This payment|Payment is being|Invalid coupon|This coupon|This deal|Minimum order|You have reached)/.test(e.message);s.status(known?409:503).json({message:known?e.message:'Gift Card checkout is unavailable. Check this attempt before retrying.'});}});
 app.get('/api/gift-cards/receipt/:id',noStore,ctx.limit(60000,25),async(q,s,n)=>{try{const id=q.params.id;if(!/^gift_[a-f0-9]{28}$/.test(id))return s.sendStatus(404);const p=await Payment.findOne({gateway:{$in:require('../services/payment/core/sitePaymentConfig').NAMES},internalOrderId:id,ownerSessionHash:O.digest(q.sessionID),giftCardPurchase:{$exists:true}}).lean();if(!p)return s.sendStatus(404);if(p.status==='refunded')return s.status(409).json({message:'This Gift Card purchase has been refunded.'});if(p.status!=='paid')return s.status(202).json({status:p.status,gateway:p.gateway});const card=await Gift.findOne({orderId:p.orderId}).select('+ciphertext').lean(),order=await Order.findById(p.orderId).select('orderId').lean();if(card?.state==='refund_pending'||card?.state==='refunded')return s.status(409).json({message:'This Gift Card is under refund review or has been refunded.'});if(!card||!order)return s.status(202).json({status:'confirmation_pending',gateway:p.gateway});let code=null;try{code=R.open(card);}catch{}s.json({orderUrl:'/my-orders?giftOrder='+encodeURIComponent(order.orderId),code,mode:card.mode||'sandbox',orderNumber:order.orderId,currency:card.currency,faceMinor:card.faceMinor,taxMinor:p.giftCardPurchase.tax,totalMinor:p.baseAmountMinor,chargedMinor:p.amountMinor,chargedCurrency:p.currency,expiresAt:card.expiresAt});}catch(e){n(e);}});
 app.get('/admin/gift-cards/config',ctx.auth,noStore,async(q,s,n)=>{try{const settings=await ctx.settingsService.all(),config=await G.config(settings);s.json({...config,sources:config.configured?[]:await G.presetSources(settings),readiness:G.paymentReadiness(settings,config)});}catch(e){n(e);}});
 app.get('/admin/gift-cards/preset-preview',ctx.auth,noStore,ctx.limit(60000,20),async(q,s,n)=>{try{s.json(await G.previewPresets(await ctx.settingsService.all(),String(q.query.country||''),String(q.query.currency||'')));}catch(e){if([400,404,409,503].includes(e.status))return s.status(e.status).json({message:e.message});n(e);}});
 app.put('/admin/gift-cards/config',ctx.auth,noStore,ctx.limit(60000,15),async(q,s,n)=>{let value,settings,scope;try{settings=await ctx.settingsService.all();scope=G.configScope(settings);if(q.body?.baseCurrency!==scope.baseCurrency||q.body?.country!==scope.country)throw Error('Store currency or country changed. Reload Gift Card settings before saving.');if(typeof q.body?.enabled!=='boolean')throw Error('Choose whether Gift Cards are enabled.');value={...R.settings(q.body,scope.baseCurrency),baseCurrency:scope.baseCurrency,country:scope.country};}catch(e){return s.status(400).json({message:e.message});}try{await Setting.findOneAndUpdate({key:scope.key},{$set:{value,updatedBy:q.session.adminId||'admin'}},{upsert:true});await ctx.audit(q,{action:'update',module:'gift_cards',entityId:scope.key,after:value});s.json({...await G.config(settings),readiness:G.paymentReadiness(settings,value)});}catch(e){n(e);}});
 app.put('/admin/gift-cards/issued/:number/generate-pin',ctx.auth,noStore,ctx.limit(60000,5),async(q,s,n)=>{
  try{
   const number=String(q.params.number||'');if(!/^[A-Za-z0-9_-]{1,48}$/.test(number))return s.status(400).json({message:'Invalid order number.'});
   if(q.body?.confirm!==true)return s.status(400).json({message:'Confirm PIN generation before proceeding.'});
   const order=await Order.findOne({orderId:number,giftCardPurchase:true}).select('_id orderId').lean();if(!order)return s.sendStatus(404);
   const card=await Gift.findOne({orderId:order._id}).select('_id pinGroupId siteId').lean();if(!card)return s.sendStatus(404);
   const result=await PIN.adminGenerate(card);
   s.json({orderNumber:number,pin:result.pin,rotated:result.rotated,message:result.rotated?'PIN rotated for this entire Gift Card group. Other sessions have been revoked.':'New PIN generated for this Gift Card.'});
  }catch(e){n(e);}
 });
 app.get('/admin/gift-cards/overview',ctx.auth,noStore,async(q,s,n)=>{try{const now=new Date();const [summary,active,expired,recent]=await Promise.all([Gift.aggregate([{$group:{_id:'$currency',total:{$sum:1},issued:{$sum:'$faceMinor'},balance:{$sum:'$balanceMinor'},redeemed:{$sum:'$redeemedLifetimeMinor'}}}]),Gift.countDocuments({expiresAt:{$gt:now},balanceMinor:{$gt:0},state:'active',suspended:{$ne:true}}),Gift.countDocuments({expiresAt:{$lte:now},state:'active'}),Gift.find().sort({issuedAt:-1,_id:-1}).limit(5).lean()]);const orders=await Order.find({_id:{$in:recent.map(x=>x.orderId)}}).select('orderId').lean(),ids=new Map(orders.map(o=>[String(o._id),o.orderId]));let equivalents=null;
 if(q.query.equivalents==='1'){
  const cfg=require('../services/payment/core/sitePaymentConfig').configuration(await ctx.settingsService.all()),I=require('../services/commerce/integerMoney'),fx=require('../services/commerce/fxService');
  const rows=await Promise.all(summary.filter(x=>x._id&&x._id!==cfg.baseCurrency).map(async x=>{try{const rate=await fx.get(x._id,cfg.baseCurrency,cfg.env);return {from:x._id,asOf:rate.asOf,issued:I.convert(x.issued,x._id,cfg.baseCurrency,rate.rate),balance:I.convert(x.balance,x._id,cfg.baseCurrency,rate.rate),redeemed:I.convert(x.redeemed,x._id,cfg.baseCurrency,rate.rate)};}catch{return {from:x._id,unavailable:true};}}));equivalents={currency:cfg.baseCurrency,rows};
 }
 s.json({summary,active,expired,equivalents,recent:recent.map(x=>({orderNumber:ids.get(String(x.orderId))||'—',balanceMinor:x.balanceMinor,currency:x.currency,status:S.label(x,null,now)}))});}catch(e){n(e);}});
 app.get('/admin/gift-cards/issued',ctx.auth,noStore,async(q,s,n)=>{try{const page=Math.max(1,Math.min(500,Number.parseInt(q.query.page,10)||1)),limit=[10,25,50,100].includes(Number(q.query.limit))?Number(q.query.limit):25,search=String(q.query.search||'').trim().slice(0,100),now=new Date(),filter=q.query.status==='expired'?{expiresAt:{$lte:now},state:'active'}:q.query.status==='inactive'?{expiresAt:{$gt:now},balanceMinor:{$gt:0},state:'active',suspended:true}:q.query.status==='active'?{expiresAt:{$gt:now},balanceMinor:{$gt:0},state:'active',suspended:{$ne:true}}:{};
 if(search){const term=search.replace(/[^a-zA-Z0-9]/g,'');if(term){const matchingOrders=await Order.find({orderId:{$regex:term,$options:'i'}}).select('_id').limit(1000).lean();const choices=[{orderId:{$in:matchingOrders.map(o=>o._id)}}];if(/^\d{1,4}$/.test(term))choices.push({last4:{$regex:term,$options:'i'}});filter.$or=choices;}else filter._id={$exists:false};}
 const [rows,total,active]=await Promise.all([Gift.find(filter).sort({issuedAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),Gift.countDocuments(filter),Gift.countDocuments({expiresAt:{$gt:now},balanceMinor:{$gt:0},state:'active',suspended:{$ne:true}})]);const orders=await Order.find({_id:{$in:rows.map(x=>x.orderId)}}).select('orderId').lean(),ids=new Map(orders.map(o=>[String(o._id),o.orderId]));s.json({page,limit,total,active,rows:rows.map(x=>({orderNumber:ids.get(String(x.orderId)),last4:x.last4,mode:x.mode||'sandbox',currency:x.currency,faceMinor:x.faceMinor,balanceMinor:x.balanceMinor,issuedAt:x.issuedAt,expiresAt:x.expiresAt,status:S.label(x,null,now),editable:S.editable(x,now),suspended:x.suspended===true}))});}catch(e){n(e);}});
 app.put('/admin/gift-cards/issued/:number',ctx.auth,noStore,ctx.limit(60000,15),async(q,s,n)=>{
  try{
   const number=q.params.number,b=q.body||{};
   if(!/^[A-Za-z0-9_-]{1,48}$/.test(number)||typeof b.suspended!=='boolean'||Object.keys(b).some(k=>k!=='suspended'))return s.status(400).json({message:'Only Gift Card availability can be edited.'});
   const order=await Order.findOne({orderId:number,giftCardPurchase:true}).select('_id').lean();if(!order)return s.sendStatus(404);
   const filter={orderId:order._id,state:'active',expiresAt:{$gt:new Date()},balanceMinor:{$gt:0},$or:[{reservedMinor:0},{reservedMinor:{$exists:false}}]};
   const before=await Gift.findOneAndUpdate(filter,{$set:{suspended:b.suspended}},{new:false}).lean();
   if(!before)return s.status(409).json({message:'Only unexpired cards with balance and no pending checkout can be edited.'});
   if((before.suspended===true)!==b.suspended)await ctx.audit(q,{action:'update',module:'gift_cards',entityId:number,before:{suspended:before.suspended===true},after:{suspended:b.suspended}});
   s.json({status:S.label({...before,suspended:b.suspended}),suspended:b.suspended});
  }catch(e){n(e);}
 });
}
module.exports={mount};
