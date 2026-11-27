export function serveStatic(request,assets){
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
 let pathname;try{pathname=decodeURIComponent(new URL(request.url).pathname);}catch{return new Response('Bad request',{status:400});}
 if(pathname==='/'||pathname==='')pathname='/index.html';
 const asset=assets[pathname];if(!asset)return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 const headers={'Content-Type':asset.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
 if(pathname==='/sw.js')headers['Service-Worker-Allowed']='/';
 const body=request.method==='HEAD'?null:Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0));
 return new Response(body,{headers});
}
