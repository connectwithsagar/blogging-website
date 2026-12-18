const mongoose=require('mongoose');
const commentSchema=new mongoose.Schema({
 body:{type:String,required:true},author:{type:mongoose.Schema.Types.ObjectId,ref:'User'},
 article:{type:mongoose.Schema.Types.ObjectId,ref:'Article'}
},{timestamps:true});
commentSchema.index({article:1,createdAt:-1});
module.exports=mongoose.model('Comment',commentSchema);
