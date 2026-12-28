import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { profilDogrula, type Profil } from "../src/ayarlar.ts";
import { degerlendir, ilanMetni, linkleriBul, sartlarEksik, statu } from "../src/filtre.ts";
import { rssOku } from "../src/kaynaklar.ts";
import { ayniIlan } from "../src/tekrar.ts";
import { rastgeleSaat, telefonDuzelt, windowsKomutu } from "../src/yardimci.ts";

const P: Profil = { duzey: "onlisans", puan: 75, sehirler: ["Ankara"], bolumler: ["İnşaat Teknolojisi"], herhangiBolum: true, guvenlikKarti: false, isciAlimi: false };
const simdi = new Date("2026-12-25T06:00:00Z");
const D = (s: string, p: Partial<Profil> = {}) => degerlendir(s, { ...P, ...p }, simdi);

test("uyan ilan ve tarih", () => {
  const s = D("Son başvuru tarihi 5 Ocak 2027. ANKARA İNŞAAT TEKNOLOJİSİ ön lisans. KPSS P93 en az 70 puan.");
  assert.equal(s.uygun, true);
  assert.equal(s.sonTarih?.toISOString(), "2027-01-05T20:59:59.000Z");
});
test("tarih, puan, bölüm ve şehir elemeleri", () => {
  assert.equal(D("Son başvuru tarihi 9 Aralık 2026 Ankara İnşaat Teknolojisi ön lisans").neden, "süresi geçmiş");
  assert.equal(D("Son Başvuru: 25.12.2026 Ankara İnşaat Teknolojisi ön lisans").uygun, true);
  assert.match(D("Ankara İnşaat Teknolojisi ön lisans P93 en az 80 puan").neden, /80/);
  assert.equal(D("Ankara aşçılık ön lisans P93").neden, "bölüm uymuyor");
  assert.equal(D("İzmir İnşaat Teknolojisi ön lisans P93").neden, "şehir uymuyor");
  assert.equal(D("İzmir İnşaat Teknolojisi ön lisans P93", { sehirler: [] }).uygun, true);
  assert.equal(D("IĞDIR'da İnşaat Teknolojisi ön lisans P93", { sehirler: ["Iğdır"] }).uygun, true);
});
test("düzeyler birbirine karışmaz", () => {
  const lisans = { duzey: "lisans", bolumler: ["İşletme"] } as const;
  assert.equal(D("Ankara İşletme önlisans P93", lisans).neden, "lisans alımı yok");
  assert.equal(D("Ankara İşletme ön lisans P93", lisans).neden, "lisans alımı yok");
  assert.equal(D("Ankara İşletme lisans programı KPSS P3 en az 70", lisans).uygun, true);
  assert.equal(D("Ankara İşletme lisans programı KPSSP3 en az 80", lisans).uygun, false);
  assert.equal(D("Ankara İnşaat Teknolojisi lisans P3").neden, "ön lisans alımı yok");
  assert.equal(D("Ankara Ortaöğretim kurumlarının herhangi bir alanından mezun olmak P94 en az 60", { duzey: "lise", bolumler: [] }).uygun, true);
});
test("bölüm adı kelime olarak aranır", () => {
  assert.equal(D("Ankara Kömür İşletmesi önlisans P93 madencilik", { bolumler: ["İşletme"] }).uygun, false);
});
test("güvenlik kartı ve herhangi bölüm ayarları", () => {
  const g = "Ankara Güvenlik Görevlisi: herhangi bir ön lisans mezunu, özel güvenlik kimlik kartı. P93";
  assert.equal(D(g).uygun, false);
  assert.equal(D(g, { guvenlikKarti: true }).uygun, true);
  const b = "Ankara Büro Personeli: Herhangi bir önlisans programından mezun olmak. P93 en az 60";
  assert.equal(D(b).uygun, true);
  assert.equal(D(b, { herhangiBolum: false }).uygun, false);
});
test("linkler ve sayfa sonu", () => {
  const l = linkleriBul('<a href="/ilan/1/a-b.html"></a><a href="https://ilan.memurlar.net/ilan/1/a-b.html"></a><a href="https://kotu.com/ilan/2/c.html"></a>', "https://www.memurlar.net");
  assert.deepEqual(l.map((x) => x.url), ["https://www.memurlar.net/ilan/1/a-b.html"]);
  const m = ilanMetni(`<h1>İzmir</h1><p>${"ilan metni ".repeat(40)}</p><h3>İlgili İlanlar</h3>Ankara`);
  assert.ok(m.includes("ilan metni") && !m.includes("Ankara"));
});
test("telefon yazımları", () => {
  for (const s of ["05551112233", "5551112233", "+90 555 111 22 33", "+9005551112233", "90 (555) 111-22-33", "00905551112233"]) assert.equal(telefonDuzelt(s), "+905551112233", s);
  for (const s of ["055511122334", "+9055511122334", "555", "", "+90555111223"]) assert.equal(telefonDuzelt(s), null, s);
  assert.equal(telefonDuzelt("+38591234567"), "+38591234567");
});
test("ayar doğrulama, saat ve Windows komutu", () => {
  assert.throws(() => profilDogrula({ ...P, puan: 170 }));
  assert.throws(() => profilDogrula({ ...P, bolumler: [], herhangiBolum: false }));
  assert.equal(rastgeleSaat(0), "08:30"); assert.equal(rastgeleSaat(0.9999), "10:29");
  assert.match(windowsKomutu("g", "C:\\n.exe", "C:\\Ali'nin klasörü", "09:00"), /'C:\\Ali''nin klasörü'/);
});

