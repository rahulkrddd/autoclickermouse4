'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const png=Buffer.from('89504e470d0a1a0a','hex');
function icoPng(data){if(data.length<6||data.readUInt16LE(0)!==0||data.readUInt16LE(2)!==1)return null;let best;
 for(let i=0;i<data.readUInt16LE(4)&&6+16*(i+1)<=data.length;i++){const p=6+16*i,size=data.readUInt32LE(p+8),offset=data.readUInt32LE(p+12);if(size>8&&offset>=6&&offset+size<=data.length&&data.subarray(offset,offset+8).equals(png)&&(!best||size>best.length))best=data.subarray(offset,offset+size);}return best;}
async function snapshot(branding){try{const name=String(branding.invoiceLogo||branding.logo||'').match(/^\/logo\/([a-z0-9_-]+\.(?:ico|png|jpe?g))$/i)?.[1];if(!name)return null;const dir=path.resolve(__dirname,'../../multiwebsite/logo'),file=path.join(dir,name),st=await fs.lstat(file);if(!st.isFile()||st.size>524288)return null;const raw=await fs.readFile(file),data=name.toLowerCase().endsWith('.ico')?icoPng(raw):raw;if(!data)return null;const resized=await require('sharp')(data,{limitInputPixels:2000000}).resize({width:260,height:120,fit:'inside',withoutEnlargement:true}).png().toBuffer();if(resized.length<=131072)return resized.toString('base64');}catch{}return null;}
module.exports={snapshot,icoPng};
