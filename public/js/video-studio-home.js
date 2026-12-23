(()=>{'use strict';
const M=window.VideoStudioModel,R=window.VideoStudioSections,mq=matchMedia('(max-width: 700px)');
const anchors={'hero-before':['.hero','beforebegin'],'hero-after':['.hero','afterend'],'banner-before':['#homeBanners','beforebegin'],'banner-after':['#homeBanners','afterend'],'products-before':['#grid','beforebegin'],'products-after':['#grid','afterend']};
let sections=[],mounted=[],signature='';
function draw(){const device=mq.matches?'phone':'desktop',key=JSON.stringify([device,sections]);if(key===signature)return;signature=key;mounted.forEach(x=>{x.dispose();x.card.remove();});mounted=[];
 for(const [slot,[selector,side]] of Object.entries(anchors)){const anchor=document.querySelector(selector);if(!anchor)continue;let last=anchor;for(const s of sections.filter(x=>M.visible(x,device)&&x.slot===slot)){const item=R.make(s,device);if(!item)continue;last.insertAdjacentElement(last===anchor?side:'afterend',item.card);last=item.card;item.activate();mounted.push(item);}}align();}
function align(){const track=document.querySelector('#homeBanners .banner-track'),w=track?.getBoundingClientRect().width;for(const {card} of mounted)if(card.dataset.width==='full'){if(w>0&&card.parentElement===track.parentElement.parentElement)card.style.width='min(100%, '+w+'px)';else card.style.removeProperty('width');}}
async function load(){try{const r=await fetch('/api/video-studio',{cache:'no-store'});if(!r.ok)return;const d=await r.json();if(!Array.isArray(d.sections))return;sections=M.sections(d.sections);window.publicDataCache?.write('videoStudioSectionsV2',sections);draw();}catch{}}
try{sections=M.sections(window.publicDataCache?.read('videoStudioSectionsV2'));}catch{}draw();mq.addEventListener?.('change',draw);window.addEventListener('online',load);const track=document.querySelector('#homeBanners .banner-track');if(track&&'ResizeObserver' in window)new ResizeObserver(align).observe(track);load();
})();
