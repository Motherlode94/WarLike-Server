import {session,mustChange} from './warlike-auth.ts';
import {tokenFrom} from './warlike-auth-http.ts';
import {authorizePrincipal} from './application-access.ts';
import {limitApiRequest} from './request-security.ts';
import {HttpError,readLimitedBytes} from './security.ts';

export const GAME_DESIGN_ORIGIN='https://warlike-server.pages.dev';
export type GameDesignEnvironment={DB?:D1Database;WARLIKE_AUTH_ENABLED?:string;GAME_DESIGN?:{fetch(request:Request):Promise<Response>}};
export const isGameDesignPath=(path:string)=>path==='/game-design'||path.startsWith('/game-design/');
const page=(path:string)=>path==='/game-design'||path==='/game-design/';
const json=(error:string,status:number)=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store'}});
export async function gameDesignHttp(request:Request,env:GameDesignEnvironment):Promise<Response>{
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(url.origin!==GAME_DESIGN_ORIGIN||!isGameDesignPath(path))throw new HttpError(403,'Origine Game Design refusée.');
 if(!env.DB||env.WARLIKE_AUTH_ENABLED!=='true')throw new HttpError(503,'Connexion WarLike indisponible.');
 // Only the native, revocable Server cookie is trusted. No identity headers,
 // Engine tokens, application tokens or client-supplied roles are accepted.
 const user=await session(env.DB,tokenFrom(request));
 if(!user){if(method==='GET'&&page(path))return new Response(null,{status:303,headers:{Location:'/connexion?return_to=%2Fgame-design%2F','Cache-Control':'private, no-store'}});throw new HttpError(401,'Connexion WarLike requise.');}
 if(user.role!=='owner')throw new HttpError(403,'Game Design est réservé au propriétaire.');
 await authorizePrincipal(env.DB,user,url);
 if(await mustChange(env.DB,user.id))throw new HttpError(403,'Remplace tes identifiants temporaires avant de continuer.');
 if(!['GET','POST','PUT','DELETE'].includes(method))throw new HttpError(405,'Méthode non autorisée.');
 const rest=path.slice('/game-design'.length)||'/';
 const assets=rest==='/'||rest==='/design.js'||rest==='/design.css',isList=rest==='/api/games',isImport=rest==='/api/games/import',isRecord=/^\/api\/games\/[a-z0-9-]{1,100}$/.test(rest)&&!isImport;
 if(!(assets&&method==='GET'||isList&&['GET','POST'].includes(method)||isImport&&method==='POST'||isRecord&&['PUT','DELETE'].includes(method)))return json('Route introuvable.',404);
 if(path==='/game-design')return new Response(null,{status:308,headers:{Location:'/game-design/','Cache-Control':'private, no-store'}});
 await limitApiRequest(env.DB,user.id,request);
 const headers=new Headers();let body:Uint8Array<ArrayBuffer>|undefined;
 if(method!=='GET'){
  if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')throw new HttpError(403,'Origine refusée.');
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw new HttpError(415,'JSON requis.');
  body=await readLimitedBytes(request,method==='DELETE'?1024:512*1024);
  headers.set('Origin',url.origin);headers.set('Content-Type','application/json');
 }
 if(!env.GAME_DESIGN)return json('Espace Game Design non configuré.',503);
 // The service binding, not any header, is the capability. Strip cookies,
 // bearer credentials and all other browser-supplied headers.
 url.pathname=rest;url.search='';url.hash='';
 const response=await env.GAME_DESIGN.fetch(new Request(url,{method,headers,body}));
 const out=new Headers(response.headers);out.set('Cache-Control','private, no-store');out.set('X-Robots-Tag','noindex, nofollow');out.delete('Set-Cookie');out.delete('Access-Control-Allow-Origin');
 return new Response(response.body,{status:response.status,headers:out});
}
