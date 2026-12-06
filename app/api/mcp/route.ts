import {previewDspBatch} from '@/lib/studio-dsp-batch';
import {diagnoseAudio} from '@/lib/studio-audio-diagnostics';
import {analyzeWav} from '@/lib/studio-wav-analysis';
import {placeAudioClip} from '@/lib/studio-audio-timeline';
import {studioAudioPrincipal} from '@/lib/studio-audio-access';
import {searchLibrary,matchLibraryTitles,type LibraryProject} from '@/lib/studio-library';
import {readMaster,patchMaster,MASTER_PRESETS,applyMasterPresetSafe,getStudioMode,setStudioMode} from '@/lib/studio-master-controls';
import {readRouting,patchRouting} from '@/lib/studio-routing-controls';
import {editMaster as editMasterRack} from '@/lib/studio-mcp-master';
import {editCollective} from '@/lib/studio-mcp-collective';
import {editRouting} from '@/lib/studio-mcp-routing';
import {PACK_INSERT_PRESETS} from '@/lib/studio-pack-controls';
import {INSERT_CONTROLS,patchInsert,applyInsertPreset,editInsertLayout} from '@/lib/studio-insert-controls';
import {env} from 'cloudflare:workers';

export const dynamic='force-dynamic';

type Command = 'list_objects'|'select_object'|'set_transform'|'add_component'|'get_component'|'set_component_property';
const commands:Record<Command,readonly string[]>={
 list_objects:['limit'],
 select_object:['id'],
 set_transform:['id','x','y','rotation'],
 add_component:['id','component'],
 get_component:['id','component'],
 set_component_property:['id','component','property','value']
};
const tools=[
 {name:'warlike_list_objects',description:'List GameObjects in the connected WarLike Engine tab.',inputSchema:{type:'object',properties:{limit:{type:'integer',minimum:1,maximum:100}},additionalProperties:false}},
 {name:'warlike_select_object',description:'Select an object in the editor. Requires edit permission.',inputSchema:{type:'object',properties:{id:{type:'integer',minimum:1}},required:['id'],additionalProperties:false}},
 {name:'warlike_set_transform',description:'Set a GameObject position or facing. Edit mode only.',inputSchema:{type:'object',properties:{id:{type:'integer',minimum:1},x:{type:'number'},y:{type:'number'},rotation:{type:'number'}},required:['id'],additionalProperties:false}},
 {name:'warlike_add_component',description:'Attach an existing Component (never a Prefab). Edit mode only.',inputSchema:{type:'object',properties:{id:{type:'integer',minimum:1},component:{type:'string',minLength:1,maxLength:64}},required:['id','component'],additionalProperties:false}},
 {name:'warlike_get_component',description:'Read a Component on a GameObject.',inputSchema:{type:'object',properties:{id:{type:'integer',minimum:1},component:{type:'string',minLength:1,maxLength:64}},required:['id','component'],additionalProperties:false}},
 {name:'warlike_set_component_property',description:'Set a scalar property on a Component. Edit mode only.',inputSchema:{type:'object',properties:{id:{type:'integer',minimum:1},component:{type:'string',minLength:1,maxLength:64},property:{type:'string',minLength:1,maxLength:64},value:{type:['string','number','boolean','null']}},required:['id','component','property','value'],additionalProperties:false}},
 {name:'warlike_command_result',description:'Read the result of an earlier queued MCP editor command.',inputSchema:{type:'object',properties:{commandId:{type:'string',minLength:10,maxLength:80}},required:['commandId'],additionalProperties:false}}
];
// Tool calls must explicitly target the tab's session. Never silently select the
// most-recent tab: that can mutate another user or project's scene.
const sessionSchema={type:'string',pattern:'^[0-9a-fA-F-]{36}$',description:'Session UUID displayed by the connected Engine tab.'};
const sessionTools=tools.map(tool=>({
 ...tool,
 inputSchema:{
  ...tool.inputSchema,
  properties:{...tool.inputSchema.properties,sessionId:sessionSchema},
  required:[...('required' in tool.inputSchema?(tool.inputSchema.required??[]):[]), 'sessionId']
 }
}));
const listSessionsTool={name:'warlike_list_sessions',description:'List active authorized Engine sessions and permissions; select one sessionId for subsequent commands.',inputSchema:{type:'object',properties:{},additionalProperties:false}};
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type RuntimeEnv={DB?:D1Database;WARLIKE_MCP_TOKEN?:string;WARLIKE_MCP_EDITOR_TOKEN?:string};
const config=env as unknown as RuntimeEnv;
const serverOrigin='https://warlike-engine.pages.dev';
const response=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':serverOrigin,'Vary':'Origin'}});
const error=(id:unknown,code:number,message:string)=>response({jsonrpc:'2.0',id:id??null,error:{code,message}});
const rpc=(id:unknown,result:unknown)=>response({jsonrpc:'2.0',id,result});
const resultText=(data:unknown)=>({content:[{type:'text',text:JSON.stringify(data)}]});
async function authorized(request:Request,secret:string|undefined){
 const token=(request.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
 if(!secret||secret.length<32||!token)return false;
 const digest=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
 const a=await digest(token),b=await digest(secret);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
function validArguments(name:string,args:unknown){
 if(!args||typeof args!=='object'||Array.isArray(args))return false;
 const obj=args as Record<string,unknown>;
 const key=name.replace(/^warlike_/,'') as Command;
 const allowed=commands[key];if(!allowed)return false;
 if(Object.keys(obj).some(x=>x!=='sessionId'&&!allowed.includes(x)))return false;
 if(typeof obj.sessionId!=='string'||!uuidPattern.test(obj.sessionId))return false;
 if(name==='warlike_list_objects')return obj.limit===undefined||Number.isSafeInteger(obj.limit)&&Number(obj.limit)>0&&Number(obj.limit)<=100;
 if(!Number.isSafeInteger(obj.id)||Number(obj.id)<1)return false;
 if(['warlike_add_component','warlike_get_component','warlike_set_component_property'].includes(name)&& (typeof obj.component!=='string'||! /^[a-zA-Z][\w-]{0,63}$/.test(obj.component)))return false;
 if(name==='warlike_set_component_property'&&(typeof obj.property!=='string'||! /^[a-zA-Z][\w-]{0,63}$/.test(obj.property)||!['string','number','boolean'].includes(typeof obj.value)&&obj.value!==null))return false;
 if(name==='warlike_set_transform'&&Object.entries(obj).some(([key,value])=>key!=='id'&&(!Number.isFinite(value)||Math.abs(Number(value))>100000)))return false;
 return true;
}
async function ensureSchema(db:D1Database){
 // D1 is the authoritative relay. Cloudflare Worker memory is never used to store pending commands.
 await db.prepare('CREATE TABLE IF NOT EXISTS mcp_editor_sessions (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, permission TEXT NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS mcp_editor_commands (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, kind TEXT NOT NULL, args TEXT NOT NULL, result TEXT, state TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)').run();
}
const limitedBody=async(request:Request)=>{
 const raw=await request.text();if(raw.length>16384)throw Error('Body too large');return JSON.parse(raw);
};
// Studio uses a separate, revocable member-scoped credential. The shared
// Engine relay token never authorizes access to private Studio projects.
async function studioMcpPrincipal(db:D1Database,request:Request){
 const match=/^Bearer (wls_[A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization')||'');
 if(!match)return null;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]))),b=>b.toString(16).padStart(2,'0')).join('');
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_tokens (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)').run();
 return db.prepare("SELECT t.member_id FROM studio_mcp_tokens t JOIN members m ON m.id=t.member_id LEFT JOIN member_controls c ON c.member_id=m.id LEFT JOIN hub_memberships h ON h.member_id=m.id WHERE t.token_hash=? AND t.revoked_at IS NULL AND t.expires_at>? AND COALESCE(c.status,'active')='active' AND h.status='active'").bind(hash,Date.now()).first<{member_id:string}>();
}
const studioListTool={name:'warlike_studio_list_projects',description:'List private Studio cloud project metadata owned by the authenticated member. Read only.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioGetTool={name:'warlike_studio_get_project',description:'Read the metadata and current revision of one private Studio cloud project owned by the authenticated member. No audio or mix settings.',inputSchema:{type:'object',properties:{projectId:{type:'string',pattern:'^[0-9a-fA-F-]{36}$'}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioCreateTool={name:'warlike_studio_create_project',description:'Create a new empty Studio cloud session. Never overwrite an existing project. Requires explicit creation permission.',inputSchema:{type:'object',properties:{name:{type:'string',minLength:1,maxLength:60},bpm:{type:'number',minimum:40,maximum:240},bars:{type:'integer',minimum:1,maximum:256}},required:['name'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
async function studioCreateAllowed(db:D1Database,request:Request,member:string){
 const token=(request.headers.get('authorization')||'').slice(7);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_create_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
 return !!await db.prepare('SELECT g.token_hash FROM studio_mcp_create_grants g JOIN studio_mcp_tokens t ON t.token_hash=g.token_hash AND t.member_id=g.member_id WHERE g.token_hash=? AND g.member_id=? AND t.revoked_at IS NULL AND t.expires_at>?').bind(hash,member,Date.now()).first();
}
const studioRenameTool={name:'warlike_studio_rename_project',description:'Rename an owned Studio project using its current revision. Never replace tracks, audio, or mix settings.',inputSchema:{type:'object',properties:{projectId:{type:'string',pattern:'^[0-9a-fA-F-]{36}$'},name:{type:'string',minLength:1,maxLength:60},expectedRevision:{type:'integer',minimum:1}},required:['projectId','name','expectedRevision'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
async function studioRenameAllowed(db:D1Database,request:Request,member:string){
 const token=(request.headers.get('authorization')||'').slice(7);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_rename_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
 return !!await db.prepare('SELECT g.token_hash FROM studio_mcp_rename_grants g JOIN studio_mcp_tokens t ON t.token_hash=g.token_hash AND t.member_id=g.member_id WHERE g.token_hash=? AND g.member_id=? AND t.revoked_at IS NULL AND t.expires_at>?').bind(hash,member,Date.now()).first();
}
const mixerFields={volume:{type:'number',minimum:-48,maximum:12},pan:{type:'number',minimum:-1,maximum:1},mute:{type:'boolean'},solo:{type:'boolean'}};
const studioMixerGet={name:'warlike_studio_get_mixer',description:'Read saved cloud track faders, pans, mute and solo. Requires mixer permission.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioMixerSet={name:'warlike_studio_set_track_mix',description:'Update only selected saved cloud track mixer fields, with revision protection. Does not control live playback.',inputSchema:{type:'object',properties:{projectId:{type:'string'},trackId:{type:'string',minLength:1,maxLength:128},expectedRevision:{type:'integer',minimum:1},...mixerFields},required:['projectId','trackId','expectedRevision'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
async function studioMixAllowed(db:D1Database,request:Request,member:string){
 const token=(request.headers.get('authorization')||'').slice(7);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_mcp_mix_grants (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL)').run();
 return !!await db.prepare('SELECT g.token_hash FROM studio_mcp_mix_grants g JOIN studio_mcp_tokens t ON t.token_hash=g.token_hash AND t.member_id=g.member_id WHERE g.token_hash=? AND g.member_id=? AND t.revoked_at IS NULL AND t.expires_at>?').bind(hash,member,Date.now()).first();
}
const studioInsertGet={name:'warlike_studio_get_inserts',description:'Read the ordered saved track inserts, enabled state and parameters for supported native effects.',inputSchema:{type:'object',properties:{projectId:{type:'string'},trackId:{type:'string',minLength:1,maxLength:128}},required:['projectId','trackId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioInsertSet={name:'warlike_studio_set_insert',description:'Adjust a supported existing native effect insert. Does not add, remove or reorder inserts.',inputSchema:{type:'object',properties:{projectId:{type:'string'},trackId:{type:'string'},insertId:{type:'string'},expectedRevision:{type:'integer',minimum:1},parameters:{type:'object',additionalProperties:{type:['number','boolean']}}},required:['projectId','trackId','insertId','expectedRevision','parameters'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioPresetSet={name:'warlike_studio_apply_insert_preset',description:'Apply a supported native factory preset to an existing cloud track insert; preserve its bypass state.',inputSchema:{type:'object',properties:{projectId:{type:'string'},trackId:{type:'string'},insertId:{type:'string'},expectedRevision:{type:'integer',minimum:1},presetName:{type:'string',minLength:1,maxLength:100}},required:['projectId','trackId','insertId','expectedRevision','presetName'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioLayoutSet={name:'warlike_studio_edit_insert_layout',description:'Add an effect to an empty slot, remove an existing effect, or swap two slots in a saved cloud track. Slots are zero-based 0 through 11. Requires mixer permission and current revision.',inputSchema:{type:'object',properties:{projectId:{type:'string'},trackId:{type:'string'},expectedRevision:{type:'integer',minimum:1},action:{type:'string',enum:['add','remove','move']},slot:{type:'integer',minimum:0,maximum:11},targetSlot:{type:'integer',minimum:0,maximum:11},effectType:{type:'string'}},required:['projectId','trackId','expectedRevision','action','slot'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:false}};
const studioEffectCatalog={name:'warlike_studio_effect_catalog',description:'List supported native effect types for adding to empty track slots.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioRoutingGet={name:'warlike_studio_get_routing',description:'Read saved cloud routing and sends, including bus tracks.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioRoutingSet={name:'warlike_studio_set_routing',description:'Set track output or add, update, remove a send to an existing bus; reject feedback loops. New sends default to disabled.',inputSchema:{type:'object',properties:{projectId:{type:'string'},trackId:{type:'string'},expectedRevision:{type:'integer',minimum:1},action:{type:'string',enum:['output','add','update','remove']},target:{type:'string'},sendId:{type:'string'},level:{type:'number',minimum:-60,maximum:12},pre:{type:'boolean'},enabled:{type:'boolean'}},required:['projectId','trackId','expectedRevision','action'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:false}};
const studioMasterGet={name:'warlike_studio_get_master',description:'Read the saved master rack bypass and native BALANCE, PRESS and PEAK controls.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioMasterSet={name:'warlike_studio_set_master',description:'Change saved master bypass or parameters of an existing BALANCE, PRESS or PEAK module. Does not replace the rack or render audio.',inputSchema:{type:'object',properties:{projectId:{type:'string'},expectedRevision:{type:'integer',minimum:1},action:{type:'string',enum:['bypass','module']},bypass:{type:'boolean'},moduleId:{type:'string'},parameters:{type:'object',additionalProperties:{type:['number','boolean']}}},required:['projectId','expectedRevision','action'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioMasterCatalog={name:'warlike_studio_master_presets',description:'List native Studio mastering presets and their settings.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioMasterPreset={name:'warlike_studio_apply_master_preset',description:'Build a native mastering chain in an empty saved master rack. Preserve global bypass and reject replacement of existing chains.',inputSchema:{type:'object',properties:{projectId:{type:'string'},expectedRevision:{type:'integer',minimum:1},presetName:{type:'string'}},required:['projectId','expectedRevision','presetName'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioLibrarySearch={name:'warlike_studio_search_library',description:'Search private project titles belonging to the authenticated member. Returns metadata only with pagination.',inputSchema:{type:'object',properties:{query:{type:'string',maxLength:100},limit:{type:'integer',minimum:1,maximum:100},offset:{type:'integer',minimum:0,maximum:200}},required:['query'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioLibraryMatch={name:'warlike_studio_match_titles',description:'Check up to 50 exact project titles in the private cloud library; report found, missing or ambiguous without creating projects.',inputSchema:{type:'object',properties:{titles:{type:'array',minItems:1,maxItems:50,items:{type:'string',minLength:1,maxLength:60}}},required:['titles'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioModeGet={name:'warlike_studio_get_mode',description:'Read the saved REC or MASTER mode derived from master bypass. Does not report live recording state.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioModeSet={name:'warlike_studio_set_mode',description:'Set REC (master bypassed) or MASTER (master active) on a saved cloud project. Preserves all rack parameters; does not start recording or change live playback.',inputSchema:{type:'object',properties:{projectId:{type:'string'},expectedRevision:{type:'integer',minimum:1},mode:{type:'string',enum:['REC','MASTER']}},required:['projectId','expectedRevision','mode'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioAssetList={name:'warlike_studio_list_audio_assets',description:'List private audio asset metadata for an owned project. Requires explicit audio access; download URLs require the same bearer token in the Authorization header. No public links.',inputSchema:{type:'object',properties:{projectId:{type:'string'},offset:{type:'integer',minimum:0,maximum:100000},limit:{type:'integer',minimum:1,maximum:50}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioAssetUploadInfo={name:'warlike_studio_audio_upload_info',description:'Return the authenticated multipart upload endpoint for an owned project. Requires explicit audio write permission. Upload one file using a compatible HTTP client and the same bearer token; this tool does not upload bytes or place clips.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioClipPlace={name:'warlike_studio_place_audio_clip',description:'Place an existing private uploaded asset on an existing audio track in a saved cloud session. Start and length in bars, zero-based; fades in seconds. Requires audio write permission and exact revision. Caller supplies duration; no decoding or live control.',inputSchema:{type:'object',properties:{projectId:{type:'string'},trackId:{type:'string'},assetId:{type:'string'},expectedRevision:{type:'integer',minimum:1},start:{type:'number',minimum:0},length:{type:'number',exclusiveMinimum:0},gainDb:{type:'number',minimum:-24,maximum:36},fadeIn:{type:'number',minimum:0,maximum:60},fadeOut:{type:'number',minimum:0,maximum:60},name:{type:'string',maxLength:100}},required:['projectId','trackId','assetId','expectedRevision','start','length'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioWavAnalyze={name:'warlike_studio_analyze_wav',description:'Measure sample peak, RMS, crest factor and clipped samples of a private PCM WAV asset, with optional sampled FFT frequency bands and peaks; optional gated loudness and estimated intersample peak; not a rendered mix or certified measurement. Optional role-aware diagnostic recommendations, never automatic edits. Requires explicit audio read permission.',inputSchema:{type:'object',properties:{projectId:{type:'string'},assetId:{type:'string'},includeSpectrum:{type:'boolean'},includeLoudness:{type:'boolean'},includeDiagnostic:{type:'boolean'},role:{type:'string',enum:['unknown','vocal','instrumental','stem','premaster','master']},targetLufs:{type:'number',minimum:-30,maximum:-5}},required:['projectId','assetId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioDspBatch={name:'warlike_studio_dsp_batch',description:'Preview or explicitly apply up to 16 selected gain, existing insert and master parameter changes atomically. Preview does not save. Apply requires the current project revision and apply=true. No audio rendering or automatic corrections.',inputSchema:{type:'object',properties:{projectId:{type:'string'},expectedRevision:{type:'integer',minimum:1},apply:{type:'boolean'},edits:{type:'array',minItems:1,maxItems:16,items:{type:'object',properties:{kind:{type:'string',enum:['gain','insert','master']},trackId:{type:'string'},moduleId:{type:'string'},volume:{type:'number',minimum:-48,maximum:12},parameters:{type:'object',additionalProperties:{type:['number','boolean']}}},required:['kind'],additionalProperties:false}}},required:['projectId','expectedRevision','edits'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioCollectiveGet={name:'warlike_studio_get_collective_mix',description:'Read saved cloud project mix groups, VCA masters, track assignments and trim.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const studioCollectiveSet={name:'warlike_studio_edit_collective_mix',description:'Create, edit or remove mix groups and VCA masters, assign a track to a VCA, or set track trim. Saved cloud only; does not coalesce automation or control live playback.',inputSchema:{type:'object',properties:{projectId:{type:'string'},expectedRevision:{type:'integer',minimum:1},action:{type:'string',enum:['create_group','update_group','remove_group','create_vca','update_vca','assign_vca','remove_vca','trim']},name:{type:'string'},groupId:{type:'string'},vcaId:{type:['string','null']},trackId:{type:'string'},members:{type:'array',items:{type:'string'},maxItems:64},attrs:{type:'object',properties:{volume:{type:'boolean'},mute:{type:'boolean'},solo:{type:'boolean'},automation:{type:'boolean'}},additionalProperties:false},active:{type:'boolean'},volume:{type:'number'},mute:{type:'boolean'}},required:['projectId','expectedRevision','action'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:false}};
const studioBusCreate={name:'warlike_studio_create_bus',description:'Create an empty bus track routed to master in a saved cloud project. Does not change audio clips. Requires mixer permission and current revision.',inputSchema:{type:'object',properties:{projectId:{type:'string'},expectedRevision:{type:'integer',minimum:1},name:{type:'string',minLength:1,maxLength:60}},required:['projectId','expectedRevision','name'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
const studioMasterRack={name:'warlike_studio_edit_master_rack',description:'Set the saved master output fader (-48 to 0 dB) or add a native module in an empty main slot (0-11) of the master rack. Does not replace modules or render audio. Requires mixer permission and current revision.',inputSchema:{type:'object',properties:{projectId:{type:'string'},expectedRevision:{type:'integer',minimum:1},action:{type:'string',enum:['volume','add']},volume:{type:'number',minimum:-48,maximum:0},moduleId:{type:'string'},slot:{type:'integer',minimum:0,maximum:11}},required:['projectId','expectedRevision','action'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}};
async function studioMcpRead(request:Request,db:D1Database){
 const principal=await studioMcpPrincipal(db,request);
 if(!principal)return new Response(JSON.stringify({error:'Not authorized'}),{status:401,headers:{'Content-Type':'application/json','Cache-Control':'no-store','WWW-Authenticate':'Bearer resource_metadata="https://warlike-server.pages.dev/.well-known/oauth-protected-resource/api/mcp", scope="studio:projects:read"'}});
 let msg:any;try{msg=await limitedBody(request)}catch{return error(null,-32700,'Invalid JSON')}
 if(!msg||Array.isArray(msg)||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(null,-32600,'Invalid request');
 const id=msg.id??null;
 if(msg.method==='initialize')return rpc(id,{protocolVersion:'2025-06-18',capabilities:{tools:{listChanged:false}},serverInfo:{name:'WarLike Studio MCP',version:'0.1.0'}});
 if(msg.method==='notifications/initialized')return new Response(null,{status:204});
 if(msg.method==='ping')return rpc(id,{});
 if(msg.method==='tools/list')return rpc(id,{tools:[studioListTool,studioGetTool,studioLibrarySearch,studioLibraryMatch,...(await studioAudioPrincipal(db,request)?[studioAssetList,studioWavAnalyze]:[]),...(await studioAudioPrincipal(db,request,'write')?[studioAssetUploadInfo,studioClipPlace]:[]),...(await studioCreateAllowed(db,request,principal.member_id)?[studioCreateTool]:[]),...(await studioRenameAllowed(db,request,principal.member_id)?[studioRenameTool]:[]),...(await studioMixAllowed(db,request,principal.member_id)?[studioMixerGet,studioMixerSet,studioInsertGet,studioInsertSet,studioPresetSet,studioLayoutSet,studioEffectCatalog,studioRoutingGet,studioRoutingSet,studioMasterGet,studioMasterSet,studioMasterCatalog,studioMasterPreset,studioModeGet,studioModeSet,studioDspBatch,studioCollectiveGet,studioCollectiveSet,studioBusCreate,studioMasterRack]:[])]});
 if(msg.method!=='tools/call')return error(id,-32601,'Method not found');
 const args=msg.params?.arguments??{};
 if(!args||typeof args!=='object'||Array.isArray(args))return error(id,-32602,'Invalid arguments');
 if(msg.params?.name===studioMasterRack.name){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId))return error(id,-32602,'Invalid master arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const project=JSON.parse(row.project_json);
  const rev=args.expectedRevision;
  if(!Number.isSafeInteger(rev)||rev<1||!['volume','add'].includes(args.action as string)||Object.keys(args).some(k=>!['projectId','expectedRevision','action','volume','moduleId','slot'].includes(k)))return error(id,-32602,'Invalid master parameters');
  if(row.revision!==rev)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  let changes;try{changes=editMasterRack(project,args)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Master invalide.'})});}
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,rev).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,revision:rev+1,changes}));
 }
 if([studioCollectiveGet.name,studioCollectiveSet.name].includes(msg.params?.name)){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId,write=msg.params.name===studioCollectiveSet.name;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId)||(!write&&Object.keys(args).length!==1))return error(id,-32602,'Invalid collective arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const project=JSON.parse(row.project_json);
  if(!Array.isArray(project.tracks)||project.tracks.length>64)return error(id,-32602,'Invalid project');
  if(!write)return rpc(id,resultText({projectId,revision:row.revision,groups:project.groups||[],vcas:project.vcas||[],tracks:project.tracks.map((t:any)=>({id:t.id,name:t.name,vca:t.vca??null,trim:t.trim??0}))}));
  const rev=args.expectedRevision;
  if(!Number.isSafeInteger(rev)||rev<1||Object.keys(args).some(k=>!['projectId','expectedRevision','action','name','groupId','vcaId','trackId','members','attrs','active','volume','mute'].includes(k)))return error(id,-32602,'Invalid collective parameters');
  if(row.revision!==rev)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  let changes;try{changes=editCollective(project,args)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Mixage collectif invalide.'})});}
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,rev).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,revision:rev+1,changes}));
 }
 if(msg.params?.name===studioBusCreate.name){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId))return error(id,-32602,'Invalid bus arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const project=JSON.parse(row.project_json);
  if(!Array.isArray(project.tracks)||project.tracks.length>64)return error(id,-32602,'Invalid project');
  const rev=args.expectedRevision;
  if(!Number.isSafeInteger(rev)||rev<1||Object.keys(args).some(k=>!['projectId','expectedRevision','name'].includes(k)))return error(id,-32602,'Invalid routing parameters');
  if(row.revision!==rev)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  let changes;try{changes=editRouting(project,{action:'create_bus',name:args.name})}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Routage invalide.'})});}
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,rev).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,revision:rev+1,changes}));
 }
 if(msg.params?.name===studioEffectCatalog.name){
  if(!await studioMixAllowed(db,request,principal.member_id)||Object.keys(args).length)return error(id,-32602,'Permission or arguments invalid');
  return rpc(id,resultText({effects:Object.keys(INSERT_CONTROLS)}));
 }
 if(msg.params?.name===studioLayoutSet.name){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId,trackId=args.trackId,rev=args.expectedRevision;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId)||typeof trackId!=='string'||!trackId.length||trackId.length>128||!Number.isSafeInteger(rev)||rev<1||Object.keys(args).some(k=>!['projectId','trackId','expectedRevision','action','slot','targetSlot','effectType'].includes(k)))return error(id,-32602,'Invalid layout arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  if(row.revision!==rev)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  const project=JSON.parse(row.project_json),matches=Array.isArray(project.tracks)?project.tracks.filter((t:any)=>t.id===trackId):[];
  if(matches.length!==1)return rpc(id,{isError:true,...resultText({error:'Piste introuvable ou ambiguë.'})});
  let inserts;try{inserts=editInsertLayout(matches[0],args.action,args.slot,args.targetSlot,args.effectType)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Rack invalide.'})});}
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,rev).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,trackId,revision:rev+1,inserts}));
 }
 if([studioInsertGet.name,studioInsertSet.name,studioPresetSet.name].includes(msg.params?.name)){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId,trackId=args.trackId,write=msg.params.name!==studioInsertGet.name;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId)||typeof trackId!=='string'||!trackId.length||trackId.length>128||Object.keys(args).length!==(write?5:2))return error(id,-32602,'Invalid insert arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const project=JSON.parse(row.project_json),matches=Array.isArray(project.tracks)?project.tracks.filter((t:any)=>t.id===trackId):[];
  if(matches.length!==1)return rpc(id,{isError:true,...resultText({error:'Piste introuvable ou ambiguë.'})});
  const track=matches[0];
  if(!write){
   const inserts=(Array.isArray(track.inserts)?track.inserts:[]).slice(0,12).map((insertId:unknown,slot:number)=>{
    if(typeof insertId!=='string')return {slot,insertId:null};
    const type=insertId.split('__')[0],supported=Object.hasOwn(INSERT_CONTROLS,type);
    const state=track.effects?.[insertId];
    return {slot,insertId,type,supported,enabled:state?.enabled===true,...(supported?{controls:INSERT_CONTROLS[type],presets:Object.hasOwn(PACK_INSERT_PRESETS,type)?PACK_INSERT_PRESETS[type].map(p=>p.name):[],parameters:Object.fromEntries(Object.keys(INSERT_CONTROLS[type]).map(k=>[k,state?.[k]]))}:{})};
   });
   return rpc(id,resultText({projectId,trackId,revision:row.revision,inserts}));
  }
  if(typeof args.insertId!=='string'||args.insertId.length>128||!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<1)return error(id,-32602,'Invalid insert parameters');
  if(row.revision!==args.expectedRevision)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  let changes;try{changes=msg.params.name===studioPresetSet.name?applyInsertPreset(track,args.insertId,typeof args.presetName==='string'?args.presetName:''):patchInsert(track,args.insertId,args.parameters)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Paramètres invalides.'})});}
  const raw=JSON.stringify(project),now=Date.now();
  if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,row.revision).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,trackId,insertId:args.insertId,revision:row.revision+1,changes}));
 }
 if(msg.params?.name===studioMasterCatalog.name){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  if(Object.keys(args).length)return error(id,-32602,'Invalid arguments');
  return rpc(id,resultText({presets:MASTER_PRESETS}));
 }
 if([studioMasterGet.name,studioMasterSet.name,studioMasterPreset.name,studioModeGet.name,studioModeSet.name].includes(msg.params?.name)){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId,preset=msg.params.name===studioMasterPreset.name,modeGet=msg.params.name===studioModeGet.name,modeSet=msg.params.name===studioModeSet.name,write=msg.params.name!==studioMasterGet.name&&!modeGet;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId)||(!write&&Object.keys(args).length!==1))return error(id,-32602,'Invalid master arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const project=JSON.parse(row.project_json);
  if(!write){try{return rpc(id,resultText({projectId,revision:row.revision,...(modeGet?getStudioMode(project):{master:readMaster(project)})}))}catch{return rpc(id,{isError:true,...resultText({error:'Rack invalide.'})});}}
  const {projectId:ignored,expectedRevision,...patch}=args;
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1)return error(id,-32602,'Invalid revision');
  if(row.revision!==expectedRevision)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  if(preset&&(Object.keys(patch).length!==1||typeof patch.presetName!=='string'))return error(id,-32602,'Invalid preset arguments');
  if(modeSet&&(Object.keys(patch).length!==1||!['REC','MASTER'].includes(patch.mode)))return error(id,-32602,'Invalid mode arguments');
  let changes;try{changes=modeSet?setStudioMode(project,patch.mode):preset?applyMasterPresetSafe(project,patch.presetName):patchMaster(project,patch)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Rack invalide.'})});}
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,row.revision).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,revision:row.revision+1,changes}));
 }
 if([studioRoutingGet.name,studioRoutingSet.name].includes(msg.params?.name)){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId,write=msg.params.name===studioRoutingSet.name;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId)||(!write&&Object.keys(args).length!==1))return error(id,-32602,'Invalid routing arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const project=JSON.parse(row.project_json);
  if(!write){try{return rpc(id,resultText({projectId,revision:row.revision,tracks:readRouting(project.tracks)}))}catch{return rpc(id,{isError:true,...resultText({error:'Routage invalide.'})});}}
  const {projectId:ignored,trackId,expectedRevision,...patch}=args;
  if(typeof trackId!=='string'||!trackId.length||trackId.length>128||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)return error(id,-32602,'Invalid routing parameters');
  if(row.revision!==expectedRevision)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  let changes;try{changes=patchRouting(project.tracks,trackId,patch)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Routage invalide.'})});}
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,row.revision).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,trackId,revision:row.revision+1,changes}));
 }
 if(msg.params?.name===studioDspBatch.name){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const {projectId,expectedRevision,edits,apply}=args;
  if(Object.keys(args).some(k=>!['projectId','expectedRevision','edits','apply'].includes(k))||typeof projectId!=='string'||!uuidPattern.test(projectId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||(apply!==undefined&&typeof apply!=='boolean'))return error(id,-32602,'Invalid DSP batch arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  if(row.revision!==expectedRevision)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  let batch;try{batch=previewDspBatch(JSON.parse(row.project_json),edits)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Lot DSP invalide.'})});}
  const raw=JSON.stringify(batch.project);if(raw.length>800000)return error(id,-32602,'Project too large');
  if(apply!==true)return rpc(id,resultText({projectId,revision:row.revision,applied:false,changes:batch.changes}));
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,Date.now(),projectId,principal.member_id,row.revision).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,revision:row.revision+1,applied:true,changes:batch.changes}));
 }
 if([studioMixerGet.name,studioMixerSet.name].includes(msg.params?.name)){
  if(!await studioMixAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de mixage requise.'})});
  const projectId=args.projectId,write=msg.params.name===studioMixerSet.name;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId)||(!write&&Object.keys(args).length!==1))return error(id,-32602,'Invalid projectId');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const project=JSON.parse(row.project_json);
  if(!Array.isArray(project.tracks)||project.tracks.length>64)return rpc(id,{isError:true,...resultText({error:'Projet invalide.'})});
  if(!write)return rpc(id,resultText({projectId,revision:row.revision,tracks:project.tracks.map((t:any)=>({id:t.id,name:t.name,type:t.type,volume:t.volume,pan:t.pan,mute:t.mute,solo:t.solo}))}));
  const keys=Object.keys(args).filter(k=>!['projectId','trackId','expectedRevision'].includes(k));
  if(!keys.length||keys.some(k=>!Object.hasOwn(mixerFields,k))||typeof args.trackId!=='string'||args.trackId.length>128||!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<1)return error(id,-32602,'Invalid mixer parameters');
  for(const k of keys){const v=args[k];if(k==='volume'?(typeof v!=='number'||!Number.isFinite(v)||v< -48||v>12):k==='pan'?(typeof v!=='number'||!Number.isFinite(v)||v< -1||v>1):typeof v!=='boolean')return error(id,-32602,'Invalid mixer value');}
  if(row.revision!==args.expectedRevision)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  const matches=project.tracks.filter((t:any)=>t.id===args.trackId);
  if(matches.length!==1)return rpc(id,{isError:true,...resultText({error:'Piste introuvable ou ambiguë.'})});
  for(const k of keys)matches[0][k]=args[k];
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,row.revision).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,trackId:args.trackId,revision:row.revision+1,updatedAt:now,changes:Object.fromEntries(keys.map(k=>[k,args[k]]))}));
 }
 if(msg.params?.name===studioRenameTool.name){
  if(!await studioRenameAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de renommage requise.'})});
  const name=typeof args.name==='string'?args.name.trim():'',projectId=args.projectId,rev=args.expectedRevision;
  if(Object.keys(args).length!==3||!name||name.length>60||typeof projectId!=='string'||!uuidPattern.test(projectId)||!Number.isSafeInteger(rev)||rev<1)return error(id,-32602,'Invalid rename parameters');
  const now=Date.now();
  const updated=await db.prepare("UPDATE studio_projects SET name=?,project_json=json_set(project_json,'$.name',?),revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL").bind(name,name,now,projectId,principal.member_id,rev).run();
  if(!updated.meta.changes){
   const row=await db.prepare('SELECT revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{revision:number}>();
   return rpc(id,{isError:true,...resultText(row?{error:'Conflit de version.',code:'CONFLICT',revision:row.revision}:{error:'Projet introuvable.'})});
  }
  return rpc(id,resultText({id:projectId,name,revision:rev+1,updatedAt:now}));
 }
 if(msg.params?.name===studioCreateTool.name){
  if(!await studioCreateAllowed(db,request,principal.member_id))return rpc(id,{isError:true,...resultText({error:'Permission de création requise.'})});
  const name=typeof args.name==='string'?args.name.trim():'',bpm=args.bpm??120,bars=args.bars??16;
  if(Object.keys(args).some(k=>!['name','bpm','bars'].includes(k))||!name||name.length>60||typeof bpm!=='number'||!Number.isFinite(bpm)||bpm<40||bpm>240||!Number.isInteger(bars)||bars<1||bars>256)return error(id,-32602,'Invalid project parameters');
  const projectId=crypto.randomUUID(),now=Date.now();
  const project={version:1,name,bpm,bars,swing:0,masterVolume:0,recording:{gainDb:0,autoLevel:true},mastering:{inserts:[],bypass:true},tracks:[{id:crypto.randomUUID(),name:'AUDIO 1',type:'audio',color:'#ca909a',volume:0,pan:0,mute:false,solo:false,clips:[]}]};
  const created=await db.prepare('INSERT INTO studio_projects (id,owner_id,name,project_json,revision,created_at,updated_at) SELECT ?,?,?,?,1,?,? WHERE (SELECT count(*) FROM studio_projects WHERE owner_id=? AND deleted_at IS NULL)<200').bind(projectId,principal.member_id,name,JSON.stringify(project),now,now,principal.member_id).run();
  if(!created.meta.changes)return rpc(id,{isError:true,...resultText({error:'Limite de projets atteinte.'})});
  return rpc(id,resultText({id:projectId,name,revision:1,createdAt:now}));
 }
 if([studioLibrarySearch.name,studioLibraryMatch.name].includes(msg.params?.name)){
  const search=msg.params.name===studioLibrarySearch.name;
  if(Object.keys(args).some(k=>!(search?['query','limit','offset']:['titles']).includes(k)))return error(id,-32602,'Invalid library arguments');
  const rows=await db.prepare('SELECT id,name,revision,created_at,updated_at FROM studio_projects WHERE owner_id=? AND deleted_at IS NULL ORDER BY updated_at DESC,id ASC LIMIT 200').bind(principal.member_id).all<LibraryProject>();
  try{return rpc(id,resultText(search?searchLibrary(rows.results||[],args.query,args.limit,args.offset):{titles:matchLibraryTitles(rows.results||[],args.titles)}))}catch(e){return error(id,-32602,e instanceof Error?e.message:'Invalid library arguments');}
 }
 if(msg.params?.name===studioClipPlace.name){
  const audio=await studioAudioPrincipal(db,request,'write');
  if(!audio||audio.member_id!==principal.member_id)return rpc(id,{isError:true,...resultText({error:'Permission d’ajout audio requise.'})});
  const {projectId,trackId,assetId,expectedRevision,...patch}=args;
  if(typeof projectId!=='string'||!uuidPattern.test(projectId)||typeof assetId!=='string'||!uuidPattern.test(assetId)||typeof trackId!=='string'||!trackId.length||trackId.length>128||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)return error(id,-32602,'Invalid clip arguments');
  const row=await db.prepare('SELECT project_json,revision FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first<{project_json:string;revision:number}>();
  if(!row)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  if(row.revision!==expectedRevision)return rpc(id,{isError:true,...resultText({error:'Conflit de version.',code:'CONFLICT',revision:row.revision})});
  const asset=await db.prepare('SELECT id,filename FROM studio_project_assets WHERE id=? AND project_id=? AND owner_id=?').bind(assetId,projectId,principal.member_id).first<{id:string;filename:string}>();
  if(!asset)return rpc(id,{isError:true,...resultText({error:'Audio introuvable.'})});
  const project=JSON.parse(row.project_json);
  let changes;try{changes=placeAudioClip(project,trackId,asset,patch)}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Clip invalide.'})});}
  const raw=JSON.stringify(project),now=Date.now();if(raw.length>800000)return error(id,-32602,'Project too large');
  const updated=await db.prepare('UPDATE studio_projects SET project_json=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND deleted_at IS NULL').bind(raw,now,projectId,principal.member_id,row.revision).run();
  if(!updated.meta.changes)return rpc(id,{isError:true,...resultText({error:'Conflit de version ou projet absent.',code:'CONFLICT'})});
  return rpc(id,resultText({projectId,trackId,revision:row.revision+1,changes}));
 }
 if(msg.params?.name===studioAssetUploadInfo.name){
  const audio=await studioAudioPrincipal(db,request,'write');
  if(!audio||audio.member_id!==principal.member_id)return rpc(id,{isError:true,...resultText({error:'Permission d’ajout audio requise.'})});
  const projectId=args.projectId;
  if(Object.keys(args).length!==1||typeof projectId!=='string'||!uuidPattern.test(projectId))return error(id,-32602,'Invalid projectId');
  const project=await db.prepare('SELECT id FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first();
  if(!project)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  return rpc(id,resultText({projectId,uploadUrl:'https://warlike-server.pages.dev/api/studio/mcp-audio/'+encodeURIComponent(projectId),method:'POST',contentType:'multipart/form-data',fileField:'file',maxBytes:12*1024*1024,formats:['audio/wav','audio/ogg','audio/mpeg'],authorization:'Bearer header required',placedOnTimeline:false}));
 }
 if(msg.params?.name===studioWavAnalyze.name){
  const audio=await studioAudioPrincipal(db,request);
  if(!audio||audio.member_id!==principal.member_id)return rpc(id,{isError:true,...resultText({error:'Permission audio requise.'})});
  const {projectId,assetId}=args;
  if(Object.keys(args).some(k=>!['projectId','assetId','includeSpectrum','includeLoudness','includeDiagnostic','role','targetLufs'].includes(k))||(args.includeSpectrum!==undefined&&typeof args.includeSpectrum!=='boolean')||(args.includeLoudness!==undefined&&typeof args.includeLoudness!=='boolean')||(args.includeDiagnostic!==undefined&&typeof args.includeDiagnostic!=='boolean')||((args.role!==undefined||args.targetLufs!==undefined)&&args.includeDiagnostic!==true)||(args.role!==undefined&&!['unknown','vocal','instrumental','stem','premaster','master'].includes(args.role))||(args.targetLufs!==undefined&&(args.role!=='master'||typeof args.targetLufs!=='number'||!Number.isFinite(args.targetLufs)||args.targetLufs< -30||args.targetLufs> -5))||typeof projectId!=='string'||typeof assetId!=='string'||!uuidPattern.test(projectId)||!uuidPattern.test(assetId))return error(id,-32602,'Invalid analysis arguments');
  const row=await db.prepare("SELECT a.object_key,a.mime_type,a.byte_length FROM studio_project_assets a JOIN studio_projects p ON p.id=a.project_id AND p.owner_id=a.owner_id WHERE a.id=? AND a.project_id=? AND a.owner_id=? AND p.deleted_at IS NULL").bind(assetId,projectId,principal.member_id).first<{object_key:string;mime_type:string;byte_length:number}>();
  if(!row||!env.BUCKET)return rpc(id,{isError:true,...resultText({error:'Audio introuvable.'})});
  if(row.mime_type!=='audio/wav'||row.byte_length<44||row.byte_length>12*1024*1024)return rpc(id,{isError:true,...resultText({error:'Analyse PCM WAV uniquement, 12 Mio maximum.'})});
  const object=await env.BUCKET.get(row.object_key);
  if(!object||object.size!==row.byte_length)return rpc(id,{isError:true,...resultText({error:'Audio introuvable.'})});
  try{const metrics=analyzeWav(new Uint8Array(await object.arrayBuffer()),args.includeSpectrum===true,args.includeLoudness===true);return rpc(id,resultText({projectId,assetId,source:'stored_audio_asset',metrics,...(args.includeDiagnostic===true?{diagnostic:diagnoseAudio(metrics,args.role,args.targetLufs)}:{})}));}catch(e){return rpc(id,{isError:true,...resultText({error:e instanceof Error?e.message:'Analyse impossible.'})});}
 }
 if(msg.params?.name===studioAssetList.name){
  const audio=await studioAudioPrincipal(db,request);
  if(!audio||audio.member_id!==principal.member_id)return rpc(id,{isError:true,...resultText({error:'Permission audio requise.'})});
  const projectId=args.projectId,limit=args.limit??25,offset=args.offset??0;
  if(Object.keys(args).some(k=>!['projectId','limit','offset'].includes(k))||typeof projectId!=='string'||!uuidPattern.test(projectId)||!Number.isInteger(limit)||limit<1||limit>50||!Number.isInteger(offset)||offset<0||offset>100000)return error(id,-32602,'Invalid audio list arguments');
  const project=await db.prepare('SELECT id FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(projectId,principal.member_id).first();
  if(!project)return rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
  const rows=await db.prepare('SELECT a.id,a.filename,a.mime_type,a.byte_length,a.created_at FROM studio_project_assets a JOIN studio_projects p ON p.id=a.project_id AND p.owner_id=a.owner_id WHERE a.project_id=? AND a.owner_id=? AND p.deleted_at IS NULL ORDER BY a.created_at DESC,a.id ASC LIMIT ? OFFSET ?').bind(projectId,principal.member_id,limit+1,offset).all<{id:string;filename:string;mime_type:string;byte_length:number;created_at:number}>();
  const result=rows.results||[];
  return rpc(id,resultText({projectId,assets:result.slice(0,limit).map(a=>({...a,downloadUrl:'https://warlike-server.pages.dev/api/studio/mcp-audio/'+encodeURIComponent(projectId)+'/'+encodeURIComponent(a.id)})),nextOffset:result.length>limit?offset+limit:null,authorization:'Bearer header required'}));
 }
 if(msg.params?.name===studioGetTool.name){
  if(Object.keys(args).length!==1||typeof args.projectId!=='string'||!uuidPattern.test(args.projectId))return error(id,-32602,'Invalid projectId');
  const row=await db.prepare('SELECT id,name,revision,created_at,updated_at FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(args.projectId,principal.member_id).first();
  return row?rpc(id,resultText({project:row})):rpc(id,{isError:true,...resultText({error:'Projet introuvable.'})});
 }
 if(msg.params?.name!==studioListTool.name||Object.keys(args).length)return error(id,-32602,'Invalid tool or arguments');
 const rows=await db.prepare('SELECT id,name,revision,updated_at FROM studio_projects WHERE owner_id=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 200').bind(principal.member_id).all();
 return rpc(id,resultText({projects:rows.results||[]}));
}
export async function POST(request:Request){
 if(!config.DB)return response({error:'D1 not configured'},503);
 if(/^Bearer wls_/.test(request.headers.get('authorization')||''))return studioMcpRead(request,config.DB);
 if(!await authorized(request,config.WARLIKE_MCP_TOKEN))return response({error:'Not authorized'},401);
 let msg:any;try{msg=await limitedBody(request)}catch{return error(null,-32700,'Invalid JSON')}
 if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(msg?.id,-32600,'Invalid JSON-RPC request');
 const id=msg.id??null;
 if(msg.method==='initialize')return rpc(id,{protocolVersion:'2025-06-18',capabilities:{tools:{listChanged:false}},serverInfo:{name:'WarLike Server MCP Relay',version:'0.1.0'}});
 if(msg.method==='notifications/initialized')return new Response(null,{status:202});
 if(msg.method==='ping')return rpc(id,{});
 if(msg.method==='tools/list')return rpc(id,{tools:[listSessionsTool,...sessionTools]});
 if(msg.method!=='tools/call')return error(id,-32601,'Method not found');
 const name=msg.params?.name,args=msg.params?.arguments||{};
 if(name==='warlike_list_sessions'){
  if(Object.keys(args).length)return error(id,-32602,'Invalid arguments');
  await ensureSchema(config.DB);
  const active=await config.DB.prepare('SELECT id,permission,last_seen FROM mcp_editor_sessions WHERE last_seen>? ORDER BY last_seen DESC LIMIT 30').bind(Date.now()-30000).all<{id:string;permission:string;last_seen:number}>();
  return rpc(id,resultText({sessions:active.results||[]}));
 }
 if(name==='warlike_command_result'){
  await ensureSchema(config.DB);
  if(typeof args.commandId!=='string'||!uuidPattern.test(args.commandId)||typeof args.sessionId!=='string'||!uuidPattern.test(args.sessionId)||Object.keys(args).some((key:string)=>!['commandId','sessionId'].includes(key)))return error(id,-32602,'Invalid commandId or sessionId');
  const command=await config.DB.prepare('SELECT state,result FROM mcp_editor_commands WHERE id=? AND session_id=?').bind(args.commandId,args.sessionId).first<{state:string;result:string|null}>();
  return rpc(id,resultText(command?{state:command.state,result:command.result?JSON.parse(command.result):null}:{state:'not_found'}));
 }
 if(!tools.some(t=>t.name===name)||!validArguments(name,args))return error(id,-32602,'Invalid tool or arguments');
 await ensureSchema(config.DB);
 const session=await config.DB.prepare('SELECT id,permission FROM mcp_editor_sessions WHERE id=? AND last_seen > ? LIMIT 1').bind(args.sessionId,Date.now()-30000).first<{id:string;permission:string}>();
 if(!session)return rpc(id,{isError:true,...resultText({error:'Aucun onglet WarLike Engine autorisé et connecté.'})});
 if(!['warlike_list_objects','warlike_get_component'].includes(name)&&session.permission!=='edit')return rpc(id,{isError:true,...resultText({error:'L’onglet Engine est connecté en lecture seule.'})});
 const commandId=crypto.randomUUID(),now=Date.now();
 await config.DB.prepare("INSERT INTO mcp_editor_commands(id,session_id,kind,args,state,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind(commandId,session.id,name,JSON.stringify(args),'pending',now,now).run();
 return rpc(id,resultText({state:'pending',commandId,note:'Utiliser warlike_command_result après exécution par l’onglet Engine.'}));
}
export async function GET(request:Request){
 if(!config.DB)return response({error:'D1 not configured'},503);
 if(request.headers.get('origin')&&request.headers.get('origin')!==serverOrigin)return response({error:'Origin refused'},403);
 if(!await authorized(request,config.WARLIKE_MCP_EDITOR_TOKEN))return response({error:'Unauthorized'},401);
 await ensureSchema(config.DB);
 const url=new URL(request.url),id=url.searchParams.get('session');
 if(!id||!/^[0-9a-f-]{36}$/i.test(id))return response({error:'Invalid session'},400);
 const now=Date.now();
 const heartbeat=await config.DB.prepare('UPDATE mcp_editor_sessions SET last_seen=? WHERE id=? AND last_seen>?').bind(now,id,now-30000).run();
 if((heartbeat.meta?.changes||0)!==1)return response({error:'Session disconnected or expired'},404);
 await config.DB.prepare("UPDATE mcp_editor_commands SET state='expired',updated_at=? WHERE session_id=? AND state='pending' AND created_at<?").bind(now,id,now-60000).run();
 const row=await config.DB.prepare("SELECT id,kind,args FROM mcp_editor_commands WHERE session_id=? AND state='pending' AND created_at>? ORDER BY created_at LIMIT 1").bind(id,now-60000).first<{id:string;kind:string;args:string}>();
 return response({command:row?{id:row.id,name:row.kind,args:JSON.parse(row.args)}:null});
}
export async function PUT(request:Request){
 if(!config.DB)return response({error:'D1 not configured'},503);
 if(request.headers.get('origin')&&request.headers.get('origin')!==serverOrigin)return response({error:'Origin refused'},403);
 if(!await authorized(request,config.WARLIKE_MCP_EDITOR_TOKEN))return response({error:'Unauthorized'},401);
 let body:any;try{body=await limitedBody(request)}catch{return response({error:'Invalid JSON'},400)}
 await ensureSchema(config.DB);
 const now=Date.now();
 if(body?.action==='connect'&&['read','edit'].includes(body.permission)){
  const id=crypto.randomUUID();
  await config.DB.prepare('INSERT INTO mcp_editor_sessions(id,created_at,last_seen,permission) VALUES(?,?,?,?)').bind(id,now,now,body.permission).run();
  return response({session:id});
 }
 if(body?.action==='result'&&typeof body.session==='string'&&typeof body.commandId==='string'){
  const result=JSON.stringify(body.result??null);
  if(result.length>8192)return response({error:'Result too large'},413);
  const done=await config.DB.prepare("UPDATE mcp_editor_commands SET result=?,state='complete',updated_at=? WHERE id=? AND session_id=? AND state='pending' AND created_at>?").bind(result,now,body.commandId,body.session,now-60000).run();
  return response({accepted:(done.meta?.changes||0)>0});
 }
 if(body?.action==='disconnect'&&typeof body.session==='string'){
  await config.DB.prepare("UPDATE mcp_editor_commands SET state='cancelled',updated_at=? WHERE session_id=? AND state='pending'").bind(now,body.session).run();
  await config.DB.prepare('DELETE FROM mcp_editor_sessions WHERE id=?').bind(body.session).run();
  return response({disconnected:true});
 }
 return response({error:'Invalid action'},400);
}
export async function OPTIONS(request:Request){
 if(request.headers.get('origin')!==serverOrigin)return new Response(null,{status:403});
 return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':serverOrigin,'Access-Control-Allow-Methods':'GET,PUT,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Max-Age':'600'}});
}
