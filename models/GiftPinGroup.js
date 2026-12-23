'use strict';
const mongoose=require('mongoose');
const schema=new mongoose.Schema({
 pinHash:{type:String,required:true,select:false},pinCipher:{type:String,required:true,select:false},
 authorizedSessions:{type:[String],default:[],select:false},version:{type:Number,default:1},
 failedAttempts:{type:Number,default:0},lockedUntil:{type:Date,default:null},
 lastChangedAt:{type:Date,default:Date.now}
},{timestamps:true});
schema.index({siteId:1,authorizedSessions:1},{name:'gift_pin_session'});
schema.plugin(require('../plugins/siteScopedPlugin'));
module.exports=mongoose.model('GiftPinGroup',schema);
