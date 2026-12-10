import { palette, foundry } from "./stage-perspective-style.mjs?v=2";
export const CLASSIC_HIGHWAY = "classic-copper";
export const DEFAULT_HIGHWAY = "graphite-copper";
export const FOUNDRY_HIGHWAY = "graphite-foundry";
export const DEFAULT_PERSPECTIVE_HIGHWAY = FOUNDRY_HIGHWAY;
var graphite = palette(["#17191b", "#202225", "#303335"], "#555457", "#ad7657", "#e4d8c6");
var slate = palette(["#131c27", "#1c2837", "#2d4356"], "#465e75", "#7595b8", "#dbeaf8", { accent: "#99b9d1" });
var classicBase = { front: "#172730", side: "#314353", top: "#3d5566" };
var classicBeam = { front: "#16222d", side: "#263a4b", top: "#344b58" };
var classicNative = palette(["#101724", "#151d2b", "#303b59"], "#344052", "#344052", "#8598b5", { opacity: [0.66, 0.6, 0.77], railAlpha: 1, edgeAlpha: 0, hitAlpha: 1 });
export const classicSkin = palette(["#0b1020", "#101427", "#242039"], null, null, "#afb9d0", { opacity: [0.66, 0.6, 0.77], railAlpha: 0.5, edgeAlpha: 0, hitAlpha: 0.5 });
export const classicProjection = palette(["#101724", "#151d2b", "#303b59"], null, "#344052", "#cbd7f3", { opacity: [0.69, 0.69, 0.86], railAlpha: 0.53, edgeAlpha: 0.78, hitAlpha: 0.63, bridge: classicBase, beam: classicBeam, accent: "#74cdc5" });
export const BUILTIN_HIGHWAY_SKINS = Object.freeze({
  [DEFAULT_HIGHWAY]: Object.freeze({ label: "Arrow Neon \xB7 Copper", hint: "Matte lanes and warm copper edges.", palette: graphite }),
  [FOUNDRY_HIGHWAY]: Object.freeze({ label: "Ethereal Prism \xB7 Foundry", hint: "Inlaid copper rails, brushed graphite channels and a recessed hit deck.", palette: foundry }),
  [CLASSIC_HIGHWAY]: Object.freeze({ label: "Classic Copper", hint: "The original WuffBeat lane surface.", palette: classicNative }),
  "midnight-slate": Object.freeze({ label: "Quartz Pulse \xB7 Slate", hint: "Cool slate lanes and steel edges.", palette: slate }),
  "signal-grid": Object.freeze({
    label: "Glass Circuit \xB7 Grid",
    hint: "Dark brushed lanes and slim teal dividers.",
    palette: palette(["#191c1e", "#1c2224", "#405052"], "#487476", "#759c9d", "#c3f5ed", { opacity: [0.88, 0.88, 0.25] }),
    art: Object.freeze({ flat: "assets/playfield/signal-grid-648.webp" })
  }),
  "velvet-deco": Object.freeze({
    label: "Ember Glyph \xB7 Deco",
    hint: "Aubergine lanes with delicate brass detailing.",
    palette: palette(["#1a111c", "#201322", "#563643"], "#72544e", "#a67b60", "#ecd6b6", { opacity: [0.88, 0.88, 0.25] }),
    art: Object.freeze({ flat: "assets/playfield/velvet-deco-648.webp" })
  }),
});

var loadedDecks = /* @__PURE__ */ new WeakMap();
function namedDecks(doc) {
  let entries2 = loadedDecks.get(doc);
  if (!entries2) {
    entries2 = /* @__PURE__ */ new Map();
    loadedDecks.set(doc, entries2);
  }
  return entries2;
}
export function preloadDeckArt(spec, doc = globalThis.document, baseURI = doc?.baseURI) {
  if (!doc || typeof doc.defaultView?.Image !== "function") return Promise.resolve();
  if (!spec) return Promise.resolve();
  const atlas = namedDecks(doc);
  return Promise.all([...new Set([spec.flat, spec.perspective].filter(Boolean))].map(async (src) => {
    const url = new URL(src, baseURI);
    if (url.origin !== new URL(doc.baseURI).origin) return;
    const key = url.href;
    if (atlas.has(key)) return atlas.get(key).pending;
    const entry = { image: null, pending: null };
    atlas.set(key, entry);
    try {
      const image2 = new doc.defaultView.Image();
      image2.src = key;
      entry.pending = image2.decode().then(() => {
        entry.image = image2;
      }, () => {
      });
      await entry.pending;
    } catch {
    }
  }));
}

export function deckArt(spec, doc = globalThis.document, perspective = false, baseURI = doc?.baseURI) {
  const src = (perspective ? spec?.perspective : null) ?? spec?.flat;
  if (!src || !doc) return null;
  const atlas = namedDecks(doc), key = new URL(src, baseURI).href;
  if (!atlas.has(key)) void preloadDeckArt(spec, doc, baseURI);
  return atlas.get(key)?.image ?? null;
}
