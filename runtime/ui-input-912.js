(() => {
  const root = document.documentElement;
  const set = mode => { if (root.dataset.wbInput !== mode) root.dataset.wbInput = mode; };
  window.addEventListener("pointerdown", () => set("pointer"), { capture: true, passive: true });
  window.addEventListener("dragstart", event => {
    const source=event.target;
    if(source?.matches?.("img:not([draggable=true])")&&source.closest("#menu,#game,body>header,dialog"))event.preventDefault();
  }, { capture: true });
  window.addEventListener("keydown", event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Tab" ||
      /^(?:Arrow(?:Up|Down|Left|Right)|Home|End)$/.test(event.key) &&
        event.target?.closest?.("select,summary,[role=tab],[role=tablist],[role=listbox],[role=menu],input[type=range],input[type=radio]")) {
      set("keyboard");
    }
  }, { capture: true });
})();
