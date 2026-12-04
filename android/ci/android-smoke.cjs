const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

const temp = process.env.RUNNER_TEMP || '/tmp';
const game = 'https://w0uff.github.io/AutoChartGenerator4K/';
const fixture = path.join(__dirname, 'Alpha-Import.pfmap');
const adb = (...args) => execFileSync('adb', args, {encoding:'utf8',timeout:45000}).trim();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(run, desc, ms = 30000) {
  const end = Date.now()+ms;
  let message = '';
  while(Date.now()<end) {
    try {const value=await run(); if(value) return value;}
    catch(error) {message=error.message;}
    await delay(350);
  }
  throw Error('Timed out: '+desc+(message?' ('+message+')':''));
}

async function android() {
  const process = await waitFor(()=>adb('shell','pidof','io.wuffbeat.mobile.alpha'), 'app process');
  adb('forward','tcp:9223','localabstract:webview_devtools_remote_'+process);
  const target = await waitFor(async()=>{
    const targets=await (await fetch('http://127.0.0.1:9223/json')).json();
    return targets.find(page=>page.url.startsWith(game));
  }, 'WebView page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const events=[];
  let serial=0;
  const pending=new Map();
  ws.addEventListener('message',ev=>{
    const data=JSON.parse(ev.data);
    if(data.error && pending.has(data.id)) pending.get(data.id).reject(Error(data.error.message));
    else if(pending.has(data.id)) pending.get(data.id).resolve(data.result);
    else if(data.method) events.push(data);
  });
  await new Promise((resolve,reject)=>{
    ws.addEventListener('open',resolve,{once:true});
    ws.addEventListener('error',reject,{once:true});
  });
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++serial;
    const finish=(fn,value)=>{pending.delete(id);clearTimeout(timer);fn(value);};
    const timer=setTimeout(()=>finish(reject,Error(method+' timed out')),15000);
    pending.set(id,{resolve:value=>finish(resolve,value),reject:value=>finish(reject,value)});
    ws.send(JSON.stringify({id,method,params}));
  });
  const evalJs=async expression=>{
    const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
  };
  const lookup=s=>`document.querySelector(${JSON.stringify(s)})`;
  const visible=s=>evalJs(`(()=>{const n=${lookup(s)};return !!(n&&!n.disabled&&n.getClientRects().length)})()`);
  const text=s=>evalJs(`${lookup(s)}?.textContent?.trim()||''`);
  async function click(s) {
    await waitFor(()=>visible(s),s+' visible and enabled');
    await evalJs(`(()=>{const n=${lookup(s)}; n.click(); return true})()`);
    console.log('Native room control:',s);
  }
  async function tap(s) {
    await waitFor(()=>visible(s),s+' visible and enabled');
    const {x,y}=await evalJs(`(()=>{const n=${lookup(s)}; n.scrollIntoView({block:'center',behavior:'instant'}); const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:0}]});
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  const input=(s,v)=>evalJs(`(()=>{const n=${lookup(s)}; n.value=${JSON.stringify(v)}; n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));return n.value;})()`);
  return {call,evalJs,visible,text,tap,click,input,close:()=>ws.close(),events};
}

function uiDump() {
  adb('shell','uiautomator','dump','/sdcard/wuffbeat-ui.xml');
  return adb('shell','cat','/sdcard/wuffbeat-ui.xml');
}
function tapNode(xml, matcher) {
  for(const node of xml.matchAll(/<node\b[^>]+>/g)) {
    if(!matcher.test(node[0])) continue;
    const m=node[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if(!m) continue;
    adb('shell','input','tap',String(Math.floor((+m[1]+ +m[3])/2)),String(Math.floor((+m[2]+ +m[4])/2)));
    return true;
  }
  return false;
}
async function fixturePicker(device) {
  await device.tap('#nav [data-tab="free"]');
  await device.tap('#import');
  await device.tap('#pickMapImport');
  await device.tap('#chooseOsuPackage');
  await waitFor(()=>/documentsui/i.test(adb('shell','dumpsys','activity','activities').split('\n').filter(line=>/ResumedActivity|mResumedActivity/.test(line)).join(' ')), 'Android DocumentsUI opened');
  let xml=await waitFor(()=>{const data=uiDump();return /<hierarchy/.test(data)&&data;},'stable Android DocumentsUI hierarchy',50000);
  if(!tapNode(xml,/text="Alpha-Import(?:\.pfmap)?"/i)) {
    assert(tapNode(xml,/content-desc="Show roots"/i),'system picker sidebar available');
    xml=await waitFor(()=>{const data=uiDump();return /text="Downloads"/.test(data)&&data;},'Downloads sidebar');
    assert(tapNode(xml,/text="Downloads"/), 'Downloads selected');
    xml = await waitFor(()=>{const data=uiDump();return /text="Alpha-Import/.test(data)&&data;},'fixture in Downloads');
    assert(tapNode(xml,/text="Alpha-Import(?:\.pfmap)?"/i),'fixture selected from the device picker');
  }
  // With multi-select DocumentsUI can select a file without returning until Open is pressed.
  await delay(700);
  if(/documentsui/i.test(adb('shell','dumpsys','activity','activities').split('\n').filter(line=>/ResumedActivity|mResumedActivity/.test(line)).join(' '))) {
    const confirm=await waitFor(()=>{const data=uiDump();return /<hierarchy/.test(data)&&data;},'stable picker confirmation',20000);
    tapNode(confirm,/text="Open"|resource-id="[^"]+action_menu_select"/i);
  }
  await waitFor(()=>device.evalJs('document.body.innerText.includes("Android Alpha Fixture")'), 'imported map appears in the native game',45000);
  console.log('PASS: Android system picker imported the test chart into the native game.');
}

async function duel(device) {
  const browser = await chromium.launch({channel:'chrome', args:['--no-sandbox','--disable-gpu','--renderer-process-limit=2'],headless:true});
  try {
    const host=await browser.newPage();
    await host.goto(game+'?android-ci=609', {waitUntil:'domcontentloaded'});
    await host.locator('#landingMultiplayer').click();
    await host.locator('#roomCreate').click();
    const code = await waitFor(async()=>{const code=await host.locator('#roomCodeDisplay').inputValue();return /^[A-HJ-NP-Z2-9]{6}$/.test(code)&&code;},'six-digit room code',35000);
    if(await device.visible('#modalDismiss')) await device.click('#modalDismiss');
    await device.click('#nav .multiplayer-nav');
    await device.click('#roomJoin');
    assert.equal(await device.input('#roomCodeInput',code),code);
    await device.evalJs('document.querySelector("#roomCodeInput").blur(); true');
    await delay(350);
    await device.evalJs('document.querySelector("#roomUseCode").click(); true');
    await waitFor(async()=>{
      const status = await device.text('#roomStatus');
      if(!/^Enter the six-character/.test(status) && !/Waiting for the host/.test(status)) {
        console.log('Native room status after join:',status);
      }
      return /Waiting for the host/.test(status);
    },'native app submitted the room join request',17000);
    console.log('PASS: native app submitted the room join request to the live service.');
    await host.locator('#roomApprove').click({timeout:45000});
    await host.locator('#roomTrackShare:visible').waitFor({timeout:70000});
    const route = await waitFor(async()=>{let s=await device.text('#roomStatus');return /^Connected/.test(s)&&s;},'native WebView room connects',70000);
    await waitFor(async()=>await host.locator('#roomPlayerRemote [data-platform-icon]').getAttribute('aria-label')==='Android','host received native Android identity');
    await host.locator('#roomPackDetails summary').click();
    await host.locator('#roomTrackFile').setInputFiles(fixture);
    await host.locator('#roomSendPack').click();
    await device.click('#roomAcceptTrack');
    await waitFor(()=>device.evalJs('!document.querySelector("#roomMatch").hidden'), 'native guest received the test map',60000);
    await device.click('#roomReady');
    await host.locator('#roomReady').click();
    await host.locator('#roomStart').click();
    await host.locator('#game:visible').waitFor({timeout:45000});
    await waitFor(()=>device.evalJs('!document.querySelector("#game").hidden'), 'native game started',45000);
    await host.locator('#onlineOpponentScore').filter({hasText:/Draw|You win|Opponent wins/}).waitFor({timeout:45000});
    await waitFor(async()=>/Draw|You win|Opponent wins/.test(await device.text('#onlineOpponentScore')), 'native and browser final results',45000);
    await host.locator('#back').click();
    await host.locator('#roomLeave').click();
    console.log('PASS: real browser-to-native room, map transfer, synchronized start, results; '+route);
  } finally {await browser.close();}
}

(async()=>{
  let device;
  try {
    device=await android();
    await waitFor(()=>device.visible('#landingFree'),'native game loads');
    const proof=await device.evalJs(`(async()=>({mobile:navigator.userAgent.includes("WuffBeatNative/"),
      secure:isSecureContext, bundle:(await fetch("style.css",{cache:"no-store"})).headers.get("X-WuffBeat-Bundled"),
      tracks:document.querySelectorAll("script[src]").length}))()`);
    assert(proof.mobile&&proof.secure&&proof.bundle==='1'&&proof.tracks>=1,JSON.stringify(proof));
    console.log('PASS: APK-loaded game bundle in trusted HTTPS context.');
    let pickerError;
    try {
      await fixturePicker(device);
    } catch (error) {
      pickerError=error;
      console.error('Native document picker check failed:',error);
      adb('shell','am','start','-n','io.wuffbeat.mobile.alpha/io.wuffbeat.mobile.MainActivity');
    }
    device.close();
    device=await android();
    await duel(device);
    if(pickerError) throw pickerError;
  } catch(error) {
    try {await fs.writeFile(path.join(temp,'wuffbeat-failure.xml'),uiDump());} catch {}
    console.error(error);
    if(device) console.error(await device.text('#roomStatus').catch(()=>'?'));
    process.exitCode=1;
  } finally {
    try {execFileSync('adb',['exec-out','screencap','-p'],{timeout:10000,stdio:['ignore',require('node:fs').openSync(path.join(temp,'wuffbeat-android.png'),'w'),'ignore']});} catch {}
    device?.close();
  }
})();
