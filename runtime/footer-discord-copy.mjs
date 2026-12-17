const button = document.getElementById("footerDiscordCopy");
const status = document.getElementById("footerDiscordStatus");
let timer;
if (button && status) button.addEventListener("click", async () => {
  clearTimeout(timer);
  try {
    await navigator.clipboard.writeText(button.textContent.trim());
    status.textContent = "Copied!";
  } catch {
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(button);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = "Selected. Copy it with Ctrl+C or ⌘C.";
    } else {
      status.textContent = "Copy unavailable. Username: " + button.textContent.trim();
    }
  }
  status.hidden = false;
  timer = setTimeout(() => { status.hidden = true; }, 2500);
});
