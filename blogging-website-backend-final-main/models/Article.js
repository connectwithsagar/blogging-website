const mongoose=require('mongoose');
const articleSchema=new mongoose.Schema({
 slug:{type:String,required:true,unique:true,lowercase:true,index:true},
 title:{type:String,required:true},description:{type:String,required:true},body:{type:String,required:true},
 tagList:[String],author:{type:mongoose.Schema.Types.ObjectId,ref:'User'},
 favoritesCount:{type:Number,default:0},
 comments:[{type:mongoose.Schema.Types.ObjectId,ref:'Comment'}], // legacy reference; new reads query Comment.article
 deletedAt:Date
},{timestamps:true});
articleSchema.index({deletedAt:1,createdAt:-1});
module.exports=mongoose.model('Article',articleSchema);
