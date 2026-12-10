// Frozen copy of WuffBeat's existing room relay/signal client. Transport parity, not a new server.
// src/multiplayer-relay.js
var protocol = "wuffbeat-relay-v1";
var encoder3 = new TextEncoder();
var decoder3 = new TextDecoder("utf-8", { fatal: true });
var MAX_SEND = 512 * 1024;
var other = (role) => role === "host" ? "guest" : "host";
function nonce(counter) {
  const bytes3 = new Uint8Array(12);
  new DataView(bytes3.buffer).setBigUint64(4, counter);
  return bytes3;
}
async function makeRelayCrypto(code2, role) {
  const subtle = crypto.subtle;
  const local = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const keyBytes = new Uint8Array(await subtle.exportKey("raw", local.publicKey));
  const ownHello = "k:" + btoa(String.fromCharCode(...keyBytes));
  let outKey, inKey, sent = 0n, received = 0n;
  return {
    ownHello,
    async accept(hello) {
      if (inKey || typeof hello !== "string" || !/^k:[A-Za-z0-9+/]{87}=$/.test(hello)) throw Error("Invalid relay handshake.");
      const raw = Uint8Array.from(atob(hello.slice(2)), (c) => c.charCodeAt(0));
      const remote = await subtle.importKey("raw", raw, { name: "ECDH", namedCurve: "P-256" }, false, []);
      const shared = await subtle.deriveBits({ name: "ECDH", public: remote }, local.privateKey, 256);
      const material = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
      const keyFor = (side, usage) => subtle.deriveKey({
        name: "HKDF",
        hash: "SHA-256",
        salt: encoder3.encode(code2),
        info: encoder3.encode(protocol + ":" + side)
      }, material, { name: "AES-GCM", length: 256 }, false, [usage]);
      [outKey, inKey] = await Promise.all([keyFor(role, "encrypt"), keyFor(other(role), "decrypt")]);
    },
    async encrypt(payload) {
      if (!outKey) throw Error("Relay handshake incomplete.");
      const bytes3 = typeof payload === "string" ? encoder3.encode(payload) : new Uint8Array(payload);
      const framed = new Uint8Array(bytes3.length + 1);
      framed[0] = typeof payload === "string" ? 1 : 2;
      framed.set(bytes3, 1);
      return subtle.encrypt({ name: "AES-GCM", iv: nonce(sent++) }, outKey, framed);
    },
    async decrypt(frame2) {
      if (!inKey || !(frame2 instanceof ArrayBuffer)) throw Error("Invalid relay frame.");
      const bytes3 = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce(received++) }, inKey, frame2));
      if (bytes3[0] === 1) return decoder3.decode(bytes3.subarray(1));
      if (bytes3[0] === 2) return bytes3.slice(1).buffer;
      throw Error("Invalid relay payload.");
    }
  };
}
function createEncryptedRoomRelay(endpoint, { code: code2, token, role, Socket = WebSocket }) {
  const url2 = new URL(endpoint, location.href);
  url2.protocol = url2.protocol === "https:" ? "wss:" : "ws:";
  url2.pathname = "/v1/relay";
  url2.search = "";
  url2.searchParams.set("code", code2);
  const events = new EventTarget();
  const socket = new Socket(url2, [protocol, "r." + token]);
  socket.binaryType = "arraybuffer";
  const cryptoReady = makeRelayCrypto(code2, role);
  let phase = "connecting", hello = false, queued = 0, sendChain = Promise.resolve(), receiveChain = Promise.resolve(), monitor = 0, lastAmount = 0;
  const fail = () => {
    if (phase === "closed") return;
    phase = "closed";
    clearInterval(monitor);
    clearTimeout(timeout);
    socket.close();
    events.dispatchEvent(new Event("close"));
  };
  const timeout = setTimeout(fail, 15e3);
  socket.addEventListener("close", fail);
  socket.addEventListener("error", fail);
  socket.addEventListener("message", (event) => {
    receiveChain = receiveChain.then(async () => {
      if (phase === "closed") return;
      const box2 = await cryptoReady;
      if (event.data === "paired" && !hello) {
        hello = true;
        socket.send(box2.ownHello);
        return;
      }
      if (typeof event.data === "string" && hello && phase === "connecting") {
        await box2.accept(event.data);
        if (phase === "closed") return;
        phase = "open";
        clearTimeout(timeout);
        events.dispatchEvent(new Event("open"));
        return;
      }
      if (phase !== "open") throw Error("Relay not ready.");
      const data = await box2.decrypt(event.data);
      if (phase === "open") events.dispatchEvent(new MessageEvent("message", { data }));
    }).catch(fail);
  });
  const relay = {
    get readyState() {
      return phase;
    },
    get bufferedAmount() {
      return queued + socket.bufferedAmount;
    },
    bufferedAmountLowThreshold: 0,
    addEventListener: (...args) => events.addEventListener(...args),
    removeEventListener: (...args) => events.removeEventListener(...args),
    close: fail,
    send(data) {
      if (phase !== "open") throw Error("Relay not connected.");
      const length = (typeof data === "string" ? encoder3.encode(data).byteLength : data.byteLength) + 17;
      if (relay.bufferedAmount + length > MAX_SEND) {
        fail();
        throw Error("Relay queue limit reached.");
      }
      queued += length;
      lastAmount = relay.bufferedAmount;
      if (!monitor) monitor = setInterval(() => {
        const amount = relay.bufferedAmount;
        if (lastAmount > relay.bufferedAmountLowThreshold && amount <= relay.bufferedAmountLowThreshold) events.dispatchEvent(new Event("bufferedamountlow"));
        lastAmount = amount;
        if (!amount) {
          clearInterval(monitor);
          monitor = 0;
        }
      }, 35);
      sendChain = sendChain.then(async () => {
        if (phase !== "open") return;
        const frame2 = await (await cryptoReady).encrypt(data);
        if (phase === "open") socket.send(frame2);
      }).catch(fail).finally(() => {
        queued -= length;
      });
    }
  };
  return relay;
}

// src/multiplayer-signal-client.js
var CODE = /^[A-HJ-NP-Z2-9]{6}$/;
function normalizeInviteCode(value) {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (!CODE.test(normalized)) throw Error("Enter the six-character invite code.");
  return normalized;
}
function makeRoomSignal(endpoint, request3 = fetch) {
  if (!endpoint) return null;
  const url2 = new URL(endpoint, location.href);
  if (url2.protocol !== "https:" && !(url2.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url2.hostname))) return null;
  return async (op, data = {}, signal) => {
    const opts = {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      credentials: "omit",
      body: JSON.stringify({ op, ...data }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8e3)]) : AbortSignal.timeout(8e3)
    };
    const res = await request3(url2, opts);
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(typeof payload.error === "string" ? payload.error : "Cannot reach the room service.");
    return payload;
  };
}

// src/multiplayer-peer.js
var CODE_LIMIT = 48 * 1024;
function decodeRoomCode(code2, type) {
  if (typeof code2 !== "string" || code2.length > CODE_LIMIT) throw Error("This room code is too large.");
  let value;
  try {
    value = JSON.parse(code2);
  } catch {
    throw Error("Paste a complete room code.");
  }
  if (value?.v !== 1 || value.type !== type || typeof value.sdp !== "string" || !value.sdp.startsWith("v=0") || value.sdp.match(/^m=/gm)?.length !== 1 || !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(value.sdp)) throw Error(`Paste a valid ${type === "offer" ? "host invite" : "guest answer"}.`);
  return { type, sdp: value.sdp };
}
export {createEncryptedRoomRelay,makeRoomSignal,decodeRoomCode};
