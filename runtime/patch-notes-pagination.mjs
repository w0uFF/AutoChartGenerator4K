import {createPageJump,libraryPageLabels} from "./free-library-pages.mjs?v=patch-page-jump";
const controllers = new WeakMap();
const pageParam = "patchPage";

function readFragment(hash) {
  try {
    return decodeURIComponent(hash.replace(/^#/, ""));
  } catch {
    return "";
  }
}

export function getPatchPage(url, pagesById, total) {
  const linkedPage = pagesById.get(readFragment(url.hash));
  if (linkedPage) return linkedPage;
  const rawPage = url.searchParams.get(pageParam);
  if (!rawPage || !/^\d+$/.test(rawPage)) return 1;
  return Math.max(1, Math.min(total, Number(rawPage)));
}

export function getPatchPageUrl(current, page) {
  const url = new URL(current);
  if (page === 1) url.searchParams.delete(pageParam);
  else url.searchParams.set(pageParam, page);
  url.hash = "";
  return url;
}

export function mountPatchNotesPagination(root, { pageSize = 8 } = {}) {
  if (!root) return null;
  if (controllers.has(root)) return controllers.get(root);
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const entries = Array.from(root.querySelectorAll("article.patch-entry"));
  const recap = root.querySelector(".patch-entry:not(article)");
  const index = root.querySelector(".patch-index");
  if (!entries.length || !index) return null;

  const perPage = Math.max(1, Math.floor(pageSize) || 8);
  const total = Math.ceil(entries.length / perPage);
  const entriesById = new Map();
  const pagesById = new Map();
  function recordIds(entry, page) {
    for (const target of [entry, ...entry.querySelectorAll("[id]")]) {
      if (!target.id) continue;
      pagesById.set(target.id, page);
      entriesById.set(target.id, entry);
    }
  }
  entries.forEach((entry, i) => recordIds(entry, Math.floor(i / perPage) + 1));
  if (recap) recordIds(recap, 1);

  const chips = Array.from(index.querySelectorAll('a[href^="#"]'), (chip) => [
    chip, pagesById.get(readFragment(chip.getAttribute("href"))),
  ]);
  let page = 1;
  let scrollFrame;
  const pagers = total > 1 ? ["top", "bottom"].map((position) => {
    const nav = doc.createElement("nav");
    nav.className = `patch-pagination patch-pagination-${position}`;
    nav.setAttribute("aria-label", `Patch Notes pages (${position})`);
    const status = doc.createElement("span");
    status.className = "patch-pagination-status";
    status.setAttribute("role", "status");
    const links = doc.createElement("div");
    links.className = "patch-pagination-links";
    nav.append(status, links);
    if (position === "top") index.before(nav);
    else entries.at(-1).after(nav);
    const jump = createPageJump(doc, nav, targetPage => {
      navigate(targetPage, links, "Page "+targetPage, true, true);
    }, "patch-pagination-jump");
    return { nav, status, links, jump };
  }) : [];

  function scrollToEntry(entry, moveFocus) {
    win.cancelAnimationFrame(scrollFrame);
    scrollFrame = win.requestAnimationFrame(() => {
      if (!entry?.isConnected || entry.closest("[hidden]")) return;
      if (moveFocus) {
        const heading = entry.querySelector("h2") ?? entry;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      entry.scrollIntoView({ block: "start" });
    });
  }

  function navigate(targetPage, container, label, focus, scroll = false) {
    const { scrollX: left, scrollY: top } = win;
    win.cancelAnimationFrame(scrollFrame);
    if (targetPage !== page || win.location.hash) {
      win.history.pushState(win.history.state, "", getPatchPageUrl(win.location.href, targetPage));
    }
    render(targetPage);
    if (scroll) scrollToEntry(entries[(page - 1) * perPage], focus);
    else {
      if (focus) {
        const replacement = Array.from(container.children).find(control => control.hasAttribute("href") &&
          control.getAttribute("aria-label") === label) ?? container.querySelector('[aria-current="page"]');
        replacement?.focus({ preventScroll: true });
      }
      win.scrollTo({ left, top, behavior: "instant" });
    }
  }

  function addControl(container, title, targetPage, label, active = false) {
    const disabled = targetPage < 1 || targetPage > total;
    const link = doc.createElement(disabled ? "span" : "a");
    link.className = "patch-pagination-control";
    link.textContent = title;
    link.setAttribute("aria-label", label);
    if (disabled) {
      link.setAttribute("aria-disabled", "true");
      link.setAttribute("role", "link");
    } else {
      link.href = getPatchPageUrl(win.location.href, targetPage).href;
      if (active) link.setAttribute("aria-current", "page");
      link.addEventListener("click", (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        navigate(targetPage, container, label, doc.activeElement === link);
      });
    }
    container.append(link);
  }

  function render(nextPage) {
    page = nextPage;
    entries.forEach((entry, i) => { entry.hidden = Math.floor(i / perPage) + 1 !== page; });
    chips.forEach(([chip, chipPage]) => { if (chipPage) chip.hidden = chipPage !== page; });
    for (const { status, links, jump } of pagers) {
      jump.close();
      status.textContent = `Page ${page} of ${total}`;
      links.replaceChildren();
      addControl(links, "Previous", page - 1, "Previous page");
      for (const number of libraryPageLabels(page, total)) {
        if (number !== null) addControl(links, String(number), number, `Page ${number}`, number === page);
        else {
          const button=doc.createElement("button");
          button.className="patch-pagination-control";
          button.type="button";button.textContent="…";
          button.setAttribute("aria-label","Enter page number");
          button.setAttribute("aria-expanded","false");
          button.onclick=()=>jump.show(button,page,total);
          links.append(button);
        }
      }
      addControl(links, "Next", page + 1, "Next page");
    }
  }

  function sync({ scroll = false, historyNavigation = false } = {}) {
    if (root.closest("[hidden]")) return;
    const url = new URL(win.location.href);
    const previousPage = page;
    const linkedEntry = entriesById.get(readFragment(url.hash));
    render(getPatchPage(url, pagesById, total));
    if (scroll && linkedEntry) scrollToEntry(linkedEntry, false);
    else if (scroll && (url.searchParams.has(pageParam) || (historyNavigation && previousPage !== page))) {
      scrollToEntry(entries[(page - 1) * perPage], false);
    }
  }

  const onNavigation = () => sync({ scroll: true, historyNavigation: true });
  const controller = {
    sync,
    destroy() {
      win.cancelAnimationFrame(scrollFrame);
      win.removeEventListener("popstate", onNavigation);
      win.removeEventListener("hashchange", onNavigation);
      for (const { nav, jump } of pagers) { jump.close(); nav.remove(); }
      for (const entry of [...entries, recap].filter(Boolean)) entry.hidden = false;
      for (const [chip] of chips) chip.hidden = false;
      root.classList.remove("patch-paginated");
      controllers.delete(root);
    },
  };
  root.classList.add("patch-paginated");
  win.addEventListener("popstate", onNavigation);
  win.addEventListener("hashchange", onNavigation);
  controllers.set(root, controller);
  sync();
  return controller;
}
