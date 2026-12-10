const modes = [
  ["mania", "WuffMania", "Four-key gameplay"],
  ["hero", "WuffHero", "Strum 4K &amp; 5K"],
  ["vr", "WuffbeatVR", "Motion controllers"]
];

const info = {
  customization: {
    hero: ["Choose your WuffHero highway", "Switch between 3D Perspective and Classic 2D in WuffHero without changing your WuffMania appearance.", "wuffhero/?settings=highway", "Open WuffHero highway"],
    vr: ["Choose your VR companion", "WuffbeatVR has its own companion and gameplay modifiers.", "vr-a/#dog", "Open VR customization"]
  }
};

export function settingsModeMarkup(category, original, { canNavigate = true } = {}) {
  const visibleModes = category === "controls" ? modes.slice(0, 2) : modes;
  const panel = id => `settings-mode-${category}-${id}`;
  return `<div class="settings-mode-nav" data-settings-mode="${category}">
    ${category === "controls" ? '<div class="controls-mode-caption">Game mode</div>' : ""}
    <div class="settings-mode-tabs" role="tablist" aria-label="${category === "controls" ? "Controls" : category === "speed" ? "Note scroll speed" : "Customization"} game mode">
      ${visibleModes.map(([id, name, subtitle], i) => `<button type="button" class="secondary settings-mode-tab" data-mode="${id}" role="tab" id="${panel(id)}-tab" aria-controls="${panel(id)}" aria-selected="${i===0}" tabindex="${i===0 ? "0" : "-1"}"><strong>${name}</strong><small>${subtitle}</small></button>`).join("")}
    </div>
    <div id="${panel("mania")}" role="tabpanel" aria-labelledby="${panel("mania")}-tab">${category === "controls" ? '<header class="mode-controls-heading"><h4>WuffMania controls</h4><p>Tap four lanes without strumming. Choose either input below.</p></header>' : ""}${original}</div>
    ${visibleModes.slice(1).map(([id]) => {
      if (category === "speed") return `<div id="${panel(id)}" role="tabpanel" aria-labelledby="${panel(id)}-tab" data-mode-speed="${id}" hidden></div>`;
      if (category === "controls") return `<div id="${panel(id)}" class="settings-group settings-mode-panel" role="tabpanel" aria-labelledby="${panel(id)}-tab" hidden><header class="mode-controls-heading"><h4>WuffHero controls</h4><p>Use a guitar or keyboard. Strum 4K and 5K share the same bindings; 4K ignores the orange fret.</p></header><div data-guitar-binding-editor></div></div>`;
      const [heading, description, href, label] = info[category][id];
      const action = canNavigate
        ? `<a class="secondary settings-mode-link" href="${href}">${label}</a><p class="settings-mode-link-note">Save any WuffMania changes before opening another mode.</p>`
        : '<p class="settings-mode-link-note">Return to the menu to open settings for another mode.</p>';
      return `<div id="${panel(id)}" class="settings-group settings-mode-panel" role="tabpanel" aria-labelledby="${panel(id)}-tab" hidden><h4>${heading}</h4><p>${description}</p>${action}</div>`;
    }).join("")}
  </div>`;
}

export function mountSettingsModeTabs(dialog, onChange) {
  const rails = [...dialog.querySelectorAll(".settings-mode-tabs")].map(rail => ({
    rail, tabs: [...rail.children]
  }));
  const byCategory = category => rails.find(row => row.rail.parentElement.dataset.settingsMode === category);
  const selected = group => group.tabs.find(tab => tab.dataset.mode === group.mode) ?? group.tabs[0];
  function select(next, category="controls", focus=null) {
    const group=byCategory(category);
    if(!group)return;
    group.mode=next;
    const active=selected(group);
    for(const tab of group.tabs){
      const current=tab===active;
      tab.tabIndex=current?0:-1;
      tab.setAttribute("aria-selected",String(current));
      group.rail.parentElement.querySelector("#"+tab.getAttribute("aria-controls")).hidden=!current;
    }
    onChange();
    focus?.focus({preventScroll:true});
  }
  for(const {rail,tabs} of rails){
    const category=rail.parentElement.dataset.settingsMode;
    tabs.forEach(tab=>tab.addEventListener("click",()=>select(tab.dataset.mode,category)));
    rail.addEventListener("keydown",event=>{
      const i=tabs.indexOf(event.target);
      if(i<0||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
      event.preventDefault();
      event.stopPropagation();
      const direction=getComputedStyle(rail).direction==="rtl"?-1:1;
      const delta=event.key==="ArrowRight"?direction:-direction;
      const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(i+delta+tabs.length)%tabs.length;
      select(tabs[next].dataset.mode,category,tabs[next]);
    });
  }
  const current=category=>selected(byCategory(category)).dataset.mode;
  return {isMain:(category="controls")=>current(category)==="mania",current,select};
}
