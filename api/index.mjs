// Nənəgil API: qeydiyyat, bron və sahib səhifəsi. Baza Supabase-dədir (supabase.sql).
// Mühit dəyişənləri (Vercel: Settings → Environment Variables, kompüterdə: .env):
//   SUPABASE_SECRET_KEY  Supabase-in gizli açarı. Repoya və brauzerə düşməməlidir.
//   SAHIB_PAROL          /sahib səhifəsinin parolu
//   HTTPS=1              öz serverimizdə: cookie yalnız HTTPS ilə getsin (Vercel-də lazım deyil)
//   SUPABASE_URL         yalnız başqa layihəyə keçəndə lazımdır
import {randomBytes, scrypt, timingSafeEqual, createHash} from "node:crypto";
import {promisify} from "node:util";
import "../otaqlar.js";

const E = process.env;
const OTAQ = new Map(globalThis.SAYT.otaqlar.map(o => [o.id, o]));

class Xeta extends Error { constructor(kod, m) { super(m); this.kod = kod; } }

const rpc = async (ad, arg = {}) => {
  const url = E.SUPABASE_URL || "https://hlmawofzyljxfoklrjrh.supabase.co", k = (E.SUPABASE_SECRET_KEY || "").trim();
  if (!k) throw new Xeta(503, "Onlayn bron hələ qurulmayıb. WhatsApp-da yazın.");
  const r = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/rpc/ng_${ad}`, {
    method: "POST", body: JSON.stringify(arg), signal: AbortSignal.timeout(8000),
    // Köhnə tipli açar (eyJ...) Authorization da istəyir, yenisi (sb_secret_...) istəmir
    headers: {"Content-Type": "application/json", apikey: k, ...(k.startsWith("eyJ") ? {Authorization: `Bearer ${k}`} : {})},
  });
  const t = await r.text();
  if (!r.ok) throw Error(`Supabase ng_${ad}: ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
};

const sc = promisify(scrypt);
const hashla = async p => { const d = randomBytes(16); return d.toString("hex") + ":" + (await sc(p, d, 32)).toString("hex"); };
const yoxla = async (p, h) => { const [d, k] = h.split(":"); return timingSafeEqual(await sc(p, Buffer.from(d, "hex"), 32), Buffer.from(k, "hex")); };
const BOS_HASH = hashla(randomBytes(12).toString("hex"));
const sha = s => createHash("sha256").update(s).digest();

const limit = async (acar, n) => { if (!await rpc("limit", {p_acar: acar, p_max: n})) throw new Xeta(429, "Çox cəhd oldu. 15 dəqiqə sonra yenidən yoxlayın."); };
const metn = (v, max) => typeof v === "string" ? v.replace(/\0/g, "").trim().replace(/\s+/g, " ").slice(0, max) : "";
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

// Cookie adları: ng = qonaq, ngs = sahib. Bazada tokenin özü yox, hash-i saxlanır.
const cookie = (c, ad, v, yas) => c.bas.append("Set-Cookie", `${ad}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${yas}${c.https ? "; Secure" : ""}`);
const token = (c, ad) => sha(ad + ((c.q.headers.get("cookie") || "").split("; ").find(x => x.startsWith(ad + "="))?.slice(ad.length + 1) || "")).toString("hex");
const sessiyaAc = async (c, ad, qonaq) => {
  const t = randomBytes(32).toString("base64url");
  await rpc("sessiya_ac", {p_token: sha(ad + t).toString("hex"), p_qonaq: qonaq});
  cookie(c, ad, t, 30 * 86400);
};
const sessiyaBagla = async (c, ad) => { await rpc("sessiya_sil", {p_token: token(c, ad)}); cookie(c, ad, "", 0); return {}; };
const kim = async c => {
  const r = await rpc("kim", {p_token: token(c, "ng")});
  if (!r || r.sahib) throw new Xeta(401, "Əvvəl hesabınıza daxil olun.");
  return r;
};
const sahib = async c => { if (!(await rpc("kim", {p_token: token(c, "ngs")}))?.sahib) throw new Xeta(401, "Parolu yazın."); };
const adla = b => ({...b, otaqAd: OTAQ.get(b.otaq)?.ad || b.otaq});
const YOX = "Bron tapılmadı.";

