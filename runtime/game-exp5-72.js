// src/audio-trim-dialog.js
var activeDialogs = /* @__PURE__ */ new WeakMap();
function validateAudioTrim(start2, end, duration, minimum = 2) {
  if (!Number.isFinite(start2) || !Number.isFinite(end)) return "Enter a start and end time.";
  if (start2 < 0 || end > duration) return "Keep both times within the original audio.";
  if (end <= start2) return "The end must be after the start.";
  if (end - start2 + 1e-9 < Math.min(duration, minimum)) return `Keep at least ${minimum} seconds of audio.`;
  return "";
}
function openAudioTrimDialog({ modal: modal2, show, close, file, buffer, onApply, onCancel, minimum = 2 }) {
  const duration = buffer.duration;
  activeDialogs.get(modal2)?.();
  show(`<section class="library-modal audio-trim-dialog" id="audioTrimDialog">
    <span class="eyebrow">CHART STUDIO \xB7 OPTIONAL</span>
    <h2>Trim intro and outro</h2>
    <p>Choose the part you want to play. WuffBeat uses that section for the chart and leaves your original file untouched.</p>
    <div class="audio-trim-preview">
      <audio id="audioTrimPreview" controls preload="metadata" aria-label="Original audio preview"></audio>
      <button type="button" class="secondary" id="audioTrimPlayRange">Preview selection</button>
    </div>
    <div class="audio-trim-fields">
      <div>
        <label for="audioTrimStart">Start (seconds)</label>
        <input id="audioTrimStart" type="number" min="0" step="any" inputmode="decimal" value="0">
        <button type="button" class="secondary" id="audioTrimSetStart">Use playback time as start</button>
      </div>
      <div>
        <label for="audioTrimEnd">End (seconds)</label>
        <input id="audioTrimEnd" type="number" min="0" step="any" inputmode="decimal">
        <button type="button" class="secondary" id="audioTrimSetEnd">Use playback time as end</button>
      </div>
    </div>
    <p id="audioTrimStatus" class="audio-trim-status" role="status" aria-live="polite"></p>
    <div class="modal-actions">
      <button type="button" class="primary" id="audioTrimApply">Continue</button>
      <button type="button" class="secondary" id="audioTrimReset">Reset</button>
      <button type="button" class="secondary" id="audioTrimCancel">Cancel</button>
    </div>
  </section>`, {});
  const root = modal2.querySelector("#audioTrimDialog");
  const get = (id) => root.querySelector(`#audioTrim${id}`);
  const audio = get("Preview"), start2 = get("Start"), end = get("End");
  const status = get("Status"), apply = get("Apply"), preview2 = get("PlayRange");
  const reset = get("Reset"), cancel = get("Cancel"), setStart = get("SetStart"), setEnd = get("SetEnd");
  const url = URL.createObjectURL(file);
  let disposed = false, applying = false, rangeEnd = null;
  start2.max = end.max = end.value = String(duration);
  audio.src = url;
  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    modal2.removeEventListener("close", externalClose);
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
    if (activeDialogs.get(modal2) === dispose) activeDialogs.delete(modal2);
  }
  function externalClose() {
    if (modal2.open) return;
    dispose();
    if (!applying) onCancel?.();
  }
  const observer = new MutationObserver(() => {
    if (!modal2.contains(root)) dispose();
  });
  observer.observe(modal2, { childList: true, subtree: true });
  modal2.addEventListener("close", externalClose);
  activeDialogs.set(modal2, dispose);
  const readRange = () => ({ start: start2.valueAsNumber, end: end.valueAsNumber });
  function render() {
    const range = readRange();
    const error2 = validateAudioTrim(range.start, range.end, duration, minimum);
    const trimmed = range.start > 0 || range.end < duration;
    apply.disabled = applying || Boolean(error2);
    preview2.disabled = applying || Boolean(error2);
    reset.disabled = applying;
    cancel.disabled = applying;
    start2.disabled = end.disabled = setStart.disabled = setEnd.disabled = applying;
    apply.textContent = trimmed ? "Use trimmed audio" : "Use entire audio";
    status.textContent = applying ? "Preparing your audio\u2026" : error2 || `${(range.end - range.start).toFixed(2)} s selected`;
    status.dataset.error = String(Boolean(error2) && !applying);
    return error2;
  }
  function useTime(input) {
    input.value = String(Math.max(0, Math.min(duration, Math.round(audio.currentTime * 1e3) / 1e3)));
    render();
  }
  start2.oninput = end.oninput = render;
  setStart.onclick = () => useTime(start2);
  setEnd.onclick = () => useTime(end);
  reset.onclick = () => {
    start2.value = "0";
    end.value = String(duration);
    render();
  };
  preview2.onclick = async () => {
    if (render()) return;
    const range = readRange();
    try {
      audio.currentTime = range.start;
      rangeEnd = range.end;
      await audio.play();
    } catch {
      if (disposed || applying) return;
      rangeEnd = null;
      status.textContent = "Could not play the preview. You can still select times manually.";
      status.dataset.error = "true";
    }
  };
  audio.addEventListener("timeupdate", () => {
    if (rangeEnd === null || audio.currentTime < rangeEnd) return;
    const stop = rangeEnd;
    rangeEnd = null;
    audio.pause();
    audio.currentTime = stop;
  });
  audio.addEventListener("ended", () => {
    rangeEnd = null;
  });
  apply.onclick = async () => {
    if (applying || render()) return;
    const range = readRange();
    applying = true;
    audio.pause();
    render();
    try {
      await onApply(range);
      const shouldClose = !disposed && modal2.contains(root);
      dispose();
      if (shouldClose) close();
    } catch (error2) {
      if (disposed || !modal2.contains(root)) return;
      applying = false;
      render();
      status.textContent = error2 instanceof Error && error2.message ? error2.message : "Could not prepare this selection. Try again.";
      status.dataset.error = "true";
    }
  };
  cancel.onclick = () => {
    dispose();
    onCancel?.();
    if (modal2.contains(root)) close();
  };
  render();
  return dispose;
}

// src/audio-trim.js
function sliceAudioBuffer(context, buffer, start2, end) {
  if (!Number.isFinite(start2) || !Number.isFinite(end) || start2 < 0 || end > buffer.duration + 1e-3 || end <= start2) throw Error("Choose a valid audio range.");
  const first = Math.round(start2 * buffer.sampleRate), last = Math.min(buffer.length, Math.round(end * buffer.sampleRate));
  if (last <= first) throw Error("The audio range is empty.");
  const out = context.createBuffer(buffer.numberOfChannels, last - first, buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(first, last), c);
  return out;
}

// src/library-difficulty.js
var DIFFICULTY_BANDS = Object.freeze([
  { id: "easy", name: "Easy", min: 0, max: 2, range: "0\u2013<2" },
  { id: "normal", name: "Normal", min: 2, max: 4, range: "2\u2013<4" },
  { id: "hard", name: "Hard", min: 4, max: 8, range: "4\u2013<8" },
  { id: "very-hard", name: "Very Hard", min: 8, max: 12, range: "8\u2013<12" },
  { id: "expert", name: "Expert", min: 12, max: 16, range: "12\u2013<16" },
  { id: "insane", name: "Insane", min: 16, max: Infinity, range: "16+" }
]);
function matchingChartRatings(ratings2, filter) {
  const band = DIFFICULTY_BANDS.find((b) => b.id === filter);
  return (ratings2 ?? []).filter((item) => !band || item.stars >= band.min && item.stars < band.max);
}
function chartForManiaRating(chart) {
  if (!chart?.notes?.length) return null;
  const bpm = Number.isFinite(chart.bpm) && chart.bpm > 0 ? chart.bpm : 120;
  const od = Number.isFinite(chart.osuOverallDifficulty) ? Math.min(10, Math.max(0, chart.osuOverallDifficulty)) : 5;
  const objects = [];
  for (const note of chart.notes) {
    if (!Number.isInteger(note.lane) || note.lane < 0 || note.lane > 3 || !Number.isFinite(note.t) || note.t < 0) continue;
    const x = 64 + 128 * note.lane, t = Math.round(note.t * 1e3), end = Math.round(note.end * 1e3);
    objects.push(end > t ? `${x},192,${t},128,0,${end}:0:0:0:0:` : `${x},192,${t},1,0,0:0:0:0:`);
  }
  if (!objects.length) return null;
  return `osu file format v14

[General]
AudioFilename: audio.ogg
Mode: 3

[Metadata]
Title: Local chart
Artist: Local chart
Creator: WuffBeat
Version: 4K

[Difficulty]
CircleSize: 4
OverallDifficulty: ${od}

[TimingPoints]
0,${6e4 / bpm},4,2,0,100,1,0

[HitObjects]
${objects.join("\n")}
`;
}
function makeLibraryRatings({ onUpdate, onUnavailable }) {
  const entries2 = /* @__PURE__ */ new WeakMap(), tasks = /* @__PURE__ */ new Map();
  let worker, serial = 0, unavailable = false, pendingRender = 0;
  const changed = () => {
    if (pendingRender) return;
    pendingRender = setTimeout(() => {
      pendingRender = 0;
      onUpdate();
    }, 55);
  };
  function fail() {
    unavailable = true;
    worker?.terminate();
    worker = null;
    for (const entry of tasks.values()) entry.pending = false;
    tasks.clear();
    onUnavailable();
    changed();
  }
  function ensure(track) {
    let entry = entries2.get(track);
    if (entry) return entry;
    entry = { pending: !unavailable, ratings: [] };
    entries2.set(track, entry);
    if (unavailable) return entry;
    try {
      if (!worker) {
        worker = new Worker(new URL("./library-stars-v1.js", import.meta.url), { type: "module" });
        worker.onmessage = ({ data }) => {
          if (data.unavailable) {
            fail();
            return;
          }
          const task = tasks.get(data.id);
          if (!task) return;
          tasks.delete(data.id);
          task.pending = false;
          task.ratings = data.ratings;
          changed();
        };
        worker.onerror = fail;
      }
      const id = ++serial;
      tasks.set(id, entry);
      setTimeout(() => {
        if (unavailable) return;
        try {
          const charts = Object.entries(track.charts ?? {}).map(([slot, chart]) => [slot, chartForManiaRating(chart)]).filter(([, source]) => source);
          worker.postMessage({ id, charts });
        } catch {
          fail();
        }
      }, 0);
    } catch {
      fail();
    }
    return entry;
  }
  return { ensure, get(track) {
    return entries2.get(track);
  } };
}

// src/library-search.js
function normalize(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’ʼ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function searchLibrary(tracks2, { query: query2 = "", scope: scope2 = "all" } = {}) {
  const words = normalize(query2).split(" ").filter(Boolean);
  return tracks2.flatMap((track, index) => {
    if (scope2 === "built-in" && !track.official || scope2 === "my-songs" && track.official) return [];
    if (words.length) {
      const fields = normalize([track.title, track.subtitle, track.artist].filter(Boolean).join(" "));
      if (!words.every((word) => fields.includes(word))) return [];
    }
    return [{ track, index }];
  });
}

// src/game-modes.js
var GAME_MODES = Object.freeze({
  pulsefour: Object.freeze({ name: "PulseFour", art: "assets/wuffbeat/pulsefour-mode.webp", label: "PulseFour \xB7 4K Mania", description: "Four-key rhythm charts. Play ready-made maps or turn your own music into a chart." })
});
var DEFAULT_GAME_MODE = "pulsefour";
function normalizeGameMode(mode) {
  return typeof mode === "string" && Object.hasOwn(GAME_MODES, mode) ? mode : DEFAULT_GAME_MODE;
}

// src/sound-effects.js
var clips = Object.freeze({
  hover: "ui-hover.wav",
  generated: "song-generated.wav",
  hit: "note-hit.wav"
});
var voices = ["original", "soft", "arcade"];
var cooldown = { hover: 130, generated: 550, hit: 66 };
var cueTrim = Object.freeze({ hover: 0.55, generated: 0.88, hit: 0.65 });
var ui = (event) => event === "hover" || event === "generated";
var DEFAULT_SOUND_FX = Object.freeze({
  hover: true,
  generated: true,
  hit: true,
  uiVolume: 0.28,
  gameVolume: 0.2,
  hitVoice: "original"
});
var finite = (n, fallback) => typeof n === "number" && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
function normalizeSoundFx(input) {
  const value = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const next = { ...DEFAULT_SOUND_FX };
  for (const name of Object.keys(clips)) if (typeof value[name] === "boolean") next[name] = value[name];
  for (const name of ["uiVolume", "gameVolume"]) next[name] = finite(value[name], next[name]);
  if (voices.includes(value.hitVoice)) next.hitVoice = value.hitVoice;
  return next;
}
function eventSound(events) {
  return events.some((e) => ["Marvelous", "Perfect", "Great", "Good"].includes(e.judge)) ? "hit" : null;
}
function gameplaySoundCues(events, holdHead) {
  const cues = [];
  if (holdHead) cues.push({ event: "hit", endpoint: "head" });
  if (events.some((e) => e.holdTail)) cues.push({ event: "hit", endpoint: "tail" });
  if (!cues.length) {
    const event = eventSound(events);
    if (event) cues.push({ event });
  }
  return cues;
}
function makeVoice(ctx2, voice) {
  const soft = voice === "soft", duration = soft ? 0.16 : 0.12;
  const size2 = Math.ceil(ctx2.sampleRate * duration), buffer = ctx2.createBuffer(1, size2, ctx2.sampleRate);
  const wave = buffer.getChannelData(0), TAU = 2 * Math.PI;
  for (let i = 0; i < size2; i++) {
    const t = i / ctx2.sampleRate, n = t / duration;
    const envelope = Math.min(1, t / 4e-3) * Math.exp(-5 * n) * (1 - n);
    const mix2 = soft ? 0.4 * Math.sin(TAU * 720 * t) + 0.18 * Math.sin(TAU * 1060 * t) : 0.34 * Math.sin(TAU * 940 * t) + 0.23 * Math.sin(TAU * 1400 * t) * Math.min(1, t / 0.03);
    wave[i] = envelope * mix2;
  }
  return buffer;
}
function createSoundEffects({ getContext, clock = () => performance.now(), read = fetch } = {}) {
  const byContext = /* @__PURE__ */ new WeakMap(), active = /* @__PURE__ */ new Map(), last = /* @__PURE__ */ new Map();
  let uiRevision = 0, gameRevision = 0;
  const revision = (group) => group === "ui" ? uiRevision : gameRevision;
  function load(ctx2, event, voice) {
    let bank = byContext.get(ctx2);
    if (!bank) byContext.set(ctx2, bank = /* @__PURE__ */ new Map());
    const key = event + "/" + voice;
    if (bank.has(key)) return bank.get(key);
    const next = voice === "original" ? Promise.resolve().then(async () => {
      const result = await read(new URL("../assets/sfx/" + clips[event], import.meta.url), { credentials: "same-origin" });
      if (!result.ok) throw Error("Sound not available.");
      return ctx2.decodeAudioData(await result.arrayBuffer());
    }) : Promise.resolve().then(() => makeVoice(ctx2, voice));
    bank.set(key, next);
    next.catch(() => {
      if (bank.get(key) === next) bank.delete(key);
    });
    return next;
  }
  function silence(group, except, only) {
    for (const [key, record] of active) if (record.group === group && key !== except && (!only || key === only)) {
      active.delete(key);
      const ct = record.ctx.currentTime;
      try {
        record.gain.gain.cancelScheduledValues(ct);
        record.gain.gain.setTargetAtTime(0, ct, 5e-3);
        record.source.stop(ct + 0.024);
      } catch {
      }
    }
  }
  function stop(group) {
    if (!group || group === "ui") {
      uiRevision++;
      silence("ui");
    }
    if (!group || group === "game") {
      gameRevision++;
      silence("game");
    }
  }
  async function preload(ctx2) {
    if (!ctx2) return;
    await Promise.allSettled(Object.keys(clips).map((event) => load(ctx2, event, "original")));
  }
  async function play(event, configuration, { preview: preview2 = false, endpoint } = {}) {
    if (!Object.hasOwn(clips, event)) return false;
    const config = normalizeSoundFx(configuration), group = ui(event) ? "ui" : "game";
    const volume = group === "ui" ? config.uiVolume : config.gameVolume;
    if (!(volume > 0) || !preview2 && !config[event]) return false;
    const cue = event === "hit" && (endpoint === "head" || endpoint === "tail") ? "hold-" + endpoint : event;
    const stamp = clock(), previous = last.get(cue) ?? -Infinity;
    if (!preview2 && stamp - previous < cooldown[event]) return false;
    if (!preview2) last.set(cue, stamp);
    const version = revision(group), voice = config[event + "Voice"] ?? "original";
    try {
      const ctx2 = getContext?.();
      if (ctx2?.state !== "running") return false;
      const buffer = await load(ctx2, event, voice);
      if (version !== revision(group) || ctx2.state !== "running") return false;
      if (!preview2 && clock() - stamp > (event === "generated" ? 700 : 110)) return false;
      if (!preview2 && last.get(cue) !== stamp) return false;
      const channel = group === "game" ? cue === event ? "game" : cue : event;
      if (group === "ui") silence(group, event === "hover" ? "generated" : null);
      else silence(group, null, channel);
      const old = active.get(channel);
      if (old) {
        try {
          old.source.stop();
        } catch {
        }
      }
      const gain = ctx2.createGain(), source = ctx2.createBufferSource();
      gain.gain.value = volume * cueTrim[event];
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(ctx2.destination);
      const record = { ctx: ctx2, gain, source, group };
      active.set(channel, record);
      source.onended = () => {
        if (active.get(channel) === record) active.delete(channel);
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      source.start();
      return true;
    } catch {
      return false;
    }
  }
  return { preload, play, stop };
}

// src/song-work.js
var common = [
  ["decode", "Read and decode the audio"],
  ["prepare", "Prepare the audio for analysis"],
  ["generate", "Generate four difficulty charts"]
];
var SONG_WORK_STEPS = Object.freeze({
  native: [["read", "Read the shared pack"], ["decode", "Verify the included audio"], ["save", "Save charts to Free Play"]],
  osu: [["read", "Read the beatmap package"], ["decode", "Verify the included audio"], ["save", "Save charts to Free Play"]],
  file: [...common, ["cover", "Prepare the cover image"], ["save", "Save to your local library"]],
  youtube: [["download", "Download the audio"], ["thumbnail", "Look for available artwork"], ...common, ["cover", "Prepare the cover image"], ["save", "Save to your local library"]],
  builtIn: [...common, ["ready", "Prepare the charts for play"]],
  studio: [["decode", "Read and decode the audio"], ["ready", "Open the chart workspace"]]
});
function songWorkMarkup(id, kind, hidden = false) {
  return `<section class="song-work" id="${id}" aria-label="Progress"${hidden ? " hidden" : ""}>
  <p class="song-work-status" role="status" aria-live="polite" aria-atomic="true"></p>
  <ol>${SONG_WORK_STEPS[kind].map(([key, title2]) => `<li data-song-work-step="${key}"><span class="song-work-marker" aria-hidden="true"></span><span>${title2}</span></li>`).join("")}</ol>
 </section>`;
}
function showSongWorkStep(root, step) {
  if (!root) return;
  const rows = [...root.querySelectorAll("[data-song-work-step]")];
  const active = rows.findIndex((row) => row.dataset.songWorkStep === step);
  if (active < 0) return;
  root.hidden = false;
  rows.forEach((row, index) => {
    row.dataset.state = index < active ? "done" : index === active ? "active" : "waiting";
    if (index === active) row.setAttribute("aria-current", "step");
    else row.removeAttribute("aria-current");
  });
  root.querySelector(".song-work-status").textContent = `In progress: ${rows[active].textContent.trim()}.`;
}

// src/youtube-import.js
var localEndpoint = "http://127.0.0.1:8937/v1/import";
var maxBytes = 64 * 1024 * 1024;
var mediaEndpoint = "http://127.0.0.1:8937/v2/media-import";
var supportedTypes = { ".m4a": "audio/mp4", ".webm": "audio/webm", ".mp3": "audio/mpeg", ".opus": "audio/ogg", ".mp4": "video/mp4" };
var platforms = { youtube: "YouTube", soundcloud: "SoundCloud", bandcamp: "Bandcamp", vimeo: "Vimeo", dailymotion: "Dailymotion" };
var platformList = Object.values(platforms).join(", ");
var helperBase = "downloads/WuffBeat-Local-Bridge";
var videoId = /^[A-Za-z0-9_-]{11}$/;
function youtubeVideoURL(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    throw Error("Paste a single YouTube video link.");
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) throw Error("Use an HTTPS YouTube video link.");
  const path = url.pathname.split("/").filter(Boolean);
  let id = "";
  if (url.hostname === "youtu.be" && path.length === 1) id = path[0];
  else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
    if (path.length === 1 && path[0] === "watch") {
      const ids2 = url.searchParams.getAll("v");
      if (ids2.length === 1) id = ids2[0];
    } else if (path.length === 2 && path[0] === "shorts") id = path[1];
  }
  if (!videoId.test(id)) throw Error("Use a single YouTube watch, Shorts or youtu.be link.");
  return "https://www.youtube.com/watch?v=" + id;
}
function mediaLink(input) {
  const raw = String(input).trim();
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw Error("Paste a link to one public track or video.");
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password || raw.length > 1024) throw Error("Use an HTTPS link to a single public track or video.");
  const h = url.hostname;
  if (["youtu.be", "youtube.com", "www.youtube.com", "m.youtube.com"].includes(h)) return { platform: "youtube", url: youtubeVideoURL(raw) };
  const platform = /^(www\.|m\.)?soundcloud\.com$/.test(h) ? "soundcloud" : /^[a-z0-9-]+\.bandcamp\.com$/.test(h) ? "bandcamp" : /^(www\.)?vimeo\.com$/.test(h) ? "vimeo" : /^(www\.)?dailymotion\.com$/.test(h) || h === "dai.ly" ? "dailymotion" : null;
  if (!platform) throw Error("Supported sources: " + platformList + ".");
  url.hash = "";
  return { platform, url: url.href };
}
function fetchYouTubeAudio({ url, ...options2 }) {
  return fetchLinkedAudio({ canonical: youtubeVideoURL(url), endpoint: localEndpoint, ...options2 });
}
function fetchMediaAudio({ url, ...options2 }) {
  const link = mediaLink(url);
  return fetchLinkedAudio({ canonical: link.url, endpoint: mediaEndpoint, ...options2 });
}
async function fetchLinkedAudio({ canonical, endpoint, code, authorized, signal, request: request2 = fetch }) {
  const key = String(code).trim();
  if (!codePattern.test(key)) throw Error("Connect the Windows helper first.");
  if (authorized !== true) throw Error("Confirm that you are allowed to download this media.");
  let response;
  try {
    response = await request2(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-PulseFour-Code": key },
      body: JSON.stringify({ url: canonical, authorized: true }),
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      targetAddressSpace: "loopback",
      signal
    });
  } catch (e) {
    if (e?.name === "AbortError") throw e;
    throw Error("Could not reach the local helper. Open it and allow local network access for WuffBeat if prompted.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw Error(typeof payload.error === "string" ? payload.error.slice(0, 250) : "The helper could not retrieve this media.");
  }
  const ext = response.headers.get("X-PulseFour-Extension"), type = Object.hasOwn(supportedTypes, ext) ? supportedTypes[ext] : null;
  const length = Number(response.headers.get("Content-Length"));
  if (!type || !Number.isSafeInteger(length) || length < 1 || length > maxBytes)
    throw Error("The local audio format or size is not supported.");
  const body = await response.blob();
  if (body.size !== length || body.size > maxBytes) throw Error("The audio transfer did not complete.");
  let name = "Imported audio";
  try {
    name = decodeURIComponent(response.headers.get("X-PulseFour-Title") || name);
  } catch {
  }
  name = name.replace(/[\x00-\x1f\x7f/\\]/g, " ").trim().slice(0, 100) || "Imported audio";
  return new File([body], name + ext, { type });
}
var thumbnailEndpoint = "http://127.0.0.1:8937/v2/thumbnail";
var maxThumbnailBytes = 512 * 1024;
async function fetchYouTubeThumbnail({ url, code, authorized, signal, request: request2 = fetch }) {
  if (authorized !== true || !codePattern.test(String(code).trim()) || signal?.aborted) return null;
  try {
    const canonical = youtubeVideoURL(url);
    const response = await request2(thumbnailEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-PulseFour-Code": String(code).trim() },
      body: JSON.stringify({ url: canonical, authorized: true }),
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      targetAddressSpace: "loopback",
      signal
    });
    if (!response.ok || response.headers.get("Content-Type")?.toLowerCase().split(";")[0] !== "image/jpeg") return null;
    const length = Number(response.headers.get("Content-Length"));
    if (!Number.isSafeInteger(length) || length < 1 || length > maxThumbnailBytes) return null;
    const blob = await response.blob();
    return blob.size === length ? blob : null;
  } catch {
    return null;
  }
}
var setupEndpoint = "http://127.0.0.1:8937/v2/setup";
var stopEndpoint = "http://127.0.0.1:8937/v2/stop";
var codePattern = /^[A-Za-z0-9_-]{22}$/;
function helperInformationMarkup() {
  return `<div class="pf-helper-info">
  <p>Local Bridge is an optional background connection for Windows 64-bit. The game still runs in your browser. Import a single public YouTube link when you have permission to download it. SoundCloud, Bandcamp, Vimeo and Dailymotion are experimental: some links may not work.</p>
  <p>Open the helper to connect. It runs on your PC, appears near the Windows clock and installs checksum-verified dependencies in your user folder. No administrator access, browser cookies, automatic startup or audio upload to WuffBeat.</p>
  <p><strong>Unsigned executable.</strong> Review the source and verify the checksum before running it. This build has no published scan report yet. Don't bypass Windows or antivirus warnings. Audio files and beatmap packs do not require the app.</p>
  <div class="youtube-setup-actions"><a class="primary" id="youtubeInstaller" href="${helperBase}.exe" download>Download Local Bridge</a><a class="secondary" href="${helperBase}-source.zip" download>Source code</a><a class="secondary" href="${helperBase}.exe.sha256">SHA-256 checksum</a></div>
 </div>`;
}
async function fetchYouTubeSetup({ signal, request: request2 = fetch } = {}) {
  const response = await request2(setupEndpoint, {
    method: "GET",
    mode: "cors",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    targetAddressSpace: "loopback",
    signal
  });
  if (!response.ok) throw Error("Local setup is not responding.");
  const status = await response.json();
  if (status?.version !== 2 || !["installing", "ready", "error"].includes(status.status)) throw Error("Unexpected local setup response.");
  if (status.status === "ready" && !codePattern.test(status.code)) throw Error("Local setup did not send a valid pairing code.");
  return { status: status.status, step: status.step, code: status.code, mediaPlatforms: Array.isArray(status.mediaPlatforms) ? status.mediaPlatforms.filter((p) => typeof p === "string" && Object.hasOwn(platforms, p)) : ["youtube"], message: typeof status.message === "string" ? status.message.slice(0, 230) : "" };
}
var companionKey = "pulse-four-youtube-helper-paired:" + new URL("../", import.meta.url).pathname;
function helperWasPaired(storage) {
  try {
    return (storage ?? globalThis.localStorage)?.getItem(companionKey) === "true";
  } catch {
    return false;
  }
}
function rememberPairedHelper(storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(companionKey, "true");
  } catch {
  }
}
function openYouTubeImport({ modal: modal2, show, close, importFile: importFile2, onBack, initialState }) {
  const abort = new AbortController();
  const el = (id) => modal2.querySelector("#" + id);
  const retry = (initialState2) => openYouTubeImport({ modal: modal2, show, close, importFile: importFile2, onBack, initialState: initialState2 });
  const clearError = () => {
    const error2 = el("youtubeError");
    error2.hidden = true;
    error2.textContent = "";
  };
  let pending = false, pairedCode = "", readyPlatforms = [], poll = null, pollUntil = 0, checking = false, known = helperWasPaired();
  const remember = () => {
    known = true;
    rememberPairedHelper();
  };
  const offline = () => {
    connection4("idle", known ? "Helper not running" : "Not connected");
    el("youtubeSetup").hidden = false;
    el("youtubeAbout").hidden = false;
    el("youtubeStatus").textContent = known ? "Open your existing Local Bridge, then select \u201CCheck connection\u201D. No reinstall needed." : "Link imports need Local Bridge for Windows. If you already have it, open it and select \u201CCheck connection\u201D. Otherwise, download it below.";
  };
  const update = () => {
    el("startYouTube").disabled = pending || !el("youtubeUrl").value.trim() || !el("youtubeAuthorized").checked || !pairedCode;
    el("youtubeStop").hidden = !pairedCode;
    el("youtubeTrayTip").hidden = !pairedCode;
    el("youtubeStop").disabled = pending;
  };
  const endPoll = () => {
    if (poll !== null) clearTimeout(poll);
    poll = null;
    pollUntil = 0;
  };
  const connection4 = (state2, label2) => {
    const pill = el("youtubeConnection");
    if (pill.dataset.status !== state2) pill.dataset.status = state2;
    if (pill.textContent !== label2) pill.textContent = label2;
  };
  const steps = {
    verify: "Checking the local setup\u2026",
    "download-yt-dlp": "Downloading the audio importer\u2026",
    "download-deno": "Downloading its runtime\u2026"
  };
  const check = async () => {
    if (checking || abort.signal.aborted || !el("youtubeConnection")) return;
    checking = true;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 2200);
    const closed = () => stop.abort();
    abort.signal.addEventListener("abort", closed, { once: true });
    try {
      const status = await fetchYouTubeSetup({ signal: stop.signal });
      if (abort.signal.aborted) return;
      if (status.status === "ready") {
        pairedCode = status.code;
        readyPlatforms = status.mediaPlatforms;
        remember();
        endPoll();
        connection4("ready", "Ready on this PC");
        el("youtubeSetup").hidden = true;
        el("youtubeAbout").hidden = true;
        el("youtubeStatus").textContent = readyPlatforms.length ? "Available sources: " + readyPlatforms.map((source) => platforms[source]).join(", ") + ". Some links may not work." : "No link sources are available on this connection.";
        update();
        return;
      }
      if (status.status === "error") {
        endPoll();
        el("youtubeSetup").hidden = false;
        el("youtubeAbout").hidden = false;
        connection4("error", "Setup needs attention");
        el("youtubeStatus").textContent = status.message || "Setup could not finish. Open the companion to see what happened.";
        return;
      }
      el("youtubeSetup").hidden = false;
      el("youtubeAbout").hidden = false;
      connection4("waiting", "Installing");
      if (!pollUntil) pollUntil = Date.now() + 24e4;
      const hint = steps[status.step] || "Preparing the local companion\u2026";
      if (el("youtubeStatus").textContent !== hint) el("youtubeStatus").textContent = hint;
    } catch {
      if (abort.signal.aborted) return;
      if (pollUntil && Date.now() >= pollUntil) {
        endPoll();
        offline();
        return;
      }
      if (!pollUntil) offline();
    } finally {
      clearTimeout(timer);
      abort.signal.removeEventListener("abort", closed);
      checking = false;
      if (!abort.signal.aborted && pollUntil) poll = setTimeout(check, 900);
    }
  };
  const stopHelper = async () => {
    if (pending || !pairedCode) return;
    pending = true;
    update();
    const status = el("youtubeStatus");
    try {
      const response = await fetch(stopEndpoint, {
        method: "POST",
        headers: { "X-PulseFour-Code": pairedCode },
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        targetAddressSpace: "loopback",
        signal: abort.signal
      });
      if (!response.ok) throw Error("The local helper could not stop.");
      if (!status.isConnected) return;
      pairedCode = "";
      readyPlatforms = [];
      endPoll();
      offline();
    } catch (e) {
      if (status.isConnected && e.name !== "AbortError") status.textContent = e.message || String(e);
    } finally {
      pending = false;
      if (status.isConnected) update();
    }
  };
  const begin = (installing) => {
    if (checking) return;
    endPoll();
    pollUntil = Date.now() + (installing ? 24e4 : 8e3);
    connection4("waiting", installing ? "Waiting for setup" : "Connecting");
    el("youtubeStatus").textContent = installing ? "Open the downloaded Windows companion once. Installation progress will appear here." : "Looking for the companion on this PC. Allow local network access if your browser asks.";
    void check();
  };
  const recheckOnFocus = () => {
    if (!pending && !pairedCode && !pollUntil) void check();
  };
  const destroy = () => {
    endPoll();
    abort.abort();
    modal2.removeEventListener("close", destroy);
    window.removeEventListener("focus", recheckOnFocus);
  };
  show(`<span class="eyebrow">LOCAL SONG IMPORT</span><h2 id="youtubeTitle" data-dialog-title>Import from a link</h2>
  <p>Paste an authorized public YouTube link. SoundCloud and other link sources are experimental; some links may not work.</p>
  <div class="youtube-connection-row"><span id="youtubeConnection" role="status" data-status="waiting">Checking this PC\u2026</span><span class="youtube-local-label">On this device</span><button class="secondary youtube-stop" id="youtubeStop" type="button" hidden>Stop helper</button></div>
  <p id="youtubeTrayTip" class="youtube-tray-tip" hidden><span aria-hidden="true">\u2303</span><span>Connection controls are available near the Windows clock, including under hidden icons.</span></p>
  <label class="youtube-field">Track or video link <input id="youtubeUrl" type="url" placeholder="https://\u2026" autocomplete="off"></label>
  <a class="pf-media-source" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">Open YouTube <span aria-hidden="true">\u2197</span></a>
  <label class="youtube-consent"><input id="youtubeAuthorized" type="checkbox"> I am allowed to download this track or video.</label>
  <p id="youtubeStatus" role="status">Checking which sources are available\u2026</p>
  <div class="youtube-setup" id="youtubeSetup" hidden>
   <div class="youtube-setup-actions"><button class="secondary" id="youtubeConnect" type="button">Check connection</button></div>
  </div>
  <details class="youtube-help youtube-about" id="youtubeAbout" hidden>
   <summary>About Local Bridge &amp; download</summary>
   <div class="youtube-about-inner">${helperInformationMarkup()}</div>
  </details>
  <p class="youtube-source-help">Choose <strong>Import files</strong> to add audio already on your device.</p>
  ${songWorkMarkup("youtubeWorkProgress", "youtube", true)}
  <p class="pf-media-error" id="youtubeError" role="alert" hidden></p>
  <div class="modal-actions"><button class="primary" id="startYouTube" disabled>Import link</button><button class="secondary" id="cancelYouTube">${onBack ? "Back" : "Cancel"}</button></div>`, { cancelYouTube: () => {
    destroy();
    if (onBack) onBack();
    else close();
  }, youtubeConnect: () => begin(false), youtubeStop: stopHelper, startYouTube: async () => {
    if (pending) return;
    pending = true;
    update();
    clearError();
    const status = el("youtubeStatus"), error2 = el("youtubeError");
    const state2 = { url: el("youtubeUrl").value, authorized: el("youtubeAuthorized").checked };
    let issue = "";
    status.textContent = "Fetching audio on this device\u2026";
    const progress = el("youtubeWorkProgress");
    showSongWorkStep(progress, "download");
    try {
      const link = mediaLink(state2.url);
      if (!readyPlatforms.includes(link.platform)) throw Error("This connection does not accept " + platforms[link.platform] + " links. You can import the audio as a local file instead.");
      const options2 = { url: link.url, code: pairedCode, authorized: state2.authorized };
      const isYouTube = link.platform === "youtube";
      const audio = await (isYouTube ? fetchYouTubeAudio : fetchMediaAudio)({ ...options2, signal: abort.signal });
      if (!status.isConnected || abort.signal.aborted) return;
      let thumbnail;
      if (isYouTube) {
        status.textContent = "Getting the video cover\u2026";
        showSongWorkStep(progress, "thumbnail");
        const artworkRequest = new AbortController();
        const abortArtwork = () => artworkRequest.abort();
        const timer = setTimeout(abortArtwork, 6e3);
        abort.signal.addEventListener("abort", abortArtwork, { once: true });
        try {
          thumbnail = await fetchYouTubeThumbnail({ ...options2, signal: artworkRequest.signal });
        } finally {
          clearTimeout(timer);
          abort.signal.removeEventListener("abort", abortArtwork);
        }
      }
      if (!status.isConnected || abort.signal.aborted) return;
      remember();
      destroy();
      close();
      await importFile2(audio, thumbnail, isYouTube ? "youtube" : "link", () => retry(state2));
    } catch (e) {
      if (status.isConnected && e.name !== "AbortError") issue = e.message || "The import did not complete.";
    } finally {
      pending = false;
      if (status.isConnected) {
        progress.hidden = true;
        update();
        if (issue) {
          status.textContent = "";
          error2.hidden = false;
          error2.textContent = "Import failed: " + issue;
          error2.scrollIntoView({ block: "nearest" });
        }
      }
    }
  } });
  el("youtubeInstaller").addEventListener("click", () => begin(true));
  if (initialState) {
    el("youtubeUrl").value = initialState.url;
    el("youtubeAuthorized").checked = initialState.authorized;
  }
  el("youtubeUrl").addEventListener("input", () => {
    clearError();
    update();
  });
  el("youtubeAuthorized").addEventListener("change", update);
  window.addEventListener("focus", recheckOnFocus);
  modal2.addEventListener("close", destroy, { once: true });
  el("youtubeUrl").focus({ preventScroll: true });
  void check();
}

// src/bridge-home.js
var sourceNames = Object.freeze({
  youtube: "YouTube",
  soundcloud: "SoundCloud",
  bandcamp: "Bandcamp",
  vimeo: "Vimeo",
  dailymotion: "Dailymotion"
});
var disconnected = "Import music from YouTube links with this optional Windows tool. Local files and beatmap packs do not need it.";
function connectedBridgeDetails(platforms2) {
  const set2 = new Set(Array.isArray(platforms2) ? platforms2 : []);
  const experimental = Object.entries(sourceNames).filter(([id]) => id !== "youtube" && set2.has(id)).map(([, name]) => name);
  const sources = set2.has("youtube") ? "Import audio from permitted YouTube links, with cover preview when available." : experimental.length ? "Import audio from supported public links." : "No link import sources reported.";
  return sources + (experimental.length ? " Experimental: " + experimental.join(", ") + ". Some links may not work." : "") + " Audio stays on this device.";
}
function mountBridgeHome(root, {
  setup = fetchYouTubeSetup,
  paired = helperWasPaired,
  remember = rememberPairedHelper,
  queryPermission = () => globalThis.navigator?.permissions?.query({ name: "loopback-network" }),
  timeout = 2300,
  heartbeat = 15e3
} = {}) {
  if (!root) return;
  const win = root.ownerDocument.defaultView, doc = root.ownerDocument;
  const get = (name) => root.querySelector("[data-bridge-" + name + "]");
  const heading = get("heading"), status = get("status"), description = get("description"), button = get("check");
  if (!heading || !status || !description || !button) return;
  const download = get("download"), connected = get("connected");
  let state2 = "idle", busy2 = false, disposed = false, explicitSuccess = false, interval = null, controller = null;
  const write = (el, value) => {
    if (el.textContent !== value) el.textContent = value;
  };
  const render = (next, message2, details) => {
    state2 = next;
    root.dataset.state = next;
    write(heading, state2 === "connected" ? "Local Bridge connected" : "Download Local Bridge");
    write(status, message2);
    write(description, details);
    if (download) download.hidden = state2 === "connected";
    if (connected) connected.hidden = state2 !== "connected";
    write(button, state2 === "connected" ? "Check status" : "Check connection");
  };
  const idle = () => render("idle", "", disconnected);
  function stopHeartbeat() {
    if (interval !== null) {
      win.clearInterval(interval);
      interval = null;
    }
  }
  async function check({ interactive = false } = {}) {
    if (busy2 || disposed || doc.hidden) return;
    controller = new AbortController();
    busy2 = true;
    const previous = state2;
    let timer = null;
    try {
      if (!interactive) {
        const permission = await Promise.resolve().then(queryPermission).catch(() => null);
        if (!(permission?.state === "granted" || !permission && explicitSuccess)) return;
        if (disposed || doc.hidden) return;
      } else {
        button.disabled = true;
        if (previous !== "connected") render("checking", "Checking this device\u2026", disconnected);
      }
      timer = win.setTimeout(() => controller.abort(), timeout);
      const answer = await setup({ signal: controller.signal });
      if (disposed || controller.signal.aborted) return;
      if (answer.status === "ready") {
        if (interactive) explicitSuccess = true;
        remember();
        render("connected", "Running on this device", connectedBridgeDetails(answer.mediaPlatforms));
        if (interval === null) interval = win.setInterval(() => void check(), heartbeat);
      } else if (answer.status === "installing") {
        render("installing", "Local Bridge is getting ready.", disconnected);
        if (interactive) explicitSuccess = true;
        if (interval === null) interval = win.setInterval(() => void check(), heartbeat);
      } else {
        stopHeartbeat();
        render("error", "Open Local Bridge to finish setup, then check again.", disconnected);
      }
    } catch {
      if (disposed) return;
      stopHeartbeat();
      if (interactive || previous === "connected" || previous === "installing") {
        const hint = paired() ? "Open your existing Local Bridge, then check again. No reinstall is needed." : "If you already downloaded Local Bridge, open it and check again. Allow local network access if your browser asks.";
        render("offline", hint, disconnected);
      } else idle();
    } finally {
      if (timer !== null) win.clearTimeout(timer);
      controller = null;
      busy2 = false;
      button.disabled = false;
    }
  }
  const onCheck = () => void check({ interactive: true });
  const onFocus = () => void check();
  button.addEventListener("click", onCheck);
  win.addEventListener("focus", onFocus);
  doc.addEventListener("visibilitychange", onFocus);
  idle();
  void check();
  return { check, destroy() {
    disposed = true;
    controller?.abort();
    stopHeartbeat();
    button.removeEventListener("click", onCheck);
    win.removeEventListener("focus", onFocus);
    doc.removeEventListener("visibilitychange", onFocus);
  } };
}

// src/playfield-preferences.js
var SCROLL_DIRECTIONS = Object.freeze({
  down: "Top to bottom",
  up: "Bottom to top",
  left: "Right to left",
  right: "Left to right",
  perspective: "Perspective highway"
});
var CENTER_PLAYFIELD = Object.freeze({ x: 50, y: 50 });
var number = (value) => typeof value === "number" && Number.isFinite(value);
var clamp = (value, min, max) => Math.min(max, Math.max(min, value));
function normalizeScrollDirection(value) {
  return typeof value === "string" && Object.hasOwn(SCROLL_DIRECTIONS, value) ? value : "down";
}
function normalizePlayfieldPosition(point) {
  const axis = (value) => number(value) ? Math.round(clamp(value, 0, 100) * 10) / 10 : 50;
  return { x: axis(point?.x), y: axis(point?.y) };
}
function playfieldPlacement(slot, space, value) {
  const { x, y } = normalizePlayfieldPosition(value);
  const axis = (origin, size2, min, max, p) => {
    const at = (p - 50) / 50;
    if (!at) return { offset: 0, size: size2 };
    const frame2 = Math.min(size2, Math.max(1, max - min));
    const extent = Math.max(1, frame2 * (1 - 0.26 * Math.abs(at)));
    const center = origin + size2 / 2;
    const edge = at < 0 ? min + extent / 2 : max - extent / 2;
    const target = clamp(center + Math.abs(at) * (edge - center), min + extent / 2, max - extent / 2);
    return { offset: target - extent / 2 - origin, size: extent };
  };
  const horizontal = axis(slot.left, slot.width, space.left, space.right, x);
  const vertical = axis(slot.top, slot.height, space.top, space.bottom, y);
  return { left: horizontal.offset, top: vertical.offset, width: horizontal.size, height: vertical.size };
}
function mountPlayfieldPosition({ stage, slot, space, root }) {
  let value = CENTER_PLAYFIELD;
  const currentRects = () => {
    const rect = slot.getBoundingClientRect(), zone = space.getBoundingClientRect();
    const viewWidth = document.documentElement.clientWidth;
    return { rect, bounds: {
      left: Math.min(rect.left, Math.max(7, zone.left + 7)),
      right: Math.max(rect.right, Math.min(viewWidth - 7, zone.right - 7)),
      top: Math.min(rect.top, zone.top + 7),
      bottom: Math.max(rect.bottom, zone.bottom - 7)
    } };
  };
  function update() {
    const { x, y } = value;
    const installed = x !== 50 || y !== 50;
    if (!installed) {
      for (const axis of ["left", "top", "width", "height"]) stage.style.removeProperty(axis);
      for (const axis of ["x", "y"]) root.style.removeProperty("--hallway-shift-" + axis);
      return;
    }
    const { rect, bounds } = currentRects();
    if (rect.width <= 0 || rect.height <= 0) return;
    const position = playfieldPlacement(rect, bounds, value);
    for (const [key, pixels] of Object.entries(position)) stage.style[key] = pixels + "px";
    root.style.setProperty("--hallway-shift-x", (x - 50) * 0.135 + "%");
    root.style.setProperty("--hallway-shift-y", (y - 50) * 0.135 + "%");
  }
  const observer = new ResizeObserver(update);
  observer.observe(slot);
  observer.observe(space);
  window.addEventListener("resize", update);
  return {
    set(point) {
      value = normalizePlayfieldPosition(point);
      update();
    },
    travel() {
      const { rect, bounds } = currentRects();
      return { width: Math.max(90, bounds.right - bounds.left - rect.width * 0.74), height: Math.max(84, bounds.bottom - bounds.top - rect.height * 0.74) };
    }
  };
}

// src/osu-import-zip.js
var MAX_OSZ = 128 * 1024 * 1024;
var MAX_ENTRIES = 6e3;
var MAX_DIR = 8 * 1024 * 1024;
var strictUtf8 = new TextDecoder("utf-8", { fatal: true });
var cp437 = [..."\xC7\xFC\xE9\xE2\xE4\xE0\xE5\xE7\xEA\xEB\xE8\xEF\xEE\xEC\xC4\xC5\xC9\xE6\xC6\xF4\xF6\xF2\xFB\xF9\xFF\xD6\xDC\xA2\xA3\xA5\u20A7\u0192\xE1\xED\xF3\xFA\xF1\xD1\xAA\xBA\xBF\u2310\xAC\xBD\xBC\xA1\xAB\xBB\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255D\u255C\u255B\u2510\u2514\u2534\u252C\u251C\u2500\u253C\u255E\u255F\u255A\u2554\u2569\u2566\u2560\u2550\u256C\u2567\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256B\u256A\u2518\u250C\u2588\u2584\u258C\u2590\u2580\u03B1\xDF\u0393\u03C0\u03A3\u03C3\xB5\u03C4\u03A6\u0398\u03A9\u03B4\u221E\u03C6\u03B5\u2229\u2261\xB1\u2265\u2264\u2320\u2321\xF7\u2248\xB0\u2219\xB7\u221A\u207F\xB2\u25A0\xA0"];
var blobBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
var crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 3988292384 ^ value >>> 1 : value >>> 1;
  return value >>> 0;
});
function crc32(bytes2) {
  let n = 4294967295;
  for (const byte of bytes2) n = crcTable[(n ^ byte) & 255] ^ n >>> 8;
  return (n ^ 4294967295) >>> 0;
}
function decodeName(bytes2, utf84) {
  try {
    return strictUtf8.decode(bytes2);
  } catch {
    if (utf84) throw Error("A filename in the archive is not valid UTF-8.");
    return Array.from(bytes2, (b) => b < 128 ? String.fromCharCode(b) : cp437[b - 128]).join("");
  }
}
function unicodeName(extra, encoded, original) {
  const view2 = new DataView(extra.buffer, extra.byteOffset, extra.byteLength);
  for (let i = 0; i + 4 <= extra.length; ) {
    const type = view2.getUint16(i, true), length = view2.getUint16(i + 2, true), start2 = i + 4, end = start2 + length;
    if (end > extra.length) break;
    if (type === 28789 && length >= 6 && extra[start2] === 1 && view2.getUint32(start2 + 1, true) === crc32(encoded)) {
      return decodeName(extra.subarray(start2 + 5, end), true);
    }
    i = end;
  }
  return original;
}
function normalizeOsuPath(name) {
  if (typeof name !== "string" || !name) return null;
  const n = name.replaceAll("\\", "/");
  if (n.startsWith("/") || n.length > 1024 || /[:\x00-\x1f\x7f]/.test(n)) return null;
  const p = n.split("/").filter((x) => x && x !== ".");
  if (!p.length || p.includes("..")) return null;
  return p.join("/").normalize("NFC").toLowerCase();
}
async function inflate(packed, length, format2) {
  let reader;
  try {
    reader = packed.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  } catch {
    throw Error(format2 === "osz" ? "This browser cannot unpack compressed .osz files. Use a newer browser, or extract the .osu and audio files manually." : "This browser cannot unpack compressed ." + format2 + " files. Try a newer browser.");
  }
  const bytes2 = new Uint8Array(length);
  let used = 0;
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.byteLength > length) {
        await reader.cancel();
        throw Error("Archive member expands past its declared size.");
      }
      bytes2.set(value, used);
      used += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  if (used !== length) throw Error("A compressed archive member is truncated.");
  return bytes2;
}
var oszAccept = (key) => !key.startsWith("__macosx/") && /\.(?:osu|mp3|wav|ogg|oga|opus|m4a|mp4|aac|flac|png|jpeg|jpg|webp|gif)$/i.test(key);
async function readOszDirectory(file, { format: format2 = "osz", maxEntries = MAX_ENTRIES, maxBytes: maxBytes2 = MAX_OSZ, accept = oszAccept, strictEntries = false } = {}) {
  const label2 = "." + format2;
  if (!file?.slice || file.size < 22) throw Error("Choose a valid " + label2 + " beatmap archive.");
  if (file.size > maxBytes2) throw Error("The beatmap archive exceeds " + Math.round(maxBytes2 / 1048576) + " MB.");
  const tailStart = Math.max(0, file.size - 65557), tail = await blobBytes(file.slice(tailStart));
  const ed = new DataView(tail.buffer);
  let footer = tail.length - 22;
  for (; footer >= 0; footer--) {
    if (ed.getUint32(footer, true) === 101010256 && footer + 22 + ed.getUint16(footer + 20, true) === tail.length) break;
  }
  if (footer < 0) throw Error("This is not a valid " + label2 + " ZIP archive.");
  const start2 = ed.getUint32(footer + 16, true), length = ed.getUint32(footer + 12, true), entries2 = ed.getUint16(footer + 10, true);
  if (ed.getUint16(footer + 4, true) || ed.getUint16(footer + 6, true) || entries2 !== ed.getUint16(footer + 8, true) || entries2 > maxEntries || length > MAX_DIR || start2 + length !== tailStart + footer) {
    throw Error("Unsupported or damaged " + label2 + " archive directory.");
  }
  const directory = await blobBytes(file.slice(start2, start2 + length)), d = new DataView(directory.buffer), records = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Set();
  let pos = 0;
  for (let i = 0; i < entries2; i++) {
    if (pos + 46 > length || d.getUint32(pos, true) !== 33639248) throw Error("Damaged " + label2 + " archive directory.");
    const os = d.getUint16(pos + 4, true) >>> 8, fileMode = d.getUint32(pos + 38, true) >>> 16;
    if (os === 3 && (fileMode & 61440) === 40960) throw Error("Symbolic links are not allowed in a " + label2 + ".");
    const flags = d.getUint16(pos + 8, true), method = d.getUint16(pos + 10, true), crc = d.getUint32(pos + 16, true);
    const csize = d.getUint32(pos + 20, true), size2 = d.getUint32(pos + 24, true), offset = d.getUint32(pos + 42, true);
    const nameLength = d.getUint16(pos + 28, true), extraLength = d.getUint16(pos + 30, true), commentLength = d.getUint16(pos + 32, true);
    const nameEnd = pos + 46 + nameLength, extraEnd = nameEnd + extraLength, next = extraEnd + commentLength;
    if (next > length || !nameLength || nameLength > 1024 || d.getUint16(pos + 34, true) !== 0) throw Error("Invalid " + label2 + " archive member.");
    const raw = directory.subarray(pos + 46, nameEnd);
    const name = decodeName(raw, Boolean(flags & 2048));
    const decoded = unicodeName(directory.subarray(nameEnd, extraEnd), raw, name);
    const key = normalizeOsuPath(decoded);
    if (!key || !normalizeOsuPath(name)) throw Error("The " + label2 + " contains an unsafe filename.");
    pos = next;
    if (/[\\/]$/.test(name)) {
      if (strictEntries) throw Error("Unexpected directory in " + label2 + " archive.");
      continue;
    }
    if (seen.has(key)) throw Error("The " + label2 + " contains duplicate filenames.");
    seen.add(key);
    if (!accept(key, decoded)) {
      if (strictEntries) throw Error("Unexpected file in " + label2 + " archive.");
      continue;
    }
    records.set(key, { name: decoded, size: size2, read: async (limit3) => {
      if (size2 > limit3) throw Error("A referenced file exceeds the import limit.");
      if (flags & 1) throw Error("Password-protected " + label2 + " files are not supported.");
      if (offset + 30 > start2) throw Error("Invalid " + label2 + " archive member offset.");
      const head = await blobBytes(file.slice(offset, offset + 30)), h = new DataView(head.buffer);
      if (h.getUint32(0, true) !== 67324752 || h.getUint16(8, true) !== method || h.getUint16(6, true) !== flags || h.getUint16(26, true) !== nameLength) {
        throw Error("Invalid " + label2 + " member header.");
      }
      const from = offset + 30 + nameLength + h.getUint16(28, true);
      if (from + csize > start2) throw Error("The " + label2 + " contains a truncated file.");
      const actualName = await blobBytes(file.slice(offset + 30, offset + 30 + nameLength));
      if (actualName.some((v, i2) => v !== raw[i2])) throw Error("The " + label2 + " member name does not match its directory.");
      const packed = file.slice(from, from + csize);
      let bytes2;
      if (method === 0 && csize === size2) bytes2 = await blobBytes(packed);
      else if (method === 8) bytes2 = await inflate(packed, size2, format2);
      else throw Error("Unsupported " + label2 + " compression method.");
      if (crc32(bytes2) !== crc) throw Error("A referenced file in the " + label2 + " is corrupt.");
      return bytes2;
    } });
  }
  if (pos !== length) throw Error("Damaged " + label2 + " archive directory.");
  return records;
}

// src/osu-import.js
var OSU_IMPORT_VERSION = "osu-mania-4k-v1";
var MAX_MAP = 2 * 1024 * 1024;
var MAX_MAPS = 64;
var MAX_MAP_TOTAL = 16 * 1024 * 1024;
var MAX_AUDIO = 96 * 1024 * 1024;
var MAX_ART = 16 * 1024 * 1024;
var MAX_MEDIA = 128 * 1024 * 1024;
var MAX_NOTES = 5e4;
var MAX_MS = 30 * 60 * 1e3;
var audioTypes = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac"
};
var slots = ["easy", "normal", "hard", "expert"];
var ascii = (b, p, s2) => b && b.length >= p + s2.length && [...s2].every((c, i) => b[p + i] === c.charCodeAt(0));
var audioType = (path) => audioTypes[/\.([^.]+)$/.exec(path)?.[1]?.toLowerCase()];
var clean = (value, fallback = "", max = 120) => String(value ?? "").replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/gu, " ").trim().slice(0, max) || fallback;
var basename = (path) => path.replaceAll("\\", "/").split("/").filter(Boolean).at(-1) || "";
var stem = (path) => basename(path).replace(/\.[^.]+$/, "");
var unquote = (value) => (value ?? "").trim().replace(/^"([\s\S]*)"$/, "$1");
var error = (message2, code = "format") => Object.assign(new Error(message2), { code });
var number2 = (value) => value !== void 0 && String(value).trim() !== "" ? Number(value) : NaN;
function mapText(source) {
  if (typeof source === "string") {
    if (source.length > MAX_MAP) throw error("The .osu file exceeds the 2 MB map limit.", "size");
    return source;
  }
  const bytes2 = source instanceof Uint8Array ? source : new Uint8Array(source);
  if (bytes2.length > MAX_MAP) throw error("The .osu file exceeds the 2 MB map limit.", "size");
  const encoding = bytes2[0] === 255 && bytes2[1] === 254 ? "utf-16le" : bytes2[0] === 254 && bytes2[1] === 255 ? "utf-16be" : "utf-8";
  return new TextDecoder(encoding).decode(bytes2);
}
function csv(line) {
  const fields = [];
  const re = /(?:^|,)\s*(?:"((?:[^"]|"")*)"|([^,]*))/g;
  for (const match of line.matchAll(re)) {
    fields.push(match[1] !== void 0 ? match[1].replaceAll('""', '"') : match[2].trim());
    if (fields.length === 3) return fields;
  }
  return fields;
}
function isPlayableManiaLine(parts) {
  const x = number2(parts[0]), t = number2(parts[2]), type = number2(parts[3]);
  if (!Number.isSafeInteger(x) || !Number.isFinite(t) || !Number.isSafeInteger(type) || type < 1 || type > 255) return null;
  if (t < 0) throw error("A note starts before the audio. PulseFour cannot import it without changing its timing.", "time");
  if (t > MAX_MS) throw error("The chart exceeds the 30-minute import limit.", "size");
  const lane = Math.max(0, Math.min(3, Math.floor(x / 128))), kind = type & 139;
  if (kind === 1) return { t: t / 1e3, lane };
  if (kind !== 128) return null;
  const end = number2(parts[5]?.split(":", 1)[0]);
  if (!Number.isFinite(end) || end <= t) throw error("A hold has an invalid end timestamp.");
  if (end > MAX_MS) throw error("The chart exceeds the 30-minute import limit.", "size");
  return { t: t / 1e3, lane, end: end / 1e3 };
}
function primaryBpm(timingPoints, requiredDuration) {
  if (!timingPoints.length) return 120;
  const span = /* @__PURE__ */ new Map();
  for (let i = 0; i < timingPoints.length; i++) {
    const p = timingPoints[i], start2 = i === 0 ? 0 : Math.min(requiredDuration, Math.max(0, p.t));
    const stop = i === timingPoints.length - 1 ? requiredDuration : Math.min(requiredDuration, Math.max(0, timingPoints[i + 1].t));
    const bpm = 60 / p.beatLength;
    if (bpm >= 10 && bpm <= 1e3) span.set(bpm, (span.get(bpm) || 0) + Math.max(0, stop - start2));
  }
  const first = [...span.entries()].sort((a, b) => b[1] - a[1])[0];
  return first ? Math.round(first[0] * 100) / 100 : 120;
}
function parseMania4K(source) {
  const lines = mapText(source).replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  if (!lines.some((line, i) => i < 16 && /^\s*osu file format v\d+\s*$/i.test(line))) throw error("Not a valid .osu beatmap file.");
  const header = {}, hitLines = [], timing = [], events = [];
  let section = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("//")) continue;
    const name = /^\[([a-z]+)\]$/i.exec(line);
    if (name) {
      section = name[1].toLowerCase();
      continue;
    }
    if (section === "hitobjects") {
      if (hitLines.length >= MAX_NOTES) throw error("The chart exceeds the 50,000-note limit.", "size");
      hitLines.push(line);
    } else if (section === "timingpoints" && timing.length < 4096) timing.push(line);
    else if (section === "events" && events.length < 4096 && /^(?:0|background)\s*,/i.test(line)) events.push(line);
    else if (["general", "metadata", "difficulty"].includes(section)) {
      const i = line.indexOf(":");
      if (i > 0) header[section + "-" + line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    }
  }
  if (number2(header["general-mode"] ?? "0") !== 3) throw error("This difficulty is not osu!mania.", "mode");
  if (number2(header["difficulty-circlesize"]) !== 4) throw error("This osu!mania difficulty is not 4K.", "keys");
  const audioName = unquote(header["general-audiofilename"]);
  const audioKey = normalizeOsuPath(audioName);
  if (!audioKey || !audioType(audioKey)) throw error("The beatmap does not name a supported local audio file.", "audio");
  const backgroundName = events.map((row) => csv(row)[2] ?? "").find((name) => normalizeOsuPath(name) && /\.(?:png|jpe?g|webp|gif)$/i.test(name)) ?? null;
  const notes = hitLines.map((line, i) => {
    const note = isPlayableManiaLine(line.split(",", 7));
    if (!note) throw error("Invalid hit object " + (i + 1) + " in the 4K chart.");
    return note;
  }).sort((a, b) => a.t - b.t || a.lane - b.lane);
  if (!notes.length) throw error("The 4K chart is empty.");
  const lastStart = [-1, -1, -1, -1], lastEnd = [-1, -1, -1, -1];
  let requiredDuration = 0;
  for (const n of notes) {
    if (n.t <= lastStart[n.lane] || n.t < lastEnd[n.lane])
      throw error("Two objects overlap on the same lane. PulseFour cannot keep both objects playable.", "overlap");
    lastStart[n.lane] = n.t;
    lastEnd[n.lane] = n.end ?? n.t;
    requiredDuration = Math.max(requiredDuration, lastEnd[n.lane]);
  }
  const timingPoints = timing.flatMap((line) => {
    const [offset, length, meter, , , , uninherited] = line.split(",");
    const t = number2(offset) / 1e3, beatLength = number2(length) / 1e3;
    if (!Number.isFinite(t) || !Number.isFinite(beatLength) || !(beatLength > 0) || uninherited !== void 0 && number2(uninherited) !== 1) return [];
    return [{ t, beatLength, meter: Number.isInteger(number2(meter)) && number2(meter) > 0 ? number2(meter) : 4 }];
  }).sort((a, b) => a.t - b.t);
  const difficulty = clean(header["metadata-version"], "Imported 4K"), title2 = clean(header["metadata-titleunicode"] || header["metadata-title"], stem(audioName) || "Imported song");
  const artist = clean(header["metadata-artistunicode"] || header["metadata-artist"]), creator = clean(header["metadata-creator"]);
  const rating = number2(header["difficulty-overalldifficulty"]);
  return {
    title: title2,
    artist,
    difficulty,
    creator,
    audioName,
    backgroundName,
    requiredDuration,
    chart: {
      version: OSU_IMPORT_VERSION,
      difficulty: "normal",
      duration: Math.max(1e-3, requiredDuration),
      bpm: primaryBpm(timingPoints, requiredDuration),
      confidence: timingPoints.length ? 1 : 0,
      notes,
      timingPoints,
      osuDifficulty: difficulty,
      osuCreator: creator,
      osuOverallDifficulty: Number.isFinite(rating) ? rating : null
    }
  };
}
function mediaPath(parent, relative, index) {
  const key = normalizeOsuPath(relative);
  if (!key) return null;
  if (index.has(parent + key)) return parent + key;
  return index.has(key) ? key : null;
}
function imageType(bytes2) {
  if (ascii(bytes2, 0, "\x89PNG\r\n\n")) return "image/png";
  if (bytes2[0] === 255 && bytes2[1] === 216 && bytes2[2] === 255) return "image/jpeg";
  if (ascii(bytes2, 0, "RIFF") && ascii(bytes2, 8, "WEBP")) return "image/webp";
  if (ascii(bytes2, 0, "GIF87a") || ascii(bytes2, 0, "GIF89a")) return "image/gif";
  return null;
}
function mapTier(difficulty) {
  const name = difficulty.toLowerCase().trim();
  if (/^(?:easy|beginner|basic)$/.test(name)) return 0;
  if (/^(?:normal|standard|intermediate|novice)$/.test(name)) return 1;
  if (/^(?:hard|advanced|difficult)$/.test(name)) return 2;
  if (/^(?:expert|extreme|insane|extra|oni)$/.test(name)) return 3;
  return -1;
}
function chartRating(map) {
  const tier = mapTier(map.difficulty);
  const { notes, osuOverallDifficulty } = map.chart;
  const density = notes.length / Math.max(10, map.requiredDuration - notes[0].t);
  return tier < 0 ? density + Math.max(0, osuOverallDifficulty ?? 5) * 0.12 : [1, 3, 5, 7][tier];
}
function slotMaps(batch) {
  const size2 = batch.length;
  if (size2 === 4) return [0, 1, 2, 3];
  const fallback = size2 === 1 ? [1] : size2 === 2 ? [0, 2] : [0, 1, 3];
  let best = null, penalty = Infinity;
  function choose2(current, last) {
    if (current.length === size2) {
      const cost = current.reduce((sum, index, i) => {
        const exact = mapTier(batch[i].difficulty);
        return sum + Math.abs(index - (exact >= 0 ? exact : fallback[i])) * (exact >= 0 ? 5 : 1);
      }, 0);
      if (cost < penalty) {
        penalty = cost;
        best = current;
      }
      return;
    }
    for (let i = last + 1; i <= 4 - (size2 - current.length); i++) choose2([...current, i], i);
  }
  choose2([], -1);
  return best;
}
async function packManiaMaps(mapGroup, { audio, artworkFor = () => null }) {
  const songs = [], sorted2 = mapGroup.slice().sort((a, b) => chartRating(a) - chartRating(b) || a.path.localeCompare(b.path));
  const chunks = Math.ceil(sorted2.length / 4);
  for (let start2 = 0; start2 < sorted2.length; start2 += 4) {
    const batch = sorted2.slice(start2, start2 + 4), preset = slotMaps(batch);
    const charts = {}, difficulties = {};
    for (const [i, map] of batch.entries()) {
      const slot = slots[preset[i]];
      charts[slot] = { ...map.chart, difficulty: slot };
      difficulties[slot] = map.difficulty;
    }
    songs.push({
      title: batch[0].title + (chunks > 1 ? " \xB7 Set " + (start2 / 4 + 1) + " / " + chunks : ""),
      artist: batch.find((m) => m.artist)?.artist ?? "",
      audio,
      artwork: await artworkFor(batch),
      charts,
      difficulties,
      requiredDuration: Math.max(...batch.map((m) => m.requiredDuration))
    });
  }
  return songs;
}
async function importOsuArchive(file) {
  const index = await readOszDirectory(file);
  const maps = [...index.entries()].filter(([name]) => name.endsWith(".osu"));
  if (!maps.length) throw error("The .osz archive does not contain any .osu beatmaps.");
  if (maps.length > MAX_MAPS || maps.reduce((sum, [, record]) => sum + record.size, 0) > MAX_MAP_TOTAL)
    throw error("The .osz contains too many or too large beatmap files (64 files / 16 MB total).", "size");
  const songs = [], skipped = [], grouped = /* @__PURE__ */ new Map(), assets = /* @__PURE__ */ new Map(), failedAudio = /* @__PURE__ */ new Map();
  let mediaBytes = 0;
  const skip = (name, e) => skipped.push({ name, reason: e.message, code: e.code ?? "format" });
  for (const [key, record] of maps) {
    try {
      const desc = parseMania4K(await record.read(MAX_MAP)), parent = key.slice(0, key.lastIndexOf("/") + 1);
      const path = mediaPath(parent, desc.audioName, index);
      if (!path) throw error("Missing audio: " + basename(desc.audioName) + ".", "audio");
      if (failedAudio.has(path)) throw failedAudio.get(path);
      if (!assets.has(path)) {
        const ref = index.get(path), type = audioType(path);
        try {
          if (!type || !ref.size || ref.size > MAX_AUDIO) throw error("The track audio is empty, unsupported or larger than 96 MB.", "audio");
          if (mediaBytes + ref.size > MAX_MEDIA) throw error("Referenced audio exceeds the total 128 MB import limit.", "size");
          const bytes2 = await ref.read(MAX_AUDIO);
          assets.set(path, new File([bytes2], basename(ref.name), { type }));
          mediaBytes += bytes2.length;
        } catch (e) {
          failedAudio.set(path, e);
          throw e;
        }
      }
      if (!grouped.has(path)) grouped.set(path, []);
      grouped.get(path).push({ ...desc, path: key, coverPath: desc.backgroundName ? mediaPath(parent, desc.backgroundName, index) : null });
    } catch (e) {
      skip(record.name, e);
    }
  }
  const artworkAssets = /* @__PURE__ */ new Map();
  async function artworkFor(batch) {
    for (const path of new Set(batch.map((x) => x.coverPath).filter(Boolean))) {
      if (!artworkAssets.has(path)) {
        const entry = index.get(path);
        let art2 = null;
        if (entry.size && entry.size <= MAX_ART && mediaBytes + entry.size <= MAX_MEDIA) try {
          const bytes2 = await entry.read(MAX_ART), type = imageType(bytes2);
          if (type) {
            art2 = new Blob([bytes2], { type });
            mediaBytes += bytes2.length;
          }
        } catch {
        }
        artworkAssets.set(path, art2);
      }
      const art = artworkAssets.get(path);
      if (art) return art;
    }
    return null;
  }
  for (const [path, mapGroup] of grouped) for (const song of await packManiaMaps(mapGroup, { audio: assets.get(path), artworkFor })) songs.push(song);
  if (!songs.length) {
    const explains = skipped.find((e) => e.code !== "mode" && e.code !== "keys");
    throw error("No playable osu!mania 4K difficulties found." + (explains ? " " + explains.reason : ""), explains?.code ?? "mode");
  }
  return { songs, skipped };
}

// src/osu-folder-import.js
var MiB = 1024 * 1024;
var OSU_FOLDER_LIMITS = Object.freeze({
  files: 6e4,
  maps: 2e3,
  mapBytes: 2 * MiB,
  totalMapBytes: 128 * MiB,
  notes: 7e5,
  audioBytes: 96 * MiB,
  artworkBytes: 8 * MiB
});
var musicFile = /\.(?:mp3|wav|ogg|oga|opus|m4a|mp4|aac|flac)$/i;
var coverFile = /\.(?:png|jpe?g|webp|gif)$/i;
var mapFile = /\.osu$/i;
var compare = (a, b) => a === b ? 0 : a < b ? -1 : 1;
var leaf = (path) => String(path ?? "").replaceAll("\\", "/").split("/").filter(Boolean).at(-1) || "";
var capped = (limits, key) => {
  const size2 = limits?.[key], maximum = OSU_FOLDER_LIMITS[key];
  return Number.isSafeInteger(size2) && size2 > 0 ? Math.min(maximum, size2) : maximum;
};
var folderError = (message2, code = "folder") => Object.assign(new Error(message2), { code });
var yieldToPage = () => new Promise((resolve) => setTimeout(resolve, 0));
function checkAbort(signal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("Folder scan cancelled.", "AbortError");
}
function selectedPath(value) {
  const normalized = normalizeOsuPath(value);
  if (!normalized || normalized.startsWith("__macosx/") || normalized.includes("/__macosx/")) return null;
  const path = value.replaceAll("\\", "/").split("/").filter((part) => part && part !== ".").join("/").normalize("NFC");
  return { path, key: normalized, folder: path.slice(0, path.lastIndexOf("/") + 1) };
}
function recognized(path) {
  return mapFile.test(path) || musicFile.test(path) || coverFile.test(path);
}
function fits(file, max) {
  return Number.isSafeInteger(file.size) && file.size > 0 && file.size <= max;
}
function resolveRelative(assets, folder, name) {
  const child = selectedPath(name);
  if (!child) return { entry: null, ambiguous: false };
  const key = (folder + child.path).normalize("NFC").toLowerCase();
  const found = (assets.get(key) || []).filter((entry) => entry.path.startsWith(folder));
  return { entry: found.length === 1 ? found[0] : null, ambiguous: found.length > 1 };
}
async function importOsuFolder(files, { onProgress = () => {
}, signal, limits } = {}) {
  checkAbort(signal);
  if (!files?.[Symbol.iterator]) throw folderError("Choose an osu!stable Songs folder or an extracted beatmap folder.");
  const maxFiles = capped(limits, "files"), maxMaps = capped(limits, "maps"), maxMapBytes = capped(limits, "mapBytes");
  const maxTotal = capped(limits, "totalMapBytes"), maxNotes = capped(limits, "notes");
  const maxAudio = capped(limits, "audioBytes"), maxCover = capped(limits, "artworkBytes");
  if (Number.isSafeInteger(files.length) && files.length > maxFiles)
    throw folderError("This folder contains too many files. Select a smaller Songs subfolder.", "size");
  const assets = /* @__PURE__ */ new Map(), mapCounts = /* @__PURE__ */ new Map(), maps = [], skipped = [], grouped = /* @__PURE__ */ new Map();
  let indexed = 0, scanned = 0, found = 0, readBytes = 0, retainedNotes = 0, limitReason = "";
  const skip = (entry, e) => skipped.push({ name: leaf(entry.path) || leaf(entry.file?.name), reason: e.message ?? String(e), code: e.code ?? "format" });
  const update = (phase, done, total) => onProgress({ phase, scanned: done, total, found, skipped: skipped.length });
  const indexTotal = Number.isSafeInteger(files.length) ? files.length : null;
  update("index", 0, indexTotal);
  for (const supplied of files) {
    if (++indexed > maxFiles) throw folderError("This folder contains too many files. Select a smaller Songs subfolder.", "size");
    const file = supplied?.file ?? supplied;
    const raw = supplied?.file ? supplied.path || file?.webkitRelativePath || file?.name : file?.webkitRelativePath || file?.name;
    if (file?.arrayBuffer && typeof raw === "string" && recognized(raw)) {
      const path = selectedPath(raw);
      if (path) {
        const row = { ...path, file };
        if (!assets.has(row.key)) assets.set(row.key, []);
        assets.get(row.key).push(row);
        if (mapFile.test(row.path)) {
          const countKey = row.key + "\0" + row.folder;
          mapCounts.set(countKey, (mapCounts.get(countKey) || 0) + 1);
          maps.push(row);
        }
      } else if (mapFile.test(raw)) skip({ path: raw, file }, folderError("The selected beatmap has an invalid relative path.", "path"));
    }
    if (indexed % 512 === 0) {
      update("index", indexed, indexTotal);
      await yieldToPage();
      checkAbort(signal);
    }
  }
  update("index", indexed, indexTotal ?? indexed);
  if (!maps.length) throw folderError("No .osu maps in this folder. Select osu!stable\u2019s Songs folder or one beatmap folder. For osu!lazer, export an .osz from the game instead.", "empty");
  maps.sort((a, b) => compare(a.key, b.key) || compare(a.path, b.path));
  update("scan", 0, maps.length);
  for (const entry of maps) {
    checkAbort(signal);
    if (scanned >= maxMaps) {
      limitReason = "This folder exceeds the map scan limit. Select a smaller beatmap folder to import the rest.";
      break;
    }
    if (fits(entry.file, maxMapBytes) && readBytes + entry.file.size > maxTotal) {
      limitReason = "This folder exceeds the scan size limit. Select a smaller beatmap folder to import the rest.";
      break;
    }
    try {
      if (!fits(entry.file, maxMapBytes)) throw folderError("The .osu file is empty or larger than 2 MB.", "size");
      if (mapCounts.get(entry.key + "\0" + entry.folder) !== 1)
        throw folderError("Duplicate beatmap names in this folder.", "path");
      readBytes += entry.file.size;
      const source = await entry.file.arrayBuffer();
      checkAbort(signal);
      const desc = parseMania4K(source);
      const audio = resolveRelative(assets, entry.folder, desc.audioName);
      if (audio.ambiguous) throw folderError("Several audio files match " + leaf(desc.audioName) + ".", "audio");
      if (!audio.entry) throw folderError("Missing audio in this beatmap folder: " + leaf(desc.audioName) + ".", "audio");
      if (!musicFile.test(audio.entry.path) || !fits(audio.entry.file, maxAudio))
        throw folderError("The track audio is empty, unsupported or larger than 96 MB.", "audio");
      if (retainedNotes + desc.chart.notes.length > maxNotes) {
        limitReason = "This folder exceeds the total note limit. Select a smaller beatmap folder to import the rest.";
        break;
      }
      const cover = desc.backgroundName ? resolveRelative(assets, entry.folder, desc.backgroundName).entry : null;
      const artwork = cover && coverFile.test(cover.path) && fits(cover.file, maxCover) ? cover.file : null;
      retainedNotes += desc.chart.notes.length;
      if (!grouped.has(audio.entry)) grouped.set(audio.entry, []);
      grouped.get(audio.entry).push({ ...desc, path: entry.key, artwork });
      found++;
    } catch (e) {
      checkAbort(signal);
      skip(entry, e);
    }
    scanned++;
    update("scan", scanned, maps.length);
    if (scanned % 16 === 0) {
      await yieldToPage();
      checkAbort(signal);
    }
  }
  checkAbort(signal);
  const songs = [];
  for (const [entry, mapsForAudio] of grouped) {
    const packed = await packManiaMaps(mapsForAudio, { audio: entry.file, artworkFor: (batch) => batch.find((m) => m.artwork)?.artwork ?? null });
    songs.push(...packed);
  }
  const notScanned = maps.length - scanned;
  if (!songs.length) {
    const reason = limitReason || skipped.find((e) => e.code !== "mode" && e.code !== "keys")?.reason;
    throw folderError("No playable osu!mania 4K difficulties found in this folder." + (reason ? " " + reason : ""), limitReason ? "size" : "empty");
  }
  return { songs, skipped, scanned, total: maps.length, notScanned, limitReason };
}

// src/mania-skin-export.js
var LANES = [0, 1, 2, 3];
var ROLES = ["tap", "head", "body", "tail", "idle", "pressed"];
var HIT_NAMES = { Marvelous: "300g", Perfect: "300", Great: "200", Good: "100", Bad: "50", Miss: "0" };
var MIME = "application/zip";
var MAX_ARCHIVE = 64 * 1024 * 1024;
var MAX_SPRITE = 512;
var textEncoder = new TextEncoder();
var CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = i & 1 ? i >>> 1 ^ 3988292384 : i >>> 1;
  return i >>> 0;
});
function cleanMetadata(v, fallback) {
  const s2 = String(v ?? "").replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, " ").replace(/\/\//g, "/ ").trim().slice(0, 100);
  return s2 || fallback;
}
function color(v) {
  if (typeof v !== "string") throw Error("Use an RGB hex color such as #ff39ba.");
  const m = v.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (!m) throw Error("Use an RGB hex color such as #ff39ba.");
  return "#" + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]).toLowerCase();
}
function bindings(role, i) {
  switch (role) {
    case "tap":
      return `NoteImage${i}`;
    case "head":
      return `NoteImage${i}H`;
    case "body":
      return `NoteImage${i}L`;
    case "tail":
      return `NoteImage${i}T`;
    case "idle":
      return `KeyImage${i}`;
    case "pressed":
      return `KeyImage${i}D`;
  }
}
function sprite(skin, role, i) {
  const id = skin?.[role]?.[i] ?? skin?.hold?.[role]?.[i];
  return id === void 0 ? void 0 : skin.sprites?.[id];
}
function size(source) {
  return [source?.naturalWidth ?? source?.videoWidth ?? source?.width, source?.naturalHeight ?? source?.videoHeight ?? source?.height];
}
function makeCanvas(w, h) {
  const canvas2 = typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(w, h);
  canvas2.width = w;
  canvas2.height = h;
  return canvas2;
}
function raster(source) {
  const [w, h] = size(source);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1 || w / h > 128 || h / w > 128) throw Error("A skin sprite must be a loaded image with usable dimensions.");
  const scale = Math.min(1, MAX_SPRITE / Math.max(w, h)), out = makeCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  out.getContext("2d").drawImage(source, 0, 0, out.width, out.height);
  return out;
}
function tint(source, hex) {
  const out = raster(source), ctx2 = out.getContext("2d"), img = ctx2.getImageData(0, 0, out.width, out.height), d = img.data;
  const palette2 = hex.slice(1).match(/../g).map((x) => parseInt(x, 16)), min = Math.min(...palette2), max = Math.max(...palette2);
  const hue = palette2.map((x) => max === min ? 0 : (x - min) / (max - min));
  for (let k = 0; k < d.length; k += 4) {
    if (!d[k + 3]) continue;
    const lo = Math.min(d[k], d[k + 1], d[k + 2]), hi = Math.max(d[k], d[k + 1], d[k + 2]), spread = hi - lo;
    const neutral = lo + spread * (1 - (max - min) / Math.max(1, max));
    for (let j = 0; j < 3; j++) d[k + j] = max === min ? hi * max / 255 : neutral + (hi - neutral) * hue[j];
  }
  ctx2.putImageData(img, 0, 0);
  return out;
}
function fallbackSprite(role, hex) {
  const out = makeCanvas(64, role === "body" ? 18 : 64), ctx2 = out.getContext("2d");
  ctx2.fillStyle = hex;
  if (role === "body") ctx2.fillRect(22, 0, 20, 18);
  else {
    ctx2.globalAlpha = role === "idle" ? 0.44 : 0.95;
    ctx2.fillRect(7, 24, 50, 16);
  }
  return out;
}
function composeManiaSkin(base2, { name, colors, assets = {} } = {}) {
  if (!base2 || base2.native || !base2.sprites) throw Error("Choose a sprite-based note skin such as Arrow Neon as the template.");
  if (colors !== void 0 && (!Array.isArray(colors) || colors.length !== 4)) throw Error("Choose exactly four lane colors.");
  const palette2 = (colors ?? base2.colors ?? ["#ff39ba", "#22c8ff", "#85ef31", "#ffad25"]).map(color);
  const sprites = { ...base2.sprites }, hold = { head: [], body: [], tail: [] };
  const out = { ...base2, native: false, name: cleanMetadata(name, base2.name || "PulseFour 4K"), colors: palette2, sprites, hold, tap: [], idle: [], pressed: [], splash: [] };
  for (const lane of LANES) {
    const modifiedColor = colors !== void 0 && palette2[lane] !== base2.colors?.[lane]?.toLowerCase();
    for (const role of [...ROLES, "splash"]) {
      const replacement = assets[role]?.[lane];
      const orig = sprite(base2, role, lane);
      let source = replacement ? raster(replacement) : orig ? modifiedColor ? tint(orig, palette2[lane]) : orig : null;
      if (!source) {
        if (role === "splash") source = makeCanvas(16, 16);
        else if (role === "head" || role === "tail") source = sprites[out.tap[lane]] || fallbackSprite(role, palette2[lane]);
        else source = fallbackSprite(role, palette2[lane]);
      }
      const id = `pf-custom-${role}-${lane}`;
      sprites[id] = source;
      (hold[role] || out[role])[lane] = id;
    }
  }
  return out;
}
function crc322(data) {
  let crc = 4294967295;
  for (const value of data) crc = crc >>> 8 ^ CRC_TABLE[(crc ^ value) & 255];
  return (crc ^ 4294967295) >>> 0;
}
function storeZip(entries2, { maxBytes: maxBytes2 = MAX_ARCHIVE, label: label2 = "skin" } = {}) {
  const files = entries2.map(([path, data]) => {
    if (!/^[a-zA-Z0-9._-]+$/.test(path) || path === "." || path === ".." || !(data instanceof Uint8Array)) throw Error("Invalid ZIP entry.");
    return { name: textEncoder.encode(path), data, crc: crc322(data) };
  });
  const names = new Set(entries2.map(([p]) => p.toLowerCase()));
  if (names.size !== files.length || files.length > 65535) throw Error("Duplicate or too many ZIP entries.");
  const centralStart = files.reduce((n, f) => n + 30 + f.name.length + f.data.length, 0);
  const total = centralStart + files.reduce((n, f) => n + 46 + f.name.length, 0) + 22;
  if (total > maxBytes2) throw Error(`The ${label2} archive exceeds ${Math.round(maxBytes2 / 1048576)} MiB.`);
  const bytes2 = new Uint8Array(total), view2 = new DataView(bytes2.buffer);
  const u162 = (at, v) => view2.setUint16(at, v, true), u322 = (at, v) => view2.setUint32(at, v, true);
  let local = 0, central = centralStart;
  for (const { name, data, crc } of files) {
    u322(local, 67324752);
    u162(local + 4, 20);
    u162(local + 6, 2048);
    u162(local + 12, 33);
    u322(local + 14, crc);
    u322(local + 18, data.length);
    u322(local + 22, data.length);
    u162(local + 26, name.length);
    bytes2.set(name, local + 30);
    bytes2.set(data, local + 30 + name.length);
    u322(central, 33639248);
    u162(central + 4, 20);
    u162(central + 6, 20);
    u162(central + 8, 2048);
    u162(central + 14, 33);
    u322(central + 16, crc);
    u322(central + 20, data.length);
    u322(central + 24, data.length);
    u162(central + 28, name.length);
    u322(central + 42, local);
    bytes2.set(name, central + 46);
    local += 30 + name.length + data.length;
    central += 46 + name.length;
  }
  u322(central, 101010256);
  u162(central + 8, files.length);
  u162(central + 10, files.length);
  u322(central + 12, central - centralStart);
  u322(central + 16, centralStart);
  return bytes2;
}
async function encode(canvas2) {
  const blob = typeof canvas2.convertToBlob === "function" ? await canvas2.convertToBlob({ type: "image/png" }) : await new Promise((resolve, reject) => {
    canvas2.toBlob((b) => b ? resolve(b) : reject(Error("Could not encode a skin sprite.")), "image/png");
  });
  return new Uint8Array(await blob.arrayBuffer());
}
async function exportManiaSkin(skin, { name, author, hudSkin = skin } = {}) {
  if (!skin || skin.native || !skin.sprites) throw Error("Choose a sprite-based note skin such as Arrow Neon to export.");
  const iniName = cleanMetadata(name, skin.name || "PulseFour 4K"), iniAuthor = cleanMetadata(author, "PulseFour");
  const rows = ["[General]", `Name: ${iniName}`, `Author: ${iniAuthor}`, "Version: 2.7", "", "[Mania]", "Keys: 4", "ColumnWidth: 64,64,64,64", "KeysUnderNotes: 1", "HitPosition: 402", "NoteBodyStyle: 1"];
  const pending = [];
  for (const lane of LANES) {
    const shade = color(skin.colors?.[lane] || "#eeeeee").slice(1).match(/../g).map((c) => parseInt(c, 16));
    rows.push(`ColourLight${lane + 1}: ${shade.join(",")}`);
    for (const role of ROLES) {
      const stub = `pulsefour-${role}-${lane}`;
      const source = sprite(skin, role, lane) ?? (role === "head" || role === "tail" ? sprite(skin, "tap", lane) : null) ?? fallbackSprite(role, skin.colors?.[lane] || "#eeeeee");
      rows.push(`${bindings(role, lane)}: ${stub}`);
      pending.push([`${stub}.png`, source]);
    }
  }
  for (const [judge, suffix] of Object.entries(HIT_NAMES)) {
    const source = hudSkin?.sprites?.[hudSkin.judgments?.[judge]];
    if (!source) continue;
    const stub = "mania-hit" + suffix;
    rows.push(`Hit${suffix}: ${stub}`);
    pending.push([`${stub}.png`, source]);
  }
  const files = [["skin.ini", textEncoder.encode(rows.join("\r\n") + "\r\n")]];
  for (const [path, img] of pending) {
    const [w, h] = size(img);
    const c = (typeof img.toBlob === "function" || typeof img.convertToBlob === "function") && Math.max(w, h) <= MAX_SPRITE ? img : raster(img);
    files.push([path, await encode(c)]);
  }
  const filename = iniName.normalize("NFKD").replace(/[^a-zA-Z\d._-]+/g, "-").replace(/^[.-]+|[.-]+$/g, "").slice(0, 80) || "PulseFour-4K";
  return { blob: new Blob([storeZip(files)], { type: MIME }), filename: filename + ".osk" };
}

// src/bulk-map-export.js
var MAX_BULK_MAP_BYTES = 128 * 1024 * 1024;
var MAX_NAME = 112;
var RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
var ZIP_END = 22;
var ZIP_ENTRY = 30 + 46;
function ascii2(name) {
  return String(name ?? "").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/\.{2,}/g, ".").replace(/-{2,}/g, "-").replace(/^[._-]+|[._-]+$/g, "");
}
function splitName(value, fallback) {
  const cleaned = ascii2(value);
  const dot = cleaned.lastIndexOf(".");
  const ext = dot > 0 && /^\.[a-zA-Z0-9]{1,10}$/.test(cleaned.slice(dot)) ? cleaned.slice(dot).toLowerCase() : ".zip";
  let base2 = dot > 0 && /^\.[a-zA-Z0-9]{1,10}$/.test(cleaned.slice(dot)) ? cleaned.slice(0, dot) : cleaned;
  base2 = base2.replace(/[._-]+$/, "") || fallback;
  if (RESERVED.test(base2.split(".")[0])) base2 = "map-" + base2;
  return { base: base2, ext };
}
function fullName({ base: base2, ext }, suffix = "") {
  return (base2.slice(0, MAX_NAME - ext.length - suffix.length).replace(/[._-]+$/, "") || "Map") + suffix + ext;
}
function descriptor(entry, i) {
  if (!entry || typeof entry !== "object") throw Error("Each map needs an export file.");
  const value = entry.blob ?? entry.bytes;
  const file = splitName(entry.filename, `Map-${String(i + 1).padStart(3, "0")}`);
  if (value instanceof Blob) return { file, size: value.size, read: async () => new Uint8Array(await value.arrayBuffer()) };
  if (ArrayBuffer.isView(value)) return { file, size: value.byteLength, read: () => new Uint8Array(value.buffer, value.byteOffset, value.byteLength) };
  if (value instanceof ArrayBuffer) return { file, size: value.byteLength, read: () => new Uint8Array(value) };
  throw Error("Each map needs an export file.");
}
function checkAbort2(signal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("The bulk export was cancelled.", "AbortError");
}
async function exportBulkMaps(archives, { filename = "PulseFour Maps.zip", signal } = {}) {
  checkAbort2(signal);
  if (!Array.isArray(archives) || archives.length === 0) throw Error("Select at least one map to export.");
  if (archives.length > 65535) throw Error("Too many maps for one ZIP.");
  const planned = archives.map(descriptor);
  const declared = new Set(planned.map(({ file }) => fullName(file).toLowerCase()));
  const used = /* @__PURE__ */ new Set(), suffixes = /* @__PURE__ */ new Map();
  let bytes2 = ZIP_END;
  for (const entry of planned) {
    if (!Number.isSafeInteger(entry.size) || entry.size <= 0) throw Error("A map export is empty or invalid.");
    const asNamed = fullName(entry.file);
    const family = asNamed.toLowerCase();
    let selected2 = asNamed;
    if (used.has(family)) {
      let suffix = suffixes.get(family) ?? 2;
      do {
        selected2 = fullName(entry.file, "-" + suffix++);
      } while (used.has(selected2.toLowerCase()) || declared.has(selected2.toLowerCase()));
      suffixes.set(family, suffix);
    }
    used.add(selected2.toLowerCase());
    entry.name = selected2;
    bytes2 += entry.size + ZIP_ENTRY + selected2.length * 2;
    if (bytes2 > MAX_BULK_MAP_BYTES) throw Error("The bulk map archive exceeds 128 MiB. Export fewer maps at a time.");
  }
  const entries2 = [];
  for (const entry of planned) {
    checkAbort2(signal);
    const data = await entry.read();
    if (data.byteLength !== entry.size) throw Error("A map export could not be read completely.");
    entries2.push([entry.name, data]);
  }
  checkAbort2(signal);
  const archive = storeZip(entries2, { maxBytes: MAX_BULK_MAP_BYTES, label: "bulk map" });
  return {
    blob: new Blob([archive], { type: "application/zip" }),
    filename: fullName({ ...splitName(filename, "PulseFour-Maps"), ext: ".zip" }),
    count: entries2.length
  };
}

// src/zip-skin.js
var MAX_ARCHIVE_BYTES = 128 * 1024 * 1024;
var MAX_ENTRIES2 = 12e3;
var decoder = new TextDecoder();
var crcTable2 = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? 3988292384 ^ n >>> 1 : n >>> 1;
  return n >>> 0;
});
function crc323(bytes2) {
  let n = 4294967295;
  for (const byte of bytes2) n = crcTable2[(n ^ byte) & 255] ^ n >>> 8;
  return (n ^ 4294967295) >>> 0;
}
function normalizedSkinPath(name) {
  const path = name.replaceAll("\\", "/");
  if (!path || path.startsWith("/") || path.includes(":") || /[\u0000-\u001f]/.test(path)) return null;
  const parts = path.split("/").filter((p) => p && p !== ".");
  if (!parts.length || parts.includes("..") || parts.includes("__MACOSX")) return null;
  return parts.join("/").normalize("NFC").toLowerCase();
}
async function rawInflate(data, expected) {
  let reader;
  try {
    reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  } catch {
    throw Error("This browser cannot unpack .osk files. Extract the skin and import its folder instead.");
  }
  const bytes2 = new Uint8Array(expected);
  let length = 0;
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > expected) {
        await reader.cancel();
        throw Error("Skin ZIP expands beyond its declared size.");
      }
      bytes2.set(value, length);
      length += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (length !== expected) throw Error("Incomplete file in skin ZIP.");
  return bytes2;
}
async function listSkinZip(file) {
  if (file.size > MAX_ARCHIVE_BYTES) throw Error("Skin archives must be 128 MB or smaller.");
  const bytes2 = new Uint8Array(await file.arrayBuffer());
  const view2 = new DataView(bytes2.buffer);
  const u162 = (i) => view2.getUint16(i, true), u322 = (i) => view2.getUint32(i, true);
  if (bytes2.length < 22) throw Error("Not an osu! skin archive or ZIP.");
  let end = bytes2.length - 22;
  for (; end >= Math.max(0, bytes2.length - 65557); end--) {
    if (u322(end) === 101010256 && end + 22 + u162(end + 20) === bytes2.length) break;
  }
  if (end < Math.max(0, bytes2.length - 65557)) throw Error("Not an osu! skin archive or ZIP.");
  const count = u162(end + 10), length = u322(end + 12), start2 = u322(end + 16);
  if (u162(end + 4) || u162(end + 6) || count !== u162(end + 8) || count > MAX_ENTRIES2 || start2 + length !== end)
    throw Error("Unsupported or damaged skin ZIP directory.");
  const files = /* @__PURE__ */ new Map();
  let pos = start2;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || u322(pos) !== 33639248) throw Error("Damaged skin ZIP directory.");
    const flags = u162(pos + 8), method = u162(pos + 10), crc = u322(pos + 16), compressed = u322(pos + 20), size2 = u322(pos + 24);
    const nameLength = u162(pos + 28), extraLength = u162(pos + 30), commentLength = u162(pos + 32), offset = u322(pos + 42);
    const next = pos + 46 + nameLength + extraLength + commentLength;
    if (next > end) throw Error("Truncated skin ZIP directory.");
    const name = decoder.decode(bytes2.subarray(pos + 46, pos + 46 + nameLength));
    const path = normalizedSkinPath(name);
    if (path && /\.(?:png|ini)$/i.test(path) && !name.endsWith("/")) {
      if (files.has(path)) throw Error("Duplicate file name in skin ZIP: " + path);
      files.set(path, { size: size2, read: async (limit3) => {
        if (size2 > limit3) throw Error("A skin asset is too large.");
        if (flags & 1) throw Error("Password-protected skins are not supported.");
        if (offset + 30 > start2 || u322(offset) !== 67324752) throw Error("Damaged ZIP file entry.");
        const localNameLength = u162(offset + 26), localExtraLength = u162(offset + 28);
        const from = offset + 30 + localNameLength + localExtraLength;
        if (from + compressed > start2 || u162(offset + 8) !== method || normalizedSkinPath(decoder.decode(bytes2.subarray(offset + 30, offset + 30 + localNameLength))) !== path)
          throw Error("Invalid ZIP file entry.");
        const packed = bytes2.subarray(from, from + compressed);
        let unpacked;
        if (method === 0 && compressed === size2) unpacked = packed;
        else if (method === 8) unpacked = await rawInflate(packed, size2);
        else throw Error("Unsupported skin ZIP compression.");
        if (crc323(unpacked) !== crc) throw Error("Damaged file in skin ZIP.");
        return unpacked;
      } });
    }
    pos = next;
  }
  if (pos !== end) throw Error("Damaged skin ZIP directory.");
  return files;
}

// src/mania-skin.js
var MAX_SPRITE2 = 8 * 1024 * 1024;
var MAX_TOTAL = 24 * 1024 * 1024;
var MAX_INI = 128 * 1024;
var MAX_DIMENSION = 8192;
var MAX_PIXELS = 18 * 1024 * 1024;
var MAX_TOTAL_PIXELS = 48 * 1024 * 1024;
var LEGACY_DIMENSION = 4096;
var LEGACY_PIXELS = 8 * 1024 * 1024;
var RESIZED_DIMENSION = 768;
var LANES2 = [1, 2, 2, 1];
var COLORS = ["#77ddf7", "#a59bff", "#a59bff", "#77ddf7"];
var JUDGMENTS = { Marvelous: "300g", Perfect: "300", Great: "200", Good: "100", Bad: "50", Miss: "0" };
var cache = /* @__PURE__ */ new Map();
var labels = { ...JUDGMENTS, combo: "Combo", score: "Score" };
var DB_NAME = "pulse-four-skins-v1:" + new URL("../", import.meta.url).pathname;
var beforeSlash = (s2) => s2.replace(/\s+\/\/.*$/, "").trim().replace(/^"(.*)"$/, "$1");
var encoder = new TextEncoder();
var utf8 = new TextDecoder();
function parseManiaConfig(data) {
  const ini = typeof data === "string" ? data : new TextDecoder(data[0] === 255 && data[1] === 254 ? "utf-16le" : data[0] === 254 && data[1] === 255 ? "utf-16be" : "utf-8").decode(data);
  const mania = [], general = /* @__PURE__ */ new Map();
  let section = null;
  for (const raw of ini.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//") || line.startsWith(";")) continue;
    const header = line.match(/^\[([^\]]+)\]/);
    if (header) {
      const h = header[1].trim().toLowerCase();
      if (h === "mania") {
        section = /* @__PURE__ */ new Map();
        mania.push(section);
      } else section = h === "general" ? general : null;
      continue;
    }
    const i = line.indexOf(":");
    if (i >= 0 && section) section.set(line.slice(0, i).trim().toLowerCase(), beforeSlash(line.slice(i + 1)));
  }
  return { general, mania: mania.find((section2) => Number(section2.get("keys")) === 4) ?? /* @__PURE__ */ new Map() };
}
function folderEntries(input) {
  const files = /* @__PURE__ */ new Map();
  for (const file of input) {
    const path = normalizedSkinPath(file.webkitRelativePath || file.name);
    if (!path || !/\.(?:png|ini)$/i.test(path)) continue;
    if (files.size >= 12e3) throw Error("The skin folder contains too many files.");
    if (files.has(path)) throw Error("Duplicate file name in skin folder: " + path);
    files.set(path, { size: file.size, read: async (limit3) => {
      if (file.size > limit3) throw Error("A skin asset is too large.");
      return new Uint8Array(await file.arrayBuffer());
    } });
  }
  return files;
}
function assetCandidates(name) {
  if (!name) return [];
  const stem2 = normalizedSkinPath(name);
  if (!stem2 || !stem2.trim()) return [];
  const path = stem2.replace(/\.png$/, "");
  return [.../* @__PURE__ */ new Set([path + "@2x.png", path + ".png", path + "-0@2x.png", path + "-0.png"])];
}
function maybeColor(value, fallback) {
  const n = value?.split(",").slice(0, 3).map((v) => Number(v.trim()));
  return n?.length === 3 && n.every((v) => Number.isInteger(v) && v >= 0 && v <= 255) ? "#" + n.map((v) => v.toString(16).padStart(2, "0")).join("") : fallback;
}
var SkinImageSizeError = class extends Error {
};
function pngDimensions(data, path) {
  const h = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 24 || h.getUint32(0) !== 2303741511 || h.getUint32(4) !== 218765834 || h.getUint32(8) !== 13 || h.getUint32(12) !== 1229472850) throw Error(`The skin asset \u201C${path}\u201D is not a valid PNG.`);
  const width = h.getUint32(16), height = h.getUint32(20);
  if (!width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION || width * height > MAX_PIXELS)
    throw new SkinImageSizeError(`The skin asset \u201C${path}\u201D (${width} \xD7 ${height}) exceeds the maximum supported dimensions: 8,192 px per side and 18 Mi pixels per image.`);
  return { width, height };
}
async function compactSkinSprite(bytes2, dimensions, path) {
  const blob = new Blob([bytes2], { type: "image/png" });
  const { width, height } = dimensions;
  if (Math.max(width, height) <= LEGACY_DIMENSION && width * height <= LEGACY_PIXELS) return { blob, dimensions };
  const scale = RESIZED_DIMENSION / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  let img;
  try {
    img = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" });
    const c = canvas(w, h), ctx2 = c.getContext("2d");
    if (img.width !== w || img.height !== h) throw Error("Unexpected image dimensions after resizing");
    ctx2.drawImage(img, 0, 0);
    const baked = await new Promise((resolve) => c.toBlob(resolve, "image/png"));
    if (!baked) throw Error("Image encoding failed");
    return { blob: baked, dimensions: { width: w, height: h } };
  } catch {
    throw Error(`Could not resize the skin asset \u201C${path}\u201D (${width} \xD7 ${height}). Try a smaller PNG.`);
  } finally {
    img?.close();
  }
}
function bytesHex(bytes2) {
  return Array.from(bytes2, (v) => v.toString(16).padStart(2, "0")).join("");
}
var sha = async (data) => bytesHex(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
var archiveName = (file) => String(file.name || "").replace(/\.(?:osk|zip)$/i, "");
var cleanName = (s2) => String(s2 || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 96);
async function inspectManiaSkin(input) {
  const directBlob = input && typeof input.arrayBuffer === "function";
  const list = directBlob ? [input] : Array.from(input ?? []);
  if (!list.length) throw Error("Choose an .osk or .zip file, or an extracted skin folder.");
  const archive = list.length === 1 && /\.(?:osk|zip)$/i.test(list[0].name || "");
  const files = archive ? await listSkinZip(list[0]) : folderEntries(list);
  const candidates = [...files.keys()].filter((p) => p.split("/").at(-1) === "skin.ini").sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  if (candidates.length > 1 && candidates[0].split("/").length === candidates[1].split("/").length)
    throw Error("This package contains more than one skin folder. Import one skin at a time.");
  const ini = candidates[0], root = ini ? ini.slice(0, -8) : "";
  const { general, mania } = ini ? parseManiaConfig(await files.get(ini).read(MAX_INI)) : parseManiaConfig("");
  let defaultRoot = root;
  if (!ini) {
    const fallback = [...files.keys()].find((p) => /(?:^|\/)mania-note[12](?:-0)?(?:@2x)?\.png$/i.test(p));
    if (fallback) defaultRoot = fallback.slice(0, fallback.lastIndexOf("/") + 1);
  }
  const name = cleanName(general.get("name")) || cleanName(archive ? archiveName(list[0]) : String(list[0].webkitRelativePath || "").split("/")[0]) || "Imported osu!mania skin";
  const colors = LANES2.map((_, lane) => maybeColor(mania.get("colourlight" + (lane + 1)), maybeColor(mania.get("colour" + (lane + 1)), COLORS[lane])));
  let total = 0, pixels = 0;
  const images = {}, hashes = [];
  const spriteIds = { tap: [], idle: [], pressed: [], splash: [], hold: { head: [], body: [], tail: [] }, judgments: {} };
  const loaded = /* @__PURE__ */ new Map(), rejectedSizes = /* @__PURE__ */ new Map();
  const choose2 = async (id2, ...options2) => {
    const candidates2 = options2.flatMap(assetCandidates).map((path) => defaultRoot + path);
    let sizeError;
    for (const path of candidates2) {
      if (!files.has(path)) continue;
      if (rejectedSizes.has(path)) {
        sizeError ??= rejectedSizes.get(path);
        continue;
      }
      if (!loaded.has(path)) {
        const entry2 = files.get(path);
        if (entry2.size > MAX_SPRITE2) {
          const error2 = new SkinImageSizeError(`The skin asset \u201C${path}\u201D exceeds the 8 MiB file limit.`);
          rejectedSizes.set(path, error2);
          sizeError ??= error2;
          continue;
        }
        const bytes2 = await entry2.read(MAX_SPRITE2);
        let dimensions;
        try {
          dimensions = pngDimensions(bytes2, path);
        } catch (e) {
          if (!(e instanceof SkinImageSizeError)) throw e;
          rejectedSizes.set(path, e);
          sizeError ??= e;
          continue;
        }
        total += entry2.size;
        if (total > MAX_TOTAL) throw Error("Selected osu! skin images exceed 24 MiB.");
        pixels += dimensions.width * dimensions.height;
        if (pixels > MAX_TOTAL_PIXELS) throw Error(`The selected skin images exceed the total pixel limit at \u201C${path}\u201D. Try smaller PNGs.`);
        loaded.set(path, { ...await compactSkinSprite(bytes2, dimensions, path), hash: await sha(bytes2) });
      }
      const entry = loaded.get(path);
      images[id2] = { blob: entry.blob, dimensions: entry.dimensions };
      hashes.push(id2 + ":" + entry.hash);
      return true;
    }
    if (sizeError) throw sizeError;
    return false;
  };
  let tapCount = 0;
  for (let lane = 0; lane < 4; lane++) {
    const n = LANES2[lane];
    for (const [which, config, defaults] of [
      ["tap", "noteimage" + lane, "mania-note" + n],
      ["idle", "keyimage" + lane, "mania-key" + n],
      ["pressed", "keyimage" + lane + "d", "mania-key" + n + "d"],
      ["splash", "lightingn", "lightingN"],
      ["head", "noteimage" + lane + "h", "mania-note" + n + "h"],
      ["body", "noteimage" + lane + "l", "mania-note" + n + "l"],
      ["tail", "noteimage" + lane + "t", "mania-note" + n + "t"]
    ]) {
      const id2 = which + lane;
      if (await choose2(id2, mania.get(config), defaults) && which === "tap") tapCount++;
      (spriteIds.hold[which] || spriteIds[which]).push(id2);
    }
  }
  if (!tapCount) throw Error("No 4K osu!mania note PNGs were found. Use an osu!mania skin that includes 4K or the default mania-note1/2 images.");
  let judgmentCount = 0;
  for (const [judgment, num] of Object.entries(JUDGMENTS)) {
    const id2 = "judge" + judgment;
    if (await choose2(id2, mania.get("hit" + num), "mania-hit" + num)) judgmentCount++;
    spriteIds.judgments[judgment] = id2;
  }
  const hasHud = judgmentCount > 0, hud = { combo: "hudCombo", score: "hudScore" };
  const id = "osu-" + (await sha(encoder.encode(JSON.stringify([name, colors, hashes])))).slice(0, 32);
  return { id, name, local: true, hasHud, colors, ...spriteIds, hud, images };
}
function canvas(width, height) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}
function fit(source, width, height) {
  const c = canvas(width, height), ctx2 = c.getContext("2d");
  const scale = Math.min(width / source.width, height / source.height);
  const w = source.width * scale, h = source.height * scale;
  ctx2.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return c;
}
function mockSprite(role, colour, width, height) {
  const c = canvas(width, height), cx = c.getContext("2d");
  cx.fillStyle = colour;
  cx.strokeStyle = colour;
  cx.lineWidth = Math.max(2, height * 0.09);
  if (role === "body") cx.fillRect(width * 0.12, 0, width * 0.76, height);
  else if (role === "idle") cx.strokeRect(width * 0.1, height * 0.25, width * 0.8, height * 0.5);
  else if (role === "splash") {
    const g = cx.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, Math.min(width, height) * 0.5);
    g.addColorStop(0, colour);
    g.addColorStop(1, "#0000");
    cx.fillStyle = g;
    cx.fillRect(0, 0, width, height);
  } else cx.fillRect(width * 0.08, height * 0.23, width * 0.84, height * 0.54);
  return c;
}
function mockLabel(label2) {
  const c = canvas(256, 72), cx = c.getContext("2d");
  cx.font = "bold 27px system-ui";
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.shadowColor = "#080c18";
  cx.shadowBlur = 8;
  cx.fillStyle = "#e6edff";
  cx.fillText(label2, 128, 36);
  return c;
}
async function bitmap(file) {
  const img = await createImageBitmap(file.blob);
  if (img.width !== file.dimensions.width || img.height !== file.dimensions.height) {
    img.close();
    throw Error("Unexpected image dimensions in skin.");
  }
  return img;
}
async function materializeManiaSkin(record) {
  const sprites = {}, bitmaps = /* @__PURE__ */ new Map();
  const get = async (id) => {
    const file = record.images[id];
    if (!file) return null;
    if (!bitmaps.has(file.blob)) bitmaps.set(file.blob, await bitmap(file));
    return bitmaps.get(file.blob);
  };
  const ratios = record.tap.map((id) => record.images[id]?.dimensions).filter((d) => d && d.width > 1 && d.height > 1).map((d) => d.height / d.width).sort((a, b) => a - b);
  const tapH = Math.round(192 * Math.min(1.45, Math.max(0.18, ratios[Math.floor(ratios.length / 2)] || 0.72)));
  try {
    for (let lane = 0; lane < 4; lane++) {
      const { tap, idle, pressed, splash, hold } = record, color2 = record.colors[lane];
      const tapId = tap[lane], keyId = idle[lane], pressedId = pressed[lane], headId = hold.head[lane];
      const tapImg = await get(tapId), keyImg = await get(keyId), pressedImg = await get(pressedId);
      sprites[tapId] = tapImg ? fit(tapImg, 192, tapH) : mockSprite("tap", color2, 192, tapH);
      sprites[keyId] = keyImg ? fit(keyImg, 192, tapH) : mockSprite("idle", color2, 192, tapH);
      sprites[pressedId] = pressedImg ? fit(pressedImg, 192, tapH) : sprites[tapId];
      const light = await get(splash[lane]);
      sprites[splash[lane]] = light ? fit(light, 192, tapH) : mockSprite("splash", color2, 192, tapH);
      const head = await get(headId);
      sprites[headId] = head ? fit(head, 192, tapH) : sprites[tapId];
      const bodyId = hold.body[lane], tailId = hold.tail[lane], body = await get(bodyId), tail = await get(tailId);
      if (body) {
        const tileH = Math.max(1, Math.round(96 * Math.min(2, body.height / body.width)));
        const c = canvas(96, Math.max(18, tileH));
        const cx = c.getContext("2d");
        for (let top = 0; top < c.height; top += tileH) cx.drawImage(body, 0, top, 96, tileH);
        sprites[bodyId] = c;
      } else sprites[bodyId] = mockSprite("body", color2, 96, 24);
      sprites[tailId] = tail ? fit(tail, 192, tapH) : sprites[headId];
    }
    for (const [judgment, id] of Object.entries(record.judgments)) {
      const img = await get(id);
      sprites[id] = img ? fit(img, 288, 80) : mockLabel(judgment);
    }
    for (const [role, id] of Object.entries(record.hud)) sprites[id] = mockLabel(labels[role]);
    const { images, ...rest } = record;
    return { ...rest, sprites, native: false, noteScale: 0.88, noteAspect: 192 / tapH };
  } finally {
    for (const image2 of bitmaps.values()) image2.close();
  }
}
var connection;
function database() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request2 = indexedDB.open(DB_NAME, 1);
    request2.onupgradeneeded = () => {
      request2.result.createObjectStore("meta", { keyPath: "id" });
      request2.result.createObjectStore("skins", { keyPath: "id" });
    };
    request2.onsuccess = () => {
      const db = request2.result;
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      resolve(db);
    };
    request2.onerror = () => reject(request2.error);
    request2.onblocked = () => reject(Error("Close other PulseFour tabs before importing a skin."));
  }).catch((e) => {
    connection = null;
    throw e;
  });
  return connection;
}
async function transaction(tables, mode, operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const txn = db.transaction(tables, mode), request2 = operation(txn);
    txn.oncomplete = () => resolve(request2.result);
    txn.onabort = () => reject(txn.error ?? request2.error ?? Error("Could not access locally stored skins."));
  });
}
async function importManiaSkin(input) {
  const record = await inspectManiaSkin(input), skin = await materializeManiaSkin(record);
  const { id, name, local, hasHud } = record, meta = { id, name, local, hasHud };
  await transaction(["meta", "skins"], "readwrite", (txn) => {
    txn.objectStore("skins").put(record);
    return txn.objectStore("meta").put(meta);
  });
  keep(id, Promise.resolve(skin));
  return meta;
}
function keep(id, promise) {
  if (cache.has(id)) cache.delete(id);
  if (cache.size >= 6) cache.delete(cache.keys().next().value);
  cache.set(id, promise);
  return promise;
}
async function listManiaSkins() {
  const result = await transaction("meta", "readonly", (txn) => txn.objectStore("meta").getAll());
  return result.sort((a, b) => a.name.localeCompare(b.name));
}
function loadManiaSkin(id) {
  const cached = cache.get(id);
  if (cached) return cached;
  return keep(id, transaction("skins", "readonly", (txn) => txn.objectStore("skins").get(id)).then((record) => {
    if (!record) throw Error("The imported skin is no longer in this browser.");
    return materializeManiaSkin(record);
  }).catch((e) => {
    cache.delete(id);
    throw e;
  }));
}

// src/skins.js
var base = new URL("../assets/skins/", import.meta.url);
var ORIGINAL = Object.freeze({ id: "original", name: "Original", native: true });
var JUDGMENTS2 = ["Marvelous", "Perfect", "Great", "Good", "Bad", "Miss"];
function validateManifest(m, w, h) {
  if (m.schema !== 1 || !m.id || !Array.isArray(m.colors) || m.colors.length !== 4 || !m.sprites || !Number.isFinite(m.noteAspect) || m.noteAspect <= 0 || !Number.isFinite(m.noteScale) || m.noteScale <= 0 || m.noteScale > 1) throw Error("Invalid skin manifest");
  const names = [];
  for (const k of ["tap", "idle", "pressed", "splash"]) {
    if (!Array.isArray(m[k]) || m[k].length !== 4) throw Error("Invalid " + k);
    names.push(...m[k]);
  }
  names.push(...JUDGMENTS2.map((j) => m.judgments?.[j]), m.hud?.combo, m.hud?.score);
  for (const name of names) {
    const r = m.sprites[name];
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isInteger) || r[0] < 0 || r[1] < 0 || r[2] <= 0 || r[3] <= 0 || r[0] + r[2] > w || r[1] + r[3] > h) throw Error("Invalid sprite: " + name);
  }
  return m;
}
function validateHoldAtlas(m, w, h) {
  if (!m.holdAtlas || !m.holdSprites || !m.hold) throw Error("Incomplete hold artwork");
  const names = [];
  for (const role of ["head", "body", "tail"]) {
    const group = m.hold[role];
    if (!Array.isArray(group) || group.length !== 4) throw Error("Invalid hold artwork: " + role);
    names.push(...group);
  }
  if (new Set(names).size !== 12) throw Error("Duplicate hold artwork");
  for (const name of names) {
    const r = m.holdSprites[name];
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isInteger) || r[0] < 0 || r[1] < 0 || r[2] <= 0 || r[3] <= 0 || r[0] + r[2] > w || r[1] + r[3] > h) throw Error("Invalid hold sprite: " + name);
  }
  return m;
}
function unpack(atlas, rects, sprites) {
  for (const [name, [x, y, w, h]] of Object.entries(rects)) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(atlas, x, y, w, h, 0, 0, w, h);
    sprites[name] = c;
  }
}
var json = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw Error("Skin request failed: " + url);
  return r.json();
};
var image = (url) => new Promise((resolve, reject) => {
  const i = new Image();
  i.onload = () => resolve(i);
  i.onerror = () => reject(Error("Skin image failed: " + url));
  i.src = url;
});
var registryPromise;
var cache2 = /* @__PURE__ */ new Map([["original", Promise.resolve(ORIGINAL)]]);
function listSkins() {
  return registryPromise ??= json(new URL("registry.json", base)).catch((e) => {
    registryPromise = null;
    throw e;
  });
}
function loadSkin(id) {
  if (id?.startsWith("osu-")) return loadManiaSkin(id);
  if (cache2.has(id)) return cache2.get(id);
  const p = (async () => {
    const item = (await listSkins()).find((s2) => s2.id === id);
    if (!item || item.native) throw Error("Unknown skin: " + id);
    const url = new URL(item.manifest, base);
    url.searchParams.set("build", "exp5-2");
    const m = await json(url);
    if (m.id !== id) throw Error("Skin ID mismatch");
    const atlas = await image(new URL(m.atlas, url));
    validateManifest(m, atlas.width, atlas.height);
    const background = new URL(m.background, url).href;
    await image(background);
    const sprites = {};
    unpack(atlas, m.sprites, sprites);
    if (m.holdAtlas || m.holdSprites || m.hold) {
      const holdAtlas = await image(new URL(m.holdAtlas, url));
      validateHoldAtlas(m, holdAtlas.width, holdAtlas.height);
      unpack(holdAtlas, m.holdSprites, sprites);
    }
    return { ...m, sprites, background };
  })().catch((e) => {
    cache2.delete(id);
    throw e;
  });
  cache2.set(id, p);
  return p;
}
function spriteSize(skin, lw) {
  const w = Math.min(lw * skin.noteScale, 76);
  return [w, w / skin.noteAspect];
}
function drawPreview(host, skin) {
  host.replaceChildren();
  for (let i = 0; i < 4; i++) {
    const c = document.createElement("canvas");
    c.width = 72;
    c.height = 72;
    const ctx2 = c.getContext("2d");
    if (skin.native) {
      ctx2.fillStyle = i === 0 || i === 3 ? "#77ddf7" : "#a59bff";
      ctx2.fillRect(4, 30, 64, 12);
    } else {
      ctx2.drawImage(skin.sprites[skin.tap[i]], 4, 4, 64, 64);
    }
    host.append(c);
  }
}
var urls = /* @__PURE__ */ new WeakMap();
function skinSpriteURL(skin, name) {
  const sprite2 = skin.sprites[name];
  if (!urls.has(sprite2)) urls.set(sprite2, sprite2.toDataURL());
  return urls.get(sprite2);
}

// src/hud-preview.js
var rhythm = [
  [0, 0.45],
  [1, 1.02],
  [2, 1.56, 1.35],
  [3, 2.1],
  [0, 2.56],
  [1, 3.04],
  [3, 3.48, 1.03],
  [0, 4.14],
  [2, 4.64],
  [1, 5.08],
  [0, 5.55, 1.4],
  [2, 6.12],
  [3, 6.63],
  [1, 7.23]
];
var sample = {
  score: "<small>SCORE</small><strong data-sim-score>0012480</strong>",
  accuracy: "<small>ACCURACY</small><strong data-sim-accuracy>99.50%</strong>",
  maxCombo: "<small>MAX COMBO</small><strong data-sim-max>18</strong>",
  combo: "<strong data-sim-combo>18</strong><small>COMBO</small>",
  judgment: "<strong data-sim-judgment>PERFECT</strong>",
  judgments: "<small>JUDGMENTS</small><span data-sim-count>24M / 5P</span>",
  keyLegend: "<small>KEYS</small><span data-sim-keys>D F J K</span>",
  inputOverlay: '<span class="hud-sim-keys"><kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd></span>',
  hold: "<small>LONG NOTE</small><span>HOLD</span>",
  time: '<small data-sim-time>0:12 / 0:42</small><span class="hud-sim-bar"><i></i></span>'
};
var previewWidget = (id) => sample[id] ?? "";
var HUD_SIMULATION_MARKUP = `
 <div class="hud-layout-stage" aria-hidden="true">
   <div class="hud-sim-notes">${rhythm.map(([lane, , hold], i) => `<i data-sim-note="${i}" data-lane="${lane}"${hold ? " data-hold" : ""}></i>`).join("")}</div>
   <div class="hud-sim-receptors">${[0, 1, 2, 3].map((lane) => `<b data-lane="${lane}"></b>`).join("")}</div>
 </div>`;

// src/hud-layout.js
var HUD_ITEMS = Object.freeze({
  score: { label: "Score", short: "Score", selector: "#score", withLabel: true, x: 4, y: 19 },
  accuracy: { label: "Accuracy", short: "Accuracy", selector: "#accuracy", withLabel: true, x: 4, y: 34 },
  maxCombo: { label: "Maximum combo", short: "Max combo", selector: "#maxCombo", withLabel: true, x: 4, y: 49 },
  combo: { label: "Live combo", short: "Combo", selector: "#combo", x: 50, y: 32 },
  judgment: { label: "Hit judgment", short: "Judgment", selector: "#judgment", x: 50, y: 48 },
  judgments: { label: "Judgment counts", short: "Counts", selector: "#judges", x: 4, y: 65 },
  keyLegend: { label: "Key legend", short: "Keys", selector: "#keyLegend", x: 96, y: 22 },
  inputOverlay: { label: "Live key overlay", short: "Inputs", selector: "#inputOverlay", x: 50, y: 87 },
  hold: { label: "Hold status", short: "Hold", selector: "#holdStatus", x: 96, y: 43 },
  time: { label: "Time and progress", short: "Progress", selector: ".game-time", x: 50, y: 6 }
});
var ids = Object.keys(HUD_ITEMS);
var limit = (n) => Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
var validNumber = (x) => typeof x === "number" && Number.isFinite(x);
function normalizeHudLayout(value) {
  const normalized = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const id of ids) {
    const point = Object.hasOwn(value, id) ? value[id] : null;
    if (point && validNumber(point.x) && validNumber(point.y)) normalized[id] = { x: limit(point.x), y: limit(point.y) };
  }
  return normalized;
}
function normalizeHudVisibility(value) {
  const normalized = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const id of ids) if (Object.hasOwn(value, id) && typeof value[id] === "boolean") normalized[id] = value[id];
  return normalized;
}
function hudItemVisible(visibility, id, inputOverlay = false) {
  return visibility[id] ?? (id === "inputOverlay" ? inputOverlay : true);
}
function moveHudPoint(point, dx, dy) {
  return { x: limit(point.x + dx), y: limit(point.y + dy) };
}
function putPoint(el, point) {
  el.style.setProperty("--hud-x", point.x + "%");
  el.style.setProperty("--hud-y", point.y + "%");
  el.style.setProperty("--hud-tx", -point.x + "%");
  el.style.setProperty("--hud-ty", -point.y + "%");
}
var gameStates = /* @__PURE__ */ new WeakMap();
function restore(entry) {
  entry.anchor.replaceWith(...entry.nodes);
  entry.widget.remove();
}
function applyHudLayout(gameRoot, value, visibility = {}) {
  if (!gameRoot) return;
  const layout = normalizeHudLayout(value), visible2 = normalizeHudVisibility(visibility);
  for (const id of ids) {
    const item = HUD_ITEMS[id], el = gameRoot.querySelector(item.selector);
    if (!el) continue;
    const attr = "data-hud-config-hidden";
    el.toggleAttribute(attr, visible2[id] === false);
    if (item.withLabel && el.previousElementSibling?.tagName === "SMALL") el.previousElementSibling.toggleAttribute(attr, visible2[id] === false);
  }
  let state2 = gameStates.get(gameRoot);
  if (!state2) {
    if (!Object.keys(layout).length) return;
    const layer = gameRoot.ownerDocument.createElement("div");
    layer.className = "custom-hud-layer";
    gameRoot.append(layer);
    state2 = { layer, moved: /* @__PURE__ */ new Map() };
    gameStates.set(gameRoot, state2);
  }
  for (const [id, entry] of state2.moved) {
    if (!layout[id]) {
      restore(entry);
      state2.moved.delete(id);
    }
  }
  for (const [id, point] of Object.entries(layout)) {
    let entry = state2.moved.get(id);
    if (!entry) {
      const item = HUD_ITEMS[id], el = gameRoot.querySelector(item.selector);
      if (!el) continue;
      const before = el.previousElementSibling;
      const nodes = item.withLabel && before?.tagName === "SMALL" ? [before, el] : [el];
      const doc = gameRoot.ownerDocument, anchor = doc.createComment("hud:" + id), widget = doc.createElement("div");
      nodes[0].before(anchor);
      widget.className = "hud-widget";
      widget.dataset.hudItem = id;
      widget.append(...nodes);
      state2.layer.append(widget);
      entry = { anchor, widget, nodes };
      state2.moved.set(id, entry);
    }
    putPoint(entry.widget, point);
  }
  if (!state2.moved.size) {
    state2.layer.remove();
    gameStates.delete(gameRoot);
  }
}
var HUD_LAYOUT_MARKUP = `
<div class="hud-layout-editor" data-hud-layout-editor>
 <div class="hud-studio-heading">
  <div><small>DISPLAY STUDIO</small><h4>Make it your HUD</h4></div>
  <button type="button" class="secondary" data-hud-layout-play>Pause preview</button>
 </div>
 <p class="hud-layout-help">Drag a visible element or select it below. Arrow keys nudge it; hold Shift for larger steps.</p>
 <div class="hud-layout-map" data-hud-layout-map role="group" aria-label="HUD layout preview">
  ${HUD_SIMULATION_MARKUP}
  ${ids.map((id) => `<button type="button" class="hud-layout-marker" data-hud-layout-marker="${id}" aria-label="${HUD_ITEMS[id].label}" aria-pressed="false">${previewWidget(id)}</button>`).join("")}
 </div>
 <div class="hud-layout-controls">
  <label class="hud-layout-choice">HUD element <select data-hud-layout-select>${ids.map((id) => `<option value="${id}">${HUD_ITEMS[id].label}</option>`).join("")}</select></label>
  <label>Horizontal % <input type="number" min="0" max="100" step=".1" inputmode="decimal" data-hud-layout-x></label>
  <label>Vertical % <input type="number" min="0" max="100" step=".1" inputmode="decimal" data-hud-layout-y></label>
  <label class="hud-layout-visible"><input type="checkbox" data-hud-layout-visible> Show this element</label>
 </div>
 <details class="hud-visibility"><summary>Element visibility <span data-hud-layout-visible-count></span></summary>
  <div>${ids.map((id) => `<label><input type="checkbox" data-hud-layout-widget-visible="${id}">${HUD_ITEMS[id].label}</label>`).join("")}</div>
 </details>
 <p class="hud-layout-status muted" data-hud-layout-status role="status" aria-live="polite"></p>
 <div class="hud-layout-actions">
  <button type="button" class="secondary" data-hud-layout-reset-item>Reset this element</button>
  <button type="button" class="secondary" data-hud-layout-reset-all>Reset all HUD</button>
 </div>
</div>`;

// src/replay-appearance.js
var skinId = (id) => typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,95}$/i.test(id) ? id : null;
function normalizeReplayAppearance(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const notes = skinId(value.notes), hud = skinId(value.hud);
  if (!notes || !hud) return null;
  return {
    notes,
    hud,
    hallway: ["full", "dim", "off"].includes(value.hallway) ? value.hallway : "full",
    layout: normalizeHudLayout(value.layout),
    visibility: normalizeHudVisibility(value.visibility),
    ...Object.hasOwn(value, "direction") ? { direction: normalizeScrollDirection(value.direction) } : {},
    ...Object.hasOwn(value, "playfieldPosition") ? { playfieldPosition: normalizePlayfieldPosition(value.playfieldPosition) } : {}
  };
}

// src/map-difficulty-list.js
var numberFormat = new Intl.NumberFormat(void 0, { maximumFractionDigits: 2 });
function mapDifficultyRows(charts, labels2) {
  return Object.entries(charts ?? {}).flatMap(([slot, chart]) => {
    const count = Array.isArray(chart?.notes) ? chart.notes.length : 0;
    if (!count) return [];
    const name = [labels2?.[slot], chart.osuDifficulty, slot].find((value) => typeof value === "string" && value.trim()).trim();
    const density = Number.isFinite(chart.duration) && chart.duration > 0 ? count / chart.duration : null;
    return [{ slot, name, count, density }];
  });
}
function renderMapDifficultyList(host, { charts, labels: labels2, selectedSlot, onSelect, disabled = false } = {}) {
  if (!host) return;
  const doc = host.ownerDocument;
  const prior = host.contains(doc.activeElement) ? doc.activeElement.dataset.diff : null;
  const options2 = mapDifficultyRows(charts, labels2);
  host.classList.add("map-difficulty-list");
  host.setAttribute("role", "group");
  host.setAttribute("aria-label", "Map difficulty");
  const rows = options2.map(({ slot, name, count, density }, index) => {
    const row = doc.createElement("button");
    row.type = "button";
    row.className = "map-difficulty-row";
    row.dataset.diff = slot;
    row.disabled = disabled;
    row.setAttribute("aria-pressed", String(slot === selectedSlot));
    const tag = doc.createElement("span");
    tag.className = "map-difficulty-keycount";
    tag.textContent = "4K";
    const main = doc.createElement("span");
    main.className = "map-difficulty-main";
    const label2 = doc.createElement("strong");
    label2.className = "map-difficulty-name";
    label2.textContent = name;
    const stats = doc.createElement("span");
    stats.className = "map-difficulty-stats";
    stats.textContent = numberFormat.format(count) + (count === 1 ? " note" : " notes") + (density === null ? "" : " \xB7 " + numberFormat.format(density) + " notes/s");
    main.append(label2, stats);
    const marker = doc.createElement("span");
    marker.className = "map-difficulty-marker";
    marker.setAttribute("aria-hidden", "true");
    marker.textContent = slot === selectedSlot ? "\u2713" : "";
    row.append(tag, main, marker);
    row.onclick = () => onSelect?.(slot);
    row.onkeydown = (event) => {
      let target;
      if (event.key === "ArrowDown") target = rows[(index + 1) % rows.length];
      if (event.key === "ArrowUp") target = rows[(index + rows.length - 1) % rows.length];
      if (event.key === "Home") target = rows[0];
      if (event.key === "End") target = rows.at(-1);
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };
    return row;
  });
  host.replaceChildren(...rows);
  if (prior) rows.find((row) => row.dataset.diff === prior)?.focus({ preventScroll: true });
}

// src/track-art.js
var MAX_IMAGE_BYTES = 8 * 1024 * 1024;
var MAX_TAG_BYTES = 12 * 1024 * 1024;
var MAX_IMAGE_DIMENSION = 8192;
var MAX_IMAGE_PIXELS = 20 * 1024 * 1024;
var MAX_MP4_ATOMS = 2048;
var SIZE = 512;
var text = (b, start2, end) => String.fromCharCode(...b.subarray(start2, end));
var view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
var u32 = (b, p, little = false) => p >= 0 && p + 4 <= b.length ? view(b).getUint32(p, little) : NaN;
var u16 = (b, p, little = false) => p >= 0 && p + 2 <= b.length ? view(b).getUint16(p, little) : NaN;
var u24 = (b, p, little = false) => p >= 0 && p + 3 <= b.length ? little ? b[p] + b[p + 1] * 256 + b[p + 2] * 65536 : b[p] * 65536 + b[p + 1] * 256 + b[p + 2] : NaN;
var ascii3 = (b, p, str) => p >= 0 && p + str.length <= b.length && [...str].every((c, i) => b[p + i] === c.charCodeAt(0));
var take = async (file, start2, len) => new Uint8Array(await file.slice(start2, start2 + len).arrayBuffer());
function syncSafe(b, pos) {
  if (pos + 4 > b.length) return NaN;
  const a = b.subarray(pos, pos + 4);
  if (a.some((n) => n > 127)) return NaN;
  return a[0] * 2 ** 21 + a[1] * 2 ** 14 + a[2] * 2 ** 7 + a[3];
}
function unsynchronize(bytes2) {
  const copy = new Uint8Array(bytes2.length);
  let j = 0;
  for (let i = 0; i < bytes2.length; i++) {
    copy[j++] = bytes2[i];
    if (bytes2[i] === 255 && bytes2[i + 1] === 0) i++;
  }
  return copy.subarray(0, j);
}
function imageInfo(b) {
  if (b.length >= 24 && u32(b, 0) === 2303741511 && u32(b, 4) === 218765834 && u32(b, 8) === 13 && ascii3(b, 12, "IHDR"))
    return { mime: "image/png", width: u32(b, 16), height: u32(b, 20) };
  if (b.length >= 10 && (ascii3(b, 0, "GIF87a") || ascii3(b, 0, "GIF89a")))
    return { mime: "image/gif", width: u16(b, 6, true), height: u16(b, 8, true) };
  if (b.length >= 30 && ascii3(b, 0, "RIFF") && ascii3(b, 8, "WEBP")) {
    if (ascii3(b, 12, "VP8X")) return { mime: "image/webp", width: u24(b, 24, true) + 1, height: u24(b, 27, true) + 1 };
    if (ascii3(b, 12, "VP8L") && b[20] === 47) {
      const code = u32(b, 21, true);
      return { mime: "image/webp", width: (code & 16383) + 1, height: (code >>> 14 & 16383) + 1 };
    }
    if (ascii3(b, 12, "VP8 ") && b[23] === 157 && b[24] === 1 && b[25] === 42)
      return { mime: "image/webp", width: u16(b, 26, true) & 16383, height: u16(b, 28, true) & 16383 };
  }
  if (b[0] === 255 && b[1] === 216) {
    const stops = /* @__PURE__ */ new Set([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207]);
    for (let i = 2; i + 4 < b.length; ) {
      if (b[i++] !== 255) break;
      while (b[i] === 255) i++;
      const mark = b[i++];
      if (mark === 218 || mark === 217) break;
      if (mark === 1 || mark >= 208 && mark <= 215) continue;
      const length = u16(b, i);
      if (!(length >= 2 && i + length <= b.length)) break;
      if (stops.has(mark) && length >= 7) return { mime: "image/jpeg", width: u16(b, i + 5), height: u16(b, i + 3) };
      i += length;
    }
  }
  return null;
}
function boundedInfo(bytes2) {
  if (!bytes2 || !bytes2.length || bytes2.length > MAX_IMAGE_BYTES) return null;
  const info = imageInfo(bytes2);
  return info && info.width > 0 && info.height > 0 && info.width <= MAX_IMAGE_DIMENSION && info.height <= MAX_IMAGE_DIMENSION && info.width * info.height <= MAX_IMAGE_PIXELS ? info : null;
}
function candidate(bytes2, type = 0) {
  const info = boundedInfo(bytes2);
  return info ? { type, blob: new Blob([bytes2], { type: info.mime }) } : null;
}
function choose(best, next) {
  return next && (!best || next.type === 3 && best.type !== 3) ? next : best;
}
function id3Picture(frame2, v) {
  const encoding = frame2[0];
  if (encoding > 3) return null;
  let pos;
  if (v === 2) pos = 4;
  else {
    const sep = frame2.indexOf(0, 1);
    if (sep < 0 || sep > 128 || ascii3(frame2, 1, "-->")) return null;
    pos = sep + 1;
  }
  const type = frame2[pos++];
  if (encoding === 1 || encoding === 2) {
    while (pos + 1 < frame2.length && (frame2[pos] !== 0 || frame2[pos + 1] !== 0)) pos += 2;
    pos += 2;
  } else {
    const end = frame2.indexOf(0, pos);
    if (end < 0) return null;
    pos = end + 1;
  }
  return candidate(frame2.subarray(pos), type);
}
async function readId3(file, offset = 0, limit3 = file.size - offset) {
  const header = await take(file, offset, 10);
  if (!ascii3(header, 0, "ID3") || header[3] < 2 || header[3] > 4) return null;
  const major = header[3], size2 = syncSafe(header, 6), flags = header[5];
  if (!(size2 > 0 && size2 <= MAX_TAG_BYTES && size2 + 10 <= limit3) || major === 2 && flags & 64) return null;
  let b = await take(file, offset + 10, size2);
  if (major < 4 && flags & 128) b = unsynchronize(b);
  let pos = 0, best = null, frames = 0;
  if (flags & 64) pos = major === 3 ? 4 + u32(b, 0) : syncSafe(b, 0);
  const frameHeader = major === 2 ? 6 : 10;
  while (pos + frameHeader <= b.length && frames++ < 2048) {
    const id = text(b, pos, pos + (major === 2 ? 3 : 4));
    if (!/^[A-Z0-9]+$/.test(id)) break;
    const length = major === 2 ? u24(b, pos + 3) : major === 3 ? u32(b, pos + 4) : syncSafe(b, pos + 4);
    const end = pos + frameHeader + length;
    if (!(end > pos && end <= b.length)) break;
    if (id === "APIC" || id === "PIC") {
      let pictureStart = pos + frameHeader;
      const f = b[pos + 9];
      if (major === 3 && f & 192 || major === 4 && f & 12) {
        pos = end;
        continue;
      }
      if (major === 3 && f & 32 || major === 4 && f & 64) pictureStart++;
      if (major === 4 && f & 1) pictureStart += 4;
      if (pictureStart < end) {
        let frame2 = b.subarray(pictureStart, end);
        if (major === 4 && (f & 2 || flags & 128)) frame2 = unsynchronize(frame2);
        best = choose(best, id3Picture(frame2, major));
        if (best?.type === 3) return best.blob;
      }
    }
    pos = end;
  }
  return best?.blob ?? null;
}
function flacPicture(b) {
  const type = u32(b, 0), mimeLen = u32(b, 4);
  if (!(mimeLen <= 256 && 8 + mimeLen + 4 <= b.length) || ascii3(b, 8, "-->")) return null;
  const textLen = u32(b, 8 + mimeLen), sizeAt = 12 + mimeLen + textLen + 16;
  const size2 = u32(b, sizeAt), start2 = sizeAt + 4;
  return size2 <= MAX_IMAGE_BYTES && start2 + size2 <= b.length ? candidate(b.subarray(start2, start2 + size2), type) : null;
}
async function readFlac(file, start2 = 0) {
  let offset = start2 + 4, best = null, headers = 0, readBytes = 0;
  while (offset + 4 <= file.size && headers++ < 1024) {
    const block = await take(file, offset, 4), length = u24(block, 1), type = block[0] & 127;
    offset += 4;
    if (offset + length > file.size) break;
    if (type === 6 && length <= MAX_TAG_BYTES && readBytes + length <= MAX_TAG_BYTES) {
      readBytes += length;
      best = choose(best, flacPicture(await take(file, offset, length)));
      if (best?.type === 3) return best.blob;
    }
    if (block[0] & 128) break;
    offset += length;
  }
  return best?.blob ?? null;
}
var BRAND_BOXES = /* @__PURE__ */ new Set(["ftyp", "moov", "free", "wide", "mdat", "skip"]);
async function readMp4(file) {
  let atoms = 0, total = 0;
  const read = async (start2, end, depth, inCover = false) => {
    for (let p = start2; p + 8 <= end && atoms++ < MAX_MP4_ATOMS; ) {
      const h = await take(file, p, Math.min(end - p, 16));
      let length = u32(h, 0), head = 8;
      if (length === 0) length = end - p;
      else if (length === 1) {
        length = u32(h, 8) * 2 ** 32 + u32(h, 12);
        head = 16;
      }
      if (!(length >= head && length <= end - p)) break;
      const type = text(h, 4, 8), from = p + head, to = p + length;
      if (inCover && type === "data") {
        const n = to - (from + 8);
        if (n > 0 && n <= MAX_IMAGE_BYTES && total + n <= MAX_TAG_BYTES) {
          total += n;
          const found = candidate(await take(file, from + 8, n));
          if (found) return found.blob;
        }
      } else if (depth < 6 && ["moov", "udta", "meta", "ilst", "covr"].includes(type)) {
        const found = await read(from + (type === "meta" ? 4 : 0), to, depth + 1, type === "covr");
        if (found) return found;
      }
      p = to;
    }
    return null;
  };
  return read(0, file.size, 0);
}
function base64Image(data, start2, end) {
  try {
    return Uint8Array.from(atob(new TextDecoder().decode(data.subarray(start2, end))), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}
function oggPicture(packet) {
  let offset = ascii3(packet, 0, "OpusTags") ? 8 : packet[0] === 3 && ascii3(packet, 1, "vorbis") ? 7 : -1;
  if (offset < 0) return null;
  const vendorLength = u32(packet, offset, true);
  offset += 4 + vendorLength;
  const comments = u32(packet, offset, true);
  offset += 4;
  if (!(comments <= 16384 && offset <= packet.length)) return null;
  let best = null, legacy = null;
  for (let i = 0; i < comments && offset + 4 <= packet.length; i++) {
    const length = u32(packet, offset, true);
    offset += 4;
    if (offset + length > packet.length) break;
    const tag = packet.subarray(offset, offset + Math.min(length, 24));
    const equal = tag.indexOf(61);
    if (equal > 0) {
      const key = text(tag, 0, equal).toUpperCase();
      if (key === "METADATA_BLOCK_PICTURE" || key === "COVERART") {
        const bytes2 = base64Image(packet, offset + equal + 1, offset + length);
        if (bytes2) {
          if (key === "METADATA_BLOCK_PICTURE") best = choose(best, flacPicture(bytes2));
          else legacy ??= candidate(bytes2);
          if (best?.type === 3) return best.blob;
        }
      }
    }
    offset += length;
  }
  return (best ?? legacy)?.blob ?? null;
}
async function readOgg(file) {
  const bytes2 = await take(file, 0, Math.min(file.size, MAX_TAG_BYTES));
  const parts = [];
  let size2 = 0, pages = 0, wanted = null;
  for (let p = 0; p + 27 <= bytes2.length && pages++ < 1024; ) {
    if (!ascii3(bytes2, p, "OggS")) break;
    const serial = u32(bytes2, p + 14, true), count = bytes2[p + 26];
    const lengths = bytes2.subarray(p + 27, p + 27 + count);
    if (lengths.length !== count) break;
    let from = p + 27 + count;
    for (const length of lengths) {
      if (from + length > bytes2.length) return null;
      if (wanted === null || serial === wanted) {
        wanted = serial;
        parts.push(bytes2.subarray(from, from + length));
        size2 += length;
        if (length < 255) {
          const packet = new Uint8Array(size2);
          let i = 0;
          for (const part of parts) {
            packet.set(part, i);
            i += part.length;
          }
          if (ascii3(packet, 0, "OpusTags") || packet[0] === 3 && ascii3(packet, 1, "vorbis")) return oggPicture(packet);
          parts.length = 0;
          size2 = 0;
        }
      }
      from += length;
    }
    p = from;
  }
  return null;
}
async function readWave(file) {
  let p = 12, count = 0;
  while (p + 8 <= file.size && count++ < 1024) {
    const h = await take(file, p, 8), n = u32(h, 4, true);
    if (!(p + 8 + n <= file.size)) break;
    if (ascii3(h, 0, "id3 ") || ascii3(h, 0, "ID3 ")) {
      const image2 = await readId3(file, p + 8, n);
      if (image2) return image2;
    }
    p += 8 + n + (n & 1);
  }
  return null;
}
async function readTrackArtwork(file) {
  const header = await take(file, 0, 16);
  if (ascii3(header, 0, "ID3")) {
    const picture = await readId3(file);
    if (picture) return picture;
    const offset = 10 + syncSafe(header, 6) + (header[3] === 4 && header[5] & 16 ? 10 : 0);
    if (offset > 0 && offset + 4 <= file.size && ascii3(await take(file, offset, 4), 0, "fLaC")) return readFlac(file, offset);
    return null;
  }
  if (ascii3(header, 0, "fLaC")) return readFlac(file);
  if ((ascii3(header, 0, "RIFF") || ascii3(header, 0, "RF64")) && ascii3(header, 8, "WAVE")) return readWave(file);
  if (ascii3(header, 0, "OggS")) return readOgg(file);
  if (BRAND_BOXES.has(text(header, 4, 8))) return readMp4(file);
  return null;
}
async function normalizeTrackArtwork(file) {
  if (!file?.size || file.size > MAX_IMAGE_BYTES) throw Error("Choose a cover image smaller than 8 MB.");
  const bytes2 = new Uint8Array(await file.arrayBuffer()), info = boundedInfo(bytes2);
  if (!info) throw Error("Choose a valid JPEG, PNG, WebP or GIF cover within the size limits.");
  let bitmap2;
  try {
    bitmap2 = await createImageBitmap(new Blob([bytes2], { type: info.mime }));
    const scale = Math.min(1, SIZE / Math.max(bitmap2.width, bitmap2.height));
    const canvas2 = document.createElement("canvas");
    canvas2.width = Math.max(1, Math.round(bitmap2.width * scale));
    canvas2.height = Math.max(1, Math.round(bitmap2.height * scale));
    const context = canvas2.getContext("2d", { alpha: true });
    context.drawImage(bitmap2, 0, 0, canvas2.width, canvas2.height);
    const encode2 = (type, quality) => new Promise((resolve) => canvas2.toBlob(resolve, type, quality));
    const image2 = await encode2("image/webp", 0.88) || await encode2("image/png");
    if (!image2) throw Error("Cover normalization failed.");
    return image2;
  } catch {
    throw Error("This cover image could not be decoded.");
  } finally {
    bitmap2?.close();
  }
}
async function extractTrackArtwork(file) {
  try {
    const embedded = await readTrackArtwork(file);
    return embedded ? await normalizeTrackArtwork(embedded) : null;
  } catch {
    return null;
  }
}

// src/native-map-pack.js
var NATIVE_MAP_VERSION = "pulsefour-native-map-v1";
var NATIVE_MAP_LIMITS = Object.freeze({
  pack: 112 * 1024 * 1024,
  audio: 96 * 1024 * 1024,
  manifest: 12 * 1024 * 1024,
  cover: 2 * 1024 * 1024,
  seconds: 1800,
  notes: 5e4
});
var format = "pulsefour-map-pack";
var slots2 = ["easy", "normal", "hard", "expert"];
var utf82 = new TextEncoder();
var audioMime = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", opus: "audio/ogg", flac: "audio/flac", m4a: "audio/mp4", aac: "audio/aac", webm: "audio/webm" };
var coverMime = { png: "image/png", webp: "image/webp" };
var bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
var has = (o, k) => Object.hasOwn(o, k);
var plain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var within = (n, min, max) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
var ascii4 = (b, p, s2) => b && b.length >= p + s2.length && [...s2].every((c, i) => b[p + i] === c.charCodeAt(0));
var safeText = (s2, max = 120) => typeof s2 === "string" && s2.length <= max && !/[\x00-\x1f\x7f]/.test(s2);
var clean2 = (value, fallback = "", max = 120) => String(value ?? "").replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, max) || fallback;
var nameForZip = (value) => clean2(value, "PulseFour 4K", 80).replace(/[<>:"/\\|?*]/g, "-").replace(/^[. ]+|[. ]+$/g, "") || "PulseFour 4K";
var fileName = (value, fallback) => clean2(value, "", 160).replaceAll("\\", "/").split("/").filter(Boolean).at(-1)?.replace(/[<>:"|?*]/g, "-").replace(/^[. ]+|[. ]+$/g, "") || fallback;
function strictly(o, required, allowed = required) {
  return plain(o) && required.every((k) => has(o, k)) && Object.keys(o).every((k) => allowed.includes(k));
}
function sniffAudio(data) {
  if (ascii4(data, 0, "fLaC")) return "flac";
  if ((ascii4(data, 0, "RIFF") || ascii4(data, 0, "RF64")) && ascii4(data, 8, "WAVE")) return "wav";
  if (ascii4(data, 0, "OggS")) {
    const start2 = 27 + data[26];
    if (ascii4(data, start2, "OpusHead")) return "opus";
    if (data[start2] === 1 && ascii4(data, start2 + 1, "vorbis")) return "ogg";
    return null;
  }
  if (data[0] === 26 && data[1] === 69 && data[2] === 223 && data[3] === 163) return "webm";
  if (ascii4(data, 4, "ftyp") || ascii4(data, 4, "moov") || ascii4(data, 4, "mdat")) return "m4a";
  if (ascii4(data, 0, "ID3")) {
    const tag = data.subarray(6, 10), size2 = tag.length === 4 && tag.every((x) => x < 128) ? tag.reduce((sum, x) => sum * 128 + x, 0) : 0;
    if (size2 && ascii4(data, 10 + size2, "fLaC")) return "flac";
    return "mp3";
  }
  if (data[0] === 255 && (data[1] & 224) === 224 && (data[1] & 6) === 2 && (data[2] & 240) !== 240 && (data[2] & 12) !== 12) return "mp3";
  if (data[0] === 255 && (data[1] & 246) === 240 && (data[2] & 60) !== 60) return "aac";
  return null;
}
function sniffCover(data) {
  if (ascii4(data, 0, "\x89PNG\r\n\n")) return "png";
  if (ascii4(data, 0, "RIFF") && ascii4(data, 8, "WEBP")) return "webp";
  return null;
}
function validateNotes(notes, duration, { strict }) {
  if (!Array.isArray(notes) || notes.length < 1 || notes.length > NATIVE_MAP_LIMITS.notes)
    throw Error("A difficulty must contain between 1 and 50,000 notes.");
  const rows = notes.map((n) => {
    if (!plain(n) || strict && !strictly(n, ["t", "lane"], ["t", "lane", "end"]) || !within(n.t, 0, duration) || !Number.isInteger(n.lane) || n.lane < 0 || n.lane > 3)
      throw Error("A map contains an invalid note time or lane.");
    const hold = strict ? has(n, "end") : n.end != null;
    if (hold && (!within(n.end, 0, duration) || n.end <= n.t))
      throw Error("A long note has an invalid end time.");
    return hold ? { t: n.t, lane: n.lane, end: n.end } : { t: n.t, lane: n.lane };
  });
  if (!strict) rows.sort((a, b) => a.t - b.t || a.lane - b.lane);
  const lastStart = [-1, -1, -1, -1], lastEnd = [-1, -1, -1, -1];
  let previous = -1, requiredDuration = 0;
  for (const n of rows) {
    if (n.t < previous) throw Error("Map notes are not in chronological order.");
    if (n.t <= lastStart[n.lane] || n.t < lastEnd[n.lane]) throw Error("Two map notes overlap on the same lane.");
    previous = n.t;
    lastStart[n.lane] = n.t;
    lastEnd[n.lane] = n.end ?? n.t;
    requiredDuration = Math.max(requiredDuration, lastEnd[n.lane]);
  }
  return { notes: rows, requiredDuration };
}
function timingArray(timing, { strict }) {
  if (!Array.isArray(timing) || timing.length > 4096) throw Error("The timing points are invalid.");
  let previous = -Infinity;
  return timing.map((p) => {
    if (!plain(p) || strict && !strictly(p, ["t", "beatLength", "meter"]) || !within(p.t, -3600, 3600) || p.t < previous || !within(p.beatLength, 1e-3, 60) || !Number.isInteger(p.meter) || p.meter < 1 || p.meter > 128)
      throw Error("The timing points are invalid.");
    previous = p.t;
    return { t: p.t, beatLength: p.beatLength, meter: p.meter };
  });
}
var requiredChartFields = ["label", "bpm", "duration", "notes"];
var chartFields = [...requiredChartFields, "confidence", "timingPoints"];
function validatedChart(raw, { strict }) {
  if (!plain(raw) || strict && !strictly(raw, requiredChartFields, chartFields)) throw Error("Invalid chart in the map package.");
  if (!within(raw.duration, 1e-3, NATIVE_MAP_LIMITS.seconds)) throw Error("A chart must be no longer than 30 minutes.");
  if (!within(raw.bpm, 1, 1e4)) throw Error("A chart has an invalid BPM.");
  if (!safeText(raw.label) || !raw.label.trim()) throw Error("A chart has an invalid difficulty name.");
  if (has(raw, "confidence") && !within(raw.confidence, 0, 1)) throw Error("A chart has invalid BPM confidence.");
  const { notes, requiredDuration } = validateNotes(raw.notes, raw.duration, { strict });
  const chart = { label: raw.label, bpm: raw.bpm, duration: raw.duration, notes };
  if (has(raw, "confidence")) chart.confidence = raw.confidence;
  if (has(raw, "timingPoints")) chart.timingPoints = timingArray(raw.timingPoints, { strict });
  return { chart, requiredDuration };
}
function chartForExport(chart, label2, slot) {
  const cleanLabel = clean2(label2 || chart.osuDifficulty, slot[0].toUpperCase() + slot.slice(1));
  return validatedChart({
    label: cleanLabel,
    bpm: chart.bpm,
    duration: chart.duration,
    notes: chart.notes,
    ...within(chart.confidence, 0, 1) && { confidence: chart.confidence },
    ...Array.isArray(chart.timingPoints) && chart.timingPoints.length && { timingPoints: chart.timingPoints }
  }, { strict: false }).chart;
}
function directoryFile(path, decoded) {
  return decoded === path && /^(?:manifest\.json|audio\.(?:mp3|wav|ogg|opus|flac|m4a|aac|webm)|cover\.(?:png|webp))$/.test(path);
}
function checkAudioRef(ref) {
  if (!strictly(ref, ["path", "type", "name"])) throw Error("Invalid audio reference in the map package.");
  const match = typeof ref.path === "string" && /^audio\.([a-z0-9]+)$/.exec(ref.path);
  if (!match || !has(audioMime, match[1]) || ref.type !== audioMime[match[1]] || !safeText(ref.name, 160) || fileName(ref.name, "") !== ref.name || !ref.name)
    throw Error("Invalid audio reference in the map package.");
  return match[1];
}
function checkCoverRef(ref) {
  if (!strictly(ref, ["path", "type"])) throw Error("Invalid cover reference in the map package.");
  const match = typeof ref.path === "string" && /^cover\.(png|webp)$/.exec(ref.path);
  if (!match || ref.type !== coverMime[match[1]]) throw Error("Invalid cover reference in the map package.");
  return match[1];
}
async function createNativeMapPack({ title: title2, artist, audio, artwork, charts, difficulties } = {}) {
  if (!audio?.arrayBuffer || !within(audio.size, 1, NATIVE_MAP_LIMITS.audio)) throw Error("Choose a local audio file up to 96 MB.");
  const mapped = {};
  for (const slot of slots2) {
    const chart = charts?.[slot];
    if (chart?.notes?.length) mapped[slot] = chartForExport(chart, difficulties?.[slot], slot);
  }
  const count = Object.keys(mapped).length;
  if (!count) throw Error("This song does not have any notes to package.");
  const sample2 = await bytes(audio);
  const extension = sniffAudio(sample2);
  if (!extension) throw Error("This audio format is not supported by PulseFour map packages.");
  const audioPath = "audio." + extension;
  const descAudio = { path: audioPath, name: fileName(audio.name, audioPath), type: audioMime[extension] };
  const sourceTitle = clean2(title2, "Untitled song"), sourceArtist = clean2(artist);
  const entries2 = [[audioPath, sample2]];
  let descCover = null;
  if (artwork) {
    const normalized = await normalizeTrackArtwork(artwork);
    if (!within(normalized.size, 1, NATIVE_MAP_LIMITS.cover)) throw Error("The cover exceeds the map package limit.");
    const coverBytes = await bytes(normalized), ext = sniffCover(coverBytes);
    if (!ext) throw Error("Use a PNG, JPEG, WebP or GIF cover.");
    descCover = { path: "cover." + ext, type: coverMime[ext] };
    entries2.push([descCover.path, coverBytes]);
  }
  const manifest = utf82.encode(JSON.stringify({
    format,
    version: 1,
    mode: "4k",
    title: sourceTitle,
    artist: sourceArtist,
    audio: descAudio,
    artwork: descCover,
    charts: mapped
  }));
  if (manifest.length > NATIVE_MAP_LIMITS.manifest) throw Error("The map descriptions exceed the 12 MB limit.");
  entries2.unshift(["manifest.json", manifest]);
  const payload = storeZip(entries2, { maxBytes: NATIVE_MAP_LIMITS.pack, label: "map package" });
  return { blob: new Blob([payload], { type: "application/zip" }), filename: nameForZip(sourceTitle) + ".pfmap", count };
}
async function importNativeMapPack(file) {
  const index = await readOszDirectory(file, { format: "pfmap", maxEntries: 3, maxBytes: NATIVE_MAP_LIMITS.pack, accept: directoryFile, strictEntries: true });
  const entry = index.get("manifest.json");
  if (!entry) throw Error("The PulseFour map package has no manifest.");
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await entry.read(NATIVE_MAP_LIMITS.manifest)));
  } catch (e) {
    throw Error("The map manifest could not be read: " + e.message);
  }
  if (!strictly(manifest, ["format", "version", "mode", "title", "artist", "audio", "artwork", "charts"]) || manifest.format !== format || manifest.version !== 1 || manifest.mode !== "4k")
    throw Error("This is not a supported PulseFour 4K map package.");
  if (!safeText(manifest.title) || !manifest.title.trim() || !safeText(manifest.artist))
    throw Error("The map title or artist is invalid.");
  const { audio: audioRef, artwork: coverRef } = manifest, ext = checkAudioRef(audioRef);
  const coverExt = coverRef === null ? null : checkCoverRef(coverRef);
  const expected = ["manifest.json", audioRef.path, ...coverExt ? [coverRef.path] : []];
  if (index.size !== expected.length || expected.some((p) => !index.has(p)))
    throw Error("The package contains missing or unexpected audio or cover files.");
  const keys = plain(manifest.charts) ? Object.keys(manifest.charts) : [];
  if (!keys.length || keys.some((k) => !slots2.includes(k))) throw Error("The package must contain one to four 4K difficulties.");
  const charts = {}, difficulties = {};
  let requiredDuration = 0;
  for (const slot of slots2) {
    if (!has(manifest.charts, slot)) continue;
    const { chart, requiredDuration: needed } = validatedChart(manifest.charts[slot], { strict: true });
    const { label: label2, ...content } = chart;
    charts[slot] = { version: NATIVE_MAP_VERSION, difficulty: slot, confidence: 0, ...content };
    difficulties[slot] = label2;
    requiredDuration = Math.max(requiredDuration, needed);
  }
  const data = await index.get(audioRef.path).read(NATIVE_MAP_LIMITS.audio);
  if (sniffAudio(data) !== ext) throw Error("The audio bytes do not match the map package audio format.");
  const audio = new File([data], audioRef.name, { type: audioRef.type });
  let artwork = null;
  if (coverExt) {
    const coverBytes = await index.get(coverRef.path).read(NATIVE_MAP_LIMITS.cover);
    if (sniffCover(coverBytes) !== coverExt) throw Error("The cover bytes do not match the map package cover format.");
    artwork = await normalizeTrackArtwork(new Blob([coverBytes], { type: coverRef.type }));
  }
  return { title: manifest.title, artist: manifest.artist, audio, artwork, charts, difficulties, requiredDuration };
}

// src/hud-live-editor.js
var entries = Object.entries(HUD_ITEMS);
var CENTER = Object.freeze({ x: 50, y: 50 });
var targets = Object.freeze({ group: { label: "All HUD", icon: "\u2194" }, field: { label: "Playfield", icon: "\u2725", selector: "#stage" } });
var targetEntries = Object.entries(targets);
var items = entries.map(([id, item]) => `<div class="hud-live-row"><button type="button" class="hud-live-select" data-select="${id}" aria-pressed="false">${item.label}</button><label class="hud-live-toggle"><input type="checkbox" data-show="${id}" aria-label="Show ${item.label.toLowerCase()}"><span aria-hidden="true">Show</span></label></div>`).join("");
var markup = `
 <div class="hud-live-handles" data-live-handles role="group" aria-label="Move layout elements">${targetEntries.map(([id, item]) => `<button type="button" class="hud-live-wide-handle" data-handle="${id}" aria-label="Move ${item.label.toLowerCase()}" aria-pressed="false" title="${item.label}" hidden><span aria-hidden="true">${item.icon}</span></button>`).join("")}<div class="hud-live-outline" data-live-outline hidden></div>${entries.map(([id, item]) => `<button type="button" data-handle="${id}" aria-label="Move ${item.label.toLowerCase()}" aria-pressed="false" title="${item.label}" hidden><span aria-hidden="true">\u283F</span></button>`).join("")}</div>
 <aside class="hud-live-panel" aria-label="In-game HUD editor">
  <header><div><span class="hud-live-kicker">DISPLAY SETTINGS</span><h2>Edit layout</h2></div><div class="hud-live-panelactions"><button type="button" class="hud-live-reset" data-live-fold aria-expanded="true" aria-controls="liveHudPanelBody">Collapse</button><button type="button" class="hud-live-close" data-live-cancel aria-label="Cancel HUD editing">\xD7</button></div></header>
  <div class="hud-live-panelbody" id="liveHudPanelBody" data-live-body>
   <div class="hud-live-targets" role="group" aria-label="Layout target">
    ${targetEntries.map(([id, item]) => `<button type="button" class="hud-live-select" data-select="${id}" aria-pressed="false">${item.label}</button>`).join("")}
   </div>
   <p class="hud-live-help">Drag a handle or use arrow keys to move. Hold Shift to move farther.</p>
   <fieldset class="hud-live-position"><legend data-live-selected>Score position</legend>
     <label>Horizontal % <input type="number" step=".1" min="0" max="100" inputmode="decimal" data-live-x></label>
     <label>Vertical % <input type="number" step=".1" min="0" max="100" inputmode="decimal" data-live-y></label>
     <button type="button" class="hud-live-reset" data-live-reset-item>Reset element</button>
   </fieldset>
   <details class="hud-live-elements"><summary>Individual HUD elements</summary><div class="hud-live-list" aria-label="HUD elements">${items}</div></details>
  </div>
  <footer>
   <button type="button" class="hud-live-reset" data-live-reset>Reset all</button>
   <button type="button" class="secondary" data-live-transport hidden>Play</button>
   <button type="button" class="primary" data-live-save>Save layout</button>
  </footer>
 </aside>`;
function mountLiveHudEditor({ root, layout, visibility, inputOverlay = false, transport = false, playfieldPosition: playfieldPosition2 = CENTER, getPlayfieldTravel, onChange = () => {
}, onSave = () => {
}, onCancel = () => {
}, onEscape = onCancel, onTransport = () => {
} }) {
  if (!root) throw Error("Live HUD editor requires the game screen.");
  const doc = root.ownerDocument, win = doc.defaultView, origin = doc.activeElement, el = doc.createElement("div");
  el.className = "hud-live-editor";
  el.innerHTML = markup;
  root.append(el);
  const get = (key) => el.querySelector("[data-live-" + key + "]");
  const x = get("x"), y = get("y"), transportButton = get("transport"), handleLayer = get("handles");
  const controls = [...targetEntries, ...entries].map(([id, item]) => ({ id, item, handle: el.querySelector(`[data-handle="${id}"]`), toggle: el.querySelector(`[data-show="${id}"]`), select: el.querySelector(`[data-select="${id}"]`) }));
  let selected2 = controls[0], drag = null, playing = false, frame2 = 0, destroyed = false;
  const widgets = controls.filter((c) => c.toggle);
  let positions = normalizeHudLayout(layout), visible2 = normalizeHudVisibility(visibility);
  let field = normalizePoint(playfieldPosition2, CENTER);
  function normalizePoint(p, fallback) {
    return Number.isFinite(p?.x) && Number.isFinite(p?.y) ? moveHudPoint(p, 0, 0) : { ...fallback };
  }
  const shown = (id) => hudItemVisible(visible2, id, inputOverlay);
  const payload = () => ({ layout: normalizeHudLayout(positions), visibility: { ...visible2 }, playfieldPosition: { ...field } });
  function base2() {
    return root.querySelector(".custom-hud-layer")?.getBoundingClientRect() ?? { left: 8, top: 8, width: Math.max(1, win.innerWidth - 16), height: Math.max(1, win.innerHeight - 16) };
  }
  function rendered({ id, item }) {
    if (id === "group") {
      const rects = widgets.filter((c) => shown(c.id)).map((c) => rendered(c)).filter(Boolean);
      if (!rects.length) return null;
      const left = Math.min(...rects.map((r) => r.left)), top = Math.min(...rects.map((r) => r.top));
      const right = Math.max(...rects.map((r) => r.right)), bottom = Math.max(...rects.map((r) => r.bottom));
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    const node = root.querySelector(item.selector), widget = node?.closest(".hud-widget");
    if (!node || !node.getClientRects().length) return null;
    let rect = (widget ?? node).getBoundingClientRect();
    const label2 = item.withLabel && !widget && node.previousElementSibling?.tagName === "SMALL" && node.previousElementSibling;
    if (label2 && label2.getClientRects().length) {
      const b = label2.getBoundingClientRect(), left = Math.min(rect.left, b.left), top = Math.min(rect.top, b.top);
      const right = Math.max(rect.right, b.right), bottom = Math.max(rect.bottom, b.bottom);
      rect = { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    return rect.width > 0 && rect.height > 0 ? rect : null;
  }
  function point(control, rect = rendered(control)) {
    if (control.id === "field") return field;
    if (positions[control.id]) return positions[control.id];
    if (!rect) return control.id === "group" ? CENTER : control.item;
    const area = base2();
    return moveHudPoint({ x: 0, y: 0 }, 100 * (rect.left - area.left) / Math.max(1, area.width - rect.width), 100 * (rect.top - area.top) / Math.max(1, area.height - rect.height));
  }
  function refresh() {
    for (const control of controls) {
      const active = String(control === selected2);
      control.select.setAttribute("aria-pressed", active);
      control.handle.setAttribute("aria-pressed", active);
      if (control.toggle) control.toggle.checked = shown(control.id);
    }
    const p = point(selected2);
    x.value = p.x;
    y.value = p.y;
    get("selected").textContent = selected2.item.label + " position";
    const shifted = field.x !== 50 || field.y !== 50, hasPositions = Object.keys(positions).length > 0;
    get("reset-item").textContent = selected2.id === "field" ? "Center playfield" : selected2.id === "group" ? "Reset HUD positions" : "Reset element";
    get("reset-item").disabled = selected2.id === "field" ? !shifted : selected2.id === "group" ? !hasPositions : !positions[selected2.id] && !Object.hasOwn(visible2, selected2.id);
    get("reset").disabled = !hasPositions && !shifted && !Object.keys(visible2).length;
  }
  function update() {
    onChange(payload());
    refresh();
    placeHandles();
  }
  function placeHandles() {
    const overlay = handleLayer.getBoundingClientRect();
    for (const control of controls) {
      const { handle, id, select } = control;
      const rect2 = (control.toggle ? selected2.id !== "group" && selected2.id !== "field" && shown(id) : control === selected2) ? rendered(control) : null;
      const hidden = !rect2 || rect2.bottom <= overlay.top || rect2.top >= overlay.bottom || rect2.right <= overlay.left || rect2.left >= overlay.right;
      if (handle.hidden !== hidden) {
        if (hidden && doc.activeElement === handle) select.focus({ preventScroll: true });
        handle.hidden = hidden;
      }
      if (hidden) continue;
      const left = Math.round(Math.max(19, Math.min(overlay.width - 19, (control.toggle ? rect2.left - 10 : rect2.left + rect2.width / 2) - overlay.left)));
      const top = Math.round(Math.max(19, Math.min(overlay.height - 19, rect2.top - overlay.top + Math.min(16, rect2.height / 2))));
      const transform = `translate3d(${left}px,${top}px,0) translate(-50%,-50%)`;
      if (handle.style.transform !== transform) handle.style.transform = transform;
    }
    const outline = get("outline"), rect = selected2.toggle ? null : rendered(selected2);
    outline.hidden = !rect;
    if (rect) {
      outline.style.left = rect.left - overlay.left + "px";
      outline.style.top = rect.top - overlay.top + "px";
      outline.style.width = rect.width + "px";
      outline.style.height = rect.height + "px";
    }
  }
  function tick() {
    if (destroyed) return;
    placeHandles();
    frame2 = win.requestAnimationFrame(tick);
  }
  function choose2(c) {
    selected2 = c;
    refresh();
  }
  function movement(c, rect = rendered(c)) {
    const area = base2(), fieldTravel = c.id === "field" ? getPlayfieldTravel?.() : null;
    const width = Math.max(1, fieldTravel?.width ?? area.width - (rect?.width ?? 0));
    const height = Math.max(1, fieldTravel?.height ?? area.height - (rect?.height ?? 0));
    const points = c.id === "group" ? widgets.map((w) => {
      const r = rendered(w);
      if (!r || !shown(w.id)) return null;
      return { id: w.id, point: point(w, r), width: Math.max(1, area.width - r.width), height: Math.max(1, area.height - r.height) };
    }).filter(Boolean) : null;
    return { start: point(c, rect), width, height, points };
  }
  function move(newPoint, from = movement(selected2)) {
    const p = moveHudPoint(newPoint, 0, 0);
    if (selected2.id === "field") field = p;
    else if (selected2.id === "group") {
      const limit3 = (axis, span, delta) => {
        if (!from.points.length) return 0;
        const before = Math.min(...from.points.map((w) => w.point[axis] * w[span] / 100));
        const after = Math.min(...from.points.map((w) => (100 - w.point[axis]) * w[span] / 100));
        return Math.max(-before, Math.min(after, delta));
      };
      const dx = limit3("x", "width", (p.x - from.start.x) * from.width / 100);
      const dy = limit3("y", "height", (p.y - from.start.y) * from.height / 100);
      for (const w of from.points) positions[w.id] = moveHudPoint(w.point, 100 * dx / w.width, 100 * dy / w.height);
    } else positions[selected2.id] = p;
    update();
  }
  for (const c of controls) {
    let nudge = function(e) {
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!delta) return;
      e.preventDefault();
      e.stopPropagation();
      selected2 = c;
      const step = e.shiftKey ? 5 : 1;
      move(moveHudPoint(point(c), step * delta[0], step * delta[1]));
    }, end = function(e, commit) {
      if (drag?.id !== id || drag.pointerId !== e.pointerId) return;
      const old = drag;
      drag = null;
      if (commit || !old.moved) return;
      positions = old.before;
      field = old.fieldBefore;
      update();
    };
    const { id, handle, select, toggle } = c;
    select.addEventListener("click", () => choose2(c));
    toggle?.addEventListener("change", () => {
      selected2 = c;
      visible2[id] = toggle.checked;
      update();
    });
    handle.addEventListener("click", () => choose2(c));
    handle.addEventListener("focus", () => choose2(c));
    handle.addEventListener("keydown", nudge);
    select.addEventListener("keydown", nudge);
    handle.addEventListener("pointerdown", (e) => {
      if (drag || !e.isPrimary || e.button !== 0) return;
      const rect = rendered(c);
      if (!rect) return;
      choose2(c);
      drag = { ...movement(c, rect), id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, before: { ...positions }, fieldBefore: field, moved: false };
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener("pointermove", (e) => {
      if (drag?.id !== id || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      selected2 = c;
      move(moveHudPoint(drag.start, 100 * dx / drag.width, 100 * dy / drag.height), drag);
    });
    handle.addEventListener("pointerup", (e) => end(e, true));
    handle.addEventListener("pointercancel", (e) => end(e, false));
    handle.addEventListener("lostpointercapture", (e) => end(e, false));
  }
  function setPlaying(value) {
    playing = Boolean(value);
    transportButton.textContent = playing ? "Pause" : "Play";
    transportButton.setAttribute("aria-pressed", String(playing));
  }
  transportButton.hidden = !transport;
  setPlaying(false);
  transportButton.addEventListener("click", () => onTransport(!playing));
  for (const field2 of [x, y]) {
    field2.addEventListener("change", () => {
      if (!Number.isFinite(x.valueAsNumber) || !Number.isFinite(y.valueAsNumber)) {
        refresh();
        return;
      }
      move({ x: x.valueAsNumber, y: y.valueAsNumber });
    });
    field2.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.currentTarget.blur();
      }
    });
  }
  get("reset-item").addEventListener("click", () => {
    if (selected2.id === "field") field = { ...CENTER };
    else if (selected2.id === "group") positions = {};
    else {
      delete positions[selected2.id];
      delete visible2[selected2.id];
    }
    update();
    selected2.select.focus();
  });
  get("reset").addEventListener("click", () => {
    positions = {};
    visible2 = {};
    field = { ...CENTER };
    update();
    selected2.select.focus();
  });
  get("fold").addEventListener("click", () => {
    const collapsed = !get("body").hidden;
    get("body").hidden = collapsed;
    el.classList.toggle("hud-live-collapsed", collapsed);
    get("fold").textContent = collapsed ? "Expand" : "Collapse";
    get("fold").setAttribute("aria-expanded", String(!collapsed));
  });
  get("save").addEventListener("click", () => onSave(payload()));
  get("cancel").addEventListener("click", () => onCancel());
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.defaultPrevented && !e.repeat) {
      e.preventDefault();
      onEscape();
    }
    e.stopPropagation();
  });
  el.addEventListener("keyup", (e) => e.stopPropagation());
  root.classList.add("hud-live-editing");
  refresh();
  tick();
  selected2.select.focus({ preventScroll: true });
  return { setPlaying, destroy() {
    if (destroyed) return;
    destroyed = true;
    drag = null;
    win.cancelAnimationFrame(frame2);
    el.remove();
    root.classList.remove("hud-live-editing");
    if (origin?.isConnected && !origin.closest("[hidden]")) origin.focus({ preventScroll: true });
  } };
}

// src/play-session-exp5.js
var WINDOWS = [["Marvelous", 0.025, 1e3], ["Perfect", 0.05, 950], ["Great", 0.085, 750], ["Good", 0.12, 450], ["Bad", 0.16, 150]];
var JUDGES = [...WINDOWS.map((x) => x[0]), "Miss"];
var MISS_WINDOW = WINDOWS.at(-1)[1];
var HOLD_RELEASE_GRACE = 0.075;
var HOLD_REGRIP_GRACE = 0.14;
var JudgeEngine = class {
  constructor(chart) {
    this.notes = chart.notes.map((n) => ({ ...n, state: 0 }));
    this.lanes = Array.from({ length: 4 }, (_, i) => this.notes.filter((n) => n.lane === i));
    this.cursors = [0, 0, 0, 0];
    this.holds = [null, null, null, null];
    this.counts = Object.fromEntries(JUDGES.map((j) => [j, 0]));
    this.combo = 0;
    this.maxCombo = 0;
    this.points = 0;
    this.done = 0;
    this.offsets = [];
    this.events = [];
    this.completedHolds = 0;
  }
  apply(n, j, p, delta, holdTail = false) {
    n.state = 1;
    this.counts[j]++;
    this.done++;
    this.points += p;
    if (j === "Miss" || j === "Bad") this.combo = 0;
    else {
      this.combo++;
      this.maxCombo = Math.max(this.combo, this.maxCombo);
    }
    if (delta !== null) this.offsets.push(delta);
    this.events.push({ judge: j, delta, lane: n.lane, ...holdTail ? { holdTail: true } : {} });
  }
  settle(lane, clear) {
    const n = this.holds[lane];
    if (!n) return null;
    this.holds[lane] = null;
    const j = clear ? n.head[0] : "Miss";
    if (clear) this.completedHolds++;
    this.apply(n, j, clear ? n.head[2] : 0, clear ? n.headDelta : null, clear);
    return j;
  }
  advance(t) {
    for (let lane = 0; lane < 4; lane++) {
      const hold = this.holds[lane];
      if (hold) {
        if (hold.regrip != null) {
          if (t >= hold.regrip || t >= hold.end) this.settle(lane, false);
        } else if (t >= hold.end) this.settle(lane, true);
      }
      const a = this.lanes[lane];
      while (this.cursors[lane] < a.length) {
        const n = a[this.cursors[lane]];
        if (n.state) {
          this.cursors[lane]++;
          continue;
        }
        if (t - n.t <= MISS_WINDOW) break;
        this.apply(n, "Miss", 0, null);
        this.cursors[lane]++;
      }
    }
  }
  hit(lane, t) {
    this.advance(t);
    const hold = this.holds[lane];
    if (hold) {
      if (hold.regrip != null) {
        hold.regrip = null;
        return "Hold";
      }
      return null;
    }
    const a = this.lanes[lane];
    let note = null;
    for (let k = this.cursors[lane]; k < a.length; k++) {
      const x = a[k];
      if (x.t - t > MISS_WINDOW) break;
      if (!x.state && Math.abs(t - x.t) <= MISS_WINDOW && (!note || Math.abs(t - x.t) < Math.abs(t - note.t))) note = x;
    }
    if (!note) return null;
    const delta = t - note.t, w = WINDOWS.find((x) => Math.abs(delta) <= x[1] + 1e-9);
    if (!w) return null;
    if (Number.isFinite(note.end) && note.end > note.t) {
      note.state = 2;
      note.head = w;
      note.headDelta = delta;
      this.holds[lane] = note;
      return "Hold";
    }
    this.apply(note, w[0], w[2], delta);
    return w[0];
  }
  release(lane, t) {
    const n = this.holds[lane];
    if (!n || n.regrip != null) return null;
    return this.settle(lane, t >= n.end - HOLD_RELEASE_GRACE - 1e-9);
  }
  resume(t, pressed) {
    for (let lane = 0; lane < 4; lane++) {
      const hold = this.holds[lane];
      if (hold) hold.regrip = pressed[lane] ? null : t + HOLD_REGRIP_GRACE;
    }
  }
  get accuracy() {
    return this.done ? this.points / (this.done * 1e3) * 100 : 100;
  }
  get score() {
    return Math.round(this.points / (Math.max(1, this.notes.length) * 1e3) * 1e6);
  }
  result() {
    for (let lane = 0; lane < 4; lane++) this.settle(lane, false);
    this.advance(Infinity);
    return {
      score: this.score,
      accuracy: this.accuracy,
      maxCombo: this.maxCombo,
      counts: { ...this.counts },
      meanOffset: this.offsets.length ? this.offsets.reduce((a, b) => a + b, 0) / this.offsets.length * 1e3 : 0,
      total: this.notes.length,
      completedHolds: this.completedHolds
    };
  }
};
var AudioClock = class {
  constructor(ctx2, buffer, volume) {
    this.ctx = ctx2;
    this.buffer = buffer;
    this.volume = volume;
    this.source = null;
    this.anchor = 0;
    this.position = 0;
    this.playing = false;
    this.gain = ctx2.createGain();
    this.gain.gain.value = volume;
    this.gain.connect(ctx2.destination);
    this.captureGain = ctx2.createGain();
    this.captureGain.connect(this.gain);
  }
  start(position = -3) {
    this.stopSource();
    this.position = position;
    this.anchor = this.ctx.currentTime - position;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.captureGain);
    source.start(Math.max(this.ctx.currentTime, this.anchor), Math.max(0, position));
    this.source = source;
    this.playing = true;
  }
  now() {
    return this.playing ? this.ctx.currentTime - this.anchor : this.position;
  }
  pause() {
    this.position = this.now();
    this.playing = false;
    this.stopSource();
  }
  stopSource() {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
      }
      this.source.disconnect();
      this.source = null;
    }
  }
  dispose() {
    this.pause();
    this.captureGain.disconnect();
    this.gain.disconnect();
  }
};

// src/select-menu.js
var controllers = /* @__PURE__ */ new WeakMap();
var nextId = 0;
var shownMenu = null;
var supportsPopovers = (doc) => {
  const el = doc?.createElement("div");
  return typeof el?.showPopover === "function" && typeof el?.hidePopover === "function";
};
function selectsIn(root) {
  if (!root) return [];
  return [...root.matches?.("select") ? [root] : [], ...root.querySelectorAll?.("select") || []];
}
function eligible(select) {
  return !select.hasAttribute("data-native-select") && !select.multiple && select.size <= 1;
}
var normalizeText = (value) => String(value).trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
function findSelectPrefix(labels2, query2, after, { includeCurrent = false } = {}) {
  const q = normalizeText(query2), count = labels2.length;
  if (!q || !count) return -1;
  for (let step = includeCurrent && after >= 0 ? 0 : 1; step < (includeCurrent && after >= 0 ? count : count + 1); step++) {
    const i = ((after + step) % count + count) % count;
    if (labels2[i] !== null && normalizeText(labels2[i]).startsWith(q)) return i;
  }
  return -1;
}
function selectPopoverBounds(anchor, viewport, naturalHeight) {
  const edge = 8, gap = 5;
  const leftEdge = viewport.left + edge, rightEdge = viewport.left + viewport.width - edge;
  const topEdge = viewport.top + edge, bottomEdge = viewport.top + viewport.height - edge;
  const w = Math.min(Math.max(208, anchor.width), Math.max(1, rightEdge - leftEdge));
  const left = Math.round(Math.max(leftEdge, Math.min(anchor.left, rightEdge - w)));
  const below = Math.max(0, bottomEdge - anchor.bottom - gap), above = Math.max(0, anchor.top - gap - topEdge);
  const desired = Math.max(1, Math.min(336, naturalHeight));
  const flip = below < desired && above > below;
  const space = flip ? above : below;
  const maxHeight = Math.max(1, Math.min(336, space));
  const height = Math.min(desired, maxHeight);
  const rawTop = flip ? anchor.top - gap - height : anchor.bottom + gap;
  const top = Math.max(topEdge, Math.min(rawTop, bottomEdge - height));
  return { left, top, width: w, maxHeight, flip };
}
function labelText(select) {
  const labelled = select.getAttribute("aria-labelledby");
  if (labelled) {
    const words = labelled.split(/\s+/).map((id) => select.ownerDocument.getElementById(id)?.textContent?.trim()).filter(Boolean);
    if (words.length) return words.join(" ");
  }
  const direct = select.getAttribute("aria-label");
  if (direct) return direct;
  for (const label2 of select.labels || []) {
    const copy = label2.cloneNode(true);
    for (const control of copy.querySelectorAll("select,input,textarea,button,.pf-select,.pf-select-popover")) control.remove();
    const walker = select.ownerDocument.createTreeWalker(copy, 4), words = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.data.trim()) words.push(n.data.trim());
    }
    if (words.length) return words.join(" ").replace(/\s+/g, " ");
  }
  return select.title || "Choose an option";
}
function enhance(select) {
  const doc = select.ownerDocument, win = doc.defaultView;
  const suffix = ++nextId, id = "pf-select-menu-" + suffix;
  const create = (name, c) => {
    const el = doc.createElement(name);
    if (c) el.className = c;
    return el;
  };
  const root = create("span", "pf-select");
  const trigger = create("button", "pf-select-trigger");
  trigger.type = "button";
  trigger.id = id + "-trigger";
  trigger.setAttribute("role", "combobox");
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-controls", id);
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("popovertarget", id + "-panel");
  trigger.tabIndex = select.tabIndex;
  const value = create("span", "pf-select-value");
  const icon = create("span", "pf-select-chevron");
  icon.setAttribute("aria-hidden", "true");
  trigger.append(value, icon);
  const popover = create("div", "pf-select-popover");
  popover.id = id + "-panel";
  popover.setAttribute("popover", "auto");
  const bar = create("div", "pf-select-bar");
  const heading = create("span", "pf-select-heading");
  heading.setAttribute("aria-hidden", "true");
  const dismiss = create("button", "pf-select-dismiss");
  dismiss.type = "button";
  dismiss.setAttribute("aria-label", "Close options");
  dismiss.title = "Close options";
  dismiss.textContent = "\xD7";
  bar.append(heading, dismiss);
  const list = create("div", "pf-select-list");
  list.id = id;
  list.setAttribute("role", "listbox");
  popover.append(bar, list);
  const previous = { tabIndex: select.getAttribute("tabindex"), hidden: select.getAttribute("aria-hidden") };
  select.before(root);
  root.append(select, trigger, popover);
  select.classList.add("pf-select-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  let options2 = [], active = -1, isOpen = false, frame2 = 0, buffer = "", lastTyped = 0, observing = false, valid = true;
  const dialog = root.closest("dialog");
  const resize = win.ResizeObserver ? new win.ResizeObserver(() => schedule()) : null;
  const intersect = win.IntersectionObserver ? new win.IntersectionObserver((entries2) => {
    if (entries2[0] && !entries2[0].isIntersecting && isOpen) close();
  }) : null;
  const observer = new win.MutationObserver(() => refresh());
  observer.observe(select, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["disabled", "selected", "label", "value", "hidden", "title", "aria-label", "aria-labelledby", "multiple", "size", "data-native-select", "style"]
  });
  function makeRows(next) {
    const fragment = doc.createDocumentFragment(), groups = /* @__PURE__ */ new Map();
    for (const o of next) {
      if (o.hidden) continue;
      let parent = fragment;
      if (o.group) {
        if (!groups.has(o.group)) {
          parent = create("div", "pf-select-optgroup");
          parent.setAttribute("role", "group");
          const label3 = create("div", "pf-select-group-name");
          label3.textContent = o.group.label;
          label3.id = id + "-group-" + groups.size;
          parent.setAttribute("aria-labelledby", label3.id);
          parent.append(label3);
          fragment.append(parent);
          groups.set(o.group, parent);
        } else parent = groups.get(o.group);
      }
      const row = create("div", "pf-select-option");
      row.id = id + "-option-" + o.index;
      row.setAttribute("role", "option");
      row.dataset.index = String(o.index);
      if (o.disabled) row.setAttribute("aria-disabled", "true");
      const label2 = create("span", "pf-select-option-label");
      label2.textContent = o.label;
      const check = create("span", "pf-select-check");
      check.setAttribute("aria-hidden", "true");
      row.append(label2, check);
      parent.append(row);
      o.row = row;
    }
    list.replaceChildren(fragment);
  }
  function refresh() {
    if (!eligible(select)) {
      destroy();
      return;
    }
    const read = [...select.options].map((opt, index) => {
      const group = opt.parentElement?.tagName === "OPTGROUP" ? opt.parentElement : null;
      return {
        opt,
        index,
        group,
        groupLabel: group?.label,
        disabled: opt.disabled || Boolean(group?.disabled),
        hidden: opt.hidden || Boolean(group?.hidden) || opt.style.display === "none",
        label: opt.label
      };
    });
    const changed = read.length !== options2.length || read.some((n, i) => {
      const o = options2[i];
      return n.opt !== o.opt || n.label !== o.label || n.disabled !== o.disabled || n.hidden !== o.hidden || n.groupLabel !== o.groupLabel;
    });
    if (changed) {
      const old = options2[active]?.opt;
      options2 = read;
      makeRows(options2);
      active = old ? options2.findIndex((o) => o.opt === old && !o.disabled && !o.hidden) : -1;
    }
    const picked = select.selectedIndex, label2 = labelText(select);
    value.textContent = options2[picked]?.label?.trim() || "Select\u2026";
    trigger.setAttribute("aria-label", label2 + ": " + value.textContent);
    heading.textContent = label2;
    list.setAttribute("aria-label", label2);
    trigger.disabled = select.matches(":disabled") || !options2.some((o) => !o.disabled && !o.hidden);
    root.hidden = select.hidden || select.style.display === "none";
    if (isOpen && (trigger.disabled || root.hidden || !root.isConnected)) {
      close();
      return;
    }
    if (isOpen && (active < 0 || !options2[active] || options2[active].disabled || options2[active].hidden)) active = available2(picked) ? picked : edge(1);
    syncRows();
    if (isOpen) schedule();
  }
  function available2(i) {
    const o = options2[i];
    return Boolean(o && !o.disabled && !o.hidden && o.row);
  }
  function edge(dir) {
    for (let i = dir === 1 ? 0 : options2.length - 1; i >= 0 && i < options2.length; i += dir) if (available2(i)) return i;
    return -1;
  }
  function syncRows() {
    const picked = select.selectedIndex;
    for (const { row, index } of options2) if (row) {
      row.setAttribute("aria-selected", String(index === picked));
      row.dataset.active = String(index === active && isOpen);
    }
    if (isOpen && available2(active)) trigger.setAttribute("aria-activedescendant", options2[active].row.id);
    else trigger.removeAttribute("aria-activedescendant");
  }
  function showActive() {
    const row = options2[active]?.row;
    if (!row) return;
    const outer = list.getBoundingClientRect(), inner = row.getBoundingClientRect();
    if (inner.bottom > outer.bottom - 4) list.scrollTop += inner.bottom - outer.bottom + 4;
    else if (inner.top < outer.top + 4) list.scrollTop -= outer.top - inner.top + 4;
  }
  function position() {
    frame2 = 0;
    if (!isOpen) return;
    if (!trigger.isConnected || !trigger.getClientRects().length) {
      close();
      return;
    }
    const vp = win.visualViewport;
    const viewport = { left: vp?.offsetLeft || 0, top: vp?.offsetTop || 0, width: vp?.width || doc.documentElement.clientWidth, height: vp?.height || doc.documentElement.clientHeight };
    const anchor = trigger.getBoundingClientRect();
    if (anchor.bottom <= viewport.top || anchor.top >= viewport.top + viewport.height || anchor.right <= viewport.left || anchor.left >= viewport.left + viewport.width) {
      close();
      return;
    }
    const width = selectPopoverBounds(anchor, viewport, 0).width;
    popover.style.width = width + "px";
    const position2 = selectPopoverBounds(anchor, viewport, bar.offsetHeight + list.scrollHeight + 10);
    Object.assign(popover.style, { left: position2.left + "px", top: position2.top + "px", maxHeight: position2.maxHeight + "px" });
    popover.dataset.side = position2.flip ? "above" : "below";
  }
  function schedule() {
    if (isOpen && !frame2) frame2 = win.requestAnimationFrame(position);
  }
  function observe() {
    if (observing) return;
    observing = true;
    win.addEventListener("resize", schedule);
    win.addEventListener("scroll", schedule, true);
    win.visualViewport?.addEventListener("resize", schedule);
    win.visualViewport?.addEventListener("scroll", schedule);
    dialog?.addEventListener("close", close);
    resize?.observe(trigger);
    intersect?.observe(trigger);
  }
  function cleanup() {
    if (!observing) return;
    observing = false;
    win.removeEventListener("resize", schedule);
    win.removeEventListener("scroll", schedule, true);
    win.visualViewport?.removeEventListener("resize", schedule);
    win.visualViewport?.removeEventListener("scroll", schedule);
    dialog?.removeEventListener("close", close);
    resize?.disconnect();
    intersect?.disconnect();
    if (frame2) {
      win.cancelAnimationFrame(frame2);
      frame2 = 0;
    }
  }
  function onClosed() {
    if (!isOpen) return;
    isOpen = false;
    active = -1;
    buffer = "";
    trigger.setAttribute("aria-expanded", "false");
    if (shownMenu === controller) shownMenu = null;
    cleanup();
    syncRows();
  }
  function close() {
    if (!isOpen) return;
    if (popover.matches(":popover-open")) popover.hidePopover();
    onClosed();
  }
  function open2() {
    refresh();
    if (trigger.disabled || root.hidden || isOpen || !valid) return false;
    shownMenu?.close();
    try {
      popover.showPopover({ source: trigger });
    } catch {
      destroy();
      select.focus();
      return false;
    }
    isOpen = true;
    shownMenu = controller;
    trigger.setAttribute("aria-expanded", "true");
    active = available2(select.selectedIndex) ? select.selectedIndex : edge(1);
    syncRows();
    position();
    observe();
    showActive();
    return true;
  }
  function move(i) {
    if (!available2(i)) return;
    active = i;
    syncRows();
    showActive();
  }
  function step(dir) {
    for (let i = active + dir; i >= 0 && i < options2.length; i += dir) if (available2(i)) {
      move(i);
      break;
    }
  }
  function commit(i) {
    if (!available2(i)) return;
    const changed = select.selectedIndex !== i;
    select.selectedIndex = i;
    close();
    refresh();
    if (changed) {
      select.dispatchEvent(new win.Event("input", { bubbles: true }));
      select.dispatchEvent(new win.Event("change", { bubbles: true }));
      refresh();
    }
    trigger.focus({ preventScroll: true });
  }
  function keyboard(event) {
    const { key } = event;
    if (key === "Tab") {
      if (isOpen) close();
      return;
    }
    if (key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if ([" ", "Enter", "ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
      if (event.altKey && key === "ArrowUp" && isOpen) {
        event.preventDefault();
        close();
        return;
      }
      event.preventDefault();
      const alreadyOpen = isOpen;
      if (!alreadyOpen && !open2()) return;
      if ((key === " " || key === "Enter") && alreadyOpen) commit(active);
      if (key === "Home") move(edge(1));
      else if (key === "End") move(edge(-1));
      else if (alreadyOpen && key === "ArrowDown") step(1);
      else if (alreadyOpen && key === "ArrowUp") step(-1);
      return;
    }
    if (key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey || !key.trim()) return;
    event.preventDefault();
    if (!isOpen && !open2()) return;
    const now = win.performance.now(), typed = normalizeText(key);
    if (now - lastTyped > 650) buffer = "";
    const repeating = buffer && normalizeText(buffer) === typed;
    const query2 = repeating ? typed : buffer + typed;
    const labels2 = options2.map((o, i) => available2(i) ? o.label : null);
    let index = findSelectPrefix(labels2, query2, active, { includeCurrent: query2.length > 1 });
    if (index < 0 && query2.length > 1) {
      buffer = typed;
      index = findSelectPrefix(labels2, typed, active);
    } else buffer = query2;
    lastTyped = now;
    move(index);
  }
  function nativeFocus() {
    if (valid && !trigger.disabled) trigger.focus({ preventScroll: true });
  }
  function nativeClick(e) {
    e.preventDefault();
    nativeFocus();
    if (!isOpen) open2();
  }
  function invalid() {
    trigger.setAttribute("aria-invalid", "true");
    nativeFocus();
  }
  function onNativeChange() {
    if (select.validity?.valid) trigger.removeAttribute("aria-invalid");
    refresh();
  }
  function onFormReset() {
    win.queueMicrotask(onNativeChange);
  }
  const form = select.form;
  function destroy() {
    if (!valid) return;
    close();
    valid = false;
    observer.disconnect();
    select.removeEventListener("focus", nativeFocus);
    select.removeEventListener("click", nativeClick);
    select.removeEventListener("invalid", invalid);
    select.removeEventListener("input", onNativeChange);
    select.removeEventListener("change", onNativeChange);
    form?.removeEventListener("reset", onFormReset);
    select.classList.remove("pf-select-native");
    if (previous.tabIndex === null) select.removeAttribute("tabindex");
    else select.setAttribute("tabindex", previous.tabIndex);
    if (previous.hidden === null) select.removeAttribute("aria-hidden");
    else select.setAttribute("aria-hidden", previous.hidden);
    root.replaceWith(select);
    controllers.delete(select);
  }
  const controller = { refresh, close };
  controllers.set(select, controller);
  trigger.addEventListener("click", (e) => {
    e.preventDefault();
    if (isOpen) close();
    else open2();
  });
  trigger.addEventListener("keydown", keyboard);
  dismiss.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    close();
    trigger.focus({ preventScroll: true });
  });
  popover.addEventListener("mousedown", (e) => {
    if (!dismiss.contains(e.target)) e.preventDefault();
  });
  popover.addEventListener("click", (e) => {
    e.preventDefault();
    const option = e.target.closest?.("[data-index]");
    if (option && popover.contains(option)) commit(Number(option.dataset.index));
  });
  popover.addEventListener("toggle", () => {
    if (!popover.matches(":popover-open")) onClosed();
  });
  select.addEventListener("input", onNativeChange);
  select.addEventListener("change", onNativeChange);
  select.addEventListener("focus", nativeFocus);
  select.addEventListener("click", nativeClick);
  select.addEventListener("invalid", invalid);
  form?.addEventListener("reset", onFormReset);
  refresh();
}
function enhanceSelectMenus(root = globalThis.document) {
  const doc = root?.ownerDocument || root;
  if (!supportsPopovers(doc)) return;
  for (const select of selectsIn(root)) {
    if (controllers.has(select)) controllers.get(select).refresh();
    else if (eligible(select)) enhance(select);
  }
}
function refreshSelectMenus(root = globalThis.document) {
  for (const select of selectsIn(root)) controllers.get(select)?.refresh();
}

// src/chart-studio-model.js
var CHART_STUDIO_VERSION = "pulse-four-manual-1";
var SNAP_DIVISIONS = [0, 1, 2, 3, 4, 6, 8];
var EPS = 1e-6;
var clamp2 = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
var roundChartTime = (n) => Math.round(n * 1e6) / 1e6;
var ordered = (a, b) => a.t - b.t || a.lane - b.lane;
var cleanNote = (n) => ({ lane: n.lane, t: n.t, ...Number.isFinite(n.end) && n.end > n.t ? { end: n.end } : {} });
function studioTempo({ bpm, offset, grid } = {}) {
  return { bpm: Number.isFinite(bpm) ? clamp2(bpm, 20, 400) : 120, offset: Number.isFinite(offset) ? clamp2(offset, -10, 10) : 0, grid: SNAP_DIVISIONS.includes(grid) ? grid : 4 };
}
function snapStudioTime(seconds, tempo, duration = Infinity) {
  const { bpm, grid, offset } = studioTempo(tempo), step = grid ? 60 / bpm / grid : 0;
  const t = step ? offset + Math.round((seconds - offset) / step) * step : seconds;
  return roundChartTime(clamp2(t, 0, duration));
}
function validateStudioNotes(notes, duration) {
  if (!Number.isFinite(duration) || duration <= 0) throw Error("The audio needs a valid duration.");
  if (!Array.isArray(notes)) throw Error("Invalid notes.");
  if (notes.length > 2e4) throw Error("A chart can contain up to 20,000 notes.");
  const laneEnds = new Array(4).fill(-Infinity), laneHeads = new Array(4).fill(-Infinity);
  for (const note of [...notes].sort(ordered)) {
    const { lane, t, end } = note;
    if (!Number.isInteger(lane) || lane < 0 || lane > 3) throw Error("Choose a lane from 1 to 4.");
    if (!Number.isFinite(t) || t < 0 || t >= duration) throw Error("A note must start within the song.");
    if (end != null && (!Number.isFinite(end) || end <= t || end > duration)) throw Error("A hold must end after it starts and within the song.");
    if (t - laneHeads[lane] <= EPS || t < laneEnds[lane] - EPS) throw Error("Notes cannot overlap on the same lane.");
    laneHeads[lane] = t;
    laneEnds[lane] = end ?? t;
  }
}
function makeStudioModel(chart, duration, originalChart = chart, initialMode) {
  let serial = 0;
  const load = (value) => Array.isArray(value?.notes) ? value.notes.filter((n) => Number.isInteger(n.lane) && n.lane >= 0 && n.lane < 4 && Number.isFinite(n.t) && n.t >= 0 && n.t < duration).map((n) => ({ ...cleanNote(n), ...Number.isFinite(n.end) && n.end > duration ? { end: duration } : {}, id: ++serial })).sort(ordered) : [];
  const notes = load(chart), copy = originalChart === chart ? notes : load(originalChart);
  let state2 = { notes, tempo: studioTempo({ bpm: chart?.bpm, ...chart?.editor }), sourceMode: initialMode ?? (copy.length ? "copy" : "blank") };
  const undo = [], redo = [];
  function commit(next) {
    validateStudioNotes(next.notes, duration);
    if (JSON.stringify(next) === JSON.stringify(state2)) return false;
    undo.push(state2);
    if (undo.length > 80) undo.shift();
    state2 = next;
    redo.length = 0;
    return true;
  }
  function makeNote(raw, id) {
    const n = { id, lane: raw.lane, t: roundChartTime(raw.t) };
    if (raw.end !== null && raw.end !== void 0) n.end = roundChartTime(raw.end);
    return n;
  }
  return {
    get notes() {
      return state2.notes;
    },
    get tempo() {
      return state2.tempo;
    },
    get sourceMode() {
      return state2.sourceMode;
    },
    get canUndo() {
      return !!undo.length;
    },
    get canRedo() {
      return !!redo.length;
    },
    hasCopy: !!copy.length,
    add(note) {
      const id = ++serial;
      commit({ ...state2, notes: [...state2.notes, makeNote(note, id)].sort(ordered) });
      return id;
    },
    update(id, note) {
      return state2.notes.some((n) => n.id === id) && commit({ ...state2, notes: state2.notes.map((n) => n.id === id ? makeNote(note, id) : n).sort(ordered) });
    },
    remove(id) {
      return state2.notes.some((n) => n.id === id) && commit({ ...state2, notes: state2.notes.filter((n) => n.id !== id) });
    },
    blank() {
      return commit({ ...state2, notes: [], sourceMode: "blank" });
    },
    copy() {
      return commit({ ...state2, notes: copy, sourceMode: "copy" });
    },
    changeTempo(value) {
      return commit({ ...state2, tempo: studioTempo(value) });
    },
    undo() {
      if (!undo.length) return false;
      redo.push(state2);
      state2 = undo.pop();
      return true;
    },
    redo() {
      if (!redo.length) return false;
      undo.push(state2);
      state2 = redo.pop();
      return true;
    },
    snapshot() {
      return { version: CHART_STUDIO_VERSION, duration, bpm: state2.tempo.bpm, notes: state2.notes.map(cleanNote), editor: { ...state2.tempo } };
    },
    exportChart() {
      if (!state2.notes.length) throw Error("Add at least one note before saving.");
      const chart2 = this.snapshot();
      validateStudioNotes(chart2.notes, duration);
      return chart2;
    }
  };
}
function makeWaveform(audioBuffer) {
  const count = Math.max(1, Math.min(8192, Math.ceil(audioBuffer.duration * 100)));
  const peaks = new Float32Array(count);
  const channels = Array.from({ length: Math.min(2, audioBuffer.numberOfChannels) }, (_, channel) => audioBuffer.getChannelData(channel));
  const len = audioBuffer.length;
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * len / count), to = Math.floor((i + 1) * len / count);
    const step = Math.max(1, Math.floor((to - from) / 96));
    let peak = 0;
    for (let j = from; j < to; j += step) for (const data of channels) peak = Math.max(peak, Math.abs(data[j]));
    peaks[i] = peak;
  }
  return peaks;
}

// src/chart-studio.js
var COLORS2 = ["#68edcf", "#68bbff", "#c6a5ff", "#f4bd7d"];
var TIME_PAD = 42;
var WAVE_TOP = 25;
var WAVE_HEIGHT = 46;
var LANE_TOP = 79;
var LANE_HEIGHT = 39;
var CANVAS_HEIGHT = LANE_TOP + 4 * LANE_HEIGHT + 1;
var timeLabel = (t) => {
  const ms2 = Math.round(Math.max(0, t) * 1e3), m = Math.floor(ms2 / 6e4), s2 = Math.floor(ms2 / 1e3) % 60;
  return `${m}:${String(s2).padStart(2, "0")}.${String(ms2 % 1e3).padStart(3, "0")}`;
};
var studioMapActionsMarkup = (prefix) => `<details class="studio-map-menu" id="${prefix}MapMenu">
 <summary class="secondary">Map actions <span aria-hidden="true">\u2304</span></summary>
 <div class="studio-map-options" role="group" aria-label="Map actions">
  <button type="button" class="secondary" id="${prefix}Audio" data-map-action="create">Create a map</button>
  <button type="button" class="secondary" data-map-action="generate">Generate a map</button>
  <button type="button" class="secondary" data-map-action="import">Import a map</button>
 </div>
</details>`;
function openChartStudio({ modal: modal2, show, close, title: title2, difficulty, chart, audioBuffer, audioContext: audioContext2, onSave, onTest, onDraftChange, onDiscard, onMapAction, recovery = false, initialName, originalChart = chart, initialMode, dirtyInitially = false, initialDirty = false }) {
  if (!audioBuffer || !audioContext2 || !Number.isFinite(audioBuffer.duration) || audioBuffer.duration <= 0) throw Error("The audio could not be opened.");
  const duration = audioBuffer.duration, model = makeStudioModel(chart, duration, originalChart, initialMode), peaks = makeWaveform(audioBuffer);
  show(`<section class="chart-studio" aria-labelledby="chartStudioTitle">
  <div class="studio-header">
   <div><span class="eyebrow">PULSEFOUR \xB7 4K MAP EDITOR</span><h2 id="chartStudioTitle" data-dialog-title>Chart Studio</h2><p id="studioTrack"></p></div>
   ${onMapAction ? studioMapActionsMarkup("studioEdit") : ""}
   <div class="studio-metrics" aria-label="Chart statistics"><span id="studioCount"></span><span id="studioHoldCount"></span></div>
  </div>
  <div class="studio-commandbar">
    <div class="studio-transport" role="group" aria-label="Playback and zoom">
     <button id="studioPlay" class="primary" type="button" aria-keyshortcuts="Escape Space">Play audio</button>
     <output id="studioTime" aria-label="Playhead" aria-live="off"><span id="studioCurrentTime"></span><span id="studioDuration"></span></output>
     <div class="studio-tools studio-zoom-tools" role="group" aria-label="Timeline zoom">
      <button id="studioZoomOut" class="secondary" type="button" aria-label="Zoom out">\u2212</button>
      <output id="studioZoomLabel" aria-label="Visible range"></output>
      <button id="studioZoomIn" class="secondary" type="button" aria-label="Zoom in">+</button>
     </div>
    </div>
    <div class="studio-toolbar" role="group" aria-label="Editing tools">
     <div class="studio-tools" role="group" aria-label="Note tool">
      <button id="studioToolSelect" class="secondary" type="button" aria-pressed="false" aria-keyshortcuts="V" title="Select (V)">Select</button>
      <button id="studioToolTap" class="secondary" type="button" aria-pressed="true" aria-keyshortcuts="T" title="Tap (T)">Tap</button>
      <button id="studioToolHold" class="secondary" type="button" aria-pressed="false" aria-keyshortcuts="H" title="Hold (H)">Hold</button>
     </div>
     <div class="studio-tools" role="group" aria-label="Undo or redo an edit">
      <button id="studioUndo" class="secondary" type="button" title="Undo (Ctrl+Z)" aria-label="Undo"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 4 4 9l5 5M4 9h11a5 5 0 0 1 0 10h-3"/></svg><span>Undo</span></button>
      <button id="studioRedo" class="secondary" type="button" title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 4 5 5-5 5m5-5H9a5 5 0 0 0 0 10h3"/></svg><span>Redo</span></button>
     </div>
    </div>
  </div>
  <div class="studio-body">
  <div class="studio-workspace">
   <section class="studio-timeline" aria-label="Chart timeline">
    <div class="studio-canvas-wrap">
     <canvas id="studioCanvas" tabindex="0" aria-label="Four-lane note timeline. Press 1 through 4 to add taps at the playhead. Use arrow keys to seek and Escape or Space to play or pause." aria-describedby="studioHint"></canvas>
    </div>
    <label class="studio-slider">Song position<input id="studioSeek" type="range" min="0" step=".001" value="0" aria-label="Song position"></label>
    <p class="studio-hint" id="studioHint"></p>
   </section>
   <aside class="studio-inspector" aria-label="Chart tools">
    <details class="studio-panel studio-note-panel" id="studioNoteInspector">
     <summary>Note inspector</summary>
     <p class="studio-selection" id="studioSelection">No note selected.</p>
     <div class="studio-fields studio-note-fields">
      <label>Lane<input id="studioLane" type="number" min="1" max="4" step="1" value="1"></label>
      <label>Start (s)<input id="studioNoteStart" type="number" min="0" step=".001" value="0"></label>
      <label>End (s)<input id="studioNoteEnd" type="number" min="0" step=".001" placeholder="Tap"></label>
     </div>
     <button id="studioApply" class="secondary" type="button">Add note</button>
     <div class="studio-tools studio-note-actions">
      <button id="studioPrevious" type="button" class="secondary" title="Previous note">Previous</button>
      <button id="studioNext" type="button" class="secondary" title="Next note">Next</button>
      <button id="studioDelete" type="button" class="secondary">Delete</button>
     </div>
    </details>
    <details class="studio-panel studio-advanced">
     <summary>Advanced settings</summary>
     <div class="studio-advanced-content">
    <details class="studio-panel studio-grid">
     <summary>Tempo &amp; snap <span id="studioGridBadge"></span></summary>
     <div class="studio-fields">
      <label>BPM<input id="studioBpm" type="number" min="20" max="400" step=".01"></label>
      <label>Grid offset (s)<input id="studioOffset" type="number" min="-10" max="10" step=".001"></label>
      <label>Snap<select id="studioSnap"><option value="0">Off</option><option value="1">1/4 note</option><option value="2">1/8 note</option><option value="3">Triplet</option><option value="4">1/16 note</option><option value="6">1/16 triplet</option><option value="8">1/32 note</option></select></label>
     </div>
     <p>Grid settings guide new edits. They do not shift existing notes.</p>
    </details>
    <details class="studio-panel studio-project">
     <summary>View &amp; chart source</summary>
     <label class="studio-slider">View start<input id="studioWindow" type="range" min="0" step=".01" value="0" aria-label="Visible timeline start"></label>
     <div class="studio-seeds" role="group" aria-label="Starting chart">
      <button id="studioCopy" class="secondary" type="button">Restore source</button>
      <button id="studioBlank" class="secondary" type="button">Start blank</button>
     </div>
     <p>Use Undo to return to your edits.</p>
    </details>
    <details class="studio-panel studio-shortcuts">
     <summary>Keyboard shortcuts</summary>
     <dl>
      <div><dt>Play / pause</dt><dd><kbd>Space</kbd> / <kbd>Esc</kbd></dd></div>
      <div><dt>Select / tap / hold</dt><dd><kbd>V</kbd> <kbd>T</kbd> <kbd>H</kbd></dd></div>
      <div><dt>Add a tap</dt><dd><kbd>1</kbd> to <kbd>4</kbd></dd></div>
      <div><dt>Seek / jump</dt><dd><kbd>\u2190</kbd> <kbd>\u2192</kbd> / <kbd>Home</kbd> <kbd>End</kbd></dd></div>
      <div><dt>Delete selected</dt><dd><kbd>Del</kbd></dd></div>
      <div><dt>Undo / redo</dt><dd><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd></dd></div>
     </dl>
    </details>
     </div>
    </details>
   </aside>
  </div>
  <div id="studioDiscardPanel" class="studio-discard" role="group" aria-label="Unsaved draft" hidden>
   <strong>Close Chart Studio?</strong>
   <button id="studioKeepDraft" class="secondary" type="button">Keep draft and close</button>
   <button id="studioKeep" class="secondary" type="button">Keep editing</button>
   <button id="studioDiscard" class="secondary" type="button">Discard draft</button>
  </div>
  </div>
  <footer class="studio-footer">
   <label>Chart name<input id="studioName" type="text" maxlength="70" autocomplete="off"></label>
   <p id="studioStatus" role="status"></p>
   <div class="studio-actions">
    <button id="studioClose" class="secondary" type="button">Close</button>
    <button id="studioTest" class="secondary" type="button" ${onTest ? "" : "hidden"}>Playtest</button>
    <button id="studioSave" class="primary" type="button">Save a copy</button>
   </div>
  </footer>
 </section>`, {});
  const root = modal2.querySelector(".chart-studio"), find = (id) => root.querySelector("#" + id);
  if (!root) throw Error("The editor could not open.");
  const canvas2 = find("studioCanvas"), ctx2 = canvas2.getContext("2d");
  find("studioNoteInspector").open = globalThis.matchMedia?.("(min-width: 860px)").matches ?? true;
  const defaultName = String(initialName ?? (model.hasCopy ? `${difficulty ?? "Chart"} edit` : `${difficulty ?? "Chart"} custom`)).slice(0, 70);
  find("studioName").value = defaultName;
  find("studioDuration").textContent = ` / ${timeLabel(duration)}`;
  find("studioTime").title = `Song length: ${timeLabel(duration)}`;
  find("studioTrack").textContent = [title2, difficulty].filter(Boolean).join(" \xB7 ");
  find("studioSeek").max = String(duration);
  find("studioNoteStart").max = String(duration);
  find("studioNoteEnd").max = String(duration);
  let span = Math.min(10, duration), view2 = 0, cursor = 0, width = 0, mode = model.notes.length ? "select" : "tap", selected2 = null, drag = null, ghost = null;
  let clock = null, raf = 0, disposed = false, saving = false, revision = 0, playToken = 0;
  const initial = JSON.stringify({ notes: model.notes, tempo: model.tempo, mode: model.sourceMode });
  const active = () => root.isConnected && modal2.open && !disposed;
  const status = (text3) => {
    find("studioStatus").textContent = text3;
  };
  const selectedNote = () => model.notes.find((n) => n.id === selected2);
  const dirty = () => dirtyInitially || initialDirty || initial !== JSON.stringify({ notes: model.notes, tempo: model.tempo, mode: model.sourceMode }) || find("studioName").value !== defaultName;
  let draftTicket = 0;
  function persistDraft({ required = false, feedback = true } = {}) {
    if (!onDraftChange) return Promise.resolve();
    const ticket = ++draftTicket;
    const output = find("studioStatus");
    output.setAttribute("aria-busy", "true");
    if (required) status("Saving draft\u2026");
    return onDraftChange({ chart: model.snapshot(), name: find("studioName").value, mode: model.sourceMode }).then(() => {
      if (feedback && active() && ticket === draftTicket && output.textContent !== "Draft saved on this device.") status("Draft saved on this device.");
    }, (error2) => {
      if (active() && ticket === draftTicket) status("Could not save this draft locally. Keep this tab open and save a copy.");
      if (required) throw error2;
    }).finally(() => {
      if (ticket === draftTicket) output.setAttribute("aria-busy", "false");
    });
  }
  if (recovery) status("Draft recovered. Edits are saved on this device.");
  function dismiss() {
    if (!active() || saving) return;
    if (!dirty()) {
      close();
      return;
    }
    pause2();
    find("studioDiscardPanel").hidden = false;
    find("studioDiscardPanel").scrollIntoView({ block: "nearest" });
    find("studioKeepDraft").focus({ preventScroll: true });
  }
  const onClose = () => {
    if (modal2.open && root.isConnected) return;
    disposed = true;
    playToken++;
    cancelAnimationFrame(raf);
    clock?.dispose();
    clock = null;
    resize?.disconnect();
    watch.disconnect();
    modal2.removeEventListener("close", onClose);
    modal2.removeEventListener("keydown", studioEscape);
  };
  modal2.addEventListener("close", onClose);
  const watch = new MutationObserver(() => {
    if (!root.isConnected) onClose();
  });
  watch.observe(root.parentNode, { childList: true });
  root.querySelector(".studio-advanced").open = globalThis.matchMedia?.("(min-width: 860px)").matches ?? true;
  const resize = typeof ResizeObserver === "function" ? new ResizeObserver(draw) : null;
  resize?.observe(canvas2);
  function updateControls({ inspector = true } = {}) {
    const n = selectedNote();
    if (!n) selected2 = null;
    find("studioUndo").disabled = !model.canUndo;
    find("studioRedo").disabled = !model.canRedo;
    find("studioCopy").disabled = !model.hasCopy;
    find("studioBlank").disabled = !model.notes.length;
    for (const tool of ["Select", "Tap", "Hold"]) find("studioTool" + tool).setAttribute("aria-pressed", String(mode === tool.toLowerCase()));
    find("studioHint").textContent = { select: "Select a note, then drag to move it. Drag a hold\u2019s tail to resize.", tap: "Click a lane to place a tap. Keys 1\u20134 place taps at the playhead.", hold: "Drag in a lane to draw a hold from start to end." }[mode];
    find("studioBpm").value = model.tempo.bpm;
    find("studioOffset").value = model.tempo.offset;
    find("studioSnap").value = model.tempo.grid;
    refreshSelectMenus(find("studioSnap"));
    find("studioSelection").textContent = n ? `Lane ${n.lane + 1} \xB7 ${n.end != null ? "Hold" : "Tap"} \xB7 ${timeLabel(n.t)}` : "No note selected. Enter a time to add one.";
    updateSelectionButtons();
    if (inspector) {
      if (n) {
        find("studioLane").value = n.lane + 1;
        find("studioNoteStart").value = n.t;
        find("studioNoteEnd").value = n.end ?? "";
      } else {
        find("studioNoteStart").value = roundChartTime(cursor);
        find("studioNoteEnd").value = "";
      }
    }
    find("studioWindow").max = String(Math.max(0, duration - span));
    find("studioWindow").disabled = duration <= span + 1e-3;
    find("studioWindow").value = String(view2);
    find("studioZoomLabel").textContent = `${span.toFixed(span < 10 ? 1 : 0)}s`;
    find("studioZoomOut").disabled = span >= Math.min(60, duration) - 1e-3;
    find("studioZoomIn").disabled = span <= Math.min(1, duration) + 1e-3;
    find("studioSave").disabled = saving || !model.notes.length;
    find("studioTest").disabled = saving || !model.notes.length;
    const holds = model.notes.reduce((count, n2) => count + (n2.end != null), 0);
    find("studioCount").textContent = `${model.notes.length} ${model.notes.length === 1 ? "note" : "notes"}`;
    find("studioHoldCount").textContent = `${holds} ${holds === 1 ? "hold" : "holds"}`;
    find("studioGridBadge").textContent = `${model.tempo.bpm} BPM`;
    draw();
  }
  function updateSelectionButtons() {
    find("studioApply").textContent = selected2 ? "Update note" : "Add note";
    find("studioDelete").disabled = !selected2;
    find("studioPrevious").disabled = !model.notes.length;
    find("studioNext").disabled = !model.notes.length;
  }
  function setMode(value) {
    mode = value;
    if (value !== "select") selected2 = null;
    updateControls();
  }
  function change(action, { follow = false } = {}) {
    if (saving) return false;
    find("studioDiscardPanel").hidden = true;
    try {
      action();
      revision++;
      updateControls();
      if (follow) setCursor(selectedNote()?.t ?? cursor, true);
      void persistDraft();
      return true;
    } catch (e) {
      status(e.message);
      draw();
      return false;
    }
  }
  function ensureVisible(t) {
    if (t < view2 || t >= view2 + span) view2 = clamp2(t - span * 0.24, 0, Math.max(0, duration - span));
  }
  function setCursor(t, follow = false, updateStart = true) {
    cursor = clamp2(t, 0, duration);
    if (clock?.playing) {
      if (cursor >= duration) pause2();
      else clock.start(cursor);
    }
    if (follow) ensureVisible(cursor);
    if (updateStart && !selected2 && !root.contains(root.ownerDocument.activeElement?.closest?.(".studio-note-fields"))) find("studioNoteStart").value = roundChartTime(cursor);
    draw();
  }
  function pause2() {
    playToken++;
    if (clock?.playing) {
      cursor = clamp2(clock.now(), 0, duration);
      clock.pause();
    }
    cancelAnimationFrame(raf);
    raf = 0;
    find("studioPlay").textContent = "Play audio";
    draw();
  }
  async function playback() {
    if (clock?.playing) {
      pause2();
      return;
    }
    if (saving || !active()) return;
    const token = ++playToken;
    try {
      await audioContext2.resume();
      if (token !== playToken || !active()) return;
      if (!clock) clock = new AudioClock(audioContext2, audioBuffer, 0.75);
      if (cursor >= duration) cursor = 0;
      clock.start(cursor);
      find("studioPlay").textContent = "Pause audio";
      tick();
    } catch {
      status("The audio preview could not start.");
    }
  }
  function tick() {
    if (!active() || !clock?.playing) return;
    cursor = clamp2(clock.now(), 0, duration);
    if (cursor >= duration) {
      pause2();
      return;
    }
    ensureVisible(cursor);
    draw();
    raf = requestAnimationFrame(tick);
  }
  function zoom(multiplier) {
    const pivot = clamp2((cursor - view2) / span, 0, 1);
    span = clamp2(span * multiplier, Math.min(1, duration), Math.min(60, duration));
    view2 = clamp2(cursor - span * pivot, 0, Math.max(0, duration - span));
    updateControls({ inspector: false });
  }
  function x(t) {
    return TIME_PAD + (t - view2) / span * (width - TIME_PAD - 10);
  }
  function draw() {
    if (!ctx2 || !active()) return;
    width = canvas2.clientWidth;
    if (width <= TIME_PAD + 12) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), w = Math.ceil(width * dpr), h = Math.ceil(CANVAS_HEIGHT * dpr);
    if (canvas2.width !== w || canvas2.height !== h) {
      canvas2.width = w;
      canvas2.height = h;
    }
    ctx2.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2.fillStyle = "#201a19";
    ctx2.fillRect(0, 0, width, CANVAS_HEIGHT);
    ctx2.fillStyle = "#2d2421";
    ctx2.fillRect(TIME_PAD, WAVE_TOP, width - TIME_PAD - 10, WAVE_HEIGHT);
    for (let lane = 0; lane < 4; lane++) {
      const y = LANE_TOP + lane * LANE_HEIGHT;
      ctx2.fillStyle = lane % 2 ? "#2b2321" : "#231d1c";
      ctx2.fillRect(0, y, width, LANE_HEIGHT - 1);
      ctx2.fillStyle = COLORS2[lane];
      ctx2.font = "700 12px system-ui";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText(String(lane + 1), TIME_PAD / 2, y + LANE_HEIGHT / 2);
    }
    ctx2.save();
    ctx2.beginPath();
    ctx2.rect(TIME_PAD, 0, width - TIME_PAD - 10, CANVAS_HEIGHT);
    ctx2.clip();
    ctx2.strokeStyle = "#b99b84";
    ctx2.lineWidth = 1;
    ctx2.beginPath();
    const timelineWidth = Math.max(1, width - TIME_PAD - 10), mid = WAVE_TOP + WAVE_HEIGHT / 2;
    for (let px = 0; px < timelineWidth; px += 2) {
      const f = (view2 + px * span / timelineWidth) / duration;
      const peak = peaks[clamp2(Math.round(f * (peaks.length - 1)), 0, peaks.length - 1)] ?? 0;
      const wave = Math.max(1, peak * (WAVE_HEIGHT * 0.46));
      ctx2.moveTo(TIME_PAD + px, mid - wave);
      ctx2.lineTo(TIME_PAD + px, mid + wave);
    }
    ctx2.stroke();
    const { bpm, grid, offset } = model.tempo, beat = 60 / bpm;
    const subdivision = grid && beat / grid / span * timelineWidth >= 9 ? grid : 1, step = beat / subdivision;
    const first = Math.ceil((view2 - offset) / step - EPSILON);
    const limit3 = Math.min(first + 900, Math.ceil((view2 + span - offset) / step));
    ctx2.textAlign = "left";
    ctx2.textBaseline = "middle";
    ctx2.font = "10px ui-monospace, monospace";
    for (let i = first; i <= limit3; i++) {
      const t = offset + i * step, px = x(t), major = i % (4 * subdivision) === 0, isBeat = i % subdivision === 0;
      ctx2.strokeStyle = major ? "#9c7d66" : isBeat ? "#6c5447" : "#473731";
      ctx2.beginPath();
      ctx2.moveTo(px, isBeat ? 12 : LANE_TOP);
      ctx2.lineTo(px, CANVAS_HEIGHT);
      ctx2.stroke();
      if (major || isBeat && step * timelineWidth / span > 70) {
        ctx2.fillStyle = "#dfcaba";
        ctx2.fillText(timeLabel(t).slice(0, -4), px + 3, 10);
      }
    }
    for (const n of model.notes) {
      if (n.t > view2 + span) break;
      if ((n.end ?? n.t) < view2) continue;
      drawNote(n, n.id === selected2, false);
    }
    if (ghost) drawNote(ghost, true, true);
    const playX = x(cursor);
    ctx2.strokeStyle = "#f6fafc";
    ctx2.lineWidth = 1.5;
    ctx2.beginPath();
    ctx2.moveTo(playX, 0);
    ctx2.lineTo(playX, CANVAS_HEIGHT);
    ctx2.stroke();
    ctx2.restore();
    ctx2.fillStyle = "#5b443b";
    ctx2.fillRect(TIME_PAD - 1, 0, 1, CANVAS_HEIGHT);
    find("studioCurrentTime").textContent = timeLabel(cursor);
    find("studioSeek").value = String(cursor);
    find("studioWindow").value = String(view2);
  }
  function drawNote(n, marked, preview2) {
    const y = LANE_TOP + n.lane * LANE_HEIGHT + 8, head = x(n.t), tail = n.end != null ? x(n.end) : head;
    ctx2.globalAlpha = preview2 ? 0.55 : 1;
    ctx2.fillStyle = COLORS2[n.lane];
    ctx2.fillRect(head - 4, y, Math.max(8, tail - head + 8), LANE_HEIGHT - 16);
    if (n.end != null) {
      ctx2.fillStyle = "#2d2521";
      ctx2.globalAlpha = preview2 ? 0.35 : 0.5;
      ctx2.fillRect(head + 4, y + 4, Math.max(0, tail - head - 8), LANE_HEIGHT - 24);
    }
    ctx2.globalAlpha = 1;
    if (marked) {
      ctx2.lineWidth = 1.5;
      ctx2.strokeStyle = "#f3fcff";
      ctx2.strokeRect(head - 5, y - 1, Math.max(10, tail - head + 10), LANE_HEIGHT - 14);
    }
  }
  function pointer(event) {
    const rect = canvas2.getBoundingClientRect();
    const px = (event.clientX - rect.left) * width / rect.width, y = (event.clientY - rect.top) * CANVAS_HEIGHT / rect.height;
    const lane = Math.floor((y - LANE_TOP) / LANE_HEIGHT);
    const t = clamp2(view2 + span * (px - TIME_PAD) / (width - TIME_PAD - 10), 0, duration);
    return { px, y, lane, t, valid: px >= TIME_PAD && lane >= 0 && lane < 4 };
  }
  function snap(t) {
    return snapStudioTime(t, model.tempo, duration);
  }
  const headTime = (t) => Math.min(Math.max(0, duration - 1e-3), snap(t));
  function near(p) {
    const threshold = 10 * span / (width - TIME_PAD - 10);
    const candidates = model.notes.filter((n) => n.lane === p.lane && p.t >= n.t - threshold && p.t <= (n.end ?? n.t) + threshold);
    const distance = (n) => p.t < n.t ? n.t - p.t : p.t > (n.end ?? n.t) ? p.t - (n.end ?? n.t) : 0;
    return candidates.reduce((best, n) => !best || distance(n) < distance(best) ? n : best, null);
  }
  canvas2.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || saving || drag) return;
    canvas2.focus({ preventScroll: true });
    const p = pointer(event);
    if (!p.valid) {
      if (p.px >= TIME_PAD) setCursor(p.t);
      return;
    }
    const existing = near(p);
    if (mode === "select" || existing) {
      selected2 = existing?.id ?? null;
      updateControls();
      setCursor(p.t, false, false);
      if (!existing) return;
      const tail = existing.end != null && Math.abs(x(existing.end) - p.px) <= 10 && x(existing.end) - x(existing.t) > 11;
      drag = { id: event.pointerId, start: p, note: existing, tail, kind: "move" };
    } else if (mode === "tap") {
      change(() => {
        selected2 = model.add({ lane: p.lane, t: headTime(p.t) });
      });
      setCursor(p.t, false, false);
      return;
    } else {
      drag = { id: event.pointerId, start: p, kind: "hold" };
      selected2 = null;
      ghost = { lane: p.lane, t: headTime(p.t) };
      draw();
    }
    canvas2.setPointerCapture?.(event.pointerId);
  });
  function candidate2(p) {
    if (drag.kind === "hold") {
      const t2 = headTime(Math.min(drag.start.t, p.t)), end = snap(Math.max(drag.start.t, p.t));
      return { lane: drag.start.lane, t: t2, end };
    }
    const n = drag.note;
    if (drag.tail) return { ...n, end: Math.min(duration, Math.max(n.t + 1e-3, snap(p.t))) };
    const lane = clamp2(p.lane, 0, 3), length = n.end == null ? 0 : n.end - n.t;
    const t = clamp2(snap(n.t + p.t - drag.start.t), 0, Math.max(0, duration - (length || 1e-3)));
    return { lane, t, ...length ? { end: t + length } : {} };
  }
  canvas2.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    const p = pointer(event);
    drag.moved = drag.moved || Math.abs(p.px - drag.start.px) > 3 || Math.abs(p.y - drag.start.y) > 3;
    if (drag.moved) {
      ghost = candidate2(p);
      draw();
    }
  });
  canvas2.addEventListener("pointerup", (event) => {
    if (drag?.id !== event.pointerId) return;
    const p = pointer(event), old = drag;
    let next = candidate2(p);
    if (old.kind === "hold" && next.end - next.t < 1e-3) {
      const step = 60 / model.tempo.bpm / (model.tempo.grid || 2);
      next.end = clamp2(snap(next.t + step), next.t + 1e-3, duration);
    }
    drag = null;
    ghost = null;
    if (old.kind === "hold") change(() => {
      selected2 = model.add(next);
    });
    else if (old.moved) change(() => model.update(old.note.id, next));
    else draw();
  });
  canvas2.addEventListener("pointercancel", () => {
    drag = null;
    ghost = null;
    draw();
  });
  function walk(dir) {
    if (!model.notes.length) return;
    const current = model.notes.findIndex((n2) => n2.id === selected2);
    let index = current >= 0 ? clamp2(current + dir, 0, model.notes.length - 1) : dir > 0 ? model.notes.findIndex((n2) => n2.t >= cursor) : model.notes.findLastIndex((n2) => n2.t <= cursor);
    if (index < 0) index = dir > 0 ? model.notes.length - 1 : 0;
    const n = model.notes[index];
    selected2 = n.id;
    setCursor(n.t, true, false);
    updateControls();
  }
  const remove = () => {
    if (selected2) change(() => {
      model.remove(selected2);
      selected2 = null;
    });
  };
  const travel = (method) => change(() => {
    model[method]();
    if (!selectedNote()) selected2 = null;
  });
  function studioEscape(event) {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || !active()) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const popover = root.querySelector('.pf-select-trigger[aria-expanded="true"]')?.parentElement;
    if (popover) {
      popover.querySelector(".pf-select-dismiss")?.click();
      return;
    }
    if (!find("studioDiscardPanel").hidden) {
      find("studioKeep").click();
      return;
    }
    const menu = find("studioEditMapMenu");
    if (menu?.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
      return;
    }
    if (!saving) void playback();
  }
  modal2.addEventListener("keydown", studioEscape);
  let pointerButton = null;
  root.addEventListener("pointerdown", (event) => {
    pointerButton = event.target.closest("button");
  });
  root.addEventListener("keydown", (event) => {
    if (saving || event.defaultPrevented || event.isComposing || !find("studioDiscardPanel").hidden) return;
    const key = event.key, target = event.target;
    if (key === "Tab") pointerButton = null;
    const textEntry = target.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="combobox"]');
    if (key === " " && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat) {
      const button = target.closest("button");
      if (textEntry || target.closest("summary,a[href]") || button && button !== pointerButton) return;
      event.preventDefault();
      event.stopPropagation();
      void playback();
      return;
    }
    if (key === "Enter" && target.closest(".studio-note-fields input") && !event.repeat) {
      event.preventDefault();
      find("studioApply").click();
      return;
    }
    if (textEntry || target.closest("button,summary,a[href]")) return;
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "z") {
      event.preventDefault();
      travel(event.shiftKey ? "redo" : "undo");
    } else if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "y") {
      event.preventDefault();
      travel("redo");
    } else if (key === "Delete" || key === "Backspace") {
      event.preventDefault();
      remove();
    } else if (/^[1-4]$/.test(key)) {
      event.preventDefault();
      change(() => {
        selected2 = model.add({ lane: Number(key) - 1, t: headTime(cursor) });
      });
    } else if (!event.ctrlKey && !event.altKey && !event.metaKey && /^[vth]$/i.test(key)) {
      event.preventDefault();
      setMode({ v: "select", t: "tap", h: "hold" }[key.toLowerCase()]);
    } else if (key === "Home" || key === "End") {
      event.preventDefault();
      setCursor(key === "Home" ? 0 : duration, true);
    } else if (key === "ArrowLeft" || key === "ArrowRight") {
      event.preventDefault();
      setCursor(cursor + (key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 1 : 60 / model.tempo.bpm / (model.tempo.grid || 4)), true);
    }
  });
  async function submit(callback) {
    if (saving || !active()) return;
    pause2();
    let payload;
    try {
      const name = find("studioName").value.trim();
      if (!name) {
        find("studioName").focus();
        throw Error("Give the chart a name first.");
      }
      payload = { name, chart: model.exportChart(), mode: model.sourceMode };
    } catch (e) {
      status(e.message);
      return;
    }
    saving = true;
    draftTicket++;
    find("studioStatus").setAttribute("aria-busy", "false");
    const snapshot = revision;
    updateControls({ inspector: false });
    status(callback === onTest ? "Opening playtest\u2026" : "Saving chart locally\u2026");
    try {
      await callback(payload);
      if (active() && snapshot === revision) close();
    } catch (e) {
      if (active()) status(e.message || "The chart could not be saved.");
    } finally {
      saving = false;
      if (active()) {
        find("studioSave").disabled = !model.notes.length;
        find("studioTest").disabled = !model.notes.length;
      }
    }
  }
  const mapMenu = find("studioEditMapMenu");
  if (mapMenu) mapMenu.addEventListener("click", async (event) => {
    const action = event.target.closest("button[data-map-action]")?.dataset.mapAction;
    if (!action || !active() || saving) return;
    pause2();
    saving = true;
    const buttons = mapMenu.querySelectorAll("button");
    buttons.forEach((button) => button.disabled = true);
    try {
      if (dirty()) await persistDraft({ required: true });
      if (active()) {
        mapMenu.open = false;
        onMapAction(action);
      }
    } catch {
      if (active()) status("Could not keep your draft locally. Your edits are still open.");
    } finally {
      saving = false;
      buttons.forEach((button) => button.disabled = false);
    }
  });
  find("studioClose").onclick = dismiss;
  find("studioName").oninput = () => {
    if (!saving) void persistDraft();
  };
  const closeDraft = async (task) => {
    if (saving || !active()) return;
    saving = true;
    draftTicket++;
    const buttons = find("studioDiscardPanel").querySelectorAll("button");
    buttons.forEach((button) => button.disabled = true);
    try {
      await task();
      if (active()) close();
    } catch {
      if (active()) status("Could not update local drafts. Your edits are still open.");
    } finally {
      saving = false;
      buttons.forEach((button) => button.disabled = false);
    }
  };
  find("studioKeepDraft").onclick = () => void closeDraft(() => persistDraft({ required: true }));
  find("studioDiscard").onclick = () => void closeDraft(() => onDiscard?.());
  find("studioKeep").onclick = () => {
    find("studioDiscardPanel").hidden = true;
    canvas2.focus();
  };
  find("studioSave").onclick = () => submit(onSave);
  if (onTest) find("studioTest").onclick = () => submit(onTest);
  find("studioPlay").onclick = () => void playback();
  for (const tool of ["Select", "Tap", "Hold"]) find("studioTool" + tool).onclick = () => {
    setMode(tool.toLowerCase());
    if (globalThis.matchMedia?.("(max-width: 859px)").matches) root.querySelector(".studio-body").scrollTop = 0;
  };
  find("studioCopy").onclick = () => change(() => {
    model.copy();
    selected2 = null;
    mode = "select";
  });
  find("studioBlank").onclick = () => change(() => {
    model.blank();
    selected2 = null;
    mode = "tap";
  });
  find("studioSeek").oninput = (e) => setCursor(Number(e.target.value), true);
  find("studioWindow").oninput = (e) => {
    view2 = Number(e.target.value);
    draw();
  };
  find("studioZoomIn").onclick = () => zoom(0.6);
  find("studioZoomOut").onclick = () => zoom(1 / 0.6);
  find("studioUndo").onclick = () => travel("undo");
  find("studioRedo").onclick = () => travel("redo");
  find("studioPrevious").onclick = () => walk(-1);
  find("studioNext").onclick = () => walk(1);
  find("studioDelete").onclick = remove;
  find("studioApply").onclick = () => change(() => {
    const t = find("studioNoteStart").valueAsNumber, rawEnd = find("studioNoteEnd").value;
    const note = { lane: find("studioLane").valueAsNumber - 1, t, ...rawEnd === "" ? {} : { end: find("studioNoteEnd").valueAsNumber } };
    if (selected2) model.update(selected2, note);
    else selected2 = model.add(note);
  }, { follow: true });
  for (const id of ["studioBpm", "studioOffset", "studioSnap"]) find(id).onchange = () => {
    const bpm = find("studioBpm").valueAsNumber, offset = find("studioOffset").valueAsNumber;
    if (!Number.isFinite(bpm) || !Number.isFinite(offset)) {
      updateControls({ inspector: false });
      status("Enter a BPM and offset.");
      return;
    }
    change(() => model.changeTempo({ bpm, offset, grid: Number(find("studioSnap").value) }), {});
  };
  updateControls();
  requestAnimationFrame(draw);
  canvas2.focus({ preventScroll: true });
  return { dismiss, root };
}
var EPSILON = 1e-6;

// src/track-options.js
function createTrackOptions(slot, toggle, panel2) {
  const supported = typeof panel2.showPopover === "function";
  if (supported) panel2.setAttribute("popover", "manual");
  let track;
  function position() {
    const trigger = toggle.getBoundingClientRect();
    const viewport = document.documentElement;
    const edge = 8, gap = 6;
    if (trigger.bottom < 0 || trigger.top > viewport.clientHeight) {
      close();
      return;
    }
    const width = Math.min(290, viewport.clientWidth - edge * 2);
    panel2.style.width = width + "px";
    const below = viewport.clientHeight - trigger.bottom - gap - edge;
    const above = trigger.top - gap - edge;
    const height = panel2.scrollHeight + 2;
    const up = height > below && above > below;
    panel2.style.maxHeight = Math.max(0, up ? above : below) + "px";
    panel2.style.left = Math.max(edge, Math.min(trigger.right - width, viewport.clientWidth - width - edge)) + "px";
    panel2.style.top = (up ? trigger.top - panel2.offsetHeight - gap : trigger.bottom + gap) + "px";
  }
  function close(restore2 = false) {
    if (panel2.hidden) return false;
    if (supported) panel2.hidePopover();
    panel2.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (restore2 && !toggle.disabled && !slot.hidden) toggle.focus({ preventScroll: true });
    return true;
  }
  toggle.addEventListener("click", () => {
    if (close()) return;
    panel2.hidden = false;
    if (supported) panel2.showPopover();
    position();
    if (!panel2.hidden) toggle.setAttribute("aria-expanded", "true");
  });
  panel2.addEventListener("click", (e) => {
    if (e.target.closest("button:not(:disabled)")) {
      close(document.activeElement === document.body || panel2.contains(document.activeElement));
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!slot.contains(e.target)) close();
  }, true);
  document.addEventListener("focusin", (e) => {
    if (!slot.contains(e.target)) close();
  });
  window.addEventListener("resize", () => {
    if (!panel2.hidden) position();
  });
  window.addEventListener("scroll", (e) => {
    if (!panel2.hidden && e.target !== panel2) position();
  }, true);
  return {
    close,
    update(free, selected2, busy2) {
      if (!free || !selected2 || selected2 !== track || busy2) close();
      track = selected2;
      slot.hidden = !free;
      toggle.disabled = !selected2 || Boolean(busy2);
    }
  };
}

// src/studio-drafts.js
var DATABASE = "wuffbeat-studio-drafts-v1";
var opening;
function open() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request2 = indexedDB.open(DATABASE, 1);
      request2.onupgradeneeded = () => {
        request2.result.createObjectStore("drafts", { keyPath: "id" });
        request2.result.createObjectStore("sources", { keyPath: "id" });
      };
      request2.onsuccess = () => {
        const db = request2.result;
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        resolve(db);
      };
      request2.onerror = () => reject(request2.error);
    }).catch((error2) => {
      opening = null;
      throw error2;
    });
  }
  return opening;
}
async function transaction2(stores, mode, apply) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    try {
      const read = apply(tx);
      tx.oncomplete = () => resolve(read?.());
    } catch (error2) {
      tx.abort();
      reject(error2);
    }
    tx.onabort = () => reject(tx.error ?? Error("Draft storage was interrupted."));
  });
}
async function listStudioDrafts() {
  const all = await transaction2(["drafts"], "readonly", (tx) => {
    const request2 = tx.objectStore("drafts").getAll();
    return () => request2.result;
  });
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
function readStudioDraft(id) {
  return transaction2(["drafts", "sources"], "readonly", (tx) => {
    const draft = tx.objectStore("drafts").get(id), source = tx.objectStore("sources").get(id);
    return () => draft.result && source.result ? { ...draft.result, ...source.result } : null;
  });
}
function writeStudioDraft(draft, source) {
  return transaction2(source ? ["drafts", "sources"] : ["drafts"], "readwrite", (tx) => {
    if (source) tx.objectStore("sources").put({ id: draft.id, ...source });
    tx.objectStore("drafts").put(draft);
  });
}
function deleteStudioDraft(id) {
  return transaction2(["drafts", "sources"], "readwrite", (tx) => {
    tx.objectStore("drafts").delete(id);
    tx.objectStore("sources").delete(id);
  });
}

// src/chart-studio-library.js
var STUDIO_DIFFICULTIES = ["easy", "normal", "hard", "expert"];
function blankStudioChart(duration, bpm = 120) {
  return { version: "pulse-four-manual-1", bpm, duration, notes: [] };
}
function buildStudioCopy(source, difficulty, edited) {
  if (!STUDIO_DIFFICULTIES.includes(difficulty) || !edited?.notes?.length) throw Error("Add at least one note before saving this chart.");
  return Object.fromEntries(STUDIO_DIFFICULTIES.map((level) => [
    level,
    structuredClone(level === difficulty ? edited : source?.[level] ?? blankStudioChart(edited.duration, edited.bpm))
  ]));
}
function studioDifficulty(track, selected2) {
  if (track?.source !== "studio" && track?.source !== "osu" && track?.source !== "native" || track.charts[selected2]?.notes?.length) return selected2;
  return STUDIO_DIFFICULTIES.find((level) => track.charts[level]?.notes?.length) ?? selected2;
}

// src/player-profile.js
var DEFAULT_PLAYER_NAME = "Player";
var MAX_NICKNAME_LENGTH = 32;
function normalizeNickname(value) {
  if (typeof value !== "string") return "";
  const clean3 = value.normalize("NFC").replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/gu, " ").trim();
  return Array.from(clean3).slice(0, MAX_NICKNAME_LENGTH).join("").trimEnd();
}
var playerName = (value) => normalizeNickname(value) || DEFAULT_PLAYER_NAME;

// src/campaign-saves.js
var MAX_CAMPAIGN_SAVES = 5;
var SCORE_LIMIT = 10;
var object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var strings = (value) => Array.isArray(value) ? [...new Set(value.filter((item) => typeof item === "string" && item))] : [];
var splitKey = (key) => {
  const split = key.lastIndexOf("/");
  return split > 0 && split < key.length - 1 ? [key.slice(0, split), key.slice(split + 1)] : null;
};
var progressMap = (value) => Object.fromEntries(Object.entries(object(value) ? value : {}).filter(([key]) => splitKey(key)).map(([key, items2]) => [key, strings(items2)]));
var bestScores = (value) => Array.isArray(value) ? value.filter((row) => object(row) && Number.isFinite(row.score)).map((row) => ({ ...row })).sort((a, b) => b.score - a.score || (b.accuracy ?? 0) - (a.accuracy ?? 0)).slice(0, SCORE_LIMIT) : [];
function legacyScores(store2, trackIds) {
  const allowed = trackIds == null ? null : new Set(trackIds);
  const raw = object(store2.leaderboardExp58) ? store2.leaderboardExp58 : {};
  return Object.fromEntries(Object.entries(raw).flatMap(([key, rows]) => {
    const parts = splitKey(key);
    if (!parts) return [];
    const scores = bestScores(rows).filter((row) => allowed ? allowed.has(parts[0]) && row.mode !== "free" : row.mode === "campaign");
    return scores.length ? [[key, scores]] : [];
  }));
}
function initializeCampaignSaves(store2, { trackIds } = {}) {
  const existing = store2.campaignSaves;
  if (object(existing) && Array.isArray(existing.slots)) return existing;
  const state2 = { slots: [], activeId: null, nextId: 1 };
  store2.campaignSaves = state2;
  const cleared = strings(store2.campaignExp58?.cleared);
  const medals = progressMap(store2.campaignExp58?.medals);
  if (cleared.length || Object.values(medals).some((list) => list.length)) {
    Object.assign(createCampaignSave(store2, store2.settings?.nickname), { cleared, medals, scores: legacyScores(store2, trackIds) });
  }
  return state2;
}
function activeCampaignSave(store2) {
  const state2 = store2.campaignSaves;
  return state2?.slots?.find((slot) => slot.id === state2.activeId) ?? null;
}
function createCampaignSave(store2, nickname) {
  const state2 = initializeCampaignSaves(store2);
  if (state2.slots.length >= MAX_CAMPAIGN_SAVES) return null;
  let next = Number.isSafeInteger(state2.nextId) && state2.nextId > 0 && state2.nextId < Number.MAX_SAFE_INTEGER ? state2.nextId : 1;
  while (state2.slots.some((slot2) => slot2.id === "campaign-" + next)) next++;
  const id = "campaign-" + next;
  state2.nextId = next + 1;
  const slot = { id, nickname: normalizeNickname(nickname), createdAt: (/* @__PURE__ */ new Date()).toISOString(), cleared: [], medals: {}, scores: {} };
  state2.slots.push(slot);
  state2.activeId = id;
  return slot;
}
function selectCampaignSave(store2, id) {
  const state2 = store2.campaignSaves;
  const slot = state2?.slots?.find((entry) => entry.id === id);
  if (!slot) return null;
  state2.activeId = slot.id;
  return slot;
}
function renameCampaignSave(store2, id, nickname) {
  const slot = store2.campaignSaves?.slots?.find((entry) => entry.id === id);
  if (!slot) return null;
  slot.nickname = normalizeNickname(nickname);
  return slot;
}
function deleteCampaignSave(store2, id) {
  const state2 = store2.campaignSaves;
  if (!Array.isArray(state2?.slots)) return null;
  const removed = state2.slots.find((slot) => slot.id === id);
  if (!removed) return null;
  store2.campaignSaves = { ...state2, slots: state2.slots.filter((slot) => slot.id !== id), activeId: state2.activeId === id ? null : state2.activeId };
  return removed;
}
function getCampaignScores(slot, trackId, difficulty) {
  const key = trackId + "/" + difficulty;
  return Object.hasOwn(slot?.scores ?? {}, key) ? slot.scores[key] : [];
}
function recordCampaignScore(slot, trackId, difficulty, result) {
  if (!slot || !Number.isFinite(result?.score)) return [];
  const key = trackId + "/" + difficulty;
  slot.scores ??= {};
  const rows = bestScores([...getCampaignScores(slot, trackId, difficulty), { ...result, date: result.date ?? (/* @__PURE__ */ new Date()).toISOString() }]);
  slot.scores[key] = rows;
  return rows;
}

// src/campaign-profile-page.js
function mountCampaignProfilePage(before, { read, load, create, rename, remove, back }) {
  const page = document.createElement("section");
  page.id = "campaignProfilesView";
  page.className = "campaign-profiles";
  page.hidden = true;
  page.setAttribute("aria-labelledby", "campaignProfileTitle");
  page.innerHTML = `
  <header class="campaign-profile-hero">
   <div><span class="eyebrow">PULSEFOUR \xB7 CAMPAIGN</span>
    <h1 id="campaignProfileTitle" tabindex="-1">Campaign profiles</h1>
    <p>Pick up where you left off or start a new campaign. Progress and medals are saved in this browser.</p>
   </div>
   <button id="leaveCampaignProfiles" class="secondary" type="button"></button>
  </header>
  <div class="campaign-profile-grid">
   <section class="campaign-profile-panel" aria-labelledby="campaignSaveListTitle">
    <div class="campaign-profile-panel-heading"><h2 id="campaignSaveListTitle">Saved profiles</h2><span id="campaignSaveCount"></span></div>
    <ul id="campaignSaveList" class="campaign-profile-list"></ul>
    <p id="campaignEmptyProfiles" class="campaign-profile-empty" hidden>No profiles yet. Create one to play the first stage.</p>
    <p id="campaignProfileStatus" role="status"></p>
   </section>
   <section class="campaign-profile-panel campaign-profile-edit" aria-labelledby="campaignProfileActionTitle">
    <div id="campaignProfileAction"></div>
   </section>
  </div>`;
  before.before(page);
  const el = (id) => page.querySelector("#" + id);
  el("leaveCampaignProfiles").onclick = back;
  const list = el("campaignSaveList"), action = el("campaignProfileAction");
  let mode = "default", returnFocus = null, rows;
  const summarize = (slot, total) => `${playerName(slot.nickname)} \xB7 ${slot.cleared.length} / ${total} stages cleared`;
  function button(label2, handler, kind = "secondary") {
    const control = document.createElement("button");
    control.type = "button";
    control.className = kind;
    control.textContent = label2;
    control.onclick = handler;
    return control;
  }
  function status(text3 = "") {
    el("campaignProfileStatus").textContent = text3;
  }
  function clearAction({ focus = true } = {}) {
    const origin = returnFocus;
    render();
    if (focus) {
      const element = origin?.id ? rows.get(origin.id)?.[origin.kind] : el("newCampaignSave");
      (element ?? el("campaignProfileTitle")).focus({ preventScroll: true });
    }
  }
  function edit(kind, slot, total) {
    mode = kind;
    returnFocus = slot ? { id: slot.id, kind } : null;
    status();
    if (kind === "remove") {
      action.innerHTML = `<h2 id="campaignProfileActionTitle">Delete this profile?</h2>
    <strong id="campaignDeleteSummary"></strong>
    <p>This permanently removes this profile\u2019s progress, medals and campaign best scores. Other profiles, run history and Free Play stay unchanged.</p>
    <div class="campaign-profile-actions">
     <button id="cancelCampaignDeletion" type="button" class="secondary">Keep profile</button>
     <button id="confirmCampaignDeletion" class="secondary campaign-profile-danger" type="button">Delete profile</button>
    </div><p id="campaignDeleteStatus" role="status"></p>`;
      el("campaignDeleteSummary").textContent = summarize(slot, total);
      el("cancelCampaignDeletion").onclick = () => clearAction();
      el("confirmCampaignDeletion").onclick = () => {
        try {
          remove(slot.id);
          render(`Deleted ${playerName(slot.nickname)}.`);
          (el("newCampaignSave") ?? el("campaignProfileTitle")).focus({ preventScroll: true });
        } catch (error2) {
          el("campaignDeleteStatus").textContent = error2.message;
        }
      };
      el("cancelCampaignDeletion").focus();
      return;
    }
    const editing = kind === "rename";
    action.innerHTML = `<h2 id="campaignProfileActionTitle">${editing ? "Rename profile" : "New profile"}</h2>
   <p>${editing ? "Only the name changes. Your campaign progress stays the same." : "Start at the first stage with your own independent campaign progress."}</p>
   <form id="campaignNameForm">
    <label for="campaignNickname">Campaign nickname</label>
    <input id="campaignNickname" type="text" maxlength="${MAX_NICKNAME_LENGTH}" autocomplete="off" spellcheck="false" placeholder="Player">
    <div class="campaign-profile-actions">
     <button type="submit" class="primary" id="confirmCampaignNickname">${editing ? "Save name" : "Start campaign"}</button>
     <button type="button" class="secondary" id="backCampaignSaves">Cancel</button>
    </div><p id="campaignNameStatus" role="status"></p>
   </form>`;
    const input = el("campaignNickname");
    input.value = slot?.nickname ?? read().nickname;
    el("backCampaignSaves").onclick = () => clearAction();
    el("campaignNameForm").onsubmit = (e) => {
      e.preventDefault();
      try {
        if (editing) {
          rename(slot.id, input.value);
          render("Profile name saved.");
          (rows.get(slot.id)?.load ?? el("campaignProfileTitle")).focus({ preventScroll: true });
        } else create(input.value);
      } catch (error2) {
        el("campaignNameStatus").textContent = error2.message;
      }
    };
    input.focus();
  }
  function render(text3 = "") {
    mode = "default";
    returnFocus = null;
    rows = /* @__PURE__ */ new Map();
    const { slots: slots3, activeId, total, limit: limit3, backLabel } = read();
    el("leaveCampaignProfiles").textContent = backLabel;
    el("campaignSaveCount").textContent = `${slots3.length} / ${limit3} used`;
    el("campaignEmptyProfiles").hidden = slots3.length > 0;
    list.replaceChildren();
    for (const slot of slots3) {
      const item = document.createElement("li"), identity = document.createElement("div"), name = document.createElement("strong"), meta = document.createElement("span"), controls = document.createElement("div");
      item.className = "campaign-profile-row";
      identity.className = "campaign-profile-identity";
      meta.className = "campaign-profile-meta";
      controls.className = "campaign-profile-actions";
      name.textContent = playerName(slot.nickname);
      meta.textContent = `${slot.cleared.length} / ${total} stages cleared`;
      identity.append(name, meta);
      if (slot.id === activeId) {
        const tag = document.createElement("span");
        tag.className = "campaign-profile-tag";
        tag.textContent = "Last used";
        identity.append(tag);
      }
      const loadButton = button("Load", () => load(slot.id), "primary"), renameButton = button("Rename", () => edit("rename", slot, total)), deleteButton = button("Delete", () => edit("remove", slot, total));
      for (const [control, key] of [[loadButton, "load"], [renameButton, "rename"], [deleteButton, "delete"]]) {
        const label2 = control.textContent, art = document.createElement("span"), copy = document.createElement("span");
        art.dataset.wordmark = key;
        copy.className = "word-copy";
        copy.textContent = label2;
        art.append(copy);
        control.replaceChildren(art);
      }
      loadButton.setAttribute("aria-label", "Load save: " + name.textContent);
      renameButton.setAttribute("aria-label", "Rename: " + name.textContent);
      deleteButton.setAttribute("aria-label", "Delete save: " + name.textContent);
      controls.append(loadButton, renameButton, deleteButton);
      item.append(identity, controls);
      list.append(item);
      rows.set(slot.id, { load: loadButton, rename: renameButton, remove: deleteButton });
    }
    action.innerHTML = `<h2 id="campaignProfileActionTitle">Start a new campaign</h2>
   <p>Create a separate profile with its own progress, medals and best scores.</p>
   <button type="button" class="primary" id="newCampaignSave"><span data-wordmark="new-profile"><span class="word-copy">New profile</span></span> <span aria-hidden="true">\u2192</span></button>
   <p id="campaignSaveLimit" hidden>All profile slots are in use. Delete one to free a slot.</p>`;
    el("newCampaignSave").disabled = slots3.length >= limit3;
    el("campaignSaveLimit").hidden = slots3.length < limit3;
    el("newCampaignSave").onclick = () => edit("new", null, total);
    status(text3);
  }
  return {
    page,
    show(focus) {
      page.hidden = false;
      render();
      if (focus) el("campaignProfileTitle").focus();
    },
    hide() {
      page.hidden = true;
      mode = "default";
      returnFocus = null;
    },
    escape() {
      if (mode === "default") return false;
      clearAction();
      return true;
    }
  };
}

// src/playfield-projection.js
var SCROLL_DIRECTIONS2 = Object.freeze(["down", "up", "left", "right", "perspective"]);
function normalizeScrollDirection2(value) {
  return SCROLL_DIRECTIONS2.includes(value) ? value : "down";
}
var clamp3 = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
var HIT = 0.82;
var COLORS3 = ["#77ddf7", "#a59bff", "#a59bff", "#77ddf7"];
function projectedPlayfield(width, height, direction) {
  const mode = normalizeScrollDirection2(direction);
  const horizontal = mode === "left" || mode === "right", perspective = mode === "perspective";
  const travel = horizontal ? width : height, span = horizontal ? height : width;
  const depthScale = (p) => 1 / (1 + 2.55 * (1 - clamp3(p, -0.2, 1.205)));
  const project = (u, p, elevation = 0) => {
    if (perspective) {
      const ratio = depthScale(p);
      const into = (ratio - 1 / 3.55) / (1 - 1 / 3.55);
      return [width * 0.5 + (u - 0.5) * width * 0.9 * ratio, height * (0.14 + 0.66 * into - elevation * ratio)];
    }
    if (mode === "up") return [u * width, height * (1 - HIT * p)];
    if (mode === "left") return [width * (1 - HIT * p), u * height];
    if (mode === "right") return [width * HIT * p, u * height];
    return [u * width, height * HIT * p];
  };
  const bounds = perspective ? [-0.03, 1.105] : [0, 1 / HIT];
  return { project, depthScale, span, travel, horizontal, perspective, bounds };
}
function playfieldLaneAt(x, y, width, height, direction) {
  const mode = normalizeScrollDirection2(direction);
  let across = x / width;
  if (mode === "left" || mode === "right") across = y / height;
  if (mode === "perspective") {
    const far = 1 / 3.55, ratio = far + (1 - far) * clamp3((y / height - 0.14) / 0.66, 0, 1.36);
    across = 0.5 + (x / width - 0.5) / (0.9 * ratio);
  }
  return clamp3(Math.floor(across * 4), 0, 3);
}
function approachPosition(noteTime, time, lead, active = false) {
  return active ? 1 : 1 - (noteTime - time) / Math.max(1e-3, lead);
}
function quad(field, u0, p0, u1, p1, lift = 0) {
  const f = field.project;
  return [f(u0, p1, lift), f(u1, p1, lift), f(u1, p0, lift), f(u0, p0, lift)];
}
function prism(painter, field, u0, p0, u1, p1, floor, roof, material, alpha = 1) {
  const b = quad(field, u0, p0, u1, p1, floor), t = quad(field, u0, p0, u1, p1, roof);
  painter.poly([b[0], b[1], t[1], t[0]], material.front, alpha);
  if ((u0 + u1) / 2 > 0.5) painter.poly([b[0], t[0], t[3], b[3]], material.side, alpha);
  else painter.poly([b[1], t[1], t[2], b[2]], material.side, alpha);
  painter.poly(t, material.top, alpha);
  return t;
}
var beam = { front: "#16222d", side: "#263a4b", top: "#344b58" };
var bridge = { front: "#172730", side: "#314353", top: "#3d5566" };
var cap = { front: "#142331", side: "#365166", top: "#233c50" };
function perspectivePad(painter, f, u, p, image2, color2, width, depth, lift, alpha, top) {
  const left = u - width / 2, right = u + width / 2, back = p - depth / 2, front = p + depth / 2;
  const margin = width * 0.065, trim2 = depth * 0.095;
  const t = prism(painter, f, left, back, right, front, 0, lift, { ...cap, top }, alpha);
  const f0 = f.project(right, front - trim2, lift), f1 = f.project(left, front - trim2, lift);
  painter.poly([t[0], t[1], f0, f1], color2, 0.9 * alpha);
  const face = quad(f, left + margin, back + trim2, right - margin, front - trim2, lift);
  if (image2 && painter.textureQuad) painter.textureQuad(image2, [face[3], face[2], face[1], face[0]], alpha);
  else painter.poly(face, color2, alpha * 0.68);
}
function flatSprite(painter, image2, x, y, w, h, alpha = 1, angle = 0) {
  if (image2 && w > 0 && h > 0) painter.sprite(image2, x, y, w, h, alpha, angle);
}
function drawProjectedField(painter, { width, height, direction, notes, time, lead, pressed, keys, active, visible: visible2, skin, splashAlpha }) {
  const f = projectedPlayfield(width, height, direction), [far, near] = f.bounds;
  const colors = skin?.colors ?? COLORS3;
  const lw = f.span / 4 * (f.perspective ? 0.9 : 1);
  const [noteW, noteH] = skin ? spriteSize(skin, lw) : [Math.max(14, lw - 16), 14];
  const noteAlong = Math.min(noteH, f.travel * 0.13);
  const travelAngle = direction === "up" ? Math.PI : direction === "left" ? Math.PI / 2 : direction === "right" ? -Math.PI / 2 : 0;
  const drawPoly = (u0, p0, u1, p1, color2, alpha) => painter.poly(quad(f, u0, p0, u1, p1), color2, alpha);
  const noteU = (lane) => (lane + 0.5) / 4;
  const marker = (u, p, sprite2, color2, scale = 1, alpha = 1, rotation = 0, role = "note") => {
    const [x, y] = f.project(u, p), localScale = f.perspective ? f.depthScale(p) : 1;
    if (f.perspective && role !== "splash") {
      const faceWidth = clamp3(noteW / (width * 0.9), 0.095, 0.212) * scale;
      const depth = clamp3(noteAlong / height * 0.355, 0.022, 0.074) * scale / Math.sqrt(localScale);
      const receptor = role === "receptor", tail = role === "tail";
      const lift = (receptor ? 0.014 : tail ? 0.022 : 0.036) * Math.min(1.15, 320 / Math.max(180, width));
      if (!receptor) painter.poly(quad(f, u - faceWidth * 0.6, p - depth * 0.64, u + faceWidth * 0.6, p + depth * 0.57), "#040812", 0.62 * alpha);
      perspectivePad(painter, f, u, p, sprite2, color2, faceWidth, depth, lift, alpha, receptor ? "#233849" : sprite2 ? "#263b48" : color2);
      return;
    }
    if (sprite2) flatSprite(painter, sprite2, x, y - (f.perspective ? height * 0.035 * localScale : 0), noteW * localScale * scale, noteAlong * localScale * scale, alpha, rotation);
    else {
      const across = noteW / f.span * scale / 2;
      const along = noteAlong / f.travel * scale / (f.perspective ? 3.9 : 2 * HIT);
      drawPoly(u - across, p - along, u + across, p + along, color2, alpha);
    }
  };
  painter.begin(width, height);
  if (f.perspective) {
    prism(painter, f, -0.035, far, 1.035, near, -0.039, -6e-3, bridge, 0.98);
    for (const p of [0.13, 0.43, 0.7, 0.91, 1.048]) {
      prism(painter, f, -0.063, p - 0.012, 1.063, p + 0.012, -0.052, -0.011, bridge, 0.94);
      painter.poly(quad(f, -0.057, p - 2e-3, 1.057, p, -8e-3), "#678697", 0.68);
    }
  }
  for (let i = 0; i < 4; i++) {
    const u = i / 4;
    drawPoly(u, far, u + 0.25, near, pressed[i] ? "#303b59" : i % 2 ? "#151d2b" : "#101724", pressed[i] ? 0.86 : f.perspective ? 0.96 : 0.69);
    drawPoly(u - 15e-4, far, u + 15e-4, near, colors[i], 0.53);
  }
  drawPoly(0.998, far, 1, near, "#344052", 0.78);
  if (f.perspective) {
    for (const [a, b] of [[-0.036, -5e-3], [1.005, 1.036]]) {
      prism(painter, f, a, far, b, near, -0.028, 0.015, beam, 0.98);
      painter.poly(quad(f, a + 6e-3, far, b - 6e-3, near, 0.016), "#74cdc5", 0.62);
    }
    for (const p of [0.12, 0.3, 0.49, 0.66, 0.8, 0.91, 1.06])
      drawPoly(0, p - 15e-4, 1, p + 15e-4, "#7997a9", p < 0.7 ? 0.13 : 0.22);
  }
  const hitWidth = f.perspective ? 26e-4 : 0.7 / f.travel / HIT;
  if (f.perspective) {
    prism(painter, f, -0.02, 1 - hitWidth * 2.5, 1.02, 1 + hitWidth * 2.5, -6e-3, 9e-3, bridge, 0.99);
    painter.poly(quad(f, -0.021, 1 - hitWidth, 1.021, 1 + hitWidth, 0.012), "#a5f8e4", 0.93);
  } else drawPoly(0, 1 - hitWidth, 1, 1 + hitWidth, "#cbd7f3", 0.63);
  for (let i = 0; i < 4; i++) {
    const u = noteU(i), sprite2 = skin?.sprites[pressed[i] ? skin.pressed[i] : skin.idle[i]];
    if (f.perspective) marker(u, 1, sprite2, pressed[i] ? "#defaf1" : colors[i], 1.04, pressed[i] ? 1 : 0.88, 0, "receptor");
    else if (!sprite2) {
      marker(u, 1, null, colors[i], 1.22, pressed[i] ? 0.9 : 0.66);
      marker(u, 1, null, pressed[i] ? colors[i] : "#26354b", 1, 0.98);
    } else marker(u, 1, sprite2, colors[i], 1, 1, f.horizontal ? travelAngle : 0);
    const [x, y] = f.project(u, f.perspective ? 1.045 : 1.115);
    painter.label(String(keys[i] ?? ""), x, y, Math.round(clamp3(lw * 0.22, 10, 17)), "#d7e3f7");
  }
  const list = visible2(notes, time, lead, active), prepared = [];
  for (const n of list) {
    const u = noteU(n.lane), isHeld = n.state === 2, p = approachPosition(n.t, time, lead, isHeld);
    if (p > near + 0.05) continue;
    const tail = approachPosition(n.end, time, lead);
    const color2 = colors[n.lane];
    if (Number.isFinite(tail) && n.end > n.t && p >= far && tail <= near) {
      const p0 = Math.max(far, tail), p1 = Math.min(near, p), half = clamp3(noteW / f.span * 0.25, 0.015, 0.065);
      if (p1 >= p0) {
        if (f.perspective) {
          prism(painter, f, u - half * 0.8, p0, u + half * 0.8, p1, 0, 0.014, { front: "#203c52", side: "#2e4f65", top: color2 }, isHeld ? 0.97 : 0.71);
          painter.poly(quad(f, u - half * 0.25, p0, u + half * 0.25, p1, 0.015), "#e1faff", isHeld ? 0.86 : 0.5);
        } else {
          drawPoly(u - half, p0, u + half, p1, color2, isHeld ? 0.88 : 0.51);
          drawPoly(u - half * 0.25, p0, u + half * 0.25, p1, "#e1faff", isHeld ? 0.86 : 0.5);
        }
        if (tail >= far) marker(u, tail, skin?.sprites[skin.hold?.tail?.[n.lane]], color2, 0.51, 0.95, travelAngle, "tail");
      }
    }
    prepared.push([n, u, p, color2]);
  }
  if (f.perspective) prepared.sort((a, b) => a[2] - b[2]);
  for (const [n, u, p, color2] of prepared) {
    const id = n.end && skin?.hold ? skin.hold.head[n.lane] : skin?.tap[n.lane];
    marker(u, p, skin?.sprites[id], color2, 1, 1, f.horizontal ? travelAngle : 0);
  }
  if (skin && splashAlpha) for (let i = 0; i < 4; i++) {
    const alpha = splashAlpha(i, time);
    if (alpha > 0) marker(noteU(i), 1, skin.sprites[skin.splash[i]], colors[i], 1.35, alpha, f.horizontal ? travelAngle : 0, "splash");
  }
  painter.end();
}
var ProjectedCanvasPainter = class {
  constructor(ctx2) {
    this.ctx = ctx2;
  }
  begin(w, h) {
    this.ctx.clearRect(0, 0, w, h);
  }
  poly(points, color2, alpha = 1) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.fillStyle = color2;
    c.beginPath();
    c.moveTo(...points[0]);
    points.slice(1).forEach((p) => c.lineTo(...p));
    c.closePath();
    c.fill();
  }
  sprite(image2, x, y, w, h, alpha = 1, angle = 0) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    c.drawImage(image2, -w / 2, -h / 2, w, h);
    c.restore();
  }
  textureQuad(image2, points, alpha = 1) {
    const c = this.ctx, [a, b, d, e] = points;
    const draw = (p0, p1, p2, origin, xAxis, yAxis) => {
      c.save();
      c.globalAlpha = alpha;
      c.beginPath();
      c.moveTo(...p0);
      c.lineTo(...p1);
      c.lineTo(...p2);
      c.closePath();
      c.clip();
      c.transform(xAxis[0], xAxis[1], yAxis[0], yAxis[1], origin[0], origin[1]);
      c.drawImage(image2, 0, 0, 1, 1);
      c.restore();
    };
    const delta = (u, v) => [u[0] - v[0], u[1] - v[1]];
    draw(a, b, d, a, delta(b, a), delta(d, b));
    draw(a, d, e, a, delta(d, e), delta(e, a));
  }
  label(text3, x, y, size2, color2) {
    const c = this.ctx;
    c.globalAlpha = 1;
    c.fillStyle = color2;
    c.font = `bold ${size2}px system-ui`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text3, x, y);
  }
  end() {
    this.ctx.globalAlpha = 1;
    this.ctx.textBaseline = "alphabetic";
  }
};
var ProjectedThreePainter = class {
  constructor(T, renderer) {
    this.T = T;
    this.renderer = renderer;
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(0, 1, 0, -1, 0.1, 10);
    this.camera.position.z = 2;
    this.pool = [];
    this.textures = /* @__PURE__ */ new Map();
    this.labels = /* @__PURE__ */ new Map();
    this.cursor = 0;
  }
  begin(w, h) {
    if (w !== this.w || h !== this.h) {
      this.renderer.setSize(w, h, false);
      this.camera.right = w;
      this.camera.bottom = -h;
      this.camera.updateProjectionMatrix();
      this.w = w;
      this.h = h;
    }
    this.cursor = 0;
  }
  paint(points, color2, alpha, map = null) {
    let m = this.pool[this.cursor++];
    const T = this.T;
    if (!m) {
      const g = new T.BufferGeometry();
      const pos2 = new T.BufferAttribute(new Float32Array(12), 3).setUsage(T.DynamicDrawUsage);
      g.setAttribute("position", pos2);
      g.setAttribute("uv", new T.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, depthTest: false }));
      m.frustumCulled = false;
      this.pool.push(m);
      this.scene.add(m);
    }
    m.visible = true;
    m.renderOrder = this.cursor;
    const mat = m.material;
    mat.color.set(color2);
    mat.opacity = alpha;
    if (mat.map !== map) {
      mat.map = map;
      mat.needsUpdate = true;
    }
    const pos = m.geometry.attributes.position;
    points.forEach(([x, y], i) => pos.setXYZ(i, x, -y, 0));
    pos.needsUpdate = true;
  }
  poly(points, color2, alpha = 1) {
    this.paint(points, color2, alpha);
  }
  texture(image2) {
    if (!this.textures.has(image2)) {
      const tx = new this.T.CanvasTexture(image2);
      tx.colorSpace = this.T.SRGBColorSpace;
      this.textures.set(image2, tx);
    }
    return this.textures.get(image2);
  }
  sprite(image2, x, y, w, h, alpha = 1, angle = 0) {
    const t = Math.cos(angle), s2 = Math.sin(angle);
    const points = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([dx, dy]) => [x + dx * t - dy * s2, y + dx * s2 + dy * t]);
    this.paint(points, 16777215, alpha, this.texture(image2));
  }
  textureQuad(image2, points, alpha = 1) {
    this.paint(points, 16777215, alpha, this.texture(image2));
  }
  label(text3, x, y, size2, color2) {
    if (!text3) return;
    const k = text3 + "|" + color2;
    let image2 = this.labels.get(k);
    if (!image2) {
      if (this.labels.size >= 32) {
        const oldest = this.labels.keys().next().value, old = this.labels.get(oldest);
        this.textures.get(old)?.dispose();
        this.textures.delete(old);
        this.labels.delete(oldest);
      }
      image2 = document.createElement("canvas");
      image2.width = 160;
      image2.height = 48;
      const ctx2 = image2.getContext("2d");
      ctx2.fillStyle = color2;
      ctx2.font = "bold 32px system-ui";
      ctx2.textBaseline = "middle";
      ctx2.textAlign = "center";
      ctx2.fillText(text3, 80, 24, 152);
      this.labels.set(k, image2);
    }
    const h = size2 / 32 * 48;
    this.sprite(image2, x, y, h * 160 / 48, h);
  }
  end() {
    for (let i = this.cursor; i < this.pool.length; i++) this.pool[i].visible = false;
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    for (const m of this.pool) {
      m.geometry.dispose();
      m.material.dispose();
    }
    for (const tx of this.textures.values()) tx.dispose();
  }
};
function installScrollProjection(stage, { host, direction, skin, visible: visible2 }) {
  const original = stage.draw.bind(stage), dispose = stage.dispose.bind(stage);
  let mode = normalizeScrollDirection2(direction), painter;
  stage.laneAt = (x, y, width, height) => playfieldLaneAt(x, y, width, height, mode);
  stage.setDirection = (value) => {
    const next = normalizeScrollDirection2(value);
    if (next !== mode) {
      mode = next;
      stage.w = null;
      if (painter instanceof ProjectedThreePainter) painter.w = null;
    }
    return mode;
  };
  stage.draw = (notes, time, lead, pressed, keys, active = []) => {
    if (mode === "down") return original(notes, time, lead, pressed, keys, active);
    const width = host.clientWidth || 400, height = host.clientHeight || 600;
    if (stage.canvas) {
      const d = Math.min(globalThis.devicePixelRatio || 1, 2), w = Math.round(width * d), h = Math.round(height * d);
      if (stage.canvas.width !== w || stage.canvas.height !== h) {
        stage.canvas.width = w;
        stage.canvas.height = h;
      }
      stage.ctx.setTransform(d, 0, 0, d, 0, 0);
      painter ??= new ProjectedCanvasPainter(stage.ctx);
    } else painter ??= new ProjectedThreePainter(stage.T, stage.r);
    drawProjectedField(painter, { width, height, direction: mode, notes, time, lead, pressed, keys, active, visible: visible2, skin: skin?.native ? null : skin, splashAlpha: stage.opacity?.bind(stage) });
  };
  stage.dispose = () => {
    painter?.dispose?.();
    dispose();
  };
  return stage;
}

// src/hold-render.js
function holdSpan(note, time, lead, receptor) {
  if (!Number.isFinite(note.end) || note.end <= note.t) return null;
  const active = note.state === 2;
  const head = active ? receptor : receptor - (note.t - time) * receptor / lead;
  const tail = receptor - (note.end - time) * receptor / lead;
  return { head, tail, active, top: Math.max(-1, tail), bottom: Math.max(-1, head) };
}
function paintHold(ctx2, span, x, width, color2) {
  if (!span) return;
  const { top, bottom, tail, active } = span, height = Math.max(0, bottom - top);
  ctx2.fillStyle = color2;
  ctx2.globalAlpha = active ? 0.82 : 0.48;
  ctx2.fillRect(x - width / 2, top, width, height);
  ctx2.globalAlpha = active ? 1 : 0.82;
  ctx2.fillRect(x - width * 0.12, top, width * 0.24, height);
  if (tail >= 0) ctx2.fillRect(x - width * 0.63, tail - 2, width * 1.26, 4);
  ctx2.globalAlpha = 1;
}
function placeHoldMeshes(pool, spans, makeMesh, place) {
  const count = spans.length;
  while (pool.length < count) pool.push([makeMesh(2.45), makeMesh(2.51), makeMesh(2.55)]);
  for (let i = 0; i < pool.length; i++) {
    const [body, spine, cap2] = pool[i], s2 = spans[i];
    body.visible = spine.visible = !!s2;
    cap2.visible = !!s2 && s2.tail >= 0;
    if (!s2) continue;
    const h = Math.max(0, s2.bottom - s2.top), y = (s2.top + s2.bottom) / 2;
    for (const [mesh, opacity] of [[body, s2.active ? 0.82 : 0.48], [spine, 0.8], [cap2, 0.95]]) {
      mesh.material.color.set(s2.color);
      mesh.material.transparent = true;
      mesh.material.depthWrite = false;
      mesh.material.opacity = opacity;
    }
    place(body, s2.x, y, s2.width, h);
    place(spine, s2.x, y, s2.width * 0.24, h);
    if (cap2.visible) place(cap2, s2.x, s2.tail, s2.width * 1.26, 4);
  }
}

// src/skin-hold-art.js
function paintHoldArt(ctx2, span, x, width, body, cap2) {
  const tile = body.height / body.width * width;
  let y = span.top;
  while (y < span.bottom) {
    const height = Math.min(tile, span.bottom - y);
    ctx2.drawImage(body, 0, 0, body.width, body.height * height / tile, x - width / 2, y, width, height);
    y += height;
  }
  if (span.tail >= 0) {
    const sw = width * 1.14, sh = cap2.height / cap2.width * sw;
    ctx2.drawImage(cap2, x - sw / 2, span.tail - sh / 2, sw, sh);
  }
}
function paintHoldArtMeshes(pool, bodies, makeMesh, place, sprite2, textures, three2) {
  while (pool.length < bodies.length) {
    const body = makeMesh(2.48), tail = makeMesh(2.55);
    body.geometry = body.geometry.clone();
    pool.push({ body, tail });
  }
  for (const [i, { body, tail }] of pool.entries()) {
    const s2 = bodies[i];
    body.visible = !!s2;
    tail.visible = !!s2 && s2.tail >= 0;
    if (!s2) continue;
    sprite2(body, s2.body);
    sprite2(tail, s2.cap);
    const texture = textures.get(s2.body), img = texture.image;
    if (texture.wrapT !== three2.RepeatWrapping) {
      texture.wrapT = three2.RepeatWrapping;
      texture.needsUpdate = true;
    }
    const height = Math.max(0, s2.bottom - s2.top), tile = s2.width * img.height / img.width;
    const top = 1 - (s2.top - s2.tail) / tile;
    const uv = body.geometry.attributes.uv, position = body.geometry.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setY(k, position.getY(k) > 0 ? top : top - height / tile);
    uv.needsUpdate = true;
    body.material.opacity = s2.active ? 1 : 0.82;
    place(body, s2.x, (s2.top + s2.bottom) / 2, s2.width, height);
    if (tail.visible) {
      const size2 = s2.width * 1.14, image2 = textures.get(s2.cap).image;
      place(tail, s2.x, s2.tail, size2, size2 * image2.height / image2.width);
    }
  }
}

// src/skin-render.js?v=exp5-2
var HIT2 = 0.82;
var LIFE = 0.18;
var Effects = class {
  constructor(skin, visible2) {
    this.skin = skin;
    this.visible = visible2;
    this.hits = [-Infinity, -Infinity, -Infinity, -Infinity];
  }
  onJudgments(events, t) {
    for (const e of events) if (e.judge !== "Miss") this.hits[e.lane] = t;
  }
  opacity(i, t) {
    return Math.max(0, Math.min(1, 1 - (t - this.hits[i]) / LIFE));
  }
};
var CanvasSkin = class extends Effects {
  constructor(host, skin, visible2) {
    super(skin, visible2);
    this.host = host;
    this.kind = "Canvas 2D \xB7 " + skin.name;
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-label", "Four lane rhythm highway");
    host.replaceChildren(this.canvas);
    this.ctx = this.canvas.getContext("2d");
  }
  draw(notes, t, lead, pressed, keys, active = []) {
    const w = this.host.clientWidth || 400, h = this.host.clientHeight || 600, d = Math.min(devicePixelRatio || 1, 2), c = this.ctx, lw = w / 4, y = h * HIT2, [nw, nh] = spriteSize(this.skin, lw), s2 = this.skin;
    if (this.canvas.width !== Math.round(w * d) || this.canvas.height !== Math.round(h * d)) {
      this.canvas.width = Math.round(w * d);
      this.canvas.height = Math.round(h * d);
    }
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    const draw = (id, x, yy, ww, hh) => c.drawImage(s2.sprites[id], x - ww / 2, yy - hh / 2, ww, hh);
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * lw;
      c.fillStyle = pressed[i] ? "#242039c4" : i % 2 ? "#10142799" : "#0b1020a8";
      c.fillRect(i * lw, 0, lw, h);
      c.fillStyle = s2.colors[i];
      c.globalAlpha = 0.5;
      c.fillRect(i * lw, 0, 1, h);
      c.globalAlpha = 1;
      draw(pressed[i] ? s2.pressed[i] : s2.idle[i], x, y, nw, nh);
      c.fillStyle = "#cbd7f3";
      c.font = "bold 17px system-ui";
      c.textAlign = "center";
      c.fillText(keys[i], x, y + nh / 2 + 20);
    }
    c.fillStyle = "#afb9d0";
    c.globalAlpha = 0.5;
    c.fillRect(0, y, w, 1);
    c.globalAlpha = 1;
    const list = this.visible(notes, t, lead, active);
    for (const n of list) {
      const span = holdSpan(n, t, lead, y), x = (n.lane + 0.5) * lw;
      if (span && s2.hold) {
        c.globalAlpha = span.active ? 1 : 0.82;
        paintHoldArt(c, span, x, nw * 0.53, s2.sprites[s2.hold.body[n.lane]], s2.sprites[s2.hold.tail[n.lane]]);
        c.globalAlpha = 1;
      } else paintHold(c, span, x, nw * 0.42, s2.colors[n.lane]);
    }
    for (const n of list) draw(n.end && s2.hold ? s2.hold.head[n.lane] : s2.tap[n.lane], (n.lane + 0.5) * lw, n.state === 2 ? y : y - (n.t - t) * y / lead, nw, nh);
    for (let i = 0; i < 4; i++) {
      c.globalAlpha = this.opacity(i, t);
      if (c.globalAlpha > 0) draw(s2.splash[i], (i + 0.5) * lw, y, nw * 1.35, nh * 1.35);
    }
    c.globalAlpha = 1;
  }
  dispose() {
    this.canvas.remove();
  }
};
var ThreeSkin = class extends Effects {
  constructor(host, T, skin, visible2) {
    super(skin, visible2);
    this.host = host;
    this.kind = "Three.js WebGL \xB7 " + skin.name;
    this.T = T;
    this.r = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.r.setClearColor(0, 0);
    this.r.outputColorSpace = T.SRGBColorSpace;
    host.replaceChildren(this.r.domElement);
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(0, 1, 0, -1, 0.1, 100);
    this.camera.position.z = 10;
    this.geo = new T.PlaneGeometry(1, 1);
    this.textures = /* @__PURE__ */ new Map();
    for (const [id, c] of Object.entries(skin.sprites)) {
      const tx = new T.CanvasTexture(c);
      tx.colorSpace = T.SRGBColorSpace;
      this.textures.set(id, tx);
    }
    this.pool = [];
    this.holdPool = [];
    this.artPool = [];
    this.labels = [];
    this.lanes = [];
    this.receptors = [];
    this.splashes = [];
    this.lines = [];
    for (let i = 0; i < 4; i++) {
      this.lanes.push(this.mesh(725024, 0, true));
      this.lines.push(this.mesh(skin.colors[i], 1));
      this.receptors.push(this.mesh(16777215, 2, true));
      this.splashes.push(this.mesh(16777215, 5, true));
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 64;
      const tx = new T.CanvasTexture(c);
      const m = this.mesh(16777215, 3, true);
      m.material.map = tx;
      this.labels.push({ c, tx, m, key: "" });
    }
    this.line = this.mesh(6648714, 1.1);
  }
  mesh(color2, z, transparent = false) {
    const m = new this.T.Mesh(this.geo, new this.T.MeshBasicMaterial({ color: color2, transparent, depthWrite: !transparent }));
    m.position.z = z;
    m.renderOrder = z;
    this.scene.add(m);
    return m;
  }
  place(m, x, y, w, h) {
    m.position.x = x;
    m.position.y = -y;
    m.scale.set(w, h, 1);
  }
  sprite(m, id) {
    const tx = this.textures.get(id);
    if (m.material.map !== tx) {
      m.material.map = tx;
      m.material.needsUpdate = true;
    }
  }
  draw(notes, t, lead, pressed, keys, active = []) {
    const w = this.host.clientWidth || 400, h = this.host.clientHeight || 600;
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      this.r.setSize(w, h, false);
      this.camera.right = w;
      this.camera.bottom = -h;
      this.camera.updateProjectionMatrix();
    }
    const lw = w / 4, y = h * HIT2, [nw, nh] = spriteSize(this.skin, lw), s2 = this.skin;
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * lw;
      this.place(this.lanes[i], x, h / 2, lw, h);
      this.lanes[i].material.color.set(pressed[i] ? 2367545 : i % 2 ? 1053735 : 725024);
      this.lanes[i].material.opacity = pressed[i] ? 0.77 : i % 2 ? 0.6 : 0.66;
      this.place(this.lines[i], i * lw, h / 2, 1, h);
      this.sprite(this.receptors[i], pressed[i] ? s2.pressed[i] : s2.idle[i]);
      this.place(this.receptors[i], x, y, nw, nh);
      const l = this.labels[i];
      if (l.key !== keys[i]) {
        const c = l.c.getContext("2d");
        c.clearRect(0, 0, 128, 64);
        c.fillStyle = "#cbd7f3";
        c.font = "bold 40px sans-serif";
        c.textAlign = "center";
        c.fillText(keys[i], 64, 46);
        l.key = keys[i];
        l.tx.needsUpdate = true;
      }
      this.place(l.m, x, y + nh / 2 + 15, 64, 32);
      const fx = this.splashes[i];
      fx.material.opacity = this.opacity(i, t);
      fx.visible = fx.material.opacity > 0;
      this.sprite(fx, s2.splash[i]);
      this.place(fx, x, y, nw * 1.35, nh * 1.35);
    }
    this.place(this.line, w / 2, y, w, 1);
    const v = this.visible(notes, t, lead, active);
    const bodies = v.flatMap((n) => {
      const span = holdSpan(n, t, lead, y);
      return span ? [{ ...span, x: (n.lane + 0.5) * lw, width: nw * (s2.hold?.body?.length ? 0.53 : 0.42), color: s2.colors[n.lane], body: s2.hold?.body[n.lane], cap: s2.hold?.tail[n.lane] }] : [];
    });
    if (s2.hold) paintHoldArtMeshes(this.artPool, bodies, (z) => this.mesh(16777215, z, true), this.place.bind(this), this.sprite.bind(this), this.textures, this.T);
    else placeHoldMeshes(this.holdPool, bodies, (z) => this.mesh(16777215, z, true), this.place.bind(this));
    while (this.pool.length < v.length) this.pool.push(this.mesh(16777215, 4, true));
    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      m.visible = i < v.length;
      if (!m.visible) continue;
      const n = v[i];
      this.sprite(m, n.end && s2.hold ? s2.hold.head[n.lane] : s2.tap[n.lane]);
      this.place(m, (n.lane + 0.5) * lw, n.state === 2 ? y : y - (n.t - t) * y / lead, nw, nh);
    }
    this.r.render(this.scene, this.camera);
  }
  dispose() {
    for (const { body } of this.artPool) body.geometry.dispose();
    for (const tx of this.textures.values()) tx.dispose();
    for (const l of this.labels) l.tx.dispose();
    this.scene.traverse((x) => x.material?.dispose());
    this.geo.dispose();
    this.r.dispose();
    this.r.domElement.remove();
  }
};
function createSkinnedStage(host, T, skin, visible2) {
  if (T) try {
    return new ThreeSkin(host, T, skin, visible2);
  } catch (e) {
    console.warn("Skin WebGL unavailable", e);
  }
  return new CanvasSkin(host, skin, visible2);
}

// src/render.js?v=exp5-2
var COLORS4 = ["#77ddf7", "#a59bff", "#a59bff", "#77ddf7"];
var RECEPTOR = 0.82;
var three = null;
var rendererName = "Canvas fallback";
async function loadThree() {
  for (const url of ["../node_modules/three/build/three.module.js", "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js"]) {
    try {
      three = await import(url);
      rendererName = "Three.js ready";
      return three;
    } catch {
    }
  }
  return null;
}
function visible(notes, t, lead, active = []) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const m = lo + hi >> 1;
    if (notes[m].t < t - 0.18) lo = m + 1;
    else hi = m;
  }
  const out = active.filter((n) => n && n.state === 2);
  for (let i = lo; i < notes.length && notes[i].t <= t + lead; i++) {
    if (!notes[i].state) out.push(notes[i]);
  }
  return out;
}
var CanvasStage = class {
  constructor(host) {
    this.kind = "Canvas 2D fallback";
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-label", "Four lane rhythm highway");
    host.replaceChildren(this.canvas);
    this.ctx = this.canvas.getContext("2d");
    this.host = host;
    this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2), w = this.host.clientWidth || 400, h = this.host.clientHeight || 600;
    this.w = w;
    this.h = h;
    if (this.canvas.width !== Math.round(w * d) || this.canvas.height !== Math.round(h * d)) {
      this.canvas.width = Math.round(w * d);
      this.canvas.height = Math.round(h * d);
    }
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  draw(notes, t, lead, pressed, keys, active = []) {
    this.resize();
    const { ctx: c, w, h } = this, lw = w / 4, y = h * RECEPTOR;
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = pressed[i] ? "#303b59c4" : i % 2 ? "#151d2b99" : "#101724a8";
      c.fillRect(i * lw, 0, lw, h);
      c.fillStyle = "#344052";
      c.fillRect(i * lw, 0, 1, h);
      c.strokeStyle = COLORS4[i];
      c.lineWidth = 2;
      c.strokeRect(i * lw + 8, y - 10, lw - 16, 20);
      c.fillStyle = pressed[i] ? COLORS4[i] : "#26354b";
      c.fillRect(i * lw + 8, y - 9, lw - 16, 18);
      c.fillStyle = "#aab8cf";
      c.font = "bold 17px system-ui";
      c.textAlign = "center";
      c.fillText(keys[i], (i + 0.5) * lw, y + 42);
    }
    c.fillStyle = "#8598b5";
    c.fillRect(0, y - 1, w, 1);
    const list = visible(notes, t, lead, active);
    for (const n of list) paintHold(c, holdSpan(n, t, lead, y), (n.lane + 0.5) * lw, lw * 0.36, COLORS4[n.lane]);
    for (const n of list) {
      const ny = n.state === 2 ? y : y - (n.t - t) * y / lead, x = n.lane * lw + 8;
      c.fillStyle = COLORS4[n.lane];
      c.shadowColor = COLORS4[n.lane];
      c.shadowBlur = 8;
      c.fillRect(x, ny - 7, lw - 16, 14);
      c.shadowBlur = 0;
      c.fillStyle = "#fff9";
      c.fillRect(x, ny - 7, lw - 16, 2);
    }
  }
  dispose() {
    this.canvas.remove();
  }
};
var ThreeStage = class {
  constructor(host, T) {
    this.kind = "Three.js WebGL";
    this.host = host;
    this.T = T;
    this.r = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.r.setClearColor(0, 0);
    this.r.outputColorSpace = T.SRGBColorSpace;
    host.replaceChildren(this.r.domElement);
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-2, 2, 1, -1, 0.1, 100);
    this.camera.position.z = 10;
    this.geo = new T.PlaneGeometry(1, 1);
    this.pool = [];
    this.holdPool = [];
    this.lanes = [];
    this.receptors = [];
    this.labels = [];
    this.lines = [];
    for (let i = 0; i < 4; i++) {
      this.lanes.push(this.mesh(i % 2 ? 1383723 : 1054500, 0));
      Object.assign(this.lanes[i].material, { transparent: true, depthWrite: false, opacity: i % 2 ? 0.6 : 0.66 });
      this.lines.push(this.mesh(3424338, 1));
      this.receptors.push(this.mesh(COLORS4[i], 2));
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 64;
      const tx = new T.CanvasTexture(c);
      const m = new T.Mesh(this.geo, new T.MeshBasicMaterial({ map: tx, transparent: true }));
      m.position.z = 3;
      this.scene.add(m);
      this.labels.push({ c, tx, m, key: "" });
    }
    this.line = this.mesh(8755381, 1.1);
    this.resize();
  }
  mesh(color2, z) {
    const m = new this.T.Mesh(this.geo, new this.T.MeshBasicMaterial({ color: color2 }));
    m.position.z = z;
    this.scene.add(m);
    return m;
  }
  resize() {
    const w = this.host.clientWidth || 400, h = this.host.clientHeight || 600;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.r.setSize(w, h, false);
    this.camera.left = 0;
    this.camera.right = w;
    this.camera.top = 0;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
  }
  place(m, x, y, w, h) {
    m.position.x = x;
    m.position.y = -y;
    m.scale.set(w, h, 1);
  }
  draw(notes, t, lead, pressed, keys, active = []) {
    this.resize();
    const { w, h } = this, lw = w / 4, y = h * RECEPTOR;
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * lw;
      this.place(this.lanes[i], x, h / 2, lw, h);
      this.lanes[i].material.color.set(pressed[i] ? 3160921 : i % 2 ? 1383723 : 1054500);
      this.lanes[i].material.opacity = pressed[i] ? 0.77 : i % 2 ? 0.6 : 0.66;
      this.place(this.lines[i], i * lw, h / 2, 1, h);
      this.place(this.receptors[i], x, y, lw - 16, 20);
      this.receptors[i].material.color.set(pressed[i] ? COLORS4[i] : 3491682);
      const l = this.labels[i];
      if (l.key !== keys[i]) {
        const c = l.c.getContext("2d");
        c.clearRect(0, 0, 128, 64);
        c.fillStyle = "#aab8cf";
        c.font = "bold 40px sans-serif";
        c.textAlign = "center";
        c.fillText(keys[i], 64, 46);
        l.key = keys[i];
        l.tx.needsUpdate = true;
      }
      this.place(l.m, x, y + 34, 64, 32);
    }
    this.place(this.line, w / 2, y, w, 1);
    const v = visible(notes, t, lead, active);
    const bodies = v.flatMap((n) => {
      const span = holdSpan(n, t, lead, y);
      return span ? [{ ...span, x: (n.lane + 0.5) * lw, width: lw * 0.36, color: COLORS4[n.lane] }] : [];
    });
    placeHoldMeshes(this.holdPool, bodies, (z) => this.mesh(16777215, z), this.place.bind(this));
    while (this.pool.length < v.length) this.pool.push(this.mesh(16777215, 4));
    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      m.visible = i < v.length;
      if (!m.visible) continue;
      const n = v[i];
      m.material.color.set(COLORS4[n.lane]);
      this.place(m, (n.lane + 0.5) * lw, n.state === 2 ? y : y - (n.t - t) * y / lead, lw - 16, 14);
    }
    this.r.render(this.scene, this.camera);
  }
  dispose() {
    for (const l of this.labels) l.tx.dispose();
    this.scene.traverse((x) => x.material?.dispose());
    this.geo.dispose();
    this.r.dispose();
    this.r.domElement.remove();
  }
};
function createStage(host, skin, renderer = "auto", direction = "down") {
  const available2 = renderer === "canvas" ? null : three;
  let stage;
  if (skin && !skin.native) stage = createSkinnedStage(host, available2, skin, visible);
  else if (available2) {
    try {
      stage = new ThreeStage(host, available2);
    } catch (e) {
      console.warn("WebGL unavailable:", e);
    }
  }
  return installScrollProjection(stage ?? new CanvasStage(host), { host, skin, direction, visible });
}

// src/bindings.js
var DEFAULT_KEYS = ["KeyD", "KeyF", "KeyJ", "KeyK"];
var DEFAULT_ALT_KEYS = [null, null, null, null];
var isBindableKey = (key) => typeof key === "string" && /^(Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Up|Down))$/.test(key);
function normalizeKeyBindings(primary, alternate) {
  const keys = Array.isArray(primary) && primary.length === 4 && primary.every(isBindableKey) && new Set(primary).size === 4 ? [...primary] : [...DEFAULT_KEYS];
  const used = new Set(keys);
  const altKeys = DEFAULT_ALT_KEYS.map((_, i) => {
    const key = alternate?.[i];
    if (!isBindableKey(key) || used.has(key)) return null;
    used.add(key);
    return key;
  });
  return { keys, altKeys };
}
function findBoundLane(bindings2, key) {
  if (!isBindableKey(key)) return -1;
  const primary = bindings2.keys.indexOf(key);
  return primary === -1 ? bindings2.altKeys?.indexOf(key) ?? -1 : primary;
}
function bindingIsTaken({ keys, altKeys }, key, lane, slot) {
  return keys.some((k, i) => k === key && (slot !== 0 || i !== lane)) || altKeys.some((k, i) => k === key && (slot !== 1 || i !== lane));
}
function keyLabel(key) {
  return { ArrowLeft: "\u2190", ArrowRight: "\u2192", ArrowUp: "\u2191", ArrowDown: "\u2193" }[key] ?? key?.replace(/^Key|^Digit/, "") ?? "";
}

// src/store.js
var DEFAULT_SETTINGS = Object.freeze({ nickname: "", speed: 1.55, offset: 0, volume: 0.8, previewVolume: 0.6, previewAutoplay: true, skinId: "arrow-neon", hudId: "arrow-neon", inputOverlay: false, autoRecordRuns: false, hallway: "full", direction: "down", playfieldPosition: CENTER_PLAYFIELD, renderer: "auto", countdown: 3, menuTheme: "calm", soundFx: DEFAULT_SOUND_FX });
var KEY = "pulse-four-v1";
var state = { settings: { ...DEFAULT_SETTINGS, keys: [...DEFAULT_KEYS] }, scores: {}, cleared: [], leaderboardExp58: {}, campaignExp58: { cleared: [], medals: {} } };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) state = { ...state, ...saved, settings: { ...state.settings, ...saved.settings, hudId: saved.settings?.hudId ?? saved.settings?.skinId ?? DEFAULT_SETTINGS.hudId } };
} catch {
}
var s = state.settings;
s.nickname = normalizeNickname(s.nickname);
for (const [key, min, max] of [["speed", 0.5, 3], ["offset", -250, 250], ["volume", 0, 1], ["previewVolume", 0, 1]]) {
  if (typeof s[key] !== "number" || !Number.isFinite(s[key])) s[key] = DEFAULT_SETTINGS[key];
  else s[key] = Math.max(min, Math.min(max, s[key]));
}
if (typeof s.previewAutoplay !== "boolean") s.previewAutoplay = DEFAULT_SETTINGS.previewAutoplay;
if (typeof s.inputOverlay !== "boolean") s.inputOverlay = false;
s.autoRecordRuns = s.autoRecordRuns === true;
s.menuTheme = s.menuTheme === "vivid" ? "vivid" : "calm";
s.soundFx = normalizeSoundFx(s.soundFx);
s.direction = normalizeScrollDirection(s.direction);
s.playfieldPosition = normalizePlayfieldPosition(s.playfieldPosition);
for (const [key, allowed] of [["hallway", ["full", "dim", "off"]], ["renderer", ["auto", "canvas"]], ["countdown", [1, 3, 5]]]) {
  if (!allowed.includes(s[key])) s[key] = DEFAULT_SETTINGS[key];
}
Object.assign(state.settings, normalizeKeyBindings(s.keys, s.altKeys));
state.settings.hudLayout = normalizeHudLayout(s.hudLayout);
state.settings.hudVisibility = normalizeHudVisibility(s.hudVisibility);
var store = state;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
function scoreKey(id, diff2) {
  return `${id}/${diff2}`;
}
function getSeasonScores(id, diff2) {
  return state.leaderboardExp58[scoreKey(id, diff2)] || [];
}
function recordSeason(id, diff2, result) {
  const key = scoreKey(id, diff2);
  state.leaderboardExp58[key] = [...getSeasonScores(id, diff2), { ...result, date: result.date ?? (/* @__PURE__ */ new Date()).toISOString() }].sort((a, b) => b.score - a.score || b.accuracy - a.accuracy).slice(0, 10);
  save();
}

// src/campaign.js
var campaignUnlocked = (track, completed) => (track.requires || []).every((id) => completed.includes(id));
function campaignGoals(chart) {
  const holds = chart.notes.filter((n) => n.end > n.t).length;
  return [
    { id: "precision", title: "Precision", detail: "Finish at 95% accuracy", target: 95 },
    { id: "combo", title: "Flow", detail: "Combo 70% of the chart", target: Math.max(1, Math.ceil(chart.notes.length * 0.7)) },
    ...holds ? [{ id: "holds", title: "Long-note control", detail: "Complete 90% of holds", target: Math.ceil(holds * 0.9) }] : []
  ];
}
function earnedCampaignGoals(chart, result) {
  const values = { precision: result.accuracy, combo: result.maxCombo, holds: result.completedHolds };
  return campaignGoals(chart).filter((goal) => values[goal.id] >= goal.target).map((goal) => goal.id);
}
function commitCampaignRun(progress, id, difficulty, chart, result) {
  const key = id + "/" + difficulty, prior = new Set(progress.medals[key] || []);
  const earned = earnedCampaignGoals(chart, result);
  const newMedals = earned.filter((goal) => !prior.has(goal));
  progress.medals[key] = [...prior, ...newMedals];
  const cleared = result.accuracy >= 75 && !progress.cleared.includes(id);
  if (cleared) progress.cleared.push(id);
  return { cleared, newMedals };
}

// src/song-preview.js
function setupSongPreview({ element, decode: decode2, getContext, preferences, available: available2, format: format2 }) {
  const toggle = element.querySelector("#previewToggle"), seek = element.querySelector("#previewSeek");
  const label2 = element.querySelector("#previewTime"), notice = element.querySelector("#previewStatus");
  let shownLabel = "";
  let selected2 = null, clock = null, request2 = 0, pending = false, frame2 = 0, problem = "";
  const stopFrame = () => {
    cancelAnimationFrame(frame2);
    frame2 = 0;
  };
  const show = () => {
    const ready = available2() && selected2;
    const duration = clock?.buffer.duration ?? selected2?.charts?.normal.duration ?? 0;
    const time = Math.max(0, Math.min(duration, clock?.now() ?? 0));
    const playing = clock?.playing === true;
    element.hidden = !ready;
    seek.disabled = !clock || !ready;
    seek.max = String(duration);
    seek.value = String(time);
    seek.setAttribute("aria-valuetext", `${format2(time)} of ${format2(duration)}`);
    toggle.disabled = !ready;
    const action = pending ? "cancel" : playing ? "pause" : "play";
    const next = pending ? "Cancel preview" : playing ? "Pause preview" : time > 0 && time < duration ? "Resume preview" : "Play preview";
    if (next !== shownLabel) {
      shownLabel = next;
      toggle.dataset.previewAction = action;
      toggle.querySelector(".preview-glyph").textContent = action === "cancel" ? "\xD7" : action === "pause" ? "\u2161" : "\u25B6";
      toggle.setAttribute("aria-label", next);
      toggle.title = next;
    }
    element.style.setProperty("--preview-progress", duration > 0 ? `${time / duration * 100}%` : "0%");
    label2.textContent = `${format2(time)} / ${format2(duration)}`;
    notice.textContent = problem || (pending ? "Loading preview\u2026" : "");
  };
  const tick = () => {
    frame2 = 0;
    if (!clock?.playing) return;
    if (clock.now() >= clock.buffer.duration) {
      clock.pause();
      clock.position = clock.buffer.duration;
      show();
      return;
    }
    show();
    frame2 = requestAnimationFrame(tick);
  };
  const release2 = () => {
    request2++;
    pending = false;
    stopFrame();
    clock?.dispose();
    clock = null;
    problem = "";
    show();
  };
  const pause2 = () => {
    request2++;
    pending = false;
    stopFrame();
    clock?.pause();
    show();
  };
  const play = async () => {
    if (!available2() || !selected2 || pending || clock?.playing) return;
    const target = selected2, current = ++request2;
    pending = true;
    problem = "";
    show();
    try {
      if (!clock) {
        const buffer = await decode2(target);
        if (request2 !== current || selected2 !== target || !available2()) return;
        clock = new AudioClock(getContext(), buffer, preferences().previewVolume);
      } else {
        await getContext().resume();
        if (request2 !== current || selected2 !== target || !available2()) return;
      }
      clock.gain.gain.value = preferences().previewVolume;
      clock.start(clock.position >= clock.buffer.duration ? 0 : clock.position);
      stopFrame();
      frame2 = requestAnimationFrame(tick);
    } catch {
      if (request2 === current) problem = "Preview unavailable. Try again.";
    } finally {
      if (request2 === current) {
        pending = false;
        show();
      }
    }
  };
  toggle.addEventListener("click", () => pending || clock?.playing ? pause2() : void play());
  seek.addEventListener("input", () => {
    if (!clock) return;
    const duration = clock.buffer.duration, value = Number(seek.value);
    const position = value > 0 && duration - value < Number(seek.step) - 1e-8 ? duration : Math.min(duration, value);
    if (position === clock.buffer.duration) {
      pause2();
      clock.position = position;
    } else if (clock.playing) clock.start(position);
    else clock.position = position;
    show();
  });
  return {
    select(track, { gesture = false } = {}) {
      if (track !== selected2) {
        selected2 = track;
        release2();
      }
      if (gesture && preferences().previewAutoplay && !clock && !pending) void play();
      else show();
    },
    pause: pause2,
    release: release2,
    refresh() {
      if (clock) clock.gain.gain.value = preferences().previewVolume;
      show();
    }
  };
}

// src/engine-modes.js
var DEFAULT_CHART_MODE = "audited";
var CHART_MODES = Object.freeze({
  audited: Object.freeze({ version: "pulse-four-audited-holds-55", label: "Stable \xB7 Full", holds: true, description: "Taps and long notes" }),
  layered: Object.freeze({ version: "pulse-four-layered-holds-568", label: "Experimental \xB7 Layered holds", holds: true, description: "Extra sustained layers, spaced for each difficulty" }),
  exp3: Object.freeze({ version: "pulse-four-transient-3", label: "Beta \xB7 Tap only", holds: false, description: "Taps, no long notes" })
});
function chartMode(value) {
  return Object.hasOwn(CHART_MODES, value) ? value : DEFAULT_CHART_MODE;
}
function chartTitle(base2, version) {
  const suffix = version === CHART_MODES.exp3.version ? " \xB7 Tap only" : version === CHART_MODES.layered.version ? " \xB7 Experimental holds v3" : "";
  return suffix && !base2.endsWith(suffix) ? base2 + suffix : base2;
}
function legacyChartTitle(title2, version) {
  if (version === CHART_MODES.exp3.version) return chartTitle(title2.replace(/ · Beta · Tap only$/, ""), version);
  if (version === CHART_MODES.audited.version) return title2.replace(/ · (?:Stable · Full|Full(?: \(guide\))?)$/, "");
  return title2;
}

// src/local-library.js
var scope = new URL("../", import.meta.url).pathname;
var DATABASE2 = "pulse-four-library-v1:" + scope;
var TABLE = "songs";
var connection2;
function database2() {
  if (!connection2) connection2 = new Promise((resolve, reject) => {
    const request2 = indexedDB.open(DATABASE2, 1);
    request2.onupgradeneeded = () => {
      request2.result.createObjectStore(TABLE, { keyPath: "id" });
    };
    request2.onsuccess = () => {
      const db = request2.result;
      db.onversionchange = () => {
        db.close();
        connection2 = null;
      };
      resolve(db);
    };
    request2.onerror = () => reject(request2.error);
    request2.onblocked = () => reject(new Error("Close other PulseFour tabs and retry."));
  }).catch((e) => {
    connection2 = null;
    throw e;
  });
  return connection2;
}
async function query(mode, operation) {
  const db = await database2();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, mode), request2 = operation(tx.objectStore(TABLE));
    tx.oncomplete = () => resolve(request2.result);
    tx.onabort = () => reject(tx.error ?? request2.error ?? new Error("Local storage transaction aborted."));
  });
}
function updateSong(id, patch, { create = false } = {}) {
  return database2().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, "readwrite"), store2 = tx.objectStore(TABLE), read = store2.get(id);
    let writeError;
    read.onsuccess = () => {
      if (!read.result && !create) {
        tx.abort();
        return;
      }
      try {
        store2.put({ ...read.result, ...patch, id });
      } catch (e) {
        writeError = e;
        tx.abort();
      }
    };
    tx.oncomplete = resolve;
    tx.onabort = () => reject(writeError ?? tx.error ?? Error("Local song no longer exists."));
  }));
}
function saveSong({ id, title: title2, color: color2, charts, embeddedArtwork, source, sourceArtwork, artworkOverride, subtitle, osuDifficulties, chartNames }, file) {
  return updateSong(id, {
    title: title2,
    color: color2,
    charts,
    file,
    embeddedArtwork,
    source: source === "youtube" || source === "link" || source === "studio" || source === "osu" || source === "native" ? source : "file",
    artScanned: true,
    addedAt: Date.now(),
    ...source === "osu" || source === "native" ? { subtitle, osuDifficulties, chartNames } : {},
    ...sourceArtwork === void 0 ? {} : { sourceArtwork },
    ...artworkOverride === void 0 ? {} : { artworkOverride }
  }, { create: true });
}
var saveSongArtwork = (id, patch) => updateSong(id, patch);
async function removeSongs(ids2) {
  if (!ids2.length) return;
  const db = await database2();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, "readwrite"), store2 = tx.objectStore(TABLE);
    for (const id of new Set(ids2)) store2.delete(id);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? new Error("Local removal was aborted."));
  });
}
var readSong = async (id) => (await query("readonly", (store2) => store2.get(id)))?.file;
var readLibrary = async () => {
  const records = await query("readonly", (store2) => store2.getAll());
  const playable = (entry) => typeof entry?.id === "string" && entry.file instanceof Blob && ["easy", "normal", "hard", "expert"].every((level) => Array.isArray(entry.charts?.[level]?.notes));
  return records.filter(playable).sort((a, b) => a.addedAt - b.addedAt).map(({ id, title: title2, file, color: color2, charts, source, sourceArtwork, artworkOverride, embeddedArtwork, artScanned, subtitle, osuDifficulties, chartNames }) => {
    const version = charts?.normal?.version;
    const name = typeof file?.name === "string" ? file.name.replace(/\.[^.]+$/, "") : "";
    const displayTitle = (source === "studio" || source === "osu" || source === "native") && title2 ? title2 : name ? chartTitle(name, version) : legacyChartTitle(typeof title2 === "string" ? title2 : "Imported song", version);
    return { id, title: displayTitle, color: color2, charts, source, sourceArtwork, artworkOverride, embeddedArtwork, artScanned, subtitle, osuDifficulties, chartNames, official: false, persisted: true };
  });
};

// src/osu-beatmap-export.js
var diffNames = { easy: "Easy", normal: "Normal", hard: "Hard", expert: "Expert" };
var columns = [64, 192, 320, 448];
var utf83 = new TextEncoder();
var limit2 = 96 * 1024 * 1024;
var text2 = (value, fallback) => String(value ?? "").replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/gu, " ").trim().slice(0, 100) || fallback;
var nameForZip2 = (value) => text2(value, "PulseFour 4K").replace(/[<>:"/\\|?*]/g, "-").replace(/^[. ]+|[. ]+$/g, "") || "PulseFour 4K";
var ms = (t) => Math.round(t * 1e3);
function detectOsuAudioType(bytes2) {
  const match = (offset, words) => offset + words.length <= bytes2.length && [...words].every((c, i) => bytes2[offset + i] === c.charCodeAt(0));
  if (match(0, "OggS")) {
    const segments = bytes2[26];
    const start2 = 27 + segments;
    if (Number.isFinite(start2) && bytes2[start2] === 1 && match(start2 + 1, "vorbis")) return "ogg";
    return null;
  }
  if (match(0, "ID3")) return "mp3";
  if (bytes2[0] === 255 && (bytes2[1] & 224) === 224 && (bytes2[1] & 6) === 2 && (bytes2[2] & 240) !== 240 && (bytes2[2] & 12) !== 12) return "mp3";
  return null;
}
function serializeManiaDifficulty({ chart, difficulty, audioName, title: title2, artist, creator }) {
  if (!Object.hasOwn(diffNames, difficulty) || !/^audio\.(ogg|mp3)$/.test(audioName)) throw Error("Invalid beatmap export options.");
  if (!Array.isArray(chart?.notes) || !chart.notes.length) throw Error(`No notes for ${diffNames[difficulty]}.`);
  const bpm = Number.isFinite(chart.bpm) && chart.bpm > 0 ? chart.bpm : 120;
  const sourceTitle = text2(title2, "Untitled"), sourceArtist = text2(artist, "Unknown Artist"), mapper = text2(creator, "PulseFour");
  const rows = [
    "osu file format v14",
    "",
    "[General]",
    `AudioFilename: ${audioName}`,
    "AudioLeadIn: 0",
    "PreviewTime: -1",
    "Countdown: 0",
    "SampleSet: Normal",
    "Mode: 3",
    "StackLeniency: 0.7",
    "",
    "[Metadata]",
    `Title:${sourceTitle}`,
    `TitleUnicode:${sourceTitle}`,
    `Artist:${sourceArtist}`,
    `ArtistUnicode:${sourceArtist}`,
    `Creator:${mapper}`,
    `Version:${diffNames[difficulty]}`,
    "Tags:pulsefour generated 4k",
    "BeatmapID:0",
    "BeatmapSetID:-1",
    "",
    "[Difficulty]",
    "HPDrainRate:5",
    "CircleSize:4",
    "OverallDifficulty:7",
    "ApproachRate:5",
    "SliderMultiplier:1.4",
    "SliderTickRate:1",
    "",
    "[TimingPoints]",
    `0,${(6e4 / bpm).toFixed(8)},4,1,0,50,1,0`,
    "",
    "[HitObjects]"
  ];
  const notes = chart.notes.map((note) => {
    if (!Number.isFinite(note.t) || note.t < 0 || !Number.isInteger(note.lane) || note.lane < 0 || note.lane >= 4) throw Error("A chart note has an invalid time or lane.");
    const held = note.end != null;
    if (held && (!Number.isFinite(note.end) || ms(note.end) <= ms(note.t))) throw Error("A hold has an invalid end time.");
    return { lane: note.lane, t: ms(note.t), end: held ? ms(note.end) : null };
  }).sort((a, b) => a.t - b.t || a.lane - b.lane);
  const lastHead = [-1, -1, -1, -1], lastTail = [-1, -1, -1, -1];
  for (const n of notes) {
    if (n.t <= lastHead[n.lane] || n.t < lastTail[n.lane]) throw Error("Two notes overlap on a lane after millisecond rounding.");
    lastHead[n.lane] = n.t;
    lastTail[n.lane] = n.end ?? n.t;
    rows.push(n.end == null ? `${columns[n.lane]},192,${n.t},1,0,0:0:0:0:` : `${columns[n.lane]},192,${n.t},128,0,${n.end}:0:0:0:0:`);
  }
  return rows.join("\r\n") + "\r\n";
}
function createOsuArchive({ charts, audio, type, title: title2, artist, creator }) {
  if (!["mp3", "ogg"].includes(type) || !(audio instanceof Uint8Array) || detectOsuAudioType(audio) !== type)
    throw Error("The beatmap needs a valid MP3 or Ogg Vorbis file.");
  const audioName = "audio." + type;
  const entries2 = [[audioName, audio]];
  for (const [difficulty, label2] of Object.entries(diffNames)) {
    if (!charts?.[difficulty]?.notes?.length) continue;
    entries2.push([`PulseFour-${label2}.osu`, utf83.encode(serializeManiaDifficulty({ chart: charts[difficulty], difficulty, audioName, title: title2, artist, creator }))]);
  }
  if (entries2.length < 2) throw Error("This song does not have any notes to export.");
  return { filename: nameForZip2(title2) + ".osz", count: entries2.length - 1, bytes: storeZip(entries2, { maxBytes: limit2, label: "beatmap" }) };
}

// src/osu-audio.js
async function encodeVorbis(buffer) {
  const rate = Math.max(8e3, Math.min(48e3, buffer.sampleRate));
  const channels = Math.min(2, buffer.numberOfChannels);
  let pcm = buffer;
  if (rate !== buffer.sampleRate || buffer.numberOfChannels > 2) {
    const offline = new OfflineAudioContext(channels, Math.ceil(buffer.duration * rate), rate);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start();
    pcm = await offline.startRendering();
  }
  const worker = new Worker(new URL("../assets/vendor/vorbis/worker.js?v=510", import.meta.url), { type: "module" });
  try {
    const ask = (data, transfer = []) => new Promise((resolve, reject) => {
      worker.onmessage = (e) => e.data?.error ? reject(Error(e.data.error)) : resolve(e.data);
      worker.onerror = () => reject(Error("The local Vorbis encoder could not start."));
      worker.postMessage(data, transfer);
    });
    await ask({ kind: "init", rate, channels });
    const step = 65536;
    for (let offset = 0; offset < pcm.length; offset += step) {
      const parts = Array.from({ length: channels }, (_, i) => pcm.getChannelData(i).slice(offset, offset + step));
      await ask({ kind: "encode", parts }, parts.map((part) => part.buffer));
    }
    return new Uint8Array(await ask({ kind: "finish" }));
  } finally {
    worker.terminate();
  }
}

// src/manage-imports.js
function manageableImports(tracks2) {
  const byId = /* @__PURE__ */ new Map();
  for (const track of tracks2) {
    if (track?.id && !track.official && (track.imported || track.persisted)) byId.set(track.id, track);
  }
  return [...byId.values()];
}
function mountImportManager({ host, onRequestRemove }) {
  const doc = host.ownerDocument;
  const node = (name, className, value) => {
    const el = doc.createElement(name);
    if (className) el.className = className;
    if (value) el.textContent = value;
    return el;
  };
  const button = (name, className = "secondary") => {
    const el = node("button", className, name);
    el.type = "button";
    return el;
  };
  const toolbar = node("div", "import-manager-bar");
  const toggle = button("Remove imported songs");
  const caption = node("span", "muted");
  const panel2 = node("section", "import-manager-panel");
  const id = (host.id || "importManager") + "-panel";
  panel2.id = id;
  panel2.setAttribute("aria-label", "Manage imported songs");
  toggle.setAttribute("aria-controls", id);
  toolbar.append(toggle, caption);
  const controls = node("div", "import-manager-controls");
  const selectAll = button("Select all");
  selectAll.setAttribute("aria-label", "Select all imported songs");
  const clear = button("Clear selection");
  controls.append(selectAll, clear);
  const list = node("ul", "import-manager-list");
  const empty = node("p", "muted", "Your imported songs will appear here. Built-in tracks are not editable.");
  const footer = node("div", "import-manager-footer");
  const count = node("span", "import-manager-count muted", "0 selected");
  count.setAttribute("role", "status");
  const remove = button("Remove selected", "secondary import-manager-remove");
  footer.append(count, remove);
  panel2.append(controls, list, empty, footer);
  host.classList.add("import-manager");
  host.replaceChildren(toolbar, panel2);
  const rows = /* @__PURE__ */ new Map(), selected2 = /* @__PURE__ */ new Set();
  let imports = [], open2 = false, enabled = false, busy2 = false;
  const updateState = () => {
    host.hidden = !enabled;
    panel2.hidden = !enabled || !open2;
    toggle.textContent = open2 ? "Done selecting" : "Remove imported songs";
    toggle.setAttribute("aria-expanded", String(open2 && enabled));
    toggle.disabled = busy2;
    caption.textContent = imports.length === 1 ? "1 imported song" : `${imports.length} imported songs`;
    selectAll.disabled = busy2 || !imports.length || selected2.size === imports.length;
    clear.disabled = busy2 || !selected2.size;
    remove.disabled = busy2 || !selected2.size;
    count.textContent = `${selected2.size} selected`;
    remove.textContent = selected2.size > 0 ? `Remove selected (${selected2.size})` : "Remove selected";
    list.hidden = !imports.length;
    empty.hidden = !!imports.length;
    for (const [id2, { input }] of rows) {
      input.disabled = busy2;
      input.checked = selected2.has(id2);
    }
  };
  function createRow(track) {
    const row = node("li"), label2 = node("label", "import-manager-item"), input = node("input");
    input.type = "checkbox";
    const details = node("span", "import-manager-details");
    const title2 = node("b"), state2 = node("small", "muted");
    details.append(title2, state2);
    label2.append(input, details);
    row.append(label2);
    input.addEventListener("change", () => {
      if (busy2 || !enabled) return;
      if (input.checked) selected2.add(track.id);
      else selected2.delete(track.id);
      updateState();
    });
    return { row, input, title: title2, state: state2 };
  }
  toggle.addEventListener("click", () => {
    if (busy2 || !enabled) return;
    open2 = !open2;
    if (!open2) selected2.clear();
    updateState();
    if (open2 && imports.length) rows.get(imports[0].id)?.input.focus();
    else toggle.focus();
  });
  panel2.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || busy2) return;
    event.preventDefault();
    open2 = false;
    selected2.clear();
    updateState();
    toggle.focus();
  });
  selectAll.addEventListener("click", () => {
    if (busy2 || !enabled) return;
    for (const { id: id2 } of imports) selected2.add(id2);
    updateState();
    if (!clear.disabled) clear.focus();
  });
  clear.addEventListener("click", () => {
    if (busy2 || !enabled) return;
    selected2.clear();
    updateState();
    if (!selectAll.disabled) selectAll.focus();
  });
  remove.addEventListener("click", () => {
    if (busy2 || !enabled || !selected2.size) return;
    onRequestRemove(imports.filter(({ id: id2 }) => selected2.has(id2)));
  });
  const update = ({ enabled: nextEnabled, tracks: tracks2 = [], busy: nextBusy = false }) => {
    enabled = Boolean(nextEnabled);
    busy2 = Boolean(nextBusy);
    if (!enabled) {
      open2 = false;
      selected2.clear();
    }
    imports = manageableImports(tracks2);
    const known = new Set(imports.map((track) => track.id));
    const active = doc.activeElement;
    let removedFocus = false;
    for (const [id2, { row, input }] of rows) {
      if (!known.has(id2)) {
        row.remove();
        rows.delete(id2);
        selected2.delete(id2);
        if (active === input) removedFocus = true;
      }
    }
    for (const [i, track] of imports.entries()) {
      if (!rows.has(track.id)) rows.set(track.id, createRow(track));
      const { row, title: title2, state: state2 } = rows.get(track.id);
      title2.textContent = track.title || "Untitled import";
      state2.textContent = track.persisted ? "Saved on this device" : "This session only";
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
    }
    updateState();
    if (enabled && open2 && !busy2 && (removedFocus || active === remove && remove.disabled)) {
      if (!selectAll.disabled) selectAll.focus();
      else toggle.focus();
    }
  };
  update({ enabled: false });
  return { update };
}

// src/run-replay.js
var MAX_REPLAY_EVENTS = 48e3;
var MAX_T = 4 * 60 * 60;
var TYPES = /* @__PURE__ */ new Set(["hit", "release", "pause", "resume", "advance", "input"]);
var laneIsValid = (lane) => Number.isInteger(lane) && lane >= 0 && lane < 4;
var pressedIsValid = (pressed) => Array.isArray(pressed) && pressed.length === 4 && pressed.every((x) => typeof x === "boolean");
function normalizeEvent(e) {
  if (!e || !TYPES.has(e.type) || !Number.isFinite(e.t) || e.t < -15 || e.t > MAX_T) return null;
  const { type, t } = e;
  if (type === "input") return isBindableKey(e.key) && typeof e.down === "boolean" ? { type, t, key: e.key, down: e.down } : null;
  const physical = Array.isArray(e.physical) && e.physical.length <= 8 && e.physical.every(isBindableKey) ? { physical: [...new Set(e.physical)] } : {};
  if (type === "hit" || type === "release") return laneIsValid(e.lane) ? { type, t, lane: e.lane } : null;
  if (type === "resume") return pressedIsValid(e.pressed) ? { type, t, pressed: [...e.pressed], ...physical } : null;
  if (type === "pause" && pressedIsValid(e.pressed)) return { type, t, pressed: [...e.pressed], ...physical };
  return { type, t };
}
function sanitizeReplayEvents(events) {
  if (!Array.isArray(events) || events.length > MAX_REPLAY_EVENTS) return null;
  const out = [];
  for (const raw of events) {
    const event = normalizeEvent(raw);
    if (!event || event.t < (out.at(-1)?.t ?? -Infinity)) return null;
    out.push(event);
  }
  return out;
}
function createRunRecorder() {
  const events = [];
  let valid = true;
  return {
    record(type, t, payload) {
      if (!valid) return;
      const lane = typeof payload === "number" ? payload : payload?.lane;
      const pressed = Array.isArray(payload) ? payload : payload?.pressed;
      const event = normalizeEvent({ type, t, lane, pressed, key: payload?.key, down: payload?.down, physical: payload?.physical });
      if (!event || events.length >= MAX_REPLAY_EVENTS || event.t < (events.at(-1)?.t ?? -Infinity)) {
        valid = false;
        events.length = 0;
        return;
      }
      events.push(event);
    },
    snapshot() {
      return valid ? sanitizeReplayEvents(events) : null;
    }
  };
}
function createReplayQueue(events, { useRecordedAdvance = events?.some?.((e) => e?.type === "advance") ?? false } = {}) {
  const timeline = sanitizeReplayEvents(events);
  if (!timeline) throw Error("Replay input stream is invalid.");
  const pressed = [false, false, false, false], physicalPressed = /* @__PURE__ */ new Set();
  const resetPhysical = (keys) => {
    if (keys) {
      physicalPressed.clear();
      for (const key of keys) physicalPressed.add(key);
    }
  };
  let cursor = 0, last = -Infinity;
  return {
    pressed,
    physicalPressed,
    get done() {
      return cursor === timeline.length;
    },
    advance(engine, t) {
      if (!Number.isFinite(t) && t !== Infinity || t < last) return;
      last = t;
      while (cursor < timeline.length && timeline[cursor].t <= t) {
        const e = timeline[cursor++];
        switch (e.type) {
          case "input":
            if (e.down) physicalPressed.add(e.key);
            else physicalPressed.delete(e.key);
            break;
          case "hit":
            pressed[e.lane] = true;
            engine.hit(e.lane, e.t);
            break;
          case "release":
            pressed[e.lane] = false;
            engine.release(e.lane, e.t);
            break;
          case "pause":
            if (e.pressed) for (let i = 0; i < 4; i++) pressed[i] = e.pressed[i];
            resetPhysical(e.physical);
            break;
          case "resume":
            for (let i = 0; i < 4; i++) pressed[i] = e.pressed[i];
            resetPhysical(e.physical);
            engine.resume(e.t, pressed);
            break;
          case "advance":
            engine.advance(e.t);
            break;
        }
      }
      if (!useRecordedAdvance) engine.advance(t);
    }
  };
}
function chartFingerprint(chart) {
  if (!chart || !Array.isArray(chart.notes)) return "";
  let a = 2166136261, b = 2654435769;
  const push = (text3) => {
    for (let i = 0; i < text3.length; i++) {
      const x = text3.charCodeAt(i);
      a = Math.imul(a ^ x, 16777619);
      b = Math.imul(b ^ x, 2246822507);
      b ^= b >>> 13;
    }
  };
  push(`pf-chart-1|${chart.version ?? ""}|${chart.difficulty ?? ""}|${chart.duration ?? ""}|${chart.notes.length}|`);
  for (const n of chart.notes) push(`${n.lane},${n.t},${n.end ?? ""};`);
  return "pf1-" + (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

// src/run-history.js
var RUN_HISTORY_KEY = "pulse-four-run-history-v1:" + new URL("../", import.meta.url).pathname;
var MAX_RUNS = 160;
var MAX_CHARS = 9e5;
var DIFFICULTIES = ["easy", "normal", "hard", "expert"];
var DEFAULT_SETTINGS2 = { speed: 1.55, offset: 0 };
var sessionFallback = [];
var trim = (v, n) => typeof v === "string" ? v.slice(0, n).trim() : "";
var label = (s2) => s2 ? s2[0].toUpperCase() + s2.slice(1) : "\u2014";
var clamp4 = (v, lo, hi, fallback) => typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
var makeId = () => globalThis.crypto?.randomUUID?.() ?? `run-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
var keysAreValid = (keys) => Array.isArray(keys) && keys.length === 4 && new Set(keys).size === 4 && keys.every((k) => typeof k === "string" && /^(Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Up|Down))$/.test(k));
function normalize2(raw, { isNew = false, legacy = false } = {}) {
  if (!raw || typeof raw !== "object") return null;
  const trackId = trim(raw.trackId, 512), difficulty = trim(raw.difficulty ?? raw.diff, 32), title2 = trim(raw.title, 200) || trim(trackId, 200) || "Unknown song";
  const score = clamp4(raw.score, 0, 1e6, NaN), accuracy = clamp4(raw.accuracy, 0, 100, NaN);
  const timestamp = raw.date == null ? isNew ? Date.now() : NaN : new Date(raw.date).getTime();
  if (!trackId || !difficulty || !Number.isFinite(timestamp) || !Number.isFinite(score) || !Number.isFinite(accuracy)) return null;
  const date = new Date(timestamp).toISOString();
  const mode = raw.mode === "campaign" ? "campaign" : raw.mode === "free" ? "free" : "";
  const fingerprint = trim(raw.fingerprint, 96), chartVersion = trim(raw.chartVersion, 128);
  const settings2 = { speed: clamp4(raw.settings?.speed, 0.5, 3, DEFAULT_SETTINGS2.speed), offset: clamp4(raw.settings?.offset, -250, 250, DEFAULT_SETTINGS2.offset) };
  if (keysAreValid(raw.settings?.keys)) {
    const bindings2 = normalizeKeyBindings(raw.settings.keys, raw.settings.altKeys);
    settings2.keys = bindings2.keys;
    if (bindings2.altKeys.some(Boolean)) settings2.altKeys = bindings2.altKeys;
  }
  const events = legacy || !fingerprint ? null : sanitizeReplayEvents(raw.events);
  const appearance = legacy ? null : normalizeReplayAppearance(raw.appearance);
  const id = trim(raw.historyId ?? raw.runId ?? raw.id, 128) || (legacy ? `old|${trackId}|${difficulty}|${date}|${score}|${accuracy}` : makeId());
  return {
    id,
    trackId,
    title: title2,
    difficulty,
    ...trim(raw.difficultyLabel, 100) ? { difficultyLabel: trim(raw.difficultyLabel, 100) } : {},
    mode,
    date,
    nickname: normalizeNickname(raw.nickname),
    score: Math.round(score),
    accuracy,
    titleStyle: raw.titleStyle === 1 ? 1 : 0,
    maxCombo: Math.round(clamp4(raw.maxCombo, 0, 1e6, 0)),
    chartVersion,
    fingerprint,
    settings: settings2,
    events,
    useRecordedAdvance: raw.useRecordedAdvance === true,
    ...appearance ? { appearance } : {}
  };
}
function fromStore(storage) {
  try {
    const raw = JSON.parse((storage ?? globalThis.localStorage)?.getItem(RUN_HISTORY_KEY) || "[]");
    return Array.isArray(raw) ? raw.slice(0, MAX_RUNS).map((x) => normalize2(x)).filter(Boolean) : [];
  } catch {
    return [];
  }
}
function sorted(entries2) {
  return [...entries2].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}
var signature = (r) => JSON.stringify([r.trackId, r.difficulty, r.date, r.score, r.accuracy]);
function readRunHistory(legacy = [], { storage } = {}) {
  const saved = sorted([...sessionFallback, ...fromStore(storage)]);
  const seenIds = /* @__PURE__ */ new Set(), seenScores = /* @__PURE__ */ new Set(), entries2 = [];
  for (const r of saved) {
    if (seenIds.has(r.id)) continue;
    seenIds.add(r.id);
    seenScores.add(signature(r));
    entries2.push(r);
  }
  for (const raw of Array.isArray(legacy) ? legacy : []) {
    const r = normalize2(raw, { legacy: true });
    if (!r || seenIds.has(r.id) || seenScores.has(signature(r))) continue;
    seenIds.add(r.id);
    seenScores.add(signature(r));
    entries2.push(r);
  }
  return sorted(entries2).slice(0, MAX_RUNS);
}
function dropOldestReplay(rows) {
  for (let i = rows.length - 1; i >= 0; i--) if (Array.isArray(rows[i].events)) {
    rows[i] = { ...rows[i], events: null };
    return true;
  }
  return false;
}
function saveRun(raw, { storage } = {}) {
  const run = normalize2(raw, { isNew: true });
  if (!run) throw Error("Run summary is incomplete.");
  const rows = sorted([run, ...readRunHistory([], { storage }).filter((r) => r.id !== run.id)]).slice(0, MAX_RUNS);
  let payload = JSON.stringify(rows);
  while (payload.length > MAX_CHARS && dropOldestReplay(rows)) payload = JSON.stringify(rows);
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target) throw Error("Storage unavailable.");
    for (; ; ) {
      try {
        target.setItem(RUN_HISTORY_KEY, payload);
        break;
      } catch (e) {
        if (!dropOldestReplay(rows)) throw e;
        payload = JSON.stringify(rows);
      }
    }
    sessionFallback = [];
    return { run: rows.find((r) => r.id === run.id) ?? run, stored: rows.some((r) => r.id === run.id), replayStored: rows.some((r) => r.id === run.id && Array.isArray(r.events)) };
  } catch {
    sessionFallback = rows;
    return { run: rows.find((r) => r.id === run.id) ?? run, stored: false, replayStored: false };
  }
}
function renderRunHistory(host, { entries: entries2 = readRunHistory(), onWatch, onExport, onDownload, hasVideo = () => false, canWatch = () => true, renderCover } = {}) {
  const previousSearch = host.querySelector?.("[data-history-search]")?.value ?? "";
  const previousDiff = host.querySelector?.("[data-history-diff]")?.value ?? "";
  const doc = host.ownerDocument ?? document;
  const el = (tag, cls, text3) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text3 !== void 0) e.textContent = text3;
    return e;
  };
  const controls = el("div", "run-history-controls");
  const search = el("input");
  search.type = "search";
  search.placeholder = "Search songs";
  search.setAttribute("aria-label", "Filter run history by song");
  search.value = previousSearch;
  search.dataset.historySearch = "";
  const diff2 = el("select");
  diff2.setAttribute("aria-label", "Filter run history by difficulty");
  diff2.dataset.historyDiff = "";
  for (const value of ["", ...DIFFICULTIES]) {
    const opt = el("option", "", value ? label(value) : "All difficulties");
    opt.value = value;
    diff2.append(opt);
  }
  diff2.value = previousDiff;
  controls.append(search, diff2);
  const summary = el("p", "muted run-history-summary");
  summary.setAttribute("aria-live", "polite");
  const list = el("ol", "run-history-list");
  const filtered = sorted(entries2);
  host.replaceChildren(controls, summary, list);
  const fmtNumber = new Intl.NumberFormat(void 0), fmtDate = new Intl.DateTimeFormat(void 0, { dateStyle: "medium", timeStyle: "short" });
  const redraw = () => {
    const q = search.value.trim().toLocaleLowerCase();
    const shown = filtered.filter((r) => (!q || r.title.toLocaleLowerCase().includes(q)) && (!diff2.value || r.difficulty === diff2.value));
    summary.textContent = shown.length ? `${shown.length} ${shown.length === 1 ? "run" : "runs"} \xB7 newest first` : filtered.length ? "No runs match these filters." : "No completed runs yet.";
    list.replaceChildren();
    for (const run of shown) {
      const item = el("li", "run-history-card");
      const identity = el("div", "run-history-identity");
      const cover = el("div", "run-history-cover");
      cover.setAttribute("aria-hidden", "true");
      const wave = el("span", "run-history-cover-wave");
      for (let i = 0; i < 5; i++) wave.append(el("i"));
      cover.append(wave);
      renderCover?.(cover, run);
      const detail = el("div", "run-history-detail");
      const title2 = el("h3", "run-history-title", run.title);
      const meta = el("div", "run-history-meta");
      const badge = el("span", "run-history-difficulty", run.difficultyLabel || label(run.difficulty));
      badge.dataset.difficulty = run.difficulty;
      meta.append(badge);
      if (run.mode === "free" || run.mode === "campaign") meta.append(el("span", "run-history-mode", run.mode === "free" ? "Free Play" : "Campaign"));
      const credits = el("div", "run-history-credits");
      const player = el("span", "run-history-player", playerName(run.nickname));
      const playedBy = el("span", "run-history-played-by", "Played by ");
      playedBy.append(player);
      const time = el("time", "run-history-time", fmtDate.format(new Date(run.date)));
      time.dateTime = run.date;
      credits.append(playedBy, time);
      detail.append(title2, meta, credits);
      identity.append(cover, detail);
      const stats = el("dl", "run-history-stats");
      for (const [name, value] of [["Score", fmtNumber.format(run.score)], ["Accuracy", run.accuracy.toFixed(2) + "%"], ["Combo", fmtNumber.format(run.maxCombo)]]) {
        const metric = el("div", "run-history-metric");
        metric.append(el("dt", "", name), el("dd", "", value));
        stats.append(metric);
      }
      const action = el("button", "secondary run-history-watch", "Watch replay");
      action.type = "button";
      const hasReplay = Array.isArray(run.events) && typeof onWatch === "function";
      const available2 = hasReplay && canWatch(run);
      action.disabled = !available2;
      const reason = !hasReplay ? "No replay saved for this run." : !available2 ? "The original audio or chart is unavailable." : "";
      const actionBox = el("div", "run-history-action");
      actionBox.append(action);
      if (available2 && typeof onExport === "function") {
        const exportButton = el("button", "secondary run-history-export", "Export video");
        exportButton.type = "button";
        exportButton.addEventListener("click", () => onExport(run));
        actionBox.append(exportButton);
      }
      if (hasVideo(run) && typeof onDownload === "function") {
        const download = el("button", "secondary run-history-export run-history-download", "Download video");
        download.type = "button";
        download.addEventListener("click", () => onDownload(run));
        actionBox.append(download);
      }
      if (reason) {
        const notice = el("small", "run-history-unavailable", reason);
        actionBox.append(notice);
        action.title = reason;
      }
      if (available2) action.addEventListener("click", () => onWatch(run));
      item.append(identity, stats, actionBox);
      list.append(item);
    }
  };
  search.addEventListener("input", redraw);
  diff2.addEventListener("change", redraw);
  redraw();
}

// src/video-library.js
var dbName = "pulse-four-video-exports:" + new URL("../", import.meta.url).pathname;
var connection3;
function database3() {
  if (!connection3) connection3 = new Promise((resolve, reject) => {
    const request2 = indexedDB.open(dbName, 1);
    request2.onupgradeneeded = () => request2.result.createObjectStore("exports");
    request2.onsuccess = () => {
      const db = request2.result;
      db.onversionchange = () => {
        db.close();
        connection3 = null;
      };
      resolve(db);
    };
    request2.onerror = () => reject(request2.error);
    request2.onblocked = () => reject(Error("Video storage is blocked by another tab."));
  }).catch((e) => {
    connection3 = null;
    throw e;
  });
  return connection3;
}
async function request(mode, operation) {
  const db = await database3();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("exports", mode), result = operation(tx.objectStore("exports"));
    tx.oncomplete = () => resolve(result.result);
    tx.onabort = () => reject(tx.error ?? Error("The video could not be stored on this device."));
  });
}
function readLastVideo() {
  return request("readonly", (store2) => store2.get("latest"));
}
function saveLastVideo(video) {
  return request("readwrite", (store2) => store2.put(video, "latest"));
}
var RUN_INDEX = "run-index";
var MAX_RUN_VIDEOS = 5;
var MAX_RUN_VIDEO_BYTES = 512 * 1024 * 1024;
var runKey = (id) => "run:" + id;
function readRunVideoIndex() {
  return request("readonly", (store2) => store2.get(RUN_INDEX)).then((rows) => rows ?? []);
}
function readRunVideo(id) {
  return request("readonly", (store2) => store2.get(runKey(id)));
}
function videoCompletionTime(video) {
  const date = Date.parse(video?.finishedAt ?? video?.date ?? "");
  return Number.isFinite(date) ? date : 0;
}
async function readNewestRunVideo(rows) {
  const head = rows?.[0];
  return head?.id ? readRunVideo(head.id) : null;
}
function planRunVideoRetention(rows, id, bytes2) {
  const kept = [{ id, bytes: bytes2 }, ...rows.filter((row) => row.id !== id)];
  const removed = [];
  let total = kept.reduce((sum, row) => sum + row.bytes, 0);
  while (kept.length > 1 && (kept.length > MAX_RUN_VIDEOS || total > MAX_RUN_VIDEO_BYTES)) {
    const row = kept.pop();
    total -= row.bytes;
    removed.push(row.id);
  }
  return { kept, removed };
}
function saveRunVideo(id, video) {
  return request("readwrite", (store2) => {
    const index = store2.get(RUN_INDEX);
    index.onsuccess = () => {
      const { kept, removed } = planRunVideoRetention(index.result ?? [], id, video.blob.size);
      for (const old of removed) store2.delete(runKey(old));
      store2.put(video, runKey(id));
      store2.put(kept, RUN_INDEX);
    };
    return index;
  });
}

// src/seekable-video.js
var maxWait = 9e4;
var caches = /* @__PURE__ */ new WeakMap();
function indexVideo(video) {
  if (video.seekable === true) return Promise.resolve(video);
  const old = caches.get(video.blob);
  if (old) return old;
  const indexed = new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../runtime/video-index-cadence.js", import.meta.url), { type: "module" });
    const timer = setTimeout(() => failed(Error("Timed out while preparing the video for seeking.")), maxWait);
    function clean3() {
      clearTimeout(timer);
      worker.terminate();
    }
    function failed(error2) {
      clean3();
      reject(error2);
    }
    worker.onmessage = ({ data }) => {
      if (!(data?.blob instanceof Blob) || data.blob.size === 0) {
        failed(Error(data?.error || "Could not prepare the video for seeking."));
        return;
      }
      clean3();
      resolve({ ...video, blob: data.blob, seekable: true });
    };
    worker.onerror = () => failed(Error("Could not load the video finalizer."));
    worker.onmessageerror = () => failed(Error("Could not read the finalized video."));
    try {
      worker.postMessage({ blob: video.blob, extension: video.extension, startupWait: video.startupWait, expectedDuration: video.expectedDuration });
    } catch (e) {
      failed(e);
    }
  }).catch((e) => {
    caches.delete(video.blob);
    throw e;
  });
  caches.set(video.blob, indexed);
  return indexed;
}

// src/replay-video.js
var WIDTH = 1280;
var HEIGHT = 720;
var FPS = 30;
var MAX_CAPTURE_BYTES = 384 * 1024 * 1024;
var MAX_WAIT_MS = 15e3;
var ART_URL = new URL("../assets/playfield/obsidian-hall.webp", import.meta.url);
var MP4 = [
  'video/mp4;codecs="avc1.42E01F,mp4a.40.2"',
  'video/mp4;codecs="avc1.42001f,mp4a.40.2"',
  'video/mp4;codecs="avc1,mp4a.40.2"'
];
var MP4_VP9 = "video/mp4;codecs=vp9,opus";
var MP4_GENERIC = "video/mp4";
var WEBM = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus"];
var JUDGE_COLORS = ["#f5a1ff", "#adf6e2", "#b1d6ff", "#ffdf94", "#ffb695", "#ff9aae"];
var COLORS5 = ["#ff39ba", "#22c8ff", "#85ef31", "#ffad25"];
var KEY_LABELS = { ArrowLeft: "\u2190", ArrowRight: "\u2192", ArrowUp: "\u2191", ArrowDown: "\u2193" };
function replayVideoFormats(Recorder = globalThis.MediaRecorder) {
  if (typeof Recorder !== "function" || typeof Recorder.isTypeSupported !== "function") return [];
  const supported = (mime) => {
    try {
      return Recorder.isTypeSupported(mime);
    } catch {
      return false;
    }
  };
  const formats = [];
  const mp4 = [...MP4, MP4_VP9, MP4_GENERIC].find(supported);
  if (mp4) formats.push({ type: mp4, extension: "mp4", label: MP4.includes(mp4) ? "MP4 (H.264 + AAC)" : mp4 === MP4_VP9 ? "MP4 (VP9 + Opus)" : "MP4 (browser-selected codecs)" });
  const webm = WEBM.find(supported);
  if (webm) formats.push({ type: webm, extension: "webm", label: webm === WEBM[0] ? "WebM (VP9 + Opus)" : "WebM (VP8 + Opus)" });
  return formats;
}
function chooseFormat(format2, Recorder) {
  const formats = replayVideoFormats(Recorder);
  if (!formats.length) throw Error("This browser does not support local replay video recording.");
  if (!format2) return formats[0];
  const requested = typeof format2 === "object" ? format2.type || format2.extension : format2;
  const wanted = formats.find((x) => x.type === requested || x.extension === requested);
  if (!wanted) throw Error("The requested video format is not supported in this browser.");
  return wanted;
}
function cleanName2(value, fallback) {
  const result = String(value ?? "").normalize("NFKC").replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, "-").replace(/\s+/g, " ").replace(/^[. -]+|[. -]+$/g, "").slice(0, 90).trim();
  return result || fallback;
}
function filenameFor(title2, difficulty, extension) {
  return `WuffBeat - PulseFour - ${cleanName2(title2, "Untitled replay")}${difficulty ? " - " + cleanName2(difficulty, "Replay") : ""}.${extension}`;
}
function timeLabel2(seconds = 0) {
  const t = Math.floor(Math.max(0, Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
function shortText(ctx2, text3, width) {
  const chars = Array.from(text3.slice(0, 320));
  if (text3.length <= 320 && ctx2.measureText(text3).width <= width) return text3;
  while (chars.length && ctx2.measureText(chars.join("") + "\u2026").width > width) chars.pop();
  return chars.join("") + "\u2026";
}
function panel(ctx2, x, y, w, h, body = "#281b29ec", stroke = "#6f4f68") {
  ctx2.fillStyle = body;
  ctx2.fillRect(x, y, w, h);
  ctx2.strokeStyle = stroke;
  ctx2.lineWidth = 1;
  ctx2.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
function getArt(hallway) {
  if (hallway === "off" || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => done(null), 2500);
    function done(value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(value);
    }
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = ART_URL.href;
  });
}
function drawBackground(ctx2, art, hallway, direction) {
  ctx2.fillStyle = "#18121e";
  ctx2.fillRect(0, 0, WIDTH, HEIGHT);
  if (art) {
    const horizontal = direction === "left" || direction === "right";
    const sw = horizontal ? HEIGHT : WIDTH, sh = horizontal ? WIDTH : HEIGHT;
    const zoom = Math.max(sw / art.naturalWidth, sh / art.naturalHeight);
    const w = art.naturalWidth * zoom, h = art.naturalHeight * zoom;
    ctx2.globalAlpha = hallway === "dim" ? 0.38 : 0.86;
    if (horizontal) {
      ctx2.save();
      ctx2.translate(WIDTH / 2, HEIGHT / 2);
      ctx2.rotate(direction === "right" ? -Math.PI / 2 : Math.PI / 2);
      ctx2.drawImage(art, -w / 2, -h / 2, w, h);
      ctx2.restore();
    } else ctx2.drawImage(art, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
    ctx2.globalAlpha = 1;
  }
  const veil = ctx2.createLinearGradient(0, 0, WIDTH, HEIGHT);
  veil.addColorStop(0, "#18121eed");
  veil.addColorStop(0.42, "#20162340");
  veil.addColorStop(1, "#18121ef5");
  ctx2.fillStyle = veil;
  ctx2.fillRect(0, 0, WIDTH, HEIGHT);
}
function labeledSprite(skin, name) {
  return !skin?.native && name && skin?.sprites && Object.hasOwn(skin.sprites, name) ? skin.sprites[name] : null;
}
function drawSprite(ctx2, art, x, y, width, height) {
  if (!art?.width || !art?.height) return false;
  const scale = Math.min(width / art.width, height / art.height);
  const w = art.width * scale, h = art.height * scale;
  ctx2.drawImage(art, x + (width - w) / 2, y + (height - h) / 2, w, h);
  return true;
}
function drawLabels(ctx2, state2, keys, difficulty, hudSkin, visibility = {}) {
  ctx2.fillStyle = "#e1cddb";
  ctx2.textAlign = "left";
  ctx2.textBaseline = "alphabetic";
  const count = (value) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0).toLocaleString("en-US");
  const stats = [
    ["score", "SCORE", count(state2.score)],
    ["accuracy", "ACCURACY", `${Number(state2.accuracy ?? 100).toFixed(2)}%`],
    ["combo", "CURRENT COMBO", count(state2.liveCombo)],
    ["maxCombo", "MAX COMBO", count(state2.maxCombo ?? state2.combo)]
  ].filter(([role]) => visibility[role] !== false);
  if (stats.length) panel(ctx2, 37, 120, 278, 22 + stats.length * 58);
  for (const [i, [role, label2, value]] of stats.entries()) {
    const y = 147 + i * 58;
    if (role !== "score" || !drawSprite(ctx2, labeledSprite(hudSkin, hudSkin?.hud?.score), 56, y - 21, 94, 27)) {
      ctx2.fillStyle = "#ddc8d8";
      ctx2.font = "600 13px system-ui";
      ctx2.fillText(label2, 56, y);
    }
    ctx2.fillStyle = role === "combo" ? "#ffe1b4" : "#fff4e8";
    ctx2.font = "750 27px system-ui";
    ctx2.fillText(value, 56, y + 28);
  }
  if (visibility.judgments !== false) {
    const y = stats.length ? 154 + stats.length * 58 : 120;
    panel(ctx2, 37, y, 278, 200);
    ctx2.fillStyle = "#ddc8d8";
    ctx2.font = "650 13px system-ui";
    ctx2.fillText("JUDGMENT COUNTS", 56, y + 25);
    for (const [i, label2] of JUDGES.entries()) {
      const baseline = y + 51 + i * 25;
      ctx2.textAlign = "left";
      ctx2.font = "650 15px system-ui";
      ctx2.fillStyle = JUDGE_COLORS[i];
      ctx2.fillText(label2, 56, baseline);
      ctx2.textAlign = "right";
      ctx2.font = "750 16px system-ui";
      ctx2.fillStyle = "#fff4e8";
      ctx2.fillText(count(state2.counts?.[label2]), 296, baseline);
      if (i < JUDGES.length - 1) {
        ctx2.fillStyle = "#78557465";
        ctx2.fillRect(56, baseline + 7, 240, 1);
      }
    }
    ctx2.textAlign = "left";
  }
  panel(ctx2, 966, 120, 278, 130);
  ctx2.fillStyle = "#ddc8d8";
  ctx2.font = "600 13px system-ui";
  ctx2.fillText("INPUT OVERLAY", 985, 150);
  for (let lane = 0; lane < 4; lane++) {
    const origin = 985 + lane * 61, down = !!state2.pressed?.[lane];
    const entry = keys?.[lane] ?? ["KeyD", "KeyF", "KeyJ", "KeyK"][lane];
    const pair = Array.isArray(entry) ? entry.slice(0, 2) : [entry];
    const width = pair.length > 1 ? 25 : 54;
    const secondHeld = pair[1] && state2.physical?.has(pair[1]);
    for (let n = 0; n < pair.length; n++) {
      const x = origin + n * (width + 4), key = pair[n], held = state2.physical?.has(key) || n === 0 && down && !secondHeld;
      panel(ctx2, x, 171, width, 49, held ? COLORS5[lane] : "#342438", held ? "#fff4e8" : "#785774");
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.font = `750 ${pair.length > 1 ? 15 : 20}px system-ui`;
      ctx2.fillStyle = held ? "#211623" : "#fff1e2";
      ctx2.fillText(KEY_LABELS[key] ?? shortText(ctx2, String(key).replace(/^(Key|Digit)/, ""), width - 6), x + width / 2, 195);
    }
  }
  ctx2.textAlign = "left";
  ctx2.textBaseline = "alphabetic";
  ctx2.font = "600 13px system-ui";
  ctx2.fillStyle = "#ddc8d8";
  ctx2.fillText(difficulty ? `${difficulty.toUpperCase()} \xB7 4K` : "4K", 985, 276);
}
function drawStage(ctx2, source, state2, hudSkin, visibility = {}, direction) {
  const bound = { x: 338, y: 110, w: 604, h: 555 };
  if (direction !== "perspective" && direction !== "left" && direction !== "right") panel(ctx2, bound.x, bound.y, bound.w, bound.h, "#211721a0");
  if (source?.width > 0 && source?.height > 0) {
    const scale = Math.min((bound.w - 2) / source.width, (bound.h - 2) / source.height);
    const w = source.width * scale, h = source.height * scale;
    ctx2.drawImage(source, bound.x + (bound.w - w) / 2, bound.y + (bound.h - h) / 2, w, h);
  }
  ctx2.textAlign = "center";
  ctx2.textBaseline = "middle";
  if (state2.countdown) {
    const message2 = String(state2.countdown);
    panel(ctx2, 600, 347, 80, 74, "#281b29ec", "#967185");
    ctx2.font = "760 41px system-ui";
    ctx2.fillStyle = "#fff4e8";
    ctx2.fillText(message2, 640, 383);
  } else {
    if (visibility.combo !== false && state2.liveCombo >= 2) {
      const comboY = 380;
      drawSprite(ctx2, labeledSprite(hudSkin, hudSkin?.hud?.combo), 618, 350, 44, 12);
      const count = String(Math.trunc(state2.liveCombo));
      ctx2.font = "800 24px system-ui";
      ctx2.lineWidth = 3;
      ctx2.strokeStyle = "#1b111b";
      ctx2.strokeText(count, 640, comboY);
      ctx2.fillStyle = hudSkin && !hudSkin.native ? "#fff3e5" : "#fff4e8";
      ctx2.fillText(count, 640, comboY);
    }
    if (visibility.judgment !== false && state2.judgment) {
      const badge = labeledSprite(hudSkin, hudSkin?.judgments?.[state2.judgment]);
      const badgeY = 405;
      if (!drawSprite(ctx2, badge, 590, 394, 100, 22)) {
        ctx2.font = "760 15px system-ui";
        ctx2.lineWidth = 3;
        ctx2.strokeStyle = "#1b111b";
        const text3 = shortText(ctx2, String(state2.judgment).toUpperCase(), 155);
        ctx2.strokeText(text3, 640, badgeY);
        ctx2.fillStyle = "#fff1e6";
        ctx2.fillText(text3, 640, badgeY);
      }
    }
  }
  ctx2.textAlign = "left";
  ctx2.textBaseline = "alphabetic";
}
function recordingFrame(stamp, { due = -Infinity, intro = null } = {}, isIntro = false) {
  const step = 1e3 / FPS;
  const changed = intro !== isIntro;
  if (!changed && stamp + 0.5 < due) return null;
  const next = changed || !Number.isFinite(due) ? stamp + step : due + (Math.floor(Math.max(0, stamp - due) / step) + 1) * step;
  return { due: next, intro: isIntro };
}
function videoIntroSeconds({ replay = false, recording = false, preferred = 3 } = {}) {
  const chosen = Number.isFinite(preferred) && preferred > 0 ? preferred : 3;
  return replay ? 3 : recording ? Math.max(3, chosen) : chosen;
}
function drawVideoIntro(ctx2, { title: title2, difficulty, nickname, kind }, intro) {
  const left = Math.max(0, intro.remaining), total = Math.max(3, intro.total ?? 3);
  const progress = intro.preparing ? 0 : Math.max(0, Math.min(1, 1 - left / total));
  const seconds = Math.ceil(left);
  panel(ctx2, 154, 96, 972, 528, "#241929f4", "#785774");
  ctx2.textAlign = "center";
  ctx2.textBaseline = "middle";
  ctx2.fillStyle = "#f0bb9b";
  ctx2.font = "700 18px system-ui";
  ctx2.fillText(kind === "run" ? "WuffBeat \xB7 PulseFour  /  LIVE RUN" : "WuffBeat \xB7 PulseFour  /  REPLAY", 640, 146);
  ctx2.fillStyle = "#fff4e8";
  ctx2.font = "750 50px system-ui";
  ctx2.fillText(shortText(ctx2, String(title2 || "Untitled replay"), 864), 640, 228);
  ctx2.font = "700 24px system-ui";
  ctx2.fillStyle = "#f0bb9b";
  ctx2.fillText(difficulty ? `${difficulty.toUpperCase()}  \xB7  4K` : "4K", 640, 290);
  ctx2.font = "650 30px system-ui";
  ctx2.fillStyle = "#fff1e6";
  ctx2.fillText(shortText(ctx2, `Player: ${playerName(nickname)}`, 834), 640, 344);
  ctx2.font = "700 18px system-ui";
  ctx2.fillStyle = "#ddc8d8";
  ctx2.fillText(intro.preparing || seconds > 3 ? "INTRO" : "READY TO PLAY", 640, 407);
  ctx2.font = "800 104px system-ui";
  ctx2.fillStyle = "#fff4e8";
  if (!intro.preparing && seconds <= 3) ctx2.fillText(String(Math.max(1, seconds)), 640, 490);
  ctx2.fillStyle = "#594254";
  ctx2.fillRect(417, 561, 446, 6);
  ctx2.fillStyle = "#ffbe72";
  ctx2.fillRect(417, 561, 446 * progress, 6);
  ctx2.textAlign = "left";
  ctx2.textBaseline = "alphabetic";
}
function paintReplayVideoFrame(ctx2, { stageCanvas, art, hallway, title: title2, difficulty, nickname, keys, hudSkin, hudVisibility, direction, kind = "replay" }, state2 = {}) {
  const view2 = state2.direction ?? direction;
  drawBackground(ctx2, art, hallway, view2);
  if (state2.intro) {
    drawVideoIntro(ctx2, { title: title2, difficulty, nickname, kind }, state2.intro);
    return;
  }
  drawStage(ctx2, stageCanvas, state2, hudSkin, hudVisibility, view2);
  drawLabels(ctx2, state2, keys, difficulty, hudSkin, hudVisibility);
  ctx2.fillStyle = "#f0bb9b";
  ctx2.font = "650 14px system-ui";
  ctx2.fillText(kind === "run" ? "WuffBeat \xB7 PulseFour  /  LIVE RUN" : "WuffBeat \xB7 PulseFour  /  REPLAY", 37, 41);
  ctx2.textAlign = "right";
  ctx2.fillStyle = "#e9d5e0";
  ctx2.font = "650 16px system-ui";
  const suffix = " \xB7 " + (difficulty ? String(difficulty).toUpperCase() + " \xB7 4K" : "4K");
  const credit = shortText(ctx2, playerName(nickname), 700 - ctx2.measureText(suffix).width) + suffix;
  ctx2.fillText(credit, 1243, 41);
  ctx2.textAlign = "left";
  ctx2.fillStyle = "#fff4e8";
  ctx2.font = "750 33px system-ui";
  ctx2.fillText(shortText(ctx2, String(title2 || "Untitled replay"), 1160), 37, 83);
  const playProgress = Number.isFinite(state2.duration) && state2.duration > 0 ? Math.max(0, Math.min(1, (state2.time ?? 0) / state2.duration)) : 0;
  ctx2.fillStyle = "#594254";
  ctx2.fillRect(338, 680, 604, 4);
  ctx2.fillStyle = "#ffbe72";
  ctx2.fillRect(338, 680, 604 * playProgress, 4);
  ctx2.fillStyle = "#ddc8d8";
  ctx2.font = "600 13px system-ui";
  ctx2.fillText(`${timeLabel2(state2.time)} / ${timeLabel2(state2.duration)}`, 338, 704);
}
function videoBitrate(duration) {
  if (!Number.isFinite(duration) || duration <= 0) return 5e6;
  return Math.min(5e6, Math.max(3e5, Math.floor(MAX_CAPTURE_BYTES * 0.77 * 8 / duration - 16e4)));
}
async function prepareReplayVideo({ audioContext: audioContext2, stageCanvas, title: title2, difficulty, nickname, keys, hallway = "full", hudSkin, hudVisibility, direction, format: format2, duration, kind } = {}) {
  const Recorder = globalThis.MediaRecorder, selected2 = chooseFormat(format2, Recorder);
  if (!audioContext2 || typeof audioContext2.createMediaStreamDestination !== "function") throw Error("Replay audio capture is unavailable.");
  if (!stageCanvas || typeof document === "undefined" || typeof globalThis.MediaStream !== "function") throw Error("Replay canvas capture is unavailable.");
  const canvas2 = document.createElement("canvas");
  canvas2.width = WIDTH;
  canvas2.height = HEIGHT;
  const context = canvas2.getContext("2d", { alpha: false });
  if (!context || typeof canvas2.captureStream !== "function") throw Error("Replay canvas capture is unavailable.");
  const art = await getArt(hallway), layout = { stageCanvas, art, hallway, title: title2, difficulty, nickname, keys, hudSkin, hudVisibility, direction, kind };
  paintReplayVideoFrame(context, layout);
  const chunks = [];
  let recorder, stream, requestFrame, destination, sourceGain, timer, startTimer, primerTimer, primingFrame, startStamp = 0, startupWait = 0, expectedDuration = 0, bytes2 = 0, resultRequested = false, phase = "ready", terminalError = null, actualMime = selected2.type, dataMime = "";
  let resolveReady, rejectReady, resolveResult, rejectResult;
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  ready.catch(() => {
  });
  const result = new Promise((resolve, reject) => {
    resolveResult = resolve;
    rejectResult = reject;
  });
  result.catch(() => {
  });
  function clean3() {
    clearTimeout(timer);
    clearTimeout(startTimer);
    clearInterval(primerTimer);
    if (sourceGain && destination) {
      try {
        sourceGain.disconnect(destination);
      } catch {
      }
    }
    sourceGain = null;
    for (const track of stream?.getTracks?.() ?? []) {
      try {
        track.stop();
      } catch {
      }
    }
    for (const track of destination?.stream?.getTracks?.() ?? []) {
      if (track.readyState !== "ended") try {
        track.stop();
      } catch {
      }
    }
  }
  function fail(error2) {
    if (phase === "done" || phase === "failed") return;
    terminalError = error2;
    phase = "failed";
    chunks.length = 0;
    try {
      if (recorder && recorder.state !== "inactive") recorder.stop();
    } catch {
    }
    clean3();
    rejectReady(error2);
    rejectResult(error2);
  }
  function pushData(event) {
    const data = event.data;
    if (phase === "failed" || phase === "done" || !data?.size) return;
    if (data.type) {
      dataMime = data.type;
      if (data.type.includes("codecs=")) actualMime = data.type;
    }
    bytes2 += data.size;
    if (bytes2 > MAX_CAPTURE_BYTES) {
      fail(Error("This replay exceeded the browser\u2019s local recording size limit."));
      return;
    }
    chunks.push(data);
  }
  function stopComplete() {
    if (phase === "failed" || phase === "done") return;
    if (!resultRequested) {
      fail(Error("The recording stopped before the replay finished."));
      return;
    }
    if (!chunks.length) {
      fail(Error("The encoder returned an empty replay video."));
      return;
    }
    const gotType = (dataMime || actualMime).toLowerCase().split(";")[0];
    const wantedType = "video/" + selected2.extension;
    if (gotType !== wantedType) {
      fail(Error("The browser returned a different video container."));
      return;
    }
    const blob = new Blob(chunks, { type: wantedType });
    const filename = filenameFor(title2, difficulty, selected2.extension);
    phase = "done";
    clean3();
    resolveReady();
    chunks.length = 0;
    resolveResult({ blob, filename, type: blob.type, codecType: actualMime, extension: selected2.extension, startupWait, expectedDuration });
  }
  return {
    type: selected2.type,
    extension: selected2.extension,
    format: selected2,
    get error() {
      return terminalError;
    },
    ready,
    start(gain) {
      if (phase !== "ready") throw terminalError ?? Error("The replay recorder has already been started.");
      if (!gain || typeof gain.connect !== "function") throw Error("The replay audio source is missing.");
      try {
        destination = audioContext2.createMediaStreamDestination();
        try {
          stream = canvas2.captureStream(0);
        } catch {
        }
        const videoTrack = stream?.getVideoTracks()[0];
        if (typeof videoTrack?.requestFrame === "function") requestFrame = videoTrack.requestFrame.bind(videoTrack);
        else {
          for (const track of stream?.getTracks() ?? []) track.stop();
          stream = canvas2.captureStream(FPS);
        }
        for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
        if (!stream.getVideoTracks().length || !stream.getAudioTracks().length) throw Error("Replay requires one video and one audio track.");
        sourceGain = gain;
        gain.connect(destination);
        recorder = new Recorder(stream, { mimeType: selected2.type, videoBitsPerSecond: videoBitrate(duration), audioBitsPerSecond: 16e4, videoKeyFrameIntervalDuration: 2e3 });
        recorder.onstart = () => {
          startupWait = Math.max(0, (performance.now() - startStamp) / 1e3);
          clearTimeout(startTimer);
          clearInterval(primerTimer);
          resolveReady();
        };
        recorder.ondataavailable = pushData;
        recorder.onstop = stopComplete;
        recorder.onerror = (e) => fail(Error(e.error?.message || "The browser could not encode the replay video."));
        phase = "recording";
        startTimer = setTimeout(() => fail(Error("The video recorder could not start in time.")), 4e3);
        expectedDuration = Number.isFinite(duration) && Number.isFinite(primingFrame?.intro?.total) ? duration + primingFrame.intro.total : 0;
        startStamp = performance.now();
        recorder.start(1e3);
        requestFrame?.();
        if (selected2.extension === "webm") primerTimer = setInterval(() => {
          paintReplayVideoFrame(context, layout, primingFrame);
          requestFrame?.();
        }, 1e3 / FPS);
        if (terminalError) throw terminalError;
        actualMime = recorder.mimeType || selected2.type;
      } catch (e) {
        fail(e instanceof Error ? e : Error("The browser could not start the replay encoder."));
        throw terminalError;
      }
    },
    draw(state2) {
      if (phase === "ready" || phase === "recording") {
        primingFrame = state2;
        paintReplayVideoFrame(context, layout, state2);
        requestFrame?.();
      }
    },
    pause() {
      if (phase === "recording" && recorder.state === "recording") recorder.pause();
    },
    resume() {
      if (phase === "recording" && recorder.state === "paused") recorder.resume();
    },
    finish() {
      if (phase === "ready") {
        fail(Error("The replay recorder was not started."));
        return result;
      }
      if (phase === "recording") {
        resultRequested = true;
        phase = "finishing";
        timer = setTimeout(() => fail(Error("The browser stopped responding while finishing the replay video.")), MAX_WAIT_MS);
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch (e) {
          fail(e);
        }
      }
      return result;
    },
    cancel() {
      fail(Error("Replay video recording cancelled."));
    }
  };
}

// src/song-import-menu.js
function chartModeFields(id, engine = DEFAULT_CHART_MODE) {
  return `<fieldset id="${id}" class="chart-mode"><legend>Chart mode</legend>
  <div class="chart-mode-options">${Object.entries(CHART_MODES).map(([key, { label: label2, description }]) => {
    const [tier, name] = label2.split(" \xB7 ");
    return `<label class="chart-mode-card"><input type="radio" name="${id}" value="${key}"${key === engine ? " checked" : ""}>
    <span class="chart-mode-copy"><span><small>${tier}</small><strong>${name}</strong></span>
    <span class="chart-mode-description">${description}</span></span></label>`;
  }).join("")}</div>
  <p class="muted chart-mode-help">Applies to new charts only.</p></fieldset>`;
}
var readChartMode = (fieldset) => chartMode(fieldset.querySelector("input:checked")?.value);
function createSongImportMenu({ modal: modal2, show, close, chooseFile, chooseYouTube, chooseOsu, chooseOsuFolder }) {
  const el = (id) => modal2.querySelector("#" + id);
  function open2(initialStem = null, initialCover = null, initialIntent = "auto", initialFlow = "generate", initialTrim = false, initialMode = DEFAULT_CHART_MODE) {
    let stem2 = initialStem, cover = initialCover, previewUrl = "", coverRevision = 0;
    let intent = initialIntent, flow = initialFlow, engine = chartMode(initialMode);
    const options2 = () => ({
      engine,
      trim: el("importTrimAudio").checked,
      stem: intent !== "manual" && CHART_MODES[engine].holds ? stem2 : null,
      ...intent === "manual" ? { manual: true } : {}
    });
    show(`<span class="eyebrow">FREE PLAY \xB7 LOCAL LIBRARY</span><h2 id="importTitle" data-dialog-title><span data-wordmark="import-generate"><span class="word-copy">Import or generate</span></span></h2>
   <div class="import-flow" role="group" aria-label="What do you want to do?">
    <button id="pickSongGenerate" type="button" class="secondary" aria-pressed="false"><span data-wordmark="generate-audio"><span class="word-copy">Generate from audio</span></span></button>
    <button id="pickMapImport" type="button" class="secondary" aria-pressed="false"><span data-wordmark="import-map"><span class="word-copy">Import a map</span></span></button>
   </div>
   <p id="importFlowHelp"></p>
   <fieldset id="importIntent" class="chart-mode import-intent"><legend>How do you want to chart it?</legend>
    <div class="import-intent-options">
     <label class="chart-mode-card"><input type="radio" name="importIntent" value="auto"${intent === "auto" ? " checked" : ""}>
      <span class="chart-mode-copy"><strong>Auto</strong><span class="chart-mode-description">Generate playable charts. Edit them afterward if you want.</span></span></label>
     <label class="chart-mode-card"><input type="radio" name="importIntent" value="manual"${intent === "manual" ? " checked" : ""}>
      <span class="chart-mode-copy"><strong>Manual</strong><span class="chart-mode-description">Open a blank chart in Chart Studio.</span></span></label>
    </div>
   </fieldset>
   <label id="importTrimOption" class="import-trim-option"><input id="importTrimAudio" type="checkbox"${initialTrim ? " checked" : ""}><span><strong>Trim intro or outro</strong><small>Choose the part to keep after selecting one song. The original stays unchanged.</small></span></label>
   <h3 id="importSourceHeading" class="import-source-heading">Choose a source</h3>
   <div class="song-import-sources" role="group" aria-labelledby="importSourceHeading">
    <button id="chooseImportFile" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h7l2 2h9v10H3z M3 7V5h7l2 2h7v2"/></svg></span><span><strong id="importLocalLabel">Import files</strong><small id="importLocalHelp"></small></span><span aria-hidden="true">\u2192</span></button>
    <button id="importYouTube" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16v14H4z M10 9l5 3-5 3z"/></svg></span><span><strong>Import from YouTube or SoundCloud</strong><small>Paste a link to a public track or video from a supported platform.</small></span><span aria-hidden="true">\u2192</span></button>
    <button id="chooseOsuPackage" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 5h14v14H5z M9 5v14 M12 5v14 M15 5v14"/></svg></span><span><strong>Choose map files</strong><small>PulseFour (.pfmap), osu!mania 4K (.osz), or one .osu with its original audio.</small></span><span aria-hidden="true">\u2192</span></button>
    <button id="chooseOsuFolder" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h7l2 2h9v10H3z M9 13l3 3 3-3 M12 11v5"/></svg></span><span><strong>Choose osu! Songs folder</strong><small>Find existing 4K osu!mania maps in a folder you select.</small></span><span aria-hidden="true">\u2192</span></button>
   </div>
   <details id="importCoverOptions" class="song-import-options"${cover ? " open" : ""}>
    <summary>Optional cover for a local file</summary>
    <div class="import-cover-row">
     <img id="importCoverPreview" alt="" hidden>
     <div><label for="importCoverFile">Cover image</label><input id="importCoverFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
     <p id="importCoverStatus" role="status">If you skip this, PulseFour uses the artwork embedded in the audio file, if available.</p>
     <button id="clearImportCover" type="button" class="secondary" hidden>Remove selected cover</button></div>
    </div>
   </details>
   <details id="importChartOptions" class="song-import-options">
    <summary>Chart options <span id="importModeSummary"></span></summary>
    ${chartModeFields("importEngine", engine)}
    <div id="holdGuide" class="song-import-guide"><label>Optional hold guide <input id="guideFile" type="file" accept="audio/*,.wav,.flac,.mp3,.ogg"></label>
    <small>Single audio file only. Use an isolated part of the same song with the same start and length.</small>
    <div class="song-import-guide-row"><small id="guideNote" role="status"></small><button type="button" class="secondary" id="clearGuide">Clear guide</button></div></div>
   </details>
   <div class="modal-actions"><button type="button" class="secondary" id="cancelSongImport"><span data-wordmark="cancel"><span class="word-copy">Cancel</span></span></button></div>`, {
      chooseImportFile: () => chooseFile({ ...options2(), artworkOverride: cover?.blob }),
      chooseOsuPackage: chooseOsu,
      chooseOsuFolder,
      pickMapImport: () => {
        flow = "import";
        syncIntent();
      },
      pickSongGenerate: () => {
        flow = "generate";
        syncIntent();
      },
      importYouTube: () => {
        cleanupCover();
        const picked = options2();
        chooseYouTube(picked, () => open2(stem2, cover, intent, flow, picked.trim, picked.engine));
      },
      clearGuide: () => {
        stem2 = null;
        el("guideFile").value = "";
        sync();
      },
      clearImportCover: () => {
        coverRevision++;
        cover = null;
        el("importCoverFile").value = "";
        showCover();
      },
      cancelSongImport: close
    });
    const picker = el("importCoverFile");
    function cleanupCover() {
      coverRevision++;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = "";
      modal2.removeEventListener("close", cleanupCover);
    }
    function showCover(error2 = "") {
      const preview2 = el("importCoverPreview");
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = cover ? URL.createObjectURL(cover.blob) : "";
      preview2.hidden = !cover;
      if (cover) preview2.src = previewUrl;
      else preview2.removeAttribute("src");
      el("clearImportCover").hidden = !cover;
      el("chooseImportFile").disabled = false;
      el("importCoverStatus").textContent = error2 || (cover ? `Selected: ${cover.name}` : "If you skip this, PulseFour uses the artwork embedded in the audio file, if available.");
    }
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      const rev = ++coverRevision;
      el("chooseImportFile").disabled = true;
      el("importCoverStatus").textContent = "Checking cover image\u2026";
      try {
        const blob = await normalizeTrackArtwork(file);
        if (rev !== coverRevision || !picker.isConnected || !modal2.open) return;
        cover = { blob, name: file.name };
        showCover();
      } catch (e) {
        if (rev !== coverRevision || !picker.isConnected || !modal2.open) return;
        picker.value = "";
        showCover(e.message);
      }
    };
    modal2.addEventListener("close", cleanupCover, { once: true });
    showCover();
    function sync() {
      const mode = CHART_MODES[engine];
      el("importModeSummary").textContent = mode.label;
      el("holdGuide").hidden = !mode.holds;
      el("guideFile").disabled = !mode.holds;
      el("clearGuide").hidden = !stem2;
      el("guideNote").textContent = stem2 ? `Selected: ${stem2.name}` : "No guide selected.";
    }
    el("guideFile").onchange = () => {
      stem2 = el("guideFile").files[0] ?? null;
      sync();
    };
    el("importEngine").onchange = () => {
      engine = readChartMode(el("importEngine"));
      sync();
    };
    function syncIntent() {
      const generate = flow === "generate";
      el("pickMapImport").setAttribute("aria-pressed", String(!generate));
      el("pickSongGenerate").setAttribute("aria-pressed", String(generate));
      el("importFlowHelp").textContent = generate ? "Create a new chart from audio. Your library stays on this device." : "Add existing charts to your local library without changing their notes.";
      for (const id of ["importIntent", "importTrimOption", "chooseImportFile", "importYouTube", "importCoverOptions"]) el(id).hidden = !generate;
      for (const id of ["chooseOsuPackage", "chooseOsuFolder"]) el(id).hidden = generate;
      const trim2 = el("importTrimAudio").checked;
      el("importLocalLabel").textContent = intent === "auto" && !trim2 ? "Choose audio files" : "Choose an audio file";
      el("importLocalHelp").textContent = trim2 ? "Preview one song and choose what to keep." : intent === "auto" ? "Generate charts for one or more songs." : "Choose one song for Chart Studio.";
      el("importChartOptions").hidden = !generate || intent === "manual";
    }
    el("importIntent").onchange = () => {
      intent = el("importIntent").querySelector("input:checked")?.value ?? "auto";
      syncIntent();
    };
    el("importTrimAudio").onchange = syncIntent;
    sync();
    syncIntent();
    el(flow === "generate" ? "pickSongGenerate" : "pickMapImport").focus({ preventScroll: true });
  }
  return open2;
}

// src/sound-settings.js
var voices2 = ["original", "soft", "arcade"];
var eventLabels = { hover: "Menu hover", generated: "Generation complete", hit: "Note hit" };
var options = '<option value="original">Original</option><option value="soft">Soft</option><option value="arcade">Arcade</option>';
var preview = (id) => `<button type="button" class="secondary sound-fx-preview" data-sound-preview="${id}" aria-label="Preview ${eventLabels[id].toLowerCase()} sound"><svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M5 3.2a.8.8 0 0 1 1.2-.7l7 4.8a.8.8 0 0 1 0 1.4l-7 4.8a.8.8 0 0 1-1.2-.7Z"/></svg>Preview</button>`;
var mix = (key, label2) => `<label class="sound-fx-mix"><span>${label2}</span><span class="sound-fx-control"><input type="range" min="0" max="1" step=".01" id="sound-fx-${key}" data-sound-value="${key}"><output for="sound-fx-${key}" data-sound-percent="${key}" aria-hidden="true"></output></span></label>`;
var uiEvent = (id) => `<div class="sound-fx-event"><label class="sound-fx-toggle"><span>${eventLabels[id]}</span><input type="checkbox" class="settings-switch" data-sound-value="${id}"></label>${preview(id)}</div>`;
var gameEvent = (id) => `<div class="sound-fx-event sound-fx-event--voice"><label class="sound-fx-toggle"><span>${eventLabels[id]}</span><input type="checkbox" class="settings-switch" data-sound-value="${id}"></label><label class="sound-fx-voice"><span class="sound-fx-sr">${eventLabels[id]} sound</span><select data-sound-value="${id}Voice">${options}</select></label>${preview(id)}</div>`;
var soundSettingsMarkup = `<div class="sound-fx" data-sound-settings>
 <section class="settings-group sound-fx-group" aria-labelledby="sound-fx-interface">
  <h4 id="sound-fx-interface">Interface sounds</h4>
  ${mix("uiVolume", "Interface effects volume")}
  ${uiEvent("hover")}${uiEvent("generated")}
 </section>
 <section class="settings-group sound-fx-group" aria-labelledby="sound-fx-gameplay">
  <h4 id="sound-fx-gameplay">Gameplay sounds</h4>
  ${mix("gameVolume", "Gameplay effects volume")}
  ${gameEvent("hit")}
 </section>
</div>`;
function mountSoundSettings({ root, onPreview = () => {
} }) {
  const scope2 = root?.matches("[data-sound-settings]") ? root : root?.querySelector("[data-sound-settings]");
  if (!scope2) throw new Error("Sound settings controls are missing");
  const fields = Object.fromEntries([...scope2.querySelectorAll("[data-sound-value]")].map((field) => [field.dataset.soundValue, field]));
  const volume = (value, fallback = 0.35) => typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
  const voice = (value) => voices2.includes(value) ? value : "original";
  const read = () => ({
    hover: fields.hover.checked,
    generated: fields.generated.checked,
    hit: fields.hit.checked,
    uiVolume: volume(fields.uiVolume.valueAsNumber),
    gameVolume: volume(fields.gameVolume.valueAsNumber),
    hitVoice: voice(fields.hitVoice.value)
  });
  function syncVolume(key) {
    const value = Math.round(volume(fields[key].valueAsNumber) * 100) + "%";
    scope2.querySelector(`[data-sound-percent="${key}"]`).value = value;
    fields[key].setAttribute("aria-valuetext", value);
  }
  for (const key of ["uiVolume", "gameVolume"]) fields[key].addEventListener("input", () => syncVolume(key));
  for (const button of scope2.querySelectorAll("[data-sound-preview]")) button.addEventListener("click", () => onPreview(button.dataset.soundPreview, read()));
  return {
    set(config = {}) {
      for (const key of Object.keys(eventLabels)) fields[key].checked = config[key] === true;
      fields.hitVoice.value = voice(config.hitVoice);
      for (const key of ["uiVolume", "gameVolume"]) {
        fields[key].value = String(volume(config[key]));
        syncVolume(key);
      }
    },
    read
  };
}

// src/timing-calibration.js
var CALIBRATION = Object.freeze({
  interval: 0.65,
  leadIn: 0.45,
  warmup: 3,
  measured: 9,
  minSamples: 7,
  window: 0.295,
  maxOffset: 250
});
var CALIBRATION_KEYS = /^(Space|Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Up|Down))$/;
var median = (sorted2) => {
  const m = sorted2.length >>> 1;
  return sorted2.length % 2 ? sorted2[m] : (sorted2[m - 1] + sorted2[m]) / 2;
};
var percentile = (sorted2, p) => {
  const x = (sorted2.length - 1) * p, i = Math.floor(x);
  return sorted2[i] + (x - i) * (sorted2[Math.min(sorted2.length - 1, i + 1)] - sorted2[i]);
};
function calibrationBeat(audioTime, firstBeat, { interval, warmup, measured, window: window2 } = CALIBRATION) {
  if (!Number.isFinite(audioTime) || !Number.isFinite(firstBeat)) return null;
  const index = Math.round((audioTime - firstBeat) / interval);
  if (index < 0 || index >= warmup + measured) return null;
  const delta = audioTime - (firstBeat + index * interval);
  return Math.abs(delta) <= window2 ? { index, measured: index >= warmup, deltaMs: 1e3 * delta } : null;
}
function calibrationTapTime(audioTime, eventStamp, performanceNow) {
  if (!Number.isFinite(audioTime)) return null;
  if (!Number.isFinite(eventStamp) || !Number.isFinite(performanceNow) || eventStamp <= 0) return audioTime;
  const dispatchAge = performanceNow - eventStamp;
  if (dispatchAge < -5 || dispatchAge > 1e3) return audioTime;
  if (dispatchAge > 120) return null;
  return audioTime - Math.max(0, dispatchAge) / 1e3;
}
function suggestTimingOffset(tapDeltasMs) {
  const data = Array.from(tapDeltasMs ?? []).filter((n) => Number.isFinite(n) && Math.abs(n) <= CALIBRATION.window * 1e3).sort((a, b) => a - b);
  if (data.length < CALIBRATION.minSamples) return { ok: false, reason: "samples", count: data.length };
  const rawMedian = median(data);
  const mad = median(data.map((x) => Math.abs(x - rawMedian)).sort((a, b) => a - b));
  const cutoff = Math.min(100, Math.max(31, 3 * 1.4826 * mad));
  const inliers = data.filter((x) => Math.abs(x - rawMedian) <= cutoff);
  if (inliers.length < CALIBRATION.minSamples || inliers.length / data.length < 0.75)
    return { ok: false, reason: "unstable", count: inliers.length };
  const center = median(inliers), spread = percentile(inliers, 0.9) - percentile(inliers, 0.1);
  const jitter = median(inliers.map((x) => Math.abs(x - center)).sort((a, b) => a - b));
  if (jitter > 27 || spread > 93) return { ok: false, reason: "unstable", count: inliers.length };
  const requested = -Math.round(center);
  const offsetMs = Math.max(-CALIBRATION.maxOffset, Math.min(CALIBRATION.maxOffset, requested)) || 0;
  return {
    ok: true,
    offsetMs,
    limited: offsetMs !== requested,
    count: inliers.length,
    rejected: data.length - inliers.length,
    jitterMs: Math.round(jitter)
  };
}
var timingCalibrationMarkup = `
 <section class="timing-calibration" id="timingCalibration" aria-labelledby="calibrationTitle">
  <div class="timing-calibration-header">
   <h4 id="calibrationTitle">Listen and tap</h4>
   <span class="timing-calibration-duration">8 seconds</span>
  </div>
  <p>Press <kbd>Space</kbd> or tap the button once per click. Follow the sound, not the screen.</p>
  <div class="timing-calibration-meter" data-cal="meter" aria-hidden="true">
   <span class="timing-calibration-bead" data-cal="bead"><svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 16h4l3-6 4 12 4-15 4 13 3-4h4"/></svg></span>
   <div><span class="timing-calibration-phase" data-cal="phase">Ready</span><span class="timing-calibration-caption" data-cal="caption">Your taps light up this meter.</span></div>
   <span class="timing-calibration-steps">${Array.from({ length: CALIBRATION.measured }, () => "<i></i>").join("")}</span>
  </div>
  <progress data-cal="progress" max="${CALIBRATION.measured}" value="0" aria-label="Measured taps" hidden></progress>
  <div class="timing-calibration-actions">
   <button type="button" class="primary timing-calibration-start" data-cal="start">Start calibration</button>
   <button type="button" class="primary timing-calibration-tap" data-cal="tap" hidden disabled>Tap</button>
   <button type="button" class="secondary" data-cal="cancel" hidden>Cancel calibration</button>
   <button type="button" class="primary" data-cal="use" hidden>Use this offset</button>
  </div>
  <small class="timing-calibration-note">Measures audio timing, not display lag.</small>
  <p class="timing-calibration-status" data-cal="status" role="status" aria-live="polite"></p>
 </section>`;
function createAudioContext() {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) throw Error("Timing calibration needs Web Audio.");
  return new Audio({ latencyHint: "interactive" });
}
function makeClick(ctx2) {
  const buffer = ctx2.createBuffer(1, Math.ceil(ctx2.sampleRate * 0.058), ctx2.sampleRate), samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / ctx2.sampleRate;
    const envelope = Math.min(1, t / 25e-4) * Math.exp(-t * 82);
    samples[i] = 0.15 * envelope * (Math.sin(t * 2 * Math.PI * 880) + 0.35 * Math.sin(t * 2 * Math.PI * 1370));
  }
  return buffer;
}
function closeAudio(ctx2) {
  try {
    Promise.resolve(ctx2?.close?.()).catch(() => {
    });
  } catch {
  }
}
function signed(n) {
  return n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0";
}
function mountTimingCalibration(root, { onApply = () => {
}, onStart = () => {
}, createAudioContext: audioFactory = createAudioContext, persistImmediately = false } = {}) {
  if (!root) throw Error("Timing calibration panel is missing.");
  const doc = root.ownerDocument, modal2 = root.closest("dialog");
  const el = (name) => root.querySelector(`[data-cal="${name}"]`);
  const startBtn = el("start"), tapBtn = el("tap"), cancelBtn = el("cancel"), useBtn = el("use"), progress = el("progress"), status = el("status");
  const meter = el("meter"), phase = el("phase"), caption = el("caption"), bead = el("bead");
  const steps = [...root.querySelectorAll(".timing-calibration-steps i")];
  let active = null, recommendation = null, destroyed = false, pulseAlt = false;
  if (persistImmediately) useBtn.textContent = "Save offset";
  function showMeter(state2, label2, detail, count = 0) {
    meter.dataset.state = state2;
    phase.textContent = label2;
    caption.textContent = detail;
    steps.forEach((step, i) => step.toggleAttribute("data-tapped", i < count));
    progress.value = count;
  }
  function pulse() {
    pulseAlt = !pulseAlt;
    bead.dataset.pulse = pulseAlt ? "a" : "b";
  }
  function setRunning(running, hasAudio = false) {
    startBtn.hidden = running;
    tapBtn.hidden = !running;
    tapBtn.disabled = !hasAudio;
    cancelBtn.hidden = !running;
    progress.hidden = !running;
  }
  function clean3(run) {
    if (!run) return;
    clearInterval(run.timer);
    for (const source of run.sources) {
      try {
        source.stop();
      } catch {
      }
      try {
        source.disconnect();
      } catch {
      }
    }
    run.sources.length = 0;
    closeAudio(run.context);
  }
  function stop(message2 = "") {
    const run = active;
    active = null;
    clean3(run);
    setRunning(false);
    progress.value = 0;
    if (run) {
      recommendation = null;
      useBtn.hidden = true;
      status.textContent = message2;
      showMeter("ready", "Ready", "Your taps light up this meter.");
    }
  }
  function cancel() {
    stop("Calibration cancelled. Your timing offset was not changed.");
    if (root.isConnected && !root.closest("[hidden]")) startBtn.focus({ preventScroll: true });
  }
  function complete(run) {
    if (active !== run) return;
    const focused = doc.activeElement;
    recommendation = suggestTimingOffset(run.taps.values());
    active = null;
    clean3(run);
    setRunning(false);
    startBtn.textContent = "Try again";
    useBtn.hidden = !recommendation.ok;
    if (recommendation.ok) {
      showMeter("complete", `${signed(recommendation.offsetMs)} ms`, "Recommended offset", recommendation.count);
      const instructions = persistImmediately ? "Save offset to apply it on this device." : "Use this offset to fill the setting, then save.";
      status.textContent = `Based on ${recommendation.count} steady taps.${recommendation.limited ? " At the timing adjustment limit." : ""} ${instructions}`;
      if (focused === tapBtn || focused === cancelBtn) useBtn.focus({ preventScroll: true });
    } else {
      showMeter("retry", "Try another pass", "Your timing offset has not changed.", recommendation.count);
      status.textContent = recommendation.reason === "samples" ? "Not enough taps matched a click. Try again and tap once on each beat." : "The taps were too uneven to recommend a reliable offset. Try again with a steady beat.";
      if (focused === tapBtn || focused === cancelBtn) startBtn.focus({ preventScroll: true });
    }
  }
  function update(run) {
    if (active !== run) return;
    if (!root.isConnected || root.closest("[hidden]") || modal2 && !modal2.open) {
      stop();
      return;
    }
    const elapsed = run.context.currentTime - run.firstBeat;
    if (elapsed >= CALIBRATION.interval * (CALIBRATION.warmup + CALIBRATION.measured - 1) + CALIBRATION.window + 0.04) {
      complete(run);
      return;
    }
    const collecting = elapsed >= CALIBRATION.interval * CALIBRATION.warmup - CALIBRATION.window;
    if (collecting && !run.collecting) {
      run.collecting = true;
      showMeter("listening", "Measuring", `Taps recorded: ${run.taps.size} / ${CALIBRATION.measured}`, run.taps.size);
      status.textContent = "Measuring. Keep tapping to the clicks.";
    }
  }
  async function start2() {
    if (active || destroyed) return;
    recommendation = null;
    useBtn.hidden = true;
    progress.value = 0;
    setRunning(true);
    showMeter("ready", "Starting audio", "Adjust your volume if needed.");
    status.textContent = "Starting audio\u2026";
    let run;
    try {
      onStart();
      const context = audioFactory();
      run = { context, firstBeat: void 0, sources: [], timer: null, taps: /* @__PURE__ */ new Map(), collecting: false };
      active = run;
      await context.resume?.();
      if (active !== run) return;
      if (context.state && context.state !== "running") throw Error("Audio did not start.");
      run.firstBeat = context.currentTime + CALIBRATION.leadIn;
      const click = makeClick(context);
      for (let i = 0; i < CALIBRATION.warmup + CALIBRATION.measured; i++) {
        const source = context.createBufferSource();
        source.buffer = click;
        source.connect(context.destination);
        run.sources.push(source);
        source.start(run.firstBeat + i * CALIBRATION.interval);
      }
      setRunning(true, true);
      showMeter("listening", "Warm-up", "Tap along. The first three clicks are practice.");
      status.textContent = "The first three clicks are practice.";
      tapBtn.focus({ preventScroll: true });
      run.timer = setInterval(() => update(run), 75);
    } catch {
      if (run && active !== run) return;
      stop();
      showMeter("retry", "Audio unavailable", "Your timing offset has not changed.");
      status.textContent = "Calibration audio could not start. Check your sound device and try again.";
    }
  }
  function tap(event) {
    const run = active;
    if (!run || !Number.isFinite(run.firstBeat)) return;
    pulse();
    const tapTime = calibrationTapTime(run.context.currentTime, event?.timeStamp, doc.defaultView?.performance?.now());
    if (tapTime === null) return;
    const match = calibrationBeat(tapTime, run.firstBeat);
    if (!match?.measured || run.taps.has(match.index)) return;
    run.taps.set(match.index, match.deltaMs);
    progress.value = run.taps.size;
    caption.textContent = `Taps recorded: ${run.taps.size} / ${CALIBRATION.measured}`;
    steps[run.taps.size - 1]?.setAttribute("data-tapped", "");
  }
  function key(e) {
    if (!active || e.isComposing) return;
    if (e.code === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancel();
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey || !CALIBRATION_KEYS.test(e.code)) return;
    if (e.target?.matches?.('input,select,textarea,[contenteditable="true"]') && !root.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) tap(e);
  }
  const pointer = (e) => {
    if (e.isPrimary !== false && e.button === 0) tap(e);
  };
  const syntheticClick = (e) => {
    if (e.detail === 0) tap(e);
  };
  const visibility = () => {
    if (doc.hidden && active) stop("Calibration cancelled because the page became hidden.");
  };
  const use = () => {
    if (!recommendation?.ok) return;
    const { offsetMs } = recommendation;
    recommendation = null;
    useBtn.hidden = true;
    onApply(offsetMs);
    showMeter("complete", `${signed(offsetMs)} ms`, persistImmediately ? "Saved on this device" : "Ready to save in Settings", Number(progress.value));
    status.textContent = persistImmediately ? `${signed(offsetMs)} ms saved on this device.` : `${signed(offsetMs)} ms is set in the Timing field. Save settings to keep it.`;
    startBtn.focus({ preventScroll: true });
  };
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stop();
    doc.removeEventListener("keydown", key, true);
    doc.removeEventListener("visibilitychange", visibility);
    modal2?.removeEventListener("close", destroy);
    startBtn.removeEventListener("click", start2);
    tapBtn.removeEventListener("pointerdown", pointer);
    tapBtn.removeEventListener("click", syntheticClick);
    cancelBtn.removeEventListener("click", cancel);
    useBtn.removeEventListener("click", use);
  }
  startBtn.addEventListener("click", start2);
  tapBtn.addEventListener("pointerdown", pointer);
  tapBtn.addEventListener("click", syntheticClick);
  cancelBtn.addEventListener("click", cancel);
  useBtn.addEventListener("click", use);
  doc.addEventListener("keydown", key, true);
  doc.addEventListener("visibilitychange", visibility);
  modal2?.addEventListener("close", destroy, { once: true });
  return { stop, destroy };
}

// src/skin-panel.js
var palette = ["#ee86be", "#50d1ff", "#a2e945", "#ffa766"];
var stages = { tap: "Tap note", head: "Hold head", body: "Hold body", tail: "Hold tail", idle: "Receptor", pressed: "Pressed receptor" };
var skinPanelMarkup = `
 <div class="skin-panel-presets"><button class="secondary" id="arrowPreset" type="button">Use Arrow Neon preset</button></div>
 <label class="settingrow">Notes &amp; receptors <select id="skinSelect"><option>Loading\u2026</option></select></label>
 <div id="skinPreview" class="skin-preview" aria-label="Note skin preview"></div>
 <label class="settingrow">HUD &amp; judgments <select id="hudSelect"><option>Loading\u2026</option></select></label>
 <div id="hudPreview" class="hud-preview" aria-label="HUD preview"></div>
 <p id="skinNotice" role="status"></p>
 <details class="skin-tools"><summary>Import an osu!mania 4K skin</summary>
   <p>Choose an .osk/.zip, or select an extracted folder. Static sprites are stored in this browser, never uploaded. The osu! layout and animations do not transfer.</p>
   <label>Skin package <input type="file" id="skinArchive" accept=".osk,.zip" aria-label="Skin package"></label>
   <label>Extracted skin folder <input type="file" id="skinFolder" webkitdirectory multiple aria-label="Extracted skin folder"></label>
 </details>
 <details class="skin-tools"><summary>Build or export a skin</summary>
   <p>Start from the selected note skin, set lane colors or replace a PNG. Save locally, or download a 4-key .osk for osu!mania.</p>
   <label class="settingrow">Skin name <input id="builderName" type="text" maxlength="60" placeholder="My 4K skin"></label>
   <div id="builderColors" class="builder-colors">${palette.map((color2, i) => `<label>Lane ${i + 1}<input type="color" value="${color2}" data-lane="${i}"></label>`).join("")}</div>
   <label class="settingrow">Use custom lane colors <input type="checkbox" id="builderRecolor"></label>
   <div class="skin-replace"><label>Lane <select id="builderLane">${palette.map((_, i) => `<option value="${i}">${i + 1}</option>`).join("")}</select></label>
   <label>Sprite <select id="builderRole">${Object.entries(stages).map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select></label>
   <label>PNG <input id="builderImage" type="file" accept=".png,image/png"></label></div>
   <p id="builderImages">No PNG replacements.</p>
   <div class="modal-actions skin-builder-actions">
    <button class="secondary" id="previewSkinDraft" type="button">Preview changes</button>
    <button class="secondary" id="clearSkinDraft" type="button">Clear changes</button>
    <button class="secondary" id="saveLocalSkin" type="button">Save as local skin</button>
    <button class="secondary" id="exportSkin" type="button">Download .osk</button>
   </div>
 </details>
 <p id="skinActionStatus" role="status"></p>`;
function mountSkinPanel({ el, saveButton, notes, hud }) {
  const selectors = { notes: el("skinSelect"), hud: el("hudSelect") };
  const status = el("skinActionStatus"), notice = el("skinNotice"), sprites = el("skinPreview"), feedback = el("hudPreview");
  let choices = { notes, hud }, models = {}, token = 0, busy2 = false;
  const replaces = /* @__PURE__ */ new Map();
  const connected = () => selectors.hud.isConnected;
  function enable() {
    const ring = Object.values(models).length < 2 || busy2;
    saveButton.disabled = ring;
    for (const id of ["arrowPreset", "skinArchive", "skinFolder"]) el(id).disabled = busy2;
    for (const id of ["saveLocalSkin", "exportSkin", "previewSkinDraft"]) el(id).disabled = ring || models.notes?.native;
  }
  async function previews() {
    const nonce = ++token;
    models = {};
    enable();
    notice.textContent = "Loading skin previews\u2026";
    let failed = false;
    try {
      const use = async (id) => await loadSkin(id).catch(async () => {
        failed = true;
        return loadSkin("arrow-neon");
      });
      const [noteSkin, hudSkin] = await Promise.all([use(selectors.notes.value), use(selectors.hud.value)]);
      if (!connected() || nonce !== token) return;
      models = { notes: noteSkin, hud: hudSkin };
      choices = { notes: noteSkin.id, hud: hudSkin.id };
      selectors.notes.value = choices.notes;
      selectors.hud.value = choices.hud;
      refreshSelectMenus(el("skinSelect").closest("dialog"));
      drawPreview(sprites, noteSkin);
      feedback.replaceChildren();
      if (hudSkin.native) {
        const sample2 = document.createElement("span");
        sample2.textContent = "PERFECT \xB7 0000000";
        feedback.append(sample2);
      } else {
        for (const [alt, id] of [["Perfect", hudSkin.judgments.Perfect], ["Score", hudSkin.hud.score]]) {
          const sample2 = new Image();
          sample2.alt = alt;
          sample2.src = skinSpriteURL(hudSkin, id);
          feedback.append(sample2);
        }
      }
      notice.textContent = failed ? "A skin could not be loaded. Arrow Neon is selected." : noteSkin.native ? "Minimal notes are available for compatibility. Choose a sprite-based skin to export." : "Notes and HUD can be combined independently.";
    } catch (e) {
      if (connected() && nonce === token) notice.textContent = e.message;
    } finally {
      if (connected() && nonce === token) enable();
    }
  }
  async function refresh(next = choices) {
    const [base2, local] = await Promise.all([listSkins(), listManiaSkins().catch(() => [])]);
    if (!connected()) return;
    for (const role of ["notes", "hud"]) {
      const items2 = [...base2, ...local.filter((item) => role === "notes" || item.hasHud)];
      const select = selectors[role];
      select.replaceChildren(...items2.map((item) => new Option(item.native ? "Minimal (legacy)" : item.name + (item.local ? " \xB7 local" : ""), item.id)));
      select.value = items2.some((item) => item.id === next[role]) ? next[role] : "arrow-neon";
    }
    await previews();
  }
  function reset() {
    if (!connected()) return;
    if (selectors.notes.options.length === 1) {
      choices = { notes: "arrow-neon", hud: "arrow-neon" };
      return;
    }
    selectors.notes.value = selectors.hud.value = "arrow-neon";
    refreshSelectMenus(el("skinSelect").closest("dialog"));
    void previews();
  }
  function slotStatus() {
    el("builderImages").textContent = replaces.size === 0 ? "No PNG replacements." : [...replaces.keys()].map((k) => {
      const [role, lane] = k.split(" ");
      return stages[role] + " " + (1 + Number(lane));
    }).join(" \xB7 ");
  }
  async function run(action) {
    if (busy2) return;
    busy2 = true;
    status.textContent = "Working\u2026";
    enable();
    try {
      const msg = await action();
      if (connected()) status.textContent = msg;
    } catch (e) {
      if (connected()) status.textContent = e.message || String(e);
    } finally {
      busy2 = false;
      if (connected()) enable();
    }
  }
  const importing = (input) => run(async () => {
    const skin = await importManiaSkin(input);
    await refresh({ notes: skin.id, hud: choices.hud });
    return "Skin saved locally. Save settings to use it in a run.";
  });
  el("arrowPreset").onclick = reset;
  selectors.notes.onchange = selectors.hud.onchange = () => void previews();
  el("skinArchive").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) void importing(file);
  };
  el("skinFolder").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (files.length) void importing(files);
  };
  el("builderImage").onchange = (e) => {
    const file = e.target.files[0], slot = el("builderRole").value + " " + el("builderLane").value;
    e.target.value = "";
    if (!file) return;
    void run(async () => {
      if (!/\.png$/i.test(file.name) || file.size > 2 * 1024 * 1024) throw Error("Choose a PNG up to 2 MB.");
      const header = new DataView(await file.slice(0, 24).arrayBuffer());
      if (header.byteLength < 24 || header.getUint32(0) !== 2303741511 || header.getUint32(4) !== 218765834) throw Error("This is not a PNG image.");
      const w = header.getUint32(16), h = header.getUint32(20);
      if (w < 1 || h < 1 || w > 2048 || h > 2048) throw Error("PNG dimensions must not exceed 2048 \xD7 2048.");
      const graphic = await createImageBitmap(file);
      const canvas2 = document.createElement("canvas");
      canvas2.width = graphic.width;
      canvas2.height = graphic.height;
      canvas2.getContext("2d").drawImage(graphic, 0, 0);
      graphic.close();
      replaces.set(slot, canvas2);
      if (connected()) slotStatus();
      return "PNG assigned to the selected lane and sprite.";
    });
  };
  el("previewSkinDraft").onclick = () => run(async () => {
    drawPreview(sprites, makeDraft().skin);
    return "Draft shown above. Save as a local skin to use it.";
  });
  el("clearSkinDraft").onclick = () => {
    replaces.clear();
    slotStatus();
    el("builderRecolor").checked = false;
    el("builderName").value = "";
    status.textContent = "";
    if (models.notes) drawPreview(sprites, models.notes);
  };
  function makeDraft() {
    const assets = {};
    for (const [slot, image2] of replaces) {
      const [role, lane] = slot.split(" ");
      (assets[role] ??= [])[Number(lane)] = image2;
    }
    const colors = el("builderRecolor").checked ? [...el("builderColors").querySelectorAll("input")].map((x) => x.value) : void 0;
    const name = el("builderName").value.trim() || models.notes?.name;
    return { skin: composeManiaSkin(models.notes, { name, colors, assets }), name };
  }
  async function exportDraft() {
    const { skin, name } = makeDraft();
    return exportManiaSkin(skin, { name, hudSkin: models.hud });
  }
  el("exportSkin").onclick = () => run(async () => {
    const { blob, filename } = await exportDraft();
    if (!connected()) return "";
    const href = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = href;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 3e3);
    return "Exported 4K sprites and skin.ini. Open the .osk with osu!.";
  });
  el("saveLocalSkin").onclick = () => run(async () => {
    const { blob, filename } = await exportDraft();
    const skin = await importManiaSkin(new File([blob], filename, { type: blob.type }));
    await refresh({ notes: skin.id, hud: choices.hud });
    replaces.clear();
    if (connected()) {
      slotStatus();
      el("builderRecolor").checked = false;
    }
    return "Custom skin saved locally. Save settings to equip it.";
  });
  enable();
  refresh().catch((e) => {
    if (connected()) {
      notice.textContent = e.message;
      saveButton.disabled = false;
    }
  });
  return { reset, selected: () => choices };
}

// src/settings-menu.js
var SETTINGS_SECTION = Object.freeze({ GENERAL: 0, TIMING: 2, DISPLAY: 4 });
var sections = [
  ["General", "Your profile and everyday preferences.", "M5 7h14M5 12h14M5 17h14"],
  ["Audio", "Balance game audio and song previews.", "M4 10v4h4l5 4V6l-5 4Zm12-1a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"],
  ["Timing", "Tune sync, scroll speed and the start countdown.", "M12 8v4l3 2m4-2a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z"],
  ["Controls", "Assign the four keys you play with.", "M3 7h18v10H3Zm3 3h1m2 0h1m2 0h1m2 0h1m2 0h1M7 14h10"],
  ["Display", "Customize the playfield and visibility.", "M4 5h16v11H4Zm5 15h6m-3-4v4"],
  ["Storage", "Keep control of the library on this device.", "M4 6h16v5H4Zm0 7h16v5H4Zm3-5h1m-1 7h1"],
  ["Skins", "Mix note and HUD styles or bring your own.", "m12 4 8 4-8 4-8-4Zm-8 8 8 4 8-4M4 16l8 4 8-4"]
];
var glyph = (path) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
var settingsPane = (i, content) => `<section class="settings-pane" id="settingsPane${i}" role="tabpanel" data-settings-pane="${i}" aria-labelledby="settingsTab${i}"${i ? " hidden" : ""}>
 <div class="settings-pane-heading"><h3>${sections[i][0]}</h3><p>${sections[i][1]}</p></div>
 ${content}
</section>`;
function makeSettings({ store: store2, save: save2, show, close, modal: modal2, keyName: keyName2, toast: toast2, onSave, onCalibrationStart, onHudEdit, onSoundPreview }) {
  return ({ fromPause = false, allowHudEdit = true, section = 0 } = {}) => {
    const s2 = store2.settings;
    const settingsDialog = modal2;
    const html = `<div class="settings-shell">
   <div class="settings-header">
    <div><span class="eyebrow">PERSONAL PREFERENCES</span><h2 id="settingsTitle"><span data-wordmark="settings"><span class="word-copy">Player settings</span></span></h2>${fromPause ? '<p class="settings-pause-context">Paused. HUD, scroll direction, hallway and volume apply now. Other changes apply to the next run.</p>' : ""}</div>
    <span class="settings-device" aria-label="Settings are stored on this device">${glyph("M6 4h12v16H6Zm5 13h2")}<span>THIS DEVICE</span></span>
   </div>
   <div class="settings-layout">
    <div class="settings-tabs" role="tablist" aria-label="Settings categories">${sections.map(([name, , path], i) => `<button type="button" class="settings-tab" id="settingsTab${i}" role="tab" data-settings-section="${i}" aria-controls="settingsPane${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? "0" : "-1"}">${glyph(path)}<span data-wordmark="${name.toLowerCase()}"><span class="word-copy">${name}</span></span></button>`).join("")}</div>
    <div class="settings-scroll" id="settingsScroll">
     ${settingsPane(0, `
      <div class="settings-group">
       <label class="settingrow profile-nickname"><span class="settings-label">Player nickname<small>Used for new Free Play runs and replays.</small></span><input id="optNickname" type="text" maxlength="${MAX_NICKNAME_LENGTH}" placeholder="${DEFAULT_PLAYER_NAME}" autocomplete="off" spellcheck="false"></label>
       <label class="settingrow"><span class="settings-label">Auto-record runs<small>Save a video of each run on this device. Keep the game tab in focus.</small></span><input id="optAutoRecord" type="checkbox" class="settings-switch"></label>
       <label class="settingrow"><span class="settings-label">Auto-preview songs<small>Play a preview when you choose a song.</small></span><input id="optAutoplay" type="checkbox" class="settings-switch"></label>
      </div>
      <details class="settings-note settings-recording-details"><summary>How automatic recording works</summary><p>Download saved videos from Results or History. The game keeps up to five videos within 512 MiB. It uses MP4 when supported, otherwise WebM. Nothing is uploaded.</p></details>
     `)}
     ${settingsPane(1, `
      <div class="settings-group">
       <label class="settingrow"><span class="settings-label">Game volume<small>Music during a run.</small></span><span class="volume-control"><input id="optVolume" type="range" min="0" max="1" step=".01"><output for="optVolume"></output></span></label>
       <label class="settingrow"><span class="settings-label">Preview volume<small>Music in the song browser.</small></span><span class="volume-control"><input id="optPreviewVolume" type="range" min="0" max="1" step=".01"><output for="optPreviewVolume"></output></span></label>
      </div>
      ${soundSettingsMarkup}
     `)}
     ${settingsPane(2, `
      <div class="settings-group">
       <label class="settingrow"><span class="settings-label">Scroll lead<small>Lower values make the notes travel faster.</small></span><span class="settings-unit"><input id="optSpeed" type="number" min=".5" max="3" step=".05"><small>s</small></span></label>
       <label class="settingrow"><span class="settings-label">Timing offset<small>Try a negative value if your audio arrives late.</small></span><span class="settings-unit"><input id="optOffset" type="number" min="-250" max="250" step="1"><small>ms</small></span></label>
       ${timingCalibrationMarkup}
       <label class="settingrow"><span class="settings-label">Start countdown</span><select id="optCountdown"><option value="1">1 second</option><option value="3">3 seconds</option><option value="5">5 seconds</option></select></label>
      </div>
     `)}
     ${settingsPane(3, `
      <div id="bindKeys" class="key-bindings"></div>
      <p class="settings-note">Choose a primary and optional second key per lane. Press Delete to clear a second key, or Escape to cancel a binding.</p>
     `)}
     ${settingsPane(4, `
      <div class="settings-group">
       <label class="settingrow"><span class="settings-label">Menu theme<small>Calm uses softer art and accents. Vivid brings back the bright arcade palette.</small></span><select id="optMenuTheme"><option value="calm">Calm</option><option value="vivid">Vivid Arcade</option></select></label>
       <label class="settingrow"><span class="settings-label">Note direction<small>Choose how notes approach the hit line. Timing stays the same.</small></span><select id="optDirection">${Object.entries(SCROLL_DIRECTIONS).map(([id, label2]) => `<option value="${id}">${label2}</option>`).join("")}</select></label>
       <label class="settingrow"><span class="settings-label">Hallway artwork<small>Reduce background detail without changing notes.</small></span><select id="optHallway"><option value="full">Full</option><option value="dim">Dimmed</option><option value="off">Off</option></select></label>
       <label class="settingrow"><span class="settings-label">Input overlay<small>Show key presses in gameplay. Replays always show the recorded keys.</small></span><input id="optInputOverlay" type="checkbox" class="settings-switch"></label>
       <label class="settingrow"><span class="settings-label">Renderer</span><select id="optRenderer"><option value="auto">Auto (WebGL preferred)</option><option value="canvas">Canvas compatibility</option></select></label>
      </div>
      <div class="settings-note settings-hud-entry">
       <strong>In-game HUD editor</strong>
       <p>Move one widget, the whole HUD, or the playfield itself. Save display settings before opening the editor.</p>
       ${onHudEdit && allowHudEdit ? '<button id="openHudLiveEditor" type="button" class="secondary">Edit HUD in game</button>' : ""}
      </div>
     `)}
     ${settingsPane(5, `
      <div class="settings-note"><strong>Your library stays on this device.</strong><p>Imported audio and charts are stored in this browser profile for this address. There is no account, upload or sync. Clearing site data removes them; keep your original files.</p></div>
      <button id="keepLibrary" class="secondary settings-inline-action" type="button">Request persistent storage</button><p id="storageNotice" role="status"></p>
     `)}
     ${settingsPane(6, skinPanelMarkup)}
    </div>
   </div>
   <div class="settings-actions">
    <button id="resetOpts" class="settings-reset" type="button">Restore defaults</button>
    <div class="settings-commit"><button id="closeOpts" class="secondary" type="button"><span data-wordmark="cancel"><span class="word-copy">Cancel</span></span></button><button id="saveOpts" class="primary" type="button"><span data-wordmark="save-settings"><span class="word-copy">Save settings</span></span></button></div>
   </div>
  </div>`;
    const el = (id) => settingsDialog.querySelector("#" + id);
    const number3 = (id, lo, hi, fallback) => {
      const x = el(id).valueAsNumber;
      return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : fallback;
    };
    let keys = [...s2.keys], altKeys = [...s2.altKeys], awaiting = null, hudLayout = normalizeHudLayout(s2.hudLayout), hudVisibility = normalizeHudVisibility(s2.hudVisibility), playfieldPosition2 = s2.playfieldPosition;
    let soundOptions;
    const fields = { optMenuTheme: "menuTheme", optVolume: "volume", optPreviewVolume: "previewVolume", optSpeed: "speed", optOffset: "offset", optCountdown: "countdown", optHallway: "hallway", optDirection: "direction", optRenderer: "renderer" };
    const values = (p) => {
      for (const [id, key] of Object.entries(fields)) el(id).value = String(p[key]);
      soundOptions?.set(normalizeSoundFx(p.soundFx));
      el("optNickname").value = p.nickname;
      el("optAutoRecord").checked = p.autoRecordRuns;
      el("optAutoplay").checked = p.previewAutoplay;
      el("optInputOverlay").checked = p.hudVisibility?.inputOverlay ?? p.inputOverlay;
      refreshSelectMenus(modal2);
      for (const id of ["optVolume", "optPreviewVolume"]) el(id).nextElementSibling.value = Math.round(Number(el(id).value) * 100) + "%";
    };
    show(html, { saveOpts: () => {
      Object.assign(s2, {
        nickname: normalizeNickname(el("optNickname").value),
        menuTheme: el("optMenuTheme").value === "vivid" ? "vivid" : "calm",
        soundFx: normalizeSoundFx(soundOptions.read()),
        volume: number3("optVolume", 0, 1, 0.8),
        previewVolume: number3("optPreviewVolume", 0, 1, 0.6),
        speed: number3("optSpeed", 0.5, 3, 1.55),
        offset: number3("optOffset", -250, 250, 0),
        autoRecordRuns: el("optAutoRecord").checked,
        previewAutoplay: el("optAutoplay").checked,
        inputOverlay: el("optInputOverlay").checked,
        countdown: Number(el("optCountdown").value),
        hallway: el("optHallway").value,
        direction: el("optDirection").value,
        playfieldPosition: playfieldPosition2,
        renderer: el("optRenderer").value,
        skinId: panel2.selected().notes,
        hudId: panel2.selected().hud,
        keys: [...keys],
        altKeys: [...altKeys],
        hudLayout,
        hudVisibility
      });
      save2();
      close();
      onSave();
    }, closeOpts: close, resetOpts: () => {
      values(DEFAULT_SETTINGS);
      keys = [...DEFAULT_KEYS];
      altKeys = [...DEFAULT_ALT_KEYS];
      awaiting = null;
      renderKeys();
      panel2.reset();
      hudLayout = {};
      hudVisibility = {};
      playfieldPosition2 = CENTER_PLAYFIELD;
      calibration.stop();
    }, keepLibrary: async () => {
      const notice = el("storageNotice");
      try {
        const granted = await (navigator.storage?.persist?.() ?? false);
        notice.textContent = granted ? "Persistent storage is active for this site." : "The browser did not grant persistent storage. Imports are still stored locally.";
      } catch {
        notice.textContent = "Persistent storage is unavailable in this browser.";
      }
    } });
    soundOptions = mountSoundSettings({ root: settingsDialog, onPreview: onSoundPreview });
    const previousLabel = modal2.getAttribute("aria-labelledby");
    modal2.setAttribute("aria-labelledby", "settingsTitle");
    const panel2 = mountSkinPanel({ el, saveButton: el("saveOpts"), notes: s2.skinId, hud: s2.hudId });
    el("openHudLiveEditor")?.addEventListener("click", () => onHudEdit({ fromPause }));
    el("optInputOverlay").addEventListener("change", () => delete hudVisibility.inputOverlay);
    const calibration = mountTimingCalibration(el("timingCalibration"), { onStart: onCalibrationStart, onApply: (ms2) => {
      el("optOffset").value = String(ms2);
    } });
    function focusSlot(lane, slot) {
      el("bindKeys").querySelector(`button[data-lane="${lane}"][data-slot="${slot}"]`)?.focus();
    }
    function renderKeys() {
      el("bindKeys").replaceChildren(...keys.map((key, i) => {
        const row = document.createElement("div");
        row.className = "key-binding-card";
        const label2 = document.createElement("span");
        label2.className = "key-binding-lane";
        label2.textContent = `Lane ${i + 1}`;
        row.append(label2);
        [key, altKeys[i]].forEach((value, slot) => {
          const b = document.createElement("button"), kbd = document.createElement("kbd"), name = document.createElement("span");
          b.type = "button";
          b.className = "secondary";
          b.dataset.lane = i;
          b.dataset.slot = slot;
          name.textContent = slot === 0 ? "Primary" : "Second";
          const active2 = awaiting?.lane === i && awaiting.slot === slot;
          kbd.textContent = active2 ? "\u2026" : value ? keyName2(value) : "Unbound";
          b.append(name, kbd);
          b.setAttribute("aria-pressed", String(active2));
          b.setAttribute("aria-label", `Lane ${i + 1} ${name.textContent}: ${kbd.textContent}`);
          b.addEventListener("click", () => {
            awaiting = { lane: i, slot };
            renderKeys();
            focusSlot(i, slot);
          });
          row.append(b);
        });
        return row;
      }));
    }
    function capture(e) {
      if (!modal2.open || !awaiting) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      const { lane, slot } = awaiting;
      if (e.code === "Escape") {
        awaiting = null;
        renderKeys();
        focusSlot(lane, slot);
        return;
      }
      if (slot === 1 && (e.code === "Delete" || e.code === "Backspace")) altKeys[lane] = null;
      else {
        if (!isBindableKey(e.code) || bindingIsTaken({ keys, altKeys }, e.code, lane, slot)) {
          toast2("Choose a unique letter, number or arrow.");
          return;
        }
        (slot === 0 ? keys : altKeys)[lane] = e.code;
      }
      awaiting = null;
      renderKeys();
      focusSlot(lane, slot);
    }
    document.addEventListener("keydown", capture, true);
    const tablist = modal2.querySelector(".settings-tabs");
    const tabs = [...tablist.querySelectorAll("[data-settings-section]")], panes = [...modal2.querySelectorAll("[data-settings-pane]")];
    const compact = matchMedia("(max-width: 660px)");
    const orientation = () => tablist.setAttribute("aria-orientation", compact.matches ? "horizontal" : "vertical");
    orientation();
    compact.addEventListener("change", orientation);
    modal2.addEventListener("close", () => {
      document.removeEventListener("keydown", capture, true);
      compact.removeEventListener("change", orientation);
      if (modal2.getAttribute("aria-labelledby") === "settingsTitle") {
        if (previousLabel === null) modal2.removeAttribute("aria-labelledby");
        else modal2.setAttribute("aria-labelledby", previousLabel);
      }
    }, { once: true });
    let sectionPath = [0];
    let active = 0;
    function activate(i, focus = false, { record = true } = {}) {
      if (record && i !== active) {
        const previous = sectionPath.lastIndexOf(i);
        sectionPath = previous >= 0 ? sectionPath.slice(0, previous + 1) : [...sectionPath, i];
      }
      active = i;
      awaiting = null;
      renderKeys();
      for (const [index, tab2] of tabs.entries()) {
        tab2.setAttribute("aria-selected", String(index === i));
        tab2.tabIndex = index === i ? 0 : -1;
        panes[index].hidden = index !== i;
      }
      el("settingsScroll").scrollTop = 0;
      if (i !== 1) calibration.stop();
      if (focus) tabs[i].focus({ preventScroll: true });
      const rail = tablist.getBoundingClientRect(), selected2 = tabs[i].getBoundingClientRect();
      if (compact.matches) {
        if (selected2.right > rail.right) tablist.scrollLeft += selected2.right - rail.right;
        else if (selected2.left < rail.left) tablist.scrollLeft -= rail.left - selected2.left;
      } else if (selected2.bottom > rail.bottom) tablist.scrollTop += selected2.bottom - rail.bottom;
      else if (selected2.top < rail.top) tablist.scrollTop -= rail.top - selected2.top;
    }
    for (const [i, tab2] of tabs.entries()) tab2.onclick = () => activate(i);
    tablist.addEventListener("keydown", (e) => {
      const i = tabs.indexOf(e.target);
      if (i < 0) return;
      const move = compact.matches ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
      let next;
      if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      else if (Object.hasOwn(move, e.key)) next = (i + move[e.key] + tabs.length) % tabs.length;
      else return;
      e.preventDefault();
      activate(next, true);
    });
    values(s2);
    activate(section, true);
    for (const id of ["optVolume", "optPreviewVolume"]) el(id).oninput = (e) => e.target.nextElementSibling.value = Math.round(Number(e.target.value) * 100) + "%";
    return { back() {
      if (sectionPath.length === 1) return false;
      sectionPath.pop();
      activate(sectionPath.at(-1), true, { record: false });
      return true;
    } };
  };
}

// src/app.js
var REPLAY_COUNTDOWN = 3;
var $ = (id) => document.getElementById(id);
var set = (id, v) => $(id).textContent = v;
var DIFF = ["easy", "normal", "hard", "expert"];
var title = (s2) => s2[0].toUpperCase() + s2.slice(1);
var fmt = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
var keyName = keyLabel;
var activeStudio = null;
var pauseSettingsGame = null;
var liveHudEditor = null;
var tracks = [];
var custom = [];
var tab = "home";
var activeGameMode = DEFAULT_GAME_MODE;
var selected = null;
var diff = "normal";
var ctx = null;
var game = null;
var busy = false;
var toastTimer;
var loadToken = 0;
var rootTheme = document.documentElement;
var syncMenuTheme = () => {
  rootTheme.dataset.menuTheme = store.settings.menuTheme;
};
syncMenuTheme();
var soundFx = createSoundEffects({ getContext: () => ctx });
function warmEffects() {
  if (typeof AudioContext !== "function") return;
  void audioContext().then((ac) => soundFx.preload(ac)).catch(() => {
  });
}
function unlockEffects(event) {
  if (!event.isTrusted || event.repeat) return;
  document.removeEventListener("pointerdown", unlockEffects, true);
  document.removeEventListener("keydown", unlockEffects, true);
  if (Object.values(store.settings.soundFx).some((value) => value === true)) warmEffects();
}
document.addEventListener("pointerdown", unlockEffects, true);
document.addEventListener("keydown", unlockEffects, true);
document.addEventListener("pointerover", (event) => {
  if (game && !game.paused && !game.ended || event.pointerType === "touch" || document.hidden) return;
  const target = event.target.closest?.("button[data-ui-hover]");
  if (!target || target.matches(':disabled,[aria-disabled="true"]') || target.closest("[inert]")) return;
  if (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return;
  void soundFx.play("hover", store.settings.soundFx);
}, { passive: true });
var modal = $("modal");
var modalContent = $("modalContent");
var dismissButton = $("modalDismiss");
var settingsModal = $("settingsModal");
var settingsContent = $("settingsModalContent");
var settingsDismiss = $("settingsDismiss");
var playfieldPosition = mountPlayfieldPosition({ stage: $("stage"), slot: $("stageSlot"), space: $("game").querySelector(".game-layout"), root: $("game") });
var settingsNav = null;
function toast(s2) {
  set("toast", s2);
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 4e3);
}
function message(s2) {
  set("message", s2);
}
function modalOpen(html, handlers) {
  modalContent.innerHTML = html;
  modalContent.scrollTop = 0;
  const heading = modalContent.querySelector("[data-dialog-title],h2");
  if (heading) {
    heading.id = heading.id || "activeModalTitle";
    modal.setAttribute("aria-labelledby", heading.id);
  } else modal.removeAttribute("aria-labelledby");
  for (const [id, fn] of Object.entries(handlers)) $(id).onclick = fn;
  const label2 = game?.paused ? "Resume game" : game?.ended ? "Close results" : "Close dialog";
  dismissButton.setAttribute("aria-label", label2);
  dismissButton.title = label2;
  dismissButton.disabled = false;
  if (!modal.open) modal.showModal();
  enhanceSelectMenus(modal);
}
function closeModal() {
  if (modal.open) modal.close();
}
function dismissModal() {
  if (!modal.open) return;
  if (busy && $("songWorkProgress")) {
    const cancel = $("songWorkProgress").dataset.cancelOnDismiss === "true";
    closeModal();
    if (!cancel) toast("Still working. This will finish in the background.");
    return;
  }
  if (busy) return;
  if (game?.paused) {
    resume();
    return;
  }
  if (game?.ended) {
    leavePlaySession();
    return;
  }
  if (activeStudio?.root?.isConnected) {
    activeStudio.dismiss();
    return;
  }
  if (!game) closeModal();
}
function openSongWork(kind) {
  const osu = kind === "osu", native = kind === "native";
  const studio = kind === "studio", importing = kind !== "builtIn" && !studio;
  modalOpen(`<span class="eyebrow">FREE PLAY \xB7 LOCAL PROCESSING</span><h2>${native ? "Importing a shared map" : osu ? "Importing osu!mania maps" : studio ? "Opening Chart Studio" : importing ? "Importing song" : "Generating charts"}</h2>
  ${songWorkMarkup("songWorkProgress", kind)}
  <p class="song-work-note">${studio ? "Close this window to cancel opening the editor." : "Keep this tab open. You can hide this window while it finishes."}</p>`, {});
  const dismissLabel = studio ? "Cancel opening" : "Hide progress";
  dismissButton.setAttribute("aria-label", dismissLabel);
  dismissButton.title = dismissLabel;
  const root = $("songWorkProgress");
  root.dataset.cancelOnDismiss = String(studio);
  const step = (value) => {
    if (root.isConnected && modal.open) showSongWorkStep(root, value);
  };
  step(osu || native ? "read" : "decode");
  const open2 = () => root.isConnected && modal.open;
  const done = () => {
    if (open2()) closeModal();
  };
  const fail = (error2, retry) => {
    const detail = error2?.message || "This audio could not be processed.";
    if (!retry || !open2()) {
      if (open2()) done();
      toast(detail);
      return;
    }
    modalOpen('<span class="eyebrow">LOCAL SONG IMPORT</span><h2>Could not process this audio</h2><p id="linkProcessingError" class="pf-media-error" role="alert"></p><div class="modal-actions"><button type="button" class="primary" id="retryLinkImport">Back to link import</button><button type="button" class="secondary" id="closeLinkError">Close</button></div>', { retryLinkImport: retry, closeLinkError: closeModal });
    set("linkProcessingError", detail);
  };
  return { step, open: open2, done, fail };
}
dismissButton.onclick = dismissModal;
modal.addEventListener("cancel", (e) => {
  e.preventDefault();
  dismissModal();
});
var songPreview = setupSongPreview({
  element: $("songPreview"),
  decode,
  getContext: () => ctx,
  preferences: () => store.settings,
  available: () => !game && !busy && (tab === "free" || tab === "campaign"),
  format: fmt
});
set("menuKeys", store.settings.keys.map(keyName).join(" ") + " \xB7 4 KEY");
var importManager = mountImportManager({ host: $("importManager"), onRequestRemove: confirmSongRemoval });
function showSettingsModal(html, handlers) {
  settingsContent.innerHTML = html;
  settingsContent.scrollTop = 0;
  for (const [id, fn] of Object.entries(handlers)) settingsContent.querySelector("#" + id).onclick = fn;
  if (!settingsModal.open) settingsModal.showModal();
  enhanceSelectMenus(settingsModal);
}
var settings = makeSettings({
  store,
  save,
  show: showSettingsModal,
  close: closeSettings,
  modal: settingsModal,
  keyName,
  toast,
  onCalibrationStart: () => songPreview.pause(),
  onHudEdit: openLiveHudEdit,
  onSoundPreview: (event, cfg) => {
    void audioContext().then(() => soundFx.play(event, cfg, { preview: true })).catch(() => {
    });
  },
  onSave: () => {
    soundFx.stop();
    syncMenuTheme();
    syncLandingProfile();
    songPreview.refresh();
    set("menuKeys", store.settings.keys.map(keyName).join(" ") + " \xB7 4 KEY");
    if (game?.paused) {
      game.clock.gain.gain.value = store.settings.volume;
      if (!game.replay) game.appearance = readGameAppearance(game.skin.id, game.hudSkin.id);
      $("game").dataset.hallway = game.appearance.hallway;
      syncGameHud(game);
      paintHudEditStill(game);
    }
  }
});
function closeSettings() {
  const g = pauseSettingsGame;
  pauseSettingsGame = null;
  settingsNav = null;
  if (settingsModal.open) settingsModal.close();
  if (g && game === g && g.paused && !g.ended) {
    const button = $("pauseOptions");
    if (!button || !modal.open || g.videoNotice) showPauseMenu(g);
    $("pauseOptions")?.focus({ preventScroll: true });
  }
}
function settingsBack() {
  if (!settingsNav?.back()) closeSettings();
}
settingsDismiss.onclick = closeSettings;
var settingsBackdropPointer = null;
function isSettingsBackdrop(e) {
  if (e.target !== settingsModal) return false;
  const { left, right, top, bottom } = settingsModal.getBoundingClientRect();
  return e.clientX < left || e.clientX >= right || e.clientY < top || e.clientY >= bottom;
}
settingsModal.addEventListener("pointerdown", (e) => {
  settingsBackdropPointer = e.isPrimary && e.button === 0 && isSettingsBackdrop(e) ? e.pointerId : null;
});
settingsModal.addEventListener("pointercancel", () => {
  settingsBackdropPointer = null;
});
settingsModal.addEventListener("close", () => {
  settingsBackdropPointer = null;
});
settingsModal.addEventListener("click", (e) => {
  const fromBackdrop = settingsBackdropPointer !== null;
  settingsBackdropPointer = null;
  if (fromBackdrop && e.detail > 0 && isSettingsBackdrop(e)) closeSettings();
});
settingsModal.addEventListener("cancel", (e) => {
  e.preventDefault();
  settingsBack();
});
function openSettings({ section = 0 } = {}) {
  if (settingsModal.open || game?.videoFormat) return;
  if (!game && tab === "home" && !modal.open) saveLandingProfile();
  songPreview.pause();
  const activeGame = game;
  if (activeGame?.started && !activeGame.ended && (!activeGame.paused || activeGame.resumeDeadline != null)) pause();
  pauseSettingsGame = activeGame && !activeGame.ended ? activeGame : null;
  const fromPause = Boolean(activeGame?.paused && !activeGame.ended);
  settingsDismiss.setAttribute("aria-label", fromPause ? "Back to pause" : "Close settings");
  settingsDismiss.title = fromPause ? "Back to pause" : "Close settings";
  settingsNav = settings({ fromPause, section, allowHudEdit: !modal.open || fromPause });
}
function openPauseSettings(g) {
  if (game === g && g.paused && !g.ended) openSettings();
}
function paintHudEditStill(g) {
  const t = g.clock.now() + g.prefs.offset / 1e3;
  g.stage.draw(g.engine.notes, t, g.prefs.speed, g.pressed, g.prefs.keys.map(keyName), g.engine.holds);
  renderInputs(g);
  set("score", String(g.engine.score).padStart(7, "0"));
  set("accuracy", g.engine.accuracy.toFixed(2) + "%");
  set("maxCombo", g.engine.maxCombo);
  set("elapsed", fmt(g.clock.now()));
  for (const j of JUDGES) set("judge" + j, g.engine.counts[j]);
  $("bar").style.width = `${Math.max(0, Math.min(100, g.clock.now() / g.clock.buffer.duration * 100))}%`;
}
function setHudEditorTransport(playing) {
  const g = game;
  if (!liveHudEditor || !g?.editorPreview || g.paused === !playing) return;
  if (playing) {
    if (g.clock.position >= g.clock.buffer.duration) {
      g.clock.position = 0;
      g.engine = new JudgeEngine(g.chart);
      g.recorder = createRunRecorder();
      g.lastEvent = -10;
      g.pressed.fill(false);
      for (const lane of g.inputs) lane.clear();
      set("judgment", "");
      set("combo", "");
      set("holdStatus", "");
      $("judgment").style.removeProperty("--badge");
    }
    g.paused = false;
    g.clock.start(g.clock.position);
    frame();
  } else {
    g.clock.pause();
    g.paused = true;
    cancelAnimationFrame(g.raf);
    paintHudEditStill(g);
  }
  liveHudEditor.controls?.setPlaying?.(playing);
}
function closeLiveHudEditor(saveDraft) {
  const editor = liveHudEditor;
  if (!editor) return;
  if (saveDraft) {
    const next = editor.draft;
    store.settings.hudLayout = normalizeHudLayout(next.layout);
    store.settings.playfieldPosition = normalizePlayfieldPosition(next.playfieldPosition);
    store.settings.hudVisibility = normalizeHudVisibility(next.visibility);
    save();
    if (game && !game.replay) game.appearance = readGameAppearance(game.skin.id, game.hudSkin.id);
  }
  if (game?.editorPreview && !game.paused) setHudEditorTransport(false);
  liveHudEditor = null;
  editor.controls.destroy();
  $("pause").hidden = editor.pauseHidden;
  $("backToSongs").hidden = editor.backHidden;
  if (game?.editorPreview) {
    exitGame();
  } else if (game) {
    syncGameHud(game);
    paintHudEditStill(game);
    showPauseMenu(game);
    return;
  }
  if (saveDraft) toast("HUD settings saved.");
}
function attachLiveHudEditor(g) {
  const draft = { layout: normalizeHudLayout(store.settings.hudLayout), visibility: normalizeHudVisibility(store.settings.hudVisibility), playfieldPosition: normalizePlayfieldPosition(store.settings.playfieldPosition) };
  const editor = { draft, pauseHidden: $("pause").hidden, backHidden: $("backToSongs").hidden, controls: null };
  $("backToSongs").hidden = true;
  $("pause").hidden = true;
  liveHudEditor = editor;
  editor.controls = mountLiveHudEditor({
    root: $("game"),
    ...draft,
    getPlayfieldTravel: () => playfieldPosition.travel(),
    inputOverlay: g.replay || store.settings.inputOverlay,
    transport: g.editorPreview,
    onTransport: setHudEditorTransport,
    onChange(next) {
      editor.draft = next;
      syncGameHud(g, next);
      if (g.paused) paintHudEditStill(g);
    },
    onSave(next) {
      editor.draft = next;
      closeLiveHudEditor(true);
    },
    onCancel() {
      closeLiveHudEditor(false);
    },
    onEscape: backFromHudEditor
  });
}
function backFromHudEditor() {
  closeLiveHudEditor(false);
  openSettings({ section: SETTINGS_SECTION.DISPLAY });
}
async function openLiveHudEdit({ fromPause } = {}) {
  if (busy || liveHudEditor) return;
  const paused = fromPause && game && game === pauseSettingsGame && game.paused ? game : null;
  if (game && !paused) return;
  if (paused?.replay) {
    toast("A replay keeps the original HUD. Edit your HUD from the song list.");
    return;
  }
  if (paused) {
    closeSettings();
    closeModal();
    attachLiveHudEditor(paused);
    return;
  }
  const canEdit = (t) => t && isUnlocked(t) && DIFF.some((level) => t.charts[level]?.notes?.length);
  const track = canEdit(selected) ? selected : available().find(canEdit);
  if (!track) {
    toast("Choose a playable song to edit the HUD in game.");
    return;
  }
  const difficulty = track.charts[diff]?.notes?.length ? diff : DIFF.find((level) => track.charts[level]?.notes?.length);
  closeSettings();
  await start({ track, difficulty, editorPreview: true });
  if (game?.editorPreview) attachLiveHudEditor(game);
}
var EMPTY_CAMPAIGN = { cleared: [], medals: {} };
var campaignProgress = () => activeCampaignSave(store) ?? EMPTY_CAMPAIGN;
function isUnlocked(t) {
  return tab !== "campaign" || !t.official || campaignUnlocked(t, campaignProgress().cleared);
}
function available() {
  return tab === "campaign" ? tracks : [...tracks, ...custom];
}
function syncLandingProfile() {
  const input = $("landingNickname");
  input.value = store.settings.nickname;
}
function saveLandingProfile({ feedback = false, force = false } = {}) {
  const nickname = normalizeNickname($("landingNickname").value);
  const changed = nickname !== store.settings.nickname;
  store.settings.nickname = nickname;
  const saved = !changed && !force || save();
  syncLandingProfile();
  if (feedback) set("landingNameStatus", saved ? "Name saved" : "Saved for this session only");
}
function campaignSlots() {
  const before = store.campaignSaves;
  const saves = initializeCampaignSaves(store, { trackIds: tracks.map((t) => t.id) });
  if (before !== saves) save();
  return saves;
}
function enterCampaign(slot) {
  if (!slot) return;
  const persisted = save();
  closeModal();
  songPreview.release();
  selected = tracks.find((t) => !slot.cleared.includes(t.id) && campaignUnlocked(t, slot.cleared)) ?? tracks[0];
  diff = "normal";
  tabTo("campaign");
  if (!persisted) toast("Browser storage is unavailable. This save lasts for this session only.");
}
var CAMPAIGN_PROFILES_TAB = "campaign-profiles";
var profileOrigin = "home";
var campaignProfileReturn = () => profileOrigin === "campaign" && !activeCampaignSave(store) ? "home" : profileOrigin;
var campaignProfilePage = mountCampaignProfilePage($("sectionIntro"), {
  read: () => ({
    ...campaignSlots(),
    total: tracks.length,
    limit: MAX_CAMPAIGN_SAVES,
    nickname: store.settings.nickname,
    backLabel: { home: "Back to main menu", free: "Back to Free Play", scores: "Back to History", campaign: "Back to campaign" }[campaignProfileReturn()] ?? "Back to main menu"
  }),
  back: () => tabTo(campaignProfileReturn()),
  load: (id) => enterCampaign(selectCampaignSave(store, id)),
  create: (nickname) => {
    const slot = createCampaignSave(store, nickname);
    if (!slot) throw Error("All profile slots are in use. Delete one to free a slot.");
    enterCampaign(slot);
  },
  rename: (id, nickname) => {
    const previous = store.campaignSaves?.slots?.find((slot2) => slot2.id === id)?.nickname;
    const slot = renameCampaignSave(store, id, nickname);
    if (!slot) throw Error("This profile no longer exists.");
    if (!save()) {
      slot.nickname = previous;
      throw Error("Could not update browser storage. The name was not changed.");
    }
  },
  remove: (id) => {
    const snapshot = store.campaignSaves;
    if (!deleteCampaignSave(store, id)) throw Error("This profile no longer exists.");
    if (!save()) {
      store.campaignSaves = snapshot;
      throw Error("Could not update browser storage. The profile was not deleted.");
    }
  }
});
function openCampaignSaves() {
  if (game || busy) return;
  if (!tracks.length) {
    toast("The campaign is still loading.");
    return;
  }
  if (tab !== CAMPAIGN_PROFILES_TAB) profileOrigin = tab;
  closeModal();
  tabTo(CAMPAIGN_PROFILES_TAB);
}
var trackOptions = createTrackOptions($("trackOptionsSlot"), $("trackOptionsToggle"), $("trackOptions"));
function tabTo(t, { focus = true } = {}) {
  if (game || busy && t !== "home") return;
  if (t === "campaign" && !activeCampaignSave(store)) {
    openCampaignSaves();
    return;
  }
  if (tab === "home" && t !== "home") saveLandingProfile();
  trackOptions.close();
  tab = t;
  trackOptions.update(t === "free", selected, busy);
  const profiles = t === CAMPAIGN_PROFILES_TAB;
  const library = t === "free" || t === "campaign";
  importManager.update({ enabled: t === "free", tracks: available(), busy });
  if (!library) songPreview.release();
  document.querySelectorAll("#nav button").forEach((b) => {
    const active = b.dataset.tab === (profiles ? "campaign" : t);
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("landingView").hidden = t !== "home";
  $("sectionIntro").hidden = t === "home" || profiles;
  $("libraryView").hidden = !library;
  $("scoreView").hidden = t !== "scores";
  if (profiles) {
    campaignProfilePage.show(focus);
    return;
  }
  campaignProfilePage.hide();
  if (t === "home") {
    syncLandingProfile();
    if (focus) $("landingTitle").focus();
    return;
  }
  $("sectionIntro").dataset.section = t;
  syncLibraryMode();
  set("sectionKicker", t === "campaign" ? "SEASON 02 \xB7 BRANCHING SIGNAL" : t === "free" ? "SONG LIBRARY" : "YOUR PROFILE");
  set("pageTitle", t === "campaign" ? "Campaign" : t === "free" ? "Free Play" : "History");
  $("pageTitle").dataset.sceneHeading = t;
  set("pageDescription", t === "campaign" ? "Choose your route. Earn medals and unlock the finale." : t === "free" ? "Play any official chart or generate your own." : "See your recent runs across all songs.");
  if (focus) $("pageTitle").focus();
  if (t === "scores") {
    renderScores();
    void refreshRunVideos();
    return;
  }
  if (!available().includes(selected) || !selected) selected = available()[0];
  renderMenu();
}
var artworkUrls = /* @__PURE__ */ new WeakMap();
function dropArtwork(t) {
  const old = artworkUrls.get(t);
  if (old) {
    URL.revokeObjectURL(old.url);
    artworkUrls.delete(t);
  }
}
function artworkURL(t) {
  const blob = t.artworkOverride ?? t.sourceArtwork ?? t.embeddedArtwork;
  if (!blob) {
    dropArtwork(t);
    return "";
  }
  const old = artworkUrls.get(t);
  if (old?.blob === blob) return old.url;
  dropArtwork(t);
  const url = URL.createObjectURL(blob);
  artworkUrls.set(t, { blob, url });
  return url;
}
function drawArtwork(root, image2, t) {
  const url = artworkURL(t);
  root.classList.toggle("has-cover", Boolean(url));
  image2.hidden = !url;
  if (url) image2.src = url;
  else image2.removeAttribute("src");
}
var librarySearchState = { query: "", scope: "all", difficulty: "all" };
var starFormat = new Intl.NumberFormat(void 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
var starsLabel = (stars) => starFormat.format(stars) + " \u2605 est.";
var libraryRating = $("libraryDifficulty");
for (const band of DIFFICULTY_BANDS) libraryRating.add(new Option(band.name + " \xB7 " + band.range + " \u2605", band.id));
var ratings = makeLibraryRatings({
  onUpdate: () => {
    if (tab === "free" && !game) renderTrackList();
  },
  onUnavailable: () => {
    librarySearchState.difficulty = libraryRating.value = "all";
    libraryRating.disabled = true;
    libraryRating.options[0].textContent = "Star estimates unavailable";
    refreshSelectMenus(libraryRating);
  }
});
libraryRating.onchange = () => {
  librarySearchState.difficulty = libraryRating.value;
  renderTrackList();
};
var libraryQuery = $("libraryQuery");
function clearLibraryQuery(all = false) {
  libraryQuery.value = "";
  librarySearchState.query = "";
  if (all) {
    librarySearchState.scope = "all";
    librarySearchState.difficulty = libraryRating.value = "all";
    refreshSelectMenus(libraryRating);
  }
  renderTrackList();
  libraryQuery.focus({ preventScroll: true });
}
libraryQuery.addEventListener("input", () => {
  librarySearchState.query = libraryQuery.value;
  renderTrackList();
});
$("libraryClearQuery").onclick = () => clearLibraryQuery();
$("libraryResetSearch").onclick = () => clearLibraryQuery(true);
for (const button of $("librarySearch").querySelectorAll("[data-library-scope]")) button.onclick = () => {
  librarySearchState.scope = button.dataset.libraryScope;
  renderTrackList();
};
function renderMenu() {
  const campaign = tab === "campaign";
  $("campaignSavesButton").hidden = !campaign;
  $("bulkExportMapsButton").hidden = tab !== "free" || !custom.some(canExportMap);
  set("listTitle", campaign ? "Campaign stages" : "Song library");
  renderTrackList();
  renderSelection();
}
function renderTrackList() {
  const campaign = tab === "campaign", free = tab === "free", all = available(), list = $("trackList");
  const sourceFiltering = free && (librarySearchState.query.trim() !== "" || librarySearchState.scope !== "all");
  const difficultyFiltering = free && librarySearchState.difficulty !== "all";
  const filtering = sourceFiltering || difficultyFiltering;
  const candidates = free ? searchLibrary(all, librarySearchState) : all.map((track, index) => ({ track, index }));
  if (free) for (const { track } of candidates) ratings.ensure(track);
  const pending = difficultyFiltering && candidates.some(({ track }) => ratings.get(track)?.pending);
  const results = difficultyFiltering ? candidates.filter(({ track }) => matchingChartRatings(ratings.get(track)?.ratings, librarySearchState.difficulty).length) : candidates;
  const focused = list.contains(document.activeElement) ? document.activeElement?.dataset?.track : null;
  $("librarySearch").hidden = !free;
  $("libraryClearQuery").hidden = !libraryQuery.value;
  $("libraryOutside").hidden = !(!pending && filtering && selected && !results.some((row) => row.track === selected));
  $("libraryNoResults").hidden = !(free && filtering && !pending && !results.length);
  $("libraryResetSearch").textContent = librarySearchState.query.trim() ? "Clear search and filters" : "Show all songs";
  for (const button of $("librarySearch").querySelectorAll("[data-library-scope]")) {
    button.setAttribute("aria-pressed", String(button.dataset.libraryScope === librarySearchState.scope));
  }
  if (!$("libraryNoResults").hidden) set("libraryEmptyHint", librarySearchState.scope === "my-songs" && !custom.length ? "Songs you import or create will appear here." : "Try another search or choose a different filter.");
  const count = campaign ? `${playerName(campaignProgress().nickname)} \xB7 ${campaignProgress().cleared.length} / ${tracks.length} cleared` : pending ? "Checking difficulty\u2026" : filtering ? `${results.length} of ${all.length} tracks` : `${all.length} ${all.length === 1 ? "track" : "tracks"}`;
  if ($("progressText").textContent !== count) set("progressText", count);
  const rows = document.createDocumentFragment();
  for (const { track: t, index } of results) {
    const button = document.createElement("button"), locked = !isUnlocked(t), cleared = campaign && campaignProgress().cleared.includes(t.id);
    button.type = "button";
    button.className = `track ${t === selected ? "selected" : ""} ${locked ? "locked" : ""}`;
    button.dataset.track = t.id;
    button.dataset.uiHover = "";
    button.setAttribute("aria-pressed", String(t === selected));
    button.innerHTML = '<span class="track-index"></span><span class="miniart"><span class="mini-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span><img class="mini-cover-image" alt="" hidden></span><span class="trackname"><b></b><small></small></span><span class="trackstate"></span>';
    button.querySelector(".track-index").textContent = String(index + 1).padStart(2, "0");
    button.querySelector(".miniart").style.setProperty("--c", t.color);
    drawArtwork(button.querySelector(".miniart"), button.querySelector(".mini-cover-image"), t);
    button.querySelector("b").textContent = t.title;
    const matching = difficultyFiltering ? matchingChartRatings(ratings.get(t)?.ratings, librarySearchState.difficulty) : [];
    const bandMatch = matching.find((v) => v.slot === diff) ?? matching.slice().sort((a, b) => a.stars - b.stars)[0];
    const chart = t.charts[bandMatch?.slot ?? "normal"] ?? t.charts[studioDifficulty(t, diff)], source = t.official ? "Fixed charts" : t.imported && !t.persisted ? "Session only" : t.source === "youtube" || t.source === "link" ? "Link import \xB7 saved locally" : t.source === "studio" ? "Studio chart" : t.source === "osu" ? "osu!mania \xB7 4K" : t.source === "native" ? "Shared map \xB7 4K" : "Imported";
    const rowStars = free ? bandMatch ?? ratings.get(t)?.ratings.find((r) => r.slot === "normal") : null;
    button.querySelector("small").textContent = `${fmt(chart.duration)} \xB7 ${chart.bpm} BPM est. \xB7 ${source}`;
    if (rowStars) button.querySelector("small").append(" \xB7 " + starsLabel(rowStars.stars));
    const state2 = button.querySelector(".trackstate");
    state2.textContent = locked ? "LOCKED" : cleared ? "CLEARED" : t.official ? "READY" : "LOCAL";
    if (cleared) state2.classList.add("cleared");
    button.onclick = () => {
      if (busy) return;
      for (const before of list.querySelectorAll(".selected")) {
        before.classList.remove("selected");
        before.setAttribute("aria-pressed", "false");
      }
      button.classList.add("selected");
      button.setAttribute("aria-pressed", "true");
      $("libraryOutside").hidden = true;
      selected = t;
      diff = bandMatch?.slot ?? studioDifficulty(t, diff);
      songPreview.select(t, { gesture: true });
      renderSelection();
    };
    rows.append(button);
  }
  list.replaceChildren(rows);
  if (focused) Array.from(list.children).find((button) => button.dataset.track === focused)?.focus({ preventScroll: true });
  renderDifficultyRatings();
}
function renderLabButtons(official) {
  $("import").disabled = busy;
  $("openChartStudio").hidden = tab !== "free";
  $("openChartStudio").disabled = busy;
  $("generateCurrent").hidden = tab !== "free" || !official;
  $("generateCurrent").disabled = busy;
}
function renderCampaignGoals(track, chart) {
  const panel2 = $("campaignGoals");
  panel2.hidden = tab !== "campaign";
  if (panel2.hidden) return;
  const prior = campaignProgress().medals[track.id + "/" + diff] || [];
  const list = $("campaignGoalList");
  list.replaceChildren();
  for (const goal of campaignGoals(chart)) {
    const item = document.createElement("li");
    item.dataset.earned = String(prior.includes(goal.id));
    const title2 = document.createElement("b"), detail = document.createElement("small");
    title2.textContent = goal.title;
    detail.textContent = goal.detail;
    item.append(title2, detail);
    list.append(item);
  }
  set("campaignRoute", track.route || "Campaign");
  const next = (track.requires || []).filter((id) => !campaignProgress().cleared.includes(id));
  set("campaignUnlock", next.length ? "Clear at 75%: " + next.map((id) => tracks.find((t) => t.id === id)?.title || id).join(" + ") : "Clear at 75% accuracy. Medals are optional.");
}
var importedMaps = (track) => track?.source === "osu" || track?.source === "native";
var difficultyName = (track, level) => track?.chartNames?.[level] || track?.osuDifficulties?.[level] || title(level);
function renderDifficulties(track) {
  const host = $("difficulties");
  const prior = host.contains(document.activeElement) ? document.activeElement.dataset.diff : null;
  const choose2 = (level) => {
    if (!busy) {
      diff = level;
      renderSelection();
    }
  };
  if (importedMaps(track)) {
    host.classList.remove("difficulty");
    renderMapDifficultyList(host, { charts: track.charts, labels: track.chartNames ?? track.osuDifficulties, selectedSlot: diff, onSelect: choose2, disabled: busy });
  } else {
    host.classList.remove("map-difficulty-list");
    host.classList.add("difficulty");
    host.setAttribute("role", "group");
    host.setAttribute("aria-label", "Map difficulty");
    host.replaceChildren(...DIFF.map((d) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<span data-wordmark="${d}"><span class="word-copy">${title(d)}</span></span>`;
      b.dataset.diff = d;
      b.setAttribute("aria-pressed", String(d === diff));
      b.className = d === diff ? "active" : "";
      b.onclick = () => choose2(d);
      return b;
    }));
    if (prior) Array.from(host.children).find((button) => button.dataset.diff === prior)?.focus({ preventScroll: true });
  }
  renderDifficultyRatings();
}
function renderDifficultyRatings() {
  const host = $("difficulties"), hint = $("selectedChartRating");
  const enabled = tab === "free" && Boolean(selected);
  const estimates = enabled ? ratings.get(selected)?.ratings ?? [] : [];
  host.classList.toggle("has-chart-stars", enabled);
  hint.hidden = !enabled || !estimates.length;
  if (!enabled) return;
  for (const button of host.querySelectorAll("button[data-diff]")) {
    let rating = button.querySelector(".difficulty-stars");
    if (!rating) {
      rating = document.createElement("span");
      rating.className = "difficulty-stars";
      (button.querySelector(".map-difficulty-main") ?? button).append(rating);
    }
    const estimate = estimates.find((row) => row.slot === button.dataset.diff);
    rating.textContent = estimate ? starFormat.format(estimate.stars) + " \u2605" : "\u2014";
    rating.setAttribute("aria-label", estimate ? starFormat.format(estimate.stars) + " estimated stars" : "Star estimate unavailable");
  }
}
function renderSelection() {
  trackOptions.update(tab === "free", selected, busy);
  importManager.update({ enabled: tab === "free", tracks: available(), busy });
  if (busy) songPreview.pause();
  songPreview.select(selected);
  if (!selected) return;
  const t = selected;
  diff = studioDifficulty(t, diff);
  const c = t.charts[diff];
  renderSessionImport(t);
  $("removeSong").hidden = !t.imported && !t.persisted;
  $("removeSong").disabled = busy;
  $("exportOsu").hidden = $("removeSong").hidden;
  $("exportOsu").disabled = busy;
  $("exportNative").hidden = tab !== "free" || t.official || !t.audio && !t.imported && !t.persisted;
  $("exportNative").disabled = busy;
  $("coverActions").hidden = $("removeSong").hidden;
  $("changeCover").disabled = busy;
  $("resetCover").disabled = busy || !t.artworkOverride;
  renderLabButtons(t.official);
  renderCampaignGoals(t, c);
  $("cover").style.setProperty("--c", t.color);
  drawArtwork($("cover"), $("coverImage"), t);
  set("coverLabel", t.official ? `STAGE ${String(tracks.indexOf(t) + 1).padStart(2, "0")}` : "CUSTOM TRACK");
  set("trackSource", t.official ? "OFFICIAL / FIXED CHART" : t.source === "studio" ? "LOCAL / STUDIO CHART" : t.source === "osu" ? "LOCAL / OSU!MANIA 4K" : t.source === "native" ? "LOCAL / SHARED MAP" : "LOCAL / GENERATED");
  set("trackTitle", t.title);
  set("trackMeta", `${t.subtitle ? t.subtitle + " \xB7 " : ""}${fmt(c.duration)} \xB7 ${c.bpm} BPM estimate`);
  renderDifficulties(t);
  set("difficultyHint", importedMaps(t) ? "Original map names" : { easy: "Core rhythm", normal: "Balanced", hard: "Fast patterns", expert: "Dense patterns" }[diff]);
  set("noteCount", c.notes.length);
  set("holdCount", c.notes.reduce((n, x) => n + Number(x.end > x.t), 0) + " HOLDS");
  set("density", (c.notes.length / c.duration).toFixed(2));
  set("best", (tab === "campaign" && t.official ? getCampaignScores(activeCampaignSave(store), t.id, diff) : getSeasonScores(t.id, diff))[0]?.score.toLocaleString() || "\u2014");
  $("play").disabled = busy || !isUnlocked(t) || !c.notes.length;
  $("play").innerHTML = !isUnlocked(t) ? "STAGE LOCKED <span>\xD7</span>" : busy ? "LOADING AUDIO\u2026" : '<span data-wordmark="play"><span class="word-copy">PLAY TRACK</span></span> <span aria-hidden="true">\u2192</span>';
  set("playHint", !isUnlocked(t) ? "See the campaign route to unlock this stage." : "SPACE to start \xB7 ESC for settings");
}
function replayTrack(run) {
  const t = [...tracks, ...custom].find((t2) => t2.id === run.trackId);
  return t && t.charts[run.difficulty] && chartFingerprint(t.charts[run.difficulty]) === run.fingerprint ? t : null;
}
function watchReplay(run) {
  if (busy || game) return;
  const t = replayTrack(run);
  if (!t) {
    toast("The original song or chart is not available on this device.");
    return;
  }
  void start({ track: t, difficulty: run.difficulty, replay: run });
}
function offerVideoExport(run, preferredFormat) {
  if (busy || game || !run || !replayTrack(run)) return;
  const formats = replayVideoFormats();
  if (!formats.length) {
    toast("This browser does not support local video recording.");
    return;
  }
  const top = formats[0], mp4 = formats.find((f) => f.extension === "mp4");
  modalOpen(`<span class="eyebrow">LOCAL VIDEO EXPORT</span><h2>Export replay video</h2>
  <p>Records the playfield, song and input overlay at 720p, including a 3\u20112\u20111 countdown before the music.</p>
  <p class="settings-note"><strong>Stay on this tab and keep it focused.</strong> Switching tabs, minimizing or clicking another window cancels the recording. This warning won\u2019t appear in the video.</p>
  <label class="settingrow">Recording format <select id="videoFormat"></select></label>
  <p id="videoFormatHint" class="muted"></p><div class="modal-actions"><button class="primary" id="startVideoExport">Start export</button><button class="secondary" id="closeVideoExport">Cancel</button></div>`, {
    startVideoExport: () => {
      const selectedFormat = formats[Number($("videoFormat").value)] ?? top;
      closeModal();
      const t = replayTrack(run);
      if (t) void start({ track: t, difficulty: run.difficulty, replay: run, videoFormat: selectedFormat });
    },
    closeVideoExport: closeModal
  });
  const select = $("videoFormat");
  select.replaceChildren(...formats.map((f, i) => new Option(f.label ?? (f.extension === "mp4" ? "MP4" : "WebM"), String(i))));
  const preferred = formats.find((f) => f.extension === preferredFormat) || mp4;
  if (preferred) select.value = String(formats.indexOf(preferred));
  const explain = () => set("videoFormatHint", (formats[Number(select.value)] ?? top).extension === "mp4" ? "Saves an MP4 on this device. Nothing is sent to YouTube." : "This browser uses WebM for this selection. The video is not uploaded.");
  select.onchange = explain;
  explain();
  refreshSelectMenus(modal);
}
var lastVideo = null;
var videoIssue = null;
var videoUrl = "";
var videoSaved = null;
var lastVideoSource = "replay";
function renderVideoExports() {
  const panel2 = $("videoExports"), link = $("videoDownload"), retry = $("videoRetry");
  panel2.hidden = !lastVideo && !videoIssue;
  $("latestVideo").hidden = !lastVideo;
  $("videoExportIssue").hidden = !videoIssue;
  if (lastVideo) {
    link.href = videoUrl;
    link.download = lastVideo.filename;
    set("videoExportTitle", lastVideo.title);
    const size2 = (lastVideo.blob.size / (1024 * 1024)).toFixed(1);
    const storage = videoSaved === true ? lastVideoSource === "auto" ? "Kept with this run until newer recordings replace it." : "Kept in this browser until the next successful replay export." : videoSaved === false ? "Download it before closing this page. Browser storage could not keep a copy." : "Saving a copy in this browser\u2026";
    set("videoExportDetails", `${lastVideoSource === "auto" ? "Auto-recorded run" : "Replay export"} \xB7 ${lastVideo.extension.toUpperCase()} \xB7 ${size2} MB. ${storage}`);
  }
  if (videoIssue) {
    set("videoExportError", videoIssue.reason);
    const webm = videoIssue.extension === "mp4" && replayVideoFormats().some((f) => f.extension === "webm");
    retry.hidden = !videoIssue.run || !replayTrack(videoIssue.run);
    retry.textContent = webm ? "Retry with WebM" : "Retry export";
    retry.onclick = () => offerVideoExport(videoIssue.run, webm ? "webm" : videoIssue.extension);
  }
}
function setLastVideo(video, saved, source) {
  if (!(video?.blob instanceof Blob) || video.blob.size === 0) return;
  if (lastVideo && videoCompletionTime(video) <= videoCompletionTime(lastVideo)) return;
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  lastVideo = video;
  videoSaved = saved;
  lastVideoSource = source;
  videoUrl = URL.createObjectURL(video.blob);
  renderVideoExports();
}
function updateLastVideoStorage(video, saved) {
  if (lastVideo !== video) return;
  videoSaved = saved;
  renderVideoExports();
}
function toExportHistory() {
  exitGame();
  if (!busy) tabTo("scores");
}
function videoFailure(reason, run, format2) {
  busy = false;
  videoIssue = { reason, run, extension: format2?.extension };
  toExportHistory();
  renderVideoExports();
  toast(reason);
}
var savedRunVideos = /* @__PURE__ */ new Set();
var pendingRunVideos = /* @__PURE__ */ new Map();
var sessionRunVideo = null;
var videoIndexRequest = 0;
async function refreshRunVideos() {
  const request2 = ++videoIndexRequest;
  const manual = readLastVideo().catch(() => null);
  try {
    const rows = await readRunVideoIndex();
    if (request2 !== videoIndexRequest) return;
    savedRunVideos = new Set(rows.map((row) => row.id));
    const [replay, auto] = await Promise.all([manual, readNewestRunVideo(rows).catch(() => null)]);
    if (request2 !== videoIndexRequest) return;
    setLastVideo(replay, true, "replay");
    setLastVideo(auto, true, "auto");
    if (tab === "scores" && !game) renderScores();
  } catch {
    const replay = await manual;
    if (request2 === videoIndexRequest) setLastVideo(replay, true, "replay");
  }
}
void refreshRunVideos();
function downloadLocalFile(video) {
  const url = URL.createObjectURL(video.blob), link = document.createElement("a");
  link.href = url;
  link.download = video.filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}
async function downloadIndexed(video) {
  if (video.seekable !== true) toast("Preparing the video for seeking\u2026");
  let result;
  try {
    result = await indexVideo(video);
  } catch {
    toast("Could not index this recording. Downloading the original; seeking may not work.");
    result = video;
  }
  downloadLocalFile(result);
}
$("videoDownload").addEventListener("click", (e) => {
  if (!lastVideo || lastVideo.seekable === true) return;
  e.preventDefault();
  void downloadIndexed(lastVideo);
});
async function downloadRunVideo(run) {
  try {
    const video = pendingRunVideos.get(run.id) ?? (sessionRunVideo?.id === run.id ? sessionRunVideo.video : await readRunVideo(run.id));
    if (!video?.blob) throw Error("This recording is no longer available on this device.");
    await downloadIndexed(video);
  } catch (e) {
    toast(e.message || "Could not download this video.");
    void refreshRunVideos();
  }
}
function renderScores() {
  renderVideoExports();
  const byId = new Map([...tracks, ...custom].map((track) => [track.id, track]));
  const legacy = Object.entries(store.leaderboardExp58).flatMap(([key, rows]) => {
    const split = key.lastIndexOf("/"), trackId = key.slice(0, split), difficulty = key.slice(split + 1);
    const t = byId.get(trackId);
    return Array.isArray(rows) ? rows.map((r) => ({ ...r, trackId, difficulty, title: t?.title ?? "Removed local song", mode: t?.official ? "campaign" : "free" })) : [];
  });
  const entries2 = readRunHistory(legacy).map((run) => {
    const t = byId.get(run.trackId);
    const title2 = t?.title ?? (!run.titleStyle && /^(local-|lab-)/.test(run.trackId) ? legacyChartTitle(run.title, run.chartVersion) : run.title);
    return { ...run, title: title2 };
  });
  const renderCover = (host, run) => {
    const track = byId.get(run.trackId);
    if (!track) return;
    host.style.setProperty("--history-cover-color", track.color || "#88d8ff");
    const cover = artworkURL(track);
    if (!cover) return;
    const image2 = document.createElement("img");
    image2.alt = "";
    image2.loading = "lazy";
    image2.src = cover;
    host.append(image2);
    host.classList.add("has-song-image");
  };
  renderRunHistory($("scoreTable"), {
    entries: entries2,
    renderCover,
    onWatch: watchReplay,
    onExport: offerVideoExport,
    canWatch: (run) => Boolean(replayTrack(run)),
    hasVideo: (run) => savedRunVideos.has(run.id) || pendingRunVideos.has(run.id) || sessionRunVideo?.id === run.id,
    onDownload: downloadRunVideo
  });
  enhanceSelectMenus($("scoreTable"));
}
async function audioContext() {
  ctx ??= new AudioContext();
  await ctx.resume();
  return ctx;
}
var decodedTrack = null;
var decodedPromise = null;
async function decode(t) {
  const ac = await audioContext();
  if (t.buffer) return t.buffer;
  let task = decodedTrack === t ? decodedPromise : null;
  if (!task) {
    task = (async () => {
      if (t.persisted) {
        const file = await readSong(t.id);
        if (!file) throw Error("Local audio is missing. Import it again.");
        return ac.decodeAudioData(await file.arrayBuffer());
      }
      const r = await fetch(t.audio);
      if (!r.ok) throw Error(`Audio HTTP ${r.status}`);
      return ac.decodeAudioData(await r.arrayBuffer());
    })();
    decodedTrack = t;
    decodedPromise = task;
    task.catch(() => {
      if (decodedPromise === task) {
        decodedTrack = null;
        decodedPromise = null;
      }
    });
  }
  return task;
}
async function resample(buf) {
  const rate = 22050;
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate);
  const source = off.createBufferSource();
  source.buffer = buf;
  source.connect(off.destination);
  source.start();
  return (await off.startRendering()).getChannelData(0);
}
async function generateCharts(buf, requestedMode = DEFAULT_CHART_MODE, guideBuffer = null, progress = () => {
}) {
  const engine = chartMode(requestedMode);
  if (!CHART_MODES[engine].holds) guideBuffer = null;
  if (buf.duration > 1800) throw Error("Maximum import length is 30 minutes.");
  if (buf.duration < 2) throw Error("Audio must be at least two seconds long.");
  if (guideBuffer && Math.abs(guideBuffer.duration - buf.duration) > 0.07) throw Error("Stem duration does not match the mix. Use the same audio without trims.");
  message("Analyzing musical attacks and local tempo\u2026");
  progress("prepare");
  const pcm = await resample(buf);
  let guide = null;
  if (guideBuffer) {
    const raw = await resample(guideBuffer);
    guide = new Float32Array(pcm.length);
    guide.set(raw.subarray(0, pcm.length));
  }
  progress("generate");
  const worker = new Worker(engine === "layered" ? new URL("../runtime/chart-layered-568.js", import.meta.url) : new URL("../runtime/chart-exp5-16.js", import.meta.url), { type: "module" });
  const charts = await new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      worker.terminate();
      data.error ? reject(Error(data.error)) : resolve(data.charts);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(Error(e.message));
    };
    worker.onmessageerror = () => {
      worker.terminate();
      reject(Error("Invalid chart generator response"));
    };
    worker.postMessage({ pcm: pcm.buffer, rate: 22050, engine, guide: guide?.buffer }, guide ? [pcm.buffer, guide.buffer] : [pcm.buffer]);
  });
  const expected = CHART_MODES[engine].version;
  if (!DIFF.every((level) => charts?.[level]?.version === expected && Array.isArray(charts[level].notes))) {
    throw Error("Chart worker version mismatch. Close the old launcher and reopen the new build.");
  }
  if (!charts.normal.notes.length) throw Error("No playable musical attacks detected.");
  return charts;
}
function selectGenerated(id, title2, color2, buffer, charts, flags = {}, publish = true) {
  let track = custom.find((x) => x.id === id);
  if (!track) {
    track = { id, title: title2, color: color2, buffer, charts, official: false, ...flags };
    custom.push(track);
  }
  if (flags.imported && (!track.persisted || flags.persisted)) Object.assign(track, { ...flags, title: title2, buffer });
  if (publish) {
    selected = track;
    busy = false;
    tabTo("free");
    toast("Four difficulty charts generated.");
  }
  return track;
}
function continueWithGenerated() {
  closeModal();
  $("play").focus({ preventScroll: true });
}
function offerGeneratedActions(track) {
  modalOpen(`<section class="library-modal generated-ready"><span class="eyebrow">FREE PLAY \xB7 GENERATED</span>
  <h2 id="generatedReadyTitle">Your charts are ready</h2><p id="generatedTrackName"></p>
  <p>Play the generated charts as they are, or open a copy in Chart Studio to edit it.</p>
  <div class="modal-actions"><button type="button" class="primary" id="continueGenerated">Continue without editing</button>
  <button type="button" class="secondary" id="editGenerated">Edit in Chart Studio</button></div>
 </section>`, { continueGenerated: continueWithGenerated, editGenerated: () => void prepareStudio(track) });
  set("generatedTrackName", track.title);
  $("continueGenerated").focus({ preventScroll: true });
}
var pendingLocalImport = null;
var showSongImport = createSongImportMenu({
  modal,
  show: modalOpen,
  close: closeModal,
  chooseFile: (options2) => {
    pendingLocalImport = options2;
    const input = $("file");
    input.multiple = !options2.manual && !options2.trim;
    input.accept = "audio/*,.mp3,.wav,.ogg,.m4a,.flac,.mp4,.webm";
    input.click();
  },
  chooseOsu: () => {
    $("osuPackageFile").multiple = true;
    $("osuPackageFile").click();
  },
  chooseOsuFolder: () => $("osuFolder").click(),
  chooseYouTube: (options2, onBack) => openYouTubeImport({ modal, show: modalOpen, close: closeModal, onBack, importFile: (file, thumbnail, source, retryLink) => importWithIntent(file, { ...options2, source, thumbnail, retryLink }) })
});
function openSongImport(flow = "generate", intent = "auto", engine = DEFAULT_CHART_MODE) {
  if (busy || game || !selected && !tracks.length) return;
  if (tab !== "free") tabTo("free");
  songPreview.pause();
  showSongImport(null, null, intent, flow === "import" ? "import" : "generate", false, engine);
}
async function prepareTrimmedImport(file, options2) {
  if (busy || game || !file) return;
  songPreview.pause();
  busy = true;
  const progress = openSongWork("file");
  try {
    if (file.size > 96 * 1024 * 1024) throw Error("Use an audio file smaller than 96 MiB.");
    const ac = await audioContext();
    const buffer = await ac.decodeAudioData(await file.arrayBuffer());
    if (buffer.duration < 2 || buffer.duration > 1800) throw Error("Choose audio between two seconds and 30 minutes.");
    if (!progress.open()) return;
    busy = false;
    openAudioTrimDialog({
      modal,
      show: modalOpen,
      close: () => {
      },
      file,
      buffer,
      onCancel: () => {
        closeModal();
        openSongImport("generate", options2.manual ? "manual" : "auto", options2.engine);
      },
      onApply: async ({ start: start2, end }) => {
        if (busy || game) return;
        busy = true;
        dismissButton.disabled = true;
        let trimmed, stem2 = options2.stem, artworkOverride = options2.artworkOverride;
        try {
          if (start2 <= 1e-3 && end >= buffer.duration - 2e-3) trimmed = file;
          else {
            const out = sliceAudioBuffer(ac, buffer, start2, end);
            const encoded = await encodeVorbis(out);
            const name = file.name.replace(/\.[^.]+$/, "") + " \xB7 Trimmed.ogg";
            trimmed = new File([encoded], name, { type: "audio/ogg" });
            if (!artworkOverride && !options2.thumbnail) artworkOverride = await extractTrackArtwork(file) ?? void 0;
            if (stem2) {
              const guide = await ac.decodeAudioData(await stem2.arrayBuffer());
              if (Math.abs(guide.duration - buffer.duration) > 0.07) throw Error("The hold guide must match the untrimmed audio.");
              const sliced = sliceAudioBuffer(ac, guide, start2, Math.min(end, guide.duration));
              stem2 = new File([await encodeVorbis(sliced)], "trimmed-guide.ogg", { type: "audio/ogg" });
            }
          }
        } finally {
          busy = false;
          dismissButton.disabled = false;
        }
        closeModal();
        await importWithIntent(trimmed, { ...options2, stem: stem2, artworkOverride, trim: false });
      }
    });
  } catch (error2) {
    if (progress.open()) progress.fail(error2, options2.retryLink);
  } finally {
    busy = false;
  }
}
async function importWithIntent(file, options2 = {}) {
  if (options2.trim) {
    await prepareTrimmedImport(file, options2);
    return;
  }
  if (options2.manual) {
    await prepareStudio(null, file, options2.artworkOverride ?? options2.thumbnail, void 0, options2.retryLink);
    return;
  }
  await importFile(file, options2);
}
async function importFile(file, { engine = DEFAULT_CHART_MODE, stem: stem2 = null, source = "file", artworkOverride, thumbnail, retryLink } = {}, batch = null) {
  if (!file || busy && !batch || game || !selected) return;
  engine = chartMode(engine);
  if (!CHART_MODES[engine].holds) stem2 = null;
  if (!batch) {
    busy = true;
    renderSelection();
    message("Decoding local audio\u2026");
  }
  const progress = batch ?? openSongWork(source === "youtube" || source === "link" ? "youtube" : "file");
  try {
    if (file.size > 96 * 1024 * 1024) throw Error("Use an audio file smaller than 96 MiB.");
    const ac = await audioContext();
    const bytes2 = await file.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes2));
    const hash = Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("");
    const buf = await ac.decodeAudioData(bytes2);
    if (buf.duration < 0.25 || buf.duration > 1800) throw Error("Choose audio between a quarter second and 30 minutes.");
    let guide = null, stemKey = "";
    if (stem2) {
      const stemBytes = await stem2.arrayBuffer();
      const stemDigest = new Uint8Array(await crypto.subtle.digest("SHA-256", stemBytes));
      stemKey = "-guide-" + Array.from(stemDigest, (x) => x.toString(16).padStart(2, "0")).join("");
      guide = await ac.decodeAudioData(stemBytes);
    }
    const charts = await generateCharts(buf, engine, guide, progress.step);
    progress.step("cover");
    const title2 = chartTitle(file.name.replace(/\.[^.]+$/, ""), charts.normal.version);
    const id = "local-" + charts.normal.version + "-" + hash + stemKey;
    const previous = custom.find((song) => song.id === id);
    const embeddedArtwork = await extractTrackArtwork(file);
    const sourceArtwork = thumbnail ? await normalizeTrackArtwork(thumbnail).catch(() => void 0) : void 0;
    const artwork = {
      embeddedArtwork,
      sourceArtwork: sourceArtwork ?? previous?.sourceArtwork,
      artworkOverride: artworkOverride ?? previous?.artworkOverride
    };
    let persisted = false, saveIssue = "";
    progress.step("save");
    try {
      await saveSong({ id, title: title2, color: "#88d8ff", charts, ...artwork, source }, file);
      persisted = true;
    } catch (e) {
      saveIssue = localSaveIssue(e);
    }
    const track = selectGenerated(id, title2, "#88d8ff", persisted ? null : buf, charts, { persisted, imported: true, source, sourceFile: persisted ? null : file, ...artwork, artScanned: true, saveIssue }, !batch);
    if (batch) return { track, count: DIFF.length, skipped: 0, unsaved: !track.persisted };
    void soundFx.play("generated", store.settings.soundFx);
    message(selected.persisted ? "Saved to Free Play in this browser. Audio was not uploaded." : "Not saved. This copy is available for this session only.");
    if (!selected.persisted) toast("This song could not be saved. You can retry or download the audio.");
    if (progress.open()) offerGeneratedActions(track);
    return { track, count: DIFF.length, skipped: 0, unsaved: !track.persisted };
  } catch (e) {
    if (batch) throw e;
    message("Import failed.");
    progress.fail(e, retryLink);
  } finally {
    if (!batch) {
      progress.done();
      busy = false;
      renderSelection();
      $("file").value = "";
    }
  }
}
var pendingOsuMap = null;
$("osuPackageFile").onchange = () => {
  const input = $("osuPackageFile"), files = [...input.files], file = files[0];
  input.value = "";
  if (!file || busy || game) return;
  if (files.length > 1) {
    if (files.some((item) => !/\.(pfmap|osz)$/i.test(item.name))) {
      toast("Choose .pfmap or .osz packs in bulk, or one .osu with its audio.");
      return;
    }
    void importBatch(files);
    return;
  }
  if (/\.osu$/i.test(file.name)) {
    pendingOsuMap = file;
    modalOpen('<span class="eyebrow">OSU!MANIA \xB7 4K</span><h2>Add the map\u2019s audio</h2><p>A .osu file contains the chart only. Pick the original audio, or use an .osz package with the audio included.</p><div class="modal-actions"><button class="primary" id="pickOsuAudio">Choose audio</button><button class="secondary" id="osuChooseBack">Back</button></div>', {
      pickOsuAudio: () => $("osuAudioFile").click(),
      osuChooseBack: () => {
        pendingOsuMap = null;
        showSongImport(null, null, "auto", "import");
      }
    });
    return;
  }
  void importOsu(file);
};
$("osuAudioFile").onchange = () => {
  const input = $("osuAudioFile"), audio = input.files[0], file = pendingOsuMap;
  input.value = "";
  if (!audio || !file) return;
  pendingOsuMap = null;
  void importOsu(file, audio);
};
async function importOsu(file, audio, batch = null, packed = null) {
  if (!file && !packed || busy && !batch || game || tab !== "free") return;
  const native = /\.pfmap$/i.test(file?.name ?? "");
  if (!batch) {
    busy = true;
    songPreview.release();
    renderSelection();
  }
  const progress = batch ?? openSongWork(native ? "native" : "osu");
  try {
    let pack;
    if (packed) pack = packed;
    else if (native) pack = { songs: [await importNativeMapPack(file)], skipped: 0 };
    else if (audio) {
      if (file.size > 2 * 1024 * 1024 || audio.size > 96 * 1024 * 1024) throw Error("The map or audio file is too large.");
      const parsed = parseMania4K(await file.arrayBuffer());
      if (!parsed) throw Error("Choose an osu!mania map with exactly four keys.");
      const { title: title2, artist, difficulty, chart } = parsed;
      pack = { songs: [{ title: title2, artist, audio, artwork: null, charts: { normal: chart }, difficulties: { normal: difficulty } }], skipped: 0 };
    } else pack = await importOsuArchive(file);
    const ac = await audioContext(), artCache = /* @__PURE__ */ new Map(), added = [];
    let previousAudio = null, previousDecoded = null;
    const old = Number.isFinite(pack.skipped) ? pack.skipped : Array.isArray(pack.skipped) ? pack.skipped.length : 0;
    let skipped = old, count = 0, errors = [];
    async function audioInfo(f) {
      const bytes2 = await f.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes2);
      const hex = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
      const buffer = await ac.decodeAudioData(bytes2);
      if (buffer.duration <= 0 || buffer.duration > 1800.2) throw Error("The audio must be playable and under 30 minutes.");
      return { hex, buffer, embeddedArtwork: await extractTrackArtwork(f) };
    }
    for (const entry of pack.songs) {
      progress.step("decode");
      const { audio: f, difficulties, artwork, artist, title: title2 } = entry;
      const candidateCount = Object.keys(entry.charts).length;
      if (f !== previousAudio) {
        previousAudio = f;
        previousDecoded = audioInfo(f);
      }
      let info;
      try {
        info = await previousDecoded;
      } catch (e) {
        skipped += candidateCount;
        errors.push(e);
        continue;
      }
      const { buffer, hex, embeddedArtwork } = info, charts = {}, osuDifficulties = {};
      for (const level of DIFF) {
        const c = entry.charts[level];
        if (!c?.notes?.length || c.notes.some((n) => (n.end ?? n.t) > buffer.duration + 0.05)) {
          if (c?.notes?.length) {
            skipped++;
            errors.push(Error("A chart extends past the end of the audio."));
          }
          charts[level] = blankStudioChart(buffer.duration);
          continue;
        }
        osuDifficulties[level] = difficulties?.[level] || level[0].toUpperCase() + level.slice(1);
        charts[level] = { ...c, difficulty: level, duration: buffer.duration };
      }
      const levels = Object.keys(osuDifficulties);
      if (!levels.length) continue;
      if (artwork && !artCache.has(artwork)) artCache.set(artwork, normalizeTrackArtwork(artwork).catch(() => void 0));
      const sourceArtwork = artwork ? await artCache.get(artwork) : void 0;
      const key = new TextEncoder().encode(JSON.stringify([title2, artist, levels.map((d) => [d, osuDifficulties[d], chartFingerprint(charts[d])])]));
      const digest = await crypto.subtle.digest("SHA-256", key);
      const hash = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
      const id = (native ? "native-" : "osu-") + hex + "-" + hash, previous = custom.find((t) => t.id === id);
      if (previous) {
        added.push(previous);
        count += levels.length;
        continue;
      }
      const track = { id, title: title2, color: "#a0caff", source: native ? "native" : "osu", imported: true, official: false, subtitle: artist, charts, chartNames: osuDifficulties, sourceArtwork, embeddedArtwork, artScanned: true };
      progress.step("save");
      try {
        await saveSong(track, f);
        track.persisted = true;
      } catch (e) {
        Object.assign(track, { buffer, sourceFile: f, persisted: false, saveIssue: localSaveIssue(e) });
      }
      custom.push(track);
      added.push(track);
      count += levels.length;
    }
    if (!added.length) throw Error(errors[0]?.message || "No playable 4K charts were found.");
    const unsaved = added.some((t) => !t.persisted);
    if (batch) return { track: added[0], count, skipped, unsaved };
    selected = added[0];
    diff = studioDifficulty(selected, "normal");
    const mapType = native ? "shared 4K" : "osu!mania 4K";
    message(`Imported ${count} ${mapType} ${count === 1 ? "chart" : "charts"}.${skipped ? ` Skipped ${skipped} incompatible ${skipped === 1 ? "map" : "maps"}.` : ""}${added.some((t) => !t.persisted) ? " Some songs are session only." : " Saved in Free Play."}`);
    toast(`${count} ${mapType} ${count === 1 ? "chart" : "charts"} ready.${skipped ? ` ${skipped} skipped.` : ""}`);
  } catch (e) {
    if (batch) throw e;
    message("Map import failed.");
    toast(e.message || "Could not read the beatmap.");
  } finally {
    if (!batch) {
      progress.done();
      busy = false;
      renderMenu();
    }
  }
}
$("osuFolder").onchange = () => {
  const input = $("osuFolder"), files = [...input.files];
  input.value = "";
  if (files.length) void scanOsuFolder(files);
};
async function scanOsuFolder(files) {
  if (busy || game || tab !== "free") return;
  busy = true;
  songPreview.release();
  renderSelection();
  const controller = new AbortController();
  modalOpen('<section class="library-modal"><span class="eyebrow">OSU!STABLE \xB7 LOCAL FOLDER</span><h2>Finding 4K maps</h2><p id="folderImportStatus" role="status">Reading maps from the folder you selected\u2026</p><div class="modal-actions"><button type="button" class="secondary" id="stopFolderScan">Cancel</button></div></section>', { stopFolderScan: () => {
    controller.abort();
    closeModal();
  } });
  const status = $("folderImportStatus"), onClose = () => {
    if (!modal.open) controller.abort();
  };
  modal.addEventListener("close", onClose);
  dismissButton.onclick = () => {
    controller.abort();
    closeModal();
  };
  try {
    const result = await importOsuFolder(files, { signal: controller.signal, onProgress: ({ phase, scanned, total, found }) => {
      if (status.isConnected && phase === "scan") status.textContent = `Checked ${scanned} / ${total} maps \xB7 ${found} compatible`;
    } });
    if (controller.signal.aborted || !status.isConnected) return;
    showOsuFolderMaps(result);
  } catch (e) {
    if (!controller.signal.aborted) {
      closeModal();
      toast(e.message || "Could not read the selected osu! folder.");
    }
  } finally {
    modal.removeEventListener("close", onClose);
    dismissButton.onclick = dismissModal;
    busy = false;
    renderSelection();
  }
}
function showOsuFolderMaps(result) {
  const tracks2 = result.songs;
  modalOpen('<section class="library-modal"><span class="eyebrow">OSU!STABLE \xB7 LOCAL FOLDER</span><h2>Choose 4K maps to import</h2><p id="folderImportSummary"></p><div class="bulk-map-controls"><button type="button" class="secondary" id="selectFolderMaps">Select first 20</button><button type="button" class="secondary" id="clearFolderMaps">Clear</button><span id="folderSelected" role="status"></span></div><div class="bulk-map-list" id="folderMapChoices"></div><div class="modal-actions"><button type="button" class="primary" id="confirmFolderMaps">Import selected</button><button type="button" class="secondary" id="cancelFolderMaps">Cancel</button></div></section>', {
    selectFolderMaps: () => {
      rows.forEach((row, i) => {
        row.checked = i < 20;
      });
      sync();
    },
    clearFolderMaps: () => {
      rows.forEach((row) => {
        row.checked = false;
      });
      sync();
    },
    confirmFolderMaps: () => {
      const songs = tracks2.filter((_, i) => rows[i].checked);
      if (songs.length <= 20 && songs.length) void importOsu(null, null, null, { songs, skipped: 0 });
    },
    cancelFolderMaps: closeModal
  });
  const list = $("folderMapChoices"), rows = [];
  set("folderImportSummary", `${tracks2.length} compatible ${tracks2.length === 1 ? "entry" : "entries"} found.${result.notScanned ? ` ${result.notScanned} maps were not scanned; try a smaller folder.` : ""} Import up to 20 entries at a time.`);
  for (const [i, t] of tracks2.entries()) {
    const label2 = document.createElement("label"), check = document.createElement("input"), text3 = document.createElement("span");
    check.type = "checkbox";
    check.checked = tracks2.length <= 20;
    check.addEventListener("change", sync);
    rows[i] = check;
    text3.textContent = `${t.title} \xB7 ${Object.keys(t.charts).length} ${Object.keys(t.charts).length === 1 ? "difficulty" : "difficulties"}`;
    label2.append(check, text3);
    list.append(label2);
  }
  function sync() {
    const n = rows.filter((row) => row.checked).length;
    $("confirmFolderMaps").disabled = !n || n > 20;
    set("folderSelected", n > 20 ? `${n} selected \xB7 limit 20` : `${n} selected`);
  }
  sync();
}
var batchLimit = 20;
var stepLabel = { read: "Reading the map pack", decode: "Decoding audio", prepare: "Preparing audio", generate: "Generating charts", cover: "Preparing the cover", save: "Saving to Free Play" };
async function importBatch(picked, options2 = {}) {
  if (busy || game || !picked.length) return;
  if (picked.length > batchLimit) {
    toast(`Select up to ${batchLimit} files at a time.`);
    return;
  }
  const files = [...picked], errors = [], total = files.length;
  busy = true;
  songPreview.release();
  renderSelection();
  let stopped = false, successful = 0, skipped = 0, sessionOnly = 0, first = null, generatedTrack = null;
  modalOpen('<span class="eyebrow">FREE PLAY \xB7 LOCAL IMPORT</span><h2>Importing files</h2><p id="batchImportStatus" role="status"></p><progress id="batchImportProgress" aria-label="Files processed" value="0"></progress><p id="batchImportDetail"></p><div class="modal-actions"><button class="secondary" id="stopBatchImport" type="button">Stop after this file</button></div>', {
    stopBatchImport: () => {
      stopped = true;
      if ($("stopBatchImport")) $("stopBatchImport").disabled = true;
    }
  });
  const status = $("batchImportStatus"), detail = $("batchImportDetail"), bar = $("batchImportProgress");
  bar.max = total;
  function step(value) {
    if (detail.isConnected) detail.textContent = (stopped ? "Finishing the current file. " : options2.stem ? "Single-file hold guide ignored for bulk import. " : "") + (stepLabel[value] || "Preparing this file") + "\u2026";
  }
  try {
    for (const [index, file] of files.entries()) {
      if (stopped) break;
      status.textContent = `${index + 1} / ${total} \xB7 ${file.name}`;
      step("read");
      try {
        if (/\.osu$/i.test(file.name)) throw Error("Import a standalone .osu file separately with its audio, or use a complete .osz pack.");
        const isMap = /\.(osz|pfmap)$/i.test(file.name);
        const result = isMap ? await importOsu(file, null, { step }) : await importFile(file, { ...options2, stem: null }, { step });
        if (!result?.track) throw Error("No playable chart was found.");
        if (!isMap) generatedTrack ??= result.track;
        first ??= result.track;
        successful++;
        skipped += result.skipped;
        sessionOnly += Number(result.unsaved);
      } catch (e) {
        errors.push({ file: file.name, reason: e.message || "This file could not be read." });
      }
      bar.value = index + 1;
    }
  } finally {
    busy = false;
    if (first) {
      selected = first;
      diff = studioDifficulty(selected, "normal");
    }
    renderMenu();
  }
  const unprocessed = total - successful - errors.length;
  const summary = [`${successful} of ${total} files accepted`, errors.length ? `${errors.length} failed` : "", skipped ? `${skipped} incompatible maps skipped` : "", sessionOnly ? `${sessionOnly} session only` : "", unprocessed ? `${unprocessed} cancelled` : ""].filter(Boolean).join(" \xB7 ");
  message(summary);
  modalOpen(
    `<span class="eyebrow">FREE PLAY \xB7 LOCAL IMPORT</span><h2>Import complete</h2>
  <p id="batchImportSummary" role="status"></p><ul id="batchImportErrors" class="batch-import-errors" hidden></ul>
  ${generatedTrack ? '<p id="batchGeneratedName"></p>' : ""}
  <div class="modal-actions"><button class="primary" id="finishBatchImport" type="button">${generatedTrack ? "Continue without editing" : "Done"}</button>
  ${generatedTrack ? '<button type="button" class="secondary" id="editBatchGenerated">Edit in Chart Studio</button>' : ""}</div>`,
    {
      finishBatchImport: generatedTrack ? continueWithGenerated : closeModal,
      ...generatedTrack ? { editBatchGenerated: () => void prepareStudio(generatedTrack) } : {}
    }
  );
  set("batchImportSummary", summary);
  if (generatedTrack) {
    set("batchGeneratedName", `Ready to edit: ${generatedTrack.title}. You can open the other charts later from Free Play.`);
    void soundFx.play("generated", store.settings.soundFx);
  }
  const list = $("batchImportErrors");
  list.hidden = !errors.length;
  for (const { file, reason } of errors) {
    const li = document.createElement("li");
    li.textContent = `${file}: ${reason}`;
    list.append(li);
  }
}
function localSaveIssue(error2) {
  return error2?.name === "QuotaExceededError" ? "Browser storage is full." : "This browser could not save the song.";
}
function renderSessionImport(track) {
  const temporary = Boolean(track?.imported && !track.persisted && track.sourceFile);
  $("sessionImport").hidden = !temporary;
  $("retrySaveSong").disabled = busy;
  $("downloadImportedAudio").disabled = busy;
  if (temporary) set("sessionImportNotice", `${track.saveIssue || "The song could not be saved."} This copy disappears when you close the page.`);
}
$("retrySaveSong").onclick = async () => {
  const track = selected;
  if (busy || game || !track?.sourceFile || track.persisted) return;
  busy = true;
  renderSelection();
  try {
    await saveSong(track, track.sourceFile);
    Object.assign(track, { persisted: true, sourceFile: null, saveIssue: "" });
    message("Saved to Free Play in this browser.");
    toast("Song saved locally.");
  } catch (e) {
    track.saveIssue = localSaveIssue(e);
    toast(track.saveIssue);
  } finally {
    busy = false;
    renderMenu();
  }
};
$("downloadImportedAudio").onclick = () => {
  const file = selected?.sourceFile;
  if (file && !busy) downloadLocalFile({ blob: file, filename: file.name || "PulseFour audio" });
};
function offerGeneratePreview() {
  if (!selected?.official || busy || game || tab !== "free") return;
  songPreview.pause();
  modalOpen(
    `<span class="eyebrow">FREE PLAY</span><h2 id="generateTitle" data-dialog-title>Auto-generate charts</h2>
  <p>Make a separate playable version. The original charts and scores stay unchanged.</p>
  ${chartModeFields("generateEngine")}
  <div class="modal-actions"><button type="button" id="confirmGenerate" class="primary">Generate</button><button type="button" id="cancelGenerate" class="secondary">Cancel</button></div>`,
    { confirmGenerate: () => {
      const engine = readChartMode($("generateEngine"));
      closeModal();
      void generatePreview(engine);
    }, cancelGenerate: closeModal }
  );
}
async function generatePreview(engine) {
  const track = selected;
  if (!track?.official || busy || game || tab !== "free") return;
  const { version } = CHART_MODES[engine];
  const cached = custom.find((t) => t.id === "lab-" + track.id + "-" + version);
  if (cached) {
    selected = cached;
    renderMenu();
    offerGeneratedActions(cached);
    return;
  }
  busy = true;
  renderSelection();
  message("Loading built-in audio\u2026");
  const progress = openSongWork("builtIn");
  try {
    const buf = await decode(track);
    const charts = await generateCharts(buf, engine, null, progress.step);
    progress.step("ready");
    const generatedTrack = selectGenerated("lab-" + track.id + "-" + charts.normal.version, chartTitle(track.title, charts.normal.version), track.color, buf, charts, { audio: track.audio });
    void soundFx.play("generated", store.settings.soundFx);
    message("New charts ready. Campaign charts and scores are unchanged.");
    if (progress.open()) offerGeneratedActions(generatedTrack);
  } catch (e) {
    message("Chart Lab generation failed.");
    toast(e.message);
  } finally {
    progress.done();
    busy = false;
    renderSelection();
  }
}
async function studioSourceFile(track) {
  if (track.sourceFile) return track.sourceFile;
  if (track.persisted) {
    const file = await readSong(track.id);
    if (file) return file;
  }
  if (track.audio) {
    const url = new URL(track.audio, location.href);
    if (url.origin !== location.origin) throw Error("Only locally imported songs and built-in tracks can be edited.");
    const response = await fetch(url);
    if (!response.ok) throw Error("Could not read the song audio.");
    const blob = await response.blob();
    return new File([blob], url.pathname.split("/").at(-1) || "song.mp3", { type: blob.type });
  }
  throw Error("This song\u2019s audio is missing. Import it again.");
}
function studioDraftSession(id, { track, file, difficulty }, stored = false) {
  const source = { file, difficulty, track: {
    title: track.title,
    color: track.color,
    charts: track.charts,
    chartNames: track.chartNames,
    osuDifficulties: track.osuDifficulties,
    artworkOverride: track.artworkOverride,
    sourceArtwork: track.sourceArtwork,
    embeddedArtwork: track.embeddedArtwork
  } };
  let queue = Promise.resolve();
  const schedule = (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {
    });
    return result;
  };
  return {
    change: (snapshot) => schedule(async () => {
      await writeStudioDraft({
        id,
        updatedAt: Date.now(),
        trackTitle: track.title,
        label: difficultyName(track, difficulty),
        ...snapshot
      }, stored ? null : source);
      stored = true;
    }),
    discard: () => schedule(async () => {
      if (stored) {
        await deleteStudioDraft(id);
        stored = false;
      }
    })
  };
}
async function recoverStudioDraft(id) {
  if (busy || game) return;
  songPreview.release();
  busy = true;
  const progress = openSongWork("studio");
  try {
    const draft = await readStudioDraft(id);
    if (!draft) throw Error("This draft is no longer available.");
    const ac = await audioContext();
    const buffer = await ac.decodeAudioData(await draft.file.arrayBuffer());
    if (!progress.open()) return;
    progress.step("ready");
    const context = { track: draft.track, file: draft.file, buffer, difficulty: draft.difficulty };
    context.draftSession = studioDraftSession(id, context, true);
    busy = false;
    mountStudio(context, { name: draft.name, chart: draft.chart, mode: draft.mode, recovery: true });
  } catch (error2) {
    if (progress.open()) {
      progress.done();
      toast(error2.message || "This draft could not be recovered.");
    }
  } finally {
    busy = false;
    renderSelection();
  }
}
function showStudioDrafts(container) {
  void (async () => {
    try {
      const drafts = await listStudioDrafts();
      if (!container.isConnected || !modal.open || !drafts.length) return;
      container.hidden = false;
      const list = container.querySelector(".studio-draft-list");
      for (const draft of drafts) {
        const row = document.createElement("div"), detail = document.createElement("div");
        const name = document.createElement("strong"), meta = document.createElement("small");
        row.className = "studio-draft-row";
        name.textContent = draft.name.trim() || "Untitled draft";
        meta.textContent = [draft.trackTitle, draft.label, new Date(draft.updatedAt).toLocaleString()].filter(Boolean).join(" \xB7 ");
        detail.append(name, meta);
        const resume2 = document.createElement("button"), remove = document.createElement("button");
        for (const button of [resume2, remove]) {
          button.type = "button";
          button.className = "secondary";
        }
        resume2.textContent = "Resume";
        remove.textContent = "Discard";
        remove.title = "Discard this local draft";
        resume2.onclick = () => void recoverStudioDraft(draft.id);
        let confirming = false;
        remove.onclick = async () => {
          if (!confirming) {
            confirming = true;
            remove.textContent = "Confirm discard";
            return;
          }
          resume2.disabled = true;
          remove.disabled = true;
          try {
            await deleteStudioDraft(draft.id);
            row.remove();
            if (!list.children.length) container.hidden = true;
            (list.querySelector("button") ?? $("studioLaunchMapMenu")?.querySelector("summary"))?.focus({ preventScroll: true });
          } catch {
            toast("Could not discard this draft.");
            resume2.disabled = false;
            remove.disabled = false;
          }
        };
        row.append(detail, resume2, remove);
        list.append(row);
      }
    } catch {
      if (container.isConnected && modal.open) {
        container.hidden = false;
        container.querySelector(".studio-drafts-help").textContent = "Local draft storage is unavailable.";
      }
    }
  })();
}
function mountStudio(context, draft = {}) {
  const { track, file, buffer, difficulty } = context;
  context.draftSession ??= studioDraftSession(crypto.randomUUID(), context);
  const original = track.charts?.[difficulty] ?? blankStudioChart(buffer.duration);
  activeStudio = openChartStudio({
    modal,
    show: modalOpen,
    close: closeModal,
    title: track.title,
    difficulty: difficultyName(track, difficulty),
    chart: draft.chart ?? original,
    originalChart: original,
    initialName: draft.name ?? (track.charts ? `${track.title} \xB7 Studio` : track.title),
    dirtyInitially: Boolean(draft.chart),
    initialMode: draft.mode,
    audioBuffer: buffer,
    audioContext: ctx,
    recovery: draft.recovery,
    onDraftChange: context.draftSession.change,
    onDiscard: context.draftSession.discard,
    onMapAction: (action) => openSongImport(action === "import" ? "import" : "generate", action === "create" ? "manual" : "auto"),
    onSave: async ({ name, chart, mode }) => {
      const charts = buildStudioCopy(mode === "blank" ? null : track.charts, difficulty, chart);
      const id = "studio-" + crypto.randomUUID();
      const copy = {
        id,
        title: name,
        color: track.color || "#88d8ff",
        charts,
        source: "studio",
        artworkOverride: track.artworkOverride,
        sourceArtwork: track.sourceArtwork,
        embeddedArtwork: track.embeddedArtwork,
        official: false,
        persisted: true,
        imported: true,
        artScanned: true
      };
      try {
        await saveSong(copy, file);
      } catch (e) {
        throw Error(`${localSaveIssue(e)} Your draft is still open.`);
      }
      custom.push(copy);
      selected = copy;
      diff = difficulty;
      tabTo("free");
      message("Studio chart saved locally as a separate copy.");
      try {
        await context.draftSession.discard();
        toast("Studio chart saved.");
      } catch {
        toast("Chart copy saved. The old draft could not be removed.");
      }
    },
    onTest: async ({ name, chart, mode }) => {
      const charts = buildStudioCopy(null, difficulty, chart);
      const testTrack = { id: "studio-preview", title: name || track.title, color: track.color, charts, buffer, official: false };
      const restore2 = () => mountStudio(context, { name, chart, mode });
      closeModal();
      await start({ track: testTrack, difficulty, studioReturn: restore2 });
      if (!game) restore2();
    }
  });
}
function syncLibraryMode() {
  const library = tab === "free" || tab === "campaign";
  const intro = $("sectionIntro");
  if (library) intro.dataset.mode = activeGameMode;
  else delete intro.dataset.mode;
  $("sectionMode").hidden = !library;
  if (library) set("sectionModeName", GAME_MODES[activeGameMode].label);
}
function setGameMode(value) {
  activeGameMode = normalizeGameMode(value);
  const control = $("libraryGameMode");
  control.value = activeGameMode;
  refreshSelectMenus(control);
  syncLibraryMode();
}
function openPlayModes() {
  if (busy || game) return;
  songPreview.pause();
  modalOpen(`<section class="library-modal play-mode-dialog"><span class="eyebrow">WUFFBEAT</span><h2 id="playModesTitle">Choose a game mode</h2>
  <div class="play-mode-list">${Object.entries(GAME_MODES).map(([id, mode]) => `
   <button id="playMode-${id}" type="button" class="play-mode-choice secondary">
    ${mode.art ? `<span class="mode-art" aria-hidden="true" style="--mode-art:url('${new URL(mode.art, document.baseURI).href}')"></span>` : ""}
    <strong>${mode.label}</strong><small>${mode.description}</small><span aria-hidden="true">\u2192</span>
   </button>`).join("")}</div>
  </section>`, Object.fromEntries(Object.keys(GAME_MODES).map((id) => ["playMode-" + id, () => {
    setGameMode(id);
    closeModal();
    tabTo("free");
  }])));
  $("playMode-" + activeGameMode)?.focus({ preventScroll: true });
}
function openStudioLauncher() {
  if (busy || game) return;
  songPreview.pause();
  const songs = [...tracks, ...custom].filter((t) => t.charts);
  modalOpen(`<section class="library-modal studio-launcher pulsefour-panel"><span class="eyebrow">WUFFBEAT \xB7 CREATE</span><h2 id="studioLauncherTitle">Chart Studio</h2>
  <p class="studio-launch-intro">Create, generate, or import a chart. Open a library chart to edit a copy without changing the original.</p>
  <section class="studio-launch-start" aria-labelledby="studioLaunchActionsTitle"><h3 id="studioLaunchActionsTitle">Start a chart</h3>
   <div id="studioLaunchMapMenu" class="studio-launch-action-grid">
    <button type="button" class="secondary" id="studioLaunchAudio" data-map-action="create"><strong>Create a map</strong><small>Place notes by hand, starting from your audio.</small></button>
    <button type="button" class="secondary" data-map-action="generate"><strong>Generate a map</strong><small>Build a chart from audio, then edit it if you want.</small></button>
    <button type="button" class="secondary" data-map-action="import"><strong>Import a map</strong><small>Bring a WuffBeat or osu!mania map into your library.</small></button>
   </div>
  </section>
  <section id="studioDrafts" class="studio-drafts" hidden><h3>Local drafts</h3><div class="studio-draft-list"></div><p class="studio-drafts-help muted">Drafts stay in this browser.</p></section>
  <fieldset id="studioLaunchLibrary"><legend>Open a library chart</legend><div class="studio-launch-fields">
   <label for="studioLaunchSong">Song<select id="studioLaunchSong"></select></label>
   <label for="studioLaunchDifficulty">Difficulty<select id="studioLaunchDifficulty"></select></label>
  </div><button type="button" class="secondary" id="studioLaunchExisting">Open chart</button></fieldset>
  </section>`, {
    studioLaunchExisting: () => {
      const track = songs[Number($("studioLaunchSong").value)];
      if (track) void prepareStudio(track, null, void 0, $("studioLaunchDifficulty").value);
    }
  });
  const song = $("studioLaunchSong"), level = $("studioLaunchDifficulty");
  $("studioLaunchLibrary").hidden = !songs.length;
  songs.forEach((track, i) => song.add(new Option(track.title, String(i))));
  const selectedIndex = songs.indexOf(selected);
  if (selectedIndex >= 0) song.value = String(selectedIndex);
  song.onchange = () => {
    const track = songs[Number(song.value)];
    if (!track) return;
    level.replaceChildren(...Object.keys(track.charts).filter((key) => track.charts[key]).map((key) => new Option(difficultyName(track, key), key)));
    level.value = studioDifficulty(track, diff);
    refreshSelectMenus(modal);
  };
  song.onchange();
  const mapMenu = $("studioLaunchMapMenu");
  mapMenu.addEventListener("click", (event) => {
    const action = event.target.closest("button[data-map-action]")?.dataset.mapAction;
    if (!action) return;
    openSongImport(action === "import" ? "import" : "generate", action === "create" ? "manual" : "auto");
  });
  $("studioLaunchAudio").focus({ preventScroll: true });
  showStudioDrafts($("studioDrafts"));
}
async function prepareStudio(track, file = null, artworkOverride, preferredDifficulty = diff, retryLink) {
  if (busy || game) return;
  songPreview.release();
  busy = true;
  renderSelection();
  const progress = openSongWork("studio");
  try {
    let buffer, difficulty;
    if (file) {
      const ac = await audioContext();
      buffer = await ac.decodeAudioData(await file.arrayBuffer());
      difficulty = "normal";
      track = { title: file.name.replace(/\.[^.]+$/, ""), sourceFile: file, color: "#88d8ff", artworkOverride, embeddedArtwork: await extractTrackArtwork(file) };
    } else {
      difficulty = studioDifficulty(track, preferredDifficulty);
      file = await studioSourceFile(track);
      const buffered = track.buffer || (decodedTrack === track ? await decodedPromise.catch(() => null) : null);
      buffer = buffered ?? await (await audioContext()).decodeAudioData(await file.arrayBuffer());
    }
    if (buffer.duration < 0.25 || buffer.duration > 1800) throw Error("Choose a song between a quarter second and 30 minutes.");
    if (!progress.open()) return;
    progress.step("ready");
    busy = false;
    mountStudio({ track, file, buffer, difficulty });
  } catch (e) {
    if (progress.open()) progress.fail(e, retryLink);
  } finally {
    busy = false;
    renderSelection();
    $("file").value = "";
  }
}
function leavePlaySession() {
  const restore2 = game?.studioReturn;
  exitGame();
  restore2?.();
}
function readGameAppearance(notes, hud) {
  return normalizeReplayAppearance({
    notes,
    hud,
    hallway: store.settings.hallway,
    layout: store.settings.hudLayout,
    direction: store.settings.direction,
    playfieldPosition: store.settings.playfieldPosition,
    visibility: { ...store.settings.hudVisibility, inputOverlay: store.settings.hudVisibility?.inputOverlay ?? store.settings.inputOverlay }
  });
}
async function start(options2 = {}) {
  const replay = options2.replay ?? null, videoFormat = options2.videoFormat ?? null, editorPreview = options2.editorPreview === true, studioReturn = options2.studioReturn ?? null, t = options2.track ?? selected, d = options2.difficulty ?? diff, mode = editorPreview ? "hud-edit" : studioReturn ? "studio" : replay ? "replay" : tab;
  if (busy || game || !t || !replay && !isUnlocked(t) || !t.charts[d]?.notes?.length) return;
  const autoVideo = !replay && !studioReturn && !editorPreview && store.settings.autoRecordRuns;
  const campaignSave = mode === "campaign" && t.official ? activeCampaignSave(store) : null;
  if (mode === "campaign" && !campaignSave) return;
  const nickname = normalizeNickname(replay ? replay.nickname : campaignSave?.nickname ?? store.settings.nickname);
  const chart = t.charts[d], prefs = {
    speed: replay?.settings?.speed ?? store.settings.speed,
    offset: replay?.settings?.offset ?? store.settings.offset,
    ...normalizeKeyBindings(replay?.settings?.keys ?? store.settings.keys, replay?.settings?.keys ? replay.settings.altKeys : store.settings.altKeys)
  };
  songPreview.release();
  busy = true;
  renderSelection();
  const token = ++loadToken;
  try {
    const buffer = await decode(t);
    if (token !== loadToken) return;
    const queue = replay ? createReplayQueue(replay.events, { useRecordedAdvance: replay.useRecordedAdvance }) : null;
    soundFx.stop();
    if (!replay && !editorPreview && store.settings.soundFx.hit) void soundFx.preload(ctx);
    const clock = new AudioClock(ctx, buffer, store.settings.volume);
    $("menu").hidden = true;
    $("game").hidden = false;
    document.querySelector("header").hidden = true;
    const fallback = (id) => loadSkin(id).catch(() => loadSkin("arrow-neon").catch(() => ORIGINAL));
    const savedAppearance = normalizeReplayAppearance(replay?.appearance);
    const [skin, hudSkin] = await Promise.all([fallback(savedAppearance?.notes ?? store.settings.skinId), fallback(savedAppearance?.hud ?? store.settings.hudId)]);
    const appearance = savedAppearance ?? readGameAppearance(skin.id, hudSkin.id);
    applyGameSkin(hudSkin, appearance.hallway);
    $("game").dataset.notes = skin.id;
    $("game").toggleAttribute("data-replay", Boolean(replay));
    playfieldPosition.set(appearance.playfieldPosition);
    applyGameDirection(appearance.direction);
    const stage = createStage($("renderHost"), skin, videoFormat ? "canvas" : store.settings.renderer, normalizeScrollDirection(appearance.direction));
    set("rendererStatus", stage.kind);
    game = {
      track: t,
      diff: d,
      mode,
      chart,
      prefs,
      nickname,
      studioReturn,
      editorPreview,
      engine: new JudgeEngine(chart),
      clock,
      stage,
      skin,
      hudSkin,
      appearance,
      campaignSave,
      replay,
      queue,
      video: null,
      videoFormat,
      autoVideo,
      videoLead: 0,
      videoNotice: "",
      lastVideoFrame: void 0,
      started: false,
      recorder: replay ? null : createRunRecorder(),
      pressed: queue?.pressed ?? [false, false, false, false],
      inputs: Array.from({ length: 4 }, () => /* @__PURE__ */ new Set()),
      paused: false,
      ended: false,
      lastEvent: -10,
      raf: 0,
      resumeRaf: 0,
      resumeDeadline: null
    };
    set("gameTitle", t.title);
    set("gameDifficulty", difficultyName(t, d) + " \xB7 " + chart.bpm + " BPM est." + (replay ? " \xB7 " + playerName(nickname) : ""));
    $("videoExportBanner").hidden = !videoFormat && !autoVideo;
    $("pause").hidden = Boolean(videoFormat);
    $("backToSongs").hidden = Boolean(videoFormat || editorPreview || studioReturn);
    $("backToSongs").disabled = true;
    $("cancelReplayVideo").textContent = videoFormat ? "Cancel export" : "Stop recording";
    set("gameMode", (replay ? "WuffBeat \xB7 PulseFour" : GAME_MODES[activeGameMode].name.toUpperCase()) + " \xB7 " + (editorPreview ? "HUD EDITOR" : studioReturn ? "STUDIO TEST" : replay ? "REPLAY" : mode === "campaign" ? "CAMPAIGN" : "FREE PLAY"));
    set("total", fmt(buffer.duration));
    set("speedLabel", `Scroll: ${prefs.speed.toFixed(2)} s`);
    set("timingLabel", `AUDIO CLOCK \xB7 ${prefs.offset} ms OFFSET`);
    const keyCap = (k) => {
      const el = document.createElement("kbd");
      el.textContent = keyName(k);
      el.dataset.key = k;
      return el;
    };
    $("keyLegend").replaceChildren(...prefs.keys.map((k, i) => {
      const el = keyCap(k);
      if (prefs.altKeys[i]) el.textContent += " / " + keyName(prefs.altKeys[i]);
      return el;
    }));
    $("inputOverlay").replaceChildren(...prefs.keys.map((k, i) => {
      const lane = document.createElement("span");
      lane.className = "input-lane";
      lane.append(keyCap(k));
      if (prefs.altKeys[i]) lane.append(keyCap(prefs.altKeys[i]));
      return lane;
    }));
    $("inputOverlay").hidden = !replay && !store.settings.inputOverlay;
    $("judges").replaceChildren(...JUDGES.map((j) => {
      const row = document.createElement("div");
      row.className = "judge-row";
      const a = document.createElement("span"), b = document.createElement("span");
      a.textContent = j;
      a.dataset.judgment = j;
      b.id = "judge" + j;
      b.textContent = "0";
      row.append(a, b);
      return row;
    }));
    set("combo", "");
    set("judgment", "");
    set("holdStatus", "");
    set("replayLiveComboValue", "0");
    syncGameHud(game);
    const current = game;
    if (videoFormat || autoVideo) {
      set("videoProgress", "Preparing local video\u2026");
      try {
        if (document.hidden || !document.hasFocus()) throw Error("Keep this tab visible and focused to record.");
        const video = await prepareReplayVideo({
          audioContext: ctx,
          stageCanvas: $("renderHost").querySelector("canvas"),
          title: t.title,
          difficulty: difficultyName(t, d),
          nickname,
          keys: prefs.keys.map((k, i) => [k, prefs.altKeys[i]].filter(Boolean)),
          hallway: appearance.hallway,
          hudSkin,
          hudVisibility: appearance.visibility,
          direction: appearance.direction,
          format: videoFormat,
          duration: buffer.duration,
          kind: videoFormat ? "replay" : "run"
        });
        if (game !== current || !videoFormat && current.videoNotice) {
          video.cancel();
          if (game !== current) return;
        } else {
          current.video = video;
          if (document.hidden || !document.hasFocus()) throw Error("Keep this tab visible and focused to record.");
          if (videoFormat) clock.gain.gain.value = 0;
          const lead2 = videoIntroSeconds({ replay: Boolean(replay), recording: true, preferred: store.settings.countdown });
          current.videoLead = lead2;
          set("videoProgress", "Starting recorder\u2026");
          const card = { intro: { remaining: lead2, total: lead2 } };
          video.draw(card);
          video.start(clock.captureGain);
          video.draw(card);
          await video.ready;
        }
      } catch (e) {
        if (game !== current) return;
        if (videoFormat) throw e;
        stopAutoVideo(current, e.message || "Could not start the video recording.");
      }
      if (game !== current) return;
    }
    current.started = true;
    $("backToSongs").disabled = false;
    if (editorPreview) {
      current.paused = true;
      clock.position = Math.max(0, Math.min(buffer.duration - 0.01, chart.notes[0].t - 0.55));
      set("countdown", "");
      paintHudEditStill(current);
      return;
    }
    const lead = videoIntroSeconds({ replay: Boolean(replay), recording: Boolean(current.video), preferred: store.settings.countdown });
    clock.start(-lead);
    if (!videoFormat && settingsModal.open) {
      pause(false, { showMenu: false });
      pauseSettingsGame = current;
    } else if (!videoFormat && (document.hidden || !document.hasFocus())) pause(true);
    else frame();
  } catch (e) {
    console.error("PulseFour could not start the play session:", e);
    if (videoFormat) {
      busy = false;
      videoFailure(e.message || "Could not start the video recording.", replay, videoFormat);
      return;
    }
    toast("Cannot start: " + e.message);
    if (game) exitGame();
    else {
      $("menu").hidden = false;
      $("game").hidden = true;
      document.querySelector("header").hidden = false;
    }
  } finally {
    busy = false;
    renderSelection();
  }
}
function applyGameDirection(value) {
  const direction = normalizeScrollDirection(value), root = $("game");
  root.dataset.direction = direction;
  root.dataset.scrollAxis = direction === "left" || direction === "right" ? "horizontal" : "vertical";
}
function syncGameHud(g, { layout = g.appearance.layout, visibility: visible2 = g.appearance.visibility, playfieldPosition: point = g.appearance.playfieldPosition } = {}) {
  applyGameDirection(g.appearance.direction);
  playfieldPosition.set(point);
  g.stage.setDirection?.(normalizeScrollDirection(g.appearance.direction));
  const visibility = g.videoFormat ? {} : { ...visible2 };
  if (g.replay) delete visibility.inputOverlay;
  $("replayLiveCombo").hidden = !g.replay || visibility.combo === false;
  $("inputOverlay").hidden = !g.replay && !(visibility.inputOverlay ?? store.settings.inputOverlay);
  applyHudLayout($("game"), g.videoFormat ? {} : layout, visibility);
}
function applyGameSkin(skin, hallway) {
  const el = $("game");
  el.classList.toggle("themed", !skin.native);
  el.dataset.hud = skin.id;
  el.dataset.hallway = hallway;
  for (const role of ["combo", "score"]) {
    const target = role === "combo" ? $("combo") : $("score");
    target.style.setProperty("--skin-label", skin.native ? "none" : `url("${skinSpriteURL(skin, skin.hud[role])}")`);
  }
  $("judgment").style.removeProperty("--badge");
}
function processEvents(g, t) {
  const events = g.engine.events.splice(0), holdHead = g.holdHeadCue;
  g.holdHeadCue = false;
  if ((holdHead || events.length) && !g.replay && !g.editorPreview) {
    for (const { event, endpoint } of gameplaySoundCues(events, holdHead)) void soundFx.play(event, store.settings.soundFx, { endpoint });
  }
  if (events.length) {
    g.stage.onJudgments?.(events, t);
    const e = events.at(-1);
    g.lastEvent = t;
    g.liveJudgment = e.judge;
    set("judgment", e.judge.toUpperCase());
    if (!g.hudSkin.native) $("judgment").style.setProperty("--badge", `url("${skinSpriteURL(g.hudSkin, g.hudSkin.judgments[e.judge])}")`);
    $("judgment").style.color = { Marvelous: "#70efc9", Perfect: "#e7f2ff", Great: "#a0c9ff", Good: "#f8d78c", Bad: "#f7a878", Miss: "#fc758a" }[e.judge];
    set("combo", g.engine.combo >= 2 ? g.engine.combo : "");
  }
  if (t - g.lastEvent > 0.65) {
    g.liveJudgment = "";
    set("judgment", "");
    $("judgment").style.removeProperty("--badge");
    if (!g.engine.combo) set("combo", "");
  }
}
function physicalKeys(g) {
  return g.queue?.physicalPressed ?? new Set(g.inputs.flatMap((inputs) => [...inputs].filter(isBindableKey)));
}
function renderInputs(g) {
  const overlay = $("inputOverlay");
  if (overlay.hidden) return;
  const active = physicalKeys(g);
  for (let i = 0; i < 4; i++) {
    const lane = overlay.children[i], head = lane.children[0], alt = lane.children[1];
    const alternateHeld = alt && active.has(alt.dataset.key);
    head.classList.toggle("is-held", active.has(head.dataset.key) || g.pressed[i] && !alternateHeld);
    if (alt) alt.classList.toggle("is-held", alternateHeld);
  }
}
function frame() {
  const g = game;
  if (!g || g.paused || g.ended) return;
  const now = g.clock.now(), t = now + g.prefs.offset / 1e3;
  const replayIntro = Boolean(g.replay && now < 0);
  if (g.queue) {
    if (!replayIntro) g.queue.advance(g.engine, t);
  } else {
    const events = g.engine.events.length;
    g.engine.advance(t);
    if (g.engine.events.length > events) g.recorder.record("advance", t);
  }
  processEvents(g, t);
  renderInputs(g);
  const keys = g.prefs.keys.map(keyName), active = g.engine.holds;
  const holdHint = active.map((n, l) => n ? (n.regrip == null ? "HOLD " : "RE-GRIP ") + keys[l] : "").filter(Boolean).join(" \xB7 ");
  if ($("holdStatus").textContent !== holdHint) set("holdStatus", holdHint);
  g.stage.draw(g.engine.notes, replayIntro ? 0 : t, g.prefs.speed, g.pressed, keys, active);
  const stamp = performance.now();
  if (g.video) {
    try {
      if (g.video.error) throw g.video.error;
      const take2 = recordingFrame(stamp, g.lastVideoFrame, now < 0);
      if (take2) {
        g.lastVideoFrame = take2;
        const duration = g.clock.buffer.duration;
        g.video.draw({
          score: g.engine.score,
          accuracy: g.engine.accuracy,
          maxCombo: g.engine.maxCombo,
          liveCombo: g.engine.combo,
          counts: g.engine.counts,
          pressed: g.pressed,
          physical: physicalKeys(g),
          time: now,
          duration,
          intro: now < 0 ? { remaining: -now, total: g.videoLead } : null,
          direction: g.appearance.direction,
          judgment: g.liveJudgment
        });
        const pct = Math.max(0, Math.min(100, Math.floor(now / duration * 100)));
        const label2 = `Recording ${g.video.extension.toUpperCase()} \xB7 ${now < 0 ? "Intro" : pct + "%"}`;
        if ($("videoProgress").textContent !== label2) set("videoProgress", label2);
      }
    } catch (e) {
      if (g.videoFormat) {
        videoFailure(e.message, g.replay, g.videoFormat);
        return;
      }
      stopAutoVideo(g, e.message);
    }
  }
  const lead = g.replay || g.video ? now : t;
  const count = lead < 0 ? String(Math.min(g.replay ? REPLAY_COUNTDOWN : Infinity, Math.ceil(-lead))) : "";
  if ($("countdown").textContent !== count) set("countdown", count);
  set("score", String(g.engine.score).padStart(7, "0"));
  set("accuracy", g.engine.accuracy.toFixed(2) + "%");
  set("maxCombo", g.engine.maxCombo);
  if (g.replay) set("replayLiveComboValue", g.engine.combo);
  for (const j of JUDGES) set("judge" + j, g.engine.counts[j]);
  set("elapsed", fmt(g.clock.now()));
  $("bar").style.width = `${Math.max(0, Math.min(100, g.clock.now() / g.clock.buffer.duration * 100))}%`;
  if (g.clock.now() >= g.clock.buffer.duration + 0.2) {
    if (g.editorPreview) {
      setHudEditorTransport(false);
      return;
    }
    finish();
    return;
  }
  g.raf = requestAnimationFrame(frame);
}
function hit(l, source) {
  const g = game;
  if (!g || g.ended || g.replay) return;
  const lane = g.inputs[l], first = !lane.size;
  if (lane.has(source)) return;
  lane.add(source);
  g.pressed[l] = true;
  if (g.paused) return;
  const t = g.clock.now() + g.prefs.offset / 1e3;
  if (isBindableKey(source)) g.recorder.record("input", t, { key: source, down: true });
  if (first) {
    g.recorder.record("hit", t, l);
    if (t >= -0.16) {
      const held = g.engine.holds[l];
      g.engine.hit(l, t);
      if (g.engine.holds[l] && g.engine.holds[l] !== held) g.holdHeadCue = true;
    }
  }
}
function release(l, source) {
  const g = game;
  if (!g || g.replay || !g.inputs[l].delete(source)) return;
  if (!g.inputs[l].size) g.pressed[l] = false;
  if (g.paused || g.ended) return;
  const t = g.clock.now() + g.prefs.offset / 1e3;
  if (isBindableKey(source)) g.recorder.record("input", t, { key: source, down: false });
  if (!g.inputs[l].size) {
    g.recorder.record("release", t, l);
    g.engine.release(l, t);
  }
}
function showPauseMenu(g) {
  modalOpen(`<span class="eyebrow">${g.replay ? "REPLAY PAUSED" : "SESSION PAUSED"}</span><h2>Take a moment.</h2>
  <p>${g.replay ? "Replay resumes after a three-second countdown." : "The song and chart stay frozen until the countdown ends. Hold any active long-note keys to get ready."}</p>
  ${g.videoNotice ? '<p id="pauseVideoNotice" role="status"></p>' : ""}<div class="modal-actions"><button class="primary" id="resume">RESUME <span>\u2192</span></button><button class="secondary" id="pauseOptions">Settings</button><button class="secondary" id="retry">Restart track</button><button class="secondary" id="quit">${g.studioReturn ? "Back to Studio" : "Exit to menu"}</button></div>`, { resume, pauseOptions: () => openPauseSettings(g), retry: restart, quit: leavePlaySession });
  if (g.videoNotice) set("pauseVideoNotice", g.videoNotice);
}
function clearResumeCountdown(g) {
  if (g.resumeRaf) cancelAnimationFrame(g.resumeRaf);
  g.resumeRaf = 0;
  g.resumeDeadline = null;
  $("countdown").classList.remove("resume-countdown");
  set("countdown", "");
}
function pause(lostFocus = false, { showMenu = true } = {}) {
  const g = game;
  if (!g || g.ended) return;
  if (g.videoFormat) {
    if (lostFocus === true) cancelVideo("Recording cancelled because the tab lost focus. Stay on this tab while exporting.");
    return;
  }
  if (lostFocus === true && g.autoVideo && !g.videoNotice) stopAutoVideo(g, "Recording stopped because the game tab lost focus. Your run can still be exported from History.");
  if (!g.started) return;
  if (lostFocus === true && !g.replay) {
    for (const inputs of g.inputs) inputs.clear();
    g.pressed.fill(false);
  }
  if (g.resumeDeadline != null) {
    clearResumeCountdown(g);
    showPauseMenu(g);
    return;
  }
  if (g.paused) {
    if (lostFocus === true && g.videoNotice && !pauseSettingsGame) showPauseMenu(g);
    return;
  }
  g.paused = true;
  g.clock.pause();
  soundFx.stop("game");
  try {
    g.video?.pause();
  } catch (e) {
    stopAutoVideo(g, e.message);
  }
  g.recorder?.record("pause", g.clock.position + g.prefs.offset / 1e3, { pressed: g.pressed, physical: [...physicalKeys(g)] });
  cancelAnimationFrame(g.raf);
  if (showMenu) showPauseMenu(g);
}
function resume() {
  const g = game;
  if (!g || !g.paused || g.ended || g.resumeDeadline != null) return;
  closeModal();
  g.resumeDeadline = performance.now() + 3e3;
  $("countdown").classList.add("resume-countdown");
  const tick = (now) => {
    if (game !== g || !g.paused || g.resumeDeadline == null) return;
    const left = g.resumeDeadline - now;
    const t = g.clock.position + g.prefs.offset / 1e3, keys = g.prefs.keys.map(keyName);
    if (left > 0) {
      const count = Math.ceil(left / 1e3);
      if ($("countdown").textContent !== String(count)) set("countdown", count);
      renderInputs(g);
      g.stage.draw(g.engine.notes, t, g.prefs.speed, g.pressed, keys, g.engine.holds);
      g.resumeRaf = requestAnimationFrame(tick);
      return;
    }
    clearResumeCountdown(g);
    g.paused = false;
    if (!g.replay) {
      g.recorder.record("resume", t, { pressed: g.pressed, physical: [...physicalKeys(g)] });
      g.engine.resume(t, g.pressed);
    }
    try {
      g.video?.resume();
    } catch (e) {
      stopAutoVideo(g, e.message);
    }
    g.clock.start(g.clock.position);
    frame();
  };
  tick(performance.now());
}
function restart() {
  if (!game) return;
  const g = game;
  exitGame();
  if (g.studioReturn) {
    void start({ track: g.track, difficulty: g.diff, studioReturn: g.studioReturn });
    return;
  }
  if (g.replay) {
    watchReplay(g.replay);
    return;
  }
  selected = g.track;
  diff = g.diff;
  void start();
}
function exitGame() {
  soundFx.stop("game");
  pauseSettingsGame = null;
  if (settingsModal.open) closeSettings();
  if (game) {
    game.video?.cancel();
    cancelAnimationFrame(game.raf);
    if (game.resumeDeadline != null) clearResumeCountdown(game);
    game.clock.dispose();
    game.stage.dispose();
    game = null;
  }
  closeModal();
  $("game").hidden = true;
  $("game").removeAttribute("data-replay");
  $("menu").hidden = false;
  $("videoExportBanner").hidden = true;
  $("pause").hidden = false;
  document.querySelector("header").hidden = false;
  if (tab === "scores") renderScores();
  else renderMenu();
}
function finish() {
  const g = game;
  if (!g || g.ended) return;
  g.ended = true;
  g.clock.pause();
  g.queue?.advance(g.engine, Infinity);
  const r = g.engine.result(), cleared = r.accuracy >= 75;
  if (g.videoFormat && g.video) {
    void finishVideo(g);
    return;
  }
  let completedReplay = null, completedRun = null;
  if (!g.replay && !g.studioReturn) {
    const date = (/* @__PURE__ */ new Date()).toISOString();
    const entry = {
      trackId: g.track.id,
      title: g.track.title,
      titleStyle: 1,
      difficulty: g.diff,
      ...importedMaps(g.track) ? { difficultyLabel: difficultyName(g.track, g.diff) } : {},
      mode: g.mode,
      date,
      nickname: g.nickname,
      score: r.score,
      accuracy: r.accuracy,
      maxCombo: r.maxCombo,
      chartVersion: g.chart.version ?? "",
      fingerprint: chartFingerprint(g.chart),
      settings: g.prefs,
      appearance: g.appearance,
      events: g.recorder.snapshot(),
      useRecordedAdvance: true
    };
    const saved = saveRun(entry);
    completedRun = saved.run;
    if (Array.isArray(entry.events)) completedReplay = { ...entry, id: saved.run?.id };
    const score = { ...r, date, historyId: saved.run?.id, mode: g.mode };
    if (g.campaignSave) recordCampaignScore(g.campaignSave, g.track.id, g.diff, score);
    else recordSeason(g.track.id, g.diff, score);
  }
  let campaignMessage = "";
  if (g.campaignSave) {
    const availableBefore = new Set(tracks.filter((track) => campaignUnlocked(track, g.campaignSave.cleared)).map((track) => track.id));
    const outcome = commitCampaignRun(g.campaignSave, g.track.id, g.diff, g.chart, r);
    save();
    const routes = tracks.filter((track) => !availableBefore.has(track.id) && campaignUnlocked(track, g.campaignSave.cleared));
    const labels2 = campaignGoals(g.chart).filter((goal) => outcome.newMedals.includes(goal.id)).map((g2) => g2.title);
    campaignMessage = [routes.length ? `New stages unlocked: ${routes.length}` : "", labels2.length ? `New medals: ${labels2.join(", ")}` : ""].filter(Boolean).join(" \xB7 ");
  }
  const grade = r.accuracy >= 98 ? "S" : r.accuracy >= 92 ? "A" : r.accuracy >= 85 ? "B" : cleared ? "C" : "D";
  modalOpen(
    `<span class="eyebrow">${g.studioReturn ? "STUDIO TEST FINISHED" : g.replay ? "REPLAY FINISHED" : g.mode === "campaign" && cleared ? "TRACK CLEARED" : "RUN COMPLETE"}</span><h2>${grade} RANK</h2><div class="resultbig">${r.score.toLocaleString()}</div><div class="resultsgrid"><div><small>Accuracy</small><b>${r.accuracy.toFixed(2)}%</b></div><div><small>Max combo</small><b>${r.maxCombo}</b></div><div><small>Misses</small><b>${r.counts.Miss}</b></div><div><small>Mean timing</small><b>${r.meanOffset.toFixed(1)} ms</b></div></div><p>${JUDGES.map((j) => `${j}: ${r.counts[j]}`).join(" \xB7 ")}</p><div class="modal-actions"><button id="back" class="primary">${g.studioReturn ? "BACK TO STUDIO" : "BACK TO MENU"} <span>\u2192</span></button><button id="again" class="secondary">${g.replay ? "Replay again" : "Play again"}</button>${completedReplay ? '<button id="watchRun" class="secondary">Watch replay</button><button id="exportRunVideo" class="secondary">Export video</button>' : ""}</div><p id="campaignResult"></p>${g.autoVideo ? '<p id="resultVideoStatus" role="status"></p><button id="downloadRunVideo" class="secondary" type="button" hidden>Download video</button>' : ""}`,
    { back: leavePlaySession, again: restart, ...completedReplay ? { watchRun: () => {
      exitGame();
      watchReplay(completedReplay);
    }, exportRunVideo: () => {
      exitGame();
      offerVideoExport(completedReplay);
    } } : {} }
  );
  set("campaignResult", campaignMessage);
  if (g.autoVideo) {
    const status = $("resultVideoStatus");
    status.dataset.runId = completedRun?.id ?? "";
    status.textContent = g.video ? "Finishing your video\u2026" : g.videoNotice;
    if (g.video && completedRun) void finishAutoVideo(g, completedRun);
  }
}
function stopAutoVideo(g, reason) {
  if (!g.autoVideo || g.ended || g.videoNotice) return;
  g.video?.cancel();
  g.video = null;
  g.videoNotice = reason || "The video recording stopped.";
  $("videoExportBanner").hidden = true;
  toast(g.videoNotice);
}
function showResultVideo(run, message2, ready = false) {
  const status = $("resultVideoStatus");
  if (!status || status.dataset.runId !== run.id) return;
  status.textContent = message2;
  if (ready) {
    const download = $("downloadRunVideo");
    download.hidden = false;
    download.onclick = () => void downloadRunVideo(run);
  }
}
async function finishAutoVideo(g, run) {
  const recorder = g.video;
  g.video = null;
  let video;
  try {
    const capture = await recorder.finish();
    const suffix = run.date.replace(/[:.]/g, "-");
    video = await indexVideo({ ...capture, filename: capture.filename.replace(/\.[^.]+$/, ` - ${suffix}.${capture.extension}`), title: run.title, date: run.date });
    video.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
  } catch (e) {
    showResultVideo(run, e.message || "Could not finish the video. You can export the replay instead.");
    toast("Video not saved. You can export your replay instead.");
    return;
  }
  pendingRunVideos.set(run.id, video);
  setLastVideo(video, null, "auto");
  showResultVideo(run, "Video ready. Keeping a copy in this browser\u2026", true);
  try {
    await saveRunVideo(run.id, video);
    savedRunVideos.add(run.id);
    updateLastVideoStorage(video, true);
    showResultVideo(run, "Video ready to download. You can also find it in History.", true);
  } catch {
    sessionRunVideo = { id: run.id, video };
    updateLastVideoStorage(video, false);
    showResultVideo(run, "Browser storage is unavailable or full. Download the video before closing this page.", true);
    toast("Download this video before closing. Browser storage could not keep a copy.");
  } finally {
    pendingRunVideos.delete(run.id);
    if (tab === "scores" && !game) renderScores();
    void refreshRunVideos();
  }
}
function cancelVideo(reason = "Video recording cancelled.") {
  const g = game;
  if (!g?.videoFormat) return;
  busy = false;
  videoFailure(reason, g.replay, g.videoFormat);
}
$("cancelReplayVideo").onclick = () => game?.videoFormat ? cancelVideo() : game && stopAutoVideo(game, "Recording stopped. Your run will continue.");
async function finishVideo(g) {
  const recorder = g.video;
  set("videoProgress", "Finishing the local video\u2026");
  try {
    const capture = await recorder.finish();
    if (game !== g) return;
    set("videoProgress", "Preparing the video for seeking\u2026");
    const video = await indexVideo({ ...capture, title: g.track.title, date: (/* @__PURE__ */ new Date()).toISOString() });
    if (game !== g) return;
    g.video = null;
    videoIssue = null;
    video.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
    setLastVideo(video, null, "replay");
    toExportHistory();
    $("videoExports").scrollIntoView({ block: "nearest" });
    $("videoDownload").focus({ preventScroll: true });
    try {
      await saveLastVideo(video);
      updateLastVideoStorage(video, true);
    } catch {
      updateLastVideoStorage(video, false);
    }
    renderVideoExports();
  } catch (e) {
    if (game === g) videoFailure(e.message || "Could not finish the video.", g.replay, g.videoFormat);
  }
}
function confirmSongRemoval(songs) {
  if (busy || game || !Array.isArray(songs)) return;
  const eligible2 = songs.filter((t) => custom.includes(t) && (t.persisted || t.imported));
  if (!eligible2.length) return;
  songPreview.pause();
  const count = eligible2.length;
  modalOpen(`<span class="eyebrow">LOCAL LIBRARY</span><h2>Remove ${count === 1 ? "this import" : count + " imports"}?</h2>
   <p>The local copies and their charts will be removed. Your original files, settings and past results stay.</p>
   <ul id="importRemovalList"></ul><div class="modal-actions"><button class="primary" id="confirmRemove">Remove ${count === 1 ? "1 song" : count + " songs"}</button><button class="secondary" id="cancelRemove">Cancel</button></div>`, {
    confirmRemove: async () => {
      if (busy) return;
      busy = true;
      $("confirmRemove").disabled = $("cancelRemove").disabled = dismissButton.disabled = true;
      try {
        await removeSongs(eligible2.filter((t) => t.persisted).map((t) => t.id));
        const removed = new Set(eligible2.map((t) => t.id));
        eligible2.forEach(dropArtwork);
        custom = custom.filter((t) => !removed.has(t.id));
        if (decodedTrack && removed.has(decodedTrack.id)) {
          decodedTrack = null;
          decodedPromise = null;
        }
        if (selected && removed.has(selected.id)) selected = custom[0] ?? tracks[0];
        closeModal();
        message(`${count} ${count === 1 ? "song" : "songs"} removed from your local library.`);
      } catch {
        toast("Could not remove the selected songs from local storage.");
        if ($("confirmRemove")) $("confirmRemove").disabled = $("cancelRemove").disabled = dismissButton.disabled = false;
      } finally {
        busy = false;
        renderMenu();
      }
    },
    cancelRemove: closeModal
  });
  const list = $("importRemovalList");
  for (const t of eligible2.slice(0, 8)) {
    const li = document.createElement("li");
    li.textContent = t.title;
    list.append(li);
  }
  if (count > 8) {
    const li = document.createElement("li");
    li.textContent = `And ${count - 8} more`;
    list.append(li);
  }
}
$("removeSong").onclick = () => confirmSongRemoval(selected ? [selected] : []);
$("changeCover").onclick = () => {
  if (!busy) $("coverFile").click();
};
$("coverFile").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (file) void changeLocalCover(file);
};
$("resetCover").onclick = () => void changeLocalCover(null);
async function changeLocalCover(file) {
  const track = selected;
  if (busy || game || !track || !track.persisted && !track.imported) return;
  busy = true;
  renderSelection();
  try {
    const artworkOverride = file ? await normalizeTrackArtwork(file) : null;
    if (track.persisted) await saveSongArtwork(track.id, { artworkOverride });
    track.artworkOverride = artworkOverride;
    message(file ? "Cover saved locally. The audio file was not changed." : "Restored the original or default cover.");
  } catch (e) {
    toast(e.message || "Could not save this cover.");
  } finally {
    busy = false;
    renderMenu();
  }
}
async function scanExistingCovers(items2) {
  let cursor = 0;
  const scan = async () => {
    while (cursor < items2.length) {
      const t = items2[cursor++];
      if (t.artScanned) continue;
      try {
        const file = await readSong(t.id), embeddedArtwork = file ? await extractTrackArtwork(file) : null;
        if (!custom.includes(t)) continue;
        await saveSongArtwork(t.id, { embeddedArtwork, artScanned: true });
        Object.assign(t, { embeddedArtwork, artScanned: true });
      } catch {
      }
    }
  };
  await Promise.all([scan(), scan()]);
  if (tab === "free" && !game && !busy) renderMenu();
}
function canExportMap(track) {
  return Boolean(track && !track.official && (track.audio || track.imported || track.persisted) && DIFF.some((level) => track.charts[level]?.notes?.length));
}
async function mapArchive(track, format2) {
  const audio = await studioSourceFile(track);
  if (format2 === "pfmap") return createNativeMapPack({
    title: track.title,
    artist: track.subtitle,
    audio,
    artwork: track.artworkOverride ?? track.sourceArtwork ?? track.embeddedArtwork,
    charts: track.charts,
    difficulties: track.chartNames ?? track.osuDifficulties
  });
  let bytes2 = new Uint8Array(await audio.arrayBuffer()), type = detectOsuAudioType(bytes2);
  if (!type) {
    bytes2 = await encodeVorbis(await decode(track));
    type = "ogg";
  }
  return createOsuArchive({ charts: track.charts, audio: bytes2, type, title: track.title, artist: track.subtitle });
}
function openBulkMapExport() {
  if (busy || game || tab !== "free") return;
  const tracks2 = custom.filter(canExportMap), picks = [];
  if (!tracks2.length) {
    toast("There are no local maps to export.");
    return;
  }
  songPreview.pause();
  modalOpen('<section class="library-modal"><span class="eyebrow">FREE PLAY \xB7 LOCAL LIBRARY</span><h2>Export maps</h2><p>Select up to 20 songs. Their playable difficulties and audio will be saved in one ZIP. Share only content you may distribute.</p><label>Map format <select id="bulkMapType"><option value="pfmap">Shareable map (.pfmap)</option><option value="osz">osu!mania map (.osz)</option></select></label><div class="bulk-map-list" id="bulkMapChoices"></div><div class="bulk-map-controls"><button type="button" class="secondary" id="selectBulkMaps">Select first 20</button><button type="button" class="secondary" id="clearBulkMaps">Clear</button><span id="bulkMapSelected" role="status"></span></div><div class="modal-actions"><button type="button" class="primary" id="confirmBulkMaps">Download ZIP</button><button type="button" class="secondary" id="cancelBulkMaps">Cancel</button></div></section>', {
    selectBulkMaps: () => {
      picks.forEach((input, i) => {
        input.checked = i < 20;
      });
      sync();
    },
    clearBulkMaps: () => {
      picks.forEach((input) => {
        input.checked = false;
      });
      sync();
    },
    confirmBulkMaps: () => runBulkMapExport(tracks2.filter((_, i) => picks[i].checked), $("bulkMapType").value),
    cancelBulkMaps: closeModal
  });
  for (const t of tracks2) {
    const row = document.createElement("label"), check = document.createElement("input"), name = document.createElement("span");
    check.type = "checkbox";
    check.addEventListener("change", sync);
    name.textContent = t.title;
    row.append(check, name);
    picks.push(check);
    $("bulkMapChoices").append(row);
  }
  const first = tracks2.indexOf(selected);
  if (first >= 0) picks[first].checked = true;
  function sync() {
    const n = picks.filter((input) => input.checked).length;
    $("confirmBulkMaps").disabled = !n || n > 20;
    set("bulkMapSelected", n > 20 ? `${n} selected \xB7 limit 20` : `${n} selected`);
  }
  sync();
}
async function runBulkMapExport(tracks2, format2) {
  if (busy || game || !tracks2.length || tracks2.length > 20) return;
  busy = true;
  renderSelection();
  modalOpen('<section class="library-modal"><span class="eyebrow">FREE PLAY \xB7 EXPORT</span><h2>Preparing map packs</h2><p id="packExportStatus" role="status"></p><progress id="packExportProgress" aria-label="Packs prepared" value="0"></progress></section>', {});
  const bar = $("packExportProgress");
  bar.max = tracks2.length;
  dismissButton.disabled = true;
  const packs = [], failures = [];
  let size2 = 0;
  try {
    for (const [index, track] of tracks2.entries()) {
      set("packExportStatus", `${index + 1} / ${tracks2.length} \xB7 ${track.title}`);
      try {
        const pack = await mapArchive(track, format2), bytes2 = pack.blob?.size ?? pack.bytes?.byteLength;
        if (size2 + bytes2 + 4096 + 512 * packs.length > MAX_BULK_MAP_BYTES) throw Error("ZIP size limit reached. Try a smaller batch.");
        size2 += bytes2;
        packs.push(pack);
      } catch (e) {
        failures.push(`${track.title}: ${e.message || "Could not export this map."}`);
      }
      bar.value = index + 1;
    }
    if (packs.length) {
      const archive = await exportBulkMaps(packs, { filename: format2 === "osz" ? "PulseFour osu!mania maps.zip" : "PulseFour shareable maps.zip" });
      downloadLocalFile(archive);
    }
    modalOpen('<section class="library-modal"><span class="eyebrow">FREE PLAY \xB7 EXPORT</span><h2>Map export complete</h2><p id="packExportResult" role="status"></p><ul id="packExportFailures" class="batch-import-errors"></ul><div class="modal-actions"><button class="primary" id="donePackExport" type="button">Done</button></div></section>', { donePackExport: closeModal });
    set("packExportResult", packs.length ? `Downloaded ${packs.length} of ${tracks2.length} selected packs in one ZIP.` : "No packs could be exported.");
    for (const error2 of failures) {
      const li = document.createElement("li");
      li.textContent = error2;
      $("packExportFailures").append(li);
    }
  } catch (e) {
    closeModal();
    toast(e.message || "Could not build the ZIP.");
  } finally {
    busy = false;
    renderMenu();
  }
}
$("bulkExportMapsButton").onclick = openBulkMapExport;
$("exportNative").onclick = async () => {
  const track = selected;
  if (!track || track.official || busy || game) return;
  songPreview.pause();
  busy = true;
  renderSelection();
  message("Preparing your shareable map pack\u2026");
  try {
    const audio = await studioSourceFile(track);
    const pack = await createNativeMapPack({
      title: track.title,
      artist: track.subtitle,
      audio,
      artwork: track.artworkOverride ?? track.sourceArtwork ?? track.embeddedArtwork,
      charts: track.charts,
      difficulties: track.chartNames ?? track.osuDifficulties
    });
    downloadLocalFile(pack);
    message(`Exported ${pack.count} ${pack.count === 1 ? "chart" : "charts"} with audio. Import the .pfmap in Free Play.`);
    toast("Shareable map downloaded.");
  } catch (e) {
    message("Could not export the map.");
    toast(e.message || "The map could not be packaged.");
  } finally {
    busy = false;
    renderSelection();
  }
};
$("exportOsu").onclick = async () => {
  const track = selected;
  if (busy || game || !track || (track.official || !track.persisted && !track.imported)) return;
  busy = true;
  renderSelection();
  message("Preparing your local osu!mania beatmap pack\u2026");
  try {
    const file = track.persisted ? await readSong(track.id) : track.sourceFile;
    if (!file && !track.buffer) throw Error("Local audio is missing. Import it again.");
    let bytes2 = file ? new Uint8Array(await file.arrayBuffer()) : null;
    let type = bytes2 ? detectOsuAudioType(bytes2) : null;
    if (!type) {
      message("Converting audio locally to Ogg Vorbis\u2026");
      bytes2 = await encodeVorbis(await decode(track));
      type = "ogg";
    }
    const title2 = track.title;
    const pack = createOsuArchive({ charts: track.charts, audio: bytes2, type, title: title2 });
    const url = URL.createObjectURL(new Blob([pack.bytes], { type: "application/x-osu-beatmap-archive" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = pack.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 4e3);
    message(`Exported ${pack.count} 4K ${pack.count === 1 ? "chart" : "charts"} with audio. Open the .osz in osu!.`);
  } catch (e) {
    message("osu!mania export failed.");
    toast(e.message || String(e));
  } finally {
    busy = false;
    renderSelection();
  }
};
for (const img of document.querySelectorAll("#nav img,.brand-wordmark")) {
  const useImage = () => {
    img.hidden = img.naturalWidth === 0;
  };
  img.addEventListener("load", useImage);
  img.addEventListener("error", useImage);
  if (img.complete) useImage();
}
$("navStudio").onclick = openStudioLauncher;
$("nav").onclick = (e) => {
  const target = e.target.closest?.("button[data-tab]")?.dataset.tab;
  if (target === "campaign") openCampaignSaves();
  else if (target) tabTo(target);
};
$("home").onclick = (e) => {
  e.preventDefault();
  tabTo("home");
};
$("settings").onclick = () => openSettings();
$("play").onclick = () => void start();
$("generateCurrent").onclick = offerGeneratePreview;
$("import").onclick = () => openSongImport();
$("landingNickname").maxLength = MAX_NICKNAME_LENGTH;
$("landingNickname").oninput = () => set("landingNameStatus", "");
$("landingNickname").onchange = () => saveLandingProfile({ feedback: true });
$("landingProfile").onsubmit = (e) => {
  e.preventDefault();
  saveLandingProfile({ feedback: true, force: true });
};
$("landingCampaign").onclick = openCampaignSaves;
$("campaignSavesButton").onclick = openCampaignSaves;
for (const [id, mode] of Object.entries(GAME_MODES)) $("libraryGameMode").add(new Option(mode.label, id));
$("libraryGameMode").value = activeGameMode;
$("libraryGameMode").onchange = (e) => setGameMode(e.target.value);
$("landingFree").onclick = openPlayModes;
$("landingHistory").onclick = () => tabTo("scores");
$("landingGenerate").onclick = () => openSongImport();
mountBridgeHome($("landingBridge"));
$("landingStudio").onclick = openStudioLauncher;
$("landingOptions").onclick = () => openSettings();
$("landingCalibration").onclick = () => {
  if (busy || game) return;
  openSettings({ section: SETTINGS_SECTION.TIMING });
  const panel2 = settingsModal.querySelector("#timingCalibration"), scroll = settingsModal.querySelector("#settingsScroll");
  if (panel2 && scroll) {
    scroll.scrollTop += panel2.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 12;
    panel2.querySelector('[data-cal="start"]')?.focus({ preventScroll: true });
  }
};
$("landingHelper").onclick = () => {
  if (!busy && !game) modalOpen('<span class="eyebrow">OPTIONAL \xB7 WINDOWS 64-BIT</span><h2>Local Bridge</h2>' + helperInformationMarkup(), {});
};
syncLandingProfile();
$("openChartStudio").onclick = () => {
  if (selected && tab === "free") void prepareStudio(selected);
};
$("file").addEventListener("cancel", () => {
  pendingLocalImport = null;
});
$("file").onchange = () => {
  const files = [...$("file").files], file = files[0], options2 = pendingLocalImport;
  pendingLocalImport = null;
  $("file").value = "";
  if (!file) return;
  if (options2?.manual) {
    if (/\.(osz|osu|pfmap)$/i.test(file.name)) {
      toast("Choose an audio file for this map creation mode.");
      return;
    }
    if (($("importTitle") || $("studioLauncherTitle")) && modal.open) closeModal();
    void importWithIntent(file, options2);
    return;
  }
  if (files.length > 1) {
    void importBatch(files, options2 ?? void 0);
    return;
  }
  if (/\.(osz|pfmap)$/i.test(file.name)) {
    void importOsu(file);
    return;
  }
  void importWithIntent(file, options2 ?? void 0);
};
$("backToSongs").onclick = () => {
  const g = game;
  if (!g || g.videoFormat || liveHudEditor || g.editorPreview || g.studioReturn) return;
  const target = g.replay?.mode === "campaign" && g.track.official ? "campaign" : g.replay ? "free" : tab;
  ++loadToken;
  exitGame();
  selected = g.track;
  diff = g.diff;
  tabTo(target);
};
$("pause").onclick = pause;
window.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.isComposing) return;
  if (e.code === "Escape") {
    e.preventDefault();
    if (e.repeat) return;
    if (trackOptions.close(true)) return;
    if (settingsModal.open) {
      settingsBack();
      return;
    }
    if (liveHudEditor) {
      backFromHudEditor();
      return;
    }
    if (game?.videoFormat) {
      cancelVideo();
      return;
    }
    if (game) {
      if (game.ended) {
        dismissModal();
        return;
      }
      if (game.paused && game.resumeDeadline == null) resume();
      else pause();
      return;
    }
    if (!modal.open && tab === CAMPAIGN_PROFILES_TAB && campaignProfilePage.escape()) return;
    openSettings();
    return;
  }
  if (e.repeat || settingsModal.open) return;
  if (game) {
    if (liveHudEditor) {
      const input = e.target.closest?.("input,button,select,textarea,[contenteditable]");
      if (input || !game.editorPreview) return;
      if (e.code === "Space") {
        e.preventDefault();
        setHudEditorTransport(game.paused);
        return;
      }
      const lane2 = findBoundLane(game.prefs, e.code);
      if (lane2 >= 0 && !game.paused) {
        e.preventDefault();
        hit(lane2, e.code);
      }
      return;
    }
    if (modal.open && e.code === "Space" && document.activeElement?.closest?.("button,input,select")) return;
    if (game.videoFormat) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (!game.ended) game.resumeDeadline != null ? pause() : game.paused ? resume() : pause();
      return;
    }
    const lane = findBoundLane(game.prefs, e.code);
    if (lane >= 0) {
      e.preventDefault();
      hit(lane, e.code);
    }
  } else if (e.code === "Space" && !modal.open && (tab === "free" || tab === "campaign") && !["BUTTON", "INPUT", "SELECT"].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    start();
  }
});
window.addEventListener("keyup", (e) => {
  const l = game ? findBoundLane(game.prefs, e.code) : -1;
  if (l >= 0) release(l, e.code);
});
function handleGameFocusLost() {
  if (!game || game.ended) return;
  if (liveHudEditor) {
    if (game.editorPreview) setHudEditorTransport(false);
    else if (game.autoVideo && !game.videoNotice) stopAutoVideo(game, "Recording stopped because the game tab lost focus.");
    return;
  }
  pause(true);
}
window.addEventListener("blur", () => {
  soundFx.stop();
  handleGameFocusLost();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    songPreview.pause();
    handleGameFocusLost();
  }
});
var pointers = /* @__PURE__ */ new Map();
$("stage").addEventListener("pointerdown", (e) => {
  if (!game || game.replay || game.paused && game.resumeDeadline == null || game.ended) return;
  e.preventDefault();
  const r = $("stage").getBoundingClientRect(), l = game.stage.laneAt(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
  pointers.set(e.pointerId, l);
  $("stage").setPointerCapture(e.pointerId);
  hit(l, e.pointerId);
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) $("stage").addEventListener(name, (e) => {
  if (pointers.has(e.pointerId)) {
    release(pointers.get(e.pointerId), e.pointerId);
    pointers.delete(e.pointerId);
  }
});
enhanceSelectMenus(document);
void loadThree();
(async () => {
  try {
    const r = await fetch("assets/tracks-season02-r2.json");
    if (!r.ok) throw Error("Track manifest missing");
    tracks = await Promise.all((await r.json()).map(async (t) => {
      const r2 = await fetch(t.chart);
      if (!r2.ok) throw Error("Chart missing: " + t.title);
      return { ...t, official: true, charts: await r2.json() };
    }));
    selected ??= tracks[0];
    $("landingGenerate").disabled = !selected;
    if (tab === "free" || tab === "campaign") tabTo(tab, { focus: false });
    try {
      const saved = await readLibrary();
      for (const entry of saved) if (!custom.some((t) => t.id === entry.id)) custom.push(entry);
      void scanExistingCovers(saved);
      if (!busy && !game && tab === "free") renderMenu();
      else if (tab === "scores") renderScores();
    } catch {
      message("Local storage is unavailable. Imports will last for this session only.");
    }
  } catch (e) {
    message("Failed to load tracks: " + e.message);
    toast("Use the local HTTP launcher instead of opening index.html directly.");
  }
})();
