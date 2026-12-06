import { MAX_PLAYERS, LEASE_MS, LIFETIME_MS } from "./room-limits.mjs";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE = /^[2-9A-HJ-NP-Z]{8}$/;
const TOKEN = /^[a-f0-9]{64}$/;
const SESSION = /^[a-f0-9]{24}$/;
const ROOM = "room";
const LIMIT_BYTES = 24 * 1024;
const MAX_INBOX = 32;
const MAX_MESSAGE_BYTES = 18 * 1024;
const MAX_ROOM_BYTES = 100 * 1024;
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder("utf-8", { fatal: true });

function bytes(value) {
  return ENCODER.encode(value).byteLength;
}
function hex(buffer) {
  return Array.from(new Uint8Array(buffer), value => value.toString(16).padStart(2, "0")).join("");
}
function secret(length) {
  return hex(crypto.getRandomValues(new Uint8Array(length)));
}
async function digest(token) {
  return hex(await crypto.subtle.digest("SHA-256", ENCODER.encode(token)));
}
function randomCode() {
  const values = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(values, value => CODE_ALPHABET[value & 31]).join("");
}
function reply(status, body) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
function fail(status, error) {
  return reply(status, { error });
}
function playerName(value) {
  const safe = typeof value === "string" ? value.normalize("NFC").replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu, "").trim() : "";
  return [...safe].slice(0, 32).join("") || "Player";
}
function seatValid(seat) {
  return Number.isInteger(seat) && seat >= 0 && seat < MAX_PLAYERS;
}
function endOfCandidates(value) {
  return value === null || (value && typeof value === "object" && value.candidate === "");
}
function normalizeSignal(type, value) {
  if (type === "ice") {
    if (endOfCandidates(value)) return null;
    if (!value || typeof value !== "object" || typeof value.candidate !== "string" ||
        value.candidate.length > 2000 || !/^candidate:[^\r\n]+$/.test(value.candidate)) return undefined;
    if (value.sdpMid != null && (typeof value.sdpMid !== "string" || value.sdpMid.length > 64)) return undefined;
    if (value.sdpMLineIndex != null && value.sdpMLineIndex !== 0) return undefined;
    if (value.usernameFragment != null && (typeof value.usernameFragment !== "string" || value.usernameFragment.length > 256)) return undefined;
    return {
      candidate: value.candidate,
      sdpMid: value.sdpMid ?? null,
      sdpMLineIndex: value.sdpMLineIndex ?? null,
      usernameFragment: value.usernameFragment ?? null
    };
  }
  if (!["offer", "answer"].includes(type) || !value || value.type !== type ||
      typeof value.sdp !== "string" || bytes(value.sdp) > MAX_MESSAGE_BYTES) return undefined;
  const lines = value.sdp.split(/\r?\n/);
  const media = lines.filter(line => line.startsWith("m="));
  if (lines[0] !== "v=0" || media.length !== 1 || !/^m=application \d+ (?:UDP|TCP)\/DTLS\/SCTP webrtc-datachannel$/.test(media[0])) return undefined;
  return { type, sdp: value.sdp };
}
async function readJson(request) {
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > LIMIT_BYTES)) throw new RangeError();
  if (!request.body) throw new TypeError();
  const reader = request.body.getReader(), chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > LIMIT_BYTES) {
        await reader.cancel();
        throw new RangeError();
      }
      chunks.push(value);
    }
    const joined = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      joined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const value = JSON.parse(DECODER.decode(joined));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError();
    return value;
  } finally {
    reader.releaseLock();
  }
}
function roster(room) {
  return room.players.flatMap((player, seat) => player ? [{ seat, id: player.id, name: player.name }] : []);
}
function describe(room, player = null) {
  return {
    code: room.code,
    ...(player ? { seat: room.players.indexOf(player), id: player.id } : {}),
    revision: room.revision,
    peers: roster(room),
    expiresAt: room.expiresAt
  };
}
function playerMember(name, tokenHash, now) {
  return { id: secret(12), name, tokenHash, leaseUntil: now + LEASE_MS };
}
function dropSeat(room, seat) {
  room.players[seat] = null;
  room.messages = room.messages.filter(message => message.from !== seat && message.to !== seat);
  room.revision++;
}
function nextAlarm(room) {
  return Math.min(room.expiresAt, ...room.players.flatMap(player => player ? [player.leaseUntil] : []));
}

