// PC.SYNC.01 — WarLike DeskTop synchronisation: account pairing, files in R2, preferences.
// Server stays the authority: access, quotas and revisions are checked here at every request.
import {pairing} from './pkce-pairing.ts';
import {HttpError} from './security.ts';
import type {Principal} from './policy.ts';

export const DESKTOP_ORIGIN='https://warlike-desktop.pages.dev';
export const DESKTOP_QUOTA=500*1024*1024, DESKTOP_MAX_FILE=50*1024*1024, PREFS_MAX=65536, TOMBSTONE_DAYS=30;
// Preferences that follow the account; window sessions, browser tabs/history and drafts stay on the device.
export const SYNCED_PREFS=['wl.theme','wl.accent','wl.wallpaper','wl.desktop.pins','wl.desktop.layout','wl.desktop.display','wl.folders','wl.files.places','wl.files.openwith','wl.files.view','wl.browser.favorites'] as const;

const joins=`FROM members m JOIN warlike_credentials c ON c.member_id=m.id
 LEFT JOIN member_controls ctl ON ctl.member_id=m.id
 LEFT JOIN hub_memberships h ON h.member_id=m.id
 LEFT JOIN desktop_access da ON da.member_id=m.id`;
// Every active Hub member, unless the owner revoked this member's desktop access.
const active=`c.must_change=0 AND COALESCE(ctl.status,'active')='active'
 AND (m.role='owner' OR h.status='active') AND COALESCE(da.status,'active')='active'`;
const accessVersion=`COALESCE(da.version,0)`;
export const desktopPairing=pairing({codes:'desktop_pair_codes',sessions:'desktop_sessions',origin:DESKTOP_ORIGIN,codeTtl:120_000,sessionTtl:8*3600_000,
 joins,active,accessVersion,columns:'m.id,m.email,m.name,m.role',deniedMessage:'Synchronisation du PC WarLike non autorisée pour ce compte, ou identifiants temporaires à remplacer.'});
export type DesktopPrincipal=Principal&{expiresAt:number};

/** Same rules as the desktop (js/files.mjs): segments of at most 120 characters, no control character, no '.', '..' or empty segment. */
export function validPath(value:unknown):value is string{
 if(typeof value!=='string'||!value||value.length>512||value!==value.normalize('NFC'))return false;
 const parts=value.split('/');
 return parts.length<=32&&parts.every(p=>p.length>0&&p.length<=120&&p!=='.'&&p!=='..'&&p===p.trim()&&!/[\u0000-\u001f\u007f\\]/.test(p));
}
const contentType=(v:string|null)=>{const t=(v||'').split(';')[0].trim().toLowerCase();return /^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/.test(t)&&t.length<=120?t:'application/octet-stream'};

