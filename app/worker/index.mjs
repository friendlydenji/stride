import {handleStrava} from '../server/strava.mjs';
import {serveStatic} from '../server/static.mjs';
const assets=__STRIDE_ASSETS__;
export default {async fetch(request,env,ctx){const response=await handleStrava(request,env);return response||serveStatic(request,assets);}};
