let catalogCount = 0;
const modes = [["flat","Classic 2D"],["perspective","Perspective 3D"]];
const roles = [[null,"All"],["notes","Notes"],["highway","Highways"],["background","Backgrounds"],["hud","Judgments & combo"]];


export function mountMedalShopCatalog(host, {products = [], onOpen, onChange, initialMode, initialRole, initialQuery} = {}) {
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
  filter.append(modeChoice.group, searchLabel, roleChoice.group);
  const count = node("p", "medal-catalog-result-count");
  count.setAttribute("role", "status");
  const results = node("div", "medal-catalog-results");
  root.append(filter, count, results);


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
    group.append(heading, intro, grid);
    results.append(group);
    for (const product of items) {
      const row = node("li", "medal-catalog-card");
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
      const roleArt = role ? product.pieceArt?.[role] : null;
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
      const titleEl = node("h4", "medal-catalog-name", product.name);
      const badges = node("div", "medal-catalog-badges");
      if (product.tier) badges.append(node("span", "medal-catalog-tier", product.tier));
      if (product.status) badges.append(node("span", "medal-catalog-status", product.status));
      if (Number.isInteger(product.total) && product.total > 0 && Number.isInteger(product.owned)) {
        const owned = Math.min(product.total, Math.max(0, product.owned));
        badges.append(node("span", "medal-catalog-owned", owned + "/" + product.total + " owned"));
      }
      if (product.genre) body.append(node("p", "medal-catalog-genre", product.genre));
      body.append(titleEl);
      if (product.description) body.append(node("p", "medal-catalog-copy", product.description));
      if (badges.childElementCount) body.append(badges);
      const actionLabel = kind === "single" ? "View item" : "View collection";
      const action = node("button", "medal-catalog-action");
      action.type = "button";
      action.setAttribute("aria-label", actionLabel + ": " + product.name);
      const arrow = node("span", "medal-catalog-arrow", "→");
      arrow.setAttribute("aria-hidden", "true");
      action.append(node("span", "", actionLabel), arrow);
      action.addEventListener("click", () => onOpen?.(product.id, action, {mode,role}));
      body.append(action);
      controls.set(product.id, action);
      row.append(art, body);
      grid.append(row);
    }
  }

  const ids = new Set();
  const valid = products.filter(product => {
    if (!product?.id || !product.name || ids.has(product.id)) return false;
    ids.add(product.id);
    return true;
  });
  const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{Mark}+/gu,"").toLowerCase();
  const searchIndex = new Map(valid.map(product => [product.id,normalize([
    product.name, product.genre, product.description, product.tier, product.status,
    ...(product.roles ?? []).map(id => roles.find(([key]) => key === id)?.[1])
  ].join(" "))]));
  function render(notify=false) {
    for (const [id,button] of modeChoice.buttons) button.setAttribute("aria-pressed", String(mode === id));
    for (const [id,button] of roleChoice.buttons) button.setAttribute("aria-pressed", String(role === id));
    const tokens = normalize(query).trim().split(/\s+/u).filter(Boolean);
    const visible = valid.filter(product => (!product.modes || product.modes.includes(mode)) &&
      (!role || product.roles?.includes(role)) &&
      tokens.every(token => searchIndex.get(product.id).includes(token)));
    controls.clear();
    results.replaceChildren();
    count.textContent = visible.length + (visible.length === 1 ? " result" : " results");
    appendGroup(visible.filter(product => product.kind !== "single"), "Skin collections",
      "Explore themed looks for your playfield.", "collection");
    appendGroup(visible.filter(product => product.kind === "single"), "Individual cosmetics",
      "Pick out a single piece for your own mix.", "single");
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
    focus(id) { (controls.get(id) ?? controls.values().next().value ?? modeChoice.buttons.get(mode))?.focus({preventScroll:true}); },
    destroy() { root.remove(); }
  };
}
