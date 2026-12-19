// Saytı kompüterdə və ya öz serverimizdə (VPS) açmaq üçün: node server.mjs
// Vercel-də bu fayl işləmir, orada api/index.mjs birbaşa çağırılır.
// PROXY=1: server Caddy arxasındadır, müştərinin IP ünvanı X-Forwarded-For-dan oxunur.
// Açarları .env faylına yazın (README.md). Açar yoxdursa, bron yerinə WhatsApp düyməsi çıxır.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const KOK = path.dirname(fileURLToPath(import.meta.url)), PORT = +(process.env.PORT || 3000);
if (fs.existsSync(path.join(KOK, ".env"))) process.loadEnvFile(path.join(KOK, ".env"));
const api = await import("./api/index.mjs");

// Yalnız bu fayllar verilir: .env heç vaxt açılmır.
const FAYL = {"/": ["index.html", "text/html"], "/index.html": ["index.html", "text/html"], "/sahib": ["sahib.html", "text/html"], "/otaqlar.js": ["otaqlar.js", "text/javascript"]};

const ip = q => (process.env.PROXY && (q.headers["x-forwarded-for"] || "").split(",").pop().trim()) || q.socket.remoteAddress;

http.createServer(async (q, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  try {
    const yol = q.url.split("?")[0], f = FAYL[yol];
    if (f && q.method === "GET") {
      const d = fs.readFileSync(path.join(KOK, f[0]));
      res.writeHead(200, {"Content-Type": f[1] + "; charset=utf-8", "Cache-Control": "no-cache"});
      return res.end(d);
    }
    if (!yol.startsWith("/api/") || !Object.hasOwn(api, q.method)) { res.writeHead(404); return res.end(); }
    const p = []; let n = 0;
    for await (const c of q) { if ((n += c.length) > 20000) { res.writeHead(413); return res.end(); } p.push(c); }
    const r = await api[q.method](new Request("http://localhost" + q.url, {
      method: q.method, body: q.method === "POST" ? Buffer.concat(p) : undefined,
      headers: {"content-type": q.headers["content-type"] || "", cookie: q.headers.cookie || "", "x-real-ip": ip(q)},
    }));
    const s = r.headers.getSetCookie();
    res.writeHead(r.status, {"Content-Type": r.headers.get("content-type"), "Cache-Control": "no-store", ...(s.length ? {"Set-Cookie": s} : {})});
    res.end(await r.text());
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Nənəgil açıqdır:   http://localhost:${PORT}`);
  console.log(`Sahib səhifəsi:    http://localhost:${PORT}/sahib`);
  if (!process.env.SUPABASE_SECRET_KEY) console.log("Diqqət: .env faylında SUPABASE_SECRET_KEY yoxdur, onlayn bron söndürülüb.");
});
