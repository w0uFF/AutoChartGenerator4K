export function highwayReadAhead(lead, zoom, multiplayer) {
  if (!Number.isFinite(lead) || !Number.isFinite(zoom)) return lead;
  const neutral = multiplayer ? 200 : 100;
  const minimum = multiplayer ? 80 : 65;
  const factor = zoom <= neutral
    ? 1 + .65 * Math.min(1, (neutral - zoom) / (neutral - minimum))
    : 1 - .12 * Math.min(1, (zoom - neutral) / 20);
  return factor === 1 ? lead : Math.min(4.5, lead * factor);
}
