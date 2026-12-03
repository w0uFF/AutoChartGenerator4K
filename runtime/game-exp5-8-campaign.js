// src/skins.js
var base = new URL("../assets/skins/", import.meta.url);
var ORIGINAL = Object.freeze({ id: "original", name: "Original", native: true });
var JUDGMENTS = ["Marvelous", "Perfect", "Great", "Good", "Bad", "Miss"];
function validateManifest(m, w, h) {
  if (m.schema !== 1 || !m.id || !Array.isArray(m.colors) || m.colors.length !== 4 || !m.sprites || !Number.isFinite(m.noteAspect) || m.noteAspect <= 0 || !Number.isFinite(m.noteScale) || m.noteScale <= 0 || m.noteScale > 1) throw Error("Invalid skin manifest");
  const names = [];
  for (const k of ["tap", "idle", "pressed", "splash"]) {
    if (!Array.isArray(m[k]) || m[k].length !== 4) throw Error("Invalid " + k);
    names.push(...m[k]);
  }
  names.push(...JUDGMENTS.map((j) => m.judgments?.[j]), m.hud?.combo, m.hud?.score);
  for (const name of names) {
    const r = m.sprites[name];
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isInteger) || r[0] < 0 || r[1] < 0 || r[2] <= 0 || r[3] <= 0 || r[0] + r[2] > w || r[1] + r[3] > h) throw Error("Invalid sprite: " + name);
  }
  return m;
}
function validateHoldAtlas(m, w, h) {
  if (!m.holdAtlas || !m.holdSprites || !m.hold) throw Error("Incomplete hold artwork");
  const names = [];
  for (const role of ["head", "body", "tail"]) {
    const group = m.hold[role];
    if (!Array.isArray(group) || group.length !== 4) throw Error("Invalid hold artwork: " + role);
    names.push(...group);
  }
  if (new Set(names).size !== 12) throw Error("Duplicate hold artwork");
  for (const name of names) {
    const r = m.holdSprites[name];
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isInteger) || r[0] < 0 || r[1] < 0 || r[2] <= 0 || r[3] <= 0 || r[0] + r[2] > w || r[1] + r[3] > h) throw Error("Invalid hold sprite: " + name);
  }
  return m;
}
function unpack(atlas, rects, sprites) {
  for (const [name, [x, y, w, h]] of Object.entries(rects)) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(atlas, x, y, w, h, 0, 0, w, h);
    sprites[name] = c;
  }
}
var json = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw Error("Skin request failed: " + url);
  return r.json();
};
var image = (url) => new Promise((resolve, reject) => {
  const i = new Image();
  i.onload = () => resolve(i);
  i.onerror = () => reject(Error("Skin image failed: " + url));
  i.src = url;
});
var registryPromise;
var cache = /* @__PURE__ */ new Map([["original", Promise.resolve(ORIGINAL)]]);
function listSkins() {
  return registryPromise ??= json(new URL("registry.json", base)).catch((e) => {
    registryPromise = null;
    throw e;
  });
}
function loadSkin(id) {
  if (cache.has(id)) return cache.get(id);
  const p = (async () => {
    const item = (await listSkins()).find((s2) => s2.id === id);
    if (!item || item.native) throw Error("Unknown skin: " + id);
    const url = new URL(item.manifest, base);
    url.searchParams.set("build", "exp5-2");
    const m = await json(url);
    if (m.id !== id) throw Error("Skin ID mismatch");
    const atlas = await image(new URL(m.atlas, url));
    validateManifest(m, atlas.width, atlas.height);
    const background = new URL(m.background, url).href;
    await image(background);
    const sprites = {};
    unpack(atlas, m.sprites, sprites);
    if (m.holdAtlas || m.holdSprites || m.hold) {
      const holdAtlas = await image(new URL(m.holdAtlas, url));
      validateHoldAtlas(m, holdAtlas.width, holdAtlas.height);
      unpack(holdAtlas, m.holdSprites, sprites);
    }
    return { ...m, sprites, background };
  })().catch((e) => {
    cache.delete(id);
    throw e;
  });
  cache.set(id, p);
  return p;
}
function spriteSize(skin, lw) {
  const w = Math.min(lw * skin.noteScale, 76);
  return [w, w / skin.noteAspect];
}
function drawPreview(host, skin) {
  host.replaceChildren();
  for (let i = 0; i < 4; i++) {
    const c = document.createElement("canvas");
    c.width = 72;
    c.height = 72;
    const ctx2 = c.getContext("2d");
    if (skin.native) {
      ctx2.fillStyle = i === 0 || i === 3 ? "#77ddf7" : "#a59bff";
      ctx2.fillRect(4, 30, 64, 12);
    } else {
      ctx2.drawImage(skin.sprites[skin.tap[i]], 4, 4, 64, 64);
    }
    host.append(c);
  }
}
var urls = /* @__PURE__ */ new WeakMap();
function skinSpriteURL(skin, name) {
  const sprite = skin.sprites[name];
  if (!urls.has(sprite)) urls.set(sprite, sprite.toDataURL());
  return urls.get(sprite);
}

// src/hold-render.js
function holdSpan(note, time, lead, receptor) {
  if (!Number.isFinite(note.end) || note.end <= note.t) return null;
  const active = note.state === 2;
  const head = active ? receptor : receptor - (note.t - time) * receptor / lead;
  const tail = receptor - (note.end - time) * receptor / lead;
  return { head, tail, active, top: Math.max(-1, tail), bottom: Math.max(-1, head) };
}
function paintHold(ctx2, span, x, width, color) {
  if (!span) return;
  const { top, bottom, tail, active } = span, height = Math.max(0, bottom - top);
  ctx2.fillStyle = color;
  ctx2.globalAlpha = active ? 0.82 : 0.48;
  ctx2.fillRect(x - width / 2, top, width, height);
  ctx2.globalAlpha = active ? 1 : 0.82;
  ctx2.fillRect(x - width * 0.12, top, width * 0.24, height);
  if (tail >= 0) ctx2.fillRect(x - width * 0.63, tail - 2, width * 1.26, 4);
  ctx2.globalAlpha = 1;
}
function placeHoldMeshes(pool, spans, makeMesh, place) {
  const count = spans.length;
  while (pool.length < count) pool.push([makeMesh(2.45), makeMesh(2.51), makeMesh(2.55)]);
  for (let i = 0; i < pool.length; i++) {
    const [body, spine, cap] = pool[i], s2 = spans[i];
    body.visible = spine.visible = !!s2;
    cap.visible = !!s2 && s2.tail >= 0;
    if (!s2) continue;
    const h = Math.max(0, s2.bottom - s2.top), y = (s2.top + s2.bottom) / 2;
    for (const [mesh, opacity] of [[body, s2.active ? 0.82 : 0.48], [spine, 0.8], [cap, 0.95]]) {
      mesh.material.color.set(s2.color);
      mesh.material.transparent = true;
      mesh.material.depthWrite = false;
      mesh.material.opacity = opacity;
    }
    place(body, s2.x, y, s2.width, h);
    place(spine, s2.x, y, s2.width * 0.24, h);
    if (cap.visible) place(cap, s2.x, s2.tail, s2.width * 1.26, 4);
  }
}

// src/skin-hold-art.js
function paintHoldArt(ctx2, span, x, width, body, cap) {
  const tile = body.height / body.width * width;
  let y = span.top;
  while (y < span.bottom) {
    const height = Math.min(tile, span.bottom - y);
    ctx2.drawImage(body, 0, 0, body.width, body.height * height / tile, x - width / 2, y, width, height);
    y += height;
  }
  if (span.tail >= 0) {
    const sw = width * 1.14, sh = cap.height / cap.width * sw;
    ctx2.drawImage(cap, x - sw / 2, span.tail - sh / 2, sw, sh);
  }
}
function paintHoldArtMeshes(pool, bodies, makeMesh, place, sprite, textures, three2) {
  while (pool.length < bodies.length) {
    const body = makeMesh(2.48), tail = makeMesh(2.55);
    body.geometry = body.geometry.clone();
    pool.push({ body, tail });
  }
  for (const [i, { body, tail }] of pool.entries()) {
    const s2 = bodies[i];
    body.visible = !!s2;
    tail.visible = !!s2 && s2.tail >= 0;
    if (!s2) continue;
    sprite(body, s2.body);
    sprite(tail, s2.cap);
    const texture = textures.get(s2.body), img = texture.image;
    if (texture.wrapT !== three2.RepeatWrapping) {
      texture.wrapT = three2.RepeatWrapping;
      texture.needsUpdate = true;
    }
    const height = Math.max(0, s2.bottom - s2.top), tile = s2.width * img.height / img.width;
    const top = 1 - (s2.top - s2.tail) / tile;
    const uv = body.geometry.attributes.uv, position = body.geometry.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setY(k, position.getY(k) > 0 ? top : top - height / tile);
    uv.needsUpdate = true;
    body.material.opacity = s2.active ? 1 : 0.82;
    place(body, s2.x, (s2.top + s2.bottom) / 2, s2.width, height);
    if (tail.visible) {
      const size = s2.width * 1.14, image2 = textures.get(s2.cap).image;
      place(tail, s2.x, s2.tail, size, size * image2.height / image2.width);
    }
  }
}

