// Control audit: metadata only. Callers must never pass tokens, codes, verifiers,
// secrets, request bodies or provider responses; detail is length-bounded and scrubbed.
const SECRET_LIKE=/(?:bearer\s+\S+|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|xox[abpr]-[A-Za-z0-9-]{10,}|lin_api_[A-Za-z0-9]{16,}|[A-Za-z0-9_-]{43,})/gi;
export function scrub(value:string):string{return value.replace(SECRET_LIKE,'[masqué]').slice(0,500)}
export type AuditOutcome='allowed'|'denied'|'error';
export function controlAudit(db:D1Database,actorId:string|null,action:string,outcome:AuditOutcome,extra:{projectId?:string|null;targetId?:string|null;detail?:string}={},now=Date.now()){
 return db.prepare('INSERT INTO control_audit(id,actor_id,action,project_id,target_id,outcome,detail,created_at) VALUES(?,?,?,?,?,?,?,?)')
  .bind(crypto.randomUUID(),actorId,action.slice(0,80),extra.projectId??null,extra.targetId??null,outcome,scrub(extra.detail??''),now);
}
export async function recordControlAudit(...args:Parameters<typeof controlAudit>){await controlAudit(...args).run()}
