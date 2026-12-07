'use strict';
const {published,url}=require('../public/js/social-platforms');
const clock=require('../public/js/site-time');
const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function profile(cfg={},now=new Date()){
 const email=str(cfg.supportEmail,254),phone=str(cfg.supportMobile,60),tel=phone.replace(/[\s().-]/g,'');
 const fields=[cfg.sellerAddress,cfg.sellerCity,cfg.sellerDistrict,cfg.sellerState,cfg.sellerPincode].map(v=>str(v,240)).filter(Boolean);
 const name=str(cfg.sellerTradeName,120)||str(cfg.sellerLegalName,120)||'Store';
 const zone=clock.settings(cfg).zone;
 return {name,company:str(cfg.sellerLegalName,120),year:Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:zone}).format(now)),email:/^[a-z0-9.!#$&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)?email:'',phone:/^\+?\d{7,15}$/.test(tel)?phone:'',tel:/^\+?\d{7,15}$/.test(tel)?tel:'',address:fields.length?[...new Set([...fields,str(cfg.sellerCountry,90)].filter(Boolean))].join(', '):'',logo:url(cfg.storeLogoUrl)||'/favicon.ico'};
}
function branding(cfg,theme){const b=profile(cfg);return {...theme,siteName:b.name,homeTitle:b.name,footerBrand:b.name,year:b.year,logo:b.logo,favicon:b.logo,socialImage:b.logo,searchPlaceholder:'Search '+b.name};}
function contact(cfg){return {...profile(cfg),profiles:published(cfg?.storeSocialLinks)};}
module.exports={profile,branding,contact};
