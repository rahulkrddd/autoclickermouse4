/* Permission is requested only after a verified checkout completion page or app installation. */
(()=>{'use strict';
const site=window.__SITE_ID__||location.host,seenKey=`push-prompt-seen:${site}`,siteKey=`push-install-prompt-seen:${site}`;
const available=()=>isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const installed=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;
const urlB64=x=>{const pad='='.repeat((4-x.length%4)%4);return Uint8Array.from(atob((x+pad).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));};
async function config(){const r=await fetch('/api/push/config',{cache:'no-store'});if(!r.ok)throw Error('Notification service unavailable');return r.json();}
async function current(){const reg=await navigator.serviceWorker.ready;return reg.pushManager.getSubscription();}
async function register(){const cfg=await config();if(!cfg.enabled)throw Error('Notifications are not configured yet');const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64(cfg.publicKey)});const r=await fetch('/api/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscription:sub.toJSON(),preferences:{offers:true}})});if(!r.ok)throw Error((await r.json()).message||'Could not save subscription');return sub;}
async function prompt(kind){if(!available()||Notification.permission==='denied')return false;if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!installed())return false;try{if(!(await config()).enabled)return false;}catch{return false;}if(document.querySelector('#storePushPrompt'))return false;if(Notification.permission==='granted'&&await current().catch(()=>null)){try{if(localStorage.getItem('push-opted-in:'+site))return false;}catch{}} 
 const box=document.createElement('section');box.id='storePushPrompt';box.setAttribute('role','region');box.setAttribute('aria-label','Store notification choice');box.innerHTML='<p><strong>Get store notifications?</strong></p><p data-push-description></p><div><button type="button" data-push-enable>Enable notifications</button><button type="button" data-push-later>Not now</button></div><small role="status" aria-live="polite"></small>';
 box.querySelector('[data-push-description]').textContent=kind==='order'?'Your order was placed. Enable browser notifications for store offers. Private order alerts require separate order verification.':'App installed. Enable browser notifications for offers and announcements.';
 const remove=()=>box.remove();box.querySelector('[data-push-later]').onclick=remove;box.querySelector('[data-push-enable]').onclick=async()=>{const btn=box.querySelector('[data-push-enable]');btn.disabled=true;try{if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted')return remove();await register();try{localStorage.setItem('push-opted-in:'+site,'1')}catch{}box.querySelector('small').textContent='Notifications enabled';setTimeout(remove,1800);}catch(e){box.querySelector('small').textContent=e.message;btn.disabled=false;}};
 document.body.append(box);return true;
}
function maybeAfterOrder(){const id=new URLSearchParams(location.search).get('orderId');if(!['/my-orders','/orders.html'].includes(location.pathname)||!id)return;try{if(sessionStorage.getItem('store-push-completed-order')!==id||sessionStorage.getItem(seenKey)===id)return;sessionStorage.setItem(seenKey,id);}catch{return;}setTimeout(()=>prompt('order'),500);}
async function maybeAfterInstall(observed=false){if(!observed&&!installed())return;try{if(localStorage.getItem(siteKey))return;}catch{}if(await prompt('install'))try{localStorage.setItem(siteKey,'1')}catch{}}
window.addEventListener('appinstalled',()=>{setTimeout(()=>maybeAfterInstall(true),700);});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{maybeAfterOrder();maybeAfterInstall();},{once:true});else{maybeAfterOrder();maybeAfterInstall();}

})();