// src/skin-render.js?v=exp5-2
var HIT = 0.82;
var LIFE = 0.18;
var Effects = class {
  constructor(skin, visible2) {
    this.skin = skin;
    this.visible = visible2;
    this.hits = [-Infinity, -Infinity, -Infinity, -Infinity];
  }
  onJudgments(events, t) {
    for (const e of events) if (e.judge !== "Miss") this.hits[e.lane] = t;
  }
  opacity(i, t) {
    return Math.max(0, Math.min(1, 1 - (t - this.hits[i]) / LIFE));
  }
};
var CanvasSkin = class extends Effects {
  constructor(host, skin, visible2) {
    super(skin, visible2);
    this.host = host;
    this.kind = "Canvas 2D \xB7 " + skin.name;
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-label", "Four lane rhythm highway");
    host.replaceChildren(this.canvas);
    this.ctx = this.canvas.getContext("2d");
  }
  draw(notes, t, lead, pressed, keys2, active = []) {
    const w = this.host.clientWidth || 400, h = this.host.clientHeight || 600, d = Math.min(devicePixelRatio || 1, 2), c = this.ctx, lw = w / 4, y = h * HIT, [nw, nh] = spriteSize(this.skin, lw), s2 = this.skin;
    if (this.canvas.width !== Math.round(w * d) || this.canvas.height !== Math.round(h * d)) {
      this.canvas.width = Math.round(w * d);
      this.canvas.height = Math.round(h * d);
    }
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    const draw = (id, x, yy, ww, hh) => c.drawImage(s2.sprites[id], x - ww / 2, yy - hh / 2, ww, hh);
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * lw;
      c.fillStyle = pressed[i] ? "#242039c4" : i % 2 ? "#10142799" : "#0b1020a8";
      c.fillRect(i * lw, 0, lw, h);
      c.fillStyle = s2.colors[i];
      c.globalAlpha = 0.5;
      c.fillRect(i * lw, 0, 1, h);
      c.globalAlpha = 1;
      draw(pressed[i] ? s2.pressed[i] : s2.idle[i], x, y, nw, nh);
      c.fillStyle = "#cbd7f3";
      c.font = "bold 17px system-ui";
      c.textAlign = "center";
      c.fillText(keys2[i], x, y + nh / 2 + 20);
    }
    c.fillStyle = "#afb9d0";
    c.globalAlpha = 0.5;
    c.fillRect(0, y, w, 1);
    c.globalAlpha = 1;
    const list = this.visible(notes, t, lead, active);
    for (const n of list) {
      const span = holdSpan(n, t, lead, y), x = (n.lane + 0.5) * lw;
      if (span && s2.hold) {
        c.globalAlpha = span.active ? 1 : 0.82;
        paintHoldArt(c, span, x, nw * 0.53, s2.sprites[s2.hold.body[n.lane]], s2.sprites[s2.hold.tail[n.lane]]);
        c.globalAlpha = 1;
      } else paintHold(c, span, x, nw * 0.42, s2.colors[n.lane]);
    }
    for (const n of list) draw(n.end && s2.hold ? s2.hold.head[n.lane] : s2.tap[n.lane], (n.lane + 0.5) * lw, n.state === 2 ? y : y - (n.t - t) * y / lead, nw, nh);
    for (let i = 0; i < 4; i++) {
      c.globalAlpha = this.opacity(i, t);
      if (c.globalAlpha > 0) draw(s2.splash[i], (i + 0.5) * lw, y, nw * 1.35, nh * 1.35);
    }
    c.globalAlpha = 1;
  }
  dispose() {
    this.canvas.remove();
  }
};
var ThreeSkin = class extends Effects {
  constructor(host, T, skin, visible2) {
    super(skin, visible2);
    this.host = host;
    this.kind = "Three.js WebGL \xB7 " + skin.name;
    this.T = T;
    this.r = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.r.setClearColor(0, 0);
    this.r.outputColorSpace = T.SRGBColorSpace;
    host.replaceChildren(this.r.domElement);
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(0, 1, 0, -1, 0.1, 100);
    this.camera.position.z = 10;
    this.geo = new T.PlaneGeometry(1, 1);
    this.textures = /* @__PURE__ */ new Map();
    for (const [id, c] of Object.entries(skin.sprites)) {
      const tx = new T.CanvasTexture(c);
      tx.colorSpace = T.SRGBColorSpace;
      this.textures.set(id, tx);
    }
    this.pool = [];
    this.holdPool = [];
    this.artPool = [];
    this.labels = [];
    this.lanes = [];
    this.receptors = [];
    this.splashes = [];
    this.lines = [];
    for (let i = 0; i < 4; i++) {
      this.lanes.push(this.mesh(725024, 0, true));
      this.lines.push(this.mesh(skin.colors[i], 1));
      this.receptors.push(this.mesh(16777215, 2, true));
      this.splashes.push(this.mesh(16777215, 5, true));
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 64;
      const tx = new T.CanvasTexture(c);
      const m = this.mesh(16777215, 3, true);
      m.material.map = tx;
      this.labels.push({ c, tx, m, key: "" });
    }
    this.line = this.mesh(6648714, 1.1);
  }
  mesh(color, z, transparent = false) {
    const m = new this.T.Mesh(this.geo, new this.T.MeshBasicMaterial({ color, transparent, depthWrite: !transparent }));
    m.position.z = z;
    m.renderOrder = z;
    this.scene.add(m);
    return m;
  }
  place(m, x, y, w, h) {
    m.position.x = x;
    m.position.y = -y;
    m.scale.set(w, h, 1);
  }
  sprite(m, id) {
    const tx = this.textures.get(id);
    if (m.material.map !== tx) {
      m.material.map = tx;
      m.material.needsUpdate = true;
    }
  }
  draw(notes, t, lead, pressed, keys2, active = []) {
    const w = this.host.clientWidth || 400, h = this.host.clientHeight || 600;
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      this.r.setSize(w, h, false);
      this.camera.right = w;
      this.camera.bottom = -h;
      this.camera.updateProjectionMatrix();
    }
    const lw = w / 4, y = h * HIT, [nw, nh] = spriteSize(this.skin, lw), s2 = this.skin;
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * lw;
      this.place(this.lanes[i], x, h / 2, lw, h);
      this.lanes[i].material.color.set(pressed[i] ? 2367545 : i % 2 ? 1053735 : 725024);
      this.lanes[i].material.opacity = pressed[i] ? 0.77 : i % 2 ? 0.6 : 0.66;
      this.place(this.lines[i], i * lw, h / 2, 1, h);
      this.sprite(this.receptors[i], pressed[i] ? s2.pressed[i] : s2.idle[i]);
      this.place(this.receptors[i], x, y, nw, nh);
      const l = this.labels[i];
      if (l.key !== keys2[i]) {
        const c = l.c.getContext("2d");
        c.clearRect(0, 0, 128, 64);
        c.fillStyle = "#cbd7f3";
        c.font = "bold 40px sans-serif";
        c.textAlign = "center";
        c.fillText(keys2[i], 64, 46);
        l.key = keys2[i];
        l.tx.needsUpdate = true;
      }
      this.place(l.m, x, y + nh / 2 + 15, 64, 32);
      const fx = this.splashes[i];
      fx.material.opacity = this.opacity(i, t);
      fx.visible = fx.material.opacity > 0;
      this.sprite(fx, s2.splash[i]);
      this.place(fx, x, y, nw * 1.35, nh * 1.35);
    }
    this.place(this.line, w / 2, y, w, 1);
    const v = this.visible(notes, t, lead, active);
    const bodies = v.flatMap((n) => {
      const span = holdSpan(n, t, lead, y);
      return span ? [{ ...span, x: (n.lane + 0.5) * lw, width: nw * (s2.hold?.body?.length ? 0.53 : 0.42), color: s2.colors[n.lane], body: s2.hold?.body[n.lane], cap: s2.hold?.tail[n.lane] }] : [];
    });
    if (s2.hold) paintHoldArtMeshes(this.artPool, bodies, (z) => this.mesh(16777215, z, true), this.place.bind(this), this.sprite.bind(this), this.textures, this.T);
    else placeHoldMeshes(this.holdPool, bodies, (z) => this.mesh(16777215, z, true), this.place.bind(this));
    while (this.pool.length < v.length) this.pool.push(this.mesh(16777215, 4, true));
    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      m.visible = i < v.length;
      if (!m.visible) continue;
      const n = v[i];
      this.sprite(m, n.end && s2.hold ? s2.hold.head[n.lane] : s2.tap[n.lane]);
      this.place(m, (n.lane + 0.5) * lw, n.state === 2 ? y : y - (n.t - t) * y / lead, nw, nh);
    }
    this.r.render(this.scene, this.camera);
  }
  dispose() {
    for (const { body } of this.artPool) body.geometry.dispose();
    for (const tx of this.textures.values()) tx.dispose();
    for (const l of this.labels) l.tx.dispose();
    this.scene.traverse((x) => x.material?.dispose());
    this.geo.dispose();
    this.r.dispose();
    this.r.domElement.remove();
  }
};
function createSkinnedStage(host, T, skin, visible2) {
  if (T) try {
    return new ThreeSkin(host, T, skin, visible2);
  } catch (e) {
    console.warn("Skin WebGL unavailable", e);
  }
  return new CanvasSkin(host, skin, visible2);
}

