import { test } from "node:test";
import assert from "node:assert/strict";
import { createGroupTransport, GroupTransportError } from "./group-transport.mjs";

function makeRig() {
  let seq = 0, revision = 0, signals = [], serial = 0;
  const members = new Map(), posts = [];
  const membersList = () => [...members.values()].map(({ seat, name, id }) => ({ seat, name, id }));
  const result = (b, status = 200) => ({ ok: status < 400, status, json: async () => b });
  const request = async (endpoint, opts) => {
    assert.equal(new URL(endpoint).pathname, "/v2/room");
    assert.equal(opts.credentials, "omit");
    assert.ok(!opts.signal.aborted);
    const msg = JSON.parse(opts.body);
    posts.push(msg);
    if (msg.op === "create" || msg.op === "join") {
      const seat = msg.op === "create" ? 0 : [1, 2, 3].find(seat => !members.has(seat));
      if (seat == null) return result({ error: "Group is full." }, 409);
      const member = { seat, name: msg.name, id: "test-id-" + ++serial, token: "secret-" + serial };
      members.set(seat, member);
      return result({ code: "AB234567", ...member, revision: ++revision, peers: membersList() });
    }
    const member = [...members.values()].find(m => m.token === msg.token);
    if (!member) return result({ error: "Room is gone." }, 404);
    if (msg.op === "status") return result({ revision, peers: membersList(), cursor: seq,
      signals: signals.filter(s => s.to === member.seat && s.seq > msg.after) });
    if (msg.op === "signal") {
      assert.ok(member.seat === 0 || msg.to === 0);
      if (msg.type === "offer") assert.equal(member.seat, 0);
      if (msg.type === "answer") assert.notEqual(member.seat, 0);
      if (members.get(msg.to)?.id !== msg.peerId) return result({ error: "Seat is empty." }, 409);
      signals.push({ seq: ++seq, to: msg.to, type: msg.type, from: member.seat, fromId: member.id, data: msg.data });
      return result({ ok: true });
    }
    if (msg.op === "leave") {
      members.delete(member.seat);
      signals = signals.filter(s => s.from !== member.seat && s.to !== member.seat);
      revision++;
      return result({ ok: true });
    }
    throw Error("Unexpected operation");
  };
  return { request, posts, members };
}

function fakeRTC() {
  const pcs = new Map();
  let next = 0;
  class Channel extends EventTarget {
    readyState = "connecting";
    ordered = true;
    bufferedAmount = 0;
    constructor(label) { super(); this.label = label; }
    send(data) { assert.equal(this.readyState, "open"); this.other.dispatchEvent(new MessageEvent("message", { data })); }
    open() { this.readyState = "open"; this.dispatchEvent(new Event("open")); }
    close() { this.readyState = "closed"; this.dispatchEvent(new Event("close")); }
  }
  class Peer extends EventTarget {
    connectionState = "new";
    candidates = [];
    constructor(options) { super(); this.options = options; this.id = String(++next); pcs.set(this.id, this); }
    createDataChannel(label) { return this.channel = new Channel(label); }
    description(type) { return { type, sdp: "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fixture-id:" + this.id }; }
    async createOffer() { return this.description("offer"); }
    async createAnswer() { return this.description("answer"); }
    async setLocalDescription(description) {
      this.localDescription = description;
      const event = new Event("icecandidate");
      event.candidate = { candidate: "candidate:" + this.id, sdpMid: "0" };
      this.dispatchEvent(event);
    }
    async setRemoteDescription(description) {
      this.remoteDescription = description;
      const other = pcs.get(description.sdp.split("a=fixture-id:").at(-1));
      if (description.type === "offer") {
        this.channel = new Channel(other.channel.label);
        const event = new Event("datachannel");
        event.channel = this.channel;
        this.dispatchEvent(event);
      } else {
        this.channel.other = other.channel;
        other.channel.other = this.channel;
        this.connectionState = other.connectionState = "connected";
        this.channel.open(); other.channel.open();
      }
    }
    async addIceCandidate(data) { assert.ok(this.remoteDescription, "ICE must wait for remote SDP"); this.candidates.push(data); }
    close() { this.connectionState = "closed"; }
  }
  return { Peer, pcs };
}

