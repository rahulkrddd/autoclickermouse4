'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
function load(){
 const docs=[],key=Buffer.alloc(32,7),Group={
  findOne(q){const d=docs.find(x=>x.authorizedSessions.includes(q.authorizedSessions));return{select(){return this},session:async()=>d,then(resolve,reject){return Promise.resolve(d).then(resolve,reject)}}},
  async create(rows){const x={...rows[0],_id:'group'+(docs.length+1),siteId:'site-a',version:1};docs.push(x);return[x]},
  exists:async q=>docs.some(x=>x._id===q._id&&x.authorizedSessions.includes(q.authorizedSessions)),
  find:()=>({select:()=>({lean:async()=>docs})}),
  findById:id=>({select:async()=>docs.find(x=>x._id===id)}),
  async updateOne(q,u){const d=docs.find(x=>x._id===q._id);if(!d)return;if(u.$set)Object.assign(d,u.$set);if(u.$inc)for(const [k,v] of Object.entries(u.$inc))d[k]=(d[k]||0)+v;if(u.$addToSet)d.authorizedSessions=[...new Set([...d.authorizedSessions,u.$addToSet.authorizedSessions])];},
  async updateMany(q,u){for(const d of docs)if(d.authorizedSessions.includes(q.authorizedSessions))d.authorizedSessions=d.authorizedSessions.filter(x=>x!==u.$pull.authorizedSessions)}
 };
 const module={exports:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../services/gift/pinGroups.js'),'utf8'),{module,Buffer,Date,Error,Math,String,RegExp,require:n=>({'node:crypto':crypto,'../../models/GiftPinGroup':Group,'../../models/GiftCard':{},'../payment/core/paymentOrchestrator':{digest:x=>'hash-'+x},'./rules':{key:()=>key}})[n]});return{pin:module.exports,docs};
}
test('PIN is six digits, encrypted at rest, and reused only for the authorized session group',async()=>{const {pin,docs}=load();const a=await pin.issueGroup('hash-session-a','site-a');assert.match(pin.reveal(a),/^\d{6}$/);assert.equal(a.pinHash.includes(pin.reveal(a)),false);assert.equal(a.pinCipher.includes(pin.reveal(a)),false);assert.equal((await pin.issueGroup('hash-session-a','site-a'))._id,a._id);assert.notEqual((await pin.issueGroup('hash-session-b','site-a'))._id,a._id);
 assert.equal(docs.length,2);assert.equal(await pin.authorized({sessionID:'session-a'},a._id),true);});
test('PIN change revokes other sessions and logout revokes current access',async()=>{const {pin,docs}=load();const g=await pin.issueGroup('hash-session-a','site-a');docs[0].authorizedSessions.push('hash-session-b');await pin.change({sessionID:'session-a'},g._id,'004829');assert.equal(pin.reveal(docs[0]),'004829');assert.equal(Array.from(docs[0].authorizedSessions).join(','),'hash-session-a');await pin.logout({sessionID:'session-a'});assert.equal(docs[0].authorizedSessions.length,0);});