// src/render.js?v=exp5-2
var COLORS = ["#77ddf7", "#a59bff", "#a59bff", "#77ddf7"];
var RECEPTOR = 0.82;
var three = null;
var rendererName = "Canvas fallback";
async function loadThree() {
  for (const url of ["../node_modules/three/build/three.module.js", "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js"]) {
    try {
      three = await import(url);
      rendererName = "Three.js ready";
      return three;
    } catch {
    }
  }
  return null;
}
function visible(notes, t, lead, active = []) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const m = lo + hi >> 1;
    if (notes[m].t < t - 0.18) lo = m + 1;
    else hi = m;
  }
  const out = active.filter((n) => n && n.state === 2);
  for (let i = lo; i < notes.length && notes[i].t <= t + lead; i++) {
    if (!notes[i].state) out.push(notes[i]);
  }
  return out;
}
var CanvasStage = class {
  constructor(host) {
    this.kind = "Canvas 2D fallback";
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-label", "Four lane rhythm highway");
    host.replaceChildren(this.canvas);
    this.ctx = this.canvas.getContext("2d");
    this.host = host;
    this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2), w = this.host.clientWidth || 400, h = this.host.clientHeight || 600;
    this.w = w;
    this.h = h;
    if (this.canvas.width !== Math.round(w * d) || this.canvas.height !== Math.round(h * d)) {
      this.canvas.width = Math.round(w * d);
      this.canvas.height = Math.round(h * d);
    }
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  draw(notes, t, lead, pressed, keys2, active = []) {
    this.resize();
    const { ctx: c, w, h } = this, lw = w / 4, y = h * RECEPTOR;
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = pressed[i] ? "#303b59c4" : i % 2 ? "#151d2b99" : "#101724a8";
      c.fillRect(i * lw, 0, lw, h);
      c.fillStyle = "#344052";
      c.fillRect(i * lw, 0, 1, h);
      c.strokeStyle = COLORS[i];
      c.lineWidth = 2;
      c.strokeRect(i * lw + 8, y - 10, lw - 16, 20);
      c.fillStyle = pressed[i] ? COLORS[i] : "#26354b";
      c.fillRect(i * lw + 8, y - 9, lw - 16, 18);
      c.fillStyle = "#aab8cf";
      c.font = "bold 17px system-ui";
      c.textAlign = "center";
      c.fillText(keys2[i], (i + 0.5) * lw, y + 42);
    }
    c.fillStyle = "#8598b5";
    c.fillRect(0, y - 1, w, 1);
    const list = visible(notes, t, lead, active);
    for (const n of list) paintHold(c, holdSpan(n, t, lead, y), (n.lane + 0.5) * lw, lw * 0.36, COLORS[n.lane]);
    for (const n of list) {
      const ny = n.state === 2 ? y : y - (n.t - t) * y / lead, x = n.lane * lw + 8;
      c.fillStyle = COLORS[n.lane];
      c.shadowColor = COLORS[n.lane];
      c.shadowBlur = 8;
      c.fillRect(x, ny - 7, lw - 16, 14);
      c.shadowBlur = 0;
      c.fillStyle = "#fff9";
      c.fillRect(x, ny - 7, lw - 16, 2);
    }
  }
  dispose() {
    this.canvas.remove();
  }
};
var ThreeStage = class {
  constructor(host, T) {
    this.kind = "Three.js WebGL";
    this.host = host;
    this.T = T;
    this.r = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.r.setClearColor(0, 0);
    this.r.outputColorSpace = T.SRGBColorSpace;
    host.replaceChildren(this.r.domElement);
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-2, 2, 1, -1, 0.1, 100);
    this.camera.position.z = 10;
    this.geo = new T.PlaneGeometry(1, 1);
    this.pool = [];
    this.holdPool = [];
    this.lanes = [];
    this.receptors = [];
    this.labels = [];
    this.lines = [];
    for (let i = 0; i < 4; i++) {
      this.lanes.push(this.mesh(i % 2 ? 1383723 : 1054500, 0));
      Object.assign(this.lanes[i].material, { transparent: true, depthWrite: false, opacity: i % 2 ? 0.6 : 0.66 });
      this.lines.push(this.mesh(3424338, 1));
      this.receptors.push(this.mesh(COLORS[i], 2));
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 64;
      const tx = new T.CanvasTexture(c);
      const m = new T.Mesh(this.geo, new T.MeshBasicMaterial({ map: tx, transparent: true }));
      m.position.z = 3;
      this.scene.add(m);
      this.labels.push({ c, tx, m, key: "" });
    }
    this.line = this.mesh(8755381, 1.1);
    this.resize();
  }
  mesh(color, z) {
    const m = new this.T.Mesh(this.geo, new this.T.MeshBasicMaterial({ color }));
    m.position.z = z;
    this.scene.add(m);
    return m;
  }
  resize() {
    const w = this.host.clientWidth || 400, h = this.host.clientHeight || 600;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.r.setSize(w, h, false);
    this.camera.left = 0;
    this.camera.right = w;
    this.camera.top = 0;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
  }
  place(m, x, y, w, h) {
    m.position.x = x;
    m.position.y = -y;
    m.scale.set(w, h, 1);
  }
  draw(notes, t, lead, pressed, keys2, active = []) {
    this.resize();
    const { w, h } = this, lw = w / 4, y = h * RECEPTOR;
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * lw;
      this.place(this.lanes[i], x, h / 2, lw, h);
      this.lanes[i].material.color.set(pressed[i] ? 3160921 : i % 2 ? 1383723 : 1054500);
      this.lanes[i].material.opacity = pressed[i] ? 0.77 : i % 2 ? 0.6 : 0.66;
      this.place(this.lines[i], i * lw, h / 2, 1, h);
      this.place(this.receptors[i], x, y, lw - 16, 20);
      this.receptors[i].material.color.set(pressed[i] ? COLORS[i] : 3491682);
      const l = this.labels[i];
      if (l.key !== keys2[i]) {
        const c = l.c.getContext("2d");
        c.clearRect(0, 0, 128, 64);
        c.fillStyle = "#aab8cf";
        c.font = "bold 40px sans-serif";
        c.textAlign = "center";
        c.fillText(keys2[i], 64, 46);
        l.key = keys2[i];
        l.tx.needsUpdate = true;
      }
      this.place(l.m, x, y + 34, 64, 32);
    }
    this.place(this.line, w / 2, y, w, 1);
    const v = visible(notes, t, lead, active);
    const bodies = v.flatMap((n) => {
      const span = holdSpan(n, t, lead, y);
      return span ? [{ ...span, x: (n.lane + 0.5) * lw, width: lw * 0.36, color: COLORS[n.lane] }] : [];
    });
    placeHoldMeshes(this.holdPool, bodies, (z) => this.mesh(16777215, z), this.place.bind(this));
    while (this.pool.length < v.length) this.pool.push(this.mesh(16777215, 4));
    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      m.visible = i < v.length;
      if (!m.visible) continue;
      const n = v[i];
      m.material.color.set(COLORS[n.lane]);
      this.place(m, (n.lane + 0.5) * lw, n.state === 2 ? y : y - (n.t - t) * y / lead, lw - 16, 14);
    }
    this.r.render(this.scene, this.camera);
  }
  dispose() {
    for (const l of this.labels) l.tx.dispose();
    this.scene.traverse((x) => x.material?.dispose());
    this.geo.dispose();
    this.r.dispose();
    this.r.domElement.remove();
  }
};
function createStage(host, skin, renderer = "auto") {
  const available2 = renderer === "canvas" ? null : three;
  if (skin && !skin.native) return createSkinnedStage(host, available2, skin, visible);
  if (available2) {
    try {
      return new ThreeStage(host, available2);
    } catch (e) {
      console.warn("WebGL unavailable:", e);
    }
  }
  return new CanvasStage(host);
}

// src/play-session-exp5.js
var WINDOWS = [["Marvelous", 0.025, 1e3], ["Perfect", 0.05, 950], ["Great", 0.085, 750], ["Good", 0.12, 450], ["Bad", 0.16, 150]];
var JUDGES = [...WINDOWS.map((x) => x[0]), "Miss"];
var MISS_WINDOW = WINDOWS.at(-1)[1];
var HOLD_RELEASE_GRACE = 0.075;
var HOLD_REGRIP_GRACE = 0.14;
var JudgeEngine = class {
  constructor(chart) {
    this.notes = chart.notes.map((n) => ({ ...n, state: 0 }));
    this.lanes = Array.from({ length: 4 }, (_, i) => this.notes.filter((n) => n.lane === i));
    this.cursors = [0, 0, 0, 0];
    this.holds = [null, null, null, null];
    this.counts = Object.fromEntries(JUDGES.map((j) => [j, 0]));
    this.combo = 0;
    this.maxCombo = 0;
    this.points = 0;
    this.done = 0;
    this.offsets = [];
    this.events = [];
    this.completedHolds = 0;
  }
  apply(n, j, p, delta) {
    n.state = 1;
    this.counts[j]++;
    this.done++;
    this.points += p;
    if (j === "Miss" || j === "Bad") this.combo = 0;
    else {
      this.combo++;
      this.maxCombo = Math.max(this.combo, this.maxCombo);
    }
    if (delta !== null) this.offsets.push(delta);
    this.events.push({ judge: j, delta, lane: n.lane });
  }
  settle(lane, clear) {
    const n = this.holds[lane];
    if (!n) return null;
    this.holds[lane] = null;
    const j = clear ? n.head[0] : "Miss";
    if (clear) this.completedHolds++;
    this.apply(n, j, clear ? n.head[2] : 0, clear ? n.headDelta : null);
    return j;
  }
  advance(t) {
    for (let lane = 0; lane < 4; lane++) {
      const hold = this.holds[lane];
      if (hold) {
        if (hold.regrip != null) {
          if (t >= hold.regrip || t >= hold.end) this.settle(lane, false);
        } else if (t >= hold.end) this.settle(lane, true);
      }
      const a = this.lanes[lane];
      while (this.cursors[lane] < a.length) {
        const n = a[this.cursors[lane]];
        if (n.state) {
          this.cursors[lane]++;
          continue;
        }
        if (t - n.t <= MISS_WINDOW) break;
        this.apply(n, "Miss", 0, null);
        this.cursors[lane]++;
      }
    }
  }
  hit(lane, t) {
    this.advance(t);
    const hold = this.holds[lane];
    if (hold) {
      if (hold.regrip != null) {
        hold.regrip = null;
        return "Hold";
      }
      return null;
    }
    const a = this.lanes[lane];
    let note = null;
    for (let k = this.cursors[lane]; k < a.length; k++) {
      const x = a[k];
      if (x.t - t > MISS_WINDOW) break;
      if (!x.state && Math.abs(t - x.t) <= MISS_WINDOW && (!note || Math.abs(t - x.t) < Math.abs(t - note.t))) note = x;
    }
    if (!note) return null;
    const delta = t - note.t, w = WINDOWS.find((x) => Math.abs(delta) <= x[1] + 1e-9);
    if (!w) return null;
    if (Number.isFinite(note.end) && note.end > note.t) {
      note.state = 2;
      note.head = w;
      note.headDelta = delta;
      this.holds[lane] = note;
      return "Hold";
    }
    this.apply(note, w[0], w[2], delta);
    return w[0];
  }
  release(lane, t) {
    const n = this.holds[lane];
    if (!n || n.regrip != null) return null;
    return this.settle(lane, t >= n.end - HOLD_RELEASE_GRACE - 1e-9);
  }
  resume(t, pressed) {
    for (let lane = 0; lane < 4; lane++) {
      const hold = this.holds[lane];
      if (hold) hold.regrip = pressed[lane] ? null : t + HOLD_REGRIP_GRACE;
    }
  }
  get accuracy() {
    return this.done ? this.points / (this.done * 1e3) * 100 : 100;
  }
  get score() {
    return Math.round(this.points / (Math.max(1, this.notes.length) * 1e3) * 1e6);
  }
  result() {
    for (let lane = 0; lane < 4; lane++) this.settle(lane, false);
    this.advance(Infinity);
    return {
      score: this.score,
      accuracy: this.accuracy,
      maxCombo: this.maxCombo,
      counts: { ...this.counts },
      meanOffset: this.offsets.length ? this.offsets.reduce((a, b) => a + b, 0) / this.offsets.length * 1e3 : 0,
      total: this.notes.length,
      completedHolds: this.completedHolds
    };
  }
};
var AudioClock = class {
  constructor(ctx2, buffer, volume) {
    this.ctx = ctx2;
    this.buffer = buffer;
    this.volume = volume;
    this.source = null;
    this.anchor = 0;
    this.position = 0;
    this.playing = false;
    this.gain = ctx2.createGain();
    this.gain.gain.value = volume;
    this.gain.connect(ctx2.destination);
  }
  start(position = -3) {
    this.stopSource();
    this.position = position;
    this.anchor = this.ctx.currentTime - position;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.gain);
    source.start(Math.max(this.ctx.currentTime, this.anchor), Math.max(0, position));
    this.source = source;
    this.playing = true;
  }
  now() {
    return this.playing ? this.ctx.currentTime - this.anchor : this.position;
  }
  pause() {
    this.position = this.now();
    this.playing = false;
    this.stopSource();
  }
  stopSource() {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
      }
      this.source.disconnect();
      this.source = null;
    }
  }
  dispose() {
    this.pause();
    this.gain.disconnect();
  }
};

