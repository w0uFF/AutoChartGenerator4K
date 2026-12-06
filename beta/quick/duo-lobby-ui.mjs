const dogsKey = "wuffbeat-group-show-dogs";
let fallbackDogs = true;

export function showDuoLobbyDogs() {
  try { return localStorage.getItem(dogsKey) !== "off"; } catch { return fallbackDogs; }
}

export function mountDuoLobbyUI(root) {
  const local = root?.querySelector("#roomPlayerLocal");
  const remote = root?.querySelector("#roomPlayerRemote");
  const legacy = root?.querySelector("#roomLobbyControls");
  const policy = root?.querySelector("#roomLobbyPolicy");
  const transfer = root?.querySelector("#roomTransferHost");
  const roster = root?.querySelector("#roomPlayers");
  if (!local || !remote || !legacy || !policy || !transfer || !roster || roster.hasAttribute("data-duo-roster")) return;
  const doc = root.ownerDocument, peerName = remote.querySelector("[data-player-name]");
  const make = (name, className, value) => {
    const node = doc.createElement(name);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  };
  const names = [local, remote].map((row, i) => {
    const name = row.querySelector("[data-player-name]"), caption = row.querySelector("[data-player-caption]");
    const state = row.querySelector("[data-player-ready]");
    const crown = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = doc.createElementNS(crown.namespaceURI, "path");
    crown.setAttribute("class", "group-host-crown");
    crown.setAttribute("viewBox", "0 0 24 24");
    crown.setAttribute("aria-label", "Host");
    crown.setAttribute("role", "img");
    path.setAttribute("d", "m2 6 5 4 5-6 5 6 5-4-3 12H5z");
    crown.append(path);
    const you = i === 0 ? make("span", "duo-you", " (you)") : null;
    name.before(crown);
    if (you) name.after(you);
    const badge = make("small", "duo-ready");
    row.append(badge);
    return {name,caption,state,crown,badge};
  });
  const actions = make("details","group-player-actions duo-player-actions");
  const trigger = make("summary","","⋯");
  const controls = make("div","group-player-menu");
  const grant = make("button"), handoff = make("button","","Transfer host");
  grant.type = handoff.type = "button";
  controls.append(handoff,grant);
  actions.append(trigger,controls);
  remote.append(actions);

  const dogs = make("label","group-dogs-toggle duo-dogs-toggle");
  const dogsField = make("input");
  dogsField.type = "checkbox";dogsField.setAttribute("role","switch");
  const knob = make("span","group-dogs-knob");knob.setAttribute("aria-hidden","true");
  dogs.append(make("span","","Show dogs on my screen"),dogsField,knob);
  roster.after(dogs);
  function paintDogs() {
    dogs.hidden = roster.hidden;
    dogsField.checked = showDuoLobbyDogs();
  }
  dogsField.addEventListener("change",()=>{
    const groupDogs=root.querySelector("#groupBetaShowDogs");
    fallbackDogs=dogsField.checked;
    try { localStorage.setItem(dogsKey,dogsField.checked?"on":"off"); } catch {}
    if(groupDogs)groupDogs.checked=dogsField.checked;
  });
  root.querySelector("#groupBetaShowDogs")?.addEventListener("change",event=>{
    fallbackDogs=dogsField.checked=event.currentTarget.checked;
  });
  doc.defaultView?.addEventListener("storage",event=>{if(event.key===dogsKey)paintDogs();});

  const update = () => {
    const connected = root.hasAttribute("data-room-connected");
    for (const [i,{name,caption,state,crown,badge}] of names.entries()) {
      crown.toggleAttribute("hidden",!caption.textContent.startsWith("Host")||!name.textContent||i===1&&!connected);
      name.title = name.textContent;
      const full = state.textContent;
      const connecting=!connected&&i===1;
      const text=connecting ? "Connecting" : full.startsWith("Playing") ? "Playing" : full.startsWith("Finished") ? "Finished" :
        full.startsWith("Ready") ? "Ready" : "Not ready";
      badge.dataset.state = /^(Ready|Playing|Finished)$/.test(text) ? "ready" : "not-ready";
      if (badge.textContent !== text) badge.textContent = text;
      const readable=connecting ? text : full || text;
      badge.title = readable;
      badge.setAttribute("aria-label",readable);
    }
    const label="Manage "+(peerName.textContent||"player");
    trigger.title=label;trigger.setAttribute("aria-label",label);
    actions.hidden = !connected || legacy.hidden || transfer.hidden;
    if(actions.hidden)actions.open=false;
    handoff.disabled=transfer.disabled;
    grant.disabled=policy.disabled;
    const labelGrant=policy.value==="both"?"Revoke song access":"Allow song selection";
    if(grant.textContent!==labelGrant)grant.textContent=labelGrant;
    paintDogs();
  };
  function closeMenu() {
    actions.open=false;
    if(!actions.hidden)trigger.focus({preventScroll:true});
  }
  grant.addEventListener("click",()=>{
    if(actions.hidden||policy.hidden||policy.disabled)return;
    policy.value=policy.value==="both"?"host":"both";
    policy.dispatchEvent(new Event("change",{bubbles:true}));
    update();
    closeMenu();
  });
  handoff.addEventListener("click",()=>{
    if(actions.hidden||transfer.hidden||transfer.disabled)return;
    closeMenu();
    transfer.click();
  });
  doc.addEventListener("click",event=>{if(actions.open&&!actions.contains(event.target))actions.open=false;});
  actions.addEventListener("keydown",event=>{
    if(event.key!=="Escape"||!actions.open)return;
    event.preventDefault();event.stopPropagation();closeMenu();
  });
  const observer = new MutationObserver(update);
  observer.observe(root,{attributes:true,attributeFilter:["data-room-connected"]});
  for (const node of [legacy, transfer, policy, roster]) observer.observe(node,{attributes:true,attributeFilter:["hidden","disabled"]});
  for (const {name,caption,state} of names) {
    for (const node of [name,caption,state]) observer.observe(node,{characterData:true,childList:true,subtree:true});
  }
  roster.setAttribute("data-duo-roster","");
  legacy.classList.add("duo-legacy-controls");
  update();
}
