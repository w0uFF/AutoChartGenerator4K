// src/zip-skin.js
var MAX_ARCHIVE_BYTES = 128 * 1024 * 1024;
var MAX_ENTRIES = 12e3;
var decoder = new TextDecoder();
var crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? 3988292384 ^ n >>> 1 : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let n = 4294967295;
  for (const byte of bytes) n = crcTable[(n ^ byte) & 255] ^ n >>> 8;
  return (n ^ 4294967295) >>> 0;
}
function normalizedSkinPath(name) {
  const path = name.replaceAll("\\", "/");
  if (!path || path.startsWith("/") || path.includes(":") || /[\u0000-\u001f]/.test(path)) return null;
  const parts = path.split("/").filter((p) => p && p !== ".");
  if (!parts.length || parts.includes("..") || parts.includes("__MACOSX")) return null;
  return parts.join("/").normalize("NFC").toLowerCase();
}
async function rawInflate(data, expected) {
  let reader;
  try {
    reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  } catch {
    throw Error("This browser cannot unpack .osk files. Extract the skin and import its folder instead.");
  }
  const bytes = new Uint8Array(expected);
  let length = 0;
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > expected) {
        await reader.cancel();
        throw Error("Skin ZIP expands beyond its declared size.");
      }
      bytes.set(value, length);
      length += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (length !== expected) throw Error("Incomplete file in skin ZIP.");
  return bytes;
}
async function listSkinZip(file) {
  if (file.size > MAX_ARCHIVE_BYTES) throw Error("Skin archives must be 128 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const u16 = (i) => view.getUint16(i, true), u32 = (i) => view.getUint32(i, true);
  if (bytes.length < 22) throw Error("Not an osu! skin archive or ZIP.");
  let end = bytes.length - 22;
  for (; end >= Math.max(0, bytes.length - 65557); end--) {
    if (u32(end) === 101010256 && end + 22 + u16(end + 20) === bytes.length) break;
  }
  if (end < Math.max(0, bytes.length - 65557)) throw Error("Not an osu! skin archive or ZIP.");
  const count = u16(end + 10), length = u32(end + 12), start2 = u32(end + 16);
  if (u16(end + 4) || u16(end + 6) || count !== u16(end + 8) || count > MAX_ENTRIES || start2 + length !== end)
    throw Error("Unsupported or damaged skin ZIP directory.");
  const files = /* @__PURE__ */ new Map();
  let pos = start2;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || u32(pos) !== 33639248) throw Error("Damaged skin ZIP directory.");
    const flags = u16(pos + 8), method = u16(pos + 10), crc = u32(pos + 16), compressed = u32(pos + 20), size2 = u32(pos + 24);
    const nameLength = u16(pos + 28), extraLength = u16(pos + 30), commentLength = u16(pos + 32), offset = u32(pos + 42);
    const next = pos + 46 + nameLength + extraLength + commentLength;
    if (next > end) throw Error("Truncated skin ZIP directory.");
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLength));
    const path = normalizedSkinPath(name);
    if (path && /\.(?:png|ini)$/i.test(path) && !name.endsWith("/")) {
      if (files.has(path)) throw Error("Duplicate file name in skin ZIP: " + path);
      files.set(path, { size: size2, read: async (limit) => {
        if (size2 > limit) throw Error("A skin asset is too large.");
        if (flags & 1) throw Error("Password-protected skins are not supported.");
        if (offset + 30 > start2 || u32(offset) !== 67324752) throw Error("Damaged ZIP file entry.");
        const localNameLength = u16(offset + 26), localExtraLength = u16(offset + 28);
        const from = offset + 30 + localNameLength + localExtraLength;
        if (from + compressed > start2 || u16(offset + 8) !== method || normalizedSkinPath(decoder.decode(bytes.subarray(offset + 30, offset + 30 + localNameLength))) !== path)
          throw Error("Invalid ZIP file entry.");
        const packed = bytes.subarray(from, from + compressed);
        let unpacked;
        if (method === 0 && compressed === size2) unpacked = packed;
        else if (method === 8) unpacked = await rawInflate(packed, size2);
        else throw Error("Unsupported skin ZIP compression.");
        if (crc32(unpacked) !== crc) throw Error("Damaged file in skin ZIP.");
        return unpacked;
      } });
    }
    pos = next;
  }
  if (pos !== end) throw Error("Damaged skin ZIP directory.");
  return files;
}

