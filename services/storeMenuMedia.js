'use strict';
const {createHash}=require('node:crypto'),fs=require('node:fs/promises'),path=require('node:path');
const {remote}=require('./catalogRemoteMedia');
const version=url=>createHash('sha256').update(url).digest('hex').slice(0,20);
const valid=url=>typeof url==='string'&&url.length<=2048&&/^(?:https:\/\/|\/(?:images|uploads|products)\/)/.test(url);
function sources(product){
 const gallery=(Array.isArray(product.gallery)?product.gallery:[]).slice().sort((a,b)=>(a?.sortOrder||0)-(b?.sortOrder||0)).slice(0,3);
 return [...new Set([product.primaryImage,...gallery].flatMap(image=>[image?.thumbnailUrl,image?.url]).filter(valid))].slice(0,6);
}
const photo=product=>sources(product)[0]||'';
const revision=urls=>version(JSON.stringify(urls));
async function readImage(url){
 if(url.startsWith('https://'))return remote(url,{maxBytes:2000000});
 const clean=url.split(/[?#]/,1)[0];
 if(!/^\/(?:images|uploads|products)\/[a-z0-9_./-]+\.(?:png|jpe?g|webp|gif)$/i.test(clean))throw Error('Unsupported local media');
 const root=await fs.realpath(path.join(__dirname,'../public')),file=await fs.realpath(path.resolve(root,'.'+clean));
 if(!file.startsWith(root+path.sep)||(await fs.stat(file)).size>2000000)throw Error('Invalid local media');
 return fs.readFile(file);
}
const jobs=new Map();let pending=0;
function thumbnail(url,size=96){
 const key=size+':'+version(url);if(jobs.has(key))return jobs.get(key);
 if(pending>=8)return Promise.reject(Error('Thumbnail service busy'));
 pending++;const job=(async()=>require('sharp')(await readImage(url),{limitInputPixels:16000000,animated:false}).rotate().resize(size,size===960?480:size,{fit:size===96?'cover':'inside',withoutEnlargement:size!==96}).webp({quality:66}).toBuffer())();
 jobs.set(key,job);job.then(()=>{pending--;if(jobs.size>384){for(const k of jobs.keys()){if(k!==key){jobs.delete(k);break;}}}},()=>{pending--;jobs.delete(key);});return job;
}
async function firstPhoto(urls,size,render=thumbnail){
 for(const url of urls)try{return await render(url,size);}catch{}
 throw Error('No usable product photo');
}
function row(product){const urls=sources(product);return {name:product.name,slug:product.slug,category:String(product.category||'').trim(),thumbnailUrl:urls.length?'/api/app/menu-thumb/'+encodeURIComponent(product.slug)+'/'+revision(urls):null};}
module.exports={photo,version,revision,sources,firstPhoto,thumbnail,row};
