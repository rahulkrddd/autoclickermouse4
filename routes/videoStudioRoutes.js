'use strict';
const M=require('../public/js/video-studio-model'),{scan}=require('../services/videoStudioLibrary');
const key='videoStudioV1';
module.exports=function(app,{root,siteId,auth,Setting,Product,limit}){
 const read=async()=>{const row=await Setting.findOne({siteId,key}).lean();return row?.value||{};};
 const active={siteId,active:true};
 const route=fn=>async(q,s,n)=>{s.set('Cache-Control','no-store');try{await fn(q,s);}catch(e){n(e);}};
 app.get('/api/video-studio',limit(60000,120),route(async(q,s)=>{const v=await read();s.json({blocks:[],sections:M.sections(v.sectionsPublished)});}));
 app.get('/admin/video-studio',auth,route(async(q,s)=>{const [v,library,categories]=await Promise.all([read(),scan(root),Product.distinct('category',active)]);s.json({...library,categories:categories.filter(Boolean).sort(),sections:M.sections(v.sectionsDraft??v.sectionsPublished),mappings:v.folderMappings||{}});}));
 app.get('/admin/video-studio/products',auth,limit(60000,90),route(async(q,s)=>{const query=String(q.query.q||'').trim().slice(0,80);if(query.length<2)return s.json([]);const re=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');s.json(await Product.find({...active,$or:[{name:re},{slug:re}]}).select('name slug -_id').limit(20).lean());}));

 app.put('/admin/video-studio/sections',auth,limit(60000,30),route(async(q,s)=>{
  const raw=q.body?.sections,publish=q.body?.publish===true;
  if(!Array.isArray(raw)||raw.length>12||raw.some(x=>!x||!Array.isArray(x.clips)||x.clips.length>12))return s.status(400).json({message:'Use up to 12 sections and 12 clips per section.'});
  const sections=M.sections(raw),library=await scan(root),paths=new Set(library.clips.map(x=>x.path)),posters=new Set(library.posters.map(x=>x.path)),folders=new Set(library.clips.map(x=>x.folder));
  const categories=await Product.distinct('category',active),mappings=Object.create(null);
  for(const [k,v] of Object.entries(q.body.mappings||{}).slice(0,200))if(folders.has(k)&&categories.includes(v))mappings[k]=v;
  if(publish)for(const group of sections.filter(x=>x.enabled))for(const b of group.clips.filter(x=>x.enabled)){
   let message='';if(!paths.has(b.clip))message=b.clip?'Video file missing: '+b.clip:'Choose a video for this tile.';
   else if(b.poster&&!posters.has(b.poster))message='Poster file missing: '+b.poster;
   else if(b.target.type!=='none'&&!M.href(b.target))message='Choose a destination or select No link.';
   else if(b.target.type==='category'&&!categories.includes(b.target.value))message='Category has no active products.';
   else if(b.target.type==='product'&&!await Product.exists({...active,slug:b.target.value}))message='Product is not active.';
   if(message)return s.status(400).json({message,sectionId:group.id,clipId:b.id});
  }
  const set={'value.sectionsDraft':sections,'value.folderMappings':mappings,updatedBy:String(q.session?.adminId||'admin')};if(publish)set['value.sectionsPublished']=sections;
  await Setting.updateOne({siteId,key},{$set:set},{upsert:true});s.json({sections,mappings,published:publish});
 }));
};
