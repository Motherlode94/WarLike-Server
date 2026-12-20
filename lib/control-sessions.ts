// CC.01 — Control Center sessions. Same PKCE flow and redemption pattern as
// app-sessions.ts (Academy/Business), on dedicated control_* tables so that the
// existing app_* tables and their CHECK constraints stay untouched.
import {sha256,validChallenge} from './heart-pairing.ts';
import {CONTROL_ORIGIN,CONTROL_CODE_TTL,CONTROL_SESSION_TTL,isControlRole,normalizedProjects,type ControlPrincipal} from './control-contract.ts';
import {HttpError} from './security.ts';
import type {Principal} from './policy.ts';

const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
// The Server owner keeps implicit approver access on every project; nobody else
// gets anything without an explicit, owner-granted, active control membership.
const joins=`FROM members m JOIN warlike_credentials c ON c.member_id=m.id
 LEFT JOIN member_controls ctl ON ctl.member_id=m.id
 LEFT JOIN hub_memberships h ON h.member_id=m.id
 LEFT JOIN control_memberships cm ON cm.member_id=m.id`;
const active=`c.must_change=0 AND COALESCE(ctl.status,'active')='active'
 AND (m.role='owner' OR (h.status='active' AND cm.status='active'))`;
const accessVersion=`CASE WHEN m.role='owner' THEN 0 ELSE cm.version END`;
const columns=`m.id,m.email,m.name,m.role,c.version AS credentialVersion,${accessVersion} AS accessVersion,
 CASE WHEN m.role='owner' THEN 'approver' ELSE cm.role END AS controlRole,
 CASE WHEN m.role='owner' THEN '["*"]' ELSE cm.projects_json END AS projectsJson`;
type Row=Omit<ControlPrincipal,'projects'>&{projectsJson:string};
function principal(row:Row|null):ControlPrincipal|null{
 if(!row||!isControlRole(row.controlRole))return null;
 let projects:string[]|null=null;try{projects=normalizedProjects(JSON.parse(row.projectsJson))}catch{}
 if(!projects)return null;
 const rest:Partial<Row>={...row};delete rest.projectsJson;return {...(rest as Omit<Row,'projectsJson'>),projects};
}
export const controlSql={joins,active,accessVersion};

export async function controlMember(db:D1Database,memberId:string):Promise<ControlPrincipal|null>{
 return principal(await db.prepare(`SELECT ${columns} ${joins} WHERE m.id=? AND ${active}`).bind(memberId).first<Row>());
}
export async function issueControlCode(db:D1Database,user:Principal,challenge:unknown,now=Date.now()){
 if(!validChallenge(challenge))throw new HttpError(400,'Challenge PKCE invalide.');
 const code=random(),hash=await sha256(code);
 const results=await db.batch([
  db.prepare(`INSERT INTO control_pair_codes(code_hash,member_id,origin,challenge,credential_version,access_version,expires_at,created_at)
   SELECT ?,m.id,?,?,c.version,${accessVersion},?,? ${joins} WHERE m.id=? AND ${active}`)
   .bind(hash,CONTROL_ORIGIN,challenge,now+CONTROL_CODE_TTL,now,user.id),
  db.prepare('DELETE FROM control_pair_codes WHERE code_hash IN (SELECT code_hash FROM control_pair_codes WHERE expires_at<=? LIMIT 100)').bind(now),
  db.prepare('DELETE FROM control_sessions WHERE token_hash IN (SELECT token_hash FROM control_sessions WHERE expires_at<=? LIMIT 100)').bind(now),
 ]);
 if(!results[0].meta.changes)throw new HttpError(403,'Accès au Control Center non autorisé ou identifiants temporaires à remplacer.');
 return code;
}
export async function exchangeControlCode(db:D1Database,code:unknown,verifier:unknown,now=Date.now()){
 if(!validChallenge(code)||typeof verifier!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(verifier))return null;
 const token=random(),tokenHash=await sha256(token),codeHash=await sha256(code),challenge=await sha256(verifier);
 const eligible=`EXISTS(SELECT 1 ${joins} WHERE m.id=control_pair_codes.member_id AND ${active}
  AND c.version=control_pair_codes.credential_version AND ${accessVersion}=control_pair_codes.access_version)`;
 // The random redemption hash ties the INSERT to this exact successful UPDATE (no replay, even concurrently).
 const results=await db.batch([
  db.prepare(`UPDATE control_pair_codes SET used_at=?,redemption_hash=? WHERE code_hash=? AND origin=? AND challenge=?
   AND used_at IS NULL AND expires_at>? AND ${eligible}`).bind(now,tokenHash,codeHash,CONTROL_ORIGIN,challenge,now),
  db.prepare(`INSERT INTO control_sessions(token_hash,member_id,credential_version,access_version,expires_at,created_at)
   SELECT ?,member_id,credential_version,access_version,?,? FROM control_pair_codes WHERE code_hash=? AND redemption_hash=? AND used_at=?`)
   .bind(tokenHash,now+CONTROL_SESSION_TTL,now,codeHash,tokenHash,now),
 ]);
 if(!results[0].meta.changes||!results[1].meta.changes)return null;
 const member=await db.prepare('SELECT member_id FROM control_sessions WHERE token_hash=?').bind(tokenHash).first<{member_id:string}>();
 return {token,expiresAt:now+CONTROL_SESSION_TTL,memberId:member?.member_id??''};
}
export async function controlPrincipal(db:D1Database,token:unknown,now=Date.now()):Promise<(ControlPrincipal&{expiresAt:number})|null>{
 if(!validChallenge(token))return null;
 const row=await db.prepare(`SELECT ${columns},s.expires_at AS expiresAt ${joins}
  JOIN control_sessions s ON s.member_id=m.id AND s.credential_version=c.version AND s.access_version=${accessVersion}
  WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND ${active}`).bind(await sha256(token),now).first<Row&{expiresAt:number}>();
 const p=principal(row);return p&&row?{...p,expiresAt:row.expiresAt}:null;
}
export async function revokeControlSession(db:D1Database,token:string,now=Date.now()){
 await db.prepare('UPDATE control_sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL').bind(now,await sha256(token)).run();
}
