// CC.03 — read-only GitHub, deployments and reconciliation routes.
// Every route goes through ctx.authorize (server-side, default deny) and results are
// filtered to the projects in the caller's scope. No route writes to GitHub.
import {registerControlRoutes,controlJson,type ControlRoute,type ControlContext} from './control-http.ts';
import {hasProject} from './control-contract.ts';
import {connectorSecret} from './control-connectors.ts';
import {fetchInventory,syncRepository,validRepoName,projectOf,type InventoryRepo,type RepoSnapshot} from './control-github.ts';
import {listDeployments,checkDeployment,deploymentRegistry} from './control-deployments.ts';
import {fetchLinearProjects,reconcile,type LinearSnapshot} from './control-reconcile.ts';
import {recordControlAudit} from './control-audit.ts';
import {rateLimit} from './security-store.ts';
import {HttpError,readJsonObject} from './security.ts';

function githubToken(ctx:ControlContext){const t=connectorSecret('github',ctx.env);if(!t)throw new HttpError(503,'Connecteur GitHub non configuré sur Server (WARLIKE_GITHUB_READ_TOKEN).');return t}
const ownerLogins=(ctx:ControlContext)=>String(ctx.env.WARLIKE_GITHUB_OWNER_LOGINS??'Motherlode94').split(',').map(x=>x.trim()).filter(Boolean);
const inScope=(ctx:ControlContext,fullName:string)=>hasProject(ctx.user,projectOf(fullName));
function requireGlobal(ctx:ControlContext){if(!ctx.user.projects.includes('*'))throw new HttpError(403,'Portée globale (*) requise pour cette vue.')}
async function readInventory(db:D1Database){
 const row=await db.prepare('SELECT payload_json,complete,synced_at FROM control_github_inventory WHERE id=1').first<{payload_json:string;complete:number;synced_at:number}>();
 return row?{repos:JSON.parse(row.payload_json) as InventoryRepo[],complete:row.complete===1,syncedAt:row.synced_at}:null;
}
async function readLinear(db:D1Database){
 const row=await db.prepare('SELECT payload_json,synced_at FROM control_linear_snapshot WHERE id=1').first<{payload_json:string;synced_at:number}>();
 return row?{...(JSON.parse(row.payload_json) as LinearSnapshot),syncedAt:row.synced_at}:null;
}

