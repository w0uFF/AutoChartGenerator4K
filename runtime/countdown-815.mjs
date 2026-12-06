const voices = new Set(["1", "2", "3", "4", "off"]);
export const countdownVoice = value => voices.has(String(value)) ? String(value) : "4";
export const countdownLength = value => Number.isInteger(value) && value >= 1 && value <= 10 ? value : 3;

const byContext = new WeakMap();
export function loadCountdownVoice(context, choice) {
  const voice = countdownVoice(choice);
  if (!context || voice === "off") return Promise.resolve(null);
  const cache = byContext.get(context) ?? new Map();
  byContext.set(context, cache);
  if (!cache.has(voice)) {
    const loading = fetch(new URL(`../assets/countdown/voice-${voice}.mp3?v=815`, import.meta.url)).then(async response => {
      if (!response.ok) throw Error("Countdown audio unavailable.");
      const audio = await context.decodeAudioData(await response.arrayBuffer());
      if (audio.duration < 10.98) throw Error("Countdown audio is incomplete.");
      return audio;
    }).catch(() => { cache.delete(voice); return null; });
    cache.set(voice, loading);
  }
  return cache.get(voice);
}

export function playCountdownVoice(context, buffer, { at, seconds, volume, go = true }) {
  if (!buffer || context.state !== "running" || !(volume > 0) || !Number.isFinite(at)) return () => {};
  const output = context.createGain();
  output.gain.value = Math.min(1, volume);
  output.connect(context.destination);
  const sources = new Set();
  for (let cue = Math.min(10, Math.max(0, Math.ceil(seconds))); cue >= (go ? 0 : 1); cue--) {
    const when = at - cue;
    if (when < context.currentTime - .09) continue;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      if (!sources.size) output.disconnect();
    };
    source.start(Math.max(context.currentTime, when), 10 - cue, cue === 0 ? .75 : 1);
  }
  if (!sources.size) output.disconnect();
  return () => {
    for (const source of sources) {
      source.onended = null;
      try { source.stop(); } catch {}
      source.disconnect();
    }
    sources.clear();
    output.disconnect();
  };
}
