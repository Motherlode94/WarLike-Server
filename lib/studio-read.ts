// Read side of the private Studio cloud, shared by the API routes and by the guard. The guard answers a verified
// Studio bearer from here without going through the page framework: relaying an audio file through it cost about
// 100 ms of CPU, above the Worker limit, so downloads were cut at random. Every query is bound to the owner.
const uuid='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const projectPath=new RegExp('^/api/studio/projects/('+uuid+')$'),assetPath=new RegExp('^/api/studio/projects/('+uuid+')/assets/('+uuid+')$');
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
export function studioIdentity(user:{id:string;name?:string|null}){return json({userId:user.id,studioAccess:true,displayName:user.name||''});}
export async function studioProjectList(db:D1Database,ownerId:string){
 const {results}=await db.prepare('SELECT id,name,revision,created_at,updated_at FROM studio_projects WHERE owner_id=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 200').bind(ownerId).all();
 return json({projects:results});
}
export async function studioProject(db:D1Database,ownerId:string,id:string){
 const row=await db.prepare("SELECT project_json,revision,updated_at,json_extract(project_json,'$.__cloudUploadPending') AS pending FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL").bind(id,ownerId).first<{project_json:string;revision:number;updated_at:number;pending:unknown}>();
 if(!row)return json({error:'Projet introuvable.'},404);
 let pending='';
 if(row.pending===1||row.pending===true){const {pendingStudioAssets}=await import('./studio-restore.ts');pending=',"pendingAssets":'+JSON.stringify(await pendingStudioAssets(db,id,ownerId));}
 // project_json was written by JSON.stringify: it is sent as stored, without parsing 100 kB to write it again.
 return new Response('{"id":'+JSON.stringify(id)+',"project":'+row.project_json+',"revision":'+Number(row.revision)+',"updatedAt":'+Number(row.updated_at)+pending+'}',{headers:{...headers,'Content-Type':'application/json'}});
}
export async function studioAsset(db:D1Database,bucket:R2Bucket|undefined,ownerId:string,id:string,assetId:string){
 const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const row=await db.prepare(`SELECT a.object_key,a.mime_type FROM studio_project_assets a
  JOIN studio_projects p ON p.id=a.project_id AND p.owner_id=a.owner_id
  WHERE a.id=? AND a.project_id=? AND a.owner_id=? AND p.deleted_at IS NULL`).bind(assetId,id,ownerId).first<{object_key:string;mime_type:string}>();
 const object=row&&bucket?await bucket.get(row.object_key):null;
 if(!row||!object)return missing();
 return new Response(object.body,{headers:{...headers,'Content-Type':row.mime_type,'Content-Disposition':'attachment; filename="studio-audio"'}});
}
/** Answer a Studio read for a principal the guard has already authenticated, authorised and rate limited. */
export async function studioDirectRead(env:{DB?:D1Database;BUCKET?:R2Bucket},user:{id:string;name?:string|null},request:Request){
 if(request.method!=='GET'||!env.DB)return null;
 const path=new URL(request.url).pathname;
 if(path==='/api/studio/me')return studioIdentity(user);
 if(path==='/api/studio/projects')return studioProjectList(env.DB,user.id);
 const project=projectPath.exec(path);if(project)return studioProject(env.DB,user.id,project[1]);
 const asset=assetPath.exec(path);if(asset)return studioAsset(env.DB,env.BUCKET,user.id,asset[1],asset[2]);
 return null;
}
