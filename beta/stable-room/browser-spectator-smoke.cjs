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
  await host.waitForFunction(()=>typeof document.getElementById("roomCreate").onclick==="function");
  await host.locator("#roomCreate").click();
  await host.locator("#groupBetaInvite").waitFor();
  const link=await host.locator("#groupBetaInvite").inputValue();
  assert.match(link,/#group=s-[0-9a-f]{24}$/);
  const audio=host.getByRole("button",{name:"Add Mon petit du matin to playlist",exact:true});
  await audio.click();
  const ready=host.locator("#groupBetaReady");
  await ready.click();
  await host.getByText("Waiting for players",{exact:true}).waitFor();
  assert.equal(await host.locator("#game").isHidden(),true);
  const testLink=new URL(link);testLink.searchParams.set("preview","multiplayer");
  await guest.goto(testLink.href,{waitUntil:"domcontentloaded"});
  await guest.locator("#groupBetaName").fill("Watcher");
  await guest.locator("#groupJoinSeatKind").selectOption("spectator");
  await guest.locator("#groupBetaJoinButton").click();
  await guest.locator("#groupBetaRoom").waitFor();
  await host.getByText("Spectators (1/2)",{exact:true}).waitFor();
  await host.locator("#groupBetaRoster").getByText("Spectating",{exact:true}).waitFor();
  assert.equal(await guest.locator("#groupBetaReady").isHidden(),true);
  await host.getByText("Start game",{exact:true}).click();
  await host.locator("#game").waitFor();console.log("host playfield");
  await guest.locator("#game[data-group-spectator] .wb-group-rail").waitFor();console.log("watch playfield");
  assert.equal(await guest.locator("#game .wb-group-rail").count(),1);
  assert.equal(await guest.locator('.wb-group-rail[data-group-local="true"]').count(),0);
  assert.equal(await guest.locator("#stageSlot").isHidden(),true);
  await guest.waitForFunction(()=>/^\d/.test(document.querySelector("#game .wb-group-rail [data-opponent-score]")?.textContent??""),null,{timeout:12000});
  await guest.keyboard.press("d");
  assert.deepEqual(errors,[]);
  console.log("PASS browser: alone cannot start, 1 player + 1 spectator starts, spectator sees remote gameplay with no own controls");
 }catch(error){console.error(error);if(process.env.DEBUG_ROOM)for(const page of pages)console.error(await page.locator("#groupBetaStatus").textContent(),await page.locator("#groupExitStatus").textContent(),errors);throw error;}finally{await browser.close();await mf.dispose();}
})().catch(error=>{console.error(error);process.exit(1);});
