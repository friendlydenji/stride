// Provider account linking only. Strava API data never enters training logs or models.
const AUTH='https://www.strava.com/oauth/authorize';
const TOKEN='https://www.strava.com/oauth/token';
const REVOKE='https://www.strava.com/oauth/revoke';
// Verified 2026-11-26: api-v3.strava.com is announced for 2027-01-04, not yet available.
// https://developers.strava.com/docs/changelog/
const API='https://www.strava.com/api/v3';
const STATE_COOKIE='__Host-stride_strava_state';
const SESSION_COOKIE='__Host-stride_strava';
const SESSION_SECONDS=7*86400;
const encoder=new TextEncoder(),decoder=new TextDecoder();
const policy={source:'strava',analysisAllowed:false,trainingAllowed:false,automaticPlanChangesAllowed:false};
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff',...headers}});
const cookie=(name,value,maxAge)=>`${name}=${value}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;
const clearCookie=name=>cookie(name,'',0);
const cookies=request=>Object.fromEntries((request.headers.get('Cookie')||'').split(';').map(part=>{const at=part.indexOf('=');return at<0?[]:[part.slice(0,at).trim(),part.slice(at+1).trim()];}).filter(x=>x.length===2));
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=text=>{if(!/^[a-zA-Z0-9_-]+$/.test(text))throw Error('Invalid sealed value');const raw=atob(text.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-text.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0));};
const random=()=>b64(crypto.getRandomValues(new Uint8Array(24)));
const identity=request=>request.headers.get('oai-authenticated-user-id')||null;
const scopes=value=>[...new Set(String(value||'').split(/[ ,]+/).filter(x=>['read','activity:read','activity:read_all'].includes(x)))];
const hasActivityAccess=session=>session.scopes.includes('activity:read')||session.scopes.includes('activity:read_all');
const safeString=(value,max=100)=>typeof value==='string'?value.slice(0,max):'';
function idString(value,fallback){const candidate=typeof value==='string'?value:typeof fallback==='string'?fallback:Number.isSafeInteger(fallback)&&fallback>0?String(fallback):'';if(!/^\d{1,22}$/.test(candidate))throw Error('Invalid provider ID');return candidate;}
function athleteInfo(value){if(!value||typeof value!=='object')throw Error('Missing athlete');return {id:idString(value.id_str,value.id),firstname:safeString(value.firstname,80),lastname:safeString(value.lastname,80)};}
function configuration(env){
 const missing=[];if(!/^\d{1,20}$/.test(String(env.STRAVA_CLIENT_ID||'')))missing.push('STRAVA_CLIENT_ID');if(typeof env.STRAVA_CLIENT_SECRET!=='string'||env.STRAVA_CLIENT_SECRET.length<16)missing.push('STRAVA_CLIENT_SECRET');
 if(env.STRAVA_COOKIE_SECRET!=null&&(typeof env.STRAVA_COOKIE_SECRET!=='string'||env.STRAVA_COOKIE_SECRET.length<32))missing.push('STRAVA_COOKIE_SECRET');
 return {configured:missing.length===0,missing};
}
async function keyFor(env,origin,purpose){
 const secret=env.STRAVA_COOKIE_SECRET||env.STRAVA_CLIENT_SECRET;
 const material=await crypto.subtle.importKey('raw',encoder.encode(secret),'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:encoder.encode(origin),info:encoder.encode('stride-strava-v1:'+String(env.STRAVA_CLIENT_ID)+':'+purpose)},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(value,env,origin,purpose){const iv=crypto.getRandomValues(new Uint8Array(12)),key=await keyFor(env,origin,purpose),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(JSON.stringify(value))));return b64(new Uint8Array([...iv,...cipher]));}
async function open(text,env,origin,purpose){const bytes=unb64(text);if(bytes.length<29||bytes.length>4096)throw Error('Invalid sealed value');const key=await keyFor(env,origin,purpose);return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12))));}
function tokenFields(raw,now){
 if(!raw||typeof raw.access_token!=='string'||raw.access_token.length<8||raw.access_token.length>512||typeof raw.refresh_token!=='string'||raw.refresh_token.length<8||raw.refresh_token.length>512||!Number.isFinite(raw.expires_at)||raw.expires_at<=now||raw.expires_at>now+SESSION_SECONDS)throw Error('Invalid token response');
 return {accessToken:raw.access_token,refreshToken:raw.refresh_token,expiresAt:raw.expires_at};
}
function displayActivity(raw){
 const number=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max?v:null;
 return {id:idString(raw.id_str,raw.id),name:safeString(raw.name,150),sport_type:safeString(raw.sport_type||raw.type,40),start_date_local:safeString(raw.start_date_local||raw.start_date,40),distance:number(raw.distance,5e6),moving_time:number(raw.moving_time,7*86400),elapsed_time:number(raw.elapsed_time,7*86400),total_elevation_gain:number(raw.total_elevation_gain,200000),origin:'strava',analysisAllowed:false};
}
function addCookies(response,values){for(const value of values.filter(Boolean))response.headers.append('Set-Cookie',value);return response;}
function redirect(path,setCookies=[]){return addCookies(new Response(null,{status:302,headers:{Location:path,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}}),setCookies);}
function publicSession(session){return {configured:true,connected:true,athlete:session.athlete,scopes:session.scopes,activityAccess:hasActivityAccess(session),policy};}
export function createStravaHandler({fetch:providerFetch=globalThis.fetch,now:clock=()=>Date.now()}={}){
 const now=()=>Math.floor(clock()/1000);
 async function provider(url,options){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{return await providerFetch(url,{...options,redirect:'error',signal:controller.signal});}finally{clearTimeout(timer);}}
 async function readSession(request,env){
  const text=cookies(request)[SESSION_COOKIE];if(!text)return null;
  try{const session=await open(text,env,new URL(request.url).origin,'session');if(session.expires<=now()||session.expires>now()+SESSION_SECONDS||session.userId!==identity(request)||!session.accessToken||!session.refreshToken||!session.athlete||!Array.isArray(session.scopes))return null;return session;}catch{return null;}
 }
 async function setSession(session,request,env){return cookie(SESSION_COOKIE,await seal({...session,expires:now()+SESSION_SECONDS},env,new URL(request.url).origin,'session'),SESSION_SECONDS);}
 async function access(session,env){
  if(session.expiresAt>now()+60)return session;
  const response=await provider(TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:String(env.STRAVA_CLIENT_ID),client_secret:env.STRAVA_CLIENT_SECRET,grant_type:'refresh_token',refresh_token:session.refreshToken})});
  if(!response.ok)throw Object.assign(Error('Token refresh failed'),{providerStatus:response.status});
  return {...session,...tokenFields(await response.json(),now())};
 }
 function failure(error){const status=error?.providerStatus;return status===401||status===403?json({error:'strava_access_expired',message:'Strava access has expired. Link your account again.',...policy},401,{'Set-Cookie':clearCookie(SESSION_COOKIE)}):json({error:'strava_unavailable',message:'Could not load Strava data. Please try again later.',...policy},status===429?429:502);}
 return async function handleStrava(request,env={}){
  const url=new URL(request.url);if(!url.pathname.startsWith('/api/strava/'))return null;
  const path=url.pathname.slice('/api/strava/'.length),config=configuration(env);
  if(request.method==='OPTIONS')return json({error:'cross_origin_not_supported'},405);
  const allowed=path==='revoke'?['POST']:['GET'];if(!allowed.includes(request.method))return json({error:'method_not_allowed'},405,{Allow:allowed.join(', ')});
  if(!['status','connect','callback','activities','revoke'].includes(path))return json({error:'not_found'},404);
  if(path==='revoke'&&request.headers.get('Origin')!==url.origin)return json({error:'invalid_origin',message:'This request must originate from Stride.'},403);
  if(!config.configured){
   if(path==='revoke')return json({configured:false,connected:false,providerRevoked:false,message:'Local session cleared. The server is not configured to request provider revocation.',policy},200,{'Set-Cookie':clearCookie(SESSION_COOKIE)});
   const data={configured:false,connected:false,activityAccess:false,configurationMissing:config.missing,configurationMessage:'Strava API is not configured. Use local activity file import, or configure a Developer App securely on the server. Do not enter secrets in the browser or chat.',policy};return json(path==='status'?data:{...data,error:'strava_not_configured'},path==='status'?200:503);
  }
  if(url.protocol!=='https:')return json({error:'https_required',message:'Strava linking requires HTTPS.'},400);
  const callback=new URL('/api/strava/callback',url.origin).href;
  if(env.STRAVA_REDIRECT_URI&&env.STRAVA_REDIRECT_URI!==callback)return json({error:'redirect_configuration_mismatch',message:'The callback must match the HTTPS application address.'},503);
  if(path==='connect'){
   const state=random(),requested=['read',url.searchParams.get('private')==='1'?'activity:read_all':'activity:read'];
   const stateValue=await seal({state,requested,expires:now()+600,userId:identity(request)},env,url.origin,'state');
   const target=new URL(AUTH);target.search=new URLSearchParams({client_id:String(env.STRAVA_CLIENT_ID),redirect_uri:callback,response_type:'code',approval_prompt:'force',scope:requested.join(','),state});
   return redirect(target.href,[cookie(STATE_COOKIE,stateValue,600)]);
  }
  if(path==='callback'){
   let state;
   try{state=await open(cookies(request)[STATE_COOKIE]||'',env,url.origin,'state');if(state.expires<=now()||state.expires>now()+600||state.userId!==identity(request)||typeof url.searchParams.get('state')!=='string'||state.state!==url.searchParams.get('state'))throw Error('State mismatch');}catch{return redirect('/?strava=invalid-state',[clearCookie(STATE_COOKIE)]);}
   if(url.searchParams.has('error'))return redirect('/?strava=denied',[clearCookie(STATE_COOKIE)]);
   const code=url.searchParams.get('code');if(!code||code.length>1024)return redirect('/?strava=invalid-code',[clearCookie(STATE_COOKIE)]);
   try{
    const response=await provider(TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:String(env.STRAVA_CLIENT_ID),client_secret:env.STRAVA_CLIENT_SECRET,code,grant_type:'authorization_code',redirect_uri:callback})});
    if(!response.ok)throw Error('Provider exchange failed');const raw=await response.json();
    const granted=scopes(raw.scope||url.searchParams.get('scope')).filter(x=>state.requested.includes(x));
    const session={...tokenFields(raw,now()),athlete:athleteInfo(raw.athlete),scopes:granted,userId:identity(request)};
    return redirect('/?strava=connected',[clearCookie(STATE_COOKIE),await setSession(session,request,env)]);
   }catch{return redirect('/?strava=provider-error',[clearCookie(STATE_COOKIE)]);}
  }
  let session=await readSession(request,env);
  if(path==='revoke'){
   let revoked=!session;
   if(session)try{const response=await provider(REVOKE,{method:'POST',headers:{Authorization:'Basic '+btoa(String(env.STRAVA_CLIENT_ID)+':'+env.STRAVA_CLIENT_SECRET),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:session.refreshToken,token_type_hint:'refresh_token'})});revoked=response.ok;}catch{}
   return json({connected:false,providerRevoked:revoked,message:revoked?'Local session cleared; Strava confirmed access revocation.':'Local session cleared, but Strava has not confirmed revocation. Check connected applications in your Strava account.',policy},200,{'Set-Cookie':clearCookie(SESSION_COOKIE)});
  }
  if(!session)return json({configured:true,connected:false,activityAccess:false,policy},path==='status'?200:401,{'Set-Cookie':clearCookie(SESSION_COOKIE)});
  try{
   session=await access(session,env);
   if(path==='status'){
    const response=await provider(API+'/athlete',{headers:{Authorization:'Bearer '+session.accessToken}});if(!response.ok)throw Object.assign(Error('Provider rejected session'),{providerStatus:response.status});session.athlete=athleteInfo(await response.json());
    return json(publicSession(session),200,{'Set-Cookie':await setSession(session,request,env)});
   }
   if(!hasActivityAccess(session))return json({error:'activity_scope_missing',message:'Your account is linked without activity-read access. Link again to view activities.',policy},403);
   const response=await provider(API+'/athlete/activities?per_page=20&page=1',{headers:{Authorization:'Bearer '+session.accessToken}});if(!response.ok)throw Object.assign(Error('Provider activity request failed'),{providerStatus:response.status});
   const raw=await response.json();if(!Array.isArray(raw))throw Error('Invalid activities');
   const activities=raw.slice(0,20).map(displayActivity);
   return json({activities,source:'strava',analysisAllowed:false,automaticPlanChangesAllowed:false,displayOnly:true},200,{'Set-Cookie':await setSession(session,request,env)});
  }catch(error){return failure(error);}
 };
}
export const handleStrava=createStravaHandler();
