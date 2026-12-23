'use strict';
const Product=require('../models/Product');
const mongoose=require('mongoose');
const storage=require('./supabaseStorageService');
const {siteId}=require('../config/site');
const collection=()=>mongoose.connection.collection('catalog_media_cleanup');
function managed(rows){
 const assets=rows.flatMap(x=>x?.thumbnailPath?[{path:x.path,bucket:x.bucket,url:x.url},{path:x.thumbnailPath,bucket:x.bucket,url:x.thumbnailUrl}]:[x]);
 return [...new Map(assets.filter(x=>storage.isManagedSupabaseImage(x)).map(x=>[x.path,x])).values()];
}
async function record(rows){const list=managed(rows);if(!list.length)return;await collection().bulkWrite(list.map(x=>({updateOne:{filter:{_id:x.path,siteId},update:{$set:{siteId,path:x.path,bucket:x.bucket,url:x.url,after:new Date(Date.now()+15*60*1000)}},upsert:true}})));}
async function clear(rows){const paths=managed(rows).map(x=>x.path);if(paths.length)await collection().deleteMany({siteId,_id:{$in:paths}});}
async function purge(rows){
 const failed=[];
 for(const row of managed(rows)){
  const selectors=['primaryImage','gallery','variants.images'].flatMap(field=>[{[field+'.path']:row.path},{[field+'.thumbnailPath']:row.path},...(row.url?[{[field+'.url']:row.url},{[field+'.thumbnailUrl']:row.url}]:[])]);if(row.url)selectors.push({'variants.imageUrl':row.url});
  try{if(await Product.exists({$or:selectors})){await clear([row]);continue;}const r=await storage.removeMany([row]);if(r.failed.length){failed.push(row.path);continue;}await clear([row]);}catch{failed.push(row.path);}
 }
 return failed;
}
let running=false;
async function drain(){if(running||mongoose.connection.readyState!==1)return;running=true;try{const rows=await collection().find({siteId,after:{$lte:new Date()}}).limit(30).toArray();await purge(rows);}catch(e){console.warn('Catalog image cleanup:',e.message);}finally{running=false;}}
module.exports={record,clear,purge,drain};
