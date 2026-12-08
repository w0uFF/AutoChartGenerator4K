const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const layouts = new Set(["down", "up", "left", "right", "perspective"]);
export const normalizeOpponentHighwayZoom = value => Number.isFinite(value) ? Math.round(clamp(value,80,110)) : 100;
export const normalizeGroupHighwayZoom = value => Number.isFinite(value) ? Math.round(clamp(value,80,200)) : 100;
export const DOG_ASPECT = 192 / 242;

export function partyBoardGeometry({width, height, count, direction, dogs = true, dogSize = 57, localIndex = 0, wide = false, balancedFocus = true, fixedDogOrder = false, opponentZoom = 100, localZoom, safeDogNames = true, allowFive = false}) {
  if (!Number.isInteger(count) || count < 1 || count > (allowFive ? 5 : 4)) throw new RangeError("Expected 1–4 seats");
  if (!Number.isInteger(localIndex) || localIndex < 0 || localIndex >= count) throw new RangeError("Expected a visible local seat");
  if (!layouts.has(direction)) throw new RangeError("Unknown scroll direction");
  width = Math.max(240, Math.floor(width));
  height = Math.max(212, Math.floor(height));
  const horizontal = direction === "left" || direction === "right";
  const perspective = direction === "perspective";
  const gutter = width < 550 ? 9 : 14;
  const outer = width < 550 ? 8 : 13;
  const legacyCap = perspective && count > 1 ? 1280 : 1150;
  const wideDesktop = wide && count > 1 && !horizontal && width >= 1280 && height >= 570;
  const widthShare = count===4 ? .79 : .85;
  const cap = wideDesktop ? Math.max(legacyCap, Math.floor(Math.min(width * widthShare, height * 1.95))) : legacyCap;
  const limit = Math.min(cap, width - outer * 2);
  const labelHeight = height < 410 ? 29 : width < 620 ? 39 : 52;
  const compact = width < 520 || height < 410;
  const minBoardHeight = horizontal ? 44 : 68;
  const peers = Array.from({length: count}, (_, seat) => seat).filter(seat => seat !== localIndex);
  const sideBySide = count === 1 || !horizontal && (width >= 790 || width >= 620 && height < 475);
  const remoteCols = Math.min(peers.length, count===5&&width<520 ? 2 : horizontal && width < 520 && height >= 560 ? 2 : 3);
  const remoteRows = peers.length ? Math.ceil(peers.length / remoteCols) : 0;
  const rows = sideBySide ? 1 : 1 + remoteRows;
  const wantedDogHeight = dogs ? (compact ? Math.floor(clamp(height * .17, 47, 76)) : Math.floor(clamp(height * .18, 88, 132))) : 0;
  const dogHeightBudget = height - rows * (minBoardHeight + labelHeight) - rows * gutter;
  const dogHeight = dogs && dogHeightBudget >= 38 ? Math.min(wantedDogHeight, dogHeightBudget) : 0;
  const freeHeight = height - dogHeight - (dogHeight ? gutter : 0) - (rows - 1) * gutter;
  const boards = [];
  const peerScale=normalizeOpponentHighwayZoom(opponentZoom)/100;
  let trackWidth, trackHeight;
  const stageY = 0, boardY = dogHeight ? dogHeight + gutter : 0;
  if (sideBySide) {
    // Use equally sized side zones so the controlling board stays physically centered.
    const sideCount = Math.ceil(peers.length / 2);
    const focusBoost = count === 1 ? 1 : perspective ? 2.30 : count===4 ? 2.10 : 1.90;
    const focusGap = balancedFocus ? clamp(Math.round(width * .019), 14, 38) : gutter;
    const peerGap = balancedFocus ? 4 : gutter;
    const gaps = sideCount ? focusGap * 2 + (sideCount - 1) * 2 * peerGap : 0;
    trackWidth = Math.floor((limit - gaps) / (sideCount * 2 + focusBoost));
    const localWidth = Math.floor(trackWidth * focusBoost);
    trackHeight = freeHeight - labelHeight;
    const focusX = Math.floor((width - localWidth) / 2);
    const y = boardY;
    const peerHeight = Math.max(minBoardHeight, Math.min(trackHeight, Math.floor(trackHeight * (perspective ? (compact ? .8 : .74) : (compact ? .87 : .81)) * peerScale)));
    const peerWidth=sideCount&&peerScale!==1 ? Math.max(1,Math.min(
      Math.floor(trackWidth*peerScale),
      Math.floor((Math.min(focusX,width-focusX-localWidth)-outer-focusGap-(sideCount-1)*peerGap)/sideCount),
      Math.floor(localWidth*.70)
    )) : trackWidth;
    boards.push({seat:localIndex, x:focusX, y, width:localWidth, height:trackHeight, labelHeight});
    peers.forEach((seat,index) => {
      const col = index < sideCount ? index - sideCount : index - sideCount + 1;
      const nearX = col < 0 ? focusX - focusGap - peerWidth + (col + 1) * (peerWidth + peerGap) : focusX + localWidth + focusGap + (col - 1) * (peerWidth + peerGap);
      // Live boards reserve equal space around the focus; keep legacy replay framing.
      const x=nearX+(!balancedFocus && peerScale===1 && count===4 && peers.length===3 && index===2 ? Math.floor((peerWidth+gutter)/2) : 0);
      boards.push({seat,x,y:y+(direction === "up" ? 0 : trackHeight-peerHeight),width:peerWidth,height:peerHeight,labelHeight});
    });
  } else {
    trackWidth = Math.floor((limit - (remoteCols - 1) * gutter) / remoteCols);
    const peerWidth = Math.max(1, Math.min(trackWidth, horizontal ? 420 : 260, peers.length === 1 ? Math.floor(limit * .76) : limit));
    trackWidth = peerWidth;
    const localWidth = Math.floor(Math.min(limit, peerWidth * (horizontal && width >= 520 ? 1.62 : 2)));
    const playHeight = freeHeight - rows * labelHeight;
    const tierFocus = perspective ? 1.66 : horizontal ? 1.35 : 1.42;
    const idealLocal = Math.floor(playHeight * (tierFocus / (remoteRows + tierFocus)));
    const localHeight = Math.min(playHeight - remoteRows * minBoardHeight, Math.max(minBoardHeight, idealLocal));
    trackHeight = Math.floor((playHeight - localHeight) / remoteRows);
    const peersY = boardY + labelHeight + localHeight + gutter;
    boards.push({seat:localIndex,x:Math.floor((width-localWidth)/2),y:boardY,width:localWidth,height:localHeight,labelHeight});
    peers.forEach((seat,index) => {
      const row = Math.floor(index / remoteCols), col = index % remoteCols;
      const itemsInRow = Math.min(peers.length - row * remoteCols, remoteCols);
      const itemWidth = peerScale===1 ? peerWidth : Math.max(1,Math.min(
        Math.floor(peerWidth*peerScale),
        Math.floor((limit-(itemsInRow-1)*gutter)/itemsInRow),
        Math.floor(localWidth*.88)
      ));
      const itemHeight = peerScale===1 ? trackHeight : Math.min(trackHeight,Math.max(minBoardHeight,Math.floor(trackHeight*peerScale)));
      const rowWidth = itemsInRow * itemWidth + (itemsInRow - 1) * gutter;
      const x = Math.floor((width-rowWidth)/2) + col * (itemWidth + gutter);
      const y = peersY + row * (trackHeight + labelHeight + gutter);
      boards.push({seat,x,y,width:itemWidth,height:itemHeight,labelHeight});
    });
  }
  boards.sort((a,b) => a.seat-b.seat);
  // Reserve the entire visible nameplate, not just its text. Leave extra room
  // inside the strip if a narrow board only supplies a 9px inter-row gap.
  const dogNameplateHeight = compact ? 17 : 20;
  const dogNameplateGap = 2;
  const dogPlateHeight = safeDogNames ? dogNameplateHeight + dogNameplateGap : compact ? 12 : 16;
  const nameClearance = safeDogNames ? Math.max(0, 12 - gutter) : 0;
  const dogContentHeight = Math.max(0, dogHeight - nameClearance);
  const dogScale = count === 3 ? .91 : count === 4 ? .83 : count === 5 ? .72 : 1;
  const sizeFraction = clamp(Number.isFinite(dogSize) ? dogSize : 57, 35, 100) / 100;
  const dogGap = width < 550 ? 8 : 12;
  const localBoard = boards.find(board => board.seat === localIndex);
  let zoomedLocalBoard;
  if (Number.isFinite(localZoom) && localZoom < 200) {
    const z = normalizeGroupHighwayZoom(localZoom);
    const axis = horizontal ? "height" : "width", start = horizontal ? "y" : "x";
    const full = localBoard[axis];
    const maxPeer = Math.max(0, ...boards.filter(b => b !== localBoard).map(b => b[axis]));
    const floor = Math.min(full, Math.max(Math.ceil(full * .69), Math.ceil(maxPeer * 1.10)));
    let compactExtent = full * (horizontal ? .88 : .91);
    if (!horizontal && sideBySide && count > 1) {
      // The earlier, compact 8.34 layout used narrower margins and a smaller focus ratio.
      const legacyLimit = Math.min(wideDesktop ? Math.max(legacyCap, Math.floor(Math.min(width * .86, height * 1.95))) : legacyCap, width - outer * 2);
      const sideCount = Math.ceil(peers.length / 2), boost = perspective ? 2.08 : 1.76;
      const compactWidth = Math.floor(Math.floor((legacyLimit - sideCount * 2 * gutter) / (sideCount * 2 + boost)) * boost);
      compactExtent = Math.min(compactExtent, compactWidth);
    }
    // Perspective can be height-limited even when there is plenty of width; keep the small setting visibly smaller there too.
    if (perspective) compactExtent = Math.min(compactExtent, localBoard.height * .76);
    const normal = clamp(compactExtent, floor, full);
    const target = Math.round(z < 100 ? floor + (normal - floor) * (z - 80) / 20 : normal + (full - normal) * (z - 100) / 100);
    zoomedLocalBoard = {...localBoard,[axis]:target,[start]:localBoard[start]+Math.floor((full-target)/2),...(perspective&&target!==full?{referenceWidth:full}:{})};
  }
  const dogOrder = fixedDogOrder ? boards : [...boards].sort((a,b) => a.x-b.x || a.y-b.y || a.seat-b.seat);
  if (!fixedDogOrder && !sideBySide) {
    dogOrder.splice(dogOrder.indexOf(localBoard), 1);
    dogOrder.splice(Math.ceil(peers.length / 2), 0, localBoard);
  }
  const stageDogWidth = Math.floor(Math.min(
    Math.max(0, dogContentHeight - dogPlateHeight) * DOG_ASPECT,
    (horizontal ? trackWidth : trackHeight) * sizeFraction * DOG_ASPECT
  ) * dogScale);
  const packWidth = Math.max(0, localBoard.width - 6);
  const dogWidthLimit = Math.floor((packWidth - dogGap * (count - 1)) / count);
  const fitWidth = Math.min(stageDogWidth, dogWidthLimit);
  const dogWidth = dogHeight && fitWidth >= 20 ? fitWidth : 0;
  const dogSpan = count * dogWidth + (count - 1) * dogGap;
  const ownPosition = dogOrder.indexOf(localBoard);
  const ownCenter = localBoard.x + localBoard.width / 2;
  const nearCenter = Math.floor(ownCenter - dogWidth / 2 - ownPosition * (dogWidth + dogGap));
  const dogLeft = fixedDogOrder ? Math.floor((width-dogSpan)/2) : clamp(nearCenter, localBoard.x + 3, localBoard.x + localBoard.width - 3 - dogSpan);
  const dogY = stageY + Math.floor((dogContentHeight - (dogWidth / DOG_ASPECT + dogPlateHeight)) / 2);
  const companions = dogWidth ? dogOrder.map((board, index) => ({
    seat:board.seat, x:dogLeft+index*(dogWidth+dogGap),
    y:dogY, width:dogWidth, height:dogWidth/DOG_ASPECT, plateHeight:dogPlateHeight, ...(safeDogNames ? {nameplateHeight:dogNameplateHeight,nameplateGap:dogNameplateGap} : {})
  })) : [];
  if (zoomedLocalBoard) boards[localIndex] = zoomedLocalBoard;
  return {columns:sideBySide ? count : remoteCols, rows, width, height, trackWidth, trackHeight, dogScale,
    arrangement: sideBySide ? "sides" : "tiers", boards, companions, dogStrip: dogWidth ? {y: stageY, height: dogHeight} : null};
}
