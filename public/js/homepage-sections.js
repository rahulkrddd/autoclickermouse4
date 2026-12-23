(()=>{
'use strict';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const allowed=new Set(['minimal','festive','shipping','coupon','gift','benefits','countdown','categories','image-text','seasonal','text','announcement','custom']);
function markup(x){
 const kind=allowed.has(x.kind)?x.kind:'text';
 const bg=/^#[0-9a-f]{6}$/i.test(x.background)?x.background:'#fce8f0';
 const color=/^#[0-9a-f]{6}$/i.test(x.color)?x.color:'#351e2c';
 const end=/^#[0-9a-f]{6}$/i.test(x.gradientEnd)?x.gradientEnd:bg;
 const angle=[0,45,90,135,180,225,270,315].includes(Number(x.angle))?Number(x.angle):90;
 const align=['left','center','right'].includes(x.align)?x.align:'center';
 const height=['auto','compact','medium','large'].includes(x.height)?x.height:'auto';
 const animation=['none','fade','slide','shimmer','marquee','pulse'].includes(x.animation)?x.animation:'none';
 const speed=['slow','normal','fast'].includes(x.speed)?x.speed:'normal';
 const device=['all','desktop','mobile'].includes(x.device)?x.device:'all';
 const link=typeof x.link==='string'&&(/^\/(?!\/)[^\s]*$/.test(x.link)||/^https:\/\/[^\s]+$/i.test(x.link))?x.link:'';
 const image=typeof x.image==='string'&&(/^\/(?!\/)[^\s]*$/.test(x.image)||/^https:\/\/[^\s]+$/i.test(x.image))?x.image:'';
 const button=link&&x.button?`<a class="home-section-cta" href="${escape(link)}">${escape(x.button)}</a>`:'';
 const photo=image?`<img class="home-section-photo" src="${escape(image)}" alt="" loading="lazy">`:'';
 const icon=({minimal:'🎁',festive:'✦',shipping:'🚚',coupon:'%',gift:'🎁',benefits:'✓',countdown:'◷',categories:'▦',seasonal:'✦'})[kind]||'';
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number(n)||0));
 const style=`--section-button-x:${clamp(x.buttonX,-60,60)}px;--section-button-y:${clamp(x.buttonY,-40,40)}px;--section-mobile-button-x:${clamp(x.mobileButtonX,-40,40)}px;--section-mobile-button-y:${clamp(x.mobileButtonY,-32,32)}px;--section-bg:${bg};--section-color:${color};--section-end:${end};--section-angle:${angle}deg;--section-border:${Math.max(0,Math.min(8,Number(x.border)||0))}px;--section-radius:${Math.max(0,Math.min(40,Number(x.radius)||12))}px`;
 const content=`${icon?`<span class="home-section-icon" aria-hidden="true">${icon}</span>`:''}<div class="home-section-copy"><strong>${escape(x.title)}</strong><p>${escape(x.text)}</p></div>${button}`;
 const special=kind==='benefits'?`<div class="home-benefits">${String(x.text||'').split('·').slice(0,5).map(t=>`<span>✓ ${escape(t.trim())}</span>`).join('')}</div>`:kind==='categories'?`<div class="home-categories">${String(x.text||'').replace(/^Explore\s*/i,'').split(/,| and /).slice(0,5).map(t=>`<span>${escape(t.trim())}</span>`).join('')}</div>`:kind==='countdown'&&x.end?`<span class="home-countdown" data-until="${escape(x.end)}" aria-label="Offer ends at ${escape(x.end)}"></span>`:'';
 return `<section class="homepage-custom-section" data-kind="${escape(kind)}" data-align="${align}" data-height="${height}" data-device="${device}" data-animation="${animation}" data-speed="${speed}" data-repeat="${x.repeat===true}" data-mobile-animation="${x.mobileAnimation===true}" data-gradient="${x.gradient===true}" style="${style}">${photo}${content}${special}</section>`;
}
function render(grid,design){
 if(!grid)return;
 const now=Date.now();
 const items=(design?.sections||[]).filter(x=>x.enabled!==false && (!x.start||Date.parse(x.start)<=now) && (!x.end||Date.parse(x.end)>now));
 for(const position of ['before','after']){
  const id='homepage-custom-'+position;
  let host=grid.parentElement?.querySelector('#'+id);
  const list=items.filter(x=>x.position===position);
  if(!list.length){host?.remove();continue;}
  if(!host){host=document.createElement('div');host.id=id;host.className='homepage-custom-sections';grid.insertAdjacentElement(position==='before'?'beforebegin':'afterend',host);}
  host.innerHTML=list.map(markup).join('');
 }
}
function updateCountdowns(root=document){root.querySelectorAll('.home-countdown[data-until]').forEach(el=>{const ms=Math.max(0,new Date(el.dataset.until).getTime()-Date.now());const seconds=Math.floor(ms/1000);const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),minutes=Math.floor(seconds%3600/60),secs=seconds%60;el.textContent=`${days}d ${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;});}
setInterval(()=>updateCountdowns(),1000);
window.HomepageSections={render,markup,updateCountdowns};
})();
