const dbName = 'wuffbeat-vr-library-v1';
const table = 'tracks';
const metadata = 'metadata';
const difficulties = ['easy','normal','hard','expert'];
export const VR_LIBRARY_CHANNEL = 'wuffbeat-vr-library-updates';

export const validLocalTrack = row => typeof row?.id === 'string' &&
    /^vr-local-[a-f0-9]{64}$/.test(row.id) && typeof row.title === 'string' && row.file instanceof Blob &&
    (row.manualDifficulty
      ? ['easy','normal','hard','expert','insane'].includes(row.manualDifficulty) && row.vrCharts?.[row.manualDifficulty]?.length>0 &&
        difficulties.every(level=>Number.isFinite(row.charts?.[level]?.duration)&&Array.isArray(row.charts[level].notes))
      : difficulties.every(level => Array.isArray(row.charts?.[level]?.notes) && row.charts[level].notes.length > 0));

function database() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open(dbName,1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(table,{keyPath:'id'});
      request.result.createObjectStore(metadata,{keyPath:'id'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function operation(stores, mode, action) {
  const db = await database();
  try {
    return await new Promise((resolve,reject) => {
      const tx = db.transaction(stores,mode);
      const request = action(tx);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? request.error ?? Error('Could not access the VR library.'));
    });
  } finally { db.close(); }
}

export const savedVrTracks = async () => (await operation(metadata,'readonly', tx => tx.objectStore(metadata).getAll()))
  .sort((a,b) => b.addedAt-a.addedAt);
export const savedVrTrack = async id => (await operation(table,'readonly', tx => tx.objectStore(table).get(id))) ?? null;
export async function saveVrTrack(row) {
  if (!validLocalTrack(row)) throw Error('This VR chart could not be saved.');
  const result=await operation([table,metadata],'readwrite', tx => {
    tx.objectStore(metadata).put({id:row.id,title:row.title,addedAt:row.addedAt,cover:row.cover instanceof Blob?row.cover:null});
    return tx.objectStore(table).put(row);
  });
  try{const updates=new BroadcastChannel(VR_LIBRARY_CHANNEL);updates.postMessage(row.id);updates.close();}catch{}
  return result;
}
