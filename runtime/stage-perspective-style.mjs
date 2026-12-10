import { projectedPlayfield, perspectiveCameraSpec, PERSPECTIVE_DEMO_WIDTH, PERSPECTIVE_DEMO_HEIGHT } from "./stage-camera.mjs?v=1";
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
export const palette = (surface, rail, edge, hit2, { opacity = [0.87, 0.84, 0.9], railAlpha = 0.8, edgeAlpha = 0.85, hitAlpha = 0.94, bridge = { top: surface[0], front: "#151619", side: "#29292c" }, beam = { top: edge, front: "#201a17", side: "#4b392f" }, accent = edge } = {}) => Object.freeze({ surface: Object.freeze(surface), rail, edge, hit: hit2, opacity: Object.freeze(opacity), railAlpha, edgeAlpha, hitAlpha, bridge: Object.freeze(bridge), beam: Object.freeze(beam), accent });
export const foundry = palette(["#171a20", "#1c2028", "#5f5953"], "#454c56", "#a77b51", "#ede6d9", { opacity: [0.88, 0.88, 0.25], railAlpha: 0.62, edgeAlpha: 0.84, hitAlpha: 0.84, accent: "#b68b65" });
var preparedDecks = /* @__PURE__ */ new WeakMap();
export function graphiteDeckArt(doc = globalThis.document, perspective = false, lanes = 4) {
  if (![4,5].includes(lanes) || !doc?.createElement) return null;
  let decks = preparedDecks.get(doc);
  if (!decks) {
    decks = /* @__PURE__ */ new Map();
    preparedDecks.set(doc, decks);
  }
  const key = Number(perspective) * 10 + lanes;
  if (decks.has(key)) return decks.get(key);
  const art = doc.createElement("canvas"), w = 72 * lanes, h = 512;
  art.width = w;
  art.height = h;
  const ctx2 = art.getContext("2d");
  if (!ctx2?.createLinearGradient || !ctx2.beginPath) return null;
  const fill = (color2, x, y2, width, height) => {
    ctx2.fillStyle = color2;
    ctx2.fillRect(x, y2, width, height);
  };
  const horizontal = (x, extent, stops) => {
    const grad = ctx2.createLinearGradient(x, 0, x + extent, 0);
    stops.forEach(([at, color2]) => grad.addColorStop(at, color2));
    return grad;
  };
  const vertical = (y2, extent, stops) => {
    const grad = ctx2.createLinearGradient(0, y2, 0, y2 + extent);
    stops.forEach(([at, color2]) => grad.addColorStop(at, color2));
    return grad;
  };
  const chamfer = (left, top, right, bottom, cut) => {
    ctx2.beginPath();
    ctx2.moveTo(left + cut, top);
    ctx2.lineTo(right - cut, top);
    ctx2.lineTo(right, top + cut);
    ctx2.lineTo(right, bottom - cut);
    ctx2.lineTo(right - cut, bottom);
    ctx2.lineTo(left + cut, bottom);
    ctx2.lineTo(left, bottom - cut);
    ctx2.lineTo(left, top + cut);
    ctx2.closePath();
  };
  fill("#111318", 0, 0, w, h);
  for (let i = 0; i < lanes; i++) {
    const x = i * 72, dark = i % 2 ? "#1c2027" : "#181b22", light = i % 2 ? "#232932" : "#20252f";
    fill(horizontal(x, 72, [[0, "#111419"], [0.075, dark], [0.25, light], [0.68, light], [0.93, dark], [1, "#0e1114"]]), x, 0, 72, h);
    fill("rgba(145,165,184,.19)", x + 3, 0, 1, h);
    fill("rgba(8,10,14,.62)", x + 5, 0, 1, h);
    fill("rgba(144,166,181,.10)", x + 69, 0, 1, h);
  }
  for (let y2 = 4; y2 < h; y2 += 2) fill(y2 % 6 === 0 ? "rgba(147,179,196,.022)" : "rgba(6,10,15,.058)", 9, y2, w - 18, 1);
  fill(vertical(0, h, [[0, "rgba(6,9,13,.4)"], [0.27, "rgba(10,12,17,.03)"], [0.7, "rgba(8,12,16,0)"], [1, "rgba(8,12,16,.47)"]]), 8, 0, w - 16, h);
  for (const y2 of [59, 127, 195, 263, 331, 475]) {
    for (const x of Array.from({ length: lanes }, (_, i) => i === 0 ? 10 : 6 + i * 72)) {
      fill("rgba(149,173,191,.12)", x, y2, 1, 7);
      fill("rgba(149,173,191,.09)", x + 1, y2 + 6, 10, 1);
    }
    for (const x of Array.from({ length: lanes }, (_, i) => 66 + i * 72)) fill("rgba(12,14,19,.58)", x - 1, y2, 1, 7);
  }
  for (const side of [0, 1]) {
    const x = side ? w - 8 : 0, levels3 = ["#100f11", "#48362a", "#8e6648", "#ae8259", "#6e523b", "#2d2521", "#191a21", "#0e1016"];
    for (let i = 0; i < levels3.length; i++) fill(levels3[side ? levels3.length - 1 - i : i], x + i, 0, 1, h);
    for (const y2 of [27, 95, 163, 231, 299, 367, 446, 495]) {
      fill("#0e1015", x + 2, y2, 4, 3);
      fill("#a48665", x + 2, y2, 4, 1);
    }
  }
  const y = h * (perspective ? (1 + 0.03) / (1.105 + 0.03) : 0.82);
  ctx2.save();
  chamfer(6, y - 23, w - 6, y + 27, 8);
  ctx2.clip();
  fill(vertical(y - 23, 50, [[0, "#55504b"], [0.045, "#272929"], [0.2, "#30343b"], [0.54, "#181e26"], [0.94, "#171b24"], [1, "#070a0e"]]), 6, y - 23, w - 12, 50);
  for (let i = 0; i < lanes; i++) {
    const x = lanes === 4 ? 10 + i * 69 : 10 + i * 70;
    ctx2.save();
    chamfer(x, y - 17, x + 61, y + 16, 6);
    ctx2.clip();
    fill(vertical(y - 17, 33, [[0, "#0e131a"], [0.09, "#171f28"], [0.6, "#1c252e"], [0.96, "#2d3741"], [1, "#59616b"]]), x, y - 17, 61, 33);
    ctx2.restore();
  }
  fill("rgba(210,179,139,.29)", 6, y + 22, w - 12, 1);
  ctx2.restore();
  for (const x of [4, w - 9]) {
    fill("#1c1714", x, y - 9, 5, 21);
    fill("#ac7e54", x + 1, y - 6, 3, 14);
    fill("#d7ba96", x + 2, y - 2, 1, 6);
  }
  decks.set(key, art);
  return art;
}
export const finishes = [
  ["#152e2b", "#39635a", "#57ad97", "#aae4d2", "#e1fff5"],
  ["#232843", "#4b537e", "#7c8ec8", "#c0c9f0", "#f0f3ff"],
  ["#492d25", "#87523f", "#ce8867", "#f2bd99", "#fff1e0"],
  ["#37311d", "#736037", "#b49a54", "#eed598", "#fff7db"]
];
export const facesTowardEye = ([a, b, c]) => (b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0]);
export const shade = (p, points, near, far, alpha = 1) => p.shade ? p.shade(points, near, far, alpha) : p.poly(points, near, alpha);
export const FRET_RING = Array.from({length:12}, (_,i) => [Math.cos((i + .5) * Math.PI / 6) * .5, Math.sin((i + .5) * Math.PI / 6) * .5]);
const BACKSTAGE_SHAPE = [[-.44,.5],[.44,.5],[.5,.4],[.5,-.4],[.44,-.5],[-.44,-.5],[-.5,-.4],[-.5,.4]];
const PAW_RING = [[-.29,.46],[.29,.46],[.48,.19],[.48,-.14],[.28,-.48],[-.28,-.48],[-.48,-.14],[-.48,.19]];
const FRET_FINISH = [["#233a1c","#4f6526","#92bd48","#d6ec83","#f5ffd9"],["#422329","#8f3442","#de6574","#f69c94","#ffe8df"],["#463519","#87651f","#d5a841","#ffe3a2","#fff6da"],["#213547","#365f88","#549ccc","#a8d7f0","#e6faff"],["#4c2819","#9a4f24","#ec8839","#ffc081","#fff2dc"]];
export const HOPO_RING_LIGHT = "#f8fbff", HOPO_RING_DARK = "#10151e";
export const perspectiveNoteFinish = (style, lane) => (style === "stadium-frets-3d" ? FRET_FINISH : finishes)[lane];
export function drawAlt3DMarker(painter, field, u, p, lane, role, alpha, pressed, style, { lanes = 4, kind = "strum", finish = null } = {}) {
  const fret = style === "stadium-frets-3d", paw = style === "pawprint-3d";
  const [shell, flank, satin, light, ink] = finish ?? perspectiveNoteFinish(style, lane);
  const receptor = role === "receptor", halo = role === "splash", tail = role === "tail", held = role === "head", dark = receptor && !pressed;
  const scale = tail ? .54 : halo ? 1.10 : 1;
  const width = (fret ? .164 : paw ? .179 : .213) * scale * (4 / lanes) * (field.noteWidthScale ?? 1), depth = (fret ? .045 : paw ? .048 : .036) * scale / Math.sqrt(field.depthScale(p));
  const z = (receptor ? .011 : .027) * scale;
  const model = fret ? FRET_RING : paw ? PAW_RING : BACKSTAGE_SHAPE;
  const ring = (outline, cx, cy, sw, sh, lift) => outline.map(([x,y]) => field.project(u + (cx + x * sw) * width, p + (cy + y * sh) * depth, lift));
  const wall = (bottom, top, stone, side) => {
    for (let i=0;i<top.length;i++) {
      const j=(i+1)%top.length, face=[bottom[i],bottom[j],top[j],top[i]];
      if (facesTowardEye(face)) painter.poly(face, i===0 ? stone : side, alpha);
    }
  };
  if (halo) {
    const outer=ring(model,0,0,1.08,1.12,.013), inner=ring(model,0,0,.91,.94,.013);
    for(let i=0;i<outer.length;i++){const j=(i+1)%outer.length;painter.poly([outer[i],outer[j],inner[j],inner[i]],light,alpha*.6);}
    return;
  }
  const foot=ring(model,0,0,1,1,0), bevel=ring(model,0,0,1,1,z*.64), top=ring(model,0,0,.91,.87,z);
  if(!receptor) painter.poly(ring(model,0,0,1.12,1.14,-.001),"#04040a",alpha*.55);
  wall(foot, bevel, "#0b111c", shell);
  wall(bevel, top, dark ? flank : satin, flank);
  shade(painter, top, dark ? "#171e28" : shell, dark ? "#283340" : flank, alpha);
  if (paw) {
    const pads=[[-.28,-.13,.22,.33],[-.09,-.29,.20,.32],[.11,-.29,.20,.32],[.29,-.13,.22,.33],[0,.16,.53,.49]];
    for (const [x,y,w,h] of pads) {
      const lift=z+(dark?.003:.009);
      const base=ring(FRET_RING,x,y,w,h,z), pad=ring(FRET_RING,x,y,w*.94,h*.94,lift);
      wall(base,pad,dark?flank:satin,flank);
      shade(painter,pad,dark?satin:light,dark?flank:satin,alpha);
    }
  } else if (fret) {
    painter.poly(ring(FRET_RING,0,0,.73,.72,z+.001), dark ? satin : light, alpha);
    shade(painter,ring(FRET_RING,0,0,.52,.52,z+.004),dark?"#1b2431":satin,dark?shell:light,alpha);
    if (kind === "hopo" && !receptor) {
      painter.poly(ring(FRET_RING,0,0,.86,.82,z+.005),HOPO_RING_DARK,alpha);
      painter.poly(ring(FRET_RING,0,0,.72,.69,z+.006),HOPO_RING_LIGHT,alpha);
      painter.poly(ring(FRET_RING,0,0,.38,.35,z+.007),HOPO_RING_DARK,alpha);
    } else if (kind === "tap" && !receptor) {
      painter.poly(ring([[0,.5],[.5,0],[0,-.5],[-.5,0]],0,0,.55,.57,z+.006),ink,alpha);
    } else if (!dark) painter.poly(ring(FRET_RING,0,.05,.22,.18,z+.005),ink,alpha*.9);
  } else {
    shade(painter,ring(BACKSTAGE_SHAPE,0,0,.81,.62,z+.003),dark?"#1b2531":satin,dark?flank:light,alpha);
    painter.poly(ring(BACKSTAGE_SHAPE,0,.29,.78,.10,z+.003),dark?satin:ink,alpha*.88);
    if (held) for (const d of [-.16,.16]) painter.poly(ring(BACKSTAGE_SHAPE,d,0,.09,.43,z+.004),shell,alpha);
  }
}
export function quad(field, u0, p0, u1, p1, lift = 0) {
  const f = field.project;
  return [f(u0, p1, lift), f(u1, p1, lift), f(u1, p0, lift), f(u0, p0, lift)];
}
export function prism(painter, field, u0, p0, u1, p1, floor, roof, material, alpha = 1) {
  const b = quad(field, u0, p0, u1, p1, floor), t = quad(field, u0, p0, u1, p1, roof);
  painter.poly([b[0], b[1], t[1], t[0]], material.front, alpha);
  if ((u0 + u1) / 2 > 0.5) painter.poly([b[0], t[0], t[3], b[3]], material.side, alpha);
  else painter.poly([b[1], t[1], t[2], b[2]], material.side, alpha);
  painter.poly(t, material.top, alpha);
  return t;
}
var perspectiveDeckCache = /* @__PURE__ */ new WeakMap();
export function perspectiveDeck(source2, doc, camera) {
  const key = perspectiveCameraSpec(camera).key;
  let cache = perspectiveDeckCache.get(source2);
  if (!cache) { cache = new Map(); perspectiveDeckCache.set(source2, cache); }
  if (cache.has(key)) return cache.get(key);
  if (!doc?.createElement) return null;
  const w = PERSPECTIVE_DEMO_WIDTH, h = PERSPECTIVE_DEMO_HEIGHT, dest = doc.createElement("canvas");
  dest.width = w;
  dest.height = h;
  const ctx2 = dest.getContext("2d");
  if (!ctx2) return null;
  const f = projectedPlayfield(w, h, "perspective", { ...camera, width: 100 }), [far, near] = f.bounds, spec = f.spec;
  const top = Math.max(0, Math.floor(f.project(0, far)[1])), bottom = Math.min(h, Math.ceil(f.project(0, near)[1]));
  const sourceW = source2.naturalWidth ?? source2.width, sourceH = source2.naturalHeight ?? source2.height;
  if (!sourceW || !sourceH) return null;
  for (let y = top; y < bottom; y++) {
    const scale = spec.farScale + ((y + 0.5) / h - spec.horizon) / spec.spanY * (1 - spec.farScale);
    const depth = clamp(1 - (1 / scale - 1) / spec.convergence, far, near);
    const sy = clamp((depth - far) / (near - far) * sourceH - 0.5, 0, sourceH - 1);
    const left = f.project(0, depth)[0], right = f.project(1, depth)[0];
    ctx2.drawImage(source2, 0, sy, sourceW, 1, left, y, right - left, 1);
  }
  if (cache.size >= 4) cache.delete(cache.keys().next().value);
  cache.set(key, dest);
  return dest;
}
export const ProjectedCanvasPainter = class {
  constructor(ctx2, opaque = false) {
    this.ctx = ctx2;
    this.opaque = opaque;
  }
  begin(w, h) {
    if (this.opaque) {
      this.ctx.fillStyle = "#111923";
      this.ctx.fillRect(0, 0, w, h);
    } else this.ctx.clearRect(0, 0, w, h);
  }
  poly(points, color2, alpha = 1) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.fillStyle = color2;
    c.beginPath();
    c.moveTo(...points[0]);
    points.slice(1).forEach((p) => c.lineTo(...p));
    c.closePath();
    c.fill();
  }
  shade(points, near, far, alpha = 1) {
    const c = this.ctx, [a, b, d, e] = points;
    const g = c.createLinearGradient((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (d[0] + e[0]) / 2, (d[1] + e[1]) / 2);
    g.addColorStop(0, near);
    g.addColorStop(1, far);
    this.poly(points, g, alpha);
  }
  sprite(image2, x, y, w, h, alpha = 1, angle = 0) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    c.drawImage(image2, -w / 2, -h / 2, w, h);
    c.restore();
  }
  textureQuad(image2, points, alpha = 1) {
    const c = this.ctx, [a, b, d, e] = points;
    const draw = (p0, p1, p2, origin, xAxis, yAxis) => {
      c.save();
      c.globalAlpha = alpha;
      c.beginPath();
      c.moveTo(...p0);
      c.lineTo(...p1);
      c.lineTo(...p2);
      c.closePath();
      c.clip();
      c.transform(xAxis[0], xAxis[1], yAxis[0], yAxis[1], origin[0], origin[1]);
      c.drawImage(image2, 0, 0, 1, 1);
      c.restore();
    };
    const delta = (u, v) => [u[0] - v[0], u[1] - v[1]];
    draw(a, b, d, a, delta(b, a), delta(d, b));
    draw(a, d, e, a, delta(d, e), delta(e, a));
  }
  label(text3, x, y, size2, color2) {
    const c = this.ctx;
    c.globalAlpha = 1;
    c.fillStyle = color2;
    c.font = `bold ${size2}px system-ui`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text3, x, y);
  }
  end() {
    this.ctx.globalAlpha = 1;
    this.ctx.textBaseline = "alphabetic";
  }
};
export function drawFoundrySurface(painter, field, options = {}) {
  const { doc, lanes = 4 } = options;
  const deck = painter.textureQuad ? graphiteDeckArt(doc, true, lanes) : null;
  drawPerspectiveSurface(painter, field, { ...options, deck, palette: foundry });
}