// src/mania-skin.js
var MAX_SPRITE = 8 * 1024 * 1024;
var MAX_TOTAL = 24 * 1024 * 1024;
var MAX_INI = 128 * 1024;
var MAX_DIMENSION = 4096;
var MAX_PIXELS = 8 * 1024 * 1024;
var MAX_TOTAL_PIXELS = 24 * 1024 * 1024;
var LANES = [1, 2, 2, 1];
var COLORS = ["#77ddf7", "#a59bff", "#a59bff", "#77ddf7"];
var JUDGMENTS = { Marvelous: "300g", Perfect: "300", Great: "200", Good: "100", Bad: "50", Miss: "0" };
var cache = /* @__PURE__ */ new Map();
var labels = { ...JUDGMENTS, combo: "Combo", score: "Score" };
var DB_NAME = "pulse-four-skins-v1:" + new URL("../", import.meta.url).pathname;
var beforeSlash = (s2) => s2.replace(/\s+\/\/.*$/, "").trim().replace(/^"(.*)"$/, "$1");
var encoder = new TextEncoder();
var utf8 = new TextDecoder();
function parseManiaConfig(data) {
  const ini = typeof data === "string" ? data : new TextDecoder(data[0] === 255 && data[1] === 254 ? "utf-16le" : data[0] === 254 && data[1] === 255 ? "utf-16be" : "utf-8").decode(data);
  const mania = [], general = /* @__PURE__ */ new Map();
  let section = null;
  for (const raw of ini.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//") || line.startsWith(";")) continue;
    const header = line.match(/^\[([^\]]+)\]/);
    if (header) {
      const h = header[1].trim().toLowerCase();
      if (h === "mania") {
        section = /* @__PURE__ */ new Map();
        mania.push(section);
      } else section = h === "general" ? general : null;
      continue;
    }
    const i = line.indexOf(":");
    if (i >= 0 && section) section.set(line.slice(0, i).trim().toLowerCase(), beforeSlash(line.slice(i + 1)));
  }
  return { general, mania: mania.find((section2) => Number(section2.get("keys")) === 4) ?? /* @__PURE__ */ new Map() };
}
function folderEntries(input) {
  const files = /* @__PURE__ */ new Map();
  for (const file of input) {
    const path = normalizedSkinPath(file.webkitRelativePath || file.name);
    if (!path || !/\.(?:png|ini)$/i.test(path)) continue;
    if (files.size >= 12e3) throw Error("The skin folder contains too many files.");
    if (files.has(path)) throw Error("Duplicate file name in skin folder: " + path);
    files.set(path, { size: file.size, read: async (limit) => {
      if (file.size > limit) throw Error("A skin asset is too large.");
      return new Uint8Array(await file.arrayBuffer());
    } });
  }
  return files;
}
function assetCandidates(name) {
  if (!name) return [];
  const stem = normalizedSkinPath(name);
  if (!stem || !stem.trim()) return [];
  const path = stem.replace(/\.png$/, "");
  return [.../* @__PURE__ */ new Set([path + "@2x.png", path + ".png", path + "-0@2x.png", path + "-0.png"])];
}
function maybeColor(value, fallback) {
  const n = value?.split(",").slice(0, 3).map((v) => Number(v.trim()));
  return n?.length === 3 && n.every((v) => Number.isInteger(v) && v >= 0 && v <= 255) ? "#" + n.map((v) => v.toString(16).padStart(2, "0")).join("") : fallback;
}
function pngDimensions(data) {
  const h = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 24 || h.getUint32(0) !== 2303741511 || h.getUint32(4) !== 218765834 || h.getUint32(8) !== 13 || h.getUint32(12) !== 1229472850) throw Error("A selected osu! skin image is not a valid PNG.");
  const width = h.getUint32(16), height = h.getUint32(20);
  if (!width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION || width * height > MAX_PIXELS)
    throw Error("A skin image exceeds the maximum supported dimensions.");
  return { width, height };
}
function bytesHex(bytes) {
  return Array.from(bytes, (v) => v.toString(16).padStart(2, "0")).join("");
}
var sha = async (data) => bytesHex(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
var archiveName = (file) => String(file.name || "").replace(/\.(?:osk|zip)$/i, "");
var cleanName = (s2) => String(s2 || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 96);
async function inspectManiaSkin(input) {
  const directBlob = input && typeof input.arrayBuffer === "function";
  const list = directBlob ? [input] : Array.from(input ?? []);
  if (!list.length) throw Error("Choose an .osk or .zip file, or an extracted skin folder.");
  const archive = list.length === 1 && /\.(?:osk|zip)$/i.test(list[0].name || "");
  const files = archive ? await listSkinZip(list[0]) : folderEntries(list);
  const candidates = [...files.keys()].filter((p) => p.split("/").at(-1) === "skin.ini").sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  if (candidates.length > 1 && candidates[0].split("/").length === candidates[1].split("/").length)
    throw Error("This package contains more than one skin folder. Import one skin at a time.");
  const ini = candidates[0], root = ini ? ini.slice(0, -8) : "";
  const { general, mania } = ini ? parseManiaConfig(await files.get(ini).read(MAX_INI)) : parseManiaConfig("");
  let defaultRoot = root;
  if (!ini) {
    const fallback = [...files.keys()].find((p) => /(?:^|\/)mania-note[12](?:-0)?(?:@2x)?\.png$/i.test(p));
    if (fallback) defaultRoot = fallback.slice(0, fallback.lastIndexOf("/") + 1);
  }
  const name = cleanName(general.get("name")) || cleanName(archive ? archiveName(list[0]) : String(list[0].webkitRelativePath || "").split("/")[0]) || "Imported osu!mania skin";
  const colors = LANES.map((_, lane) => maybeColor(mania.get("colourlight" + (lane + 1)), maybeColor(mania.get("colour" + (lane + 1)), COLORS[lane])));
  let total = 0, pixels = 0;
  const images = {}, hashes = [];
  const spriteIds = { tap: [], idle: [], pressed: [], splash: [], hold: { head: [], body: [], tail: [] }, judgments: {} };
  const loaded = /* @__PURE__ */ new Map();
  const choose = async (id2, ...options) => {
    const candidates2 = options.flatMap(assetCandidates).map((path2) => defaultRoot + path2);
    const path = candidates2.find((p) => files.has(p));
    if (!path) return false;
    if (!loaded.has(path)) {
      const entry2 = files.get(path);
      total += entry2.size;
      if (total > MAX_TOTAL) throw Error("Selected osu! skin images exceed 24 MB.");
      const bytes = await entry2.read(MAX_SPRITE);
      const dimensions = pngDimensions(bytes);
      pixels += dimensions.width * dimensions.height;
      if (pixels > MAX_TOTAL_PIXELS) throw Error("Selected skin images exceed the total pixel limit.");
      loaded.set(path, { blob: new Blob([bytes], { type: "image/png" }), dimensions, hash: await sha(bytes) });
    }
    const entry = loaded.get(path);
    images[id2] = { blob: entry.blob, dimensions: entry.dimensions };
    hashes.push(id2 + ":" + entry.hash);
    return true;
  };
  let tapCount = 0;
  for (let lane = 0; lane < 4; lane++) {
    const n = LANES[lane];
    for (const [which, config, defaults] of [
      ["tap", "noteimage" + lane, "mania-note" + n],
      ["idle", "keyimage" + lane, "mania-key" + n],
      ["pressed", "keyimage" + lane + "d", "mania-key" + n + "d"],
      ["splash", "lightingn", "lightingN"],
      ["head", "noteimage" + lane + "h", "mania-note" + n + "h"],
      ["body", "noteimage" + lane + "l", "mania-note" + n + "l"],
      ["tail", "noteimage" + lane + "t", "mania-note" + n + "t"]
    ]) {
      const id2 = which + lane;
      if (await choose(id2, mania.get(config), defaults) && which === "tap") tapCount++;
      (spriteIds.hold[which] || spriteIds[which]).push(id2);
    }
  }
  if (!tapCount) throw Error("No 4K osu!mania note PNGs were found. Use an osu!mania skin that includes 4K or the default mania-note1/2 images.");
  let judgmentCount = 0;
  for (const [judgment, num] of Object.entries(JUDGMENTS)) {
    const id2 = "judge" + judgment;
    if (await choose(id2, mania.get("hit" + num), "mania-hit" + num)) judgmentCount++;
    spriteIds.judgments[judgment] = id2;
  }
  const hasHud = judgmentCount > 0, hud = { combo: "hudCombo", score: "hudScore" };
  const id = "osu-" + (await sha(encoder.encode(JSON.stringify([name, colors, hashes])))).slice(0, 32);
  return { id, name, local: true, hasHud, colors, ...spriteIds, hud, images };
}
function canvas(width, height) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}
function fit(source, width, height) {
  const c = canvas(width, height), ctx2 = c.getContext("2d");
  const scale = Math.min(width / source.width, height / source.height);
  const w = source.width * scale, h = source.height * scale;
  ctx2.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return c;
}
function mockSprite(role, colour, width, height) {
  const c = canvas(width, height), cx = c.getContext("2d");
  cx.fillStyle = colour;
  cx.strokeStyle = colour;
  cx.lineWidth = Math.max(2, height * 0.09);
  if (role === "body") cx.fillRect(width * 0.12, 0, width * 0.76, height);
  else if (role === "idle") cx.strokeRect(width * 0.1, height * 0.25, width * 0.8, height * 0.5);
  else if (role === "splash") {
    const g = cx.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, Math.min(width, height) * 0.5);
    g.addColorStop(0, colour);
    g.addColorStop(1, "#0000");
    cx.fillStyle = g;
    cx.fillRect(0, 0, width, height);
  } else cx.fillRect(width * 0.08, height * 0.23, width * 0.84, height * 0.54);
  return c;
}
function mockLabel(label) {
  const c = canvas(256, 72), cx = c.getContext("2d");
  cx.font = "bold 27px system-ui";
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.shadowColor = "#080c18";
  cx.shadowBlur = 8;
  cx.fillStyle = "#e6edff";
  cx.fillText(label, 128, 36);
  return c;
}
async function bitmap(file) {
  const img = await createImageBitmap(file.blob);
  if (img.width !== file.dimensions.width || img.height !== file.dimensions.height) {
    img.close();
    throw Error("Unexpected image dimensions in skin.");
  }
  return img;
}
async function materializeManiaSkin(record) {
  const sprites = {}, bitmaps = /* @__PURE__ */ new Map();
  const get = async (id) => {
    const file = record.images[id];
    if (!file) return null;
    if (!bitmaps.has(file.blob)) bitmaps.set(file.blob, await bitmap(file));
    return bitmaps.get(file.blob);
  };
  const ratios = record.tap.map((id) => record.images[id]?.dimensions).filter((d) => d && d.width > 1 && d.height > 1).map((d) => d.height / d.width).sort((a, b) => a - b);
  const tapH = Math.round(192 * Math.min(1.45, Math.max(0.18, ratios[Math.floor(ratios.length / 2)] || 0.72)));
  try {
    for (let lane = 0; lane < 4; lane++) {
      const { tap, idle, pressed, splash, hold } = record, color2 = record.colors[lane];
      const tapId = tap[lane], keyId = idle[lane], pressedId = pressed[lane], headId = hold.head[lane];
      const tapImg = await get(tapId), keyImg = await get(keyId), pressedImg = await get(pressedId);
      sprites[tapId] = tapImg ? fit(tapImg, 192, tapH) : mockSprite("tap", color2, 192, tapH);
      sprites[keyId] = keyImg ? fit(keyImg, 192, tapH) : mockSprite("idle", color2, 192, tapH);
      sprites[pressedId] = pressedImg ? fit(pressedImg, 192, tapH) : sprites[tapId];
      const light = await get(splash[lane]);
      sprites[splash[lane]] = light ? fit(light, 192, tapH) : mockSprite("splash", color2, 192, tapH);
      const head = await get(headId);
      sprites[headId] = head ? fit(head, 192, tapH) : sprites[tapId];
      const bodyId = hold.body[lane], tailId = hold.tail[lane], body = await get(bodyId), tail = await get(tailId);
      if (body) {
        const tileH = Math.max(1, Math.round(96 * Math.min(2, body.height / body.width)));
        const c = canvas(96, Math.max(18, tileH));
        const cx = c.getContext("2d");
        for (let top = 0; top < c.height; top += tileH) cx.drawImage(body, 0, top, 96, tileH);
        sprites[bodyId] = c;
      } else sprites[bodyId] = mockSprite("body", color2, 96, 24);
      sprites[tailId] = tail ? fit(tail, 192, tapH) : sprites[headId];
    }
    for (const [judgment, id] of Object.entries(record.judgments)) {
      const img = await get(id);
      sprites[id] = img ? fit(img, 288, 80) : mockLabel(judgment);
    }
    for (const [role, id] of Object.entries(record.hud)) sprites[id] = mockLabel(labels[role]);
    const { images, ...rest } = record;
    return { ...rest, sprites, native: false, noteScale: 0.88, noteAspect: 192 / tapH };
  } finally {
    for (const image2 of bitmaps.values()) image2.close();
  }
}
var connection;
function database() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("meta", { keyPath: "id" });
      request.result.createObjectStore("skins", { keyPath: "id" });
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
    request.onblocked = () => reject(Error("Close other PulseFour tabs before importing a skin."));
  }).catch((e) => {
    connection = null;
    throw e;
  });
  return connection;
}
async function transaction(tables, mode, operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const txn = db.transaction(tables, mode), request = operation(txn);
    txn.oncomplete = () => resolve(request.result);
    txn.onabort = () => reject(txn.error ?? request.error ?? Error("Could not access locally stored skins."));
  });
}
async function importManiaSkin(input) {
  const record = await inspectManiaSkin(input), skin = await materializeManiaSkin(record);
  const { id, name, local, hasHud } = record, meta = { id, name, local, hasHud };
  await transaction(["meta", "skins"], "readwrite", (txn) => {
    txn.objectStore("skins").put(record);
    return txn.objectStore("meta").put(meta);
  });
  keep(id, Promise.resolve(skin));
  return meta;
}
function keep(id, promise) {
  if (cache.has(id)) cache.delete(id);
  if (cache.size >= 6) cache.delete(cache.keys().next().value);
  cache.set(id, promise);
  return promise;
}
async function listManiaSkins() {
  const result = await transaction("meta", "readonly", (txn) => txn.objectStore("meta").getAll());
  return result.sort((a, b) => a.name.localeCompare(b.name));
}
function loadManiaSkin(id) {
  const cached = cache.get(id);
  if (cached) return cached;
  return keep(id, transaction("skins", "readonly", (txn) => txn.objectStore("skins").get(id)).then((record) => {
    if (!record) throw Error("The imported skin is no longer in this browser.");
    return materializeManiaSkin(record);
  }).catch((e) => {
    cache.delete(id);
    throw e;
  }));
}

