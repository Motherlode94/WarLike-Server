// CC.03 — Authenticated, read-only GitHub integration for the Control Center.
// Only GET requests to api.github.com, complete pagination (Link rel="next") within an
// explicit request budget, and every result says whether it is complete. An absent
// failure is never reported as a success: unchecked data is labelled "not_checked".
import {boundedFetch,boundedJson,type OutboundOptions} from './control-outbound.ts';
import {HttpError} from './security.ts';

export const GITHUB_API='https://api.github.com';
export const REQUEST_BUDGET=45; // below the Workers free-plan subrequest limit (50)
export type Budget={used:number;max:number;skipped:string[]};
export const newBudget=(max=REQUEST_BUDGET):Budget=>({used:0,max,skipped:[]});
type Page={status:number;data:unknown;next:string|null;error?:string};

export function nextLink(header:string|null):string|null{
 if(!header)return null;
 for(const part of header.split(',')){
  const m=part.match(/<([^>]+)>\s*;\s*rel="next"/);
  if(m){try{const u=new URL(m[1]);return u.origin===GITHUB_API?u.pathname+u.search:null}catch{return null}}
 }
 return null;
}
export async function ghGet(path:string,token:string,budget:Budget,options:OutboundOptions={}):Promise<Page>{
 if(!path.startsWith('/')||path.startsWith('//'))throw new HttpError(500,'Chemin GitHub invalide.');
 if(budget.used>=budget.max){budget.skipped.push(path.split('?')[0]);return {status:0,data:null,next:null,error:'budget de requêtes atteint'}}
 budget.used++;
 const result=await boundedFetch(GITHUB_API+path,{method:'GET',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'WarLike-Server-Control/0.4',Authorization:'Bearer '+token}},{retries:1,...options});
 if(!result.response)return {status:0,data:null,next:null,error:result.error??'erreur réseau'};
 const r=result.response;
 return {status:r.status,data:r.status===204?null:await boundedJson(r,2_000_000),next:nextLink(r.headers.get('link'))};
}
/** Follows rel="next" until the end, the page cap or the budget. complete=false says which. */
export async function paginate<T>(path:string,token:string,budget:Budget,maxPages:number,options:OutboundOptions={}):Promise<{items:T[];complete:boolean;status:number;error?:string}>{
 const items:T[]=[];let next:string|null=path,pages=0,status=0;
 while(next){
  if(pages>=maxPages)return {items,complete:false,status,error:'limite de pages atteinte'};
  const page=await ghGet(next,token,budget,options);pages++;status=page.status;
  if(page.status!==200||!Array.isArray(page.data))return {items,complete:false,status,error:page.error??('HTTP '+page.status)};
  items.push(...page.data as T[]);next=page.next;
 }
 return {items,complete:true,status};
}

const str=(v:unknown,max=300)=>typeof v==='string'?v.slice(0,max):'';
const rec=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
export const validRepoName=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(v)&&!v.includes('..');
export const projectOf=(fullName:string)=>'github:'+fullName.toLowerCase();

export type InventoryRepo={fullName:string;private:boolean;archived:boolean;fork:boolean;defaultBranch:string;pushedAt:string;htmlUrl:string;homepage:string|null;hasPages:boolean};
export async function fetchInventory(token:string,options:OutboundOptions={}){
 const budget=newBudget();
 const r=await paginate<unknown>('/user/repos?affiliation=owner,collaborator,organization_member&sort=full_name&per_page=100',token,budget,10,options);
 const repos:InventoryRepo[]=r.items.map(rec).filter(x=>validRepoName(x.full_name)).map(x=>({
  fullName:x.full_name as string,private:x.private===true,archived:x.archived===true,fork:x.fork===true,defaultBranch:str(x.default_branch,100)||'main',
  pushedAt:str(x.pushed_at,40),htmlUrl:str(x.html_url),homepage:str(x.homepage)||null,hasPages:x.has_pages===true}));
 return {repos,complete:r.complete,error:r.error??null,requests:budget.used};
}

