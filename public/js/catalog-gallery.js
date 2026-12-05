/* Shared product-detail gallery: contained originals and poster-derived ambience. */
(function(root){
 'use strict';
 const clean=x=>String(x??'').trim();
 const providers=typeof module==='object'?require('./catalog-video-providers'):root.CatalogVideoProviders;
 const unavailable='/images/coming-soon.svg';
 const nameOf=item=>providers.names[item.provider||'youtube']||'provider';
 const wrap=(i,n)=>n?((i%n)+n)%n:0;
 function swipe(dx,dy){return Math.abs(dx)>=38&&Math.abs(dx)>Math.abs(dy)?(dx>0?-1:1):0;}
 function optionDetails(specs,v){const rows=new Map(Object.entries(specs||{}).map(([k,val])=>[clean(k).toLowerCase(),[k,val]]));for(const a of v?.additionalAttributes||[]){const k=clean(a.attributeName),val=clean(a.attributeValue);if(k&&val)rows.set(k.toLowerCase(),[k,val]);}for(const field of ['Color','Size','Material','Style']){const k=field.toLowerCase(),val=clean(v?.[k])||rows.get(k)?.[1];if(val)rows.set(k,[field,val]);}return Object.fromEntries(rows.values());}
 function optionLabel(specs,v){const d=optionDetails(specs,v);return ['Color','Size','Material','Style'].filter(k=>d[k]).map(k=>`${k}: ${d[k]}`).concat((v?.additionalAttributes||[]).filter(a=>!['color','size','material','style'].includes(clean(a.attributeName).toLowerCase())).map(a=>`${a.attributeName}: ${a.attributeValue}`)).join(' · ');}
 // Keep specification rendering and cart labels independent of storefront option cards.
 function variationLabels(specs,variants){
  const standard=['Color','Size','Material','Style'];
  const canonical=key=>clean(key).replace(/\s+/g,' ').toLowerCase();
  const base=new Map();
  for(const [name,value] of Object.entries(specs||{})){
   const k=canonical(name),v=clean(value);if(k&&v)base.set(k,v);
  }
  const fields=new Map();
  const options=variants.map(variant=>{
   const values=new Map();
   const add=(name,value)=>{const k=canonical(name),v=clean(value);if(!k||!v)return;values.set(k,v);if(!fields.has(k))fields.set(k,standard.find(field=>canonical(field)===k)||clean(name).replace(/\s+/g,' '));};
   for(const a of Array.isArray(variant.additionalAttributes)?variant.additionalAttributes:[])add(a?.attributeName,a?.attributeValue);
   for(const name of standard){const fromLegacy=Object.entries(variant).find(([key,value])=>canonical(key)===canonical(name)&&clean(value));add(name,clean(variant[name])||clean(variant[canonical(name)])||fromLegacy?.[1]);}
   return values;
  });
  const effective=[base,...options.map(values=>new Map([...base,...values]))];
  const ordered=[...standard.map(canonical).filter(k=>fields.has(k)),...[...fields.keys()].filter(k=>!standard.some(name=>canonical(name)===k))];
  const different=ordered.filter(k=>new Set(effective.map(values=>canonical(values.get(k)))).size>1);
  const labels=effective.map(values=>different.filter(k=>values.has(k)).map(k=>`${fields.get(k)}: ${values.get(k)}`).join(' · '));
  const counts=new Map();for(const label of labels){const k=canonical(label);counts.set(k,(counts.get(k)||0)+1);}
  return labels.map((label,i)=>label?(counts.get(canonical(label))>1?`${label} · ${i===0?'Standard option':`Option ${i+1}`}`:label):(i===0?'Standard option':`Option ${i+1}`));
 }
 function videos(rows){return (Array.isArray(rows)?rows:[]).flatMap(v=>{const parsed=providers.record(v);if(!parsed||v.status==='unavailable')return [];const thumbs=providers.thumbnails(v);return [{...parsed,kind:'video',id:parsed.videoId,status:v.status,thumbs,src:thumbs[0],alt:v.title||`${nameOf(parsed)} video`}];}).slice(0,4);}
 function sequence(images,rows){const result=[...images,...videos(rows)];return result.length?result:[{kind:'image',src:unavailable,alt:'Product media unavailable'}];}
 function prepare(img,item){img.draggable=false;providers.watchImage(img,item.kind==='video'?(item.thumbs||providers.thumbnails(item)):[...new Set([item.src,unavailable])]);}
 function profile(item){return item.provider==='instagram'?'social':item.vertical?'portrait':'landscape';}
 function ambient(doc,item){const img=doc.createElement('img');img.className='cg-ambient';img.alt='';img.setAttribute('aria-hidden','true');img.addEventListener('load',()=>{img.hidden=img.getAttribute('src')===providers.placeholder;});img.hidden=true;prepare(img,item);return img;}
 function player(doc,item,{muted=false,onFailure=()=>{}}={}){const src=providers.embed(item,{play:true,muted});if(!src)return null;const frame=doc.createElement('iframe');frame.className='cg-player';frame.dataset.profile=profile(item);frame.dataset.provider=item.provider;frame.title=item.alt||'Product video';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;frame.addEventListener('error',onFailure,{once:true});frame.src=src;return frame;}
 function fallback(doc,item){const box=doc.createElement('div');box.className='cg-fallback';const p=doc.createElement('p');p.textContent='This video is not available in the embedded player.';const link=doc.createElement('a');link.textContent=`Watch on ${nameOf(item)}`;link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';box.append(p,link);return box;}
 function icon(doc,label,cls,text){const b=doc.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);b.title=label;b.innerHTML=`<span aria-hidden="true">${text}</span>`;return b;}
 function gesture(area,onStep,onTouchTap){let point=null,blocked=false;
  area.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0||e.target.closest('iframe, .cg-ui, .cg-fallback'))return;blocked=false;point=[e.pointerId,e.clientX,e.clientY];if(e.pointerType==='mouse')try{area.setPointerCapture(e.pointerId);}catch{}});
  area.addEventListener('pointercancel',()=>point=null);
  area.addEventListener('pointerup',e=>{if(!point||point[0]!==e.pointerId)return;const dx=e.clientX-point[1],dy=e.clientY-point[2],d=swipe(dx,dy);point=null;if(d){blocked=true;onStep(d);}else if(e.pointerType==='touch'&&Math.hypot(dx,dy)<12)onTouchTap?.();});
  return ()=>{const v=blocked;blocked=false;return v;};
 }
 function open(media,start,after,{play=false}={}){
  const doc=root.document;if(!media.length||doc.querySelector('.catalog-viewer[open]'))return;
  const opener=doc.activeElement,dialog=doc.createElement('dialog');dialog.className='catalog-viewer';dialog.setAttribute('aria-label','Product media');
  const close=icon(doc,'Close viewer','cg-ui cg-close','&#215;'),prev=icon(doc,'Previous media','cg-ui cg-prev','&#8249;'),next=icon(doc,'Next media','cg-ui cg-next','&#8250;');
  const header=doc.createElement('header');const count=doc.createElement('span');count.className='cg-count';count.setAttribute('aria-live','polite');count.setAttribute('role','status');header.append(count,close);
  const stage=doc.createElement('div');stage.className='catalog-viewer-stage cg-surface';
  const nav=doc.createElement('nav');nav.setAttribute('aria-label','Media navigation');nav.append(prev,next);const multiple=media.length>1;nav.hidden=!multiple;count.hidden=!multiple;
  const zoom=icon(doc,'Zoom in','cg-ui cg-image-zoom','+');
  dialog.append(header,stage,nav,zoom);doc.body.append(dialog);let i=wrap(start,media.length),enlarged=false,closed=false,pinch=0;
  function zoomTo(value){enlarged=value;const img=stage.querySelector('.cg-photo');if(img)img.classList.toggle('is-enlarged',value);zoom.setAttribute('aria-label',value?'Reset image zoom':'Zoom in');zoom.title=value?'Reset image zoom':'Zoom in';zoom.firstElementChild.textContent=value?'\u2212':'+';}
  zoom.onclick=()=>zoomTo(!enlarged);
  stage.addEventListener('dblclick',e=>{if(media[i].kind==='image'&&!e.target.closest('button'))zoomTo(!enlarged);});
  const distance=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  stage.addEventListener('touchstart',e=>{if(media[i].kind==='image'&&e.touches.length===2)pinch=distance(e);},{passive:true});
  stage.addEventListener('touchmove',e=>{if(pinch&&e.touches.length===2){const ratio=distance(e)/pinch;if(ratio>1.17)zoomTo(true);else if(ratio<.85)zoomTo(false);}},{passive:true});
  stage.addEventListener('touchend',()=>pinch=0,{passive:true});stage.addEventListener('touchcancel',()=>pinch=0,{passive:true});
  function render(playNow=false){
   const item=media[i],vid=item.kind==='video';stage.classList.toggle('cg-video-surface',vid);stage.replaceChildren();zoom.hidden=vid;zoomTo(false);count.textContent=`${i+1} / ${media.length}`;
   if(!vid){const img=doc.createElement('img');img.className='cg-photo';img.alt=item.alt||'Product image';prepare(img,item);stage.append(img);return;}
   stage.append(ambient(doc,item));const failed=()=>{if(media[i]!==item)return;stage.replaceChildren(ambient(doc,item),fallback(doc,item));close.focus({preventScroll:true});};
   if(playNow){const frame=player(doc,item,{onFailure:failed});if(frame){stage.append(frame);return;}failed();return;}
   if(!providers.embed(item)){failed();return;}
   const poster=doc.createElement('div');poster.className='cg-poster';poster.dataset.profile=profile(item);const thumb=doc.createElement('img');thumb.alt='';prepare(thumb,item);const playButton=icon(doc,`Play ${nameOf(item)} video`,'cg-ui cg-play','&#9654;');playButton.onclick=()=>{render(true);close.focus({preventScroll:true});};poster.append(thumb,playButton);stage.append(poster);
  }
  const step=delta=>{if(!multiple)return;i=wrap(i+delta,media.length);render();};prev.onclick=()=>step(-1);next.onclick=()=>step(1);close.onclick=()=>dialog.close();gesture(stage,d=>{if(!enlarged&&!pinch)step(d);});
  dialog.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}});
  const dispose=()=>{if(closed)return;closed=true;stage.replaceChildren();dialog.remove();root.removeEventListener('pagehide',dispose);const current=doc.querySelector('.catalog-viewer[open]');if(!current)doc.documentElement.classList.remove('cg-viewer-open');after?.(i);if(!current&&opener?.isConnected)opener.focus({preventScroll:true});};
  dialog.addEventListener('close',dispose,{once:true});root.addEventListener('pagehide',dispose,{once:true});root.SitePopup?.closeSearch();dialog.showModal();doc.documentElement.classList.add('cg-viewer-open');render(play);close.focus({preventScroll:true});
 }
 function bindInline({stage,zoom,image,buttons,media,index=0,name='',onSelect=()=>{},reveal=()=>{}}){
  const doc=stage.ownerDocument,slot=doc.createElement('div');slot.className='pd-inline-media cg-surface cg-video-surface';slot.hidden=true;
  const expand=icon(doc,'Open full-screen video viewer','cg-ui pd-inline-expand','&#10530;');stage.append(slot,expand);expand.hidden=true;
  let at=wrap(index,media.length),playing=-1,viewing=false,firstPaint=true;const bad=new Set();let cover=null;
  function stop(){slot.replaceChildren();slot.hidden=true;expand.hidden=true;zoom.hidden=false;playing=-1;}
  function select(index,{play=false}={}){
   if(!media.length)return;at=wrap(index,media.length);const item=media[at],vid=item.kind==='video';stop();cover?.remove();cover=null;stage.classList.toggle('cg-video-selected',vid);
   if(vid){cover=ambient(doc,item);zoom.prepend(cover);}
   prepare(image,item);image.alt=item.alt||name;
   if(firstPaint&&!vid&&item.src!==unavailable){const tried=at,fallback=image.onerror;image.onerror=()=>{bad.add(tried);if(firstPaint&&at===tried){const n=media.findIndex((_,i)=>!bad.has(i));if(n>=0){select(n);return;}}fallback?.();};}
   zoom.setAttribute('aria-label',vid?`Play ${nameOf(item)} video`:'Open product image');const badge=zoom.querySelector('.pd-stage-play');if(badge)badge.hidden=!vid;
   const count=stage.querySelector('.pd-image-count');if(count)count.textContent=`${at+1} / ${media.length}`;buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===at)));if(buttons[at])reveal(buttons[at]);onSelect(at);
   if(!vid||!play||viewing)return;
   const frame=player(doc,item,{muted:false,onFailure:()=>{if(playing===at&&media[at]===item){slot.replaceChildren(ambient(doc,item),fallback(doc,item));}}});if(!frame)return;
   slot.append(ambient(doc,item),frame);slot.hidden=false;expand.hidden=false;zoom.hidden=true;playing=at;
  }
  function viewer(){if(viewing||doc.querySelector('.catalog-viewer[open]'))return;const wasPlaying=playing>=0;viewing=true;stop();open(media,at,i=>{viewing=false;if(stage.isConnected){select(i);zoom.focus({preventScroll:true});}},{play:wasPlaying});}
  const step=d=>{firstPaint=false;if(media.length>1)select(at+d);};
  function activate(){firstPaint=false;const item=media[at];if(item.kind==='video'&&providers.embed(item)){select(at,{play:true});expand.focus({preventScroll:true});}else viewer();}
  let lastTap=-Infinity;const consumed=gesture(zoom,step,()=>{lastTap=performance.now();activate();});
  zoom.onclick=e=>{if(consumed()||(e.detail>0&&performance.now()-lastTap<500))return;activate();};gesture(slot,step);expand.onclick=viewer;
  buttons.forEach((b,i)=>{b.onclick=()=>{firstPaint=false;select(i);};const thumb=b.querySelector('img');if(thumb&&media[i])prepare(thumb,media[i]);});
  select(at);return {step,select};
 }
 const api={open,gesture,swipe,wrap,videos,sequence,profile,optionDetails,optionLabel,variationLabels,bindInline};if(typeof module==='object')module.exports=api;else root.CatalogGallery=api;
})(typeof window==='undefined'?globalThis:window);
