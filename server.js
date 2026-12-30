const http=require('http'),fs=require('fs'),crypto=require('crypto'),path=require('path');
if(fs.existsSync('.env'))for(const l of fs.readFileSync('.env','utf8').split('\n')){const m=l.match(/^(\w+)=(.*)$/);if(m)process.env[m[1]]??=m[2].trim()}
const E=process.env,SECRET=crypto.randomBytes(32),DB='data/db.json';
const HOSTS={youtube:['youtube.com','youtu.be'],facebook:['facebook.com','fb.watch'],instagram:['instagram.com'],tiktok:['tiktok.com'],x:['x.com','twitter.com'],pinterest:['pinterest.com','pin.it']};
let db={visits:0,downloads:0,messages:[],maintenance:false,off:[]};
try{db=JSON.parse(fs.readFileSync(DB))}catch(e){if(e.code!=='ENOENT')throw e}
const save=()=>{fs.mkdirSync('data',{recursive:true});fs.writeFileSync(DB,JSON.stringify(db))};
const send=(r,c,d,h={})=>{r.writeHead(c,{'Content-Type':'application/json',...h});r.end(JSON.stringify(d))};
const sign=t=>t+'.'+crypto.createHmac('sha256',SECRET).update(t).digest('hex');
const eq=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const authed=q=>{const t=(q.headers.cookie||'').match(/sid=(\d+)\.\w+/);return !!t&&+t[1]>Date.now()&&eq(t[0].slice(4),sign(t[1]))};
const hits=new Map();setInterval(()=>hits.clear(),60000).unref();
const limit=(q,k,n)=>{const id=k+q.socket.remoteAddress,c=(hits.get(id)||0)+1;hits.set(id,c);return c>n};
const body=q=>new Promise((ok,no)=>{let s='';q.on('data',d=>{s+=d;if(s.length>1e4){no(Error());q.destroy()}});q.on('end',()=>{try{ok(JSON.parse(s||'{}'))}catch(e){no(e)}})});
async function resolve(raw){
  let u;try{u=new URL(raw)}catch{throw 'Enter a full link starting with https://'}
  if(!/^https?:$/.test(u.protocol))throw 'Only http and https links work';
  const ext=(u.pathname.match(/\.(mp4|webm|jpe?g|png|webp|mp3|m4a)$/i)||[])[1];
  if(ext){const type=/mp4|webm/i.test(ext)?'video':/mp3|m4a/i.test(ext)?'audio':'image';return{items:[{type,url:u.href,label:ext.toUpperCase()}]}}
  const p=Object.keys(HOSTS).find(k=>HOSTS[k].some(h=>u.hostname===h||u.hostname.endsWith('.'+h)));
  if(!p)throw 'This site is not supported';
  if(db.off.includes(p))throw 'This platform is currently turned off';
  if(!E.MEDIA_API_URL)throw 'Platform downloads are not set up yet. Direct public media file links still work.';
  const r=await fetch(E.MEDIA_API_URL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+E.MEDIA_API_KEY},body:JSON.stringify({url:u.href}),signal:AbortSignal.timeout(20000)}).catch(()=>null);
  if(!r?.ok)throw 'The media service could not process this link';
  const j=await r.json().catch(()=>({}));
  const items=(j.items||[]).filter(i=>['video','audio','image'].includes(i.type)&&/^https:\/\//.test(i.url));
  if(!items.length)throw 'No downloadable public media was found';
  return{items,thumbnail:j.thumbnail}
}
http.createServer(async(q,r)=>{try{
  const p=q.url.split('?')[0],k=q.method+' '+p;
  const files={'/':['index.html','text/html'],'/admin':['admin.html','text/html'],'/assets/hero.png':['assets/hero.png','image/png']};
  if(q.method==='GET'&&files[p]){if(p==='/'){db.visits++;save()}r.writeHead(200,{'Content-Type':files[p][1]+'; charset=utf-8'});return r.end(fs.readFileSync(path.join(__dirname,'public',files[p][0])))}
  if(q.method==='POST'&&!(q.headers['content-type']||'').startsWith('application/json'))return send(r,415,{error:'JSON only'});
  if(k==='POST /api/login'){
    if(limit(q,'l',5))return send(r,429,{error:'Too many attempts. Wait a minute.'});
    const {password=''}=await body(q);
    if(!E.ADMIN_PASSWORD||!eq(sign(String(password)),sign(E.ADMIN_PASSWORD)))return send(r,401,{error:'Wrong password'});
    return send(r,200,{},{'Set-Cookie':`sid=${sign(String(Date.now()+36e5))}; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600${E.NODE_ENV==='production'?'; Secure':''}`})}
  if(p.startsWith('/api/admin')){
    if(!authed(q))return send(r,401,{error:'Log in first'});
    if(q.method==='POST'){const b=await body(q);db.maintenance=!!b.maintenance;db.off=Object.keys(HOSTS).filter(x=>b.off?.includes(x));save()}
    return send(r,200,{...db,platforms:Object.keys(HOSTS),api:!!E.MEDIA_API_URL})}
  if(db.maintenance&&p.startsWith('/api/'))return send(r,503,{error:'Down for maintenance. Try again later.'});
  if(k==='POST /api/resolve'){if(limit(q,'r',20))return send(r,429,{error:'Too many requests'});
    try{return send(r,200,await resolve((await body(q)).url))}catch(e){return send(r,400,{error:typeof e==='string'?e:'Request failed'})}}
  if(k==='POST /api/count'){if(!limit(q,'c',20)){db.downloads++;save()}return send(r,200,{})}
  if(k==='POST /api/contact'){if(limit(q,'m',3))return send(r,429,{error:'Too many messages'});
    const {email='',message=''}=await body(q);
    if(!/^\S+@\S+\.\S+$/.test(email)||!String(message).trim())return send(r,400,{error:'Enter a valid email and a message'});
    db.messages=[{email:String(email).slice(0,100),message:String(message).slice(0,1000),at:new Date().toISOString()},...db.messages].slice(0,200);save();return send(r,200,{})}
  send(r,404,{error:'Not found'})
}catch{if(!r.headersSent)send(r,400,{error:'Bad request'})}}).listen(E.PORT||3000);
