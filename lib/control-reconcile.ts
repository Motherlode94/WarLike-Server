// CC.03 — Scope reconciliation between GitHub (accessible repositories), the Hub
// (declared deployments) and Linear (repositories referenced by projects).
// The three scopes are never assumed equal: each count is reported separately, and a
// source that was not read says "not checked" rather than "absent".
import {boundedFetch,boundedJson,type OutboundOptions} from './control-outbound.ts';
import type {InventoryRepo} from './control-github.ts';
import type {Deployment} from './control-deployments.ts';

export const WATCHED_REPOS=['Motherlode94/WarLike_DeskTop','Motherlode94/WarScripts','Motherlode94/WarWebAssembly'];
const GITHUB_REF=/github\.com\/([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100})/g;
export function repoRefs(text:string):string[]{
 const out=new Set<string>();
 for(const m of text.matchAll(GITHUB_REF)){const repo=m[2].replace(/\.git$/,'').replace(/[.]+$/,'');if(repo&&!['issues','pulls','orgs','settings'].includes(m[1]))out.add((m[1]+'/'+repo).toLowerCase())}
 return [...out];
}
export type LinearProject={id:string;name:string;url:string;repos:string[]};
export type LinearSnapshot={complete:boolean;error:string|null;projects:LinearProject[]};

/** Reads Linear projects and the GitHub links written in their description/content. */
export async function fetchLinearProjects(apiKey:string,options:OutboundOptions={}):Promise<LinearSnapshot>{
 const projects:LinearProject[]=[];let after:string|null=null;
 for(let page=0;page<10;page++){
  const r=await boundedFetch('https://api.linear.app/graphql',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:apiKey},
   body:JSON.stringify({query:'query($after:String){projects(first:50,after:$after){nodes{id name url description content}pageInfo{hasNextPage endCursor}}}',variables:{after}})},{retries:1,...options});
  if(!r.response)return {complete:false,error:r.error??'erreur réseau',projects};
  const body=await boundedJson(r.response,2_000_000) as {data?:{projects?:{nodes?:unknown[];pageInfo?:{hasNextPage?:boolean;endCursor?:string}}};errors?:unknown}|null;
  if(r.response.status!==200||!body||body.errors||!Array.isArray(body.data?.projects?.nodes))return {complete:false,error:'Linear HTTP '+r.response.status+(body?.errors?' (erreur GraphQL)':''),projects};
  for(const n of body.data!.projects!.nodes!){const p=n as Record<string,unknown>;if(typeof p.id!=='string')continue;
   projects.push({id:p.id.slice(0,64),name:String(p.name??'').slice(0,200),url:String(p.url??'').slice(0,300),repos:repoRefs(String(p.description??'')+'\n'+String(p.content??''))})}
  const info=body.data!.projects!.pageInfo;if(!info?.hasNextPage)return {complete:true,error:null,projects};
  after=typeof info.endCursor==='string'?info.endCursor:null;if(!after)return {complete:false,error:'pagination Linear invalide',projects};
 }
 return {complete:false,error:'limite de pages Linear atteinte',projects};
}

export function reconcile(input:{github:{repos:InventoryRepo[];complete:boolean}|null;deployments:Deployment[];linear:LinearSnapshot|null}){
 const gh=new Map((input.github?.repos??[]).map(r=>[r.fullName.toLowerCase(),r]));
 const hubByRepo=new Map<string,Deployment[]>();
 for(const d of input.deployments)if(d.repo){const k=d.repo.toLowerCase();hubByRepo.set(k,[...(hubByRepo.get(k)??[]),d])}
 const linByRepo=new Map<string,string[]>();
 for(const p of input.linear?.projects??[])for(const r of p.repos)linByRepo.set(r,[...(linByRepo.get(r)??[]),p.name]);
 const keys=new Set([...gh.keys(),...hubByRepo.keys(),...linByRepo.keys()]);
 const linearChecked=!!input.linear,githubChecked=!!input.github;
 const presence=(checked:boolean,complete:boolean|undefined,has:boolean)=>has?'present':!checked?'not_checked':complete?'absent':'not_found_incomplete';
 const entries=[...keys].sort().map(k=>{
  const repo=gh.get(k),hub=hubByRepo.get(k)??[],lin=linByRepo.get(k)??[],flags:string[]=[];
  if(githubChecked&&!repo&&input.github!.complete)flags.push(hub.length?'hub_depot_inaccessible':'linear_depot_inaccessible');
  if(repo&&!hub.length&&!repo.archived)flags.push('sans_deploiement_declare');
  if(linearChecked&&repo&&!lin.length)flags.push('hors_linear');
  return {repo:repo?.fullName??k,github:presence(githubChecked,input.github?.complete,!!repo),visibility:repo?(repo.private?'private':'public'):null,archived:repo?.archived??null,
   hub:hub.map(d=>({id:d.id,url:d.url,confirmed:d.repoConfirmed})),linear:linearChecked?lin:null,linearState:presence(linearChecked,input.linear?.complete,lin.length>0),flags};
 });
 const watch=WATCHED_REPOS.map(name=>{const e=entries.find(x=>x.repo.toLowerCase()===name.toLowerCase());
  return {repo:name,github:e?.github??presence(githubChecked,input.github?.complete,false),visibility:e?.visibility??null,hub:e?.hub.map(h=>h.id)??[],linear:e?.linearState??presence(linearChecked,input.linear?.complete,false)}});
 return {
  scopes:{
   github:githubChecked?{checked:true,complete:input.github!.complete,accessible:gh.size,private:[...gh.values()].filter(r=>r.private).length,
    warlikePrefixed:[...gh.values()].filter(r=>/^warlike/i.test(r.fullName.split('/')[1])).length}:{checked:false},
   hub:{declaredDeployments:input.deployments.length,withProposedRepo:input.deployments.filter(d=>d.repo).length,repoConfirmed:0},
   linear:linearChecked?{checked:true,complete:input.linear!.complete,projects:input.linear!.projects.length,referencedRepos:linByRepo.size,error:input.linear!.error}:{checked:false},
  },
  watch,entries,
  hubWithoutRepo:input.deployments.filter(d=>!d.repo).map(d=>({id:d.id,url:d.url})),
 };
}
