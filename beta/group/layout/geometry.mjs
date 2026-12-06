const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const layouts = new Set(["down", "up", "left", "right", "perspective"]);
export const DOG_ASPECT = 192 / 242;

export function partyBoardGeometry({width, height, count, direction, dogs = true, dogSize = 57}) {
  if (!Number.isInteger(count) || count < 1 || count > 4) throw new RangeError("Expected 1–4 seats");
  if (!layouts.has(direction)) throw new RangeError("Unknown scroll direction");
  width = Math.max(240, Math.floor(width));
  height = Math.max(212, Math.floor(height));
  const horizontal = direction === "left" || direction === "right";
  const gutter = width < 550 ? 9 : 14;
  const outer = width < 550 ? 8 : 13;
  const boardWidth = Math.min(1150, width - outer * 2);
  const columns = horizontal
    ? count < 3 || width < 520 ? 1 : 2
    : count <= 2 || width >= 820 || (width >= 630 && height < 460) ? count : 2;
  const rows = Math.ceil(count / columns);
  const labelHeight = height < 410 ? 28 : width < 520 ? 35 : 40;
  const compact = width < 520 || height < 410;
  const wantedDogHeight = dogs ? (compact ? Math.floor(clamp(height * .20, 42, 75)) : Math.floor(clamp(height * .19, 84, 125))) : 0;
  const minBoardHeight = horizontal ? 46 : 84;
  const dogHeightBudget = height - rows * (minBoardHeight + labelHeight) - rows * gutter;
  const dogHeight = dogs && dogHeightBudget >= 38 ? Math.min(wantedDogHeight, dogHeightBudget) : 0;
  const dogGutter = dogHeight ? gutter : 0;
  const trackHeight = Math.floor((height - dogHeight - dogGutter - (rows - 1) * gutter) / rows) - labelHeight;
  const trackWidth = Math.floor((boardWidth - (columns - 1) * gutter) / columns);
  const usedWidth = trackWidth * columns + gutter * (columns - 1);
  const startX = Math.floor((width - usedWidth) / 2);
  const dogsAfter = rows === 1 ? 0 : Math.floor(rows / 2);
  const stageY = dogsAfter * (trackHeight + labelHeight + gutter);
  const boards = Array.from({length: count}, (_, seat) => {
    const row = Math.floor(seat / columns);
    const col = seat % columns;
    const itemsInRow = Math.min(count - row * columns, columns);
    const rowWidth = itemsInRow * trackWidth + (itemsInRow - 1) * gutter;
    const x = startX + Math.floor((usedWidth - rowWidth) / 2) + col * (trackWidth + gutter);
    const y = row * (trackHeight + labelHeight + gutter) + (row >= dogsAfter ? dogHeight + dogGutter : 0);
    return {seat, x, y, width: trackWidth, height: trackHeight, labelHeight};
  });
  const dogPlateHeight = compact ? 12 : 16;
  const dogScale = count === 3 ? .8 : count === 4 ? .65 : 1;
  const sizeFraction = clamp(Number.isFinite(dogSize) ? dogSize : 57, 35, 100) / 100;
  const dogGap = width < 550 ? 8 : 12;
  const stageDogWidth = Math.floor(Math.min((usedWidth - dogGap * (count - 1)) / count,
    Math.max(0, dogHeight - dogPlateHeight) * DOG_ASPECT, (horizontal ? trackWidth : trackHeight) * sizeFraction * DOG_ASPECT) * dogScale);
  const dogWidth = dogHeight && stageDogWidth >= 20 ? stageDogWidth : 0;
  const dogSpan = count * dogWidth + (count - 1) * dogGap;
  const dogLeft = startX + Math.floor((usedWidth - dogSpan) / 2);
  const dogY = stageY + Math.floor((dogHeight - (dogWidth / DOG_ASPECT + dogPlateHeight)) / 2);
  const companions = dogWidth ? Array.from({length: count}, (_, seat) => ({
    seat, x: dogLeft + seat * (dogWidth + dogGap), y: dogY, width: dogWidth, height: dogWidth / DOG_ASPECT, plateHeight: dogPlateHeight
  })) : [];
  return {columns, rows, width, height, trackWidth, trackHeight, dogScale, boards, companions, dogStrip: dogHeight ? {y: stageY, height: dogHeight} : null};
}
