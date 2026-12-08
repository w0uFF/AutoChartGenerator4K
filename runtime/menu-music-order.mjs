export const OPENING_TRACK = "dog-force";

export function openingTrack(library) {
  return library.find(track => track.id === OPENING_TRACK && !track.previewUnavailable) ??
    library.find(track => !track.previewUnavailable) ?? null;
}

export function menuMusicNeighbor({current, direction, library, ordered, freeVisited, repeatSingle = false, random = Math.random}) {
  if (!direction) return null;
  const usable = tracks => tracks.filter(track => track && !track.previewUnavailable);
  const preferred = usable(freeVisited ? ordered : library);
  const queue = freeVisited && !preferred.length ? usable(library) : preferred;
  if (!queue.length) return null;
  const position = queue.findIndex(track => track.id === current?.id);
  if (!freeVisited && direction > 0) {
    const choices = queue.filter(track => track.id !== current?.id);
    return choices.length ? choices[Math.floor(random() * choices.length)] : repeatSingle ? queue[0] : null;
  }
  if (position < 0) return direction > 0 ? queue[0] : queue.at(-1);
  if (queue.length === 1 && !repeatSingle) return null;
  return queue[(position + Math.sign(direction) + queue.length) % queue.length];
}