// src/store.js
var DEFAULT_KEYS = ["KeyD", "KeyF", "KeyJ", "KeyK"];
var DEFAULT_SETTINGS = Object.freeze({ speed: 1.55, offset: 0, volume: 0.8, previewVolume: 0.6, previewAutoplay: false, skinId: "arrow-neon", hallway: "full", renderer: "auto", countdown: 3 });
var KEY = "pulse-four-v1";
var state = { settings: { ...DEFAULT_SETTINGS, keys: [...DEFAULT_KEYS] }, scores: {}, cleared: [], leaderboardExp58: {}, campaignExp58: { cleared: [], medals: {} } };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) state = { ...state, ...saved, settings: { ...state.settings, ...saved.settings } };
} catch {
}
var s = state.settings;
for (const [key, min, max] of [["speed", 0.5, 3], ["offset", -250, 250], ["volume", 0, 1], ["previewVolume", 0, 1]]) {
  if (typeof s[key] !== "number" || !Number.isFinite(s[key])) s[key] = DEFAULT_SETTINGS[key];
  else s[key] = Math.max(min, Math.min(max, s[key]));
}
if (typeof s.previewAutoplay !== "boolean") s.previewAutoplay = false;
for (const [key, allowed] of [["hallway", ["full", "dim", "off"]], ["renderer", ["auto", "canvas"]], ["countdown", [1, 3, 5]]]) {
  if (!allowed.includes(s[key])) s[key] = DEFAULT_SETTINGS[key];
}
var keys = state.settings.keys;
if (!Array.isArray(keys) || keys.length !== 4 || new Set(keys).size !== 4 || keys.some((k) => typeof k !== "string" || !/^(Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Up|Down))$/.test(k))) state.settings.keys = [...DEFAULT_KEYS];
var store = state;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
  }
}
function scoreKey(id, diff2) {
  return `${id}/${diff2}`;
}
function getSeasonScores(id, diff2) {
  return state.leaderboardExp58[scoreKey(id, diff2)] || [];
}
function recordSeason(id, diff2, result) {
  const key = scoreKey(id, diff2);
  state.leaderboardExp58[key] = [...getSeasonScores(id, diff2), { ...result, date: (/* @__PURE__ */ new Date()).toISOString() }].sort((a, b) => b.score - a.score || b.accuracy - a.accuracy).slice(0, 10);
  save();
}

// src/campaign.js
var campaignUnlocked = (track, completed) => (track.requires || []).every((id) => completed.includes(id));
function campaignGoals(chart) {
  const holds = chart.notes.filter((n) => n.end > n.t).length;
  return [
    { id: "precision", title: "Precision", detail: "Finish at 95% accuracy", target: 95 },
    { id: "combo", title: "Flow", detail: "Combo 70% of the chart", target: Math.max(1, Math.ceil(chart.notes.length * 0.7)) },
    ...holds ? [{ id: "holds", title: "Long-note control", detail: "Complete 90% of holds", target: Math.ceil(holds * 0.9) }] : []
  ];
}
function earnedCampaignGoals(chart, result) {
  const values = { precision: result.accuracy, combo: result.maxCombo, holds: result.completedHolds };
  return campaignGoals(chart).filter((goal) => values[goal.id] >= goal.target).map((goal) => goal.id);
}
function commitCampaignRun(progress, id, difficulty, chart, result) {
  const key = id + "/" + difficulty, prior = new Set(progress.medals[key] || []);
  const earned = earnedCampaignGoals(chart, result);
  const newMedals = earned.filter((goal) => !prior.has(goal));
  progress.medals[key] = [...prior, ...newMedals];
  const cleared = result.accuracy >= 75 && !progress.cleared.includes(id);
  if (cleared) progress.cleared.push(id);
  return { cleared, newMedals };
}

// src/song-preview.js
function setupSongPreview({ element, decode: decode2, getContext, preferences, available: available2, format }) {
  const toggle = element.querySelector("#previewToggle"), seek = element.querySelector("#previewSeek");
  const label = element.querySelector("#previewTime"), notice = element.querySelector("#previewStatus");
  let selected2 = null, clock = null, request = 0, pending = false, frame2 = 0, problem = "";
  const stopFrame = () => {
    cancelAnimationFrame(frame2);
    frame2 = 0;
  };
  const show = () => {
    const ready = available2() && selected2;
    const duration = clock?.buffer.duration ?? selected2?.charts?.normal.duration ?? 0;
    const time = Math.max(0, Math.min(duration, clock?.now() ?? 0));
    const playing = clock?.playing === true;
    element.hidden = !ready;
    seek.disabled = !clock || !ready;
    seek.max = String(duration);
    seek.value = String(time);
    seek.setAttribute("aria-valuetext", `${format(time)} of ${format(duration)}`);
    toggle.disabled = !ready;
    toggle.textContent = pending ? "Cancel preview" : playing ? "Pause preview" : time > 0 && time < duration ? "Resume preview" : "Play preview";
    toggle.setAttribute("aria-label", toggle.textContent);
    label.textContent = `${format(time)} / ${format(duration)}`;
    notice.textContent = problem || (pending ? "Loading preview\u2026" : "");
  };
  const tick = () => {
    frame2 = 0;
    if (!clock?.playing) return;
    if (clock.now() >= clock.buffer.duration) {
      clock.pause();
      clock.position = clock.buffer.duration;
      show();
      return;
    }
    show();
    frame2 = requestAnimationFrame(tick);
  };
  const release2 = () => {
    request++;
    pending = false;
    stopFrame();
    clock?.dispose();
    clock = null;
    problem = "";
    show();
  };
  const pause2 = () => {
    request++;
    pending = false;
    stopFrame();
    clock?.pause();
    show();
  };
  const play = async () => {
    if (!available2() || !selected2 || pending || clock?.playing) return;
    const target = selected2, current = ++request;
    pending = true;
    problem = "";
    show();
    try {
      if (!clock) {
        const buffer = await decode2(target);
        if (request !== current || selected2 !== target || !available2()) return;
        clock = new AudioClock(getContext(), buffer, preferences().previewVolume);
      } else {
        await getContext().resume();
        if (request !== current || selected2 !== target || !available2()) return;
      }
      clock.gain.gain.value = preferences().previewVolume;
      clock.start(clock.position >= clock.buffer.duration ? 0 : clock.position);
      stopFrame();
      frame2 = requestAnimationFrame(tick);
    } catch {
      if (request === current) problem = "Preview unavailable. Try again.";
    } finally {
      if (request === current) {
        pending = false;
        show();
      }
    }
  };
  toggle.addEventListener("click", () => pending || clock?.playing ? pause2() : void play());
  seek.addEventListener("input", () => {
    if (!clock) return;
    const position = Math.min(clock.buffer.duration, Number(seek.value));
    if (position === clock.buffer.duration) {
      pause2();
      clock.position = position;
    } else if (clock.playing) clock.start(position);
    else clock.position = position;
    show();
  });
  return {
    select(track, { gesture = false } = {}) {
      if (track !== selected2) {
        selected2 = track;
        release2();
        if (gesture && preferences().previewAutoplay) void play();
      } else show();
    },
    pause: pause2,
    release: release2,
    refresh() {
      if (clock) clock.gain.gain.value = preferences().previewVolume;
      show();
    }
  };
}

// src/local-library.js
var scope = new URL("../", import.meta.url).pathname;
var DATABASE = "pulse-four-library-v1:" + scope;
var TABLE = "songs";
var connection;
function database() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(TABLE, { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Close other PulseFour tabs and retry."));
  }).catch((e) => {
    connection = null;
    throw e;
  });
  return connection;
}
async function query(mode, operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, mode), request = operation(tx.objectStore(TABLE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? request.error ?? new Error("Local storage transaction aborted."));
  });
}
var saveSong = (metadata, file) => {
  const { id, title: title2, color, charts } = metadata;
  return query("readwrite", (store2) => store2.put({ id, title: title2, color, charts, file, addedAt: Date.now() }));
};
var removeSong = (id) => query("readwrite", (store2) => store2.delete(id));
var readSong = async (id) => (await query("readonly", (store2) => store2.get(id)))?.file;
var readLibrary = async () => {
  const records = await query("readonly", (store2) => store2.getAll());
  return records.sort((a, b) => a.addedAt - b.addedAt).map(({ id, title: title2, color, charts }) => ({ id, title: title2, color, charts, official: false, persisted: true }));
};

