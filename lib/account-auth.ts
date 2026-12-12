import { env } from 'cloudflare:workers';
const lifetime=30*86400;
const encoder=new TextEncoder();
export const privateHeaders={'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'};
export function json(body:unknown,status=200,extra={}){return Response.json(body,{status,headers:{...privateHeaders,...extra}});}
export function database(){if(!env.DB)throw new Error('sync_database_unavailable');return env.DB;}
export const digest=async(text:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text)))).map(n=>n.toString(16).padStart(2,'0')).join('');
function randomSecret(bytes=32){return Array.from(crypto.getRandomValues(new Uint8Array(bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');}
function cookieName(request:Request){return ['localhost','127.0.0.1','[::1]'].includes(new URL(request.url).hostname)?'license_session_dev':'__Host-license_session';}
function cookie(request:Request,token:string,seconds=lifetime){const name=cookieName(request);return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${name.startsWith('__Host-')?'; Secure':''}`;}
function sessionToken(request:Request){const name=cookieName(request)+'=';return (request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name))?.slice(name.length)||'';}
export async function identity(request:Request){
 const token=sessionToken(request);if(!/^[a-f0-9]{64}$/.test(token))return null;
 return await database().prepare('SELECT u.id, u.username, u.display_name AS name FROM learning_users u JOIN learning_sessions s ON s.user_id = u.id WHERE s.token_hash = ? AND s.expires_at > ?').bind(await digest(token),Date.now()).first<{id:string,username:string,name:string}>();
}
export function sameOrigin(request:Request){return request.headers.get('origin')===new URL(request.url).origin;}
async function passwordHash(password:string,salt:string){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256))).map(n=>n.toString(16).padStart(2,'0')).join('');
}
function constantEqual(a:string,b:string){let mismatch=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)mismatch|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return mismatch===0;}
async function limited(bucket:string,max:number,windowMs:number){
 const key=await digest(bucket),now=Date.now();
 const row=await database().prepare('INSERT INTO auth_rate_limits (bucket,count,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count = CASE WHEN expires_at < ? THEN 1 ELSE count + 1 END, expires_at = CASE WHEN expires_at < ? THEN excluded.expires_at ELSE expires_at END RETURNING count').bind(key,now+windowMs,now,now).first<{count:number}>();
 return !row||row.count>max;
}
async function newSession(request:Request,userId:string){
 const token=randomSecret(),db=database(),now=Date.now();await db.batch([db.prepare('DELETE FROM learning_sessions WHERE expires_at < ?').bind(now),db.prepare('DELETE FROM auth_rate_limits WHERE expires_at < ?').bind(now),db.prepare('INSERT INTO learning_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').bind(await digest(token),userId,now+lifetime*1000)]);return cookie(request,token);
}
export async function authAction(request:Request,action:string){
 if(!sameOrigin(request))return json({error:'invalid_origin'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'invalid_content_type'},415);
 if(Number(request.headers.get('content-length')||0)>4096)return json({error:'too_large'},413);
 try{
  const raw=await request.text();if(raw.length>4096)return json({error:'too_large'},413);
  let input:any;try{input=JSON.parse(raw);}catch{return json({error:'invalid_input'},400);}
  if(action==='logout'){
   const token=sessionToken(request);if(token)await database().prepare('DELETE FROM learning_sessions WHERE token_hash = ?').bind(await digest(token)).run();
   return json({ok:true},200,{'Set-Cookie':cookie(request,'',0)});
  }
  if(!['login','register','reset'].includes(action))return json({error:'not_found'},404);
  const displayName=String(input.username||'').normalize('NFKC').trim(),username=displayName.toLowerCase(),password=input.password;
  if(!/^[\p{L}\p{N}_-]{3,32}$/u.test(username)||typeof password!=='string'||password.length<10||password.length>128)return json({error:'invalid_credentials_format'},400);
  const ip=request.headers.get('cf-connecting-ip')||'local';
  if(await limited(action+':ip:'+ip,action==='register'?10:40,900000)||await limited(action+':user:'+username,action==='register'?5:10,900000))return json({error:'too_many_attempts'},429,{'Retry-After':'900'});
  const db=database();
  const user=await db.prepare('SELECT id,username,display_name AS name,password_hash AS hash,salt,recovery_hash AS recovery FROM learning_users WHERE username = ?').bind(username).first<{id:string,username:string,name:string,hash:string,salt:string,recovery:string}>();
  if(action==='register'){
   if(user)return json({error:'username_taken'},409);
   const id=crypto.randomUUID(),salt=randomSecret(),recoveryCode=randomSecret(24),hash=await passwordHash(password,salt);
   try{await db.prepare('INSERT INTO learning_users (id,username,display_name,password_hash,salt,recovery_hash,created_at) VALUES (?,?,?,?,?,?,?)').bind(id,username,displayName,hash,salt,await digest(recoveryCode),Date.now()).run();}catch(error){if(String(error).includes('UNIQUE'))return json({error:'username_taken'},409);throw error;}
   return json({user:{id,username,name:displayName},recoveryCode},201,{'Set-Cookie':await newSession(request,id)});
  }
  if(action==='reset'){
   const code=typeof input.recoveryCode==='string'?input.recoveryCode.trim():'';
   if(!user||code.length!==48||!constantEqual(await digest(code),user.recovery))return json({error:'invalid_recovery'},401);
   const salt=randomSecret(),recoveryCode=randomSecret(24),hash=await passwordHash(password,salt);
   // A recovery code is single-use, including under simultaneous requests.
   const results=await db.batch([
    db.prepare('UPDATE learning_users SET password_hash = ?, salt = ?, recovery_hash = ? WHERE id = ? AND recovery_hash = ?').bind(hash,salt,await digest(recoveryCode),user.id,user.recovery),
    db.prepare('DELETE FROM learning_sessions WHERE user_id = ? AND EXISTS (SELECT 1 FROM learning_users WHERE id = ? AND recovery_hash = ?)').bind(user.id,user.id,await digest(recoveryCode)),
   ]);
   if(results[0].meta.changes!==1)return json({error:'invalid_recovery'},401);
   return json({user:{id:user.id,username:user.username,name:user.name},recoveryCode},200,{'Set-Cookie':await newSession(request,user.id)});
  }
  // Equal-cost hashing for unknown usernames avoids a cheap username timing oracle.
  const hash=await passwordHash(password,user?.salt||'0000000000000000000000000000000000000000000000000000000000000000');
  if(!user||!constantEqual(hash,user.hash))return json({error:'invalid_login'},401);
  return json({user:{id:user.id,username:user.username,name:user.name}},200,{'Set-Cookie':await newSession(request,user.id)});
 }catch(error){console.error('Account operation failed',error instanceof Error?error.message:'unknown');return json({error:'service_unavailable'},503);}
}