// src/skins.js
var base = new URL("../assets/skins/", import.meta.url);
var ORIGINAL = Object.freeze({ id: "original", name: "Original", native: true });
var JUDGMENTS2 = ["Marvelous", "Perfect", "Great", "Good", "Bad", "Miss"];
function validateManifest(m, w, h) {
  if (m.schema !== 1 || !m.id || !Array.isArray(m.colors) || m.colors.length !== 4 || !m.sprites || !Number.isFinite(m.noteAspect) || m.noteAspect <= 0 || !Number.isFinite(m.noteScale) || m.noteScale <= 0 || m.noteScale > 1) throw Error("Invalid skin manifest");
  const names = [];
  for (const k of ["tap", "idle", "pressed", "splash"]) {
    if (!Array.isArray(m[k]) || m[k].length !== 4) throw Error("Invalid " + k);
    names.push(...m[k]);
  }
  names.push(...JUDGMENTS2.map((j) => m.judgments?.[j]), m.hud?.combo, m.hud?.score);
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
var cache2 = /* @__PURE__ */ new Map([["original", Promise.resolve(ORIGINAL)]]);
function listSkins() {
  return registryPromise ??= json(new URL("registry.json", base)).catch((e) => {
    registryPromise = null;
    throw e;
  });
}
function loadSkin(id) {
  if (id?.startsWith("osu-")) return loadManiaSkin(id);
  if (cache2.has(id)) return cache2.get(id);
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
    cache2.delete(id);
    throw e;
  });
  cache2.set(id, p);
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
  const sprite2 = skin.sprites[name];
  if (!urls.has(sprite2)) urls.set(sprite2, sprite2.toDataURL());
  return urls.get(sprite2);
}

