import React,{useCallback,useEffect,useState} from 'react';
const API=(import.meta.env.VITE_API_BASE_URL||'').replace(/\/$/,'')+'/api';
const STORAGE='fieldnotes-session';
const go=path=>{window.location.hash=path};
const articlePath=slug=>'/article/'+encodeURIComponent(slug);
const date=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})};
const initialToken=()=>sessionStorage.getItem(STORAGE)||'';
function readRoute(){try{return decodeURI(window.location.hash.slice(1)||'/')}catch{return '/invalid'}}
function useRoute(){
 const [route,set]=useState(readRoute);
 useEffect(()=>{const listener=()=>set(readRoute());window.addEventListener('hashchange',listener);return()=>window.removeEventListener('hashchange',listener)},[]);
 return route;
}
function useResource(api,path,refresh=0){
 const [state,set]=useState({loading:true,data:null,error:null});
 useEffect(()=>{
  if(!path){set({loading:false,data:null,error:null});return;}
  const controller=new AbortController();set({loading:true,data:null,error:null});
  api(path,{signal:controller.signal}).then(data=>set({loading:false,data,error:null})).catch(err=>{if(err.name!=='AbortError')set({loading:false,data:null,error:err.message})});
  return()=>controller.abort();
 },[api,path,refresh]);
 return state;
}
function ErrorMessage({message}){return message?<p className="error" role="alert">{message}</p>:null}
function Loading({state,children}){if(state.loading)return <p role="status" className="status">Loading…</p>;if(state.error)return <ErrorMessage message={state.error}/>;return children(state.data)}
function Tags({tags=[]}){return <div className="tags">{tags.map((tag,i)=><span className="tag" key={tag+i}>{tag}</span>)}</div>}
function Byline({article}){return <div className="byline"><span className="avatar">{(article.author?.username||'?')[0].toUpperCase()}</span><span>{article.author?.username||'Unknown author'}{article.createdAt&&<small>{date(article.createdAt)}</small>}</span></div>}
function Header({user,logout}){return <header className="top"><a href="#/" className="brand"><span className="brand-mark">F.</span> Fieldnotes</a><nav><a href="#/">Explore</a>{user?<><a href="#/editor" className="primary nav-action">Write a story</a><a href="#/settings">{user.username}</a><button className="link-button" onClick={logout}>Sign out</button></>:<><a href="#/login">Sign in</a><a href="#/register" className="primary nav-action">Join Fieldnotes</a></>}</nav></header>}
function Home({api,user}){
 const [query,setQuery]=useState(''),[submitted,setSubmitted]=useState(''),[tag,setTag]=useState(''),[offset,setOffset]=useState(0);
 const params=new URLSearchParams({limit:'9',offset:String(offset)});if(tag)params.set('tag',tag);if(submitted)params.set('q',submitted);
 const feed=useResource(api,'/articles?'+params),topics=useResource(api,'/tags');
 const choose=t=>{setTag(t);setOffset(0)};
 return <main className="home"><section className="hero"><div><p className="eyebrow">Independent writing &amp; ideas</p><h1>Good ideas<br/>deserve a place.</h1><p>A space for thoughtful stories, practical lessons, and perspectives worth sharing.</p><a href={user?'#/editor':'#/register'} className="primary">Start writing</a></div><div className="hero-art" aria-hidden="true"><div className="paper p-back"></div><div className="paper p-mid"></div><div className="paper p-front"><span>F.</span><i/><i/><i/><b>Fieldnotes</b></div></div></section>
 <div className="feed-layout"><section><div className="section-head"><div><h2>Latest stories</h2><p>Discover what the community is writing.</p></div></div>
 <form className="search" onSubmit={e=>{e.preventDefault();setSubmitted(query.trim());setOffset(0)}}><label className="sr-only" htmlFor="search">Search articles</label><input id="search" value={query} onChange={e=>setQuery(e.target.value)} maxLength={100} placeholder="Search stories…"/><button className="secondary">Search</button></form>
 {(tag||submitted)&&<div className="filter-line">Showing {tag?'#'+tag:''} {submitted?'“'+submitted+'”':''}<button className="link-button" onClick={()=>{choose('');setSubmitted('');setQuery('')}}>Clear filters</button></div>}
 <Loading state={feed}>{data=><>{!data.articles.length?<div className="empty"><h3>No stories found</h3><p>{tag||submitted?'Try a different search or topic.':'Be the first to publish a story.'}</p></div>:<div className="article-grid">{data.articles.map(article=><article className="story" key={article.slug}><Tags tags={article.tagList}/><a href={'#'+articlePath(article.slug)}><h3>{article.title}</h3></a><p>{article.description}</p><div className="story-footer"><Byline article={article}/><a href={'#'+articlePath(article.slug)} className="read-more" aria-label={'Read '+article.title}>Read story →</a></div></article>)}</div>}
 <div className="pagination"><button className="secondary" disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-9))}>Previous</button><span>{data.articlesCount?offset+1:0}–{Math.min(offset+9,data.articlesCount)} of {data.articlesCount}</span><button className="secondary" disabled={offset+9>=data.articlesCount} onClick={()=>setOffset(offset+9)}>Next</button></div></>}</Loading>
 </section><aside className="topics"><h2>Explore topics</h2><p>Find stories by subject.</p><Loading state={topics}>{data=><div className="topic-list"><button className={!tag?'active':''} onClick={()=>choose('')}>All topics</button>{data.tags.map(t=><button key={t} className={tag===t?'active':''} onClick={()=>choose(t)}>{t}</button>)}</div>}</Loading></aside></div></main>
}
function Auth({api,register,onAuth}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){
  e.preventDefault();setBusy(true);setError('');const form=new FormData(e.currentTarget);
  const user={email:form.get('email'),password:form.get('password'),...(register?{username:form.get('username')}:{})};
  try{const response=await api('/users'+(register?'':'/login'),{method:'POST',body:{user}});onAuth(response.user);go('/')}
  catch(err){setError(err.message)}finally{setBusy(false)}
 }
 return <main className="narrow"><section className="panel"><h1>{register?'Create your account':'Welcome back'}</h1><p>{register?'Join the conversation and publish your own stories.':'Sign in to write and comment.'}</p><form onSubmit={submit}>
 {register&&<label>Username<input name="username" autoComplete="username" minLength={3} maxLength={32} required/></label>}
 <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
 <label>Password<input name="password" type="password" autoComplete={register?'new-password':'current-password'} minLength={register?12:1} maxLength={72} required/></label>
 <ErrorMessage message={error}/><button className="primary" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'}</button></form>
 <p className="switch">{register?'Already a member?':'New to Fieldnotes?'} <a href={register?'#/login':'#/register'}>{register?'Sign in':'Create an account'}</a></p></section></main>
}
function Editor({api,slug}){
 const detail=useResource(api,slug?'/articles/'+encodeURIComponent(slug):null);
 if(slug)return <main className="editor"><Loading state={detail}>{data=>data.article.canEdit?<EditorForm key={slug} api={api} original={data.article}/>:<ErrorMessage message="Only the author can edit this story."/>}</Loading></main>
 return <main className="editor"><EditorForm api={api}/></main>
}
function EditorForm({api,original}){
 const [body,setBody]=useState(original?.body||''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(e){
  e.preventDefault();setBusy(true);setError('');const form=new FormData(e.currentTarget);
  const article={title:form.get('title'),description:form.get('description'),body,tagList:String(form.get('tags')).split(',').map(v=>v.trim()).filter(Boolean)};
  try{const data=await api('/articles'+(original?'/'+encodeURIComponent(original.slug):''),{method:original?'PUT':'POST',body:{article}});go(articlePath(data.article.slug))}
  catch(err){setError(err.message)}finally{setBusy(false)}
 }
 return <section className="panel"><div className="section-head"><div><h1>{original?'Edit story':'Write a story'}</h1><p>Share an idea in your own words. Stories are published as plain text.</p></div></div>
 <form onSubmit={submit}><label>Title<input name="title" defaultValue={original?.title} maxLength={140} required/></label>
 <label>Short description<input name="description" defaultValue={original?.description} maxLength={280} required/></label>
 <label>Story<textarea name="body" rows={14} value={body} onChange={e=>setBody(e.target.value)} maxLength={30000} required/></label><small className="muted">{body.length.toLocaleString()} / 30,000 characters</small>
 <label>Topics (comma separated, up to 8)<input name="tags" defaultValue={original?.tagList?.join(', ')} maxLength={264}/></label><ErrorMessage message={error}/>
 <div className="form-actions"><a href={original?'#'+articlePath(original.slug):'#/'} className="secondary">Cancel</a><button className="primary" disabled={busy}>{busy?'Saving…':original?'Save changes':'Publish story'}</button></div></form></section>
}
function Article({api,user,slug}){
 const path='/articles/'+encodeURIComponent(slug),detail=useResource(api,path);
 const [refresh,setRefresh]=useState(0),[offset,setOffset]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[comment,setComment]=useState('');
 const comments=useResource(api,path+'/comments?limit=20&offset='+offset,refresh);
 async function mutate(fn){if(busy)return;setBusy(true);setError('');try{await fn()}catch(err){setError(err.message)}finally{setBusy(false)}}
 return <main className="reading"><a className="back" href="#/">← All stories</a><Loading state={detail}>{data=>{
  const article=data.article;
  return <><article className="reader"><Tags tags={article.tagList}/><h1>{article.title}</h1><p className="standfirst">{article.description}</p><Byline article={article}/>
  {article.canEdit&&<div className="form-actions"><a className="secondary" href={'#/editor/'+encodeURIComponent(slug)}>Edit story</a><button className="danger" disabled={busy} onClick={()=>{if(confirm('Archive this story? It will disappear from public view, but remains in the database.'))mutate(async()=>{await api(path,{method:'DELETE'});go('/')})}}>Archive</button></div>}
  <div className="story-body">{article.body}</div></article>
  <section className="discussion"><h2>Discussion</h2>{user?<form onSubmit={e=>{e.preventDefault();mutate(async()=>{await api(path+'/comments',{method:'POST',body:{comment:{body:comment}}});setComment('');setOffset(0);setRefresh(v=>v+1)})}}><label htmlFor="comment">Join the discussion</label><textarea id="comment" rows={3} value={comment} onChange={e=>setComment(e.target.value)} maxLength={2000} required/><button className="primary" disabled={busy}>Post comment</button></form>:<p><a href="#/login">Sign in</a> to add a comment.</p>}
  <ErrorMessage message={error}/><Loading state={comments}>{data=><>{data.comments.length?data.comments.map(c=><div className="comment" key={c.id}><Byline article={c}/><p>{c.body}</p>{c.canDelete&&<button className="link-button" disabled={busy} onClick={()=>{if(confirm('Delete your comment?'))mutate(async()=>{await api(path+'/comments/'+encodeURIComponent(c.id),{method:'DELETE'});setOffset(0);setRefresh(v=>v+1)})}}>Delete comment</button>}</div>):<p className="muted">No comments yet.</p>}
  <div className="pagination"><button className="secondary" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-20))}>Previous</button><span>{data.commentsCount} comments</span><button className="secondary" disabled={offset+20>=data.commentsCount} onClick={()=>setOffset(offset+20)}>Next</button></div></>}</Loading></section></>
 }}</Loading></main>
}
function Settings({api,user,onProfile}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 async function submit(e){e.preventDefault();setBusy(true);setError('');setSaved(false);const form=new FormData(e.currentTarget);
  try{const data=await api('/user',{method:'PUT',body:{user:{bio:form.get('bio')}}});onProfile(data.user);setSaved(true)}catch(err){setError(err.message)}finally{setBusy(false)}}
 return <main className="narrow"><section className="panel"><h1>Your profile</h1><p>{user.email}</p><form onSubmit={submit}><label>Username<input value={user.username} readOnly/></label><label>Bio<textarea name="bio" defaultValue={user.bio} maxLength={300} rows={4}/></label><ErrorMessage message={error}/>{saved&&<p role="status">Profile saved.</p>}<button className="primary" disabled={busy}>Save profile</button></form></section></main>
}
export default function App(){
 const route=useRoute(),[token,setToken]=useState(initialToken),[user,setUser]=useState(null),[checking,setChecking]=useState(!!token);
 const logout=useCallback(()=>{sessionStorage.removeItem(STORAGE);setToken('');setUser(null);setChecking(false)},[]);
 const api=useCallback(async(path,{method='GET',body,signal}={})=>{
  const headers={};if(body!==undefined)headers['Content-Type']='application/json';if(token)headers.Authorization='Bearer '+token;
  const response=await fetch(API+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal});
  const data=response.status===204?null:await response.json().catch(()=>null);
  if(response.status===401&&token&&path!=='/users/login'&&path!=='/users'){logout();}
  if(!response.ok)throw Error(data?.message||'Request failed ('+response.status+').');
  return data;
 },[token,logout]);
 useEffect(()=>{
  if(!token){setChecking(false);return;}
  const controller=new AbortController();setChecking(true);
  api('/user',{signal:controller.signal}).then(result=>{setUser(result.user);setChecking(false)}).catch(err=>{if(err.name!=='AbortError')logout()});
  return()=>controller.abort();
 },[token,api,logout]);
 const onAuth=data=>{sessionStorage.setItem(STORAGE,data.token);setToken(data.token);setUser({username:data.username,email:data.email,bio:data.bio})};
 let content;
 const protectedPage=route==='/settings'||route==='/editor'||route.startsWith('/editor/');
 if(protectedPage&&checking)content=<main className="narrow"><p className="status">Checking session…</p></main>;
 else if(protectedPage&&!user)content=<main className="narrow"><section className="panel"><h1>Sign in required</h1><a href="#/login" className="primary">Sign in</a></section></main>;
 else if(route==='/')content=<Home key={route} api={api} user={user}/>;
 else if(route==='/login'||route==='/register')content=<Auth key={route} api={api} register={route==='/register'} onAuth={onAuth}/>;
 else if(route==='/editor')content=<Editor api={api}/>;
 else if(route.startsWith('/editor/'))content=<Editor key={route} api={api} slug={route.slice(8)}/>;
 else if(route.startsWith('/article/'))content=<Article key={route} api={api} user={user} slug={route.slice(9)}/>;
 else if(route==='/settings')content=<Settings api={api} user={user} onProfile={setUser}/>;
 else content=<main className="narrow"><h1>Page not found.</h1><a href="#/">Return to stories</a></main>;
 return <><Header user={user} logout={()=>{logout();go('/')}}/>{content}<footer>Fieldnotes · A space to write, read and learn.</footer></>;
}
