const KEY = "wuffbeat:active-room:v1";
const LEASE_MS = 180_000;

export function createRoomTabGuard({locks, storage, channel, focusRoom, now = Date.now, pause = ms => new Promise(resolve => setTimeout(resolve, ms)), makeId = () => crypto.randomUUID()} = {}) {
  let held = false;
  channel?.addEventListener("message", event => {
    if (held && event.data === "focus-room") focusRoom?.();
  });
  const read = () => {
    try {
      const row = JSON.parse(storage?.getItem(KEY) ?? "null");
      return typeof row?.id === "string" && Number.isFinite(row.until) ? row : null;
    } catch { return null; }
  };
  function claimLock() {
    return new Promise(resolve => {
      const request = locks.request(KEY, {ifAvailable:true}, lock => {
        if (!lock) { resolve(null); return; }
        return new Promise(done => {
          held = true;
          let released = false;
          resolve(() => {
            if (released) return;
            released = true;
            held = false;
            done();
          });
        });
      });
      request.catch(() => resolve(undefined));
    });
  }
  async function claimLease() {
    if (!storage) return () => {};
    const previous = read();
    if (previous?.until > now()) return null;
    const id = makeId();
    const update = () => storage.setItem(KEY, JSON.stringify({id,until:now()+LEASE_MS}));
    try { update(); } catch { return () => {}; }
    await pause(100);
    if (read()?.id !== id) return null;
    held = true;
    const heartbeat = setInterval(() => {
      if (read()?.id === id) try { update(); } catch {}
    }, 20_000);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      held = false;
      clearInterval(heartbeat);
      if (read()?.id === id) try { storage.removeItem(KEY); } catch {}
    };
  }
  return {
    async claim() {
      if (held) return null;
      if (typeof locks?.request === "function") {
        try {
          const release = await claimLock();
          if (release !== undefined) return release;
        } catch {}
      }
      return claimLease();
    },
    requestFocus() { try { channel?.postMessage("focus-room"); } catch {} }
  };
}
