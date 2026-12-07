'use strict';
const https=require('node:https'),dns=require('node:dns/promises');
const {BlockList,isIP}=require('node:net');
const denied=new BlockList(),global6=new BlockList();
for(const [ip,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]])denied.addSubnet(ip,bits,'ipv4');
for(const [ip,bits] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]])denied.addSubnet(ip,bits,'ipv6');
global6.addSubnet('2000::',3,'ipv6');
const publicAddress=(ip,f)=>f===4?isIP(ip)===4&&!denied.check(ip,'ipv4'):f===6&&isIP(ip)===6&&global6.check(ip,'ipv6')&&!denied.check(ip,'ipv6');
function httpsUrl(raw){let u;try{u=new URL(String(raw).trim());}catch{}if(!u||u.protocol!=='https:'||u.port||u.username||u.password||u.href.length>4096||isIP(u.hostname)||u.hostname.includes(':')||!u.hostname.includes('.')||u.hostname.endsWith('.'))throw Error('Use a public HTTPS media link');u.hash='';return u;}
async function remote(raw,{maxBytes=8*1024*1024,hosts,resolveOnly=false}={}){
 const signal=AbortSignal.timeout(8000);let u=httpsUrl(raw);
 for(let hop=0;hop<=4;hop++){
  if(hosts&&!hosts.has(u.hostname))throw Error('Unsupported media redirect');
  const res=await new Promise((ok,fail)=>{
   const req=https.get(u,{agent:false,signal,autoSelectFamily:false,headers:{Accept:resolveOnly?'*/*':'image/*, application/octet-stream','Accept-Encoding':'identity'},lookup(host,opts,cb){dns.lookup(host,{all:true,verbatim:true}).then(list=>{if(!list.length||list.some(a=>!publicAddress(a.address,a.family)))return cb(Error('Media host is not public'));const a=list.find(x=>x.family===4)||list[0];if(opts.all)cb(null,[a]);else cb(null,a.address,a.family);},cb);}},ok);req.on('error',fail);
  });
  if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){res.destroy();u=httpsUrl(new URL(res.headers.location,u).href);continue;}
  if(resolveOnly){res.destroy();return u.href;}
  if(res.statusCode!==200){res.destroy();throw Error('Could not download the image. Check public access or upload the file.');}
  const enc=res.headers['content-encoding'];if(enc&&enc!=='identity'){res.destroy();throw Error('Unsupported transfer encoding');}
  if(Number(res.headers['content-length'])>maxBytes){res.destroy();throw Error('Remote image exceeds the download size limit');}
  const type=String(res.headers['content-type']||'').split(';')[0].trim().toLowerCase();if(type&&!(type.startsWith('image/')||['application/octet-stream','binary/octet-stream'].includes(type))){res.destroy();throw Error('This link does not return an image. Paste a direct image link or upload the file.');}
  const chunks=[];let total=0;for await(const chunk of res){if((total+=chunk.length)>maxBytes){res.destroy();throw Error('Remote image exceeds the download size limit');}chunks.push(chunk);}return Buffer.concat(chunks,total);
 }
 throw Error('Too many media link redirects');
}
function imageTarget(raw,key=process.env.CATALOG_DRIVE_API_KEY){
 const u=httpsUrl(raw);if(u.hostname!=='drive.google.com')return {url:u.href};
 const id=u.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1]||(['/open','/uc'].includes(u.pathname)?u.searchParams.get('id'):null);
 if(!id||!/^[-\w]{5,200}$/.test(id))throw Error('Use a Google Drive link to a single image file');
 const target=new URL(key?`https://www.googleapis.com/drive/v3/files/${id}`:'https://drive.usercontent.google.com/download');
 if(key){target.searchParams.set('alt','media');target.searchParams.set('key',key);}else{target.searchParams.set('id',id);target.searchParams.set('export','download');}
 const r=u.searchParams.get('resourcekey');if(!key&&r&&/^[-\w]{1,200}$/.test(r))target.searchParams.set('resourcekey',r);
 return {url:target.href,hosts:new Set(['www.googleapis.com','drive.usercontent.google.com','drive.google.com','lh3.googleusercontent.com','content.googleapis.com'])};
}
function apng(b){for(let i=8;i+12<=b.length;){const n=b.readUInt32BE(i),t=b.toString('ascii',i+4,i+8);if(t==='acTL')return true;if(t==='IDAT'||n>b.length-i-12)return false;i+=n+12;}return false;}
async function importImage(raw,{download=remote}={}){
 const t=imageTarget(raw);let buffer;try{buffer=await download(t.url,{hosts:t.hosts});}catch(e){if(e.name==='AbortError'||e.name==='TimeoutError')throw Error('Image link timed out. Try again or upload it.');if(e.code)throw Error('Image host could not be reached. Check the URL or upload the file.');throw e;}
 const sharp=require('sharp'),opts={animated:true,limitInputPixels:40000000,failOn:'warning'};let m;
 try{m=await sharp(buffer,opts).metadata();}catch{throw Error('The link did not return a readable image');}
 if(!['jpeg','png','webp','gif','heif','tiff'].includes(m.format)||(m.format==='heif'&&m.compression!=='av1'))throw Error('Unsupported image format');
 if(m.format==='png'&&apng(buffer))throw Error('Animated PNG is not supported. Use animated WebP or GIF.');
 const pages=m.pages||1;if(!m.width||!m.height||pages>100||m.width*(m.pageHeight||m.height)*pages>40000000)throw Error('Image exceeds the decoded size or animation limit');
 if(pages>1&&!['gif','webp'].includes(m.format))throw Error('Multi-page images are not supported');
 for(const width of [1600,1200,900,640,480,320,160]){
  let out;try{const image=sharp(buffer,opts);if(pages===1)image.rotate();out=await image.resize({width,height:width,fit:'inside',withoutEnlargement:true}).webp({quality:width>640?80:65,effort:3}).toBuffer();}catch{throw Error('The remote image could not be decoded or converted');}
  if(out.length<=200000)return {buffer:out,size:out.length,mimetype:'image/webp',originalname:'remote-image.webp'};
 }
 throw Error('Image could not fit within 200 KB. Choose a smaller image.');
}
module.exports={remote,httpsUrl,publicAddress,imageTarget,importImage};
