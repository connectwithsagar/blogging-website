require('dotenv').config();
const mongoose=require('mongoose');
const bcrypt=require('bcrypt');
const path=require('node:path');
const fs=require('node:fs');
const {createApp}=require('./app');
const {createMongoStore}=require('../data/mongoStore');
async function start(){
 const {DATABASE_URI,ACCESS_TOKEN_SECRET}=process.env;
 if(!DATABASE_URI||!ACCESS_TOKEN_SECRET||Buffer.byteLength(ACCESS_TOKEN_SECRET)<32)throw Error('Set DATABASE_URI and a strong ACCESS_TOKEN_SECRET.');
 await mongoose.connect(DATABASE_URI,{serverSelectionTimeoutMS:10000});
 // Wait for existing unique indexes before accepting registrations.
 await Promise.all([require('../models/User').init(),require('../models/Article').init()]);
 const dist=path.resolve(__dirname,'../../blogging-website-frontend-final-main/dist');
 const app=createApp({store:createMongoStore(),password:{hash:value=>bcrypt.hash(value,12),compare:(value,hash)=>bcrypt.compare(value,hash)},
  secret:ACCESS_TOKEN_SECRET,origins:(process.env.ALLOWED_ORIGINS||'http://localhost:5173').split(',').map(v=>v.trim()).filter(Boolean),
  staticDir:fs.existsSync(path.join(dist,'index.html'))?dist:undefined});
 const server=app.listen(Number(process.env.PORT||4000),process.env.HOST||'127.0.0.1',()=>console.log('Fieldnotes server ready.'));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(async()=>{await mongoose.disconnect();process.exit(0);}));
}
start().catch(err=>{console.error('Startup failed:',err.name||'Error');process.exit(1);});
