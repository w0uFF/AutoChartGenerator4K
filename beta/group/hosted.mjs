import worker, {WuffRoomV2} from "./server/worker.mjs";
export {WuffRoomV2};
const DOMAIN="beta.wuffbeat.org";
const TEST_PATH="/?group-beta=1";
const COOKIE="__Host-wuff_group_invite";
function sameToken(a,b){
  if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length||!/^[a-zA-Z0-9_-]{32,64}$/.test(b))return false;
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function privateResponse(body,{status=200,headers={}}={}){
  return new Response(body,{status,headers:{
    "cache-control":"private, no-store","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow","content-type":"text/plain; charset=utf-8",...headers
  }});
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.protocol!=="https:"||url.hostname!==DOMAIN)return privateResponse("Not found.",{status:404});
    const key=env.GROUP_INVITE_KEY;
    if(!/^[a-zA-Z0-9_-]{32,64}$/.test(key||""))return privateResponse("The test invite is not configured.",{status:503});
    if(request.method==="GET"&&url.pathname==="/"&&sameToken(url.searchParams.get("test-invite"),key)){
      return privateResponse(null,{status:303,headers:{location:TEST_PATH,"set-cookie":COOKIE+"="+key+"; Path=/; Secure; HttpOnly; SameSite=Lax"}});
    }
    const invite=(request.headers.get("cookie")||"").split(";").map(t=>t.trim()).find(t=>t.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
    if(!sameToken(invite,key))return privateResponse("Ouvre le lien d’invitation complet au test WuffBeat.",{status:403});
    if(url.pathname==="/v2/room")return worker.fetch(request,env);
    if(request.method!=="GET"&&request.method!=="HEAD")return privateResponse("Method not allowed.",{status:405});
    if(url.pathname==="/"&&!url.searchParams.has("group-beta")){
      return privateResponse(null,{status:302,headers:{location:TEST_PATH}});
    }
    const result=await env.ASSETS.fetch(request);
    const headers=new Headers(result.headers);
    headers.set("cache-control","private, no-store");
    headers.set("referrer-policy","no-referrer");
    headers.set("x-robots-tag","noindex, nofollow");
    return new Response(result.body,{status:result.status,headers});
  }
};
