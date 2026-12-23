(function(root){
 'use strict';
 const time=(v,fallback)=>v==null||v===''?fallback:(typeof v==='string'||typeof v==='number'||v instanceof Date?+new Date(v):NaN);
 function windowFor(from,until){
  const start=time(from,-Infinity),end=time(until,Infinity);
  return start<end?{start,end}:null;
 }
 function status(c,now=Date.now()){
  if(c?.active!==true)return 'inactive';
  const w=windowFor(c.startAt,c.expiresAt);
  return !w||now>=w.end?'expired':now<w.start?'scheduled':'active';
 }
 function activationError(c,now=Date.now()){
  if(Number.isNaN(time(c.startAt,-Infinity)))return 'Invalid coupon start date';
  if(Number.isNaN(time(c.expiresAt,Infinity)))return 'Invalid coupon expiry date';
  const w=windowFor(c.startAt,c.expiresAt);
  if(!w)return 'Coupon expiry date must be after its start date';
  if(c.active!==false&&w.end<=now)return 'Coupon cannot be activated as expiry date is in the past';
  return '';
 }
 function campaign(o,c,now=Date.now()){
  if(o?.active!==true)return null;
  const ow=windowFor(o.startsAt,o.endsAt),linked=Boolean(o.couponCode);
  const cw=linked?windowFor(c?.startAt,c?.expiresAt):{start:-Infinity,end:Infinity};
  if(!ow||!cw||(linked&&c?.active!==true))return null;
  const start=Math.max(ow.start,cw.start),end=Math.min(ow.end,cw.end);
  if(!(start<end)||now>=end)return null;
  return {start,end,status:now<start?'upcoming':'live',visible:now>=start||!linked||o.showBeforeLaunch===true};
 }
 function offerActionError(c,now=Date.now()){
  if(!c)return 'This coupon is not available on this site.';
  const state=status(c,now);
  if(state==='inactive')return 'This coupon is inactive. Enable it before featuring it or creating an offer campaign.';
  if(state==='expired')return 'This coupon has expired. Update its expiry before featuring it or creating an offer campaign.';
  return '';
 }
 const api={windowFor,status,activationError,campaign,offerActionError};
 if(typeof module==='object')module.exports=api;else root.CouponLifecycle=api;
})(globalThis);
