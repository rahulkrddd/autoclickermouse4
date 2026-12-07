/* Admin catalog media. Files stay local until the relevant save action. */
(function(){
 'use strict';
 const safe=x=>{try{const u=new URL(x,location.origin);return ['https:','http:','blob:'].includes(u.protocol)?x:'';}catch{return '';}};
 const empty=()=>({primary:null,gallery:[],videos:[]});
 const copy=m=>({primary:m.primary&&{...m.primary},gallery:m.gallery.map(x=>({...x})),videos:m.videos.map(x=>({...x}))});
 const from=r=>{const images=[...new Map((r?.images||[]).filter(x=>x.url).map(x=>[x.url,x])).values()];const primary=r?.hasPrimary===false?null:images.shift()||null;return {primary,gallery:images,videos:(r?.videos||[]).map(x=>({...x}))};};
 const mediaURL=id=>'/admin/products/'+encodeURIComponent(id)+'/media-studio';
 const providers=window.CatalogVideoProviders;
 const providerLabel=url=>{try{return providers.names[providers.parse(url).provider];}catch{return '';}};
 const videoThumb=url=>providerLabel(url)?providers.thumbnails({url})[0]:'';
 const videoStatus=x=>({verified:'Embed verified',reachable:'Link reachable; playback may vary',recognized:'Link recognized; playback depends on the platform',unverified:'Could not verify now'})[x]||'';
 const previewMarkup=row=>{const src=safe(row?.preview||row?.url||'');return src?`<button type="button" data-cm="image-open" aria-label="Open full image"><img src="${esc(src)}" alt="${esc(row.alt||'Product image')}" loading="lazy"></button>`:'<span>No image</span>';};
 function lightbox(root,button){
  const image=button.querySelector('img');if(!image||root.querySelector('.cm-lightbox'))return;
  const dialog=document.createElement('dialog');dialog.className='cm-lightbox';dialog.setAttribute('aria-label','Full image preview');
  const close=document.createElement('button');close.type='button';close.className='cm-lightbox-close';close.setAttribute('aria-label','Close image preview');close.title='Close image preview';close.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const pic=document.createElement('img');pic.alt=image.alt;pic.src=image.currentSrc||image.src;
  dialog.append(pic,close);root.append(dialog);
  close.addEventListener('click',()=>dialog.close());dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  dialog.addEventListener('close',()=>{dialog.remove();if(button.isConnected)button.focus({preventScroll:true});},{once:true});dialog.showModal();close.focus();
 }
 function panel(row,key,show){const control=row.querySelector(`[data-cm="toggle-${key}"]`),content=row.querySelector(`[data-cm-panel="${key}"]`);control.setAttribute('aria-expanded',String(show));content.hidden=!show;}
 const imageRow=(row,index,quick,required=false)=>`<article class="cm-item" data-media-slot="${index}"><div class="cm-preview" data-img-preview>${previewMarkup(row)}</div><div class="cm-fields"><strong>${index<0?'Primary image'+(required?' *':''):'Secondary image '+(index+1)}</strong><div class="cm-disclosure-row"><button type="button" data-cm="toggle-url" aria-expanded="false">Image URL</button><button type="button" data-cm="toggle-detail" aria-expanded="false">Image Detail</button></div><label data-cm-panel="url" hidden>Image link<input data-img-url inputmode="url" placeholder="https://…" value="${esc(row?.pendingUrl??row?.url??'')}"></label><label data-cm-panel="detail" hidden>Alt text<input data-img-alt maxlength="180" value="${esc(row?.alt||'')}" placeholder="Describe what the image shows"></label><label>${quick?'Upload replacement':'Upload image'}<input data-img-file type="file" accept="image/jpeg,image/png,image/webp"></label><small data-img-source>${row?.source==='url'?'URL selected. Verified when saved.':''}</small>${row?.file?`<small>Selected: ${esc(row.file.name)}</small>`:''}<div class="cm-actions">${quick?'<button type="button" data-cm="image-save">Apply image</button>':''}${index>=0&&(row?.file||row?.url)?'<button type="button" data-cm="image-primary">Set as primary</button>':''}${row?'<button type="button" data-cm="image-remove">Remove</button>':''}</div></div></article>`;
 const videoRow=(row,index,quick)=>`<article class="cm-item" data-video-slot="${index}"><div class="cm-preview">${videoThumb(row?.url)?`<img src="${videoThumb(row.url)}" alt="Video thumbnail" loading="lazy" data-cm-video-thumb>`:'<span>No video</span>'}</div><div class="cm-fields"><strong>Video ${index+1}</strong><label>Video URL<input data-video-url inputmode="url" placeholder="Paste a video or Reel link" value="${esc(row?.url||'')}"></label><div class="cm-actions"><button type="button" data-cm="video-verify">${quick?'Verify &amp; Save':'Verify'}</button><button type="button" data-cm="video-remove">Remove</button></div><small role="status">${esc(videoStatus(row?.status)||providerLabel(row?.url))}</small></div></article>`;
 function block(root,state,{quick=false,inherit=false,variant=false,required=false,base=()=>empty(),change=()=>{},commit}={}){
  let busy=false,adding=null,owns=!inherit;const urls=new Set();
  const effective=()=>owns?state:base();
  function render(){const m=effective();root.innerHTML=`<section class="cm-workspace"><header><h3>Images &amp; videos</h3><p>${variant&&!owns?'This variation uses the product’s primary image, gallery and videos.':'Uploads are compressed to 200 KB or less. The last selected file or edited URL will be used.'}</p>${variant?`<button type="button" data-cm="inherit">${owns?'Use product media':'Customize variation media'}</button>`:''}</header>${owns||!variant?`${imageRow(m.primary,-1,quick,required)}<div class="cm-heading"><h4>Secondary images <span>${m.gallery.length}/4</span></h4>${m.gallery.length<4&&adding!=='image'?'<button type="button" data-cm="image-add">+ Image / URL</button>':''}${!quick&&m.gallery.length<4?'<label class="cm-batch">Add multiple<input type="file" data-img-batch multiple accept="image/jpeg,image/png,image/webp"></label>':''}</div>${m.gallery.map((x,i)=>imageRow(x,i,quick)).join('')}${adding==='image'?imageRow({},m.gallery.length,true):''}<div class="cm-heading"><h4>Videos <span>${m.videos.length}/4</span></h4>${m.videos.length<4&&adding!=='video'?'<button type="button" data-cm="video-add">+ Video</button>':''}</div>${m.videos.map((x,i)=>videoRow(x,i,quick)).join('')}${adding==='video'?videoRow({},m.videos.length,true):''}`:`<div class="cm-inherited">${[m.primary,...m.gallery].filter(Boolean).map(x=>`<img src="${esc(safe(x.preview||x.url))}" alt="${esc(x.alt||'Inherited product image')}">`).join('')}${m.videos.map(v=>videoThumb(v.url)?`<img src="${videoThumb(v.url)}" alt="Inherited video thumbnail">`:'').join('')}</div>`}<p class="cm-status" role="status"></p></section>`;for(const img of root.querySelectorAll('[data-cm-video-thumb]')){const i=Number(img.closest('article').dataset.videoSlot);const item=m.videos[i];if(item)providers.watchImage(img,providers.thumbnails(item));}}
  const report=t=>{const a=root.querySelector('.cm-status');if(a)a.textContent=t;};
  const selectedFile=f=>{if(f.size>4*1024*1024)throw Error('Each image must be 4 MB or smaller');const preview=URL.createObjectURL(f);urls.add(preview);return {file:f,preview,source:'file'};};
  async function update(next,verifyUrl){if(!quick){state=next;change(next);render();return;}const before=state;busy=true;root.querySelector('section').inert=true;try{const result=await commit(next,verifyUrl);state=result.state;owns=!result.inherit;adding=null;render();report(result.warning||'Saved');}catch(e){state=before;report(e.message);throw e;}finally{busy=false;root.querySelector('section').inert=false;}}
  const at=i=>i<0?state.primary:state.gallery[i];
  const put=(i,r)=>{if(i<0)state.primary=r;else state.gallery[i]=r;change(state);};
  const preview=(row,x)=>{row.querySelector('[data-img-preview]').innerHTML=previewMarkup(x);};
  root.addEventListener('input',e=>{
   if(!owns||busy)return;const row=e.target.closest('article');if(!row)return;
   if(e.target.matches('[data-video-url]')){row.querySelector('[role=status]').textContent=providerLabel(e.target.value);if(!quick){state.videos[Number(row.dataset.videoSlot)]={url:e.target.value};change(state);}return;}
   const i=Number(row.dataset.mediaSlot),old=at(i),alt=row.querySelector('[data-img-alt]')?.value;
   if(e.target.matches('[data-img-url]')){
    row.dataset.source='url';row.pendingFile=null;row.querySelector('[data-img-file]').value='';
    row.querySelector('[data-img-source]').textContent='URL selected. Verified when saved.';preview(row,{url:old?.url,alt});
    if(!quick)put(i,{...old,file:undefined,preview:undefined,source:'url',pendingUrl:e.target.value,alt});
   }else if(!quick&&e.target.matches('[data-img-alt]'))put(i,{...old,alt});
  });
  root.addEventListener('change',e=>{
   if(!owns||busy)return;
   try{
    if(e.target.matches('[data-img-batch]')&&!quick){const files=[...e.target.files];if(state.gallery.length+files.length>4)throw Error('Use at most 4 secondary images');state.gallery.push(...files.map(selectedFile));change(state);render();return;}
    if(!e.target.matches('[data-img-file]')||!e.target.files[0])return;
    const row=e.target.closest('article'),i=Number(row.dataset.mediaSlot),old=at(i),file=e.target.files[0],alt=row.querySelector('[data-img-alt]').value;
    row.dataset.source='file';row.pendingFile=file;row.querySelector('[data-img-source]').textContent=`Selected upload: ${file.name}`;
    if(!quick)put(i,{...old,file,source:'file',pendingUrl:undefined,preview:undefined,alt});
    const selected=selectedFile(file);preview(row,{...selected,alt});if(!quick)put(i,{...old,...selected,pendingUrl:undefined,alt});
   }catch(e){report(e.message);}
  });
  root.addEventListener('click',async e=>{
   const b=e.target.closest('[data-cm]');if(!b||busy)return;const action=b.dataset.cm,row=b.closest('article');
   try{
    if(action==='image-open'){lightbox(root,b);return;}
    if(action.startsWith('toggle-')){panel(row,action.slice(7),b.getAttribute('aria-expanded')!=='true');return;}
    const next=copy(effective());
    if(action==='inherit'){if(owns){if(quick&&!confirm('Remove custom media and use product media?'))return;if(quick)await update(null);else change(null);owns=false;state=empty();}else{owns=true;state=next;if(!quick)change(next);}render();return;}
    if(action==='image-add'||action==='video-add'){const kind=action.split('-')[0];if(quick){adding=kind;render();}else{next[kind==='image'?'gallery':'videos'].push({url:''});await update(next);}root.querySelector('article:last-of-type input')?.focus();return;}
    if(action.startsWith('image-')){const i=Number(row.dataset.mediaSlot);if(action==='image-primary'){const chosen=next.gallery.splice(i,1)[0];if(!chosen)return;const former=next.primary;next.primary=chosen;if(former)next.gallery.splice(i,0,former);await update(next);return;}if(action==='image-remove'){if(quick&&(i<0||i<next.gallery.length)&&!confirm('Remove this saved image?'))return;if(i<0)next.primary=null;else next.gallery.splice(i,1);if(quick&&i===state.gallery.length){adding=null;render();return;}}else{const source=row.dataset.source,alt=row.querySelector('[data-img-alt]').value.trim(),old=at(i);let obj;
     if(source==='file'){const file=row.pendingFile;if(!file||file.size>4*1024*1024)throw Error('Each image must be 4 MB or smaller');obj={file,alt};}
     else if(source==='url'){const url=row.querySelector('[data-img-url]').value.trim();panel(row,'url',true);if(!url)throw Error('Enter an image URL or choose a file');obj={url,alt};}
     else{if(!old?.url){panel(row,'url',true);throw Error('Choose a file or enter an image URL');}obj={...old,alt};}if(i<0)next.primary=obj;else next.gallery[i]=obj;}
     await update(next);return;}
    const i=Number(row.dataset.videoSlot);
    if(action==='video-remove'){if(quick&&i===state.videos.length){adding=null;render();return;}if(quick&&!confirm('Remove this saved video?'))return;next.videos.splice(i,1);await update(next);return;}
    if(action==='video-verify'){const input=row.querySelector('[data-video-url]'),url=input.value.trim(),status=row.querySelector('[role=status]');if(!url)throw Error('Enter a supported video link');if(quick){next.videos[i]={url};await update(next,url);return;}b.disabled=true;busy=true;try{const v=await api('/admin/catalog-video/verify',json('POST',{url}));if(input.value.trim()!==url)return;if(['restricted','unavailable'].includes(v.status))throw Error('Video unavailable or embedding restricted');status.textContent=videoStatus(v.status);state.videos[i]=v;change(state);}finally{busy=false;b.disabled=false;}}
   }catch(e){report(e.message);}
  });
  render();return {refresh(){if(!owns)render();},dispose(){for(const url of urls)URL.revokeObjectURL(url);urls.clear();}};
 }
 function pack(body){const files=[],used=new Map(),fd=new FormData();const image=x=>{if(!x)return null;if(x.source==='url'){const url=x.pendingUrl?.trim();if(!url)throw Error('Enter an image URL or choose a file');return {url,alt:x.alt};}if(!x.file)return x.url?.trim()?{url:x.url.trim(),alt:x.alt}:null;if(x.file.size>4*1024*1024)throw Error('Each image must be 4 MB or smaller');if(!used.has(x.file)){used.set(x.file,files.length);files.push(x.file);}return {file:used.get(x.file),alt:x.alt};};const media=m=>m&&{primary:image(m.primary),gallery:m.gallery.map(image).filter(Boolean),videos:m.videos.map(x=>x.url?.trim()).filter(Boolean)};
  const payload={...body,media:media(body.media)};if(body.variantMedia)payload.variantMedia=body.variantMedia.map(x=>({...x,media:media(x.media)}));if(files.length>25)throw Error('Save at most 25 new image files at once');fd.set('payload',JSON.stringify(payload));files.forEach(f=>fd.append('files',f));return fd;}
 let activeEditor=null;
 function dispose(){if(activeEditor){activeEditor.dispose();activeEditor=null;}}
 function mount(form,view){
  dispose();const state={base:from(view.base),entries:new Map(),disposers:new Map(),dirty:false,saving:false};
  form.addEventListener('input',()=>state.dirty=true);form.addEventListener('change',()=>state.dirty=true);
  const baseBlock=block(form.querySelector('[data-cm-base]'),state.base,{required:!view.revision,change:m=>{state.base=m;state.dirty=true;for(const ui of state.disposers.values())ui.refresh();}});
  function sync(){for(const row of form.querySelectorAll('[data-variant]')){const host=row.querySelector('[data-cm-variant]'),id=row.querySelector('[data-v=variantId]').value;if(!host||state.disposers.has(id))continue;const found=view.variants.find(x=>x.id===id);if(found&&!found.inherit)state.entries.set(id,from(found));state.disposers.set(id,block(host,state.entries.get(id)||empty(),{variant:true,inherit:!found||found.inherit,base:()=>state.base,change:m=>{state.dirty=true;state.entries.set(id,m);}}));}}
  function remove(id){state.dirty=true;state.entries.delete(id);state.disposers.get(id)?.dispose();state.disposers.delete(id);}
  activeEditor={form,state,dispose(){baseBlock.dispose();for(const ui of state.disposers.values())ui.dispose();}};
  sync();return {state,sync,remove,pack(body){return pack({...body,revision:view.revision,media:state.base,variantMedia:[...state.entries].map(([id,media])=>({id,media}))});}};
 }
 async function open(id,initial=''){
  let view;try{view=await api(mediaURL(id));}catch(e){return adminToast(e.message,'error');}
  show(`<h2>Manage Media</h2><section class="cm-manager"><p>Media changes save per item. No global Save button.</p><label>Product or variation<select data-cm-select><option value="">Product media</option>${view.variants.map(v=>`<option value="${esc(v.id)}">${esc(v.label)}</option>`).join('')}</select></label><div data-cm-live></div></section>`);
  const root=$('#modalBody .cm-manager'),select=root.querySelector('select');select.value=initial;const area=root.querySelector('[data-cm-live]');let ui;
  function load(){ui?.dispose();const idSelected=select.value,selection=idSelected?view.variants.find(v=>v.id===idSelected):view.base;const host=document.createElement('div');area.replaceChildren(host);
   ui=block(host,from(selection),{quick:true,variant:!!idSelected,inherit:!!selection.inherit,base:()=>from(view.base),commit:async (next,verifyUrl)=>{select.disabled=true;try{const d=await api(mediaURL(id),{method:'PATCH',body:pack({revision:view.revision,variantId:idSelected,media:next,verifyUrl})});view=d.media;if(!root.isConnected)return {state:empty(),inherit:false};const r=idSelected?view.variants.find(v=>v.id===idSelected):view.base;void loadProductPage(productPager.page).catch(()=>{});return {state:from(r),inherit:r.inherit,warning:d.cleanupPending?'Saved. Old image cleanup will retry.':''};}finally{select.disabled=false;}}});}
  select.onchange=load;load();
  activeEditor={form:root,state:{dirty:false,saving:false},dispose(){ui?.dispose();}};
 }
 function canClose(){if(!activeEditor)return true;const {state,form}=activeEditor;if(!form.isConnected){dispose();return true;}if(state.saving||form.querySelector('[inert]'))return false;if(state.dirty&&!confirm('Discard unsaved product changes? Saved images will not be deleted.'))return false;dispose();return true;}
 window.addEventListener('beforeunload',event=>{if(activeEditor?.form.isConnected&&(activeEditor.state.dirty||activeEditor.state.saving)){event.preventDefault();event.returnValue='';}});
 window.CatalogMediaEditor={mount,open,canClose,get:id=>api(mediaURL(id))};
 window.mediaForm=id=>open(id);
 window.deleteProduct=(id,name)=>{
  const product=products.find(x=>String(x.id)===String(id)),n=product?.variants?.length||0;
  show(`<h2>Permanently delete product</h2><section class="cm-delete"><p><strong>${esc(name)}</strong></p><p>This deletes the product, ${n?`all ${n} saved variation${n===1?'':'s'}, `:''}and its images and video links. Managed images still shared by saved products are kept. Existing order and invoice records are not deleted.</p><p role="alert" data-delete-error></p><div class="cm-actions"><button type="button" class="pill" data-delete-cancel>Cancel</button><button type="button" class="pill danger" data-delete-confirm>Permanently delete product</button></div></section>`);
  const root=$('#modalBody .cm-delete'),button=root.querySelector('[data-delete-confirm]');root.querySelector('[data-delete-cancel]').onclick=()=>close();button.onclick=async()=>{button.disabled=true;try{const d=await api('/admin/products/'+encodeURIComponent(id),{method:'DELETE'});close();await loadProductPage(products.length===1&&productPager.page>1?productPager.page-1:productPager.page);adminToast(d.message);}catch(e){root.querySelector('[data-delete-error]').textContent=e.message;button.disabled=false;}};
 };
})();
