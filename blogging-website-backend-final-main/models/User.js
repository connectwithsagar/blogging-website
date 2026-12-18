const mongoose=require('mongoose');
const userSchema=new mongoose.Schema({
 username:{type:String,required:true,unique:true,lowercase:true},
 email:{type:String,required:true,unique:true,lowercase:true},
 password:{type:String,required:true,select:false},
 bio:{type:String,default:'',maxlength:300}
});
module.exports=mongoose.model('User',userSchema);
