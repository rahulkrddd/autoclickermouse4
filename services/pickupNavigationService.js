const crypto=require('node:crypto');
const fields=['line1','line2','city','district','state','pincode','country'];
const text=(v,max=240)=>typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,max):'';
const normalized=v=>text(v).normalize('NFKC').toLowerCase();
const signature=a=>JSON.stringify(fields.map(k=>normalized(a?.[k])));
const place=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,300}$/.test(v)?v:'';
const fail=(message,code='INVALID_PICKUP_PIN')=>Object.assign(new Error(message),{code,status:400});
function coordinates(lat,lng){
 const parse=v=>typeof v==='number'?v:typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v.trim())?Number(v):NaN;
 const latitude=parse(lat),longitude=parse(lng);
 return Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180?{type:'coordinates',latitude,longitude}:null;
}
function coordinatePair(s){const parts=typeof s==='string'?s.split(','):[];return parts.length===2?coordinates(...parts):null;}
const mapsHosts=new Set(['www.google.com','google.com','maps.google.com']);
function allowedMapUrl(input){
 if(typeof input!=='string'||input.length>4096)return null;
 let u;try{u=new URL(input.trim());}catch{return null;}
 if(u.protocol!=='https:'||u.port||u.username||u.password)return null;
 if(u.hostname==='maps.app.goo.gl')return /^\/[A-Za-z0-9_-]{1,128}\/?$/.test(u.pathname)?u:null;
 return mapsHosts.has(u.hostname)&&/^\/maps(?:\/|$)/.test(u.pathname)?u:null;
}
function shareUrl(input){
 const u=allowedMapUrl(input);
 return u?.hostname==='maps.app.goo.gl'?u.origin+u.pathname:'';
}
function parseLink(input){
 const u=allowedMapUrl(input);if(!u||!mapsHosts.has(u.hostname))return null;
 const dir=/^\/maps\/dir\/?$/.test(u.pathname),search=/^\/maps\/search\/?$/.test(u.pathname);
 if(dir||search){
  const ids=u.searchParams.getAll(dir?'destination_place_id':'query_place_id');
  const targets=u.searchParams.getAll(dir?'destination':'query');
  if(ids.length>1||targets.length>1)return null;
  if(ids.length)return place(ids[0])?{type:'place_id',placeId:ids[0]}:null;
  return coordinatePair(targets[0]);
 }
 // Dropped pins and place pages: never use the @lat,lng viewport.
 // Split the raw path first: %2F inside a data token is not a path separator.
 const segments=u.pathname.split('/');
 if(segments[1]!=='maps'||segments[2]!=='place'||!segments[3])return null;
 const last=segments[segments.length-1]||segments[segments.length-2];
 let explicit,data;
 try{
  explicit=coordinatePair(decodeURIComponent(segments[3]));
  data=last.startsWith('data=')?decodeURIComponent(last.slice(5)):'';
 }catch{return null;}
 const points=data?[...data.matchAll(/!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)(?=!|$)/g)].map(m=>coordinates(m[1],m[2])):[];
 if(points.some(p=>!p))return null;
 if(explicit)points.push(explicit);
 const unique=new Map(points.map(p=>[`${p.latitude},${p.longitude}`,p]));
 return unique.size===1?[...unique.values()][0]:null;
}
async function resolveLink(input,fetcher=global.fetch){
 let u=allowedMapUrl(input);if(!u)return null;
 if(u.hostname!=='maps.app.goo.gl')return parseLink(u.href);
 try{
  const signal=AbortSignal.timeout(4500),seen=new Set();
  for(let hop=0;hop<4;hop++){
   if(seen.has(u.href))return null;seen.add(u.href);
   const response=await fetcher(u,{method:'GET',redirect:'manual',signal});
   const location=response.headers.get('location');
   if(response.body)await response.body.cancel();
   if(![301,302,303,307,308].includes(response.status)||!location)return null;
   u=allowedMapUrl(new URL(location,u).href);if(!u)return null;
   const pin=parseLink(u.href);if(pin)return pin;
  }
 }catch{return null;}
 return null;
}
function displayAddress(a){
 const seen=new Set(),lines=[];
 for(const field of fields){
  const line=text(a?.[field],600).split(/[,\n]+/).map(x=>x.trim()).filter(x=>{
   const k=normalized(x).replace(/\bchattisgarh\b/g,'chhattisgarh').replace(/^chhattisgarh\s*-\s*(\d+)$/,'chhattisgarh $1');
   if(!k||seen.has(k)||seen.has(k.replace(/ np$/,''))||(!['line1','line2'].includes(field)&&[...seen].some(y=>y.startsWith(k+' ')||y.endsWith(' '+k))))return false;
   seen.add(k);return true;
  }).join(', ');
  if(line)lines.push(line);
 }
 return lines.join('\n');
}
function mapsUrl(pin,address,preview=false){
 const u=new URL(preview?'https://www.google.com/maps/search/':'https://www.google.com/maps/dir/');
 const key=preview?'query':'destination';u.searchParams.set('api','1');
 if(pin?.type==='coordinates'){
  const c=coordinates(pin.latitude,pin.longitude);if(!c)return '';
  u.searchParams.set(key,`${c.latitude},${c.longitude}`);
 }else if(pin?.type==='place_id'&&place(pin.placeId)){
  const label=displayAddress(address).replace(/\n/g,', ');if(!label)return '';
  u.searchParams.set(key,label);u.searchParams.set(`${key}_place_id`,pin.placeId);
 }else return '';
 return u.href;
}
function sign(pin,address,context,purpose='google'){
 if(!process.env.SESSION_SECRET)throw fail('Automatic lookup unavailable.');
 const body=Buffer.from(JSON.stringify({pin,a:signature(address),context,purpose,exp:Date.now()+30*60000})).toString('base64url');
 return body+'.'+crypto.createHmac('sha256',process.env.SESSION_SECRET).update(body).digest('base64url');
}
function verify(token,address,context,purpose='google'){
 try{
  if(typeof token!=='string'||token.length>6000||!process.env.SESSION_SECRET)return null;
  const [body,mac,...rest]=token.split('.');if(rest.length||!mac)return null;
  const expected=crypto.createHmac('sha256',process.env.SESSION_SECRET).update(body).digest();
  const provided=Buffer.from(mac,'base64url');
  if(expected.length!==provided.length||!crypto.timingSafeEqual(expected,provided))return null;
  const d=JSON.parse(Buffer.from(body,'base64url').toString());
  if(!(d.exp>Date.now())||d.a!==signature(address)||d.context!==context||d.purpose!==purpose)return null;
  if(purpose==='share_link')return d.pin?.type==='share_link'&&shareUrl(d.pin.shareUrl)?{type:'share_link',shareUrl:shareUrl(d.pin.shareUrl)}:null;
  if(d.pin?.type==='place_id'&&place(d.pin.placeId))return d.pin;
  return purpose==='link'&&d.pin?.type==='coordinates'?coordinates(d.pin.latitude,d.pin.longitude):null;
 }catch{return null;}
}
async function googleCandidate(address,fetcher=global.fetch){
 const key=String(process.env.GOOGLE_MAPS_API_KEY||'').trim();
 if(!key)return {status:'not_configured'};
 const parts=displayAddress(address).replace(/\n/g,', ');
 if(!text(address?.line1)||!parts)return {status:'address_required'};
 try{
  const u=new URL('https://geocode.googleapis.com/v4/geocode/address/'+encodeURIComponent(parts));
  const r=await fetcher(u,{headers:{'X-Goog-Api-Key':key,'X-Goog-FieldMask':'results.placeId,results.granularity,results.addressComponents'},signal:AbortSignal.timeout(4500),redirect:'error'});
  if(!r.ok)return {status:'unavailable'};
  const {results}=await r.json();
  const postal=normalized(address?.pincode).replace(/\s/g,'');
  const pins=new Set((Array.isArray(results)?results:[]).filter(row=>row?.granularity==='ROOFTOP'&&place(row.placeId)&&(!postal||(Array.isArray(row.addressComponents)&&row.addressComponents.some(c=>Array.isArray(c?.types)&&c.types.includes('postal_code')&&normalized(c.longText).replace(/\s/g,'')===postal)))).map(row=>row.placeId));
  return pins.size===1?{status:'candidate',pin:{type:'place_id',placeId:[...pins][0]}}:{status:'no_exact_match'};
 }catch{return {status:'unavailable'};}
}
function update(before,body,context,actor){
 const result={};const address=body.address??before?.address??{};
 if(Object.hasOwn(body,'pickupNote')){
  if(typeof body.pickupNote!=='string'||body.pickupNote.length>240)throw fail('Pickup note must be at most 240 characters.');
  result.pickupNote=body.pickupNote.trim();
 }
 if(!Object.hasOwn(body,'navigation')){
  if(before?.navigation?.type&&signature(before.address)!==signature(address))result.navigation={...before.navigation,status:'review_required'};
  return result;
 }
 if(body.navigation===null)return {...result,navigation:null};
 const input=body.navigation;
 let pin,source;
 if(input?.method==='google'){pin=verify(input.token,address,context);source='google_geocoding';}
 if(input?.method==='link'){pin=input.token?verify(input.token,address,context,'link'):parseLink(input.link);source='seller_link';}
 if(input?.method==='coordinates'){pin=coordinates(input.latitude,input.longitude);source='seller_coordinates';}
 if(input?.method==='share_link'){pin=verify(input.token,address,context,'share_link');source='seller_confirmed_share';}
 if(!pin||!(pin.type==='share_link'?shareUrl(pin.shareUrl):mapsUrl(pin,address)))throw fail('Preview and confirm a valid pickup point before saving.');
 return {...result,navigation:{...pin,status:'confirmed',source,confirmedAt:new Date(),confirmedBy:String(actor||'admin').slice(0,120)}};
}
function publicRow(row){
 const {_id,name,address,active,availableProductIds,openingHours,code,contactNumber,pickupNote,navigation}=row;
 return {_id,name,address,active,availableProductIds,openingHours,code,contactNumber,pickupNote,displayAddress:displayAddress(address),mapsLinkUrl:navigation?.status==='confirmed'&&navigation.type==='share_link'?shareUrl(navigation.shareUrl):'',directionsUrl:navigation?.status==='confirmed'?mapsUrl(navigation,address):''};
}
module.exports={shareUrl,coordinates,parseLink,resolveLink,displayAddress,mapsUrl,sign,googleCandidate,update,publicRow};
