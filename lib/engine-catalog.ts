import {HttpError} from './security.ts';
import type {Principal} from './policy.ts';

export function catalogChange(user:Principal,body:Record<string,unknown>){
 if(user.role!=='owner')throw new HttpError(403,'Gestion globale réservée au propriétaire.');
 const ids=body.assetIds;
 if(typeof body.retired!=='boolean'||!Array.isArray(ids)||ids.length<1||ids.length>12||ids.some(id=>typeof id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(id)))throw new HttpError(400,'Modèle invalide.');
 return {ids:[...new Set<string>(ids)],retired:body.retired};
}
export const catalogUpsert='INSERT INTO engine_catalog_visibility (asset_id,retired,updated_by,updated_at) VALUES (?,?,?,?) ON CONFLICT(asset_id) DO UPDATE SET retired=excluded.retired,updated_by=excluded.updated_by,updated_at=excluded.updated_at';
