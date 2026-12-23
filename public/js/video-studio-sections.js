(()=>{'use strict';
const M=window.VideoStudioModel,reduced=matchMedia('(prefers-reduced-motion: reduce)'),slow=!!navigator.connection?.saveData;
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function media(b,edit,onError,caption,promo){const card=el('div','vsg-tile'),box=el('div','vsg-media');card.dataset.clip=b.id;card.append(box);const name=b.title||b.clip.split('/').pop()?.replace(/\.[^.]+$/,'')||'Video',dest=M.href(b.target);
 const fallback=el('span','vsg-fallback',b.clip?name:'Choose video');box.append(fallback);
 if(b.poster){const img=el('img','vsg-poster');img.alt='';img.loading='lazy';img.src=M.mediaUrl(b.poster);img.onerror=()=>img.remove();box.append(img);}
 const v=el('video','vsg-video');v.muted=v.defaultMuted=v.playsInline=true;v.loop=b.loop;v.preload='none';v.style.objectFit=b.fit;v.setAttribute('aria-hidden','true');box.append(v);
 if(dest&&!edit&&!promo){const a=el('a','vsg-hit');a.href=dest;a.setAttribute('aria-label',b.cta||name);box.append(a);}

 let io,inView=false,dead=false,failed=false,finished=false;
 function sync(){if(dead||failed||!b.clip)return;if(!inView||document.hidden){v.pause();return;}if(!v.hasAttribute('src')&&!(b.poster&&(slow||reduced.matches||!b.autoplay))){v.preload='metadata';v.src=M.mediaUrl(b.clip);}if(b.autoplay&&!reduced.matches&&!slow&&!finished)v.play()?.catch(()=>{});else v.pause();}
 v.addEventListener('loadeddata',()=>{if(!b.poster)v.classList.add('vsg-ready');});v.addEventListener('playing',()=>v.classList.add('vsg-ready'));v.addEventListener('ended',()=>{finished=true;});v.addEventListener('error',()=>{if(dead)return;failed=true;v.classList.remove('vsg-ready');if(edit)onError?.(b.id,'Cannot play '+M.mediaUrl(b.clip));});
 return {card,box,activate(){if('IntersectionObserver' in window){io=new IntersectionObserver(([e])=>{inView=e.isIntersecting;sync();},{threshold:.15});io.observe(card);}else{inView=true;sync();}document.addEventListener('visibilitychange',sync);reduced.addEventListener?.('change',sync);},dispose(){dead=true;io?.disconnect();document.removeEventListener('visibilitychange',sync);reduced.removeEventListener?.('change',sync);v.pause();v.removeAttribute('src');v.load();}};
}
function make(s,device,{edit=false,onError,onType,onRemove,onCaptionPosition}={}){const clips=s.clips.filter(b=>M.visible(b,device)&&(edit||b.clip));if(!clips.length&&!edit)return null;
 const card=el('section','vsg-section');Object.assign(card.dataset,{layout:s.layout,device,frame:s.frame,shadow:s.shadow,count:String(clips.length),width:s.widthMode});card.setAttribute('aria-label',s.title||s.name);
 for(const [k,v] of Object.entries({gap:s.gap+'px',pad:s.padding+'px',radius:s.radius+'px',border:s.border,borderWidth:s.borderWidth+'px',size:(device==='phone'?s.phoneSize:s.desktopSize)+'px',cols:Math.max(1,Math.min(clips.length,device==='phone'?2:5)),tint:s.color,ink:s.ink}))card.style.setProperty('--vsg-'+k,v);
 if(s.widthMode==='custom')card.style.maxWidth=s.width+'px';card.style.background=s.background==='gradient'?`linear-gradient(125deg,${s.color},${s.color2})`:s.background==='solid'?s.color:'transparent';
 const canvas=s[device==='phone'?'canvasPhone':'canvasDesktop'];
 const free=s.layout==='freeform';
 const cross=(label,fn)=>{const x=el('button','vsg-cross','\u00d7');x.type='button';x.title=label;x.setAttribute('aria-label',label);x.onclick=e=>{e.stopPropagation();fn();};return x;};
 function inline(host,key,value,placeholder,max,clipId){const wrap=el('div','vsg-editline');host.append(wrap);if(!value){const a=el('button','vsg-addtext','+ '+placeholder);a.type='button';wrap.append(a);a.onclick=e=>{e.stopPropagation();a.remove();input().focus();};return;}input();function input(){const n=el('input','vsg-inline vsg-'+key);n.type='text';n.value=value;n.placeholder=placeholder;n.maxLength=max;n.setAttribute('aria-label',placeholder);n.addEventListener('input',()=>onType(key,n.value,clipId));wrap.append(n,cross('Remove '+placeholder,()=>onRemove(key,clipId)));return n;}}
 const copy=el('div','vsg-copy');for(const [key,tag,placeholder,max] of [['title','h3','Type a heading',90],['subtitle','p','Type a subtitle',150]]){const host=free?el('div','vs-layer vsg-free-copy'):copy;if(free){host.dataset.layer=key==='title'?'heading':'subtitle';if(edit)host.append(el('span','vsg-move-grip','\u283f'));if(edit||s[key])copy.append(host);}if(edit&&onType)inline(host,key,s[key],placeholder.replace('Type a ','Add ').replace('Add ',''),max);else if(s[key])host.append(el(tag,'',s[key]));}if(copy.childElementCount)card.append(copy);
 const row=el('div','vsg-row');card.append(row);if(free){row.style.height=canvas.height+'px';if(copy.childElementCount){row.append(copy);copy.classList.add('vsg-free-text');window.VideoStudioRender.geometry(copy,{[device]:canvas},device);}}let items=[],timer,watch,shown=false,index=0,hover=false,focus=false;
 function add(b,host=row){const item=s.layout==='freeform'?window.VideoStudioRender.make(b,device,{edit,shared:true,onError:url=>onError?.(b.id,'Cannot play '+url)}):media(b,edit,onError,s.layout==='caption',s.layout==='promo');item.card.dataset.clip=b.id;host.append(item.card);
 const cap=el('div','vsg-caption');cap.dataset.position=b.captionPosition;
 if(free){cap.classList.add('vs-layer');cap.dataset.layer='caption';item.stage.append(cap);}
 else (b.captionPosition==='overlay'&&b.caption?item.box:item.card).append(cap);
 if(edit){inline(cap,'caption',b.caption,'caption',120,b.id);if(b.caption){const pos=el('button','vsg-caption-mode',b.captionPosition==='overlay'?'Move below':'Overlay');pos.type='button';pos.onclick=()=>onCaptionPosition?.(b.id);cap.append(pos);}const box=item.box;box?.append(cross('Remove video',()=>onRemove('clip',b.id)));}
 else if(b.caption)cap.textContent=b.caption;else cap.remove();
 if(free){item.card.classList.add('vsg-free-clip');window.VideoStudioRender.geometry(item.stage,b,device);}items.push(item);return item;}
 function clear(){items.forEach(x=>{x.dispose();x.card.remove();});items=[];}
 if(!clips.length){row.append(el('p','vsg-empty','Add a clip to preview this section.'));return {card,activate(){},dispose(){}};}
 if(s.layout==='promo'){
  const dots=el('div','vsg-dots'),link=el('a','vsg-promo-link');if(clips.length>1)card.append(dots);if(!edit)card.append(link);
  function pick(i){index=(i+clips.length)%clips.length;clear();const b=clips[index];add(b).activate();const dest=M.href(b.target);if(dest){link.href=dest;link.setAttribute('aria-label',b.cta||s.title||b.title||'Explore video destination');link.hidden=false;}else{link.removeAttribute('href');link.hidden=true;}[...dots.children].forEach((n,j)=>n.setAttribute('aria-pressed',String(j===index)));}
  if(clips.length>1)clips.forEach((b,i)=>{const n=el('button','vsg-dot');n.type='button';n.setAttribute('aria-label','Show clip '+(i+1));n.onclick=()=>pick(i);dots.append(n);});
  card.addEventListener('mouseenter',()=>hover=true);card.addEventListener('mouseleave',()=>hover=false);card.addEventListener('focusin',()=>focus=true);card.addEventListener('focusout',e=>focus=card.contains(e.relatedTarget));
  return {card,activate(){pick(0);if(s.rotate&&clips.length>1){if('IntersectionObserver' in window){watch=new IntersectionObserver(([e])=>shown=e.isIntersecting);watch.observe(card);}else shown=true;timer=setInterval(()=>{if(shown&&!hover&&!focus&&!document.hidden&&!reduced.matches&&!slow)pick(index+1);},6000);}},dispose(){clearInterval(timer);watch?.disconnect();clear();}};
 }
 if(s.layout==='pairs'){for(let i=0;i<clips.length;i+=2){const pair=el('div','vsg-pair');row.append(pair);clips.slice(i,i+2).forEach(b=>add(b,pair));}}else clips.forEach(b=>add(b));
 return {card,activate(){items.forEach(x=>x.activate());},dispose:clear};
}
window.VideoStudioSections={make};
})();
