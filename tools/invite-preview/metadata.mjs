const defaultTitle = "Join a multiplayer lobby | WuffBeat";
const escapeHTML = text => text.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
export function personalizeInvitePage(template, raw) {
  const clean=[...String(raw??"").normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu,"").trim()].slice(0,24).join("");
  if(!clean)return template;
  const title=escapeHTML("Join "+clean+"’s lobby | WuffBeat");
  return template
    .replace("<title>"+defaultTitle+"</title>",()=>"<title>"+title+"</title>")
    .replace(/((?:property="og:title"|name="twitter:title") content=")[^"]*"/g,(_,attr)=>attr+title+'"');
}