async function settle(peers, test) {
  for (let n = 0; n < 16; ++n) {
    await Promise.all(peers.map(transport => transport.poll()));
    if (test()) return;
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.ok(test(), "group didn't converge");
}

test("four seats negotiate isolated ordered host links, with ICE behind SDP and bound sender identity", async () => {
  const broker = makeRig(), rtc = fakeRTC();
  const errors = [], events = [], messages = [];
  const transport = label => createGroupTransport({ endpoint: "https://example.test/v2/room", fetch: broker.request,
    PeerConnection: rtc.Peer, autoPoll: false, onPeerState: (seat, state) => events.push([label, seat, state]),
    onData: (seat, payload) => messages.push([label, seat, payload]), onError: error => errors.push(error) });
  const host = transport("host"), one = transport("one"), two = transport("two"), three = transport("three"), fourth = transport("full");
  const peers = [host, one, two, three];
  try {
    assert.equal((await host.create("Host")).seat, 0);
    assert.deepEqual(await Promise.all([one.join(" ab234567 ", "One"), two.join("ab234567", "Two"), three.join("ab234567", "Three")]).then(rooms => rooms.map(room => room.seat)), [1, 2, 3]);
    await assert.rejects(() => fourth.join("AB234567", "Extra"), error => error instanceof GroupTransportError && error.status === 409);
    await settle(peers, () => host.getOpenSeats().length === 3 && rtc.pcs.size === 6 && [...rtc.pcs.values()].every(pc => pc.candidates.length));
    assert.deepEqual(host.getOpenSeats(), [1, 2, 3]);
    for (const guest of [one, two, three]) assert.deepEqual(guest.getOpenSeats(), [0]);
    assert.deepEqual(host.getState().peers.map(p => p.seat), [0, 1, 2, 3]);
    assert.equal(host.getState().token, undefined);
    assert.equal(two.send(3, { type: "not reachable" }), false);
    assert.ok(two.send(0, { from: 3, type: "ready" }));
    assert.ok(host.send(3, { type: "start" }));
    assert.deepEqual(messages, [["host", 2, { from: 3, type: "ready" }], ["three", 0, { type: "start" }]]);
    assert.ok(events.some(e => e.join(" ") === "host 3 open"));
    assert.deepEqual(errors, []);
    const firstOffer = broker.posts.findIndex(p => p.type === "offer");
    const firstIce = broker.posts.findIndex(p => p.type === "ice");
    assert.ok(firstOffer >= 0 && firstIce > firstOffer);
  } finally { await Promise.all([...peers, fourth].map(t => t.close())); }
});

test("reusing a seat with the same name replaces the prior channel; close aborts the session", async () => {
  const broker = makeRig(), rtc = fakeRTC(), state = [];
  const make = () => createGroupTransport({ fetch: broker.request, PeerConnection: rtc.Peer, autoPoll: false, onPeerState: (...a) => state.push(a) });
  const host = make(), old = make(), replacement = make();
  try {
    await host.create("Host"); await old.join("AB234567", "Same");
    await settle([host, old], () => host.getOpenSeats().includes(1));
    const initial = host.getState().peers[1].id;
    await old.close();
    assert.equal(old.getState(), null);
    assert.equal(old.send(0, "data"), false);
    await replacement.join("AB234567", "Same");
    await settle([host, replacement], () => replacement.getOpenSeats().includes(0));
    assert.notEqual(initial, host.getState().peers[1].id);
    assert.ok(state.some(([seat, status]) => seat === 1 && status === "closed"));
    assert.ok(state.filter(([seat, status]) => seat === 1 && status === "open").length === 2);
    assert.equal(broker.posts.filter(p => p.op === "leave").length, 1);
    broker.members.delete(1);
    await assert.rejects(() => replacement.poll(), e => e.status === 404);
    assert.equal(replacement.getState(), null);
  } finally { await Promise.all([host, old, replacement].map(t => t.close())); }
});

test("v1, insecure remote endpoints, and URL credentials are rejected", () => {
  for (const endpoint of ["/v1/room", "http://example.test/v2/room", "https://name:secret@example.test/v2/room"]) {
    assert.throws(() => createGroupTransport({ endpoint, fetch() {}, PeerConnection() {} }), /version 2/);
  }
});

test("real Worker schema accepts the transport and delivers three independently routed links", async () => {
  const { default: worker } = await import("../server/worker.mjs");
  const { memoryBinding } = await import("../server/memory-worker.mjs");
  const rtc = fakeRTC(), env = { ROOMS: memoryBinding() }, arrivals = [], errors = [];
  const make = () => createGroupTransport({ fetch: (url, opts) => worker.fetch(new Request(url, opts), env),
    PeerConnection: rtc.Peer, autoPoll: false, onData: (...data) => arrivals.push(data), onError: error => errors.push(error) });
  const host = make(), guests = [make(), make(), make()];
  try {
    const room = await host.create("Host");
    assert.match(room.code, /^[2-9A-HJ-NP-Z]{8}$/);
    await Promise.all(guests.map((transport, i) => transport.join(room.code, "Guest " + i)));
    await settle([host, ...guests], () => host.getOpenSeats().length === 3 && rtc.pcs.size === 6 && [...rtc.pcs.values()].every(pc => pc.candidates.length));
    for (const seat of host.getOpenSeats()) assert.equal(host.send(seat, { type: "roster" }), true);
    assert.deepEqual(arrivals, [[0, { type: "roster" }], [0, { type: "roster" }], [0, { type: "roster" }]]);
    assert.deepEqual(errors, []);
  } finally { await Promise.all(guests.map(t => t.close())); await host.close(); }
});

test("close aborts a pending poll and still sends a best-effort leave", async () => {
  const broker = makeRig();
  let activeSignal, left = false;
  const t = createGroupTransport({ fetch: async (url, opts) => {
    const { op } = JSON.parse(opts.body);
    if (op === "status") {
      activeSignal = opts.signal;
      return new Promise((resolve, reject) => opts.signal.addEventListener("abort", () => reject(opts.signal.reason), { once: true }));
    }
    if (op === "leave") left = true;
    return broker.request(url, opts);
  }, PeerConnection: fakeRTC().Peer, autoPoll: false });
  await t.create("Host");
  const poll = t.poll();
  const rejected = assert.rejects(poll, error => error.name === "AbortError");
  await t.close();
  await rejected;
  assert.equal(activeSignal.aborted, true);
  assert.equal(left, true);
});
