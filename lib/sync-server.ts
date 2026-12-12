// The exact same merge runs in the browser and the server.
// @ts-ignore shared browser ESM
import { mergeDocuments, validateDocument } from '../public/sync-model.js';
import { identity,json,database,sameOrigin } from './account-auth';
export {identity,json} from './account-auth';
export async function readDocument(userId:string){
 const db=database();
 // One read transaction keeps document and revision consistent during concurrent writes.
 const rows=await db.batch([
  db.prepare('SELECT revision, updated_at FROM sync_accounts WHERE user_id = ?').bind(userId),
  db.prepare('SELECT record_key, payload FROM sync_records WHERE user_id = ?').bind(userId),
 ]);
 const account=rows[0].results[0] as {revision:number,updated_at:number}|undefined;
 const records=Object.fromEntries(rows[1].results.map((r:any)=>[r.record_key,JSON.parse(r.payload)]));
 return {document:{schema:1,records},revision:account?.revision||0,updatedAt:account?.updated_at||0};
}
export async function getSync(request:Request){
 const user=await identity(request);if(!user)return json({error:'sign_in_required'},401);
 if(request.headers.get('X-Learning-Account')&&request.headers.get('X-Learning-Account')!==user.id)return json({error:'account_changed'},409);
 try{const state=await readDocument(user.id);return json(state,200,{'ETag':'"'+state.revision+'"'});}catch{return json({error:'sync_unavailable'},503);}
}
export async function postSync(request:Request){
 const user=await identity(request);if(!user)return json({error:'sign_in_required'},401);
 if(request.headers.get('X-Learning-Account')&&request.headers.get('X-Learning-Account')!==user.id)return json({error:'account_changed'},409);
 if(!sameOrigin(request))return json({error:'invalid_origin'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'invalid_content_type'},415);
 if(Number(request.headers.get('content-length')||0)>16*1024*1024)return json({error:'too_large'},413);
 try{
  const raw=await request.text();if(raw.length>16*1024*1024)return json({error:'too_large'},413);
  let input;try{input=JSON.parse(raw);}catch{return json({error:'invalid_document'},400);}
  if(!validateDocument(input.document)||!Number.isSafeInteger(input.revision)||input.revision<0)return json({error:'invalid_document'},400);
  const current=await readDocument(user.id);
  if(current.revision!==input.revision)return json({...current,error:'conflict'},409);
  const merged=mergeDocuments(current.document,input.document);
  const changed=Object.entries(merged.records).filter(([key,value])=>JSON.stringify(current.document.records[key])!==JSON.stringify(value));
  if(!changed.length)return json(current);
  if(changed.length>50000||changed.some(([,value])=>JSON.stringify(value).length>1000000))return json({error:'too_large'},413);
  const db=database(),token=crypto.randomUUID(),now=Date.now(),next=current.revision+1;
  const chunks:Array<Array<[string,unknown]>>=[];let chunk:Array<[string,unknown]>=[],size=0;
  for(const [key,value] of changed){const item:[string,unknown]=[key,JSON.stringify(value)];const bytes=JSON.stringify(item).length;if(chunk.length&&(chunk.length>=128||size+bytes>900000)){chunks.push(chunk);chunk=[];size=0;}chunk.push(item);size+=bytes;}if(chunk.length)chunks.push(chunk);
  const statements=[
   db.prepare('INSERT OR IGNORE INTO sync_accounts (user_id) VALUES (?)').bind(user.id),
   db.prepare('UPDATE sync_accounts SET revision = ?, write_token = ?, updated_at = ? WHERE user_id = ? AND revision = ?').bind(next,token,now,user.id,current.revision),
   ...chunks.map(items=>db.prepare("INSERT INTO sync_records (user_id, record_key, payload) SELECT ?, json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?) WHERE EXISTS (SELECT 1 FROM sync_accounts WHERE user_id = ? AND write_token = ?) ON CONFLICT(user_id, record_key) DO UPDATE SET payload = excluded.payload").bind(user.id,JSON.stringify(items),user.id,token)),
  ];
  const results=await db.batch(statements);
  if(results[1].meta.changes!==1)return json({...await readDocument(user.id),error:'conflict'},409);
  return json({document:merged,revision:next,updatedAt:now});
 }catch(error){console.error('Sync request failed',error instanceof Error?error.message:'unknown');return json({error:'sync_unavailable'},503);}
}
