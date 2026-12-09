export function pickDroppedSongDirectory(items) {
  const dropped = Array.from(items ?? []).filter(item => item.kind === "file");
  const entries = dropped.map(item => (item.getAsEntry ?? item.webkitGetAsEntry)?.call(item) ?? null);
  const directory = entries.find(entry => entry?.isDirectory);
  return directory ? { directory, mixed: dropped.length !== 1 } : null;
}

function readDirectoryBatch(reader) {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

function readDirectoryFile(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

export async function collectDroppedSongFiles(directory, isAudio, stillActive = () => true) {
  const files = [];
  const readers = [directory.createReader()];
  while (readers.length && stillActive()) {
    const reader = readers[readers.length - 1];
    const entries = await readDirectoryBatch(reader);
    if (!entries.length) {
      readers.pop();
      continue;
    }
    const subdirectories = [];
    for (const entry of entries) {
      if (!stillActive()) return [];
      if (entry.isDirectory) subdirectories.push(entry.createReader());
      else if (entry.isFile && isAudio({ name: entry.name, type: "" })) {
        const file = await readDirectoryFile(entry);
        if (isAudio(file)) files.push(file);
      }
    }
    readers.push(...subdirectories.reverse());
  }
  return stillActive() ? files : [];
}
