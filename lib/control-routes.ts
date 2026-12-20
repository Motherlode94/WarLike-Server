// Control Center route assembly. Each lot registers its own routes here,
// so lots stay separable: CC.01 (auth, permissions, approvals) is in control-http.ts.
import './control-connectors-http.ts'; // CC.02 — connector registry
export {isControlEndpoint,controlHttp} from './control-http.ts';
