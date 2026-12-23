(()=>{'use strict';
const M=window.VideoStudioModel, reduced=matchMedia('(prefers-reduced-motion: reduce)');
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function geometry(stage,b,device){const l=b[device];stage.style.height=l.height+'px';for(const n of stage.querySelectorAll('[data-layer]')){const [x,y,w,h]=l[n.dataset.layer];Object.assign(n.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});}}
function make(b,device,{edit=false,onError=()=>{},shared=false}={}){
 const card=el('section','vs-card'),stage=el('div','vs-stage');card.append(stage);card.style.maxWidth=b.width+'px';card.style.padding=b.padding+'px';card.style.borderRadius=b.radius+'px';card.style.color=b.ink;card.style.background=b.background==='gradient'?`linear-gradient(135deg,${b.color},${b.color2})`:b.background==='solid'?b.color:'transparent';
 const dest=M.href(b.target), label=b.cta||b.title||'Explore';
 const media=el('div','vs-layer vs-media');media.dataset.layer='video';stage.append(media);
 const video=el('video','vs-video');video.muted=true;video.defaultMuted=true;video.loop=b.loop;video.playsInline=true;video.preload='none';video.style.objectFit=b.fit;video.setAttribute('aria-hidden','true');
 const poster=b.poster?el('img','vs-poster'):null;if(poster){poster.alt='';poster.loading='lazy';poster.src=M.mediaUrl(b.poster);poster.style.objectFit=b.fit;poster.onerror=()=>{poster.hidden=true;};media.append(poster);}
 const fallback=el('span','vs-fallback',edit?'Select a video from the library':b.title||'Video unavailable');media.append(fallback,video);
 const title=el('div','vs-layer vs-title',b.title||(edit?'Heading':''));title.dataset.layer='title';if(!shared&&(b.title||edit))stage.append(title);
 const cta=el(!edit&&dest?'a':'span','vs-layer vs-cta',b.cta||(!edit&&dest?label:edit?'Button':''));cta.dataset.layer='cta';if(!edit&&dest){cta.href=dest;const hit=el('a','vs-video-link');hit.href=dest;hit.setAttribute('aria-label',label);media.append(hit);}if((!shared&&(dest||edit))||(shared&&b.cta))stage.append(cta);
 let failed=false,visible=false,finished=false,io;
 function sync(){if(!visible||document.hidden){video.pause();return;}if(failed||!b.clip)return;if(!video.hasAttribute('src')&&!(poster&&(!b.autoplay||reduced.matches||navigator.connection?.saveData))){video.preload='metadata';video.src=M.mediaUrl(b.clip);}if(b.autoplay&&!reduced.matches&&!navigator.connection?.saveData&&!finished)video.play()?.catch(()=>{});else video.pause();}
 video.addEventListener('loadeddata',()=>{if(!poster)video.classList.add('vs-ready');});video.addEventListener('playing',()=>{video.classList.add('vs-ready');fallback.hidden=true;});video.addEventListener('ended',()=>{finished=true;});
 video.addEventListener('error',()=>{failed=true;video.classList.remove('vs-ready');fallback.hidden=!!poster&&!poster.hidden;fallback.textContent=edit?'Video unavailable: '+M.mediaUrl(b.clip):b.title||'Video unavailable';onError(M.mediaUrl(b.clip),video.error?.code);if(!edit&&!poster&&!dest&&!b.title)card.hidden=true;});
 geometry(stage,b,device);
 const activate=()=>{if('IntersectionObserver' in window){io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();},{threshold:.1});io.observe(card);}else{visible=true;sync();}document.addEventListener('visibilitychange',sync);reduced.addEventListener?.('change',sync);};
 return {card,stage,box:media,activate,dispose(){io?.disconnect();document.removeEventListener('visibilitychange',sync);reduced.removeEventListener?.('change',sync);video.pause();video.removeAttribute('src');video.load();}};
}
window.VideoStudioRender={make,geometry};
})();
