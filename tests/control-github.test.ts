import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mailDatabase} from './mail-database.ts';
import {sha256} from '../lib/heart-pairing.ts';
import {guardRequest} from '../lib/request-guard.ts';
import {CONTROL_ORIGIN} from '../lib/control-contract.ts';
import {issueControlCode,exchangeControlCode,controlMember} from '../lib/control-sessions.ts';
import {setControlMembership} from '../lib/control-access.ts';
import {paginate,newBudget,nextLink,fetchInventory,syncRepository,classifyPull,ciFromChecks} from '../lib/control-github.ts';
import {deploymentRegistry,checkDeployment,listDeployments} from '../lib/control-deployments.ts';
import {reconcile,repoRefs,fetchLinearProjects} from '../lib/control-reconcile.ts';
import {hubApplications} from '../lib/hub-policy.ts';

const TOKEN='ghp_'+'T'.repeat(36),NOW=Date.parse('2026-12-20T12:00:00Z');
const json=(body:unknown,status=200,headers:Record<string,string>={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json',...headers}});
const noSleep=async()=>{};
type Route=(path:string,init?:RequestInit)=>Response|undefined;
function fakeGitHub(route:Route){
 const calls:{url:string;method:string;auth:string|null}[]=[];
 const fetchImpl=async(url:string,init?:RequestInit)=>{
  const u=new URL(url);calls.push({url,method:init?.method??'GET',auth:new Headers(init?.headers).get('authorization')});
  assert.equal(u.origin,'https://api.github.com');
  return route(u.pathname+u.search,init)??json({message:'Not Found'},404);
 };
 return {fetchImpl,calls,opts:{fetchImpl,sleep:noSleep}};
}
const pr=(n:number,extra:Record<string,unknown>={})=>({number:n,title:'PR '+n,html_url:`https://github.com/Motherlode94/WarLike-Server/pull/${n}`,draft:false,user:{login:'dev'},created_at:'2026-12-18T12:00:00Z',head:{sha:String(n).padStart(40,'a')},...extra});

test('migration 0018 is additive and repeatable',()=>{
 const q=mailDatabase();try{const m=readFileSync(new URL('../drizzle/0018_control_github.sql',import.meta.url),'utf8');assert.doesNotMatch(m.replace(/--[^\n]*/g,''),/\b(DROP|ALTER|DELETE|UPDATE|INSERT)\b/i);q.sql.exec(m);q.sql.exec(m)}finally{q.sql.close()}
});
test('pagination follows rel="next" on api.github.com only, and reports truncation',async()=>{
 assert.equal(nextLink('<https://api.github.com/user/repos?page=2>; rel="next", <https://api.github.com/user/repos?page=3>; rel="last"'),'/user/repos?page=2');
 assert.equal(nextLink('<https://evil.test/x?page=2>; rel="next"'),null);
 const gh=fakeGitHub(p=>{const page=Number(new URLSearchParams(p.split('?')[1]).get('page')||1);return json([{n:page}],200,page<3?{Link:`<https://api.github.com/items?page=${page+1}>; rel="next"`}:{})});
 const all=await paginate('/items?page=1',TOKEN,newBudget(),10,gh.opts);assert.equal(all.items.length,3);assert.equal(all.complete,true);
 const capped=await paginate('/items?page=1',TOKEN,newBudget(),2,gh.opts);assert.equal(capped.complete,false);assert.equal(capped.error,'limite de pages atteinte');
 const budget=newBudget(1);const out=await paginate('/items?page=1',TOKEN,budget,10,gh.opts);assert.equal(out.complete,false);assert.deepEqual(budget.skipped,['/items']);
 assert.ok(gh.calls.every(c=>c.method==='GET'&&c.auth==='Bearer '+TOKEN));
});
test('authenticated inventory includes private and non-"WarLike" repositories',async()=>{
 const repos=['WarLike-Server','WarLike_DeskTop','WarScripts','WarWebAssembly','WAR-A-R'].map((n,i)=>({full_name:'Motherlode94/'+n,private:n==='WarLike_DeskTop',archived:false,fork:false,default_branch:'main',pushed_at:'2026-12-18T00:00:00Z',html_url:'https://github.com/Motherlode94/'+n,homepage:i===2?'https://warscripts.pages.dev':null,has_pages:false}));
 const gh=fakeGitHub(p=>p.startsWith('/user/repos?affiliation=')?json(repos):undefined);
 const inv=await fetchInventory(TOKEN,gh.opts);
 assert.equal(inv.complete,true);assert.deepEqual(inv.repos.map(r=>r.fullName),repos.map(r=>r.full_name));assert.equal(inv.repos.find(r=>r.fullName.endsWith('WarLike_DeskTop'))?.private,true);
});
function repoFixture(opts:{pulls?:unknown[];workflowsStatus?:number;totalWorkflows?:number;checks?:Record<number,unknown[]>;mergeable?:Record<number,unknown>;closed?:unknown[];mergedBy?:Record<number,string>}={}):Route{
 const pulls=opts.pulls??[pr(1)];
 return p=>{
  const base='/repos/Motherlode94/WarLike-Server';
  if(p===base)return json({default_branch:'main',private:false,archived:false,html_url:'https://github.com/Motherlode94/WarLike-Server'});
  if(p.startsWith(base+'/pulls?state=open'))return json(pulls);
  if(p.startsWith(base+'/pulls?state=closed'))return json(opts.closed??[]);
  if(p.startsWith(base+'/branches'))return json([{name:'main'},{name:'cc01'}]);
  if(p.startsWith(base+'/issues'))return json([{number:9},{number:1,pull_request:{}}]);
  if(p.startsWith(base+'/actions/workflows'))return opts.workflowsStatus&&opts.workflowsStatus!==200?json({},opts.workflowsStatus):json({total_count:opts.totalWorkflows??2});
  if(p.startsWith(base+'/actions/runs'))return json({workflow_runs:[{status:'completed',conclusion:'success',html_url:'https://github.com/x/actions/runs/1',updated_at:'2026-12-19T00:00:00Z',name:'tests'}]});
  if(p.startsWith(base+'/releases'))return json([{tag_name:'v0.3.0',name:'0.3.0',draft:false,prerelease:false,published_at:'2026-12-01T00:00:00Z',html_url:'https://github.com/x/releases/1'}]);
  const detail=p.match(/^\/repos\/Motherlode94\/WarLike-Server\/pulls\/(\d+)$/);
  if(detail){const n=Number(detail[1]);return json({...(opts.mergeable?.[n]??{mergeable:true,mergeable_state:'clean'}),merged_by:opts.mergedBy?.[n]?{login:opts.mergedBy[n]}:null})}
  const checks=p.match(/\/commits\/([0-9a-f]{40})\/check-runs/);
  if(checks){const n=Number(checks[1].replace(/^a+/,''));return json({check_runs:opts.checks?.[n]??[{status:'completed',conclusion:'success'}]})}
  return undefined;
 };
}
test('repository sync: branches, issues, releases, CI, conflicts and failing checks',async()=>{
 const gh=fakeGitHub(repoFixture({pulls:[pr(1),pr(2),pr(3,{draft:true})],mergeable:{1:{mergeable:false,mergeable_state:'dirty'},3:{mergeable:null,mergeable_state:'unknown'}},checks:{2:[{status:'completed',conclusion:'failure'}]}}));
 const s=await syncRepository(TOKEN,'Motherlode94/WarLike-Server',['Motherlode94'],NOW,gh.opts);
 assert.equal(s.branches.count,2);assert.equal(s.issues.open,1,'PRs are not counted as issues');assert.equal(s.releases.items[0].tag,'v0.3.0');assert.equal(s.ci.state,'passing');
 const [a,b,c]=s.pulls.open;
 assert.equal(a.merge,'conflict');assert.equal(a.level,'P0');assert.ok(a.reasons.includes('conflit de fusion'));
 assert.equal(b.ci,'failing');assert.equal(b.level,'P0');
 assert.equal(c.merge,'unknown');assert.equal(c.warning,true,'unknown mergeability is flagged, not treated as clean');
 assert.ok(gh.calls.every(x=>x.method==='GET'));
 assert.deepEqual(s.rules.map(r=>[r.rule,r.status]),[['WL-PR-005','ok'],['WL-PR-006','ok']]);
});
test('CI: absence of failure is not success — unread, no workflow and no run are distinct',async()=>{
 assert.equal((await syncRepository(TOKEN,'Motherlode94/WarLike-Server',[],NOW,fakeGitHub(repoFixture({workflowsStatus:500})).opts)).ci.state,'not_checked');
 assert.equal((await syncRepository(TOKEN,'Motherlode94/WarLike-Server',[],NOW,fakeGitHub(repoFixture({totalWorkflows:0})).opts)).ci.state,'no_workflows');
 assert.equal(ciFromChecks(null),'not_checked');assert.equal(ciFromChecks([]),'no_runs');assert.equal(ciFromChecks([{status:'completed',conclusion:'stale'}]),'unknown');
 const p=classifyPull({repo:'r',fullName:'o/r',number:1,title:'t',url:'u',draft:false,author:'a',createdAt:'',ageDays:0,merge:'not_checked',ci:'not_checked'});
 assert.equal(p.warning,true);assert.ok(p.reasons.includes('CI non vérifiée')&&p.reasons.includes('conflits non vérifiés'));
});
test('WL-PR-005 and WL-PR-006 are checked; a request budget truncates explicitly',async()=>{
 const six=[1,2,3,4,5,6].map(n=>pr(n));
 const s=await syncRepository(TOKEN,'Motherlode94/WarLike-Server',['Motherlode94'],NOW,fakeGitHub(repoFixture({pulls:six,closed:[{number:40,merged_at:'2026-12-15T00:00:00Z'},{number:41,merged_at:'2026-12-16T00:00:00Z'}],mergedBy:{40:'Motherlode94',41:'someone-else'}})).opts);
 assert.equal(s.rules[0].status,'violation');assert.match(s.rules[0].detail,/6 PR/);
 assert.equal(s.rules[1].status,'to_review');assert.match(s.rules[1].detail,/#41 par someone-else/);
 const many=Array.from({length:30},(_,i)=>pr(i+1));
 const big=await syncRepository(TOKEN,'Motherlode94/WarLike-Server',[],NOW,fakeGitHub(repoFixture({pulls:many})).opts);
 assert.equal(big.complete,false);assert.ok(big.requests<=45);assert.ok(big.pulls.open.some(p=>p.merge==='not_checked'));assert.ok(big.errors.some(e=>e.includes('budget')));
 assert.equal(big.pulls.open.length,30,'every open PR is listed even when not fully checked');
 await assert.rejects(syncRepository(TOKEN,'../etc',[],NOW),{status:400});
});
test('deployment URLs come from the Hub registry, never from repository names',()=>{
 const reg=deploymentRegistry(),hub=new Map(hubApplications.map(a=>[a.id,a.path]));
 for(const d of reg.filter(d=>d.source==='hub-catalog'))assert.equal(d.url.replace(/\/$/,''),String(hub.get(d.id)).replace(/\/$/,''),d.id);
 assert.equal(reg.find(d=>d.id==='games')?.url,'https://game-hub-v2.pages.dev/');assert.equal(reg.find(d=>d.id==='games')?.repo,null);
 assert.equal(reg.find(d=>d.id==='warscripts')?.url,'https://warscripts.pages.dev/');assert.equal(reg.find(d=>d.id==='store')?.url,'https://warlike-asset-stores.pages.dev/');
 assert.ok(reg.every(d=>d.repoConfirmed===false));assert.ok(!reg.some(d=>d.url.includes('desktop')),'no invented URL for the native DeskTop repo');
});
test('deployment checks separate HTTP availability, API health and deployment state',async()=>{
 const q=mailDatabase();try{
  await setControlMembership(q.db,q.owner,q.alice.id,'operator',['*'],true);
  q.sql.prepare('INSERT INTO warlike_credentials(member_id,login,salt,verifier,iterations,version,must_change,updated_at) VALUES(?,?,?,?,16384,1,0,?)').run(q.alice.id,'alice','AA==','AA==',1);
  const alice=(await controlMember(q.db,q.alice.id))!;
  const html=()=>new Response('<html></html>',{status:200,headers:{'Content-Type':'text/html'}});
  let d=await checkDeployment(q.db,alice,'server-pages',{fetchImpl:async u=>u.endsWith('/api/health')?json({ok:false},503):html(),sleep:noSleep});
  assert.equal(d.http.state,'reachable');assert.equal(d.api.state,'unhealthy');assert.equal(d.api.status,503);assert.equal(d.deployment.state,'unverified');
  d=await checkDeployment(q.db,alice,'server-pages',{fetchImpl:async()=>html(),sleep:noSleep});assert.equal(d.api.state,'invalid_response','a static page is not a healthy API');
  d=await checkDeployment(q.db,alice,'chat',{fetchImpl:async()=>new Response('nf',{status:404}),sleep:noSleep});assert.equal(d.http.state,'http_error');assert.equal(d.http.status,404);assert.equal(d.api.state,'not_applicable');
  d=await checkDeployment(q.db,alice,'heart',{fetchImpl:async()=>{throw new TypeError('dns')},sleep:noSleep});assert.equal(d.http.state,'unreachable');
  const list=await listDeployments(q.db);assert.equal(list.find(x=>x.id==='mail')?.http.state,'not_checked','never tested is not "down" nor "up"');
  await assert.rejects(checkDeployment(q.db,alice,'nope'),{status:404});
 }finally{q.sql.close()}
});
test('reconciliation keeps GitHub, Hub and Linear scopes separate and flags the watched repositories',async()=>{
 assert.deepEqual(repoRefs('Voir https://github.com/Motherlode94/WarScripts et github.com/motherlode94/warlike-server.git'),['motherlode94/warscripts','motherlode94/warlike-server']);
 const repo=(n:string,priv=false)=>({fullName:'Motherlode94/'+n,private:priv,archived:false,fork:false,defaultBranch:'main',pushedAt:'',htmlUrl:'',homepage:null,hasPages:false});
 const github={repos:[repo('WarLike-Server'),repo('WarLike_DeskTop',true),repo('WarScripts'),repo('WAR-A-R')],complete:true};
 const noLinear=reconcile({github,deployments:deploymentRegistry(),linear:null});
 assert.deepEqual(noLinear.scopes.linear,{checked:false});assert.equal(noLinear.scopes.github.checked&&noLinear.scopes.github.accessible,4);
 const w=Object.fromEntries(noLinear.watch.map(x=>[x.repo.split('/')[1],x]));
 assert.equal(w.WarLike_DeskTop.github,'present');assert.equal(w.WarLike_DeskTop.visibility,'private');assert.deepEqual(w.WarLike_DeskTop.hub,[]);assert.equal(w.WarLike_DeskTop.linear,'not_checked');
 assert.deepEqual(w.WarScripts.hub,['warscripts']);assert.equal(w.WarWebAssembly.github,'absent');
 assert.ok(noLinear.hubWithoutRepo.some(h=>h.id==='games'));
 const linear={complete:true,error:null,projects:[{id:'p1',name:'Desk',url:'',repos:['motherlode94/warlike_desktop','motherlode94/ghost-repo']}]};
 const withLinear=reconcile({github,deployments:deploymentRegistry(),linear});
 assert.equal(withLinear.watch.find(x=>x.repo.endsWith('DeskTop'))?.linear,'present');assert.equal(withLinear.watch.find(x=>x.repo.endsWith('WarScripts'))?.linear,'absent');
 assert.ok(withLinear.entries.find(e=>e.repo==='motherlode94/ghost-repo')?.flags.includes('linear_depot_inaccessible'));
 assert.ok(withLinear.entries.find(e=>e.repo==='Motherlode94/WAR-A-R')?.flags.includes('hors_linear'));
 const partial=reconcile({github:{...github,complete:false},deployments:[],linear:null});assert.equal(partial.watch.find(x=>x.repo.endsWith('WarWebAssembly'))?.github,'not_found_incomplete');
 const lin=await fetchLinearProjects('lin_api_x',{fetchImpl:async()=>json({errors:[{message:'Cannot query field'}]}),sleep:noSleep});assert.equal(lin.complete,false);assert.match(String(lin.error),/GraphQL/);
});
test('HTTP: scope filtering, read-only roles and global views',async()=>{
 const q=mailDatabase();const realFetch=globalThis.fetch;try{
  for(const [i,u] of [q.owner,q.alice,q.bob].entries())q.sql.prepare('INSERT INTO warlike_credentials(member_id,login,salt,verifier,iterations,version,must_change,updated_at) VALUES(?,?,?,?,16384,1,0,?)').run(u.id,'n'+i,'AA==','AA==',1);
  await setControlMembership(q.db,q.owner,q.alice.id,'operator',['*'],true);await setControlMembership(q.db,q.owner,q.bob.id,'viewer',['github:motherlode94/warlike-mail'],true);
  const tok=async(u:{id:string;email:string;name:string;role:string})=>{const v='v'.repeat(43);return (await exchangeControlCode(q.db,await issueControlCode(q.db,u,await sha256(v)),v))!.token};
  const alice=await tok(q.alice),bob=await tok(q.bob),env={DB:q.db,WARLIKE_AUTH_ENABLED:'true',WARLIKE_GITHUB_READ_TOKEN:TOKEN};
  const call=(t:string,path:string,body?:unknown)=>guardRequest(new Request('https://server.test'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+t,Origin:CONTROL_ORIGIN,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,()=>{throw Error('no fall-through')});
  globalThis.fetch=(async(url:string|URL|Request,init?:RequestInit)=>fakeGitHub(repoFixture()).fetchImpl(String(url),init)) as typeof fetch;
  assert.equal((await call(bob,'/api/control/github/repos/sync',{repo:'Motherlode94/WarLike-Server'})).status,403,'viewer cannot sync');
  const synced=await call(alice,'/api/control/github/repos/sync',{repo:'Motherlode94/WarLike-Server'});assert.equal(synced.status,200);assert.ok(!(await synced.text()).includes(TOKEN));
  const mine=await (await call(alice,'/api/control/github/prs')).json() as {results:unknown[];generatedAt:string};assert.equal(mine.results.length,1);assert.ok(Date.parse(mine.generatedAt));
  const theirs=await (await call(bob,'/api/control/github/prs')).json() as {results:unknown[]};assert.equal(theirs.results.length,0,'out-of-scope PRs are filtered');
  assert.equal((await call(bob,'/api/control/github/repos/Motherlode94/WarLike-Server')).status,403);
  assert.equal((await call(bob,'/api/control/reconciliation')).status,403,'global view needs * scope');
  assert.equal((await call(alice,'/api/control/reconciliation')).status,200);
  const deps=await (await call(bob,'/api/control/deployments')).json() as {deployments:{id:string}[]};assert.deepEqual(deps.deployments.map(d=>d.id),['mail']);
 }finally{globalThis.fetch=realFetch;q.sql.close()}
});