export async function usage(db:D1Database,memberId:string){
 const row=await db.prepare('SELECT COALESCE(SUM(size),0) AS used,COUNT(*) AS files FROM desktop_files WHERE member_id=? AND deleted_at IS NULL').bind(memberId).first<{used:number;files:number}>();
 return {used:Number(row?.used??0),files:Number(row?.files??0),limit:DESKTOP_QUOTA,maxFile:DESKTOP_MAX_FILE};
}
/** Changes since a timestamp (0 = everything), tombstones included, for incremental sync. */
export async function listFiles(db:D1Database,memberId:string,since:unknown,now=Date.now()){
 const from=typeof since==='string'&&/^\d{1,15}$/.test(since)?Number(since):0;
 await db.prepare('DELETE FROM desktop_files WHERE member_id=? AND deleted_at IS NOT NULL AND deleted_at<?').bind(memberId,now-TOMBSTONE_DAYS*86400_000).run();
 const rows=(await db.prepare('SELECT path,size,sha256,content_type,revision,updated_at,deleted_at FROM desktop_files WHERE member_id=? AND updated_at>? ORDER BY updated_at LIMIT 5000').bind(memberId,from).all<{path:string;size:number;sha256:string;content_type:string;revision:number;updated_at:number;deleted_at:number|null}>()).results;
 return {now,complete:rows.length<5000,files:rows.map(r=>({path:r.path,size:r.size,sha256:r.sha256,contentType:r.content_type,revision:r.revision,updatedAt:r.updated_at,deleted:r.deleted_at!==null}))};
}
export async function readFile(db:D1Database,bucket:R2Bucket,memberId:string,path:unknown){
 if(!validPath(path))throw new HttpError(400,'Chemin invalide.');
 const row=await db.prepare('SELECT storage_key,content_type,revision,sha256 FROM desktop_files WHERE member_id=? AND path=? AND deleted_at IS NULL').bind(memberId,path).first<{storage_key:string;content_type:string;revision:number;sha256:string}>();
 if(!row)throw new HttpError(404,'Fichier introuvable.');
 const object=await bucket.get(row.storage_key);
 if(!object)throw new HttpError(404,'Contenu introuvable.');
 return {body:object.body,contentType:row.content_type,revision:row.revision,sha256:row.sha256};
}
/** Optimistic write: expectedRevision 0 creates (or revives a tombstone), N replaces revision N. A stale write gets 409. */
export async function writeFile(db:D1Database,bucket:R2Bucket,memberId:string,path:unknown,expected:unknown,bytes:Uint8Array<ArrayBuffer>,type:string|null,now=Date.now()){
 if(!validPath(path))throw new HttpError(400,'Chemin invalide.');
 const want=typeof expected==='string'&&/^\d{1,9}$/.test(expected)?Number(expected):NaN;
 if(!Number.isInteger(want))throw new HttpError(400,'Révision attendue requise.');
 if(bytes.byteLength>DESKTOP_MAX_FILE)throw new HttpError(413,'50 Mo maximum par fichier.');
 const current=await db.prepare('SELECT storage_key,size,revision,deleted_at FROM desktop_files WHERE member_id=? AND path=?').bind(memberId,path).first<{storage_key:string|null;size:number;revision:number;deleted_at:number|null}>();
 const live=current&&current.deleted_at===null;
 if(want===0?live:(!live||current!.revision!==want))throw new HttpError(409,'Le fichier a changé sur un autre appareil.');
 const {used}=await usage(db,memberId);
 if(used-(live?current!.size:0)+bytes.byteLength>DESKTOP_QUOTA)throw new HttpError(507,'Espace de synchronisation plein (500 Mo).');
 const key=`desktop/${memberId}/${crypto.randomUUID()}`,hash=await sha256Hex(bytes),ctype=contentType(type),revision=(current?.revision??0)+1;
 await bucket.put(key,bytes,{httpMetadata:{contentType:ctype}});
 // The revision check is repeated in the UPDATE: a concurrent writer loses with 409 and its object is removed.
 const result=current
  ?await db.prepare(`UPDATE desktop_files SET storage_key=?,size=?,sha256=?,content_type=?,revision=?,updated_at=?,deleted_at=NULL
    WHERE member_id=? AND path=? AND revision=? AND ${want===0?'deleted_at IS NOT NULL':'deleted_at IS NULL'}`).bind(key,bytes.byteLength,hash,ctype,revision,now,memberId,path,current.revision).run()
  :await db.prepare('INSERT OR IGNORE INTO desktop_files(member_id,path,storage_key,size,sha256,content_type,revision,updated_at) VALUES(?,?,?,?,?,?,1,?)').bind(memberId,path,key,bytes.byteLength,hash,ctype,now).run();
 if(result.meta.changes!==1){await bucket.delete(key);throw new HttpError(409,'Le fichier a changé sur un autre appareil.')}
 if(live&&current!.storage_key)await bucket.delete(current!.storage_key).catch(()=>{});
 return {path,revision,sha256:hash,size:bytes.byteLength,updatedAt:now};
}
export async function deleteFile(db:D1Database,bucket:R2Bucket,memberId:string,path:unknown,expected:unknown,now=Date.now()){
 if(!validPath(path))throw new HttpError(400,'Chemin invalide.');
 const want=typeof expected==='string'&&/^\d{1,9}$/.test(expected)?Number(expected):NaN;
 const current=await db.prepare('SELECT storage_key,revision FROM desktop_files WHERE member_id=? AND path=? AND deleted_at IS NULL').bind(memberId,path).first<{storage_key:string;revision:number}>();
 if(!current||current.revision!==want)throw new HttpError(409,'Le fichier a changé sur un autre appareil.');
 const result=await db.prepare('UPDATE desktop_files SET storage_key=NULL,size=0,sha256=\'\',revision=revision+1,updated_at=?,deleted_at=? WHERE member_id=? AND path=? AND revision=? AND deleted_at IS NULL').bind(now,now,memberId,path,want).run();
 if(result.meta.changes!==1)throw new HttpError(409,'Le fichier a changé sur un autre appareil.');
 await bucket.delete(current.storage_key).catch(()=>{});
 return {path,revision:want+1,deleted:true};
}
export async function readPrefs(db:D1Database,memberId:string){
 const row=await db.prepare('SELECT prefs_json,revision,updated_at FROM desktop_prefs WHERE member_id=?').bind(memberId).first<{prefs_json:string;revision:number;updated_at:number}>();
 return row?{prefs:JSON.parse(row.prefs_json) as Record<string,string>,revision:row.revision,updatedAt:row.updated_at}:{prefs:{},revision:0,updatedAt:null};
}
export async function writePrefs(db:D1Database,memberId:string,prefs:unknown,expected:unknown,now=Date.now()){
 if(!prefs||typeof prefs!=='object'||Array.isArray(prefs))throw new HttpError(400,'Préférences invalides.');
 const clean:Record<string,string>={};
 for(const [k,v] of Object.entries(prefs as Record<string,unknown>)){
  if(!(SYNCED_PREFS as readonly string[]).includes(k))throw new HttpError(400,'Préférence non synchronisable : '+k.slice(0,40));
  if(typeof v!=='string'||v.length>32768)throw new HttpError(400,'Valeur de préférence invalide.');
  clean[k]=v;
 }
 const json=JSON.stringify(clean);if(json.length>PREFS_MAX)throw new HttpError(413,'Préférences trop volumineuses.');
 if(!Number.isInteger(expected)||(expected as number)<0)throw new HttpError(400,'Révision attendue requise.');
 const want=expected as number;
 const result=want===0
  ?await db.prepare('INSERT OR IGNORE INTO desktop_prefs(member_id,prefs_json,revision,updated_at) VALUES(?,?,1,?)').bind(memberId,json,now).run()
  :await db.prepare('UPDATE desktop_prefs SET prefs_json=?,revision=revision+1,updated_at=? WHERE member_id=? AND revision=?').bind(json,now,memberId,want).run();
 if(result.meta.changes!==1)throw new HttpError(409,'Les préférences ont changé sur un autre appareil.');
 return {revision:want+1,updatedAt:now};
}
export async function setDesktopAccess(db:D1Database,actor:Principal,memberId:unknown,enabled:unknown,now=Date.now()){
 if(actor.role!=='owner')throw new HttpError(403,'Réservé au propriétaire.');
 if(typeof memberId!=='string'||!memberId||memberId.length>80||typeof enabled!=='boolean')throw new HttpError(400,'Membre ou statut invalide.');
 if(memberId===actor.id)throw new HttpError(403,'Le propriétaire ne modifie pas son propre accès.');
 const target=await db.prepare('SELECT role FROM members WHERE id=?').bind(memberId).first<{role:string}>();
 if(!target)throw new HttpError(404,'Membre introuvable.');
 if(target.role==='owner')throw new HttpError(403,'Compte propriétaire protégé.');
 await db.batch([
  db.prepare(`INSERT INTO desktop_access(member_id,status,version,updated_at,updated_by) VALUES(?,?,1,?,?)
   ON CONFLICT(member_id) DO UPDATE SET status=excluded.status,version=desktop_access.version+1,updated_at=excluded.updated_at,updated_by=excluded.updated_by`).bind(memberId,enabled?'active':'revoked',now,actor.id),
  db.prepare('DELETE FROM desktop_pair_codes WHERE member_id=?').bind(memberId),
  db.prepare('UPDATE desktop_sessions SET revoked_at=? WHERE member_id=? AND revoked_at IS NULL').bind(now,memberId),
  db.prepare('INSERT INTO audit_events(id,actor_id,action,target_id,detail,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),actor.id,'desktop.access.change',memberId,JSON.stringify({enabled}),now),
 ]);
}
async function sha256Hex(bytes:Uint8Array<ArrayBuffer>){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('')}
