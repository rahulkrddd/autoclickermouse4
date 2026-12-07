'use strict';
const types=new Set(['home','category','product','coupon','custom']);
const clean=v=>typeof v==='string'?v.trim():'';
function safeUrl(input){
 if(typeof input!=='string'||/[\u0000-\u001f\u007f\\]/.test(input))return '';
 const value=clean(input);
 if(!value||value.length>500)return '';
 const local=value.startsWith('/')&&!value.startsWith('//');
 if(!local&&!/^https:\/\//i.test(value))return '';
 try{const parsed=new URL(value,'https://store.invalid');
  if(parsed.username||parsed.password||parsed.protocol!=='https:'||(local&&parsed.origin!=='https://store.invalid'))return '';
  return value;
 }catch{return '';}
}
function legacy(value){const url=safeUrl(value);return url==='/'?{type:'home',value:''}:url?{type:'custom',value:url}:null;}
function normalize(raw,oldUrl){
 if(raw===undefined)return legacy(oldUrl);
 if(raw===null)return null;
 if(!raw||typeof raw!=='object'||!types.has(raw.type))throw Error('Choose a valid destination type.');
 const {type}=raw,value=clean(raw.value);
 if(type==='home'||type==='coupon')return {type,value:''};
 if(type==='custom'){
  const url=safeUrl(raw.value);if(!url)throw Error('Enter a store-relative path or a valid HTTPS destination.');
  return {type,value:url};
 }
 if(!value||value.length>(type==='category'?500:250))throw Error('Select a valid '+type+' destination.');
 return {type,value};
}
function resolve(destination,couponCode){
 if(!destination)return '';
 const {type,value}=destination;
 switch(type){
  case 'home':return '/';
  case 'category':return '/?category='+encodeURIComponent(value);
  case 'product':return '/product/'+encodeURIComponent(value);
  case 'coupon':return couponCode?'/?coupon='+encodeURIComponent(couponCode):'';
  case 'custom':return safeUrl(value);
  default:return '';
 }
}
function usableCoupon(coupon,now=new Date()){
 return Boolean(coupon?.active&&(!coupon.startAt||new Date(coupon.startAt)<=now)&&(!coupon.expiresAt||new Date(coupon.expiresAt)>now));
}
module.exports={safeUrl,legacy,normalize,resolve,usableCoupon};
