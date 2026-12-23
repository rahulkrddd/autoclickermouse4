const express=require('express');
const router=express.Router();
const lifecycle=require('../public/js/coupon-lifecycle');
const publication=require('../services/offerPublicationService');
const {couponEligible}=require('../services/gift/rules');
const {auth}=require('../services/adminAuthService');
const {siteId}=require('../config/site');
const OfferPage=require('../models/OfferPage');
const Coupon=require('../models/Coupon');
const Product=require('../models/Product');
const mongoose=require('mongoose');
const destinationService=require('../services/offerDestinationService');
const couponScope=require('../services/couponScopeService');
const rateLimit=require('express-rate-limit');
const scopeLimit=rateLimit({windowMs:60000,max:60,standardHeaders:true,legacyHeaders:false});
const activeProducts=()=>Product.find({siteId,active:true});
const destinationFailure=(i,message)=>Object.assign(Error(`Offer card ${i+1}: destination: ${message}`),{status:400});
function storedDestination(o){try{return destinationService.normalize(o.destination,o.buttonUrl)}catch{return null}}

const settingsService=require('../services/settingsService');
const siteTime=require('../public/js/site-time');
const couponCurrency=require('../services/commerce/couponCurrency');
const paymentConfig=require('../services/payment/core/sitePaymentConfig');