export type CiState='not_checked'|'no_workflows'|'no_runs'|'running'|'passing'|'failing'|'cancelled'|'unknown';
export function ciFromRun(run:Record<string,unknown>|null):CiState{
 if(!run)return 'no_runs';
 if(run.status!=='completed')return 'running';
 return ({success:'passing',failure:'failing',timed_out:'failing',startup_failure:'failing',action_required:'failing',cancelled:'cancelled',skipped:'unknown',neutral:'unknown'} as Record<string,CiState>)[String(run.conclusion)]??'unknown';
}
export function ciFromChecks(runs:unknown[]|null):CiState{
 if(!runs)return 'not_checked';
 if(!runs.length)return 'no_runs';
 const list=runs.map(rec);
 if(list.some(c=>['failure','timed_out','action_required','startup_failure'].includes(String(c.conclusion))))return 'failing';
 if(list.some(c=>c.status!=='completed'))return 'running';
 if(list.every(c=>['success','neutral','skipped'].includes(String(c.conclusion))))return 'passing';
 return 'unknown';
}
export type PullSummary={repo:string;fullName:string;number:number;title:string;url:string;draft:boolean;author:string;createdAt:string;ageDays:number;
 merge:'conflict'|'clean'|'blocked'|'unknown'|'not_checked';ci:CiState;level:'P0'|'P1'|'P2'|'P3';reasons:string[];warning:boolean;failed:boolean;conflict:boolean;pending:boolean};
export function classifyPull(p:Omit<PullSummary,'level'|'reasons'|'warning'|'failed'|'conflict'|'pending'>,staleDays=7):PullSummary{
 const conflict=p.merge==='conflict',failed=p.ci==='failing',pending=p.ci==='running',reasons:string[]=[];
 if(conflict)reasons.push('conflit de fusion');if(failed)reasons.push('CI échouée');if(pending)reasons.push('CI en cours');
 if(p.ageDays>=staleDays)reasons.push('inactive depuis '+p.ageDays+' j');
 // Unknown is not "fine": say so explicitly.
 const warning=p.merge==='not_checked'||p.merge==='unknown'||p.ci==='not_checked'||p.ci==='unknown';
 if(p.merge==='not_checked')reasons.push('conflits non vérifiés');else if(p.merge==='unknown')reasons.push('état de fusion non calculé par GitHub');
 if(p.ci==='not_checked')reasons.push('CI non vérifiée');else if(p.ci==='no_runs')reasons.push('aucune CI sur ce commit');
 const level=conflict||failed?'P0':p.ageDays>=staleDays?'P1':p.draft?'P2':'P3';
 return {...p,level,reasons,warning,failed,conflict,pending};
}
export type RuleCheck={rule:'WL-PR-005'|'WL-PR-006';status:'ok'|'violation'|'to_review'|'not_checked';detail:string};