// src/hold-render.js
function holdSpan(note, time, lead, receptor) {
  if (!Number.isFinite(note.end) || note.end <= note.t) return null;
  const active = note.state === 2;
  const head = active ? receptor : receptor - (note.t - time) * receptor / lead;
  const tail = receptor - (note.end - time) * receptor / lead;
  return { head, tail, active, top: Math.max(-1, tail), bottom: Math.max(-1, head) };
}
function paintHold(ctx2, span, x, width, color2) {
  if (!span) return;
  const { top, bottom, tail, active } = span, height = Math.max(0, bottom - top);
  ctx2.fillStyle = color2;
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
function paintHoldArtMeshes(pool, bodies, makeMesh, place, sprite2, textures, three2) {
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
    sprite2(body, s2.body);
    sprite2(tail, s2.cap);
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
      const size2 = s2.width * 1.14, image2 = textures.get(s2.cap).image;
      place(tail, s2.x, s2.tail, size2, size2 * image2.height / image2.width);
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
  mesh(color2, z, transparent = false) {
    const m = new this.T.Mesh(this.geo, new this.T.MeshBasicMaterial({ color: color2, transparent, depthWrite: !transparent }));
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
var COLORS2 = ["#77ddf7", "#a59bff", "#a59bff", "#77ddf7"];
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
      c.strokeStyle = COLORS2[i];
      c.lineWidth = 2;
      c.strokeRect(i * lw + 8, y - 10, lw - 16, 20);
      c.fillStyle = pressed[i] ? COLORS2[i] : "#26354b";
      c.fillRect(i * lw + 8, y - 9, lw - 16, 18);
      c.fillStyle = "#aab8cf";
      c.font = "bold 17px system-ui";
      c.textAlign = "center";
      c.fillText(keys2[i], (i + 0.5) * lw, y + 42);
    }
    c.fillStyle = "#8598b5";
    c.fillRect(0, y - 1, w, 1);
    const list = visible(notes, t, lead, active);
    for (const n of list) paintHold(c, holdSpan(n, t, lead, y), (n.lane + 0.5) * lw, lw * 0.36, COLORS2[n.lane]);
    for (const n of list) {
      const ny = n.state === 2 ? y : y - (n.t - t) * y / lead, x = n.lane * lw + 8;
      c.fillStyle = COLORS2[n.lane];
      c.shadowColor = COLORS2[n.lane];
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
      this.receptors.push(this.mesh(COLORS2[i], 2));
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
  mesh(color2, z) {
    const m = new this.T.Mesh(this.geo, new this.T.MeshBasicMaterial({ color: color2 }));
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
      this.receptors[i].material.color.set(pressed[i] ? COLORS2[i] : 3491682);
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
      return span ? [{ ...span, x: (n.lane + 0.5) * lw, width: lw * 0.36, color: COLORS2[n.lane] }] : [];
    });
    placeHoldMeshes(this.holdPool, bodies, (z) => this.mesh(16777215, z), this.place.bind(this));
    while (this.pool.length < v.length) this.pool.push(this.mesh(16777215, 4));
    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      m.visible = i < v.length;
      if (!m.visible) continue;
      const n = v[i];
      m.material.color.set(COLORS2[n.lane]);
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
var DEFAULT_SETTINGS = Object.freeze({ speed: 1.55, offset: 0, volume: 0.8, previewVolume: 0.6, previewAutoplay: false, skinId: "arrow-neon", hudId: "arrow-neon", hallway: "full", renderer: "auto", countdown: 3 });
var KEY = "pulse-four-v1";
var state = { settings: { ...DEFAULT_SETTINGS, keys: [...DEFAULT_KEYS] }, scores: {}, cleared: [], leaderboardExp58: {}, campaignExp58: { cleared: [], medals: {} } };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) state = { ...state, ...saved, settings: { ...state.settings, ...saved.settings, hudId: saved.settings?.hudId ?? saved.settings?.skinId ?? DEFAULT_SETTINGS.hudId } };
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
var connection2;
function database2() {
  if (!connection2) connection2 = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(TABLE, { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection2 = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Close other PulseFour tabs and retry."));
  }).catch((e) => {
    connection2 = null;
    throw e;
  });
  return connection2;
}
async function query(mode, operation) {
  const db = await database2();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, mode), request = operation(tx.objectStore(TABLE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? request.error ?? new Error("Local storage transaction aborted."));
  });
}
var saveSong = (metadata, file) => {
  const { id, title: title2, color: color2, charts } = metadata;
  return query("readwrite", (store2) => store2.put({ id, title: title2, color: color2, charts, file, addedAt: Date.now() }));
};
var removeSong = (id) => query("readwrite", (store2) => store2.delete(id));
var readSong = async (id) => (await query("readonly", (store2) => store2.get(id)))?.file;
var readLibrary = async () => {
  const records = await query("readonly", (store2) => store2.getAll());
  return records.sort((a, b) => a.addedAt - b.addedAt).map(({ id, title: title2, color: color2, charts }) => ({ id, title: title2, color: color2, charts, official: false, persisted: true }));
};