async function sunucu(isle: (u: URL, govde: string) => { kod?: number; metin: string }) {
  const srv = http.createServer(async (q, r) => {
    let g = ""; for await (const c of q) g += c;
    const { kod = 200, metin } = isle(new URL(q.url!, "http://x"), g);
    r.writeHead(kod, { "content-type": "text/html; charset=utf-8" }).end(metin);
  });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  return { kok: `http://127.0.0.1:${(srv.address() as { port: number }).port}`, kapat: () => srv.close() };
}
const kos = (dosya: string, env: Record<string, string>, args: string[] = [], girdi = "") =>
  new Promise<{ kod: number | null; cikti: string }>((ok) => {
    const p = spawn(process.execPath, ["--experimental-strip-types", dosya, ...args], { env: { ...process.env, ...env } });
    let c = ""; p.stdout.on("data", (d) => (c += d)); p.stderr.on("data", (d) => (c += d));
    p.stdin.end(girdi); p.on("close", (kod) => ok({ kod, cikti: c }));
  });

const G = (n: number) => `0000000${n}-1e84-446c-a0b1-df574f8647f1`;
const item = (n: number, baslik: string, tur = "Sözleşmeli Personel") =>
  `<item><category>${tur}</category><title><![CDATA[${baslik}]]></title><link>https://kariyerkapisi.gov.tr/IlanDetay?i=${G(n)}</link></item>`;

test("RSS: ÖSYM ve akademik atlanır", () => {
  const l = rssOku(`<rss><channel>${item(1, "A &amp; B")}${item(2, "x", "Merkezi Yerleştirme (ÖSYM)")}${item(3, "y", "Akademik Personel")}${item(4, "DHMİ - ÖSYM MERKEZİ YERLEŞTİRME DUYURUSU (KPSS-2026/2)")}</channel></rss>`);
  assert.deepEqual(l.map((x) => [x.id, x.baslik]), [[`kk:${G(1)}`, "A & B"]]);
});

test("aynı ilan eşleştirme katıdır", () => {
  const a = { baslik: "Devlet Arşivleri Başkanlığı 30 sözleşmeli personel alacak", son: "2026-12-31" };
  const b = { baslik: "Cumhurbaşkanlığı Devlet Arşivleri Başkanlığı - 30 Sözleşmeli Personel Alım İlanı", son: "2026-12-31" };
  assert.ok(ayniIlan(a, b)); assert.ok(ayniIlan(b, a));
  assert.ok(!ayniIlan(a, { ...b, son: "2027-01-05" }));
  assert.ok(!ayniIlan({ ...a, son: null }, { ...b, son: null }));
  assert.ok(!ayniIlan(a, { ...b, baslik: b.baslik.replace("30", "12") }));
  assert.ok(!ayniIlan(a, { baslik: "Gazi Üniversitesi 30 sözleşmeli personel", son: a.son }));
});

