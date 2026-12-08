let catalogCount = 0;
const modes = [["flat","Classic 2D"],["perspective","Perspective 3D"]];
const roles = [[null,"Collections"],["notes","Notes"],["highway","Highways"],["background","Backgrounds"],["hud","Judgments & combo"]];
const pieceNames = {notes:"Notes",highway:"Highway",background:"Background",hud:"Judgments & combo"};
const pointsFormat = new Intl.NumberFormat("en");


export function mountMedalShopCatalog(host, {products = [], onOpen, onBuy, onClaim, onChange, challengeShortcut, filterHost, initialMode, initialRole, initialQuery} = {}) {
  const d = host.ownerDocument;
  const suffix = ++catalogCount;
  const node = (tag, cls, copy) => {
    const value = d.createElement(tag);
    if (cls) value.className = cls;
    if (copy !== undefined) value.textContent = copy;
    return value;
  };
  const root = node("div", "medal-shop-catalog");
  const controls = new Map();
  const buyControls = new Map();
  let mode = modes.some(([id]) => id === initialMode) ? initialMode : "flat";
  let role = roles.some(([id]) => id === initialRole) ? initialRole : null;
  let query = typeof initialQuery === "string" ? initialQuery : "";
  const filter = node("div", "medal-catalog-filters");
  filter.setAttribute("role", "region");
  filter.setAttribute("aria-label", "Browse cosmetic filters");
  function chooser(choices, label, cls, onChoose) {
    const group = node("div", cls);
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", label);
    const buttons = new Map();
    for (const [id,labelText] of choices) {
      const button = node("button", "", labelText);
      button.type = "button";
      button.addEventListener("click", () => onChoose(id));
      buttons.set(id,button);
      group.append(button);
    }
    return {group,buttons};
  }
  const modeChoice = chooser(modes,"Playfield view","medal-catalog-modes", id => {
    if (mode === id) return;
    mode = id;
    render(true);
  });
  const roleChoice = chooser(roles,"Cosmetic type","medal-catalog-roles", id => {
    if (role === id) return;
    role = id;
    render(true);
  });
  const searchLabel = node("label", "medal-catalog-search");
  const search = node("input", "medal-catalog-search-input");
  search.type = "search";
  search.placeholder = "e.g. jazz or neon";
  search.value = query;
  search.addEventListener("input", () => {
    query = search.value;
    render(true);
  });
  searchLabel.append(node("span", "", "Search cosmetics"), search);
  filter.append(modeChoice.group, roleChoice.group, searchLabel);
  const count = node("p", "medal-catalog-result-count");
  count.setAttribute("role", "status");
  const results = node("div", "medal-catalog-results");
  const summary=node("div","medal-catalog-summary");
  const challengeJump=node("button","medal-catalog-challenge-jump");
  challengeJump.type="button";challengeJump.hidden=true;
  challengeJump.addEventListener("click",()=>{
    const heading=results.querySelector('[data-catalog-kind="challenge"] h3');
    if(!heading)return;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"start"});
  });
  summary.append(count);
  (challengeShortcut??summary).append(challengeJump);
  root.append(filter,summary,results);
  function dockFilters(target) {
    const destination=target??root;
    if(filter.parentElement===destination)return;
    const focus=filter.contains(d.activeElement)?d.activeElement:null;
    destination.prepend(filter);
    if(focus?.isConnected&&!destination.closest("[hidden]"))focus.focus({preventScroll:true});
  }
  if(filterHost)dockFilters(filterHost);


  function appendGroup(items, title, lead, kind) {
    if (!items.length) return;
    const group = node("section", "medal-catalog-group");
    group.setAttribute("data-catalog-kind", kind);
    const heading = node("h3", "medal-catalog-heading", title);
    heading.id = "medal-catalog-" + kind + "-" + suffix;
    heading.tabIndex = -1;
    group.setAttribute("aria-labelledby", heading.id);
    const intro = node("p", "medal-catalog-lead", lead);
    const grid = node("ul", "medal-catalog-grid");
    group.append(heading);if(lead)group.append(intro);group.append(grid);
    results.append(group);
    for (const product of items) {
      const row = node("li", "medal-catalog-card");
      if(product.kind==="challenge"){
        row.dataset.catalogChallenge=product.challenge;
        const art=node("div","medal-catalog-art"), image=node("img","medal-catalog-image");
        image.alt=product.challenge==="locked"?"Locked":"";
        image.loading="lazy";image.decoding="async";image.src=product.artUrl;
        art.dataset.imageReady="true";art.append(image);
        const body=node("div","medal-catalog-body");
        if(product.name)body.append(node("h4","medal-catalog-name",product.name));
        body.append(node("p","medal-catalog-copy",product.status));
        if(product.challenge==="eligible"&&onClaim){
          const action=node("button","medal-catalog-action medal-catalog-action-buy","Claim free");
          action.type="button";controls.set(product.id,action);
          action.addEventListener("click",async()=>{
            if(action.disabled)return;
            action.disabled=true;
            try{await onClaim(product.id);}finally{action.disabled=false;}
          });
          body.append(action);
        }
        row.append(art,body);grid.append(row);continue;
      }
      const piece = role ? product.pieces?.[role] : null;
      const bundle = !role && product.kind !== "single" ? product.bundle : null;
      const offer = piece ?? bundle;
      const buyRole = bundle ? "all" : role;
      const collectionView=!role&&product.kind!=="single";
      if(collectionView)row.addEventListener("dblclick",event=>{
        if(event.target?.closest?.("button,a,input,select,textarea"))return;
        onOpen?.(product.id,controls.get(product.id),{mode,role});
      });
      if (piece) row.setAttribute("data-catalog-piece", role);
      if (bundle) row.setAttribute("data-catalog-bundle", "true");
      const art = node("div", "medal-catalog-art");
      art.setAttribute("aria-hidden", "true");
      const fallback = d.createElementNS("http://www.w3.org/2000/svg", "svg");
      fallback.setAttribute("viewBox", "0 0 64 64");
      fallback.setAttribute("fill", "none");
      fallback.setAttribute("stroke", "currentColor");
      fallback.setAttribute("stroke-width", "2");
      const path = d.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M9 35 32 19l23 16-23 16L9 35Zm0 8 23 16 23-16M25 14l7-9 7 9M12 19h8m24 0h8M32 29v12m-5-6h10");
      fallback.append(path);
      art.append(fallback);
      const modeArt = mode === "perspective" ? product.perspectiveArtUrl : product.flatArtUrl;
      const roleArt = role ? piece?.artUrl ?? product.pieceArt?.[role] : null;
      const imageUrl = (typeof roleArt === "string" ? roleArt : roleArt?.[mode]) || modeArt || product.artUrl;
      if (imageUrl) {
        const image = node("img", "medal-catalog-image");
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("load", () => art.setAttribute("data-image-ready", "true"));
        image.addEventListener("error", () => image.remove());
        image.src = imageUrl;
        art.append(image);
      }

      const body = node("div", "medal-catalog-body");
      const pieceName = piece?.name || pieceNames[role];
      const title = piece ? (product.kind === "single" ? product.name : product.name + " · " + pieceName) : product.name;
      const titleEl = node("h4", "medal-catalog-name", title);
      const badges = node("div", "medal-catalog-badges");
      if (product.tier) badges.append(node("span", "medal-catalog-tier", product.tier));
      if (offer) {
        const state = offer.owned === true ? "owned" : offer.eligible !== true ? "locked" :
          offer.affordable !== true ? "short" : "ready";
        row.setAttribute("data-piece-state", state);
        const statusText = state === "owned" ? bundle ? "Set complete" : "Owned" :
          state === "locked" ? offer.status || "Locked" :
          state === "short" ? "Not enough Medal Points" : offer.status || "Available";
        badges.append(node("span", "medal-catalog-piece-status", statusText));
      } else if (product.status) badges.append(node("span", "medal-catalog-status", product.status));
      if (!piece && Number.isInteger(product.total) && product.total > 0 && Number.isInteger(product.owned)) {
        const owned = Math.min(product.total, Math.max(0, product.owned));
        badges.append(node("span", "medal-catalog-owned", owned + "/" + product.total + " owned"));
      }
      if (product.genre) body.append(node("p", "medal-catalog-genre", product.genre));
      body.append(titleEl);
      if (!piece && product.description) body.append(node("p", "medal-catalog-copy", product.description));
      if (badges.childElementCount) body.append(badges);
      const actionLabel = piece ? "Inspect" : product.kind === "single" ? "View item" : "View collection";
      const action = node("button", "medal-catalog-action" + (offer ? " medal-catalog-action-inspect" : ""));
      action.type = "button";
      action.setAttribute("aria-label", actionLabel + ": " + title);
      const arrow = node("span", "medal-catalog-arrow", "→");
      arrow.setAttribute("aria-hidden", "true");
      action.append(node("span", "", actionLabel), arrow);
      action.addEventListener("click", () => onOpen?.(product.id, action, {mode,role}));
      if (offer) {
        const actions = node("div", "medal-catalog-piece-actions");
        if (offer.owned !== true && Number.isSafeInteger(offer.price) && offer.price >= 0) {
          const priceLabel = pointsFormat.format(offer.price) + " Medal Points";
          const button = node("button", "medal-catalog-action medal-catalog-action-buy");
          button.type = "button";
          button.disabled = typeof onBuy !== "function" || offer.eligible !== true || offer.affordable !== true;
          button.setAttribute("aria-label", (bundle ? "Buy set " : "Buy ") + title + " for " + priceLabel);
          button.append(node("span", "", bundle ? "Buy set" : "Buy"), node("strong", "", priceLabel));
          const requestPurchase = () => {
            if (!button.disabled) onBuy(product.id, button, {mode,role:buyRole});
          };
          button.addEventListener("click", event => {
            if ((event?.detail ?? 0) <= 1) requestPurchase();
          });
          if(!collectionView)row.addEventListener("dblclick", event => {
            if (event.target?.closest?.(".medal-catalog-piece-actions")) return;
            requestPurchase();
          });
          buyControls.set(product.id, button);
          actions.append(button);
        }
        actions.append(action);
        body.append(actions);
      } else body.append(action);
      controls.set(product.id, action);
      row.append(art, body);
      grid.append(row);
    }
  }

  const ids = new Set();
  const valid = products.filter(product => {
    if (!product?.id || (!product.name && product.kind!=="challenge") || ids.has(product.id)) return false;
    ids.add(product.id);
    return true;
  });
  const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{Mark}+/gu,"").toLowerCase();
  const searchIndex = new Map(valid.map(product => [product.id,normalize([
    product.name, product.genre, product.description, product.tier, product.status,
    ...(product.roles ?? []).map(id => roles.find(([key]) => key === id)?.[1]),
    ...Object.values(product.pieces ?? {}).map(piece => piece?.name)
  ].join(" "))]));
  function render(notify=false) {
    for (const [id,button] of modeChoice.buttons) button.setAttribute("aria-pressed", String(mode === id));
    for (const [id,button] of roleChoice.buttons) button.setAttribute("aria-pressed", String(role === id));
    const tokens = normalize(query).trim().split(/\s+/u).filter(Boolean);
    const visible = valid.filter(product => (!product.modes || product.modes.includes(mode)) &&
      (!role || product.roles?.includes(role)) &&
      tokens.every(token => searchIndex.get(product.id).includes(token)));
    controls.clear();
    buyControls.clear();
    results.replaceChildren();
    count.textContent = visible.length + (visible.length === 1 ? " result" : " results");
    const challenges=visible.filter(product=>product.kind==="challenge");
    challengeJump.hidden=!challenges.length;
    challengeJump.textContent=challenges.some(product=>product.challenge==="eligible")?"Claim a free reward ↓":
      challenges.some(product=>product.challenge==="locked")?"Locked challenge reward ↓":"Challenge rewards ↓";
    const cosmetics=visible.filter(product=>product.kind!=="challenge");
    if (role && cosmetics.some(product => product.pieces?.[role])) {
      appendGroup(cosmetics, roles.find(([id]) => id === role)[1],
        "Buy a piece on its own or inspect it first.", "piece");
    } else {
      appendGroup(cosmetics.filter(product => product.kind !== "single"), "Skin collections",
        "Explore themed looks for your playfield.", "collection");
    }
    appendGroup(challenges,"Challenge rewards","","challenge");
    if(!role||!cosmetics.some(product=>product.pieces?.[role])){
      appendGroup(cosmetics.filter(product => product.kind === "single"), "Individual cosmetics",
        "Pick out a single piece for your own mix.", "single");
    }
    if (!visible.length) {
      const empty = node("div", "medal-catalog-empty");
      empty.append(node("strong", "", valid.length ? "No matching cosmetics" : "No cosmetics to show"));
      if (valid.length && (tokens.length || role)) {
        const clear = node("button", "medal-catalog-action", "Clear search and category");
        clear.type = "button";
        clear.addEventListener("click", () => {
          search.value = query = "";
          role = null;
          render(true);
          search.focus();
        });
        empty.append(node("p", "", "Try another search or category."), clear);
      } else if (valid.length) empty.append(node("p", "", "Try the other playfield view."));
      results.append(empty);
    }
    if (notify) onChange?.({mode,role,query});
  }
  render();
  host.append(root);
  return {
    focus(id, {action = "inspect"} = {}) {
      const buyButton = action === "buy" ? buyControls.get(id) : null;
      ((buyButton && !buyButton.disabled ? buyButton : controls.get(id)) ??
        controls.values().next().value ?? modeChoice.buttons.get(mode))?.focus({preventScroll:true});
    },
    dockFilters,
    destroy() { challengeJump.remove();filter.remove();root.remove(); }
  };
}
