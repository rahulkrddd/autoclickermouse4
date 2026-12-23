(()=>{
'use strict';
const root=document.querySelector('#heroStudio');if(!root||root.dataset.hsLaptop)return;
const $=s=>root.querySelector(s),desktop=matchMedia('(min-width:1024px)');
const inspector=$('[data-hs-inspector]'),workspace=$('[data-hs-workspace]');if(!inspector||!workspace)return;
root.dataset.hsLaptop='true';
const action=a=>$(`[data-hs-action="${a}"]`),selected=()=> $('[data-hs-select][aria-pressed="true"]')?.dataset.hsSelect||'';
const editable='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
const shortcuts=el('div','hs-laptop-shortcuts');shortcuts.innerHTML='<span><kbd>Esc</kbd> Deselect</span><span><kbd>Del</kbd> Remove selected block</span><span>Changes stay in the draft until you publish.</span>';workspace.append(shortcuts);
// Keep the preview exclusively owned by the original Hero renderer.
let tab='Content',previousSelection=null,originalChildren=[];
function decorateInspector(){
 if(!desktop.matches||!inspector.firstElementChild||inspector.querySelector('.hs-laptop-tabs'))return;
 const id=selected(),isBlock=!!id;
 if(id!==previousSelection){tab=isBlock?'Content':'Style';previousSelection=id;}
 const tabs=el('div','hs-laptop-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Inspector settings');
 const panels={},items={},names=isBlock?['Content','Style','Layout']:['Style','Layout'];
 for(const name of names){const key=name.toLowerCase(),button=el('button','',name),panel=el('div','hs-laptop-inspector-panel');button.type='button';button.id='hs-laptop-tab-'+key;button.setAttribute('role','tab');button.setAttribute('aria-controls','hs-laptop-panel-'+key);panel.id='hs-laptop-panel-'+key;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);tabs.append(button);items[name]=button;panels[name]=panel;}
 function select(name,focus=false){tab=name;for(const k of names){const active=k===name;items[k].setAttribute('aria-selected',String(active));items[k].tabIndex=active?0:-1;panels[k].hidden=!active;}if(focus)items[name].focus();}
 names.forEach((name,i)=>{items[name].addEventListener('click',e=>{e.stopPropagation();select(name);});items[name].addEventListener('keydown',e=>{const n=e.key==='Home'?0:e.key==='End'?names.length-1:e.key==='ArrowRight'?(i+1)%names.length:e.key==='ArrowLeft'?(i+names.length-1)%names.length:-1;if(n<0)return;e.preventDefault();select(names[n],true);});});
 originalChildren=[...inspector.children];const [title,...children]=originalChildren,actions=el('div','hs-laptop-block-actions');
 for(const node of children){
  if(!isBlock){panels[node.matches('details')?'Layout':'Style'].append(node);continue;}
  if(node.querySelector('[data-hs-action="remove"]')){actions.append(node);continue;}
  if(node.matches('details')){node.open=true;panels.Style.append(node);continue;}
  if(node.querySelector('[data-hs-field^="layout."], [data-hs-action="up"], [data-hs-action="inherit"]')){panels.Layout.append(node);continue;}
  panels.Content.append(node);
 }
 inspector.append(title,tabs,...names.map(k=>panels[k]));if(actions.childElementCount)inspector.append(actions);
 select(names.includes(tab)?tab:names[0]);
}
new MutationObserver(decorateInspector).observe(inspector,{childList:true});
desktop.addEventListener('change',()=>{if(desktop.matches)decorateInspector();else if(inspector.querySelector('.hs-laptop-tabs')){inspector.replaceChildren(...originalChildren);originalChildren=[];}});
root.addEventListener('click',e=>{
 if(e.pointerType==='touch'||e.target.closest(`${editable},[data-hs-drag]`))return;
 const item=e.target.closest('[data-hs-select],[data-hs-block]');if(!item)return;
 const id=item.dataset.hsSelect||item.dataset.hsBlock;if(selected()!==id||document.activeElement?.closest(editable))return;
 [...root.querySelectorAll(item.dataset.hsBlock?'[data-hs-canvas] [data-hs-block]':'[data-hs-select]')].find(n=>(n.dataset.hsBlock||n.dataset.hsSelect)===id)?.focus({preventScroll:true});
});
root.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||!['Escape','Delete'].includes(e.key)||e.target.closest(editable))return;
 const id=selected(),item=e.target.closest('[data-hs-select],[data-hs-block]');if(!id||!item||(item.dataset.hsSelect||item.dataset.hsBlock)!==id)return;
 const control=e.key==='Escape'?action('hero'):action('remove');if(!control||control.disabled)return;
 e.preventDefault();control.click();action('hero')?.focus({preventScroll:true});
 const status=$('[data-hs-status]');if(e.key==='Delete'&&!selected()&&status){status.dataset.error='false';status.textContent='Block removed from the draft. Use Undo to restore it.';}
});
decorateInspector();
})();