test("statü ve zabıta ilanları", () => {
  assert.equal(statu("Bursa Büyükşehir Belediyesi 90 zabıta memuru alacak", ""), "Memur (kadrolu)");
  assert.equal(statu("Gazi Üniversitesi 20 sözleşmeli personel alacak", ""), "Sözleşmeli");
  assert.equal(statu("TCDD 77 SÜREKLİ İŞÇİ ALIMI", ""), "İşçi");
  assert.ok(D("Zabıta memuru: herhangi bir ön lisans programından mezun olmak. KPSS P93 puan türünden en az 70 puan. B sınıfı sürücü belgesi", { sehirler: [] }).uygun);
  assert.ok(sartlarEksik("Öğrenim şartını taşımak, tablo aşağıdadır")); assert.ok(!sartlarEksik("KPSSP3 en az 60"));
});

test("uçtan uca: iki kaynak, tekrar yok, biri bozulunca diğeri çalışır", async () => {
  const mesajlar: string[] = []; let memurlar403 = false, kkBozuk = false, red = false, kopma = 2;
  const dolgu = "ilan metni ".repeat(40);
  const srv = http.createServer(async (q, r) => {
    let g = ""; for await (const c of q) g += c;
    const u = new URL(q.url!, "http://x"); r.setHeader("content-type", "text/html; charset=utf-8");
    const son = (kod: number, m: string) => { r.statusCode = kod; r.end(m); };
    if (u.pathname === "/wa") {
      if (red) return son(201, "gizli123 Too many requests");
      mesajlar.push(u.searchParams.get("text")!); return son(201, "+905551112233 gizli123 Message queued");
    }
    if (u.pathname === "/rss" && kopma-- > 0) return void q.socket.destroy(); // kısa kesinti
    if (u.pathname === "/rss") return kkBozuk ? son(500, "") : son(200, `<rss><channel>${item(1, "Örnek Kurum Başkanlığı - 5 Sözleşmeli Personel Alımı")}${item(2, "Yeni Kurum Müdürlüğü - 3 Personel")}${item(3, "Ekli İlan")}${item(4, "İzmir ilanı")}${item(8, "Kadıköy 31 zabıta memuru alacak")}${item(5, "TCDD - 77 SÜREKLİ İŞÇİ ALIMI")}${item(6, "TCDD - 3 KİŞİLİK MÜFETTİŞ YARDIMCISI ALIMI")}${item(7, "Şartı Ekte Kurum")}</channel></rss>`);
    if (u.pathname.startsWith("/api/")) {
      const n = Number(JSON.parse(g).ilanGuid[7]);
      if ([3, 5, 6].includes(n)) return son(204, "");
      if (n === 7) return son(200, u.pathname.includes("altilan") ? "[]" : JSON.stringify({ ilanMetni: `Şartlar ekteki tablodadır. ${dolgu}` }));
      const alt = u.pathname.includes("altilan");
      if (n === 8) return son(200, alt ? "[]" : JSON.stringify({ ilanMetni: `Lisans şartları tablodadır. ${dolgu}` }));
      const il = "ANKARA", bolum = n === 4 ? "Aşçılık" : "İnşaat Teknolojisi";
      return son(200, JSON.stringify(alt ? [{ ilanBaslik: "Tekniker", unvan: "TEKNİKER", kontenjanList: [{ il, kontenjan: 1 }], ilanMetni: `[b]${bolum}[/b] ön lisans, P93 en az 60` }]
        : { ilanMetni: `[p]${dolgu}[/p]`, bitTarih: n === 1 ? "2099-01-01T00:00:00" : "2099-02-02T00:00:00" }));
    }
    if (u.pathname.startsWith("/ilan/1/")) return son(200, `<h1>Örnek Kurum Başkanlığı 5 personel alacak</h1><p>Son başvuru tarihi 1 Ocak 2099. Ankara. İnşaat Teknolojisi ön lisans, P93 en az 60. ${dolgu}</p>`);
    if (memurlar403) return son(403, "");
    son(200, '<a href="/ilan/1/ornek.html">a</a>');
  });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const kok = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  const d = await mkdtemp(join(tmpdir(), "bot-"));
  await writeFile(join(d, "a.json"), JSON.stringify(P));
  const calis = (...a: string[]) => new Promise<{ kod: number | null; cikti: string }>((ok) => {
    const p = spawn(process.execPath, ["--experimental-strip-types", "src/main.ts", ...a], { env: { ...process.env, LISTE_URL: kok + "/", AYAR_DOSYASI: join(d, "a.json"), ENV_DOSYASI: join(d, "yok"), DETAY_URL: kok, KK_RSS: kok + "/rss", KK_API: kok + "/api", CALLMEBOT_URL: kok + "/wa", BEKLEME_MS: "1", GORULEN_DOSYASI: join(d, "g.json"), GONDERILEN_DOSYASI: join(d, "s.json"), WHATSAPP_TELEFON: "+905551112233", CALLMEBOT_APIKEY: "gizli123" } });
    let c = ""; p.stdout.on("data", (x) => (c += x)); p.stderr.on("data", (x) => (c += x)); p.on("close", (kod) => ok({ kod, cikti: c }));
  });
  try {
    const dr = await calis("--deneme"); assert.equal(dr.kod, 0, dr.cikti); assert.equal(mesajlar.length, 0); assert.ok(!existsSync(join(d, "g.json")));
    red = true; const f = await calis(); red = false;
    assert.equal(f.kod, 1); assert.match(f.cikti, /Too many requests/); assert.ok(!/gizli123|5551112233/.test(f.cikti));
    const r = await calis(); assert.equal(r.kod, 0, r.cikti);
    assert.equal(mesajlar.length, 3, mesajlar.join("\n---\n"));
    assert.match(mesajlar[0], /Örnek Kurum[\s\S]*2099[\s\S]*Kaynak: memurlar\.net/);
    assert.match(mesajlar[1], /Yeni Kurum[\s\S]*2 Şubat 2099[\s\S]*Kariyer Kapısı/);
    assert.match(mesajlar[2], /okuyamadığım[\s\S]*Ekli İlan[\s\S]*Kadıköy[\s\S]*Şartı Ekte/);
    assert.ok(!/İŞÇİ|MÜFETTİŞ/.test(mesajlar[2])); assert.match(r.cikti, /= Örnek Kurum/); assert.match(r.cikti, /- İzmir ilanı/);
    await calis(); assert.equal(mesajlar[3], "0 yeni ilana baktım, sana uyan yok."); assert.equal(mesajlar.length, 4);
    memurlar403 = true; assert.equal((await calis()).kod, 0); assert.match(mesajlar[4], /⚠️ memurlar\.net: erişime izin vermedi/);
    kkBozuk = true; assert.equal((await calis()).kod, 1); assert.match(mesajlar[5], /Kariyer Kapısı/);
  } finally { srv.close(); }
});

