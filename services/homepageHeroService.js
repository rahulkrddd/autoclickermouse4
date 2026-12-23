'use strict';
const fs=require('node:fs'),path=require('node:path');
const Setting=require('../models/Setting');
const Hero=require('../public/js/hero-renderer');
const KEY='homepageHero';
const CSS=fs.readFileSync(path.join(__dirname,'../public/css/hero-renderer.css'),'utf8');
const empty=()=>({revision:0,draft:null,published:null,previous:null,canRestore:false});
async function read(){return (await Setting.findOne({key:KEY}).select('value').lean())?.value||empty();}
function seed(themeFile){
 const source=fs.readFileSync(themeFile,'utf8'),name=path.basename(themeFile);
 const get=(k,fallback)=>source.match(new RegExp(`\\b${k}:\\s*'([^'\\n]*)'`))?.[1]??fallback;
 const gifting=!['site-a.js','site-c.js'].includes(name);
 return Hero.normalize({background:{start:get('heroStart',name==='site-c.js'?'#f4f6ff':'#fff8fb'),end:get('heroEnd',name==='site-c.js'?'#e7eaff':'#f5e8ff'),angle:name==='site-a.js'?115:120,glow:gifting},frames:{desktop:{padding:gifting?50:58,inset:36,gap:12,width:1600},tablet:{padding:34,inset:24},mobile:{padding:22,inset:12,gap:8}},blocks:[
  {id:'badge',kind:'badge',text:get('badge',''),devices:{desktop:{size:16},mobile:{size:10}}},
  {id:'heading',kind:'heading',text:[get('headingLine1',''),get('headingLine2','')].join('\n'),line:1.08,spacing:-1.3,devices:{desktop:{size:76,width:70},tablet:{size:49,width:85},mobile:{size:34,width:100}}},
  {id:'description',kind:'description',text:get('description',''),devices:{desktop:{size:23,width:55},tablet:{size:18,width:80},mobile:{size:14,width:100}}}
 ]});
}
function failure(status,message){return Object.assign(Error(message),{status});}
async function write(action,body,actor){
 const expected=body?.revision;if(!Number.isSafeInteger(expected)||expected<0)throw failure(400,'A valid revision is required.');
 const before=await read();if(before.revision!==expected)throw failure(409,'Another tab changed this Hero. Reload the saved version before retrying.');
 const next={...before,revision:expected+1};
 if(action==='restore'){
  if(!before.canRestore)throw failure(400,'There is no previous published version.');
  next.published=before.previous;next.previous=before.published;
 }else{
  if(!body.design||body.design.version!==1||!Array.isArray(body.design.blocks))throw failure(400,'Invalid Hero design.');
  const design=Hero.normalize(body.design);
  if(action==='publish'&&design.enabled){
   if(!design.blocks.some(b=>b.kind==='heading'&&b.text.trim()&&Hero.devices.every(d=>!(b.devices[d]||b.devices.desktop).hidden)))throw failure(400,'Keep a non-empty heading visible on every device, or hide the entire Hero.');
   if(design.background.mode==='image'&&!design.background.url)throw failure(400,'Enter a valid background image URL.');
   if(design.blocks.some(b=>['button','image'].includes(b.kind)&&!b.url&&Hero.devices.some(d=>!(b.devices[d]||b.devices.desktop).hidden)))throw failure(400,'Visible buttons and images need a valid URL.');
  }
  next.draft=design;
  if(action==='publish'){next.previous=before.published;next.published=design;next.canRestore=true;}
 }
 const query={key:KEY,'value.revision':expected};
 try{
  if(expected===0)await Setting.create({key:KEY,value:next,updatedBy:actor});
  else if(!(await Setting.updateOne(query,{$set:{value:next,updatedBy:actor}})).matchedCount)throw failure(409,'Another tab saved first. Reload the saved version before retrying.');
 }catch(e){if(e.code===11000)throw failure(409,'Another tab saved first. Reload the saved version before retrying.');throw e;}
 return next;
}
function inject(html,published){if(!published)return html;return html.replace(/<section class="hero">[\s\S]*?<\/section>/,()=>Hero.render(published)).replace('</head>',()=>`<style>${CSS}</style></head>`);}
module.exports={read,seed,write,inject};
