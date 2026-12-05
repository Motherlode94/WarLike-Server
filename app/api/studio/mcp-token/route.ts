import {database,identity} from '@/lib/mail';
import {errorResponse} from '@/lib/security';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const schema='CREATE TABLE IF NOT EXISTS studio_mcp_tokens (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)';
export async function POST(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origine refusée'},403);
  const user=await identity();if(!user)return reply({error:'Connexion requise'},401);
  const db=database();await db.prepare(schema).run();
  const token='wls_'+btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
  const now=Date.now(),expiresAt=now+3600000;
  await db.batch([db.prepare('UPDATE studio_mcp_tokens SET revoked_at=? WHERE member_id=? AND revoked_at IS NULL').bind(now,user.id),db.prepare('INSERT INTO studio_mcp_tokens(token_hash,member_id,expires_at) VALUES(?,?,?)').bind(hash,user.id,expiresAt)]);
  return reply({token,expiresAt,scope:'studio:projects:read'},201);
 }catch(e){return errorResponse(e);}
}
export async function DELETE(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origine refusée'},403);
  const user=await identity();if(!user)return reply({error:'Connexion requise'},401);
  const db=database();await db.prepare(schema).run();
  await db.prepare('UPDATE studio_mcp_tokens SET revoked_at=? WHERE member_id=? AND revoked_at IS NULL').bind(Date.now(),user.id).run();
  return reply({revoked:true});
 }catch(e){return errorResponse(e);}
}