test("kurulum sihirbazı: Telegram ve WhatsApp", async () => {
  const token = "123456:" + "A".repeat(35); const giden: string[] = []; let guncelleme = 0;
  const s = await sunucu((u, g) => {
    if (u.pathname.endsWith("/getUpdates")) return { metin: JSON.stringify({ result: guncelleme++ ? [{ message: { chat: { id: 42, type: "private" } } }] : [] }) };
    if (u.pathname.endsWith("/sendMessage")) { giden.push(JSON.parse(g).chat_id); return { metin: "{}" }; }
    giden.push(u.searchParams.get("phone")!); return { metin: "Message queued" };
  });
  const d = await mkdtemp(join(tmpdir(), "kur-"));
  const env = { AYAR_DOSYASI: join(d, "a.json"), ENV_DOSYASI: join(d, "e"), TELEGRAM_URL: s.kok, CALLMEBOT_URL: s.kok + "/wa" };
  try {
    const r = await kos("src/kur.ts", env, [], ["9", "2", "abc", "81,25", "İnşaat Teknolojisi, Muhasebe", "e", "h", "h", "Ankara", "1", "yanlış", token, "", ""].join("\n") + "\n");
    assert.equal(r.kod, 0, r.cikti);
    assert.deepEqual(JSON.parse(await readFile(env.AYAR_DOSYASI, "utf8")), { ...P, puan: 81.25, bolumler: ["İnşaat Teknolojisi", "Muhasebe"] });
    assert.match(await readFile(env.ENV_DOSYASI, "utf8"), /TELEGRAM_CHAT_ID=42/);
    const w = await kos("src/kur.ts", env, [], ["e", "3", "80", "", "h", "e", "", "2", "055511122334", "0555 111 22 33", "1234567"].join("\n") + "\n");
    assert.equal(w.kod, 0, w.cikti);
    assert.equal(await readFile(env.ENV_DOSYASI, "utf8"), "WHATSAPP_TELEFON=+905551112233\nCALLMEBOT_APIKEY=1234567\n");
    assert.deepEqual(giden, ["42", "+905551112233"]);
  } finally { s.kapat(); }
});