export const githubRoutes:ControlRoute[]=[
 {method:'POST',pattern:/^\/api\/control\/github\/inventory\/sync$/,async handle(ctx){
  await ctx.authorize('inventory.sync');requireGlobal(ctx);await readJsonObject(ctx.request,256);
  await rateLimit(ctx.db,'github','control-inventory-sync',6,600);
  const inv=await fetchInventory(githubToken(ctx));
  await ctx.db.prepare(`INSERT INTO control_github_inventory(id,payload_json,complete,synced_at,synced_by) VALUES(1,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json,complete=excluded.complete,synced_at=excluded.synced_at,synced_by=excluded.synced_by`)
   .bind(JSON.stringify(inv.repos),inv.complete?1:0,Date.now(),ctx.user.id).run();
  await recordControlAudit(ctx.db,ctx.user.id,'inventory.sync',inv.complete?'allowed':'error',{detail:`github repos=${inv.repos.length} complet=${inv.complete} requêtes=${inv.requests}`});
  return controlJson({count:inv.repos.length,complete:inv.complete,error:inv.error});
 }},
 {method:'GET',pattern:/^\/api\/control\/github\/inventory$/,async handle(ctx){
  await ctx.authorize('control.read');const inv=await readInventory(ctx.db);
  if(!inv)return controlJson({checked:false,repos:[],complete:false,syncedAt:null});
  const repos=inv.repos.filter(r=>inScope(ctx,r.fullName));
  return controlJson({checked:true,repos,complete:inv.complete,syncedAt:inv.syncedAt,filtered:repos.length!==inv.repos.length});
 }},
 {method:'POST',pattern:/^\/api\/control\/github\/repos\/sync$/,async handle(ctx){
  const input=await readJsonObject(ctx.request,512);if(!validRepoName(input.repo))throw new HttpError(400,'Dépôt invalide (owner/nom).');
  await ctx.authorize('github.sync',projectOf(input.repo));
  await rateLimit(ctx.db,input.repo.toLowerCase(),'control-repo-sync',6,600);
  const snap=await syncRepository(githubToken(ctx),input.repo,ownerLogins(ctx));
  const payload=JSON.stringify(snap);if(payload.length>900000)throw new HttpError(413,'Instantané trop volumineux.');
  await ctx.db.prepare(`INSERT INTO control_github_snapshots(repo_full_name,payload_json,complete,requests_used,synced_at,synced_by) VALUES(?,?,?,?,?,?)
   ON CONFLICT(repo_full_name) DO UPDATE SET payload_json=excluded.payload_json,complete=excluded.complete,requests_used=excluded.requests_used,synced_at=excluded.synced_at,synced_by=excluded.synced_by`)
   .bind(snap.fullName.toLowerCase(),payload,snap.complete?1:0,snap.requests,Date.now(),ctx.user.id).run();
  await recordControlAudit(ctx.db,ctx.user.id,'github.sync','allowed',{projectId:projectOf(snap.fullName),detail:`complet=${snap.complete} requêtes=${snap.requests}`});
  return controlJson(snap);
 }},
 {method:'GET',pattern:/^\/api\/control\/github\/repos\/([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100})$/,async handle(ctx,m){
  const full=m[1]+'/'+m[2];if(!validRepoName(full))throw new HttpError(400,'Dépôt invalide.');
  await ctx.authorize('github.read',projectOf(full));
  const row=await ctx.db.prepare('SELECT payload_json FROM control_github_snapshots WHERE repo_full_name=?').bind(full.toLowerCase()).first<{payload_json:string}>();
  return row?controlJson({checked:true,...JSON.parse(row.payload_json)}):controlJson({checked:false,fullName:full,reason:'Jamais synchronisé.'});
 }},
 // Compatible with the PR watch report shape ({generatedAt, results}) used by the console.
 {method:'GET',pattern:/^\/api\/control\/github\/prs$/,async handle(ctx){
  await ctx.authorize('control.read');
  const rows=(await ctx.db.prepare('SELECT payload_json,synced_at FROM control_github_snapshots ORDER BY repo_full_name LIMIT 500').all<{payload_json:string;synced_at:number}>()).results;
  const snaps=rows.map(r=>JSON.parse(r.payload_json) as RepoSnapshot).filter(s=>inScope(ctx,s.fullName));
  const inv=await readInventory(ctx.db),scope=inv?inv.repos.filter(r=>inScope(ctx,r.fullName)&&!r.archived).length:null;
  const oldest=rows.length?Math.min(...rows.map(r=>r.synced_at)):Date.now();
  return controlJson({generatedAt:new Date(oldest).toISOString(),source:'warlike-server',results:snaps.flatMap(s=>s.pulls.open),
   coverage:{reposSynced:snaps.length,reposInScope:scope,incomplete:snaps.filter(s=>!s.complete).map(s=>s.fullName),rules:snaps.flatMap(s=>s.rules.filter(r=>r.status!=='ok').map(r=>({repo:s.fullName,...r})))},
   errors:snaps.flatMap(s=>s.errors.map(e=>s.fullName+' : '+e)).slice(0,50)});
 }},
 {method:'GET',pattern:/^\/api\/control\/deployments$/,async handle(ctx){
  await ctx.authorize('control.read');
  const all=await listDeployments(ctx.db),global=ctx.user.projects.includes('*');
  return controlJson({deployments:all.filter(d=>global||(d.repo!==null&&inScope(ctx,d.repo))),
   legend:{http:'Réponse HTTP réelle depuis Server (code de statut).',api:'Santé fonctionnelle, uniquement si un point de santé est déclaré.',deployment:'État Cloudflare, non lu avant CC.06.'}});
 }},
 {method:'POST',pattern:/^\/api\/control\/deployments\/([a-z0-9-]{1,60})\/check$/,async handle(ctx,m){
  await ctx.authorize('deployments.check');await readJsonObject(ctx.request,256);
  const d=deploymentRegistry().find(x=>x.id===m[1]);if(d&&!ctx.user.projects.includes('*')&&!(d.repo&&inScope(ctx,d.repo)))throw new HttpError(403,'Déploiement hors de ta portée.');
  return controlJson(await checkDeployment(ctx.db,ctx.user,m[1]));
 }},
 {method:'POST',pattern:/^\/api\/control\/linear\/sync$/,async handle(ctx){
  await ctx.authorize('inventory.sync');requireGlobal(ctx);await readJsonObject(ctx.request,256);
  const key=connectorSecret('linear',ctx.env);if(!key)throw new HttpError(503,'Connecteur Linear non configuré sur Server (WARLIKE_LINEAR_API_KEY).');
  await rateLimit(ctx.db,'linear','control-linear-sync',6,600);
  const snap=await fetchLinearProjects(key);
  await ctx.db.prepare(`INSERT INTO control_linear_snapshot(id,payload_json,complete,synced_at,synced_by) VALUES(1,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json,complete=excluded.complete,synced_at=excluded.synced_at,synced_by=excluded.synced_by`)
   .bind(JSON.stringify(snap),snap.complete?1:0,Date.now(),ctx.user.id).run();
  await recordControlAudit(ctx.db,ctx.user.id,'inventory.sync',snap.complete?'allowed':'error',{detail:`linear projets=${snap.projects.length} complet=${snap.complete}`});
  return controlJson({projects:snap.projects.length,complete:snap.complete,error:snap.error});
 }},
 {method:'GET',pattern:/^\/api\/control\/reconciliation$/,async handle(ctx){
  await ctx.authorize('control.read');requireGlobal(ctx);
  const inv=await readInventory(ctx.db),lin=await readLinear(ctx.db);
  return controlJson({...reconcile({github:inv,deployments:deploymentRegistry(),linear:lin}),syncedAt:{github:inv?.syncedAt??null,linear:lin?.syncedAt??null}});
 }},
];
registerControlRoutes(githubRoutes);
