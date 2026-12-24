// Exact deployed browser origins; redirects never come from a caller-supplied URL.
export const suiteApplications = {
 academy: {id:'academy',name:'WarLike Academy',origin:'https://warlike-academy.pages.dev',scope:'personal'},
 business: {id:'business',name:'WarLike Business',origin:'https://warlike-business.pages.dev',scope:'organization'},
 // WarLike games (game:true) share one identity contract: single role 'player', game_* tables, no data stored here.
 // Adding a game is one entry below (exact origin) plus its /connect page text; no migration is needed.
 riseofempire: {id:'riseofempire',name:'WarLike Rise of Empire',origin:'https://warlike-riseofempire.pages.dev',scope:'personal',game:true},
} as const;
export type SuiteApp = keyof typeof suiteApplications;
export type SuiteRole = 'student'|'editor'|'member'|'player';
export const isSuiteApp = (value:unknown):value is SuiteApp => typeof value==='string'&&Object.hasOwn(suiteApplications,value);
export const isGameApp = (app:SuiteApp):boolean => 'game' in suiteApplications[app];
// Fixed alternation of the application ids above, for route patterns; ids are lowercase letters only.
export const suiteAppPattern=Object.keys(suiteApplications).join('|');
export const allowedAppRole=(app:SuiteApp,value:unknown):value is SuiteRole => isGameApp(app)?value==='player':app==='academy'?(value==='student'||value==='editor'):value==='member';
export const validAppReturn=(value:unknown):value is string => typeof value==='string'&&(value==='/game-design/'||new RegExp(`^/connect/(?:heart|studio|${suiteAppPattern})\\?[^#\\r\\n\\\\]*$`).test(value));
