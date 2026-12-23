'use strict';
const mongoose=require('mongoose');
const schema=new mongoose.Schema({siteId:{type:String,required:true,index:true},endpoint:{type:String,required:true},endpointHash:{type:String,required:true},keys:{p256dh:String,auth:String},preferences:{offers:{type:Boolean,default:false},orders:{type:Boolean,default:false}},active:{type:Boolean,default:true},vapidPublicKey:String,lastSeenAt:Date,lastSentAt:Date,failedAt:Date},{timestamps:true,collection:'push_subscriptions'});
schema.index({siteId:1,endpointHash:1},{unique:true});schema.index({siteId:1,active:1,'preferences.offers':1});
module.exports=mongoose.model('PushSubscription',schema);
