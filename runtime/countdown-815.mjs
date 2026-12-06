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
    const loading = fetch(new URL(`../assets/countdown/voice-${voice}.mp3?v=816`, import.meta.url)).then(async response => {
      if (!response.ok) throw Error("Countdown audio unavailable.");
      const audio = await context.decodeAudioData(await response.arrayBuffer());
      if (audio.duration < 9.98) throw Error("Countdown audio is incomplete.");
      return audio;
    }).catch(() => { cache.delete(voice); return null; });
    cache.set(voice, loading);
  }
  return cache.get(voice);
}

export function playCountdownVoice(context, buffer, { at, seconds, volume }) {
  if (!buffer || context.state !== "running" || !(volume > 0) || !Number.isFinite(at)) return () => {};
  const output = context.createGain();
  output.gain.value = Math.min(1, volume);
  output.connect(context.destination);
  const sources = new Set();
  for (let cue = Math.min(10, Math.max(0, Math.ceil(seconds))); cue >= 1; cue--) {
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
    source.start(Math.max(context.currentTime, when), 10 - cue, 1);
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

export function playStartChime(context, at, volume) {
  if (!context || context.state !== "running" || !Number.isFinite(at) || !(volume > 0)) return () => {};
  const start = Math.max(context.currentTime, at);
  const gain = context.createGain();
  const level = Math.min(1, volume) * .25;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(level, start + .009);
  gain.gain.exponentialRampToValueAtTime(level * .18, start + .09);
  gain.gain.linearRampToValueAtTime(0, start + .15);
  gain.connect(context.destination);
  const voices = [659.25, 987.77].map(frequency => {
    const tone = context.createOscillator();
    tone.type = "sine";
    tone.frequency.setValueAtTime(frequency, start);
    tone.connect(gain);
    tone.start(start);
    tone.stop(start + .155);
    return tone;
  });
  const clean = () => {
    for (const tone of voices) tone.disconnect();
    gain.disconnect();
  };
  voices[0].onended = clean;
  return () => {
    voices[0].onended = null;
    for (const tone of voices) try { tone.stop(); } catch {}
    clean();
  };
}
