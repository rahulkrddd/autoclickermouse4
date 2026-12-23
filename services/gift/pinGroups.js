'use strict';
const crypto=require('node:crypto');
const Group=require('../../models/GiftPinGroup');
const Gift=require('../../models/GiftCard');
const O=require('../payment/core/paymentOrchestrator');
const R=require('./rules');
const pinPattern=/^\d{6}$/;
const sessionHash=req=>O.digest(req.sessionID);
function key(siteId){const k=R.key('production',siteId)||R.key('sandbox',siteId);if(!k)throw Error('Gift Card PIN key unavailable');return crypto.createHmac('sha256',k).update('gift-pin-encryption-v1').digest();}
function seal(pin,siteId){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key(siteId),iv);c.setAAD(Buffer.from(siteId));return Buffer.concat([iv,c.update(pin,'utf8'),c.final(),c.getAuthTag()]).toString('base64url');}
function reveal(group){const b=Buffer.from(group.pinCipher,'base64url'),d=crypto.createDecipheriv('aes-256-gcm',key(group.siteId),b.subarray(0,12));d.setAAD(Buffer.from(group.siteId));d.setAuthTag(b.subarray(-16));return Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString('utf8');}
function hash(pin,siteId,salt=crypto.randomBytes(16).toString('hex')){const pepper=key(siteId);return salt+':'+crypto.scryptSync(pin,Buffer.concat([Buffer.from(salt,'hex'),pepper]),64,{N:16384,r:8,p:1}).toString('hex');}
function valid(pin,group){const [salt,expected]=String(group.pinHash).split(':');if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{128}$/.test(expected))return false;return crypto.timingSafeEqual(Buffer.from(hash(pin,group.siteId,salt).split(':')[1],'hex'),Buffer.from(expected,'hex'));}
function generate(){return crypto.randomInt(0,1000000).toString().padStart(6,'0');}
async function issueGroup(owner,siteId,session){let group=await Group.findOne({authorizedSessions:owner}).select('+pinHash +pinCipher +authorizedSessions').session(session);if(group)return group;const pin=generate();const [created]=await Group.create([{pinHash:hash(pin,siteId),pinCipher:seal(pin,siteId),authorizedSessions:[owner]}],{session});return created;}
async function sessionGroups(req){return Group.find({authorizedSessions:sessionHash(req)}).select('+pinCipher +authorizedSessions').lean();}
async function authorized(req,groupId){if(!groupId)return false;return !!await Group.exists({_id:groupId,authorizedSessions:sessionHash(req)});}
async function unlock(req,orderId,pin){if(!pinPattern.test(pin))throw Object.assign(Error('Enter a valid 6-digit PIN.'),{status:400});const card=await Gift.findOne({orderId}).lean();if(!card?.pinGroupId)throw Object.assign(Error('This Gift Card has no PIN group.'),{status:404});const group=await Group.findById(card.pinGroupId).select('+pinHash +pinCipher +authorizedSessions');if(!group)throw Object.assign(Error('PIN group unavailable.'),{status:404});if(group.lockedUntil&&group.lockedUntil<=new Date()){await Group.updateOne({_id:group._id},{$set:{failedAttempts:0,lockedUntil:null}});group.failedAttempts=0;}
 if(group.lockedUntil&&group.lockedUntil>new Date())throw Object.assign(Error('PIN locked. Try again after 30 minutes.'),{status:423});if(!valid(pin,group)){
  const now=new Date(),changed=await Group.findOneAndUpdate({_id:group._id,failedAttempts:{$lt:3},$or:[{lockedUntil:null},{lockedUntil:{$lte:now}}]},{$inc:{failedAttempts:1}},{new:true});
  if(changed?.failedAttempts>=3)await Group.updateOne({_id:group._id},{$set:{lockedUntil:new Date(Date.now()+1800000),failedAttempts:3}});
  throw Object.assign(Error(changed?.failedAttempts>=3?'PIN locked for 30 minutes.':`Incorrect PIN. ${Math.max(0,3-(changed?.failedAttempts||3))} attempts remaining.`),{status:changed?.failedAttempts>=3?423:403});
 }
 await Group.updateOne({_id:group._id},{$addToSet:{authorizedSessions:sessionHash(req)},$set:{failedAttempts:0,lockedUntil:null}});return group._id;
}
async function change(req,groupId,pin){if(!pinPattern.test(pin))throw Object.assign(Error('PIN must contain exactly six digits.'),{status:400});const group=await Group.findOne({_id:groupId,authorizedSessions:sessionHash(req)}).select('+pinHash +pinCipher');if(!group)throw Object.assign(Error('Verified Gift Card session required.'),{status:403});await Group.updateOne({_id:group._id},{$set:{pinHash:hash(pin,group.siteId),pinCipher:seal(pin,group.siteId),authorizedSessions:[sessionHash(req)],failedAttempts:0,lockedUntil:null,lastChangedAt:new Date()},$inc:{version:1}});return true;}
async function logout(req){await Group.updateMany({authorizedSessions:sessionHash(req)},{$pull:{authorizedSessions:sessionHash(req)}});}
async function adminGenerate(card){
 if(!card||!card._id)throw Error('Gift Card not found.');
 const pin=generate();
 if(card.pinGroupId){
  const result=await Group.updateOne({_id:card.pinGroupId},{$set:{pinHash:hash(pin,card.siteId),pinCipher:seal(pin,card.siteId),authorizedSessions:[],failedAttempts:0,lockedUntil:null,lastChangedAt:new Date()},$inc:{version:1}});
  if(result.matchedCount!==1)throw Error('PIN group unavailable. No PIN changed.');
  return {pin,groupId:String(card.pinGroupId),rotated:true};
 }
 const [group]=await Group.create([{pinHash:hash(pin,card.siteId),pinCipher:seal(pin,card.siteId),authorizedSessions:[]}]);
 const linked=await Gift.updateOne({_id:card._id,pinGroupId:{$exists:false}},{$set:{pinGroupId:group._id}});
 if(linked.modifiedCount!==1){await Group.deleteOne({_id:group._id});throw Error('Gift Card PIN was changed by another request. Retry.');}
 return {pin,groupId:String(group._id),rotated:false};
}
module.exports={issueGroup,sessionGroups,authorized,unlock,change,logout,reveal,sessionHash,adminGenerate};
