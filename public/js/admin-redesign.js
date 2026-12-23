(()=>{
'use strict';
const form=document.querySelector('#redesignSectionForm'),list=document.querySelector('#redesignSectionList'),status=document.querySelector('#redesignSectionStatus');if(!form)return;
const f=form.elements,esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalized=d=>window.HomepageDesign.normalize(d||{});
const templateNames=['Minimal Announcement','Festive Offer Strip','Shipping Notice','Coupon Bar','Free Gift Spotlight','Benefits Bar','Limited-Time Offer','Shop by Category','Image + Text','Seasonal Photo Banner'];
const kinds=['minimal','festive','shipping','coupon','gift','benefits','countdown','categories','image-text','seasonal'];
const examples=[['Free gift on orders above ₹999','A little something for you'],['Festive gifting starts here','Discover thoughtful gifts'],['Free shipping above ₹799','Delivery across India'],['10% off your first order','Use WELCOME10 at checkout'],['A little gift for you','Get a surprise on orders above ₹999'],['Why shop with us','Fast delivery · Unique gifts · Secure payment'],['Weekend gift sale','Limited-time savings'],['Shop by category','Explore DIY Kits, Home Décor and Gift Boxes'],['Make every moment special','Thoughtful gifts for every occasion'],['Gifts for every celebration','Birthdays, anniversaries and festivals']];
const themes={default:['#fce8f0','#351e2c','#f3bfd2'],rose:['#f8dce7','#5a1939','#bd507c'],midnight:['#142338','#ffe1a0','#3e5171'],botanical:['#dfeadd','#264b36','#a6c7ac'],pop:['#eadfff','#34215d','#a5a0f5']};
let current=null,busy=false;
const field=k=>f.namedItem(k),value=k=>field(k)?.type==='checkbox'?field(k).checked:field(k)?.value;
const keys=['kind','theme','title','text','background','color','gradient','gradientEnd','angle','align','height','border','radius','button','buttonX','buttonY','mobileButtonX','mobileButtonY','link','image','animation','speed','repeat','mobileAnimation','device','position','start','end','enabled'];
function draft(){return Object.fromEntries(keys.map(k=>[k,value(k)]));}
function setFields(item){for(const k of keys){const e=field(k);if(!e||item[k]===undefined)continue;if(e.type==='checkbox')e.checked=Boolean(item[k]);else e.value=String(item[k]);}updatePreview();}
function updatePreview(){const x=draft();const el=document.querySelector('#sectionLivePreview');if(!el)return;el.innerHTML=window.HomepageSections?.markup({...x,title:x.title||'Your section title',text:x.text||'Your message goes here'})||'';document.querySelectorAll('#sectionTemplatePicks button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.template===x.kind)));}
function chooseTemplate(kind){const i=kinds.indexOf(kind);if(i<0)return;field('kind').value=kind;field('title').value=examples[i][0];field('text').value=examples[i][1];field('button').value=['minimal','festive','gift','countdown','image-text','seasonal'].includes(kind)?'Shop now':'';field('link').value=field('button').value?'/offers':'';field('height').value=i<4?'compact':i<6?'medium':'large';field('align').value=i===8?'left':'center';updatePreview();}
function setTheme(name){if(!themes[name])return;const [bg,fg,end]=themes[name];field('background').value=bg;field('color').value=fg;field('gradientEnd').value=end;field('gradient').checked=name!=='default';updatePreview();}
const picks=document.querySelector('#sectionTemplatePicks');picks.innerHTML=kinds.map((k,i)=>`<button type="button" data-template="${k}" aria-pressed="false"><small>${String(i+1).padStart(2,'0')}</small><br>${esc(templateNames[i])}</button>`).join('');
picks.addEventListener('click',e=>{const b=e.target.closest('[data-template]');if(b)chooseTemplate(b.dataset.template)});
form.addEventListener('input',e=>{if(e.target.name==='theme')setTheme(e.target.value);else if(e.target.name==='kind')chooseTemplate(e.target.value);else{if(['background','color','gradient','gradientEnd','angle'].includes(e.target.name))field('theme').value='custom';updatePreview();}});
form.addEventListener('change',updatePreview);
document.querySelector('#sectionReplay').addEventListener('click',updatePreview);
// Pointer drag on the button updates the actual saved offset, not only the preview DOM.
const dragSurface=document.querySelector('#sectionLivePreview');
let activeDrag=null;
dragSurface.addEventListener('pointerdown',e=>{
 const button=e.target.closest('.home-section-cta');if(!button)return;
 e.preventDefault();const mobile=document.querySelector('.section-editor-preview').dataset.previewDevice==='mobile';
 const xField=field(mobile?'mobileButtonX':'buttonX'),yField=field(mobile?'mobileButtonY':'buttonY');
 activeDrag={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:Number(xField.value)||0,y:Number(yField.value)||0,xField,yField,button,mobile};
 button.classList.add('is-dragging');button.setPointerCapture(e.pointerId);
});
dragSurface.addEventListener('pointermove',e=>{
 if(!activeDrag||activeDrag.id!==e.pointerId)return;
 const d=activeDrag;const scale=d.mobile?1:1;
 d.xField.value=String(Math.round(Math.max(d.mobile?-40:-60,Math.min(d.mobile?40:60,d.x+(e.clientX-d.startX)/scale))));
 d.yField.value=String(Math.round(Math.max(d.mobile?-32:-40,Math.min(d.mobile?32:40,d.y+(e.clientY-d.startY)/scale))));
 d.button.style.left=d.xField.value+'px';d.button.style.top=d.yField.value+'px';
});
function finishDrag(){if(!activeDrag)return;activeDrag.button.classList.remove('is-dragging');activeDrag=null;updatePreview();}
dragSurface.addEventListener('pointerup',finishDrag);dragSurface.addEventListener('pointercancel',finishDrag);

const sectionPreview=document.querySelector('.section-editor-preview');
sectionPreview.dataset.previewDevice='desktop';
sectionPreview.addEventListener('click',e=>{const button=e.target.closest('[data-section-device]');if(!button)return;sectionPreview.dataset.previewDevice=button.dataset.sectionDevice;sectionPreview.querySelectorAll('[data-section-device]').forEach(b=>{const selected=b===button;b.setAttribute('aria-pressed',String(selected));b.classList.toggle('primary',selected);});updatePreview();});
function show(){
 const items=current?.sections||[];
 list.innerHTML=items.length?items.map((x,i)=>`<article class="redesign-section-row">
  <div class="section-row-main"><strong>${esc(x.title)}</strong><p>${esc(x.kind)} · ${x.position==='before'?'Above products':'Below products'} · <span class="section-status ${x.enabled?'':'is-hidden'}">${x.enabled?'Visible':'Hidden'}</span></p></div>
  <div class="section-row-actions"><button type="button" class="pill" data-section-action="edit" data-index="${i}">Edit</button>
   <details class="section-more"><summary aria-label="More actions for ${esc(x.title)}" title="More actions">⋯</summary><div class="section-more-menu">
    <button type="button" data-section-action="toggle" data-index="${i}">${x.enabled?'Hide':'Show'}</button>
    <button type="button" data-section-action="duplicate" data-index="${i}">Duplicate</button>
    <button type="button" data-section-action="up" data-index="${i}">Move up</button>
    <button type="button" data-section-action="down" data-index="${i}">Move down</button>
    <button type="button" data-section-action="remove" data-index="${i}">Remove</button>
   </div></details>
  </div>
 </article>`).join(''):'<p>No custom sections yet.</p>';
 window.setRedesignSections?.(items);
}

async function persist(items){if(busy)return;busy=true;status.textContent='Saving section…';try{const payload=normalized({...current,sections:items});const result=await api('/admin/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({homepageDesign:payload})});current=normalized(result.homepageDesign);show();status.textContent='Section saved and published.';return true;}catch(e){status.textContent=e.message||'Unable to save section.';return false;}finally{busy=false;}}
window.loadAdminRedesign=async()=>{try{const result=await api('/admin/settings');current=normalized(result.homepageDesign||{});show();}catch(e){status.textContent=e.message||'Unable to load sections.';}};
form.addEventListener('submit',async e=>{e.preventDefault();if(!current||busy||!form.reportValidity())return;const items=[...current.sections],index=form.dataset.editIndex==null?-1:Number(form.dataset.editIndex);const item={...draft(),id:index>=0?items[index]?.id:'section-'+Date.now().toString(36)};if(item.link&&!(/^\/(?!\/)[^\s]*$/.test(item.link)||/^https:\/\/[^\s]+$/i.test(item.link))){status.textContent='Use a safe /store-path or https:// link.';return;}if(item.start&&item.end&&item.end<=item.start){status.textContent='End time must be after start time.';return;}if(index>=0&&items[index])items[index]=item;else if(items.length<12)items.push(item);else{status.textContent='Maximum 12 sections.';return;}if(await persist(items)){delete form.dataset.editIndex;form.reset();}});
list.addEventListener('click',async e=>{const b=e.target.closest('[data-section-action]');if(!b||busy||!current)return;const i=Number(b.dataset.index),item=current.sections[i];if(!item)return;const action=b.dataset.sectionAction;if(action==='edit'){form.dataset.editIndex=String(i);setFields(item);form.scrollIntoView({block:'start',behavior:'smooth'});return;}if(action==='remove'&&!confirm('Remove this section?'))return;const items=[...current.sections];if(action==='remove')items.splice(i,1);else if(action==='toggle')items[i]={...item,enabled:!item.enabled};else if(action==='duplicate'){if(items.length>=12){status.textContent='Maximum 12 sections.';return;}items.splice(i+1,0,{...item,id:'section-'+Date.now().toString(36),title:item.title+' copy'});}else if(action==='up'&&i>0)[items[i-1],items[i]]=[items[i],items[i-1]];else if(action==='down'&&i<items.length-1)[items[i],items[i+1]]=[items[i+1],items[i]];else return;await persist(items);});
form.addEventListener('reset',()=>{delete form.dataset.editIndex;setTimeout(()=>{chooseTemplate('minimal');setTheme('default');},0);});
chooseTemplate('minimal');setTheme('default');
})();
// Presentation-only overflow menu management for existing section actions.
document.addEventListener('click',event=>{
 const menu=event.target.closest('#redesignSectionList .section-more');
 document.querySelectorAll('#redesignSectionList .section-more[open]').forEach(el=>{
  if(el!==menu || event.target.closest('[data-section-action]'))el.open=false;
 });
});
