const LABEL = "wuffbeat-group-v2";
const TYPES = new Set(["offer", "answer", "ice"]);
const seatOK = value => Number.isInteger(value) && value >= 0 && value <= 3;
const sequenceOK = value => Number.isSafeInteger(value) && value >= 0;
const wire = value => typeof value?.toJSON === "function" ? value.toJSON() : value;

export class GroupTransportError extends Error {
  constructor(message, status = 0) { super(message); this.name = "GroupTransportError"; this.status = status; }
}

export function createGroupTransport({
  endpoint = "/v2/room",
  fetch: request = globalThis.fetch,
  PeerConnection = globalThis.RTCPeerConnection,
  iceServers = [],
  pollMs = 700,
  requestMs = 8000,
  connectMs = 12000,
  autoPoll = true,
  onRoster = () => {},
  onPeerState = () => {},
  onMessage = () => {},
  onData = () => {},
  onError = () => {}
} = {}) {
  const url = new URL(endpoint, globalThis.location?.href ?? "http://localhost/");
  if (url.pathname !== "/v2/room" || url.search || url.hash || url.username || url.password ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) {
    throw new TypeError("Use a version 2 room endpoint over HTTPS (or localhost).");
  }
  if (typeof request !== "function" || typeof PeerConnection !== "function") throw new Error("Group rooms need Fetch and WebRTC.");
  const lifecycle = new AbortController();
  const links = new Map();
  let room, roster = [], revision = -1, cursor = 0, pending, timer, closed = false, entering = false, retries = 0;
  let previousState = "";
  const emitError = (err, seat) => { if (!closed) onError(err instanceof Error ? err : new Error(String(err)), seat); };
  const exposed = () => room ? { code: room.code, seat: room.seat, revision, peers: roster.map(peer => ({ ...peer })) } : null;
  const connected = link => link?.channel?.readyState === "open" && valid(link);
  const valid = link => !closed && links.get(link.seat) === link && !link.dead;
  async function post(data, { bestEffort = false } = {}) {
    const timeout = AbortSignal.timeout(requestMs);
    const signal = bestEffort ? timeout : AbortSignal.any([lifecycle.signal, timeout]);
    const response = await request(url.href, { method: "POST", cache: "no-store", credentials: "omit", signal,
      headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    let payload;
    try { payload = await response.json(); } catch { throw new GroupTransportError("Room service returned an invalid response.", response.status); }
    if (!response.ok) throw new GroupTransportError(typeof payload?.error === "string" ? payload.error : "Cannot reach this room.", response.status);
    return payload;
  }
  function auth(op, more = {}) { return { op, code: room.code, token: room.token, ...more }; }
  function peerState(link, state) {
    if (valid(link) && link.state !== state) {
      link.state = state;
      onPeerState(link.seat, state);
    }
  }
  function dispose(link, emit = true) {
    if (!link || link.dead) return;
    if (emit) peerState(link, "closed");
    link.dead = true;
    clearTimeout(link.retry);
    clearTimeout(link.deadline);
    if (links.get(link.seat) === link) links.delete(link.seat);
    try { link.channel?.close(); } catch {}
    try { link.pc.close(); } catch {}
  }
  function bind(link, channel) {
    if (!valid(link) || link.channel || channel.label !== LABEL || channel.ordered !== true ||
        channel.maxPacketLifeTime != null || channel.maxRetransmits != null) {
      channel.close();
      return;
    }
    link.channel = channel;
    channel.binaryType = "arraybuffer";
    const opened = () => { clearTimeout(link.deadline); peerState(link, "open"); };
    channel.addEventListener("open", opened);
    channel.addEventListener("close", () => { if (valid(link)) repair(link, "disconnected"); });
    channel.addEventListener("error", event => { if (valid(link)) emitError(event.error ?? new Error("Group data channel failed."), link.seat); });
    channel.addEventListener("message", event => {
      if (!valid(link) || !connected(link)) return;
      if (typeof event.data === "string" && event.data.length <= 64000) {
        let data;
        try { data = JSON.parse(event.data); } catch { data = null; }
        if (data !== null && typeof data === "object" && !Array.isArray(data)) onData(link.seat, data);
      }
      onMessage(link.seat, event.data);
    });
    if (channel.readyState === "open") opened();
  }
  function signal(link, type, data) {
    const result = link.outbound.then(() => {
      if (!valid(link)) return;
      return post(auth("signal", { to: link.seat, peerId: link.identity, type, data: wire(data) }));
    });
    link.outbound = result.catch(() => {});
    return result;
  }
  function repair(link, state) {
    if (!valid(link)) return;
    peerState(link, state);
    if (state === "failed" && room.seat !== 0) { dispose(link, false); return; }
    if (room.seat !== 0 || link.retry || link.tries >= 2) return;
    link.retry = setTimeout(() => {
      if (!valid(link)) return;
      link.retry = null;
      if (link.pc.connectionState === "connected" && connected(link)) return;
      const { seat, tries, identity } = link;
      dispose(link, false);
      try { offer(add(seat, identity, tries + 1)); } catch (error) { emitError(error, seat); }
    }, state === "failed" ? 350 : 1600);
  }
  function add(seat, identity, tries = 0) {
    const pc = new PeerConnection({ iceServers });
    const link = { seat, identity, pc, tries, outbound: Promise.resolve(), remoteIce: [], localIce: [] };
    links.set(seat, link);
    peerState(link, "connecting");
    link.deadline = setTimeout(() => { if (!connected(link)) repair(link, "failed"); }, connectMs);
    let candidates = 0;
    pc.addEventListener("icecandidate", ({ candidate }) => {
      if (!valid(link) || !candidate || candidates >= 16) return;
      candidates++;
      if (!link.localSignaled) {
        if (link.localIce.length < 128) link.localIce.push(wire(candidate));
      } else void signal(link, "ice", candidate).catch(err => emitError(err, seat));
    });
    pc.addEventListener("datachannel", event => bind(link, event.channel));
    pc.addEventListener("connectionstatechange", () => {
      if (!valid(link)) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") repair(link, pc.connectionState);
    });
    return link;
  }
  async function localDescription(link, type, description) {
    if (!valid(link)) return;
    await link.pc.setLocalDescription(description);
    if (!valid(link)) return;
    const pendingDescription = signal(link, type, link.pc.localDescription ?? description);
    link.localSignaled = true;
    for (const candidate of link.localIce.splice(0)) void signal(link, "ice", candidate).catch(err => emitError(err, link.seat));
    await pendingDescription;
  }
  function offer(link) {
    bind(link, link.pc.createDataChannel(LABEL, { ordered: true }));
    link.offerTask = Promise.resolve().then(() => link.pc.createOffer())
      .then(description => localDescription(link, "offer", description))
      .catch(error => { if (valid(link)) { emitError(error, link.seat); repair(link, "failed"); } });
  }
  function identity(peer) { return peer.id; }
  function updateRoster(data) {
    if (!Array.isArray(data.peers) || !sequenceOK(data.revision)) throw new GroupTransportError("Invalid group roster.");
    if (data.revision < revision) return;
    revision = data.revision;
    const known = new Map();
    for (const peer of data.peers) {
      if (!seatOK(peer?.seat) || typeof peer.name !== "string" || typeof peer.id !== "string" || !peer.id || known.has(peer.seat)) continue;
      known.set(peer.seat, { seat: peer.seat, name: peer.name, id: peer.id });
    }
    roster = [...known.values()].sort((a, b) => a.seat - b.seat);
    const state = JSON.stringify(roster);
    if (state !== previousState) { previousState = state; onRoster(exposed()); }
    for (const [seat, link] of links) {
      const current = known.get(seat);
      if (!current || identity(current) !== link.identity) dispose(link);
    }
    if (room.seat === 0) for (const peer of roster) {
      if (peer.seat === 0 || links.has(peer.seat)) continue;
      try { offer(add(peer.seat, identity(peer))); } catch (error) { emitError(error, peer.seat); }
    }
  }
  async function remoteDescription(link, description) {
    await link.pc.setRemoteDescription(description);
    for (const candidate of link.remoteIce.splice(0)) {
      if (!valid(link)) return;
      await link.pc.addIceCandidate(candidate);
    }
  }
  async function apply(packet) {
    const { from, type, data } = packet;
    if (!seatOK(from) || from === room.seat || !TYPES.has(type) || !data || typeof data !== "object" ||
        (room.seat !== 0 && from !== 0)) return;
    const entry = roster.find(peer => peer.seat === from);
    if (!entry || packet.fromId !== entry.id) return;
    let link = links.get(from);
    if (type === "offer" && room.seat !== 0 && data.type === "offer") {
      if (link?.pc.remoteDescription) { dispose(link, false); link = null; }
      link ??= add(from, identity(entry));
      await remoteDescription(link, data);
      if (valid(link)) await localDescription(link, "answer", await link.pc.createAnswer());
    } else if (type === "answer" && room.seat === 0 && link && data.type === "answer") {
      await link.offerTask;
      if (valid(link) && !link.pc.remoteDescription) await remoteDescription(link, data);
    } else if (type === "ice") {
      if (!link && room.seat !== 0) link = add(from, identity(entry));
      if (!valid(link ?? {})) return;
      if (link.pc.remoteDescription) await link.pc.addIceCandidate(data);
      else if (link.remoteIce.length < 128) link.remoteIce.push(data);
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (!autoPoll || closed || !room) return;
    const delay = Math.min(8000, Math.max(100, pollMs) * 2 ** retries);
    timer = setTimeout(() => { void poll().catch(() => {}); }, delay);
  }
  async function loadStatus() {
    const data = await post(auth("status", { after: cursor }));
    if (closed) return;
    if (!Array.isArray(data.signals) || !sequenceOK(data.cursor)) throw new GroupTransportError("Invalid room signal cursor.");
    updateRoster(data);
    for (const packet of data.signals.filter(item => sequenceOK(item?.seq)).sort((a, b) => a.seq - b.seq)) {
      if (closed) return;
      if (packet.seq <= cursor) continue;
      try { await apply(packet); } catch (error) { emitError(error, packet.from); }
      cursor = Math.max(cursor, packet.seq);
    }
    cursor = Math.max(cursor, data.cursor);
  }
  function poll() {
    if (!room || closed) return Promise.resolve();
    if (pending) return pending;
    clearTimeout(timer);
    pending = loadStatus().then(() => { retries = 0; }, error => {
      if (!closed) {
        emitError(error);
        if ([401, 403, 404, 410].includes(error.status)) void close({ notify: false });
        else retries = Math.min(retries + 1, 4);
      }
      throw error;
    }).finally(() => { pending = null; schedule(); });
    return pending;
  }
  async function enter(op, data) {
    if (closed || entering || room) throw new GroupTransportError("This client already has a group room session.");
    entering = true;
    try {
      const payload = await post({ op, ...data });
      if (closed) throw new GroupTransportError("The group session has closed.");
      if (!seatOK(payload.seat) || (op === "create") !== (payload.seat === 0) ||
          typeof payload.token !== "string" || !payload.token || !/^[2-9A-HJ-NP-Z]{8}$/.test(payload.code)) {
        throw new GroupTransportError("Invalid group room session.");
      }
      room = { code: payload.code, seat: payload.seat, token: payload.token };
      // Fetch status from zero so an offer published before the join response isn't skipped.
      updateRoster(payload);
      schedule();
      return exposed();
    } finally { entering = false; }
  }
  async function close({ notify = true } = {}) {
    if (closed) return;
    const departure = notify && room ? auth("leave") : null;
    closed = true;
    clearTimeout(timer);
    lifecycle.abort();
    for (const link of links.values()) dispose(link, false);
    room = null;
    if (departure) try { await post(departure, { bestEffort: true }); } catch {}
  }
  return {
    create: name => enter("create", { name }),
    join: (code, name) => enter("join", { code: String(code).trim().toUpperCase(), name }),
    poll, close, getState: exposed,
    send(seat, data) {
      const link = links.get(seat);
      if (!connected(link)) return false;
      try {
        const payload = data !== null && typeof data === "object" && !(data instanceof ArrayBuffer) && !ArrayBuffer.isView(data) ? JSON.stringify(data) : data;
        if (typeof payload === "string" && payload.length > 64000 || link.channel.bufferedAmount > 512 * 1024) return false;
        link.channel.send(payload);
        return true;
      } catch { return false; }
    },
    getOpenSeats: () => [...links.values()].filter(connected).map(link => link.seat).sort((a, b) => a - b)
  };
}