export async function syncRepository(token:string,fullName:string,ownerLogins:string[],now=Date.now(),options:OutboundOptions={}){
 if(!validRepoName(fullName))throw new HttpError(400,'Nom de dépôt invalide.');
 const budget=newBudget(),base='/repos/'+fullName,errors:string[]=[];
 const repoPage=await ghGet(base,token,budget,options);
 if(repoPage.status===404||repoPage.status===403)throw new HttpError(404,'Dépôt inaccessible avec le jeton serveur.');
 if(repoPage.status!==200)throw new HttpError(502,'GitHub indisponible ('+(repoPage.error??'HTTP '+repoPage.status)+').');
 const repo=rec(repoPage.data),defaultBranch=str(repo.default_branch,100)||'main';
 const pulls=await paginate<unknown>(base+'/pulls?state=open&per_page=100',token,budget,5,options);
 const branches=await paginate<unknown>(base+'/branches?per_page=100',token,budget,5,options);
 const issues=await paginate<unknown>(base+'/issues?state=open&per_page=100',token,budget,5,options);
 const workflows=await ghGet(base+'/actions/workflows?per_page=1',token,budget,options);
 let ci:{state:CiState;runUrl:string|null;at:string|null;detail:string}={state:'not_checked',runUrl:null,at:null,detail:workflows.error??'HTTP '+workflows.status};
 if(workflows.status===200){
  if(Number(rec(workflows.data).total_count)===0)ci={state:'no_workflows',runUrl:null,at:null,detail:'Aucun workflow GitHub Actions (vérifié).'};
  else{
   const runs=await ghGet(base+'/actions/runs?branch='+encodeURIComponent(defaultBranch)+'&per_page=1',token,budget,options);
   if(runs.status===200&&Array.isArray(rec(runs.data).workflow_runs)){const run=(rec(runs.data).workflow_runs as unknown[]).map(rec)[0]??null;ci={state:ciFromRun(run),runUrl:run?str(run.html_url):null,at:run?str(run.updated_at,40):null,detail:run?str(run.name,120):'Aucune exécution sur '+defaultBranch+'.'}}
   else ci.detail=runs.error??'HTTP '+runs.status;
  }
 }
 const releasesPage=await ghGet(base+'/releases?per_page=10',token,budget,options);
 const releases=releasesPage.status===200&&Array.isArray(releasesPage.data)?{checked:true,complete:!releasesPage.next,items:(releasesPage.data as unknown[]).map(rec).map(r=>({tag:str(r.tag_name,100),name:str(r.name,200),draft:r.draft===true,prerelease:r.prerelease===true,publishedAt:str(r.published_at,40),url:str(r.html_url)}))}:{checked:false,complete:false,items:[]};
 // Per-PR mergeability and checks: the most important signals, within the remaining budget.
 const open=pulls.items.map(rec);const summaries:PullSummary[]=[];
 for(const p of open){
  const number=Number(p.number),head=rec(p.head),sha=str(head.sha,64);
  let merge:PullSummary['merge']='not_checked',ciState:CiState='not_checked';
  const detail=await ghGet(base+'/pulls/'+number,token,budget,options);
  if(detail.status===200){const d=rec(detail.data);merge=d.mergeable===false||d.mergeable_state==='dirty'?'conflict':d.mergeable===null||d.mergeable_state==='unknown'?'unknown':d.mergeable_state==='blocked'?'blocked':'clean'}
  if(/^[0-9a-f]{40}$/.test(sha)){const checks=await ghGet(base+'/commits/'+sha+'/check-runs?per_page=100',token,budget,options);if(checks.status===200&&Array.isArray(rec(checks.data).check_runs))ciState=ciFromChecks(rec(checks.data).check_runs as unknown[])}
  const createdAt=str(p.created_at,40),age=Math.max(0,Math.floor((now-Date.parse(createdAt))/86400000))||0;
  summaries.push(classifyPull({repo:fullName.split('/')[1],fullName,number,title:str(p.title,280),url:str(p.html_url),draft:p.draft===true,author:str(rec(p.user).login,100),createdAt,ageDays:age,merge,ci:ciState}));
 }
 // Rules of the WarLike bible, as far as GitHub data can show them.
 const rules:RuleCheck[]=[];
 rules.push(!pulls.complete?{rule:'WL-PR-005',status:'not_checked',detail:'Liste des PR ouvertes incomplète.'}:open.length>5?{rule:'WL-PR-005',status:'violation',detail:open.length+' PR ouvertes (maximum 5).'}:{rule:'WL-PR-005',status:'ok',detail:open.length+' PR ouverte(s).'});
 const closed=await ghGet(base+'/pulls?state=closed&sort=updated&direction=desc&per_page=20',token,budget,options);
 if(closed.status!==200||!Array.isArray(closed.data))rules.push({rule:'WL-PR-006',status:'not_checked',detail:'PR fusionnées non lues.'});
 else{
  const recent=(closed.data as unknown[]).map(rec).filter(p=>p.merged_at&&now-Date.parse(String(p.merged_at))<=30*86400000).slice(0,5);
  const by:string[]=[];let unchecked=0;
  for(const p of recent){const d=await ghGet(base+'/pulls/'+Number(p.number),token,budget,options);if(d.status===200){const login=str(rec(rec(d.data).merged_by).login,100);if(login&&!ownerLogins.map(x=>x.toLowerCase()).includes(login.toLowerCase()))by.push('#'+p.number+' par '+login)}else unchecked++}
  // GitHub cannot prove an owner's authorization: a merge by someone else is "to review", not a proven breach.
  rules.push(by.length?{rule:'WL-PR-006',status:'to_review',detail:'Fusions par un autre compte que le propriétaire : '+by.join(', ')}:unchecked?{rule:'WL-PR-006',status:'not_checked',detail:unchecked+' fusion(s) non vérifiée(s).'}:{rule:'WL-PR-006',status:'ok',detail:recent.length+' fusion(s) récente(s), toutes par le propriétaire.'});
 }
 for(const [name,r] of [['PR',pulls],['branches',branches],['issues',issues]] as const)if(!r.complete)errors.push(name+' : '+(r.error??'incomplet'));
 if(budget.skipped.length)errors.push('budget de '+budget.max+' requêtes atteint ; non lus : '+[...new Set(budget.skipped)].slice(0,10).join(', '));
 const complete=pulls.complete&&branches.complete&&issues.complete&&releases.checked&&ci.state!=='not_checked'&&!budget.skipped.length&&summaries.every(s=>s.merge!=='not_checked'&&s.ci!=='not_checked');
 return {
  fullName,private:repo.private===true,archived:repo.archived===true,defaultBranch,htmlUrl:str(repo.html_url),syncedAt:new Date(now).toISOString(),complete,requests:budget.used,errors,
  branches:{complete:branches.complete,count:branches.items.length,names:branches.items.map(rec).map(b=>str(b.name,200)).slice(0,200)},
  issues:{complete:issues.complete,open:issues.items.map(rec).filter(i=>!i.pull_request).length},
  pulls:{complete:pulls.complete,open:summaries},
  releases,ci,rules,
 };
}
export type RepoSnapshot=Awaited<ReturnType<typeof syncRepository>>;
