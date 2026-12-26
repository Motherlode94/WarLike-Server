// The authenticated Studio guard must opt in explicitly. A URL or a caller-provided
// header alone never qualifies. Only the owner's incomplete private project qualifies.
export const STUDIO_RESTORE_HOURLY_UPLOADS=128;
const studioAssetRoute=/^\/api\/studio\/projects\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/assets$/i;
export async function isPendingStudioUpload(db:D1Database,memberId:string,request:Request){
 if(request.method!=='POST')return false;
 const id=studioAssetRoute.exec(new URL(request.url).pathname)?.[1];
 if(!id)return false;
 const owned=await db.prepare("SELECT id FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL AND json_extract(project_json,'$.__cloudUploadPending')=1").bind(id,memberId).first();
 return !!owned;
}
// Reveal metadata only to the same authenticated owner, only for pending transfers.
// No storage keys, tokens or cross-project asset IDs are included.
export async function pendingStudioAssets(db:D1Database,projectId:string,ownerId:string){
 const rows=await db.prepare("SELECT a.id,a.filename,a.byte_length AS size FROM studio_project_assets a JOIN studio_projects p ON p.id=a.project_id AND p.owner_id=a.owner_id WHERE p.id=? AND p.owner_id=? AND p.deleted_at IS NULL AND json_extract(p.project_json,'$.__cloudUploadPending')=1 ORDER BY a.created_at,a.id").bind(projectId,ownerId).all<{id:string;filename:string;size:number}>();
 return rows.results.map(({id,filename,size})=>({id,filename,size}));
}