export function drawPerspectiveSurface(painter, field, { doc, camera, pressed = [], style = "stadium-frets-3d", lanes = 4, palette: material, deck, classic = false, colors = [] }) {
  const [far, near] = field.bounds;
  const { surface, opacity, edge, rail, edgeAlpha, railAlpha, accent, bridge, beam } = material;
  prism(painter, field, -.035, far, 1.035, near, -.039, -.006, bridge, .98);
  if (deck) {
    const image = perspectiveDeck(deck, doc, camera);
    const { x, y, w, h } = field.frame;
    if (image) painter.sprite(image, x + w / 2, y + h / 2, w, h, .96);
  }
  for (let i = 0; i < lanes; i++) {
    const u = i / lanes, next = (i + 1) / lanes, inset = deck ? .005 : 0;
    if (!deck) painter.poly(quad(field, u, far, next, near), surface[i % 2], classic ? .96 : opacity[i % 2]);
    if (pressed[i]) {
      const [, flank, satin] = perspectiveNoteFinish(style, i);
      shade(painter, quad(field, u + inset, far, next - inset, near), satin, flank, .26);
    }
    if (!deck) painter.poly(quad(field, u - .0015, far, u + .0015, near), i === 0 && !classic ? edge : rail ?? colors[i], i === 0 && !classic ? edgeAlpha : railAlpha);
  }
  if (!deck) painter.poly(quad(field, .998, far, 1, near), edge, edgeAlpha);
  for (const [a, b] of [[-.036, -.005], [1.005, 1.036]]) {
    prism(painter, field, a, far, b, near, -.028, .015, beam, .98);
    painter.poly(quad(field, a + .006, far, b - .006, near, .016), accent, .62);
  }
}

export function drawPerspectiveHitLine(painter, field, material = foundry, classic = false) {
  const hitWidth = .0026;
  prism(painter, field, -.02, 1 - hitWidth * 2.5, 1.02, 1 + hitWidth * 2.5, -.006, .009, material.bridge, .99);
  painter.poly(quad(field, -.021, 1 - hitWidth, 1.021, 1 + hitWidth, .012), classic ? "#a5f8e4" : material.hit, .93);
}

export const drawFoundryHitLine = drawPerspectiveHitLine;
