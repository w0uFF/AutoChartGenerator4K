# Private four-player signaling alpha

This service is independent of WuffBeat's existing room service. It exposes **only** `POST /v2/room` and the CORS preflight on that route. It carries session descriptions and ICE messages, not game state, audio uploads, or fallback gameplay traffic. One current host at seat 0 initiates at most three WebRTC pairs. Guests cannot signal each other. Explicit host leave or host expiry closes the room, with no silent host migration.

## Use locally

```sh
node --test worker.test.mjs
ALLOWED_ORIGINS=http://127.0.0.1:8519 node dev-server.mjs
```

The dependency-free development shim serves the Worker on `http://127.0.0.1:8789/v2/room`, in memory, and erases rooms on restart. Set `PORT` to override 8789 and list the exact browser origin in `ALLOWED_ORIGINS`. Do not expose this shim to the Internet. The genuine Worker binds the room code to an isolated Durable Object, whose storage update rules and alarms persist state outside the prototype shim.

The optional local runtime check is `node miniflare-smoke.mjs` with Miniflare installed locally (verified with `5.20261201.0-beta`, SQLite Durable Object). You can also run `node workerd-smoke.mjs` against a running loopback Worker added with Wrangler. These tests never target a deployed endpoint.

## Client protocol

Send JSON with `Content-Type: application/json`. The table lists required fields in addition to `op`. A successful create is HTTP 201; other successful requests are HTTP 200.

| Operation | Fields | Result |
| --- | --- | --- |
| `create` | `name` | `code, seat, id, revision, peers, expiresAt, token, cursor` |
| `join` | `code, name` | Same admission fields, with a guest seat 1–3 |
| `status` | `code, token, after` | `code, seat, id, revision, peers, expiresAt, cursor, signals` |
| `signal` | `code, token, to, peerId, type, data` | `accepted, seq` |
| `leave` | `code, token` | `left: true` |

- A roster entry is `{seat,id,name}`. `id` stays stable during a player's membership; it changes when the seat is reused. Always pass the recipient's current `id` as `peerId`, not your own.
- `to` is the remote seat. The host can send `offer`; the guest can send `answer`; either can send `ice`. Pass `RTCSessionDescription.toJSON()` or `RTCIceCandidate.toJSON()` as `data`. An ICE end marker can be `null`.
- Incoming entries are `{seq,from,fromId,type,data}`. Apply in sequence, ignoring stale senders by their roster `id`. Start status calls using the initial `cursor`. Advance the cursor only after processing all signals in that status response; the next request acknowledges what you processed. Serialize status calls to keep acknowledgment ordering simple. Keep polling more frequently during negotiation, e.g. around one second, and renew membership well before the 120-second idle timeout while a room is still needed. The absolute room lifetime is four hours.
- Join requires possession of an eight-character random invite code; do not expose it in the page URL or logs. All operations after admission require the secret player token, which is not sent to other peers and which the service stores hashed. Resume polling with the same code, token and cursor after a brief disconnection; never save these in a public link or log. A different token does not recover an old seat.
- Errors are JSON `{error}`. Main cases: `room_full` (409), `room_unavailable` (404), `peer_changed` (409), and `inbox_full` (429, wait for the other peer to acknowledge). Browser origin allowlists do not replace authentication or rate limits.

## Before staging or shipping

Use a separate Cloudflare Worker and Durable Object class; do not replace the live two-player Worker. The example `wrangler.toml` disables the default public URL. Use Cloudflare's local emulator to test the real Durable Object runtime; then configure an owner-approved staging host and restricted CORS, and provision credentials through the account's normal mechanism. Add perimeter rate limits for invite attempts and room creation before making a publicly reachable endpoint. Keep payload or request body logging off. Test three independent peer connections across separate physical networks. An approved TURN service with short-lived credentials or a separate game-data relay is still needed for networks that cannot connect directly; this signaling service is not that fallback. Game rounds, maps, results, replay, and rendering need the four-player client integration.
