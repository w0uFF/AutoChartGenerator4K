const codePattern = /^[A-HJ-NP-Z2-9]{6}$/;
const invitePattern = /^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,4}$/;

export function parseRoomFragment(hash) {
 const value = String(hash || '').replace(/^#/, '');
 const short = value.toUpperCase();
 if (codePattern.test(short)) return short;
 const legacy = new URLSearchParams(value).get('vrroom')?.toUpperCase();
 return invitePattern.test(legacy ?? '') ? legacy : '';
}

export function parseRoomInvite(input, page) {
 const value = String(input ?? '').trim();
 if (codePattern.test(value.toUpperCase())) return value.toUpperCase();
 try {
  const roomPage = new URL('./', page);
  const home = new URL('../', page);
  const url = new URL(value.includes('://') ? value : 'https://' + value);
  if (url.origin !== roomPage.origin || url.username || url.password) return '';
  if ([roomPage.pathname, roomPage.pathname + 'index.html'].includes(url.pathname)) return parseRoomFragment(url.hash);
  if ([home.pathname, home.pathname + 'index.html'].includes(url.pathname) &&
      url.searchParams.get('view') === 'multiplayer' && url.searchParams.get('mode') === 'kibble-run' &&
      new URLSearchParams(url.hash.slice(1)).has('vrroom')) return parseRoomFragment(url.hash);
 } catch {}
 return '';
}

export function shortRoomLink(code, page) {
 if (!codePattern.test(code)) return '';
 const url = new URL('./', page);
 url.hash = code;
 return url.href;
}
