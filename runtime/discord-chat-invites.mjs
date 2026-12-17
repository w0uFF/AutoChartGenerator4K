const defaultBase = "https://wuffbeat.org/api/discord-invites";
const installUrl = "https://discord.com/oauth2/authorize?client_id=1583217492950646857&integration_type=1&scope=applications.commands";
const tokenKey = "wuffbeat-discord-chat-link-v1";
const invitePattern = /^[A-HJ-NP-Z2-9]{6}$/;
const pairingPattern = /^[A-F0-9]{12}$/;
const bearerPattern = /^[a-f0-9]{64}$/;

export function eligibleDiscordInvite({host, waiting, open, refreshing, codes}={}) {
  if (host!==true || waiting!==true || open!==true || refreshing || !Array.isArray(codes)) return null;
  return codes.find(code=>typeof code==="string"&&invitePattern.test(code))??null;
}

export function previewDiscordInvites(url) {
  try { return new URL(url).searchParams.get("preview")==="discord-invites"; } catch { return false; }
}

export function createDiscordInvitesClient({baseURL=defaultBase,request=fetch}={}) {
  async function send(path,{method="GET",token,body,keepalive=false,signal}={}){
    const headers={Accept:"application/json"};
    if(token)headers.Authorization="Bearer "+token;
    if(body!==undefined)headers["Content-Type"]="application/json";
    return request(baseURL.replace(/\/$/,"")+path,{method,headers,credentials:"omit",cache:"no-store",
      redirect:"error",referrerPolicy:"no-referrer",keepalive,signal:signal&&AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(8000)]):signal??AbortSignal.timeout(8000),body:body===undefined?undefined:JSON.stringify(body)});
  }
  async function read(response){if(!response.ok)throw Error("Discord invite service is unavailable.");return response.json();}
  return {
    async capabilities(){return (await read(await send("/capabilities"))).available===true;},
    async start(){
      const value=await read(await send("/pair/start",{method:"POST"}));
      if(!bearerPattern.test(value?.token??"")||!pairingPattern.test(value?.code??"")||
         !Number.isInteger(value?.expiresIn)||value.expiresIn<1||value.expiresIn>300)throw Error("Invalid pairing response.");
      return {token:value.token,code:value.code,expiresIn:value.expiresIn};
    },
    async status(token){
      const response=await send("/pair/status",{token});
      if(response.status===404||response.status===410)return "expired";
      const {status}=await read(response);
      if(!["pending","linked"].includes(status))throw Error("Invalid pairing status.");
      return status;
    },
    lobby(token,code,options={}){
      if(code!==null&&!invitePattern.test(code??""))throw Error("Invalid WuffBeat lobby code.");
      return send("/lobby",{...options,method:"POST",token,body:{code}});
    },
    unlink(token){return send("/unlink",{method:"POST",token});},
  };
}

