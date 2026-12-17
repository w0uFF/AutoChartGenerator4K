let masteryCount = 0;

export function mountMedalShopMastery(host, {dogs = [], selected, status, onSelect} = {}) {
  const d = host.ownerDocument;
  const suffix = ++masteryCount;
  const node = (tag, cls, copy) => {
    const value = d.createElement(tag);
    if (cls) value.className = cls;
    if (copy !== undefined) value.textContent = copy;
    return value;
  };
  const root = node("section", "medal-shop-mastery");
  const heading = node("h3", "medal-mastery-heading", "Companion mastery");
  heading.id = "medal-mastery-title-" + suffix;
  root.setAttribute("aria-labelledby", heading.id);
  const intro = node("div", "medal-mastery-intro");
  const lead = node("p", "", "Choose a profile and play with a companion to earn Mastery for that dog.");
  const methods = node("ul", "medal-mastery-methods");
  for (const [label,copy] of [
    ["Campaign","Complete track objectives. Finish a route and beat the Boss Finale for a separate bonus per new difficulty, including easier ones on that route. Longer routes earn more."],
    ["Free Play","Set a new rank (A, S, SS or SSS) on an official track in WuffMania, WuffHero, WuffRun or WuffbeatVR. In WuffRun, finish the course with the same dog. In WuffbeatVR, play in a headset; previews do not count."],
  ]) {
    const row = node("li");
    row.append(node("strong","",label+": "),node("span","",copy));
    methods.append(row);
  }
  intro.append(lead,methods,node("p","medal-mastery-rule","Free Play keeps your best rank per track and companion across game modes. For the same track, only the larger award from Free Play or Campaign objectives counts."));
  const picker = node("div", "medal-mastery-picker");
  picker.setAttribute("role", "group");
  picker.setAttribute("aria-label", "Choose a companion to view");
  const progress = node("div", "medal-mastery-progress");
  const progressLabel = node("strong", "medal-mastery-dog");
  const meter = node("progress", "medal-mastery-meter");
  const progressCopy = node("span", "medal-mastery-next");
  progressCopy.setAttribute("aria-live", "polite");
  progress.append(progressLabel, progressCopy, meter);
  const steps = node("ol", "medal-mastery-steps");
  steps.setAttribute("aria-label", "Cosmetic purchase milestones");
  root.append(heading, intro, picker, progress, steps);
  host.append(root);

  const buttons = new Map();
  for (const {id, name} of dogs) {
    if (!id || buttons.has(id)) continue;
    const button = node("button", "medal-mastery-choice");
    button.type = "button";
    const sprite = node("span", "campaign-dog-art");
    sprite.setAttribute("data-companion-art", id);
    sprite.setAttribute("aria-hidden", "true");
    button.append(sprite, node("span", "medal-mastery-choice-name", name));
    button.addEventListener("click", () => { if (id !== selected) onSelect?.(id); });
    buttons.set(id, {button, name});
    picker.append(button);
  }

  function update(next = {}) {
    if ("selected" in next) selected = next.selected;
    if ("status" in next) status = next.status;
    const dog = buttons.get(selected);
    for (const [id, {button}] of buttons) button.setAttribute("aria-pressed", String(id === selected));
    progress.hidden = !dog || status?.valid !== true;
    steps.hidden = progress.hidden;
    steps.replaceChildren();
    if (progress.hidden) return;
    const points = Math.max(0, status.points ?? 0);
    const tiers = status.tiers ?? [];
    const nextTier = status.next;
    progressLabel.textContent = dog.name + " · " + points + " mastery";
    progressCopy.textContent = nextTier ? "Next: " + nextTier.label + " at " + nextTier.points : "All purchase milestones reached";
    meter.setAttribute("aria-label", (dog.name ?? "") + " mastery toward final cosmetic");
    meter.max = Math.max(1, ...tiers.map(tier => tier.points));
    meter.value = Math.min(points, meter.max);

    for (const [index, tier] of tiers.entries()) {
      const row = node("li", "medal-mastery-step");
      row.setAttribute("data-available", String(tier.available));
      const badge = node("span", "medal-mastery-step-count", String(index + 1));
      badge.setAttribute("aria-hidden", "true");
      const state = tier.available ? "Available to buy" : Math.min(points, tier.points) + "/" + tier.points + " mastery · Locked";
      const copy = node("div", "medal-mastery-step-copy");
      copy.append(node("strong", "", tier.label), node("span", "", state));
      row.append(badge, copy);
      steps.append(row);
    }
  }

  update();
  return {
    update,
    focus() { (buttons.get(selected) ?? buttons.values().next().value)?.button.focus(); },
    destroy() { root.remove(); }
  };
}
