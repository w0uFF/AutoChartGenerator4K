const lastNicknameKey = "wuffbeat-last-multiplayer-nickname-v1";
const profileKey = "pulse-four-v1";

function cleanNickname(value) {
  if (typeof value !== "string") return "";
  return Array.from(value.normalize("NFC").replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/gu, " ").trim()).slice(0, 32).join("").trimEnd();
}

const getStore = () => { try { return globalThis.localStorage; } catch { return null; } };
const get = (storage, key) => { try { return storage?.getItem(key); } catch { return null; } };
const parse = value => { try { return JSON.parse(value); } catch { return null; } };

export function multiplayerNickname(storage = getStore(), rootPath = new URL("../", import.meta.url).pathname) {
  const saved = cleanNickname(get(storage, lastNicknameKey));
  if (saved) return saved;
  const history = parse(get(storage, "pulse-four-run-history-v1:" + rootPath));
  if (Array.isArray(history)) {
    const last = history.reduce((best, row) => {
      if (row?.mode !== "multiplayer") return best;
      const name = cleanNickname(row.nickname), time = Date.parse(row.date);
      return name && Number.isFinite(time) && (!best || time > best.time) ? {name, time} : best;
    }, null);
    if (last) return last.name;
  }
  return cleanNickname(parse(get(storage, profileKey))?.settings?.nickname) || "Player";
}

export function rememberMultiplayerNickname(value, storage = getStore()) {
  const nickname = cleanNickname(value);
  if (nickname) try { storage?.setItem(lastNicknameKey, nickname); } catch {}
  return nickname || "Player";
}
