const guide = document.getElementById("playerGuideView");
const topics = guide.querySelector(".guide-topics");
const root = document.scrollingElement;
const reserve = document.createElement("div");
reserve.id = "guideScrollReserve";
reserve.hidden = true;
reserve.setAttribute("aria-hidden", "true");
document.getElementById("menuFooter").after(reserve);

let reserved = 0;
function setReserve(height) {
  const size = Math.ceil(Math.max(0, height));
  if (size === reserved) return;
  reserved = size;
  reserve.style.blockSize = size + "px";
  reserve.hidden = !size;
}
function naturalBottom() {
  return Math.max(0, root.scrollHeight - reserved - root.clientHeight);
}

topics.addEventListener("click", event => {
  const summary = event.target.closest("summary");
  const details = summary?.parentElement;
  if (!details?.matches("details") || event.defaultPrevented) return;
  event.preventDefault();

  const top = window.scrollY;
  if (details.open) {
    const collapse = details.offsetHeight - summary.offsetHeight;
    if (top + collapse > naturalBottom()) setReserve(top + collapse - naturalBottom());
  }

  details.open = !details.open;
  // At the bottom, keep just enough scroll range to avoid clamping the viewport.
  setReserve(top - naturalBottom());
  if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: "instant" });
});

window.addEventListener("scroll", () => {
  if (reserved) setReserve(window.scrollY - naturalBottom());
}, { passive: true });

new MutationObserver(() => {
  if (guide.hidden) setReserve(0);
}).observe(guide, { attributes: true, attributeFilter: ["hidden"] });
