import assert from "node:assert/strict";

const endpoint = process.argv[2] ?? "http://127.0.0.1:8791/v2/room";
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(endpoint).hostname)) {
  throw new Error("Run this smoke test against a loopback Worker, not a deployed service.");
}
const req = async body => {
  const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
};
const created = await req({ op: "create", name: "Smoke host" });
assert.equal(created.status, 201);
const host = created.data;
try {
  const withCode = input => req({ code: host.code, ...input });
  const results = await Promise.all([1, 2, 3, 4].map(i => withCode({ op: "join", name: `Guest ${i}` })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 200, 200, 409]);
  const guest = results.find(r => r.status === 200).data;
  assert.equal((await withCode({ op: "signal", token: host.token, to: guest.seat, peerId: guest.id, type: "ice", data: null })).status, 200);
  const snapshot = (await withCode({ op: "status", token: guest.token, after: guest.cursor })).data;
  assert.equal(snapshot.peers.length, 4);
  assert.equal(snapshot.signals.length, 1);
  assert.equal(snapshot.signals[0].fromId, host.id);
  assert.equal((await withCode({ op: "leave", token: host.token })).status, 200);
  assert.equal((await withCode({ op: "status", token: guest.token })).status, 404);
  console.log("PASS local Worker: four-seat admission, addressed signaling and cleanup");
} finally {
  await req({ op: "leave", code: host.code, token: host.token }).catch(() => {});
}
