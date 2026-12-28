import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as bekle } from "node:timers/promises";
import { envYukle, KOK, profilOku, site, type Profil } from "./ayarlar.ts";
import { degerlendir, sadelestir, sartlarEksik, statu, type Ilan, type Sonuc } from "./filtre.ts";
import { Durdur, kaynaklar, type Kaynak } from "./kaynaklar.ts";
import { ayniIlan, type Gonderilen } from "./tekrar.ts";
import { GonderimHatasi, mesajGonder } from "./gonder.ts";

process.chdir(KOK);
const GORULEN = process.env.GORULEN_DOSYASI ?? "gorulenler.json";
const GONDERILEN = process.env.GONDERILEN_DOSYASI ?? "gonderilenler.json";
const deneme = process.argv.includes("--deneme");

async function oku<T>(dosya: string, yoksa: T): Promise<T> {
  try {
    return JSON.parse(await readFile(dosya, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return yoksa;
    throw e;
  }
}
const yaz = async (dosya: string, veri: unknown) => { if (!deneme) await writeFile(dosya, JSON.stringify(veri, null, 1) + "\n"); };

function mesajYaz(i: Ilan, s: Sonuc, kaynak: string, st: string): string {
  const tarih = s.sonTarih?.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", year: "numeric" });
  return [
    i.baslik, `Statü: ${st}`, `Son başvuru: ${tarih ?? "ilana bak"}`, `Neden: ${s.neden}`,
    ...s.uyarilar.map((u) => `⚠️ ${u}`), `Kaynak: ${kaynak}`, i.url,
  ].join("\n");
}

const gorulen = new Set(await oku<string[]>(GORULEN, []));
const gonderilenler = await oku<Gonderilen[]>(GONDERILEN, []);
const okunamayan: Ilan[] = []; // metni sitede olmayanlar, özette linkiyle yazılır
const say = { yeni: 0, uygun: 0, hata: 0, kaldi: false };

async function gorulduYap(id: string) {
  gorulen.add(id);
  await yaz(GORULEN, [...gorulen].slice(-5000));
}
async function gonder(mesaj: string) {
  if (deneme) return console.log(mesaj + "\n");
  await mesajGonder(mesaj); // gönderilemezse durur, ilan görüldü sayılmaz
  await bekle(site.beklemeMs * 5);
}

async function tara(kaynak: Kaynak, profil: Profil) {
  console.log(`\n== ${kaynak.ad} ==`);
  const ilanlar = await kaynak.listele();
  if (!ilanlar.length) throw new Error("hiç ilan bulunamadı, sayfa yapısı değişmiş olabilir");
  let ustUsteHata = 0;
  for (const ilan of ilanlar) {
    if (gorulen.has(ilan.id)) continue;
    if (say.uygun >= site.enFazlaMesaj) { say.kaldi = true; return; }
    say.yeni++;
    await bekle(site.beklemeMs);
    let metin: string | null;
    try {
      metin = await kaynak.oku(ilan);
      ustUsteHata = 0;
    } catch (e) {
      if (e instanceof Durdur) throw e;
      say.hata++; // görüldü sayılmaz, sonraki çalışmada yeniden denenir
      console.warn(`? ${ilan.baslik}: ${(e as Error).message}`);
      if (++ustUsteHata === 5) throw new Error(`üst üste 5 ilan okunamadı (${(e as Error).message})`);
      continue;
    }
    if (!profil.isciAlimi && statu(ilan.baslik, "") === "İşçi") {
      console.log(`- ${ilan.baslik} (işçi alımı)`);
      await gorulduYap(ilan.id);
      continue;
    }
    // "Zabıta memuru alacak" deyip şartları resimde verenler sessizce elenmesin
    if (metin && /zabita|itfaiye|\bmemur|sozlesmeli/.test(sadelestir(ilan.baslik)) && sartlarEksik(metin)) metin = null;
    if (metin === null) {
      // Kariyer meslekleri lisans ister
      if (profil.duzey !== "lisans" && /\b(mufettis|uzman|denetci|kontrolor|denetmen) yardimci/.test(sadelestir(ilan.baslik))) {
        console.log(`- ${ilan.baslik} (lisans kadrosu)`);
        await gorulduYap(ilan.id);
        continue;
      }
      console.log(`? ${ilan.baslik} (metni sitede yok)`);
      okunamayan.push(ilan);
      continue; // özet gönderilince görüldü sayılır
    }
    const sonuc = degerlendir(metin, profil);
    const kayit = { baslik: ilan.baslik, son: sonuc.sonTarih?.toISOString().slice(0, 10) ?? null, zaman: new Date().toISOString() };
    if (sonuc.uygun && gonderilenler.some((g) => ayniIlan(g, kayit))) {
      console.log(`= ${ilan.baslik} (diğer siteden zaten bildirildi)`);
    } else {
      console.log(`${sonuc.uygun ? "✓" : "-"} ${ilan.baslik} (${sonuc.neden})`);
      if (sonuc.uygun) {
        await gonder(mesajYaz(ilan, sonuc, kaynak.ad, statu(ilan.baslik, metin)));
        say.uygun++;
        gonderilenler.push(kayit);
        await yaz(GONDERILEN, gonderilenler.slice(-300));
      }
    }
    await gorulduYap(ilan.id);
  }
}

async function calistir() {
  const profil = profilOku();
  const sorunlar: string[] = [];
  for (const k of kaynaklar) {
    try {
      await tara(k, profil);
    } catch (e) {
      if (e instanceof GonderimHatasi) throw e;
      const m = (e as Error).message;
      console.error(`HATA (${k.ad}): ${m}`);
      sorunlar.push(`${k.ad}: ${m}`); // bir site bozulursa diğeri yine taransın
    }
  }
  const ozet = `${say.yeni} yeni ilana baktım, sana uyan ${say.uygun || "yok"}.${say.hata ? ` ${say.hata} ilan okunamadı, sonra tekrar denerim.` : ""}${say.kaldi ? " Kalan ilanlara sonraki çalışmada bakacağım." : ""}`;
  console.log(`\n${ozet}`);
  if (!say.uygun || say.hata || say.kaldi || sorunlar.length) await gonder([ozet, ...sorunlar.map((s) => `⚠️ ${s}`)].join("\n"));

  // Şartları yalnızca ekte ya da dış sitede olanlar: karar veremem, linkini yazarım
  for (let i = 0; i < okunamayan.length; i += 5) {
    const grup = okunamayan.slice(i, i + 5);
    await gonder(["Şartlarını okuyamadığım ilanlar, kendin bak:", ...grup.map((x) => `• ${x.baslik.slice(0, 110)}\n${x.url}`)].join("\n"));
    for (const x of grup) await gorulduYap(x.id);
  }
  if (sorunlar.length === kaynaklar.length) process.exitCode = 1;
}

try {
  envYukle();
  if (process.argv.includes("--test-mesaj")) {
    await mesajGonder("Kamu ilan botu çalışıyor ✅");
    console.log("Mesaj gönderildi.");
  } else await calistir();
} catch (e) {
  const m = (e as Error).message;
  console.error("HATA:", m);
  if (!deneme && !(e instanceof GonderimHatasi)) await mesajGonder(`İlan botu hata verdi: ${m}`).catch(() => {});
  process.exitCode = 1;
}
