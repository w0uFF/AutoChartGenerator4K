const preview = document.createElement("dialog");
preview.className = "image-preview";
preview.setAttribute("aria-label", "Image preview");
preview.innerHTML = '<button type="button" aria-label="Close preview" autofocus>×</button><img alt="">';
document.body.append(preview);

const close = preview.querySelector("button");
const image = preview.querySelector("img");
let opener;
document.addEventListener("click", event => {
  const link = event.target.closest("a[data-image-preview]");
  if (!link || preview.open || event.defaultPrevented || event.button || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  opener = link;
  image.alt = link.closest("figure")?.querySelector("img")?.alt || link.dataset.imagePreview || "";
  image.src = link.href;
  preview.showModal();
  close.focus({ preventScroll: true });
});

close.addEventListener("click", () => preview.close());
preview.addEventListener("click", event => {
  if (event.target === preview) preview.close();
});
preview.addEventListener("keydown", event => event.stopPropagation());
preview.addEventListener("close", () => {
  image.removeAttribute("src");
  image.alt = "";
  opener?.focus({ preventScroll: true });
  opener = null;
});
