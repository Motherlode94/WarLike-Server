// Exact deployed browser origins; redirects never come from a caller-supplied URL.
export const suiteApplications = {
 academy: {id:'academy',name:'WarLike Academy',origin:'https://warlike-academy.pages.dev',scope:'personal'},
 business: {id:'business',name:'WarLike Business',origin:'https://warlike-business.pages.dev',scope:'organization'},
 // Identity only: the game keeps its kingdoms on its own runtime and stores nothing here.
 riseofempire: {id:'riseofempire',name:'WarLike Rise of Empire',origin:'https://warlike-riseofempire.pages.dev',scope:'personal'},
} as const;
export type SuiteApp = keyof typeof suiteApplications;
export type SuiteRole = 'student'|'editor'|'member'|'player';
export const isSuiteApp = (value:unknown):value is SuiteApp => value==='academy'||value==='business'||value==='riseofempire';
export const allowedAppRole=(app:SuiteApp,value:unknown):value is SuiteRole => app==='academy'?(value==='student'||value==='editor'):app==='riseofempire'?value==='player':value==='member';
export const validAppReturn=(value:unknown):value is string => typeof value==='string'&&(value==='/game-design/'||/^\/connect\/(?:heart|studio|academy|business|riseofempire)\?[^#\r\n\\]*$/.test(value));
