(()=>{
'use strict';
const root=document.querySelector('#homepage'),form=root.querySelector('form'),frame=root.querySelector('[data-preview-frame]'),stage=root.querySelector('.he-stage'),viewport=root.querySelector('.he-viewport'),status=root.querySelector('.he-status'),save=root.querySelector('[type=submit]');
const flags={price:'Price',oldPrice:'Original price',discount:'Discount',badge:'Product badge',description:'Short description',stock:'In-stock label',wishlist:'Wishlist',add:'Add to Cart',buy:'Buy Now',alignCards:'Align prices and buttons'};
const groups={stock:{stockColor:['Background color','#e8fbf2'],stockText:['Text color','#007a63']},card:{card:['Background','#fff8fb'],text:['Text','#351e2c'],cardBorder:['Border','#eadbe3'],priceColor:['Price','#351e2c'],badgeColor:['Badge background','#f5e6ee'],badgeText:['Badge text','#351e2c'],discountColor:['Discount background','#c44f7a'],discountText:['Discount text','#ffffff']},add:{addColor:['Background','#fff7fa'],addText:['Text','#351e2c'],addBorder:['Border','#eadbe3']},buy:{buyColor:['Background','#a63564'],buyText:['Text','#ffffff'],buyBorder:['Border','#a63564']}};
const colors=Object.assign({},...Object.values(groups)),numbers=['desktop','mobile','gap','radius','addRadius','buyRadius'],choices=['mode','ratio','fit','badgeWidth'];
const {defaults,normalize,surfaces,directions}=HomepageDesign;
const themes={
 default:{name:'Store default',caption:'Original storefront palette',swatch:['#ffffff','#c44f7a','#ffd814'],design:{}},
 rose:{name:'Rose Boutique',caption:'Blush gradients and soft corners',swatch:['#fff1f7','#a12760','#69204e'],design:{card:'#fff1f7',text:'#53203c',priceColor:'#8a2457',cardBorder:'#eac5d8',badgeColor:'#9d2d60',badgeText:'#ffffff',discountColor:'#85204e',discountText:'#ffffff',addColor:'#fff8fb',addText:'#752249',addBorder:'#b45482',buyColor:'#a12760',buyText:'#ffffff',buyBorder:'#a12760',radius:22,addRadius:18,buyRadius:18,ratio:'1 / 1',fit:'contain',gradients:{card:{end:'#f4dce9',angle:135},buy:{end:'#69204e',angle:135}}}},
 midnight:{name:'Midnight Luxe',caption:'Deep navy and warm gold',swatch:['#18213b','#e2ba6e','#253554'],design:{card:'#18213b',text:'#fff6e3',priceColor:'#f5d490',cardBorder:'#526282',badgeColor:'#e2ba6e',badgeText:'#201c2b',discountColor:'#75445e',discountText:'#ffffff',addColor:'#253554',addText:'#fff6e3',addBorder:'#c7a86c',buyColor:'#e2ba6e',buyText:'#251c18',buyBorder:'#e2ba6e',radius:6,addRadius:5,buyRadius:5,ratio:'3 / 4',fit:'contain',badgeWidth:'compact',gradients:{card:{end:'#253554',angle:180},buy:{end:'#f6dd9e',angle:90}}}},
 botanical:{name:'Botanical Studio',caption:'Sage tones and airy landscape cards',swatch:['#edf4e8','#30634d','#b7cba8'],design:{card:'#edf4e8',text:'#203d31',priceColor:'#27563e',cardBorder:'#b7cba8',badgeColor:'#c9dfbf',badgeText:'#203d31',discountColor:'#426b37',discountText:'#ffffff',addColor:'#f9fcf6',addText:'#28533e',addBorder:'#789d79',buyColor:'#30634d',buyText:'#ffffff',buyBorder:'#30634d',radius:14,addRadius:8,buyRadius:8,gap:20,ratio:'4 / 3',fit:'contain',badgeWidth:'compact'}},
 pop:{name:'Color Pop',caption:'Lilac cards and punchy blue buttons',swatch:['#f0e9ff','#3e2ab2','#ffb54d'],design:{card:'#f0e9ff',text:'#2b175a',priceColor:'#4b2597',cardBorder:'#9874e0',badgeColor:'#3e2ab2',badgeText:'#ffffff',discountColor:'#ffb54d',discountText:'#382300',addColor:'#ffffff',addText:'#3e2ab2',addBorder:'#6a48cf',buyColor:'#3e2ab2',buyText:'#ffffff',buyBorder:'#3e2ab2',radius:26,addRadius:22,buyRadius:22,gap:12,ratio:'1 / 1',fit:'cover',gradients:{buy:{end:'#5d23a3',angle:45},badge:{end:'#5d23a3',angle:90}}}}
};
const mini=root.querySelector('[data-mini-frame]'),miniBox=root.querySelector('.he-mini');
const narrow=matchMedia('(max-width:800px)');
let context='card',settingsScroll=0,previewScroll=0;
const contextNames={grid:'Product grid',card:'Product card',buy:'Buy Now',add:'Add to Cart',stock:'In-stock label',badge:'Product badge',discount:'Discount badge',price:'Price',photo:'Product photo',wishlist:'Wishlist',description:'Description'};
const el=k=>form.elements.namedItem(k);let savedSections=[];window.setRedesignSections=(items)=>{savedSections=items;};let overrides={},preset='default',dirty=false,ready=false,saving=false,device=matchMedia('(max-width:800px)').matches?'mobile':'desktop';
root.querySelector('[data-presets]').innerHTML=Object.entries(themes).map(([k,t])=>`<button type="button" class="he-preset" data-preset="${k}" aria-pressed="false"><span class="he-swatches" aria-hidden="true">${t.swatch.map(c=>`<i style="background:${c}"></i>`).join('')}</span><strong>${t.name}</strong><small>${t.caption}</small></button>`).join('');
for(const [k,min,max] of [['desktop',2,8],['mobile',1,3]])for(let n=min;n<=max;n++)el(k).add(new Option(String(n),String(n)));
root.querySelector('[data-flags]').innerHTML=Object.entries(flags).filter(([k])=>k!=='alignCards').map(([k,label])=>`<label>${label}<input type="checkbox" name="${k}"></label>`).join('');
root.querySelector('[data-align]').innerHTML='<label>Align prices and buttons <input type="checkbox" name="alignCards"></label>';
const gradientNames={card:'Card',badge:'Product badge',discount:'Discount badge',add:'Add to Cart',buy:'Buy Now'};
const colorRow=(k,label)=>`<div class="he-color-row"><label for="he-${k}">${label}</label><input id="he-${k}" type="color" name="${k}"><button type="button" class="he-theme" data-theme="${k}" aria-label="Reset ${label} to theme">Theme</button></div>`;
const surfaceKeys=new Set(Object.values(surfaces));
for(const [group,fields] of Object.entries(groups)){
 root.querySelector(`[data-colors="${group}"]`).innerHTML=Object.entries(fields).filter(([k])=>!surfaceKeys.has(k)&&(group!=='card'||!['badgeText','discountText'].includes(k))).map(([k,[label]])=>colorRow(k,label)).join('');
}
for(const group of ['badge','discount']){
 const k=group+'Text';root.querySelector(`[data-colors="${group}"]`).innerHTML=colorRow(k,colors[k][0]);
}
const gradientPresets=[['Soft',.48,135],['Rich',-.25,135],['Deep',-.52,90]];
const arrows=['↑','↗','→','↘','↓','↙','←','↖'];
const shade=(hex,delta)=>'#'+[1,3,5].map(i=>{const n=parseInt(hex.slice(i,i+2),16);return Math.round(n+((delta<0?0:255)-n)*Math.abs(delta)).toString(16).padStart(2,'0');}).join('');
const gradientCss=(start,end,angle)=>`linear-gradient(${angle}deg, ${start}, ${end})`;
for(const [surface,label] of Object.entries(gradientNames)){
 const key=surfaces[surface];
 root.querySelector(`[data-gradients="${surface}"]`).innerHTML=`<div class="he-gradient"><div class="he-mode-row" role="group" aria-label="${label} background">${['Theme','Solid','Gradient'].map(mode=>`<button type="button" class="he-button" data-surface="${surface}" data-style-mode="${mode.toLowerCase()}" aria-pressed="false">${mode}</button>`).join('')}</div><input type="checkbox" name="gradient_${surface}" hidden tabindex="-1"><div data-solid="${surface}" hidden>${colorRow(key,'Background color')}</div><div data-gradient-options="${surface}" hidden><div class="he-gradient-current" data-gradient-current="${surface}" aria-hidden="true"></div><div class="he-gradient-presets" role="group" aria-label="${label} gradient presets">${gradientPresets.map(([name],i)=>`<button type="button" class="he-button" data-gradient-preset="${i}" data-surface="${surface}" aria-pressed="false"><span class="he-gradient-swatch" aria-hidden="true"></span>${name}</button>`).join('')}</div><details class="he-gradient-custom"><summary>Customize gradient</summary><div class="he-gradient-options"><label>Start color<input type="color" name="start_${surface}"></label><label>End color<input type="color" name="end_${surface}"></label><label>Direction<select name="angle_${surface}">${directions.map((n,i)=>`<option value="${n}">${arrows[i]} ${n}°</option>`).join('')}</select></label></div></details></div></div>`;
}
function refreshMini(d){
 miniBox.dataset.context=context;
 root.querySelector('[data-mini-title]').textContent='Live preview · '+contextNames[context];
 try{mini.contentWindow?.renderHomepageDraft?.(d,context);}catch{}
}
function setContext(next){if(!Object.hasOwn(contextNames,next))return;context=next;refreshMini(values());}
function syncGradients(d){
 for(const [surface,key] of Object.entries(surfaces)){
  const g=d.gradients[surface],start=d[key]||colors[key][1],mode=g?'gradient':d[key]?'solid':'theme';
  root.querySelector(`[data-solid="${surface}"]`).hidden=mode!=='solid';
  root.querySelector(`[data-gradient-options="${surface}"]`).hidden=!g;
  root.querySelector(`[data-gradient-current="${surface}"]`).style.background=g?gradientCss(start,g.end,g.angle):'';
  for(const b of root.querySelectorAll(`[data-style-mode][data-surface="${surface}"]`)){b.disabled=saving||!ready;b.setAttribute('aria-pressed',String(b.dataset.styleMode===mode));}
  for(const b of root.querySelectorAll(`[data-gradient-preset][data-surface="${surface}"]`)){
   const [,delta,angle]=gradientPresets[Number(b.dataset.gradientPreset)],end=shade(start,delta);
   b.querySelector('span').style.background=gradientCss(start,end,angle);b.disabled=saving||!ready;b.setAttribute('aria-pressed',String(g?.end===end&&g?.angle===angle));
  }
 }
}
function applyStyle(surface,mode,index){
 if(!ready||saving||!Object.hasOwn(surfaces,surface))return;
 const key=surfaces[surface],toggle=el('gradient_'+surface),start=overrides[key]||colors[key][1];
 if(mode==='theme'){overrides[key]='';toggle.checked=false;el(key).value=colors[key][1];}
 else if(mode==='solid'){overrides[key]=start;el(key).value=start;toggle.checked=false;}
 else if(mode==='gradient'){
  const option=gradientPresets[index??1];if(!option)return;
  if(!toggle.checked||index!=null){el('end_'+surface).value=shade(start,option[1]);el('angle_'+surface).value=option[2];}
  overrides[key]=start;el(key).value=start;el('start_'+surface).value=start;toggle.checked=true;
 }else return;
 setContext(surface);change();
}
function values(){const d={...overrides,preset,sections:savedSections,gradients:{}};for(const k of choices)d[k]=el(k).value;for(const k of numbers)d[k]=el(k).value===''?null:Number(el(k).value);for(const k of Object.keys(flags))d[k]=el(k).checked;for(const [surface,key] of Object.entries(surfaces))if(el('gradient_'+surface).checked){d[key] ||= el(key).value;d.gradients[surface]={end:el('end_'+surface).value,angle:Number(el('angle_'+surface).value)};}return normalize(d);}
function sync(){const d=values();root.querySelector('[data-generate-similar]').disabled=!ready||saving;root.querySelector('[data-warning]').hidden=d.mobile!==3;root.querySelector('[data-dirty]').hidden=!dirty;save.disabled=!ready||!dirty||saving;for(const b of root.querySelectorAll('[data-theme]'))b.disabled=saving||(!overrides[b.dataset.theme]&&!Object.keys(surfaces).some(surface=>surfaces[surface]===b.dataset.theme&&el('gradient_'+surface).checked));for(const b of root.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',String(b.dataset.preset===preset));syncGradients(d);refreshMini(d);root.querySelector('[data-theme-summary]').textContent=themes[d.preset]?.name||'Custom theme';root.querySelector('[data-layout-summary]').textContent=`${d.desktop} Desktop · ${d.mobile} Mobile · ${d.mode==='infinite'?'Infinite scroll':'Pagination'}`;root.querySelector('[data-theme-similar]').disabled=!ready||saving;try{frame.contentWindow?.renderHomepageDraft?.(d);}catch{}}
function fill(raw){const d=normalize(raw||{});savedSections=d.sections||[];preset=raw&&!raw.preset?'custom':d.preset;for(const k of [...choices,...numbers])el(k).value=d[k]??'';for(const k of Object.keys(flags))el(k).checked=d[k];overrides={};for(const [k,[,fallback]] of Object.entries(colors)){overrides[k]=d[k]||'';el(k).value=d[k]||fallback;}for(const [surface,key] of Object.entries(surfaces)){const g=d.gradients[surface];el('gradient_'+surface).checked=!!g;el('start_'+surface).value=d[key]||colors[key][1];el('end_'+surface).value=g?.end||colors[key][1];el('angle_'+surface).value=g?.angle??135;}sync();}
function size(){const w=device==='mobile'?390:1200,h=device==='mobile'?850:900;const available=stage.clientWidth-20;if(available<=0)return;const scale=Math.min(1,available/w);frame.style.width=w+'px';frame.style.height=h+'px';frame.style.transform=`scale(${scale})`;viewport.style.width=(w*scale+2)+'px';viewport.style.height=(h*scale+2)+'px';}
function chooseDevice(next){device=next;for(const b of root.querySelectorAll('[data-device]'))b.setAttribute('aria-pressed',String(b.dataset.device===device));size();}
function change(){preset='custom';dirty=true;status.textContent='';sync();}
form.addEventListener('input',e=>{
 const field=e.target.name||'',surface=field.startsWith('start_')?field.slice(6):'';
 if(Object.hasOwn(surfaces,surface)){const key=surfaces[surface];overrides[key]=e.target.value;el(key).value=e.target.value;}
 else if(e.target.type==='color'&&Object.hasOwn(colors,field))overrides[field]=e.target.value;
 const target=e.target.closest?.('[data-context]')?.dataset.context;
 if(['ratio','fit'].includes(field))setContext('photo');else if(target)setContext(target);
 change();
});
function switchPane(pane){
 if(root.dataset.editorPane===pane)return;
 if(narrow.matches){if(pane==='preview')settingsScroll=window.scrollY;else previewScroll=window.scrollY;}
 root.dataset.editorPane=pane;
 for(const x of root.querySelectorAll('[data-pane]'))x.setAttribute('aria-pressed',String(x.dataset.pane===pane));
 requestAnimationFrame(()=>{size();if(narrow.matches)window.scrollTo(0,pane==='settings'?settingsScroll:previewScroll||root.offsetTop);});
}
function openSection(section){
 if(!section)return;
 if(narrow.matches)for(const peer of Array.from(section.parentElement?.children||[]))if(peer!==section&&peer.tagName==='DETAILS')peer.open=false;
 section.open=true;
}
form.addEventListener('click',e=>{
 const summary=e.target.closest('summary'),section=summary?.parentElement;
 if(!section?.dataset.context||section.open)return;
 if(narrow.matches){e.preventDefault();openSection(section);}
 setContext(section.dataset.context);
});
root.querySelector('[data-mini-toggle]').onclick=e=>{mini.hidden=!mini.hidden;e.currentTarget.setAttribute('aria-expanded',String(!mini.hidden));e.currentTarget.textContent=mini.hidden?'Expand':'Collapse';};
root.querySelector('[data-back-preview]').onclick=()=>switchPane('preview');
root.querySelector('[data-theme-similar]').onclick=()=>{generateSimilar();if(narrow.matches)switchPane('preview');requestAnimationFrame(()=>similarPanel.scrollIntoView({block:'nearest'}));};

root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.device)chooseDevice(b.dataset.device);if(b.dataset.pane)switchPane(b.dataset.pane);if(b.dataset.styleMode)applyStyle(b.dataset.surface,b.dataset.styleMode);if(b.dataset.gradientPreset!=null)applyStyle(b.dataset.surface,'gradient',Number(b.dataset.gradientPreset));if(b.dataset.theme){const k=b.dataset.theme;overrides[k]='';el(k).value=colors[k][1];const surface=Object.keys(surfaces).find(x=>surfaces[x]===k);if(surface)el('gradient_'+surface).checked=false;change();}if(b.dataset.preset&&ready&&!saving){const key=b.dataset.preset;dirty=true;fill({...themes[key].design,preset:key,mode:el('mode').value});status.textContent=themes[key].name+' selected. Save to publish.';}});
const similarPanel=root.querySelector('[data-similar-options]'),similarStatus=root.querySelector('[data-similar-status]'),restoreSimilar=root.querySelector('[data-restore-similar]');
let similar=[],batch=0,lastSelection=null;
function generateSimilar(){
 if(!ready||saving)return;
 similar=HomepageSimilar.generate(values(),batch++,HomepageDesign);
 similarPanel.innerHTML=similar.map(({name,design:d},i)=>`<button type="button" class="he-preset" data-similar="${i}"><span class="he-swatches" aria-hidden="true">${[d.card,d.badgeColor,d.buyColor].map(c=>`<i style="background:${c}"></i>`).join('')}</span><strong>${name}</strong></button>`).join('');
 similarStatus.textContent=`Set ${batch}: six options. Current selection unchanged.`;
}
root.querySelector('[data-generate-similar]').onclick=generateSimilar;
restoreSimilar.onclick=()=>{if(!lastSelection||saving)return;const previous=lastSelection;lastSelection={design:values(),dirty};dirty=previous.dirty;fill(previous.design);similarStatus.textContent='Previous selection restored.';};
similarPanel.addEventListener('click',e=>{const b=e.target.closest('[data-similar]');if(!b||saving)return;const option=similar[Number(b.dataset.similar)];if(!option)return;lastSelection={design:values(),dirty};dirty=true;fill(option.design);restoreSimilar.hidden=false;similarStatus.textContent=option.name+' selected. Save to publish.';});
const editFields={add:'addColor',buy:'buyColor',photo:'ratio',stock:'stockColor',badge:'badgeColor',discount:'discountColor',price:'priceColor',wishlist:'wishlist',description:'description',card:'card'};
function focusPreviewField(key){
 if(!Object.hasOwn(editFields,key))return;
 const color=editFields[key],surface=Object.keys(surfaces).find(k=>surfaces[k]===color);const field=surface?root.querySelector(`[data-style-mode][data-surface="${surface}"][aria-pressed="true"]`)||el(color):el(color);if(!field)return;setContext(key);
 switchPane('settings');
 for(let section=field.closest('details');section;section=section.parentElement?.closest('details'))openSection(section);
 requestAnimationFrame(()=>{field.scrollIntoView({block:'center',behavior:'auto'});field.focus({preventScroll:true});});
}
window.addEventListener('message',e=>{if(e.origin===location.origin&&(e.source===frame.contentWindow||e.source===mini.contentWindow)&&e.data?.type==='homepage-preview-edit')focusPreviewField(e.data.field);});
root.querySelector('[data-reset]').onclick=()=>{if(!ready||saving||!window.confirm('Reset Homepage settings to defaults? The storefront will not change until you save.'))return;dirty=true;fill({...defaults,sections:savedSections});status.textContent='Defaults selected. Save to publish.';};
mini.addEventListener('load',()=>refreshMini(values()));
function loadMini(){if(ready&&narrow.matches&&!mini.hasAttribute('src'))mini.src='/homepage-preview.html?v=6&compact=1';}
narrow.addEventListener?.('change',loadMini);
frame.addEventListener('load',()=>{size();sync();});
if('ResizeObserver' in window)new ResizeObserver(size).observe(stage);else window.addEventListener('resize',size);
form.onsubmit=async e=>{e.preventDefault();if(!ready||saving||!dirty||!form.reportValidity())return;saving=true;sync();status.textContent='Saving…';const payload=values();const controls=[...form.elements,root.querySelector('[data-reset]')];controls.forEach(x=>x.disabled=true);try{const result=await api('/admin/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({homepageDesign:payload})});dirty=false;if(lastSelection)lastSelection.dirty=true;fill(result.homepageDesign);status.textContent='Homepage changes published.';}catch(error){status.textContent=error.message||'Unable to save Homepage settings.';}finally{controls.forEach(x=>x.disabled=false);saving=false;sync();}};
const homepageRetry=root.querySelector('#homepageLoadRetry');
window.loadAdminHomepage=async()=>{
 if(!frame.hasAttribute('src'))frame.src='/homepage-preview.html?v=6';
 // Loading the preview must not depend on the Admin settings request.
 chooseDevice(device);
 status.textContent='Loading saved homepage settings...';homepageRetry.hidden=true;
 try{
  const settings=await window.AdminRedesignRead('/admin/settings');
  if(!settings?.homepageDesign)throw Error('Homepage design missing in settings response');
  // Do not overwrite unsaved edits if the user changed fields during a slow reload.
  if(!dirty){ready=true;fill(settings.homepageDesign);}else{ready=true;sync();}
  loadMini();chooseDevice(device);status.textContent='';
 }catch(error){
  status.textContent=error.message||'Unable to load homepage settings';
  homepageRetry.hidden=false;throw error;
 }
};
homepageRetry.addEventListener('click',()=>window.loadAdminHomepage().catch(()=>{}));
fill(null);chooseDevice(device);
})();