// src/mania-skin-export.js
var LANES2 = [0, 1, 2, 3];
var ROLES = ["tap", "head", "body", "tail", "idle", "pressed"];
var HIT_NAMES = { Marvelous: "300g", Perfect: "300", Great: "200", Good: "100", Bad: "50", Miss: "0" };
var MIME = "application/zip";
var MAX_ARCHIVE = 64 * 1024 * 1024;
var MAX_SPRITE2 = 512;
var textEncoder = new TextEncoder();
var CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = i & 1 ? i >>> 1 ^ 3988292384 : i >>> 1;
  return i >>> 0;
});
function cleanMetadata(v, fallback) {
  const s2 = String(v ?? "").replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, " ").replace(/\/\//g, "/ ").trim().slice(0, 100);
  return s2 || fallback;
}
function color(v) {
  if (typeof v !== "string") throw Error("Use an RGB hex color such as #ff39ba.");
  const m = v.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (!m) throw Error("Use an RGB hex color such as #ff39ba.");
  return "#" + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]).toLowerCase();
}
function bindings(role, i) {
  switch (role) {
    case "tap":
      return `NoteImage${i}`;
    case "head":
      return `NoteImage${i}H`;
    case "body":
      return `NoteImage${i}L`;
    case "tail":
      return `NoteImage${i}T`;
    case "idle":
      return `KeyImage${i}`;
    case "pressed":
      return `KeyImage${i}D`;
  }
}
function sprite(skin, role, i) {
  const id = skin?.[role]?.[i] ?? skin?.hold?.[role]?.[i];
  return id === void 0 ? void 0 : skin.sprites?.[id];
}
function size(source) {
  return [source?.naturalWidth ?? source?.videoWidth ?? source?.width, source?.naturalHeight ?? source?.videoHeight ?? source?.height];
}
function makeCanvas(w, h) {
  const canvas2 = typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(w, h);
  canvas2.width = w;
  canvas2.height = h;
  return canvas2;
}
function raster(source) {
  const [w, h] = size(source);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1 || w / h > 128 || h / w > 128) throw Error("A skin sprite must be a loaded image with usable dimensions.");
  const scale = Math.min(1, MAX_SPRITE2 / Math.max(w, h)), out = makeCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  out.getContext("2d").drawImage(source, 0, 0, out.width, out.height);
  return out;
}
function tint(source, hex) {
  const out = raster(source), ctx2 = out.getContext("2d"), img = ctx2.getImageData(0, 0, out.width, out.height), d = img.data;
  const palette2 = hex.slice(1).match(/../g).map((x) => parseInt(x, 16)), min = Math.min(...palette2), max = Math.max(...palette2);
  const hue = palette2.map((x) => max === min ? 0 : (x - min) / (max - min));
  for (let k = 0; k < d.length; k += 4) {
    if (!d[k + 3]) continue;
    const lo = Math.min(d[k], d[k + 1], d[k + 2]), hi = Math.max(d[k], d[k + 1], d[k + 2]), spread = hi - lo;
    const neutral = lo + spread * (1 - (max - min) / Math.max(1, max));
    for (let j = 0; j < 3; j++) d[k + j] = max === min ? hi * max / 255 : neutral + (hi - neutral) * hue[j];
  }
  ctx2.putImageData(img, 0, 0);
  return out;
}
function fallbackSprite(role, hex) {
  const out = makeCanvas(64, role === "body" ? 18 : 64), ctx2 = out.getContext("2d");
  ctx2.fillStyle = hex;
  if (role === "body") ctx2.fillRect(22, 0, 20, 18);
  else {
    ctx2.globalAlpha = role === "idle" ? 0.44 : 0.95;
    ctx2.fillRect(7, 24, 50, 16);
  }
  return out;
}
function composeManiaSkin(base2, { name, colors, assets = {} } = {}) {
  if (!base2 || base2.native || !base2.sprites) throw Error("Choose a sprite-based note skin such as Arrow Neon as the template.");
  if (colors !== void 0 && (!Array.isArray(colors) || colors.length !== 4)) throw Error("Choose exactly four lane colors.");
  const palette2 = (colors ?? base2.colors ?? ["#ff39ba", "#22c8ff", "#85ef31", "#ffad25"]).map(color);
  const sprites = { ...base2.sprites }, hold = { head: [], body: [], tail: [] };
  const out = { ...base2, native: false, name: cleanMetadata(name, base2.name || "PulseFour 4K"), colors: palette2, sprites, hold, tap: [], idle: [], pressed: [], splash: [] };
  for (const lane of LANES2) {
    const modifiedColor = colors !== void 0 && palette2[lane] !== base2.colors?.[lane]?.toLowerCase();
    for (const role of [...ROLES, "splash"]) {
      const replacement = assets[role]?.[lane];
      const orig = sprite(base2, role, lane);
      let source = replacement ? raster(replacement) : orig ? modifiedColor ? tint(orig, palette2[lane]) : orig : null;
      if (!source) {
        if (role === "splash") source = makeCanvas(16, 16);
        else if (role === "head" || role === "tail") source = sprites[out.tap[lane]] || fallbackSprite(role, palette2[lane]);
        else source = fallbackSprite(role, palette2[lane]);
      }
      const id = `pf-custom-${role}-${lane}`;
      sprites[id] = source;
      (hold[role] || out[role])[lane] = id;
    }
  }
  return out;
}
function crc322(data) {
  let crc = 4294967295;
  for (const value of data) crc = crc >>> 8 ^ CRC_TABLE[(crc ^ value) & 255];
  return (crc ^ 4294967295) >>> 0;
}
function storeZip(entries) {
  const files = entries.map(([path, data]) => {
    if (!/^[a-zA-Z0-9._-]+$/.test(path) || path === "." || path === ".." || !(data instanceof Uint8Array)) throw Error("Invalid ZIP entry.");
    return { name: textEncoder.encode(path), data, crc: crc322(data) };
  });
  const names = new Set(entries.map(([p]) => p.toLowerCase()));
  if (names.size !== files.length || files.length > 65535) throw Error("Duplicate or too many ZIP entries.");
  const centralStart = files.reduce((n, f) => n + 30 + f.name.length + f.data.length, 0);
  const total = centralStart + files.reduce((n, f) => n + 46 + f.name.length, 0) + 22;
  if (total > MAX_ARCHIVE) throw Error("The skin archive exceeds 64 MiB.");
  const bytes = new Uint8Array(total), view = new DataView(bytes.buffer);
  const u16 = (at, v) => view.setUint16(at, v, true), u32 = (at, v) => view.setUint32(at, v, true);
  let local = 0, central = centralStart;
  for (const { name, data, crc } of files) {
    u32(local, 67324752);
    u16(local + 4, 20);
    u16(local + 6, 2048);
    u16(local + 12, 33);
    u32(local + 14, crc);
    u32(local + 18, data.length);
    u32(local + 22, data.length);
    u16(local + 26, name.length);
    bytes.set(name, local + 30);
    bytes.set(data, local + 30 + name.length);
    u32(central, 33639248);
    u16(central + 4, 20);
    u16(central + 6, 20);
    u16(central + 8, 2048);
    u16(central + 14, 33);
    u32(central + 16, crc);
    u32(central + 20, data.length);
    u32(central + 24, data.length);
    u16(central + 28, name.length);
    u32(central + 42, local);
    bytes.set(name, central + 46);
    local += 30 + name.length + data.length;
    central += 46 + name.length;
  }
  u32(central, 101010256);
  u16(central + 8, files.length);
  u16(central + 10, files.length);
  u32(central + 12, central - centralStart);
  u32(central + 16, centralStart);
  return bytes;
}
async function encode(canvas2) {
  const blob = typeof canvas2.convertToBlob === "function" ? await canvas2.convertToBlob({ type: "image/png" }) : await new Promise((resolve, reject) => {
    canvas2.toBlob((b) => b ? resolve(b) : reject(Error("Could not encode a skin sprite.")), "image/png");
  });
  return new Uint8Array(await blob.arrayBuffer());
}
async function exportManiaSkin(skin, { name, author, hudSkin = skin } = {}) {
  if (!skin || skin.native || !skin.sprites) throw Error("Choose a sprite-based note skin such as Arrow Neon to export.");
  const iniName = cleanMetadata(name, skin.name || "PulseFour 4K"), iniAuthor = cleanMetadata(author, "PulseFour");
  const rows = ["[General]", `Name: ${iniName}`, `Author: ${iniAuthor}`, "Version: 2.7", "", "[Mania]", "Keys: 4", "ColumnWidth: 64,64,64,64", "KeysUnderNotes: 1", "HitPosition: 402", "NoteBodyStyle: 1"];
  const pending = [];
  for (const lane of LANES2) {
    const shade = color(skin.colors?.[lane] || "#eeeeee").slice(1).match(/../g).map((c) => parseInt(c, 16));
    rows.push(`ColourLight${lane + 1}: ${shade.join(",")}`);
    for (const role of ROLES) {
      const stub = `pulsefour-${role}-${lane}`;
      const source = sprite(skin, role, lane) ?? (role === "head" || role === "tail" ? sprite(skin, "tap", lane) : null) ?? fallbackSprite(role, skin.colors?.[lane] || "#eeeeee");
      rows.push(`${bindings(role, lane)}: ${stub}`);
      pending.push([`${stub}.png`, source]);
    }
  }
  for (const [judge, suffix] of Object.entries(HIT_NAMES)) {
    const source = hudSkin?.sprites?.[hudSkin.judgments?.[judge]];
    if (!source) continue;
    const stub = "mania-hit" + suffix;
    rows.push(`Hit${suffix}: ${stub}`);
    pending.push([`${stub}.png`, source]);
  }
  const files = [["skin.ini", textEncoder.encode(rows.join("\r\n") + "\r\n")]];
  for (const [path, img] of pending) {
    const [w, h] = size(img);
    const c = (typeof img.toBlob === "function" || typeof img.convertToBlob === "function") && Math.max(w, h) <= MAX_SPRITE2 ? img : raster(img);
    files.push([path, await encode(c)]);
  }
  const filename = iniName.normalize("NFKD").replace(/[^a-zA-Z\d._-]+/g, "-").replace(/^[.-]+|[.-]+$/g, "").slice(0, 80) || "PulseFour-4K";
  return { blob: new Blob([storeZip(files)], { type: MIME }), filename: filename + ".osk" };
}

