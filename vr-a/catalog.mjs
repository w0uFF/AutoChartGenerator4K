const collections = [
  ['Starter Playlist', 'tracks-starter-673.json'],
  ['Dog Campaign', 'tracks-dog-campaign.json'],
  ['L’Empire du Gaming', 'tracks-empire-gaming.json']
];
const assets = new URL('../assets/', import.meta.url);

export const sourceDifficulty = Object.freeze({easy:'easy',normal:'easy',hard:'normal',expert:'hard',insane:'expert'});
export const difficulties = Object.keys(sourceDifficulty);

export function assetURL(value, folder, ext) {
  const pattern = new RegExp(`^assets/${folder}/[a-z0-9_-]+(?:/[a-z0-9_-]+)*\\.(?:${ext})$`, 'i');
  if (typeof value !== 'string' || !pattern.test(value)) throw Error('Invalid WuffBeat track asset.');
  return new URL(value.slice(7), assets);
}

export async function loadCatalog(fetcher = fetch) {
  const seen = new Set();
  const manifests = await Promise.allSettled(collections.map(async ([label, file]) => {
    const response = await fetcher(new URL(file, assets));
    if (!response.ok) throw Error(`Could not load ${label}.`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw Error(`Invalid ${label} track list.`);
    return {label, rows};
  }));
  const groups = [];
  for (const result of manifests) {
    if (result.status !== 'fulfilled') continue;
    const {label, rows} = result.value;
    const tracks = [];
    for (const track of rows) {
      if (!track?.id || !track.title || seen.has(track.id) || track.collectionOnly || track.hidden) continue;
      try {
        const chart = assetURL(track.chart, 'charts', 'json');
        const audio = assetURL(track.audio, 'audio', 'mp3|wav|ogg|m4a|flac');
        tracks.push({id:track.id, title:track.title.replace(' - ', ' – '), chart, audio});
        seen.add(track.id);
      } catch { /* A malformed track should not block the rest of the library. */ }
    }
    if (tracks.length) groups.push({label, tracks});
  }
  if (!groups.length) throw Error('The WuffBeat track library could not load. Reload to try again.');
  return {groups, partial:manifests.some(result=>result.status==='rejected')};
}
