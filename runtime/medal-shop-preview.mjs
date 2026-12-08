const modes = {
  flat: { label: "Classic 2D", caption: "Straight-on playfield" },
  perspective: { label: "Perspective", caption: "Angled 3D playfield" }
};
const tierLabels = { easy: "Easy", normal: "Normal", hard: "Hard", expert: "Expert" };
let nextPreview = 0;

export function mountMedalShopPreview(host, {
  name, flatUrl, perspectiveUrl, tier, owned, total, onBack, description, pieces = [],
  initialMode = "flat"
} = {}) {
  const d = host.ownerDocument;
  const prefix = "medal-shop-preview-" + ++nextPreview;
  const setName = typeof name === "string" && name.trim() ? name.trim() : "Skin collection";
  const urls = { flat: flatUrl, perspective: perspectiveUrl };
  const enabled = Object.keys(modes).filter(mode => typeof urls[mode] === "string" && urls[mode].trim());
  const tabs = new Map();
  let current;
  let disposed = false;

  function make(tag, className, value) {
    const node = d.createElement(tag);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  const section = make("section", "medal-shop-preview");
  const heading = make("h3", "medal-shop-preview-title", setName);
  heading.id = prefix + "-title";
  heading.tabIndex = -1;
  section.setAttribute("aria-labelledby", heading.id);

  if (typeof onBack === "function") {
    const back = make("button", "medal-shop-preview-back secondary");
    back.type = "button";
    const arrow = make("span", "", "←");
    arrow.setAttribute("aria-hidden", "true");
    back.append(arrow, make("span", "", "Back to skins"));
    back.addEventListener("click", () => { if (!disposed) onBack(); });
    section.append(back);
  }

  const head = make("div", "medal-shop-preview-head");
  const summary = make("div", "medal-shop-preview-summary");
  summary.append(make("span", "medal-shop-preview-kicker", "Collection preview"), heading);
  if (typeof description === "string" && description.trim())
    summary.append(make("p", "medal-shop-preview-description", description.trim()));
  head.append(summary);

  const status = make("div", "medal-shop-preview-status");
  const tierLabel = Object.hasOwn(tierLabels, tier) ? tierLabels[tier] : null;
  if (tierLabel) status.append(make("span", "medal-shop-preview-tier", tierLabel + " tier"));
  if (Number.isInteger(owned) && Number.isInteger(total) && total > 0) {
    const count = Math.min(total, Math.max(0, owned));
    status.append(make("span", "medal-shop-preview-owned", count + " / " + total + " owned"));
  }
  if (status.childElementCount) head.append(status);
  section.append(head);

  const display = make("div", "medal-shop-preview-display");
  const panel = make("div", "medal-shop-preview-panel");
  panel.id = prefix + "-panel";
  const caption = make("p", "medal-shop-preview-caption");
  caption.id = prefix + "-caption";
  const frame = make("div", "medal-shop-preview-frame");
  frame.setAttribute("aria-describedby", caption.id);
  panel.append(frame, caption);
  let tabBar;
  if (enabled.length > 1) {
    tabBar = make("div", "medal-shop-preview-views");
    tabBar.setAttribute("role", "tablist");
    tabBar.setAttribute("aria-label", "Playfield view");
    panel.setAttribute("role", "tabpanel");
    enabled.forEach(mode => {
      const button = make("button", "medal-shop-preview-tab secondary", modes[mode].label);
      button.id = prefix + "-" + mode;
      button.type = "button";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", panel.id);
      button.addEventListener("click", () => show(mode));
      button.addEventListener("keydown", event => {
        const offset = enabled.indexOf(mode);
        const next = {
          ArrowRight: enabled[(offset + 1) % enabled.length],
          ArrowLeft: enabled[(offset + enabled.length - 1) % enabled.length],
          Home: enabled[0],
          End: enabled.at(-1)
        }[event.key];
        if (!next || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        show(next);
        tabs.get(next)?.focus();
      });
      tabs.set(mode, button);
      tabBar.append(button);
    });
    display.append(tabBar);
  }
  display.append(panel);
  section.append(display);

  const entries = Array.isArray(pieces) ? pieces.filter(piece =>
    piece && typeof piece.label === "string" && piece.label.trim()) : [];
  if (entries.length) {
    const details = make("div", "medal-shop-preview-pieces");
    const title = make("h4", "", "In this collection");
    const list = make("ul", "medal-shop-preview-pieces-list");
    for (const piece of entries) {
      const row = make("li", "medal-shop-preview-piece");
      row.append(make("strong", "", piece.label.trim()));
      if (typeof piece.detail === "string" && piece.detail.trim())
        row.append(make("p", "", piece.detail.trim()));
      list.append(row);
    }
    details.append(title, list);
    section.append(details);
  }

  function show(mode) {
    if (disposed || mode === current || !enabled.includes(mode)) return;
    current = mode;
    for (const [view, button] of tabs) {
      button.setAttribute("aria-selected", String(view === current));
      button.tabIndex = view === current ? 0 : -1;
    }
    if (tabBar) panel.setAttribute("aria-labelledby", tabs.get(mode).id);
    caption.textContent = modes[mode].caption + " · Preview only";
    const image = make("img", "medal-shop-preview-image");
    image.decoding = "async";
    image.alt = setName + " in " + modes[mode].label;
    image.addEventListener("error", () => {
      if (!disposed && image.parentNode === frame)
        frame.replaceChildren(make("p", "medal-shop-preview-unavailable", "This preview could not be loaded."));
    }, { once: true });
    image.src = urls[mode];
    frame.replaceChildren(image);
  }

  if (enabled.length) show(enabled.includes(initialMode) ? initialMode : enabled[0]);
  else {
    frame.append(make("p", "medal-shop-preview-unavailable", "A gameplay preview isn’t available for this collection yet."));
    caption.textContent = "Preview only";
  }
  host.append(section);

  return {
    focus(mode) {
      if (disposed) return;
      if (tabs.has(mode)) {
        show(mode);
        tabs.get(mode).focus();
      } else heading.focus();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      section.remove();
    }
  };
}
