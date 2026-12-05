(function(root){
 'use strict';
 const names={youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',facebook:'Facebook'};
 const hosts={youtube:['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'],instagram:['instagram.com','www.instagram.com','m.instagram.com'],tiktok:['tiktok.com','www.tiktok.com','vm.tiktok.com','vt.tiktok.com','m.tiktok.com'],facebook:['facebook.com','www.facebook.com','m.facebook.com','fb.watch']};
 const placeholder='/images/catalog-video.svg';
 function parse(raw){
  let u;try{u=new URL(String(raw??'').trim());}catch{}if(!u||u.protocol!=='https:'||u.port||u.username||u.password||u.href.length>2048)throw Error('Use an HTTPS video link');
  const provider=Object.keys(hosts).find(k=>hosts[k].includes(u.hostname));if(!provider)throw Error('Use a video link from YouTube, Instagram, TikTok or Facebook');
  const p=u.pathname.split('/').filter(Boolean);let id,url,vertical=false;
  if(provider==='youtube'){
   id=u.hostname==='youtu.be'&&p.length===1?p[0]:p[0]==='watch'&&p.length===1?u.searchParams.get('v'):p.length===2&&['shorts','embed','live'].includes(p[0])?p[1]:null;
   if(/^[\w-]{11}$/.test(id||'')){vertical=p[0]==='shorts';url=`https://www.youtube.com/${vertical?'shorts/':'watch?v='}${id}`;}
  }else if(provider==='instagram'){
   if(p.length===2&&['reel','reels','p','tv'].includes(p[0])&&/^[\w-]{5,32}$/.test(p[1])){id=p[1];vertical=p[0].startsWith('reel');url=`https://www.instagram.com/${vertical?'reel':p[0]}/${id}/`;}
  }else if(provider==='tiktok'){
   if((['vm.tiktok.com','vt.tiktok.com'].includes(u.hostname)&&p.length===1&&/^[-\w]{3,48}$/.test(p[0]))||(p.length===2&&p[0]==='t'&&/^[-\w]{3,48}$/.test(p[1])))return {provider,short:true,url:u.origin+u.pathname,vertical:true};
   if(p.length===3&&/^@[\w.-]{1,48}$/.test(p[0])&&p[1]==='video'&&/^\d{8,25}$/.test(p[2])){id=p[2];url=`https://www.tiktok.com/${p[0]}/video/${id}`;vertical=true;}
  }else{
   if((u.hostname==='fb.watch'&&p.length===1&&/^[-\w]{3,48}$/.test(p[0]))||(p[0]==='share'&&[2,3].includes(p.length)&&/^[-\w]{3,64}$/.test(p.at(-1))))return {provider,short:true,url:u.origin+u.pathname};
   if(p.length===2&&p[0]==='reel'){id=p[1];vertical=true;}
   else if(p.length===1&&['watch','video.php'].includes(p[0]))id=u.searchParams.get('v');
   else if(p.length===3&&/^[\w.-]{1,64}$/.test(p[0])&&p[1]==='videos')id=p[2];
   if(/^\d{5,25}$/.test(id||''))url=vertical?`https://www.facebook.com/reel/${id}/`:p.length===3?`https://www.facebook.com/${p[0]}/videos/${id}/`:`https://www.facebook.com/watch/?v=${id}`;
  }
  if(!url)throw Error(`Enter an individual ${names[provider]} video link, not an image, profile or playlist`);
  return {provider,videoId:id,url,vertical};
 }
 function record(v){try{const id=v.videoId||v.id;const p=parse(v.url||((!v.provider||v.provider==='youtube')&&/^[\w-]{11}$/.test(id||'')?`https://www.youtube.com/watch?v=${id}`:''));return !p.short&&(!v.provider||p.provider===v.provider)?{...p,vertical:v.vertical??p.vertical}:null;}catch{return null;}}
 function embed(v,{play=false,muted=false}={}){
  const p=record(v);if(!p||['platform_only','restricted','unavailable'].includes(v.status))return '';
  if(p.provider==='youtube')return `https://www.youtube-nocookie.com/embed/${p.videoId}?rel=0&playsinline=1&controls=1&autoplay=${+play}&mute=${+muted}`;
  if(p.provider==='instagram')return p.url+'embed/';
  if(p.provider==='tiktok')return `https://www.tiktok.com/player/v1/${p.videoId}?autoplay=${+play}&rel=0&description=0&music_info=0&timestamp=0&closed_caption=0&fullscreen_button=0`;
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(p.url)}&show_text=false&autoplay=${play?'true':'false'}`;
 }
 function imageUrl(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}}
 function thumbnails(v){const p=record(v),base=p?.provider==='youtube'?`https://i.ytimg.com/vi/${p.videoId}/`:'';return [...new Set([imageUrl(v.thumbnailUrl),...(base?[base+'hqdefault.jpg',base+'mqdefault.jpg',base+'default.jpg']:[]),placeholder].filter(Boolean))];}
 function watchImage(img,sources){let i=0;img.onerror=()=>{if(++i<sources.length)img.src=sources[i];else img.onerror=null;};img.src=sources[0]||placeholder;}
 const api={parse,record,embed,names,hosts,imageUrl,thumbnails,watchImage,placeholder};if(typeof module==='object')module.exports=api;else root.CatalogVideoProviders=api;
})(typeof window==='undefined'?globalThis:window);
