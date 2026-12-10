export function paintFlatLaneSurface(ctx2, w, h, pressed2, p, deck, colors, lanes = 4) {
  const lw = w / lanes;
  if (deck) {
    ctx2.globalAlpha = 0.94;
    ctx2.drawImage(deck, 0, 0, w, h);
    ctx2.fillStyle = p.surface[2];
    ctx2.globalAlpha = p.opacity[2];
    for (let lane = 0; lane < lanes; lane++) if (pressed2[lane]) ctx2.fillRect(lane * lw + 2, 0, lw - 4, h);
    ctx2.globalAlpha = 1;
    return p;
  }
  for (let lane = 0; lane < lanes; lane++) {
    const type = pressed2[lane] ? 2 : lane % 2;
    ctx2.fillStyle = p.surface[type];
    ctx2.globalAlpha = p.opacity[type];
    ctx2.fillRect(lane * lw, 0, lw, h);
    ctx2.fillStyle = lane === 0 && p.edgeAlpha ? p.edge : p.rail ?? colors?.[lane] ?? p.hit;
    ctx2.globalAlpha = lane === 0 && p.edgeAlpha ? p.edgeAlpha : p.railAlpha;
    ctx2.fillRect(lane * lw, 0, 1, h);
  }
  if (p.edgeAlpha) {
    ctx2.fillStyle = p.edge;
    ctx2.globalAlpha = p.edgeAlpha;
    ctx2.fillRect(w - 1, 0, 1, h);
  }
  ctx2.globalAlpha = 1;
  return p;
}
export function paintLaneHit(ctx2, p, w, y) {
  ctx2.fillStyle = p.hit;
  ctx2.globalAlpha = p.hitAlpha;
  ctx2.fillRect(0, y, w, 1);
  ctx2.globalAlpha = 1;
}
