(()=>{
'use strict';
const layer=document.getElementById('order-lookup-layer');if(!layer)return;
const input=layer.querySelector('input'),form=layer.querySelector('form'),message=layer.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');
const isOrders=/^\/(?:my-orders\/?|orders\.html)$/.test(location.pathname);
const key=typeof acmKey==='function'?acmKey('mobileNumber'):`acm:${window.__SITE_ID__}:mobileNumber`;
const normalize=v=>{const n=String(v||'').trim().replace(/[\s().-]/g,'');return /^\+?[1-9]\d{6,14}$/.test(n)?n:'';};
let opener,attempt=0;
const blocked=new Map();
function syncBackground(){
 const open=!layer.hidden,app=document.documentElement.classList.contains('store-app-mode');
 for(const node of document.querySelectorAll('body > header,body > main,body > footer,body > .store-install-toast')){
  if(!open){if(blocked.has(node)){node.inert=blocked.get(node);blocked.delete(node);}continue;}
  if(app&&node.classList.contains('store-app-header'))continue;
  if(!blocked.has(node))blocked.set(node,node.inert);node.inert=true;
 }
}
new MutationObserver(syncBackground).observe(layer,{attributes:true,attributeFilter:['hidden']});syncBackground();

function saved(){try{return normalize(localStorage.getItem(key));}catch{return '';}}
function placeLookup(){
 if(layer.hidden)return;
 const headers=document.querySelectorAll('body > header.nav,body > .store-app-header');
 const edge=Array.from(headers).reduce((max,header)=>Math.max(max,header.getBoundingClientRect().bottom),0);
 const viewTop=window.visualViewport?.offsetTop||0;
 layer.style.setProperty('--site-lookup-top',Math.max(12,Math.ceil(edge-viewTop)+8)+'px');
}
window.addEventListener('resize',placeLookup,{passive:true});
window.visualViewport?.addEventListener('resize',placeLookup,{passive:true});
window.visualViewport?.addEventListener('scroll',placeLookup,{passive:true});
function open(trigger){window.SitePopup?.closeSearch();opener=trigger;message.textContent='';input.value='';layer.hidden=false;document.body.classList.add('order-lookup-open');syncBackground();placeLookup();input.focus({preventScroll:true});}
function close(){attempt++;layer.hidden=true;document.body.classList.remove('order-lookup-open');syncBackground();input.value='';message.textContent='';submit.disabled=false;const menu=document.querySelector('[data-app-menu]');if(opener?.getClientRects().length)opener.focus({preventScroll:true});else if(menu?.getClientRects().length)menu.focus({preventScroll:true});else if(isOrders)document.querySelector('.store-home,.nav .brand')?.focus({preventScroll:true});}
layer.querySelector('[data-lookup-close]').addEventListener('click',close);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!layer.hidden&&!document.querySelector('dialog[open]')){e.preventDefault();close();}});
if(isOrders){document.addEventListener('click',e=>{const trigger=e.target.closest?.('[data-open-order-lookup]');if(trigger)open(trigger);});return;}
document.addEventListener('click',e=>{
 const trigger=e.target.closest?.('#ordersBtn,a[href="/my-orders"],a[href="/my-orders/"]');
 if(!trigger||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();e.stopImmediatePropagation();if(saved()){location.assign('/my-orders');return;}
 const drawer=trigger.closest('dialog[open]');if(drawer){drawer.close();drawer.addEventListener('close',()=>open(trigger),{once:true});}else open(trigger);
},true);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(submit.disabled)return;const number=normalize(input.value);if(!number){message.textContent='Enter a valid mobile number.';return;}
 const revisionKey=key.replace(/mobileNumber$/,"ordersLogoutRevision");let revision;try{revision=localStorage.getItem(revisionKey);}catch{}const id=++attempt;submit.disabled=true;message.textContent='Finding your orders…';
 try{const r=await fetch('/my-orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mobileNumber:number}),cache:'no-store'}),data=await r.json().catch(()=>({}));
 if(id!==attempt)return;try{if(localStorage.getItem(revisionKey)!==revision){message.textContent="Please enter your mobile number again.";input.value="";return;}}catch{}
 if(!r.ok||!Array.isArray(data.orders)||!data.orders.length)throw Error(data.message||'No orders found for this mobile number.');
 try{localStorage.setItem(key,number);}catch{try{sessionStorage.setItem(key+':handoff',JSON.stringify({number,revision:revision||''}));}catch{throw Error('Allow site storage to open your orders, or open My Orders directly.');}}
 location.assign('/my-orders');
 }catch(err){if(id===attempt)message.textContent=err.message||'Could not load orders. Please try again.';}
 finally{if(id===attempt)submit.disabled=false;}
});
})();
