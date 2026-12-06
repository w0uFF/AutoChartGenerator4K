import assert from "node:assert/strict";
import test from "node:test";
import worker from "./worker.mjs";
import { LEASE_MS } from "./room-limits.mjs";
import { memoryBinding } from "./memory-worker.mjs";

const url = "https://wuffbeat-alpha.example/v2/room";
function harness() {
  const rooms = memoryBinding();
  const env = { ROOMS: rooms };
  const fetch = async (body, options = {}) => {
    const response = await worker.fetch(new Request(options.url ?? url, {
      method: options.method ?? "POST",
      headers: { "content-type": options.contentType ?? "application/json", ...options.headers },
      ...(!options.method || options.method === "POST" ? { body: options.raw ?? JSON.stringify(body) } : {})
    }), env);
    const data = response.status === 204 ? null : await response.json();
    return { status: response.status, data, headers: response.headers };
  };
  const create = async () => (await fetch({ op: "create", name: "Host" })).data;
  const join = async (room, name) => fetch({ op: "join", code: room.code, name });
  const auth = (member, op, extra = {}) => fetch({ op, code: member.code, token: member.token, ...extra });
  const signal = (member, peer, type, data, extra = {}) => auth(member, "signal", {
    to: peer.seat, peerId: peer.id, type, data, ...extra
  });
  return { rooms, fetch, create, join, auth, signal };
}

function description(type) {
  return { type, sdp: "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=mid:0\r\n" };
}

