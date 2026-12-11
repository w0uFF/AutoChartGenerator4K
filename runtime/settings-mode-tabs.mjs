const modes = [
  ["mania", "WuffMania", "Four-key gameplay"],
  ["hero", "WuffHero", "Strum 4K &amp; 5K"],
  ["vr", "WuffbeatVR", "Motion controllers"]
];

const appearance = {
  hero: `<div data-hero-appearance class="mode-appearance-editor"><div><h4>WuffHero highway</h4><p>Choose your view and surface without changing WuffMania.</p>
    <div class="mode-appearance-fields">
      <label>Highway view<select data-hero-view><option value="perspective">3D Perspective</option><option value="2d">Classic 2D</option></select></label>
      <label>Preview &amp; edit<select data-preview-frets><option value="4">Strum 4K</option><option value="5">Strum 5K</option></select></label>
      <label>Highway surface<select data-hero-surface></select></label>
    </div><p>Strum 4K and 5K share the view and keep separate surfaces.</p></div>
    <figure class="hero-highway-preview" data-preview-fret-count="4"><figcaption>Highway preview <span data-hero-preview-label></span></figcaption><div class="hero-highway-preview-stage"><canvas width="320" height="460" role="img" aria-label="WuffHero highway preview"></canvas></div></figure></div>`,
  vr: `<div data-vr-appearance class="mode-appearance-editor"><div><h4>WuffbeatVR customization</h4><p>Choose your companion and defaults for VR Free Play.</p>
    <div class="mode-appearance-fields">
      <label>Companion<select data-vr-dog></select></label>
      <label class="mode-appearance-check"><input type="checkbox" data-vr-gates> Agility gates</label>
      <label class="mode-appearance-check"><input type="checkbox" data-vr-haptics> Controller vibration</label>
    </div><p>Campaign uses your profile’s companion. Vibration requires support from your browser and controllers.</p></div></div>`
};

export function settingsModeMarkup(category, original) {
  const visibleModes = category === "controls" ? [...modes.slice(0,2), ["run","WuffRun","Jump, Slide &amp; Paw"]] : modes;
  const groupName={controls:"Controls",speed:"Note scroll speed",dogs:"Rival dog specialties",customization:"Customization"}[category];
  const panel = id => `settings-mode-${category}-${id}`;
  return `<div class="settings-mode-nav" data-settings-mode="${category}">
    ${category === "controls" ? '<div class="controls-mode-caption">Game mode</div>' : ""}
    <div class="settings-mode-tabs" role="tablist" aria-label="${groupName} game mode">
      ${visibleModes.map(([id, name, subtitle], i) => `<button type="button" class="secondary settings-mode-tab" data-mode="${id}" role="tab" id="${panel(id)}-tab" aria-controls="${panel(id)}" aria-selected="${i===0}" tabindex="${i===0 ? "0" : "-1"}"><strong>${name}</strong><small>${subtitle}</small></button>`).join("")}
    </div>
    <div id="${panel("mania")}" role="tabpanel" aria-labelledby="${panel("mania")}-tab">${category === "controls" ? '<header class="mode-controls-heading"><h4>WuffMania controls</h4><p>Tap four lanes without strumming. Choose either input below.</p></header>' : ""}${original}</div>
    ${visibleModes.slice(1).map(([id]) => {
      if (id === "run") return `<section id="${panel(id)}" class="settings-group settings-mode-panel" role="tabpanel" aria-labelledby="${panel(id)}-tab" hidden><header class="mode-controls-heading"><h4>WuffRun controls</h4><p>Change an action with a keyboard key, mouse button or controller. Controls and input hints save immediately and only affect WuffRun.</p></header><iframe data-run-binding-editor title="WuffRun quick controls" class="wuffrun-settings-frame"></iframe></section>`;
      if(category==="dogs"){
        const name=id==="hero"?"WuffHero":"WuffbeatVR";
        return `<section id="${panel(id)}" class="settings-group settings-mode-panel" role="tabpanel" aria-labelledby="${panel(id)}-tab" hidden><header class="mode-controls-heading"><h4>${name} rival specialties</h4><p>Not available yet. WuffMania specialties do not carry over to this mode.</p></header></section>`;
      }
      if (category === "speed") return `<div id="${panel(id)}" role="tabpanel" aria-labelledby="${panel(id)}-tab" data-mode-speed="${id}" hidden></div>`;
      if (category === "controls") return `<div id="${panel(id)}" class="settings-group settings-mode-panel" role="tabpanel" aria-labelledby="${panel(id)}-tab" hidden><header class="mode-controls-heading"><h4>WuffHero controls</h4><p>Use a guitar or keyboard. Strum 4K and 5K share the same bindings; 4K ignores the orange fret.</p></header><div data-guitar-binding-editor></div></div>`;
      return `<div id="${panel(id)}" class="settings-group settings-mode-panel" role="tabpanel" aria-labelledby="${panel(id)}-tab" hidden>${appearance[id]}</div>`;
    }).join("")}
  </div>`;
}

export function mountSettingsModeTabs(dialog, onChange) {
  const rails = [...dialog.querySelectorAll(".settings-mode-tabs")].map(rail => ({
    rail, tabs: [...rail.children]
  }));
  const byCategory = category => rails.find(row => row.rail.parentElement.dataset.settingsMode === category);
  const selected = group => group.tabs.find(tab => tab.dataset.mode === group.mode) ?? group.tabs[0];
  const scroller=dialog.querySelector(".settings-scroll");
  const bufferProperty="--mode-scroll-buffer";
  let scrollBuffer=0,unbufferedMax=0;
  function resetScrollBuffer(){
    scrollBuffer=0;
    scroller?.style.removeProperty(bufferProperty);
  }
  scroller?.addEventListener("scroll",()=>{
    if(scrollBuffer&&scroller.scrollTop<=unbufferedMax+1)resetScrollBuffer();
  });
  function select(next, category="controls", focus=null) {
    const group=byCategory(category);
    if(!group)return;
    const keepTop=focus&&scroller?scroller.scrollTop:null;
    if(keepTop!==null)resetScrollBuffer();
    group.mode=next;
    const active=selected(group);
    for(const tab of group.tabs){
      const current=tab===active;
      tab.tabIndex=current?0:-1;
      tab.setAttribute("aria-selected",String(current));
      group.rail.parentElement.querySelector("#"+tab.getAttribute("aria-controls")).hidden=!current;
    }
    onChange();
    if(keepTop!==null){
      // A shorter panel still needs enough space to keep the visible mode row stationary.
      unbufferedMax=Math.max(0,scroller.scrollHeight-scroller.clientHeight);
      if(keepTop>unbufferedMax){
        const provisional=Math.ceil(keepTop+scroller.clientHeight);
        scroller.style.setProperty(bufferProperty,provisional+"px");
        scrollBuffer=Math.max(0,Math.ceil(provisional+keepTop-(scroller.scrollHeight-scroller.clientHeight)));
        scroller.style.setProperty(bufferProperty,scrollBuffer+"px");
      }
      scroller.scrollTop=keepTop;
    }
    focus?.focus({preventScroll:true});
  }
  for(const {rail,tabs} of rails){
    const category=rail.parentElement.dataset.settingsMode;
    tabs.forEach(tab=>{
      tab.addEventListener("mousedown",event=>{if(event.button===0)event.preventDefault();});
      tab.addEventListener("click",()=>select(tab.dataset.mode,category,tab));
    });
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
  return {isMain:(category="controls")=>current(category)==="mania",current,select,resetScrollBuffer};
}
