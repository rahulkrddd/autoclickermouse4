'use strict';
const clean=x=>String(x??'').trim();
const providers=require('../public/js/catalog-video-providers');
const {remote,importImage}=require('./catalogRemoteMedia');
const maxGallery=4,maxVideos=4;
const video=providers.parse,keyOf=v=>`${v.provider||'youtube'}:${v.videoId}`;
async function resolveVideo(raw,resolve=remote){
 const v=video(raw);if(!v.short)return v;
 let final;try{final=video(await resolve(v.url,{hosts:new Set(providers.hosts[v.provider]),resolveOnly:true}));}catch{throw Error('Could not resolve this share link. Paste the original video URL instead.');}
 if(final.short||final.provider!==v.provider)throw Error('Paste the original video URL instead of this share link');return final;
}
async function verify(raw,{fetcher=globalThis.fetch,key=process.env.YOUTUBE_DATA_API_KEY,metaToken=process.env.CATALOG_META_OEMBED_TOKEN,resolve}={}){
 const v=await resolveVideo(raw,resolve);
 if(v.provider!=='youtube'){
  const meta=['instagram','facebook'].includes(v.provider);
  const endpoint=v.provider==='tiktok'?'https://www.tiktok.com/oembed':meta&&metaToken?`https://graph.facebook.com/${process.env.CATALOG_META_GRAPH_VERSION||'v27.0'}/${v.provider==='instagram'?'instagram_oembed':'oembed_video'}`:'';
  if(endpoint){const u=new URL(endpoint);u.searchParams.set('url',v.url);const options={signal:AbortSignal.timeout(3500),redirect:'error'};if(meta){options.headers={Authorization:`Bearer ${metaToken}`};u.searchParams.set('omitscript','true');}
   try{const r=await fetcher(u,options);if(r.ok){const d=await r.json();if(v.provider==='instagram'&&d.type==='photo')return {...v,status:'unavailable'};if(typeof d.html==='string')return {...v,status:'verified',...(!meta?{title:clean(d.title).slice(0,200),thumbnailUrl:providers.imageUrl(d.thumbnail_url)}:{})};}if(v.provider==='tiktok'&&[404,410].includes(r.status))return {...v,status:'unavailable'};}catch{}
  }
  return {...v,status:'recognized'};
 }
 const url=new URL(key?'https://www.googleapis.com/youtube/v3/videos':'https://www.youtube.com/oembed');
 if(key){url.searchParams.set('id',v.videoId);url.searchParams.set('key',key);url.searchParams.set('part','status,snippet');}else url.searchParams.set('url',v.url);
 try{const r=await fetcher(url,{signal:AbortSignal.timeout(3500),redirect:'error'});if(!key&&[401,403,404].includes(r.status))return {...v,status:'unavailable'};if(!r.ok)return {...v,status:'unverified'};const d=await r.json();if(!key)return {...v,status:'reachable',title:clean(d.title).slice(0,200),thumbnailUrl:providers.imageUrl(d.thumbnail_url)};const item=d.items?.[0];if(!item||item.status?.privacyStatus==='private')return {...v,status:'unavailable'};return {...v,status:item.status?.embeddable===false?'restricted':item.status?.embeddable===true?'verified':'unverified',title:clean(item.snippet?.title).slice(0,200)};}catch{return {...v,status:'unverified'};}
}
function imageUrl(raw){let u;try{u=new URL(clean(raw));}catch{throw Error('Enter a valid HTTPS image URL');}if(u.protocol!=='https:'||u.username||u.password)throw Error('Enter a valid HTTPS image URL');return u.href;}
function collect(p){return p?[p.primaryImage,...(p.gallery||[]),...(p.variants||[]).flatMap(v=>v.images||[])].filter(x=>x?.url):[];}
function plain(x){return x?.toObject?.()||x;}
function scope(p,id){
 if(!id)return {images:[p.primaryImage,...(p.gallery||[])].filter(x=>x?.url),videos:p.productVideos||[],hasPrimary:!!p.primaryImage?.url,inherit:false};
 const v=(p.variants||[]).find(x=>x.variantId===id);if(!v)return {images:[],videos:[],inherit:true};
 const images=[...(v.images||[])].sort((a,b)=>Number(!!b.primary)-Number(!!a.primary));if(v.imageUrl&&!images.some(x=>x.url===v.imageUrl))images.unshift({url:v.imageUrl});
 return {images,videos:v.productVideos||[],hasPrimary:!!v.imageUrl||images.some(x=>x.primary),inherit:!(v.mediaOverride||images.length||(v.productVideos||[]).length)};
}
function mediaView(p){return {revision:p.updatedAt?.toISOString?.()||'',base:scope(p),variants:(p.variants||[]).map(v=>({id:v.variantId,label:[v.color,v.size,v.material,v.style].filter(Boolean).join(' / ')||v.variantCode||v.variantId,...scope(p,v.variantId)}))};}
function planner({current,legacyId,name,files,uploaded,storage,siteId,stage,mustVerify,verifyVideo=verify,resolve=remote,importRemoteImage=importImage}){
 const known=new Map();for(const x of collect(current)){const old=known.get(x.url);if(!old||!old.path&&x.path)known.set(x.url,plain(x));}for(const v of current?.variants||[])if(v.imageUrl&&!known.has(v.imageUrl))known.set(v.imageUrl,{url:v.imageUrl});const used=new Map(),imported=new Map();const oldVideos=[...scope(current||{}).videos,...(current?.variants||[]).flatMap(v=>v.productVideos||[])];
 async function image(row){
  if(!row)return null;
  if(row.file!==undefined&&clean(row.url))throw Error('Choose one image source');
  if(row.file!==undefined){const i=row.file;if(!Number.isInteger(i)||i<0||!files[i])throw Error('Image file is missing');if(!used.has(i)){const saved=await storage.uploadProductImage(siteId,files[i],legacyId,async meta=>{uploaded.push(meta);if(stage)await stage([meta]);});used.set(i,saved);}return {...used.get(i),alt:clean(row.alt||name).slice(0,180)};}
  const raw=clean(row.url);if(!raw)return null;const existing=known.get(raw);if(existing)return {...existing,alt:clean(row.alt??existing.alt??name).slice(0,180)};
  const url=imageUrl(raw),host=new URL(url).hostname;
  if(host.endsWith('.supabase.co')||host.endsWith('.supabase.in')||configuredStorageOrigin(url))throw Error('For a new Supabase image, upload the file so the 200 KB limit and ownership are enforced');
  if(!imported.has(url)){if(imported.size>=25)throw Error('Save at most 25 new image links at once');const file=await importRemoteImage(url);imported.set(url,await storage.uploadProductImage(siteId,file,legacyId,async meta=>{uploaded.push(meta);if(stage)await stage([meta]);}));}
  return {...imported.get(url),alt:clean(row.alt??name).slice(0,180)};
 }
 async function prepare(payload){
  if(!payload||typeof payload!=='object'||!Array.isArray(payload.gallery)||!Array.isArray(payload.videos))throw Error('Invalid media data');
  if(payload.gallery.length>maxGallery||payload.videos.length>maxVideos)throw Error('Use at most 4 secondary images and 4 videos per selection');
  const raw=payload.videos.map(x=>typeof x==='string'?x:x.url);
  const normalized=await Promise.all(raw.map(x=>resolveVideo(x,resolve)));
  if(new Set(normalized.map(keyOf)).size!==normalized.length)throw Error('Remove duplicate videos');
  const videos=await Promise.all(normalized.map(async(v,i)=>{
   const strict=!!mustVerify&&clean(raw[i])===clean(mustVerify);
   const old=!strict&&oldVideos.find(x=>keyOf(x)===keyOf(v));if(old)return {...plain(old),...v};
   const checked=await verifyVideo(v.url);
   if(strict&&checked.status==='unverified')throw Error('Could not verify this video right now; no change was saved');
   if(['restricted','unavailable'].includes(checked.status))throw Error('This video is unavailable or embedding is restricted');
   return checked;
  }));
  const primary=await image(payload.primary),gallery=[];for(const row of payload.gallery){const img=await image(row);if(img&&img.url!==primary?.url&&!gallery.some(x=>x.url===img.url))gallery.push({...img,primary:false,sortOrder:gallery.length});}
  return {primary,gallery,videos};
 }
 return {prepare,assertUsed(){if(used.size!==files.length)throw Error('Unexpected image upload');}};
}
function configuredStorageOrigin(url){try{return new URL(url).origin===new URL(process.env.SUPABASE_URL).origin;}catch{return false;}}
function setBase(target,m){target.primaryImage=m.primary||{};target.gallery=m.gallery;target.productVideos=m.videos;}
function setVariant(target,m){target.mediaOverride=!!m;target.imageUrl=m?.primary?.url||'';target.images=m?[...(m.primary?[{...m.primary,primary:true}]:[]),...m.gallery]:[];target.productVideos=m?.videos||[];}
module.exports={video,verify,imageUrl,planner,collect,scope,mediaView,setBase,setVariant};