// src/settings-menu.js
var sections = ["Audio", "Timing", "Controls", "Display", "Storage"];
function makeSettings({ store: store2, save: save2, show, close, modal: modal2, keyName: keyName2, toast: toast2, onSave }) {
  return () => {
    const s2 = store2.settings;
    const settingsDialog = modal2;
    const html = `<span class="eyebrow">PERSONAL PREFERENCES</span><h2>Player settings</h2>
  <div class="settings-tabs" role="group" aria-label="Settings categories">${sections.map((name, i) => `<button type="button" class="secondary" data-settings-section="${i}" aria-pressed="${i === 0}">${name}</button>`).join("")}</div>
  <section class="settings-pane" data-settings-pane="0" aria-label="Audio">
   <label class="settingrow">Game volume <span class="volume-control"><input id="optVolume" type="range" min="0" max="1" step=".01"><output for="optVolume"></output></span></label>
   <label class="settingrow">Preview volume <span class="volume-control"><input id="optPreviewVolume" type="range" min="0" max="1" step=".01"><output for="optPreviewVolume"></output></span></label>
   <label class="settingrow">Preview when selecting a different song <input id="optAutoplay" type="checkbox"></label>
   <p>Previews stop before gameplay starts. Game and preview volumes are independent.</p>
  </section>
  <section class="settings-pane" data-settings-pane="1" aria-label="Timing" hidden>
   <label class="settingrow">Scroll lead (seconds) <input id="optSpeed" type="number" min=".5" max="3" step=".05"></label>
   <label class="settingrow">Timing offset (ms) <input id="optOffset" type="number" min="-250" max="250" step="1"></label>
   <label class="settingrow">Start countdown <select id="optCountdown"><option value="1">1 second</option><option value="3">3 seconds</option><option value="5">5 seconds</option></select></label>
   <p>Lower scroll lead means faster notes. If audio arrives late, try a negative offset.</p>
  </section>
  <section class="settings-pane" data-settings-pane="2" aria-label="Controls" hidden>
   <p>Pick a lane, then press a unique letter, number or arrow. Escape cancels the binding.</p>
   <div id="bindKeys" class="key-bindings"></div>
  </section>
  <section class="settings-pane" data-settings-pane="3" aria-label="Display" hidden>
   <label class="settingrow">Hallway artwork <select id="optHallway"><option value="full">Full</option><option value="dim">Dimmed</option><option value="off">Off</option></select></label>
   <label class="settingrow">Renderer <select id="optRenderer"><option value="auto">Auto (WebGL preferred)</option><option value="canvas">Canvas compatibility</option></select></label>
   <label class="settingrow">Note / HUD skin <select id="skinSelect"><option>Loading\u2026</option></select></label>
   <div id="skinPreview" class="skin-preview" aria-label="Skin preview"></div><p id="skinNotice" role="status"></p>
  </section>
  <section class="settings-pane" data-settings-pane="4" aria-label="Storage" hidden>
   <p>Imported audio and charts are stored in this browser profile for this address. There is no account, upload or sync. Clearing site data removes them. Keep copies of your original files.</p>
   <button id="keepLibrary" class="secondary" type="button">Request persistent storage</button><p id="storageNotice" role="status"></p>
  </section>
  <div class="modal-actions"><button id="saveOpts" class="primary">Save settings <span>\u2192</span></button><button id="closeOpts" class="secondary">Cancel</button><button id="resetOpts" class="secondary">Restore defaults</button></div>`;
    const el = (id) => settingsDialog.querySelector("#" + id);
    const number = (id, lo, hi, fallback) => {
      const x = el(id).valueAsNumber;
      return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : fallback;
    };
    let keys2 = [...s2.keys], skinChoice = s2.skinId, awaiting = -1, skinRequest = 0;
    let skinReady = false, desiredSkin = s2.skinId;
    const fields = { optVolume: "volume", optPreviewVolume: "previewVolume", optSpeed: "speed", optOffset: "offset", optCountdown: "countdown", optHallway: "hallway", optRenderer: "renderer" };
    const values = (p) => {
      for (const [id, key] of Object.entries(fields)) el(id).value = String(p[key]);
      el("optAutoplay").checked = p.previewAutoplay;
      for (const id of ["optVolume", "optPreviewVolume"]) el(id).nextElementSibling.value = Math.round(Number(el(id).value) * 100) + "%";
    };
    show(html, { saveOpts: () => {
      Object.assign(s2, {
        volume: number("optVolume", 0, 1, 0.8),
        previewVolume: number("optPreviewVolume", 0, 1, 0.6),
        speed: number("optSpeed", 0.5, 3, 1.55),
        offset: number("optOffset", -250, 250, 0),
        previewAutoplay: el("optAutoplay").checked,
        countdown: Number(el("optCountdown").value),
        hallway: el("optHallway").value,
        renderer: el("optRenderer").value,
        skinId: skinChoice,
        keys: [...keys2]
      });
      save2();
      close();
      onSave();
    }, closeOpts: close, resetOpts: () => {
      values(DEFAULT_SETTINGS);
      keys2 = [...DEFAULT_KEYS];
      awaiting = -1;
      renderKeys();
      desiredSkin = DEFAULT_SETTINGS.skinId;
      if (skinReady) {
        skinSelect.value = desiredSkin;
        void loadSelectedSkin();
      }
    }, keepLibrary: async () => {
      const notice = el("storageNotice");
      try {
        const granted = await (navigator.storage?.persist?.() ?? false);
        notice.textContent = granted ? "Persistent storage is active for this site." : "The browser did not grant persistent storage. Imports are still stored locally.";
      } catch {
        notice.textContent = "Persistent storage is unavailable in this browser.";
      }
    } });
    const skinSelect = el("skinSelect"), skinPreview = el("skinPreview"), skinNotice = el("skinNotice"), saveButton = el("saveOpts");
    function renderKeys() {
      el("bindKeys").replaceChildren(...keys2.map((k, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "secondary";
        b.textContent = awaiting === i ? `Lane ${i + 1}: \u2026` : `Lane ${i + 1}: ${keyName2(k)}`;
        b.addEventListener("click", () => {
          awaiting = i;
          renderKeys();
          el("bindKeys").children[i].focus();
        });
        return b;
      }));
    }
    function capture(e) {
      if (!modal2.open || awaiting < 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      const lane = awaiting;
      if (e.code === "Escape") {
        awaiting = -1;
        renderKeys();
        el("bindKeys").children[lane].focus();
        return;
      }
      if (!/^(Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Up|Down))$/.test(e.code) || keys2.some((k, i) => k === e.code && i !== lane)) {
        toast2("Choose a unique letter, number or arrow.");
        return;
      }
      keys2[lane] = e.code;
      awaiting = -1;
      renderKeys();
      el("bindKeys").children[lane].focus();
    }
    document.addEventListener("keydown", capture, true);
    modal2.addEventListener("close", () => document.removeEventListener("keydown", capture, true), { once: true });
    for (const button of modal2.querySelectorAll("[data-settings-section]")) button.onclick = () => {
      awaiting = -1;
      renderKeys();
      for (const option of modal2.querySelectorAll("[data-settings-section]")) option.setAttribute("aria-pressed", String(option === button));
      for (const pane of modal2.querySelectorAll("[data-settings-pane]")) pane.hidden = pane.dataset.settingsPane !== button.dataset.settingsSection;
    };
    values(s2);
    renderKeys();
    for (const id of ["optVolume", "optPreviewVolume"]) el(id).oninput = (e) => e.target.nextElementSibling.value = Math.round(Number(e.target.value) * 100) + "%";
    async function loadSelectedSkin() {
      const token = ++skinRequest;
      saveButton.disabled = true;
      skinNotice.textContent = "Loading skin\u2026";
      try {
        const skin = await loadSkin(skinSelect.value);
        if (token !== skinRequest || !skinSelect.isConnected) return;
        skinChoice = skin.id;
        drawPreview(skinPreview, skin);
        skinNotice.textContent = skin.name;
      } catch (e) {
        if (token === skinRequest && skinSelect.isConnected) {
          skinNotice.textContent = e.message;
          skinSelect.value = skinChoice;
        }
      } finally {
        if (token === skinRequest && skinSelect.isConnected) saveButton.disabled = false;
      }
    }
    saveButton.disabled = true;
    listSkins().then((items) => {
      if (!skinSelect.isConnected) return;
      skinReady = true;
      skinSelect.replaceChildren(...items.map((item) => new Option(item.name, item.id)));
      skinSelect.value = items.some((item) => item.id === desiredSkin) ? desiredSkin : "original";
      skinSelect.onchange = loadSelectedSkin;
      return loadSelectedSkin();
    }).catch((e) => {
      if (skinSelect.isConnected) {
        skinNotice.textContent = e.message;
        saveButton.disabled = false;
      }
    });
  };
}

