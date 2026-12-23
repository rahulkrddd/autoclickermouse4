'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),M=require('../public/js/video-studio-model');
async function scan(root){const clips=[],posters=[];let visited=0;
 async function walk(parts,depth){if(depth>6||visited>=5000)return;let entries;try{entries=await fs.readdir(path.join(root,...parts),{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}
 for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name))){if(++visited>5000)break;if(e.name.startsWith('.')||/[\\%?#:\x00-\x1f]/.test(e.name))continue;const next=[...parts,e.name],rel=next.join('/');if(e.isDirectory())await walk(next,depth+1);else if(e.isFile()){const item={path:rel,folder:parts.join('/'),name:e.name};if(M.media(rel))clips.push(item);else if(M.media(rel,true))posters.push(item);}}}
 await walk(['video'],0);await walk(['Video'],0);return {clips,posters};}
module.exports={scan};
