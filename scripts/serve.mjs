/**
 * Serves the static export in out/ on http://localhost:3000 for local use and tests.
 *
 *   node scripts/serve.mjs [dir] [--studio]
 *
 * With --studio (npm run studio) it also accepts recording studio uploads on localhost only:
 *   PUT  /api/studio/take?meta=<json>   body: WAV  -> content/audio/incoming/<id>.wav + <id>.json
 *   POST /api/studio/timing             body: {"clip_id": "...", "starts": [..]} -> content/audio/timings/
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const studio = args.includes("--studio");
const root = path.resolve(args.find((a) => !a.startsWith("--")) ?? "out");
// STUDIO_ROOT lets tests write somewhere other than the real content/ folder
const repo = path.resolve(process.env.STUDIO_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
const port = Number(process.env.PORT ?? 3000);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".opus": "audio/ogg", ".m4a": "audio/mp4" };
const SAFE_ID = /^[A-Za-z0-9_.:-]{1,120}$/;
// target ids may hold Coptic letters (word ids are the word itself); no slashes or control characters
const SAFE_TARGET = /^[^\/\\\u0000-\u001f]{1,200}$/u;
const MAX = 60 * 1024 * 1024;

function body(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > MAX) { reject(new Error("too large")); req.destroy(); } else parts.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(parts)));
    req.on("error", reject);
  });
}
const json = (res, code, data) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(data));

async function api(req, res, url) {
  const remote = req.socket.remoteAddress ?? "";
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote)) return json(res, 403, { error: "localhost only" });
  const q = new URL(req.url, "http://localhost").searchParams;
  try {
    if (url === "/api/studio" && req.method === "GET") return json(res, 200, { studio: true });
    if (url === "/api/studio/take" && req.method === "PUT") {
      const meta = JSON.parse(q.get("meta") ?? "{}");
      if (!SAFE_ID.test(meta.id ?? "") || !SAFE_TARGET.test(meta.target_id ?? "") || !SAFE_ID.test(meta.speaker_id ?? "")) return json(res, 400, { error: "bad ids" });
      const wav = await body(req);
      if (wav.subarray(0, 4).toString() !== "RIFF") return json(res, 400, { error: "not a WAV file" });
      const dir = path.join(repo, "content/audio/incoming");
      fs.mkdirSync(dir, { recursive: true });
      const base = meta.id.replace(/:/g, "_");
      fs.writeFileSync(path.join(dir, `${base}.wav`), wav);
      fs.writeFileSync(path.join(dir, `${base}.json`), JSON.stringify(meta, null, 1));
      return json(res, 200, { saved: `content/audio/incoming/${base}.wav` });
    }
    if (url === "/api/studio/timing" && req.method === "POST") {
      const t = JSON.parse((await body(req)).toString("utf8"));
      if (!SAFE_ID.test(t.clip_id ?? "") || !Array.isArray(t.starts) || !t.starts.every((x) => typeof x === "number" && x >= 0)) return json(res, 400, { error: "bad timing" });
      const dir = path.join(repo, "content/audio/timings");
      fs.mkdirSync(dir, { recursive: true });
      const base = t.clip_id.replace(/:/g, "_");
      fs.writeFileSync(path.join(dir, `${base}.json`), JSON.stringify({ clip_id: t.clip_id, starts: t.starts, saved: new Date().toISOString() }, null, 1));
      return json(res, 200, { saved: `content/audio/timings/${base}.json` });
    }
  } catch (e) {
    return json(res, 400, { error: String(e.message ?? e) });
  }
  return json(res, 404, { error: "unknown" });
}

http
  .createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
    if (url.startsWith("/api/")) {
      if (!studio) return json(res, 404, { error: "studio uploads are off; run npm run studio" });
      return void api(req, res, url);
    }
    let file = path.join(root, url);
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) {
      const f404 = path.join(root, "404.html");
      res.writeHead(404, { "content-type": types[".html"] });
      return res.end(fs.existsSync(f404) ? fs.readFileSync(f404) : "Not found");
    }
    const headers = { "content-type": types[path.extname(file)] ?? "application/octet-stream" };
    if (file.endsWith("sw.js")) headers["cache-control"] = "no-cache";
    const size = fs.statSync(file).size;
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1, "accept-ranges": "bytes" });
      return void fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, "content-length": size, "accept-ranges": "bytes" });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, "localhost", () => console.log(`Tiaspi on http://localhost:${port}${studio ? " (studio uploads on)" : ""}`));
