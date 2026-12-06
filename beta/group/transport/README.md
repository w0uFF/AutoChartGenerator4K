# Private group signaling client (prototype)

`group-transport.mjs` exposes a host-star WebRTC transport for the isolated v2 Worker. The host (seat 0) maintains one ordered, reliable data channel per occupied guest seat (1–3). Guests connect to the host only; the application must route broadcasts through the host. This module does not implement gameplay, readiness, synchronization, scoring, or the existing two-player relay.

```js
import { createGroupTransport } from "./group-transport.mjs";

const transport = createGroupTransport({
  endpoint: "https://your-worker.example/v2/room",
  onRoster: ({ code, seat, revision, peers }) => redrawLobby(code, seat, peers),
  onPeerState: (seat, state) => updateConnectivity(seat, state),
  onData: (seat, body) => acceptRoomMessage(seat, body),
  onError: (error, seat) => reportRoomError(error, seat)
});

const room = await transport.create("Host");
// Alternatively: await transport.join(eightCharacterInvite, "Guest");
for (const seat of transport.getOpenSeats()) {
  transport.send(seat, { type: "lobby-state" }); // returns false if closed or backpressured
}
await transport.close();
```

- `onRoster` and `getState()` return `{code, seat, revision, peers:[{seat,id,name}]}`; session tokens never appear in application state.
- `onPeerState` reports `connecting`, `open`, `closed`, `disconnected`, or `failed`. Always verify roster membership and connection state independently before starting a round.
- `onData(fromSeat, body)` receives a parsed JSON object. The sender seat is derived from the connection, not a payload property. `onMessage` is an optional raw-data hook.
- Worker requests use `create`/`join`, then authenticated `status(after)`/`signal(to, peerId, type, data)`/`leave`. Status sends `signals:[{seq,from,fromId,type,data}]` plus `cursor`. Binding the Worker-assigned session IDs to both sides prevents delayed signaling from attaching to a replacement occupant of the same seat.
- Each guest answers the host's offer. ICE goes out after the local description and is held until the remote description exists. The host attempts limited recovery when a direct link closes or fails. The application should still remove disconnected players from a ready round; this module does not resume a departed session or migrate the host.
- The prototype has no relay implementation or default external ICE service. Public STUN can be provided through `iceServers`; secure TURN credentials, if used, must be short-lived and supplied by a trusted service rather than embedded in this module.
- Deterministic tests (injectable Fetch and RTCPeerConnection): `node --test transport/group-transport.test.mjs`. Native browser integration harness: `node transport/browser.test.cjs` (set `PLAYWRIGHT_MODULE` and `CHROMIUM` to fit the environment). The harness runs the real Worker logic against in-memory state, never production rooms. LAN, separate networks, and restrictive NAT require physical tests.
