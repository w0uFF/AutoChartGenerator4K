const endpoint = "http://127.0.0.1:8937/v2/discord-presence";
const startupRetry = 1000, installingRetry = 1500, maxRetry = 30000;
const probeTimeout = 2300, reauthCooldown = 4000;
const pairingCode = /^[A-Za-z0-9_-]{22}$/;
const modes = new Set(["WuffMania", "WuffHero", "WuffRun", "WuffBeatVR"]);
const multiplayerModes = new Set(["Free-for-All", "Campaign Co-op", "Versus"]);
const contexts = new Set(["menu", "lobby", "playing", "clear"]);
const roomCode = /^[A-HJ-NP-Z2-9]{6}$/;
export function cleanPresenceText(value) {
  if (typeof value !== "string") return "";
  const text = value.replace(/[\p{Cc}\p{Cf}]/gu, "").trim();
  if (/^(?:[a-z][a-z\d+.-]*:\/\/|file:|data:|[a-z]:[\\/]|[\\/])/i.test(text)) return "";
  return [...text].slice(0, 100).join("");
}
export function normalizePresence(input) {
  const context = contexts.has(input?.context) ? input.context : "menu";
  if (context === "menu" || context === "clear") return {context};
  const mode = modes.has(input.mode) ? input.mode : undefined;
  const multiplayer = multiplayerModes.has(input.multiplayer) ? input.multiplayer : undefined;
  if (context === "lobby") {
    const joinCode = typeof input.joinCode === "string" && roomCode.test(input.joinCode) ? input.joinCode : undefined;
    return {context, ...(mode && {mode}), ...(multiplayer && {multiplayer}), ...(joinCode && multiplayer && {joinCode})};
  }
  if (!mode) return {context:"menu"};
  const track = cleanPresenceText(input.track) || "Custom track", difficulty = cleanPresenceText(input.difficulty) || "Custom";
  return {context, mode, track, difficulty, ...(multiplayer && {multiplayer})};
}
export function presenceInviteCode({host, waiting, full, refreshing, codes} = {}) {
  if (host !== true || waiting !== true || full !== false || refreshing === true || !Array.isArray(codes)) return "";
  return codes.find(code => typeof code === "string" && roomCode.test(code)) ?? "";
}
export function playingPresence(mode, track, difficulty, multiplayer) {
  return normalizePresence({context:"playing", mode, track, difficulty, multiplayer});
}
export function createDiscordPresence({
  setup, paired, getState, onAvailable = () => {},
  window: win = globalThis.window, document: doc = globalThis.document,
  request = globalThis.fetch, session = globalThis.crypto?.randomUUID?.(),
  heartbeat = 15000, interval = 1000, clock = Date.now,
  setTimer = setInterval, clearTimer = clearInterval,
} = {}) {
  if (!session || !win || !doc) return {changed(){}, bridgeReady(){}, dispose(){}};
  let code = "", available = false, disposed = false, hidden = false;
  let lastPayload = "", lastSent = -Infinity, nextProbe = 0, backoff = startupRetry;
  let lastProbe = -Infinity, reauthAfter = 0;
  let probing = false, sending = false, rerun = false, lockRequested = false, releaseLock = null;
  let requestAbort = null, pageEpoch = 0;
  const locks = win.navigator?.locks;
  let channel = null, locksDisabled = false, wantsOwnership = doc.hasFocus();
  try { if (typeof win.BroadcastChannel === "function") channel = new win.BroadcastChannel("wuffbeat-discord-presence-v1"); } catch {}
  const active = () => !hidden && !disposed && wantsOwnership &&
    (channel || doc.hasFocus() || normalizePresence(getState?.()).context === "playing");
  function capability(value) {
    if (available === value) return;
    available = value;
    onAvailable(value);
  }
  async function send(payload, keepalive = false, signal) {
    return request(endpoint, {
      method:"POST", mode:"cors", credentials:"omit", cache:"no-store", redirect:"error",
      referrerPolicy:"no-referrer", targetAddressSpace:"loopback", keepalive, signal,
      headers:{"Content-Type":"application/json","X-PulseFour-Code":code},
      body: JSON.stringify({session,...payload}),
    });
  }
  function clearPublished() {
    if (lastPayload && code) void send({context:"clear"}, true).catch(() => {});
    lastPayload = "";
    lastSent = -Infinity;
  }
  const unlock = () => { const release = releaseLock; releaseLock = null; release?.(); };
  async function tick() {
    if (!active()) {
      // A focused tab can claim the lock once this inactive menu/lobby has cleared.
      if (sending || probing) { rerun = true; return; }
      clearPublished();
      unlock();
      return;
    }
    if (!paired?.()) return;
    if (locks?.request && !locksDisabled && !releaseLock) {
      if (lockRequested) return;
      lockRequested = true;
      void locks.request("wuffbeat-discord-presence-v1", {ifAvailable:true}, async lock => {
        if (!lock || !active()) return;
        const hold = new Promise(resolve => { releaseLock = resolve; });
        await tick();
        await hold;
      }).catch(() => { locksDisabled = true; }).finally(() => { lockRequested = false; });
      return;
    }
    if (probing || sending) { rerun = true; return; }
    if (!code && clock() >= nextProbe) {
      probing = true;
      const epoch = pageEpoch;
      const controller = new AbortController();
      requestAbort = controller;
      lastProbe = clock();
      const timeout = setTimeout(() => controller.abort(), probeTimeout);
      try {
        const response = await setup({signal:controller.signal});
        if (epoch !== pageEpoch || disposed || hidden || controller.signal.aborted) return;
        if (response?.status === "ready" && response.discordPresence === true && pairingCode.test(response.code ?? "")) {
          code = response.code;
          backoff = startupRetry;
          capability(true);
        } else {
          capability(false);
          nextProbe = clock() + (response?.status === "installing" && response.discordPresence === true ? installingRetry : 60000);
        }
      } catch {
        if (epoch !== pageEpoch) return;
        capability(false);
        nextProbe = clock() + backoff;
        backoff = Math.min(maxRetry, backoff * 2);
      } finally {
        clearTimeout(timeout);
        probing = false;
        requestAbort = null;
      }
    }
    if (!active()) { clearPublished(); unlock(); return; }
    if (!code) return;
    const payload = normalizePresence(getState?.()), json = JSON.stringify(payload);
    if (json === lastPayload && clock() - lastSent < heartbeat) return;
    sending = true;
    const epoch = pageEpoch;
    requestAbort = new AbortController();
    try {
      const result = await send(payload, false, requestAbort.signal);
      if (epoch !== pageEpoch) return;
      if (!result.ok) {
        if (result.status === 401 && clock() >= reauthAfter) {
          // The Bridge restarted or self-updated and issued a fresh code.
          // Re-pair once immediately, without a loop if it still rejects us.
          reauthAfter = clock() + reauthCooldown;
          code = "";
          lastPayload = "";
          lastSent = -Infinity;
          nextProbe = clock();
          rerun = true;
          return;
        }
        throw Error("Discord Presence is not available.");
      }
      lastPayload = json;
      lastSent = clock();
    } catch {
      if (epoch !== pageEpoch) return;
      code = "";
      lastPayload = "";
      lastSent = -Infinity;
      capability(false);
      nextProbe = clock() + heartbeat;
    } finally {
      sending = false;
      requestAbort = null;
      if (rerun) { rerun = false; queueMicrotask(tick); }
    }
  }
  function pageHide() {
    hidden = true;
    ++pageEpoch;
    requestAbort?.abort();
    // A publish might have reached the Bridge even if its response hasn't arrived yet.
    if (!lastPayload && sending && code) lastPayload = "in-flight";
    clearPublished();
    unlock();
  }
  function claim() {
    if (disposed || hidden || !doc.hasFocus()) return;
    wantsOwnership = true;
    channel?.postMessage({session});
    void tick();
  }
  function concede(event) {
    if (!event.data?.session || event.data.session === session) return;
    wantsOwnership = false;
    void tick();
  }
  function pageShow() { hidden = false; nextProbe = 0; claim(); }
  function changed() { void tick(); }
  function bridgeReady() {
    // A validated connection check or normal first pairing just saw a ready
    // Bridge. Retry now instead of waiting on the prior offline backoff.
    if (!code && !disposed && !hidden && paired?.()) {
      nextProbe = Math.min(nextProbe, Math.max(clock(), lastProbe + startupRetry));
      changed();
    }
  }
  channel?.addEventListener("message", concede);
  const timer = setTimer(changed, interval);
  win.addEventListener("pagehide", pageHide);
  win.addEventListener("pageshow", pageShow);
  win.addEventListener("focus", claim);
  win.addEventListener("blur", changed);
  doc.addEventListener("visibilitychange", claim);
  doc.addEventListener("DOMContentLoaded", claim, {once:true});
  queueMicrotask(claim);
  return {changed, bridgeReady, dispose(){
    if (disposed) return;
    disposed = true;
    pageHide();
    clearTimer(timer);
    win.removeEventListener("pagehide",pageHide);
    win.removeEventListener("pageshow",pageShow);
    win.removeEventListener("focus",claim);
    win.removeEventListener("blur",changed);
    doc.removeEventListener("visibilitychange",claim);
    channel?.close();
    capability(false);
  }};
}
