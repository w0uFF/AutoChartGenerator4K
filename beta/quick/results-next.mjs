export function currentNextTrack(view, completed) {
  if (!completed || view?.phase !== "lobby" || !(view.version > completed.version)) return null;
  const row = view.queue?.[0];
  return row && row.id === view.track && row.id !== completed.track ? row : null;
}

export function previewSource(track, origin = location.href) {
  const value = track?.duelAudio instanceof Blob ? track.duelAudio : track?.audio;
  if (value instanceof Blob) return value;
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value, origin);
    return url.origin === new URL(origin).origin && ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function previewVolume(storage, fallback) {
  try {
    storage ??= globalThis.localStorage;
    if (storage.getItem("wuffbeat-lobby-music-muted") === "true") return 0;
    const saved = storage.getItem("wuffbeat-lobby-music-volume");
    if (saved !== null && saved !== "" && Number.isFinite(Number(saved))) fallback = Number(saved);
  } catch {}
  return Number.isFinite(fallback) ? Math.min(1, Math.max(0, fallback)) : .22;
}
