// Nənəgil serveri: qeydiyyat, bron və sahib səhifəsi. Başlatmaq: node server.mjs
// Mühit dəyişənləri: PORT, HOST, DATA (baza qovluğu), SAHIB_PAROL,
// HTTPS=1 (cookie yalnız HTTPS ilə), PROXY=1 (server etibarlı proksi arxasındadırsa).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {randomBytes, scrypt, timingSafeEqual, createHash} from "node:crypto";
import {promisify} from "node:util";
import {DatabaseSync} from "node:sqlite";
import "./otaqlar.js";

const E = process.env, KOK = path.dirname(fileURLToPath(import.meta.url));
const DATA = E.DATA || path.join(KOK, "data"), PORT = +(E.PORT || 3000), HOST = E.HOST || "127.0.0.1";
const OTAQ = new Map(SAYT.otaqlar.map(o => [o.id, o]));
fs.mkdirSync(DATA, {recursive: true});

let sahibParol = E.SAHIB_PAROL;
if (!sahibParol) {
  const f = path.join(DATA, "sahib-parol.txt");
  if (!fs.existsSync(f)) fs.writeFileSync(f, randomBytes(9).toString("base64url"), {mode: 0o600});
  sahibParol = fs.readFileSync(f, "utf8").trim();
}

const db = new DatabaseSync(path.join(DATA, "nenegil.db"));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS qonaq(id INTEGER PRIMARY KEY, ad TEXT NOT NULL, telefon TEXT NOT NULL UNIQUE, parol TEXT NOT NULL, yaradilib TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessiya(token TEXT PRIMARY KEY, qonaq INTEGER REFERENCES qonaq(id), bitir INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS bron(id INTEGER PRIMARY KEY AUTOINCREMENT, qonaq INTEGER NOT NULL REFERENCES qonaq(id), otaq TEXT NOT NULL, gelis TEXT NOT NULL, gedis TEXT NOT NULL, boyuk INTEGER NOT NULL, usaq INTEGER NOT NULL, balalar TEXT NOT NULL, mebleg INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'gozleyir', yaradilib TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS bron_tarix ON bron(otaq, gelis, gedis);`);

class Xeta extends Error { constructor(kod, m) { super(m); this.kod = kod; } }
const sc = promisify(scrypt);
const hashla = async p => { const d = randomBytes(16); return d.toString("hex") + ":" + (await sc(p, d, 32)).toString("hex"); };
const yoxla = async (p, h) => { const [d, k] = h.split(":"); return timingSafeEqual(await sc(p, Buffer.from(d, "hex"), 32), Buffer.from(k, "hex")); };
const BOS_HASH = await hashla(randomBytes(12).toString("hex"));
const sha = s => createHash("sha256").update(s).digest();

// Sadə limit: eyni açar üçün 15 dəqiqədə n cəhd
const sayac = new Map();
setInterval(() => { for (const [k, v] of sayac) if (v.t < Date.now()) sayac.delete(k); }, 60000).unref();
const limit = (k, n) => {
  let v = sayac.get(k);
  if (!v || v.t < Date.now()) sayac.set(k, v = {c: 0, t: Date.now() + 9e5});
  if (++v.c > n) throw new Xeta(429, "Çox cəhd oldu. 15 dəqiqə sonra yenidən yoxlayın.");
};

const metn = (v, max) => typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
const telefon = v => {
  let d = metn(v, 30).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.length === 10 && d[0] === "0") d = "994" + d.slice(1);
  else if (d.length === 9) d = "994" + d;
  if (!/^[1-9]\d{9,14}$/.test(d) || (d.startsWith("994") && d.length !== 12)) throw new Xeta(400, "Telefon nömrəsini yoxlayın. Məsələn: 050 123 45 67.");
  return d;
};
const tam = (v, a, b, m) => { if (!Number.isInteger(v) || v < a || v > b) throw new Xeta(400, m); return v; };
const buGun = () => new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Baku", year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());
const artir = (g, n) => { const d = new Date(g + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const tarixler = (gelis, gece) => {
  if (typeof gelis !== "string" || !/^\d{4}-\d\d-\d\d$/.test(gelis) || isNaN(Date.parse(gelis + "T00:00:00Z")) || artir(gelis, 0) !== gelis) throw new Xeta(400, "Gəliş gününü seçin.");
  if (gelis < buGun()) throw new Xeta(400, "Bu gün artıq keçib. Başqa gün seçin.");
  if (gelis > artir(buGun(), 365)) throw new Xeta(400, "Bir ildən uzağa bron götürmürük.");
  return [gelis, artir(gelis, tam(gece, 1, 14, "Gecə sayını seçin."))];
};
const DOLU = db.prepare("SELECT DISTINCT otaq FROM bron WHERE status IN('gozleyir','tesdiq') AND gelis < ? AND gedis > ?");
const dolu = (a, b) => DOLU.all(b, a).map(r => r.otaq);

const cookie = (ad, v, yas) => `${ad}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${yas}${E.HTTPS ? "; Secure" : ""}`;
const oxuCookie = (q, ad) => (q.headers.cookie || "").split("; ").find(c => c.startsWith(ad + "="))?.slice(ad.length + 1) || "";
const AY = 30 * 86400;
const sessiyaAc = (res, ad, qonaq) => {
  db.prepare("DELETE FROM sessiya WHERE bitir < ?").run(Date.now());
  const t = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessiya VALUES(?,?,?)").run(sha(ad + t).toString("hex"), qonaq, Date.now() + AY * 1000);
  res.setHeader("Set-Cookie", cookie(ad, t, AY));
};
const sessiyaBagla = (q, res, ad) => {
  db.prepare("DELETE FROM sessiya WHERE token=?").run(sha(ad + oxuCookie(q, ad)).toString("hex"));
  res.setHeader("Set-Cookie", cookie(ad, "", 0));
};
const kim = q => {
  const r = db.prepare("SELECT q.id, q.ad, q.telefon FROM sessiya s JOIN qonaq q ON q.id=s.qonaq WHERE s.token=? AND s.bitir>?").get(sha("ng" + oxuCookie(q, "ng")).toString("hex"), Date.now());
  if (!r) throw new Xeta(401, "Əvvəl hesabınıza daxil olun.");
  return r;
};
const sahib = q => {
  if (!db.prepare("SELECT 1 FROM sessiya WHERE token=? AND qonaq IS NULL AND bitir>?").get(sha("ngs" + oxuCookie(q, "ngs")).toString("hex"), Date.now())) throw new Xeta(401, "Parolu yazın.");
};
const adla = b => ({...b, otaqAd: OTAQ.get(b.otaq)?.ad || b.otaq});

const API = {
  "GET /api/men": q => { try { return {ad: kim(q).ad}; } catch (e) { if (e.kod === 401) return {ad: null}; throw e; } },
  "GET /api/dolu": (q, r, b, u) => ({dolu: dolu(...tarixler(u.searchParams.get("gelis"), +u.searchParams.get("gece")))}),
  "POST /api/qeydiyyat": async (q, res, b, u, ip) => {
    const ad = metn(b.ad, 60), tel = telefon(b.telefon), p = b.parol;
    if (ad.length < 2) throw new Xeta(400, "Adınızı yazın.");
    if (typeof p !== "string" || p.length < 8 || p.length > 100) throw new Xeta(400, "Parol ən azı 8 işarə olsun.");
    limit("q" + ip, 10);
    const h = await hashla(p);
    let id;
    try { id = db.prepare("INSERT INTO qonaq(ad,telefon,parol) VALUES(?,?,?)").run(ad, tel, h).lastInsertRowid; }
    catch (e) { if (/UNIQUE/.test(e.message)) throw new Xeta(409, "Bu nömrə ilə hesab var. “Hesabım var” seçin."); throw e; }
    sessiyaAc(res, "ng", id);
    return {ad};
  },
  "POST /api/daxil": async (q, res, b, u, ip) => {
    const tel = telefon(b.telefon);
    limit("i" + ip, 40); limit("d" + tel, 10);
    const r = db.prepare("SELECT * FROM qonaq WHERE telefon=?").get(tel);
    const ok = await yoxla(String(b.parol ?? "").slice(0, 100), r?.parol || BOS_HASH);
    if (!r || !ok) throw new Xeta(401, "Nömrə və ya parol düz gəlmir.");
    sayac.delete("d" + tel);
    sessiyaAc(res, "ng", r.id);
    return {ad: r.ad};
  },
  "POST /api/cixis": (q, res) => { sessiyaBagla(q, res, "ng"); return {}; },
  "GET /api/bronlar": q => ({bugun: buGun(), bronlar: db.prepare("SELECT id,otaq,gelis,gedis,boyuk,usaq,balalar,mebleg,status FROM bron WHERE qonaq=? ORDER BY id DESC").all(kim(q).id).map(adla)}),
  "POST /api/bron": (q, res, b) => {
    const m = kim(q), o = OTAQ.get(b.otaq);
    if (!o) throw new Xeta(400, "Otaq seçin.");
    const [gelis, gedis] = tarixler(b.gelis, b.gece);
    const boyuk = tam(b.boyuk, 1, 20, "Böyüklərin sayını seçin."), usaq = tam(b.usaq, 0, 20, "Uşaqların sayını seçin.");
    if (boyuk > o.boyuk || usaq > o.usaq) throw new Xeta(400, `“${o.ad}” ${o.boyuk} böyük və ${o.usaq} uşaq üçündür. Daha böyük otaq seçin.`);
    // Aşağıda await yoxdur: yoxlama və yazma arasına başqa sorğu girə bilmir.
    if (db.prepare("SELECT count(*) n FROM bron WHERE qonaq=? AND status='gozleyir' AND gedis>?").get(m.id, buGun()).n >= 3) throw new Xeta(429, "Üç bronunuz cavab gözləyir. Əvvəl onları dəqiqləşdirək, WhatsApp-da yazın.");
    if (dolu(gelis, gedis).includes(o.id)) throw new Xeta(409, "Bu otaq həmin günlərdə doludur. Başqa gün və ya otaq seçin.");
    const id = db.prepare("INSERT INTO bron(qonaq,otaq,gelis,gedis,boyuk,usaq,balalar,mebleg) VALUES(?,?,?,?,?,?,?,?)").run(m.id, o.id, gelis, gedis, boyuk, usaq, metn(b.balalar, 80), o.qiymet * b.gece).lastInsertRowid;
    return {id: Number(id)};
  },
  "POST /api/legv": (q, res, b) => {
    const n = db.prepare("UPDATE bron SET status='legv' WHERE id=? AND qonaq=? AND status IN('gozleyir','tesdiq') AND gelis>?").run(tam(b.id, 1, 1e12, "Bron tapılmadı."), kim(q).id, buGun()).changes;
    if (!n) throw new Xeta(409, "Bu bronu saytdan ləğv etmək olmur. WhatsApp-da yazın.");
    return {};
  },
  "POST /api/sahib/daxil": (q, res, b, u, ip) => {
    limit("s" + ip, 10);
    if (!timingSafeEqual(sha(String(b.parol ?? "")), sha(sahibParol))) throw new Xeta(401, "Parol düz gəlmir.");
    sessiyaAc(res, "ngs", null);
    return {};
  },
  "POST /api/sahib/cixis": (q, res) => { sessiyaBagla(q, res, "ngs"); return {}; },
  "GET /api/sahib/bronlar": q => { sahib(q); return {bugun: buGun(), bronlar: db.prepare("SELECT b.*, q.ad, q.telefon FROM bron b JOIN qonaq q ON q.id=b.qonaq ORDER BY b.gelis, b.id").all().map(adla)}; },
  "POST /api/sahib/status": (q, res, b) => {
    sahib(q);
    if (!["tesdiq", "legv"].includes(b.status)) throw new Xeta(400, "Status yanlışdır.");
    const n = db.prepare("UPDATE bron SET status=? WHERE id=? AND status IN('gozleyir','tesdiq')").run(b.status, tam(b.id, 1, 1e12, "Bron tapılmadı.")).changes;
    if (!n) throw new Xeta(409, "Bu bron artıq ləğv olunub.");
    return {};
  },
};

// Yalnız bu fayllar verilir: baza və parol faylı heç vaxt açılmır.
const FAYL = {"/": ["index.html", "text/html"], "/index.html": ["index.html", "text/html"], "/sahib": ["sahib.html", "text/html"], "/otaqlar.js": ["otaqlar.js", "text/javascript"]};

const govde = async q => {
  if (!(q.headers["content-type"] || "").startsWith("application/json")) throw new Xeta(415, "JSON gözlənilir.");
  let n = 0; const p = [];
  for await (const c of q) { if ((n += c.length) > 10000) throw new Xeta(413, "Sorğu çox böyükdür."); p.push(c); }
  try { const b = JSON.parse(Buffer.concat(p)); if (b && typeof b === "object") return b; } catch {}
  throw new Xeta(400, "Sorğu oxunmadı.");
};

http.createServer(async (q, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  const cavab = (kod, v) => { res.writeHead(kod, {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"}); res.end(JSON.stringify(v)); };
  try {
    const u = new URL(q.url, "http://x"), f = FAYL[u.pathname];
    if (f && q.method === "GET") {
      const d = fs.readFileSync(path.join(KOK, f[0]));
      res.writeHead(200, {"Content-Type": f[1] + "; charset=utf-8", "Cache-Control": "no-cache"});
      return res.end(d);
    }
    const is = API[`${q.method} ${u.pathname}`];
    if (!is) throw new Xeta(404, "Belə səhifə yoxdur.");
    const ip = E.PROXY ? (q.headers["x-forwarded-for"] || "").split(",").pop().trim() : q.socket.remoteAddress;
    cavab(200, await is(q, res, q.method === "POST" ? await govde(q) : null, u, ip));
  } catch (e) {
    if (!(e instanceof Xeta)) console.error(e);
    if (!res.headersSent) cavab(e instanceof Xeta ? e.kod : 500, {xeta: e instanceof Xeta ? e.message : "Bizdə nəsə alınmadı. Bir azdan yoxlayın və ya WhatsApp-da yazın."});
  }
}).listen(PORT, HOST, () => {
  console.log(`Nənəgil açıqdır:   http://localhost:${PORT}`);
  console.log(`Sahib səhifəsi:    http://localhost:${PORT}/sahib`);
  if (!E.SAHIB_PAROL) console.log(`Sahibin parolu:    ${path.join(DATA, "sahib-parol.txt")} faylında`);
});
