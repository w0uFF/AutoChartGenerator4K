import {dogSpecialtyGridMarkup} from "./settings-dogs.mjs?v=billie-shields";
import {STAGE_DOGS} from "./stage-dog-roster.mjs?v=1";
import {COMPANION_MASTERY_TIERS} from "./companion-mastery.mjs?v=finale-routes";

const root = globalThis.document?.querySelector(".guide-atlas");

export function normalizeGuideText(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function guideMatchScore(query, { title, keywords, copy }) {
  const clean = normalizeGuideText(query);
  if (!clean) return 0;
  const words = clean.split(" ");
  const t = normalizeGuideText(title);
  const k = normalizeGuideText(keywords);
  const c = normalizeGuideText(copy);
  if (words.some(word => !t.includes(word) && !k.includes(word) && !c.includes(word))) return 0;
  return 1 + (t.includes(clean) ? 18 : 0) + words.reduce((score, word) =>
    score + (t.includes(word) ? 7 : k.includes(word) ? 4 : 1), 0);
}

if (root) {
  const find = id => document.getElementById(id);
  const form = find("guideSearchForm");
  const input = find("guideSearch");
  const filter = find("guideFilter");
  const clear = find("guideClearSearch");
  const results = find("guideSearchResults");
  const list = find("guideSearchList");
  const status = find("guideSearchStatus");
  const nav = root.querySelector(".guide-atlas-nav");
  const layout = root.querySelector(".guide-atlas-layout");
  const measureGuide=()=>{
    if(root.hidden)return;
    root.style.setProperty("--guide-search-height",form.getBoundingClientRect().height+"px");
    root.style.setProperty("--guide-nav-height",nav.getBoundingClientRect().height+"px");
  };
  const measure=new ResizeObserver(measureGuide);
  measure.observe(form);measure.observe(nav);
  const scoreTabs = [...root.querySelectorAll(".guide-score-tabs [role=tab]")];
  const scorePanels = scoreTabs.map(tab => find(tab.getAttribute("aria-controls")));
  function selectScoringTab(index, {focus=false} = {}) {
    scoreTabs.forEach((tab,i) => {
      tab.setAttribute("aria-selected", String(i===index));
      tab.tabIndex = i === index ? 0 : -1;
      scorePanels[i].hidden = i !== index;
    });
    if (focus) scoreTabs[index]?.focus();
  }
  scoreTabs.forEach((tab,i) => {
    tab.addEventListener("click", () => selectScoringTab(i));
    tab.addEventListener("keydown", event => {
      const n = scoreTabs.length;
      const next = {ArrowRight:(i+1)%n, ArrowLeft:(i+n-1)%n, Home:0, End:n-1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      selectScoringTab(next,{focus:true});
    });
  });
  find("guideDogRoster").innerHTML = dogSpecialtyGridMarkup(STAGE_DOGS,{heading:"h4"});
  find("guideDogMilestones").innerHTML = COMPANION_MASTERY_TIERS.map(({points,label}) =>
    `<li><strong>${label}</strong><span>${points} Mastery</span></li>`
  ).join("");
  const chapters = [...root.querySelectorAll("[data-guide-chapter]")];
  const overview = chapters[0];
  const entries = [...root.querySelectorAll("[data-guide-entry]")].map(node => {
    const chapter = node.closest("[data-guide-chapter]");
    const heading = node.matches("h3") ? node : node.querySelector("h2, h3, summary");
    const adjacent = node.matches("h3")
      ? (() => {
          const notes = [];
          for (let sibling = node.nextElementSibling; sibling && !sibling.matches("h3"); sibling = sibling.nextElementSibling) notes.push(sibling.textContent);
          return notes.join(" ");
        })()
      : node.textContent;
    const teaser = (node.matches("h3") ? node.nextElementSibling?.textContent : node.querySelector(":scope > p, :scope > div > p")?.textContent)
      ?.trim().replace(/\s+/g, " ") || "";
    return { node, chapter, title: heading.textContent, keywords: node.dataset.guideKeywords, copy: adjacent, teaser };
  });
  const targets = new Map([...chapters, ...entries.map(entry => entry.node)].map(node => [node.id, node]));
  for (const chapter of chapters.slice(1)) {
    const outline = document.createElement("ul");
    outline.className = "guide-chapter-outline";
    outline.setAttribute("aria-label", "In this chapter");
    const preferred = entries.filter(entry => entry.chapter === chapter && !entry.node.matches("h3,[role=tabpanel]"));
    for (const entry of preferred) {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = "#" + entry.node.id;
      link.dataset.guideLink = "";
      link.textContent = entry.title;
      row.append(link);
      outline.append(row);
    }
    chapter.querySelector(".guide-chapter-head").after(outline);
  }
  function resetSearch() {
    input.value = filter.value = "";
    filter.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function alignReadingArea(){
    const position=layout.getBoundingClientRect().top;
    const railTop=parseFloat(getComputedStyle(nav).insetBlockStart);
    if(Number.isFinite(railTop)&&position<railTop-1){
      window.scrollBy({top:position-railTop,behavior:"instant"});
    }
  }
  function renderSearch() {
    const query = input.value.trim();
    const scope = filter.value;
    const searching = Boolean(query || scope);
    const entering=searching&&results.hidden;
    clear.hidden = results.hidden = !searching;
    list.replaceChildren();
    if (!searching) return;
    const matches = entries
      .filter(entry => !scope || entry.chapter.id === scope)
      .map(entry => ({ ...entry, score: query ? guideMatchScore(query, entry) : 1 }))
      .filter(entry => entry.score > 0)
      .sort((a, b) => b.score - a.score);
    status.textContent = matches.length
      ? `${matches.length} ${matches.length === 1 ? "topic" : "topics"} found`
      : "No topics found. Try fewer words or choose All chapters.";
    for (const match of matches) {
      const row = document.createElement("li");
      const link = document.createElement("a");
      const title = document.createElement("strong");
      const chapter = document.createElement("span");
      link.href = "#" + match.node.id;
      link.dataset.guideLink = "";
      title.textContent = match.title;
      chapter.textContent = find(match.chapter.getAttribute("aria-labelledby")).textContent;
      link.append(title, chapter);
      if (match.teaser) {
        const teaser = document.createElement("small");
        teaser.textContent = match.teaser.length > 126 ? match.teaser.slice(0, 123).replace(/\s+\S*$/, "") + "…" : match.teaser;
        link.append(teaser);
      }
      row.append(link);
      list.append(row);
    }
    if(entering)alignReadingArea();
  }
  function show(id, { move = false, write = false } = {}) {
    const target = targets.get(id) || overview;
    const chapter = target.closest("[data-guide-chapter]");
    for (const panel of chapters) panel.hidden = panel !== chapter;
    for (const link of nav.querySelectorAll("a")) {
      if (link.hash === "#" + chapter.id) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (write) {
      const url = new URL(location.href);
      url.searchParams.set("view", "guide");
      url.hash = target === overview ? "" : target.id;
      if (url.href !== location.href) history.pushState(history.state, "", url);
    }
    const scorePanel = target.closest("[role=tabpanel]");
    const panelIndex = scorePanels.indexOf(scorePanel);
    if (panelIndex >= 0) selectScoringTab(panelIndex);
    if (target !== chapter) {
      for (let ancestor = target; ancestor && ancestor !== chapter; ancestor = ancestor.parentElement) {
        if (ancestor.matches("details")) ancestor.open = true;
      }
    }
    if (move) {
      measureGuide();
      const focus = target.matches("h3") ? target : target.querySelector("h2, h3, summary") || target;
      if (!focus.matches("summary")) focus.tabIndex = -1;
      focus.focus({ preventScroll: true });
      if(target===chapter)alignReadingArea();
      else focus.scrollIntoView({ block: "start" });
    }
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    list.querySelector("a")?.click();
  });
  input.addEventListener("input", renderSearch);
  filter.addEventListener("change", renderSearch);
  clear.addEventListener("click", () => {
    resetSearch();
    input.focus();
  });
  root.addEventListener("click", event => {
    const link = event.target.closest("a[data-guide-link]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (link.closest(".guide-search-results")) {
      resetSearch();
    }
    show(link.hash.slice(1), { move: true, write: true });
  });
  const sync = () => {
    if (root.hidden) return;
    const id = location.hash.slice(1);
    show(id, { move: targets.has(id) });
  };
  window.addEventListener("popstate", sync);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["hidden"] });
  if (new URLSearchParams(location.search).get("view") === "guide") show(location.hash.slice(1));
}

if (root) {
  const shortcut = document.getElementById("navGuide");
  const landing = document.getElementById("landingGuide");
  if (shortcut && landing) {
    shortcut.hidden = false;
    shortcut.addEventListener("click", () => landing.click());
    const setCurrent = () => {
      if (root.hidden) shortcut.removeAttribute("aria-current");
      else shortcut.setAttribute("aria-current", "page");
    };
    new MutationObserver(setCurrent).observe(root, { attributes: true, attributeFilter: ["hidden"] });
    setCurrent();
  }
}