test("allocates four stable seats and rejects simultaneous extra joins", async () => {
  const { rooms, create, join, auth } = harness();
  const host = await create();
  assert.match(host.code, /^[2-9A-HJ-NP-Z]{8}$/);
  assert.match(host.token, /^[a-f0-9]{64}$/);
  assert.equal(host.seat, 0);
  const attempts = await Promise.all(Array.from({ length: 8 }, (_, i) => join(host, `P${i}`)));
  const guests = attempts.filter(result => result.status === 200).map(result => result.data);
  assert.deepEqual(guests.map(member => member.seat).sort(), [1, 2, 3]);
  assert.equal(attempts.filter(result => result.status === 409 && result.data.error === "room_full").length, 5);
  const status = (await auth(host, "status")).data;
  assert.equal(status.peers.length, 4);
  assert.equal(new Set(status.peers.map(member => member.id)).size, 4);
  assert.equal(status.revision, 4);
  assert.equal(status.peers.some(member => "token" in member || "tokenHash" in member), false);
  const saved = await rooms.context(host.code).storage.get("room");
  assert.notEqual(saved.players[0].tokenHash, host.token);
  assert.ok(!JSON.stringify(saved).includes(host.token));
});
test("status reconnects the original seat; leave rotates reused seat identity", async () => {
  const { create, join, auth, signal } = harness();
  const host = await create(), guest = (await join(host, "Guest")).data;
  assert.equal((await signal(host, guest, "offer", description("offer"))).status, 200);
  const resumed = (await auth(guest, "status", { after: guest.cursor })).data;
  assert.equal(resumed.seat, guest.seat);
  assert.equal(resumed.id, guest.id);
  assert.equal(resumed.signals.length, 1);
  assert.equal((await auth(guest, "leave")).status, 200);
  assert.equal((await auth(guest, "status")).status, 404);
  const replacement = (await join(host, "Replacement")).data;
  assert.equal(replacement.seat, guest.seat);
  assert.notEqual(replacement.id, guest.id);
  assert.deepEqual((await auth(replacement, "status")).data.signals, []);
  assert.equal((await signal(host, guest, "offer", description("offer"))).data.error, "peer_changed");
  assert.equal((await signal(host, replacement, "offer", description("offer"))).status, 200);
  await auth(host, "leave");
  assert.equal((await auth(replacement, "status")).status, 404);
  assert.equal((await join(host, "Other")).status, 404);
});
test("host offer and guest answer/ICE reach only the addressed pair and acknowledge safely", async () => {
  const { create, join, auth, signal } = harness();
  const host = await create(), g1 = (await join(host, "First")).data, g2 = (await join(host, "Second")).data;
  assert.equal((await signal(host, g2, "offer", description("offer"))).status, 200);
  assert.equal((await signal(host, g1, "offer", description("offer"))).status, 200);
  assert.deepEqual((await auth(g1, "status")).data.signals.map(s => [s.seq, s.from, s.fromId, s.type]), [[2, 0, host.id, "offer"]]);
  assert.deepEqual((await auth(g2, "status")).data.signals.map(s => s.seq), [1]);
  assert.equal((await auth(g1, "status")).data.signals.length, 1);
  assert.deepEqual((await auth(g1, "status", { after: 2 })).data.signals, []);
  assert.deepEqual((await auth(g1, "status", { after: 0 })).data.signals, []);
  assert.deepEqual((await auth(host, "status")).data.signals, []);
  assert.equal((await signal(g2, host, "answer", description("answer"), { from: 0 })).status, 200);
  assert.equal((await signal(g1, host, "ice", { candidate: "candidate:x 1 udp 1 127.0.0.1 9000 typ host", sdpMLineIndex: 0 })).status, 200);
  const inbox = (await auth(host, "status")).data;
  assert.deepEqual(inbox.signals.map(s => [s.from, s.fromId, s.type]), [[g2.seat, g2.id, "answer"], [g1.seat, g1.id, "ice"]]);
  assert.deepEqual((await auth(host, "status", { after: inbox.cursor })).data.signals, []);
});
test("outsiders, other rooms, guest-to-guest signaling, and incorrect offer roles are rejected", async () => {
  const { fetch, create, join, auth, signal } = harness();
  const host = await create(), g1 = (await join(host, "First")).data, g2 = (await join(host, "Second")).data;
  const stranger = await create();
  assert.equal((await fetch({ op: "status", code: host.code, token: stranger.token })).status, 404);
  assert.equal((await fetch({ op: "signal", code: host.code, to: g1.seat, peerId: g1.id, type: "offer", data: description("offer") })).status, 404);
  assert.equal((await auth(g1, "leave", { seat: host.seat, token: stranger.token })).status, 404);
  assert.equal((await signal(g1, g2, "ice", null)).status, 403);
  assert.equal((await signal(g1, host, "offer", description("offer"))).status, 403);
  assert.equal((await signal(host, g1, "answer", description("answer"))).status, 403);
  assert.equal((await signal(host, g1, "offer", { type: "offer", sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 0" })).status, 400);
  assert.equal((await signal(host, g1, "ice", { candidate: "bad" })).status, 400);
  assert.equal((await auth(host, "status", { after: 100 })).status, 400);
  assert.deepEqual((await auth(g1, "status")).data.signals, []);
});
test("prevents excessive signaling backlog and lets the receiver release capacity", async () => {
  const { create, join, auth, signal } = harness();
  const host = await create(), guest = (await join(host, "Guest")).data;
  for (let i = 0; i < 32; i++) assert.equal((await signal(host, guest, "ice", null)).status, 200);
  assert.equal((await signal(host, guest, "ice", null)).status, 429);
  const snapshot = (await auth(guest, "status")).data;
  assert.equal(snapshot.signals.length, 32);
  assert.equal((await auth(guest, "status", { after: snapshot.cursor })).status, 200);
  assert.equal((await signal(host, guest, "ice", null)).status, 200);
});
test("idle guest is evicted and host expiry clears stored rooms", async t => {
  const { rooms, create, join, auth } = harness();
  t.mock.method(Date, "now", () => 1_000_000);
  const host = await create(), g1 = (await join(host, "First")).data;
  t.mock.method(Date, "now", () => 1_000_000 + LEASE_MS - 1);
  assert.equal((await auth(host, "status")).status, 200);
  t.mock.method(Date, "now", () => 1_000_000 + LEASE_MS);
  await rooms.alarms();
  assert.equal((await auth(g1, "status")).status, 404);
  assert.equal((await auth(host, "status")).data.peers.length, 1);
  t.mock.method(Date, "now", () => 1_000_000 + 2 * LEASE_MS);
  await rooms.alarms();
  assert.equal(await rooms.context(host.code), undefined);
  assert.equal((await join(host, "Other")).status, 404);
});
test("enforces explicit browser origins, paths, methods, and body limits", async () => {
  const { fetch } = harness();
  const cors = await fetch(null, { method: "OPTIONS", headers: { origin: "https://wuffbeat.org" } });
  assert.equal(cors.status, 204);
  assert.equal(cors.headers.get("access-control-allow-origin"), "https://wuffbeat.org");
  const wrongOrigin = await fetch({ op: "create" }, { headers: { origin: "https://other.invalid" } });
  assert.equal(wrongOrigin.status, 403);
  assert.equal(wrongOrigin.headers.get("access-control-allow-origin"), null);
  assert.equal((await fetch({ op: "create" }, { url: "https://host.invalid/v1/room" })).status, 404);
  assert.equal((await fetch(null, { method: "GET" })).status, 405);
  assert.equal((await fetch(null, { contentType: "text/plain", raw: "abc" })).status, 415);
  assert.equal((await fetch(null, { raw: "{" })).status, 400);
  assert.equal((await fetch(null, { raw: JSON.stringify({ op: "create", name: "a".repeat(25_000) }) })).status, 413);
});
