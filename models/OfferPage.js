const mongoose=require('mongoose');

const announcementSchema=new mongoose.Schema({
  enabled:{type:Boolean,default:false},
  text:{type:String,trim:true,maxlength:180,default:''},
  backgroundColor:{type:String,default:'#1f2937'},
  textColor:{type:String,default:'#ffffff'},
  secondaryColor:{type:String,default:'#7c3aed'},
  textSize:{type:String,enum:['small','normal','large'],default:'normal'},
  backgroundStyle:{type:String,enum:['solid','gradient'],default:'solid'},
  animation:{type:String,enum:['none','slide','fade','pulse'],default:'none'},
  animationSpeed:{type:String,enum:['slow','normal','fast'],default:'normal'}
},{_id:false});

const destinationSchema=new mongoose.Schema({
  type:{type:String,enum:['home','category','product','coupon','custom'],required:true},
  value:{type:String,trim:true,maxlength:500,default:''}
},{_id:false});

const card=new mongoose.Schema({
  title:{type:String,required:true,trim:true,maxlength:100},
  eyebrow:{type:String,trim:true,maxlength:50},description:{type:String,trim:true,maxlength:400},
  badge:{type:String,trim:true,maxlength:40},couponCode:{type:String,trim:true,uppercase:true,maxlength:40},
  imageUrl:{type:String,trim:true,maxlength:1500},buttonText:{type:String,trim:true,maxlength:40,default:''},
  destination:{type:destinationSchema,default:undefined},
  buttonUrl:{type:String,trim:true,maxlength:500,default:''},startsAt:Date,endsAt:Date,showBeforeLaunch:{type:Boolean,default:false},
  priority:{type:Number,default:0,min:0,max:999},active:{type:Boolean,default:true}
},{_id:true});

const schema=new mongoose.Schema({
  siteId:{type:String,required:true,unique:true,index:true},enabled:{type:Boolean,default:true},
  navLabel:{type:String,default:'Offers',trim:true,maxlength:24},heroEyebrow:{type:String,default:'EXCLUSIVE SAVINGS',trim:true,maxlength:50},
  heroTitle:{type:String,default:'Offers made for you',trim:true,maxlength:100},
  heroSubtitle:{type:String,default:'Discover limited-time savings selected by this store.',trim:true,maxlength:300},
  heroImageUrl:{type:String,trim:true,maxlength:1500},
  announcement:{type:String,trim:true,maxlength:180},
  announcementConfig:{type:announcementSchema,default:()=>({})},
  featuredCouponCode:{type:String,trim:true,uppercase:true,maxlength:40},featureCouponEnabled:{type:Boolean,default:true},showCountdown:{type:Boolean,default:true},
  offers:{type:[card],default:[]}
},{timestamps:true,versionKey:false});

module.exports=mongoose.model('OfferPage',schema);
