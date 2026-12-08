export const DUEL_COMIC_MS = 5600;
export const DUEL_COMIC_REPLY_MS = 2200;
export const DUEL_COMIC_HOLD_MS = 850;

const DOG_IDS = new Set(["beauceron", "corgi", "collie", "husky", "beagle", "swiss", "aussie", "malinois", "staffie"]);
const EXCHANGES = [
  ["Ready? I’ve got the beat.", "Then try to keep up."],
  ["I’m finding my groove.", "Good. You’ll need it."],
  ["No warm-up. Just rhythm.", "Glad we agree."],
  ["One track. Make it count.", "I plan to."],
  ["My paws know the way.", "Let’s see if they know the tempo."],
  ["I’ll meet you on the downbeat.", "Don’t be late."],
  ["They call this the quiet part.", "Not for long."],
  ["Let’s see who holds the groove.", "I’m not letting go."]
];
const PACK_EXCHANGES = [
  ["Four paws each. One beat together.", "Then let’s hear it."],
  ["Pack, count us in.", "We’ll meet you on the beat."],
  ["Everyone ready? Stay on the beat.", "That’s our cue, too."],
  ["We’ve got each other’s backs.", "Just don’t miss the downbeat."]
];
const LEAD_EXCHANGES = [
  ["Winner leads the band!", "Deal. Loser packs the cables."],
  ["I call lead guitar!", "You said that about the last sandwich."],
  ["Winner gets the front mic.", "Great. Mine always smells like dog."]
];
const SIGNAL_EXCHANGES = [
  ["Did the lights just clap back?", "Even the bulbs have rhythm now."],
  ["Did you hear that rumble?", "Wasn’t my belly this time."],
  ["Why’s the treat bowl humming?", "Finally. A snack with good timing."]
];
const TOGETHER_EXCHANGES = [
  ["Something’s off. Will you play beside me?", "Any time. Even if I lose."],
  ["Whatever that sound is, we face it together.", "Same band, remember? Count us in."],
  ["If the lights go, follow my count.", "I’ve got you. One, two…"]
];
const now = () => performance.now();
const space = event => event.code === "Space" || event.key === " " || event.key === "Spacebar";
const tidy = (value, limit) => typeof value === "string" ? Array.from(value.trim()).slice(0, limit).join("") : "";

function cast(list, single, fallback) {
  const rows = Array.isArray(list) ? list : single ? [single] : [];
  return rows.filter(row => row && typeof row === "object").slice(0, 4).map(row => ({
    id: DOG_IDS.has(row.id) ? row.id : null,
    name: tidy(row.name, 32) || fallback,
    player: tidy(row.player, 24)
  }));
}

export function duelComicScript({companion, rival, companions, rivals, stageIndex = 0, stageCount, runId = ""} = {}) {
  const players = cast(companions, companion, "Companion"), challengers = cast(rivals, rival, "Rival");
  if (!players.length || !challengers.length) return [];
  const pack = players.length > 1 || challengers.length > 1;
  let hash = 0;
  for (const char of String(runId).slice(0, 128)) hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
  const index = Number.isSafeInteger(stageIndex) && stageIndex >= 0 ? stageIndex : 0;
  const last = Number.isSafeInteger(stageCount) && stageCount >= 3 ? stageCount - 1 : 2;
  const lines = index === 0 ? LEAD_EXCHANGES : index >= last ? TOGETHER_EXCHANGES :
    index >= Math.max(1, Math.floor(last * .5)) ? SIGNAL_EXCHANGES : pack ? PACK_EXCHANGES : EXCHANGES;
  const exchange = lines[(hash + index) % lines.length];
  return [
    {kind:"companion", cast:players, speaker:(hash + index) % players.length, quote:exchange[0]},
    {kind:"rival", cast:challengers, speaker:(hash + index + 1) % challengers.length, quote:exchange[1]}
  ];
}

function element(tag, className, value) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (value) item.textContent = value;
  return item;
}

function portrait(row, isSpeaker) {
  const frame = element("div", "duel-comic-character");
  if (isSpeaker) frame.dataset.speaker = "";
  const art = element("span", "duel-comic-portrait");
  art.setAttribute("aria-hidden", "true");
  if (row.id) {
    const path = row.id === "husky" ? "gamine/idle.webp?v=1" : `idle/${row.id}.webp?v=4`;
    art.style.backgroundImage = `url(${new URL(`../assets/side-stage/${path}`, import.meta.url).href})`;
  } else art.classList.add("duel-comic-silhouette");
  const name = element("strong", "duel-comic-name", row.name);
  frame.append(art, name);
  if (row.player) frame.append(element("small", "duel-comic-player", row.player));
  return frame;
}

function panel({cast:actors, speaker, quote, kind}) {
  const frame = element("article", "duel-comic-panel");
  frame.dataset.side = kind;
  frame.setAttribute("aria-label", kind === "companion" ? "Your pack" : "Rival pack");
  const bubble = element("blockquote", "duel-comic-bubble");
  const who = actors[speaker];
  bubble.style.setProperty("--duel-speaker", `${(speaker + .5) / actors.length * 100}%`);
  bubble.append(element("cite", "duel-comic-speaker", who.name), element("p", null, quote));
  const pack = element("div", "duel-comic-pack");
  pack.style.setProperty("--duel-cast", actors.length);
  for (const [index, actor] of actors.entries()) pack.append(portrait(actor, index === speaker));
  frame.append(bubble, pack);
  return frame;
}

