const roomCode = /^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,4}$/;

export const cleanInviteHost = value => [...String(value ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").trim()].slice(0, 24).join("");

export function parseRoomInvite(address, origin) {
  let url;
  try { url = new URL(address); } catch { return null; }
  if (url.origin !== origin || !/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  let hash = url.hash.slice(1);
  if (!hash.includes("=") && /%3d/i.test(hash)) {
    try { hash = decodeURIComponent(hash); } catch { return null; }
  }
  const fragment = new URLSearchParams(hash.replaceAll("&amp;", "&"));
  const path = url.pathname.replace(/\/+$/, "");
  const params = fragment.has("group") ? fragment : ["/invite", "", "/index.html"].includes(path) && url.searchParams.has("group") ? url.searchParams : null;
  if (!params) return null;
  const code = (params.get("group") ?? "").trim().toUpperCase();
  return { code: roomCode.test(code) ? code : "", host: cleanInviteHost(params.get("host")) };
}

export function inviteFragment(code, host) {
  const params = new URLSearchParams({group:code});
  const name = cleanInviteHost(host);
  if (name) params.set("host",name);
  return params.toString();
}
