// Control Center route assembly. Each lot registers its own routes here,
// so lots stay separable: CC.01 (auth, permissions, approvals) is in control-http.ts.
export {isControlEndpoint,controlHttp} from './control-http.ts';
