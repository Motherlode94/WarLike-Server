import {database,identity} from '@/lib/mail';
import {readJsonObject,errorResponse} from '@/lib/security';
import {catalogChange,catalogUpsert} from '@/lib/engine-catalog';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(){
 try{
  const user=await identity();if(!user)return json({error:'Connexion WarLike requise.'},401);
  const rows=await database().prepare('SELECT asset_id FROM engine_catalog_visibility WHERE retired=1 ORDER BY asset_id').all<{asset_id:string}>();
  return json({userId:user.id,canModerate:user.role==='owner',retiredIds:rows.results.map(row=>row.asset_id)});
 }catch(error){return errorResponse(error);}
}
export async function POST(request:Request){
 try{
  const url=new URL(request.url);
  if(url.protocol!=='https:'||request.headers.get('origin')!==url.origin)return json({error:'Origine refusée.'},403);
  const user=await identity();if(!user)return json({error:'Connexion WarLike requise.'},401);
  if(user.role!=='owner')return json({error:'Gestion globale réservée au propriétaire.'},403);
  const change=catalogChange(user,await readJsonObject(request,4096));
  const db=database(),now=Date.now();
  await db.batch(change.ids.map(id=>db.prepare(catalogUpsert).bind(id,change.retired?1:0,user.id,now)));
  return json({ok:true});
 }catch(error){return errorResponse(error);}
}