// src/skin-panel.js
var palette = ["#ee86be", "#50d1ff", "#a2e945", "#ffa766"];
var stages = { tap: "Tap note", head: "Hold head", body: "Hold body", tail: "Hold tail", idle: "Receptor", pressed: "Pressed receptor" };
var skinPanelMarkup = `
 <div class="skin-panel-presets"><button class="secondary" id="arrowPreset" type="button">Use Arrow Neon preset</button></div>
 <label class="settingrow">Notes &amp; receptors <select id="skinSelect"><option>Loading\u2026</option></select></label>
 <div id="skinPreview" class="skin-preview" aria-label="Note skin preview"></div>
 <label class="settingrow">HUD &amp; judgments <select id="hudSelect"><option>Loading\u2026</option></select></label>
 <div id="hudPreview" class="hud-preview" aria-label="HUD preview"></div>
 <p id="skinNotice" role="status"></p>
 <details class="skin-tools"><summary>Import an osu!mania 4K skin</summary>
   <p>Choose an .osk/.zip, or select an extracted folder. Static sprites are stored in this browser, never uploaded. The osu! layout and animations do not transfer.</p>
   <label>Skin package <input type="file" id="skinArchive" accept=".osk,.zip" aria-label="Skin package"></label>
   <label>Extracted skin folder <input type="file" id="skinFolder" webkitdirectory multiple aria-label="Extracted skin folder"></label>
 </details>
 <details class="skin-tools"><summary>Build or export a skin</summary>
   <p>Start from the selected note skin, set lane colors or replace a PNG. Save locally, or download a 4-key .osk for osu!mania.</p>
   <label class="settingrow">Skin name <input id="builderName" type="text" maxlength="60" placeholder="My 4K skin"></label>
   <div id="builderColors" class="builder-colors">${palette.map((color2, i) => `<label>Lane ${i + 1}<input type="color" value="${color2}" data-lane="${i}"></label>`).join("")}</div>
   <label class="settingrow">Use custom lane colors <input type="checkbox" id="builderRecolor"></label>
   <div class="skin-replace"><label>Lane <select id="builderLane">${palette.map((_, i) => `<option value="${i}">${i + 1}</option>`).join("")}</select></label>
   <label>Sprite <select id="builderRole">${Object.entries(stages).map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select></label>
   <label>PNG <input id="builderImage" type="file" accept=".png,image/png"></label></div>
   <p id="builderImages">No PNG replacements.</p>
   <div class="modal-actions skin-builder-actions">
    <button class="secondary" id="previewSkinDraft" type="button">Preview changes</button>
    <button class="secondary" id="clearSkinDraft" type="button">Clear changes</button>
    <button class="secondary" id="saveLocalSkin" type="button">Save as local skin</button>
    <button class="secondary" id="exportSkin" type="button">Download .osk</button>
   </div>
 </details>
 <p id="skinActionStatus" role="status"></p>`;