const API = {
  // Baza işləmirsə xəta qaytarır, sayt da forma yerinə WhatsApp göstərir
  "GET men": async c => { try { return {ad: (await kim(c)).ad}; } catch (e) { if (e.kod === 401) return {ad: null}; throw e; } },
  "GET dolu": async c => {
    const [p_gelis, p_gedis] = tarixler(c.sorgu.get("gelis"), +c.sorgu.get("gece"));
    return {dolu: await rpc("dolu", {p_gelis, p_gedis})};
  },
  "POST qeydiyyat": async (c, b) => {
    const ad = metn(b.ad, 60), tel = telefon(b.telefon), p = b.parol;
    if (ad.length < 2) throw new Xeta(400, "Adınızı yazın.");
    if (typeof p !== "string" || p.length < 8 || p.length > 100) throw new Xeta(400, "Parol ən azı 8 işarə olsun.");
    await limit("q" + c.ip, 10);
    const id = await rpc("qonaq_yaz", {p_ad: ad, p_telefon: tel, p_parol: await hashla(p)});
    if (!id) throw new Xeta(409, "Bu nömrə ilə hesab var. “Hesabım var” seçin.");
    await sessiyaAc(c, "ng", id);
    return {ad};
  },
  "POST daxil": async (c, b) => {
    const tel = telefon(b.telefon);
    await limit("i" + c.ip, 40); await limit("d" + tel, 10);
    const r = await rpc("qonaq_tap", {p_telefon: tel});
    const ok = await yoxla(String(b.parol ?? "").slice(0, 100), r?.parol || await BOS_HASH);
    if (!r || !ok) throw new Xeta(401, "Nömrə və ya parol düz gəlmir.");
    await rpc("limit_sil", {p_acar: "d" + tel});
    await sessiyaAc(c, "ng", r.id);
    return {ad: r.ad};
  },
  "POST cixis": c => sessiyaBagla(c, "ng"),
  "GET bronlar": async c => ({bugun: buGun(), bronlar: (await rpc("bronlar", {p_qonaq: (await kim(c)).id})).map(adla)}),
  "POST bron": async (c, b) => {
    const m = await kim(c), o = OTAQ.get(b.otaq);
    if (!o) throw new Xeta(400, "Otaq seçin.");
    const [gelis, gedis] = tarixler(b.gelis, b.gece);
    const boyuk = tam(b.boyuk, 1, 20, "Böyüklərin sayını seçin."), usaq = tam(b.usaq, 0, 20, "Uşaqların sayını seçin.");
    if (boyuk > o.boyuk || usaq > o.usaq) throw new Xeta(400, `“${o.ad}” ${o.boyuk} böyük və ${o.usaq} uşaq üçündür. Daha böyük otaq seçin.`);
    const r = await rpc("bron_yaz", {p_qonaq: m.id, p_otaq: o.id, p_gelis: gelis, p_gedis: gedis, p_boyuk: boyuk, p_usaq: usaq, p_balalar: metn(b.balalar, 80), p_mebleg: o.qiymet * b.gece, p_bugun: buGun()});
    if (r.xeta === "cox") throw new Xeta(429, "Üç bronunuz cavab gözləyir. Əvvəl onları dəqiqləşdirək, WhatsApp-da yazın.");
    if (r.xeta) throw new Xeta(409, "Bu otaq həmin günlərdə doludur. Başqa gün və ya otaq seçin.");
    return {id: r.id};
  },
  "POST legv": async (c, b) => {
    const m = await kim(c);
    if (!await rpc("legv", {p_id: tam(b.id, 1, 1e12, YOX), p_qonaq: m.id, p_bugun: buGun()})) throw new Xeta(409, "Bu bronu saytdan ləğv etmək olmur. WhatsApp-da yazın.");
    return {};
  },
  "POST sahib/daxil": async (c, b) => {
    const p = (E.SAHIB_PAROL || "").trim();
    if (!p) throw new Xeta(503, "SAHIB_PAROL hələ yazılmayıb.");
    await limit("s" + c.ip, 10);
    if (!timingSafeEqual(sha(String(b.parol ?? "").trim()), sha(p))) throw new Xeta(401, "Parol düz gəlmir.");
    await sessiyaAc(c, "ngs", null);
    return {};
  },
  "POST sahib/cixis": c => sessiyaBagla(c, "ngs"),
  "GET sahib/bronlar": async c => { await sahib(c); return {bugun: buGun(), bronlar: (await rpc("sahib_bronlar")).map(adla)}; },
  "POST sahib/status": async (c, b) => {
    await sahib(c);
    if (!["tesdiq", "legv"].includes(b.status)) throw new Xeta(400, "Status yanlışdır.");
    if (!await rpc("status", {p_id: tam(b.id, 1, 1e12, YOX), p_status: b.status})) throw new Xeta(409, "Bu bron artıq ləğv olunub.");
    return {};
  },
};

const govde = async q => {
  if (!(q.headers.get("content-type") || "").startsWith("application/json")) throw new Xeta(415, "JSON gözlənilir.");
  const t = await q.text();
  if (t.length > 10000) throw new Xeta(413, "Sorğu çox böyükdür.");
  try { const b = JSON.parse(t); if (b && typeof b === "object") return b; } catch {}
  throw new Xeta(400, "Sorğu oxunmadı.");
};

const cavabla = async q => {
  const u = new URL(q.url), bas = new Headers({"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"});
  const c = {q, bas, sorgu: u.searchParams, https: !!(E.VERCEL || E.HTTPS), ip: q.headers.get("x-real-ip") || "?"};
  try {
    // Vercel-də yol vercel.json-dakı yönləndirmədən "yol" parametri ilə gəlir
    const yol = u.searchParams.get("yol") ?? u.pathname.replace(/^\/api\//, "");
    const is = Object.hasOwn(API, `${q.method} ${yol}`) && API[`${q.method} ${yol}`];
    if (!is) throw new Xeta(404, "Belə səhifə yoxdur.");
    return new Response(JSON.stringify(await is(c, q.method === "POST" ? await govde(q) : null)), {headers: bas});
  } catch (e) {
    const bizim = e instanceof Xeta;
    if (!bizim) console.error(e);
    return new Response(JSON.stringify({xeta: bizim ? e.message : "Bizdə nəsə alınmadı. Bir azdan yoxlayın və ya WhatsApp-da yazın."}), {status: bizim ? e.kod : 500, headers: bas});
  }
};
export const GET = cavabla, POST = cavabla;
