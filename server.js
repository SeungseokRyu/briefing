import "dotenv/config";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { buildDigest } from "./lib/digest.js";

const DEMO = process.argv.includes("--demo");
const PORT = Number(process.env.PORT) || 5173;
let cache = null;
let inflight = null;

async function getDigest(force) {
  const fresh = cache && Date.now() - new Date(cache.generatedAt).getTime() < cache.cacheMinutes * 60000;
  if (fresh && !force) return cache;
  inflight ??= buildDigest({ demo: DEMO }).finally(() => (inflight = null));
  cache = await inflight;
  return cache;
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    try {
      if (url.pathname === "/api/digest") {
        const data = await getDigest(url.searchParams.has("refresh"));
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify(data));
      }
      if (url.pathname === "/" || url.pathname === "/index.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(await readFile(new URL("./public/index.html", import.meta.url)));
      }
      res.writeHead(404).end("Not found");
    } catch (e) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: e.message }));
    }
  })
  .listen(PORT, "127.0.0.1", () => {
    console.log(`브리핑 사이트: http://localhost:${PORT}${DEMO ? "  (데모 데이터)" : ""}`);
  });
