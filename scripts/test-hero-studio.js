'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const H=require('../public/js/hero-renderer');
const clone=x=>JSON.parse(JSON.stringify(x));
const settingPath=require.resolve('../models/Setting');
let row=null;
// Unit-test the service against a minimal in-memory model, including its revision filter.
require.cache[settingPath]={id:settingPath,filename:settingPath,loaded:true,exports:{
 findOne:({key})=>({select:()=>({lean:async()=>row?.key===key?clone(row):null})}),
 create:async doc=>{if(row)throw Object.assign(Error('duplicate'),{code:11000});row=clone(doc);},
 updateOne:async(q,{$set})=>{if(row?.key!==q.key||row.value.revision!==q['value.revision'])return {matchedCount:0};row={...row,...clone($set)};return {matchedCount:1};}
}};
const S=require('../services/homepageHeroService');
const seed=()=>S.seed(path.join(__dirname,'../multiwebsite/redesign/default.js'));
test('current theme copy and per-device defaults are imported',()=>{
 for(const name of ['default','site-a','site-b','site-c']){const d=S.seed(path.join(__dirname,`../multiwebsite/redesign/${name}.js`));assert.equal(d.blocks.length,3);assert.ok(d.blocks.every(b=>b.text.trim()));}
 const d=seed();assert.match(d.blocks[1].text,/Little creations\.\nBig smiles\./);assert.notEqual(d.blocks[1].devices.desktop.size,d.blocks[1].devices.mobile.size);
});
test('normalizer rejects unsafe links and escapes markup; one semantic heading',()=>{
 const raw={blocks:[{kind:'heading',id:'heading',text:'<img src=x onerror=alert(1)>\nBig smiles.'},{kind:'heading',text:'second'},{kind:'button',url:'javascript:alert(1)',text:'Shop'},{kind:'image',url:'//example.com/a.png'},{kind:'text',id:'heading',text:'hello'}],background:{mode:'image',url:"https://example.com/a');bad"}};
 const d=H.normalize(raw);assert.equal(d.background.url,'');assert.equal(d.blocks[1].url,'');assert.equal(d.blocks[2].url,'');assert.equal(new Set(d.blocks.map(b=>b.id)).size,d.blocks.length);
 const html=H.render(d);assert.equal((html.match(/<h1>/g)||[]).length,1);assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('javascript:'));assert.deepEqual(H.normalize(d),d);
});
test('draft isolation, optimistic revision, publish, and rollback to the original Hero',async()=>{
 const d=seed(),initial=await S.read();assert.equal(initial.revision,0);
 const saved=await S.write('draft',{revision:0,design:d},'test');assert.equal(saved.published,null);assert.equal(saved.revision,1);
 await assert.rejects(S.write('publish',{revision:0,design:d},'test'),{status:409});
 const outcomes=await Promise.allSettled([S.write('publish',{revision:1,design:d},'test'),S.write('publish',{revision:1,design:d},'test')]);assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);assert.equal(outcomes.find(x=>x.status==='rejected').reason.status,409);
 const live=await S.read();assert.equal(live.published.blocks[1].text,d.blocks[1].text);
 const home=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),output=S.inject(home,live.published);
 assert.ok(output.includes('class="hs-hero"'));assert.ok(!output.includes('<section class="hero">'));assert.ok(output.includes('id="grid"'));assert.ok(output.includes('container:hs'));
 const restored=await S.write('restore',{revision:2},'test');assert.equal(restored.published,null);assert.equal(S.inject(home,restored.published),home);assert.deepEqual(restored.draft,d);
});
