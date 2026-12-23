'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const g=require('../public/js/catalog-gallery'),p=require('../public/js/catalog-video-providers'),r=require('../services/catalogRemoteMedia'),s=require('../services/catalogMediaService');
const yt='https://www.youtube.com/shorts/NYvgntWtL8o',ig='https://www.instagram.com/reel/Cb123abcd/',tt='https://www.tiktok.com/@shop/video/7171234567890123456',fb='https://www.facebook.com/reel/123456789012345/';
test('provider frames keep scoped origins and choose content-responsive layout',()=>{const v=g.videos([yt,ig,tt,fb].map(url=>({url})));assert.deepEqual(v.map(g.profile),['portrait','social','portrait','portrait']);assert.deepEqual(v.map(row=>new URL(p.embed(row)).hostname),['www.youtube-nocookie.com','www.instagram.com','www.tiktok.com','www.facebook.com']);assert.equal(g.profile(g.videos([{url:'https://youtu.be/NYvgntWtL8o'}])[0]),'landscape');});
test('TikTok uses documented optional UI settings while YouTube retains playback controls',()=>{const tk=new URL(p.embed({url:tt}));assert.equal(tk.searchParams.get('closed_caption'),'0');assert.equal(tk.searchParams.get('fullscreen_button'),'0');assert.equal(tk.searchParams.get('description'),'0');assert.equal(new URL(p.embed({url:yt})).searchParams.get('controls'),'1');});
test('wrap, thumbnail retries and no leading blank slide for video-only products',()=>{assert.equal(g.wrap(-1,4),3);assert.equal(g.wrap(4,4),0);assert.equal(g.swipe(75,3),-1);assert.equal(g.swipe(-75,3),1);assert.equal(g.swipe(11,70),0);const v=g.sequence([],[{url:yt}]);assert.equal(v.length,1);const img={};p.watchImage(img,v[0].thumbs);assert.match(img.src,/hqdefault/);img.onerror();img.onerror();img.onerror();assert.equal(img.src,p.placeholder);});
test('non-video URLs rejected; detected restriction never creates an embed',()=>{assert.throws(()=>p.parse('https://i.ytimg.com/vi/NYvgntWtL8o/hqdefault.jpg'));assert.throws(()=>p.parse('https://www.youtube.com.evil.example/watch?v=NYvgntWtL8o'));assert.equal(p.embed({url:fb,status:'restricted'}),'');});
test('remote-image policy keeps private destinations out and stages a decoded image',async()=>{const sharp=require('sharp');assert.equal(r.publicAddress('10.1.1.1',4),false);assert.equal(r.publicAddress('::ffff:127.0.0.1',6),false);assert.match(r.imageTarget('https://drive.google.com/file/d/abc-123/view','').url,/id=abc-123/);const png=await sharp({create:{width:10,height:20,channels:3,background:'blue'}}).png().toBuffer();const out=await r.importImage('https://example.com/image',{download:async()=>png});assert.equal(out.mimetype,'image/webp');await assert.rejects(r.importImage('https://example.com/page',{download:async()=>Buffer.from('<html>no</html>')}),/readable image/);});
test('TikTok metadata can supply a poster without storing provider markup',async()=>{const v=await s.verify(tt,{fetcher:async u=>{assert.equal(u.hostname,'www.tiktok.com');return {ok:true,json:async()=>({html:'<script>unused</script>',thumbnail_url:'https://cdn.example.com/thumb.webp'})};}});assert.equal(v.status,'verified');assert.equal(v.thumbnailUrl,'https://cdn.example.com/thumb.webp');assert.equal(v.html,undefined);});

test('option cards omit base-only specs and never invent a missing size',()=>{
 const spec={Color:'White',Material:'White cement / plaster craft material'};
 assert.deepEqual(g.variationLabels(spec,[{color:'Blue',size:'12',material:''}]),['Color: White','Color: Blue · Size: 12']);
 assert.equal(g.optionDetails(spec,null).Material,spec.Material);
});
test('option cards keep declared differences but omit shared specifications',()=>{
 assert.deepEqual(g.variationLabels({Color:'White',Size:'10',Material:'Plaster',Style:'Classic'},[{color:'Blue',size:'12',style:' CLASSIC '},{color:'Green',material:'Resin',additionalAttributes:[{attributeName:' Finish ',attributeValue:'Gloss'}]}]),['Color: White · Size: 10 · Material: Plaster','Color: Blue · Size: 12 · Material: Plaster','Color: Green · Size: 10 · Material: Resin · Finish: Gloss']);
});
test('duplicate labels remain distinguishable',()=>{
 assert.deepEqual(g.variationLabels({},[{Color:'Blue',size:0},{color:'Blue',Size:'0'}]),['Standard option','Color: Blue · Size: 0 · Option 2','Color: Blue · Size: 0 · Option 3']);
});
