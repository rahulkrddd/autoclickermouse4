/* Promotional Web Push. Remembered mobile data is a display signal, not proof of identity. */
(()=>{'use strict';
const day=86400000,site=window.__SITE_ID__||location.host;
const appContext=()=>window.StoreAppPrompt?.inInstalledApp?.()??standalone();
const key=()=>`push-reminder-v4:${site}:${appContext()?'app':'web'}`;
const orderKey=`store-push-order-confirmed:${site}`;
const mobileKey=()=>typeof acmKey==='function'?acmKey('mobileNumber'):`acm:${window.__SITE_ID__||site}:mobileNumber`;
const shownAt=new Map();let checking=false,lastCheck=-Infinity;
const read=(store,k)=>{try{return window[store].getItem(k);}catch{return null;}};
const write=(store,k,value)=>{try{window[store].setItem(k,value);}catch{}};
const appleMobile=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;
function customerKnown(){const k=mobileKey();return ['sessionStorage','localStorage'].some(store=>/\d{7}/.test(String(read(store,k)||'').replace(/\D/g,'')));}
function completed(){const id=new URLSearchParams(location.search).get('orderId');if(id&&['/my-orders','/orders.html'].includes(location.pathname)&&read('sessionStorage','store-push-completed-order')===id){write('localStorage',orderKey,'1');return true;}return read('localStorage',orderKey)==='1';}
function eligible(){const order=completed(),app=appContext();return (!appleMobile()||app)&&(app||order||customerKnown())&&document.visibilityState!=='hidden'&&window.StoreAppPrompt?.canRequestNotifications()===true;}
function recentlyShown(){const k=key(),t=Math.max(shownAt.get(k)||0,Number(read('localStorage',k))||0),now=Date.now();return t>0&&t<=now&&now-t<day;}
const available=()=>isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const decode=x=>Uint8Array.from(atob((x+'='.repeat((4-x.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
function matchKey(sub,publicKey){try{const current=new Uint8Array(sub.options.applicationServerKey),next=decode(publicKey);return current.length===next.length&&current.every((v,i)=>v===next[i]);}catch{return false;}}
async function request(path,data){const r=await fetch('/api/push/'+path,{cache:'no-store',signal:AbortSignal.timeout(8000),...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});if(!r.ok)throw Error('Notification service could not complete the request. Try again.');return r.status===204?null:r.json();}
const log=reason=>request('client-error',{reason}).catch(()=>{});
async function registration(){let timer;try{return await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('The notification worker is not ready. Reload the store and try again.')),6500);})]);}finally{clearTimeout(timer);}}
function show(mode,cfg,reg,replace=false,force=false){
 if(!eligible()||(!force&&recentlyShown())||document.querySelector('#storePushPrompt'))return;
 const box=document.createElement('section');box.id='storePushPrompt';box.setAttribute('role','region');box.setAttribute('aria-label','Store notification choice');
 box.innerHTML='<strong data-push-title></strong><p data-push-description></p><div><button type="button" data-push-enable></button><button type="button" data-push-later>Not now</button></div><small role="status" aria-live="polite"></small>';
 const title=box.querySelector('[data-push-title]'),desc=box.querySelector('[data-push-description]'),btn=box.querySelector('[data-push-enable]'),status=box.querySelector('small');
 title.textContent=mode==='blocked'?'Store notifications are blocked':mode==='repair'?'Reconnect store notifications':'Get store notifications?';
 desc.textContent=mode==='blocked'?'Allow notifications for this site in your browser or app settings, then return and tap Check again.':mode==='repair'?'Reconnect this device to receive store offers and announcements.':'Enable notifications for store offers and announcements.';
 btn.textContent=mode==='blocked'?'Check again':mode==='repair'?'Reconnect notifications':'Enable notifications';
 box.querySelector('[data-push-later]').onclick=()=>box.remove();
 btn.onclick=async()=>{
  if(!eligible()){box.remove();return;}
  if(mode==='blocked'){if(Notification.permission==='denied'){status.textContent='Still blocked. Change the site or app notification permission in your settings.';return;}box.remove();void check(true);return;}
  btn.disabled=true;document.documentElement.setAttribute('data-store-notification-busy','');let phase='subscription_status_failed';try{
   const fresh=await request('config');if(!fresh?.enabled||fresh.publicKey!==cfg.publicKey||!eligible()){box.remove();return;}
   phase='permission_request_failed';
   if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted'){status.textContent='Notifications were not allowed.';return;}
   phase='service_worker_unavailable';const activeReg=reg||await registration();phase='subscription_create_failed';
   let sub=await activeReg.pushManager.getSubscription();
   if(sub&&(!matchKey(sub,cfg.publicKey)||replace)){
    const old=sub.toJSON();await sub.unsubscribe();sub=await activeReg.pushManager.getSubscription();if(sub)throw Error('Could not replace the old subscription. Reload and try again.');
    void request('unsubscribe',{subscription:old}).catch(()=>log('subscription_save_failed'));
   }
   if(!sub)sub=await activeReg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(cfg.publicKey)});
   phase='subscription_save_failed';await request('subscribe',{publicKey:cfg.publicKey,subscription:sub.toJSON(),preferences:{offers:true}});
   status.textContent='Notifications enabled on this device.';setTimeout(()=>box.remove(),1800);
  }catch{void log(phase);status.textContent='Notifications could not be connected. Please retry.';}finally{btn.disabled=false;document.documentElement.removeAttribute('data-store-notification-busy');}
 };
 document.body.append(box);const k=key(),t=Date.now();shownAt.set(k,t);write('localStorage',k,String(t));
}
async function check(force=false){
 if(checking||!available()||!eligible())return;
 const now=Date.now(),visiblePrompt=document.querySelector('#storePushPrompt');
 if(!force&&now-lastCheck<60000)return;
 const present=(mode,cfg,reg,replace)=>show(mode,cfg,reg,replace,force);
 checking=true;lastCheck=now;
 try{
  const cfg=await request('config');if(!cfg?.enabled||!eligible()){visiblePrompt?.remove();return;}
  if(!force&&recentlyShown())return;
  if(Notification.permission==='denied'){present('blocked',cfg);return;}
  if(Notification.permission!=='granted'){present('enable',cfg);return;}
  let reg;try{reg=await registration();}catch{void log('service_worker_unavailable');return;}
  let sub;try{sub=await reg.pushManager.getSubscription();}catch{void log('subscription_status_failed');return;}
  if(!sub||!matchKey(sub,cfg.publicKey)){present('repair',cfg,reg);return;}
  try{const state=await request('status',{subscription:sub.toJSON()});if(!state?.active)present('repair',cfg,reg,state?.replace===true);}catch{void log('subscription_status_failed');}
 }catch{visiblePrompt?.remove();void log('subscription_status_failed');}finally{checking=false;}
}
window.addEventListener('store-install-state',()=>{if(!eligible()){lastCheck=-Infinity;if(!document.documentElement.hasAttribute('data-store-notification-busy'))document.querySelector('#storePushPrompt')?.remove();return;}void check();});
function resume(){if(document.visibilityState!=='hidden')void check();}
window.addEventListener('pageshow',resume);window.addEventListener('focus',resume);
window.addEventListener('store-customer-orders-ready',()=>{window.StoreAppPrompt?.allowOrderLookupPrompt();lastCheck=-Infinity;void check();});
window.addEventListener('storage',e=>{if(e.key===orderKey||e.key===mobileKey())void check();});
document.addEventListener('visibilitychange',resume);
const start=()=>{void check();setInterval(()=>void check(),60000);};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
