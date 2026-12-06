import { createServer } from "node:http";
import { Readable } from "node:stream";
import worker from "./worker.mjs";
import { memoryBinding } from "./memory-worker.mjs";

const port = Number(process.env.PORT ?? 8789);
const env = {
  ROOMS: memoryBinding(),
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ?? "http://127.0.0.1:8519,http://localhost:8519"
};
createServer(async (req, res) => {
  try {
    const body = ["GET", "HEAD"].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: "half" };
    const response = await worker.fetch(new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers: req.headers, ...body }), env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch {
    res.writeHead(500).end();
  }
}).listen(port, "127.0.0.1", () => console.log(`In-memory v2 signaling on http://127.0.0.1:${port}/v2/room`));
setInterval(() => void env.ROOMS.alarms(), 1000).unref();
