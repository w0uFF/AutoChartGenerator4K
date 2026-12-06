import { partyBoardGeometry } from "../layout/geometry.mjs?v=802";

const enabled = (value) => typeof value === "function" ? value() : value;
const labelFor = (member, seat) => String(member.nickname || member.name || "Player " + (seat + 1)).trim().slice(0, 40);
const seatKey = (member, index) => member.seat ?? index;

export function mountGroupBoard({gameRoot, layout, localSlot, localDog, roster, seat, direction, spectator = false, dogs = true, dogSize = 57, createPeerStage, createPeerDog}) {
  if (!gameRoot || !layout || !localSlot || !Array.isArray(roster) || roster.length < (spectator ? 1 : 2) || roster.length > 4)
    throw new TypeError("Group board requires the game layout and two to four fixed seats");
  if (gameRoot.hasAttribute("data-group-board")) throw new Error("Group board is already mounted");

  const members = roster.map((member, index) => ({...member, groupSeat: seatKey(member, index)})).sort((a,b) => a.groupSeat - b.groupSeat);
  const local = members.find(member => member.groupSeat === seat);
  if ((!spectator && !local) || members.some((member, i) => !Number.isInteger(member.groupSeat) || member.groupSeat < 0 ||
      (i > 0 && member.groupSeat === members[i-1].groupSeat)))
    throw new TypeError("Expected distinct nonnegative group seats");

  const doc = gameRoot.ownerDocument, win = doc.defaultView;
  const rails = new Map(), aliases = new Map(), moved = [];
  const localStats = [[gameRoot.querySelector("#score"), null], [gameRoot.querySelector("#maxCombo"), null], [gameRoot.querySelector("#accuracy"), null]];
  let rootResize = null, ended = false, previousGeometry = "", geometryFrame = 0, lastDisplay = 0;
  let mode = direction, companions = dogs, size = dogSize;

  function element(tag, cls, copy) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (copy) node.textContent = copy;
    return node;
  }
  function move(node, parent) {
    const anchor = doc.createComment("group board original position");
    node.before(anchor);
    moved.push({node, anchor});
    parent.append(node);
  }
  function place(node, {x,y,width,height}) {
    node.style.setProperty("--wb-group-x", x + "px");
    node.style.setProperty("--wb-group-y", y + "px");
    node.style.setProperty("--wb-group-w", width + "px");
    node.style.setProperty("--wb-group-h", height + "px");
  }
  function statRow(header, key, label) {
    const wrap = element("span", "wb-group-stat");
    const statLabel = element("small", "", label);
    const value = element("strong", "", "—");
    value.setAttribute("data-opponent-" + key, "");
    wrap.append(statLabel, value);
    header.append(wrap);
    return value;
  }

  gameRoot.setAttribute("data-group-board", "");
  gameRoot.dataset.groupPlayers = String(members.length);
  const strip = element("div", "wb-group-dog-strip");
  strip.setAttribute("aria-hidden", "true");
  layout.append(strip);
  try {
    for (const [index,member] of members.entries()) {
      const currentSeat = member.groupSeat, own = !spectator && member === local, name = labelFor(member, currentSeat);
      const root = element("section", "wb-group-rail");
      root.dataset.groupSeat = String(currentSeat);
      root.dataset.groupLocal = String(own);
      root.setAttribute("aria-label", `Player ${index + 1}: ${name}`);
      const header = element("header", "wb-group-track-head");
      const identity = element("span", "wb-group-track-id");
      const number = element("strong", "wb-group-seat", `P${index+1}${own ? " · YOU" : ""}`);
      const nickname = element("span", "wb-group-name", name);
      nickname.title = name;
      identity.append(number, nickname);
      header.append(identity);
      const stats = [statRow(header,"score","Score"),statRow(header,"combo","Combo"),statRow(header,"accuracy","Acc.")];
      const item = {root, member, own};
      rails.set(currentSeat, item);
      aliases.set(currentSeat, item);
      aliases.set(String(currentSeat), item);
      for (const id of [member.id, member.playerId, member.clientId]) if (id != null) aliases.set(id, item);
      root.append(header);
      if (own) {
        stats.forEach((value,i) => { localStats[i][1] = value; });
        move(localSlot, root);
      } else {
        const board = element("canvas", "wb-group-canvas");
        board.width = 176; board.height = 288;
        board.setAttribute("aria-hidden","true");
        const state = element("small", "wb-group-state", "Waiting for player");
        state.setAttribute("data-opponent-state", "");
        const cue = element("div", "wb-group-cue");
        cue.setAttribute("aria-hidden", "true");
        const combo = element("strong", "wb-group-live-combo");
        const grade = element("span", "duel-peer-judgment");
        grade.hidden = true;
        cue.append(combo,grade);
        root.append(board,state,cue);
        item.state = state;
      }
      layout.append(root);
      if (own && localDog) {
        // Keep sprites as direct children so the production atlas selectors still apply.
        item.dogRoot = localDog;
        item.dogRoot.classList.add("wb-group-dog");
        move(item.dogRoot, layout);
      } else if (!own && createPeerDog) {
        item.dogRoot = element("div", "side-stage wb-group-dog");
        item.dogRoot.setAttribute("aria-hidden", "true");
        item.dogRoot.append(element("span", "stage-dog-nameplate"));
        layout.append(item.dogRoot);
        item.dog = createPeerDog(item.dogRoot, member);
      }
      if (!own && createPeerStage) item.stage = createPeerStage(root, member, item.dog);
    }
    refresh();
  } catch (error) {
    destroy();
    throw error;
  }

  rootResize = typeof win.ResizeObserver === "function" ? new win.ResizeObserver(scheduleRefresh) : null;
  rootResize?.observe(gameRoot);
  for (const panel of [gameRoot.querySelector(":scope > .game-top"), gameRoot.querySelector(":scope > .game-bottom")]) if (panel) rootResize?.observe(panel);
  win.addEventListener("resize",scheduleRefresh);

  function scheduleRefresh() {
    if (!ended && !geometryFrame) geometryFrame = win.requestAnimationFrame(() => {geometryFrame=0;refresh();});
  }
  function refresh() {
    if (ended) return;
    const rect = gameRoot.getBoundingClientRect();
    const availableWidth = Math.floor(Math.min(rect.width || win.innerWidth, win.innerWidth));
    const total = [...gameRoot.children].filter(el=>el.matches(".game-top,.game-bottom")).reduce((h,el)=>h+el.getBoundingClientRect().height,0);
    const availableHeight = Math.floor(Math.max(212, win.innerHeight-total));
    const inputs = {width:availableWidth,height:availableHeight,count:members.length,localIndex:Math.max(0,members.indexOf(local)),
      direction:enabled(mode) || "down", dogs:Boolean(enabled(companions)),dogSize:enabled(size)};
    const serialized = JSON.stringify(inputs);
    if (serialized === previousGeometry) return;
    previousGeometry = serialized;
    const geometry = partyBoardGeometry(inputs);
    layout.style.setProperty("--wb-group-height", geometry.height + "px");
    gameRoot.dataset.groupDirection = inputs.direction;
    gameRoot.dataset.groupArrangement = geometry.arrangement;
    strip.hidden = !geometry.companions.length;
    if (geometry.dogStrip) place(strip,{x:8,y:geometry.dogStrip.y,width:geometry.width-16,height:geometry.dogStrip.height});
    for (const box of geometry.boards) {
      const {root, dogRoot} = rails.get(members[box.seat].groupSeat);
      place(root,{...box,height:box.height+box.labelHeight});
      root.style.setProperty("--wb-group-label-h", box.labelHeight+"px");
      const dogBox = geometry.companions.find(item=>item.seat===box.seat);
      if (dogRoot) {
        dogRoot.toggleAttribute("data-group-no-space", !dogBox);
        if (dogBox) place(dogRoot,dogBox);
      }
    }
  }
  function setPreferences(next = {}) {
    if ("direction" in next) mode = next.direction;
    if ("dogs" in next) companions = next.dogs;
    if ("dogSize" in next) size = next.dogSize;
    refresh();
  }
  function update(from, snapshot) {
    const item = aliases.get(from);
    if (ended || !item || item.own || item.disconnected || item.stage?.update(snapshot) === false) return false;
    return true;
  }
  function setConnected(from, connected) {
    const item = aliases.get(from);
    if (!item || item.own || ended) return;
    item.disconnected = !connected;
    item.root.toggleAttribute("data-group-disconnected", !connected);
    if (!connected) item.root.querySelector(".wb-group-live-combo")?.replaceChildren();
    if (!connected) {
      const grade = item.root.querySelector(".duel-peer-judgment");
      if (grade) grade.hidden = true;
    }
    if (!connected && item.state) item.state.textContent = "Disconnected";
  }
  function draw(now, stamp = win.performance.now()) {
    if (ended) return;
    if (stamp-lastDisplay >= 40) {
      lastDisplay = stamp;
      for (const [source, target] of localStats) if (source && target && source.textContent !== target.textContent) target.textContent = source.textContent;
      if (typeof mode === "function" || typeof companions === "function" || typeof size === "function") refresh();
    }
    for (const row of rails.values()) {
      if (row.own || row.disconnected) continue;
      row.stage?.draw?.(stamp, now);
      if (!row.dogRoot?.hasAttribute("data-group-no-space")) row.dog?.draw?.(now);
    }
  }
  function destroy() {
    if (ended) return;
    ended = true;
    win.cancelAnimationFrame(geometryFrame);
    rootResize?.disconnect();
    win.removeEventListener("resize",scheduleRefresh);
    for (const {node, anchor} of moved) {
      anchor.replaceWith(node);
      if (node === localDog) {
        node.classList.remove("wb-group-dog");
        node.removeAttribute("data-group-no-space");
        for (const variable of ["x","y","w","h"]) node.style.removeProperty("--wb-group-" + variable);
      }
    }
    for (const item of rails.values()) {
      item.stage?.close?.();
      item.dog?.close?.();
      if (!item.own) item.dogRoot?.remove();
      item.root.remove();
    }
    strip.remove();
    layout.style.removeProperty("--wb-group-height");
    for (const attr of ["data-group-board","data-group-players","data-group-direction","data-group-arrangement"]) gameRoot.removeAttribute(attr);
    aliases.clear();
    rails.clear();
  }
  return {update,draw,destroy,refresh,setPreferences,setConnected};
}
