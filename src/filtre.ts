import type { Duzey, Profil } from "./ayarlar.ts";

export interface Ilan { id: string; url: string; baslik: string }
export interface Sonuc { uygun: boolean; neden: string; uyarilar: string[]; sonTarih: Date | null }

const DUZEYLER: Record<Duzey, { ad: string; tur: string; puan: string; gecer: RegExp; herhangi: RegExp }> = {
  lise: { ad: "lise", tur: "P94", puan: "p ?-?94", gecer: /ortaogretim|\blise\b/, herhangi: /herhangi bir (lise|ortaogretim)|(lise|ortaogretim)[^.;]{0,40} herhangi bir/ },
  onlisans: { ad: "ön lisans", tur: "P93", puan: "p ?-?93", gecer: /\bon ?lisans/, herhangi: /herhangi bir (on ?lisans|iki yillik)/ },
  lisans: { ad: "lisans", tur: "P3", puan: "p ?-?3(?!\\d)", gecer: /(?<!\bon ?)(?<!yuksek )\blisans|fakulte/, herhangi: /herhangi bir (lisans|fakulte|dort yillik|4 yillik)/ },
};
const AYLAR = ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"];

/** Büyük/küçük harf ve Türkçe karakter farkını ortadan kaldırır. */
export function sadelestir(s: string): string {
  const h: Record<string, string> = { ı: "i", ğ: "g", ü: "u", ş: "s", ö: "o", ç: "c", â: "a", î: "i", û: "u", "’": "'" };
  return s.normalize("NFC").toLocaleLowerCase("tr").replace(/[ığüşöçâîû’]/g, (c) => h[c]).replace(/\s+/g, " ").trim();
}

function entityCoz(s: string): string {
  const ad: Record<string, string> = {
    nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", rsquo: "'", lsquo: "'",
    uuml: "ü", Uuml: "Ü", ouml: "ö", Ouml: "Ö", ccedil: "ç", Ccedil: "Ç",
  };
  return s
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => karakter(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_, d) => karakter(Number(d)))
    .replace(/&(\w+);/g, (m, a) => ad[a] ?? m);
}
const karakter = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ");

