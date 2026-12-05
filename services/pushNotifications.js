'use strict';
const crypto=require('node:crypto');
const {siteId}=require('../config/site');
const Sub=require('../models/PushSubscription'),Campaign=require('../models/NotificationCampaign');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const validUrl=value=>{try{const u=new URL(value);const h=u.hostname;return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&u.href.length<=2048&&(h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h==='wns.windows.com'||h.endsWith('.notify.windows.com'));}catch{return false;}};
function validateSubscription(value){const endpoint=String(value?.endpoint||'');const keys=value?.keys||{};if(!validUrl(endpoint)||!/^[A-Za-z0-9_-]{30,256}$/.test(keys.p256dh||'')||!/^[A-Za-z0-9_-]{12,64}$/.test(keys.auth||''))throw Object.assign(Error('Invalid browser push subscription'),{status:400});return {endpoint,keys:{p256dh:keys.p256dh,auth:keys.auth}};}
function webPush(){const pub=process.env.WEB_PUSH_VAPID_PUBLIC_KEY,priv=process.env.WEB_PUSH_VAPID_PRIVATE_KEY;if(!pub||!priv)return null;const wp=require('web-push');wp.setVapidDetails(process.env.WEB_PUSH_VAPID_SUBJECT||'mailto:notifications@example.com',pub,priv);return wp;}
function ready(){return !!(process.env.WEB_PUSH_VAPID_PUBLIC_KEY&&process.env.WEB_PUSH_VAPID_PRIVATE_KEY&&process.env.WEB_PUSH_VAPID_SUBJECT);}
async function save(value,preferences){const v=validateSubscription(value);return Sub.findOneAndUpdate({siteId,endpointHash:digest(v.endpoint)},{$set:{...v,siteId,preferences:{offers:preferences?.offers===true,orders:false},active:true,lastSeenAt:new Date()}},{upsert:true,new:true,setDefaultsOnInsert:true});}
async function unsubscribe(endpoint){if(!validUrl(endpoint))return;await Sub.updateOne({siteId,endpointHash:digest(endpoint)},{$set:{active:false}});}
function validateCampaign(body){const title=String(body?.title||'').trim(),message=String(body?.message||'').trim(),type=String(body?.type||'announcement'),destination=String(body?.destination||'/offers').trim();if(!title||title.length>80||!message||message.length>180||!['offer','announcement','product'].includes(type)||!destination.startsWith('/')||destination.startsWith('//')||destination.includes('\\')||!/^\/(?:$|offers(?:[/?#]|$)|product\/[A-Za-z0-9_%.-]+(?:[?#]|$)|FAQs(?:[?#]|$)|policies(?:[?#]|$))/.test(destination)||/[\u0000-\u001f]/.test(destination))throw Object.assign(Error('Invalid notification details'),{status:400});const date=body?.scheduledAt?new Date(body.scheduledAt):new Date();if(!Number.isFinite(date.getTime())||date.getTime()>Date.now()+365*86400000)throw Object.assign(Error('Invalid schedule'),{status:400});return {title,message,type,destination,scheduledAt:date,expiresAt:new Date(date.getTime()+24*3600000)};}
function classifyPushError(e){const status=Number(e?.statusCode)||0;const msg=String(e?.message||'').toLowerCase();if(status===401||status===403)return 'push_auth_rejected';if(status===404||status===410)return 'subscription_expired';if(status===429)return 'push_rate_limited';if(status>=500)return 'push_provider_unavailable';if(/vapid|jwt|key|signature|encrypt|p256dh|auth/i.test(msg))return 'push_key_mismatch';if(/timeout|timed out|econn|enotfound|network/i.test(msg))return 'push_network_error';if(status===400)return 'push_bad_request';return 'push_send_error';}
async function deliverDetailed(doc,record){
 if(!validUrl(record.endpoint)||record.siteId!==siteId)return {ok:false,reason:'invalid_subscription'};
 if(doc.expiresAt&&new Date(doc.expiresAt)<=new Date())return {ok:false,reason:'campaign_expired'};
 try{
  const wp=webPush();if(!wp)return {ok:false,reason:'push_not_configured'};
  const payload=JSON.stringify({title:doc.title,body:doc.message,url:doc.destination,tag:`campaign-${doc._id}`,siteId});
  await wp.sendNotification({endpoint:record.endpoint,keys:record.keys},payload,{timeout:10000,TTL:Math.max(60,Math.min(86400,Math.floor((new Date(doc.expiresAt)-Date.now())/1000))),urgency:'normal'});
  await Sub.updateOne({_id:record._id,siteId},{$set:{lastSentAt:new Date()}});
  return {ok:true};
 }catch(e){const reason=classifyPushError(e);if(reason==='subscription_expired')await Sub.updateOne({_id:record._id,siteId},{$set:{active:false,failedAt:new Date()}}).catch(()=>{});console.warn('Push delivery rejected',{reason,status:Number(e?.statusCode)||null,siteId});return {ok:false,reason};}
}
async function deliver(doc,record){return (await deliverDetailed(doc,record)).ok;}
let running=false,timer; 
async function processDue(){
 if(running||!ready())return;running=true;
 try{for(let count=0;count<3;count++){
  const now=new Date();const campaign=await Campaign.findOneAndUpdate({siteId,status:'scheduled',scheduledAt:{$lte:now}},{$set:{status:'processing',lockedAt:now}},{sort:{scheduledAt:1},new:true});if(!campaign)break;
  let attempted=0,accepted=0,failed=0;const reasons={};
  try{
   if(campaign.expiresAt&&campaign.expiresAt<now){campaign.status='cancelled';await campaign.save();continue;}
   const cursor=Sub.find({siteId,active:true,'preferences.offers':true}).cursor();
   for await(const subscriber of cursor){attempted++;const result=await deliverDetailed(campaign,subscriber);if(result.ok)accepted++;else{failed++;reasons[result.reason]=(reasons[result.reason]||0)+1;}}
   campaign.status=accepted||attempted===0?'completed':'failed';
   if(!attempted)reasons.no_eligible_subscribers=1;
  }catch(e){campaign.status='failed';reasons.worker_error=1;console.error('Push campaign worker failed',{siteId,code:e?.code||e?.name||'unknown'});}
  campaign.processedAt=new Date();campaign.results={attempted,accepted,failed,reasons};await campaign.save();
 }}finally{running=false;}
}
function start(){if(timer)return;if(!ready()){console.warn('Web Push disabled: configure WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY and WEB_PUSH_VAPID_SUBJECT');return;}timer=setInterval(()=>processDue().catch(e=>console.error('Push worker error',e.name)),30000);timer.unref();processDue().catch(()=>{});}
function stop(){if(timer)clearInterval(timer);timer=null;}
module.exports={ready,save,unsubscribe,validateCampaign,validateSubscription,processDue,start,stop,deliver,deliverDetailed,classifyPushError};
