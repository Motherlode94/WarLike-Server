// Separate per-token audio grant; existing Studio grants do not imply audio access.
export async function studioAudioPrincipal(db:D1Database,request:Request){
 const match=/^Bearer (wls_[A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization')||'');
 if(!match)return null;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]))),b=>b.toString(16).padStart(2,'0')).join('');
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_tokens (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_audio_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
 return db.prepare("SELECT t.member_id FROM studio_mcp_audio_grants g JOIN studio_mcp_tokens t ON t.token_hash=g.token_hash AND t.member_id=g.member_id JOIN members m ON m.id=t.member_id LEFT JOIN member_controls c ON c.member_id=m.id JOIN hub_memberships h ON h.member_id=m.id WHERE t.token_hash=? AND t.revoked_at IS NULL AND t.expires_at>? AND COALESCE(c.status,'active')='active' AND h.status='active'").bind(hash,Date.now()).first<{member_id:string}>();
}
