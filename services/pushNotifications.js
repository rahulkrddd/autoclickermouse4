'use strict';
const crypto=require('node:crypto');
const {siteId}=require('../config/site');
const Sub=require('../models/PushSubscription'),Campaign=require('../models/NotificationCampaign');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const validUrl=value=>{try{const u=new URL(value);const h=u.hostname;return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&u.href.length<=2048&&(h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h==='wns.windows.com'||h.endsWith('.notify.windows.com'));}catch{return false;}};
const rawKey=(v,n)=>{const text=String(v||'').trim();const bytes=Buffer.from(text,'base64url');if(!/^[A-Za-z0-9_-]+$/.test(text)||bytes.length!==n||bytes.toString('base64url')!==text)throw Error('invalid_key');return bytes;};
function validateSubscription(value){const endpoint=String(value?.endpoint||'');try{if(!validUrl(endpoint))throw Error();const point=rawKey(value?.keys?.p256dh,65),auth=rawKey(value?.keys?.auth,16);if(point[0]!==4)throw Error();crypto.ECDH.convertKey(point,'prime256v1');return {endpoint,keys:{p256dh:point.toString('base64url'),auth:auth.toString('base64url')}};}catch{throw Object.assign(Error('Invalid browser push subscription'),{status:400,code:'invalid_subscription_keys'});}}
function configuration(){
 const env=require('./payment/core/sitePaymentConfig').siteEnv(process.env,siteId);
 const publicKey=String(env.WEB_PUSH_VAPID_PUBLIC_KEY||'').trim(),privateKey=String(env.WEB_PUSH_VAPID_PRIVATE_KEY||'').trim();
 if(!publicKey||!privateKey)return {enabled:false,reason:'vapid_not_configured'};
 const https=u=>u.protocol==='https:'&&u.hostname.includes('.')&&!u.hostname.replace(/\.$/,'').endsWith('.localhost')&&require('node:net').isIP(u.hostname.replace(/\.$/,''))===0&&!u.username&&!u.password;
 let subject=String(env.WEB_PUSH_VAPID_SUBJECT||'').trim();
 if(subject){try{const u=new URL(subject);if(!((u.protocol==='mailto:'&&/^[^@\s]+@[^@\s]+$/.test(u.pathname))||https(u)))throw Error();}catch{return {enabled:false,reason:'vapid_invalid_subject'};}}
 else{const base=String(env.PUBLIC_BASE_URL||'').trim();if(!base)return {enabled:false,reason:'vapid_public_base_url_missing'};try{const u=new URL(base);if(!https(u))throw Error();subject=new URL('/contact-us',u.origin).href;}catch{return {enabled:false,reason:'vapid_public_base_url_invalid'};}}
 try{const pub=rawKey(publicKey,65),priv=rawKey(privateKey,32),ecdh=crypto.createECDH('prime256v1');ecdh.setPrivateKey(priv);if(!ecdh.getPublicKey().equals(pub))return {enabled:false,reason:'vapid_pair_mismatch'};}catch{return {enabled:false,reason:'vapid_invalid_key_format'};}
 return {enabled:true,publicKey,vapidDetails:{subject,publicKey,privateKey}};
}
function publicConfig(){const {enabled,publicKey,reason}=configuration();return enabled?{enabled,publicKey}:{enabled,reason};}
const settingKey='push_notifications_enabled';
const settings=()=>require('../models/Setting');
async function isEnabled(){const row=await settings().findOne({siteId,key:settingKey}).select('value').lean();return row?.value===true;}
async function setEnabled(value){if(typeof value!=='boolean')throw Object.assign(Error('Enabled must be a boolean'),{status:400,code:'invalid_push_setting'});await settings().updateOne({siteId,key:settingKey},{$set:{value}},{upsert:true});return value;}
async function effectiveConfig(){if(!await isEnabled())return {enabled:false,reason:'notifications_disabled'};return publicConfig();}
const log=(event,reason,fields={})=>console.warn('[web-push]',JSON.stringify({siteId,event,reason,...fields}));
function webPush(){const cfg=configuration();if(!cfg.enabled)throw Object.assign(Error('Web Push configuration invalid'),{pushReason:cfg.reason});return {sender:require('web-push'),vapidDetails:cfg.vapidDetails};}
async function save(value,preferences){const v=validateSubscription(value);return Sub.findOneAndUpdate({siteId,endpointHash:digest(v.endpoint)},{$set:{...v,siteId,preferences:{offers:preferences?.offers===true,orders:false},active:true,lastSeenAt:new Date(),vapidPublicKey:publicConfig().publicKey,failedAt:null}},{upsert:true,new:true,setDefaultsOnInsert:true});}
async function unsubscribe(endpoint,auth){if(!validUrl(endpoint))return;await Sub.updateOne({siteId,endpointHash:digest(endpoint),'keys.auth':auth},{$set:{active:false}});}
function validateCampaign(body){
 const title=String(body?.title||'').trim(),message=String(body?.message||'').trim(),type=String(body?.type||'announcement'),destination=String(body?.destination||'/offers').trim();
 const bad=(message,code)=>Object.assign(Error(message),{status:400,code});
 let path='';try{path=new URL(destination,'https://store.invalid').pathname;}catch{}
 if(!title||title.length>80||!message||message.length>180||!['offer','announcement','product'].includes(type)||destination.length>300||!destination.startsWith('/')||destination.startsWith('//')||/[\\\u0000-\u001f]/.test(destination)||!/^\/(?:$|offers\/?$|product\/[A-Za-z0-9_%.-]+$|FAQs\/?$|policies\/?$)/.test(path))throw bad('Invalid notification details or destination','invalid_campaign');
 const now=Date.now(),date=body?.scheduledAt?new Date(body.scheduledAt):new Date(now);
 if(!Number.isFinite(date.getTime())||date.getTime()>now+365*86400000||date.getTime()<now-60000)throw bad('Choose a future schedule, or clear the schedule to send now.','invalid_schedule');
 return {title,message,type,destination,scheduledAt:date,expiresAt:new Date(date.getTime()+24*3600000)};
}
async function subscriptionState(value){const v=validateSubscription(value);const row=await Sub.findOne({siteId,endpointHash:digest(v.endpoint),'keys.auth':v.keys.auth,'keys.p256dh':v.keys.p256dh}).select('active preferences.offers vapidPublicKey failedAt').lean();const cfg=publicConfig();return {active:!!(cfg.enabled&&row?.active&&row?.preferences?.offers&&!row.failedAt&&(!row.vapidPublicKey||row.vapidPublicKey===cfg.publicKey)),replace:!!row?.failedAt};}
function classify(e){if(e.pushReason)return e.pushReason;const status=Number(e.statusCode)||0,code=String(e.code||'');if([401,403].includes(status))return 'provider_auth_rejected';if([404,410].includes(status))return 'subscription_expired';if(status===429)return 'provider_rate_limited';if(status>=500)return 'provider_unavailable';if(status===400)return 'provider_bad_request';if(/^(?:E[A-Z_]+|UND_ERR_[A-Z_]+)$/.test(code)&&/TIME|NET|CONN|HOST|ENOTFOUND|EAI_AGAIN/.test(code))return 'network_error';if(/encrypt|p256dh|auth secret|key|vapid/i.test(String(e.message||'')))return 'push_payload_or_key_error';return 'send_error';}
async function deliver(doc,record,{test=false}={}){
 const report=(reason,httpStatus)=>{log(test?'test_delivery':'delivery',reason,{campaignId:String(doc._id),...(httpStatus?{httpStatus}:{})});return {ok:false,reason};};
 if(record.siteId!==siteId)return report('site_scope_rejected');
 if(doc.expiresAt&&new Date(doc.expiresAt)<=new Date())return report('campaign_expired');
 let v;try{v=validateSubscription(record);}catch{return report('invalid_subscription_keys');}
 if(record.vapidPublicKey&&record.vapidPublicKey!==publicConfig().publicKey)return report('subscription_vapid_changed');
 try{if(!await isEnabled())return report('notifications_disabled');const {sender,vapidDetails}=webPush();const ttl=doc.expiresAt?Math.floor((new Date(doc.expiresAt)-Date.now())/1000):300;
 await sender.sendNotification(v,JSON.stringify({title:doc.title,body:doc.message,url:doc.destination,tag:`campaign-${doc._id}`,siteId}),{vapidDetails,timeout:10000,TTL:Math.max(1,Math.min(86400,ttl)),urgency:'normal'});
 }catch(e){const reason=classify(e);if(['subscription_expired','provider_auth_rejected'].includes(reason))await Sub.updateOne({_id:record._id,siteId,updatedAt:record.updatedAt},{$set:{...(reason==='subscription_expired'?{active:false}:{}),failedAt:new Date()}}).catch(()=>log('subscription_update','db_write_failed'));return report(reason,Number(e.statusCode)||0);}
 if(!test)await Sub.updateOne({_id:record._id,siteId},{$set:{lastSentAt:new Date(),failedAt:null}}).catch(()=>log('subscription_update','db_write_failed'));
 return {ok:true};
}
let running=false,timer;
async function processDue(){if(running||!publicConfig().enabled)return;running=true;try{if(!await isEnabled())return;
 // A campaign lifetime is at most 24 hours. Never blindly replay a partially sent campaign.
 await Campaign.updateMany({siteId,status:'processing',expiresAt:{$lte:new Date()}},{$set:{status:'failed',processedAt:new Date(),'results.reasons.interrupted_or_expired':1}});
 for(let count=0;count<3;count++){
 if(!await isEnabled())break;
 const now=new Date(),campaign=await Campaign.findOneAndUpdate({siteId,status:'scheduled',scheduledAt:{$lte:now}},{$set:{status:'processing',lockedAt:now}},{sort:{scheduledAt:1},new:true});if(!campaign)break;
 let attempted=0,accepted=0,failed=0;const reasons={};
 try{if(campaign.expiresAt<=now){campaign.status='cancelled';reasons.campaign_expired=1;log('campaign','campaign_expired',{campaignId:String(campaign._id)});}else{
 const cutoff=new Date(Date.now()-86400000);
 const recipients=Sub.find({siteId,active:true,'preferences.offers':true,$or:[{lastSentAt:null},{lastSentAt:{$lte:cutoff}}]}).lean().cursor();
 for await(const record of recipients){if(campaign.expiresAt<=new Date()){reasons.campaign_expired=1;log('campaign','campaign_expired',{campaignId:String(campaign._id)});break;}attempted++;const r=await deliver(campaign,record);if(r.ok)accepted++;else{failed++;reasons[r.reason]=(reasons[r.reason]||0)+1;if(r.reason==='notifications_disabled')break;}}
 if(!attempted&&!reasons.campaign_expired){const active=await Sub.exists({siteId,active:true,'preferences.offers':true});const reason=active?'subscriber_daily_limit':'no_eligible_subscribers';reasons[reason]=1;log('campaign',reason,{campaignId:String(campaign._id)});}
 campaign.status=reasons.notifications_disabled?'cancelled':accepted?'completed':'failed';}}
 catch{campaign.status='failed';reasons.worker_error=1;log('campaign','worker_error',{campaignId:String(campaign._id)});}
 campaign.processedAt=new Date();campaign.results={attempted,accepted,failed,reasons};await campaign.save();
 }}finally{running=false;}}
function start(){if(timer)return;const cfg=publicConfig();if(!cfg.enabled){log('startup',cfg.reason);return;}const run=()=>processDue().catch(()=>log('worker','worker_error'));timer=setInterval(run,30000);timer.unref();run();}
function stop(){if(timer)clearInterval(timer);timer=null;}
module.exports={isEnabled,setEnabled,effectiveConfig,publicConfig,save,unsubscribe,validateCampaign,validateSubscription,subscriptionState,processDue,start,stop,deliver,log,classify};
