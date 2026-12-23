(()=>{
'use strict';
const S=window.StoreSocial;
const open=new Map();let currentSite;
const accounts={'Store controls':['toggle-on','Store availability and customer-facing features'],'Business configuration':['building','Store identity, contact information and seller details'],'Registration and tax calculation':['file-invoice','Country-aware tax identity and calculation settings'],'Store date and time':['clock','Timezone and formats for this store'],'Payment gateway tools':['credit-card','Choose the gateways available to this store'],'Checkout options':['cart-shopping','Manage checkout fields'],'Invoice settings':['file-invoice','Document type, tax and issue preferences'],'Social Media':['link','Manage the links shown on Contact Us']};
const make=(tag,cls,text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;return n;};
function enhance(card,name,head=card.querySelector(':scope > .settings-card-head')){
 if(!accounts[name]||card.dataset.settingsAccordion)return;
 const id='settings-panel-'+name.toLowerCase().replace(/[^a-z]+/g,'-');const panel=make('div','setting-accordion-panel'),btn=make('button','setting-accordion-toggle');const notes=head?.querySelector('small')?.textContent||accounts[name][1];
 if(head)head.remove();while(card.firstChild)panel.append(card.firstChild);panel.id=id;
 btn.type='button';btn.setAttribute('aria-controls',id);const icon=make('span','setting-icon');icon.append(S.icon(accounts[name][0]));const copy=make('span','setting-heading');copy.append(make('strong','',name),make('small','',notes));btn.append(icon,copy,make('span','setting-chevron',''));
 const set=v=>{panel.hidden=!v;btn.setAttribute('aria-expanded',String(v));open.set(name,v);};btn.addEventListener('click',()=>set(panel.hidden));panel.addEventListener('invalid',()=>set(true),true);panel.addEventListener('setting-open',()=>set(true));const save=make('div','settings-section-save');save.innerHTML=`<span class="settings-section-status" aria-live="polite">No unsaved changes</span><button type="button" class="pill primary settings-section-save-button" disabled>Save ${name}</button>`;panel.append(save);
 card.dataset.settingsAccordion=name;card.classList.add('setting-accordion');card.append(btn,panel);set(open.get(name)??false);
}
function field(name,value,max,type='url'){const l=make('label','social-config-field'),title=make('span','social-config-label',name),i=make('input','');i.type=type;i.maxLength=max;i.value=typeof value==='string'?value:'';i.placeholder=type==='url'?'https://':'e.g. Community';l.append(title,i);return [l,i,title];}
function mount(form,settings){if(!form)return;const id=window.__SITE_ID__;if(currentSite!==id){open.clear();currentSite=id;}
 let nodes=[...form.querySelectorAll('.settings-card')];const titles=c=>c.querySelector(':scope > .settings-card-head span')?.textContent||c.querySelector(':scope > .settings-card-head')?.textContent?.trim();
 const business=nodes.find(c=>titles(c)==='Business configuration');
 if(business&&!form.querySelector('#store-social')){
  const data=settings.storeSocialLinks||{},box=make('section','settings-card social-settings');box.id='store-social';business.after(box);
  const [logo,inp]=field('Store logo URL (optional)',settings.storeLogoUrl,600);inp.id='set_storeLogoUrl';business.append(logo);
  box.append(make('p','social-config-note','Add HTTPS profile links. Clear a field and save to remove it from this store’s Contact Us page.'));const grid=make('div','social-config-grid');box.append(grid);
  for(const [key,[name]] of Object.entries(S.platforms)){const [l,i,t]=field(name,data[key],600);i.dataset.socialKey=key;t.prepend(S.icon(key));grid.append(l);}
  const rowHead=make('div','social-config-actions'),add=make('button','social-config-btn','Add another platform'),list=make('div','social-config-list');add.type='button';rowHead.append(make('strong','','Other'),add);box.append(rowHead,list);
  const refresh=()=>{add.disabled=list.children.length>=8;};const row=(value={})=>{const div=make('div','social-config-row'),[n,ni]=field('Platform name',value.label,50,'text'),[u,ui]=field('Profile URL',value.url,600),rm=make('button','social-config-btn','Remove');ni.dataset.customName='';ui.dataset.customUrl='';rm.type='button';rm.addEventListener('click',()=>{div.remove();refresh();add.focus();list.dispatchEvent(new Event('input',{bubbles:true}));});div.append(n,u,rm);list.append(div);return ni;};
  if(Array.isArray(data.custom))data.custom.slice(0,8).forEach(v=>row(v||{}));add.addEventListener('click',()=>{if(!add.disabled){row().focus();refresh();}});refresh();enhance(box,'Social Media');
 }
 nodes.forEach(card=>enhance(card,titles(card)));
}
function values(form){const out={},logo=form.querySelector('#set_storeLogoUrl'),social=form.querySelector('#store-social');if(logo){const raw=logo.value.trim();if(raw&&!S.url(raw)){logo.closest('.setting-accordion-panel')?.dispatchEvent(new Event('setting-open'));throw Error('Enter a valid HTTPS logo URL.');}out.storeLogoUrl=raw;}
 if(social){const v=Object.fromEntries([...social.querySelectorAll('[data-social-key]')].map(x=>[x.dataset.socialKey,x.value]));v.custom=[...social.querySelectorAll('.social-config-row')].map(row=>({label:row.querySelector('[data-custom-name]').value,url:row.querySelector('[data-custom-url]').value}));try{out.storeSocialLinks=S.normalize(v);}catch(err){social.querySelector('.setting-accordion-panel').dispatchEvent(new Event('setting-open'));throw err;}}return out;}
window.SettingsCards={mount,values};
})();