// src/app.js
var $ = (id) => document.getElementById(id);
var set = (id, v) => $(id).textContent = v;
var DIFF = ["easy", "normal", "hard", "expert"];
var title = (s2) => s2[0].toUpperCase() + s2.slice(1);
var fmt = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
var keyName = (k) => k.replace(/^Key|^Digit/, "");
var tracks = [];
var custom = [];
var tab = "campaign";
var selected = null;
var diff = "normal";
var ctx = null;
var game = null;
var busy = false;
var toastTimer;
var loadToken = 0;
var modal = $("modal");
var modalContent = $("modalContent");
function toast(s2) {
  set("toast", s2);
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 4e3);
}
function message(s2) {
  set("message", s2);
}
function modalOpen(html, handlers) {
  modalContent.innerHTML = html;
  for (const [id, fn] of Object.entries(handlers)) $(id).onclick = fn;
  if (!modal.open) modal.showModal();
}
function closeModal() {
  if (modal.open) modal.close();
}
modal.addEventListener("cancel", (e) => {
  e.preventDefault();
  if (game?.paused) resume();
  else if (!game) closeModal();
});
var songPreview = setupSongPreview({
  element: $("songPreview"),
  decode,
  getContext: () => ctx,
  preferences: () => store.settings,
  available: () => !game && !busy && tab !== "scores",
  format: fmt
});
set("menuKeys", store.settings.keys.map(keyName).join(" ") + " \xB7 4 KEY");
var settings = makeSettings({
  store,
  save,
  show: modalOpen,
  close: closeModal,
  modal,
  keyName,
  toast,
  onSave: () => {
    songPreview.refresh();
    set("menuKeys", store.settings.keys.map(keyName).join(" ") + " \xB7 4 KEY");
  }
});
function isUnlocked(t) {
  return tab !== "campaign" || !t.official || campaignUnlocked(t, store.campaignExp58.cleared);
}
function available() {
  return tab === "campaign" ? tracks : [...tracks, ...custom];
}
function tabTo(t) {
  if (game || busy) return;
  tab = t;
  if (t === "scores") songPreview.release();
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  $("libraryView").hidden = t === "scores";
  $("scoreView").hidden = t !== "scores";
  set("pageTitle", t === "campaign" ? "Find your rhythm." : t === "free" ? "Play your way." : "Your best runs.");
  set("pageDescription", t === "campaign" ? "Choose your route. Earn medals and unlock the finale." : t === "free" ? "Play any official chart or generate your own." : "Compare your personal bests across fixed charts.");
  if (t === "scores") {
    renderScores();
    return;
  }
  if (!available().includes(selected) || !selected) selected = available()[0];
  renderMenu();
}
function renderMenu() {
  set("listTitle", tab === "campaign" ? "Campaign stages" : "Song library");
  set("progressText", tab === "campaign" ? `${store.campaignExp58.cleared.length} / ${tracks.length} cleared` : `${available().length} tracks`);
  $("trackList").replaceChildren();
  available().forEach((t, i) => {
    const b = document.createElement("button");
    const locked = !isUnlocked(t), cleared = store.campaignExp58.cleared.includes(t.id);
    b.className = `track ${t === selected ? "selected" : ""} ${locked ? "locked" : ""}`;
    b.dataset.track = t.id;
    b.innerHTML = '<span class="track-index"></span><span class="miniart"><span>\u25B0</span></span><span class="trackname"><b></b><small></small></span><span class="trackstate"></span>';
    b.querySelector(".track-index").textContent = String(i + 1).padStart(2, "0");
    b.querySelector(".miniart").style.setProperty("--c", t.color);
    b.querySelector("b").textContent = t.title;
    b.querySelector("small").textContent = `${fmt(t.charts.normal.duration)} \xB7 ${t.charts.normal.bpm} BPM est. \xB7 ${t.official ? "Fixed charts" : "Imported"}`;
    const st = b.querySelector(".trackstate");
    st.textContent = locked ? "LOCKED" : cleared ? "CLEARED" : t.official ? "READY" : "LOCAL";
    if (cleared) st.classList.add("cleared");
    b.onclick = () => {
      if (busy) return;
      selected = t;
      songPreview.select(t, { gesture: true });
      renderMenu();
    };
    $("trackList").append(b);
  });
  renderSelection();
}
var LAB_ENGINE = {
  audited: { version: "pulse-four-audited-holds-55", label: "exp.5.5 Audited Holds" },
  phrase: { version: "pulse-four-phrase-holds-54", label: "exp.5.4 Phrase-First Holds" },
  musical: { version: "pulse-four-musical-holds-53", label: "exp.5.3 Musical Holds" },
  holds: { version: "pulse-four-holds-5", label: "exp.5 Holds" },
  current: { version: "pulse-four-phrase-4", label: "exp.4" },
  exp3: { version: "pulse-four-transient-3", label: "exp.3" },
  exp2: { version: "pulse-four-transient-2", label: "exp.2" }
};
function renderLabButtons(official) {
  $("holdPractice").hidden = tab !== "free";
  $("holdPractice").disabled = busy;
  for (const id of ["generateHolds", "generatePreview", "generateComparison", "generateBaseline"]) {
    $(id).hidden = tab !== "free" || !official;
    $(id).disabled = busy;
  }
}
function renderCampaignGoals(track, chart) {
  const panel = $("campaignGoals");
  panel.hidden = tab !== "campaign";
  if (panel.hidden) return;
  const prior = store.campaignExp58.medals[track.id + "/" + diff] || [];
  const list = $("campaignGoalList");
  list.replaceChildren();
  for (const goal of campaignGoals(chart)) {
    const item = document.createElement("li");
    item.dataset.earned = String(prior.includes(goal.id));
    const title2 = document.createElement("b"), detail = document.createElement("small");
    title2.textContent = goal.title;
    detail.textContent = goal.detail;
    item.append(title2, detail);
    list.append(item);
  }
  set("campaignRoute", track.route || "Campaign");
  const next = (track.requires || []).filter((id) => !store.campaignExp58.cleared.includes(id));
  set("campaignUnlock", next.length ? "Clear at 75%: " + next.map((id) => tracks.find((t) => t.id === id)?.title || id).join(" + ") : "Clear at 75% accuracy. Medals are optional.");
}
function renderSelection() {
  if (busy) songPreview.pause();
  songPreview.select(selected);
  if (!selected) return;
  const t = selected, c = t.charts[diff];
  $("removeSong").hidden = !t.imported && !t.persisted;
  $("removeSong").disabled = busy;
  renderLabButtons(t.official);
  renderCampaignGoals(t, c);
  $("cover").style.setProperty("--c", t.color);
  set("coverLabel", t.official ? `STAGE ${String(tracks.indexOf(t) + 1).padStart(2, "0")}` : "CUSTOM TRACK");
  set("trackSource", t.official ? "OFFICIAL / FIXED CHART" : "LOCAL / GENERATED");
  set("trackTitle", t.title);
  set("trackMeta", `${t.subtitle ? t.subtitle + " \xB7 " : ""}${fmt(c.duration)} \xB7 ${c.bpm} BPM estimate`);
  $("difficulties").replaceChildren();
  DIFF.forEach((d) => {
    const b = document.createElement("button");
    b.textContent = title(d);
    b.dataset.diff = d;
    b.className = d === diff ? "active" : "";
    b.onclick = () => {
      if (busy) return;
      diff = d;
      renderSelection();
    };
    $("difficulties").append(b);
  });
  set("difficultyHint", { easy: "Core rhythm", normal: "Balanced", hard: "Fast patterns", expert: "Dense patterns" }[diff]);
  set("noteCount", c.notes.length);
  $("reviewHolds").hidden = !Array.isArray(c.holdsReview);
  set("holdCount", c.notes.reduce((n, x) => n + Number(x.end > x.t), 0) + " HOLDS");
  set("density", (c.notes.length / c.duration).toFixed(2));
  set("best", getSeasonScores(t.id, diff)[0]?.score.toLocaleString() || "\u2014");
  $("play").disabled = busy || !isUnlocked(t) || !c.notes.length;
  $("play").innerHTML = !isUnlocked(t) ? "STAGE LOCKED <span>\xD7</span>" : busy ? "LOADING AUDIO\u2026" : "PLAY TRACK <span>\u2192</span>";
  set("playHint", !isUnlocked(t) ? "See the campaign route to unlock this stage." : "SPACE to start \xB7 ESC to pause");
}
function renderScores() {
  const sel = $("scoreTrack"), dsel = $("scoreDiff");
  const old = sel.value, od = dsel.value;
  sel.replaceChildren();
  dsel.replaceChildren();
  for (const t of [...tracks, ...custom]) sel.add(new Option(t.title, t.id));
  for (const d of DIFF) dsel.add(new Option(title(d), d));
  if ([...sel.options].some((o) => o.value === old)) sel.value = old;
  dsel.value = od || "normal";
  const list = getSeasonScores(sel.value, dsel.value);
  $("scoreTable").replaceChildren();
  if (!list.length) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "No completed runs on this chart yet.";
    $("scoreTable").append(p);
    return;
  }
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>RANK</th><th>SCORE</th><th>ACCURACY</th><th>COMBO</th><th>DATE</th></tr></thead><tbody></tbody>";
  list.forEach((s2, i) => {
    const tr = table.tBodies[0].insertRow();
    for (const v of [i + 1, s2.score.toLocaleString(), s2.accuracy.toFixed(2) + "%", s2.maxCombo, s2.date.slice(0, 10)]) tr.insertCell().textContent = v;
  });
  $("scoreTable").append(table);
}
async function audioContext() {
  ctx ??= new AudioContext();
  await ctx.resume();
  return ctx;
}
var decodedTrack = null;
var decodedPromise = null;
async function decode(t) {
  const ac = await audioContext();
  if (t.buffer) return t.buffer;
  let task = decodedTrack === t ? decodedPromise : null;
  if (!task) {
    task = (async () => {
      if (t.persisted) {
        const file = await readSong(t.id);
        if (!file) throw Error("Local audio is missing. Import it again.");
        return ac.decodeAudioData(await file.arrayBuffer());
      }
      const r = await fetch(t.audio);
      if (!r.ok) throw Error(`Audio HTTP ${r.status}`);
      return ac.decodeAudioData(await r.arrayBuffer());
    })();
    decodedTrack = t;
    decodedPromise = task;
    task.catch(() => {
      if (decodedPromise === task) {
        decodedTrack = null;
        decodedPromise = null;
      }
    });
  }
  return task;
}
async function resample(buf) {
  const rate = 22050;
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate);
  const source = off.createBufferSource();
  source.buffer = buf;
  source.connect(off.destination);
  source.start();
  return (await off.startRendering()).getChannelData(0);
}
async function generateCharts(buf, engine = "current", guideBuffer = null) {
  if (buf.duration > 1800) throw Error("Maximum import length is 30 minutes.");
  if (buf.duration < 2) throw Error("Audio must be at least two seconds long.");
  if (guideBuffer && Math.abs(guideBuffer.duration - buf.duration) > 0.07) throw Error("Stem duration does not match the mix. Use the same audio without trims.");
  message("Analyzing musical attacks and local tempo\u2026");
  const pcm = await resample(buf);
  let guide = null;
  if (guideBuffer) {
    const raw = await resample(guideBuffer);
    guide = new Float32Array(pcm.length);
    guide.set(raw.subarray(0, pcm.length));
  }
  const worker = new Worker(new URL("../runtime/chart-exp5-5.js", import.meta.url), { type: "module" });
  const charts = await new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      worker.terminate();
      data.error ? reject(Error(data.error)) : resolve(data.charts);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(Error(e.message));
    };
    worker.onmessageerror = () => {
      worker.terminate();
      reject(Error("Invalid chart generator response"));
    };
    worker.postMessage({ pcm: pcm.buffer, rate: 22050, engine, guide: guide?.buffer }, guide ? [pcm.buffer, guide.buffer] : [pcm.buffer]);
  });
  const expected = LAB_ENGINE[engine].version;
  if (!DIFF.every((level) => charts?.[level]?.version === expected && Array.isArray(charts[level].notes))) {
    throw Error("Chart worker version mismatch. Close the old launcher and reopen the new build.");
  }
  if (!charts.normal.notes.length) throw Error("No playable musical attacks detected.");
  return charts;
}
function exportHoldReview() {
  const c = selected?.charts[diff];
  if (!c?.holdsReview) return;
  const payload = {
    track: selected.title,
    difficulty: diff,
    version: c.version,
    duration: c.duration,
    holds: c.notes.filter((n) => n.end),
    candidates: c.holdsReview
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "PulseFour-Hold-Review-" + diff + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2e3);
}
function selectGenerated(id, title2, color, buffer, charts, flags = {}) {
  let track = custom.find((x) => x.id === id);
  if (!track) {
    track = { id, title: title2, color, buffer, charts, official: false, ...flags };
    custom.push(track);
  }
  if (flags.imported && flags.persisted) {
    track.persisted = true;
    track.buffer = null;
  }
  selected = track;
  busy = false;
  tabTo("free");
  toast("Four difficulty charts generated.");
}
var canUseGuide = () => ["musical", "phrase", "audited"].includes($("importEngine").value);
function syncGuide() {
  const file = $("guideFile").files[0];
  $("guideFile").disabled = !canUseGuide();
  $("clearGuide").disabled = !file;
  set("guideNote", !canUseGuide() ? "This engine does not use a hold guide." : file ? `Guide ready: ${file.name}. Now import the full song above.` : "No guide selected.");
}
async function importFile(file) {
  if (!file || busy || game || !selected) return;
  const engine = $("importEngine").value;
  $("importEngine").disabled = true;
  busy = true;
  renderSelection();
  message("Decoding local audio\u2026");
  try {
    const ac = await audioContext();
    const bytes = await file.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hash = Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("");
    const buf = await ac.decodeAudioData(bytes);
    const stem = canUseGuide() ? $("guideFile").files[0] : null;
    let guide = null, stemKey = "";
    if (stem) {
      const stemBytes = await stem.arrayBuffer();
      const stemDigest = new Uint8Array(await crypto.subtle.digest("SHA-256", stemBytes));
      stemKey = "-guide-" + Array.from(stemDigest, (x) => x.toString(16).padStart(2, "0")).join("");
      guide = await ac.decodeAudioData(stemBytes);
    }
    const charts = await generateCharts(buf, engine, guide);
    const title2 = file.name.replace(/\.[^.]+$/, "") + (engine === "audited" ? guide ? " \xB7 Audited Guide" : " \xB7 Audited Holds" : engine === "phrase" ? guide ? " \xB7 Phrase-First Guide" : " \xB7 Phrase-First" : engine === "musical" ? guide ? " \xB7 Stem Holds" : " \xB7 Musical Holds" : engine === "current" ? " \xB7 exp.4" : engine === "holds" ? " \xB7 Holds" : "");
    const id = "local-" + charts.normal.version + "-" + hash + stemKey;
    let persisted = false;
    try {
      await saveSong({ id, title: title2, color: "#88d8ff", charts }, file);
      persisted = true;
    } catch {
    }
    selectGenerated(id, title2, "#88d8ff", persisted ? null : buf, charts, { persisted, imported: true });
    message(persisted ? "Saved on this device. Audio was not uploaded." : "Could not save locally. This import is available until you close the game.");
    if (stem) {
      $("guideFile").value = "";
      syncGuide();
    }
  } catch (e) {
    message("Import failed.");
    toast(e.message);
  } finally {
    busy = false;
    renderSelection();
    $("file").value = "";
    $("importEngine").disabled = false;
  }
}
async function tryHoldPractice() {
  if (busy || game || tab !== "free") return;
  const id = "lab-hold-practice-" + LAB_ENGINE.holds.version;
  const cached = custom.find((t) => t.id === id);
  if (cached) {
    selected = cached;
    renderMenu();
    return;
  }
  busy = true;
  renderSelection();
  try {
    const buffer = await decode({ audio: "assets/hold-practice.wav" });
    const charts = await generateCharts(buffer, "holds");
    selectGenerated(id, "Hold Practice", "#91e0c3", buffer, charts);
    message("Hold each long note until its tail reaches the line.");
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
    renderSelection();
  }
}
async function generatePreview(engine = "current") {
  const track = selected;
  if (!track?.official || busy || game || tab !== "free") return;
  const { version, label } = LAB_ENGINE[engine];
  const cached = custom.find((t) => t.id === "lab-" + track.id + "-" + version);
  if (cached) {
    selected = cached;
    renderMenu();
    return;
  }
  busy = true;
  renderSelection();
  message("Loading built-in audio\u2026");
  try {
    const buf = await decode(track);
    const charts = await generateCharts(buf, engine);
    selectGenerated("lab-" + track.id + "-" + charts.normal.version, track.title + " \xB7 Chart Lab " + label, track.color, buf, charts);
    message("Chart Lab ready. Official charts and scores are unchanged.");
  } catch (e) {
    message("Chart Lab generation failed.");
    toast(e.message);
  } finally {
    busy = false;
    renderSelection();
  }
}
async function start() {
  if (busy || game || !selected || !isUnlocked(selected) || !selected.charts[diff].notes.length) return;
  songPreview.release();
  busy = true;
  renderSelection();
  const token = ++loadToken, t = selected, d = diff, mode = tab;
  try {
    const buffer = await decode(t);
    if (token !== loadToken) return;
    const chart = t.charts[d];
    const clock = new AudioClock(ctx, buffer, store.settings.volume);
    $("menu").hidden = true;
    $("game").hidden = false;
    document.querySelector("header").hidden = true;
    const skin = await loadSkin(store.settings.skinId).catch((e) => {
      toast(e.message + " \xB7 using Original");
      return ORIGINAL;
    });
    applyGameSkin(skin);
    const stage = createStage($("renderHost"), skin, store.settings.renderer);
    set("rendererStatus", stage.kind);
    game = { track: t, diff: d, mode, chart, engine: new JudgeEngine(chart), clock, stage, skin, pressed: [false, false, false, false], inputs: Array.from({ length: 4 }, () => /* @__PURE__ */ new Set()), paused: false, ended: false, lastEvent: -10, raf: 0 };
    set("gameTitle", t.title);
    set("gameDifficulty", title(d) + " \xB7 " + chart.bpm + " BPM est.");
    set("gameMode", mode === "campaign" ? "CAMPAIGN" : "FREE PLAY");
    set("total", fmt(buffer.duration));
    set("speedLabel", `Scroll: ${store.settings.speed.toFixed(2)} s`);
    set("timingLabel", `AUDIO CLOCK \xB7 ${store.settings.offset} ms OFFSET`);
    $("keyLegend").replaceChildren(...store.settings.keys.map((k) => {
      const x = document.createElement("kbd");
      x.textContent = keyName(k);
      return x;
    }));
    $("judges").replaceChildren(...JUDGES.map((j) => {
      const row = document.createElement("div");
      row.className = "judge-row";
      const a = document.createElement("span"), b = document.createElement("span");
      a.textContent = j;
      b.id = "judge" + j;
      b.textContent = "0";
      row.append(a, b);
      return row;
    }));
    set("combo", "");
    set("judgment", "");
    set("holdStatus", "");
    clock.start(-store.settings.countdown);
    frame();
  } catch (e) {
    console.error("PulseFour could not start the play session:", e);
    toast("Cannot start: " + e.message);
    if (game) exitGame();
    else {
      $("menu").hidden = false;
      $("game").hidden = true;
      document.querySelector("header").hidden = false;
    }
  } finally {
    busy = false;
    renderSelection();
  }
}
function applyGameSkin(skin) {
  const el = $("game");
  el.classList.toggle("themed", !skin.native);
  el.dataset.hallway = store.settings.hallway;
  el.style.setProperty("--skin-bg", skin.native ? "none" : `url("${skin.background}")`);
  for (const role of ["combo", "score"]) {
    const target = role === "combo" ? $("combo") : $("score");
    target.style.setProperty("--skin-label", skin.native ? "none" : `url("${skinSpriteURL(skin, skin.hud[role])}")`);
  }
  $("judgment").style.removeProperty("--badge");
}
function processEvents(g, t) {
  const events = g.engine.events.splice(0);
  if (events.length) {
    g.stage.onJudgments?.(events, t);
    const e = events.at(-1);
    g.lastEvent = t;
    set("judgment", e.judge.toUpperCase());
    if (!g.skin.native) $("judgment").style.setProperty("--badge", `url("${skinSpriteURL(g.skin, g.skin.judgments[e.judge])}")`);
    $("judgment").style.color = { Marvelous: "#70efc9", Perfect: "#e7f2ff", Great: "#a0c9ff", Good: "#f8d78c", Bad: "#f7a878", Miss: "#fc758a" }[e.judge];
    set("combo", g.engine.combo >= 2 ? g.engine.combo : "");
  }
  if (t - g.lastEvent > 0.65) {
    set("judgment", "");
    $("judgment").style.removeProperty("--badge");
    if (!g.engine.combo) set("combo", "");
  }
}
function frame() {
  const g = game;
  if (!g || g.paused || g.ended) return;
  const t = g.clock.now() + store.settings.offset / 1e3;
  g.engine.advance(t);
  processEvents(g, t);
  const keys2 = store.settings.keys.map(keyName), active = g.engine.holds;
  const holdHint = active.map((n, l) => n ? (n.regrip == null ? "HOLD " : "RE-GRIP ") + keys2[l] : "").filter(Boolean).join(" \xB7 ");
  if ($("holdStatus").textContent !== holdHint) set("holdStatus", holdHint);
  g.stage.draw(g.engine.notes, t, store.settings.speed, g.pressed, keys2, active);
  set("countdown", t < 0 ? Math.ceil(-t) : "");
  set("score", String(g.engine.score).padStart(7, "0"));
  set("accuracy", g.engine.accuracy.toFixed(2) + "%");
  set("maxCombo", g.engine.maxCombo);
  for (const j of JUDGES) set("judge" + j, g.engine.counts[j]);
  set("elapsed", fmt(g.clock.now()));
  $("bar").style.width = `${Math.max(0, Math.min(100, g.clock.now() / g.clock.buffer.duration * 100))}%`;
  if (g.clock.now() >= g.clock.buffer.duration + 0.2) {
    finish();
    return;
  }
  g.raf = requestAnimationFrame(frame);
}
function hit(l, source) {
  const g = game;
  if (!g || g.ended) return;
  const lane = g.inputs[l], first = !lane.size;
  lane.add(source);
  g.pressed[l] = true;
  if (g.paused || !first) return;
  const t = g.clock.now() + store.settings.offset / 1e3;
  if (t >= -0.16) g.engine.hit(l, t);
}
function release(l, source) {
  const g = game;
  if (!g || !g.inputs[l].delete(source) || g.inputs[l].size) return;
  g.pressed[l] = false;
  if (!g.paused && !g.ended) g.engine.release(l, g.clock.now() + store.settings.offset / 1e3);
}
function pause(lostFocus = false) {
  const g = game;
  if (!g || g.ended) return;
  if (lostFocus === true) {
    for (const inputs of g.inputs) inputs.clear();
    g.pressed.fill(false);
  }
  if (g.paused) return;
  g.paused = true;
  g.clock.pause();
  cancelAnimationFrame(g.raf);
  modalOpen('<span class="eyebrow">SESSION PAUSED</span><h2>Take a moment.</h2><p>Your audio clock and chart are frozen. Re-grip an active hold when you resume.</p><div class="modal-actions"><button class="primary" id="resume">RESUME <span>\u2192</span></button><button class="secondary" id="retry">Restart track</button><button class="secondary" id="quit">Exit to menu</button></div>', { resume, retry: restart, quit: exitGame });
}
function resume() {
  const g = game;
  if (!g || !g.paused || g.ended) return;
  closeModal();
  g.paused = false;
  g.engine.resume(g.clock.position + store.settings.offset / 1e3, g.pressed);
  g.clock.start(g.clock.position);
  frame();
}
function restart() {
  if (!game) return;
  const g = game;
  exitGame();
  selected = g.track;
  diff = g.diff;
  start();
}
function exitGame() {
  if (game) {
    cancelAnimationFrame(game.raf);
    game.clock.dispose();
    game.stage.dispose();
    game = null;
  }
  closeModal();
  $("game").hidden = true;
  $("menu").hidden = false;
  document.querySelector("header").hidden = false;
  renderMenu();
}
function finish() {
  const g = game;
  if (!g || g.ended) return;
  g.ended = true;
  g.clock.pause();
  const r = g.engine.result(), cleared = r.accuracy >= 75;
  recordSeason(g.track.id, g.diff, r);
  let campaignMessage = "";
  if (g.mode === "campaign" && g.track.official) {
    const availableBefore = new Set(tracks.filter((track) => campaignUnlocked(track, store.campaignExp58.cleared)).map((track) => track.id));
    const outcome = commitCampaignRun(store.campaignExp58, g.track.id, g.diff, g.chart, r);
    save();
    const routes = tracks.filter((track) => !availableBefore.has(track.id) && campaignUnlocked(track, store.campaignExp58.cleared));
    const labels = campaignGoals(g.chart).filter((goal) => outcome.newMedals.includes(goal.id)).map((g2) => g2.title);
    campaignMessage = [routes.length ? `New stages unlocked: ${routes.length}` : "", labels.length ? `New medals: ${labels.join(", ")}` : ""].filter(Boolean).join(" \xB7 ");
  }
  const grade = r.accuracy >= 98 ? "S" : r.accuracy >= 92 ? "A" : r.accuracy >= 85 ? "B" : cleared ? "C" : "D";
  modalOpen(`<span class="eyebrow">${cleared ? "TRACK CLEARED" : "RUN COMPLETE"}</span><h2>${grade} RANK</h2><div class="resultbig">${r.score.toLocaleString()}</div><div class="resultsgrid"><div><small>Accuracy</small><b>${r.accuracy.toFixed(2)}%</b></div><div><small>Max combo</small><b>${r.maxCombo}</b></div><div><small>Misses</small><b>${r.counts.Miss}</b></div><div><small>Mean timing</small><b>${r.meanOffset.toFixed(1)} ms</b></div></div><p>${JUDGES.map((j) => `${j}: ${r.counts[j]}`).join(" \xB7 ")}</p><div class="modal-actions"><button id="back" class="primary">BACK TO MENU <span>\u2192</span></button><button id="again" class="secondary">Play again</button></div><p id="campaignResult"></p>`, { back: exitGame, again: restart });
  set("campaignResult", campaignMessage);
}
$("removeSong").onclick = () => {
  const t = selected;
  if (!t || busy || !t.persisted && !t.imported) return;
  songPreview.pause();
  modalOpen('<h2>Remove this local song?</h2><p>The saved copy and generated charts will leave this library. Your original file and scores stay unchanged.</p><div class="modal-actions"><button class="primary" id="confirmRemove">Remove song</button><button class="secondary" id="cancelRemove">Cancel</button></div>', {
    confirmRemove: async () => {
      $("confirmRemove").disabled = true;
      try {
        if (t.persisted) await removeSong(t.id);
        custom = custom.filter((x) => x !== t);
        if (decodedTrack === t) {
          decodedTrack = null;
          decodedPromise = null;
        }
        selected = tracks[0];
        closeModal();
        renderMenu();
        message("Removed from your local library.");
      } catch {
        toast("Could not remove the song from local storage.");
        if ($("confirmRemove")) $("confirmRemove").disabled = false;
      }
    },
    cancelRemove: closeModal
  });
};
$("nav").onclick = (e) => {
  if (e.target.dataset.tab) tabTo(e.target.dataset.tab);
};
$("home").onclick = (e) => {
  e.preventDefault();
  tabTo("campaign");
};
$("settings").onclick = () => {
  if (!game && !busy) settings();
};
$("play").onclick = start;
$("holdPractice").onclick = tryHoldPractice;
$("generateHolds").onclick = () => generatePreview("audited");
$("reviewHolds").onclick = exportHoldReview;
$("clearGuide").onclick = () => {
  $("guideFile").value = "";
  syncGuide();
};
$("guideFile").onchange = syncGuide;
$("importEngine").onchange = syncGuide;
syncGuide();
$("generatePreview").onclick = () => generatePreview();
$("generateComparison").onclick = () => generatePreview("exp3");
$("generateBaseline").onclick = () => generatePreview("exp2");
$("import").onclick = () => $("file").click();
$("file").onchange = (e) => importFile(e.target.files[0]);
$("pause").onclick = pause;
$("scoreTrack").onchange = renderScores;
$("scoreDiff").onchange = renderScores;
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (game) {
    if (e.code === "Escape" || e.code === "Space") {
      e.preventDefault();
      if (!game.ended) game.paused ? resume() : pause();
      return;
    }
    const lane = store.settings.keys.indexOf(e.code);
    if (lane >= 0) {
      e.preventDefault();
      hit(lane, e.code);
    }
  } else if (e.code === "Space" && !modal.open && tab !== "scores" && !["BUTTON", "INPUT", "SELECT"].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    start();
  }
});
window.addEventListener("keyup", (e) => {
  const l = store.settings.keys.indexOf(e.code);
  if (l >= 0) release(l, e.code);
});
window.addEventListener("blur", () => {
  if (game && !game.ended) pause(true);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    songPreview.pause();
    if (game && !game.ended) pause(true);
  }
});
var pointers = /* @__PURE__ */ new Map();
$("stage").addEventListener("pointerdown", (e) => {
  if (!game || game.paused || game.ended) return;
  e.preventDefault();
  const r = $("stage").getBoundingClientRect(), l = Math.min(3, Math.max(0, Math.floor((e.clientX - r.left) / r.width * 4)));
  pointers.set(e.pointerId, l);
  $("stage").setPointerCapture(e.pointerId);
  hit(l, e.pointerId);
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) $("stage").addEventListener(name, (e) => {
  if (pointers.has(e.pointerId)) {
    release(pointers.get(e.pointerId), e.pointerId);
    pointers.delete(e.pointerId);
  }
});
loadThree().then((t) => set("rendererStatus", t ? "Three.js available" : "Canvas fallback"));
(async () => {
  try {
    const r = await fetch("assets/tracks-season02.json");
    if (!r.ok) throw Error("Track manifest missing");
    tracks = await Promise.all((await r.json()).map(async (t) => {
      const r2 = await fetch(t.chart);
      if (!r2.ok) throw Error("Chart missing: " + t.title);
      return { ...t, official: true, charts: await r2.json() };
    }));
    selected = tracks[0];
    renderMenu();
    try {
      const saved = await readLibrary();
      for (const entry of saved) if (!custom.some((t) => t.id === entry.id)) custom.push(entry);
      if (!busy && !game && tab === "free") renderMenu();
      else if (tab === "scores") renderScores();
    } catch {
      message("Local storage is unavailable. Imports will last for this session only.");
    }
  } catch (e) {
    message("Failed to load tracks: " + e.message);
    toast("Use the local HTTP launcher instead of opening index.html directly.");
  }
})();
