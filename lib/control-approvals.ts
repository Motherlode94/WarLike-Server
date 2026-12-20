// CC.01 — Approvals for sensitive Control Center actions.
// Nominative (requester and decider recorded, never the same person), time-limited,
// single-use (atomic status transition) and bound to the exact action, project and
// canonical parameter hash. The decider's rights are re-checked at consumption.
import {sha256} from './heart-pairing.ts';
import {APPROVAL_REQUEST_TTL,APPROVAL_USE_TTL,can,isControlAction,normalizedProject,requiresApproval,type ControlAction,type ControlPrincipal} from './control-contract.ts';
import {controlSql} from './control-sessions.ts';
import {controlAudit,recordControlAudit,scrub} from './control-audit.ts';
import {HttpError} from './security.ts';

function canonical(value:unknown,depth=0):string{
 if(depth>8)throw new HttpError(400,'Paramètres trop imbriqués.');
 if(value===null||typeof value==='boolean')return JSON.stringify(value);
 if(typeof value==='number'){if(!Number.isFinite(value))throw new HttpError(400,'Paramètre numérique invalide.');return JSON.stringify(value)}
 if(typeof value==='string')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(v=>canonical(v,depth+1)).join(',')+']';
 if(typeof value==='object')return '{'+Object.keys(value as object).sort().map(k=>JSON.stringify(k)+':'+canonical((value as Record<string,unknown>)[k],depth+1)).join(',')+'}';
 throw new HttpError(400,'Paramètres invalides.');
}
export async function actionHash(action:ControlAction,projectId:string,params:unknown){
 if(!params||typeof params!=='object'||Array.isArray(params))throw new HttpError(400,'Paramètres objet requis.');
 const text=canonical({action,projectId,params});
 if(text.length>8192)throw new HttpError(413,'Paramètres trop volumineux.');
 return sha256(text);
}
function sensitiveTarget(action:unknown,projectId:unknown){
 if(!isControlAction(action)||!requiresApproval(action))throw new HttpError(400,'Action inconnue ou ne nécessitant pas d’approbation.');
 const project=normalizedProject(projectId);if(!project)throw new HttpError(400,'Projet invalide.');
 return {action,project};
}

export async function requestApproval(db:D1Database,user:ControlPrincipal,input:{action:unknown;projectId:unknown;params:unknown;summary:unknown},now=Date.now()){
 const {action,project}=sensitiveTarget(input.action,input.projectId);
 if(!can(user,action,project)){await recordControlAudit(db,user.id,'approval.request','denied',{projectId:project,detail:action},now);throw new HttpError(403,'Action non autorisée pour ce projet.')}
 if(typeof input.summary!=='string'||!input.summary.trim()||input.summary.length>300)throw new HttpError(400,'Résumé de la demande requis (300 caractères maximum).');
 const id=crypto.randomUUID(),hash=await actionHash(action,project,input.params);
 await db.batch([
  db.prepare("INSERT INTO control_approvals(id,action,project_id,params_hash,summary,requested_by,requested_at,expires_at,status) VALUES(?,?,?,?,?,?,?,?,'pending')")
   .bind(id,action,project,hash,scrub(input.summary.trim()),user.id,now,now+APPROVAL_REQUEST_TTL),
  db.prepare("UPDATE control_approvals SET status='expired' WHERE id IN (SELECT id FROM control_approvals WHERE status IN ('pending','approved') AND expires_at<=? LIMIT 100)").bind(now),
  controlAudit(db,user.id,'approval.request','allowed',{projectId:project,targetId:id,detail:action},now),
 ]);
 return {id,action,projectId:project,expiresAt:now+APPROVAL_REQUEST_TTL,status:'pending' as const};
}

