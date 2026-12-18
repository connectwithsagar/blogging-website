const { randomUUID } = require('node:crypto');
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function reject(message='Check the supplied fields.') { throw new HttpError(400,message); }
function object(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k=>!allowed.includes(k))) reject();
  return value;
}
function text(value,min,max,trim=true) {
  if (typeof value !== 'string') reject();
  const cleaned=trim?value.trim():value;
  if(cleaned.length<min || cleaned.length>max) reject();
  return cleaned;
}
function email(value) {
  const out=text(value,3,254).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out))reject('Enter a valid email.');
  return out;
}
function password(value,register=false) {
  const out=text(value,register?12:1,72,false);
  if(Buffer.byteLength(out,'utf8')>72)reject('Password exceeds 72 UTF-8 bytes.');
  return out;
}
function credentials(value,register=false) {
  const user=object(value,register?['username','email','password']:['email','password']);
  const result={email:email(user.email),password:password(user.password,register)};
  if(register){
    result.username=text(user.username,3,32).toLowerCase();
    if(!/^[a-z0-9_][a-z0-9_.-]*$/.test(result.username))reject('Username can contain letters, numbers, dots, underscores and hyphens.');
  }
  return result;
}
function article(value) {
  const a=object(value,['title','description','body','tagList']);
  const tags=a.tagList ?? [];
  if(!Array.isArray(tags)||tags.length>8)reject('Use at most eight tags.');
  return {title:text(a.title,1,140),description:text(a.description,1,280),body:text(a.body,1,30000),
    tagList:[...new Set(tags.map(v=>text(v,1,32).toLowerCase()))]};
}
function page(query) {
  const limit=query.limit===undefined?10:Number(query.limit);
  const offset=query.offset===undefined?0:Number(query.offset);
  if((query.limit!==undefined&&typeof query.limit!=='string')||(query.offset!==undefined&&typeof query.offset!=='string')
    ||!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>10000)reject('Invalid pagination.');
  return {limit,offset,tag:query.tag===undefined?'':text(query.tag,0,32).toLowerCase(),
    q:query.q===undefined?'':text(query.q,0,100)};
}
function slug(title) {
  const base=title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,96)||'article';
  return base+'-'+randomUUID().replaceAll('-','').slice(0,16);
}
function profile(value) {const p=object(value,['bio']);return {bio:text(p.bio,0,300)};}
function id(value) {if(typeof value!=='string'||!/^[a-f0-9]{24}$/i.test(value))throw new HttpError(404,'Not found.');return value;}
function articleSlug(value) {if(typeof value!=='string'||value.length<1||value.length>240)throw new HttpError(404,'Article not found.');return value;}
module.exports={HttpError,object,text,credentials,article,page,slug,profile,id,articleSlug};
