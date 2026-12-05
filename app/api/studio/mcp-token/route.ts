import {oauthSchema,revokeStudioOAuth} from '@/lib/studio-oauth';
import {database,identity} from '@/lib/mail';
import {readJsonObject,errorResponse} from '@/lib/security';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origine refusée'},403);
  const user=await identity();if(!user)return reply({error:'Connexion requise'},401);
  const body=await readJsonObject(request,1024);
  if(Object.keys(body).some(k=>!['allowCreate','allowRename','allowMix','allowAudio','allowAudioWrite'].includes(k))||(body.allowCreate!==undefined&&typeof body.allowCreate!=='boolean')||(body.allowRename!==undefined&&typeof body.allowRename!=='boolean')||(body.allowMix!==undefined&&typeof body.allowMix!=='boolean')||(body.allowAudio!==undefined&&typeof body.allowAudio!=='boolean')||(body.allowAudioWrite!==undefined&&typeof body.allowAudioWrite!=='boolean'))return reply({error:'Permission invalide'},400);
  const allowCreate=body.allowCreate===true,allowRename=body.allowRename===true,allowMix=body.allowMix===true,allowAudio=body.allowAudio===true,allowAudioWrite=body.allowAudioWrite===true;
  const db=database();await oauthSchema(db);
  await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_create_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_rename_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_mix_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_audio_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_audio_write_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
  const token='wls_'+btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
  const now=Date.now(),expiresAt=now+3600000;
  await db.batch([db.prepare('UPDATE studio_oauth_refresh SET revoked_at=? WHERE member_id=? AND revoked_at IS NULL').bind(now,user.id),db.prepare('UPDATE studio_oauth_codes SET used_at=? WHERE member_id=? AND used_at IS NULL').bind(now,user.id),db.prepare('UPDATE studio_mcp_tokens SET revoked_at=? WHERE member_id=? AND revoked_at IS NULL').bind(now,user.id),db.prepare('INSERT INTO studio_mcp_tokens(token_hash,member_id,expires_at) VALUES(?,?,?)').bind(hash,user.id,expiresAt),...(allowCreate?[db.prepare('INSERT INTO studio_mcp_create_grants(token_hash,member_id) VALUES(?,?)').bind(hash,user.id)]:[]),...(allowRename?[db.prepare('INSERT INTO studio_mcp_rename_grants(token_hash,member_id) VALUES(?,?)').bind(hash,user.id)]:[]),...(allowMix?[db.prepare('INSERT INTO studio_mcp_mix_grants(token_hash,member_id) VALUES(?,?)').bind(hash,user.id)]:[]),...(allowAudio?[db.prepare('INSERT INTO studio_mcp_audio_grants(token_hash,member_id) VALUES(?,?)').bind(hash,user.id)]:[]),...(allowAudioWrite?[db.prepare('INSERT INTO studio_mcp_audio_write_grants(token_hash,member_id) VALUES(?,?)').bind(hash,user.id)]:[])]);
  return reply({token,expiresAt,scope:['studio:projects:read',...(allowCreate?['studio:projects:create']:[]),...(allowRename?['studio:projects:rename']:[]),...(allowMix?['studio:projects:mix']:[]),...(allowAudio?['studio:assets:read']:[]),...(allowAudioWrite?['studio:assets:write']:[])].join(' ')},201);
 }catch(e){return errorResponse(e);}
}
export async function DELETE(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origine refusée'},403);
  const user=await identity();if(!user)return reply({error:'Connexion requise'},401);
  const db=database();await db.prepare(schema).run();
  await revokeStudioOAuth(db,user.id);
  return reply({revoked:true});
 }catch(e){return errorResponse(e);}
}