const announcementDefaults={enabled:false,text:'',backgroundColor:'#1f2937',textColor:'#ffffff',secondaryColor:'#7c3aed',textSize:'normal',backgroundStyle:'solid',animation:'none',animationSpeed:'normal'};
const def=()=>({siteId,enabled:true,navLabel:'Offers',heroEyebrow:'EXCLUSIVE SAVINGS',heroTitle:'Offers made for you',heroSubtitle:'Discover limited-time savings selected by this store.',heroImageUrl:'',announcement:'',announcementConfig:{...announcementDefaults},featuredCouponCode:'',featureCouponEnabled:true,showCountdown:true,offers:[]});
const text=(v,d='')=>String(v??d).trim();
const url=v=>{v=text(v);return !v||v.startsWith('/')||/^https:\/\//i.test(v)?v:''};
const bool=v=>v===true||v==='true';
const hex=(v,fallback)=>/^#[0-9a-f]{6}$/i.test(text(v))?text(v).toLowerCase():fallback;
const pick=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
const dateValue=(v,i,label)=>{if(v==null||v==='')return null;const d=new Date(typeof v==='string'?v:NaN);if(!Number.isFinite(+d))throw Object.assign(Error(`Offer card ${i+1}: invalid ${label} date`),{status:400});return d};
function announcementBody(b,legacy=''){
  const a=b&&typeof b==='object'?b:{};
  return {
    enabled:bool(a.enabled),text:text(a.text,legacy).slice(0,180),
    backgroundColor:hex(a.backgroundColor,'#1f2937'),textColor:hex(a.textColor,'#ffffff'),secondaryColor:hex(a.secondaryColor,'#7c3aed'),
    textSize:pick(a.textSize,['small','normal','large'],'normal'),backgroundStyle:pick(a.backgroundStyle,['solid','gradient'],'solid'),
    animation:pick(a.animation,['none','slide','fade','pulse'],'none'),animationSpeed:pick(a.animationSpeed,['slow','normal','fast'],'normal')
  };
}
function normalizePage(page){
  const p={...def(),...page};
  const legacy=text(p.announcement);
  p.announcementConfig={...announcementDefaults,...(p.announcementConfig||{})};
  if(legacy&&!p.announcementConfig.text){p.announcementConfig.text=legacy;p.announcementConfig.enabled=true;}
  p.offers=(p.offers||[]).map(o=>({...o,destination:storedDestination(o)}));
  return p;
}
const body=b=>({
  enabled:b.enabled!==false,navLabel:text(b.navLabel,'Offers').slice(0,24),heroEyebrow:text(b.heroEyebrow,'EXCLUSIVE SAVINGS').slice(0,50),
  heroTitle:text(b.heroTitle,'Offers made for you').slice(0,100),heroSubtitle:text(b.heroSubtitle).slice(0,300),heroImageUrl:url(b.heroImageUrl),
  announcement:text(b.announcement??b.announcementConfig?.text).slice(0,180),announcementConfig:announcementBody(b.announcementConfig,b.announcement),
  featuredCouponCode:text(b.featuredCouponCode).slice(0,40).toUpperCase(),featureCouponEnabled:b.featureCouponEnabled!==false,showCountdown:b.showCountdown!==false,
  offers:(Array.isArray(b.offers)?b.offers:[]).slice(0,24).map((o,i)=>{
    const title=text(o.title).slice(0,100),description=text(o.description).slice(0,400),couponCode=text(o.couponCode).slice(0,40).toUpperCase(),imageUrl=url(o.imageUrl),buttonText=text(o.buttonText).slice(0,40),startsAt=dateValue(o.startsAt,i,'start'),endsAt=dateValue(o.endsAt,i,'end');
    let destination;try{destination=destinationService.normalize(o.destination,o.buttonUrl)}catch(e){throw destinationFailure(i,e.message)}
    if(title.length<3)throw Object.assign(Error(`Offer card ${i+1}: title must contain at least 3 characters`),{status:400});
    if(description.length<10)throw Object.assign(Error(`Offer card ${i+1}: description must contain at least 10 characters`),{status:400});
    if(!couponCode&&!imageUrl)throw Object.assign(Error(`Offer card ${i+1}: connect a coupon or add an image`),{status:400});
    if(startsAt&&endsAt&&startsAt>=endsAt)throw Object.assign(Error(`Offer card ${i+1}: invalid date range`),{status:400});
    return{title,eyebrow:text(o.eyebrow).slice(0,50),description,badge:text(o.badge).slice(0,40),couponCode,imageUrl,buttonText,destination,buttonUrl:'',...(typeof o._id==='string'&&mongoose.isValidObjectId(o._id)?{_id:o._id}:{}),startsAt,endsAt,showBeforeLaunch:o.showBeforeLaunch===true,priority:Math.max(0,Math.min(999,Number(o.priority)||0)),active:o.active!==false};
  })
});

router.get('/admin/offers/destinations',auth,async(q,s,next)=>{try{
  const rows=await activeProducts().select('name slug category').sort({name:1,_id:1}).lean();
  const categories=[...new Set(rows.map(p=>text(p.category)).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  s.set('Cache-Control','private, no-store').json({categories,products:rows.filter(p=>p.slug).map(p=>({slug:p.slug,name:p.name}))});
}catch(e){next(e)}});

router.get('/api/offers/coupon-scope',scopeLimit,async(q,s,next)=>{try{
  s.set('Cache-Control','no-store');
  const code=text(typeof q.query.code==='string'?q.query.code:'').toUpperCase();
  if(!code||code.length>40)return s.status(400).json({message:'Invalid coupon code.'});
  const coupon=await Coupon.findOne({siteId,code}).select('code active startAt expiresAt currency applicableProductIds applicableCategoryIds').lean();
  if(!destinationService.usableCoupon(coupon))return s.status(404).json({message:'This offer coupon is no longer available.'});
  try{couponCurrency.required(coupon)}catch{return s.status(404).json({message:'This offer coupon is currently unavailable.'})}
  const products=coupon.applicableProductIds||[],categories=coupon.applicableCategoryIds||[];
  if(!products.length&&!categories.length)return s.json({unrestricted:true,productIds:[]});
  const filter={siteId,active:true,...(products.length?{_id:{$in:products}}:{}),...(categories.length?{category:{$in:categories}}:{})};
  const rows=await Product.find(filter).select('_id category').lean();
  const productIds=couponScope.eligible(coupon,rows.map(p=>({p}))).map(({p})=>String(p._id));
  s.json({unrestricted:false,productIds});
}catch(e){next(e)}});

router.get('/api/offers',async(q,s,next)=>{try{
  const page=normalizePage(await OfferPage.findOne({siteId}).lean()||def());
  const now=new Date();
  s.set('Cache-Control','no-store');
  const codes=[page.featuredCouponCode,...page.offers.map(x=>x.couponCode)].filter(Boolean);
  const coupons=await Coupon.find({siteId,code:{$in:[...new Set(codes)]},active:true}).lean();
  const featured=page.enabled!==false&&page.featureCouponEnabled!==false?coupons.find(c=>c.siteId===siteId&&c.code===page.featuredCouponCode):null;
  delete page.featuredCouponCode;
  const result=publication.classify(page.enabled===false?[]:page.offers.filter(o=>text(o.title).length>=3&&text(o.description).length>=10&&(text(o.couponCode)||text(o.imageUrl))),coupons,+now,siteId);
  const linkedFeatured=featured&&page.offers.find(o=>o.active===true&&o.couponCode===featured.code);
  const linkedFeaturedWindow=linkedFeatured&&lifecycle.campaign(linkedFeatured,featured,+now);
  page.offers=result.offers;
  const featuredWindow=featured&&lifecycle.windowFor(featured.startAt,featured.expiresAt);
  if(featuredWindow)for(const edge of [featuredWindow.start,featuredWindow.end])if(Number.isFinite(edge)&&edge>now)result.boundaries.push(edge);
  page.nextTransitionAt=result.boundaries.length?Math.min(...result.boundaries):null;
  page.featuredCoupon=featured&&(!linkedFeatured||linkedFeaturedWindow?.status==='live')?featured:null;
  const featuredEnd=Math.min(featuredWindow?.end??Infinity,linkedFeaturedWindow?.end??Infinity);
  page.featuredCouponExpiresAt=Number.isFinite(featuredEnd)?featuredEnd:null;
  const settings=await settingsService.all();
  const catalog=paymentConfig.configuration(settings);
  page.siteTime={...siteTime.settings(settings),serverNow:now.toISOString()};
  page.displayCurrency=catalog.baseCurrency;
  page.displayCountry=catalog.country;
  s.set('Cache-Control','no-store');
  const productSlugs=[...new Set(page.offers.filter(o=>o.destination?.type==='product').map(o=>o.destination.value))];
  const activeSlugs=new Set(productSlugs.length?(await Product.find({siteId,active:true,slug:{$in:productSlugs}}).select('slug').lean()).map(p=>p.slug):[]);
  const converted=new Map();
  const resolve=coupon=>{
    if(!coupon)return Promise.resolve(null);
    const key=String(coupon._id||coupon.code);
    if(!converted.has(key))converted.set(key,couponCurrency.convert(coupon,catalog.baseCurrency,{env:catalog.env}).then(value=>value?{...value,giftCardEligible:couponEligible(coupon)}:null).catch(()=>null));
    return converted.get(key);
  };
  if(page.featuredCoupon){
    const featured=page.featuredCoupon;
    page.featuredCoupon=destinationService.usableCoupon(featured,now)?await resolve(featured):null;
    page.featuredCouponUnavailable=destinationService.usableCoupon(featured,now)&&!page.featuredCoupon;
  }
  page.offers=await Promise.all(page.offers.map(async offer=>{
    if(offer.upcoming===true)return offer;
    const coupon=await resolve(offer.coupon),destination=offer.destination;
    const couponUnavailable=Boolean(offer.coupon&&!coupon);
    const couponNotCurrent=destination?.type==='coupon'&&!destinationService.usableCoupon(offer.coupon,now);
    const productUnavailable=destination?.type==='product'&&!activeSlugs.has(destination.value);
    const buttonUrl=(couponUnavailable&&destination?.type==='coupon')||couponNotCurrent||productUnavailable?'':destinationService.resolve(destination,offer.couponCode);
    return {...offer,...(couponUnavailable?{couponCode:''}:{}),coupon,couponUnavailable,buttonUrl};
  }));
  s.json(page);
}catch(e){next(e)}});
router.get('/admin/offers',auth,async(q,s,next)=>{try{s.json(normalizePage(await OfferPage.findOne({siteId}).lean()||def()))}catch(e){next(e)}});
router.get('/admin/offers/coupons',auth,async(q,s,next)=>{try{s.json(await Coupon.find({siteId}).sort({createdAt:-1}).select('code type currency value minOrder maxDiscount startAt expiresAt active usageLimit usedCount').lean())}catch(e){next(e)}});
router.put('/admin/offers',auth,async(q,s,next)=>{try{const payload=body(q.body||{});
const previous=await OfferPage.findOne({siteId}).select('enabled featureCouponEnabled featuredCouponCode offers').lean();
const now=Date.now();
if(payload.featuredCouponCode&&(payload.featuredCouponCode!==previous?.featuredCouponCode||
   (payload.featureCouponEnabled!==false&&(previous?.featureCouponEnabled===false||
    (payload.enabled!==false&&previous?.enabled===false))))){
 const c=await Coupon.findOne({siteId,code:payload.featuredCouponCode}).select('active startAt expiresAt').lean();
 const message=lifecycle.offerActionError(c,now);if(message)throw Object.assign(Error(message),{status:400});
}
const oldCards=new Map((previous?.offers||[]).map(o=>[String(o._id),o]));

for(let i=0;i<payload.offers.length;i++){
 const o=payload.offers[i],d=o.destination;if(!d)continue;
 if(d.type==='coupon'&&!o.couponCode)throw destinationFailure(i,'Select a coupon or choose another destination.');
 if(d.type==='product'&&!await Product.exists({siteId,active:true,slug:d.value}))throw destinationFailure(i,'This product is no longer available on this site.');
 if(d.type==='category'){
  const escaped=d.value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  if(!await Product.exists({siteId,active:true,category:new RegExp('^\\s*'+escaped+'\\s*$')}))throw destinationFailure(i,'This category is no longer available on this site.');
 }
}
const linked=payload.offers.filter(o=>o.couponCode),codes=linked.map(o=>o.couponCode),duplicate=codes.find((c,i)=>codes.indexOf(c)!==i);if(duplicate)return s.status(400).json({message:`Coupon ${duplicate} can have only one offer campaign.`});const coupons=await Coupon.find({siteId,code:{$in:[...new Set(codes)]}}).lean(),map=Object.fromEntries(coupons.map(c=>[c.code,c]));for(let i=0;i<linked.length;i++){const o=linked[i],c=map[o.couponCode];const old=o._id&&oldCards.get(String(o._id));const unchanged=old?.couponCode===o.couponCode&&!(o.active&&(!old.active||(payload.enabled!==false&&previous?.enabled===false)));if(!unchanged){const message=lifecycle.offerActionError(c,now);if(message)throw destinationFailure(payload.offers.indexOf(o),message);}if(!c){if(o.active)throw destinationFailure(payload.offers.indexOf(o),'The selected coupon does not exist on this site.');continue;}if(o.active&&c.startAt&&o.startsAt&&o.startsAt<c.startAt)return s.status(400).json({message:`Offer card ${i+1}: start date must be on or after coupon ${c.code} start date.`});if(o.active&&c.startAt&&o.endsAt&&o.endsAt<=c.startAt||o.active&&c.expiresAt&&o.startsAt&&o.startsAt>=c.expiresAt)return s.status(400).json({message:`Offer card ${payload.offers.indexOf(o)+1}: start and end dates do not overlap coupon validity.`});if(o.active&&c.expiresAt&&o.endsAt&&o.endsAt>c.expiresAt)return s.status(400).json({message:`Offer card ${i+1}: end date must be on or before coupon ${c.code} expiry date.`})}s.json(normalizePage(await OfferPage.findOneAndUpdate({siteId},{$set:payload},{upsert:true,new:true,runValidators:true,setDefaultsOnInsert:true}).lean()))}catch(e){next(e)}});
module.exports=router;
