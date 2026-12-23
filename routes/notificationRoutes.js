'use strict';
const {siteId}=require('../config/site');
const push=require('../services/pushNotifications');
const Sub=require('../models/PushSubscription'),Campaign=require('../models/NotificationCampaign');
const security=require('../services/requestSecurity');
const limitCount=20,terminal=['completed','failed','cancelled'];
const problem=(status,message,code)=>Object.assign(Error(message),{status,code});
async function createCampaign(body,actor){
 const locks=Campaign.db.collection('notification_campaign_locks');
 await locks.updateOne({_id:siteId},{$setOnInsert:{revision:0}},{upsert:true}).catch(e=>{if(e.code!==11000)throw e;});
 const session=await Campaign.db.startSession();
 try{return await session.withTransaction(async()=>{
  await locks.updateOne({_id:siteId},{$inc:{revision:1}},{session});
  const count=await Campaign.countDocuments({siteId}).session(session),remove=Math.max(0,count-limitCount+1);
  if(remove){
   const old=await Campaign.find({siteId,status:{$in:terminal}}).sort({createdAt:1,_id:1}).limit(remove).select('_id').session(session).lean();
   if(old.length<remove)throw problem(409,'Campaign limit reached. Cancel or delete a scheduled campaign before creating a new one.','campaign_limit');
   const result=await Campaign.deleteMany({siteId,status:{$in:terminal},_id:{$in:old.map(x=>x._id)}},{session});
   if(result.deletedCount!==remove)throw problem(409,'Campaign history changed. Please try again.','history_changed');
  }
  const [doc]=await Campaign.create([{...body,siteId,actor}],{session});return doc;
 });}finally{await session.endSession();}
}
module.exports=function(app,auth,limit){
 const error=(s,e,event)=>{const status=Number(e.status)||500;const code=typeof e.code==='string'&&/^[a-z_]{1,48}$/.test(e.code)?e.code:status<500?'request_rejected':'operation_failed';push.log(event,code,{httpStatus:status});s.status(status).json({code,message:e.status?e.message:'Notification request could not be completed'});};
 const handle=(event,fn)=>async(q,s)=>{try{await fn(q,s);}catch(e){error(s,e,event);}};
 const sameOrigin=(q,s,n)=>{if(q.is('application/json')&&security.allowedOrigins(q).has(security.parseOrigin(q.get('origin'))))return n();error(s,problem(403,'Store origin is not allowed','origin_rejected'),'origin');};
 const requireConfig=async()=>{const cfg=await push.effectiveConfig();if(!cfg.enabled)throw problem(cfg.reason==='notifications_disabled'?409:503,cfg.reason==='notifications_disabled'?'Turn on Enable notifications and save first.':'Web Push configuration: '+cfg.reason,cfg.reason);return cfg;};
 const id=q=>{const value=String(q.params.id||'');if(!/^[a-f0-9]{24}$/i.test(value))throw problem(400,'Invalid campaign ID','invalid_campaign_id');return value;};
 const subscriptionRate=limit(60000,20);
 app.get('/api/push/config',handle('config',async(q,s)=>s.set('Cache-Control','no-store').json(await push.effectiveConfig())));
 app.post('/api/push/status',subscriptionRate,sameOrigin,handle('subscription_status',async(q,s)=>{await requireConfig();s.set('Cache-Control','no-store').json(await push.subscriptionState(q.body.subscription));}));
 app.post('/api/push/subscribe',subscriptionRate,sameOrigin,handle('subscribe',async(q,s)=>{const cfg=await requireConfig();if(q.body.publicKey!==cfg.publicKey)throw problem(409,'Push settings changed. Reload and try again.','subscription_vapid_changed');await push.save(q.body.subscription,q.body.preferences);s.json({ok:true});}));
 app.post('/api/push/client-error',limit(60000,10),sameOrigin,handle('client_error',async(q,s)=>{const allowed=['permission_request_failed','service_worker_unavailable','subscription_create_failed','subscription_save_failed','subscription_status_failed','service_worker_display_failed','service_worker_payload_invalid','service_worker_click_failed'];if(allowed.includes(q.body.reason))push.log('browser',q.body.reason);s.status(204).end();}));
 app.post('/api/push/unsubscribe',subscriptionRate,sameOrigin,handle('unsubscribe',async(q,s)=>{const v=push.validateSubscription(q.body.subscription);await push.unsubscribe(v.endpoint,v.keys.auth);s.json({ok:true});}));
 app.get('/admin/notifications/overview',auth,handle('overview',async(q,s)=>{const cfg=push.publicConfig();const [enabledByAdmin,subscribers,campaignCount]=await Promise.all([push.isEnabled(),Sub.countDocuments({siteId,active:true,'preferences.offers':true}),Campaign.countDocuments({siteId})]);s.set('Cache-Control','no-store').json({subscribers,campaignCount,configured:cfg.enabled,enabledByAdmin,enabled:enabledByAdmin&&cfg.enabled,reason:cfg.reason});}));
 app.put('/admin/notifications/settings',auth,handle('save_settings',async(q,s)=>{const enabledByAdmin=await push.setEnabled(q.body?.enabled);s.json({enabledByAdmin});}));
 app.get('/admin/notifications/history',auth,handle('history',async(q,s)=>s.set('Cache-Control','no-store').json({campaigns:await Campaign.find({siteId}).sort({createdAt:-1,_id:-1}).limit(limitCount).select('title message type destination status scheduledAt results').lean()})));
 app.post('/admin/notifications/campaigns',auth,handle('create_campaign',async(q,s)=>{await requireConfig();const doc=await createCampaign(push.validateCampaign(q.body),q.session.adminId);s.status(201).json({campaign:doc});}));
 app.patch('/admin/notifications/campaigns/:id',auth,handle('edit_campaign',async(q,s)=>{const item=await Campaign.findOneAndUpdate({_id:id(q),siteId,status:'scheduled'},{$set:push.validateCampaign(q.body)},{new:true,runValidators:true});if(!item)throw problem(409,'Only a scheduled campaign from this site can be edited.','campaign_edit_unavailable');s.json({ok:true});}));
 app.delete('/admin/notifications/campaigns/:id',auth,handle('delete_campaign',async(q,s)=>{const item=await Campaign.findOneAndDelete({_id:id(q),siteId,status:{$in:[...terminal,'scheduled']}});if(!item)throw problem(409,'Campaign unavailable or currently sending.','campaign_delete_unavailable');s.json({ok:true});}));
 app.post('/admin/notifications/test',auth,limit(60000,10),handle('test',async(q,s)=>{await requireConfig();const body=push.validateCampaign({...q.body,scheduledAt:null});const v=push.validateSubscription(q.body.subscription);const record=await Sub.findOne({siteId,endpoint:v.endpoint,active:true,'keys.auth':v.keys.auth,'keys.p256dh':v.keys.p256dh}).lean();if(!record)throw problem(404,'Enable or repair notifications in this browser on this site first.','test_subscription_missing');s.json(await push.deliver({...body,_id:'test'},record,{test:true}));}));
 app.post('/admin/notifications/campaigns/:id/cancel',auth,handle('cancel_campaign',async(q,s)=>{const item=await Campaign.findOneAndUpdate({_id:id(q),siteId,status:'scheduled'},{$set:{status:'cancelled'}},{new:true});if(!item)throw problem(409,'Campaign cannot be cancelled.','campaign_cancel_unavailable');s.json({ok:true});}));
};
module.exports.createCampaign=createCampaign;
