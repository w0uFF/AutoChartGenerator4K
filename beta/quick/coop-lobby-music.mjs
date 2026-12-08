const protocol = "wuffbeat-group-1";
const hash = /^[a-f0-9]{64}$/;
const builtIn = /^official:[A-Za-z0-9._:-]{1,96}$/;
const batchSize = 100;
const maxBatches = 100;

export function createCoopLobbyMusic({send, random = Math.random, now = Date.now}) {
  let seat = null, members = [], rosterKey = "", local = new Map(), ready = false;
  let active = false, guestChoice = null, hostChoice = null, draw = "", settle = 0, sent = 0;
  const manifests = new Map(), announced = new Map();
  const wire = (to, op, data) => send(to, {protocol, op, ...data});
  const own = () => members.find(player => player.seat === seat);
  function reset() {
    seat = null; members = []; rosterKey = ""; local = new Map(); ready = false;
    active = false; guestChoice = null; hostChoice = null; draw = ""; settle = 0; sent = 0;
    manifests.clear(); announced.clear();
  }
  function update(view, currentSeat) {
    if (view?.mode !== "coop") {
      if (seat !== null) reset();
      return false;
    }
    const entering = seat === null;
    seat = currentSeat;
    active = view.phase === "lobby";
    members = (view.members ?? []).filter(player => !player.bot);
    const key = JSON.stringify(members.map(({id, seat, connected}) => [id, seat, connected]));
    if (key !== rosterKey) {
      rosterKey = key;
      settle = now() + 2500;
      draw = "";
      announced.clear();
      for (const [remote, list] of manifests) {
        if (!members.some(player => player.seat === remote && player.id === list.id && player.connected)) manifests.delete(remote);
      }
    }
    return entering;
  }
  function setLibrary(tracks, complete = false) {
    local = tracks;
    ready = complete;
  }
  function receive(remote, message) {
    if (seat === null || message?.protocol !== protocol) return;
    if (message.op === "coop-music-choice" && seat !== 0 && remote === 0) {
      const key = message.key;
      if (key === null || (typeof key === "string" && (builtIn.test(key) || hash.test(key)))) guestChoice = key;
    } else if (message.op === "coop-music-library" && seat === 0 && remote !== 0) {
      const {id, part, total, keys} = message;
      if (!members.some(player => player.seat === remote && player.id === id && player.connected) ||
          !Number.isInteger(total) || total < 1 || total > maxBatches ||
          !Number.isInteger(part) || part < 0 || part >= total ||
          !Array.isArray(keys) || keys.length > batchSize || !keys.every(key => typeof key === "string" && hash.test(key))) return;
      let list = manifests.get(remote);
      if (!list || list.id !== id || list.total !== total) {
        list = {id, total, parts:new Map(), keys:null};
        manifests.set(remote, list);
      }
      list.parts.set(part, keys);
      if (list.parts.size === total) list.keys = new Set([...list.parts.values()].flat());
    }
  }
  const peers = () => members.filter(player => player.seat !== 0);
  const eligible = key => local.has(key) && (builtIn.test(key) ||
    peers().every(player => player.connected && manifests.get(player.seat)?.keys?.has(key)));
  const alternatives = () => [...local.keys()].filter(key => key !== hostChoice && eligible(key));
  const pick = options => options[Math.min(options.length - 1, Math.floor(random() * options.length))];
  const canShuffle = () => active && seat === 0 && own()?.connected === true && alternatives().length > 0;
  function shuffle() {
    if (!canShuffle()) return false;
    hostChoice = pick(alternatives());
    draw = "manual";
    tick();
    return true;
  }
  function tick() {
    if (!active || !own()?.connected) return;
    if (seat !== 0) {
      if (!ready) return;
      const keys = [...local.keys()].filter(key => hash.test(key)).slice(0, batchSize * maxBatches);
      const total = Math.max(1, Math.ceil(keys.length / batchSize));
      while (sent < total && wire(0, "coop-music-library", {
        id:own().id, part:sent, total, keys:keys.slice(sent * batchSize, (sent + 1) * batchSize)
      })) ++sent;
      return;
    }
    const roomPeers = peers();
    const known = ready && roomPeers.every(player => player.connected && manifests.get(player.seat)?.keys);
    if (hostChoice && !eligible(hostChoice)) { hostChoice = null; draw = ""; }
    const pass = known ? "complete" : now() >= settle ? "fallback" : "";
    if (pass && pass !== draw && draw !== "manual") {
      const options = [...local.keys()].filter(eligible);
      if (options.length) {
        const picked = pick(options);
        if (!(draw === "fallback" && hostChoice && builtIn.test(picked))) hostChoice = picked;
        draw = pass;
      }
    }
    for (const player of roomPeers) {
      if (player.connected && announced.get(player.id) !== hostChoice &&
          wire(player.seat, "coop-music-choice", {key:hostChoice})) announced.set(player.id, hostChoice);
    }
  }
  const key = () => seat === 0 ? hostChoice : guestChoice;
  return {update,setLibrary,receive,tick,reset,key,canShuffle,shuffle,track:()=>local.get(key())??null};
}
