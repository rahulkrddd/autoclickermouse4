'use strict';
const lifecycle=require('../public/js/coupon-lifecycle');
const {couponEligible}=require('./gift/rules');
const asDate=n=>Number.isFinite(n)?new Date(n):null;
function teaser(o,c,w){
 const code=String(c.code||'');
 const pattern=new RegExp(code.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');
 const clean=v=>String(v||'').replace(pattern,'').trim();
 // Only marketing copy is published. Linked teaser media and destinations can
 // contain the code (including embedded in artwork), so defer those to launch.
 return {_id:o._id,title:clean(o.title)||'Coming soon',description:clean(o.description),eyebrow:clean(o.eyebrow),badge:clean(o.badge),startsAt:asDate(w.start),endsAt:asDate(w.end),upcoming:true,giftCardEligible:couponEligible(c)};
}
function classify(offers,coupons,now,siteId){
 const byCode=new Map(coupons.filter(c=>c.siteId===siteId).map(c=>[c.code,c]));
 const rows=[],boundaries=[];
 for(const o of offers){
  const c=o.couponCode?byCode.get(o.couponCode):null;
  const w=lifecycle.campaign(o,c,now);
  if(!w)continue;
  if(w.start>now)boundaries.push(w.start);
  if(Number.isFinite(w.end)&&w.end>now)boundaries.push(w.end);
  if(!w.visible)continue;
  rows.push({priority:Number(o.priority)||0,offer:w.status==='upcoming'&&c?teaser(o,c,w):{...o,coupon:c,startsAt:asDate(w.start),endsAt:asDate(w.end)}});
 }
 return {offers:rows.sort((a,b)=>b.priority-a.priority).map(r=>r.offer),boundaries};
}
module.exports={classify};
