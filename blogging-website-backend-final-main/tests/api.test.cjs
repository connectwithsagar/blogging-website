const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {createHash,randomBytes}=require('node:crypto');
const jwt=require('jsonwebtoken');
const {createApp}=require('../api/app');

function fixture(){
 const users=[],articles=[],comments=[];
 const id=()=>randomBytes(12).toString('hex');
 const visible=()=>articles.filter(a=>!a.deletedAt);
 const userById=id=>users.find(u=>u._id===id);
 const populate=a=>({...a,author:userById(a.author)});
 const paginate=(items,{offset,limit})=>({total:items.length,items:items.slice(offset,offset+limit).map(populate)});
 return {
  ping:async()=>true, userById, userByEmail:email=>users.find(u=>u.email===email),
  createUser(fields){if(users.some(u=>u.email===fields.email||u.username===fields.username))throw Object.assign(new Error('duplicate'),{code:11000});const u={_id:id(),...fields};users.push(u);return u;},
  updateProfile(id,fields){return Object.assign(userById(id),fields);},
  listArticles(p){return paginate(visible().filter(a=>(!p.tag||a.tagList.includes(p.tag))&&(!p.q||(a.title+' '+a.description).toLowerCase().includes(p.q.toLowerCase()))),p);},
  tags:()=>[...new Set(visible().flatMap(a=>a.tagList))],
  articleBySlug(slug){const a=visible().find(a=>a.slug===slug);return a&&populate(a);},
  createArticle(fields){const a={_id:id(),createdAt:new Date(),...fields};articles.push(a);return populate(a);},
  updateArticle(slug,owner,fields){const a=visible().find(a=>a.slug===slug&&a.author===owner);return a&&populate(Object.assign(a,fields));},
  archiveArticle(slug,owner){const a=visible().find(a=>a.slug===slug&&a.author===owner);if(!a)return false;a.deletedAt=new Date();return true;},
  listComments:(article,p)=>paginate(comments.filter(c=>c.article===article),p),
  createComment(fields){const c={_id:id(),createdAt:new Date(),...fields};comments.push(c);return populate(c);},
  deleteComment(id,article,owner){const i=comments.findIndex(c=>c._id===id&&c.article===article&&c.author===owner);if(i<0)return false;comments.splice(i,1);return true;}
 };
}
async function client(t){
 // Deterministic password adapter is used only for this disposable test fixture.
 const digest=x=>createHash('sha256').update(x).digest('hex');
 const app=createApp({store:fixture(),password:{hash:async x=>digest(x),compare:async(x,h)=>digest(x)===h},secret:randomBytes(32).toString('hex')});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 return async(method,path,body,token)=>{
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
  return {status:r.status,data:r.status===204?null:await r.json()};
 };
}
const pw='sample-passphrase-only';
const register=async(call,name)=>{const r=await call('POST','/users',{user:{username:name,email:name+'@example.test',password:pw}});assert.equal(r.status,201);return r.data.user;};
const draft={title:'A note about testing',description:'A short introduction',body:'A complete article.',tagList:['testing']};
const publish=async(call,token,article=draft)=>{const r=await call('POST','/articles',{article},token);assert.equal(r.status,201);return r.data.article;};
test('health, registration, minimal JWT claims and private account',async t=>{
 const c=await client(t);assert.equal((await c('GET','/health')).status,200);
 const u=await register(c,'alice');assert.deepEqual(Object.keys(jwt.decode(u.token)).sort(),['exp','iat','iss','sub']);assert.equal(u.password,undefined);
 assert.equal((await c('GET','/user')).status,401);
 const me=await c('GET','/user',null,u.token);assert.equal(me.data.user.email,'alice@example.test');assert.equal(me.data.user.password,undefined);
 assert.equal((await c('GET','/user',null,'fake')).status,401);
});
test('login and duplicate registration',async t=>{
 const c=await client(t);await register(c,'alice');
 const bad=await c('POST','/users/login',{user:{email:'alice@example.test',password:'wrong'}});
 const absent=await c('POST','/users/login',{user:{email:'none@example.test',password:'wrong'}});
 assert.equal(bad.status,401);assert.deepEqual(bad,absent);
 assert.equal((await c('POST','/users/login',{user:{email:'alice@example.test',password:pw}})).status,200);
 assert.equal((await c('POST','/users',{user:{username:'alice',email:'alice@example.test',password:pw}})).status,409);
});
test('validation rejects unexpected keys and invalid pagination',async t=>{
 const c=await client(t);const u=await register(c,'alice');
 assert.equal((await c('POST','/articles',{article:{...draft,author:'someone'}},u.token)).status,400);
 assert.equal((await c('GET','/articles?limit=51')).status,400);
 assert.equal((await c('PUT','/user',{user:{bio:'hello',email:'x@example.test'}},u.token)).status,400);
 assert.equal((await c('PUT','/user',{user:{bio:'hello'}},u.token)).data.user.bio,'hello');
});
test('public feed search and unique slugs',async t=>{
 const c=await client(t);const u=await register(c,'alice');const a=await publish(c,u.token);const b=await publish(c,u.token);
 assert.notEqual(a.slug,b.slug);
 const feed=await c('GET','/articles?q=testing&tag=testing&limit=1');assert.equal(feed.data.articlesCount,2);assert.equal(feed.data.articles.length,1);assert.equal(feed.data.articles[0].body,undefined);assert.equal(feed.data.articles[0].author.email,undefined);
 assert.equal((await c('GET','/articles/'+a.slug)).data.article.body,draft.body);
});
test('article updates and archival are author-only',async t=>{
 const c=await client(t);const a=await register(c,'alice');const b=await register(c,'bobby');
 assert.equal((await c('POST','/articles',{article:draft})).status,401);
 const article=await publish(c,a.token);const path='/articles/'+article.slug;
 assert.equal((await c('PUT',path,{article:draft},b.token)).status,404);
 assert.equal((await c('DELETE',path,null,b.token)).status,404);
 assert.equal((await c('PUT',path,{article:{...draft,title:'Edited'}},a.token)).data.article.title,'Edited');
 assert.equal((await c('DELETE',path,null,a.token)).status,204);
 assert.equal((await c('GET',path)).status,404);assert.equal((await c('GET','/articles')).data.articlesCount,0);
});
test('comment deletion requires both author and article match',async t=>{
 const c=await client(t);const a=await register(c,'alice');const b=await register(c,'bobby');
 const x=await publish(c,a.token);const y=await publish(c,a.token);
 const p='/articles/'+x.slug+'/comments';
 assert.equal((await c('POST',p,{comment:{body:'Hi'}})).status,401);
 const r=await c('POST',p,{comment:{body:'Hi'}},b.token);assert.equal(r.status,201);const id=r.data.comment.id;
 assert.equal((await c('GET',p)).data.commentsCount,1);
 assert.equal((await c('DELETE',p+'/'+id,null,a.token)).status,404);
 assert.equal((await c('DELETE','/articles/'+y.slug+'/comments/'+id,null,b.token)).status,404);
 assert.equal((await c('DELETE',p+'/'+id,null,b.token)).status,204);
 assert.equal((await c('GET',p)).data.commentsCount,0);
});
