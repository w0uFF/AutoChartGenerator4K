export const VR_COLLECTIONS_CLEAR = .75;
const PREFIX = 'wuffbeat-vr-collections-v1:';
const stageId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,95}$/i.test(id);

const profileKey = profile => profile?.id == null ? null :
 PREFIX + JSON.stringify([profile.id, profile.createdAt ?? null]);

export function readVrCollections(storage, profile) {
 const key = profileKey(profile);
 if (!key) return [];
 try {
  const values = JSON.parse(storage.getItem(key) ?? '[]');
  return Array.isArray(values) ? [...new Set(values.filter(stageId))].slice(0, 1000) : [];
 } catch { return []; }
}

export function resetVrCollections(storage, profile) {
 const key = profileKey(profile);
 if (!key) return;
 try {storage.removeItem(key);}catch{}
}

export function vrStageResult(hit, notes) {
 if (!Number.isSafeInteger(hit) || !Number.isSafeInteger(notes) || hit < 0 ||
   notes < 1 || notes > 1e6 || hit > notes) return null;
 return {accuracy: hit / notes, won: hit / notes >= VR_COLLECTIONS_CLEAR};
}

export function recordVrCollection(storage, profile, id, result) {
 const key = profileKey(profile);
 if (!key || !stageId(id) || !result?.won) return false;
 try {
  const cleared = readVrCollections(storage, profile);
  if (!cleared.includes(id)) storage.setItem(key, JSON.stringify([...cleared, id]));
  return true;
 } catch { return false; }
}

export function createVrCollectionGate({frame, origin, stage, difficulty, token, onResult}) {
 const seen=new Set();
 let playing=null;
 return event => {
  const data = event.data;
  if (event.source !== frame.contentWindow || event.origin !== origin || data?.token !== token ||
    data?.stage !== stage || data.difficulty !== difficulty || !/^[a-f0-9-]{36}$/i.test(data.attempt??''))
    return false;
  if(data.type==='wuffbeat-vr-collection-start'){
   if(seen.has(data.attempt)||seen.size>=100)return false;
   seen.add(data.attempt);playing=data.attempt;return true;
  }
  if(data.type!=='wuffbeat-vr-collection-result'||data.attempt!==playing)return false;
  const result = vrStageResult(data.hit, data.notes);
  if (!result) return false;
  playing=null;
  onResult(result);
  return true;
 };
}