// Eat the release and OS repeats even when the skip resolves directly into gameplay.
function shieldSpaceRelease() {
  const detach = () => {
    clearTimeout(timeout);
    window.removeEventListener("keydown", down, true);
    window.removeEventListener("keyup", up, true);
  };
  const suppress = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  const down = event => {
    if (!space(event)) return;
    if (event.repeat) suppress(event);
    else detach();
  };
  const up = event => {
    if (!space(event)) return;
    suppress(event);
    detach();
  };
  const timeout = setTimeout(detach, 16000);
  window.addEventListener("keydown", down, true);
  window.addEventListener("keyup", up, true);
}

export function playCampaignDuelComic(options = {}) {
  return new Promise(resolve => {
    if (options.signal?.aborted) { resolve("aborted"); return; }
    const script = duelComicScript(options);
    if (!script.length || typeof document === "undefined") { resolve("finished"); return; }

    const dialog = element("dialog", "duel-comic");
    dialog.setAttribute("aria-label", "Rival encounter");
    const heading = element("header", "duel-comic-header");
    const index = Number.isSafeInteger(options.stageIndex) && options.stageIndex >= 0 ? options.stageIndex + 1 : 1;
    heading.append(element("span", "duel-comic-eyebrow", "CAMPAIGN · DUEL " + index), element("h2", null, script[1].cast.length > 1 ? "Face the rival pack" : "Face your rival"));
    const panels = element("div", "duel-comic-panels");
    const frames = script.map(panel);
    frames[1].dataset.unrevealed = "";
    frames[1].setAttribute("aria-hidden", "true");
    panels.append(...frames);
    const footer = element("footer", "duel-comic-footer");
    const skip = element("button", "duel-comic-skip");
    skip.type = "button";
    skip.setAttribute("aria-keyshortcuts", "Space");
    skip.setAttribute("aria-label", "Hold Space or press Enter to skip this scene");
    const key = element("kbd", "duel-comic-key", "Space");
    key.setAttribute("aria-hidden", "true");
    const label = element("span", "duel-comic-skip-label", "Hold to skip");
    const progress = element("span", "duel-comic-progress");
    progress.setAttribute("aria-hidden", "true");
    progress.append(element("i"));
    skip.append(key, label, progress);
    footer.append(skip);
    dialog.append(heading, panels, footer);

    const opened = now();
    const started = (typeof options.startedAt === "number" && Number.isFinite(options.startedAt)) ? Math.min(opened, options.startedAt) : opened;
    let raf, replyTimer, endTimer, holding = null, since = 0, done = false;
    const setProgress = value => skip.style.setProperty("--duel-skip-progress", value);
    const finish = outcome => {
      if (done) return;
      done = true;
      if (holding === "space") shieldSpaceRelease();
      cancelAnimationFrame(raf);
      clearTimeout(replyTimer);
      clearTimeout(endTimer);
      window.removeEventListener("keydown", beginKey, true);
      window.removeEventListener("keyup", endKey, true);
      window.removeEventListener("blur", abortHold);
      document.removeEventListener("visibilitychange", abortHold);
      options.signal?.removeEventListener("abort", abort);
      if (dialog.open) dialog.close();
      dialog.remove();
      if (outcome === "skipped") {
        try { options.onSkip?.(); } finally { resolve(outcome); }
      } else resolve(outcome);
    };
    const abort = () => finish("aborted");
    function tick(timestamp) {
      if (!holding || done) return;
      const fill = Math.min(1, Math.max(0, (timestamp - since) / DUEL_COMIC_HOLD_MS));
      setProgress(fill);
      if (fill >= 1) finish("skipped");
      else raf = requestAnimationFrame(tick);
    }
    function startHold(source) {
      if (holding || done) return;
      holding = source;
      since = now();
      setProgress(0);
      skip.dataset.holding = "";
      raf = requestAnimationFrame(tick);
    }
    function abortHold() {
      holding = null;
      cancelAnimationFrame(raf);
      delete skip.dataset.holding;
      setProgress(0);
    }
    function beginKey(event) {
      if (!space(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) startHold("space");
    }
    function endKey(event) {
      if (!space(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (holding === "space") abortHold();
    }
    function revealReply() {
      delete frames[1].dataset.unrevealed;
      frames[1].removeAttribute("aria-hidden");
    }

    skip.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      skip.setPointerCapture?.(event.pointerId);
      startHold(event.pointerId);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) skip.addEventListener(type, event => {
      if (holding === event.pointerId) abortHold();
    });
    // Keyboard Enter and AT click need an activation that doesn't require holding.
    skip.addEventListener("click", event => { if (event.detail === 0) finish("skipped"); });
    skip.addEventListener("contextmenu", event => event.preventDefault());
    dialog.addEventListener("cancel", event => event.preventDefault());
    dialog.addEventListener("close", abort);
    document.body.append(dialog);
    try { dialog.showModal(); }
    catch { finish("finished"); return; }
    skip.focus({preventScroll:true});
    options.signal?.addEventListener("abort", abort, {once:true});
    window.addEventListener("keydown", beginKey, true);
    window.addEventListener("keyup", endKey, true);
    window.addEventListener("blur", abortHold);
    document.addEventListener("visibilitychange", abortHold);
    const elapsed = now() - started;
    if (elapsed < DUEL_COMIC_REPLY_MS) replyTimer = setTimeout(revealReply, DUEL_COMIC_REPLY_MS - elapsed);
    else revealReply();
    endTimer = setTimeout(() => finish("finished"), Math.max(0, DUEL_COMIC_MS - elapsed));
  });
}