function mountSkinPanel({ el, saveButton, notes, hud }) {
  const selectors = { notes: el("skinSelect"), hud: el("hudSelect") };
  const status = el("skinActionStatus"), notice = el("skinNotice"), sprites = el("skinPreview"), feedback = el("hudPreview");
  let choices = { notes, hud }, models = {}, token = 0, busy2 = false;
  const replaces = /* @__PURE__ */ new Map();
  const connected = () => selectors.hud.isConnected;
  function enable() {
    const ring = Object.values(models).length < 2 || busy2;
    saveButton.disabled = ring;
    for (const id of ["arrowPreset", "skinArchive", "skinFolder"]) el(id).disabled = busy2;
    for (const id of ["saveLocalSkin", "exportSkin", "previewSkinDraft"]) el(id).disabled = ring || models.notes?.native;
  }
  async function previews() {
    const nonce = ++token;
    models = {};
    enable();
    notice.textContent = "Loading skin previews\u2026";
    let failed = false;
    try {
      const use = async (id) => await loadSkin(id).catch(async () => {
        failed = true;
        return loadSkin("arrow-neon");
      });
      const [noteSkin, hudSkin] = await Promise.all([use(selectors.notes.value), use(selectors.hud.value)]);
      if (!connected() || nonce !== token) return;
      models = { notes: noteSkin, hud: hudSkin };
      choices = { notes: noteSkin.id, hud: hudSkin.id };
      selectors.notes.value = choices.notes;
      selectors.hud.value = choices.hud;
      drawPreview(sprites, noteSkin);
      feedback.replaceChildren();
      if (hudSkin.native) {
        const sample = document.createElement("span");
        sample.textContent = "PERFECT \xB7 0000000";
        feedback.append(sample);
      } else {
        for (const [alt, id] of [["Perfect", hudSkin.judgments.Perfect], ["Score", hudSkin.hud.score]]) {
          const sample = new Image();
          sample.alt = alt;
          sample.src = skinSpriteURL(hudSkin, id);
          feedback.append(sample);
        }
      }
      notice.textContent = failed ? "A skin could not be loaded. Arrow Neon is selected." : noteSkin.native ? "Minimal notes are available for compatibility. Choose a sprite-based skin to export." : "Notes and HUD can be combined independently.";
    } catch (e) {
      if (connected() && nonce === token) notice.textContent = e.message;
    } finally {
      if (connected() && nonce === token) enable();
    }
  }
  async function refresh(next = choices) {
    const [base2, local] = await Promise.all([listSkins(), listManiaSkins().catch(() => [])]);
    if (!connected()) return;
    for (const role of ["notes", "hud"]) {
      const items = [...base2, ...local.filter((item) => role === "notes" || item.hasHud)];
      const select = selectors[role];
      select.replaceChildren(...items.map((item) => new Option(item.native ? "Minimal (legacy)" : item.name + (item.local ? " \xB7 local" : ""), item.id)));
      select.value = items.some((item) => item.id === next[role]) ? next[role] : "arrow-neon";
    }
    await previews();
  }
  function reset() {
    if (!connected()) return;
    if (selectors.notes.options.length === 1) {
      choices = { notes: "arrow-neon", hud: "arrow-neon" };
      return;
    }
    selectors.notes.value = selectors.hud.value = "arrow-neon";
    void previews();
  }
  function slotStatus() {
    el("builderImages").textContent = replaces.size === 0 ? "No PNG replacements." : [...replaces.keys()].map((k) => {
      const [role, lane] = k.split(" ");
      return stages[role] + " " + (1 + Number(lane));
    }).join(" \xB7 ");
  }
  async function run(action) {
    if (busy2) return;
    busy2 = true;
    status.textContent = "Working\u2026";
    enable();
    try {
      const msg = await action();
      if (connected()) status.textContent = msg;
    } catch (e) {
      if (connected()) status.textContent = e.message || String(e);
    } finally {
      busy2 = false;
      if (connected()) enable();
    }
  }
  const importing = (input) => run(async () => {
    const skin = await importManiaSkin(input);
    await refresh({ notes: skin.id, hud: choices.hud });
    return "Skin saved locally. Save settings to use it in a run.";
  });
  el("arrowPreset").onclick = reset;
  selectors.notes.onchange = selectors.hud.onchange = () => void previews();
  el("skinArchive").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) void importing(file);
  };
  el("skinFolder").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (files.length) void importing(files);
  };
  el("builderImage").onchange = (e) => {
    const file = e.target.files[0], slot = el("builderRole").value + " " + el("builderLane").value;
    e.target.value = "";
    if (!file) return;
    void run(async () => {
      if (!/\.png$/i.test(file.name) || file.size > 2 * 1024 * 1024) throw Error("Choose a PNG up to 2 MB.");
      const header = new DataView(await file.slice(0, 24).arrayBuffer());
      if (header.byteLength < 24 || header.getUint32(0) !== 2303741511 || header.getUint32(4) !== 218765834) throw Error("This is not a PNG image.");
      const w = header.getUint32(16), h = header.getUint32(20);
      if (w < 1 || h < 1 || w > 2048 || h > 2048) throw Error("PNG dimensions must not exceed 2048 \xD7 2048.");
      const graphic = await createImageBitmap(file);
      const canvas2 = document.createElement("canvas");
      canvas2.width = graphic.width;
      canvas2.height = graphic.height;
      canvas2.getContext("2d").drawImage(graphic, 0, 0);
      graphic.close();
      replaces.set(slot, canvas2);
      if (connected()) slotStatus();
      return "PNG assigned to the selected lane and sprite.";
    });
  };
  el("previewSkinDraft").onclick = () => run(async () => {
    drawPreview(sprites, makeDraft().skin);
    return "Draft shown above. Save as a local skin to use it.";
  });
  el("clearSkinDraft").onclick = () => {
    replaces.clear();
    slotStatus();
    el("builderRecolor").checked = false;
    el("builderName").value = "";
    status.textContent = "";
    if (models.notes) drawPreview(sprites, models.notes);
  };
  function makeDraft() {
    const assets = {};
    for (const [slot, image2] of replaces) {
      const [role, lane] = slot.split(" ");
      (assets[role] ??= [])[Number(lane)] = image2;
    }
    const colors = el("builderRecolor").checked ? [...el("builderColors").querySelectorAll("input")].map((x) => x.value) : void 0;
    const name = el("builderName").value.trim() || models.notes?.name;
    return { skin: composeManiaSkin(models.notes, { name, colors, assets }), name };
  }
  async function exportDraft() {
    const { skin, name } = makeDraft();
    return exportManiaSkin(skin, { name, hudSkin: models.hud });
  }
  el("exportSkin").onclick = () => run(async () => {
    const { blob, filename } = await exportDraft();
    if (!connected()) return "";
    const href = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = href;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 3e3);
    return "Exported 4K sprites and skin.ini. Open the .osk with osu!.";
  });
  el("saveLocalSkin").onclick = () => run(async () => {
    const { blob, filename } = await exportDraft();
    const skin = await importManiaSkin(new File([blob], filename, { type: blob.type }));
    await refresh({ notes: skin.id, hud: choices.hud });
    replaces.clear();
    if (connected()) {
      slotStatus();
      el("builderRecolor").checked = false;
    }
    return "Custom skin saved locally. Save settings to equip it.";
  });
  enable();
  refresh().catch((e) => {
    if (connected()) {
      notice.textContent = e.message;
      saveButton.disabled = false;
    }
  });
  return { reset, selected: () => choices };
}

