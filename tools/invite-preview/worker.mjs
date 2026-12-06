import template from "../../invite/index.html";
import {personalizeInvitePage} from "./metadata.mjs";
export default {
  async fetch(request) {
    const url=new URL(request.url);
    if(url.pathname!=="/invite/"&&url.pathname!=="/invite")return new Response("Not found",{status:404});
    if(request.method!=="GET"&&request.method!=="HEAD")return new Response("Method not allowed",{status:405,headers:{allow:"GET, HEAD"}});
    const page=personalizeInvitePage(template,url.searchParams.get("host"));
    return new Response(request.method==="HEAD"?null:page,{headers:{
      "content-type":"text/html; charset=utf-8",
      "cache-control":"private, no-store",
      "referrer-policy":"no-referrer",
      "x-content-type-options":"nosniff"
    }});
  }
};
