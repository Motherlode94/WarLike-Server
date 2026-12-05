// OAuth public-client profile for a single Studio resource and registered callback.
import {sha256,validChallenge} from './heart-pairing.ts';
export const ISSUER='https://warlike-server.pages.dev';
export const RESOURCE=ISSUER+'/api/mcp';
export const CLIENT='https://chatgpt.com/oauth/client.json';
export const REDIRECT='https://chatgpt.com/connector_platform_oauth_redirect';
export const SCOPE='studio:projects:read';
const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export function validAuthorization(p:URLSearchParams){
 return ['client_id','redirect_uri','resource','scope','response_type','code_challenge','code_challenge_method','state'].every(k=>p.getAll(k).length===1)&&p.get('client_id')===CLIENT&&p.get('redirect_uri')===REDIRECT&&p.get('resource')===RESOURCE&&p.get('scope')===SCOPE&&p.get('response_type')==='code'&&p.get('code_challenge_method')==='S256'&&validChallenge(p.get('code_challenge'))&&!!p.get('state')&&p.get('state')!.length<=1024;
}
export async function oauthSchema(db:D1Database){
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_oauth_codes (code_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_tokens (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)').run();
}
export async function issueCode(db:D1Database,member:string,challenge:string){
 await oauthSchema(db);const code=random();
 await db.prepare('INSERT INTO studio_oauth_codes(code_hash,member_id,challenge,expires_at) VALUES(?,?,?,?)').bind(await sha256(code),member,challenge,Date.now()+120000).run();return code;
}
export async function redeemCode(db:D1Database,p:URLSearchParams){
 if(!['grant_type','client_id','redirect_uri','resource','code','code_verifier'].every(k=>p.getAll(k).length===1)||p.get('grant_type')!=='authorization_code'||p.get('client_id')!==CLIENT||p.get('redirect_uri')!==REDIRECT||p.get('resource')!==RESOURCE||!validChallenge(p.get('code'))||! /^[A-Za-z0-9._~-]{43,128}$/.test(p.get('code_verifier')||''))return null;
 await oauthSchema(db);const now=Date.now();
 const row=await db.prepare("UPDATE studio_oauth_codes SET used_at=? WHERE code_hash=? AND challenge=? AND expires_at>? AND used_at IS NULL RETURNING member_id").bind(now,await sha256(p.get('code')!),await sha256(p.get('code_verifier')!),now).first<{member_id:string}>();
 if(!row)return null;
 const active=await db.prepare("SELECT m.id FROM members m LEFT JOIN member_controls c ON c.member_id=m.id JOIN hub_memberships h ON h.member_id=m.id WHERE m.id=? AND COALESCE(c.status,'active')='active' AND h.status='active'").bind(row.member_id).first();
 if(!active)return null;
 const token='wls_'+random(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 await db.prepare('INSERT INTO studio_mcp_tokens(token_hash,member_id,expires_at) VALUES(?,?,?)').bind(hash,row.member_id,now+3600000).run();
 return {access_token:token,token_type:'Bearer',expires_in:3600,scope:SCOPE};
}
