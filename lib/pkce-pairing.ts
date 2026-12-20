// Generic one-use PKCE pairing for a browser application on its own origin.
// Same guarantees as the Academy/Business and Control Center pairings: hashed code,
// 120 s, single use (atomic redemption), bound to the verifier, to the credential
// version and to the application's access version; hashed 8 h bearer, revocable.
// Table names come only from the fixed definitions in code, never from a request.
import {sha256,validChallenge} from './heart-pairing.ts';
import {HttpError} from './security.ts';
import type {Principal} from './policy.ts';

export type PairingSpec={
 codes:string;sessions:string;origin:string;codeTtl:number;sessionTtl:number;
 /** SQL fragments over members m and warlike_credentials c, with the app's own joins. */
 joins:string;active:string;accessVersion:string;columns:string;deniedMessage:string;
};
const TABLE=/^[a-z_]{3,40}$/;
const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');

export function pairing(spec:PairingSpec){
 if(!TABLE.test(spec.codes)||!TABLE.test(spec.sessions))throw Error('Invalid pairing tables');
 const {codes,sessions,origin,joins,active,accessVersion,columns}=spec;
 return {
  async member<T>(db:D1Database,memberId:string){
   return db.prepare(`SELECT ${columns} ${joins} WHERE m.id=? AND ${active}`).bind(memberId).first<T>();
  },
  async issue(db:D1Database,user:Principal,challenge:unknown,now=Date.now()){
   if(!validChallenge(challenge))throw new HttpError(400,'Challenge PKCE invalide.');
   const code=random();
   const results=await db.batch([
    db.prepare(`INSERT INTO ${codes}(code_hash,member_id,origin,challenge,credential_version,access_version,expires_at,created_at)
     SELECT ?,m.id,?,?,c.version,${accessVersion},?,? ${joins} WHERE m.id=? AND ${active}`)
     .bind(await sha256(code),origin,challenge,now+spec.codeTtl,now,user.id),
    db.prepare(`DELETE FROM ${codes} WHERE code_hash IN (SELECT code_hash FROM ${codes} WHERE expires_at<=? LIMIT 100)`).bind(now),
    db.prepare(`DELETE FROM ${sessions} WHERE token_hash IN (SELECT token_hash FROM ${sessions} WHERE expires_at<=? LIMIT 100)`).bind(now),
   ]);
   if(!results[0].meta.changes)throw new HttpError(403,spec.deniedMessage);
   return code;
  },
  async exchange(db:D1Database,code:unknown,verifier:unknown,now=Date.now()){
   if(!validChallenge(code)||typeof verifier!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(verifier))return null;
   const token=random(),tokenHash=await sha256(token),codeHash=await sha256(code),challenge=await sha256(verifier);
   const eligible=`EXISTS(SELECT 1 ${joins} WHERE m.id=${codes}.member_id AND ${active}
    AND c.version=${codes}.credential_version AND ${accessVersion}=${codes}.access_version)`;
   const results=await db.batch([
    db.prepare(`UPDATE ${codes} SET used_at=?,redemption_hash=? WHERE code_hash=? AND origin=? AND challenge=? AND used_at IS NULL AND expires_at>? AND ${eligible}`)
     .bind(now,tokenHash,codeHash,origin,challenge,now),
    db.prepare(`INSERT INTO ${sessions}(token_hash,member_id,credential_version,access_version,expires_at,created_at)
     SELECT ?,member_id,credential_version,access_version,?,? FROM ${codes} WHERE code_hash=? AND redemption_hash=? AND used_at=?`)
     .bind(tokenHash,now+spec.sessionTtl,now,codeHash,tokenHash,now),
   ]);
   if(!results[0].meta.changes||!results[1].meta.changes)return null;
   const row=await db.prepare(`SELECT member_id FROM ${sessions} WHERE token_hash=?`).bind(tokenHash).first<{member_id:string}>();
   return {token,expiresAt:now+spec.sessionTtl,memberId:row?.member_id??''};
  },
  async principal<T>(db:D1Database,token:unknown,now=Date.now()){
   if(!validChallenge(token))return null;
   return db.prepare(`SELECT ${columns},s.expires_at AS expiresAt ${joins}
    JOIN ${sessions} s ON s.member_id=m.id AND s.credential_version=c.version AND s.access_version=${accessVersion}
    WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND ${active}`).bind(await sha256(token),now).first<T&{expiresAt:number}>();
  },
  async revoke(db:D1Database,token:string,now=Date.now()){
   await db.prepare(`UPDATE ${sessions} SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL`).bind(now,await sha256(token)).run();
  },
 };
}