export async function decideApproval(db:D1Database,approver:ControlPrincipal,id:unknown,decision:unknown,now=Date.now()){
 if(typeof id!=='string'||!/^[0-9a-f-]{36}$/.test(id)||(decision!=='approved'&&decision!=='refused'))throw new HttpError(400,'Décision invalide.');
 const row=await db.prepare('SELECT action,project_id,requested_by FROM control_approvals WHERE id=?').bind(id).first<{action:string;project_id:string;requested_by:string}>();
 if(!row)throw new HttpError(404,'Demande introuvable.');
 if(row.requested_by===approver.id){await recordControlAudit(db,approver.id,'approval.decide','denied',{projectId:row.project_id,targetId:id,detail:'auto-approbation'},now);throw new HttpError(403,'Une demande ne peut pas être approuvée par son auteur.')}
 if(!can(approver,'approvals.decide',row.project_id)){await recordControlAudit(db,approver.id,'approval.decide','denied',{projectId:row.project_id,targetId:id},now);throw new HttpError(403,'Rôle approbateur requis sur ce projet.')}
 const result=await db.prepare(`UPDATE control_approvals SET status=?,decided_by=?,decided_at=?,approver_access_version=?,
  expires_at=CASE WHEN ?='approved' THEN MIN(expires_at,?) ELSE expires_at END
  WHERE id=? AND status='pending' AND expires_at>? AND requested_by<>?`)
  .bind(decision,approver.id,now,approver.accessVersion,decision,now+APPROVAL_USE_TTL,id,now,approver.id).run();
 if(result.meta.changes!==1)throw new HttpError(409,'Demande déjà traitée ou expirée.');
 await recordControlAudit(db,approver.id,'approval.decide','allowed',{projectId:row.project_id,targetId:id,detail:`${row.action} ${decision}`},now);
 return {id,status:decision};
}

/** Atomically consumes an approval. Returns false (never throws) when it cannot be used. */
export async function consumeApproval(db:D1Database,user:ControlPrincipal,input:{approvalId:unknown;action:ControlAction;projectId:string;params:unknown},now=Date.now()){
 if(typeof input.approvalId!=='string'||!/^[0-9a-f-]{36}$/.test(input.approvalId))return false;
 const hash=await actionHash(input.action,input.projectId,input.params);
 const {joins,active,accessVersion}=controlSql;
 // The decider must still be active, still approver on the project, with the same access version.
 const deciderValid=`EXISTS(SELECT 1 ${joins} WHERE m.id=control_approvals.decided_by AND ${active}
  AND ${accessVersion}=control_approvals.approver_access_version
  AND (m.role='owner' OR (cm.role='approver' AND (EXISTS(SELECT 1 FROM json_each(cm.projects_json) WHERE value IN ('*',control_approvals.project_id))))))`;
 const result=await db.prepare(`UPDATE control_approvals SET status='consumed',consumed_at=?
  WHERE id=? AND status='approved' AND requested_by=? AND action=? AND project_id=? AND params_hash=? AND expires_at>? AND ${deciderValid}`)
  .bind(now,input.approvalId,user.id,input.action,input.projectId,hash,now).run();
 return result.meta.changes===1;
}

/** Central server-side gate: default deny, role + project scope, then approval for sensitive actions. */
export async function authorizeControlAction(db:D1Database,user:ControlPrincipal,action:unknown,projectId:unknown,options:{approvalId?:unknown;params?:unknown}={},now=Date.now()){
 const project=normalizedProject(projectId??'global');
 if(!isControlAction(action)||!project||!can(user,action,project)){
  await recordControlAudit(db,user.id,typeof action==='string'?action:'unknown','denied',{projectId:project,detail:'permission'},now);
  throw new HttpError(403,'Action non autorisée.');
 }
 if(requiresApproval(action)){
  const ok=await consumeApproval(db,user,{approvalId:options.approvalId,action,projectId:project,params:options.params??{}},now);
  if(!ok){await recordControlAudit(db,user.id,action,'denied',{projectId:project,detail:'approbation absente, expirée, déjà utilisée ou non conforme'},now);throw new HttpError(403,'Approbation valide requise pour cette action exacte.')}
  await recordControlAudit(db,user.id,action,'allowed',{projectId:project,targetId:String(options.approvalId)},now);
 }
 return {action,projectId:project};
}

export async function listApprovals(db:D1Database,user:ControlPrincipal,now=Date.now()){
 const rows=(await db.prepare(`SELECT id,action,project_id,summary,requested_by,requested_at,expires_at,
  CASE WHEN status IN ('pending','approved') AND expires_at<=? THEN 'expired' ELSE status END AS status,decided_by,decided_at,consumed_at
  FROM control_approvals ORDER BY requested_at DESC LIMIT 200`).bind(now).all<{project_id:string;requested_by:string}>()).results;
 return rows.filter(r=>r.requested_by===user.id||can(user,'approvals.decide',r.project_id)).slice(0,100);
}
