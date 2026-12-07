'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {icoPng}=require('./commerce/invoiceLogo');
const bag=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="90" fill="#943253"/><path fill="none" stroke="white" stroke-width="24" stroke-linejoin="round" d="M130 208h252l-17 168H147zm73 0v-40a53 53 0 0 1 106 0v40"/></svg>');
function bitmap(buf){
 if(buf.length<22||buf.readUInt16LE(0)!==0||buf.readUInt16LE(2)!==1)return null;
 const frames=[];for(let i=0;i<Math.min(64,buf.readUInt16LE(4));i++){
  const p=6+16*i;if(p+16>buf.length)break;const n=buf.readUInt32LE(p+8),off=buf.readUInt32LE(p+12);if(n<40||off+n>buf.length)continue;const b=buf.subarray(off,off+n),hdr=b.readUInt32LE(0),w=b.readInt32LE(4),h0=b.readInt32LE(8),h=Math.abs(h0)/2,bits=b.readUInt16LE(14);
  if(hdr<40||w<1||w>256||h<1||h>256||!Number.isInteger(h)||![24,32].includes(bits)||b.readUInt32LE(16)!==0)continue;
  const stride=Math.ceil(w*bits/32)*4,mask=hdr+stride*h,maskStride=Math.ceil(w/32)*4;if(mask>b.length)continue;
  const data=Buffer.alloc(w*h*4);let alpha=false;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const row=h0>0?h-y-1:y,k=(y*w+x)*4,j=hdr+row*stride+x*(bits/8);data[k]=b[j+2];data[k+1]=b[j+1];data[k+2]=b[j];data[k+3]=bits===32?b[j+3]:255;alpha||=data[k+3]>0;}
  if(bits===24||!alpha)for(let y=0;y<h;y++)for(let x=0;x<w;x++){const row=h0>0?h-y-1:y,j=mask+row*maskStride+(x>>3);data[(y*w+x)*4+3]=j<b.length&&(b[j]&(128>>(x&7)))?0:255;}
  frames.push({data,raw:{width:w,height:h,channels:4}});
 }return frames.sort((a,b)=>b.raw.width*b.raw.height-a.raw.width*a.raw.height)[0];
}
async function source(siteId){const root=path.join(__dirname,'..');for(const file of [...['png','ico','webp','jpg','jpeg'].map(ext=>path.join(root,'multiwebsite/logo',`${siteId}.${ext}`)),...[512,192].map(n=>path.join(root,'pwa-assets',`${siteId}-${n}.png`))]){try{const st=await fs.lstat(file);if(st.isFile()&&st.size>0&&st.size<=2097152)return {file,version:`${Math.floor(st.mtimeMs)}-${st.size}`};}catch{}}return null;}
async function render(size,entry,sharp=require('sharp')){const opts={limitInputPixels:4000000};if(entry){try{let input=entry.url?await require('./catalogRemoteMedia').remote(entry.url,{maxBytes:2000000}):await fs.readFile(entry.file),options=opts;if(entry.file?.endsWith('.ico')){const frame=icoPng(input);if(frame)input=frame;else{const dib=bitmap(input);if(!dib)throw Error('Unsupported ICO');input=dib.data;options={...opts,raw:dib.raw};}}return await sharp(input,options).resize(size,size,{fit:'contain',background:{r:255,g:255,b:255,alpha:0}}).png().toBuffer();}catch{if(entry.fallback)return render(size,entry.fallback,sharp);}}return sharp(bag,opts).resize(size,size).png().toBuffer();}
module.exports={source,render};
