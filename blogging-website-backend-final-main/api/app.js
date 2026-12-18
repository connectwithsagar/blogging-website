const express=require('express');
const jwt=require('jsonwebtoken');
const cors=require('cors');
const path=require('node:path');
const v=require('./validation');
const issuer='fieldnotes';
const missing=()=>new v.HttpError(404,'Not found.');
const scalarId=x=>String(x?._id??x?.id??x??'');
const publicAuthor=a=>({username:typeof a?.username==='string'?a.username:'Unknown author'});
const publicUser=u=>({username:u.username,email:u.email,bio:u.bio||''});
function articleResponse(a,user,detail=false){
  const data={slug:a.slug,title:a.title,description:a.description,tagList:Array.isArray(a.tagList)?a.tagList:[],
    author:publicAuthor(a.author),createdAt:a.createdAt,updatedAt:a.updatedAt,canEdit:!!user&&scalarId(a.author)===scalarId(user)};
  if(detail)data.body=a.body;
  return data;
}
function commentResponse(c,user){
  return {id:scalarId(c),body:c.body,author:publicAuthor(c.author),createdAt:c.createdAt,
    canDelete:!!user&&scalarId(c.author)===scalarId(user)};
}
function createApp({store,password,secret,origins=[],staticDir}){
  if(typeof secret!=='string'||Buffer.byteLength(secret)<32)throw Error('ACCESS_TOKEN_SECRET must contain at least 32 bytes.');
  const app=express();
  app.disable('x-powered-by');
  app.use(cors({origin:(origin,cb)=>cb(null,!origin||origins.includes(origin)),credentials:false}));
  app.use(express.json({limit:'160kb'}));
  app.use((req,res,next)=>{
    res.set('X-Content-Type-Options','nosniff');
    res.set('Referrer-Policy','no-referrer');
    res.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if(req.path.startsWith('/api/'))res.set('Cache-Control','no-store');
    next();
  });
  const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
  function token(u){return jwt.sign({},secret,{algorithm:'HS256',issuer,subject:scalarId(u),expiresIn:'1h'});}
  const auth=required=>wrap(async(req,res,next)=>{
    const header=req.get('Authorization');
    if(!header){if(required)throw new v.HttpError(401,'Sign in to continue.');return next();}
    if(!header.startsWith('Bearer ')||header.length>4096)throw new v.HttpError(401,'Invalid session.');
    let sub;
    try{sub=jwt.verify(header.slice(7),secret,{algorithms:['HS256'],issuer}).sub;v.id(sub);}
    catch{throw new v.HttpError(401,'Invalid or expired session.');}
    req.user=await store.userById(sub);
    if(!req.user)throw new v.HttpError(401,'Invalid session.');
    next();
  });
  // Small demo-only login/register limiter, per process and socket IP. Do not trust proxy-supplied headers.
  const attempts=new Map();
  function limitAuth(req,res,next){
    const now=Date.now(), key=req.ip;
    for(const [ip,entry] of attempts)if(entry.until<=now)attempts.delete(ip);
    let entry=attempts.get(key);
    if(!entry){
      if(attempts.size>=10000)return res.status(429).json({message:'Try again later.'});
      entry={count:0,until:now+15*60*1000};attempts.set(key,entry);
    }
    if(++entry.count>30)return res.status(429).json({message:'Too many authentication attempts. Try again later.'});
    next();
  }
  app.get('/api/health',wrap(async(req,res)=>{await store.ping();res.json({status:'ok'});}));
  app.post('/api/users',limitAuth,wrap(async(req,res)=>{
    const user=v.credentials(v.object(req.body,['user']).user,true);
    const created=await store.createUser({username:user.username,email:user.email,password:await password.hash(user.password)});
    res.status(201).json({user:{...publicUser(created),token:token(created)}});
  }));
  app.post('/api/users/login',limitAuth,wrap(async(req,res)=>{
    const input=v.credentials(v.object(req.body,['user']).user);
    const user=await store.userByEmail(input.email);
    if(!user||!await password.compare(input.password,user.password))throw new v.HttpError(401,'Invalid credentials.');
    res.json({user:{...publicUser(user),token:token(user)}});
  }));
  app.get('/api/user',auth(true),wrap(async(req,res)=>res.json({user:publicUser(req.user)})));
  app.put('/api/user',auth(true),wrap(async(req,res)=>{
    const updated=await store.updateProfile(scalarId(req.user),v.profile(v.object(req.body,['user']).user));
    if(!updated)throw missing();
    res.json({user:publicUser(updated)});
  }));
  const feed=wrap(async(req,res)=>{
    const filter=v.page(req.query);
    const {items,total}=await store.listArticles(filter);
    res.json({articles:items.map(a=>articleResponse(a,req.user)),articlesCount:total});
  });
  app.get(['/api/articles','/api/articles/feed'],auth(false),feed);
  app.get('/api/tags',wrap(async(req,res)=>res.json({tags:await store.tags()})));
  app.post('/api/articles',auth(true),wrap(async(req,res)=>{
    const input=v.article(v.object(req.body,['article']).article);
    const a=await store.createArticle({...input,slug:v.slug(input.title),author:scalarId(req.user)});
    res.status(201).json({article:articleResponse(a,req.user,true)});
  }));
  app.get('/api/articles/:slug',auth(false),wrap(async(req,res)=>{
    const a=await store.articleBySlug(v.articleSlug(req.params.slug));
    if(!a)throw missing();
    res.json({article:articleResponse(a,req.user,true)});
  }));
  app.put('/api/articles/:slug',auth(true),wrap(async(req,res)=>{
    const input=v.article(v.object(req.body,['article']).article);
    const a=await store.updateArticle(v.articleSlug(req.params.slug),scalarId(req.user),input);
    if(!a)throw missing();
    res.json({article:articleResponse(a,req.user,true)});
  }));
  app.delete('/api/articles/:slug',auth(true),wrap(async(req,res)=>{
    if(!await store.archiveArticle(v.articleSlug(req.params.slug),scalarId(req.user)))throw missing();
    res.status(204).end();
  }));
  app.get('/api/articles/:slug/comments',auth(false),wrap(async(req,res)=>{
    const a=await store.articleBySlug(v.articleSlug(req.params.slug));
    if(!a)throw missing();
    const pagination=v.page(req.query);
    const {items,total}=await store.listComments(scalarId(a),pagination);
    res.json({comments:items.map(c=>commentResponse(c,req.user)),commentsCount:total});
  }));
  app.post('/api/articles/:slug/comments',auth(true),wrap(async(req,res)=>{
    const a=await store.articleBySlug(v.articleSlug(req.params.slug));
    if(!a)throw missing();
    const input=v.object(v.object(req.body,['comment']).comment,['body']);
    const c=await store.createComment({body:v.text(input.body,1,2000),article:scalarId(a),author:scalarId(req.user)});
    res.status(201).json({comment:commentResponse(c,req.user)});
  }));
  app.delete('/api/articles/:slug/comments/:id',auth(true),wrap(async(req,res)=>{
    const a=await store.articleBySlug(v.articleSlug(req.params.slug));
    if(!a||!await store.deleteComment(v.id(req.params.id),scalarId(a),scalarId(req.user)))throw missing();
    res.status(204).end();
  }));
  app.use('/api',(req,res)=>res.status(404).json({message:'Not found.'}));
  if(staticDir){
    app.use(express.static(staticDir,{index:false}));
    app.get('*',(req,res)=>res.sendFile(path.join(staticDir,'index.html')));
  }
  app.use((err,req,res,next)=>{
    if(res.headersSent)return next(err);
    if(err.code===11000)return res.status(409).json({message:'An account or article already exists.'});
    if(err.type==='entity.too.large')return res.status(413).json({message:'Request is too large.'});
    if(err.type==='entity.parse.failed')return res.status(400).json({message:'Invalid JSON.'});
    if(err instanceof v.HttpError)return res.status(err.status).json({message:err.message});
    if(err.name==='ValidationError'||err.name==='CastError')return res.status(400).json({message:'Invalid request fields.'});
    console.error('Request failed:',err.name||'Error');
    res.status(500).json({message:'Unable to complete the request.'});
  });
  return app;
}
module.exports={createApp};
