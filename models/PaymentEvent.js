const mongoose=require('mongoose'),siteScopedPlugin=require('../plugins/siteScopedPlugin');
const schema=new mongoose.Schema({gateway:String,eventId:String,eventType:String,gatewayOrderId:String,receivedCount:{type:Number,default:0},processedAt:Date,lastError:String},{timestamps:true});
schema.index({siteId:1,gateway:1,eventId:1},{unique:true});schema.plugin(siteScopedPlugin);module.exports=mongoose.model('PaymentEvent',schema);
