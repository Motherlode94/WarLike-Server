import {HttpError} from './security.ts';
import {rateLimit} from './security-store.ts';
import {isPendingStudioUpload,STUDIO_RESTORE_HOURLY_UPLOADS} from './studio-restore.ts';

export function assertUnambiguousPath(url:URL) {
 let path:string;
 try{path=decodeURIComponent(url.pathname)}catch{throw new HttpError(400,'Chemin de requête invalide.');}
 if(url.href.length>16384||url.pathname.length>2048||path.includes('//')||/[\\\x00-\x1f\x7f]/.test(path)||/%(?:25|2f|5c)/i.test(url.pathname))throw new HttpError(400,'Chemin de requête invalide.');
 // A router may decode these names after authorization has already run.
 if(path!==url.pathname&&/^\/(?:api|admin|serveur|comptes|inscriptions|connexion|configuration|mot-de-passe|deconnexion)(?:\/|$)/.test(path))throw new HttpError(400,'Chemin de requête ambigu.');
}
export async function limitApiRequest(db:D1Database,memberId:string,request:Request,{verifiedStudio=false}={}) {
 const write=!['GET','HEAD'].includes(request.method);
 // One budget per identity, across resource IDs and routes. Run before buffering uploads.
 await rateLimit(db,memberId,write?'api:all-writes':'api:all-reads',write?90:300);
 if(write&&request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data;')){
  const restoring=verifiedStudio&&await isPendingStudioUpload(db,memberId,request);
  await rateLimit(db,memberId,restoring?'studio:pending-media-upload':'media-upload',restoring?STUDIO_RESTORE_HOURLY_UPLOADS:20,3600);
 }
}
export function requestRateScope(method:string,path:string) {
 // Keep one budget for routes that differ only by resource identifiers.
 // Query strings are intentionally excluded by callers; replacing identifiers
 // prevents unbounded D1 rate-window rows and route-specific budget bypasses.
 const normalized=path
  .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi,'/:id')
  .replace(/\/[0-9]+(?=\/|$)/g,'/:id')
  .replace(/\/[A-Za-z0-9_-]{43}(?=\/|$)/g,'/:token');
 return method.toUpperCase()+':'+normalized;
}
