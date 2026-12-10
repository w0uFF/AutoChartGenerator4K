const modes = [
  ["mania", "Wuffmania4K", "Four-key gameplay"],
  ["hero", "WuffHero", "Strum 4K &amp; 5K"],
  ["vr", "KibbleRunVR", "Motion controllers"]
];

const info = {
  controls: {
    hero: ["Set up your guitar or keyboard", "Both fret counts share the same frets, strum and pause bindings.", "wuffhero/?settings=controls", "Open WuffHero controls"],
    vr: ["Calibrate your VR controls", "Adjust each paw in KibbleRunVR or use Calibrate VR to check reach in your headset.", "vr-a/#calibration-settings", "Open VR calibration"]
  },
  customization: {
    hero: ["Choose your WuffHero highway", "Switch between 3D Perspective and Classic 2D in WuffHero without changing your Wuffmania4K appearance.", "wuffhero/?settings=highway", "Open WuffHero highway"],
    vr: ["Choose your VR companion", "KibbleRunVR has its own companion and gameplay modifiers.", "vr-a/#dog", "Open VR customization"]
  }
};

export function settingsModeMarkup(category, original, { canNavigate = true } = {}) {
  const panel = id => `settings-mode-${category}-${id}`;
  return `<div class="settings-mode-nav" data-settings-mode="${category}">
    <div class="settings-mode-tabs" role="tablist" aria-label="${category === "controls" ? "Controls" : "Customization"} game mode">
      ${modes.map(([id, name, subtitle], i) => `<button type="button" class="secondary settings-mode-tab" role="tab" id="${panel(id)}-tab" aria-controls="${panel(id)}" aria-selected="${i===0}" tabindex="${i===0 ? "0" : "-1"}"><strong>${name}</strong><small>${subtitle}</small></button>`).join("")}
    </div>
    <div id="${panel("mania")}" role="tabpanel" aria-labelledby="${panel("mania")}-tab">${original}</div>
    ${["hero", "vr"].map(id => {
      const [heading, description, href, label] = info[category][id];
      const action = canNavigate
        ? `<a class="secondary settings-mode-link" href="${href}">${label}</a><p class="settings-mode-link-note">Save any Wuffmania4K changes before opening another mode.</p>`
        : '<p class="settings-mode-link-note">Return to the menu to open settings for another mode.</p>';
      return `<div id="${panel(id)}" class="settings-group settings-mode-panel" role="tabpanel" aria-labelledby="${panel(id)}-tab" hidden><h4>${heading}</h4><p>${description}</p>${action}</div>`;
    }).join("")}
  </div>`;
}

export function mountSettingsModeTabs(dialog, onChange) {
  const rails = [...dialog.querySelectorAll(".settings-mode-tabs")].map(rail => ({
    rail, tabs: [...rail.children]
  }));
  let index = 0;
  function select(next, focus) {
    index = next;
    rails.forEach(({ rail, tabs }) => tabs.forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute("aria-selected", String(i === index));
      rail.parentElement.querySelector("#" + tab.getAttribute("aria-controls")).hidden = i !== index;
    }));
    onChange(index === 0);
    focus?.focus({ preventScroll: true });
  }
  for (const { rail, tabs } of rails) {
    tabs.forEach((tab, i) => tab.addEventListener("click", () => select(i)));
    rail.addEventListener("keydown", event => {
      const i = tabs.indexOf(event.target);
      if (i < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const direction = getComputedStyle(rail).direction === "rtl" ? -1 : 1;
      const delta = event.key === "ArrowRight" ? direction : -direction;
      const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
        : (i + delta + tabs.length) % tabs.length;
      select(next, tabs[next]);
    });
  }
  return { isMain: () => index === 0 };
}
