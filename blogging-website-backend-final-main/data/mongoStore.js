const mongoose=require('mongoose');
const User=require('../models/User');
const Article=require('../models/Article');
const Comment=require('../models/Comment');
const visible={deletedAt:null};
const escapedRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const author=query=>query.populate({path:'author',select:'username'}).lean();
function createMongoStore(){
 return {
  ping:()=>mongoose.connection.db.admin().ping(),
  userById:id=>User.findById(id).lean(),
  userByEmail:email=>User.findOne({email}).select('+password').lean(),
  createUser:async fields=>(await User.create(fields)).toObject(),
  updateProfile:(id,fields)=>User.findByIdAndUpdate(id,{$set:fields},{new:true,runValidators:true}).lean(),
  async listArticles({tag,q,limit,offset}){
   const filter={...visible};
   if(tag)filter.tagList=tag;
   if(q){const re=new RegExp(escapedRegex(q),'i');filter.$or=[{title:re},{description:re}];}
   const [items,total]=await Promise.all([author(Article.find(filter).sort({createdAt:-1,_id:-1}).skip(offset).limit(limit).select('-body -comments')),Article.countDocuments(filter)]);
   return {items,total};
  },
  tags:async()=> (await Article.distinct('tagList',visible)).filter(s=>typeof s==='string').sort().slice(0,100),
  articleBySlug:slug=>author(Article.findOne({slug,...visible})),
  async createArticle(fields){const a=await Article.create(fields);return author(Article.findById(a._id));},
  updateArticle:(slug,owner,fields)=>author(Article.findOneAndUpdate({slug,author:owner,...visible},{$set:fields},{new:true,runValidators:true})),
  archiveArticle:async(slug,owner)=>(await Article.updateOne({slug,author:owner,...visible},{$set:{deletedAt:new Date()}})).modifiedCount===1,
  async listComments(article,{limit,offset}){
   const [items,total]=await Promise.all([author(Comment.find({article}).sort({createdAt:-1,_id:-1}).skip(offset).limit(limit)),Comment.countDocuments({article})]);return {items,total};
  },
  async createComment(fields){const c=await Comment.create(fields);return author(Comment.findById(c._id));},
  deleteComment:async(id,article,owner)=>(await Comment.deleteOne({_id:id,article,author:owner})).deletedCount===1
 };
}
module.exports={createMongoStore};
