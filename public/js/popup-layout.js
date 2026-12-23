(() => {
  'use strict';
  if (window.SitePopup) return;

  const installedStandalone = window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const iphone = /\biPhone\b/i.test(navigator.userAgent);
  document.documentElement.classList.toggle('site-installed-standalone', installedStandalone);
  document.documentElement.classList.toggle('site-iphone', iphone);
  if (installedStandalone) {
    const stopMultiTouchZoom = event => {
      const productViewer = event.target instanceof Element && event.target.closest('.pd-lightbox');
      if (!productViewer && ((event.touches && event.touches.length > 1) || event.type.startsWith('gesture'))) event.preventDefault();
    };
    document.addEventListener('touchmove', stopMultiTouchZoom, {passive:false});
    document.addEventListener('gesturestart', stopMultiTouchZoom, {passive:false});
    document.addEventListener('gesturechange', stopMultiTouchZoom, {passive:false});
  }
  const stack = [], blocked = new Map();
  const candidates = 'a[href],button,input,select,textarea,[tabindex],[contenteditable="true"]';
  const live = node => node?.isConnected && node.getClientRects().length && !node.closest('[inert]');
  const focus = node => { if (live(node)) node.focus({preventScroll:true}); };
  const top = () => stack.at(-1);
  function fitViewport() {
    const view=window.visualViewport;
    if (!view || view.scale !== 1) return;
    const style=document.documentElement.style;
    style.setProperty('--site-view-height', Math.round(view.height)+'px');
    style.setProperty('--site-view-top', Math.round(view.offsetTop)+'px');
  }
  window.visualViewport?.addEventListener('resize', fitViewport, {passive:true});
  window.visualViewport?.addEventListener('scroll', fitViewport, {passive:true});
  window.addEventListener('resize', fitViewport, {passive:true});
  fitViewport();
  function sync() {
    for (const [node, inert] of blocked) node.inert = inert;
    blocked.clear();
    const entry = top(), active = entry && !entry.suspended;
    document.body.classList.toggle('site-popup-locked', !!active);
    if (!active) return;
    // Leave live notifications available to assistive technology.
    for (const node of document.body.children) {
      if (node === entry.root || node.contains(entry.root) || node.matches('script,style,link,.shop-toast,.admin-toast')) continue;
      blocked.set(node, node.inert);
      node.inert = true;
    }
  }
  function closeSearch() {
    document.querySelectorAll('#searchOverlayV3[data-open="true"]').forEach(node => node.dispatchEvent(new Event('site:close-search')));
  }
  function open(root, dismiss, {opener=document.activeElement, focusTarget} = {}) {
    if (!root) return;
    closeSearch();
    const entry = stack.find(item => item.root === root);
    if (entry) { entry.dismiss = dismiss; entry.focusTarget = focusTarget; }
    else stack.push({root,dismiss,opener,focusTarget});
    sync();
    if (top()?.root === root) focus(focusTarget || root.querySelector('[data-popup-close],.close') || root);
  }
  function release(root, {restore=true} = {}) {
    const index = stack.findIndex(entry => entry.root === root);
    if (index < 0) return;
    const wasTop = index === stack.length - 1;
    const [entry] = stack.splice(index, 1);
    sync();
    if (restore && wasTop) {
      if (live(entry.opener)) focus(entry.opener);
      else if (top()) focus(top().focusTarget || top().root.querySelector('[data-popup-close],.close'));
    }
  }
  function suspend(root, suspended) {
    const entry = stack.find(item => item.root === root);
    if (!entry || entry.suspended === suspended) return;
    entry.suspended = suspended;
    root.classList.toggle('site-popup-provider', suspended);
    root.inert = suspended;
    sync();
  }
  function managedEvent(entry) {
    const nativeModal = document.querySelector('dialog:modal');
    return entry && !entry.suspended && (!nativeModal || entry.root.contains(nativeModal));
  }
  document.addEventListener('keydown', event => {
    const entry = top();
    if (!managedEvent(entry)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      entry.dismiss?.();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(entry.root.querySelectorAll(candidates)).filter(node => node.tabIndex >= 0 && !node.matches(':disabled') && live(node));
    const index = items.indexOf(document.activeElement);
    if (index < 0 || (event.shiftKey ? index === 0 : index === items.length - 1)) {
      event.preventDefault();
      focus((event.shiftKey ? items.at(-1) : items[0]) || entry.root);
    }
  }, true);
  window.SitePopup = {open, release, suspend, closeSearch};
})();
