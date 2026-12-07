import { normalizeDogDock, placeDogDock } from "../layout/dog-dock.mjs?v=849";
import { partyBoardGeometry } from "../layout/geometry.mjs?v=857";

const enabled = (value) => typeof value === "function" ? value() : value;
const labelFor = (member, seat) => String(member.nickname || member.name || "Player " + (seat + 1)).trim().slice(0, 40);
const botLevels = {easy:"Easy",normal:"Normal",hard:"Hard",expert:"Expert"};
export function groupParticipantLabel(member, seat=member.seat??0) {
  const name=labelFor(member,seat);
  return member.bot ? name.replace(/ \(Bot\)$/,"")+" · "+(botLevels[member.strength]??"Normal")+" Bot" : name;
}
const seatKey = (member, index) => member.seat ?? index;

export function mountGroupBoard({gameRoot, layout, localSlot, localDog, roster, seat, direction, dogs = true, dogSize = 57, dogDock = null, opponentZoom = 100, localZoom, observer = false, replayFocus = false, readLocalCombo, readLocalRank, paintLiveGrade, createPeerStage, createPeerDog, onWatchSeat, legacyDogGeometry = false}) {
  if (!gameRoot || !layout || !localSlot || !Array.isArray(roster) || roster.length < 1 || roster.length > 4)
    throw new TypeError("Group board requires the game layout and two to four fixed seats");
  if (gameRoot.hasAttribute("data-group-board")) throw new Error("Group board is already mounted");

  const members = roster.map((member, index) => ({...member, groupSeat: seatKey(member, index)})).sort((a,b) => a.groupSeat - b.groupSeat);
  let local = members.find(member => member.groupSeat === seat);
  const selectable=observer||replayFocus;
  if (!local || members.some((member, i) => !Number.isInteger(member.groupSeat) || member.groupSeat < 0 ||
      (i > 0 && member.groupSeat === members[i-1].groupSeat)))
    throw new TypeError("Expected distinct nonnegative group seats");

  const doc = gameRoot.ownerDocument, win = doc.defaultView;
  const rails = new Map(), aliases = new Map(), moved = [];
  const statSources=["#score","#maxCombo","#accuracy"].map(selector=>gameRoot.querySelector(selector));
  const localStats=statSources.map((source,index)=>({target:null,
    read:index===1 && typeof readLocalCombo==="function" ? ()=>String(readLocalCombo()) : ()=>source?.textContent}));
  let localRank = null, performanceDetails = null, performanceReadout = null;
  let rootResize = null, ended = false, previousGeometry = "", geometryFrame = 0, lastDisplay = 0, referenceWidth;
  let mode = direction, companions = dogs, size = dogSize, dockTransform=normalizeDogDock(dogDock);
  let dogTravel = null;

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

  const abbreviated = new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1});
  function compactValue(target,full){
    if (!target.closest("[data-group-narrow-stats]"))return full;
    if(target.hasAttribute("data-opponent-score") && full.length>5){
      const score=Number(full.replace(/\D/g,""));
      return Number.isFinite(score) ? abbreviated.format(score) : full;
    }
    return full;
  }
  gameRoot.setAttribute("data-group-board", "");
  gameRoot.dataset.groupPlayers = String(members.length);
  if(selectable)gameRoot.setAttribute("data-group-watch","");
  if(observer)localSlot.hidden=true;
  const strip = element("div", "wb-group-dog-strip");
  strip.setAttribute("aria-hidden", "true");
  layout.append(strip);
  try {
    for (const member of members) {
      const currentSeat = member.groupSeat, own = !observer && member === local, name = groupParticipantLabel(member, currentSeat);
      const root = element("section", "wb-group-rail");
      root.dataset.groupSeat = String(currentSeat);
      root.dataset.groupLocal = String(member === local);
      root.toggleAttribute("data-replay-unavailable",member.replayUnavailable===true);
      root.setAttribute("aria-label", `Player ${currentSeat + 1}: ${name}`);
      const header = element("div", "wb-group-track-head");
      const identity = element("span", "wb-group-track-id");
      const number = element("strong", "wb-group-seat", `P${currentSeat+1}${own ? " · YOU" : ""}`);
      const nickname = element("span", "wb-group-name", name);
      nickname.title = name;
      const rank = element("strong", "wb-group-rank live-grade-letter", "—");
      rank.setAttribute("data-opponent-rank", "");
      paintLiveGrade?.(rank, null);
      identity.append(number, nickname);
      header.append(identity);
      const stats = [statRow(header,"score","Score"),statRow(header,"combo","Combo"),statRow(header,"accuracy","Acc.")];
      const scoreTile=stats[0].parentElement, scoreHeader=element("span","wb-group-score-heading");
      scoreHeader.append(scoreTile.firstElementChild,rank);
      scoreTile.prepend(scoreHeader);
      const item = {root, member, own};
      rails.set(currentSeat, item);
      aliases.set(currentSeat, item);
      aliases.set(String(currentSeat), item);
      for (const id of [member.id, member.playerId, member.clientId]) if (id != null) aliases.set(id, item);
      if(own){
        header.dataset.hudGroupStats="";
        performanceDetails=element("details","wb-group-performance-details");
        const summary=element("summary","","Stats");
        summary.setAttribute("aria-label","More performance stats");
        performanceReadout=element("dl","wb-group-performance-more");
        const onToggle=()=>{
          if(performanceDetails.open)updateFullStats();
          else performanceReadout.replaceChildren();
        };
        performanceDetails.addEventListener("toggle",onToggle);
        performanceDetails.onkeydown=event=>{
          if(event.key!=="Escape"||!performanceDetails.open)return;
          event.stopPropagation();performanceDetails.open=false;summary.focus();
        };
        performanceDetails.append(summary,performanceReadout);
        identity.append(performanceDetails);
      }
      root.append(header);
      if (own) {
        localRank = rank;
        stats.forEach((value,i) => { localStats[i].target = value; });
        move(localSlot, root);
      } else {
        const board = element("canvas", "wb-group-canvas");
        board.width = 176; board.height = 288;
        board.setAttribute("aria-hidden","true");
        const state = element("small", "wb-group-state", member.replayUnavailable?"Not recorded":replayFocus?"Waiting for recorded updates":"Waiting for player");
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
      if(selectable&&onWatchSeat&&!member.replayUnavailable){
        const target=element("button","wb-group-track-watch");
        target.type="button";target.setAttribute("aria-label","Watch "+name+"’s highway");
        target.setAttribute("aria-pressed",String(member===local));
        target.onclick=()=>onWatchSeat(currentSeat);
        root.append(target);item.trackWatch=target;
      }
      layout.append(root);
      if (own && localDog) {
        // Keep sprites as direct children so the production atlas selectors still apply.
        item.dogRoot = localDog;
        item.dogRoot.classList.add("wb-group-dog");
        move(item.dogRoot, layout);
      } else if (!own && createPeerDog && !member.replayUnavailable) {
        item.dogRoot = element("div", "side-stage wb-group-dog");
        item.dogRoot.setAttribute("aria-hidden", "true");
        item.dogRoot.append(element("span", "stage-dog-nameplate"));
        layout.append(item.dogRoot);
        item.dog = createPeerDog(item.dogRoot, member);
      }
      if(item.dogRoot){
        const plate=item.dogRoot.querySelector(".stage-dog-nameplate");
        if(plate){plate.textContent=member.bot?labelFor(member,currentSeat).replace(/ \(Bot\)$/,""):name;plate.title=name;}
        if(selectable&&onWatchSeat&&!member.replayUnavailable){
          item.dogRoot.removeAttribute("aria-hidden");
          const target=element("button","wb-group-dog-watch");
          target.type="button";target.setAttribute("aria-label","Watch "+name);
          target.setAttribute("aria-pressed",String(member===local));
          target.onclick=()=>onWatchSeat(currentSeat);
          item.dogRoot.append(target);item.watch=target;
        }
      }
      if (!own && createPeerStage && !member.replayUnavailable) item.stage = createPeerStage(root, member, item.dog);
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
    const dock=gameRoot.querySelector(":scope > .game-top");
    const dockBox=dock?.getBoundingClientRect();
    const layoutTop=Math.max(0,layout.getBoundingClientRect().top);
    const footerHeight=gameRoot.querySelector(":scope > .game-bottom")?.getBoundingClientRect().height ?? 0;
    const footerDock=dockBox && dockBox.top>layoutTop+155 && dockBox.bottom>win.innerHeight*.68 && dockBox.height>0;
    const detachedDock=dock && ["fixed","absolute"].includes(win.getComputedStyle(dock).position);
    const fallbackBottom=win.innerHeight-footerHeight-(footerDock && !detachedDock ? dockBox.height : 0);
    const boardBottom=footerDock && detachedDock ? Math.min(fallbackBottom,dockBox.top-6) : fallbackBottom;
    const availableHeight=Math.floor(Math.max(212,boardBottom-layoutTop));
    const inputs = {width:availableWidth,height:availableHeight,count:members.length,localIndex:members.indexOf(local),
      direction:enabled(mode) || "down", dogs:Boolean(enabled(companions)),dogSize:enabled(size),wide:!gameRoot.hasAttribute("data-replay"),balancedFocus:!gameRoot.hasAttribute("data-replay"),fixedDogOrder:selectable,opponentZoom:enabled(opponentZoom),localZoom:enabled(localZoom),safeDogNames:!legacyDogGeometry&&!dockTransform};
    const serialized = JSON.stringify([inputs,dockTransform]);
    if (serialized === previousGeometry) return;
    previousGeometry = serialized;
    gameRoot.toggleAttribute("data-group-dog-clearance",inputs.safeDogNames);
    const geometry = partyBoardGeometry(inputs);
    const focus=geometry.boards[inputs.localIndex];
    referenceWidth=(observer?focus:geometry.boards[members.findIndex(member=>member.groupSeat===seat)]).referenceWidth;
    const left=Math.max(0,...geometry.boards.filter(peer=>peer.x<focus.x).map(peer=>peer.x+peer.width));
    const right=Math.min(geometry.width,...geometry.boards.filter(peer=>peer.x>focus.x).map(peer=>peer.x));
    const leftRoom=focus.x-left,rightRoom=right-focus.x-focus.width;
    const side=leftRoom>=200?"left":rightRoom>=200?"right":null;
    const full=inputs.balancedFocus&&!observer&&inputs.direction==="perspective"&&geometry.arrangement==="sides"&&focus.height>=465&&side;
    if(full){
      if(performanceDetails?.open)performanceDetails.open=false;
      const width=Math.min(224,(side==="left"?leftRoom:rightRoom)-22);
      gameRoot.dataset.groupPerformance=side;
      layout.style.setProperty("--wb-group-performance-x",(side==="left"?focus.x-width-12:focus.x+focus.width+12)+"px");
      layout.style.setProperty("--wb-group-performance-y",(focus.y+focus.labelHeight+focus.height/2)+"px");
      layout.style.setProperty("--wb-group-performance-width",width+"px");
    }else{
      delete gameRoot.dataset.groupPerformance;
    }
    layout.style.setProperty("--wb-group-height", geometry.height + "px");
    gameRoot.dataset.groupDirection = inputs.direction;
    gameRoot.dataset.groupArrangement = geometry.arrangement;
    const placed = placeDogDock(geometry.companions.map(box=>({...box,plateHeight:Math.max(28,box.plateHeight)})),geometry.width,geometry.height,dockTransform);
    dogTravel=placed ?? placeDogDock(geometry.companions.map(box=>({...box,plateHeight:Math.max(28,box.plateHeight)})),geometry.width,geometry.height,{x:50,y:0,size:100,turn:0});
    const dogBoxes=placed?.tiles??geometry.companions;
    strip.hidden = !geometry.companions.length || Boolean(placed);
    if (geometry.dogStrip) place(strip,{x:8,y:geometry.dogStrip.y,width:geometry.width-16,height:geometry.dogStrip.height});
    for (const box of geometry.boards) {
      const {root, dogRoot} = rails.get(members[box.seat].groupSeat);
      place(root,{...box,height:box.height+box.labelHeight});
      root.toggleAttribute("data-group-compact-stats",box.width<154 || box.labelHeight<44);
      root.toggleAttribute("data-group-narrow-stats",box.width<156);
      root.style.setProperty("--wb-group-label-h", box.labelHeight+"px");
      const dogBox=dogBoxes.find(item=>item.seat===box.seat);
      if (dogRoot) {
        dogRoot.toggleAttribute("data-group-no-space", !dogBox);
        dogRoot.toggleAttribute("data-group-dock-moved",Boolean(placed));
        if(dogBox){
          place(dogRoot,dogBox);
          if(!legacyDogGeometry&&!placed){
            dogRoot.style.setProperty("--wb-group-plate-size",dogBox.nameplateHeight+"px");
            dogRoot.style.setProperty("--wb-group-plate-gap",dogBox.nameplateGap+"px");
          }else{
            dogRoot.style.removeProperty("--wb-group-plate-size");
            dogRoot.style.removeProperty("--wb-group-plate-gap");
          }
          if(placed)dogRoot.style.setProperty("--wb-group-dock-plate-size",Math.max(1,dogBox.plateHeight-2)+"px");
          else dogRoot.style.removeProperty("--wb-group-dock-plate-size");
          if(dogBox.turn){dogRoot.style.rotate=dogBox.turn+"deg";dogRoot.dataset.groupDogTurn=String(dogBox.turn);}
          else{dogRoot.style.removeProperty("rotate");delete dogRoot.dataset.groupDogTurn;}
        }
      }
    }
  }
  function setFocus(seat){
    if(!selectable||ended)return false;
    const target=members.find(member=>member.groupSeat===seat);
    if(!target||target.replayUnavailable)return false;
    local=target;
    for(const [key,row] of rails){row.root.dataset.groupLocal=String(key===seat);row.watch?.setAttribute("aria-pressed",String(key===seat));row.trackWatch?.setAttribute("aria-pressed",String(key===seat));}
    refresh();
    return true;
  }
  function setPreferences(next = {},time) {
    const changed="direction" in next && enabled(mode)!==enabled(next.direction);
    if ("direction" in next) mode = next.direction;
    if ("dogs" in next) companions = next.dogs;
    if ("dogSize" in next) size = next.dogSize;
    if ("dogDock" in next) dockTransform=normalizeDogDock(next.dogDock);
    refresh();
    if(changed&&Number.isFinite(time))for(const row of rails.values())row.stage?.syncView?.(time);
  }
  function update(from, snapshot, stamp) {
    const item = aliases.get(from);
    if (ended || !item || item.own || item.disconnected || item.stage?.update(snapshot, stamp) === false) return false;
    return true;
  }
  function setConnected(from, connected, reason) {
    const item = aliases.get(from);
    if (!item || item.own || ended) return;
    item.disconnected = !connected;
    item.root.toggleAttribute("data-group-disconnected", !connected);
    if (!connected) item.root.querySelector(".wb-group-live-combo")?.replaceChildren();
    if (!connected) {
      const grade = item.root.querySelector(".duel-peer-judgment");
      if (grade) grade.hidden = true;
    }
    if (!connected && item.state) item.state.textContent = reason==="left"?"Left the room":"Connection lost";
  }
  function updateFullStats() {
    if(!performanceReadout)return;
    const values=[["Max combo",statSources[1]?.textContent??"—"]];
    for(const row of gameRoot.querySelectorAll("#judges .judge-row")){
      const label=row.firstElementChild?.textContent?.trim(), value=row.lastElementChild?.textContent?.trim();
      if(label&&value)values.push([label,value]);
    }
    if(performanceReadout.childElementCount===values.length*2){
      values.forEach(([,value],i)=>{
        const node=performanceReadout.children[i*2+1];
        if(node.textContent!==value)node.textContent=value;
      });
    }else performanceReadout.replaceChildren(...values.flatMap(([label,value])=>[element("dt","",label),element("dd","",value)]));
  }
  function draw(now, stamp = win.performance.now()) {
    if (ended) return;
    if (stamp-lastDisplay >= 40) {
      lastDisplay = stamp;
      paintLiveGrade?.(localRank, readLocalRank?.());
      if(performanceDetails?.open)updateFullStats();
      for (const {read,target} of localStats) {
        const full=read();if(full==null || !target)continue;
        const value=compactValue(target,full);
        if(target.textContent!==value)target.textContent=value;
        if(target.title!==full)target.title=full;
      }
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
        node.querySelector(".wb-group-dog-watch")?.remove();
        node.setAttribute("aria-hidden","true");
        node.querySelector(".stage-dog-nameplate")?.removeAttribute("title");
        node.removeAttribute("data-group-no-space");
        node.removeAttribute("data-group-dock-moved");
        delete node.dataset.groupDogTurn;
        node.style.removeProperty("rotate");
        node.style.removeProperty("--wb-group-dock-plate-size");
        node.style.removeProperty("--wb-group-plate-size");
        node.style.removeProperty("--wb-group-plate-gap");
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
    for(const key of ["height","performance-width","performance-x","performance-y"])layout.style.removeProperty("--wb-group-"+key);
    for (const attr of ["data-group-board","data-group-players","data-group-direction","data-group-arrangement","data-group-performance","data-group-dog-clearance"]) gameRoot.removeAttribute(attr);
    if(selectable)gameRoot.removeAttribute("data-group-watch");
    if(observer)localSlot.hidden=false;
    aliases.clear();
    rails.clear();
  }
  return {update,draw,destroy,refresh,setPreferences,setConnected,setFocus,referenceWidth:()=>referenceWidth,dogDockTravel:()=>({width:dogTravel?.travelX,height:dogTravel?.travelY})};
}
