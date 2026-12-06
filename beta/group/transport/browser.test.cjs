const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { Readable } = require("node:stream");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
(async () => {
  const { default: worker } = await import("../server/worker.mjs");
  const { memoryBinding } = await import("../server/memory-worker.mjs");
  const source = await readFile(path.join(__dirname, "group-transport.mjs"));
  const env = { ROOMS: memoryBinding() };
  let origin;
  const server = createServer(async (req, res) => {
    try {
      if (req.url === "/group-transport.mjs") {
        res.writeHead(200, { "content-type": "application/javascript" }).end(source);
        return;
      }
      if (req.url === "/") { res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>Group WebRTC test</title>"); return; }
      const body = ["GET", "HEAD"].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: "half" };
      const response = await worker.fetch(new Request(origin + req.url, { method: req.method, headers: req.headers, ...body }), env);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) Readable.fromWeb(response.body).pipe(res);
      else res.end();
    } catch { res.writeHead(500).end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  env.ALLOWED_ORIGINS = origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined,
    args: ["--no-sandbox", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
  try {
    async function client() {
      const page = await browser.newPage();
      await page.goto(origin);
      await page.evaluate(async () => {
        const { createGroupTransport } = await import("/group-transport.mjs");
        window.events = { received: [], errors: [], states: [] };
        window.pcs = [];
        class LoggedPeer extends RTCPeerConnection { constructor(config) { super(config); pcs.push(this); } }
        window.link = createGroupTransport({ PeerConnection: LoggedPeer, pollMs: 120, onData: (...event) => events.received.push(event),
          onError: (error, seat) => events.errors.push([error.message, seat]), onPeerState: (...event) => events.states.push(event) });
      });
      return page;
    }
    const host = await client(), guests = await Promise.all([client(), client(), client()]);
    const { code } = await host.evaluate(() => link.create("Host"));
    const options = [["A", guests[0]], ["B", guests[1]], ["C", guests[2]]];
    for (const [name, guest] of options) await guest.evaluate(([code, name]) => link.join(code, name), [code, name]);
    try { await host.waitForFunction(() => link.getOpenSeats().length === 3, null, { timeout: 10000 }); } catch (e) { console.dir(await Promise.all([host,...guests].map(p=>p.evaluate(async()=>({events, open:link.getOpenSeats(), states: await Promise.all(pcs.map(async pc => [pc.connectionState, pc.iceGatheringState, pc.signalingState, [...(await pc.getStats()).values()].filter(s=>s.type.includes("candidate")).map(s=>[s.type,s.candidateType,s.state,s.protocol])]))})))),{depth:10}); throw e; }
    for (const guest of guests) await guest.waitForFunction(() => link.getOpenSeats().join() === "0", null, { timeout: 10000 });
    for (const [i, guest] of guests.entries()) {
      assert.equal(await guest.evaluate(value => link.send(0, { type: "ready", value }), i + 1), true);
    }
    await host.waitForFunction(() => events.received.length === 3);
    const received = await host.evaluate(() => events.received.sort((a, b) => a[0] - b[0]));
    assert.deepEqual(received.map(([seat, value]) => [seat, value.value]), [[1, 1], [2, 2], [3, 3]]);
    const leftId = await host.evaluate(() => link.getState().peers.find(p => p.seat === 2).id);
    await guests[1].evaluate(() => link.close());
    await host.waitForFunction(() => !link.getOpenSeats().includes(2));
    const replacement = await client();
    await replacement.evaluate(code => link.join(code, "B"), code);
    await host.waitForFunction(() => link.getOpenSeats().join() === "1,2,3", null, { timeout: 10000 });
    assert.notEqual(await host.evaluate(() => link.getState().peers.find(p => p.seat === 2).id), leftId);
    for (const page of [host, guests[0], guests[2], replacement]) assert.deepEqual(await page.evaluate(() => events.errors), []);
    await Promise.all([guests[0], guests[2], replacement].map(p => p.evaluate(() => link.close())));
    await host.evaluate(() => link.close());
    console.log("PASS real Chromium RTC data channels: four contexts, actual v2 Worker logic, ordered messages, and seat reuse");
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(err => { console.error(err); process.exitCode = 1; });
