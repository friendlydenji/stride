import test from 'node:test';
import assert from 'node:assert/strict';
import {createStravaHandler} from '../server/strava.mjs';
import {serveStatic} from '../server/static.mjs';
// Deliberately fake, in-memory provider credentials/tokens. Never used by the app.
const origin='https://stride.test',env={STRAVA_CLIENT_ID:'12345',STRAVA_CLIENT_SECRET:'not-real-test-secret-0123456789abcdef'},baseNow=Date.parse('2026-11-25T08:00:00Z');
const athlete={id_str:'90071992547409931',firstname:'Test',lastname:'Athlete',email:'never-return@example.test'};
const token=now=>({access_token:'fake-access-token-only-for-tests',refresh_token:'fake-refresh-token-only-for-tests',expires_at:Math.floor(now/1000)+21600,scope:'read activity:read',athlete});
const cookieHeader=response=>response.headers.getSetCookie().map(x=>x.split(';')[0]).filter(x=>!x.endsWith('=')).join('; ');
function setup(){
 let time=baseNow,requests=[],mode='normal';
 const provider=async(url,options={})=>{
  requests.push({url,options});
  if(mode==='failure')return Response.json({error:'upstream'},{status:500});
  if(url.endsWith('/oauth/token'))return Response.json({...token(time),...(new URLSearchParams(options.body).get('grant_type')==='refresh_token'?{access_token:'rotated-access-token-for-tests',refresh_token:'rotated-refresh-token-for-tests'}:{})});
  if(url.endsWith('/oauth/revoke'))return new Response(null,{status:200});
  if(url.endsWith('/api/v3/athlete'))return Response.json(athlete);
  if(url.includes('/athlete/activities'))return Response.json([{id_str:'90071992547409935',name:'Trail <script>',sport_type:'TrailRun',distance:12000,moving_time:4800,elapsed_time:5100,total_elevation_gain:700,start_date_local:'2026-11-24T07:00:00Z',map:{summary_polyline:'do-not-return'},athlete:{id:123},private:true}]);
  throw Error('Unexpected provider URL');
 };
 const handle=createStravaHandler({fetch:provider,now:()=>time}),request=(path,options={})=>new Request(origin+'/api/strava/'+path,options);
 return {handle,request,requests,advance:n=>time+=n,mode:v=>mode=v};
}
async function connect(f,options={}){
 const start=await f.handle(f.request('connect'+(options.private?'?private=1':''),{headers:options.identity?{'oai-authenticated-user-id':options.identity}:{}}),env);
 const auth=new URL(start.headers.get('Location')),state=auth.searchParams.get('state'),cookies=cookieHeader(start);
 const callback=await f.handle(f.request('callback?code=fake-code&state='+state+'&scope=read,activity:read',{headers:{Cookie:cookies,...(options.identity?{'oai-authenticated-user-id':options.identity}:{})}}),env);
 return {start,auth,callback,cookies:cookieHeader(callback)};
}
test('unconfigured production status is explicit and cannot start fake login',async()=>{
 const f=setup(),status=await f.handle(f.request('status'),{}),body=await status.json();assert.equal(body.configured,false);assert.equal(body.connected,false);assert.deepEqual(body.configurationMissing,['STRAVA_CLIENT_ID','STRAVA_CLIENT_SECRET']);assert.equal((await f.handle(f.request('connect'),{})).status,503);assert.equal(f.requests.length,0);
});
test('OAuth authorize uses server callback and a bounded HttpOnly encrypted state cookie',async()=>{
 const f=setup(),start=await f.handle(f.request('connect?private=1'),env),auth=new URL(start.headers.get('Location'));assert.equal(auth.origin,'https://www.strava.com');assert.equal(auth.pathname,'/oauth/authorize');assert.equal(auth.searchParams.get('redirect_uri'),origin+'/api/strava/callback');assert.equal(auth.searchParams.get('scope'),'read,activity:read_all');assert.ok(auth.searchParams.get('state').length>=32);assert.match(start.headers.get('Set-Cookie'),/Secure; HttpOnly; SameSite=Lax/);assert.doesNotMatch(start.headers.get('Set-Cookie'),/not-real-test-secret/);
});
test('callback exchanges code server-side and exposes no token or secret in redirect/cookie plaintext',async()=>{
 const f=setup(),c=await connect(f);assert.equal(c.callback.status,302);assert.equal(c.callback.headers.get('Location'),'/?strava=connected');assert.doesNotMatch(c.cookies,/fake-access|fake-refresh|Test|Athlete/);assert.match(c.cookies,/__Host-stride_strava=/);assert.equal(f.requests[0].url,'https://www.strava.com/oauth/token');assert.equal(new URLSearchParams(f.requests[0].options.body).get('client_secret'),env.STRAVA_CLIENT_SECRET);
});
test('OAuth state mismatch, expiration and identity changes reject token exchange',async()=>{
 for(const variant of ['mismatch','expired','identity']){
  const f=setup(),start=await f.handle(f.request('connect',{headers:{'oai-authenticated-user-id':'owner-a'}}),env),url=new URL(start.headers.get('Location'));if(variant==='expired')f.advance(601000);
  const response=await f.handle(f.request('callback?code=fake&state='+(variant==='mismatch'?'wrong':url.searchParams.get('state')),{headers:{Cookie:cookieHeader(start),'oai-authenticated-user-id':variant==='identity'?'owner-b':'owner-a'}}),env);
  assert.equal(response.headers.get('Location'),'/?strava=invalid-state');assert.equal(f.requests.length,0);
 }
});
test('denied consent is handled without provider requests or success claims',async()=>{
 const f=setup(),start=await f.handle(f.request('connect'),env),url=new URL(start.headers.get('Location')),response=await f.handle(f.request('callback?error=access_denied&state='+url.searchParams.get('state'),{headers:{Cookie:cookieHeader(start)}}),env);assert.equal(response.headers.get('Location'),'/?strava=denied');assert.equal(f.requests.length,0);
});
test('status verifies the linked athlete and returns only safe connection fields',async()=>{
 const f=setup(),c=await connect(f),response=await f.handle(f.request('status',{headers:{Cookie:c.cookies}}),env),body=await response.json();assert.equal(body.connected,true);assert.equal(body.activityAccess,true);assert.equal(body.athlete.id,athlete.id_str);assert.equal(body.policy.analysisAllowed,false);assert.equal(body.policy.automaticPlanChangesAllowed,false);assert.doesNotMatch(JSON.stringify(body),/fake-access|fake-refresh|client_secret|never-return/);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(f.requests.at(-1).url,'https://www.strava.com/api/v3/athlete');
});
test('authenticated provider activities are bounded, raw display-only, with no map or third-party account data',async()=>{
 const f=setup(),c=await connect(f),response=await f.handle(f.request('activities?endpoint=evil&per_page=99999',{headers:{Cookie:c.cookies}}),env),body=await response.json();assert.equal(body.activities.length,1);assert.equal(body.activities[0].id,'90071992547409935');assert.equal(body.activities[0].sport_type,'TrailRun');assert.equal(body.displayOnly,true);assert.equal(body.analysisAllowed,false);assert.equal(body.automaticPlanChangesAllowed,false);assert.doesNotMatch(JSON.stringify(body),/summary_polyline|fake-access|private|"athlete"/);assert.equal(f.requests.at(-1).url,'https://www.strava.com/api/v3/athlete/activities?per_page=20&page=1');
});
test('expired short-lived tokens are refreshed and rotated tokens never reach client JSON',async()=>{
 const f=setup(),c=await connect(f);f.advance(21600000);const response=await f.handle(f.request('activities',{headers:{Cookie:c.cookies}}),env),body=await response.json();assert.equal(response.status,200);const refresh=f.requests.find(x=>x.url.endsWith('/oauth/token')&&new URLSearchParams(x.options.body).get('grant_type')==='refresh_token');assert.ok(refresh);assert.equal(refresh.url,'https://www.strava.com/oauth/token');assert.equal(new URLSearchParams(refresh.options.body).get('refresh_token'),'fake-refresh-token-only-for-tests');assert.equal(f.requests.at(-1).options.headers.Authorization,'Bearer rotated-access-token-for-tests');assert.doesNotMatch(JSON.stringify(body),/rotated-access|rotated-refresh/);
});
test('a cookie cannot be reused under a different origin or Sites identity',async()=>{
 const f=setup(),c=await connect(f,{identity:'owner-a'});const changed=await f.handle(f.request('status',{headers:{Cookie:c.cookies,'oai-authenticated-user-id':'owner-b'}}),env);assert.equal((await changed.json()).connected,false);const elsewhere=await f.handle(new Request('https://another.test/api/strava/status',{headers:{Cookie:c.cookies,'oai-authenticated-user-id':'owner-a'}}),env);assert.equal((await elsewhere.json()).connected,false);
});
test('revocation requires same-origin POST and clears the local provider session',async()=>{
 const f=setup(),c=await connect(f);assert.equal((await f.handle(f.request('revoke',{method:'POST',headers:{Cookie:c.cookies,Origin:'https://attacker.test'}}),env)).status,403);assert.equal((await f.handle(f.request('revoke',{headers:{Cookie:c.cookies}}),env)).status,405);
 const response=await f.handle(f.request('revoke',{method:'POST',headers:{Cookie:c.cookies,Origin:origin}}),env),body=await response.json();assert.equal(body.providerRevoked,true);assert.equal(body.connected,false);assert.match(response.headers.get('Set-Cookie'),/Max-Age=0/);assert.equal(f.requests.at(-1).url,'https://www.strava.com/oauth/revoke');assert.equal(f.requests.at(-1).options.headers.Authorization,'Basic '+btoa(env.STRAVA_CLIENT_ID+':'+env.STRAVA_CLIENT_SECRET));const revokeBody=new URLSearchParams(f.requests.at(-1).options.body);assert.equal(revokeBody.get('token'),'fake-refresh-token-only-for-tests');assert.equal(revokeBody.get('token_type_hint'),'refresh_token');
});
test('revocation failure reports provider uncertainty while deleting local session',async()=>{
 const f=setup(),c=await connect(f);f.mode('failure');const response=await f.handle(f.request('revoke',{method:'POST',headers:{Cookie:c.cookies,Origin:origin}}),env),body=await response.json();assert.equal(body.providerRevoked,false);assert.equal(body.connected,false);assert.match(response.headers.get('Set-Cookie'),/Max-Age=0/);assert.match(body.message,/has not confirmed/);
});
test('unknown routes and methods cannot create arbitrary Strava proxies',async()=>{
 const f=setup();assert.equal(await f.handle(new Request(origin+'/signin-with-chatgpt'),env),null);assert.equal((await f.handle(f.request('proxy?url=https://attacker.test'),env)).status,404);assert.equal((await f.handle(f.request('activities',{method:'POST'}),env)).status,405);assert.equal(f.requests.length,0);
});
test('tampered ciphertext and a different registered app cannot reuse the session',async()=>{
 const f=setup(),c=await connect(f),tampered=c.cookies.slice(0,-4)+'AAAA';assert.equal((await (await f.handle(f.request('status',{headers:{Cookie:tampered}}),env)).json()).connected,false);
 assert.equal((await (await f.handle(f.request('status',{headers:{Cookie:c.cookies}}),{...env,STRAVA_CLIENT_ID:'54321'})).json()).connected,false);
});
test('static assets preserve content type and query-versioned module loading without exposing source files',async()=>{
 const assets={'/index.html':{type:'text/html',data:btoa('<main>Stride</main>')},'/app.mjs':{type:'text/javascript',data:btoa('export const version=7;')},'/sw.js':{type:'text/javascript',data:btoa('// SW')}};
 assert.equal(await serveStatic(new Request(origin+'/'),assets).text(),'<main>Stride</main>');assert.equal(await serveStatic(new Request(origin+'/app.mjs?v=0.7'),assets).text(),'export const version=7;');assert.equal((await serveStatic(new Request(origin+'/server/strava.mjs'),assets)).status,404);assert.equal((await serveStatic(new Request(origin+'/app.mjs',{method:'HEAD'}),assets)).body,null);assert.equal(serveStatic(new Request(origin+'/sw.js'),assets).headers.get('Service-Worker-Allowed'),'/');
});
