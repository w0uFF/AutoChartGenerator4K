const { createRequire }=require("node:module");
const { chromium }=require(process.env.PLAYWRIGHT_DIR??"playwright");
const { Miniflare }=createRequire(process.env.WUFFBEAT_TEST_DEPS??__filename)("miniflare");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const root=require("node:path").resolve(__dirname,"../..");
(async()=>{
 const mf=new Miniflare({modules:true,modulesRoot:__dirname,scriptPath:__dirname+"/worker.mjs",compatibilityDate:"2026-03-01",
  durableObjects:{ROOMS:{className:"WuffStableRoom",useSQLite:true}},bindings:{ALLOW_LOCAL_ORIGIN:"true",DEBUG_ROOM:process.env.DEBUG_ROOM?"true":"false"}});
 const backend=new URL("/v3/room",await mf.ready).href;
 const app=process.env.WUFFBEAT_TEST_APP??"http://127.0.0.1:8540";
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM??undefined,args:["--no-sandbox","--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessPermissionPrompt"]});
 const pages=[],errors=[];
 try{
  for(let i=0;i<3;i++){
   const p=await browser.newPage({viewport:{width:1280,height:840}});pages.push(p);
   p.setDefaultTimeout(25000);
   p.on("pageerror",error=>errors.push(String(error)));
   if(process.env.DEBUG_ROOM){p.on("console",m=>console.log("browser",m.text()));p.on("response",response=>{if(response.url().startsWith(backend))console.log("worker",response.status(),response.url());});}
   await p.route(u=>u.origin===app&&u.pathname==="/",async route=>{
    const content=(await fs.readFile(root+"/index.html","utf8")).replace('data-stable-room-endpoint=""','data-stable-room-endpoint="'+backend+'"');
    await route.fulfill({body:content,contentType:"text/html"});
   });
   await p.route(u=>u.hostname==="cdn.jsdelivr.net"&&u.pathname.includes("/build/"),async route=>{
    const src=new URL(route.request().url()), i=src.pathname.indexOf("/build/");
    const response=await fetch(app+"/node_modules/three"+src.pathname.slice(i));
    await route.fulfill({status:response.status,body:Buffer.from(await response.arrayBuffer()),headers:{"access-control-allow-origin":"*","content-type":"application/javascript"}});
   });
   await p.addInitScript(()=>{
    const Parent=window.WebSocket;
    window.__roomSockets=[];
    window.WebSocket=class extends Parent{constructor(url,protocols){super(url,protocols);if(String(url).includes("/v3/room/ws"))window.__roomSockets.push(this);}};
   });
  }
  const [host,guest,replacement]=pages;
  await host.goto(app+"/?view=multiplayer&preview=multiplayer",{waitUntil:"domcontentloaded"});
  await host.waitForFunction(()=>typeof document.getElementById("legacyCreateRoom").onclick==="function");
  await host.locator("#roomCreate").click();
  await host.locator("#groupBetaInvite").waitFor();
  const link=await host.locator("#groupBetaInvite").inputValue();
  assert.match(link,/#group=s-[0-9a-f]{24}$/);
  async function join(page,name){
   const testLink=new URL(link);testLink.searchParams.set("preview","multiplayer");
   await page.goto(testLink.href,{waitUntil:"domcontentloaded"});
   await page.locator("#groupBetaName").fill(name);
   await page.locator("#groupBetaJoinButton").click();
   await page.locator("#groupBetaRoom").waitFor();
   await page.locator("#groupBetaRoster li").nth(1).waitFor();
  }
  await join(guest,"Guest");
  await host.locator("#groupBetaRoster li").nth(1).waitFor();
  const audio=host.getByRole("button",{name:"Add Mon petit du matin to playlist",exact:true});
  await audio.click();await guest.locator("#groupSongQueue strong").filter({hasText:"Mon petit du matin"}).waitFor();
  async function drop(page){
   console.log("Drop starting",page===host?"host":"guest");
   await page.evaluate(()=>window.__roomSockets.at(-1).close(4003,"simulated network loss"));
   await page.locator("#roomReconnectButton").waitFor();
   await page.locator("#roomReconnectButton").click();
   await page.locator("#roomReconnectPanel").waitFor({state:"hidden"});
   await page.locator("#groupBetaRoom").waitFor();
  }
  await drop(guest);console.log("Guest recovered");
  await drop(host);console.log("Host recovered");
  assert.equal(await host.locator("#groupBetaInvite").inputValue(),link);
  await guest.locator("#groupSongQueue strong").filter({hasText:"Mon petit du matin"}).waitFor();
  host.on("dialog", dialog=>dialog.accept());
  await host.locator(".group-player-actions summary").first().click();
  await host.getByRole("button",{name:"Kick from lobby",exact:true}).click();
  await guest.getByText("The host removed you from the room.",{exact:true}).waitFor();console.log("Kick acknowledged");
  await join(replacement,"Replacement");
  await replacement.locator("#groupSongQueue strong").filter({hasText:"Mon petit du matin"}).waitFor();
  await host.locator(".group-player-actions summary").first().click();
  await host.getByRole("button",{name:"Ban from this room",exact:true}).click();
  await replacement.getByText("The host banned you from this room.",{exact:true}).waitFor();console.log("Ban acknowledged");
  await replacement.locator("#groupInviteInput").fill(link);
  await replacement.locator("#groupInviteInput").press("Enter");
  await replacement.locator("#groupBetaName").fill("Different nickname");
  await replacement.locator("#groupBetaJoinButton").click();
  await replacement.getByText("You are banned from this room.",{exact:true}).waitFor();
  await join(guest,"Guest returning after a kick");

  await host.locator("#groupBetaLeave").click();
  await guest.getByText("The host closed the room.",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("PASS browser: stable invite, encrypted playlist survives host/guest Reconnect, kicked seat reused, explicit close returns to Multiplayer");
 }catch(error){if(process.env.DEBUG_ROOM)for(const page of pages)console.error(await page.locator("#groupBetaStatus").textContent(),await page.locator("#groupExitStatus").textContent(),errors);throw error;}finally{await browser.close();await mf.dispose();}
})().catch(error=>{console.error(error);process.exit(1);});
