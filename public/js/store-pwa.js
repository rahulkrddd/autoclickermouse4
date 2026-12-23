(()=>{
'use strict';
let promptEvent,installed=false,browserInstalled=false,registration,toast,busy=false,memoryDay='',detectionPromise=null,detectionComplete=false,toastReady=false,footerVisible=false;
const mode=matchMedia('(display-mode: standalone)'),full=matchMedia('(display-mode: fullscreen)');
const standalone=()=>mode.matches||full.matches||navigator.standalone===true;
const appMode=()=>standalone()||new URLSearchParams(location.search).get('app-launch')==='1';
const iphone=/\biPhone\b/i.test(navigator.userAgent);
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
const setup=()=>location.pathname.replace(/\/$/,'')==='/app';
const key=()=>`store-install-dismissed:${window.__SITE_ID__||location.host}`;
const legacyInstalledKey=()=>`store-app-installed:${window.__SITE_ID__||location.host}`;
function clearLegacyInstalled(){try{localStorage.removeItem(legacyInstalledKey());}catch{}}
function rememberInstalled(){installed=true;}
function day(){const now=new Date();try{return new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:window.__STORE_TIME__?.zone}).format(now);}catch{return now.toDateString();}}
function dismissed(){try{return localStorage.getItem(key())===day();}catch{return memoryDay===day();}}
function hide(){if(toast)toast.hidden=true;}
let installHandoff=false;
const pushBusy=()=>document.documentElement.hasAttribute('data-store-notification-busy');
const notifyInstallState=()=>window.dispatchEvent(new Event('store-install-state'));
window.StoreAppPrompt={inInstalledApp:standalone,allowOrderLookupPrompt:()=>{if(!busy)installHandoff=false;},canRequestNotifications:()=>!busy&&!setup()&&(standalone()||(toastReady&&detectionComplete&&!installHandoff))&&(!toast||toast.hidden)&&!document.querySelector('#iphoneInstallGuide,#iosInstallGuide[open]')};
function eligible(force=false){return !busy&&!pushBusy()&&!document.querySelector('#storePushPrompt')&&detectionComplete&&!installed&&!browserInstalled&&isSecureContext&&navigator.onLine!==false&&!appMode()&&!setup()&&!footerVisible&&(force||!dismissed());}
function dismissToday(){memoryDay=day();try{localStorage.setItem(key(),memoryDay);}catch{}hide();notifyInstallState();}
function show(force=false){if(toast&&toastReady&&eligible(force))toast.hidden=false;else hide();notifyInstallState();}
function instructions(){if(!isSecureContext)return 'Open this storefront over HTTPS to install it.';return ios?'Install from Safari: tap Share, choose Add to Home Screen, turn on Open as Web App, then tap Add.':'Open the browser menu, then choose Install App or Add to Home Screen. If unavailable, try Chrome or Edge over HTTPS.';}
function status(target,text){if(target)target.textContent=text;}
function sync(){document.documentElement.classList.toggle('store-app-mode',appMode());document.querySelectorAll('[data-app-install]').forEach(button=>{button.hidden=appMode()||installed||browserInstalled||!detectionComplete;});const guide=document.querySelector('[data-iphone-app-install]');if(guide)guide.hidden=!iphone||!setup()||appMode()||installed||browserInstalled;if(appMode()||installed||browserInstalled||setup())hide();}
async function detect(){
 if(detectionPromise)return detectionPromise;
 detectionPromise=(async()=>{
  if(appMode()){installed=true;browserInstalled=true;detectionComplete=true;sync();return true;}
  // A localStorage flag cannot prove that an app is still installed. Old versions
  // used one and therefore hid reinstall forever after the user uninstalled.
  clearLegacyInstalled();
  if(installed){detectionComplete=true;sync();return true;}
  let relatedInstalled=false;
  if(isSecureContext&&typeof navigator.getInstalledRelatedApps==='function'){
   try{const apps=await navigator.getInstalledRelatedApps(),id=new URL(`/?app=${window.__SITE_ID__||''}`,location.origin).href,manifest=new URL('/manifest.webmanifest',location.origin).href;relatedInstalled=apps.some(app=>app.platform==='webapp'&&((app.id&&new URL(app.id,location.origin).href===id)||(app.url&&new URL(app.url,location.origin).href===manifest)));}catch{}
  }
  // beforeinstallprompt is positive evidence that Chromium considers the PWA installable.
  browserInstalled=installed||(!promptEvent&&relatedInstalled);
  detectionComplete=true;sync();return browserInstalled;
 })();
 try{return await detectionPromise;}finally{detectionPromise=null;}
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;installed=false;browserInstalled=false;detectionComplete=true;sync();show();});
window.addEventListener('appinstalled',()=>{rememberInstalled();installHandoff=!standalone();browserInstalled=true;promptEvent=null;sync();notifyInstallState();status(document.querySelector('.app-setup [data-app-status]'),'Installed. Open the store from your home screen.');});
function showIphoneInstallGuide(target){
 let card=document.getElementById('iphoneInstallGuide');
 if(!card){
  card=document.createElement('section');card.id='iphoneInstallGuide';card.className='iphone-install-guide';card.setAttribute('aria-labelledby','iphoneInstallTitle');
  card.innerHTML='<div class="iphone-install-head"><img src="/pwa/icon-192.png" alt="" width="44" height="44"><h2 id="iphoneInstallTitle">Install this store</h2><button type="button" data-iphone-close aria-label="Close install help">×</button></div><ol><li>Tap Safari’s <strong>Share</strong> button.</li><li>Choose <strong>Add to Home Screen</strong>. If it is missing, use <strong>Edit Actions</strong>.</li><li>Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</li></ol><p>No Share icon? Open Safari’s page menu, then choose <strong>Share</strong>.</p><p>Opened in WhatsApp, Instagram or Facebook? Open this page in Safari first.</p><button type="button" data-iphone-copy>Copy store link</button><p data-iphone-result role="status"></p>';
  document.body.append(card);card.querySelector('[data-iphone-close]').onclick=()=>{card.remove();notifyInstallState();};card.querySelector('[data-iphone-copy]').onclick=async()=>{const out=card.querySelector('[data-iphone-result]');try{await navigator.clipboard.writeText(location.origin+'/');out.textContent='Store link copied. Paste it into Safari.';}catch{out.textContent='Open this address in Safari: '+location.origin+'/';}};
 }
 window.SitePopup?.closeSearch();status(target,'Follow the Safari steps shown on screen.');
}
function showIosInstallGuide(target){
 if(iphone)return showIphoneInstallGuide(target);
 let dialog=document.getElementById('iosInstallGuide');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='iosInstallGuide';dialog.addEventListener('close',notifyInstallState);dialog.className='ios-install-guide';dialog.setAttribute('aria-labelledby','iosInstallTitle');
  dialog.innerHTML='<div class="ios-install-head"><h2 id="iosInstallTitle">Install on iPhone or iPad</h2><button type="button" data-ios-close aria-label="Close install help">×</button></div><div class="ios-install-body"><p><strong>Apple requires this step in Safari.</strong> A website cannot open the iPhone install prompt automatically.</p><ol><li>If this page was opened from WhatsApp, Instagram, Facebook or another app, tap that browser’s menu and choose <strong>Open in Safari</strong>.</li><li>In Safari, tap the <strong>Share</strong> button.</li><li>Choose <strong>Add to Home Screen</strong>. If it is missing, choose <strong>Edit Actions</strong> and add it.</li><li>Turn on <strong>Open as Web App</strong>, then tap <strong>Add</strong>.</li></ol><div class="ios-install-actions"><button type="button" data-ios-copy>Copy store link</button><button type="button" data-ios-share>Share store</button></div><p data-ios-result role="status"></p></div>';
  document.body.append(dialog);const close=()=>dialog.close();dialog.querySelector('[data-ios-close]').onclick=close;dialog.addEventListener('click',event=>{if(event.target===dialog)close()});
  dialog.querySelector('[data-ios-copy]').onclick=async()=>{const out=dialog.querySelector('[data-ios-result]');try{await navigator.clipboard.writeText(location.origin+'/');out.textContent='Store link copied. Paste it into Safari.';}catch{out.textContent='Copy this address and open it in Safari: '+location.origin+'/';}};
  const share=dialog.querySelector('[data-ios-share]');if(!navigator.share)share.hidden=true;else share.onclick=async()=>{try{await navigator.share({title:document.title,url:location.origin+'/'});}catch{}};
 }
 window.SitePopup?.closeSearch();dialog.showModal();dialog.querySelector('[data-ios-close]').focus({preventScroll:true});status(target,'Follow the Safari steps shown on screen.');
}
async function install(target){if(busy||pushBusy()||appMode()||installed||browserInstalled)return;document.querySelector('#storePushPrompt')?.remove();if(ios&&!appMode()){showIosInstallGuide(target);return;}const e=promptEvent;if(!e){status(target,instructions());return;}promptEvent=null;busy=true;hide();notifyInstallState();try{const result=await e.prompt();const choice=result?.outcome?result:await e.userChoice;if(choice?.outcome==='accepted'){rememberInstalled();installHandoff=!standalone();sync();status(target,'Installed. Open the store from your home screen.');}else{dismissToday();status(target,'Installation cancelled. You can still install from your browser menu.');}}catch{status(target,instructions());}finally{busy=false;show();}}
const checkoutOpen=()=>/^\/payment-return(?:\.html)?(?:\/|$)/.test(location.pathname)||!!document.querySelector('#directCheckoutModal.open');
function waitForUpdate(reg,worker){return new Promise(resolve=>{let timer;const finish=w=>{clearTimeout(timer);worker.removeEventListener('statechange',check);resolve(w);};const check=()=>{if(reg.waiting||['installed','activating','activated','redundant'].includes(worker.state))finish(reg.waiting);};timer=setTimeout(()=>finish(null),18000);worker.addEventListener('statechange',check);check();});}
function applyUpdate(sw,worker){return new Promise(resolve=>{const old=sw.controller;let timer;const finish=ok=>{clearTimeout(timer);sw.removeEventListener('controllerchange',changed);resolve(ok);};const changed=()=>{if(sw.controller&&sw.controller!==old)finish(true);};timer=setTimeout(()=>finish(false),18000);sw.addEventListener('controllerchange',changed);try{worker.postMessage('ACTIVATE_UPDATE');}catch{finish(false);}});}
async function update(target,button){if(navigator.onLine===false||window.StoreOffline?.offline()){status(target,'Connect to the internet to check for updates.');return;}if(checkoutOpen()){status(target,'Finish or close checkout before updating the app.');return;}if(button)button.disabled=true;status(target,'Checking for updates…');try{if(!isSecureContext||!('serviceWorker' in navigator)){status(target,'App updates require HTTPS and service worker support.');return;}const sw=navigator.serviceWorker,reg=await (registration||sw.getRegistration('/'));if(!reg){status(target,'The app worker is not available yet. Reopen the store and try again.');return;}if(!reg.waiting)await reg.update();const worker=reg.waiting||(reg.installing?await waitForUpdate(reg,reg.installing):null);if(!worker){status(target,reg.installing?'The update is still downloading. Please try again.':'No update is waiting.');return;}if(checkoutOpen()){status(target,'Finish or close checkout before updating the app.');return;}status(target,'Applying update…');if(!await applyUpdate(sw,worker)){status(target,'The update could not take control. Reopen the app and try again.');return;}if(!checkoutOpen())location.reload();else status(target,'Update applied. Finish checkout before reloading.');}catch{status(target,'Could not update. Check your connection and try again.');}finally{if(button)button.disabled=false;}}
function init(){
 const revealUninstall=()=>{if(location.pathname==='/app'&&location.hash==='#uninstall'){const help=document.getElementById('uninstall');if(help){help.open=true;help.scrollIntoView({block:'start'});}}};
 revealUninstall();window.addEventListener('hashchange',revealUninstall);
 toast=document.createElement('aside');toast.className='store-install-toast';toast.setAttribute('aria-label','Install this store app');toast.innerHTML='<div><strong>Install this store app</strong><p role="status">Open this store from your home screen.</p></div><button type="button" data-install>Install App</button><button type="button" data-dismiss aria-label="Dismiss install suggestion for today">&#215;</button>';toast.hidden=true;document.body.append(toast);
 const footer=document.querySelector('.store-footer');
 if(footer&&typeof IntersectionObserver==='function')new IntersectionObserver(entries=>{footerVisible=entries.some(entry=>entry.isIntersecting);if(footerVisible)hide();else show();},{threshold:.01}).observe(footer);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{toastReady=true;toast.dataset.positioned='true';revisit();}));
 toast.querySelector('[data-dismiss]').addEventListener('click',dismissToday);toast.querySelector('[data-install]').addEventListener('click',()=>install(toast.querySelector('p')));
 const dialog=document.getElementById('store-app-menu'),menu=document.querySelector('[data-app-menu]');
 const resetDestination=()=>{if(!dialog)return;dialog.removeAttribute('data-menu-navigating');dialog.querySelector('[data-menu-destination]')?.removeAttribute('data-menu-destination');};
 dialog?.addEventListener('click',e=>{const link=e.target.closest?.('.app-menu-group > a[href]');if(!link||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;resetDestination();dialog.dataset.menuNavigating='';link.dataset.menuDestination='';});
 dialog?.addEventListener('close',resetDestination);window.addEventListener('pageshow',resetDestination);

 const cart=()=>{const chip=dialog?.querySelector('[data-app-cart]'),value=document.getElementById('cartCount')?.textContent.trim();if(chip){chip.hidden=!/^\d+$/.test(value||'')||Number(value)<=0;chip.textContent=chip.hidden?'':value;}};
 menu?.addEventListener('click',()=>{if(dialog?.open)return;cart();window.SitePopup?.closeSearch();dialog?.showModal?.();menu.setAttribute('aria-expanded',String(!!dialog?.open));});dialog?.querySelector('[data-app-menu-close]')?.addEventListener('click',()=>dialog.close());dialog?.addEventListener('close',()=>{menu?.setAttribute('aria-expanded','false');menu?.focus();});dialog?.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();});
 if(iphone&&setup()){
  const standard=document.querySelector('[data-standard-app-actions]'),iphoneUpdate=document.querySelector('[data-iphone-app-update]');
  if(standard)standard.hidden=true;if(iphoneUpdate)iphoneUpdate.hidden=false;
  document.querySelector('[data-ios-copy-setup]')?.addEventListener('click',async event=>{const out=document.querySelector('.app-setup [data-app-status]'),url=location.origin+'/app';try{await navigator.clipboard.writeText(url);status(out,'Setup link copied. Open it in Safari.');}catch{status(out,'Open this address in Safari: '+url);}});
 }
 const appPanel=document.querySelector('.app-setup');appPanel?.querySelector('[data-app-install]')?.addEventListener('click',()=>install(appPanel.querySelector('[data-app-status]')));document.querySelectorAll('[data-app-update]').forEach(b=>b.addEventListener('click',()=>update(b.closest('.app-menu-group,.app-setup-card')?.querySelector('[data-app-status]'),b)));
 if(location.hash==='#uninstall'){const help=document.getElementById('uninstall');if(help)help.open=true;}
 document.addEventListener('click',async e=>{const brand=e.target.closest?.('a.brand,a.contact-brand');if(!brand||(!promptEvent&&!installed&&!browserInstalled)||appMode()||!isSecureContext||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();hide();await detect();if(installed||browserInstalled||appMode()){location.assign('/app?check=1');return;}show(true);});
 window.addEventListener('storage',e=>{if(e.key===key()&&dismissed())hide();});
 const revisit=async()=>{if(!toastReady)return;sync();if(!isSecureContext){detectionComplete=true;sync();show();return;}await detect();show();};document.addEventListener('visibilitychange',()=>{if(!document.hidden)revisit();});window.addEventListener('pageshow',revisit);window.addEventListener('online',revisit);window.addEventListener('offline',()=>show());mode.addEventListener?.('change',sync);full.addEventListener?.('change',sync);
 if('serviceWorker' in navigator&&isSecureContext)registration=navigator.serviceWorker.register('/store-sw.js').catch(()=>null);
 revisit();if(setup()&&new URLSearchParams(location.search).get('check')==='1')status(appPanel?.querySelector('[data-app-status]'),'Select Check for updates to check and apply the latest version.');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