export function mountDiscordChatInvites(root,{client=createDiscordInvitesClient(),win=root?.ownerDocument?.defaultView,
    storage,now=Date.now,interval=1000,enabled=previewDiscordInvites(win?.location?.href)}={}){
  if(!root||!enabled)return {setLobby(){},destroy(){}};
  const get=id=>root.querySelector("[data-discord-"+id+"]");
  const button=get("pair"), unlink=get("unlink"), install=get("install"), notice=get("notice"), codeBox=get("code");
  install.href=installUrl;
  let token="",pending=null,discovered=false,host=false,desired=null,lastCode=null,lastSent=-Infinity,nextPairPoll=0,nextRetry=0;
  let stopped=false, operation=false, posting=false, requestAbort=null, epoch=0,pageActive=true, waitingRerun=false;
  try { storage??=win.localStorage; const previous=storage.getItem(tokenKey); if(bearerPattern.test(previous??""))token=previous; } catch {}
  const say=value=>{if(notice.textContent!==value)notice.textContent=value;};
  function render(){
    root.hidden=!discovered||!host;
    button.hidden=Boolean(token)||Boolean(pending);
    button.disabled=operation||desired===null;
    unlink.hidden=!token;
    unlink.disabled=operation;
    codeBox.hidden=!pending;
    codeBox.textContent=pending?.code??"";
  }
  async function refreshPairing(){
    if(!pending||now()<nextPairPoll)return;
    const candidate=pending, requestEpoch=epoch;nextPairPoll=now()+2500;
    if(now()>=candidate.expiry){
      pending=null;say("Code expired. Get a new code and try again.");render();return;
    }
    try{
      const answer=await client.status(candidate.token);
      if(stopped||requestEpoch!==epoch||pending!==candidate)return;
      if(answer==="expired"){
        pending=null;say("Code expired. Get a new code and try again.");
      }else if(answer==="linked"){
        token=candidate.token;pending=null;
        try{storage?.setItem(tokenKey,token);}catch{}
        say("Discord linked. Right-click your friend again to send the invite.");
      }
    }catch{if(requestEpoch===epoch&&pending===candidate)say("Still waiting for Discord. Try again if the code expires.");}
    render();
  }
  async function publish(){
    if(!token||!pageActive)return;
    if(posting){waitingRerun=true;return;}
    if(desired===lastCode&&(desired===null||now()-lastSent<14000))return;
    if(now()<nextRetry&&desired!==null)return;
    posting=true;
    const code=desired, useToken=token, requestEpoch=epoch;
    requestAbort=new AbortController();
    try{
      const response=await client.lobby(useToken,code,{signal:requestAbort.signal});
      if(epoch!==requestEpoch||token!==useToken)return;
      if(response.status===401||response.status===404||response.status===410){
        token="";lastCode=null;
        try{storage?.removeItem(tokenKey);}catch{}
        say("This Discord link expired. Link Discord again.");render();return;
      }
      if(!response.ok)throw Error("Could not sync.");
      lastCode=code; lastSent=now(); nextRetry=0;
      say(code?"Ready in Discord: right-click your friend → Apps → Inviter sur WuffBeat.":"Discord is linked. The invite is available again when this lobby has a free seat.");
    }catch{
      if(epoch===requestEpoch){nextRetry=now()+4000;say("Could not sync this lobby with Discord. Retrying…");}
    }finally{
      posting=false;requestAbort=null;
      if(waitingRerun){waitingRerun=false;void publish();}
    }
  }
  async function tick(){
    if(stopped||!pageActive)return;
    if(host&&pending&&!operation){operation=true;try{await refreshPairing();}finally{operation=false;}}
    void publish();
  }
  button.addEventListener("click",async()=>{
    if(operation||!discovered||!host||desired===null||pending||token)return;
    operation=true;render();const requestEpoch=epoch;
    try{
      const result=await client.start();
      if(stopped||requestEpoch!==epoch||!host)return;
      pending={...result,expiry:now()+result.expiresIn*1000};nextPairPoll=now()+2000;
      say("In Discord, right-click your friend → Apps → Inviter sur WuffBeat, then enter this code.");
    }catch{if(requestEpoch===epoch)say("Could not get a Discord code. Try again.");}
    finally{operation=false;render();}
  });
  unlink.addEventListener("click",async()=>{
    if(operation||!token)return;
    operation=true;render();const useToken=token;
    try{
      const response=await client.unlink(useToken);
      if(!response.ok&&![401,404,410].includes(response.status))throw Error("Cannot unlink.");
      if(token!==useToken)return;
      ++epoch;requestAbort?.abort();token="";lastCode=null;pending=null;
      try{storage?.removeItem(tokenKey);}catch{}
      say("Discord unlinked from this browser.");
    }catch{say("Could not unlink Discord. Try again.");}
    finally{operation=false;render();}
  });
  function pagehide(){
    const registered=lastCode!==null||posting;
    pageActive=false;++epoch;requestAbort?.abort();pending=null;lastCode=null;lastSent=-Infinity;
    if(registered&&token)void client.lobby(token,null,{keepalive:true}).catch(()=>{});
  }
  function pageshow(){pageActive=true;nextRetry=0;void tick();}
  function setLobby(view){
    const nextHost=view?.host===true, nextCode=eligibleDiscordInvite(view);
    if(!nextHost&&host){pending=null;nextPairPoll=0;}
    const changed=nextHost!==host||nextCode!==desired;
    if(!changed)return;
    host=nextHost;desired=nextCode;
    if(!token&&!pending)say(desired?"Link Discord to invite a friend from the Discord Apps menu.":"Invite available when the lobby is waiting and has a free seat.");
    render();if(discovered)void tick();
  }
  // An ordinary WuffBeat visit never calls the Worker.
  void client.capabilities().then(value=>{if(!stopped){discovered=value;render();if(value)void tick();}}).catch(()=>{});
  const timer=win.setInterval(()=>{if(discovered)void tick();},interval);
  win.addEventListener("pagehide",pagehide);win.addEventListener("pageshow",pageshow);
  render();
  return {setLobby,destroy(){
    if(stopped)return;
    stopped=true;pagehide();
    win.clearInterval(timer);
    win.removeEventListener("pagehide",pagehide);win.removeEventListener("pageshow",pageshow);
    root.hidden=true;
  }};
}
