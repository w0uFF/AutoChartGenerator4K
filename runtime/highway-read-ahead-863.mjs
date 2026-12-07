export function highwayReadAhead(lead, zoom, multiplayer) {
  if (!Number.isFinite(lead) || !Number.isFinite(zoom)) return lead;
  const min = multiplayer ? 80 : 65;
  const max = multiplayer ? 200 : 120;
  const out = Math.max(0, Math.min(1, (100 - zoom) / (100 - min)));
  const inward = Math.max(0, Math.min(1, (zoom - 100) / (max - 100)));
  return Math.min(5, lead * (1 + (multiplayer ? .5 : .65) * out - (multiplayer ? .32 : .15) * inward));
}