// src/settings-menu.js
var sections = ["Audio", "Timing", "Controls", "Display", "Storage", "Skins"];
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
  </section>
  <section class="settings-pane" data-settings-pane="4" aria-label="Storage" hidden>
   <p>Imported audio and charts are stored in this browser profile for this address. There is no account, upload or sync. Clearing site data removes them. Keep copies of your original files.</p>
   <button id="keepLibrary" class="secondary" type="button">Request persistent storage</button><p id="storageNotice" role="status"></p>
  </section>
  <section class="settings-pane" data-settings-pane="5" aria-label="Skins" hidden>${skinPanelMarkup}</section>
  <div class="modal-actions"><button id="saveOpts" class="primary">Save settings <span>\u2192</span></button><button id="closeOpts" class="secondary">Cancel</button><button id="resetOpts" class="secondary">Restore defaults</button></div>`;
    const el = (id) => settingsDialog.querySelector("#" + id);
    const number = (id, lo, hi, fallback) => {
      const x = el(id).valueAsNumber;
      return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : fallback;
    };
    let keys2 = [...s2.keys], awaiting = -1;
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
        skinId: panel.selected().notes,
        hudId: panel.selected().hud,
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
      panel.reset();
    }, keepLibrary: async () => {
      const notice = el("storageNotice");
      try {
        const granted = await (navigator.storage?.persist?.() ?? false);
        notice.textContent = granted ? "Persistent storage is active for this site." : "The browser did not grant persistent storage. Imports are still stored locally.";
      } catch {
        notice.textContent = "Persistent storage is unavailable in this browser.";
      }
    } });
    const panel = mountSkinPanel({ el, saveButton: el("saveOpts"), notes: s2.skinId, hud: s2.hudId });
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
  $("importOptions").hidden = tab !== "free";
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
function selectGenerated(id, title2, color2, buffer, charts, flags = {}) {
  let track = custom.find((x) => x.id === id);
  if (!track) {
    track = { id, title: title2, color: color2, buffer, charts, official: false, ...flags };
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
    const fallback = (id) => loadSkin(id).catch(() => loadSkin("arrow-neon").catch(() => ORIGINAL));
    const [skin, hudSkin] = await Promise.all([fallback(store.settings.skinId), fallback(store.settings.hudId)]);
    applyGameSkin(hudSkin);
    $("game").dataset.notes = skin.id;
    const stage = createStage($("renderHost"), skin, store.settings.renderer);
    set("rendererStatus", stage.kind);
    game = { track: t, diff: d, mode, chart, engine: new JudgeEngine(chart), clock, stage, skin, hudSkin, pressed: [false, false, false, false], inputs: Array.from({ length: 4 }, () => /* @__PURE__ */ new Set()), paused: false, ended: false, lastEvent: -10, raf: 0 };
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
  el.dataset.hud = skin.id;
  el.dataset.hallway = store.settings.hallway;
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
    if (!g.hudSkin.native) $("judgment").style.setProperty("--badge", `url("${skinSpriteURL(g.hudSkin, g.hudSkin.judgments[e.judge])}")`);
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
    const labels2 = campaignGoals(g.chart).filter((goal) => outcome.newMedals.includes(goal.id)).map((g2) => g2.title);
    campaignMessage = [routes.length ? `New stages unlocked: ${routes.length}` : "", labels2.length ? `New medals: ${labels2.join(", ")}` : ""].filter(Boolean).join(" \xB7 ");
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
$("import").onclick = () => {
  if (busy || game) return;
  if (tab !== "free") tabTo("free");
  $("file").click();
};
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
