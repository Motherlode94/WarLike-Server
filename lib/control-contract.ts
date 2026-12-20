// CC.01 — Control Center contract. WarLike Server is the only authority:
// roles, projects and actions are resolved from D1 at every request, and
// nothing declared by the browser (role, project list, approval state) is trusted.
export const CONTROL_ORIGIN='https://warlike-control-center.pages.dev';
export const CONTROL_CODE_TTL=120_000;
export const CONTROL_SESSION_TTL=8*3600_000;
export const APPROVAL_REQUEST_TTL=30*60_000;
export const APPROVAL_USE_TTL=10*60_000;

export type ControlRole='viewer'|'operator'|'approver';
export const controlRoles:readonly ControlRole[]=['viewer','operator','approver'];
const rank:Record<ControlRole,number>={viewer:1,operator:2,approver:3};
export const isControlRole=(value:unknown):value is ControlRole=>typeof value==='string'&&(controlRoles as readonly string[]).includes(value);

type ActionRule={min:ControlRole;projectScoped:boolean;sensitive:boolean;label:string};
// Default deny: an action absent from this table is refused, whatever the role.
// Sensitive actions additionally need a consumed, nominative approval.
export const controlActions={
 'control.read':{min:'viewer',projectScoped:false,sensitive:false,label:'Consulter la console'},
 'projects.read':{min:'viewer',projectScoped:true,sensitive:false,label:'Consulter un projet'},
 'connectors.read':{min:'viewer',projectScoped:false,sensitive:false,label:'Consulter les connecteurs'},
 'connectors.verify':{min:'operator',projectScoped:false,sensitive:false,label:'Vérifier une connexion'},
 'github.read':{min:'viewer',projectScoped:true,sensitive:false,label:'Lire GitHub'},
 'github.sync':{min:'operator',projectScoped:true,sensitive:false,label:'Synchroniser GitHub (lecture)'},
 // CC.03 — global read-only refreshes (inventory, Linear references) and real HTTP checks.
 'inventory.sync':{min:'operator',projectScoped:false,sensitive:false,label:'Actualiser l’inventaire global (lecture)'},
 'deployments.check':{min:'operator',projectScoped:false,sensitive:false,label:'Tester un déploiement (HTTP)'},
 'approvals.decide':{min:'approver',projectScoped:true,sensitive:false,label:'Décider une approbation'},
 'audit.read':{min:'approver',projectScoped:false,sensitive:false,label:'Lire le journal'},
 // Destructive or costly operations: none is executed by CC.01, but the gate is in place.
 'github.merge':{min:'operator',projectScoped:true,sensitive:true,label:'Fusionner une PR'},
 'github.branch.delete':{min:'operator',projectScoped:true,sensitive:true,label:'Supprimer une branche'},
 'cloudflare.deploy':{min:'operator',projectScoped:true,sensitive:true,label:'Déployer'},
 'resource.delete':{min:'operator',projectScoped:true,sensitive:true,label:'Supprimer une ressource'},
 'budget.spend':{min:'operator',projectScoped:true,sensitive:true,label:'Engager une dépense'},
 'connectors.configure':{min:'operator',projectScoped:false,sensitive:true,label:'Configurer un connecteur'},
} as const satisfies Record<string,ActionRule>;
export type ControlAction=keyof typeof controlActions;
export const isControlAction=(value:unknown):value is ControlAction=>typeof value==='string'&&Object.hasOwn(controlActions,value);

// Project identifiers: "github:owner/repo", "linear:<id>", "cloudflare:<name>" or "global".
export const GLOBAL_PROJECT='global';
export function normalizedProject(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const id=value.trim().toLowerCase();
 return id===GLOBAL_PROJECT||/^(?:github|linear|cloudflare|meshy):[a-z0-9][a-z0-9._\/-]{0,190}$/.test(id)&&!id.includes('..')&&!id.includes('//')?id:null;
}
export function normalizedProjects(value:unknown):string[]|null{
 if(!Array.isArray(value)||value.length>200)return null;
 const out=new Set<string>();
 for(const item of value){
  if(item==='*'){out.add('*');continue}
  const id=normalizedProject(item);if(!id)return null;out.add(id);
 }
 return [...out].sort();
}

export type ControlPrincipal={id:string;email:string;name:string;role:string;controlRole:ControlRole;projects:string[];credentialVersion:number;accessVersion:number};
export function hasProject(principal:Pick<ControlPrincipal,'projects'>,projectId:string){return principal.projects.includes('*')||principal.projects.includes(projectId)}
/** Pure permission check: role rank, project scope, default deny. Approval is checked separately. */
export function can(principal:Pick<ControlPrincipal,'controlRole'|'projects'>,action:unknown,projectId:unknown=GLOBAL_PROJECT):boolean{
 if(!isControlAction(action)||!isControlRole(principal.controlRole))return false;
 const rule:ActionRule=controlActions[action];
 if(rank[principal.controlRole]<rank[rule.min])return false;
 if(!rule.projectScoped)return true;
 const project=normalizedProject(projectId);
 return !!project&&project!==GLOBAL_PROJECT&&hasProject(principal,project);
}
export const requiresApproval=(action:ControlAction)=>controlActions[action].sensitive;
export function permissionSummary(principal:Pick<ControlPrincipal,'controlRole'>){
 return (Object.keys(controlActions) as ControlAction[]).filter(a=>rank[principal.controlRole]>=rank[controlActions[a].min]).map(a=>({action:a,label:controlActions[a].label,projectScoped:controlActions[a].projectScoped,requiresApproval:controlActions[a].sensitive}));
}
