// Local replay of the opponent updates that each participant actually received.
// No upload. Exact local input data lives in the existing replay library.
const MAX_FRAMES = 15000;
const MAX_CAPTURE_BYTES = 8 * 1024 * 1024;
const MAX_MS = 1815000;

export function createGroupReplayCapture(roster, seat) {
  const members = new Map(roster.filter(row => row.seat !== seat).map(row => [row.seat, []]));
  let bytes = 0, overflow = false;
  return {
    add(from, stage, now) {
      const timeline = members.get(from);
      if (!Number.isSafeInteger(stage?.t)) return;
      const at = Math.max(stage.t, Math.round(now * 1000));
      if (overflow || !timeline || !Number.isSafeInteger(at) || at < -10000 || at > MAX_MS ||
          (timeline.length && (stage.t <= timeline.at(-1).stage.t || at < timeline.at(-1).at))) return;
      bytes += JSON.stringify(stage).length * 2 + 32;
      if (bytes > MAX_CAPTURE_BYTES || timeline.length >= MAX_FRAMES) {
        overflow = true;
        for (const frames of members.values()) frames.length = 0;
        return;
      }
      timeline.push({ at, stage });
    },
    snapshot() {
      if (overflow || [...members.values()].some(timeline => !timeline.length)) return null;
      return roster.map(({ seat: s, name, difficulty }) => ({ seat: s, name, difficulty, ...(s !== seat && { frames: members.get(s).slice() }) }));
    }
  };
}

export function createGroupReplayPlayer(group, validateStage, charts, ownDifficulty, { allowMissingPeers = false } = {}) {
  if (!group || !["ffa", "coop"].includes(group.mode) || !Array.isArray(group.roster) ||
      group.roster.length < 1 || group.roster.length > 4) return null;
  const seen = new Set(), timelines = [];
  let roster = [];
  for (const row of group.roster) {
    if (!row || !Number.isInteger(row.seat) || row.seat < 0 || row.seat > 3 || seen.has(row.seat) ||
        typeof row.name !== "string" || row.name.length > 64 || typeof row.difficulty !== "string" ||
        !Object.hasOwn(charts, row.difficulty) || !charts[row.difficulty]?.notes?.length) return null;
    seen.add(row.seat);
    roster.push({ seat: row.seat, name: row.name, difficulty: row.difficulty });
    if (row.seat === group.seat) {
      if (row.difficulty !== ownDifficulty || row.frames != null) return null;
      continue;
    }
    if (allowMissingPeers && (row.frames == null || Array.isArray(row.frames) && row.frames.length === 0)) {
      roster[roster.length - 1].replayUnavailable = true;
      continue;
    }
    if (!Array.isArray(row.frames) || !row.frames.length || row.frames.length > MAX_FRAMES) return null;
    let lastAt = -Infinity, lastTime = -Infinity;
    for (const frame of row.frames) {
      if (!frame || !Number.isSafeInteger(frame.at) || frame.at < -10000 || frame.at > MAX_MS || frame.at < lastAt ||
          !validateStage(frame.stage) || frame.stage.t <= lastTime || frame.stage.t > frame.at) return null;
      lastAt = frame.at;
      lastTime = frame.stage.t;
    }
    timelines.push({ seat: row.seat, frames: row.frames, cursor: 0 });
  }
  if (!seen.has(group.seat)) return null;
  return {
    roster, seat: group.seat, showDogs: group.showDogs === true,
    draw(board, time, stamp) {
      for (const peer of timelines) {
        while (peer.cursor < peer.frames.length && peer.frames[peer.cursor].at <= time * 1000) {
          board.update(peer.seat, peer.frames[peer.cursor++].stage, stamp);
        }
      }
      board.draw(time, stamp);
    }
  };
}
