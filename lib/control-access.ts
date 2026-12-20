// CC.01 — Control Center memberships: granted only by the Server owner,
// never to oneself (also enforced by a CHECK constraint), never to the owner account.
import {isControlRole,normalizedProjects} from './control-contract.ts';
import {controlAudit} from './control-audit.ts';
import {HttpError} from './security.ts';
import type {Principal} from './policy.ts';

export async function setControlMembership(db:D1Database,actor:Principal,memberId:unknown,role:unknown,projects:unknown,enabled:unknown,now=Date.now()){
 if(actor.role!=='owner')throw new HttpError(403,'Gestion des accès Control Center réservée au propriétaire.');
 if(typeof memberId!=='string'||!memberId||memberId.length>80||!isControlRole(role)||typeof enabled!=='boolean')throw new HttpError(400,'Membre, rôle ou statut invalide.');
 if(memberId===actor.id)throw new HttpError(403,'Auto-attribution de privilèges interdite.');
 const scope=normalizedProjects(projects);
 if(!scope||(enabled&&!scope.length))throw new HttpError(400,'Liste de projets invalide.');
 const target=await db.prepare('SELECT id,role FROM members WHERE id=?').bind(memberId).first<{id:string;role:string}>();
 if(!target)throw new HttpError(404,'Membre introuvable.');
 if(target.role==='owner')throw new HttpError(403,'Les accès du propriétaire sont protégés.');
 await db.batch([
  db.prepare(`INSERT INTO control_memberships(member_id,role,projects_json,status,version,updated_at,updated_by) VALUES(?,?,?,?,1,?,?)
   ON CONFLICT(member_id) DO UPDATE SET role=excluded.role,projects_json=excluded.projects_json,status=excluded.status,
   version=control_memberships.version+1,updated_at=excluded.updated_at,updated_by=excluded.updated_by`)
   .bind(memberId,role,JSON.stringify(scope),enabled?'active':'revoked',now,actor.id),
  // Any change of rights invalidates pending codes, sessions and not-yet-used approvals of that member.
  db.prepare('DELETE FROM control_pair_codes WHERE member_id=?').bind(memberId),
  db.prepare('UPDATE control_sessions SET revoked_at=? WHERE member_id=? AND revoked_at IS NULL').bind(now,memberId),
  db.prepare("UPDATE control_approvals SET status='expired' WHERE status IN ('pending','approved') AND (requested_by=? OR decided_by=?)").bind(memberId,memberId),
  db.prepare('INSERT INTO audit_events(id,actor_id,action,target_id,detail,created_at) VALUES(?,?,?,?,?,?)')
   .bind(crypto.randomUUID(),actor.id,'control.access.change',memberId,JSON.stringify({role,enabled,projects:scope.length}),now),
  controlAudit(db,actor.id,'control.access.change','allowed',{targetId:memberId,detail:`role=${role} enabled=${enabled} projects=${scope.join(',').slice(0,300)}`},now),
 ]);
}
export async function listControlAccess(db:D1Database){
 const members=(await db.prepare('SELECT id,name,role FROM members ORDER BY created_at DESC LIMIT 500').all()).results;
 const access=(await db.prepare('SELECT member_id,role,projects_json,status,version,updated_at,updated_by FROM control_memberships LIMIT 1000').all<{projects_json:string}>()).results
  .map(({projects_json,...row})=>({...row,projects:JSON.parse(projects_json) as string[]}));
 return {members,access};
}
