'use strict';
const mongoose=require('mongoose');
const schema=new mongoose.Schema({orderId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},paymentId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},pinGroupId:{type:mongoose.Schema.Types.ObjectId,index:true},faceMinor:{type:Number,required:true,immutable:true},balanceMinor:{type:Number,required:true,min:0},redeemedLifetimeMinor:{type:Number,min:0,default:0},reservedMinor:{type:Number,min:0,default:0},mode:{type:String,enum:['sandbox','production'],default:'sandbox',immutable:true},state:{type:String,enum:['active','refund_pending','refunded'],default:'active'},currency:{type:String,required:true,immutable:true},issuedAt:{type:Date,required:true,immutable:true},expiresAt:{type:Date,required:true,immutable:true},codeHash:{type:String,required:true,select:false,immutable:true},last4:{type:String,required:true,immutable:true},suspended:{type:Boolean,default:false},shareHash:{type:String,select:false},shareCiphertext:{type:String,select:false},ciphertext:{type:String,required:true,select:false,immutable:true}},{timestamps:true});
schema.index({siteId:1,orderId:1},{unique:true,name:'gift_site_order'});
schema.index({siteId:1,paymentId:1},{unique:true,name:'gift_site_payment'});
schema.index({siteId:1,codeHash:1},{unique:true,name:'gift_site_code'});
schema.index({siteId:1,shareHash:1},{name:'gift_site_share',partialFilterExpression:{suspended:{type:Boolean,default:false},shareHash:{$type:'string'}}});
schema.plugin(require('../plugins/siteScopedPlugin'));
module.exports=mongoose.model('GiftCard',schema);
