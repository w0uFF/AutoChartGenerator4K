import { WuffRoomV2 } from "./worker.mjs";

class MemoryContext {
  #tail = Promise.resolve();
  #records = new Map();
  alarmAt = null;
  storage = {
    get: async key => structuredClone(this.#records.get(key)),
    put: async (key, value) => this.#records.set(key, structuredClone(value)),
    setAlarm: async time => { this.alarmAt = time; },
    deleteAll: async () => { this.#records.clear(); this.alarmAt = null; }
  };
  blockConcurrencyWhile(action) {
    const run = this.#tail.then(action);
    this.#tail = run.catch(() => {});
    return run;
  }
}

export function memoryBinding() {
  const contexts = new Map();
  return {
    idFromName: name => name,
    get(name) {
      if (!contexts.has(name)) contexts.set(name, new MemoryContext());
      const room = new WuffRoomV2(contexts.get(name));
      return { fetch: (url, init) => room.fetch(new Request(url, init)) };
    },
    context: name => contexts.get(name),
    async alarms(now = Date.now()) {
      for (const [name, ctx] of contexts) {
        if (ctx.alarmAt !== null && ctx.alarmAt <= now) await new WuffRoomV2(ctx).alarm();
        if (ctx.alarmAt === null) contexts.delete(name);
      }
    }
  };
}