export class WuffRoomV2 {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async commit(room) {
    if (!room) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await Promise.all([
      this.ctx.storage.put(ROOM, room),
      this.ctx.storage.setAlarm(nextAlarm(room))
    ]);
  }
  async load(now) {
    const room = await this.ctx.storage.get(ROOM);
    if (!room) return { room: null, dirty: false };
    if (room.expiresAt <= now || room.players[0].leaseUntil <= now) return { room: null, dirty: true };
    const revision = room.revision;
    for (let seat = 1; seat < MAX_PLAYERS; seat++) {
      if (room.players[seat]?.leaseUntil <= now) dropSeat(room, seat);
    }
    return { room, dirty: revision !== room.revision };
  }
  async fetch(request) {
    const input = await request.json();
    const op = input.op;
    const token = (op === "create" || op === "join") ? secret(32) : typeof input.token === "string" && TOKEN.test(input.token) ? input.token : "";
    const tokenHash = token ? await digest(token) : "";
    return this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      let { room, dirty } = await this.load(now);
      const finish = async (result) => {
        if (dirty) await this.commit(room);
        return result;
      };
      if (op === "create") {
        if (room) return finish(fail(409, "code_collision"));
        const member = playerMember(playerName(input.name), tokenHash, now);
        room = {
          code: input.code, revision: 1, expiresAt: now + LIFETIME_MS,
          players: [member, null, null, null], messages: [], seq: 0
        };
        dirty = true;
        return finish(reply(201, { ...describe(room, member), token, cursor: 0 }));
      }
      if (!room) return finish(fail(404, "room_unavailable"));
      if (op === "join") {
        const seat = room.players.findIndex((player, index) => index > 0 && !player);
        if (seat < 0) return finish(fail(409, "room_full"));
        const member = playerMember(playerName(input.name), tokenHash, now);
        room.players[seat] = member;
        room.revision++;
        dirty = true;
        return finish(reply(200, { ...describe(room, member), token, cursor: room.seq }));
      }
      const seat = tokenHash ? room.players.findIndex(player => player?.tokenHash === tokenHash) : -1;
      if (!seatValid(seat)) return finish(fail(404, "room_unavailable"));
      const member = room.players[seat];
      if (op === "leave") {
        if (seat === 0) room = null;
        else dropSeat(room, seat);
        dirty = true;
        return finish(reply(200, { left: true }));
      }
      if (op === "status") {
        const after = input.after ?? 0;
        if (!Number.isSafeInteger(after) || after < 0 || after > room.seq) return finish(fail(400, "invalid_cursor"));
        const inbox = room.messages.filter(message => message.to === seat && message.toId === member.id);
        const signals = inbox.filter(message => message.seq > after).map(({ to, toId, ...message }) => message);
        if (inbox.length > signals.length) {
          room.messages = room.messages.filter(message => message.to !== seat || message.seq > after);
          dirty = true;
        }
        if (member.leaseUntil - now <= LEASE_MS * .75) {
          member.leaseUntil = now + LEASE_MS;
          dirty = true;
        }
        return finish(reply(200, { ...describe(room, member), cursor: room.seq, signals }));
      }
      if (op === "signal") {
        const to = input.to, type = input.type;
        if (!seatValid(to) || to === seat || (to !== 0 && seat !== 0) ||
            !["offer", "answer", "ice"].includes(type) || (type === "offer" && seat !== 0) ||
            (type === "answer" && to !== 0)) return finish(fail(403, "pair_not_allowed"));
        const peer = room.players[to];
        if (!peer || typeof input.peerId !== "string" || !SESSION.test(input.peerId) || input.peerId !== peer.id) return finish(fail(409, "peer_changed"));
        const data = normalizeSignal(type, input.data);
        if (data === undefined) return finish(fail(400, "invalid_signal"));
        if (room.messages.filter(message => message.to === to).length >= MAX_INBOX) return finish(fail(429, "inbox_full"));
        const signal = { seq: room.seq + 1, from: seat, fromId: member.id, to, toId: peer.id, type, data };
        if (bytes(JSON.stringify(room)) + bytes(JSON.stringify(signal)) + 128 > MAX_ROOM_BYTES) return finish(fail(429, "inbox_full"));
        room.messages.push(signal);
        room.seq = signal.seq;
        member.leaseUntil = now + LEASE_MS;
        dirty = true;
        return finish(reply(200, { accepted: true, seq: signal.seq }));
      }
      return finish(fail(400, "invalid_operation"));
    });
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const { room } = await this.load(Date.now());
      await this.commit(room);
    });
  }
}

function allowedOrigin(origin, env) {
  return origin && (env.ALLOWED_ORIGINS ?? "https://wuffbeat.org,https://w0uff.github.io")
    .split(",").map(value => value.trim()).includes(origin) ? origin : null;
}
function cors(response, origin) {
  const headers = new Headers(response.headers);
  headers.set("vary", "Origin");
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "POST, OPTIONS");
    headers.set("access-control-allow-headers", "Content-Type");
    headers.set("access-control-max-age", "600");
  }
  return new Response(response.body, { status: response.status, headers });
}
async function route(input, env) {
  if (typeof input.op !== "string" || !["create", "join", "status", "signal", "leave"].includes(input.op)) return fail(400, "invalid_operation");
  if (input.op !== "create" && (typeof input.code !== "string" || !CODE.test(input.code = input.code.trim().toUpperCase()))) return fail(400, "invalid_code");

  const send = async (code) => {
    const id = env.ROOMS.idFromName(code);
    const stub = env.ROOMS.get(id);
    return stub.fetch("https://room.internal/v2/room", {
      method: "POST",
      body: JSON.stringify({ ...input, code }),
      headers: { "content-type": "application/json" }
    });
  };
  if (input.op !== "create") return send(input.code);
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await send(randomCode());
    if (response.status !== 409) return response;
    await response.body?.cancel();
  }
  return fail(503, "try_again");
}

export default {
  async fetch(request, env) {
    const rawOrigin = request.headers.get("origin"), origin = allowedOrigin(rawOrigin, env);
    const respond = (response) => cors(response, origin);
    if (new URL(request.url).pathname !== "/v2/room") return respond(fail(404, "not_found"));
    if (rawOrigin && !origin) return respond(fail(403, "origin_not_allowed"));
    if (request.method === "OPTIONS") return respond(new Response(null, { status: 204 }));
    if (request.method !== "POST") return respond(fail(405, "method_not_allowed"));
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) return respond(fail(415, "expected_json"));

    let input;
    try {
      input = await readJson(request);
    } catch (error) {
      return respond(error instanceof RangeError ? fail(413, "request_too_large") : fail(400, "invalid_json"));
    }
    try {
      return respond(await route(input, env));
    } catch {
      return respond(fail(503, "room_service_unavailable"));
    }
  }
};
