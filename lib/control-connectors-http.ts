// CC.02 — connector routes. Read for viewers; real verification for operators.
// Configuring a secret is not possible from the browser: secrets are Server deployment secrets.
import {registerControlRoutes,controlJson,type ControlRoute} from './control-http.ts';
import {listConnectors,verifyConnector,connectorStates} from './control-connectors.ts';
import {readJsonObject} from './security.ts';
export const connectorRoutes:ControlRoute[]=[
 {method:'GET',pattern:/^\/api\/control\/connectors$/,async handle(ctx){
  await ctx.authorize('connectors.read');
  return controlJson({states:connectorStates,connectors:await listConnectors(ctx.db,ctx.env)});
 }},
 {method:'POST',pattern:/^\/api\/control\/connectors\/([a-z][a-z0-9-]{1,39})\/verify$/,async handle(ctx,match){
  await ctx.authorize('connectors.verify');await readJsonObject(ctx.request,256);
  return controlJson(await verifyConnector(ctx.db,ctx.env,ctx.user,match[1]));
 }},
];
registerControlRoutes(connectorRoutes);