export function metneCevir(html: string): string {
  return entityCoz(
    html.replace(/<(script|style|nav|footer|header|aside|noscript)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ").trim();
}

function govde(html: string): string {
  const article = html.match(/<article\b[\s\S]*?<\/article>/i)?.[0];
  if (article && metneCevir(article).length > 400) return metneCevir(article);
  const h1 = html.search(/<h1\b/i);
  return metneCevir(h1 >= 0 ? html.slice(h1) : html);
}

/** İlan gövdesi. Menü ve sayfa sonundaki başka ilanlar sonucu bozmasın diye atılır. */
export function ilanMetni(html: string): string {
  const metin = govde(html);
  const son = metin.slice(300).search(/Bu İlanlar Tam Sana Göre|İlgili İlanlar|Çok Okunan İlanlar|Forumda Bu Konuda/i);
  return son >= 0 ? metin.slice(0, 300 + son) : metin;
}

export function linkleriBul(html: string, detayTabani: string): Ilan[] {
  const bulunan = new Map<string, Ilan>();
  // Yalnızca göreli linkler ve sitenin kendi linkleri
  for (const m of html.matchAll(/href=["'](?:https?:\/\/(?:www\.|ilan\.)?memurlar\.net)?(\/ilan\/(\d+)\/([^"'?#/]+?)\.html)/gi)) {
    const [, yol, id, slug] = m;
    if (!bulunan.has(id)) bulunan.set(id, { id, url: new URL(yol, detayTabani).href, baslik: slug.replace(/-/g, " ") });
  }
  return [...bulunan.values()];
}

export function sonBasvuru(t: string): Date | null {
  const m = t.match(new RegExp(`son basvuru(?: tarihi)?[^0-9]{0,40}(\\d{1,2})(?: (${AYLAR.join("|")}) |[./](\\d{1,2})[./])(20\\d{2})`));
  if (!m) return null;
  const ay = m[2] ? AYLAR.indexOf(m[2]) : Number(m[3]) - 1;
  return new Date(Date.UTC(Number(m[4]), ay, Number(m[1]), 20, 59, 59)); // Türkiye saatiyle 23.59
}

const kacir = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const gecen = (t: string, liste: string[]) => liste.filter((x) => new RegExp(`(?<![a-z0-9])${kacir(sadelestir(x))}(?![a-z0-9])`).test(t));

/** Başlıktan ve metinden kabaca statü tahmini. */
export function statu(baslik: string, metin: string): string {
  const b = sadelestir(baslik);
  if (/\bisci\b/.test(b)) return "İşçi";
  if (/zabita|itfaiye|\bmemur/.test(b)) return "Memur (kadrolu)";
  if (/sozlesmeli|4 ?\/? ?b\b/.test(b) || /4 ?\/ ?b\b|sozlesmeli personel/.test(sadelestir(metin))) return "Sözleşmeli";
  return "ilana bak";
}

/** Kadro tablosu resim ya da ek dosya olarak konmuşsa metinde hiçbir puan türü geçmez. */
export const sartlarEksik = (metin: string) => !/kpssp|\bp ?-?(3|93|94)\b|\bon ?lisans/.test(sadelestir(metin));

export function degerlendir(hamMetin: string, p: Profil, simdi = new Date()): Sonuc {
  const t = sadelestir(hamMetin);
  const d = DUZEYLER[p.duzey];
  const sonTarih = sonBasvuru(t);
  const hayir = (neden: string): Sonuc => ({ uygun: false, neden, uyarilar: [], sonTarih });
  const puanTuru = new RegExp(d.puan);

  if (sonTarih && sonTarih < simdi) return hayir("süresi geçmiş");
  if (!puanTuru.test(t) && !d.gecer.test(t)) return hayir(`${d.ad} alımı yok`);

  const bolum = gecen(t, p.bolumler);
  const herhangi = p.herhangiBolum && [...t.matchAll(new RegExp(d.herhangi.source, "g"))]
    .some((m) => p.guvenlikKarti || !/guvenlik/.test(t.slice(Math.max(0, m.index - 200), m.index + 200)));
  if (!bolum.length && !herhangi) return hayir("bölüm uymuyor");
  if (p.sehirler.length && !gecen(t, p.sehirler).length) return hayir("şehir uymuyor");

  const uyarilar: string[] = [];
  const puanlar = [...t.matchAll(new RegExp(`${d.puan}[^.;]{0,80}?en az (\\d{2})(?!\\d)|en az (\\d{2})(?!\\d)[^.;]{0,60}?${d.puan}`, "g"))]
    .map((m) => Number(m[1] ?? m[2]));
  if (puanlar.length && Math.min(...puanlar) > p.puan) return hayir(`en az ${Math.min(...puanlar)} puan istiyor`);
  if (puanlar.some((x) => x > p.puan)) uyarilar.push(`Bazı kadrolar ${Math.max(...puanlar)} puan istiyor`);
  if (/ogrenci kaydi|ogrenci olma|ogrencisi olma|kayitli ogrenci/.test(t)) uyarilar.push("Öğrenci olmama şartı olabilir");
  if (/askerlik/.test(t)) uyarilar.push("Askerlik şartına bak");
  if (/surucu belgesi/.test(t)) uyarilar.push("Bazı kadrolarda ehliyet istenebilir");
  if (!puanTuru.test(t)) uyarilar.push(`${d.tur} puan türü metinde geçmiyor`);
  if (!sonTarih) uyarilar.push("Son başvuru tarihi okunamadı");
  return { uygun: true, neden: bolum.length ? `${bolum.join(", ")} geçiyor` : `Herhangi bir ${d.ad} bölümü kabul ediliyor`, uyarilar, sonTarih };
}
