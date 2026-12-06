const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const layouts = new Set(["down", "up", "left", "right", "perspective"]);
export const DOG_ASPECT = 192 / 242;

export function partyBoardGeometry({width, height, count, direction, dogs = true, dogSize = 57, localIndex = 0}) {
  if (!Number.isInteger(count) || count < 1 || count > 4) throw new RangeError("Expected 1–4 seats");
  if (!Number.isInteger(localIndex) || localIndex < 0 || localIndex >= count) throw new RangeError("Expected a visible local seat");
  if (!layouts.has(direction)) throw new RangeError("Unknown scroll direction");
  width = Math.max(240, Math.floor(width));
  height = Math.max(212, Math.floor(height));
  const horizontal = direction === "left" || direction === "right";
  const gutter = width < 550 ? 9 : 14;
  const outer = width < 550 ? 8 : 13;
  const limit = Math.min(1150, width - outer * 2);
  const labelHeight = height < 410 ? 28 : width < 520 ? 35 : 40;
  const compact = width < 520 || height < 410;
  const minBoardHeight = horizontal ? 44 : 68;
  const peers = Array.from({length: count}, (_, seat) => seat).filter(seat => seat !== localIndex);
  const sideBySide = count === 1 || !horizontal && (width >= 790 || width >= 620 && height < 475);
  const remoteCols = Math.min(peers.length, horizontal && width < 520 && height >= 560 ? 2 : 3);
  const remoteRows = peers.length ? Math.ceil(peers.length / remoteCols) : 0;
  const rows = sideBySide ? 1 : 1 + remoteRows;
  const wantedDogHeight = dogs ? (compact ? Math.floor(clamp(height * .15, 42, 66)) : Math.floor(clamp(height * .15, 72, 110))) : 0;
  const dogHeightBudget = height - rows * (minBoardHeight + labelHeight) - rows * gutter;
  const dogHeight = dogs && dogHeightBudget >= 38 ? Math.min(wantedDogHeight, dogHeightBudget) : 0;
  const freeHeight = height - dogHeight - (dogHeight ? gutter : 0) - (rows - 1) * gutter;
  const boards = [];
  let trackWidth, trackHeight, stageY;
  if (sideBySide) {
    // Use equally sized side zones so the controlling board stays physically centered.
    const sideCount = Math.ceil(peers.length / 2);
    const focusBoost = count === 1 ? 1 : 1.22;
    const gaps = sideCount * 2 * gutter;
    trackWidth = Math.floor((limit - gaps) / (sideCount * 2 + focusBoost));
    const localWidth = Math.floor(trackWidth * focusBoost);
    trackHeight = freeHeight - labelHeight;
    const focusX = Math.floor((width - localWidth) / 2);
    const y = dogHeight ? dogHeight + gutter : 0;
    stageY = 0;
    boards.push({seat:localIndex, x:focusX, y, width:localWidth, height:trackHeight, labelHeight});
    peers.forEach((seat,index) => {
      const col = index < sideCount ? index - sideCount : index - sideCount + 1;
      const x = col < 0 ? focusX + col * (trackWidth + gutter) : focusX + localWidth + gutter + (col - 1) * (trackWidth + gutter);
      boards.push({seat,x,y,width:trackWidth,height:trackHeight,labelHeight});
    });
  } else {
    trackWidth = Math.floor((limit - (remoteCols - 1) * gutter) / remoteCols);
    const peerWidth = Math.max(1, Math.min(trackWidth, horizontal ? 420 : 260, peers.length === 1 ? Math.floor(limit * .76) : limit));
    trackWidth = peerWidth;
    const localWidth = Math.floor(Math.min(limit, peerWidth * (horizontal && width >= 520 ? 1.62 : 2)));
    const playHeight = freeHeight - rows * labelHeight;
    const idealLocal = Math.floor(playHeight * ((horizontal ? 1.28 : 1.34) / (remoteRows + (horizontal ? 1.28 : 1.34))));
    const localHeight = Math.min(playHeight - remoteRows * minBoardHeight, Math.max(minBoardHeight, idealLocal));
    trackHeight = Math.floor((playHeight - localHeight) / remoteRows);
    stageY = labelHeight + localHeight;
    if (dogHeight) stageY += gutter;
    const peersY = labelHeight + localHeight + gutter + (dogHeight ? dogHeight + gutter : 0);
    boards.push({seat:localIndex,x:Math.floor((width-localWidth)/2),y:0,width:localWidth,height:localHeight,labelHeight});
    peers.forEach((seat,index) => {
      const row = Math.floor(index / remoteCols), col = index % remoteCols;
      const itemsInRow = Math.min(peers.length - row * remoteCols, remoteCols);
      const rowWidth = itemsInRow * peerWidth + (itemsInRow - 1) * gutter;
      const x = Math.floor((width-rowWidth)/2) + col * (peerWidth + gutter);
      const y = peersY + row * (trackHeight + labelHeight + gutter);
      boards.push({seat,x,y,width:peerWidth,height:trackHeight,labelHeight});
    });
  }
  boards.sort((a,b) => a.seat-b.seat);
  const dogPlateHeight = compact ? 12 : 16;
  const dogScale = count === 3 ? .8 : count === 4 ? .65 : 1;
  const sizeFraction = clamp(Number.isFinite(dogSize) ? dogSize : 57, 35, 100) / 100;
  const dogGap = width < 550 ? 8 : 12;
  const stageDogWidth = Math.floor(Math.min((limit - dogGap * (count - 1)) / count,
    Math.max(0, dogHeight - dogPlateHeight) * DOG_ASPECT, (horizontal ? trackWidth : trackHeight) * sizeFraction * DOG_ASPECT) * dogScale);
  const dogWidth = dogHeight && stageDogWidth >= 20 ? stageDogWidth : 0;
  const dogSpan = count * dogWidth + (count - 1) * dogGap;
  const dogLeft = Math.floor((width - dogSpan) / 2);
  const dogY = stageY + Math.floor((dogHeight - (dogWidth / DOG_ASPECT + dogPlateHeight)) / 2);
  const companions = dogWidth ? Array.from({length: count}, (_, seat) => ({
    seat, x: dogLeft + seat * (dogWidth + dogGap), y: dogY, width: dogWidth, height: dogWidth / DOG_ASPECT, plateHeight: dogPlateHeight
  })) : [];
  return {columns:sideBySide ? count : remoteCols, rows, width, height, trackWidth, trackHeight, dogScale,
    arrangement: sideBySide ? "sides" : "tiers", boards, companions, dogStrip: dogWidth ? {y: stageY, height: dogHeight} : null};
}
