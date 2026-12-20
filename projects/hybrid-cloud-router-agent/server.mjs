import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 8787);
const limit = Math.max(1, Number(process.env.RATE_LIMIT_PER_MINUTE || 20));
const windows = new Map();
const model = process.env.FIREWORKS_MODEL || "accounts/fireworks/models/glm-5p3-flash";
const base = (process.env.FIREWORKS_BASE_URL || "https://api.fireworks.ai/inference/v1").replace(/\/$/, "");

const html = await readFile(path.join(root, "index.html"));
const send = (res, status, value) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (req.method === "GET" && url.pathname === "/api/health") {
    return send(res, 200, { ok: true, provider: "Fireworks", configured: Boolean(process.env.FIREWORKS_API_KEY), model });
  }
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    return res.end(html);
  }
  if (req.method !== "POST" || url.pathname !== "/api/chat") return send(res, 404, { error: "Not found" });

  const token = process.env.ROUTER_ACCESS_TOKEN;
  if (!token || req.headers.authorization !== `Bearer ${token}`) return send(res, 401, { error: "Gateway token required." });

  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
  const minute = Math.floor(Date.now() / 60000);
  const entry = windows.get(ip);
  if (!entry || entry.minute !== minute) windows.set(ip, { minute, count: 1 });
  else if (entry.count >= limit) return send(res, 429, { error: "Rate limit reached. Try again next minute." });
  else entry.count++;

  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) return send(res, 413, { error: "Request too large." });
  }
  let body;
  try { body = JSON.parse(raw || "{}"); } catch { return send(res, 400, { error: "Invalid JSON." }); }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length > 30_000) return send(res, 400, { error: "Prompt must be 1–30,000 characters." });
  if (!process.env.FIREWORKS_API_KEY) return send(res, 503, { error: "Fireworks API key is not configured on the server." });

  try {
    const started = Date.now();
    const upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.FIREWORKS_API_KEY}` },
      body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature: 0.2, max_tokens: 1200 }),
      signal: AbortSignal.timeout(60_000)
    });
    const data = await upstream.json();
    if (!upstream.ok) return send(res, upstream.status, { error: data?.error?.message || "Fireworks request failed." });
    return send(res, 200, {
      answer: data.choices?.[0]?.message?.content || "",
      model,
      usage: data.usage || null,
      latencyMs: Date.now() - started
    });
  } catch (error) {
    return send(res, 502, { error: error instanceof Error ? error.message : "Provider request failed." });
  }
});

server.listen(port, "0.0.0.0", () => console.log(`Router Agent listening on ${port}`));
