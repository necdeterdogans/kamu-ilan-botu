import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Duzey = "lise" | "onlisans" | "lisans";
export interface Profil {
  duzey: Duzey;
  puan: number;
  /** Boşsa bütün şehirler */
  sehirler: string[];
  bolumler: string[];
  /** Bölüm şartı olmayan ("herhangi bir ...") kadrolar da bildirilsin mi */
  herhangiBolum: boolean;
  /** Yoksa yalnızca güvenlik görevlisine açık "herhangi bölüm" ilanları elenir */
  guvenlikKarti: boolean;
  /** İşçi alımları memuriyet değildir, istemeyen kapatabilir */
  isciAlimi: boolean;
}

export const KOK = fileURLToPath(new URL("..", import.meta.url));
export const ayarDosyasi = () => process.env.AYAR_DOSYASI ?? "ayarlar.json";
export const envDosyasi = () => process.env.ENV_DOSYASI ?? ".env";

export const site = {
  liste: process.env.LISTE_URL ?? "https://ilan.memurlar.net/",
  detay: process.env.DETAY_URL ?? "https://www.memurlar.net",
  // Siteyi yormamak için istekler arası bekleme. Lütfen düşürme.
  beklemeMs: Number(process.env.BEKLEME_MS ?? 2000),
  // Bir çalışmada en fazla bu kadar ilan bildirilir, kalanı sonraki çalışmaya kalır.
  enFazlaMesaj: 8,
};

export const kariyerKapisi = {
  rss: process.env.KK_RSS ?? "https://kariyerkapisi.gov.tr/RSS", // resmî RSS yayını
  api: process.env.KK_API ?? "https://api.kariyerkapisi.gov.tr/api",
  // ÖSYM tercihleri ve akademik alımlar bu botun konusu değil
  atla: /merkezi yerlestirme|akademik|hakim|askeri/,
};

export function profilDogrula(p: Profil): Profil {
  const hata = (m: string): never => { throw new Error(`Ayar dosyası hatalı: ${m}. "npm run kur" ile yeniden oluşturabilirsin.`); };
  if (!["lise", "onlisans", "lisans"].includes(p?.duzey)) hata("duzey lise, onlisans ya da lisans olmalı");
  if (typeof p.puan !== "number" || !(p.puan > 0 && p.puan <= 100)) hata("puan 0-100 arasında bir sayı olmalı");
  for (const k of ["sehirler", "bolumler"] as const) {
    if (!Array.isArray(p[k]) || p[k].some((x) => typeof x !== "string" || !x.trim())) hata(`${k} metin listesi olmalı`);
  }
  for (const k of ["herhangiBolum", "guvenlikKarti", "isciAlimi"] as const) if (typeof p[k] !== "boolean") hata(`${k} true ya da false olmalı`);
  if (!p.bolumler.length && !p.herhangiBolum) hata("bolumler boşsa herhangiBolum true olmalı");
  return p;
}

export function profilOku(): Profil {
  if (!existsSync(ayarDosyasi())) throw new Error('Ayar dosyası yok. Önce "npm run kur" çalıştır.');
  return profilDogrula(JSON.parse(readFileSync(ayarDosyasi(), "utf8").replace(/^\uFEFF/, "")));
}

export function envYukle(): void {
  if (existsSync(envDosyasi())) process.loadEnvFile(envDosyasi());
}
