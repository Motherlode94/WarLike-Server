// OAuth public-client profile for a single Studio resource and registered callback.
import {sha256,validChallenge} from './heart-pairing.ts';
export const ISSUER='https://warlike-server.pages.dev';
export const RESOURCE=ISSUER+'/api/mcp';
export const CLIENT='https://chatgpt.com/oauth/client.json';
export const REDIRECT='https://chatgpt.com/connector_platform_oauth_redirect';
export const SCOPE='studio:projects:read';
export const OPTIONAL_SCOPES={
 'studio:projects:create':'studio_mcp_create_grants',
 'studio:projects:rename':'studio_mcp_rename_grants',
 'studio:projects:mix':'studio_mcp_mix_grants',
 'studio:assets:read':'studio_mcp_audio_grants',
 'studio:assets:write':'studio_mcp_audio_write_grants'
} as const;
export const SCOPES=[SCOPE,...Object.keys(OPTIONAL_SCOPES)];
export function parseStudioScopes(raw:unknown):string[]|null{
 if(typeof raw!=='string'||raw.length>512)return null;
 const scopes=raw.split(' ');
 if(!scopes.includes(SCOPE)||new Set(scopes).size!==scopes.length||scopes.some(x=>!SCOPES.includes(x)))return null;
 return SCOPES.filter(x=>scopes.includes(x));
}
const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export function validAuthorization(p:URLSearchParams){
 return ['client_id','redirect_uri','resource','scope','response_type','code_challenge','code_challenge_method','state'].every(k=>p.getAll(k).length===1)&&p.get('client_id')===CLIENT&&p.get('redirect_uri')===REDIRECT&&p.get('resource')===RESOURCE&&parseStudioScopes(p.get('scope'))!==null&&p.get('response_type')==='code'&&p.get('code_challenge_method')==='S256'&&validChallenge(p.get('code_challenge'))&&!!p.get('state')&&p.get('state')!.length<=1024;
}
export async function oauthSchema(db:D1Database){
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_oauth_codes (code_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_oauth_code_scopes (code_hash TEXT PRIMARY KEY, scopes TEXT NOT NULL)').run();
 for(const table of Object.values(OPTIONAL_SCOPES))await db.prepare('CREATE TABLE IF NOT EXISTS '+table+' (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_tokens (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)').run();
}
export async function issueCode(db:D1Database,member:string,challenge:string,scope:string=SCOPE){
 const scopes=parseStudioScopes(scope);if(!scopes)throw Error('Permissions invalides.');
 await oauthSchema(db);const code=random(),codeHash=await sha256(code);
 await db.batch([db.prepare('INSERT INTO studio_oauth_codes(code_hash,member_id,challenge,expires_at) VALUES(?,?,?,?)').bind(codeHash,member,challenge,Date.now()+120000),db.prepare('INSERT INTO studio_oauth_code_scopes(code_hash,scopes) VALUES(?,?)').bind(codeHash,scopes.join(' '))]);return code;
}
export async function redeemCode(db:D1Database,p:URLSearchParams){
 if(!['grant_type','client_id','redirect_uri','resource','code','code_verifier'].every(k=>p.getAll(k).length===1)||p.get('grant_type')!=='authorization_code'||p.get('client_id')!==CLIENT||p.get('redirect_uri')!==REDIRECT||p.get('resource')!==RESOURCE||!validChallenge(p.get('code'))||! /^[A-Za-z0-9._~-]{43,128}$/.test(p.get('code_verifier')||''))return null;
 await oauthSchema(db);const now=Date.now(),codeHash=await sha256(p.get('code')!);
 const row=await db.prepare("UPDATE studio_oauth_codes SET used_at=? WHERE code_hash=? AND challenge=? AND expires_at>? AND used_at IS NULL RETURNING member_id").bind(now,codeHash,await sha256(p.get('code_verifier')!),now).first<{member_id:string}>();
 if(!row)return null;
 const grant=await db.prepare('SELECT scopes FROM studio_oauth_code_scopes WHERE code_hash=?').bind(codeHash).first<{scopes:string}>();
 const scopes=parseStudioScopes(grant?.scopes??SCOPE);if(!scopes)return null;
 const active=await db.prepare("SELECT m.id FROM members m LEFT JOIN member_controls c ON c.member_id=m.id JOIN hub_memberships h ON h.member_id=m.id WHERE m.id=? AND COALESCE(c.status,'active')='active' AND h.status='active'").bind(row.member_id).first();
 if(!active)return null;
 const token='wls_'+random(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 await db.batch([db.prepare('INSERT INTO studio_mcp_tokens(token_hash,member_id,expires_at) VALUES(?,?,?)').bind(hash,row.member_id,now+3600000),...Object.entries(OPTIONAL_SCOPES).filter(([scope])=>scopes.includes(scope)).map(([,table])=>db.prepare('INSERT INTO '+table+'(token_hash,member_id) VALUES(?,?)').bind(hash,row.member_id))]);
 return {access_token:token,token_type:'Bearer',expires_in:3600,scope:scopes.join(' ')};
}
